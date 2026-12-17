// Màn "Hành trình": đã đi đâu trong 3 / 7 / 30 ngày. Kho riêng 'tns-hanh-trinh' (không đụng hộp đen).
// Mọi xử lý trên máy, không gửi đi đâu.
import { dongBoApp, nhapTimeline, tongHop, tuHopDen, ngayCua } from './hanhtrinh.js';
import { napThuVien } from './bando.js';

let db;
function mo() {
  return db ??= new Promise((ok, loi) => {
    const r = indexedDB.open('tns-hanh-trinh', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('ngay', { keyPath: 'ngay' });
    r.onsuccess = () => { r.result.onclose = () => { db = null; }; ok(r.result); };
    r.onerror = () => { db = null; loi(r.error); };
  });
}
async function giaoDich(kieu, lam) {
  const d = await mo();
  return new Promise((ok, loi) => {
    const tx = d.transaction('ngay', kieu), r = lam(tx.objectStore('ngay'));
    tx.oncomplete = () => ok(r?.result);
    tx.onabort = () => loi(tx.error ?? new Error('Không ghi được.'));
  });
}
const kho = {
  tatCa: () => giaoDich('readonly', s => s.getAll()),
  ghi: ds => giaoDich('readwrite', s => { for (const b of ds) s.put(b); }),
  xoaHet: () => giaoDich('readwrite', s => s.clear()),
};

const ngayViet = n => `${n.slice(8)}/${n.slice(5, 7)}`;
const so1 = x => x.toFixed(1).replace('.', ',');

// docDiem: () → điểm hộp đen [t, lat, lon, …]; doc/ghi: localStorage
export function taoManHanhTrinh({ $, docDiem, doc, ghi, hoi = c => confirm(c) }) {
  let soNgay = 7, chon = null, banGhi = [], map = null, hang = Promise.resolve();
  // mọi lượt đọc/ghi/xóa nối đuôi nhau: lượt đang đọc không ghi đè lên kho vừa xóa
  const lanLuot = viec => (hang = hang.then(viec, viec));

  async function lamMoi() {
    banGhi = await kho.tatCa();
    const doi = dongBoApp(banGhi, tuHopDen(await docDiem()), Number(doc('htXoaDen')) || 0);
    if (doi.length) { await kho.ghi(doi); banGhi = await kho.tatCa(); }
    ve();
  }

  function ve() {
    for (const b of $('htSo').querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.n) === soNgay));
    const tong = tongHop(banGhi, soNgay);
    if (chon && !tong.ngay.some(x => x.ngay === chon)) chon = null;
    const xem = chon ? tongHop(banGhi, 1, new Date(`${chon}T12:00`).getTime()) : tong;
    const km = xem.ngay.reduce((a, x) => a + x.km, 0), coDi = tong.ngay.filter(x => x.km > 0).length;
    $('htTom').textContent = chon ? `Ngày ${ngayViet(chon)}: ${so1(km)} km` : `${soNgay} ngày: ${so1(km)} km, ${coDi} ngày có đi`;

    const xa = Math.max(1, ...tong.ngay.map(x => x.km));
    $('htCot').replaceChildren(...tong.ngay.map(x => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${ngayViet(x.ngay)}: ${so1(x.km)} km`);
      b.setAttribute('aria-pressed', String(x.ngay === chon));
      b.style.setProperty('--cao', `${Math.round(x.km / xa * 100)}%`);
      b.addEventListener('click', () => { chon = chon === x.ngay ? null : x.ngay; ve(); });
      return b;
    }));
    $('htDau').textContent = ngayViet(tong.ngay[0].ngay);
    $('htXoaNgay').hidden = !chon;
    if (chon) $('htXoaNgay').textContent = `Xóa ngày ${ngayViet(chon)}`;

    $('htNoi').replaceChildren(...xem.noi.slice(0, 8).map(c => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${c.lan} ngày · ${c.ms >= 3600000 ? `${so1(c.ms / 3600000)} giờ` : `${Math.round(c.ms / 60000)} phút`} · ${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}`;
      b.addEventListener('click', () => { map?.jumpTo({ center: [c.lon, c.lat], zoom: 16 }); $('htBanDo').scrollIntoView({ block: 'nearest' }); });
      li.append(b);
      return li;
    }));
    if (!xem.noi.length) $('htNoi').textContent = 'Chưa có nơi nào dừng quá 5 phút.';
    veBanDo(xem).catch(() => { $('htBanDo').textContent = 'Không hiện được bản đồ (số liệu vẫn đúng).'; });
  }

  const hinh = x => ({
    type: 'FeatureCollection',
    features: [...x.duong.map(d => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: d.map(([a, b]) => [b, a]) } })),
      ...x.noi.map(c => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [c.lon, c.lat] } }))],
  });

  let cho = null; // dữ liệu mới nhất chờ bản đồ sẵn sàng
  async function veBanDo(x) {
    cho = x;
    if (!map) {
      await napThuVien();
      if ($('panelHanhTrinh').hidden || map) return;
      const toi = matchMedia('(prefers-color-scheme: dark)').matches;
      const m = map = new window.maplibregl.Map({ container: $('htBanDo'), style: `https://tiles.openfreemap.org/styles/${toi ? 'fiord' : 'liberty'}`,
        center: [105.85, 21.03], zoom: 10, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: true } });
      m.on('style.load', () => {
        m.addSource('ht', { type: 'geojson', data: hinh(cho) });
        // mỗi đường vẽ mờ: đi càng nhiều lần thì chồng càng đậm
        m.addLayer({ id: 'ht-duong', type: 'line', source: 'ht', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff9f0a', 'line-width': 5, 'line-opacity': 0.4 } });
        m.addLayer({ id: 'ht-noi', type: 'circle', source: 'ht', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#0a84ff', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
        khit(cho);
      });
      return;
    }
    map.getSource('ht')?.setData(hinh(x));
    khit(x);
  }
  function khit(x) {
    const ds = [...x.duong.flat(), ...x.noi.map(c => [c.lat, c.lon])];
    if (!ds.length) return;
    const b = new window.maplibregl.LngLatBounds();
    for (const [a, c] of ds) b.extend([c, a]);
    map.fitBounds(b, { padding: 30, duration: 0, maxZoom: 15 });
  }

  async function nhap(tep) {
    $('htLoi').textContent = 'Đang đọc…';
    try {
      let j;
      try { j = JSON.parse(await tep.text()); }
      catch (e) { throw new Error(e instanceof SyntaxError ? 'Tệp không phải JSON.' : 'Không đọc được tệp (quá lớn?).'); }
      const cuKho = await kho.tatCa(), xoaHet = Number(doc('htXoaDen')) || 0;
      let { ds, daXoa } = nhapTimeline(cuKho, j, { xoaHet });
      if (daXoa && hoi(`${daXoa} ngày trong tệp là ngày bạn đã xóa. Nhập lại cả những ngày đó?`)) ({ ds, daXoa } = nhapTimeline(cuKho, j, { xoaHet, caDaXoa: true }));
      await kho.ghi(ds);
      soNgay = 30; chon = null;
      await lamMoi();
      const cu = ngayCua(Date.now() - 29 * 86400000), trong = ds.filter(b => b.ngay >= cu).length;
      $('htLoi').textContent = `✓ Đã nhập ${ds.length} ngày${trong < ds.length ? ` (${trong} ngày nằm trong 30 ngày gần đây)` : ''}${daXoa ? `, bỏ qua ${daXoa} ngày đã xóa` : ''}.`;
    } catch (e) { $('htLoi').textContent = e.message; }
  }

  // xoay máy: canh lại đường cho vừa khung mới
  addEventListener('resize', () => { if (map && cho && !$('panelHanhTrinh').hidden) requestAnimationFrame(() => { map?.resize(); khit(cho); }); });
  $('htSo').addEventListener('click', e => { const n = Number(e.target.dataset?.n); if (n) { soNgay = n; chon = null; ve(); } });
  $('htNhap').addEventListener('change', e => { const t = e.target.files[0]; e.target.value = ''; if (t) lanLuot(() => nhap(t)); });
  $('htXoaNgay').addEventListener('click', async () => {
    const n = chon;
    if (!n || !hoi(`Xóa hành trình ngày ${ngayViet(n)}? (Hộp đen vẫn giữ.)`)) return;
    await lanLuot(async () => { await kho.ghi([{ ngay: n, xoaDen: Date.now() }]); chon = null; await lamMoi(); });
  });
  $('htXoaHet').addEventListener('click', async () => {
    if (!hoi('Xóa hết dữ liệu Hành trình trên máy? (Hộp đen vẫn giữ.)')) return;
    await lanLuot(async () => { ghi('htXoaDen', String(Date.now())); await kho.xoaHet(); chon = null; $('htLoi').textContent = 'Đã xóa.'; await lamMoi(); });
  });
  $('htDong').addEventListener('click', () => { $('panelHanhTrinh').hidden = true; map?.remove(); map = null; });

  return {
    async mo() {
      $('panelHanhTrinh').hidden = false;
      $('htLoi').textContent = '';
      $('htTom').textContent = 'Đang đọc…';
      try { await lanLuot(lamMoi); } catch (e) { $('htTom').textContent = 'Không đọc được dữ liệu: ' + e.message; }
    },
  };
}
