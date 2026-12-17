// Tính tuyến cho xe máy bằng Valhalla công cộng của FOSSGIS (không khóa API). Chỉ điểm đi + điểm đến rời máy.
// Điều khoản (routing.openstreetmap.de/about.html): ≤ 1 lượt/giây, ghi công OSM + link "fix the map", không dùng nặng → chỉ dùng cho giai đoạn thử.
import { taoGioiHan } from './luot.js';

export const MAY_CHU = 'https://valhalla1.openstreetmap.de/route';
const CAO_TOC = /^CT\.?\s?\d/i; // cao tốc đánh số CT.xx; AH (Asian Highway) và chữ 'cao tốc' trong tên đường gom KHÔNG đủ để kết luận

export function yeuCau(tu, den, soThem = 0) { // soThem: số tuyến gợi ý thêm (màn xem tuyến)
  // đang chạy (có hướng): ưu tiên đi tiếp theo hướng đó, khỏi bắt quay đầu
  const huong = Number.isFinite(tu.huong) ? { heading: Math.round(tu.huong), heading_tolerance: 60 } : {};
  return {
    locations: [{ lat: tu.lat, lon: tu.lon, type: 'break', ...huong }, { lat: den.lat, lon: den.lon, type: 'break' }],
    costing: 'motorcycle',
    costing_options: { motorcycle: { use_highways: 0, use_tolls: 0 } }, // cao tốc cấm xe máy: tránh hết mức, rồi vẫn kiểm lại
    directions_options: { units: 'kilometers', language: 'vi-VN' },
    alternates: soThem,
  };
}

// polyline mã hóa (Google/Valhalla, mặc định độ chính xác 6 chữ số) → [[lat, lon], …]
export function giaiMaDuong(s, dec = 6) {
  const he = 10 ** dec, kq = [];
  let i = 0, lat = 0, lon = 0;
  const so = () => { let b, sh = 0, r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i <= s.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { lat += so(); lon += so(); kq.push([lat / he, lon / he]); }
  return kq;
}
export function maHoaDuong(diem, dec = 6) {
  const he = 10 ** dec;
  let truocLat = 0, truocLon = 0, s = '';
  const so = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } s += String.fromCharCode(v + 63); };
  for (const [lat, lon] of diem) { const a = Math.round(lat * he), b = Math.round(lon * he); so(a - truocLat); so(b - truocLon); truocLat = a; truocLon = b; }
  return s;
}

// hướng ra của vòng xuyến so với hướng đi vào (độ, 0 = thẳng, + = phải), lấy từ hình tuyến ~25 m trước khi vào và sau khi ra
function huongVongXuyen(diem, buoc) {
  const huong = (a, b) => Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI;
  const cach = (i, buocDi) => { let j = i; while (diem[j + buocDi] && kcMet(diem[i], diem[j]) < 25) j += buocDi; return diem[j]; };
  buoc.forEach((b, k) => {
    const ra = buoc[k + 1];
    if (b.loai !== 26 || ra?.loai !== 27) return;
    const goc = huong(diem[ra.batDau], cach(ra.batDau, 1)) - huong(cach(b.batDau, -1), diem[b.batDau]);
    b.goc = ra.goc = Math.round(((goc + 540) % 360) - 180);
    ra.vong = b.vong; // đang ở trong vòng vẫn hiện số lối ra
  });
}

// phản hồi Valhalla → tuyến dùng trong app
export function docTuyen(j) {
  if (j?.error || !j?.trip?.legs?.length) {
    const e = String(j?.error ?? '');
    throw new Error(/No suitable edges|No path|Location at index/i.test(e) ? 'Không tính được tuyến: không có đường gần điểm đi hoặc điểm đến.' : `Không tính được tuyến${e ? ` (dịch vụ báo: ${e})` : ''}.`);
  }
  const chang = j.trip.legs[0], s = j.trip.summary;
  const diem = giaiMaDuong(chang.shape);
  if (diem.length < 2) throw new Error('Không tính được tuyến: tuyến rỗng.');
  const buoc = chang.maneuvers.map(m => ({
    loai: m.type, chu: m.instruction, noi: m.verbal_pre_transition_instruction ?? m.instruction, ngan: m.verbal_succinct_transition_instruction ?? m.instruction,
    ten: m.street_names?.[0] ?? '', batDau: m.begin_shape_index, dai: Math.round(m.length * 1000), tg: m.time, vong: m.roundabout_exit_count ?? 0,
    caoToc: !!m.highway || (m.street_names ?? []).some(n => CAO_TOC.test(n)),
  }));
  huongVongXuyen(diem, buoc);
  return { diem, buoc, dai: Math.round(s.length * 1000), tg: s.time, caoToc: buoc.some(b => b.caoToc) };
}

// tuyến chính + các tuyến gợi ý (máy chủ có thể trả ít hơn yêu cầu; tuyến gợi ý hỏng thì bỏ)
export function docCacTuyen(j) {
  const phu = (j?.alternates ?? []).flatMap(a => { try { return [docTuyen(a)]; } catch { return []; } });
  return [docTuyen(j), ...phu].slice(0, 3);
}
// tên đường đi nhiều mét nhất của tuyến
export function duongChinh(tuyen) {
  const m = new Map();
  for (const b of tuyen.buoc) if (b.ten) m.set(b.ten, (m.get(b.ten) ?? 0) + b.dai);
  return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export function taoTinhTuyen({ lay = (...a) => fetch(...a), bayGio = Date.now, cho } = {}) {
  const luot = taoGioiHan(1000, bayGio, cho);
  async function goi(tu, den, soThem) {
    await luot();
    const r = await lay(MAY_CHU, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yeuCau(tu, den, soThem)), signal: AbortSignal.timeout(15000) });
    let j; try { j = await r.json(); } catch { throw new Error(`Máy chủ tuyến lỗi (${r.status})`); }
    return docCacTuyen(j);
  }
  const tinhTuyen = async (tu, den) => (await goi(tu, den, 0))[0]; // tính lại khi đang đi: chỉ cần 1 tuyến
  tinhTuyen.nhieu = (tu, den) => goi(tu, den, 2);
  return tinhTuyen;
}

// Cảnh báo từ chính tuyến (cờ cao tốc + tên đường)
export function canhBaoTuyen(tuyen) {
  if (!tuyen.caoToc) return [];
  const ten = [...new Set(tuyen.buoc.filter(b => b.caoToc).map(b => b.ten).filter(Boolean))];
  return [`Tuyến có đoạn cao tốc${ten.length ? ' (' + ten.join(', ') + ')' : ''}: xe máy bị cấm. Đừng đi đoạn đó.`];
}

// Kiểm lại bằng dữ liệu đường M4 + luật: lấy mẫu mỗi ~buoc mét, hỏi thẻ OSM tại điểm mẫu → gioiHanFn(the).cam.
// tagsTai(lat, lon) → thẻ | null (chưa có dữ liệu). Trả {cam: [{lat, lon, lyDo}], mau, coDuLieu}
export async function kiemCamTheoDuLieu(diem, tagsTai, gioiHanFn, buoc = 150, toiDa = 500, conTiep = () => true) {
  const mau = [];
  let d = Infinity;
  for (let i = 1; i < diem.length; i++) {
    d += kcMet(diem[i - 1], diem[i]);
    if (d >= buoc) { mau.push(diem[i]); d = 0; }
  }
  if (!mau.length && diem.length) mau.push(diem[0]);
  const chon = mau.length > toiDa ? mau.filter((_, i) => i % Math.ceil(mau.length / toiDa) === 0) : mau;
  const cam = []; let coDuLieu = 0;
  for (const [lat, lon] of chon) {
    if (!conTiep()) break; // người dùng đã đổi ý: dừng ngay, khỏi tải ô dữ liệu vô ích
    const the = await tagsTai(lat, lon);
    if (!the) continue;
    coDuLieu++;
    const g = gioiHanFn(the);
    if (g.cam) cam.push({ lat, lon, lyDo: g.lyDo });
  }
  return { cam, mau: chon.length, coDuLieu };
}
const kcMet = ([a, b], [c, e]) => { const rad = Math.PI / 180, dx = (e - b) * rad * Math.cos((a + c) / 2 * rad), dy = (c - a) * rad; return 6371000 * Math.hypot(dx, dy); };

// ---- chữ cho người dùng ----
export const dinhDangKc = m => m < 100 ? `${Math.max(0, Math.round(m / 10) * 10)} m` : m < 1000 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
export const dinhDangTg = s => { const p = Math.max(1, Math.round(s / 60)); return p < 60 ? `${p} phút` : `${Math.floor(p / 60)} giờ${p % 60 ? ` ${p % 60} phút` : ''}`; };
const hoaDau = s => s.charAt(0).toLowerCase() + s.slice(1);

// Chọn câu đọc/hiện theo khoảng cách tới chỗ rẽ: xa → "Sau 300 mét, rẽ phải vào …"; gần → "Rẽ phải."; đích → câu riêng
export function cauChiDan(b, kc, muc) {
  const dich = b.loai === 4 || b.loai === 5 || b.loai === 6;
  if (dich) return muc === 'gan' ? 'Điểm đến ngay phía trước.' : `Sau ${Math.round(kc / 50) * 50} mét, điểm đến ở ${b.loai === 5 ? 'bên phải' : b.loai === 6 ? 'bên trái' : 'phía trước'}.`;
  if (muc === 'gan') return b.ngan;
  return `Sau ${Math.max(50, Math.round(kc / 50) * 50)} mét, ${hoaDau(b.noi.replace(/\.$/, ''))}.`;
}
