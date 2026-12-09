'use strict';
// 공부 목록 타일: 각 공부 페이지가 이 브라우저에 남긴 진도를 읽어 보여 준다(읽기만 함).
(() => {
  const tile = document.getElementById('tileJapanese');
  if (!tile) return;
  const total = Number(tile.dataset.total) || 60;
  function paint() {
    let done = [];
    try { done = JSON.parse(localStorage.getItem('jp20-done') || '[]'); } catch (e) { done = []; }
    const n = Array.isArray(done) ? done.filter(x => Number.isInteger(x) && x >= 1 && x <= total).length : 0;
    tile.querySelector('.done').textContent = String(n);
    const bar = tile.querySelector('.track');
    bar.setAttribute('aria-valuenow', String(n));
    bar.firstElementChild.style.width = (n / total * 100).toFixed(1) + '%';
  }
  paint();
  // 다른 탭에서 공부하고 돌아오면 다시 그린다.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
  window.addEventListener('storage', e => { if (e.key === 'jp20-done') paint(); });
})();
