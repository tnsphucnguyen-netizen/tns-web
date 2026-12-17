// Có mạng thì lấy bản mới (chờ tối đa 3 s), mất mạng thì dùng bản đã lưu.
const KHO = 'tns-maps';
const TEP = ['./', 'index.html', 'app.js', 'tocdo.js', 'luat.js', 'hopden.js', 'kho.js', 'khop.js', 'bando.js', 'hieuchuan.js', 'guive.js', 'luot.js', 'diemden.js', 'tuyen.js', 'dan.js', 'danduong.js', 'muiten.js', 'chandoan.js', 'camnang.js', 'baocao.js', 'doichieu.js', 'camera.js', 'camera.json', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(KHO).then(c => c.addAll(TEP)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    let r;
    try {
      r = await fetch(e.request, { signal: AbortSignal.timeout(3000) });
      if (r.ok) {
        // đọc hết thân trước khi trả: hết giờ giữa chừng thì lùi về bản đã lưu thay vì trả tệp cụt
        const ban = new Response(await r.blob(), { headers: r.headers });
        const c = await caches.open(KHO);
        e.waitUntil(c.put(e.request, ban.clone()));
        return ban;
      }
    } catch { r = undefined; }
    return await caches.match(e.request, { ignoreSearch: true }) || r || Response.error();
  })());
});
