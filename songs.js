'use strict';
// 일본어 노래: 잠금 해제 뒤 공부 목록 안에서 열린다. 곡 데이터(songs/*.json)는 암호문이라 vault.js의
// window.vaultOpen으로 연다. 잠기면 연 내용을 모두 지운다.
// 일본어를 처음 배우는 사람을 위한 코스: 이야기 먼저 → 단계별 핵심 소절(덩어리마다 일본어·발음·뜻) → 퀴즈
// → 따라 부르기 → 단어장. 화면용 HTML 조각(h·tip·scene·body·outro)은 build.py가 이스케이프해 만든 것이다.
(() => {
  const $ = id => document.getElementById(id);
  const home = $('homeView'), view = $('songsView'), tileCount = document.querySelector('#tileSongs .songs-count');
  if (!home || !view) return;
  const PROG = 'songs-prog', SING = 'songs-sing';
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

  // ---------------------------------------------------------------- 진도 (곡마다: 이야기·본 소절·퀴즈 최고 점수·따라 부르기·단어장)
  function loadProg() { try { return JSON.parse(localStorage.getItem(PROG) || '{}') || {}; } catch (e) { return {}; } }
  function prog(id) { const p = loadProg()[id] || {}; p.seen = p.seen || {}; p.quiz = p.quiz || {}; return p; }
  function saveProg(id, fn) { const all = loadProg(); const p = prog(id); fn(p); all[id] = p; try { localStorage.setItem(PROG, JSON.stringify(all)); } catch (e) {} }
  function tasks(s) {  // 곡 처음 화면의 길: [키, 제목, 설명, 주소, 끝났나, 상태 글]
    const p = prog(s.id), base = '#songs/' + s.id, steps = s.course.steps;
    const vocab = new Set(steps.flatMap(st => st.phrases.flatMap(ph => ph.words.map(w => w.h)))).size;
    const out = [['story', '이야기 먼저', '노래가 무슨 이야기인지 한국어로 먼저 알아봐요', base + '/story', !!p.story, p.story ? '' : '1분']];
    steps.forEach((st, si) => {
      const n = st.phrases.length, seen = st.phrases.filter((_, i) => p.seen[si + '-' + i]).length, q = p.quiz[si], done = q !== undefined;
      const first = st.phrases.findIndex((_, i) => !p.seen[si + '-' + i]);
      out.push(['step' + si, `${si + 1}단계 · ${st.title}`, `소절 ${n}개를 배우고 퀴즈로 확인해요`,
        done || first >= 0 ? `${base}/step/${si + 1}/${done ? 1 : first + 1}` : `${base}/quiz/${si + 1}`,
        done, done ? `퀴즈 ${q}점` : seen ? `${seen}/${n} 소절` : '']);
    });
    out.push(['sing', '따라 부르기', '한글 발음을 보며 노래 전체를 불러요', base + '/sing', !!p.sing, '']);
    out.push(['words', '내 단어장', `이 곡에서 배운 단어 ${vocab}개를 모아 봐요`, base + '/words', !!p.words, '']);
    return out;
  }

  // ---------------------------------------------------------------- 음성
  let voice = null;
  function pickVoice() { const vs = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang)); voice = vs.find(v => /Kyoko|O-ren|Google/i.test(v.name)) || vs[0] || null; }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }
  function speak(text, slow) {
    if (!('speechSynthesis' in window)) { alert('이 브라우저는 음성 듣기를 지원하지 않아요.'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; if (voice) u.voice = voice; u.rate = slow ? 0.6 : 0.95;
    speechSynthesis.speak(u);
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
    const m = location.hash.match(/^#songs(?:\/([a-z0-9-]+)(?:\/(story|sing|words|step\/(\d+)\/(\d+)|quiz\/(\d+)))?)?$/);
    clear();
    if (!m) { view.hidden = true; home.hidden = false; return; }
    home.hidden = true; view.hidden = false; window.scrollTo(0, 0);
    const my = run;
    view.append(el('p', 'sv-status', '여는 중…'));
    try {
      if (!m[1]) { const c = await getCatalog(); if (my !== run) return; view.textContent = ''; renderList(c.songs); return; }
      const s = await getSong(m[1]); if (my !== run) return; view.textContent = '';
      if (!s || !s.course) { view.append(link('crumb', '← 노래 목록', '#songs'), el('p', 'sv-status', '이 곡을 찾을 수 없어요.')); return; }
      const sub = m[2] || '';
      if (sub === 'story') renderStory(s);
      else if (sub === 'sing') renderSing(s);
      else if (sub === 'words') renderWords(s);
      else if (m[3]) renderPhrase(s, +m[3] - 1, +m[4] - 1);
      else if (m[5]) renderQuiz(s, +m[5] - 1);
      else renderSong(s);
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

  // ---------------------------------------------------------------- 곡 목록
  function renderList(songs) {
    view.append(link('crumb', '← 공부 목록', '#'));
    view.append(title('JAPANESE / SONGS', '일본어 노래', songs.length ? '좋아하는 노래로 일본어를 처음부터 배워요. 히라가나를 몰라도 괜찮아요.' : '아직 곡이 없어요. 좋아하는 노래의 가사를 Claude에게 보내 주면 여기에 추가돼요.'));
    const grid = el('div', 'song-grid');
    for (const s of songs) {
      const a = el('a', 'song-card'); a.href = '#songs/' + s.id;
      const t = el('strong', '', s.title); t.lang = 'ja';
      a.append(el('span', 'sc-artist', [s.artist, s.artistKo].filter(Boolean).join(' · ')), t, el('span', '', [s.ko, s.year].filter(Boolean).join(' · ')));
      a.append(el('small', '', `${s.steps}단계 · 핵심 소절 ${s.phrases}개 · 단어 ${s.words}개`));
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

  // ---------------------------------------------------------------- 이야기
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
    view.append(navRow(null, [`#songs/${s.id}/step/1/1`, '1단계 시작하기 →']));
  }

  // ---------------------------------------------------------------- 소절 하나 배우기
  function stepHead(s, si, at) {
    const st = s.course.steps[si], n = st.phrases.length;
    const box = el('div', 'stephead');
    const top = el('div', 'sh-row'); top.append(el('span', 'eyebrow', `${si + 1}단계 · ${st.title}`));
    const dots = el('nav', 'dots'); dots.setAttribute('aria-label', '이 단계의 소절');
    for (let i = 0; i <= n; i++) {
      const d = i < n ? link('dot' + (i === at ? ' on' : ''), String(i + 1), `#songs/${s.id}/step/${si + 1}/${i + 1}`)
        : link('dot q' + (at === n ? ' on' : ''), '퀴즈', `#songs/${s.id}/quiz/${si + 1}`);
      if (i === at) d.setAttribute('aria-current', 'step');
      dots.append(d);
    }
    top.append(dots); box.append(top);
    if (st.goal && at === 0) box.append(el('p', 'goal', '🎯 ' + st.goal));
    return box;
  }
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
  function wordChip(w) {
    const b = btn('wchip', undefined, () => speak(w.say), `${w.ko}, 듣기`);
    b.append(ja('span', 'wj', w.h), el('span', 'wk', w.kr), el('span', 'wm', w.ko));
    return b;
  }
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
      const u = el('section', 'mini use'); u.append(el('h2', '', '🗣️ 일상에서 써 보기'));
      const r = el('div', 'use-row');
      const t = el('div'); t.append(ja('p', 'uj', ph.use.h), el('p', 'uk', ph.use.kr), el('p', 'um', ph.use.ko));
      r.append(t, btn('say', '🔈', () => speak(ph.use.say), '써 보기 문장 듣기')); u.append(r); view.append(u);
    }
    view.append(lettersEl(ph, s.letterNotes || {}));
    const last = pi === st.phrases.length - 1;
    view.append(navRow(pi > 0 ? [`${base}/step/${si + 1}/${pi}`, '← 이전'] : null,
      last ? [`${base}/quiz/${si + 1}`, '퀴즈 풀기 →'] : [`${base}/step/${si + 1}/${pi + 2}`, '다음 소절 →']));
  }

  // ---------------------------------------------------------------- 퀴즈: 소절마다 뜻(또는 듣기)·순서 맞추기 + 단어 2문제
  const phJa = ph => ph.chunks.map(c => c.h).join('');
  function makeQuiz(s, si) {
    const all = s.course.steps.flatMap(st => st.phrases), mine = s.course.steps[si].phrases;
    const meaningful = c => c.ko.length > 1 && !c.ko.startsWith('(');
    const pick = (right, pool, key) => {  // 정답 + 겹치지 않는 오답 2개
      const opts = [right], seen = new Set([key(right)]);
      for (const x of shuffle(pool)) { if (opts.length >= 3) break; if (!seen.has(key(x))) { seen.add(key(x)); opts.push(x); } }
      return shuffle(opts);
    };
    const qs = [];
    mine.forEach((ph, i) => {
      qs.push(i % 2 ? { type: 'listen', ph, opts: pick(ph, all, p => p.say) } : { type: 'meaning', ph, opts: pick(ph, all, p => p.ko) });
      qs.push({ type: 'order', ph });
    });
    for (const c of shuffle(mine.flatMap(p => p.chunks).filter(meaningful)).slice(0, 2))
      qs.push({ type: 'word', c, ph: mine.find(p => p.chunks.includes(c)), opts: pick(c, all.flatMap(p => p.chunks).filter(meaningful), x => x.ko) });
    return shuffle(qs);
  }
  function renderQuiz(s, si) {
    const st = s.course.steps[si];
    if (!st) { location.replace('#songs/' + s.id); return; }
    const qs = makeQuiz(s, si), my = run, missed = new Set();
    let at = 0, right = 0;
    view.append(toSong(s), stepHead(s, si, st.phrases.length));
    const box = el('section', 'quiz'); view.append(box);
    const choose = (opts, label, isRight, done) => {
      const g = el('div', 'opts');
      opts.forEach((o, i) => {
        const b = btn('opt', undefined, () => {
          if (g.dataset.done) return; g.dataset.done = 1;
          const ok = isRight(o); b.classList.add(ok ? 'ok' : 'no');
          if (!ok) g.children[opts.findIndex(isRight)].classList.add('ok');
          done(ok);
        });
        label(b, o, i); g.append(b);
      });
      return g;
    };
    const show = () => {
      if (my !== run) return;
      box.textContent = '';
      if (at >= qs.length) return finish();
      const q = qs[at];
      const bar = el('div', 'qbar'); const tr = el('div', 'track'); const f = el('div'); f.style.width = (at / qs.length * 100) + '%'; tr.append(f);
      bar.append(tr, el('small', '', `${at + 1} / ${qs.length}`)); box.append(bar);
      const fb = el('div', 'qfb'); fb.setAttribute('aria-live', 'polite');
      const answered = ok => {
        if (ok) right++; else missed.add(q.ph);
        const ans = q.c || q.ph;
        fb.className = 'qfb ' + (ok ? 'ok' : 'no');
        fb.append(el('strong', '', ok ? '맞았어요! 🎉' : '아쉬워요. 정답은'));
        const a = el('div', 'qans'); a.append(ja('span', 'qaj', ans.h || phJa(ans)), el('span', 'qak', ans.kr), el('span', 'qam', ans.ko));
        fb.append(a);
        const nx = btn('button primary', at + 1 < qs.length ? '다음 문제 →' : '결과 보기 →', () => { at++; show(); window.scrollTo(0, 0); });
        fb.append(nx); speak(ans.say);
        nx.focus({ preventScroll: true }); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      if (q.type === 'meaning' || q.type === 'word') {
        const it = q.c || q.ph;
        box.append(el('p', 'qq', q.c ? '이 말은 무슨 뜻일까요?' : '이 소절은 무슨 뜻일까요?'));
        const p = el('div', 'qprompt'); const t = el('div');
        t.append(ja('p', 'qj', it.h || phJa(it)), el('p', 'qk', it.kr)); p.append(t, btn('say', '🔈', () => speak(it.say), '듣기'));
        box.append(p, choose(q.opts, (b, o) => { b.textContent = o.ko; }, o => o.ko === it.ko, answered));
      } else if (q.type === 'listen') {
        box.append(el('p', 'qq', '잘 듣고, 들린 소절을 골라 보세요'));
        const p = el('div', 'qprompt center'); p.append(btn('play big', '🔈 듣기', () => speak(q.ph.say)), btn('play', '🐢 천천히', () => speak(q.ph.say, true)));
        box.append(p, choose(q.opts, (b, o) => { b.append(ja('span', 'oj', phJa(o)), el('span', 'okr', o.kr)); }, o => o === q.ph, answered));
        speak(q.ph.say);
      } else {
        box.append(el('p', 'qq', '덩어리를 차례로 눌러 이 뜻의 소절을 만들어 보세요'));
        box.append(el('p', 'qmean', '“' + q.ph.ko + '”'));
        const ans = el('div', 'order-ans'), pool = el('div', 'order-pool'), picked = [];
        let order = shuffle(q.ph.chunks.map((c, i) => i));
        if (order.every((v, i) => v === i)) order = order.slice(1).concat(order[0]);
        const paint = () => {
          ans.textContent = ''; pool.textContent = '';
          if (!picked.length) ans.append(el('span', 'empty', '여기에 차례로 놓여요'));
          picked.forEach((ci, k) => ans.append(chunkMini(q.ph.chunks[ci], () => { if (ans.dataset.done) return; picked.splice(k, 1); paint(); })));
          for (const ci of order) if (!picked.includes(ci)) pool.append(chunkMini(q.ph.chunks[ci], () => {
            if (ans.dataset.done) return;
            picked.push(ci); paint();
            if (picked.length === q.ph.chunks.length) {
              ans.dataset.done = 1;
              const ok = picked.every((v, i) => q.ph.chunks[v].say === q.ph.chunks[i].say);
              ans.classList.add(ok ? 'ok' : 'no'); answered(ok);
            }
          }));
        };
        paint(); box.append(ans, pool);
      }
      box.append(fb);
    };
    const finish = () => {
      const pct = Math.round(right / qs.length * 100);
      saveProg(s.id, p => { p.quiz[si] = Math.max(p.quiz[si] || 0, pct); });
      box.append(el('p', 'qscore', pct >= 80 ? '🎉' : pct >= 50 ? '👍' : '💪'));
      box.append(el('h2', 'qres', `${qs.length}문제 중 ${right}개 맞혔어요`));
      box.append(el('p', 'qmsg', pct >= 80 ? '이 단계는 거의 다 익혔어요. 다음으로 가 볼까요?' : '틀린 소절을 한 번 더 보고 다시 풀어 봐요.'));
      if (missed.size) {
        const ul = el('ul', 'missed');
        st.phrases.forEach((ph, i) => { if (missed.has(ph)) { const li = el('li'); li.append(link('', '↺ ' + ph.ko, `#songs/${s.id}/step/${si + 1}/${i + 1}`)); ul.append(li); } });
        box.append(el('p', 'hint', '다시 볼 소절'), ul);
      }
      const r = el('div', 'navrow');
      r.append(btn('button', '다시 풀기', route));
      const nextStep = s.course.steps[si + 1];
      r.append(link('button primary', nextStep ? `${si + 2}단계로 →` : '따라 부르기 →', nextStep ? `#songs/${s.id}/step/${si + 2}/1` : `#songs/${s.id}/sing`));
      box.append(r);
    };
    show();
  }
  function chunkMini(c, fn) { const b = btn('cmini', undefined, fn); b.append(ja('span', 'cj', c.h), el('span', 'ck', c.kr)); return b; }

  // ---------------------------------------------------------------- 따라 부르기
  function renderSing(s) {
    saveProg(s.id, p => { p.sing = 1; });
    const pref = { jp: true, ko: true };
    try { Object.assign(pref, JSON.parse(localStorage.getItem(SING) || '{}')); } catch (e) {}
    view.append(toSong(s), title('따라 부르기', '노래 전체를 불러 봐요', '크게 쓴 한글 발음을 보며 따라 불러요. ★는 배운 소절이고, 줄을 누르면 들을 수 있어요.'));
    const apply = () => { view.classList.toggle('no-jp', !pref.jp); view.classList.toggle('no-tr', !pref.ko); try { localStorage.setItem(SING, JSON.stringify(pref)); } catch (e) {} };
    const chip = (label, key) => { const b = btn('chip', label, () => { pref[key] = !pref[key]; b.setAttribute('aria-pressed', String(pref[key])); apply(); }); b.setAttribute('aria-pressed', String(pref[key])); return b; };
    const bar = el('div', 'sv-bar'); bar.append(chip('일본어', 'jp'), chip('해석', 'ko'), yt(s, 'chip', '▶ YouTube')); view.append(bar); apply();
    for (const sec of s.sections) {
      const box = el('section', 'sing');
      box.append(el('h2', '', sec.name));
      for (const ln of sec.same !== undefined ? s.sections[sec.same].lines : sec.lines) {
        const b = btn('sl' + (ln.core ? ' core' : ''), undefined, () => speak(ln.say), '이 줄 듣기');
        b.append(el('span', 'skr', ln.kr), ja('span', 'sj', ln.h), el('span', 'sk', ln.ko));
        box.append(b);
      }
      view.append(box);
    }
  }

  // ---------------------------------------------------------------- 단어장
  function renderWords(s) {
    saveProg(s.id, p => { p.words = 1; });
    const seen = new Set();
    view.append(toSong(s), title('내 단어장', '이 곡에서 배운 단어', '누르면 소리를 들을 수 있어요. 아래 작은 글씨는 그 단어가 나온 소절이에요.'));
    s.course.steps.forEach((st, si) => {
      const box = el('section', 'mini'); box.append(el('h2', '', `${si + 1}단계 · ${st.title}`));
      const g = el('div', 'wchips');
      for (const ph of st.phrases) for (const w of ph.words) {
        if (seen.has(w.h)) continue; seen.add(w.h);
        const c = wordChip(w); c.append(el('span', 'wfrom', '“' + ph.ko + '”')); g.append(c);
      }
      box.append(g); view.append(box);
    });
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
