'use strict';
// 공부 페이지를 휴대폰에 저장해 두고 인터넷이 없을 때 꺼내 준다(release.py가 만든다).
const CACHE = 'english-9fc84359c2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('english-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // PDF·음성(mp3)은 맡지 않는다: 재생기는 파일을 나눠 받으므로(Range) 인터넷에서 바로 받게 둔다. 인터넷이 없으면 기기 음성으로 읽힌다
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('.pdf') || url.pathname.endsWith('.mp3')) return;
  const BASE = new URL('./', self.location).pathname;
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    // 자기 폴더의 페이지(BASE, BASE/index.html)만 맡는다. 하위 폴더에 다른 앱이 생겨도 그 앱의 워커와 네트워크에 맡긴다.
    if (url.pathname !== BASE && url.pathname !== BASE + 'index.html') return;
    // 페이지: 인터넷이 되면 새 것을 받아 저장, 안 되면 저장해 둔 것
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
});
