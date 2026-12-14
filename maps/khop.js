// Khớp xe vào đường OSM. Dữ liệu chia ô lưới KICH_O độ, mỗi ô 1 tệp `du_lieu/<x>_<y>.json`:
// { "v": 1, "the": [ {thẻ OSM}, ... ], "d": [ [wayId, chiSoThe, lat0, lon0, dLat1, dLon1, ...], ... ] }
// tọa độ là số nguyên = round(độ × 1e5) (≈ 1,1 m); điểm đầu tuyệt đối, các điểm sau là chênh lệch.
// Đường cắt nhiều ô có mặt ở mọi ô đó với cùng wayId.
export const KICH_O = 0.05;
export const THAM_SO = {
  banKinhMin: 25,    // m
  saiSoToiDa: 30,    // m – kém hơn thì không khớp
  tocDoHuong: 8,     // km/h – chậm hơn thì hướng GPS không đáng tin
  phatDoLech: 0.4,   // m cho mỗi độ lệch hướng (tối đa 90°)
  phatNguocChieu: 60, // m – đi ngược đường một chiều
  thuongGiu: 8,      // m – ưu tiên giữ đường đang đi
  lanDoi: 2,         // số lần liên tiếp cùng kết quả mới đổi đường
  dichHuong: 5,      // m – dịch ít hơn thì không tự tính hướng
};

// tính trên số nguyên 1e-5 độ để app và script trích (Python: (floor(x*1e5+0.5)) // 5000) ra cùng tên ô
const soO = x => Math.floor(Math.floor(x * 1e5 + 0.5) / (KICH_O * 1e5));
export const tenO = (lat, lon) => `${soO(lon)}_${soO(lat)}`;

// các ô chạm hình vuông bán kính r (m) quanh điểm
export function cacOQuanh(lat, lon, r) {
  const dLat = r / 111320, dLon = r / (111320 * Math.cos(lat * Math.PI / 180));
  const kq = new Set();
  for (const a of [lat - dLat, lat + dLat]) for (const b of [lon - dLon, lon + dLon]) kq.add(tenO(a, b));
  return [...kq];
}

export function giaiMa(o) {
  return o.d.map(([id, iThe, ...m]) => {
    const pts = [];
    let la = 0, lo = 0;
    for (let i = 0; i + 1 < m.length; i += 2) { la += m[i]; lo += m[i + 1]; pts.push([la / 1e5, lo / 1e5]); }
    return { id, the: o.the[iThe] ?? {}, pts };
  });
}

const lechGoc = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// khoảng cách điểm → đường gấp khúc trên mặt phẳng địa phương; trả {m, huong} của đoạn gần nhất
function doDuong(lat, lon, pts) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 111320;
  let tot = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const ax = (pts[i][1] - lon) * kx, ay = (pts[i][0] - lat) * ky;
    const bx = (pts[i + 1][1] - lon) * kx, by = (pts[i + 1][0] - lat) * ky;
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
    if (!l2) continue; // điểm trùng: đoạn dài 0 không có hướng
    const t = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / l2));
    const m = Math.hypot(ax + t * vx, ay + t * vy);
    if (!tot || m < tot.m) tot = { m, huong: (Math.atan2(vx, vy) * 180 / Math.PI + 360) % 360 };
  }
  return tot;
}

export function taoBoKhop(ts = THAM_SO) {
  let hienTai = null, cho = null, demCho = 0, truoc = null;
  /**
   * @param duong mảng {id, the, pts} (giaiMa của các ô quanh vị trí; trùng id được)
   * @param v {lat, lon, saiSo, huong (độ hoặc null), kmh (hoặc null)}
   * @returns {id, the, m, lech} hoặc null (không khớp → dùng lựa chọn của người dùng)
   */
  return function khop(duong, v) {
    if (!(v.saiSo <= ts.saiSoToiDa && Number.isFinite(v.lat) && Number.isFinite(v.lon))) { hienTai = cho = null; truoc = null; return null; }
    let huong = Number.isFinite(v.huong) && v.huong >= 0 ? v.huong : null;
    if (huong === null && truoc) {
      const kx = 111320 * Math.cos(v.lat * Math.PI / 180);
      const dx = (v.lon - truoc.lon) * kx, dy = (v.lat - truoc.lat) * 111320;
      if (Math.hypot(dx, dy) >= ts.dichHuong) huong = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
    }
    if (!truoc || huong !== null) truoc = { lat: v.lat, lon: v.lon };
    const dungHuong = huong !== null && (v.kmh ?? ts.tocDoHuong) >= ts.tocDoHuong;

    const banKinh = Math.max(ts.banKinhMin, 2 * v.saiSo);
    const diem = new Map();
    for (const d of duong) {
      const r = doDuong(v.lat, v.lon, d.pts);
      if (!r || r.m > banKinh) continue;
      let lech = 0, phat = 0;
      if (dungHuong) {
        // vòng xuyến trong OSM mặc định là một chiều
        const the = d.the ?? {};
        const mot = the.oneway ?? (/^(roundabout|circular)$/.test(the.junction) ? 'yes' : undefined);
        if (['yes', '1', 'true'].includes(mot)) lech = lechGoc(huong, r.huong);
        else if (mot === '-1') lech = lechGoc(huong, r.huong + 180);
        else lech = Math.min(lechGoc(huong, r.huong), lechGoc(huong, r.huong + 180));
        phat = lech > 90 ? ts.phatNguocChieu : lech * ts.phatDoLech;
      }
      const s = r.m + phat - (d.id === hienTai?.id ? ts.thuongGiu : 0);
      const cu = diem.get(d.id);
      if (!cu || s < cu.s) diem.set(d.id, { id: d.id, the: d.the ?? {}, m: r.m, lech, s });
    }
    const ds = [...diem.values()].sort((a, b) => a.s - b.s);
    const tot = ds[0] ?? null;
    const cu = hienTai && diem.get(hienTai.id);
    // đang đi ngược chiều đường một chiều cũ = khớp nhầm, bỏ luôn
    const conCu = cu && cu.lech <= 90 ? cu : null;
    // chưa có đường hoặc đã rời đường cũ → nhận ngay; còn trên đường cũ → đổi khi kết quả mới lặp lại đủ lần
    if (!tot || !conCu || tot.id === hienTai.id) {
      hienTai = tot; cho = null; demCho = 0;
    } else {
      demCho = cho === tot.id ? demCho + 1 : 1;
      cho = tot.id;
      if (demCho >= ts.lanDoi) { hienTai = tot; cho = null; demCho = 0; } else hienTai = conCu;
    }
    return hienTai && { id: hienTai.id, the: hienTai.the, m: hienTai.m, lech: hienTai.lech };
  };
}

// Nạp ô quanh vị trí qua layO(ten) → Promise<ô | null nếu không có ô>; lỗi mạng thì thử lại sau thuLai ms.
// Trả {du, ds}: du = không còn ô nào đang tải (ô lỗi mạng tạm coi là không có đường, để 1 ô hỏng không chặn khớp).
export function taoBoNapO(layO, { giuO = 16, thuLai = 30000, bayGio = Date.now } = {}) {
  const da = new Map(), dang = new Set(), loi = new Map();
  return function duongQuanh(lat, lon, r) {
    let du = true, ds = [];
    for (const ten of cacOQuanh(lat, lon, r)) {
      if (da.has(ten)) {
        const v = da.get(ten);
        da.delete(ten); da.set(ten, v); // mới dùng → đưa về cuối để giữ lâu hơn
        ds = ds.concat(v);
        continue;
      }
      if (bayGio() - (loi.get(ten) ?? -Infinity) < thuLai) continue;
      du = false;
      if (dang.has(ten)) continue;
      dang.add(ten);
      // giaiMa nằm trong chuỗi để ô hỏng (thiếu d, JSON lạ) cũng rơi vào nhánh lỗi
      Promise.resolve().then(() => layO(ten)).then(o => o ? giaiMa(o) : []).then(v => {
        da.set(ten, v);
        loi.delete(ten);
        if (da.size > giuO) da.delete(da.keys().next().value);
      }, () => loi.set(ten, bayGio())).finally(() => dang.delete(ten));
    }
    return { du, ds };
  };
}
