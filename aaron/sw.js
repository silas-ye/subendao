/* =========================================================================
 * sw.js — Service Worker：首访缓存全部资源，之后断网可用
 *
 * 策略
 *   页面导航 → 网络优先（4s 超时回落缓存），保证内容新、离线也不白屏
 *   静态资源 → 缓存优先 + 后台更新（stale-while-revalidate），打开快
 *
 * 改动页面后：把 VERSION 加一，用户端会出现「发现新版本」按钮。
 * ========================================================================= */

var VERSION = 'v1.0.38';
var BUILD = '1.0.38';
var SLUG = 'aaron';   // 多名片部署时由构建脚本注入（如 'wang'），保证同域下互不覆盖
/* 本名片自己的目录前缀，由构建脚本注入。用来阻止根名片的 SW 接管子名片页面，
   否则子名片慢网时会回落到根名片的 index.html，先闪一下别人的内容。 */
var BASE = '/subendao/aaron/';
var PREFIX = 'card-' + (SLUG ? SLUG + '-' : '');
var CACHE = PREFIX + VERSION;

var ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css?v=1.0.38',
  './js/config.js?v=1.0.38',
  './js/i18n-extra.js?v=1.0.38',
  './js/i18n.js?v=1.0.38',
  './js/vcard.js?v=1.0.38',
  './js/qr.js?v=1.0.38',
  './js/qr-tables.js?v=1.0.38',
  './js/app.js?v=1.0.38',
  './assets/avatar.png',
  './assets/brand-mark.png',
  './assets/logo-mark.svg',
  './assets/icons/favicon.svg',
  './assets/icons/favicon-32.png',
  './assets/icons/favicon-16.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/fonts/barlow-condensed-600.woff2',
  './assets/fonts/barlow-condensed-700.woff2',
  './assets/fonts/inter-var-400-600.woff2',
];

/* ---------------- 安装：逐个预缓存，单个失败不影响整体 ---------------- */
self.addEventListener('install', function (event) {
  /* 新版本装好立刻接管：否则访客要等所有旧标签页关闭才更新，
     表现就是「改了内容但预览还是旧的」。 */
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(
        ASSETS.map(function (url) {
          return cache.add(new Request(url, { cache: 'reload' })).catch(function () {
            console.warn('[sw] 预缓存跳过：', url);
          });
        })
      );
    })
  );
});

/* ---------------- 激活：清理旧版本缓存，立即接管页面 ---------------- */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            if (key !== CACHE && key.indexOf(PREFIX) === 0) return caches.delete(key);
            return null;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

/* ---------------- 拦截请求 ---------------- */
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 站外资源交给浏览器
  /* 只处理本层目录：更深一层就是别的名片，交给它自己的 SW */
  if (!isOwnPath(url.pathname)) return;

  /* 页面、样式、脚本一律先走网络：否则改了内容访客会长时间看到旧版本。
     图片和字体体积大、变动少，仍用缓存优先 + 后台更新。 */
  var dest = request.destination;
  if (request.mode === 'navigate' || dest === 'style' || dest === 'script' || dest === 'worker') {
    event.respondWith(networkFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request));
  }
});

/* 本名片目录下的页面与资源（不含更深一层的子名片目录） */
var OWN_DIRS = ['assets/', 'css/', 'js/'];
var OWN_FILES = ['', 'index.html', '404.html', 'sw.js', 'manifest.webmanifest', 'robots.txt'];

function isOwnPath(pathname) {
  if (pathname.indexOf(BASE) !== 0) return false;
  var rest = pathname.slice(BASE.length);
  if (OWN_FILES.indexOf(rest) >= 0) return true;
  for (var i = 0; i < OWN_DIRS.length; i++) {
    if (rest.indexOf(OWN_DIRS[i]) === 0) return true;
  }
  return false;
}

function networkFirst(request) {
  return caches.open(CACHE).then(async function (cache) {
    try {
      /* 不设超时回落：慢网下宁可多等一会儿，也不要拿旧页面糊弄访客 */
      var response = await fetch(request, { cache: 'no-store' });
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    } catch (err) {
      return (
        (await cache.match(request)) ||
        (await cache.match(BASE)) ||
        (await cache.match(BASE + 'index.html')) ||
        new Response('离线且没有缓存副本', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      );
    }
  });
}

function staleWhileRevalidate(request) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(request).then(function (cached) {
      var network = fetch(request)
        .then(function (response) {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(function () { return null; });

      if (cached) return cached;
      return network.then(function (response) {
        return (
          response ||
          new Response('离线且没有缓存副本', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      });
    });
  });
}

/* ---------------- 手动更新：页面点「发现新版本」时触发 ---------------- */
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
