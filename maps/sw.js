// Có mạng thì lấy bản mới (chờ tối đa 3 s), mất mạng thì dùng bản đã lưu.
const KHO = 'tns-maps';
const TEP = ['./', 'index.html', 'app.js', 'tocdo.js', 'luat.js', 'hopden.js', 'kho.js', 'khop.js', 'bando.js', 'hieuchuan.js', 'guive.js', 'luot.js', 'diemden.js', 'tuyen.js', 'dan.js', 'danduong.js', 'muiten.js', 'chandoan.js', 'camnang.js', 'baocao.js', 'doichieu.js', 'camera.js', 'camera.json', 'ngoaituyen.js', 'tietkiem.js', 'hanhtrinh.js', 'manhanhtrinh.js', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(KHO).then(c => c.addAll(TEP)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// bản đồ nền: luôn lấy mạng trước; mất mạng thì dùng kho 'tns-o-ban-do' (ô đã tải trước, kiểu, chữ, biểu tượng)
const BAN_DO = 'https://tiles.openfreemap.org';
async function banDo(e) {
  const oVuong = /\/planet\/[^/]+\/\d+\/\d+\/\d+\.pbf$/.test(e.request.url);
  const khoa = e.request.url.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, '/planet/_/$1');
  const c = await caches.open('tns-o-ban-do'), co = await c.match(khoa);
  try {
    // đã có bản lưu mới đặt hạn chờ (mạng yếu thì dùng bản lưu); chưa có thì chờ như bình thường
    const r = await fetch(e.request, co ? { signal: AbortSignal.timeout(oVuong ? 8000 : 4000) } : undefined);
    if (!r.ok) return co || r;
    // ô bản đồ chỉ giữ khi đã tải trước (có giới hạn dung lượng); kiểu/chữ/biểu tượng nhỏ thì giữ luôn
    if (oVuong && !co) return r;
    const ban = new Response(await r.blob(), { headers: r.headers }); // đọc hết thân: đứt giữa chừng thì lùi về bản lưu
    e.waitUntil(c.put(khoa, ban.clone()));
    return ban;
  } catch { return co || Response.error(); }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === BAN_DO) return void e.respondWith(banDo(e));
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
