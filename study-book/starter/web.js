'use strict';
// 교재 정리 노트 공부 페이지: 목차(#), 장(#ch/N, #ch/N/terms, #ch/N/quiz, N=0은 서막 같은 앞 장), 용어집(#terms).
(() => {
  const D = JSON.parse(document.getElementById('data').textContent);
  const app = document.getElementById('app');
  const CH = D.chapters;
  const NUMS = Object.keys(CH).map(Number).sort((a, b) => a - b);
  const B = D.book, P = B.slug;
  const K = { done: P + '-done', best: P + '-best', last: P + '-last', hide: P + '-hide' };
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
  const pages = ch => ch.end ? `교재 ${ch.page}~${ch.end}쪽` : `교재 ${ch.page}쪽~`;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function setNav(which) {
    document.querySelectorAll('.top nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === which));
  }

  // ---------- 목차 ----------
  function renderHome() {
    setNav('#');
    document.title = TITLE;
    const done = doneSet();
    const total = NUMS.length;
    const last = load(K.last, null);
    const next = (last != null && CH[last] && !done.has(last)) ? last : (NUMS.find(n => !done.has(n) && ready(CH[n])) || NUMS[0]);
    const nc = CH[next];
    let h = `<section class="card hero"><h1>${esc(TITLE)}</h1>
      <p class="muted">${B.source ? `${esc(B.source)}의 ` : '교재 '}차례대로 ${total}개 장이에요. 장마다 <b>핵심 정리</b>를 읽고, <b>용어</b>를 익히고, <b>퀴즈</b>로 확인해요.</p>
      <div class="track" role="progressbar" aria-label="완료한 장" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done.size}"><div style="width:${(done.size / total * 100).toFixed(1)}%"></div></div>
      <small>완료 <b>${done.size}</b> / ${total}개 장</small>
      <a class="continue" href="#ch/${next}"><div><span>${done.size ? '이어서 공부하기' : '여기서 시작하세요'}</span><b>${lab(next)} ${esc(nc.title)}</b></div><i>›</i></a>
      ${D.pdf ? `<a class="pdf" href="./${esc(P)}.pdf" download="${esc(TITLE)}.pdf">📕 책으로 보기 · PDF 받기 <small>A5 · ${esc(D.pdf)}</small></a>` : ''}</section>`;
    if (D.goals.length) h += `<details class="card goals"><summary>교재가 내세우는 목표</summary><ol>${goalsHTML()}</ol>
      <p class="muted">이 노트도 같은 방향을 따라요. 절마다 <b>생활 속 예</b>를 달고, 장 끝에서 <b>퀴즈</b>로 다시 확인해요.</p></details>`;
    {
      h += `<section class="card part"><h2>차례<small>교재 1~${CH[NUMS[NUMS.length - 1]].end}쪽</small></h2><ol class="chs">`;
      for (const n of NUMS) {
        const c = CH[n], isDone = done.has(n), b = bestOf(n);
        const sub = ready(c) ? `${pages(c)}${b != null ? ` · 퀴즈 최고 ${b}%` : ''}` : '준비 중';
        h += `<li><a class="chrow${isDone ? ' done' : ''}${ready(c) ? '' : ' soon'}" href="#ch/${n}"><span class="cn">${isDone ? '✓' : (n ? n : esc(B.zero[0]))}</span>
          <span class="ct">${esc(c.title)}<small>${sub}</small></span><span class="cs">${isDone ? '완료' : ''}</span></a></li>`;
      }
      h += '</ol></section>';
    }
    app.innerHTML = h;
  }

  // ---------- 장 ----------
  function chapterHead(c, tab) {
    const tabs = ready(c) ? `<div class="tabs" role="tablist">
      <a class="tab${tab === 'read' ? ' on' : ''}" href="#ch/${c.n}" role="tab" aria-selected="${tab === 'read'}">정리</a>
      <a class="tab${tab === 'terms' ? ' on' : ''}" href="#ch/${c.n}/terms" role="tab" aria-selected="${tab === 'terms'}">용어<small>${c.terms.length}</small></a>
      <a class="tab${tab === 'quiz' ? ' on' : ''}" href="#ch/${c.n}/quiz" role="tab" aria-selected="${tab === 'quiz'}">퀴즈<small>${c.quiz.length}</small></a></div>` : '';
    return `<p class="crumb"><a href="#">목차</a> › ${lab(c.n)}</p>
      <header class="chead"><div class="chno${c.n ? '' : ' pro'}"><small>${c.n ? 'CHAPTER' : esc(B.zero_en)}</small>${c.n ? `<b>${c.n}</b>` : `<b class="w2">${esc(B.zero)}</b>`}</div><div><h1>${esc(c.title)}</h1><p class="pages">${pages(c)}</p></div></header>
      ${ready(c) && c.q ? `<p class="question">${rich(c.q)}</p>` : ''}${tabs}`;
  }
  function chapterNav(n) {
    const i = NUMS.indexOf(n), pv = NUMS[i - 1], nx = NUMS[i + 1];
    return `<nav class="chnav">${pv != null ? `<a href="#ch/${pv}"><span>‹ 이전 장</span>${lab(pv)} ${esc(CH[pv].title)}</a>` : ''}${nx != null ? `<a class="nx" href="#ch/${nx}"><span>다음 장 ›</span>${lab(nx)} ${esc(CH[nx].title)}</a>` : ''}</nav>`;
  }
  function renderRead(c) {
    let h = `<p class="intro">${rich(c.intro)}</p>`;
    c.sections.forEach((s, i) => {
      const toc = c.toc[i], subPage = Object.fromEntries(toc.subs);
      h += `<section class="card sec"><h2>${secNo(c, i)}${rich(s.h)}<small class="spg">교재 ${toc.page}쪽</small></h2>`;
      let prev = null;
      for (const p of s.points) {
        const kick = p.s && p.s !== prev ? `<p class="sub">${esc(p.s)}<small>${subPage[p.s]}쪽</small></p>` : '';
        prev = p.s;
        h += `<div class="pt">${kick}<h3>${rich(p.t)}</h3><p>${rich(p.b)}</p>${p.ex ? `<p class="ex">${rich(p.ex)}</p>` : ''}</div>`;
      }
      if (s.think) h += `<div class="think"><p class="tk-k">${esc(B.think)}<small>${toc.think[0][1]}쪽</small></p><h3>${rich(s.think.t)}</h3><p>${rich(s.think.b)}</p></div>`;
      for (const f of s.figs || []) h += figHTML(f);
      h += '</section>';
    });
    h += `<section class="card take"><h2>한 줄 정리</h2><ul>${c.takeaways.map(t => `<li>${rich(t)}</li>`).join('')}</ul></section>`;
    h += doneBar(c.n);
    return h;
  }
  function doneBar(n) {
    const isDone = doneSet().has(n);
    return `<section class="card donebar"><p>${isDone ? '이 장을 완료했어요.' : '다 읽었으면 용어와 퀴즈로 확인해 보세요.'}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${isDone ? '' : `<a class="btn" href="#ch/${n}/terms">용어 보기</a>`}
      <button class="btn${isDone ? ' isdone' : ' main'}" data-done="${n}">${isDone ? '✓ 완료함 (취소)' : '이 장 완료'}</button></div></section>`;
  }
  function termCard(t) {
    return `<button class="term" type="button"><span class="tk">${esc(t.k)}</span>${t.en ? `<span class="te">${esc(t.en)}</span>` : ''}
      <span class="td">${rich(t.d)}</span>${t.ex ? `<span class="tx">${rich(t.ex)}</span>` : ''}<span class="th">눌러서 뜻 보기</span>
</button>`;
  }
  function renderTerms(c) {
    const hide = !!load(K.hide, false);
    return `<div class="tbar"><p>뜻을 가리고 먼저 떠올려 본 다음 눌러서 확인해 보세요.</p>
      <button class="switch" type="button" aria-pressed="${hide}" data-hide>뜻 가리기</button></div>
      <div class="terms${hide ? ' hide' : ''}">${c.terms.map(t => termCard(t)).join('')}</div>
      <p style="margin-top:18px"><a class="btn main" href="#ch/${c.n}/quiz">퀴즈 풀기 ›</a></p>`;
  }

  // 퀴즈: 들어올 때마다 문제 순서와 보기 순서를 섞는다.
  let Q = null;
  function startQuiz(c) {
    Q = { n: c.n, i: 0, ok: 0, miss: [], items: shuffle(c.quiz).map(q => {
      const o = shuffle(q.o.map((t, k) => ({ t, right: k === q.a })));
      return { q: q.q, o, x: q.x };
    }) };
  }
  function quizHTML() {
    const total = Q.items.length;
    if (Q.i >= total) {
      const pct = Math.round(Q.ok / total * 100);
      const prev = bestOf(Q.n);
      if (prev == null || pct > prev) { const b = load(K.best, {}); b[Q.n] = pct; save(K.best, b); }
      const isDone = doneSet().has(Q.n);
      const msg = pct === 100 ? '모두 맞혔어요! 이 장은 확실히 이해했어요.' : pct >= 70 ? '잘했어요. 틀린 문제만 한 번 더 읽어 보세요.' : '정리를 한 번 더 읽고 다시 풀어 보면 훨씬 쉬워져요.';
      return `<section class="card"><div class="score"><div class="big">${Q.ok} / ${total}</div><p>${msg}${prev != null ? ` (지금까지 최고 ${Math.max(prev, pct)}%)` : ''}</p></div>
        ${Q.miss.length ? `<h2>틀린 문제</h2><ul class="miss">${Q.miss.map(m => `<li><div class="mq">${rich(m.q)}</div><div class="ma">정답: ${rich(m.a)}</div><div class="mx">${rich(m.x)}</div></li>`).join('')}</ul>` : ''}
        <div class="qacts"><button class="btn" data-retry>다시 풀기</button>${isDone ? '' : `<button class="btn main" data-done="${Q.n}">이 장 완료</button>`}</div></section>`;
    }
    const it = Q.items[Q.i];
    return `<div class="qbar"><div class="track"><div style="width:${(Q.i / total * 100).toFixed(1)}%"></div></div><small>${Q.i + 1} / ${total}</small></div>
      <section class="card"><p class="qq">${rich(it.q)}</p><div class="opts">${it.o.map((o, k) => `<button class="opt" data-k="${k}"><i>${k + 1}</i><span>${rich(o.t)}</span></button>`).join('')}</div><div class="fbwrap"></div></section>`;
  }
  function answer(k) {
    const it = Q.items[Q.i];
    if (it.answered) return;
    it.answered = true;
    const right = it.o[k].right;
    if (right) Q.ok++; else Q.miss.push({ q: it.q, a: it.o.find(o => o.right).t, x: it.x });
    const btns = app.querySelectorAll('.opt');
    btns.forEach((b, j) => { b.disabled = true; if (it.o[j].right) b.classList.add('ok'); else if (j === k) b.classList.add('no'); });
    const last = Q.i === Q.items.length - 1;
    app.querySelector('.fbwrap').innerHTML = `<div class="fb ${right ? 'ok' : 'no'}"><strong>${right ? '정답이에요' : '아쉬워요'}</strong>${rich(it.x)}
      <button class="btn main" data-next>${last ? '결과 보기' : '다음 문제'}</button></div>`;
    app.querySelector('[data-next]').focus();
  }

  function renderChapter(n, tab) {
    const c = CH[n];
    setNav('');
    document.title = `${lab(n)} ${c.title} · ${TITLE}`;
    save(K.last, n);
    if (!ready(c)) {
      app.innerHTML = chapterHead(c, tab) + `<section class="card empty">이 장은 아직 준비 중이에요.</section>` + chapterNav(n);
      return;
    }
    let body;
    if (tab === 'terms') body = renderTerms(c);
    else if (tab === 'quiz') { if (!Q || Q.n !== n) startQuiz(c); body = `<div class="quiz">${quizHTML()}</div>`; }
    else body = renderRead(c);
    app.innerHTML = chapterHead(c, tab) + `<div class="pane">${body}</div>` + chapterNav(n);
  }

  // ---------- 용어집 ----------
  function renderGlossary() {
    setNav('#terms');
    document.title = `용어집 · ${TITLE}`;
    const all = [];
    for (const n of NUMS) if (ready(CH[n])) for (const t of CH[n].terms) all.push({ n, t });
    app.innerHTML = `<section class="card"><h1>용어집</h1><p class="muted">모든 장의 핵심 용어 ${all.length}개예요. 한국어나 영어로 찾아보세요.</p>
      <input class="search" type="search" placeholder="용어나 영어 이름으로 찾기" aria-label="용어 찾기"></section><div class="glist"></div>`;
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
      if (tab === 'quiz') { if (!Q || Q.n !== n || Q.i >= Q.items.length) Q = null; }
      renderChapter(n, tab);
    } else if (h === 'terms') renderGlossary();
    else renderHome();
    window.scrollTo(0, 0);
  }
  app.addEventListener('click', e => {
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
      answer(+t.dataset.k);
    } else if (t.hasAttribute('data-next')) {
      Q.i++;
      app.querySelector('.quiz').innerHTML = quizHTML();
      app.querySelector('.tabs')?.scrollIntoView({ block: 'start' });
    } else if (t.hasAttribute('data-retry')) {
      startQuiz(CH[Q.n]);
      app.querySelector('.quiz').innerHTML = quizHTML();
    }
  });
  window.addEventListener('hashchange', route);
  route();
  window.PSY = { data: D }; // 점검용
})();
