'use strict';
// 내 서재(첫 화면): 진도 표시, 목록형·카드형 보기, 비밀 목록.

// 진도: 각 공부 페이지가 이 브라우저에 남긴 기록을 읽어 보여 준다(읽기만 함).
(() => {
  const rows = [...document.querySelectorAll('.course[data-key]')];
  function paint(row) {
    const total = Number(row.dataset.total) || 1;
    const min = Number(row.dataset.min || 1); // 심리학은 0(서막)부터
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
