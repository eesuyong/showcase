'use strict';
const $=id=>document.getElementById(id);
const subtle=crypto.subtle, enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
const digest=async bytes=>Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const rsa={name:'RSA-OAEP',hash:'SHA-256'};
const aad=(type,kid,version=1)=>enc.encode('showcase/'+type+'/v'+version+':'+kid);
const iterations=1000000;
const snapshotSizes=new Map([[1,2048],[2,8192]]);
const reviewFields={
 progress:'reviewProgress',
 strengths:'reviewStrengths',
 weaknesses:'reviewWeaknesses',
 reviseNow:'reviewReviseNow',
 reviseLater:'reviewReviseLater',
};
const reviewFieldLimit=1200;
const storyGroups={characters:'storyCharacters',locations:'storyLocations'};
let keyInfo=null, privateKey=null, generation=0, lockTimer=null, downloadUrl=null;
async function derive(password,salt){
 const material=await subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 return subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function getJSON(path){
 const r=await fetch(path,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
 if(r.status===404)return null;
 if(!r.ok)throw Error('HTTP '+r.status);
 return r.json();
}
async function checkKey(k){
 if(!k||k.version!==1||k.kdf!=='PBKDF2-SHA256'||k.iterations!==iterations||k.wrap!=='AES-256-GCM'||k.rsa!=='RSA-OAEP-3072-SHA256'||!/^([a-f0-9]{64})$/.test(k.kid))throw Error('key format');
 const spki=un64(k.publicKey),salt=un64(k.salt),iv=un64(k.iv),ct=un64(k.privateKeyCiphertext);
 if(salt.length!==32||iv.length!==12||ct.length<1000||ct.length>4096||await digest(spki)!==k.kid)throw Error('key format');
 const pub=await subtle.importKey('spki',spki,rsa,false,['encrypt']);
 if(pub.algorithm.modulusLength!==3072)throw Error('key length');
 return k;
}
async function setup(){
 let password=$('newPassword').value,confirmation=$('confirmPassword').value;
 $('newPassword').value=$('confirmPassword').value='';
 if(password.length<20||password!==confirmation){$('setupStatus').textContent='20자 이상의 강력한 비밀번호를 동일하게 입력하세요.';return}
 $('generate').disabled=true;$('setupStatus').textContent='암호화 키 생성 중…';
 try{
  const pair=await subtle.generateKey({...rsa,modulusLength:3072,publicExponent:new Uint8Array([1,0,1])},true,['encrypt','decrypt']);
  const spki=await subtle.exportKey('spki',pair.publicKey),pkcs8=new Uint8Array(await subtle.exportKey('pkcs8',pair.privateKey));
  const kid=await digest(spki),salt=rand(32),iv=rand(12),aes=await derive(password,salt);
  const ct=await subtle.encrypt({name:'AES-GCM',iv,additionalData:aad('key',kid),tagLength:128},aes,pkcs8);pkcs8.fill(0);
  const bundle={version:1,kid,kdf:'PBKDF2-SHA256',iterations,wrap:'AES-256-GCM',rsa:'RSA-OAEP-3072-SHA256',publicKey:b64(spki),salt:b64(salt),iv:b64(iv),privateKeyCiphertext:b64(ct)};
  await checkKey(bundle);
  if(downloadUrl)URL.revokeObjectURL(downloadUrl);
  downloadUrl=URL.createObjectURL(new Blob([JSON.stringify(bundle,null,2)+'\n'],{type:'application/json'}));
  $('downloadKey').href=downloadUrl;$('downloadKey').hidden=false;
  $('setupStatus').textContent='키 파일을 내려받고 GitHub 저장소 루트에 vault-key.json 이름으로 등록하세요. 기존 키 파일을 덮어쓰지 마세요.';
 }catch(e){$('setupStatus').textContent='키 생성 실패. 다시 시도하세요.'}finally{password=confirmation='';$('generate').disabled=false}
}
function clearDisplay(){
 for(const id of ['total','wins','fails','pending','goal','updated'])$(id).textContent='—';
 $('bar').style.width='0%';$('bar').parentElement.setAttribute('aria-valuenow','0');$('calendar').replaceChildren();$('recent').replaceChildren();
 renderReview(null,false);
 renderStory(null);
 $('detail').hidden=true;
}
function lock(message='잠금 상태입니다.'){
 generation++;privateKey=null;clearTimeout(lockTimer);$('password').value='';clearDisplay();$('workspace').hidden=true;$('login').hidden=false;$('loginStatus').textContent=message;$('unlock').disabled=!keyInfo;
}
function renew(){clearTimeout(lockTimer);if(privateKey)lockTimer=setTimeout(()=>lock('보안을 위해 자동 잠금되었습니다.'),10*60*1000)}
function validDate(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x}
function validate(d,version){
 if(!d||d.version!==version||!validDate(d.start)||!validDate(d.end)||d.start>d.end||!Number.isSafeInteger(d.dailyGoal)||d.dailyGoal<1||d.dailyGoal>1000000||!Number.isSafeInteger(d.totalGoal)||d.totalGoal<1||!Array.isArray(d.days)||d.days.length<1||d.days.length>366||typeof d.updatedAt!=='string'||!Number.isFinite(Date.parse(d.updatedAt)))throw Error('invalid payload');
 const span=Math.round((Date.parse(d.end)-Date.parse(d.start))/86400000)+1;
 if(span!==d.days.length||d.dailyGoal*span!==d.totalGoal)throw Error('invalid range');
 for(let i=0;i<span;i++){
  const row=d.days[i],date=new Date(Date.parse(d.start)+86400000*i).toISOString().slice(0,10);
  if(!row||row.date!==date||!['pending','success','fail'].includes(row.status))throw Error('invalid day');
  if(row.status==='pending'){if(row.count!==null)throw Error('invalid count')}
  else if(!Number.isSafeInteger(row.count)||row.count<0||row.count>10000000||(row.count>=d.dailyGoal)!==(row.status==='success'))throw Error('invalid count');
 }
 if(version===2&&d.review!==null){
  const review=d.review,fields=Object.keys(reviewFields);
  if(!review||typeof review!=='object'||Array.isArray(review)||Object.keys(review).length!==fields.length+1||
     !validDate(review.throughDate)||review.throughDate<d.start||review.throughDate>d.end||
     !fields.every(field=>typeof review[field]==='string'&&review[field].trim()&&enc.encode(review[field]).length<=reviewFieldLimit)){
   throw Error('invalid review');
  }
 }
 if(version===2&&d.story!=null){
  const story=d.story;
  const validEntry=entry=>entry&&typeof entry==='object'&&Object.keys(entry).length===2&&
    typeof entry.name==='string'&&entry.name.trim()&&typeof entry.details==='string'&&entry.details.trim();
  if(typeof story!=='object'||Object.keys(story).length!==2||
     !Object.keys(storyGroups).every(group=>Array.isArray(story[group])&&story[group].every(validEntry))){
   throw Error('invalid story reference');
  }
 }
 return d;
}
async function decryptData(box,key,kid){
 const padSize=snapshotSizes.get(box?.version);
 if(!padSize||box.kid!==kid||box.algorithm!=='RSA-OAEP-3072-SHA256+AES-256-GCM')throw Error('payload key mismatch');
 const wrapped=un64(box.wrappedKey),iv=un64(box.iv),cipher=un64(box.ciphertext);
 if(wrapped.length!==384||iv.length!==12||cipher.length!==padSize+16)throw Error('payload format');
 const raw=new Uint8Array(await subtle.decrypt({name:'RSA-OAEP'},key,wrapped));
 if(raw.length!==32)throw Error('invalid AES key');
 const aes=await subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);raw.fill(0);
 const plain=new Uint8Array(await subtle.decrypt({name:'AES-GCM',iv,additionalData:aad('data',kid,box.version),tagLength:128},aes,cipher));
 try{return validate(JSON.parse(dec.decode(plain)),box.version)}finally{plain.fill(0)}
}
const fmt=new Intl.NumberFormat('ko-KR'),symbols={pending:'⏳',success:'✅',fail:'❌'},labels={pending:'대기',success:'성공',fail:'실패'};
function element(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e}
function renderReview(review,showEmpty=true){
 const date=$('reviewDate');
 date.textContent=review?review.throughDate+' 집필분까지':'';
 if(review)date.dateTime=review.throughDate;
 else date.removeAttribute('datetime');
 date.hidden=!review;
 for(const [field,id] of Object.entries(reviewFields))$(id).textContent=review?.[field]??'';
 $('reviewBody').hidden=!review;
 $('reviewEmpty').hidden=Boolean(review)||!showEmpty;
}
function renderStory(story){
 let hasEntries=false;
 for(const [group,id] of Object.entries(storyGroups)){
  const list=$(id);
  list.replaceChildren();
  for(const entry of story?.[group]??[]){
   const item=element('li');
   item.append(element('strong',entry.name),element('p',entry.details,'review-text'));
   list.append(item);
  }
  $(id+'Group').hidden=!list.childElementCount;
  hasEntries=hasEntries||list.childElementCount>0;
 }
 $('story').hidden=!hasEntries;
}
function render(d){
 const done=d.days.filter(x=>x.status!=='pending'),total=done.reduce((s,x)=>s+x.count,0),wins=done.filter(x=>x.status==='success').length,pct=total/d.totalGoal*100;
 $('total').textContent=fmt.format(total)+'자';$('wins').textContent=wins+'일';$('fails').textContent=(done.length-wins)+'일';$('pending').textContent=(d.days.length-done.length)+'일';
 $('goal').textContent=fmt.format(total)+' / '+fmt.format(d.totalGoal)+'자 · '+pct.toFixed(1)+'% · 남은 분량 '+fmt.format(Math.max(0,d.totalGoal-total))+'자';
 $('updated').textContent='갱신: '+new Date(d.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 $('bar').style.width=Math.min(100,pct)+'%';$('bar').parentElement.setAttribute('aria-valuenow',String(Math.min(100,pct)));
 const map=new Map(d.days.map(x=>[x.date,x])),months=[...new Set(d.days.map(x=>x.date.slice(0,7)))],cal=$('calendar');cal.replaceChildren();
 for(const month of months){
  const [y,m]=month.split('-').map(Number),header=element('h3',y+'년 '+m+'월','month');cal.append(header);
  for(const w of ['월','화','수','목','금','토','일'])cal.append(element('div',w,'weekday'));
  for(let i=0;i<(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7;i++)cal.append(element('div',undefined,'day empty'));
  for(let n=1;n<=new Date(Date.UTC(y,m,0)).getUTCDate();n++){
   const date=month+'-'+String(n).padStart(2,'0'),r=map.get(date),cell=element('div',undefined,'day '+(r?.status||'empty'));
   cell.append(element('strong',String(n)));
   if(r){cell.append(element('span',symbols[r.status]),element('small',fmt.format(r.count??d.dailyGoal)+'자'));cell.setAttribute('aria-label',date+' '+labels[r.status]+' '+fmt.format(r.count??d.dailyGoal)+'자')}
   cal.append(cell);
  }
 }
 const recent=$('recent');recent.replaceChildren();
 for(const r of done.slice().reverse().slice(0,7)){const li=element('li');li.append(element('span',r.date),element('span',symbols[r.status]+' '+labels[r.status]),element('strong',fmt.format(r.count)+'자'));recent.append(li)}
 if(!done.length)recent.append(element('li','확인된 실적이 없습니다.'));
 renderReview(d.version===2?d.review:null);
 renderStory(d.version===2?d.story:null);
 $('detail').hidden=false;$('dataStatus').textContent='';
}
async function load(){
 const run=generation,key=privateKey,kid=keyInfo?.kid;if(!key)return;
 $('refresh').disabled=true;clearDisplay();$('dataStatus').textContent='암호화된 기록을 불러오는 중…';
 try{const data=await getJSON('./vault-data.json');if(run!==generation)return;
 if(!data){$('dataStatus').textContent='아직 암호화된 실적 파일이 없습니다. 자동화 또는 초기 데이터 등록 후 표시됩니다.';return}
 const result=await decryptData(data,key,kid);if(run===generation)render(result)
 }catch(e){if(run===generation)$('dataStatus').textContent='기록을 복호화하지 못했습니다. 파일과 키 설정을 확인하세요.'}
 finally{$('refresh').disabled=false}
}
async function unlock(){
 let password=$('password').value;$('password').value='';
 if(!keyInfo||!password)return;
 const run=++generation;$('unlock').disabled=true;$('loginStatus').textContent='잠금 해제 중…';
 try{
  const k=keyInfo,aes=await derive(password,un64(k.salt));
  const raw=new Uint8Array(await subtle.decrypt({name:'AES-GCM',iv:un64(k.iv),additionalData:aad('key',k.kid),tagLength:128},aes,un64(k.privateKeyCiphertext)));
  let key;try{key=await subtle.importKey('pkcs8',raw,rsa,false,['decrypt'])}finally{raw.fill(0)}
  const pub=await subtle.importKey('spki',un64(k.publicKey),rsa,false,['encrypt']),challenge=rand(32);
  const probe=new Uint8Array(await subtle.decrypt({name:'RSA-OAEP'},key,await subtle.encrypt({name:'RSA-OAEP'},pub,challenge)));
  if(probe.some((x,i)=>x!==challenge[i]))throw Error('key mismatch');
  if(run!==generation)return;
  privateKey=key;$('login').hidden=true;$('workspace').hidden=false;renew();await load();
 }catch(e){if(run===generation)lock('비밀번호가 틀렸거나 키 파일이 손상되었습니다.')}
 finally{password='';if(run===generation)$('unlock').disabled=false}
}
async function init(){
 if(!subtle){$('loginStatus').textContent='HTTPS 및 Web Crypto를 지원하는 브라우저가 필요합니다.';return}
 try{const k=await getJSON('./vault-key.json');
 if(!k){$('login').hidden=true;$('setup').hidden=false;return}
 keyInfo=await checkKey(k);$('unlock').disabled=false;$('loginStatus').textContent='';
 }catch(e){$('loginStatus').textContent='키 설정을 확인할 수 없습니다. 파일을 확인하거나 새로고침하세요.'}
}
$('setupForm').addEventListener('submit',e=>{e.preventDefault();setup()});
// Reveal the locally entered password only on explicit user action.
const passwordInput=$('password');
const passwordVisibility=document.createElement('button');
passwordVisibility.type='button';
passwordVisibility.setAttribute('aria-controls','password');
passwordVisibility.style.marginTop='8px';
passwordInput.after(passwordVisibility);
function setPasswordVisibility(visible){
 passwordInput.type=visible?'text':'password';
 passwordVisibility.textContent=visible?'비밀번호 숨기기':'비밀번호 보이기';
 passwordVisibility.setAttribute('aria-pressed',String(visible));
}
setPasswordVisibility(false);
passwordVisibility.addEventListener('click',()=>setPasswordVisibility(passwordInput.type==='password'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPasswordVisibility(false)});
window.addEventListener('pagehide',()=>setPasswordVisibility(false));
$('loginForm').addEventListener('submit',e=>{e.preventDefault();setPasswordVisibility(false);unlock()});
$('lock').addEventListener('click',()=>lock());$('refresh').addEventListener('click',()=>{renew();load()});
document.addEventListener('pointerdown',renew,{passive:true});document.addEventListener('keydown',renew);
window.addEventListener('pagehide',()=>{lock();if(downloadUrl)URL.revokeObjectURL(downloadUrl)});
init();
