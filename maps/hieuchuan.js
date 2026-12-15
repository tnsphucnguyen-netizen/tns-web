// Bài test đồng hồ xe: người lái giữ đều tốc độ rồi bấm số xe đang chỉ; so với GPS thô (đã lọc mốc hỏng).
// Điểm: [t, lat, lon, gps, tinh, saiSo, huong, gioiHan, nguon, hien] (hien = số app tính).
export const MUC = [30, 40, 50, 60];
export const QUANH = 10000;      // ms mỗi bên lúc bấm để tìm đoạn đều nhất
export const CUA_SO = 4500;      // ms: một cửa sổ "5 giây" (≥ 4 điểm)
export const GPS_TOI_THIEU = 15; // km/h: chậm hơn thì sai số GPS chiếm ưu thế, không dùng
export const DEU_TOI_DA = 2;     // km/h: độ lệch chuẩn trong cửa sổ, quá thế là chưa chạy đều
export const SAI_SO_TOI_DA = 10; // m: sai số vị trí lớn nhất trong cửa sổ
export const LECH_LUC_BAM = 3;  // km/h: đoạn đều chọn phải khớp GPS ngay lúc bấm (không lấy đoạn đều xảy ra SAU khi đã đổi tốc độ)
export const TI_LE = [0.9, 1.35]; // xe chỉ / GPS ngoài khoảng này gần như chắc chắn bấm nhầm số
export const RONG_TOI_THIEU = 20; // km/h: dải tốc độ tối thiểu mới thử mô hình a·v + b

const tb = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => Math.sqrt(tb(a.map(x => (x - tb(a)) ** 2)));
const lam = (x, n = 1) => Number(x.toFixed(n));
const trungVi = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Đánh giá 1 mốc: chọn cửa sổ ~5 s đều nhất trong ±10 s quanh lúc bấm, rồi kiểm các điều kiện.
export function danhGiaMoc(diem, m) {
  const kq = { t: m.t, xeChi: m.xeChi, ok: false, lyDo: 'mất GPS quanh lúc bấm', gps: null, lech: null, tiLe: null };
  if (!(m.xeChi > 0)) { kq.lyDo = 'số xe chỉ không hợp lệ'; return kq; }
  // bấm giữa lúc GPS đứt (đoạn trống > 3 s) thì không biết lúc đó chạy bao nhiêu → loại, dù GPS có lại ngay sau
  const truoc = diem.findLast(d => d[0] <= m.t && d[3] != null), sau = diem.find(d => d[0] >= m.t && d[3] != null);
  if (!truoc || !sau || sau[0] - truoc[0] > 3000) return kq;
  const gpsBam = sau[0] === truoc[0] ? truoc[3] : truoc[3] + (sau[3] - truoc[3]) * (m.t - truoc[0]) / (sau[0] - truoc[0]);
  const p = diem.filter(d => Math.abs(d[0] - m.t) <= QUANH && d[3] != null);
  const cuaSo = [];
  for (let i = 0; i < p.length; i++) {
    const w = [p[i]];
    for (let j = i + 1; j < p.length && p[j][0] - p[i][0] <= CUA_SO; j++) { if (p[j][0] - p[j - 1][0] > 2000) break; w.push(p[j]); }
    if (w.length < 4 || w.at(-1)[0] - w[0][0] < 3000) continue;
    const g = w.map(d => d[3]), tam = (w[0][0] + w.at(-1)[0]) / 2;
    cuaSo.push({ gps: tb(g), sd: sd(g), lechBam: Math.abs(tb(g) - gpsBam), sai: Math.max(...w.map(d => d[5] ?? Infinity)), xa: Math.abs(tam - m.t) / 1000 });
  }
  if (!cuaSo.length) return kq;
  const chamQua = c => c.gps <= GPS_TOI_THIEU, khongDeu = c => c.sd >= DEU_TOI_DA || c.lechBam > LECH_LUC_BAM, saiSo = c => c.sai > SAI_SO_TOI_DA;
  const tot = cuaSo.filter(c => !chamQua(c) && !khongDeu(c) && !saiSo(c)).sort((a, b) => (a.sd + 0.05 * a.xa) - (b.sd + 0.05 * b.xa))[0];
  const gan = tot ?? cuaSo.sort((a, b) => a.xa - b.xa)[0]; // không có cửa sổ tốt: lấy đoạn gần lúc bấm nhất để giải thích
  kq.gps = lam(gan.gps);
  if (!tot) { kq.lyDo = chamQua(gan) ? 'đứng yên / chạy chậm (GPS ≤ 15)' : khongDeu(gan) ? 'chưa chạy đều (lệch ≥ 2)' : 'sai số vị trí > 10 m'; return kq; }
  kq.tiLe = lam(m.xeChi / tot.gps, 3); kq.lech = lam(m.xeChi - tot.gps);
  if (kq.tiLe < TI_LE[0] || kq.tiLe > TI_LE[1]) { kq.lyDo = `xe chỉ ${m.xeChi} mà GPS ${kq.gps}: lệch quá, bấm nhầm số?`; return kq; }
  kq.ok = true; kq.lyDo = 'đạt';
  return kq;
}
// bấm đúp (cùng số xe chỉ trong vòng 10 s) chỉ là 1 phép đo: mốc sau bị loại, không được tính thành 2 mốc độc lập
export const GOP_MOC = 10000;
export function danhGiaTatCa(diem, moc) {
  const gan = new Map();
  return moc.filter(m => m.loai === 'hieu_chuan').sort((a, b) => a.t - b.t).map(m => {
    const truoc = gan.get(m.xeChi);
    gan.set(m.xeChi, m.t);
    if (truoc !== undefined && m.t - truoc < GOP_MOC) return { t: m.t, xeChi: m.xeChi, ok: false, lyDo: 'bấm đúp, trùng mốc ngay trước', gps: null, lech: null, tiLe: null };
    return danhGiaMoc(diem, m);
  });
}

// Mô hình đồng hồ xe từ các mốc đạt [{gps, xeChi}]: độ lệch cộng (trung vị); khi có ≥ 3 mốc trải ≥ 20 km/h và a·v + b tốt hơn rõ rệt thì dùng nó.
export function moHinhXe(hopLe) {
  hopLe = hopLe.filter(r => Number.isFinite(r.gps) && Number.isFinite(r.xeChi));
  if (hopLe.length < 2) return null;
  const b = trungVi(hopLe.map(r => r.xeChi - r.gps));
  const rmse = f => Math.sqrt(tb(hopLe.map(r => (r.xeChi - f(r.gps)) ** 2)));
  const cong = { loai: 'cong', a: 1, b: lam(b, 2), n: hopLe.length, rmse: lam(rmse(v => v + b), 2) };
  const g = hopLe.map(r => r.gps);
  if (hopLe.length < 3 || Math.max(...g) - Math.min(...g) < RONG_TOI_THIEU) return cong;
  const gt = tb(g), xt = tb(hopLe.map(r => r.xeChi));
  const a = hopLe.reduce((s, r) => s + (r.gps - gt) * (r.xeChi - xt), 0) / hopLe.reduce((s, r) => s + (r.gps - gt) ** 2, 0);
  const b2 = xt - a * gt, e = rmse(v => a * v + b2);
  return a >= 0.85 && a <= 1.2 && cong.rmse - e >= 1 && e <= 0.5 * cong.rmse
    ? { loai: 'tuyen', a: lam(a, 3), b: lam(b2, 2), n: hopLe.length, rmse: lam(e, 2) } : cong;
}
export const xeChiTu = (mo, kmh) => (kmh < 3 ? 0 : Math.round(mo.a * kmh + mo.b));

// Độ trễ của số app so với GPS thô khi đang đổi tốc độ (dịch GPS lùi s giây, bước 0,05 s, cho khớp số app nhất).
export function doTre(diem) {
  const d = diem.filter(x => x[3] != null && x[9] != null).map(x => ({ t: x[0] / 1000, g: x[3], h: x[9] }));
  const noiSuy = t => {
    let lo = 0, hi = d.length; // tìm nhị phân: chuyến dài (hàng chục nghìn điểm) vẫn nhanh
    while (lo < hi) { const g = (lo + hi) >> 1; if (d[g].t >= t) hi = g; else lo = g + 1; }
    const i = lo === d.length ? -1 : lo;
    if (i <= 0) return null;
    const a = d[i - 1], b = d[i];
    return b.t - a.t > 2.5 ? null : a.g + (b.g - a.g) * (t - a.t) / (b.t - a.t);
  };
  const tang = d.filter((x, i) => i && i < d.length - 1 && d[i + 1].t - d[i - 1].t <= 2.5 && x.g > 8 && Math.abs((d[i + 1].g - d[i - 1].g) / (d[i + 1].t - d[i - 1].t)) > 1.5);
  if (tang.length < 8) return null;
  const sai = s => { const l = tang.map(x => { const g = noiSuy(x.t - s); return g === null ? null : Math.abs(x.h - g); }).filter(v => v !== null); return l.length >= 8 ? tb(l) : Infinity; };
  let tot = 0;
  for (let s = 0.05; s <= 3.001; s += 0.05) if (sai(s) < sai(tot) - 1e-9) tot = s;
  return Number.isFinite(sai(0)) ? { giay: lam(tot, 2), lech: lam(sai(0)), n: tang.length } : null;
}
