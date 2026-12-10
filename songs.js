'use strict';
// 일본어 노래: 잠금 해제 뒤 공부 목록 안에서 열린다. 곡 데이터(songs/*.json)는 암호문이라 vault.js의
// window.vaultOpen으로 연다. 잠기면 연 내용을 모두 지운다.
// 일본어를 처음 배우는 사람을 위한 코스(2026-12-10 순서): 이야기 → 준비 ① 단어 → 준비 ② 자주 나오는 말투
// → 핵심 소절(단계마다 퀴즈) → 본문 구간별 학습(가사 모든 줄, 구간마다 퀴즈) → 따라 부르기(구간별 → 전체).
// 화면용 HTML 조각(h·tip·scene·body·outro)은 build.py가 이스케이프해 만든 것이다.
(() => {
  const $ = id => document.getElementById(id);
  const home = $('homeView'), view = $('songsView'), tileCount = document.querySelector('#tileSongs .songs-count');
  if (!home || !view) return;
  const PROG = 'songs-prog', SING = 'songs-sing', HIDE = 'songs-hide';
  let catalog = null, cache = new Map(), run = 0;
  try { localStorage.removeItem('songs-view'); } catch (e) {}

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function html(tag, cls, h) { const e = el(tag, cls); e.innerHTML = h; return e; }
  function ja(tag, cls, h) { const e = html(tag, cls, h); e.lang = 'ja'; return e; }
  function btn(cls, text, fn, label) { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); if (fn) b.addEventListener('click', fn); return b; }
  function link(cls, text, href) { const a = el('a', cls, text); a.href = href; return a; }
  const unlocked = () => !$('workspace').hidden && typeof window.vaultOpen === 'function';
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const yt = (s, cls, text) => { const a = el('a', cls, text); a.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(s.artist + ' ' + s.title); a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };

  async function open(name) {
    const r = await fetch('./songs/' + name, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 404) return null;
    if (!r.ok) throw Error('HTTP ' + r.status);
    return window.vaultOpen(await r.json(), 'songs');
  }
  async function getCatalog() { if (!catalog) catalog = (await open('catalog.json')) || { songs: [] }; return catalog; }
  async function getSong(id) { if (!cache.has(id)) cache.set(id, await open(id + '.json')); return cache.get(id); }

  // ---------------------------------------------------------------- 곡 데이터 다듬기
  // 소절·가사 줄·단어·쉬운 문장을 퀴즈에서 같은 모양({h, kr, ko, say, chunks})으로 쓴다.
  const parts = s => s.sections.map((sec, i) => ({ sec, i })).filter(x => x.sec.same === undefined);
  const phItem = ph => ({ h: ph.chunks.map(c => c.h).join(''), kr: ph.kr, ko: ph.ko, say: ph.say, chunks: ph.chunks });
  const lnItem = ln => ({ h: ln.h, kr: ln.kr, ko: ln.ko, say: ln.say, chunks: ln.k || [] });
  const vocabAll = s => s.course.vocab.flatMap(g => g.words);
  const meaningful = c => c.ko.length > 1 && !c.ko.startsWith('(');

  // ---------------------------------------------------------------- 진도 (곡마다)
  function loadProg() { try { return JSON.parse(localStorage.getItem(PROG) || '{}') || {}; } catch (e) { return {}; } }
  function prog(id) {
    const p = loadProg()[id] || {};
    for (const k of ['seen', 'quiz', 'vseen', 'tseen', 'part']) p[k] = p[k] || {};
    return p;
  }
  function saveProg(id, fn) { const all = loadProg(); const p = prog(id); fn(p); all[id] = p; try { localStorage.setItem(PROG, JSON.stringify(all)); } catch (e) {} }
  function tasks(s) {  // 곡 처음 화면의 길: [키, 제목, 설명, 주소, 끝났나, 상태 글]
    const p = prog(s.id), base = '#songs/' + s.id, c = s.course;
    const out = [['story', '이야기 먼저', '노래가 무슨 이야기인지 한국어로 먼저 알아봐요', base + '/story', !!p.story, p.story ? '' : '1분']];
    const group = (key, name, desc, list, seen, score, path) => {
      const n = list.length, k = list.filter((_, i) => seen[i]).length, first = list.findIndex((_, i) => !seen[i]), done = score !== undefined;
      out.push([key, name, desc, done || first >= 0 ? `${base}/${path}/${done ? 1 : first + 1}` : `${base}/${path}/quiz`,
        done, done ? `퀴즈 ${score}점` : k ? `${k}/${n}` : '']);
    };
    group('vocab', '준비 ① 단어 먼저', `노래의 핵심 단어 ${vocabAll(s).length}개를 카드로 익히고 퀴즈로 확인해요`, c.vocab, p.vseen, p.vquiz, 'vocab');
    group('talk', '준비 ② 자주 나오는 말투', `노래에 자주 나오는 말투 ${c.talk.length}개를 쉬운 문장으로 먼저 연습해요`, c.talk, p.tseen, p.tquiz, 'talk');
    c.steps.forEach((st, si) => {
      const n = st.phrases.length, seen = st.phrases.filter((_, i) => p.seen[si + '-' + i]).length, q = p.quiz[si], done = q !== undefined;
      const first = st.phrases.findIndex((_, i) => !p.seen[si + '-' + i]);
      out.push(['step' + si, `핵심 소절 ${si + 1} · ${st.title}`, `꼭 기억할 소절 ${n}개를 배우고 퀴즈로 확인해요`,
        done || first >= 0 ? `${base}/step/${si + 1}/${done ? 1 : first + 1}` : `${base}/quiz/${si + 1}`,
        done, done ? `퀴즈 ${q}점` : seen ? `${seen}/${n} 소절` : '']);
    });
    const ps = parts(s), pd = ps.filter((_, k) => p.part[k] !== undefined).length, pn = ps.findIndex((_, k) => p.part[k] === undefined);
    out.push(['parts', '본문 구간별 학습', `노래 처음부터 끝까지 구간 ${ps.length}개를 한 줄씩 배워요`,
      `${base}/part/${pn < 0 ? 1 : pn + 1}`, pn < 0, pd ? `${pd}/${ps.length} 구간` : '']);
    const sp = p.singPart || 0, sn = s.sections.length;
    out.push(['sing', '따라 부르기', '구간별로 불러 본 뒤 노래 전체를 불러요',
      p.sing || sp >= sn ? base + '/sing' : `${base}/sing/${sp + 1}`, !!p.sing, !p.sing && sp ? `${sp}/${sn} 구간` : '']);
    return out;
  }

  // ---------------------------------------------------------------- 음성
  let voice = null;
  function pickVoice() { const vs = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang)); voice = vs.find(v => /Kyoko|O-ren|Google/i.test(v.name)) || vs[0] || null; }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }
  function utter(text, slow) { const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; if (voice) u.voice = voice; u.rate = slow ? 0.6 : 0.95; return u; }
  const canSpeak = () => { if ('speechSynthesis' in window) return true; alert('이 브라우저는 음성 듣기를 지원하지 않아요.'); return false; };
  function speak(text, slow) { if (!canSpeak()) return; speechSynthesis.cancel(); speechSynthesis.speak(utter(text, slow)); }
  function speakAll(texts, mark) {  // 여러 줄을 차례로. mark(i)로 지금 읽는 줄을 표시한다(-1 = 끝)
    if (!canSpeak()) return;
    speechSynthesis.cancel();
    texts.forEach((t, i) => {
      const u = utter(t);
      u.onstart = () => mark(i);
      if (i === texts.length - 1) u.onend = () => mark(-1);
      speechSynthesis.speak(u);
    });
  }
  function plays(text) {
    const box = el('div', 'plays');
    box.append(btn('play', '🔈 듣기', () => speak(text)), btn('play', '🐢 천천히', () => speak(text, true)));
    return box;
  }

  // ---------------------------------------------------------------- 화면 전환
  function clear() { run++; view.textContent = ''; view.className = 'songs'; if ('speechSynthesis' in window) speechSynthesis.cancel(); }
  async function route() {
    if (!unlocked()) return;
    const m = location.hash.match(/^#songs(?:\/([a-z0-9-]+)(?:\/([a-z0-9/]+))?)?$/);
    clear();
    if (!m) { view.hidden = true; home.hidden = false; return; }
    home.hidden = true; view.hidden = false; window.scrollTo(0, 0);
    const my = run;
    view.append(el('p', 'sv-status', '여는 중…'));
    try {
      if (!m[1]) { const c = await getCatalog(); if (my !== run) return; view.textContent = ''; renderList(c.songs); return; }
      const s = await getSong(m[1]); if (my !== run) return; view.textContent = '';
      if (!s || !s.course || !s.course.vocab) { view.append(link('crumb', '← 노래 목록', '#songs'), el('p', 'sv-status', '이 곡을 찾을 수 없어요.')); return; }
      const sub = m[2] || '';
      let r;
      if (!sub) renderSong(s);
      else if (sub === 'story') renderStory(s);
      else if (sub === 'words') location.replace(`#songs/${s.id}/vocab/1`);  // 예전 단어장 주소
      else if (sub === 'vocab/quiz') renderVocabQuiz(s);
      else if ((r = sub.match(/^vocab\/(\d+)$/))) renderVocab(s, +r[1] - 1);
      else if (sub === 'talk/quiz') renderTalkQuiz(s);
      else if ((r = sub.match(/^talk\/(\d+)$/))) renderTalk(s, +r[1] - 1);
      else if ((r = sub.match(/^step\/(\d+)\/(\d+)$/))) renderPhrase(s, +r[1] - 1, +r[2] - 1);
      else if ((r = sub.match(/^quiz\/(\d+)$/))) renderStepQuiz(s, +r[1] - 1);
      else if ((r = sub.match(/^part\/(\d+)\/quiz$/))) renderPartQuiz(s, +r[1] - 1);
      else if ((r = sub.match(/^part\/(\d+)$/))) renderPart(s, +r[1] - 1);
      else if (sub === 'sing') renderSing(s);
      else if ((r = sub.match(/^sing\/(\d+)$/))) renderSingPart(s, +r[1] - 1);
      else location.replace('#songs/' + s.id);
    } catch (e) {
      if (my !== run) return;
      view.textContent = ''; view.append(link('crumb', '← 공부 목록', '#'), el('p', 'sv-status', '노래 데이터를 열지 못했어요. 새로고침한 뒤 다시 잠금 해제해 보세요.'), el('p', 'hint', '오류 내용: ' + (e && e.message || e)));
    }
  }
  const toSong = s => { const a = link('crumb', '← ', '#songs/' + s.id); const t = el('span', '', s.title); t.lang = 'ja'; a.append(t); return a; };
  function title(eyebrow, h, sub) {
    const head = el('div', 'sv-head');
    if (eyebrow) head.append(el('span', 'eyebrow', eyebrow));
    head.append(el('h1', '', h)); if (sub) head.append(el('p', 'sv-sub', sub));
    return head;
  }
  function navRow(prev, next) {
    const r = el('div', 'navrow');
    r.append(prev ? link('button', prev[1], prev[0]) : el('span'));
    if (next) r.append(link('button primary', next[1], next[0]));
    return r;
  }
  // 단계 머리: 이름 + 번호 점(count개, at번째가 지금). quizHref가 있으면 끝에 퀴즈 점(at === count일 때 켜짐)
  function stageHead(name, count, at, href, quizHref, goal) {
    const box = el('div', 'stephead');
    const top = el('div', 'sh-row'); top.append(el('span', 'eyebrow', name));
    const dots = el('nav', 'dots'); dots.setAttribute('aria-label', name);
    const dot = (cls, text, h, on) => { const d = link('dot' + cls + (on ? ' on' : ''), text, h); if (on) d.setAttribute('aria-current', 'step'); dots.append(d); };
    for (let i = 0; i < count; i++) dot('', String(i + 1), href(i), i === at);
    if (quizHref) dot(' q', '퀴즈', quizHref, at === count);
    top.append(dots); box.append(top);
    if (goal) box.append(el('p', 'goal', '🎯 ' + goal));
    return box;
  }

  // ---------------------------------------------------------------- 곡 목록
  function renderList(songs) {
    view.append(link('crumb', '← 공부 목록', '#'));
    view.append(title('JAPANESE / SONGS', '일본어 노래', songs.length ? '좋아하는 노래로 일본어를 처음부터 배워요. 히라가나를 몰라도 괜찮아요.' : '아직 곡이 없어요. 좋아하는 노래의 가사를 Claude에게 보내 주면 여기에 추가돼요.'));
    const grid = el('div', 'song-grid');
    for (const s of songs) {
      const a = el('a', 'song-card'); a.href = '#songs/' + s.id;
      const t = el('strong', '', s.title); t.lang = 'ja';
      a.append(el('span', 'sc-artist', [s.artist, s.artistKo].filter(Boolean).join(' · ')), t, el('span', '', [s.ko, s.year].filter(Boolean).join(' · ')));
      a.append(el('small', '', `단어 ${s.vocab}개 · 말투 ${s.talk}개 · 소절 ${s.phrases}개 · 가사 ${s.uniq}줄`));
      grid.append(a);
    }
    view.append(grid);
  }

  // ---------------------------------------------------------------- 곡 처음: 배울 길
  function renderSong(s) {
    view.append(link('crumb', '← 노래 목록', '#songs'));
    const head = title([s.artist, s.artistKo].filter(Boolean).join(' · '), s.title, [s.ko, s.year].filter(Boolean).join(' · '));
    head.querySelector('h1').lang = 'ja';
    view.append(head);
    const list = tasks(s), done = list.filter(t => t[4]).length, next = list.find(t => !t[4]);
    const pb = el('div', 'pbar'); const tr = el('div', 'track'); const fill = el('div'); fill.style.width = (done / list.length * 100) + '%'; tr.append(fill);
    pb.append(tr, el('small', '', done === list.length ? '모두 끝냈어요! 따라 부르기로 복습해 보세요.' : `${list.length}개 중 ${done}개 끝냄`));
    view.append(pb);
    const ol = el('ol', 'path');
    list.forEach(([key, name, desc, href, ok, state], i) => {
      const isNext = next && next[0] === key;
      const li = el('li'); const a = el('a', 'step' + (ok ? ' done' : '') + (isNext ? ' next' : '')); a.href = href;
      a.append(el('span', 'pn', ok ? '✓' : String(i + 1)));
      const body = el('span', 'pb'); body.append(el('strong', '', name), el('span', '', desc)); a.append(body);
      if (isNext) a.append(el('span', 'pt go', state && !ok && state !== '1분' ? '이어서 →' : '시작 →'));
      else if (state) a.append(el('span', 'pt', state));
      li.append(a); ol.append(li);
    });
    view.append(ol, yt(s, 'button yt', '▶ YouTube에서 노래 찾기'));
  }

  // ---------------------------------------------------------------- ① 이야기
  function renderStory(s) {
    saveProg(s.id, p => { p.story = 1; });
    view.append(toSong(s), title('이야기 먼저', '무슨 노래일까요?', '가사를 배우기 전에, 노래가 하는 이야기를 한국어로 먼저 읽어 봐요.'));
    const box = el('div', 'story');
    for (const c of s.course.story) {
      const card = el('div', 'st-card');
      card.append(el('span', 'st-icon', c.icon || '•'));
      const b = el('div'); b.append(el('h2', '', c.title), html('p', '', c.body)); card.append(b);
      box.append(card);
    }
    view.append(box);
    if (s.course.outro) view.append(html('p', 'outro', s.course.outro));
    view.append(navRow(null, [`#songs/${s.id}/vocab/1`, '준비 ① 단어 먼저 →']));
  }

  // ---------------------------------------------------------------- ② 준비: 단어 먼저
  function wordChip(w) {
    const b = btn('wchip', undefined, () => speak(w.say), `${w.ko}, 듣기`);
    b.append(ja('span', 'wj', w.h), el('span', 'wk', w.kr), el('span', 'wm', w.ko));
    return b;
  }
  const vocabHead = (s, at) => { const gs = s.course.vocab, base = `#songs/${s.id}/vocab/`;
    return stageHead('준비 ① 단어 먼저', gs.length, at, i => base + (i + 1), base + 'quiz', at === 0 ? `가사에 나오는 단어 ${vocabAll(s).length}개를 먼저 눈과 귀에 익혀요.` : ''); };
  function renderVocab(s, gi) {
    const gs = s.course.vocab, g = gs[gi], base = `#songs/${s.id}/vocab/`;
    if (!g) { location.replace('#songs/' + s.id); return; }
    saveProg(s.id, p => { p.vseen[gi] = 1; });
    view.append(toSong(s), vocabHead(s, gi));
    const box = el('section', 'mini vocab');
    const head = el('div', 'sh-row'); head.append(el('h2', '', g.title));
    let hide = false; try { hide = localStorage.getItem(HIDE) === '1'; } catch (e) {}
    const grid = el('div', 'wchips' + (hide ? ' hide' : ''));
    const tg = btn('chip', '뜻 가리기', () => {
      hide = !hide; tg.setAttribute('aria-pressed', String(hide)); grid.classList.toggle('hide', hide);
      grid.querySelectorAll('.show').forEach(x => x.classList.remove('show'));
      try { localStorage.setItem(HIDE, hide ? '1' : '0'); } catch (e) {}
    });
    tg.setAttribute('aria-pressed', String(hide)); head.append(tg); box.append(head);
    for (const w of g.words) { const c = wordChip(w); c.addEventListener('click', () => c.classList.add('show')); grid.append(c); }
    box.append(grid, el('p', 'hint', '카드를 누르면 소리가 나요. 뜻을 가리고 떠올려 본 뒤 눌러서 확인해도 좋아요.'));
    view.append(box);
    const last = gi === gs.length - 1;
    view.append(navRow(gi > 0 ? [base + gi, '← 이전'] : null, last ? [base + 'quiz', '단어 퀴즈 →'] : [base + (gi + 2), '다음 묶음 →']));
  }
  function renderVocabQuiz(s) {
    const all = vocabAll(s), base = `#songs/${s.id}/vocab/`;
    const groupOf = w => s.course.vocab.findIndex(g => g.words.includes(w));
    const qs = shuffle(all).slice(0, 10).map((w, i) => ({
      type: i % 2 ? 'pick' : 'meaning', it: w, opts: pickOpts(w, all, i % 2 ? 'h' : 'ko'),
      back: [s.course.vocab[groupOf(w)].title, base + (groupOf(w) + 1)] }));
    view.append(toSong(s), vocabHead(s, s.course.vocab.length));
    runQuiz(qs, pct => saveProg(s.id, p => { p.vquiz = Math.max(p.vquiz || 0, pct); }), [`#songs/${s.id}/talk/1`, '준비 ② 말투로 →']);
  }

  // ---------------------------------------------------------------- ③ 준비: 자주 나오는 말투
  function sayRow(it, label) {
    const r = el('div', 'use-row');
    const t = el('div'); t.append(ja('p', 'uj', it.h), el('p', 'uk', it.kr), el('p', 'um', it.ko));
    r.append(t, btn('say', '🔈', () => speak(it.say), label));
    return r;
  }
  const talkHead = (s, at) => { const ts = s.course.talk, base = `#songs/${s.id}/talk/`;
    return stageHead('준비 ② 자주 나오는 말투', ts.length, at, i => base + (i + 1), base + 'quiz', at === 0 ? '노래에 몇 번이고 나오는 말끝이에요. 쉬운 문장으로 먼저 익히면 가사가 훨씬 잘 들려요.' : ''); };
  function renderTalk(s, ti) {
    const ts = s.course.talk, t = ts[ti], base = `#songs/${s.id}/talk/`;
    if (!t) { location.replace('#songs/' + s.id); return; }
    saveProg(s.id, p => { p.tseen[ti] = 1; });
    view.append(toSong(s), talkHead(s, ti));
    const card = el('section', 'ph talk');
    card.append(el('h1', 'ph-ko', t.title));
    const look = el('p', 'look'); look.append(el('span', '', '이런 모양을 찾아요'), ja('b', '', t.look)); card.append(look);
    card.append(html('p', 'scene', t.body));
    view.append(card);
    const ez = el('section', 'mini rows'); ez.append(el('h2', '', '① 쉬운 문장으로 먼저'));
    for (const e of t.easy) ez.append(sayRow(e, '쉬운 문장 듣기'));
    view.append(ez);
    const sg = el('section', 'mini rows'); sg.append(el('h2', '', '② 노래에서는'));
    for (const ln of t.lines) sg.append(sayRow(ln, '가사 줄 듣기'));
    view.append(sg);
    if (t.lesson) { const a = link('button lesson', `📘 기초 일본어 ${t.lesson}강에서 더 보기`, './japanese/#l' + t.lesson); a.target = '_blank'; a.rel = 'noopener'; view.append(a); }
    const last = ti === ts.length - 1;
    view.append(navRow(ti > 0 ? [base + ti, '← 이전'] : null, last ? [base + 'quiz', '말투 퀴즈 →'] : [base + (ti + 2), '다음 말투 →']));
  }
  function renderTalkQuiz(s) {
    const ts = s.course.talk, base = `#songs/${s.id}/talk/`;
    const pool = ts.flatMap(t => t.easy.concat(t.lines)), qs = [];
    ts.forEach((t, ti) => {
      const back = [t.title, base + (ti + 1)], e = shuffle(t.easy), ln = shuffle(t.lines)[0];
      qs.push({ type: 'meaning', it: e[0], opts: pickOpts(e[0], pool, 'ko'), back });
      if (e[1]) qs.push({ type: 'listen', it: e[1], opts: pickOpts(e[1], pool, 'say'), back });
      if (ln) qs.push({ type: 'meaning', it: ln, opts: pickOpts(ln, pool, 'ko'), back, ask: '노래의 이 줄은 무슨 뜻일까요?' });
    });
    view.append(toSong(s), talkHead(s, ts.length));
    runQuiz(shuffle(qs), pct => saveProg(s.id, p => { p.tquiz = Math.max(p.tquiz || 0, pct); }), [`#songs/${s.id}/step/1/1`, '핵심 소절로 →']);
  }

  // ---------------------------------------------------------------- ④ 핵심 소절
  function chunkEl(c) {
    const b = btn('chunk', undefined, () => speak(c.say), `${c.ko}, 듣기`);
    b.append(ja('span', 'cj', c.h), el('span', 'ck', c.kr), el('span', 'cm', c.ko));
    return b;
  }
  function lettersEl(ph, notes) {
    const d = el('details', 'letters');
    d.append(el('summary', '', '🔤 글자 하나씩 읽어 보기'));
    d.append(el('p', 'hint', '한자 위의 작은 글자(후리가나)가 읽는 법이에요. 글자를 누르면 소리가 나요.'));
    const used = new Set();
    for (const c of ph.chunks) {
      const row = el('div', 'lrow');
      for (const u of c.ls) {
        const kana = u.k.map(k => k[0]).join('');
        const t = btn('ltile' + (u.j !== kana ? ' kanji' : ''), undefined, () => speak(kana), `${u.j} 듣기`);
        const big = el('span', 'lj', u.j); big.lang = 'ja'; t.append(big);
        const ks = el('span', 'lks');
        for (const [k, h, note] of u.k) {
          const one = el('span', 'lk' + (note ? ' mark' : ''));
          if (u.j !== k) { const kk = el('span', 'lkk', k); kk.lang = 'ja'; one.append(kk); }
          one.append(el('span', 'lkh', h)); ks.append(one);
          if (note) used.add(note);
        }
        t.append(ks); row.append(t);
      }
      d.append(row);
    }
    if (used.size) {
      const ul = el('ul', 'lnotes');
      for (const k of used) if (notes[k]) ul.append(el('li', '', notes[k]));
      d.append(el('p', 'hint', '색칠한 소리는 이렇게 읽어요'), ul);
    }
    return d;
  }
  const stepHead = (s, si, at) => { const st = s.course.steps[si];
    return stageHead(`핵심 소절 ${si + 1} · ${st.title}`, st.phrases.length, at, i => `#songs/${s.id}/step/${si + 1}/${i + 1}`, `#songs/${s.id}/quiz/${si + 1}`, at === 0 ? st.goal : ''); };
  function renderPhrase(s, si, pi) {
    const st = s.course.steps[si];
    if (!st || !st.phrases[pi]) { location.replace('#songs/' + s.id); return; }
    const ph = st.phrases[pi], base = '#songs/' + s.id;
    saveProg(s.id, p => { p.seen[si + '-' + pi] = 1; });
    view.append(toSong(s), stepHead(s, si, pi));
    const card = el('section', 'ph');
    if (ph.where) card.append(el('p', 'where', '📍 ' + ph.where));
    card.append(el('h1', 'ph-ko', ph.ko));
    if (ph.scene) card.append(html('p', 'scene', ph.scene));
    card.append(plays(ph.say));
    const ch = el('div', 'chunks'); for (const c of ph.chunks) ch.append(chunkEl(c)); card.append(ch);
    card.append(el('p', 'hint', '덩어리를 누르면 그 부분만 들을 수 있어요'));
    const full = el('p', 'fullkr'); full.append(el('span', '', '이어서 읽으면 '), el('b', '', ph.kr)); card.append(full);
    view.append(card);
    const tip = el('section', 'tip'); tip.append(el('h2', '', '💡 알아 두면 좋아요'), html('p', '', ph.tip)); view.append(tip);
    if (ph.words.length) {
      const w = el('section', 'mini'); w.append(el('h2', '', '📒 이 소절의 단어'));
      const g = el('div', 'wchips'); for (const x of ph.words) g.append(wordChip(x)); w.append(g); view.append(w);
    }
    if (ph.use) {
      const u = el('section', 'mini use'); u.append(el('h2', '', '🗣️ 일상에서 써 보기'), sayRow(ph.use, '써 보기 문장 듣기')); view.append(u);
    }
    view.append(lettersEl(ph, s.letterNotes || {}));
    const last = pi === st.phrases.length - 1;
    view.append(navRow(pi > 0 ? [`${base}/step/${si + 1}/${pi}`, '← 이전'] : null,
      last ? [`${base}/quiz/${si + 1}`, '퀴즈 풀기 →'] : [`${base}/step/${si + 1}/${pi + 2}`, '다음 소절 →']));
  }
  function renderStepQuiz(s, si) {
    const st = s.course.steps[si];
    if (!st) { location.replace('#songs/' + s.id); return; }
    const all = s.course.steps.flatMap(x => x.phrases).map(phItem), back = i => [st.phrases[i].ko, `#songs/${s.id}/step/${si + 1}/${i + 1}`];
    const qs = [];
    st.phrases.forEach((ph, i) => {
      const it = phItem(ph);
      qs.push(i % 2 ? { type: 'listen', it, opts: pickOpts(it, all, 'say'), back: back(i) } : { type: 'meaning', it, opts: pickOpts(it, all, 'ko'), back: back(i), ask: '이 소절은 무슨 뜻일까요?' });
      qs.push({ type: 'order', it, back: back(i) });
    });
    const chunks = all.flatMap(p => p.chunks).filter(meaningful);
    for (const c of shuffle(st.phrases.flatMap(p => p.chunks).filter(meaningful)).slice(0, 2)) {
      const i = st.phrases.findIndex(p => p.chunks.includes(c));
      qs.push({ type: 'meaning', it: c, opts: pickOpts(c, chunks, 'ko'), back: back(i), ask: '이 말은 무슨 뜻일까요?' });
    }
    view.append(toSong(s), stepHead(s, si, st.phrases.length));
    const nextStep = s.course.steps[si + 1];
    runQuiz(shuffle(qs), pct => saveProg(s.id, p => { p.quiz[si] = Math.max(p.quiz[si] || 0, pct); }),
      nextStep ? [`#songs/${s.id}/step/${si + 2}/1`, `핵심 소절 ${si + 2}로 →`] : [`#songs/${s.id}/part/1`, '본문 학습으로 →']);
  }

  // ---------------------------------------------------------------- ⑤ 본문 구간별 학습
  const partHead = (s, k, quiz) => { const ps = parts(s);
    return stageHead(`본문 구간별 학습 · ${k + 1}/${ps.length}`, ps.length, quiz ? -1 : k, i => `#songs/${s.id}/part/${i + 1}`); };
  function renderPart(s, k) {
    const ps = parts(s), x = ps[k];
    if (!x) { location.replace('#songs/' + s.id); return; }
    view.append(toSong(s), partHead(s, k, false));
    const again = s.sections.filter(sec => sec.same === x.i).map(sec => sec.name);
    view.append(title('', x.sec.name, again.length ? `이 구간은 뒤에서 한 번 더 나와요(${again.join(', ')}). 여기서 한 번만 배우면 돼요.` : ''));
    const list = el('div', 'plines');
    x.sec.lines.forEach((ln, li) => {
      const card = el('section', 'pl' + (ln.rep ? ' rep' : ''));
      const top = el('div', 'pl-top');
      top.append(el('span', 'pl-n', ln.core ? '★' : String(li + 1)), el('p', 'pl-ko', ln.ko));
      const pb = el('div', 'pl-play'); pb.append(btn('say', '🔈', () => speak(ln.say), '이 줄 듣기'), btn('say', '🐢', () => speak(ln.say, true), '이 줄 천천히 듣기'));
      top.append(pb); card.append(top);
      if (ln.rep) card.append(ja('p', 'pl-j', ln.h), el('p', 'pl-kr', ln.kr), el('p', 'hint', '↺ 앞에서 배운 줄이에요'));
      else { const ch = el('div', 'chunks'); for (const c of ln.k) ch.append(chunkEl(c)); card.append(ch); }
      list.append(card);
    });
    view.append(list, el('p', 'hint', '덩어리를 누르면 그 부분만, 🔈를 누르면 한 줄을 통째로 들어요. ★는 핵심 소절에서 배운 줄이에요.'));
    view.append(navRow(k > 0 ? [`#songs/${s.id}/part/${k}`, '← 이전 구간'] : null, [`#songs/${s.id}/part/${k + 1}/quiz`, '구간 퀴즈 →']));
  }
  function renderPartQuiz(s, k) {
    const ps = parts(s), x = ps[k];
    if (!x) { location.replace('#songs/' + s.id); return; }
    const pool = ps.flatMap(p => p.sec.lines.filter(l => !l.rep)).map(lnItem), back = [x.sec.name, `#songs/${s.id}/part/${k + 1}`];
    const fresh = x.sec.lines.filter(l => !l.rep).map(lnItem), src = fresh.length ? fresh : x.sec.lines.map(lnItem), qs = [];
    src.forEach((it, i) => qs.push(i % 2 ? { type: 'listen', it, opts: pickOpts(it, pool, 'say'), back }
      : { type: 'meaning', it, opts: pickOpts(it, pool, 'ko'), back, ask: '이 줄은 무슨 뜻일까요?' }));
    for (const it of shuffle(src.filter(l => l.chunks.length >= 2 && l.chunks.length <= 6)).slice(0, 2)) qs.push({ type: 'order', it, back });
    const chunks = pool.flatMap(p => p.chunks).filter(meaningful);
    for (const c of shuffle(src.flatMap(p => p.chunks).filter(meaningful)).slice(0, 2))
      qs.push({ type: 'meaning', it: c, opts: pickOpts(c, chunks, 'ko'), back, ask: '이 말은 무슨 뜻일까요?' });
    view.append(toSong(s), partHead(s, k, true), title('', x.sec.name + ' · 퀴즈'));
    const nx = ps[k + 1];
    runQuiz(shuffle(qs).slice(0, 10), pct => saveProg(s.id, p => { p.part[k] = Math.max(p.part[k] || 0, pct); }),
      nx ? [`#songs/${s.id}/part/${k + 2}`, '다음 구간 →'] : [`#songs/${s.id}/sing/1`, '따라 부르기로 →']);
  }

  // ---------------------------------------------------------------- 퀴즈 (모든 단계가 같이 쓴다)
  // 문제: {type: meaning(일본어 → 뜻) | pick(뜻 → 일본어) | listen(듣고 고르기) | order(덩어리 순서), it, opts, back: [다시 볼 곳, 주소], ask}
  // 정답 + 겹치지 않는 오답 2개. key = 보기에 보이는 것. 문제에 보이는 것(일본어·뜻·소리)이 정답과 같은 말은
  // 오답으로 쓰지 않는다(같은 ものに가 '것이'·'것으로' 둘 다 정답이 되는 일을 막는다).
  const PROMPT = { ko: 'h', h: 'ko', say: 'say' };
  function pickOpts(right, pool, field) {
    const pr = PROMPT[field], opts = [right], seen = new Set([right[field]]);
    for (const x of shuffle(pool)) {
      if (opts.length >= 3) break;
      if (!seen.has(x[field]) && x[pr] !== right[pr]) { seen.add(x[field]); opts.push(x); }
    }
    return shuffle(opts);
  }
  function runQuiz(qs, save, next) {
    const my = run, missed = new Map();
    let at = 0, right = 0;
    const box = el('section', 'quiz'); view.append(box);
    const choose = (opts, label, isRight, done) => {
      const g = el('div', 'opts');
      opts.forEach(o => {
        const b = btn('opt', undefined, () => {
          if (g.dataset.done) return; g.dataset.done = 1;
          const ok = isRight(o); b.classList.add(ok ? 'ok' : 'no');
          if (!ok) g.children[opts.findIndex(isRight)].classList.add('ok');
          done(ok);
        });
        label(b, o); g.append(b);
      });
      return g;
    };
    const jaOpt = (b, o) => b.append(ja('span', 'oj', o.h), el('span', 'okr', o.kr));
    const show = () => {
      if (my !== run) return;
      box.textContent = '';
      if (at >= qs.length) return finish();
      const q = qs[at], it = q.it;
      const bar = el('div', 'qbar'); const tr = el('div', 'track'); const f = el('div'); f.style.width = (at / qs.length * 100) + '%'; tr.append(f);
      bar.append(tr, el('small', '', `${at + 1} / ${qs.length}`)); box.append(bar);
      const fb = el('div', 'qfb'); fb.setAttribute('aria-live', 'polite');
      const answered = ok => {
        if (ok) right++; else if (q.back) missed.set(q.back[1], q.back[0]);
        fb.className = 'qfb ' + (ok ? 'ok' : 'no');
        fb.append(el('strong', '', ok ? '맞았어요! 🎉' : '아쉬워요. 정답은'));
        const a = el('div', 'qans'); a.append(ja('span', 'qaj', it.h), el('span', 'qak', it.kr), el('span', 'qam', it.ko));
        fb.append(a);
        const nx = btn('button primary', at + 1 < qs.length ? '다음 문제 →' : '결과 보기 →', () => { at++; show(); window.scrollTo(0, 0); });
        fb.append(nx); speak(it.say);
        nx.focus({ preventScroll: true }); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      if (q.type === 'meaning') {
        box.append(el('p', 'qq', q.ask || '무슨 뜻일까요?'));
        const p = el('div', 'qprompt'); const t = el('div');
        t.append(ja('p', 'qj', it.h), el('p', 'qk', it.kr)); p.append(t, btn('say', '🔈', () => speak(it.say), '듣기'));
        box.append(p, choose(q.opts, (b, o) => { b.textContent = o.ko; }, o => o.ko === it.ko, answered));
      } else if (q.type === 'pick') {
        box.append(el('p', 'qq', '이 뜻의 일본어를 골라 보세요'), el('p', 'qmean', '“' + it.ko + '”'));
        box.append(choose(q.opts, jaOpt, o => o.h === it.h, answered));
      } else if (q.type === 'listen') {
        box.append(el('p', 'qq', '잘 듣고, 들린 말을 골라 보세요'));
        const p = el('div', 'qprompt center'); p.append(btn('play big', '🔈 듣기', () => speak(it.say)), btn('play', '🐢 천천히', () => speak(it.say, true)));
        box.append(p, choose(q.opts, jaOpt, o => o.say === it.say, answered));
        speak(it.say);
      } else {
        box.append(el('p', 'qq', '덩어리를 차례로 눌러 이 뜻의 줄을 만들어 보세요'), el('p', 'qmean', '“' + it.ko + '”'));
        const ans = el('div', 'order-ans'), pool = el('div', 'order-pool'), picked = [];
        let order = shuffle(it.chunks.map((c, i) => i));
        if (order.every((v, i) => v === i)) order = order.slice(1).concat(order[0]);
        const paint = () => {
          ans.textContent = ''; pool.textContent = '';
          if (!picked.length) ans.append(el('span', 'empty', '여기에 차례로 놓여요'));
          picked.forEach((ci, k) => ans.append(chunkMini(it.chunks[ci], () => { if (ans.dataset.done) return; picked.splice(k, 1); paint(); })));
          for (const ci of order) if (!picked.includes(ci)) pool.append(chunkMini(it.chunks[ci], () => {
            if (ans.dataset.done) return;
            picked.push(ci); paint();
            if (picked.length === it.chunks.length) {
              ans.dataset.done = 1;
              const ok = picked.every((v, i) => it.chunks[v].say === it.chunks[i].say);
              ans.classList.add(ok ? 'ok' : 'no'); answered(ok);
            }
          }));
        };
        paint(); box.append(ans, pool);
      }
      box.append(fb);
    };
    const finish = () => {
      const pct = qs.length ? Math.round(right / qs.length * 100) : 100;
      save(pct);
      box.append(el('p', 'qscore', pct >= 80 ? '🎉' : pct >= 50 ? '👍' : '💪'));
      box.append(el('h2', 'qres', `${qs.length}문제 중 ${right}개 맞혔어요`));
      box.append(el('p', 'qmsg', pct >= 80 ? '거의 다 익혔어요. 다음으로 가 볼까요?' : '틀린 곳을 한 번 더 보고 다시 풀어 봐요.'));
      if (missed.size) {
        const ul = el('ul', 'missed');
        for (const [href, name] of missed) { const li = el('li'); li.append(link('', '↺ ' + name, href)); ul.append(li); }
        box.append(el('p', 'hint', '다시 볼 곳'), ul);
      }
      const r = el('div', 'navrow');
      r.append(btn('button', '다시 풀기', route), link('button primary', next[1], next[0]));
      box.append(r);
    };
    show();
  }
  function chunkMini(c, fn) { const b = btn('cmini', undefined, fn); b.append(ja('span', 'cj', c.h), el('span', 'ck', c.kr)); return b; }

  // ---------------------------------------------------------------- ⑥ 따라 부르기 (구간별 → 전체)
  function singBar(extra) {
    const pref = { jp: true, ko: true };
    try { Object.assign(pref, JSON.parse(localStorage.getItem(SING) || '{}')); } catch (e) {}
    const apply = () => { view.classList.toggle('no-jp', !pref.jp); view.classList.toggle('no-tr', !pref.ko); try { localStorage.setItem(SING, JSON.stringify(pref)); } catch (e) {} };
    const chip = (label, key) => { const b = btn('chip', label, () => { pref[key] = !pref[key]; b.setAttribute('aria-pressed', String(pref[key])); apply(); }); b.setAttribute('aria-pressed', String(pref[key])); return b; };
    const bar = el('div', 'sv-bar'); bar.append(chip('일본어', 'jp'), chip('해석', 'ko'), ...extra); apply();
    return bar;
  }
  const secLines = (s, sec) => sec.same !== undefined ? s.sections[sec.same].lines : sec.lines;
  function singBox(s, sec, withName) {
    const box = el('section', 'sing');
    if (withName) box.append(el('h2', '', sec.name));
    for (const ln of secLines(s, sec)) {
      const b = btn('sl' + (ln.core ? ' core' : ''), undefined, () => speak(ln.say), '이 줄 듣기');
      b.append(el('span', 'skr', ln.kr), ja('span', 'sj', ln.h), el('span', 'sk', ln.ko));
      box.append(b);
    }
    return box;
  }
  function renderSingPart(s, k) {
    const sec = s.sections[k], n = s.sections.length, base = `#songs/${s.id}/sing/`;
    if (!sec) { location.replace('#songs/' + s.id); return; }
    saveProg(s.id, p => { p.singPart = Math.max(p.singPart || 0, k + 1); });
    view.append(toSong(s), stageHead(`따라 부르기 · 구간 ${k + 1}/${n}`, n, k, i => base + (i + 1)));
    view.append(title('', sec.name, k === 0 ? '크게 쓴 한글 발음을 보며 한 구간씩 불러요. 구간을 다 부르면 노래 전체로 넘어가요.' : ''));
    const box = singBox(s, sec, false), lines = secLines(s, sec);
    const all = btn('chip', '▶ 이 구간 이어 듣기', () => {
      const rows = [...box.querySelectorAll('.sl')];
      speakAll(lines.map(l => l.say), i => rows.forEach((r, j) => r.classList.toggle('on', j === i)));
    });
    view.append(singBar([all]), box);
    view.append(navRow(k > 0 ? [base + k, '← 이전 구간'] : null, k < n - 1 ? [base + (k + 2), '다음 구간 →'] : [`#songs/${s.id}/sing`, '이제 노래 전체로 →']));
  }
  function renderSing(s) {
    saveProg(s.id, p => { p.sing = 1; });
    view.append(toSong(s), title('따라 부르기', '노래 전체를 불러 봐요', '크게 쓴 한글 발음을 보며 따라 불러요. ★는 핵심 소절이고, 줄을 누르면 들을 수 있어요.'));
    view.append(singBar([link('chip', '구간별로', `#songs/${s.id}/sing/1`), yt(s, 'chip', '▶ YouTube')]));
    for (const sec of s.sections) view.append(singBox(s, sec, true));
  }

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
