'use strict';
// 교재 정리 노트 공부 페이지: 목차(#), 장(#ch/N, #ch/N/terms, #ch/N/quiz, N=0은 서막 같은 앞 장), 용어집(#terms),
// 오답 노트(#wrong), 모의고사(#exam). 책 설정(book.json): unit(장·강), unit_en, pages(교재 쪽수 표시), parts(부), speak(듣기 언어),
// use(켠 기능: wrong 오답 노트·exam 모의고사·say 듣기 등. 켜지 않은 것은 화면에 나오지 않는다).
(() => {
  const D = JSON.parse(document.getElementById('data').textContent);
  const app = document.getElementById('app');
  const CH = D.chapters;
  const NUMS = Object.keys(CH).map(Number).sort((a, b) => a - b);
  const B = D.book, P = B.slug, U = B.unit || '장';
  const PARTS = (B.parts || []).map((p, i) => Object.assign({ n: i + 1 }, p));
  const PART = Object.fromEntries(PARTS.map(p => [p.n, p]));
  const K = { done: P + '-done', best: P + '-best', last: P + '-last', hide: P + '-hide', wrong: P + '-wrong', exam: P + '-exam' };
  const TITLE = B.title;
  const lab = n => CH[n].label;

  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 못 해도 화면은 쓴다 */ } };
  const doneSet = () => new Set((load(K.done, []) || []).filter(n => Number.isInteger(n) && CH[n]));
  const setDone = (n, on) => { const s = doneSet(); on ? s.add(n) : s.delete(n); save(K.done, [...s].sort((a, b) => a - b)); };
  const bestOf = n => { const b = load(K.best, {}); return typeof b[n] === 'number' ? b[n] : null; };

  const { esc, rich, figHTML } = EconFig;
  const secNo = (c, i) => c.n ? `<span class="sno">${c.n}-${i + 1}</span>` : '';
  const goalsHTML = () => { let k = 0; return D.goals.map(g => `<li class="gh">${esc(g.h)}<ol>${g.items.map(t => `<li value="${++k}">${esc(t)}</li>`).join('')}</ol></li>`).join(''); };
  const ready = ch => Array.isArray(ch.sections);
  const pages = ch => !B.pages ? '' : ch.end ? `교재 ${ch.page}~${ch.end}쪽` : `교재 ${ch.page}쪽~`;
  const pg = p => B.pages && p != null ? `<small>${p}쪽</small>` : '';
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // 듣기: {{말}}과 용어의 say를 누르면 book.json의 speak 언어로 읽어 준다(기기 음성, 인터넷 필요 없음)
  const USE = new Set(B.use || []);
  const canSpeak = !!(USE.has('say') && B.speak && 'speechSynthesis' in window);
  if (canSpeak) document.body.classList.add('can-say');
  function speak(text) {
    if (!canSpeak || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = B.speak; u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  function setNav(which) {
    document.querySelectorAll('.top nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === which));
  }

  // ---------- 목차 ----------
  function chRow(n, done) {
    const c = CH[n], isDone = done.has(n), b = bestOf(n);
    const sub = ready(c) ? [pages(c), b != null ? `퀴즈 최고 ${b}%` : ''].filter(Boolean).join(' · ') : '준비 중';
    return `<li><a class="chrow${isDone ? ' done' : ''}${ready(c) ? '' : ' soon'}" href="#ch/${n}"><span class="cn">${isDone ? '✓' : (n ? n : esc(B.zero[0]))}</span>
      <span class="ct">${esc(c.title)}${sub ? `<small>${sub}</small>` : ''}</span><span class="cs">${isDone ? '완료' : ''}</span></a></li>`;
  }
  function renderHome() {
    setNav('#');
    document.title = TITLE;
    const done = doneSet();
    const total = NUMS.length;
    const last = load(K.last, null);
    const next = (last != null && CH[last] && !done.has(last)) ? last : (NUMS.find(n => !done.has(n) && ready(CH[n])) || NUMS[0]);
    const nc = CH[next];
    let h = `<section class="card hero"><h1>${esc(TITLE)}</h1>
      <p class="muted">${B.source ? `${esc(B.source)}의 차례대로 ` : ''}${total}개 ${U}이에요. ${U}마다 <b>핵심 정리</b>를 읽고, <b>용어</b>를 익히고, <b>퀴즈</b>로 확인해요.</p>
      <div class="track" role="progressbar" aria-label="완료한 ${U}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done.size}"><div style="width:${(done.size / total * 100).toFixed(1)}%"></div></div>
      <small>완료 <b>${done.size}</b> / ${total}개 ${U}</small>
      <a class="continue" href="#ch/${next}"><div><span>${done.size ? '이어서 공부하기' : '여기서 시작하세요'}</span><b>${lab(next)} ${esc(nc.title)}</b></div><i>›</i></a>
      ${USE.has('wrong') || USE.has('exam') ? `<div class="drill">${USE.has('wrong') ? `<a href="#wrong">오답 노트<b>${Object.keys(wrongs()).length}</b></a>` : ''}${USE.has('exam') ? '<a href="#exam">모의고사<b>20문제</b></a>' : ''}</div>` : ''}
      ${D.pdf ? `<a class="pdf" href="./${esc(P)}.pdf" download="${esc(TITLE)}.pdf">📕 책으로 보기 · PDF 받기 <small>A5 · ${esc(D.pdf)}</small></a>` : ''}</section>`;
    if (D.goals.length) h += `<details class="card goals"><summary>교재가 내세우는 목표</summary><ol>${goalsHTML()}</ol>
      <p class="muted">이 노트도 같은 방향을 따라요. 절마다 <b>생활 속 예</b>를 달고, ${U} 끝에서 <b>퀴즈</b>로 다시 확인해요.</p></details>`;
    if (PARTS.length) {
      for (const p of PARTS) h += `<section class="card part"><h2><span class="pno">${p.n}부</span>${esc(p.title)}</h2><ol class="chs">${p.chs.map(n => chRow(n, done)).join('')}</ol></section>`;
    } else {
      const lastCh = CH[NUMS[NUMS.length - 1]];
      h += `<section class="card part"><h2>차례${B.pages && lastCh.end ? `<small>교재 1~${lastCh.end}쪽</small>` : ''}</h2><ol class="chs">${NUMS.map(n => chRow(n, done)).join('')}</ol></section>`;
    }
    app.innerHTML = h;
  }

  // ---------- 장 ----------
  function chapterHead(c, tab) {
    const tabs = ready(c) ? `<div class="tabs" role="tablist">
      <a class="tab${tab === 'read' ? ' on' : ''}" href="#ch/${c.n}" role="tab" aria-selected="${tab === 'read'}">정리</a>
      <a class="tab${tab === 'terms' ? ' on' : ''}" href="#ch/${c.n}/terms" role="tab" aria-selected="${tab === 'terms'}">용어<small>${c.terms.length}</small></a>
      <a class="tab${tab === 'quiz' ? ' on' : ''}" href="#ch/${c.n}/quiz" role="tab" aria-selected="${tab === 'quiz'}">퀴즈<small>${c.quiz.length}</small></a></div>` : '';
    const part = PARTS.find(p => p.chs.includes(c.n));
    return `<p class="crumb"><a href="#">목차</a> › ${part ? `${part.n}부 ${esc(part.title)} › ` : ''}${lab(c.n)}</p>
      <header class="chead"><div class="chno${c.n ? '' : ' pro'}"><small>${c.n ? esc(B.unit_en || 'CHAPTER') : esc(B.zero_en)}</small>${c.n ? `<b>${c.n}</b>` : `<b class="w2">${esc(B.zero)}</b>`}</div><div><h1>${esc(c.title)}</h1>${pages(c) ? `<p class="pages">${pages(c)}</p>` : ''}</div></header>
      ${ready(c) && c.q ? `<p class="question" data-k="이 ${U}의 질문">${rich(c.q)}</p>` : ''}${tabs}`;
  }
  function chapterNav(n) {
    const i = NUMS.indexOf(n), pv = NUMS[i - 1], nx = NUMS[i + 1];
    return `<nav class="chnav">${pv != null ? `<a href="#ch/${pv}"><span>‹ 이전 ${U}</span>${lab(pv)} ${esc(CH[pv].title)}</a>` : ''}${nx != null ? `<a class="nx" href="#ch/${nx}"><span>다음 ${U} ›</span>${lab(nx)} ${esc(CH[nx].title)}</a>` : ''}</nav>`;
  }
  function renderRead(c) {
    let h = `<p class="intro">${rich(c.intro)}</p>`;
    if (c.aims && c.aims.length) h += `<section class="card aims"><h2>이 ${U}을 마치면</h2><ul>${c.aims.map(a => `<li>${rich(a)}</li>`).join('')}</ul></section>`;
    c.sections.forEach((s, i) => {
      const toc = c.toc[i], subPage = Object.fromEntries(toc.subs);
      h += `<section class="card sec"><h2>${secNo(c, i)}${rich(s.h)}${B.pages && toc.page != null ? `<small class="spg">교재 ${toc.page}쪽</small>` : ''}</h2>`;
      let prev = null;
      for (const p of s.points) {
        const kick = p.s && p.s !== prev ? `<p class="sub">${esc(p.s)}${pg(subPage[p.s])}</p>` : '';
        prev = p.s;
        h += `<div class="pt">${kick}<h3>${rich(p.t)}</h3><p>${rich(p.b)}</p>${p.ex ? `<p class="ex">${rich(p.ex)}</p>` : ''}</div>`;
      }
      if (s.think) h += `<div class="think"><p class="tk-k">${esc(B.think)}${pg(toc.think[0] && toc.think[0][1])}</p><h3>${rich(s.think.t)}</h3><p>${rich(s.think.b)}</p></div>`;
      for (const f of s.figs || []) h += figHTML(f);
      h += '</section>';
    });
    h += `<section class="card take"><h2>한 줄 정리</h2><ul>${c.takeaways.map(t => `<li>${rich(t)}</li>`).join('')}</ul></section>`;
    h += doneBar(c.n);
    return h;
  }
  function doneBar(n) {
    const isDone = doneSet().has(n);
    return `<section class="card donebar"><p>${isDone ? `이 ${U}을 완료했어요.` : '다 읽었으면 용어와 퀴즈로 확인해 보세요.'}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${isDone ? '' : `<a class="btn" href="#ch/${n}/terms">용어 보기</a>`}
      <button class="btn${isDone ? ' isdone' : ' main'}" data-done="${n}">${isDone ? '✓ 완료함 (취소)' : `이 ${U} 완료`}</button></div></section>`;
  }
  function termCard(t) {
    return `<button class="term" type="button"><span class="tk">${rich(t.k)}</span>${t.en ? `<span class="te">${rich(t.en)}</span>` : ''}
      <span class="td">${rich(t.d)}</span>${t.ex ? `<span class="tx">${rich(t.ex)}</span>` : ''}<span class="th">눌러서 뜻 보기</span>
      ${t.say && canSpeak ? `<span class="spk" data-say="${esc(t.say)}" role="button" aria-label="${esc(t.say)} 듣기">🔊</span>` : ''}</button>`;
  }
  function renderTerms(c) {
    const hide = !!load(K.hide, false);
    return `<div class="tbar"><p>뜻을 가리고 먼저 떠올려 본 다음 눌러서 확인해 보세요.</p>
      <button class="switch" type="button" aria-pressed="${hide}" data-hide>뜻 가리기</button></div>
      <div class="terms${hide ? ' hide' : ''}">${c.terms.map(t => termCard(t)).join('')}</div>
      <p style="margin-top:18px"><a class="btn main" href="#ch/${c.n}/quiz">퀴즈 풀기 ›</a></p>`;
  }

  // ---------- 퀴즈 ----------
  // 문제 종류: mc(4지선다) · ox · num(숫자 입력). 어느 문제든 fig(그림)가 붙을 수 있다.
  // 들어올 때마다 문제 순서와 보기 순서를 섞는다. 틀린 문제는 오답 노트(K.wrong)에 남고, 맞힌 뒤 다른 날 한 번 더 맞히면 빠진다(곧바로 두 번 맞혀 빠지지 않게).
  // 모의고사는 시험처럼 다 풀고 제출한 뒤에 정답과 해설을 보여 준다. 장 퀴즈·오답 노트는 답할 때마다 해설.
  const TYPE = { mc: '', ox: 'O/X', num: '계산' };
  const qid = (n, q) => { let h = 7; for (const ch of q.q) h = (h * 31 + ch.codePointAt(0)) | 0; return `${n}:${(h >>> 0).toString(36)}`; };
  const ALLQ = {};
  for (const n of NUMS) if (ready(CH[n])) for (const q of CH[n].quiz) ALLQ[qid(n, q)] = { n, q };
  const fmt = v => v.toLocaleString('ko-KR', { maximumFractionDigits: 4 });
  function prep(n, q) {
    const t = q.t || 'mc';
    const it = { n, id: qid(n, q), t, q: q.q, x: q.x, fig: q.fig, g: q.g == null ? [] : [].concat(q.g) };
    if (t === 'mc') it.o = shuffle(q.o.map((s, k) => ({ t: s, right: k === q.a })));
    else if (t === 'ox') it.o = [{ t: 'O', right: q.a === true }, { t: 'X', right: q.a === false }];
    else { it.a = q.a; it.tol = q.tol || 0; it.unit = q.unit || ''; }
    return it;
  }
  const ansText = it => it.t === 'num' ? `${fmt(it.a)}${it.unit ? ' ' + it.unit : ''}` : it.o.find(o => o.right).t;
  function wrongs() { const w = load(K.wrong, {}); for (const id in w) if (!ALLQ[id]) delete w[id]; return w; }
  function record(it, right) {
    if (!USE.has('wrong')) return;
    const w = wrongs(), today = new Date().toLocaleDateString('sv');  // YYYY-MM-DD(기기 시간대)
    if (!right) w[it.id] = { d: '' };                       // d: 마지막으로 맞힌 날
    else if (it.id in w) {
      const d = w[it.id] && w[it.id].d;
      if (d && d !== today) delete w[it.id]; else w[it.id] = { d: today };
    }
    save(K.wrong, w);
  }

  let Q = null;   // { mode: ch|wrong|exam, key, n, scope, items, i, ok, miss }
  const session = (mode, key, items, extra) => { Q = Object.assign({ mode, key, items, i: 0, ok: 0, miss: [] }, extra); };
  function startChapter(c) { session('ch', `ch/${c.n}`, shuffle(c.quiz).map(q => prep(c.n, q)), { n: c.n }); }
  function startWrong() {
    const ids = shuffle(Object.keys(wrongs())).slice(0, 20);
    session('wrong', 'wrong', ids.map(id => prep(ALLQ[id].n, ALLQ[id].q)));
  }
  const scopeChs = scope => (scope === 'all' ? NUMS : PART[scope].chs).filter(n => ready(CH[n]));
  function startExam(scope) {
    // 장을 고르게: 장 순서를 섞고 한 장에서 한 문제씩 돌아가며 20문제를 뽑는다
    const pools = shuffle(scopeChs(scope)).map(n => ({ n, qs: shuffle(CH[n].quiz) }));
    const items = [];
    while (items.length < 20 && pools.some(p => p.qs.length)) for (const p of pools) if (p.qs.length && items.length < 20) items.push(prep(p.n, p.qs.pop()));
    session('exam', `exam/${scope}`, shuffle(items), { scope });
  }
  const scopeName = scope => scope === 'all' ? '전체 범위' : `${scope}부 ${PART[scope].title}`;

  function resultHTML() {
    const total = Q.items.length, pct = Math.round(Q.ok / total * 100);
    let head = '', acts = '<button class="btn" data-retry>다시 풀기</button>';
    if (Q.mode === 'ch') {
      const prev = bestOf(Q.n);
      if (prev == null || pct > prev) { const b = load(K.best, {}); b[Q.n] = pct; save(K.best, b); }
      const msg = pct === 100 ? `모두 맞혔어요! 이 ${U}은 확실히 이해했어요.` : pct >= 70 ? '잘했어요. 틀린 문제만 한 번 더 읽어 보세요.' : '정리를 한 번 더 읽고 다시 풀어 보면 훨씬 쉬워져요.';
      head = `${msg}${prev != null ? ` (지금까지 최고 ${Math.max(prev, pct)}%)` : ''}`;
      if (!doneSet().has(Q.n)) acts += `<button class="btn main" data-done="${Q.n}">이 ${U} 완료</button>`;
      const aims = CH[Q.n].aims || [], weak = [...new Set(Q.miss.flatMap(m => m.g))].filter(k => aims[k]).sort();
      if (weak.length) head += `<span class="weak">다시 읽어 볼 목표: ${weak.map(k => rich(aims[k])).join(' · ')}</span>`;
    } else if (Q.mode === 'wrong') {
      const left = Object.keys(wrongs()).length;
      head = left ? `오답 노트에 ${left}문제가 남았어요. 맞힌 문제는 다른 날 한 번 더 맞히면 빠져요.` : '오답 노트를 모두 비웠어요!';
      if (!left) acts = USE.has('exam') ? '<a class="btn main" href="#exam">모의고사 보기</a>' : '';
    } else {
      if (!Q.saved) {
        const h = load(K.exam, []);
        h.unshift({ d: new Date().toISOString().slice(0, 10), s: Q.scope, ok: Q.ok, total });
        save(K.exam, h.slice(0, 30));
        Q.saved = true;
      }
      head = `${scopeName(Q.scope)} · ${pct}점.${USE.has('wrong') ? ' 틀린 문제는 오답 노트에 모아 두었어요.' : ''}`;
      if (USE.has('wrong')) acts += '<a class="btn" href="#wrong">오답 노트</a>';
    }
    // 모의고사는 여기서 처음으로 문제마다 정답과 해설을 보여 준다(틀린 문제 먼저)
    const exam = Q.mode === 'exam';
    const list = exam ? [...Q.items].sort((a, b) => a.right - b.right).map(it => ({ n: it.n, q: it.q, a: ansText(it), x: it.x, ok: it.right })) : Q.miss;
    const miss = list.map(m => `<li class="${m.ok ? 'ok' : 'no'}">${exam ? `<span class="mk">${m.ok ? '맞힘' : '틀림'}</span>` : ''}<div class="mq">${rich(m.q)}</div><div class="ma">정답: ${rich(m.a)}</div><div class="mx">${rich(m.x)}</div>
      ${Q.mode === 'ch' ? '' : `<a class="mlink" href="#ch/${m.n}">${lab(m.n)} ${esc(CH[m.n].title)} 정리 보기 ›</a>`}</li>`).join('');
    return `<section class="card"><div class="score"><div class="big">${Q.ok} / ${total}</div><p>${head}</p></div>
      ${miss ? `<h2>${exam ? '문제별 정답과 해설' : '틀린 문제'}</h2><ul class="miss">${miss}</ul>` : ''}<div class="qacts">${acts}</div></section>`;
  }
  function quizHTML() {
    const total = Q.items.length;
    if (!total) return `<section class="card empty">풀 문제가 없어요.</section>`;
    if (Q.i >= total) return resultHTML();
    const it = Q.items[Q.i];
    const tags = [Q.mode === 'ch' ? '' : lab(it.n), TYPE[it.t]].filter(Boolean).map(x => `<span class="qtag">${esc(x)}</span>`).join('');
    // 이미 답한 문제(다른 탭에 다녀와 다시 그릴 때)는 답한 상태 그대로 보여 주고 '다음 문제'로 넘어갈 수 있게 한다
    const done = it.answered, dis = done ? ' disabled' : '', blind = Q.mode === 'exam';
    const body = it.t === 'num'
      ? `<form class="numf${done ? (blind ? ' sent' : it.right ? ' ok' : ' no') : ''}" data-num><input class="numi" inputmode="decimal" autocomplete="off" aria-label="답(숫자)" placeholder="숫자로 답하기"${done ? ` value="${esc(it.val || '')}"` : ''}${dis}>${it.unit ? `<span class="unit">${esc(it.unit)}</span>` : ''}<button class="btn main" type="submit"${dis}>확인</button></form><p class="numhint">쉼표 없이 숫자만 써도 돼요. 음수는 -를 붙여요.</p>`
      : `<div class="opts${it.t === 'ox' ? ' ox' : ''}">${it.o.map((o, k) => `<button class="opt${done ? (blind ? (k === it.pick ? ' pick' : '') : o.right ? ' ok' : k === it.pick ? ' no' : '') : ''}" data-k="${k}"${dis}>${it.t === 'ox' ? '' : `<i>${k + 1}</i>`}<span>${rich(o.t)}</span></button>`).join('')}</div>`;
    return `<div class="qbar"><div class="track"><div style="width:${(Q.i / total * 100).toFixed(1)}%"></div></div><small>${Q.i + 1} / ${total}</small></div>
      <section class="card">${tags ? `<p class="qtags">${tags}</p>` : ''}<p class="qq">${rich(it.q)}</p>${it.fig ? figHTML(it.fig) : ''}${body}<div class="fbwrap">${done ? (blind ? nextHTML() : fbHTML(it)) : ''}</div></section>`;
  }
  function nextHTML() {
    const last = Q.i === Q.items.length - 1;
    return `<div class="qnext"><small>정답과 해설은 다 풀고 제출한 뒤에 보여요</small><button class="btn main" data-next>${last ? '제출하고 채점' : '다음 문제'}</button></div>`;
  }
  function fbHTML(it) {
    const right = it.right, last = Q.i === Q.items.length - 1;
    const ans = it.t === 'num' || !right ? `<p class="fba">정답: <b>${rich(ansText(it))}</b>${it.t === 'num' && it.tol ? ` <small>(±${fmt(it.tol)}까지 정답)</small>` : ''}</p>` : '';
    return `<div class="fb ${right ? 'ok' : 'no'}"><strong>${right ? '정답이에요' : '아쉬워요'}</strong>${ans}${rich(it.x)}
      <button class="btn main" data-next>${last ? '결과 보기' : '다음 문제'}</button></div>`;
  }
  function answer(right, k, val) {
    const it = Q.items[Q.i];
    if (it.answered) return;
    it.answered = true;
    it.right = right; it.pick = k; it.val = val;
    if (right) Q.ok++; else Q.miss.push({ n: it.n, q: it.q, a: ansText(it), x: it.x, g: it.g });
    record(it, right);
    const blind = Q.mode === 'exam';  // 모의고사: 고른 것만 표시하고 정답·해설은 제출 뒤에
    if (it.t === 'num') {
      app.querySelectorAll('.numf input, .numf button').forEach(b => { b.disabled = true; });
      app.querySelector('.numf').classList.add(blind ? 'sent' : right ? 'ok' : 'no');
    } else {
      app.querySelectorAll('.opt').forEach((b, j) => { b.disabled = true; if (blind) { if (j === k) b.classList.add('pick'); } else if (it.o[j].right) b.classList.add('ok'); else if (j === k) b.classList.add('no'); });
    }
    app.querySelector('.fbwrap').innerHTML = blind ? nextHTML() : fbHTML(it);
    app.querySelector('[data-next]').focus();
  }
  function answerNum(form) {
    const it = Q.items[Q.i], input = form.querySelector('input');
    let s = input.value.replace(/[,\s]/g, '').replace(/[−–]/g, '-');
    if (it.unit) s = s.split(it.unit.replace(/\s/g, '')).join('');
    const v = parseFloat(s);
    if (Number.isNaN(v)) { input.focus(); app.querySelector('.numhint')?.classList.add('warn'); return; }
    answer(Math.abs(v - it.a) <= it.tol + 1e-9, undefined, input.value);
  }
  function paintQuiz() {
    app.querySelector('.quiz').innerHTML = quizHTML();
    (app.querySelector('.tabs') || app.querySelector('.quiz')).scrollIntoView({ block: 'start' });
    app.querySelector('.numi')?.focus();
  }

  // ---------- 오답 노트·모의고사 ----------
  function renderWrong(go) {
    setNav('#wrong');
    document.title = `오답 노트 · ${TITLE}`;
    if (go) {
      if (!Q || Q.key !== 'wrong' || Q.i >= Q.items.length) startWrong();
      app.innerHTML = `<p class="crumb"><a href="#wrong">오답 노트</a> › 모아서 풀기</p><div class="quiz">${quizHTML()}</div>`;
      return;
    }
    const w = wrongs(), by = {};
    for (const id in w) by[ALLQ[id].n] = (by[ALLQ[id].n] || 0) + 1;
    const n = Object.keys(w).length;
    app.innerHTML = `<section class="card"><h1>오답 노트</h1>
      <p class="muted">${U} 퀴즈와 모의고사에서 틀린 문제가 여기에 모여요. 다시 풀어 맞히고, <b>다른 날 한 번 더</b> 맞히면 빠져요.</p>
      ${n ? `<p class="bigline"><b>${n}</b>문제</p><a class="btn main wide" href="#wrong/go">모아서 풀기 (${Math.min(n, 20)}문제)</a>` : '<p class="empty">아직 틀린 문제가 없어요.</p>'}</section>
      ${n ? `<section class="card"><h2>${U}별</h2><ol class="chs">${NUMS.filter(c => by[c]).map(c => `<li><a class="chrow" href="#ch/${c}/quiz"><span class="cn">${c}</span><span class="ct">${esc(CH[c].title)}<small>틀린 문제 ${by[c]}개 · 이 ${U} 퀴즈 풀기</small></span></a></li>`).join('')}</ol></section>` : ''}`;
  }
  function renderExam(scope, go) {
    setNav('#exam');
    document.title = `모의고사 · ${TITLE}`;
    if (go) {
      if (!Q || Q.key !== `exam/${scope}` || Q.i >= Q.items.length) startExam(scope);
      app.innerHTML = `<p class="crumb"><a href="#exam">모의고사</a> › ${esc(scopeName(scope))}</p><div class="quiz">${quizHTML()}</div>`;
      return;
    }
    const hist = load(K.exam, []).filter(h => h.s === 'all' || PART[h.s]).slice(0, 10);
    const row = (href, title, sub) => `<li><a class="chrow" href="${href}"><span class="cn">›</span><span class="ct">${title}<small>${sub}</small></span></a></li>`;
    app.innerHTML = `<section class="card"><h1>모의고사</h1>
      <p class="muted">고른 범위의 여러 ${U}에서 고르게 <b>20문제</b>를 뽑아요. 여러 종류의 문제가 섞여 나와요.</p>
      <ol class="chs">${row('#exam/all/go', '<b>전체 범위</b>', `${scopeChs('all').length}개 ${U}`)}</ol></section>
      ${PARTS.length ? `<section class="card"><h2>부별</h2><ol class="chs">${PARTS.filter(p => scopeChs(p.n).length).map(p => row(`#exam/${p.n}/go`, `${p.n}부 ${esc(p.title)}`, p.chs.length > 1 ? `${lab(p.chs[0])}~${lab(p.chs[p.chs.length - 1])}` : lab(p.chs[0]))).join('')}</ol></section>` : ''}
      ${hist.length ? `<section class="card"><h2>최근 기록</h2><ul class="hist">${hist.map(h => `<li><span>${h.d}</span><span>${esc(scopeName(h.s))}</span><b>${h.ok} / ${h.total}</b></li>`).join('')}</ul></section>` : ''}`;
  }

  function renderChapter(n, tab) {
    const c = CH[n];
    setNav('');
    document.title = `${lab(n)} ${c.title} · ${TITLE}`;
    save(K.last, n);
    if (!ready(c)) {
      app.innerHTML = chapterHead(c, tab) + `<section class="card empty">이 ${U}은 아직 준비 중이에요.</section>` + chapterNav(n);
      return;
    }
    let body;
    if (tab === 'terms') body = renderTerms(c);
    else if (tab === 'quiz') { if (!Q || Q.key !== `ch/${n}`) startChapter(c); body = `<div class="quiz">${quizHTML()}</div>`; }
    else body = renderRead(c);
    app.innerHTML = chapterHead(c, tab) + `<div class="pane">${body}</div>` + chapterNav(n);
  }

  // ---------- 용어집 ----------
  function renderGlossary() {
    setNav('#terms');
    document.title = `용어집 · ${TITLE}`;
    const all = [];
    for (const n of NUMS) if (ready(CH[n])) for (const t of CH[n].terms) all.push({ n, t });
    app.innerHTML = `<section class="card"><h1>용어집</h1><p class="muted">모든 ${U}의 핵심 용어 ${all.length}개예요. 용어나 뜻, 원어로 찾아보세요.</p>
      <input class="search" type="search" placeholder="용어·뜻·원어로 찾기" aria-label="용어 찾기"></section><div class="glist"></div>`;
    const list = app.querySelector('.glist');
    const input = app.querySelector('.search');
    function paint() {
      const q = input.value.trim().toLowerCase();
      const hit = all.filter(({ t }) => !q || t.k.toLowerCase().includes(q) || (t.en || '').toLowerCase().includes(q) || t.d.toLowerCase().includes(q));
      if (!hit.length) { list.innerHTML = '<p class="empty">찾는 용어가 없어요.</p>'; return; }
      let h = '', cur = -1;
      for (const { n, t } of hit) {
        if (n !== cur) { if (cur >= 0) h += '</div>'; h += `<p class="gl-ch"><a href="#ch/${n}">${lab(n)} ${esc(CH[n].title)}</a></p><div class="terms">`; cur = n; }
        h += termCard(t);
      }
      list.innerHTML = h + '</div>';
    }
    input.addEventListener('input', paint);
    paint();
  }

  // ---------- 이동·클릭 ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    let m;
    if ((m = h.match(/^ch\/(\d+)(?:\/(terms|quiz))?$/)) && CH[+m[1]]) {
      const n = +m[1], tab = m[2] || 'read';
      if (tab === 'quiz') { if (!Q || Q.key !== `ch/${n}` || Q.i >= Q.items.length) Q = null; }
      renderChapter(n, tab);
    } else if (h === 'terms') renderGlossary();
    else if (USE.has('wrong') && (m = h.match(/^wrong(\/go)?$/))) renderWrong(!!m[1]);
    else if (USE.has('exam') && (m = h.match(/^exam(?:\/(all|\d+)\/go)?$/)) && (!m[1] || m[1] === 'all' || PART[+m[1]])) renderExam(m[1] === 'all' ? 'all' : +m[1] || null, !!m[1]);
    else renderHome();
    window.scrollTo(0, 0);
  }
  app.addEventListener('click', e => {
    const say = e.target.closest('[data-say]');
    if (say && canSpeak) { e.stopPropagation(); speak(say.dataset.say); return; }
    const t = e.target.closest('button, [data-go]');
    if (!t) return;
    if (t.dataset.done) {
      const n = +t.dataset.done;
      setDone(n, !doneSet().has(n));
      const pane = app.querySelector('.donebar');
      if (pane) pane.outerHTML = doneBar(n);
      else app.querySelector('.qacts [data-done]')?.remove();
    } else if (t.hasAttribute('data-hide')) {
      const on = t.getAttribute('aria-pressed') !== 'true';
      save(K.hide, on);
      t.setAttribute('aria-pressed', String(on));
      app.querySelectorAll('.terms').forEach(x => { x.classList.toggle('hide', on); x.querySelectorAll('.open').forEach(o => o.classList.remove('open')); });
    } else if (t.classList.contains('term')) {
      t.classList.toggle('open');
    } else if (t.classList.contains('opt')) {
      const k = +t.dataset.k;
      answer(Q.items[Q.i].o[k].right, k);
    } else if (t.hasAttribute('data-next')) {
      Q.i++;
      paintQuiz();
    } else if (t.hasAttribute('data-retry')) {
      if (Q.mode === 'ch') startChapter(CH[Q.n]); else if (Q.mode === 'wrong') startWrong(); else startExam(Q.scope);
      paintQuiz();
    }
  });
  app.addEventListener('submit', e => {
    if (!e.target.matches('[data-num]')) return;
    e.preventDefault();
    answerNum(e.target);
  });
  window.addEventListener('hashchange', route);
  route();
  window.BOOKDATA = { data: D }; // 점검용
})();
