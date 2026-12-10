'use strict';
const $=id=>document.getElementById(id);
const subtle=crypto.subtle, enc=new TextEncoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
const digest=async bytes=>Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const rsa={name:'RSA-OAEP',hash:'SHA-256'};
const aad=(type,kid,version=1)=>enc.encode('showcase/'+type+'/v'+version+':'+kid);
const iterations=1000000;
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
function lock(message='잠금 상태입니다.'){
 generation++;privateKey=null;document.dispatchEvent(new Event('vault-lock'));clearTimeout(lockTimer);$('password').value='';$('workspace').hidden=true;$('login').hidden=false;$('loginStatus').textContent=message;$('unlock').disabled=!keyInfo;
}
function renew(){clearTimeout(lockTimer);if(privateKey)lockTimer=setTimeout(()=>lock('보안을 위해 자동 잠금되었습니다.'),10*60*1000)}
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
  privateKey=key;$('login').hidden=true;$('workspace').hidden=false;renew();document.dispatchEvent(new Event('vault-unlock'));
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
$('lock').addEventListener('click',()=>lock());
document.addEventListener('pointerdown',renew,{passive:true});document.addEventListener('wheel',renew,{passive:true});document.addEventListener('keydown',renew);
window.addEventListener('pagehide',()=>{lock();if(downloadUrl)URL.revokeObjectURL(downloadUrl)});
// 잠금 해제 동안 공부 자료(일본어 노래 등)의 암호문을 여는 함수. 잠겨 있으면 실패한다.
// 상자 형식: {version:1,kid,algorithm:'RSA-OAEP-3072-SHA256+AES-256-GCM',wrappedKey,iv,ciphertext}, AAD는 'showcase/<type>/v1:<kid>'
const openTypes=new Set(['songs','cloud']);  // cloud: 이 기기에 저장한 클라우드 접근 토큰(cloud.js)
window.vaultOpen=async(box,type)=>{
 const key=privateKey,k=keyInfo;
 if(!key||!k||!openTypes.has(type))throw Error('locked');
 if(!box||box.version!==1||box.kid!==k.kid||box.algorithm!=='RSA-OAEP-3072-SHA256+AES-256-GCM')throw Error('payload key mismatch');
 const wrapped=un64(box.wrappedKey),iv=un64(box.iv),cipher=un64(box.ciphertext);
 if(wrapped.length!==384||iv.length!==12||cipher.length<17)throw Error('payload format');
 const raw=new Uint8Array(await subtle.decrypt({name:'RSA-OAEP'},key,wrapped));
 if(raw.length!==32){raw.fill(0);throw Error('invalid AES key')}
 const aes=await subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);raw.fill(0);
 const plain=new Uint8Array(await subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(type,k.kid,1),tagLength:128},aes,cipher));
 try{return JSON.parse(new TextDecoder().decode(plain))}finally{plain.fill(0)}
};
init();
