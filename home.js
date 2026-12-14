'use strict';
// 공부 목록 타일: 각 공부 페이지가 이 브라우저에 남긴 진도를 읽어 보여 준다(읽기만 함).
(() => {
  // [타일 id, localStorage 키]
  const TILES = [['tileJapanese', 'jp20-done'], ['tileEcon', 'econ-done'], ['tileEcon2', 'econ2-done'], ['tilePsy', 'psy-done']];
  function paint(id, key) {
    const tile = document.getElementById(id);
    if (!tile) return;
    const total = Number(tile.dataset.total) || 1;
    const min = Number(tile.dataset.min || 1); // 심리학은 0(서막)부터
    let done = [];
    try { done = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { done = []; }
    const n = Array.isArray(done) ? done.filter(x => Number.isInteger(x) && x >= min && x < min + total).length : 0;
    tile.querySelector('.done').textContent = String(n);
    const bar = tile.querySelector('.track');
    bar.setAttribute('aria-valuenow', String(n));
    bar.firstElementChild.style.width = (n / total * 100).toFixed(1) + '%';
  }
  const all = () => TILES.forEach(t => paint(...t));
  all();
  // 다른 탭에서 공부하고 돌아오면 다시 그린다.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) all(); });
  window.addEventListener('storage', e => { const t = TILES.find(x => x[1] === e.key); if (t) paint(...t); });
})();
