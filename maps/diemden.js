// Chọn điểm đến: dán link Google Maps / tọa độ, tìm theo tên (Photon, dự phòng Nominatim), điểm hay đi.
// Chỉ chữ tìm kiếm (kèm vị trí để ưu tiên gần) rời máy; không có khóa API nào.
import { taoGioiHan } from './luot.js';

export const VN = [102.1, 8.4, 109.6, 23.4]; // minLon, minLat, maxLon, maxLat: chỉ tìm trong Việt Nam
const hopLe = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const SO = '(-?\\d+(?:\\.\\d+)?)';

// → {lat, lon} | {loi} | null (không phải tọa độ/link: coi là chữ tìm kiếm)
export function docToaDo(chu) {
  let s = String(chu ?? '').trim();
  if (!s) return null;
  if (/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)/i.test(s)) return { loi: 'Link rút gọn không đọc được tọa độ. Mở link trong Safari, chờ trang đầy đủ hiện ra rồi chép lại địa chỉ dài.' };
  try { s = decodeURIComponent(s.replace(/\+/g, ' ')); } catch { /* giữ nguyên */ }
  const cuoi = (re, s2 = s) => { const kq = [...s2.matchAll(new RegExp(re, 'g'))]; return kq.at(-1) ?? null; };
  const laLink = /^https?:\/\//i.test(s) && /^https?:\/\/[a-z.]*google\.[a-z.]+\//i.test(s);
  let m;
  if (laLink) {
    // chỉ ghim (!3d!4d) hoặc ?q=/ll=/destination= mới là ĐIỂM; @lat,lon chỉ là tâm khung nhìn nên chỉ nhận ở trang địa điểm (/place/)
    m = cuoi(`!3d${SO}!4d${SO}`) ?? s.match(new RegExp(`[?&](?:q|ll|query|destination|daddr)=${SO}\\s*,\\s*${SO}`));
    if (!m && /\/maps\/place\//i.test(s)) m = s.match(new RegExp(`@${SO},${SO}`));
    if (!m && /\/maps\/dir\//i.test(s)) m = cuoi(`${SO},${SO}`, s.split('@')[0].replace(/^[^]*?\/maps\/dir\//i, ''));
    if (!m) return { loi: 'Link này không có tọa độ của điểm đến (link tìm kiếm hoặc chỉ đường theo tên). Chọn một địa điểm (ghim) rồi chép lại link, hoặc dán tọa độ.' };
  } else {
    m = s.match(new RegExp(`^${SO}\\s*[,;\\s]\\s*${SO}$`));
    // dấu phẩy thập phân kiểu Việt: "21,0285; 105,8542" / "21,0285 105,8542" / "21,0285, 105,8542"
    const vn = !m && (s.match(/^(-?\d+,\d+)\s*[;\s]\s*(-?\d+,\d+)$/) ?? s.match(/^(-?\d+,\d+),\s+(-?\d+,\d+)$/));
    if (vn) m = [s, vn[1].replace(',', '.'), vn[2].replace(',', '.')];
    if (!m) return null;
  }
  let [lat, lon] = [Number(m[1]), Number(m[2])];
  if (!hopLe(lat, lon) && hopLe(lon, lat)) [lat, lon] = [lon, lat]; // dán nhầm kinh độ trước
  return hopLe(lat, lon) ? { lat, lon } : { loi: 'Tọa độ không hợp lệ.' };
}

const duy = a => a.filter((x, i) => x && a.indexOf(x) === i);
export function docPhoton(j) {
  return (j?.features ?? []).filter(f => f.geometry?.type === 'Point').map(f => {
    const p = f.properties ?? {}, [lon, lat] = f.geometry.coordinates;
    const dong = p.name ?? duy([p.street, p.housenumber]).join(' ');
    return { ten: dong || 'Địa điểm', dc: duy([p.street && p.name ? [p.street, p.housenumber].filter(Boolean).join(' ') : '', p.district, p.city, p.state]).join(', '), lat, lon };
  }).filter(r => hopLe(r.lat, r.lon));
}
export function docNominatim(a) {
  return (Array.isArray(a) ? a : []).map(r => {
    const [ten, ...dc] = String(r.display_name ?? '').split(', ');
    return { ten: r.name || ten || 'Địa điểm', dc: dc.slice(0, 3).join(', '), lat: Number(r.lat), lon: Number(r.lon) };
  }).filter(r => hopLe(r.lat, r.lon));
}

// tim(q, {lat, lon}) → {ds, nguon} | null (đã có câu tìm mới hơn thay thế). Lỗi mạng cả hai nơi → ném Error.
export function taoTimKiem({ lay = (...a) => fetch(...a), bayGio = Date.now, cho } = {}) {
  const luot = taoGioiHan(1000, bayGio, cho);
  let lan = 0;
  // null = câu tìm này đã bị câu mới thay trong lúc chờ lượt → không gửi ra mạng
  const hoi = async (url, toi) => { await luot(); if (toi !== lan) return null; const r = await lay(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  return async function tim(q, gan = null) {
    const toi = ++lan;
    q = String(q ?? '').trim();
    if (q.length < 2) return { ds: [], nguon: null };
    const bias = gan ? `&lat=${gan.lat.toFixed(4)}&lon=${gan.lon.toFixed(4)}` : '';
    try {
      const j = await hoi(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&bbox=${VN.join(',')}${bias}`, toi);
      if (j === null || toi !== lan) return null;
      return { ds: docPhoton(j), nguon: 'photon' };
    } catch { if (toi !== lan) return null; }
    // Nominatim cấm dùng để tự điền khi đang gõ: chỉ gọi khi Photon LỖI (không phải khi chỉ rỗng)
    const j = await hoi(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=6&countrycodes=vn&accept-language=vi`, toi);
    return j === null || toi !== lan ? null : { ds: docNominatim(j), nguon: 'nominatim' };
  };
}

// Điểm hay đi (Nhà, Công ty…): lưu trong máy. kho = {doc(k), ghi(k, v)}
export function taoDiemLuu(kho, khoa = 'diemLuu') {
  const doc = () => { try { const a = JSON.parse(kho.doc(khoa)); return Array.isArray(a) ? a.filter(d => d?.ten && hopLe(d.lat, d.lon)) : []; } catch { return []; } };
  return {
    ds: doc,
    luu(ten, lat, lon) {
      ten = String(ten ?? '').trim().slice(0, 30);
      if (!ten || !hopLe(lat, lon)) return false;
      kho.ghi(khoa, JSON.stringify([{ ten, lat, lon }, ...doc().filter(d => d.ten !== ten)].slice(0, 12)));
      return true;
    },
    xoa(ten) { kho.ghi(khoa, JSON.stringify(doc().filter(d => d.ten !== ten))); },
  };
}
