'use strict';
// 책(PDF)용 쪽 나누기: 글 덩어리를 A5 쪽에 차례로 채우고, 넘치면 다음 쪽으로 넘긴다.
// 다 채운 뒤 차례·찾아보기·정답 쪽수를 채운다. 결과는 body의 data-* 에 적는다(build_book.py가 읽음).
(() => {
  const D = JSON.parse(document.getElementById('data').textContent);
  const { esc, rich, figHTML } = EconFig;
  const CH = D.chapters;
  const book = document.getElementById('book');
  const NUM = ['①', '②', '③', '④', '⑤'];
  const pages = [];
  const overflow = [];

  // ---------- 쪽 ----------
  let ctx = { left: '', right: '' };
  function newPage(kind) {
    const no = pages.length + 1;
    const p = document.createElement('section');
    p.className = `page ${no % 2 ? 'R' : 'L'}${kind ? ' ' + kind : ''}`;
    p.dataset.no = no;
    const bare = /cover|partp|bare/.test(kind || '');
    p.innerHTML = (bare ? '' : `<div class="rh"><span>${no % 2 ? ctx.right : ctx.left}</span></div>`) +
      '<div class="body"></div>' + (/cover|blank/.test(kind || '') ? '' : `<div class="fn">${no}</div>`);
    book.append(p);
    pages.push(p);
    return p.querySelector('.body');
  }
  const over = body => body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1;

  // 덩어리 {html, brk(새 쪽에서 시작), keep(다음 덩어리와 붙임), kind(쪽 종류), ctx}
  let cur = null;
  function flow(blocks) {
    for (const b of blocks) {
      if (b.ctx) ctx = b.ctx;
      if (b.full) { const body = newPage(b.kind); body.innerHTML = b.html; if (over(body)) overflow.push(pages.length); cur = null; continue; }
      if (!cur || b.brk) cur = newPage(b.kind);
      const t = document.createElement('template');
      t.innerHTML = b.html.trim();
      const el = t.content.firstElementChild;
      if (b.keep) el.dataset.keep = '1';
      cur.append(el);
      if (!over(cur)) continue;
      // 넘쳤다: 이 덩어리와, 바로 앞에 붙어 있던 제목들을 다음 쪽으로
      const carry = [el];
      el.remove();
      while (cur.lastElementChild && cur.lastElementChild.dataset.keep) carry.unshift(cur.lastElementChild), cur.lastElementChild.remove();
      if (!cur.children.length) { // 빈 쪽에도 안 들어가는 덩어리: 그냥 둔다
        carry.forEach(x => cur.append(x));
        overflow.push(pages.length);
        continue;
      }
      cur = newPage(b.kind);
      carry.forEach(x => cur.append(x));
      if (over(cur)) overflow.push(pages.length);
    }
  }

  // ---------- 내용 ----------
  const ch = n => CH[n];
  const NUMS = Object.keys(CH).map(Number).filter(n => Array.isArray(CH[n].sections)).sort((x, y) => x - y); // 아직 안 쓴 장은 책에서 뺀다
  const B = D.book, U = B.unit || '장';
  const range = c => !B.pages ? '' : c.end ? `교재 ${c.page}~${c.end}쪽` : `교재 ${c.page}쪽~`;
  const pgs = p => B.pages && p != null ? `<small>${p}쪽</small>` : '';
  const secNo = (c, i) => c.n ? `${c.n}-${i + 1} ` : '';
  const PARTS = (B.parts || []).map((p, i) => Object.assign({ n: i + 1 }, p));
  // 표지 그림: 겹친 책장 모양(교재와 상관없는 무늬)
  const coverSVG = `<svg viewBox="0 0 300 220" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M110 175 C150 160 170 160 195 172 C220 160 240 160 280 175" stroke="#fff" stroke-opacity=".55" stroke-width="3"/>
    <path d="M110 150 C150 135 170 135 195 147 C220 135 240 135 280 150" stroke="#9fc0ee" stroke-width="4"/>
    <path d="M110 125 C150 110 170 110 195 122 C220 110 240 110 280 125" stroke="#f3c2cd" stroke-width="4"/>
    <path d="M195 122 L195 172" stroke="#fff" stroke-opacity=".55" stroke-width="2.4"/>
    <circle cx="195" cy="80" r="12" fill="#fff" fill-opacity=".85" stroke="none"/></g></svg>`;

  const blocks = [];
  blocks.push({ full: true, kind: 'cover', html: `<div class="cv">${coverSVG}<div class="k">${esc(B.en || '')}</div><h1>${esc(B.title)}</h1>
    <div class="sub">${B.source ? '교재 차례를 따라 읽는 ' : ''}${NUMS.length}개 ${U} 정리 노트<br>핵심 정리 · 용어 · 확인 문제</div><div class="meta">개인 공부용 · ${D.date}</div></div>` });
  let gk = 0;
  const goals = D.goals.map(g => `<li><b>${esc(g.h)}</b> — ${g.items.map(t => `${++gk}. ${esc(t)}`).join(' ')}</li>`).join('');
  blocks.push({ full: true, kind: 'bare', html: `<div class="howto"><h1 class="fronth">이 책의 구성</h1>
    <p>${B.source ? `${esc(B.source)}의 ${NUMS.length}개 ${U}을 같은 차례로 정리했어요. 교재를 읽기 전에 훑어보거나, 읽은 뒤 복습할 때 쓰세요.` : `${NUMS.length}개 ${U}으로 정리했어요.`} ${U}마다 다음 순서로 되어 있어요.</p>
    <ol><li><b>이 ${U}의 질문</b> — ${U} 전체가 답하려는 물음 한 줄</li>${NUMS.some(n => (ch(n).aims || []).length) ? `<li><b>이 ${U}을 마치면</b> — 다 읽고 나서 설명하거나 판단할 수 있어야 할 것. 확인 문제가 이것을 묻는다</li>` : ''}<li><b>핵심 정리</b> — 절·소절 순서대로 요점과 생활 속 예(<b>예</b>), 그림과 표</li>
    ${NUMS.some(n => (ch(n).sections || []).some(s => s.think)) ? `<li><b>${esc(B.think)}</b> — 교재의 같은 이름 꼭지를 따져 보는 상자</li>` : ''}
    <li><b>한 줄 정리</b> — 장을 덮기 전에 기억할 것</li><li><b>핵심 용어</b> — 뜻과 원어</li><li><b>확인 문제</b> — 정답과 해설은 책 끝 「정답과 해설」에 있어요</li></ol>
    <p>${B.pages ? '절 제목 옆의 쪽수와 소절 이름 옆의 쪽수는 교재 쪽이에요. ' : ''}책 끝의 「찾아보기」에서 용어를 가나다순으로 찾을 수 있어요.</p>
    ${goals ? `<h2 class="goalh">교재가 내세우는 목표</h2><ul class="goall">${goals}</ul>` : ''}
    <p class="note">설명·예·문제·그림은 이 노트를 위해 새로 쓴 것이고, 예의 숫자는 이해를 돕기 위한 가상의 값이에요. 웹 페이지에서는 같은 내용으로 퀴즈를 바로 풀고 진도를 기록할 수 있어요.</p></div>` });
  // 차례(쪽수 자리는 나중에 채움)
  blocks.push({ brk: true, kind: 'bare', keep: true, html: '<h1 class="fronth">차례</h1>' });
  for (const n of NUMS) {
    const c = ch(n), part = PARTS.find(p => p.chs[0] === n);
    if (part) blocks.push({ kind: 'bare', keep: true, html: `<p class="tocpart">${part.n}부 ${esc(part.title)}</p>` });
    blocks.push({ kind: 'bare', keep: true, html: `<a class="tocp" href="#c${n}"><span class="pn">${c.label}</span>${esc(c.title)}<span class="dots"></span><span class="pg" data-ref="c${n}">000</span></a>` });
    (c.sections || []).forEach((s, i) => blocks.push({ kind: 'bare', html: `<a class="toce" href="#s${n}-${i}"><span class="no">${c.n ? `${n}-${i + 1}` : ''}</span><span class="tt">${esc(s.h)}</span><span class="dots"></span><span class="pg" data-ref="s${n}-${i}">000</span></a>` }));
  }
  blocks.push({ kind: 'bare', html: `<a class="tocp" href="#ans"><span class="pn">부록</span>정답과 해설<span class="dots"></span><span class="pg" data-ref="ans">000</span></a>` });
  blocks.push({ kind: 'bare', html: `<a class="tocp" href="#idx"><span class="pn">부록</span>찾아보기<span class="dots"></span><span class="pg" data-ref="idx">000</span></a>` });

  const terms = [];
  for (const n of NUMS) {
    const c = ch(n);
    const head = `<b>${c.label}</b> ${esc(c.title)}`;
    blocks.push({ full: true, kind: 'partp', ctx: { left: head, right: head }, html: `<div class="pt-band" id="c${n}"><div class="k">${n ? esc(B.unit_en || 'CHAPTER') : esc(B.zero_en)}</div><div class="n${n ? '' : ' w2'}">${n ? n : esc(B.zero)}</div><h1>${esc(c.title)}</h1></div>
      <ol class="pt-list">${c.sections.map((s, i) => `<li>${c.n ? `<span>${n}-${i + 1}</span>` : ''}${esc(s.h)}<small data-ref="s${n}-${i}">000쪽</small></li>`).join('')}</ol>
      ${range(c) ? `<p class="pt-src">${range(c)}</p>` : ''}` });
    blocks.push({ brk: true, html: `<div class="opener"><p class="q" data-k="이 ${U}의 질문">${rich(c.q)}</p><p class="intro">${rich(c.intro)}</p>${c.aims && c.aims.length ? `<div class="aims"><b>이 ${U}을 마치면</b><ul>${c.aims.map(a => `<li>${rich(a)}</li>`).join('')}</ul></div>` : ''}</div>` });
    c.sections.forEach((s, i) => {
      const toc = c.toc[i], subPage = Object.fromEntries(toc.subs);
      blocks.push({ keep: true, ctx: { left: head, right: `<b>${c.n ? `${n}-${i + 1}` : c.label}</b> ${esc(s.h)}` },
        html: `<h3 class="sh" id="s${n}-${i}">${secNo(c, i)}${rich(s.h)}${B.pages && toc.page != null ? `<small>교재 ${toc.page}쪽</small>` : ''}</h3>` });
      let prev = null;
      for (const pt of s.points) {
        if (pt.s && pt.s !== prev) blocks.push({ keep: true, html: `<p class="subh">${esc(pt.s)}${pgs(subPage[pt.s])}</p>` });
        prev = pt.s;
        blocks.push({ html: `<div class="pt"><h4>${rich(pt.t)}</h4><p>${rich(pt.b)}</p></div>` });
        if (pt.ex) blocks.push({ html: `<p class="ex">${rich(pt.ex)}</p>` });
      }
      if (s.think) blocks.push({ html: `<div class="think"><p class="tk-k">${esc(B.think)}${B.pages && toc.think[0] && toc.think[0][1] != null ? ` · 교재 ${toc.think[0][1]}쪽` : ''}</p><h4>${rich(s.think.t)}</h4><p>${rich(s.think.b)}</p></div>` });
      for (const f of s.figs || []) blocks.push({ html: figHTML(f) });
    });
    blocks.push({ html: `<div class="take"><h3>한 줄 정리</h3><ul>${c.takeaways.map(t => `<li>${rich(t)}</li>`).join('')}</ul></div>` });
    blocks.push({ keep: true, html: `<h3 class="blockh">핵심 용어</h3>` });
    c.terms.forEach((t, i) => {
      const id = `t${n}-${i}`;
      terms.push({ id, k: t.k, en: t.en || '' });
      blocks.push({ html: `<div class="term" id="${id}"><div class="k">${rich(t.k)}${t.en ? `<small>${rich(t.en)}</small>` : ''}</div>
        <div class="d">${rich(t.d)}${t.ex ? `<span class="x">${rich(t.ex)}</span>` : ''}</div></div>` });
    });
    blocks.push({ keep: true, html: `<h3 class="blockh">확인 문제</h3>` });
    // 종류별: 4지선다는 보기, O/X는 (O / X), 계산은 답 칸. 그림이 붙은 문제는 그림을 함께 넣는다.
    c.quiz.forEach((q, i) => {
      const t = q.t || 'mc', tag = t === 'ox' ? '<em>O/X</em>' : t === 'num' ? '<em>계산</em>' : '';
      const tail = t === 'mc' ? `<ol>${q.o.map((o, k) => `<li><i>${NUM[k]}</i>${rich(o)}</li>`).join('')}</ol>`
        : t === 'ox' ? '<p class="oxline">( O / X )</p>' : `<p class="numline">답: <span></span>${q.unit ? esc(q.unit) : ''}</p>`;
      blocks.push({ html: `<div class="qz"><div class="qq"><span>${i + 1}.</span><div>${tag}${rich(q.q)}</div></div>${q.fig ? figHTML(q.fig) : ''}${tail}</div>` });
    });
    blocks.push({ html: `<p class="ansref">정답과 해설 → <span data-ref="a${n}">000</span>쪽</p>` });
  }

  // 정답과 해설
  const ax = { left: '<b>부록</b> 정답과 해설', right: '<b>부록</b> 정답과 해설' };
  blocks.push({ full: true, kind: 'partp', ctx: ax, html: `<div class="pt-band" id="ans"><div class="k">APPENDIX</div><div class="n">A</div><h1>정답과 해설</h1></div>
    <ol class="pt-list"><li><span>부록</span>정답과 해설<small data-ref="ans1">000쪽</small></li><li><span>부록</span>찾아보기<small data-ref="idx">000쪽</small></li></ol>` });
  let firstAns = true;
  for (const n of NUMS) {
    const c = ch(n);
    blocks.push({ brk: firstAns, keep: true, html: `<div class="ansh" id="a${n}">${c.label} ${esc(c.title)}</div>` });
    firstAns = false;
    const key = q => (q.t || 'mc') === 'mc' ? NUM[q.a] : q.t === 'ox' ? (q.a ? 'O' : 'X') : `${q.a.toLocaleString('ko-KR', { maximumFractionDigits: 4 })}${q.unit ? ' ' + esc(q.unit) : ''}`;
    c.quiz.forEach((q, i) => blocks.push({ html: `<div class="ans"><b>${i + 1}. ${key(q)}</b><span>${rich(q.x)}</span></div>` }));
  }
  flow(blocks);

  // 찾아보기: 2단, 가나다순, 같은 용어는 쪽을 모은다
  const pageOf = id => { const el = document.getElementById(id); return el ? +el.closest('.page').dataset.no : 0; };
  const merged = new Map();
  for (const t of terms) {
    const key = t.k;
    if (!merged.has(key)) merged.set(key, { k: t.k, en: t.en, pages: [] });
    const pg = pageOf(t.id);
    if (!merged.get(key).pages.includes(pg)) merged.get(key).pages.push(pg);
  }
  const plainK = k => k.replace(/\{\{|\}\}/g, '').replace(/\{([^{}|]+)\|[^{}|]+\}/g, '$1');  // 읽는 법·듣기 표시를 뺀 글자
  const items = [...merged.values()].sort((a, b) => plainK(a.k).localeCompare(plainK(b.k), 'ko'));
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const head = s => { const c = s.charCodeAt(0); if (c >= 0xAC00 && c <= 0xD7A3) { const h = CHO[Math.floor((c - 0xAC00) / 588)]; return { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' }[h] || h; } return '숫자·영문'; };
  ctx = { left: '<b>부록</b> 찾아보기', right: '<b>부록</b> 찾아보기' };
  const ixHtml = [];
  let g = '';
  for (const it of items) {
    const h = head(plainK(it.k));
    if (h !== g) { ixHtml.push(`<div class="ixg">${h}</div>`); g = h; }
    ixHtml.push(`<div class="ix"><span class="t">${rich(it.k)}</span><span class="e">${rich(it.en)}</span><span class="p">${it.pages.join(', ')}</span></div>`);
  }
  let body = newPage();
  body.innerHTML = '<h1 class="fronth" id="idx">찾아보기</h1><div class="cols2"></div>';
  let col = body.querySelector('.cols2');
  const fit = () => { col.style.height = (body.clientHeight - col.offsetTop) + 'px'; };
  fit();
  for (const h of ixHtml) {
    const t = document.createElement('template'); t.innerHTML = h;
    const el = t.content.firstElementChild;
    col.append(el);
    if (col.scrollWidth > col.clientWidth + 1) {
      el.remove();
      const prev = col.lastElementChild;
      const carry = [el];
      if (prev && prev.classList.contains('ixg')) { prev.remove(); carry.unshift(prev); }
      body = newPage();
      body.innerHTML = '<div class="cols2"></div>';
      col = body.querySelector('.cols2');
      fit();
      carry.forEach(x => col.append(x));
    }
  }

  // 쪽수 채우기
  document.querySelector('[data-ref="ans1"]')?.setAttribute('data-ref', `a${NUMS[0]}`);
  document.querySelectorAll('[data-ref]').forEach(el => {
    const pg = pageOf(el.dataset.ref);
    el.textContent = el.textContent.replace('000', String(pg));
  });
  document.body.dataset.pages = pages.length;
  document.body.dataset.overflow = overflow.join(',');
  document.body.dataset.done = '1';
})();
