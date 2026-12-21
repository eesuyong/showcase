'use strict';
// 내 서재(첫 화면): 진도 표시, 목록형·카드형 보기, 비밀 목록.
// index.html에서 읽는 것: 교재 줄 .course[data-key|data-total|data-min], .views 버튼,
// #secret(로고)·#hiddenMenu·#hideAgain, 화면 정보 #screenInfo [data-f]·#copyScreen. 이 이름을 바꾸면 여기도 바꾼다.

// 진도: 각 공부 페이지가 이 브라우저에 남긴 기록을 읽어 보여 준다(읽기만 함).
(() => {
  const rows = [...document.querySelectorAll('.course[data-key]')];
  function paint(row) {
    const total = Number(row.dataset.total) || 1;
    const min = Number(row.dataset.min || 1); // 서막(0장)이 있는 교재는 data-min="0"
    let done = [];
    try { done = JSON.parse(localStorage.getItem(row.dataset.key) || '[]'); } catch (e) { done = []; }
    const n = Array.isArray(done) ? done.filter(x => Number.isInteger(x) && x >= min && x < min + total).length : 0;
    row.querySelector('.done').textContent = String(n);
    row.querySelector('progress').value = n;
  }
  const all = () => rows.forEach(paint);
  all();
  // 다른 탭에서 공부하고 돌아오면 다시 그린다.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) all(); });
  window.addEventListener('storage', e => rows.filter(r => r.dataset.key === e.key).forEach(paint));
})();

// 보기 방식: 목록형·카드형. 고른 것을 이 브라우저에 기억한다.
(() => {
  const KEY = 'home-view', buttons = [...document.querySelectorAll('.views button')];
  function set(mode) {
    if (mode !== 'list' && mode !== 'cards') mode = 'list';
    document.body.dataset.view = mode;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }
  try { set(localStorage.getItem(KEY)); } catch (e) { set('list'); }
  for (const b of buttons) b.addEventListener('click', () => { set(b.dataset.mode); try { localStorage.setItem(KEY, b.dataset.mode); } catch (e) {} });
})();

// 비밀 목록: 맨 위 eesuyong 로고를 3초 동안 누르면 열린다. 기억하지 않으므로 새로고침하면 다시 숨는다(2026-12-21 결정).
// 공개 저장소라 숨길 뿐 보호는 아니다. 주소를 아는 사람은 숨긴 페이지를 열 수 있다.
(() => {
  const key = document.getElementById('secret'), menu = document.getElementById('hiddenMenu');
  if (!key || !menu) return;
  let timer = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  key.addEventListener('pointerdown', () => {
    stop();
    timer = setTimeout(() => {
      timer = null;
      menu.hidden = false;
      if (navigator.vibrate) navigator.vibrate(30);
      menu.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 3000);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) key.addEventListener(ev, stop);
  key.addEventListener('contextmenu', e => e.preventDefault());  // 길게 누를 때 뜨는 메뉴 막기
  document.getElementById('hideAgain').addEventListener('click', () => { menu.hidden = true; window.scrollTo(0, 0); });
})();

// 화면 정보(비밀 목록): fit.js가 맞춘 기기 표(fit.js 위 주석)를 실제 기기에서 확인하는 데 쓴다.
(() => {
  const box = document.getElementById('screenInfo');
  if (!box) return;
  const fit = document.querySelector('script[data-w]');
  const W = Number(fit && fit.dataset.w) || 820;
  const on = Math.ceil(W * 11 / 9.4); // fit.js가 켜지는 최소 폭(1.1배)
  const out = {};
  function measure() {
    const dpr = Math.round(devicePixelRatio * 100) / 100;
    const touch = matchMedia('(pointer: coarse)').matches, land = matchMedia('(orientation: landscape)').matches;
    const z = document.documentElement.style.getPropertyValue('--z') || '1';
    out.view = innerWidth + ' × ' + innerHeight;
    out.screen = screen.width + ' × ' + screen.height;
    out.dpr = String(dpr);
    out.px = Math.round(screen.width * dpr) + ' × ' + Math.round(screen.height * dpr);
    out.input = (touch ? '터치' : '마우스') + ' · ' + (land ? '가로' : '세로');
    out.zoom = z === '1' ? '꺼짐 · ' + on + 'px부터' : z + '배';
    for (const dd of box.querySelectorAll('[data-f]')) dd.textContent = out[dd.dataset.f];
  }
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(measure, 500); }; // fit.js가 배율을 정한 뒤에 잰다
  measure();
  addEventListener('resize', later);
  addEventListener('orientationchange', later);
  const copy = document.getElementById('copyScreen');
  copy.addEventListener('click', async () => {
    const text = [...box.querySelectorAll('.facts div')].map(d => d.querySelector('dt').textContent + ': ' + d.querySelector('dd').textContent).join('\n');
    try { await navigator.clipboard.writeText(text); copy.textContent = '복사했어요'; } catch (e) { copy.textContent = '복사 안 됨'; }
    setTimeout(() => { copy.textContent = '값 복사'; }, 1500);
  });
})();
