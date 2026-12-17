// Cảnh báo camera / điểm bắn tốc độ phía trước (dữ liệu OSM trong camera.json + điểm người dùng tự thêm). Phần thuần, có test.
export const XA = 500;          // m – bắt đầu báo
const NGANG = 50;               // m – camera lệch ngang hơn thế là của đường khác (đường gom, song song cao tốc)
const LAI_SAU = 120000;         // ms – cùng một camera chỉ đọc lại sau 2 phút
const rad = Math.PI / 180;
const cach = (a, b) => Math.hypot((b.lon - a.lon) * Math.cos(a.lat * rad), b.lat - a.lat) * 111195;
const huongToi = (a, b) => (Math.atan2((b.lon - a.lon) * Math.cos(a.lat * rad), b.lat - a.lat) / rad + 360) % 360;
const lech = (x, y) => Math.abs(((x - y + 540) % 360) - 180);

export const docCamera = j => gopCamera((j?.ds ?? []).map(([lat, lon, kmh, huong]) => ({ lat, lon, kmh, huong })));
const cungChieu = (a, b) => a.huong == null || b.huong == null || lech(a.huong, b.huong) <= 60;
// nhiều nút OSM / nhiều lần đánh dấu của cùng một chỗ (≤ 50 m, cùng chiều) → 1 camera, giữ giới hạn thấp nhất
export function gopCamera(ds) {
  const kq = [];
  for (const c of ds) {
    const cu = kq.find(x => cach(x, c) <= 50 && cungChieu(x, c));
    if (!cu) { kq.push({ ...c }); continue; }
    if (c.kmh != null) cu.kmh = cu.kmh == null ? c.kmh : Math.min(cu.kmh, c.kmh);
    cu.huong ??= c.huong;
  }
  return kq;
}

// pos: {lat, lon, huong: độ | null}. Trả khoảng cách (m) nếu camera ở phía trước trong XA m và đúng chiều, ngược lại null.
export function phiaTruoc(pos, cam) {
  if (pos.huong == null) return null; // đứng yên / đi chậm: không biết "phía trước" là đâu
  const d = cach(pos, cam);
  if (d > XA) return null;
  const goc = lech(huongToi(pos, cam), pos.huong);
  // sát bên (≤ 30 m) chỉ cần không ở sau lưng; xa hơn thì phải trong nón phía trước VÀ không lệch ngang quá xa
  if (d <= 30 ? goc > 90 : goc > 45 || d * Math.sin(goc * rad) > NGANG) return null;
  if (cam.huong != null && lech(cam.huong, pos.huong) > 60) return null; // camera bắt chiều kia
  return d;
}

export function boCamera(bayGio = Date.now) {
  const daDoc = new Map();
  // → {cam, met, doc: true nếu cần đọc giọng} | null
  return (pos, ds) => {
    let tot = null;
    for (const cam of ds) {
      const met = phiaTruoc(pos, cam);
      if (met !== null && (!tot || met < tot.met)) tot = { cam, met };
    }
    if (!tot) return null;
    const khoa = `${tot.cam.lat},${tot.cam.lon}`, t = bayGio();
    tot.doc = t - (daDoc.get(khoa) ?? -Infinity) >= LAI_SAU;
    daDoc.set(khoa, tot.doc ? t : daDoc.get(khoa));
    return tot;
  };
}

export function cauCamera(cam, kmh) {
  const gh = cam.kmh ? `, giới hạn ${cam.kmh}` : '';
  return `Phía trước có camera${gh}.${cam.kmh && kmh > cam.kmh ? ` Đang ${kmh}.` : ''}`;
}

// điểm người dùng tự thêm: lưu trong máy
export function taoCameraTu(kho, khoa = 'camTuThem') {
  const doc = () => { try { const a = JSON.parse(kho.doc(khoa)); return Array.isArray(a) ? a.filter(c => Number.isFinite(c?.lat) && Number.isFinite(c?.lon)) : []; } catch { return []; } };
  return {
    ds: doc,
    // chỉ thay điểm cũ sát đó VÀ cùng chiều (camera chiều ngược lại là camera khác)
    them(cam) { kho.ghi(khoa, JSON.stringify([...doc().filter(c => cach(c, cam) > 30 || !cungChieu(c, cam)), cam])); return doc().some(c => c.lat === cam.lat && c.lon === cam.lon); },
    xoa(i) { kho.ghi(khoa, JSON.stringify(doc().filter((_, k) => k !== i))); },
  };
}
