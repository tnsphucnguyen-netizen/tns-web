// Ký hiệu chỉ rẽ (SVG tự vẽ) theo loại thao tác Valhalla. Việt Nam đi bên phải: vòng xuyến chạy NGƯỢC chiều kim đồng hồ.
const NET = 'fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"';
const MO = `${NET} opacity=".35"`; // nhánh không đi
// đầu mũi tên tại (x, y), chỉ theo góc màn hình (0 = sang phải, -90 = lên)
const dau = (x, y, goc) => `<path d="M14 0 L-4 -13 L-4 13 Z" fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linejoin="round" transform="translate(${x} ${y}) rotate(${goc})"/>`;
const net = (d, kieu = NET) => `<path d="${d}" ${kieu}/>`;
const lat = s => `<g transform="translate(100 0) scale(-1 1)">${s}</g>`; // đối xứng trái ↔ phải

const THANG = net('M50 90 V28') + dau(50, 24, -90);
// các hình "bên phải"; bên trái lấy đối xứng
const CHECH = net('M38 90 V60 L62 36') + dau(65, 33, -45);
const RE = net('M32 90 V54 Q32 40 46 40 H70') + dau(74, 40, 0);
const GAT = net('M34 90 V34 L62 62') + dau(66, 66, 45);
const QUAY = net('M30 90 V42 A20 20 0 0 1 70 42 V62') + dau(70, 66, 90); // quay đầu sang phải
const GIU = net('M50 90 V60 L26 30', MO) + net('M50 90 V60 L70 35') + dau(73, 31, -50); // ngã ba, theo nhánh phải
const RA = net('M44 90 V16', MO) + net('M44 90 V66 L68 42') + dau(71, 39, -45); // rời đường chính sang phải
const NHAP = net('M70 90 V20', MO) + net('M28 90 L70 48 V28') + dau(70, 24, -90); // nhập vào đường bên phải
// đích: ghim bản đồ đặc (lỗ tròn) cạnh con đường mờ → nhìn ra ngay ở bên trái hay bên phải
const DEN = x => (x === 50 ? '' : net('M50 94 V8', MO))
  + `<path fill="currentColor" fill-rule="evenodd" d="M${x} 84 C${x - 8} 68 ${x - 24} 54 ${x - 24} 36 A24 24 0 1 1 ${x + 24} 36 C${x + 24} 54 ${x + 8} 68 ${x} 84 Z M${x - 9} 36 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0 Z"/>`;

const HINH = {
  9: CHECH, 10: RE, 11: GAT, 12: QUAY, 13: lat(QUAY), 14: lat(GAT), 15: lat(RE), 16: lat(CHECH),
  18: RA, 19: lat(RA), 20: RA, 21: lat(RA), 23: GIU, 24: lat(GIU), 37: NHAP, 38: lat(NHAP),
  22: net('M50 90 V55 L24 30', MO) + net('M50 90 V55 L76 30', MO) + THANG, // đi thẳng ở ngã ba
  25: net('M76 90 L50 55', MO) + net('M24 90 L50 55 V28') + dau(50, 24, -90), // nhập làn
  4: DEN(50), 5: DEN(74), 6: DEN(26),
};

// vòng xuyến: vào từ dưới, chạy ngược chiều kim đồng hồ (dưới → phải → trên → trái), ra ở hướng `goc`
// goc: độ so với hướng đang đi (0 = thẳng, 90 = phải, -90 = trái)
export function vongXuyen(loiRa, goc) {
  const g = Number.isFinite(goc) ? goc : loiRa === 1 ? 90 : loiRa === 3 ? -90 : loiRa >= 4 ? 180 : 0;
  const ra = (-90 + g) * Math.PI / 180, cx = 50, cy = 52, r = 24; // lòng vòng đủ rộng cho số to, không đè nét
  const p = (k, a) => `${+(cx + k * Math.cos(a)).toFixed(1)} ${+(cy + k * Math.sin(a)).toFixed(1)}`;
  const di = ((90 - (-90 + g)) % 360 + 360) % 360 || 350; // số độ chạy trong vòng
  const cuoi = (90 - di) * Math.PI / 180;
  const mong = s => s.replace('stroke-width="11"', 'stroke-width="9"');
  return mong(`<circle cx="${cx}" cy="${cy}" r="${r}" ${MO}/>`)
    + mong(net(`M${cx} 97 L${p(r, Math.PI / 2)} A${r} ${r} 0 ${di > 180 ? 1 : 0} 0 ${p(r, cuoi)} L${p(35, ra)}`))
    + dau(...p(36, ra).split(' '), -90 + g)
    + (loiRa ? `<text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="34" font-weight="800" fill="currentColor">${Number(loiRa)}</text>` : '');
}

// b: bước của tuyến {loai, vong, goc}
export function muiTen(b) {
  const trong = b.loai === 26 || b.loai === 27 ? vongXuyen(b.vong, b.goc) : HINH[b.loai] ?? THANG;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${trong}</svg>`;
}
