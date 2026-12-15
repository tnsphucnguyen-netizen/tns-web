// Hiệu chuẩn đồng hồ xe: người lái giữ đều tốc độ rồi bấm số xe đang chỉ; so với GPS thô và số app hiện.
// Điểm: [t, lat, lon, gps, tinh, saiSo, huong, gioiHan, nguon, hien] (hien = số app tính, chưa nhân hệ số).
export const MUC = [30, 40, 50, 60];
export const CUA_SO = 6000;    // ms lấy trước lúc bấm
export const DEU_TOI_DA = 2;   // km/h: độ lệch chuẩn của GPS trong cửa sổ, quá thế là chưa chạy đều
export const LECH_TI_LE = 0.05; // các mức lệch nhau quá 5% thì không có tỉ lệ chung
export const HE_SO = [0.9, 1.3]; // ngoài khoảng này gần như chắc chắn bấm nhầm số
export const LECH_APP = 1.5;   // km/h: app hiện chênh GPS thô hơn thế khi chạy đều = lỗi làm mượt/lọc của app

const tb = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => Math.sqrt(tb(a.map(x => (x - tb(a)) ** 2)));
const lam = (x, n = 1) => Number(x.toFixed(n));

export function bangHieuChuan(diem, moc) {
  return moc.filter(m => m.loai === 'hieu_chuan').sort((a, b) => a.t - b.t).map(m => {
    const w = diem.filter(d => d[0] > m.t - CUA_SO && d[0] <= m.t && d[3] != null);
    const kq = { t: m.t, xeChi: m.xeChi, n: w.length, gps: null, hien: null, tiLe: null, deu: false };
    if (w.length < 3) return kq;
    const g = w.map(d => d[3]), h = w.map(d => d[9]).filter(x => x != null);
    kq.gps = lam(tb(g)); kq.hien = h.length ? lam(tb(h)) : null; kq.tiLe = lam(kq.gps / m.xeChi, 3);
    kq.deu = sd(g) <= DEU_TOI_DA && kq.gps >= 5;
    return kq;
  });
}

// Độ trễ của số app so với GPS thô: dịch GPS lùi s giây sao cho khớp số app nhất (cần chuyến có đổi tốc độ).
export function doTre(diem, toiDa = 8) {
  const theoGiay = new Map(diem.filter(d => d[3] != null).map(d => [Math.round(d[0] / 1000), d[3]]));
  const cap = diem.filter(d => d[3] != null && d[9] != null).map(d => [Math.round(d[0] / 1000), d[9], d[3]]);
  if (cap.length < 30 || sd(cap.map(c => c[2])) < 3) return null;
  const sai = s => { const l = cap.map(([t, h]) => theoGiay.has(t - s) ? Math.abs(h - theoGiay.get(t - s)) : null).filter(x => x != null); return l.length > 20 ? tb(l) : Infinity; };
  let tot = 0;
  for (let s = 1; s <= toiDa; s++) if (sai(s) < sai(tot)) tot = s;
  return Number.isFinite(sai(0)) ? { giay: tot, sai0: lam(sai(0)), saiTot: lam(sai(tot)) } : null;
}

export function ketLuan(hang, tre = null) {
  const ok = hang.filter(r => r.deu);
  const chu = [];
  const ketQua = { hang, loai: 'thieu', heSo: null, chu };
  if (new Set(ok.map(r => r.xeChi)).size < 2) { chu.push(`Mới có ${ok.length} mốc dùng được ở ${new Set(ok.map(r => r.xeChi)).size} mức (cần giữ đều ≥ 5 s ở ít nhất 2 mức khác nhau).`); return ketQua; }
  const tl = ok.map(r => r.tiLe);
  const lech = Math.max(...tl) - Math.min(...tl);
  if (lech <= LECH_TI_LE) {
    const h = lam(tb(ok.map(r => r.xeChi / r.gps)), 3);
    if (h < HE_SO[0] || h > HE_SO[1]) {
      ketQua.loai = 'voLy';
      chu.push(`Hệ số ×${h} nằm ngoài khoảng hợp lý ${HE_SO[0]}–${HE_SO[1]}: có thể bấm nhầm số xe chỉ → không đề xuất, hãy đo lại.`);
    } else {
      ketQua.loai = 'tiLe'; ketQua.heSo = h;
      chu.push(`Lệch theo tỉ lệ cố định: xe chỉ ${h >= 1 ? 'cao' : 'thấp'} hơn GPS khoảng ${lam(Math.abs(h - 1) * 100)}% ở mọi mức → hệ số ×${h}.`);
    }
  } else {
    ketQua.loai = 'khongDeu';
    chu.push(`Mức lệch đổi theo tốc độ (GPS/xe từ ${Math.min(...tl)} đến ${Math.max(...tl)}), một hệ số chung không đủ chính xác → đo lại hoặc báo tác giả.`);
  }
  const co = ok.filter(r => r.hien != null);
  if (co.length) {
    const l = tb(co.map(r => Math.abs(r.hien - r.gps)));
    if (l > LECH_APP) chu.push(`Khi chạy đều, số app hiện chênh GPS thô trung bình ${lam(l)} km/h → lỗi lọc/làm mượt của app.`);
  }
  if (tre) chu.push(tre.giay >= 2 ? `Số app trễ khoảng ${tre.giay} giây so với GPS thô khi đổi tốc độ (sai lệch ${tre.sai0} → ${tre.saiTot} km/h nếu dịch ${tre.giay} giây).` : 'Không thấy số app trễ so với GPS thô.');
  return ketQua;
}
