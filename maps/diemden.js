// Chọn điểm đến: dán link Google Maps / tọa độ, tìm theo tên (Photon, dự phòng Nominatim), điểm hay đi.
// Chỉ chữ tìm kiếm (kèm vị trí để ưu tiên gần) rời máy; không có khóa API nào.
import { taoGioiHan } from './luot.js';

export const VN = [102.1, 8.4, 109.6, 23.4]; // minLon, minLat, maxLon, maxLat: chỉ tìm trong Việt Nam
const hopLe = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const SO = '(-?\\d+(?:\\.\\d+)?)';

export const CACH_LAY_TOA_DO = 'Link không có tọa độ: thả ghim rồi chép lại.';
// → {lat, lon} | {rutGon} | {loi} | null (không phải tọa độ/link: coi là chữ tìm kiếm)
export function docToaDo(chu) {
  let s = String(chu ?? '').trim();
  if (!s) return null;
  // nút Chia sẻ của Google Maps cho link rút gọn (hay kèm tên quán ở trước) → phải nhờ Apps Script mở
  const rg = s.match(/(?:https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps)\/[\w\-/?=&.%]+/i);
  if (rg) return { rutGon: rg[0].replace(/^(https?:\/\/)?/i, 'https://') };
  if (/g\.co\/kgs/i.test(s)) return { loi: 'Link này không mở được: chép link từ Google Maps.' };
  s = s.match(/https?:\/\/\S*google\.\S+/i)?.[0] ?? s;
  const goc = s; // link còn nguyên (chưa giải mã) để nhờ mở tiếp
  try { s = decodeURIComponent(s.replace(/\+/g, ' ')); } catch { /* giữ nguyên */ }
  const cuoi = (re, s2 = s) => { const kq = [...s2.matchAll(new RegExp(re, 'g'))]; return kq.at(-1) ?? null; };
  const laLink = /^https?:\/\//i.test(s) && /^https?:\/\/[a-z.]*google\.[a-z.]+\//i.test(s);
  let m;
  if (laLink) {
    // chỉ ghim (!3d!4d) hoặc ?q=/ll=/destination= mới là ĐIỂM; @lat,lon chỉ là tâm khung nhìn nên chỉ nhận ở trang địa điểm (/place/)
    m = cuoi(`!3d${SO}!4d${SO}`) ?? s.match(new RegExp(`[?&](?:q|ll|query|destination|daddr)=${SO}\\s*,\\s*${SO}`));
    if (!m && /\/maps\/place\//i.test(s)) m = s.match(new RegExp(`@${SO},${SO}`));
    if (!m && /\/maps\/dir\//i.test(s)) m = cuoi(`${SO},${SO}`, s.split('@')[0].replace(/^[^]*?\/maps\/dir\//i, ''));
    if (!m) m = s.match(new RegExp(`/maps/(?:search|place)/${SO},\\s*${SO}(?=[/?]|$)`, 'i')); // ghim thả tay được chia sẻ
    if (!m) return { loi: CACH_LAY_TOA_DO, link: goc };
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

export const khongDau = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
export const kmGiua = (a, b) => Math.hypot((b.lat - a.lat) * 111.2, (b.lon - a.lon) * 111.2 * Math.cos(a.lat * Math.PI / 180));
const GAN_KM = 30;
const tuKhoa = q => khongDau(q).split(/[\s,]+/).filter(Boolean);
const khopHet = (r, tu) => { const c = khongDau(`${r.ten} ${r.dc}`); return tu.every(w => c.includes(w)); };
const boSoNha = q => q.replace(/^\s*(?:(?:số|so)\s+)?\d+[a-z]?(?:[\/-]\d+[a-z]?)*\s*,?\s+(?=\D)/i, '');
// gõ thiếu dấu ở chữ chỉ loại địa điểm (Photon phần lớn tự hiểu; thử thêm khi không thấy gì gần)
const DAU = [['truong dai hoc', 'trường đại học'], ['benh vien', 'bệnh viện'], ['ben xe', 'bến xe'], ['san bay', 'sân bay'], ['cong vien', 'công viên'], ['nha tho', 'nhà thờ'], ['khach san', 'khách sạn'], ['sieu thi', 'siêu thị'], ['cho', 'chợ'], ['truong', 'trường'], ['chua', 'chùa'], ['duong', 'đường'], ['pho', 'phố'], ['ngo', 'ngõ'], ['hem', 'hẻm'], ['cau', 'cầu']];
export function bienThe(q) {
  const kq = [], goc = boSoNha(q);
  if (goc !== q) kq.push({ q: goc, boSo: true }); // bản đồ thường không có số nhà: tìm riêng tên đường
  let coDau = ` ${goc.toLowerCase()} `;
  for (const [a, b] of DAU) coDau = coDau.replace(` ${a} `, ` ${b} `);
  if (coDau.trim() !== goc.toLowerCase().trim()) kq.push({ q: coDau.trim(), boSo: goc !== q });
  return kq;
}
// bỏ trùng; xếp: khớp đủ chữ trước, trong đó gần (≤ 30 km) trước, còn lại giữ thứ tự của dịch vụ
export function xepKetQua(ds, q, gan) {
  const tu = tuKhoa(boSoNha(q)), da = new Set();
  return ds.filter(r => { const k = `${khongDau(r.ten)}|${r.lat.toFixed(3)}|${r.lon.toFixed(3)}`; return !da.has(k) && da.add(k); })
    .map((r, i) => ({ r, i, k: (khopHet(r, tu) ? 0 : 2) + (gan && kmGiua(gan, r) > GAN_KM ? 1 : 0) }))
    .sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.r);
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

// tim(q, {lat, lon}, bamTim) → {ds, nguon} | null (đã có câu tìm mới hơn thay thế). Lỗi mạng cả hai nơi → ném Error.
// bamTim = người dùng bấm nút Tìm: được hỏi thêm Nominatim (chính sách của họ cấm hỏi khi đang gõ).
export function taoTimKiem({ lay = (...a) => fetch(...a), bayGio = Date.now, cho } = {}) {
  const luot = taoGioiHan(1000, bayGio, cho);
  let lan = 0;
  // null = câu tìm này đã bị câu mới thay trong lúc chờ lượt → không gửi ra mạng
  const hoi = async (url, toi) => { await luot(); if (toi !== null && toi !== lan) return null; const r = await lay(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  async function tim(q, gan = null, bamTim = false) {
    const toi = ++lan;
    q = String(q ?? '').trim();
    if (q.length < 2) return { ds: [], nguon: null };
    const bias = gan ? `&lat=${gan.lat.toFixed(4)}&lon=${gan.lon.toFixed(4)}` : '';
    const photon = async c => { const j = await hoi(`https://photon.komoot.io/api/?q=${encodeURIComponent(c)}&limit=6&bbox=${VN.join(',')}${bias}`, toi); return j === null || toi !== lan ? null : docPhoton(j); };
    const nomi = async c => { const j = await hoi(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(c)}&format=jsonv2&limit=6&countrycodes=vn&accept-language=vi`, toi); return j === null || toi !== lan ? null : docNominatim(j); };
    const tu = tuKhoa(boSoNha(q));
    const du = ds => ds.some(r => (!gan || kmGiua(gan, r) <= GAN_KM) && khopHet(r, tu)); // đã có kết quả đúng chữ, ở gần
    let ds, nguon = 'photon';
    try {
      ds = await photon(q);
      if (ds === null) return null;
    } catch (e) {
      if (toi !== lan) return null;
      if (!bamTim) throw e; // đang gõ thì không được hỏi Nominatim, kể cả khi Photon hỏng
      ds = await nomi(q); nguon = 'nominatim';
      return ds === null ? null : { ds: xepKetQua(ds, q, gan), nguon };
    }
    const them = async (goi, c, boSo) => {
      try {
        const moi = await goi(c);
        if (moi === null) return false;
        ds = ds.concat(boSo ? moi.map(r => ({ ...r, dc: `chưa rõ số nhà · ${r.dc}` })) : moi);
      } catch { /* hỏi thêm hỏng thì vẫn còn kết quả đầu */ }
      return toi === lan;
    };
    for (const b of bienThe(q)) { if (du(ds)) break; if (!await them(photon, b.q, b.boSo)) return null; }
    if (bamTim && !du(ds)) {
      if (!await them(nomi, q, false)) return null;
      if (!du(ds) && boSoNha(q) !== q && !await them(nomi, boSoNha(q), true)) return null;
    }
    return { ds: xepKetQua(ds, q, gan).slice(0, 8), nguon };
  }
  // tên đường tại một tọa độ, để điền sẵn khi lưu "Điểm của tôi"; lỗi thì ''
  tim.tenDuong = async (lat, lon) => {
    try {
      const p = (await hoi(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&limit=1`, null)).features[0].properties;
      return String(p.street ?? p.name ?? '');
    } catch { return ''; }
  };
  return tim;
}

// ---- link Google không có tọa độ: tìm gần đúng theo tên + địa chỉ ghi trong link (chỉ dùng để tìm, không lưu) ----
export function chuTrongLink(u) {
  let x;
  try { x = new URL(u); } catch { return ''; }
  let t = x.searchParams.get('q') ?? x.searchParams.get('query');
  if (t === null) {
    t = x.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/)?.[1]?.replace(/\+/g, ' ') ?? '';
    try { t = decodeURIComponent(t); } catch { /* giữ nguyên */ }
  }
  t = t.trim();
  return /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(t) || t.startsWith('data=') ? '' : t.slice(0, 200);
}
// các câu thử dần: cả chuỗi → tên + khu vực → địa chỉ bỏ số nhà/hẻm → chỉ khu vực
export function cauTimGanDung(chu) {
  const [ten = '', ...sau] = String(chu).split(/\s*[,·|]\s*/).filter(Boolean);
  const diaChi = sau.filter(d => !/^[a-z]{0,2}\d+[\d/-]*[a-z]?$/i.test(d)).map(d => d.replace(/^(?:số|so)\s+(\d+\w*)$/i, 'Đường số $1'));
  const khu = diaChi.slice(-2);
  return [{ q: String(chu) }, { q: [ten, ...khu].join(', '), ten }, { q: diaChi.join(', ') }, { q: khu.join(', ') }]
    .filter((c, i, a) => c.q && a.findIndex(x => x.q === c.q) === i);
}
export async function timGanDung(tim, chu, gan) {
  for (const c of cauTimGanDung(chu)) {
    let r;
    try { r = await tim(c.q, gan, true); } catch { continue; }
    if (!r) return []; // đã có câu tìm mới hơn
    const tu = tuKhoa(c.ten ?? '');
    const ds = c.ten ? r.ds.filter(x => tu.every(w => khongDau(x.ten).includes(w))) : r.ds; // tìm theo tên thì tên phải khớp
    if (ds.length) return ds.slice(0, 4);
  }
  return [];
}

export function locDiemLuu(ds, q) {
  const tu = tuKhoa(q);
  return tu.length ? ds.filter(d => tu.every(w => khongDau(d.ten).includes(w))) : [];
}

// 20 điểm đến gần nhất, mới nhất lên đầu; cùng chỗ (< 15 m) chỉ giữ 1 dòng. Chỉ lưu trong máy.
export const TOI_DA_LICH_SU = 20;
export function taoLichSu(kho, khoa = 'lichSuDen') {
  const doc = () => { try { const a = JSON.parse(kho.doc(khoa)); return Array.isArray(a) ? a.filter(d => d?.ten && hopLe(d.lat, d.lon)) : []; } catch { return []; } };
  const ghi = a => kho.ghi(khoa, JSON.stringify(a));
  const khac = (ds, d) => ds.filter(x => kmGiua(x, d) >= 0.015);
  return {
    ds: doc,
    them({ ten, lat, lon, dc, ganDung }) { if (ten && hopLe(lat, lon)) ghi([{ ten, lat, lon, dc, ganDung }, ...khac(doc(), { lat, lon })].slice(0, TOI_DA_LICH_SU)); },
    xoa(d) { ghi(khac(doc(), d)); },
    xoaHet() { ghi([]); },
  };
}

// Điểm của tôi (Nhà, Công ty…): chỉ lưu trong máy. kho = {doc(k), ghi(k, v)}. Không bao giờ tự mất điểm cũ:
// đầy, dữ liệu đang hỏng (chờ xem lại) hay máy không ghi được → trả false.
export const TOI_DA_DIEM = 100;
export function taoDiemLuu(kho, khoa = 'diemLuu') {
  const doc = () => { try { const a = JSON.parse(kho.doc(khoa)); return Array.isArray(a) ? a.filter(d => d?.ten && hopLe(d.lat, d.lon)) : []; } catch { return []; } };
  return {
    ds: doc,
    luu(ten, lat, lon) {
      ten = String(ten ?? '').trim().slice(0, 30);
      if (!ten || !hopLe(lat, lon)) return false;
      const tho = kho.doc(khoa);
      if (tho) try { if (!Array.isArray(JSON.parse(tho))) return false; } catch { return false; }
      const con = doc().filter(d => d.ten !== ten);
      if (con.length >= TOI_DA_DIEM) return false;
      const moi = JSON.stringify([{ ten, lat, lon }, ...con]);
      kho.ghi(khoa, moi);
      return kho.doc(khoa) === moi;
    },
    xoa(ten) { kho.ghi(khoa, JSON.stringify(doc().filter(d => d.ten !== ten))); },
  };
}
