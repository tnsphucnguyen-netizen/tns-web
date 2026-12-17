// Hành trình nhiều ngày: nén đường đi (Douglas-Peucker 15 m + polyline), điểm dừng > 5 phút, đọc tệp Dòng thời gian
// của Google Maps, gộp số liệu. Phần thuần, có test. Mọi thứ chỉ ở trên máy.
import { maHoaDuong, giaiMaDuong } from './tuyen.js';

export const SAI_SO = 15;            // m – Douglas-Peucker
export const DUNG_TOI_THIEU = 300000; // ms – dừng lâu hơn thế là "nơi đã ghé"
const BAN_KINH_DUNG = 60;            // m
const HO = 120000;                   // ms – hở lâu hơn thì ngắt đường (không vẽ đường bịa)
const HO_TL = 1200000;               // Dòng thời gian của Google ghi thưa (vài phút 1 điểm)
const rad = Math.PI / 180;
export const cach = (a, b) => Math.hypot((b[1] - a[1]) * Math.cos(a[0] * rad), b[0] - a[0]) * 111195;

// điểm [lat, lon, …] giữ nguyên thứ tự; bỏ điểm lệch đoạn thẳng dưới sai số (dùng ngăn xếp, chuyến dài không tràn đệ quy)
export function donGian(diem, saiSo = SAI_SO) {
  if (diem.length < 3) return diem.slice();
  const giu = new Uint8Array(diem.length); giu[0] = giu[diem.length - 1] = 1;
  const kx = Math.cos(diem[0][0] * rad) * 111195, P = diem.map(d => [d[1] * kx, d[0] * 111195]);
  const ngan = [[0, diem.length - 1]];
  while (ngan.length) {
    const [a, b] = ngan.pop(), [ax, ay] = P[a], [bx, by] = P[b], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let xa = -1, k = -1;
    for (let i = a + 1; i < b; i++) {
      const u = L2 ? Math.max(0, Math.min(1, ((P[i][0] - ax) * dx + (P[i][1] - ay) * dy) / L2)) : 0;
      const d = Math.hypot(P[i][0] - ax - u * dx, P[i][1] - ay - u * dy);
      if (d > xa) { xa = d; k = i; }
    }
    if (xa > saiSo) { giu[k] = 1; ngan.push([a, k], [k, b]); }
  }
  return diem.filter((_, i) => giu[i]);
}

export const ngayCua = t => { const d = new Date(t), hai = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${hai(d.getMonth() + 1)}-${hai(d.getDate())}`; };

// diem: [{t, lat, lon}] theo giờ → nơi dừng ≥ 5 phút [{lat, lon, tu, den}]
export function diemDung(diem) {
  const kq = [];
  for (let i = 0; i < diem.length;) {
    const g = [diem[i].lat, diem[i].lon];
    let j = i + 1;
    // app không ghi (bị ẩn/đóng) thì không biết có đứng đó không: ngắt, không bịa thời gian dừng
    while (j < diem.length && diem[j].t - diem[j - 1].t <= HO && cach(g, [diem[j].lat, diem[j].lon]) <= BAN_KINH_DUNG) j++;
    if (diem[j - 1].t - diem[i].t >= DUNG_TOI_THIEU) {
      const n = j - i;
      let lat = 0, lon = 0;
      for (let k = i; k < j; k++) { lat += diem[k].lat / n; lon += diem[k].lon / n; }
      kq.push({ lat: +lat.toFixed(5), lon: +lon.toFixed(5), tu: diem[i].t, den: diem[j - 1].t });
      i = j;
    } else i++;
  }
  return kq;
}

// điểm của 1 ngày → {duong: [polyline], m, dung}
export function nenNgay(diem, ho = HO) {
  const doan = [];
  for (const d of diem) {
    const cuoi = doan.at(-1)?.at(-1);
    if (!cuoi || d.t - cuoi.t > ho) doan.push([]);
    doan.at(-1).push(d);
  }
  const duong = [];
  let m = 0;
  for (const s of doan) {
    const gon = donGian(s.map(d => [d.lat, d.lon]));
    for (let i = 1; i < gon.length; i++) m += cach(gon[i - 1], gon[i]);
    // đoạn chỉ quanh quẩn một chỗ (đứng yên, GPS rung) không tính là đường đi
    if (gon.length > 1 && gon.some(p => cach(gon[0], p) > BAN_KINH_DUNG)) duong.push(maHoaDuong(gon, 5));
    else for (let i = 1; i < gon.length; i++) m -= cach(gon[i - 1], gon[i]);
  }
  return { duong, m: Math.round(m), dung: diemDung(diem) };
}

export function theoNgay(diem) {
  const kq = new Map();
  for (const d of [...diem].sort((a, b) => a.t - b.t)) {
    const n = ngayCua(d.t);
    if (!kq.has(n)) kq.set(n, []);
    kq.get(n).push(d);
  }
  return kq;
}

// điểm hộp đen [t, lat, lon, gps, tinh, saiSo, …] → điểm dùng cho hành trình (bỏ điểm vị trí kém)
export const tuHopDen = diem => diem.filter(d => d[5] == null || d[5] <= 30).map(d => ({ t: d[0], lat: d[1], lon: d[2] }));

// "geo:21.0,105.8" (iPhone) hoặc "21.0°, 105.8°" (Android) → {lat, lon}
export function docToaDoTL(s) {
  const m = String(s ?? '').match(/(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

// tệp xuất Dòng thời gian của Google Maps (iPhone: mảng; Android: {semanticSegments}) → {diem: [{t,lat,lon}], ghe: [{lat,lon,tu,den}]}
export function docTimeline(j) {
  const doan = Array.isArray(j) ? j : j?.semanticSegments;
  if (!Array.isArray(doan)) throw new Error('Tệp không đúng dạng Dòng thời gian của Google Maps.');
  const diem = [], ghe = [], di = [];
  for (const s of doan) {
    const tu = Date.parse(s?.startTime), den = Date.parse(s?.endTime);
    if (!Number.isFinite(tu) || !Number.isFinite(den)) continue;
    const md = Number(s.activity?.distanceMeters);
    if (md > 0 && !/fly/i.test(s.activity.topCandidate?.type ?? '')) di.push({ t: tu, m: md });
    for (const p of s.timelinePath ?? []) {
      const c = docToaDoTL(p.point);
      const t = p.time ? Date.parse(p.time) : tu + Number(p.durationMinutesOffsetFromStartTime ?? 0) * 60000;
      if (c && Number.isFinite(t)) diem.push({ t, ...c });
    }
    const noi = s.visit?.topCandidate?.placeLocation;
    const c = docToaDoTL(noi?.latLng ?? noi);
    if (c && den - tu >= DUNG_TOI_THIEU) ghe.push({ lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5), tu, den });
  }
  if (!diem.length && !ghe.length && !di.length) throw new Error('Tệp không có đường đi hay nơi ghé nào.');
  return { diem, ghe, di };
}

// bản ghi mỗi ngày: {ngay, app: {duong, m, dung} | undefined, tl: {…} | undefined}
export function ghepNgay(cu, ngay, nguon, moi) { return { ...(cu ?? { ngay }), ngay, [nguon]: moi }; }

// gộp số ngày gần nhất: km mỗi ngày (cả ngày không đi), đường để vẽ, nơi ghé nhiều nhất
export function tongHop(banGhi, soNgay, homNay = Date.now()) {
  const theo = new Map(banGhi.map(b => [b.ngay, b]));
  const ngay = [], duong = [], noi = [];
  for (let k = soNgay - 1; k >= 0; k--) {
    const d = new Date(homNay); d.setDate(d.getDate() - k);
    const n = ngayCua(d.getTime()), b = theo.get(n);
    // 2 nguồn trùng ngày: đường của cả hai đều vẽ, số km lấy nguồn dài hơn (cùng một chuyến đi)
    const m = Math.max(b?.app?.m ?? 0, b?.tl?.m ?? 0);
    ngay.push({ ngay: n, km: m / 1000 });
    for (const ng of [b?.app, b?.tl]) for (const p of ng?.duong ?? []) duong.push(giaiMaDuong(p, 5));
    const dung = [...(b?.app?.dung ?? []), ...(b?.tl?.dung ?? [])];
    for (const x of dung) {
      let c = noi.find(z => cach([z.lat, z.lon], [x.lat, x.lon]) <= 100);
      if (!c) noi.push(c = { lat: x.lat, lon: x.lon, ngay: new Set(), khoang: [] });
      c.ngay.add(n); c.khoang.push([x.tu, x.den]);
    }
  }
  const hop = ds => { let tong = 0, cuoi = 0; for (const [a, b] of ds.sort((x, y) => x[0] - y[0])) { if (b > cuoi) { tong += b - Math.max(a, cuoi); cuoi = b; } } return tong; };
  return { ngay, duong, noi: noi.map(c => ({ lat: c.lat, lon: c.lon, lan: c.ngay.size, ms: hop(c.khoang) })).sort((a, b) => b.lan - a.lan || b.ms - a.ms) };
}

// phần 'app' của mỗi ngày luôn suy ra từ hộp đen (bỏ điểm có trước lúc đã xóa); xóa chuyến trong hộp đen thì mất theo.
// → các bản ghi cần ghi lại
export function dongBoApp(banGhi, diem, xoaHet = 0) {
  const theo = theoNgay(diem.filter(d => d.t > xoaHet)), cu = new Map(banGhi.map(b => [b.ngay, b])), doi = [];
  for (const n of new Set([...theo.keys(), ...cu.keys()])) {
    const b = cu.get(n), ds = (theo.get(n) ?? []).filter(d => d.t > (b?.xoaDen ?? 0));
    if (!ds.length && !b?.app) continue;
    const cuoi = ds.at(-1)?.t;
    if (ds.length && b?.app?.n === ds.length && b.app.cuoi === cuoi) continue;
    doi.push({ ...(b ?? { ngay: n }), app: ds.length ? { ...nenNgay(ds), n: ds.length, cuoi } : undefined });
  }
  return doi;
}

const theoNgayCua = (ds, khoa) => { const kq = new Map(); for (const x of ds) { const n = ngayCua(x[khoa]); if (!kq.has(n)) kq.set(n, []); kq.get(n).push(x); } return kq; };

// nhập tệp Dòng thời gian (đã JSON.parse) → {ds: bản ghi cần ghi, daXoa: số ngày bỏ qua vì người dùng đã xóa}.
// Nhập lại không nhân đôi; tệp cũ hơn / thiếu hơn không đè mất đường đã có.
export function nhapTimeline(banGhi, j, { xoaHet = 0, caDaXoa = false } = {}) {
  const { diem, ghe, di } = docTimeline(j), theo = theoNgay(diem), gheN = theoNgayCua(ghe, 'tu'), diN = theoNgayCua(di, 't');
  const cu = new Map(banGhi.map(b => [b.ngay, b])), ds = [];
  let daXoa = 0;
  for (const n of [...new Set([...theo.keys(), ...gheN.keys(), ...diN.keys()])].sort()) {
    const b = cu.get(n);
    if (!caDaXoa && !b?.tl && (b?.xoaDen || (xoaHet && n <= ngayCua(xoaHet)))) { daXoa++; continue; }
    const pts = theo.get(n) ?? [], nen = nenNgay(pts, HO_TL);
    let moi = { duong: nen.duong, m: Math.max(nen.m, Math.round((diN.get(n) ?? []).reduce((t, x) => t + x.m, 0))), dung: gheN.get(n) ?? [], n: pts.length };
    if (b?.tl) {
      const dung = [...new Map([...b.tl.dung, ...moi.dung].map(x => [x.tu, x])).values()];
      moi = b.tl.n > moi.n ? { ...b.tl, m: Math.max(b.tl.m, moi.m), dung } : { ...moi, dung };
    }
    ds.push(ghepNgay(b, n, 'tl', moi));
  }
  return { ds, daXoa };
}
