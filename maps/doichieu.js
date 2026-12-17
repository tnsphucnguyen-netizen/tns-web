// Đối chiếu tốc độ: cắt đúng khoảng thời gian từ hộp đen, tìm chỗ nhanh nhất, số giây vượt, đoạn thiếu dữ liệu. Phần thuần, có test.
// Điểm hộp đen: [t, lat, lon, gps, tinh, saiSo, huong, gioiHan, nguon, hien]

export const HO = 3000; // ms: 2 điểm cách nhau lâu hơn là không có dữ liệu

// số app đã hiện (đã lọc điểm vọt và điểm vị trí kém). Điểm app bỏ qua thì KHÔNG lấy GPS thô thay (dễ ra số vọt khi GPS lạc);
// chỉ chuyến cũ chưa có cột này (9 phần tử) mới dùng GPS thô
export const tocDo = d => d.length > 9 ? d[9] : d[3] ?? d[4];
// Điện thoại không cho biết sai số của tốc độ: ước lượng theo độ chính xác vị trí (nói rõ trong báo cáo)
export const saiTocDo = d => d[5] == null ? null : d[5] <= 10 ? 2 : 5;
export const nguonGioiHan = d => /^bien-ban-chon/.test(d[8] ?? '') ? 'biển bạn chọn' : /^ban-do/.test(d[8] ?? '') ? 'biển OSM' : 'ước tính theo luật';

export const catKhoang = (diem, tu, den) => diem.filter(d => d[0] >= tu && d[0] <= den);

// đoạn không có dữ liệu trong [tu, den], kể cả đầu và cuối khoảng
export function thieuDuLieu(ds, tu, den) {
  const moc = [tu, ...ds.map(d => d[0]), den], kq = [];
  for (let i = 1; i < moc.length; i++) if (moc[i] - moc[i - 1] > HO) kq.push({ tu: moc[i - 1], den: moc[i] });
  return kq;
}

export const laVuot = d => tocDo(d) != null && Number.isFinite(d[7]) && Math.round(tocDo(d)) > d[7]; // cùng cách tính với tiếng bíp

export function tomTat(ds) {
  let max = null, qua = null, vuot = 0; // qua: lúc vượt giới hạn nhiều nhất (giới hạn có thể khác chỗ nhanh nhất)
  for (let i = 0; i < ds.length; i++) {
    const d = ds[i], v = tocDo(d);
    if (v != null && (!max || v > tocDo(max))) max = d;
    // mỗi điểm vượt tính tới điểm kế (không cộng đoạn mất dữ liệu)
    if (laVuot(d)) {
      const toi = i + 1 < ds.length ? ds[i + 1][0] - d[0] : 1000;
      vuot += toi > HO ? 1000 : toi; // sau đó mất dữ liệu: chỉ tính đúng giây của điểm này
      if (!qua || tocDo(d) - d[7] > tocDo(qua) - qua[7]) qua = d;
    }
  }
  return { max, qua, giayVuot: Math.round(vuot / 1000), gioiHan: [...new Set(ds.map(d => d[7]).filter(Number.isFinite))] };
}

export function ganNhat(diem, lat, lon) {
  const kx = Math.cos(lat * Math.PI / 180);
  let kq = null, tot = Infinity;
  for (const d of diem) {
    const x = (d[2] - lon) * kx, y = d[1] - lat, kc = x * x + y * y;
    if (kc < tot) { tot = kc; kq = d; }
  }
  return kq;
}

export const met = (d, lat, lon) => Math.hypot((d[2] - lon) * Math.cos(lat * Math.PI / 180), d[1] - lat) * 111195;
// chạm trên bản đồ: ưu tiên điểm trong khoảng đang xem (đi và về cùng đường thì không ra số của lượt khác)
export function chonTrenBanDo(trong, tatCa, lat, lon) {
  const a = ganNhat(trong, lat, lon);
  return a && met(a, lat, lon) <= 60 ? a : ganNhat(tatCa, lat, lon);
}

// thống kê 1 chuyến: quãng đường chỉ cộng lúc đang lăn bánh (đứng yên GPS rung), bỏ đoạn mất dữ liệu
export function thongKe(ds) {
  let met_ = 0, chay = 0, lan = 0, tuVuot = null, daDem = false, duoiTu = null, tot = null;
  for (let i = 0; i < ds.length; i++) {
    const d = ds[i], p = ds[i - 1];
    if (p && d[0] - p[0] > HO) { tuVuot = duoiTu = tot = null; daDem = false; }
    // vị trí kém (> 30 m) thì bỏ qua, nối thẳng từ điểm tốt trước đó
    if (!(d[5] > 30)) {
      if (tot && d[0] - tot[0] <= HO && (tocDo(d) ?? d[3] ?? d[4] ?? 0) > 3) { met_ += met(tot, d[1], d[2]); chay += d[0] - tot[0]; }
      tot = d;
    }
    if (tocDo(d) == null) continue; // không biết tốc độ thì không coi là hết vượt
    if (laVuot(d)) { duoiTu = null; tuVuot ??= d[0]; if (!daDem && d[0] - tuVuot >= 2000) { lan++; daDem = true; } }
    else if (!daDem) tuVuot = null;
    else { duoiTu ??= d[0]; if (d[0] - duoiTu >= 5000) { tuVuot = duoiTu = null; daDem = false; } }
  }
  return { quangDuong: met_, thoiGian: ds.length ? ds.at(-1)[0] - ds[0][0] : 0, tbDiChuyen: chay ? met_ / chay * 3600 : 0, max: tomTat(ds).max, soLanVuot: lan };
}
