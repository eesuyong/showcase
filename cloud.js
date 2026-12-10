'use strict';
// 클라우드 연동: 잠금 해제 뒤 공부 목록 안(#cloud)에서 열린다. 파일은 비공개 GitHub 저장소(REPO)에 있고,
// 이 화면이 GitHub API로 직접 읽고 쓴다(서버 없음). 바꿀 때마다 커밋 하나를 만든다.
// 접근 토큰은 기기마다 한 번 넣는다: vault-key.json의 공개키로 암호화해 이 브라우저(localStorage)에만 두고,
// 잠금 해제 동안만 vaultOpen으로 풀어 메모리에 둔다. 잠기면 토큰과 목록을 모두 지운다.
// 빈 폴더는 .keep 파일로 남긴다(git은 빈 폴더를 저장하지 않음). 파일 하나는 MAX까지.
(() => {
  const $ = id => document.getElementById(id);
  const home = $('homeView'), view = $('cloudView'), tileInfo = document.querySelector('#tileCloud .cloud-info');
  if (!home || !view) return;
  const REPO = 'eesuyong/cloud', BRANCH = 'main', API = 'https://api.github.com/repos/' + REPO;
  const STORE = 'cloud-token', KEEP = '.keep', MAX = 50 * 1024 * 1024;
  let token = null, files = null, run = 0, busy = false, aborter = null;
  const open = new Set(['']);  // 트리에서 펼친 폴더

  // ---------------------------------------------------------------- 작은 도구
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function btn(cls, text, fn, label) { const b = el('button', cls, text); b.type = 'button'; if (label) b.title = label; if (fn) b.addEventListener('click', fn); return b; }
  const unlocked = () => !$('workspace').hidden && typeof window.vaultOpen === 'function';
  const size = n => n < 1024 ? n + 'B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + 'KB' : (n / 1048576).toFixed(1) + 'MB';
  const base = p => p.slice(p.lastIndexOf('/') + 1);
  const dir = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
  const join = (d, n) => d ? d + '/' + n : n;
  const hashOf = d => '#cloud' + (d ? '/' + d.split('/').map(encodeURIComponent).join('/') : '');
  const EXT = { pdf: ['📕', 'application/pdf'], png: ['🖼', 'image/png'], jpg: ['🖼', 'image/jpeg'], jpeg: ['🖼', 'image/jpeg'], gif: ['🖼', 'image/gif'],
    webp: ['🖼', 'image/webp'], heic: ['🖼', 'image/heic'], svg: ['🖼', 'image/svg+xml'], mp3: ['🎵', 'audio/mpeg'], m4a: ['🎵', 'audio/mp4'], wav: ['🎵', 'audio/wav'],
    mp4: ['🎬', 'video/mp4'], mov: ['🎬', 'video/quicktime'], txt: ['📝', 'text/plain;charset=utf-8'], md: ['📝', 'text/plain;charset=utf-8'],
    csv: ['📊', 'text/plain;charset=utf-8'], json: ['📝', 'text/plain;charset=utf-8'], xlsx: ['📊', ''], xls: ['📊', ''], docx: ['📄', ''], hwp: ['📄', ''], hwpx: ['📄', ''],
    pptx: ['📽', ''], zip: ['📦', ''] };
  const ext = p => (base(p).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
  const icon = p => (EXT[ext(p)] || ['📄'])[0];
  const mime = p => (EXT[ext(p)] || [, ''])[1];
  function badName(n) {
    if (!n || n === '.' || n === '..' || /[\/\\]/.test(n) || /^\s|\s$/.test(n)) return '이름이 비었거나, / 또는 \\가 들어 있거나, 앞뒤에 빈칸이 있어요.';
    if (n === KEEP || /^\.git/i.test(n)) return `'${n}'은 쓸 수 없는 이름이에요.`;
    return '';
  }

  // ---------------------------------------------------------------- 토큰(공개키로 암호화해 이 브라우저에만)
  const b64 = b => { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  async function seal(obj) {
    const k = await (await fetch('./vault-key.json', { cache: 'no-store', credentials: 'omit' })).json();
    const spki = Uint8Array.from(atob(k.publicKey), c => c.charCodeAt(0));
    const pub = await crypto.subtle.importKey('spki', spki, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
    const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const aes = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('showcase/cloud/v1:' + k.kid), tagLength: 128 }, aes, new TextEncoder().encode(JSON.stringify(obj)));
    const wrapped = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pub, raw);
    raw.fill(0);
    return { version: 1, kid: k.kid, algorithm: 'RSA-OAEP-3072-SHA256+AES-256-GCM', wrappedKey: b64(wrapped), iv: b64(iv), ciphertext: b64(ct) };
  }
  async function loadToken() {
    if (token) return token;
    let box = null;
    try { box = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
    if (!box) return null;
    try { token = (await window.vaultOpen(box, 'cloud')).t || null; } catch (e) { token = null; }
    return token;
  }

  // ---------------------------------------------------------------- GitHub API
  async function gh(path, opt = {}, tok = token) {
    const r = await fetch(path.startsWith('http') ? path : API + path, {
      method: opt.method || 'GET', signal: aborter?.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { Authorization: 'Bearer ' + tok, Accept: opt.accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opt.body ? JSON.stringify(opt.body) : undefined });
    if (!r.ok) {
      const e = Error(r.status === 401 ? '토큰이 맞지 않거나 만료됐어요. 토큰을 다시 넣어 주세요.'
        : r.status === 403 || r.status === 404 ? '이 토큰으로는 cloud 저장소에 들어갈 수 없어요. 토큰의 저장소와 권한(Contents: Read and write)을 확인해 주세요.'
        : r.status === 422 ? '다른 곳에서 먼저 바뀌었어요. 다시 시도할게요.' : 'GitHub 응답 ' + r.status);
      e.status = r.status; throw e;
    }
    return opt.raw ? r : r.status === 204 ? null : r.json();
  }
  async function head() {
    const ref = await gh(`/git/ref/heads/${BRANCH}`);
    const c = await gh(`/git/commits/${ref.object.sha}`);
    return { commit: ref.object.sha, tree: c.tree.sha };
  }
  async function loadTree() {
    const h = await head();
    const t = await gh(`/git/trees/${h.tree}?recursive=1`);
    files = t.tree.filter(x => x.type === 'blob').map(x => ({ path: x.path, sha: x.sha, size: x.size || 0 }));
    files.sort((a, b) => a.path.localeCompare(b.path, 'ko'));
    paintTile();
    return files;
  }
  // 바뀐 것: [{path, sha}] (sha가 null이면 지움). 커밋 하나로 묶고, 다른 곳에서 먼저 바뀌었으면 다시 시도한다.
  async function commit(changes, message) {
    for (let tries = 0; ; tries++) {
      const h = await head();
      const tree = await gh('/git/trees', { method: 'POST', body: { base_tree: h.tree, tree: changes.map(c => ({ path: c.path, mode: '100644', type: 'blob', sha: c.sha })) } });
      const c = await gh('/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [h.commit] } });
      try { await gh(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: { sha: c.sha, force: false } }); return; }
      catch (e) { if (e.status !== 422 || tries >= 2) throw e; }
    }
  }
  function readB64(file) {
    return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(file); });
  }
  async function blob(content64) { return (await gh('/git/blobs', { method: 'POST', body: { content: content64, encoding: 'base64' } })).sha; }
  async function fetchFile(f) {
    const r = await gh(`/git/blobs/${f.sha}`, { accept: 'application/vnd.github.raw+json', raw: true });
    return new Blob([await r.arrayBuffer()], { type: mime(f.path) || 'application/octet-stream' });
  }

  // ---------------------------------------------------------------- 목록 계산
  function folders() {  // 모든 폴더 경로
    const s = new Set();
    for (const f of files) { let d = dir(f.path); while (d) { s.add(d); d = dir(d); } }
    return [...s].sort((a, b) => a.localeCompare(b, 'ko'));
  }
  const under = d => files.filter(f => f.path.startsWith(d + '/'));
  const exists = p => files.some(f => f.path === p) || files.some(f => f.path.startsWith(p + '/'));
  function children(d) {
    const subs = folders().filter(x => dir(x) === d);
    const here = files.filter(f => dir(f.path) === d && base(f.path) !== KEEP);
    return { subs, here };
  }
  function freeName(d, n) {
    if (!exists(join(d, n))) return n;
    const m = n.match(/^(.*?)(\.[^.]*)?$/), stem = m[1], dot = m[2] || '';
    for (let i = 2; ; i++) { const c = `${stem} (${i})${dot}`; if (!exists(join(d, c))) return c; }
  }

  // ---------------------------------------------------------------- 화면
  function clear() { run++; view.textContent = ''; }
  function shell(d) {
    const top = el('div', 'cl-head');
    const a = el('a', 'crumb', '‹ 공부 목록'); a.href = '#';
    const title = el('div', 'cl-title');
    title.append(el('h1', '', '클라우드'), el('p', 'cl-sub', files ? `파일 ${files.filter(f => base(f.path) !== KEEP).length}개 · ${size(files.reduce((s, f) => s + f.size, 0))} · 비공개 저장소 ${REPO}` : ''));
    const tools = el('div', 'cl-tools');
    tools.append(btn('button', '↻', () => refresh(d), '새로 고침'), btn('button', '🔑', () => { location.hash = '#cloud-setup'; }, '토큰 설정'));
    top.append(a, title, tools);
    return top;
  }
  function status(msg, cls = '') { const s = $('clStatus'); if (s) { s.textContent = msg; s.className = 'cl-status ' + cls; } }

  async function route() {
    if (!unlocked()) return;
    const h = location.hash;
    if (!/^#cloud(-setup|\/|$)/.test(h)) {  // 다른 화면(공부 목록·노래)으로: 노래 화면은 songs.js가 연다
      if (!view.hidden) { clear(); view.hidden = true; if (!h.startsWith('#songs')) home.hidden = false; }
      return;
    }
    clear(); home.hidden = true; view.hidden = false; window.scrollTo(0, 0);
    const my = run;
    if (h === '#cloud-setup' || !(await loadToken())) { if (my === run) setup(); return; }
    let d = '';
    try { d = h.startsWith('#cloud/') ? h.slice(7).split('/').map(decodeURIComponent).join('/') : ''; } catch (e) {}
    view.append(el('p', 'sv-status', '여는 중…'));
    try { if (!files) await loadTree(); }
    catch (e) { if (my !== run) return; view.textContent = ''; view.append(shell(''), el('p', 'cl-status bad', e.message)); return; }
    if (my !== run) return;
    if (d && !folders().includes(d)) d = '';
    let p = d; while (p) { open.add(p); p = dir(p); }
    render(d);
  }

  function setup() {
    view.textContent = '';
    const back = el('a', 'crumb', token ? '‹ 클라우드' : '‹ 공부 목록'); back.href = token ? '#cloud' : '#';
    const box = el('section', 'cl-setup');
    box.innerHTML = `<h1>클라우드 연결</h1>
      <p>파일은 비공개 저장소 <b>${REPO}</b>에 보관해요. 이 화면이 저장소에 파일을 올리고 받으려면, 그 저장소만 쓸 수 있는 GitHub 접근 토큰이 필요해요. 기기마다 한 번만 넣으면 돼요.</p>
      <ol><li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">GitHub 토큰 만들기</a>를 열어요(Fine-grained token).</li>
      <li><b>Repository access</b>는 <b>Only select repositories</b>를 고르고 <b>${REPO}</b> 하나만 넣어요.</li>
      <li><b>Permissions → Repository permissions → Contents</b>를 <b>Read and write</b>로 바꿔요.</li>
      <li>만료 기간을 고르고 <b>Generate token</b>을 누른 뒤, 나온 토큰을 아래에 붙여 넣어요.</li></ol>
      <p class="hint">토큰은 사이트 잠금 열쇠로 암호화해 이 브라우저에만 저장해요. 다른 곳으로 보내지 않고, 잠기면 메모리에서 지워요. 토큰은 다른 사람에게 알려 주지 마세요.</p>`;
    const f = el('form', 'cl-form');
    const input = el('input'); input.type = 'password'; input.placeholder = 'github_pat_…'; input.autocomplete = 'off'; input.spellcheck = false;
    const save = el('button', 'primary', '연결하기'); save.type = 'submit';
    const msg = el('p', 'cl-status');
    f.append(input, save, msg);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const t = input.value.trim(); input.value = '';
      if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t)) { msg.textContent = '토큰 모양이 아니에요. github_pat_로 시작하는 값을 붙여 넣어 주세요.'; msg.className = 'cl-status bad'; return; }
      save.disabled = true; msg.textContent = '확인 중…'; msg.className = 'cl-status';
      try {
        const r = await gh('', {}, t);
        if (!r.permissions?.push) throw Error('이 토큰은 읽기만 돼요. Contents 권한을 Read and write로 바꿔 주세요.');
        localStorage.setItem(STORE, JSON.stringify(await seal({ t })));
        token = t; files = null; location.hash = '#cloud';
      } catch (err) { msg.textContent = err.message; msg.className = 'cl-status bad'; }
      finally { save.disabled = false; }
    });
    box.append(f);
    if (localStorage.getItem(STORE)) box.append(btn('button danger', '이 기기에서 토큰 지우기', () => {
      if (!confirm('이 브라우저에 저장한 토큰을 지울까요? 다시 쓰려면 토큰을 새로 넣어야 해요.')) return;
      localStorage.removeItem(STORE); token = null; files = null; paintTile(); location.hash = '#cloud-setup'; setup();
    }));
    view.append(back, box);
  }

  function render(d) {
    view.textContent = '';
    view.append(shell(d));
    // 도구 줄
    const bar = el('div', 'cl-bar');
    const pick = el('input'); pick.type = 'file'; pick.multiple = true; pick.hidden = true;
    const pickDir = el('input'); pickDir.type = 'file'; pickDir.multiple = true; pickDir.hidden = true; pickDir.webkitdirectory = true;
    pick.addEventListener('change', () => { upload(d, [...pick.files].map(f => [f.name, f])); pick.value = ''; });
    pickDir.addEventListener('change', () => { upload(d, [...pickDir.files].map(f => [f.webkitRelativePath || f.name, f])); pickDir.value = ''; });
    bar.append(btn('button primary', '⬆ 파일 올리기', () => pick.click()), btn('button', '📁 폴더 올리기', () => pickDir.click()),
      btn('button', '＋ 새 폴더', () => newFolder(d)), pick, pickDir);
    view.append(bar);
    // 경로
    const path = el('nav', 'cl-path');
    const parts = d ? d.split('/') : [];
    const root = el('a', '', '🏠 클라우드'); root.href = hashOf(''); path.append(root);
    parts.forEach((p, i) => { path.append(el('span', 'sep', '/')); const a = el('a', '', p); a.href = hashOf(parts.slice(0, i + 1).join('/')); path.append(a); });
    view.append(path, el('p', 'cl-status', ''));
    view.lastChild.id = 'clStatus';
    // 트리 + 목록
    const main = el('div', 'cl-main');
    const side = el('nav', 'cl-tree'); side.setAttribute('aria-label', '폴더 트리');
    side.append(treeNode('', d));
    const list = el('div', 'cl-list');
    const { subs, here } = children(d);
    if (d) { const up = el('a', 'cl-row up'); up.href = hashOf(dir(d)); up.append(el('span', 'ic', '↩'), el('span', 'nm', '위 폴더로')); list.append(up); }
    for (const s of subs) list.append(folderRow(s));
    for (const f of here) list.append(fileRow(f));
    if (!subs.length && !here.length) list.append(el('p', 'cl-empty', '빈 폴더예요. 파일을 이곳에 끌어다 놓거나 ‘파일 올리기’를 눌러요.'));
    main.append(side, list);
    view.append(main);
    // 끌어다 놓기
    const zone = list;
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drop'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drop'));
    zone.addEventListener('drop', async e => {
      e.preventDefault(); zone.classList.remove('drop');
      upload(d, await dropped(e.dataTransfer));
    });
  }
  function treeNode(d, cur) {
    const li = el('div', 'tn');
    const row = el('div', 'tn-row' + (d === cur ? ' on' : ''));
    const subs = folders().filter(x => dir(x) === d);
    const tog = btn('tg', subs.length ? (open.has(d) ? '▾' : '▸') : '', () => { open.has(d) ? open.delete(d) : open.add(d); render(cur); });
    if (!subs.length) tog.disabled = true;
    const a = el('a', '', (d ? '📁 ' + base(d) : '🏠 클라우드')); a.href = hashOf(d);
    row.append(tog, a); li.append(row);
    if (subs.length && open.has(d)) { const kids = el('div', 'tn-kids'); subs.forEach(s => kids.append(treeNode(s, cur))); li.append(kids); }
    return li;
  }
  function folderRow(p) {
    const r = el('div', 'cl-row');
    const a = el('a', 'nm'); a.href = hashOf(p); a.append(el('span', 'ic', '📁'), el('span', '', base(p)));
    const n = under(p).filter(f => base(f.path) !== KEEP);
    r.append(a, el('span', 'sz', `${n.length}개`), actions([
      ['이름 바꾸기', () => rename(p, true)], ['옮기기', () => move(p, true)], ['지우기', () => remove(p, true), 'danger']]));
    return r;
  }
  function fileRow(f) {
    const r = el('div', 'cl-row');
    const nm = el('button', 'nm', ''); nm.type = 'button'; nm.append(el('span', 'ic', icon(f.path)), el('span', '', base(f.path)));
    nm.addEventListener('click', () => view_(f));
    r.append(nm, el('span', 'sz', size(f.size)), actions([
      ['받기', () => download(f)], ['이름 바꾸기', () => rename(f.path, false)], ['옮기기', () => move(f.path, false)], ['지우기', () => remove(f.path, false), 'danger']]));
    return r;
  }
  function actions(list) {
    const d = el('details', 'acts');
    d.append(el('summary', '', '⋯'));
    const m = el('div', 'menu');
    list.forEach(([t, fn, cls]) => m.append(btn(cls || '', t, () => { d.open = false; fn(); })));
    d.append(m);
    return d;
  }

  // ---------------------------------------------------------------- 동작
  // 바꾸는 작업 하나: 끝나면 목록을 다시 읽어 그린다. fn이 폴더 주소를 돌려주면 그 폴더로 간다.
  async function job(label, fn) {
    if (busy) { alert('다른 작업이 끝나면 다시 해 주세요.'); return; }
    busy = true; aborter = new AbortController();
    status(label + '…');
    let ok = false, msg = '';
    try { const go = await fn(); ok = true; await loadTree(); if (go !== undefined && hashOf(go) !== location.hash) { location.hash = hashOf(go); return; } }
    catch (e) { if (e.name === 'AbortError') return; msg = e.message; try { await loadTree(); } catch (_) {} }
    finally { busy = false; aborter = null; }
    if (unlocked() && !view.hidden && files) { render(currentDir()); status(ok ? '끝났어요.' : msg, ok ? 'ok' : 'bad'); }
  }
  function currentDir() {
    let d = '';
    try { d = location.hash.startsWith('#cloud/') ? location.hash.slice(7).split('/').map(decodeURIComponent).join('/') : ''; } catch (e) {}
    const all = files ? folders() : [];
    while (d && !all.includes(d)) d = dir(d);
    return d;
  }
  async function refresh(d) { files = null; clear(); view.append(el('p', 'sv-status', '새로 고치는 중…')); try { await loadTree(); render(d); } catch (e) { view.textContent = ''; view.append(shell(d), el('p', 'cl-status bad', e.message)); } }

  async function dropped(dt) {  // 끌어다 놓은 파일·폴더를 [상대 경로, File]로
    const out = [];
    const items = [...(dt.items || [])].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
    if (!items.length) return [...dt.files].map(f => [f.name, f]);
    async function walk(entry, prefix) {
      if (entry.isFile) { out.push([prefix + entry.name, await new Promise((ok, no) => entry.file(ok, no))]); return; }
      const rd = entry.createReader();
      for (;;) { const batch = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!batch.length) break; for (const e of batch) await walk(e, prefix + entry.name + '/'); }
    }
    for (const e of items) await walk(e, '');
    return out;
  }
  function upload(d, list) {
    list = list.filter(([, f]) => f);
    if (!list.length) return;
    for (const [rel] of list) for (const part of rel.split('/')) { const why = badName(part); if (why) { status(`‘${rel}’: ${why}`, 'bad'); return; } }
    const big = list.filter(([, f]) => f.size > MAX);
    if (big.length) { status(`50MB가 넘는 파일은 올릴 수 없어요: ${big.map(([r]) => r).join(', ')}`, 'bad'); return; }
    const clash = list.filter(([rel]) => files.some(f => f.path === join(d, rel)));
    if (clash.length && !confirm(`같은 이름의 파일 ${clash.length}개가 있어요(${clash.slice(0, 3).map(([r]) => r).join(', ')}${clash.length > 3 ? ' 등' : ''}). 새 파일로 덮어쓸까요?`)) return;
    job(`파일 ${list.length}개 올리는 중`, async () => {
      const changes = [];
      let i = 0;
      for (const [rel, f] of list) {
        status(`올리는 중 ${++i}/${list.length} · ${rel} (${size(f.size)})`);
        changes.push({ path: join(d, rel), sha: await blob(await readB64(f)) });
      }
      status('저장하는 중…');
      await commit(changes, list.length === 1 ? `올림: ${join(d, list[0][0])}` : `올림: ${d || '/'}에 파일 ${list.length}개`);
    });
  }
  function newFolder(d) {
    const n = (prompt('새 폴더 이름') || '').trim();
    if (!n) return;
    const why = badName(n); if (why) { status(why, 'bad'); return; }
    if (exists(join(d, n))) { status('같은 이름이 이미 있어요.', 'bad'); return; }
    job('폴더 만드는 중', async () => {
      await commit([{ path: join(join(d, n), KEEP), sha: await blob('') }], `새 폴더: ${join(d, n)}`);
      open.add(d);
    });
  }
  function rename(p, isDir) {
    const n = (prompt('새 이름', base(p)) || '').trim();
    if (!n || n === base(p)) return;
    const why = badName(n); if (why) { status(why, 'bad'); return; }
    relocate(p, join(dir(p), n), isDir, '이름 바꿈');
  }
  function move(p, isDir) {
    const all = [''].concat(folders()).filter(x => !(isDir && (x === p || x.startsWith(p + '/'))) && x !== dir(p));
    if (!all.length) { status('옮길 수 있는 다른 폴더가 없어요. 먼저 새 폴더를 만들어 주세요.', 'bad'); return; }
    const box = el('dialog', 'cl-dialog');
    box.append(el('h2', '', `‘${base(p)}’을 어디로 옮길까요?`));
    const sel = el('select');
    all.forEach(x => { const o = el('option', '', x ? '📁 ' + x : '🏠 클라우드(맨 위)'); o.value = x; sel.append(o); });
    const row = el('div', 'cl-dbtn');
    row.append(btn('button', '그만두기', () => box.close()), btn('button primary', '옮기기', () => { box.close(); relocate(p, join(sel.value, base(p)), isDir, '옮김'); }));
    box.append(sel, row);
    box.addEventListener('close', () => box.remove());
    view.append(box); box.showModal();
  }
  function relocate(from, to, isDir, verb) {
    if (exists(to)) { status(`‘${to}’이 이미 있어요. 다른 이름을 골라 주세요.`, 'bad'); return; }
    const moving = isDir ? under(from) : files.filter(f => f.path === from);
    job(verb === '옮김' ? '옮기는 중' : '이름 바꾸는 중', async () => {
      const changes = [];
      for (const f of moving) { const np = to + f.path.slice(from.length); changes.push({ path: np, sha: f.sha }, { path: f.path, sha: null }); }
      await commit(changes, `${verb}: ${from} → ${to}`);
      const cur = currentDir();
      if (isDir && (cur === from || cur.startsWith(from + '/'))) return to + cur.slice(from.length);
    });
  }
  function remove(p, isDir) {
    const gone = isDir ? under(p) : files.filter(f => f.path === p);
    const n = gone.filter(f => base(f.path) !== KEEP).length;
    if (!confirm(isDir ? `폴더 ‘${base(p)}’와 그 안의 파일 ${n}개를 지울까요?` : `‘${base(p)}’을 지울까요?`)) return;
    job('지우는 중', async () => {
      await commit(gone.map(f => ({ path: f.path, sha: null })), `지움: ${p}${isDir ? '/' : ''}`);
      const cur = currentDir();
      if (isDir && (cur === p || cur.startsWith(p + '/'))) return dir(p);
    });
  }
  async function download(f) {
    status(`받는 중 · ${base(f.path)} (${size(f.size)})`);
    try {
      const url = URL.createObjectURL(await fetchFile(f));
      const a = el('a'); a.href = url; a.download = base(f.path); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status('받았어요. 브라우저의 다운로드 목록에서 열 수 있어요.', 'ok');
    } catch (e) { status(e.message, 'bad'); }
  }
  async function view_(f) {
    if (!mime(f.path)) { download(f); return; }
    const w = window.open('', '_blank');  // 팝업 차단을 피하려고 누른 순간 먼저 연다
    status(`여는 중 · ${base(f.path)}`);
    try {
      const url = URL.createObjectURL(await fetchFile(f));
      if (w) w.location.href = url; else location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 10 * 60000);
      status('');
    } catch (e) { if (w) w.close(); status(e.message, 'bad'); }
  }

  // ---------------------------------------------------------------- 타일·잠금과 연결
  function paintTile() {
    if (!tileInfo) return;
    tileInfo.textContent = !localStorage.getItem(STORE) ? '이 기기에서는 아직 연결 전이에요'
      : files ? `파일 ${files.filter(f => base(f.path) !== KEEP).length}개 · ${size(files.reduce((s, f) => s + f.size, 0))}` : '연결됨';
  }
  document.addEventListener('vault-unlock', () => { paintTile(); route(); });
  document.addEventListener('vault-lock', () => {
    aborter?.abort(); clear(); token = null; files = null; busy = false; view.hidden = true; home.hidden = false;
    if (tileInfo) tileInfo.textContent = '';
  });
  window.addEventListener('hashchange', route);
})();
