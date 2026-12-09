'use strict';
// 일본어 노래 노트: 잠금 해제 뒤 공부 목록 안에서 열린다. 가사 데이터(songs/*.json)는 암호문이라
// vault.js의 window.vaultOpen으로 연다. 잠기면 연 내용을 모두 지운다.
// 화면용 HTML 조각(h·g·s·c·about·note·body·d·w)은 build.py가 이스케이프해 만든 것이다.
(() => {
  const $ = id => document.getElementById(id);
  const home = $('homeView'), view = $('songsView'), tileCount = document.querySelector('#tileSongs .songs-count');
  if (!home || !view) return;
  const PREF = 'songs-view';
  let catalog = null, cache = new Map(), run = 0, sheet = null;
  let pref = { rt: true, kr: true, ko: true, ez: true, slow: false };
  try { Object.assign(pref, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch (e) {}

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function html(tag, cls, h) { const e = el(tag, cls); e.innerHTML = h; return e; }
  const unlocked = () => !$('workspace').hidden && typeof window.vaultOpen === 'function';

  async function open(name) {
    const r = await fetch('./songs/' + name, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 404) return null;
    if (!r.ok) throw Error('HTTP ' + r.status);
    return window.vaultOpen(await r.json(), 'songs');
  }
  async function getCatalog() {
    if (!catalog) catalog = (await open('catalog.json')) || { songs: [] };
    return catalog;
  }
  async function getSong(id) {
    if (!/^[a-z0-9-]+$/.test(id)) return null;
    if (!cache.has(id)) cache.set(id, await open(id + '.json'));
    return cache.get(id);
  }

  // ---------------------------------------------------------------- 음성
  let voice = null;
  function pickVoice() { const vs = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang)); voice = vs.find(v => /Kyoko|O-ren|Google/i.test(v.name)) || vs[0] || null; }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }
  function speak(text) {
    if (!('speechSynthesis' in window)) { alert('이 브라우저는 음성 듣기를 지원하지 않아요.'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; if (voice) u.voice = voice; u.rate = pref.slow ? 0.7 : 1;
    speechSynthesis.speak(u);
  }

  // ---------------------------------------------------------------- 화면 전환
  function clear() {
    run++; view.textContent = ''; closeSheet();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
  async function route() {
    if (!unlocked()) return;
    const m = location.hash.match(/^#songs(?:\/([a-z0-9-]+))?$/);
    clear();
    if (!m) { view.hidden = true; home.hidden = false; return; }
    home.hidden = true; view.hidden = false; window.scrollTo(0, 0);
    const my = run;
    view.append(el('p', 'sv-status', '여는 중…'));
    try {
      if (m[1]) { const s = await getSong(m[1]); if (my !== run) return; view.textContent = ''; s ? renderSong(s) : renderMissing(); }
      else { const c = await getCatalog(); if (my !== run) return; view.textContent = ''; renderList(c.songs); }
    } catch (e) {
      if (my !== run) return;
      view.textContent = ''; view.append(back('#', '← 공부 목록'), el('p', 'sv-status', '노래 데이터를 열지 못했어요. 새로고침한 뒤 다시 잠금 해제해 보세요.'));
    }
  }
  function back(href, text) { const a = el('a', 'crumb', text); a.href = href; return a; }
  function renderMissing() { view.append(back('#songs', '← 노래 목록'), el('p', 'sv-status', '이 곡을 찾을 수 없어요.')); }

  // ---------------------------------------------------------------- 곡 목록
  function renderList(songs) {
    view.append(back('#', '← 공부 목록'));
    const head = el('div', 'sv-head'); head.append(el('span', 'eyebrow', 'JAPANESE / SONGS'), el('h1', '', '일본어 노래'));
    head.append(el('p', '', songs.length ? `${songs.length}곡 · 곡을 누르면 한 줄씩 공부할 수 있어요.` : '아직 곡이 없어요. 좋아하는 노래의 가사를 Claude에게 보내 주면 여기에 추가돼요.'));
    view.append(head);
    const groups = new Map();
    for (const s of songs) { const k = s.artist; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
    for (const [artist, list] of groups) {
      const sec = el('section', 'sv-group');
      const h = el('h2'); h.append(el('span', '', artist)); if (list[0].artistKo) h.append(el('small', '', ' ' + list[0].artistKo)); sec.append(h);
      const grid = el('div', 'song-grid');
      for (const s of list) {
        const a = el('a', 'song-card'); a.href = '#songs/' + s.id;
        const t = el('strong', '', s.title); t.lang = 'ja'; a.append(t);
        a.append(el('span', '', [s.ko, s.year].filter(Boolean).join(' · ')), el('small', '', `가사 ${s.uniq}줄 · 단어 ${s.words}개`));
        grid.append(a);
      }
      sec.append(grid); view.append(sec);
    }
  }

  // ---------------------------------------------------------------- 곡 화면
  function applyPref() {
    view.classList.toggle('no-rt', !pref.rt); view.classList.toggle('no-kr', !pref.kr); view.classList.toggle('no-ko', !pref.ko); view.classList.toggle('no-ez', !pref.ez);
    try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) {}
  }
  function chip(label, key, title) {
    const b = el('button', 'chip', label); b.type = 'button'; b.title = title; b.setAttribute('aria-pressed', String(pref[key]));
    b.addEventListener('click', () => { pref[key] = !pref[key]; b.setAttribute('aria-pressed', String(pref[key])); applyPref(); });
    return b;
  }
  function lineEl(ln, song, easy) {
    const row = el('div', 'ln');
    const sb = el('button', 'say', '🔈'); sb.type = 'button'; sb.setAttribute('aria-label', '이 줄 듣기');
    sb.setAttribute('aria-label', easy ? '쉬운 문장 듣기' : '이 줄 듣기'); sb.addEventListener('click', () => speak(ln.say));
    const body = el('div', 'lbody');
    const jp = el('p', 'lj'); jp.lang = 'ja';
    for (const t of ln.t) {
      const w = t.k !== undefined ? el('button', 'tk has') : el('span', 'tk');
      if (t.k !== undefined) { w.type = 'button'; w.addEventListener('click', e => { e.stopPropagation(); showWord(song.words[t.k]); }); }
      w.innerHTML = t.h; if (t.g) w.classList.add('g' + t.g); jp.append(w);
    }
    body.append(jp, el('p', 'lk', ln.kr), el('p', 'lt', ln.ko));
    const notes = (easy ? [['n', '가사와 달라진 점']] : [['g', '문법'], ['s', '표기'], ['c', '배경·해석']]).filter(([k]) => ln[k]);
    if (notes.length) {
      const x = el('dl', 'lx'); x.hidden = true;
      for (const [k, label] of notes) { x.append(el('dt', '', label)); x.append(html('dd', '', ln[k])); }
      const lab = easy ? '바꾼 점' : '설명'; const more = el('button', 'more', lab + ' ▾'); more.type = 'button'; more.setAttribute('aria-expanded', 'false');
      const toggle = () => { x.hidden = !x.hidden; row.classList.toggle('open', !x.hidden); more.textContent = lab + (x.hidden ? ' ▾' : ' ▴'); more.setAttribute('aria-expanded', String(!x.hidden)); };
      more.addEventListener('click', e => { e.stopPropagation(); toggle(); });
      body.addEventListener('click', e => { if (!e.target.closest('button,a')) toggle(); });
      body.append(more, x);
    } else body.addEventListener('click', e => { if (!e.target.closest('button,a')) row.classList.toggle('open'); });
    row.append(sb, body);
    if (!easy) return row;
    const box = el('div', 'ez');
    const h = el('div', 'ez-head', '쉬운 문장으로'); h.append(el('small', '', ln.span > 1 ? ` 위 ${ln.span}줄` : ' 위 1줄'));
    box.append(h, row);
    return box;
  }
  const lineEls = (ln, s) => ln.e ? [lineEl(ln, s), lineEl(ln.e, s, true)] : [lineEl(ln, s)];
  function renderSong(s) {
    view.append(back('#songs', '← 노래 목록'));
    const head = el('div', 'sv-head');
    const h1 = el('h1', '', s.title); h1.lang = 'ja';
    head.append(el('span', 'eyebrow', [s.artist, s.artistKo].filter(Boolean).join(' · ')), h1);
    const sub = [s.ko, s.year].filter(Boolean).join(' · '); if (sub) head.append(el('p', 'sv-sub', sub));
    for (const p of s.about) head.append(html('p', 'about', p));
    const yt = el('a', 'button', '▶ YouTube에서 찾기'); yt.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(s.artist + ' ' + s.title);
    yt.target = '_blank'; yt.rel = 'noopener noreferrer'; head.append(yt);
    view.append(head);
    const bar = el('div', 'sv-bar');
    bar.append(chip('후리가나', 'rt', '한자 위 읽기'), chip('한글 발음', 'kr', '줄마다 한글 발음'), chip('해석', 'ko', '끄면 줄을 눌러 확인'), chip('쉬운 문장', 'ez', '가사를 쉬운 문법으로 풀어 쓴 문장'), chip('느리게', 'slow', '음성을 천천히'));
    view.append(bar); applyPref();
    for (const sec of s.sections) {
      const box = el('section', 'sv-sec');
      box.append(el('h2', '', sec.name)); if (sec.note) box.append(html('p', 'snote', sec.note));
      if (sec.same !== undefined) {
        const ref = s.sections[sec.same];
        const b = el('button', 'same', `‘${ref.name}’과 가사가 같아요 · 펼치기`); b.type = 'button';
        b.addEventListener('click', () => { b.replaceWith(...ref.lines.flatMap(ln => lineEls(ln, s))); });
        box.append(b);
      } else for (const ln of sec.lines) box.append(...lineEls(ln, s));
      view.append(box);
    }
    if (s.words.length) {
      const box = el('section', 'sv-sec'); const d = el('details'); d.append(el('summary', '', `이 곡의 단어 ${s.words.length}개`));
      const ul = el('ul', 'wlist');
      for (const w of s.words) {
        const li = el('li'); const b = el('button', 'wbtn'); b.type = 'button';
        const j = html('span', 'wj', w.d); j.lang = 'ja'; b.append(j, el('span', 'wm', w.m));
        b.addEventListener('click', () => showWord(w)); li.append(b); ul.append(li);
      }
      d.append(ul); box.append(d); view.append(box);
    }
    if (s.notes.length) {
      const box = el('section', 'sv-sec'); box.append(el('h2', '', '노트'));
      for (const n of s.notes) { const c = el('div', 'note'); if (n.tag) c.append(el('span', 'ntag', n.tag)); c.append(el('h3', '', n.title), html('p', '', n.body)); box.append(c); }
      view.append(box);
    }
  }

  // ---------------------------------------------------------------- 단어 카드
  // 단어 카드가 열린 동안에는 뒤 페이지가 스크롤되지 않게 고정한다. 휴대폰에서 스크롤하면 주소창이 줄었다 늘며
  // 화면 아래에 붙은 카드가 함께 움직이기 때문이다. 카드 안의 긴 설명은 카드 안에서만 스크롤된다.
  let lockY = null, backdrop = null;
  function lockScroll() {
    if (lockY !== null) return;
    lockY = window.scrollY;
    Object.assign(document.body.style, { position: 'fixed', top: -lockY + 'px', left: '0', right: '0', width: '100%' });
  }
  function unlockScroll() {
    if (lockY === null) return;
    const y = lockY; lockY = null;
    Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
    window.scrollTo(0, y);
  }
  function closeSheet() {
    if (sheet) { sheet.remove(); sheet = null; }
    if (backdrop) { backdrop.remove(); backdrop = null; }
    unlockScroll();
  }
  function showWord(w) {
    if (sheet) { sheet.remove(); sheet = null; }
    sheet = el('div', 'sheet'); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', '단어 풀이');
    const top = el('div', 'sh-top');
    const j = html('div', 'sh-j', w.d); j.lang = 'ja';
    const sb = el('button', 'say', '🔈'); sb.type = 'button'; sb.setAttribute('aria-label', '단어 듣기'); sb.addEventListener('click', () => speak(w.r));
    const x = el('button', 'sh-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '닫기'); x.addEventListener('click', closeSheet);
    top.append(j, sb, x); sheet.append(top);
    sheet.append(el('p', 'sh-r', [w.r, w.kr].filter(Boolean).join(' · ')), el('p', 'sh-m', w.m));
    if (w.b) { const p = el('p', 'sh-b'); p.append('기본형 '); const s = el('span', '', w.b); s.lang = 'ja'; p.append(s); sheet.append(p); }
    if (w.w) { sheet.append(el('h3', '', '왜 이 문자?'), html('p', '', w.w)); }
    else if (w.auto) { sheet.append(el('h3', '', '기본 규칙'), el('p', '', w.auto)); }
    if (!backdrop) {
      backdrop = el('div', 'sheet-bg'); backdrop.setAttribute('aria-hidden', 'true');
      backdrop.addEventListener('click', closeSheet);
      backdrop.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
      document.body.append(backdrop);
    }
    lockScroll();
    document.body.append(sheet); x.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

  // ---------------------------------------------------------------- 잠금과 연결
  document.addEventListener('vault-unlock', () => {
    route();
    if (tileCount) getCatalog().then(c => { tileCount.textContent = c.songs.length ? `${c.songs.length}곡` : '아직 곡이 없어요'; })
      .catch(() => { tileCount.textContent = '곡 목록을 열지 못했어요'; });
  });
  document.addEventListener('vault-lock', () => {
    clear(); catalog = null; cache = new Map(); view.hidden = true; home.hidden = false;
    if (tileCount) tileCount.textContent = '';
  });
  window.addEventListener('hashchange', route);
})();
