// Lõi dẫn đường: nhận vị trí GPS, so với tuyến → bước tiếp theo, khoảng cách, lệch tuyến, câu cần đọc, tới nơi.
import { cauChiDan } from './tuyen.js';

export const THAM_SO = {
  lech: 40,          // m – xa tuyến hơn mức này (và hơn sai số GPS) là lệch
  thoiLech: 5000,    // ms – lệch liên tục ≥ thời gian này mới tính lại
  giuaTinhLai: 10000,// ms – tối thiểu giữa 2 lần tính lại
  toiNoi: 30,        // m – còn ≤ mức này là tới nơi
  xa: 300,           // m – báo trước lần 1
  gan: 80,           // m – báo lần 2 ("Rẽ phải.")
  lui: 100,          // m – cho phép lùi tối đa (GPS nhiễu)
  toiDa: 60, tocMax: 40, // m + m/s × giây: tiến tối đa giữa 2 lần cập nhật (tránh nhảy sang đoạn song song)
  xacNhan: 3,        // số lần liên tiếp cùng nghiêng về đoạn xa mới chịu nhảy tới đó
};

const rad = Math.PI / 180;

export function taoDan(tuyen, ts = THAM_SO, tiep = {}) {
  const P = tuyen.diem, n = P.length;
  const lat0 = P[0][0], lon0 = P[0][1], kx = Math.cos(lat0 * rad) * 111195, ky = 111195;
  const phang = (lat, lon) => [(lon - lon0) * kx, (lat - lat0) * ky];
  const XY = P.map(([a, b]) => phang(a, b));
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(XY[i][0] - XY[i - 1][0], XY[i][1] - XY[i - 1][1]));
  const tong = cum[n - 1];
  const sBuoc = tuyen.buoc.map(b => cum[Math.min(b.batDau, n - 1)]);

  let s = 0, lechTu = null, lanTinhLai = tiep.lanTinhLai ?? -Infinity, tTruoc = null, ung = null, demUng = 0;
  const da = new Set(tiep.khongNoiDau ? ['bd'] : []);

  function gan(x, y, tu, den) {
    let tot = null;
    for (let i = tu; i < den; i++) {
      const [ax, ay] = XY[i], [bx, by] = XY[i + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      const u = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
      const d = Math.hypot(x - ax - u * dx, y - ay - u * dy);
      if (!tot || d < tot.d) tot = { d, s: cum[i] + u * Math.sqrt(L2) };
    }
    return tot;
  }
  // chỉ số đoạn đầu tiên có cum[i+1] ≥ m (tìm nhị phân)
  const doanTu = m => { let lo = 0, hi = n - 2; while (lo < hi) { const g = (lo + hi) >> 1; if (cum[g + 1] >= m) hi = g; else lo = g + 1; } return lo; };

  return {
    tong,
    datTinhLai(t) { lanTinhLai = t; },
    // dẫn tiếp sau khi tạm dừng: giữ tiến độ, đọc lại câu của chỗ rẽ đang tới
    tiepTuc() { da.clear(); da.add('bd'); lanTinhLai = -Infinity; },
    laySo: () => ({ lanTinhLai }),
    capNhat({ lat, lon, saiSo = 0, t = Date.now() }) {
      const [x, y] = phang(lat, lon);
      const dt = tTruoc === null ? Infinity : Math.max(1, Math.min(60, (t - tTruoc) / 1000));
      tTruoc = t;
      const tien = ts.toiDa + ts.tocMax * dt + saiSo;
      let g = gan(x, y, doanTu(s - ts.lui), Math.min(n - 1, doanTu(s + tien) + 1)) ?? gan(x, y, 0, n - 1);
      // lần đầu: ưu tiên đoạn đầu tuyến (tuyến đi–về song song dễ bị nhận nhầm đoạn về)
      if (dt === Infinity) { const dau = gan(x, y, 0, doanTu(ts.toiDa + saiSo + 100)); if (dau && dau.d <= Math.max(ts.lech, saiSo)) g = dau; }
      // xa tuyến hơn mức lệch: có thể đã nhảy thật (tuyến tính lại, GPS mất rồi có lại) → chỉ chuyển sang đoạn xa khi nhiều lần liền cùng chỉ chỗ đó
      if (g.d > ts.lech) {
        const xa = gan(x, y, 0, n - 1);
        if (xa && xa.d + 15 < g.d) {
          if (ung && Math.abs(xa.s - ung.s) < 150) { demUng++; ung = xa; } else { ung = xa; demUng = 1; }
          if (dt === Infinity || demUng >= ts.xacNhan) { g = xa; ung = null; demUng = 0; } else g = { d: g.d, s }; // chưa chắc: giữ tiến độ cũ
        } else { ung = null; demUng = 0; }
      } else { ung = null; demUng = 0; }
      s = g.s;
      // sai số GPS lớn thì khó nói là lệch: ngưỡng tăng theo sai số
      const lech = g.d > Math.max(ts.lech, saiSo);
      if (lech) lechTu ??= t; else lechTu = null;
      const lac = lech && t - lechTu >= ts.thoiLech;

      const conLai = tong - s, toiNoi = conLai <= ts.toiNoi && g.d <= 60; // snap sang đường khác (xa điểm thật) không tính là tới nơi
      let j = 1;
      while (j < tuyen.buoc.length - 1 && sBuoc[j] <= s + 5) j++;
      if (tuyen.buoc.length === 1) j = 0;
      const b = tuyen.buoc[j], kc = Math.max(0, sBuoc[j] - s);

      const nhac = [];
      if (!da.has('bd')) { da.add('bd'); nhac.push({ khoa: 'bd', chu: `Bắt đầu. ${tuyen.buoc[0].chu}` }); }
      if (toiNoi) { if (!da.has('toi')) { da.add('toi'); nhac.push({ khoa: 'toi', chu: 'Bạn đã tới nơi.' }); } }
      else if (!lech) {
        const gan2 = kc <= ts.gan, xa = kc <= ts.xa;
        if (gan2 && !da.has(`g${j}`)) { da.add(`g${j}`); da.add(`x${j}`); nhac.push({ khoa: `g${j}`, chu: cauChiDan(b, kc, 'gan') }); }
        else if (xa && !gan2 && !da.has(`x${j}`)) { da.add(`x${j}`); nhac.push({ khoa: `x${j}`, chu: cauChiDan(b, kc, 'xa') }); }
      }
      return { s, lech: g.d, lac, canTinhLai: lac && t - lanTinhLai >= ts.giuaTinhLai, buoc: b, j, kc, conLai, conTg: tuyen.tg * (conLai / (tong || 1)), toiNoi, nhac };
    },
  };
}
