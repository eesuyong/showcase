/* 가로로 놓은 폴더블·태블릿에서 화면 전체를 폭에 맞게 키운다(세로 화면·PC는 그대로).
   release.py가 공부 페이지 <head>에 넣고, showcase 홈에는 fit.js 파일로 복사한다.
   data-w = 그 페이지 본문의 최대 폭(px). 본문이 화면 폭의 94%를 넘지 않는 만큼 1.1~1.6배로 키운다.
   켜지는 조건: 가로 + 터치 화면 + 폭 ≥ data-w × 1.1 ÷ 0.94 (800 → 937px, 820 → 960px, 860 → 1007px).

   맞춘 기기(2026-12 기준, 폭×높이는 세로로 들었을 때의 CSS px). 실제 값은 첫 화면 비밀 목록 '화면 정보'에서 본다.
     iPhone Duo 접은 화면    5.4" 1398×2034  → 466×678 (배율 3)          가로로 돌려도 678px → 그대로
     iPhone Duo 펼친 화면    7.6" 1878×2670  → 669×약 951 (배율 3이라 알리지만 실제로는 약 2.8배로 그림)
                                                가로 약 951px → 첫 화면만 1.1배, 과목 페이지는 그대로
       2026-12-21 실측(펼친 화면 세로): 보이는 화면 669×867. 이때 screen 값은 접은 화면 것(466×678)이 나온다
       (Safari가 펼쳐도 screen.width/height를 바꾸지 않음). fit.js는 보이는 폭으로 고르므로 영향 없다.
     iPhone 16·17 Pro        6.3"             → 402×874 (배율 3)            가로 874px → 그대로
     Legion Y700 3세대       8.8" 1600×2560  → 약 800×1280 (배율 2 추정)  가로 1280px → 첫 화면 1.5배, 경제·심리 1.4배, 일본어 1.3배
     PC(Mac)                 마우스·트랙패드(pointer: fine)라 켜지지 않음
   출처: apple.com/iphone-duo/specs, yesviz.com/devices/iphone-17-pro, gsmarena.com Lenovo Legion Y700 (2025).
   '추정'은 실제 픽셀을 흔한 배율로 나눈 값이다. 기기에서 잰 값이 다르면 이 표를 고친다.

   CSS 미디어 쿼리로 하지 않는 까닭: 폰을 돌리는 도중(회전 애니메이션 중)에 배율이 바뀌면
   iOS Safari가 화면 확대 배율·가로 스크롤을 엉뚱한 값으로 남겨서 정렬이 틀어진다.
   그래서 회전이 끝난 뒤에 한 번만 배율을 정하고, 남은 확대·가로 밀림을 되돌리고, 읽던 위치를 지킨다. */
(function () {
  var W = +(document.currentScript && document.currentScript.dataset.w) || 820;
  var root = document.documentElement, cur = 0, timer = 0;
  var land = matchMedia('(orientation: landscape) and (pointer: coarse)');

  function want() {
    if (!land.matches) return 1;
    // 미디어 쿼리 폭은 zoom의 영향을 받지 않아서, 지금 배율과 상관없이 실제 화면 폭으로 고른다
    for (var z = 16; z > 10; z--) if (matchMedia('(min-width: ' + Math.ceil(W * z / 9.4) + 'px)').matches) return z / 10;
    return 1;
  }

  function resetScale() {
    // 회전 뒤 남은 확대 배율을 1로 되돌린다(잠깐 maximum-scale=1을 걸었다 푼다)
    var m = document.querySelector('meta[name="viewport"]');
    if (!m) return;
    var c = m.getAttribute('content');
    if (c.indexOf('maximum-scale') >= 0) return;
    m.setAttribute('content', c + ', maximum-scale=1');
    setTimeout(function () { m.setAttribute('content', c); }, 500);
  }

  // 읽던 위치(문서 안의 비율). 회전이 시작되면 얼려 두었다가 끝난 뒤 그 자리로 돌려놓는다
  var se = document.scrollingElement || root, saved = 0, frozen = false;
  function where() { var room = se.scrollHeight - innerHeight; return room > 0 ? scrollY / room : 0; }
  addEventListener('scroll', function () { if (!frozen) saved = where(); }, { passive: true });

  function apply(rotated) {
    var z = want(), first = !cur;
    if (z !== cur) {
      cur = z;
      root.style.zoom = z === 1 ? '' : String(z);
      root.style.setProperty('--z', String(z));
    } else if (!rotated) { frozen = false; return; }
    if (first) return;
    resetScale();
    requestAnimationFrame(function () {
      // 가로 밀림은 0으로, 세로는 읽던 비율 그대로
      // behavior: 'instant' — 부드러운 스크롤(scroll-behavior: smooth)인 페이지에서도 바로 그 자리로
      scrollTo({ left: 0, top: Math.max(0, Math.round(saved * (se.scrollHeight - innerHeight))), behavior: 'instant' });
      setTimeout(function () { frozen = false; }, 200);
    });
  }

  var rot = false;
  function later(rotated) {
    rot = rot || rotated;
    frozen = true;
    clearTimeout(timer);
    // iOS는 회전 직후 크기를 늦게 알려 주므로 조금 기다렸다 한 번만
    timer = setTimeout(function () { var r = rot; rot = false; apply(r); }, rot ? 350 : 150);
  }

  apply(false);
  addEventListener('resize', function () { later(false); });
  addEventListener('orientationchange', function () { later(true); });
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', function () { later(true); });
})();
