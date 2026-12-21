'use strict';
// 그래프·표·수식·그림 그리기와 글 꾸밈: 웹 페이지(web.js)와 책(book.js)이 함께 쓴다.
const EconFig = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 글 꾸밈: **굵게**, {漢字|かんじ} 읽는 법(루비), {{말}} 들을 수 있는 말(웹은 눌러서 듣고, 책은 그냥 글자)
  const ruby = s => s.replace(/\{([^{}|]+)\|([^{}|]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
  const rich = s => ruby(esc(s).replace(/\{\{((?:[^{}]|\{[^{}|]+\|[^{}|]+\})+)\}\}/g, (m, t) =>
      `<span class="say" data-say="${t.replace(/\{([^{}|]+)\|[^{}|]+\}/g, '$1')}">${t}</span>`))
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  // 수식 한 줄: x^2·x^{n+1} 위첨자, y_t·y_{t-1} 아래첨자
  const mathLine = s => esc(s).replace(/([\^_])(\{([^{}]+)\}|([A-Za-z0-9*′+\-]))/g,
    (m, op, _, grp, one) => `<${op === '^' ? 'sup' : 'sub'}>${grp || one}</${op === '^' ? 'sup' : 'sub'}>`);
  // ---------- 그림 ----------
  // 글자 폭 어림(12.5px 글꼴): 한글 12.5, 그 밖 7
  const tw = t => [...String(t)].reduce((w, ch) => w + (/[ㄱ-힣]/.test(ch) ? 12.5 : 7), 0);
  function graphSVG(f, id) {
    const its = f.items || [];
    const ylw = Math.max(0, ...its.filter(it => it.t === 'pt' && it.yl).map(it => tw(it.yl)));
    const L = Math.max(46, Math.ceil(ylw) + 14), R = 340, T = 18, B = 232, W = 366, H = 272;
    const X = x => +(L + (R - L) * x / 100).toFixed(1);
    const Y = y => +(B - (B - T) * y / 100).toFixed(1);
    const smoothPath = pts => {
      if (pts.length < 3) return 'M' + pts.map(p => `${X(p[0])},${Y(p[1])}`).join('L');
      const P = pts.map(p => [X(p[0]), Y(p[1])]);
      let d = `M${P[0][0]},${P[0][1]}`;
      for (let i = 0; i < P.length - 1; i++) {
        const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
        const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
        const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
        d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`;
      }
      return d;
    };
    // 글자는 모아 두었다가 겹치지 않게 놓는다(먼저 넣은 것이 자리를 차지한다).
    const labels = [];
    const lab = (x, y, s, cls, anchor, tries) => labels.push({ x, y, s, cls, anchor, tries });
    const order = { area: 0, line: 1, arrow: 2, pt: 3, text: 4 };
    const sorted = its.slice().sort((a, b) => order[a.t] - order[b.t]);
    let g = '';
    for (const it of sorted) {
      const c = it.c == null ? 1 : it.c;
      if (it.t === 'area') {
        g += `<polygon class="f${c}" fill-opacity=".22" points="${it.p.map(p => `${X(p[0])},${Y(p[1])}`).join(' ')}"/>`;
        if (it.label) {
          const lp = it.lp || [it.p.reduce((s, p) => s + p[0], 0) / it.p.length, it.p.reduce((s, p) => s + p[1], 0) / it.p.length];
          lab(X(lp[0]), Y(lp[1]) + 4, it.label, 'lb sm', 'middle', [[0, 0], [0, 12], [0, -12]]);
        }
      } else if (it.t === 'line') {
        const d = it.smooth ? smoothPath(it.p) : 'M' + it.p.map(p => `${X(p[0])},${Y(p[1])}`).join('L');
        g += `<path class="ln k${c}${it.dash ? ' dash' : ''}" d="${d}"/>`;
        if (it.label) {
          const end = it.p[it.p.length - 1];
          if (it.lp) lab(X(it.lp[0]), Y(it.lp[1]) + 4, it.label, 'lb', 'middle', [[0, 0], [0, 13], [0, -13]]);
          else {
            const right = X(end[0]) > R - 30;
            lab(X(end[0]) + (right ? -2 : 5), Y(end[1]) - 5, it.label, 'lb', right ? 'end' : 'start', [[0, 0], [0, 17], [0, -13], [0, 30]]);
          }
        }
      } else if (it.t === 'arrow') {
        const [a, b] = it.p;
        g += `<line class="ar" x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" marker-end="url(#ah${id})"/>`;
      } else if (it.t === 'pt') {
        const [x, y] = it.p;
        g += `<path class="gd" d="M${X(x)},${Y(y)}L${X(x)},${B}M${X(x)},${Y(y)}L${L},${Y(y)}"/>`;
        g += `<circle class="dotp" cx="${X(x)}" cy="${Y(y)}" r="4.5"/>`;
        if (it.label) lab(X(x) + 7, Y(y) - 7, it.label, 'lb', 'start', [[0, 0], [0, 20], [-14, 0, 'end'], [-14, 20, 'end'], [0, -13], [0, 33]]);
        if (it.xl) lab(X(x), B + 16, it.xl, 'axt', 'middle', [[0, 0], [0, 13]]);
        if (it.yl) lab(L - 6, Y(y) + 4, it.yl, 'axt', 'end', [[0, 0], [0, 6], [0, -6]]);
      } else if (it.t === 'text') {
        lab(X(it.p[0]), Y(it.p[1]) + 4, it.s, 'lb sm', 'middle', [[0, 0], [0, 12], [0, -12]]);
      }
    }
    const boxOf = (x, y, w, anchor) => {
      const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
      return [x0 - 3, y - 12, x0 + w + 3, y + 3];
    };
    const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const placed = [];
    let txt = '';
    for (const l of labels) {
      const w = tw(l.s) * (l.cls === 'axt' ? 0.96 : 1);
      let best = null;
      for (const [dx, dy, an] of l.tries) {
        let anchor = an || l.anchor, x = l.x + dx;
        const y = l.y + dy;
        let bx = boxOf(x, y, w, anchor);
        if (bx[2] > W - 2) { anchor = 'end'; x = Math.min(x, W - 2); bx = boxOf(x, y, w, anchor); }
        if (bx[0] < 2) { anchor = 'start'; x = Math.max(x, 2); bx = boxOf(x, y, w, anchor); }
        const cand = { x, y, anchor, bx };
        if (!best) best = cand;
        if (!placed.some(p => hit(p, bx))) { best = cand; break; }
      }
      placed.push(best.bx);
      txt += `<text class="${l.cls}" x="${best.x}" y="${best.y}" text-anchor="${best.anchor}">${esc(l.s)}</text>`;
    }
    const axes = `<defs><marker id="ah${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ah" d="M0,0L10,5L0,10z"/></marker></defs>
      <path class="ax" d="M${L},${T - 8}L${L},${B}L${R + 8},${B}"/>
      <text class="axt" x="${L + 6}" y="${T - 2}">${esc(f.y || '')}</text>
      <text class="axt" x="${W - 2}" y="${B + 34}" text-anchor="end">${esc(f.x || '')}</text>`;
    const label = [f.title, f.cap].filter(Boolean).join(' — ');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label || '그래프')}">${axes}${g}<g class="labels">${txt}</g></svg>`;
  }
  let figSeq = 0;
  function figHTML(f) {
    let body;
    if (f.type === 'math') {
      body = `<div class="math">${f.lines.map(l => `<div>${mathLine(l)}</div>`).join('')}</div>`;
    } else if (f.type === 'img') {
      body = `<img class="fimg" src="${esc(f.src)}" alt="${esc(f.alt)}">`;
    } else if (f.type === 'table') {
      body = `<div class="tscroll"><table class="ftab">${f.head.some(c => c) ? `<thead><tr>${f.head.map(c => `<th>${rich(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${f.rows.map(r => `<tr>${r.map(c => `<td>${rich(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    } else {
      body = graphSVG(f, ++figSeq);
    }
    return `<figure class="fig">${f.title ? `<div class="ft">${rich(f.title)}</div>` : ''}${body}${f.cap ? `<p class="cap">${rich(f.cap)}</p>` : ''}</figure>`;
  }

  return { esc, rich, figHTML, graphSVG };
})();
