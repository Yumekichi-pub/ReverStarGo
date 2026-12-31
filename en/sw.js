const CACHE_NAME = 'reverstargo-en-v170';
const ASSETS = [
  '/en/',
  '/en/index.html',
  '/en/bg.jpg',
  '/en/icon.png',
  '/en/favicon.png',
  '/en/ogp.jpg',
  '/en/manifest.json',
  '/en/css/style.css',
  '/en/js/config.js',
  '/en/js/utils.js',
  '/en/js/state.js',
  '/en/js/undo.js',
  '/en/js/tutorial.js',
  '/en/js/events.js',
  '/en/js/rng.js',
  '/en/js/board.js',
  '/en/js/ai.js',
  '/en/js/sound.js',
  '/en/js/move_quality.js',
  '/en/js/perfect.js',
  '/en/js/reverse_match_intro.js',
  '/en/js/records.js',
  '/en/js/navigation.js',
  '/en/js/daily.js',
  '/en/js/settings.js',
  '/en/js/setup.js',
  '/en/js/render.js',
  '/en/js/effects.js',
  '/en/js/kifu.js',
  '/en/js/promotion_ui.js',
  '/en/js/main.js',
  '/en/trophy/1.jpg',
  '/en/trophy/2.jpg',
  '/en/trophy/3.jpg',
  '/en/trophy/4.jpg',
  '/en/trophy/5.jpg',
  '/en/trophy/6.jpg',
  '/en/trophy/7.jpg',
  '/en/trophy/8.jpg',
  '/en/trophy/9.jpg',
  '/en/trophy/10.jpg',
  '/en/trophy/11.jpg',
  '/en/trophy/12.jpg',
  '/en/trophy/2026.jpg',
  '/en/trophy/2027.jpg',
  '/en/trophy/2028.jpg',
  '/en/trophy/2029.jpg',
  '/en/trophy/2030.jpg',
  '/en/icon/1.png',
  '/en/icon/2.png',
  '/en/icon/3.png',
  '/en/icon/4.png',
  '/en/icon/5.png',
  '/en/icon/6.png',
  '/en/icon/7.png',
  '/en/icon/8.png',
  '/en/icon/9.png',
  '/en/icon/10.png',
  '/en/icon/11.png',
  '/en/icon/12.png',
  '/en/icon/13.png',
  '/en/icon/14.png',
  '/en/icon/15.png',
  '/en/icon/16.png',
  '/en/icon/17.png',
  '/en/icon/18.png',
  '/en/icon/19.png',
  '/en/icon/20.png',
  '/en/icon/21.png',
  '/en/icon/22.png',
  '/en/icon/23.png',
  '/en/icon/24.png',
  '/en/icon/25.png',
  '/en/icon/26.png',
  '/en/icon/27.png',
  '/en/icon/28.png',
  '/en/icon/29.png',
  '/en/icon/30.png',
  '/en/icon/game.png',
  '/en/icon/account.png',
  '/en/icon/setting.png',
  '/en/icon/rules.png',
  '/en/icon/rank.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// v170: 配信元は、どのファイルも端末に10分ためておく設定になっている。
//   画面（HTML）はためたものを使わず、開くたびに最新かどうかを確かめる。
//   js と css は、HTML に書いた ?v= の番号で、必ずその版のものになる。
function fromNet(req) {
  if (req.mode !== 'navigate') return fetch(req);
  return fetch(req, { cache: 'no-cache' }).catch(() => fetch(req));
}

self.addEventListener('fetch', event => {
  event.respondWith(
    fromNet(event.request)
      .then(response => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return response;
      })
      // 圏外：同じ版のものが無ければ、番号ちがいでも使う
      .catch(() => caches.match(event.request)
        .then(hit => hit || caches.match(event.request, { ignoreSearch: true })))
  );
});
