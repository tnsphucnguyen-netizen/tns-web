// Màn "Đối chiếu tốc độ": mở ngay trên điện thoại, xem tốc độ thật trong một khoảng, xuất ảnh + CSV kèm mã kiểm.
import * as hd from './hopden.js';
import { catKhoang, thieuDuLieu, tomTat, tocDo, saiTocDo, nguonGioiHan, laVuot, chonTrenBanDo, HO } from './doichieu.js';
import { napThuVien } from './bando.js';

const $ = id => document.getElementById(id);
export const MIEN_TRU_BC = 'Số liệu GPS từ điện thoại, mang tính tham khảo, không phải thiết bị đo được kiểm định.';
const gio = t => new Date(t).toLocaleTimeString('vi-VN');
const toaDo = d => `${d[1].toFixed(6)}, ${d[2].toFixed(6)}`;
const ghiGh = d => Number.isFinite(d[7]) ? `giới hạn ${d[7]} (${nguonGioiHan(d)})` : 'không rõ giới hạn';
const ghiTd = d => tocDo(d) == null ? 'không có tốc độ' : `${Math.round(tocDo(d))}${saiTocDo(d) ? ` ± ${saiTocDo(d)}` : ''} km/h`;
const chuVuot = t => t.giayVuot ? `Vượt giới hạn: ${t.giayVuot} giây · nhiều nhất ${Math.round(tocDo(t.qua))}/${t.qua[7]} lúc ${gio(t.qua[0])}` : 'Không lúc nào vượt giới hạn.';
const oDiaPhuong = t => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 19); // cho ô datetime-local

// vẽ biểu đồ tốc độ: dải ± (xanh nhạt), tốc độ (vàng), giới hạn (đỏ), đoạn mất dữ liệu (xám). Trả hàm x(px) → thời điểm.
export function veBieuDo(c, x, y, w, h, ds, tu, den, chon) {
  const trai = 34, duoi = 22, W = w - trai, H = h - duoi;
  const max = Math.max(60, ...ds.map(d => (tocDo(d) ?? 0) + (saiTocDo(d) ?? 0)), ...ds.map(d => d[7] ?? 0)) + 8;
  const X = t => x + trai + (t - tu) / Math.max(1, den - tu) * W, Y = v => y + H - v / max * H;
  c.save();
  c.fillStyle = '#111'; c.fillRect(x, y, w, h);
  c.fillStyle = '#333';
  for (const g of thieuDuLieu(ds, tu, den)) c.fillRect(X(g.tu), y, Math.max(1, X(g.den) - X(g.tu)), H);
  c.font = `${Math.max(11, h / 18)}px system-ui`; c.textBaseline = 'middle';
  for (let v = 0; v <= max; v += 20) {
    c.strokeStyle = '#2a2a2a'; c.beginPath(); c.moveTo(x + trai, Y(v)); c.lineTo(x + w, Y(v)); c.stroke();
    c.fillStyle = '#999'; c.textAlign = 'right'; c.fillText(String(v), x + trai - 5, Y(v));
  }
  // các đoạn liền (đứt ở chỗ mất dữ liệu)
  const doan = [];
  for (const d of ds) { if (tocDo(d) == null) continue; const cuoi = doan.at(-1)?.at(-1); if (!cuoi || d[0] - cuoi[0] > HO) doan.push([]); doan.at(-1).push(d); }
  const duong = (ds2, f, mau, day, dut = []) => {
    c.strokeStyle = mau; c.lineWidth = day; c.setLineDash(dut); c.beginPath();
    let truoc = null;
    for (const d of ds2) { const v = f(d); if (v == null) { truoc = null; continue; } if (truoc) c.lineTo(X(d[0]), Y(v)); else c.moveTo(X(d[0]), Y(v)); truoc = d; }
    c.stroke(); c.setLineDash([]);
  };
  for (const s of doan) {
    c.fillStyle = 'rgba(10,132,255,.3)'; c.beginPath();
    s.forEach((d, i) => { const p = [X(d[0]), Y(tocDo(d) + (saiTocDo(d) ?? 0))]; if (i) c.lineTo(...p); else c.moveTo(...p); });
    for (let i = s.length - 1; i >= 0; i--) c.lineTo(X(s[i][0]), Y(Math.max(0, tocDo(s[i]) - (saiTocDo(s[i]) ?? 0))));
    c.fill();
    duong(s, tocDo, '#ffeb00', 2.5);
    duong(s, d => d[7], '#ff453a', 2, [6, 4]);
  }
  c.fillStyle = '#999'; c.textAlign = 'left'; c.fillText(gio(tu), x + trai, y + H + duoi / 2 + 1);
  c.textAlign = 'right'; c.fillText(gio(den), x + w, y + H + duoi / 2 + 1);
  if (chon) { c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.moveTo(X(chon[0]), y); c.lineTo(X(chon[0]), y + H); c.stroke(); }
  c.restore();
  return px => tu + (px - x - trai) / W * (den - tu);
}

// đường đi vẽ tay (hướng bắc lên trên): dùng trong ảnh xuất khi không có bản đồ nền
function veDuong(c, x, y, w, h, ds, chon) {
  let chieu = null;
  c.save(); c.fillStyle = '#111'; c.fillRect(x, y, w, h);
  if (ds.length) {
    const kx = Math.cos(ds[0][1] * Math.PI / 180), X0 = ds.map(d => d[2] * kx), Y0 = ds.map(d => d[1]);
    const rong = Math.max(Math.max(...X0) - Math.min(...X0), 0.001), cao = Math.max(Math.max(...Y0) - Math.min(...Y0), 0.001);
    const k = Math.min((w - 40) / rong, (h - 40) / cao), giuaX = (Math.max(...X0) + Math.min(...X0)) / 2, giuaY = (Math.max(...Y0) + Math.min(...Y0)) / 2;
    const P = d => [x + w / 2 + (d[2] * kx - giuaX) * k, y + h / 2 - (d[1] - giuaY) * k];
    c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 1; i < ds.length; i++) if (ds[i][0] - ds[i - 1][0] <= HO) { c.strokeStyle = laVuot(ds[i]) ? '#ff453a' : '#0a84ff'; c.beginPath(); c.moveTo(...P(ds[i - 1])); c.lineTo(...P(ds[i])); c.stroke(); }
    if (chon) { c.fillStyle = '#fff'; c.beginPath(); c.arc(...P(chon), 9, 0, 7); c.fill(); }
    chieu = P;
  }
  c.restore();
  return chieu;
}

export function taoBaoCao(P) {
  let tat = [], moc = [], ds = [], tu = 0, den = 0, chon = null, lan = 0, tep = null, xemLai = false, map = null, mapHong = false, xTheoT = null, chieuTay = null, dangTaoMap = null;

  // khoang: {tu, den} = xem lại 1 chuyến (không tạo mốc "bấm đối chiếu"); bỏ trống = 10 phút gần nhất
  async function mo(khoang) {
    const luc = Date.now();
    xemLai = !!khoang;
    $('panelDoiChieu').hidden = false;
    $('bcTom').textContent = 'Đang đọc hộp đen…';
    ['bcThan', 'bcNut'].forEach(id => { $(id).hidden = true; });
    if (!khoang) await P.ghiDungXe(luc);
    ({ diem: tat, moc } = await P.docDiem());
    if (!tat.length) { $('bcTom').textContent = 'Chưa có dữ liệu: app chưa ghi chuyến nào trên máy này.'; return; }
    if (khoang) return datKhoang(khoang.tu, khoang.den);
    const cuoi = P.dangChay() ? luc : tat.at(-1)[0];
    datKhoang(cuoi - 600000, cuoi);
  }

  function datKhoang(a, b) {
    lan++; tu = a; den = b; tep = null;
    ds = catKhoang(tat, tu, den);
    // ô giờ và ô ± luôn khớp khoảng đang xem
    $('bcGio').value = oDiaPhuong((tu + den) / 2);
    const phut = String(Math.round((den - tu) / 120000));
    if ([...$('bcPhut').options].some(o => o.value === phut)) $('bcPhut').value = phut;
    const t = tomTat(ds), thieu = thieuDuLieu(ds, tu, den);
    chon = t.max;
    $('bcThan').hidden = false;
    veTom(t, thieu);
    veAnhBieuDo();
    veBanDo();
    veDiem();
    xuatSan(lan, t, thieu);
  }

  function dong(o, chu, lop = '') { const p = document.createElement('p'); p.textContent = chu; p.className = lop; o.append(p); }
  function veTom(t, thieu) {
    const o = $('bcTom'); o.textContent = '';
    dong(o, `${new Date(tu).toLocaleDateString('vi-VN')} · ${gio(tu)} → ${gio(den)}`, 'ghiChu');
    if (!t.max) return dong(o, 'Không có dữ liệu trong khoảng này.', 'bcCanh');
    dong(o, `Cao nhất ${Math.round(tocDo(t.max))} km/h`, 'bcSo');
    dong(o, `lúc ${gio(t.max[0])} · ${ghiGh(t.max)}`);
    dong(o, chuVuot(t), t.giayVuot ? 'bcCanh' : '');
    if (thieu.length) dong(o, `Không có dữ liệu: ${thieu.slice(0, 4).map(g => `${gio(g.tu)}–${gio(g.den)}`).join(', ')}${thieu.length > 4 ? ` và ${thieu.length - 4} đoạn nữa` : ''}`, 'bcCanh');
  }

  function veAnhBieuDo() {
    const cv = $('bcBieuDo'), r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * r; cv.height = h * r;
    const c = cv.getContext('2d'); c.scale(r, r);
    xTheoT = veBieuDo(c, 0, 0, w, h, ds, tu, den, chon);
  }

  function veDiem() {
    const o = $('bcDiem'); o.textContent = '';
    hien('bcQuanh', !!chon);
    if (!chon) return;
    const ngoai = chon[0] < tu || chon[0] > den;
    dong(o, `${ngoai ? `${new Date(chon[0]).toLocaleDateString('vi-VN')} (ngoài khoảng đang xem) · ` : ''}${gio(chon[0])} · ${ghiTd(chon)} · ${ghiGh(chon)}`, ngoai ? 'bcCanh' : '');
    dong(o, `${toaDo(chon)} · vị trí ± ${chon[5] ?? '?'} m`, 'ghiChu');
    map?.getSource?.('chon')?.setData(diemGeo(chon));
  }
  const hien = (id, bat) => { $(id).hidden = !bat; };
  function chonDiem(d) { if (!d) return; chon = d; veAnhBieuDo(); veDiem(); }

  // ---- bản đồ nhỏ (riêng, giữ được hình để chép vào ảnh xuất) ----
  const duongGeo = (a, loc) => ({ type: 'FeatureCollection', features: a.slice(1).map((d, i) => ({ d, t: a[i] })).filter(x => x.d[0] - x.t[0] <= HO && (!loc || loc(x.d)))
    .map(x => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[x.t[2], x.t[1]], [x.d[2], x.d[1]]] } })) });
  const diemGeo = d => ({ type: 'FeatureCollection', features: d ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [d[2], d[1]] } }] : [] });
  const gan24h = () => catKhoang(tat, den - 86400000, den + 3600000);
  function doDuLieu() {
    if (!map?.getSource('khoang')) return;
    map.getSource('chuyen').setData(duongGeo(gan24h()));
    map.getSource('khoang').setData(duongGeo(ds));
    map.getSource('vuot').setData(duongGeo(ds, laVuot));
    map.getSource('chon').setData(diemGeo(chon));
    if (ds.length) {
      const lon = ds.map(d => d[2]), lat = ds.map(d => d[1]);
      map.fitBounds([[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]], { padding: 30, duration: 0, maxZoom: 17 });
    }
  }
  function veBanDo() {
    if (mapHong) return veThayThe();
    if (map) return doDuLieu();
    dangTaoMap ??= taoMap().finally(() => { dangTaoMap = null; }); // đang tải thư viện mà đổi khoảng: không tạo bản đồ thứ 2
  }
  async function taoMap() {
    try {
      await napThuVien();
      const dich = ds[ds.length >> 1] ?? tat.at(-1);
      const m = map = new window.maplibregl.Map({ container: 'bcBanDo', style: 'https://tiles.openfreemap.org/styles/liberty', center: [dich[2], dich[1]], zoom: 15,
        dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: true }, canvasContextAttributes: { preserveDrawingBuffer: true } });
      m.on('load', () => {
        for (const [ten, mau, day] of [['chuyen', '#8a8f98', 3], ['khoang', '#0a57d0', 6], ['vuot', '#e00000', 6]]) {
          m.addSource(ten, { type: 'geojson', data: duongGeo([]) });
          m.addLayer({ id: ten, type: 'line', source: ten, layout: { 'line-cap': 'round' }, paint: { 'line-color': mau, 'line-width': day } });
        }
        m.addSource('chon', { type: 'geojson', data: diemGeo(null) });
        m.addLayer({ id: 'chon', type: 'circle', source: 'chon', paint: { 'circle-radius': 8, 'circle-color': '#fff', 'circle-stroke-color': '#000', 'circle-stroke-width': 3 } });
        doDuLieu();
      });
      // chạm trên tuyến đã đi → điểm gần nhất trong 24 giờ
      m.on('click', e => chonDiem(chonTrenBanDo(ds, gan24h(), e.lngLat.lat, e.lngLat.lng)));
      m.on('error', () => { if (map === m && !m.isStyleLoaded()) { mapHong = true; veThayThe(); } });
    } catch { mapHong = true; veThayThe(); }
  }
  // không có bản đồ nền (mất mạng): vẽ đường đi bằng tay
  function veThayThe() {
    const o = $('bcBanDo');
    if (map) { map.remove(); map = null; }
    let cv = o.querySelector('canvas.tay');
    if (!cv) {
      o.textContent = ''; cv = document.createElement('canvas'); cv.className = 'tay'; o.append(cv);
      cv.addEventListener('click', e => { // điểm gần chỗ chạm nhất trên hình
        const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
        const kc = d => { const [a, c2] = chieuTay(d); return Math.hypot(a - x, c2 - y); };
        if (chieuTay && ds.length) chonDiem(ds.reduce((a, b2) => kc(b2) < kc(a) ? b2 : a));
      });
    }
    const r = devicePixelRatio || 1;
    cv.width = o.clientWidth * r; cv.height = o.clientHeight * r;
    const c = cv.getContext('2d'); c.scale(r, r);
    chieuTay = veDuong(c, 0, 0, o.clientWidth, o.clientHeight, ds, chon);
  }

  // ---- xuất: chuẩn bị sẵn tệp (iOS chỉ cho mở bảng Chia sẻ ngay sau một lần chạm) ----
  async function xuatSan(toi, t, thieu) {
    hien('bcNut', false);
    $('bcTrangThai').textContent = 'Đang chuẩn bị tệp…';
    // tệp gửi đi chỉ chứa đúng khoảng: không kèm điểm đến, chẩn đoán
    const csv = hd.xuatCsv(ds, thieu, moc.filter(m => m.loai === 'dung_xe' && m.t >= tu && m.t <= den));
    const ma = await hd.sha256(csv);
    const ten = `tns-maps_${hd.gioIso(tu).slice(0, 19).replace(/[:T]/g, '-')}_doi-chieu_${ma.slice(0, 8)}`;
    // chờ bản đồ vẽ xong (tối đa 4 giây) rồi mới chép vào ảnh; ảnh không có đường của lúc khác
    await dangTaoMap;
    const anChuyen = bat => map?.getLayer('chuyen') && map.setLayoutProperty('chuyen', 'visibility', bat ? 'none' : 'visible');
    if (map && !mapHong) { anChuyen(true); await new Promise(r => { map.once('idle', () => r()); setTimeout(r, 4000); }); }
    if (toi !== lan) return;
    const png = await anhBaoCao(t, thieu, ma);
    anChuyen(false);
    if (toi !== lan) return;
    tep = [new File([png], `${ten}.png`, { type: 'image/png' }), new File([csv], `${ten}.csv`, { type: 'text/csv' })];
    const o = $('bcTai'); o.textContent = '';
    for (const f of tep) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.textContent = f.type === 'image/png' ? '⬇ Tải ảnh (PNG)' : '⬇ Tải số liệu (CSV)'; o.append(a); }
    hien('bcChiaSe', !!navigator.canShare?.({ files: tep }));
    hien('bcNut', true);
    $('bcMa').textContent = `Mã kiểm CSV (SHA-256): ${ma}`;
    // đẩy ngay 1 bản lên Drive của chủ máy (nếu đã cấu hình) để có bản lưu ngoài điện thoại
    const gui = xemLai ? null : P.gui(); // xem lại chuyến thì không tự gửi đi
    if (!gui) { $('bcTrangThai').textContent = ''; return; }
    $('bcTrangThai').textContent = 'Đang lưu 1 bản lên Drive…';
    try { await gui({ ten: `${ten}.csv`, csv }); if (toi === lan) $('bcTrangThai').textContent = '✓ Đã lưu 1 bản lên Drive của bạn.'; }
    catch (e) { if (toi === lan) $('bcTrangThai').textContent = `Chưa lưu được lên Drive: ${e.message ?? e}`; }
  }

  function anhBaoCao(t, thieu, ma) {
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
    const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, 1080, 1920);
    let y = 70;
    const viet = (chu, cỡ = 34, mau = '#fff', dam = false) => {
      c.font = `${dam ? 700 : 400} ${cỡ}px system-ui`; c.fillStyle = mau; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      let dong = '';
      for (const tu2 of chu.split(' ')) { const thu = dong ? `${dong} ${tu2}` : tu2; if (c.measureText(thu).width > 1000 && dong) { c.fillText(dong, 40, y); y += cỡ * 1.35; dong = tu2; } else dong = thu; }
      c.fillText(dong, 40, y); y += cỡ * 1.45;
    };
    viet('TNS Maps — Đối chiếu tốc độ', 46, '#ffeb00', true);
    viet(`${new Date(tu).toLocaleDateString('vi-VN')}  ${gio(tu)} → ${gio(den)} (giờ máy)`, 32, '#bbb');
    if (t.max) {
      viet(`Cao nhất ${ghiTd(t.max)} lúc ${gio(t.max[0])}`, 44, '#fff', true);
      viet(`Tại ${toaDo(t.max)} · ${ghiGh(t.max)} · vị trí ± ${t.max[5] ?? '?'} m`, 30);
      viet(chuVuot(t), 34, t.giayVuot ? '#ff6b60' : '#fff', true);
    } else viet('Không có dữ liệu trong khoảng này.', 40, '#ff6b60', true);
    viet(thieu.length ? `Không có dữ liệu: ${thieu.slice(0, 6).map(g => `${gio(g.tu)}–${gio(g.den)}`).join(', ')}${thieu.length > 6 ? `, +${thieu.length - 6} đoạn` : ''}` : 'Dữ liệu liên tục trong khoảng này.', 28, thieu.length ? '#ffd24a' : '#bbb');
    veBieuDo(c, 40, y, 1000, 520, ds, tu, den, t.max); y += 540;
    viet('Vàng: tốc độ · dải xanh: ± ước lượng · đỏ đứt: giới hạn · xám: không có dữ liệu', 24, '#999');
    const hMap = Math.min(600, 1920 - y - 250);
    // bản đồ chưa nạp xong (mạng yếu) thì chưa có đường vẽ: dùng hình vẽ tay
    const nen = map && !mapHong && map.getLayer('khoang') && map.loaded() ? map.getCanvas() : null;
    if (nen?.width) {
      const k = Math.max(1000 / nen.width, hMap / nen.height), sw = 1000 / k, sh = hMap / k;
      c.drawImage(nen, (nen.width - sw) / 2, (nen.height - sh) / 2, sw, sh, 40, y, 1000, hMap);
      c.font = '20px system-ui'; c.fillStyle = '#000'; c.textAlign = 'right'; c.fillText('© OpenStreetMap · OpenMapTiles · OpenFreeMap', 1030, y + hMap - 8);
    } else veDuong(c, 40, y, 1000, hMap, ds, t.max);
    y += hMap + 46;
    viet('Mã kiểm CSV (SHA-256):', 26, '#999');
    c.font = '23px ui-monospace, monospace'; c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(ma, 40, y); y += 46;
    viet('± tốc độ ước lượng theo độ chính xác vị trí (điện thoại không cho biết sai số tốc độ).', 24, '#999');
    viet(MIEN_TRU_BC, 26, '#bbb');
    return new Promise(r => cv.toBlob(r, 'image/png'));
  }

  // ---- sự kiện ----
  // xoay máy: vẽ lại biểu đồ theo bề ngang mới (không thì bị kéo giãn)
  addEventListener('resize', () => { if (!$('panelDoiChieu').hidden && ds.length) { veAnhBieuDo(); if (mapHong) veThayThe(); } });
  $('bcDong').addEventListener('click', () => { $('panelDoiChieu').hidden = true; });
  $('bcGanNhat').addEventListener('click', () => { if (tat.length) { const cuoi = P.dangChay() ? Date.now() : tat.at(-1)[0]; if (P.dangChay()) P.docDiem().then(r => { tat = r.diem; moc = r.moc; datKhoang(cuoi - 600000, cuoi); }); else datKhoang(cuoi - 600000, cuoi); } });
  const theoGio = () => { const t = new Date($('bcGio').value).getTime(), p = Number($('bcPhut').value) * 60000; if (Number.isFinite(t) && tat.length) datKhoang(t - p, t + p); };
  $('bcGio').addEventListener('change', theoGio);
  $('bcPhut').addEventListener('change', theoGio);
  $('bcBieuDo').addEventListener('click', e => {
    if (!xTheoT || !ds.length) return;
    const t = xTheoT(e.clientX - e.currentTarget.getBoundingClientRect().left);
    chonDiem(ds.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a));
  });
  $('bcQuanh').addEventListener('click', () => { if (!chon) return; $('bcGio').value = oDiaPhuong(chon[0]); theoGio(); });
  $('bcChiaSe').addEventListener('click', () => { if (tep) navigator.share({ files: tep }).catch(e => { if (e.name !== 'AbortError') $('bcTrangThai').textContent = `Chưa gửi được: ${e.message}`; }); });

  return { mo };
}
