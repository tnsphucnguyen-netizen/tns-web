// Lưu sẵn ô bản đồ (và ô dữ liệu đường) dọc tuyến + vùng nhà để đi khi mất mạng. Kho Cache 'tns-o-ban-do',
// sw.js đọc kho này khi không có mạng. Giới hạn dung lượng, có nút xóa.
import { tenO } from './khop.js';

export const KHO_BD = 'tns-o-ban-do';
export const TOI_DA = 150e6; // byte
const GOC = 'https://tiles.openfreemap.org';
// kho giữ ô theo tên không kèm phiên bản bản đồ (phiên bản đổi hằng tuần, ô đã lưu vẫn dùng được)
export const khoaO = u => u.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, '/planet/_/$1');

const oCua = (lat, lon, z) => {
  const n = 2 ** z, r = lat * Math.PI / 180;
  return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)];
};
export function oDocDuong(diem, z, dem = 0) {
  const kq = new Set();
  for (const [lat, lon] of diem) {
    const [x, y] = oCua(lat, lon, z);
    for (let i = -dem; i <= dem; i++) for (let j = -dem; j <= dem; j++) kq.add(`${z}/${x + i}/${y + j}`);
  }
  return kq;
}
export function oQuanh(lat, lon, km, z) {
  const dLat = km / 111.2, dLon = km / (111.2 * Math.cos(lat * Math.PI / 180));
  const [x1, y1] = oCua(lat + dLat, lon - dLon, z), [x2, y2] = oCua(lat - dLat, lon + dLon, z), kq = new Set();
  for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) kq.add(`${z}/${x}/${y}`);
  return kq;
}
// tuyến: nhìn xa (z11–13) + gần (z14 kèm ô bên cạnh); vùng nhà bán kính 4 km
export const oTuyen = diem => [...oDocDuong(diem, 11), ...oDocDuong(diem, 12), ...oDocDuong(diem, 13), ...oDocDuong(diem, 14, 1)];
export const oNha = (lat, lon) => [10, 11, 12, 13, 14].flatMap(z => [...oQuanh(lat, lon, 4, z)]);
export const oDuLieu = diem => [...new Set(diem.map(([lat, lon]) => tenO(lat, lon)))];
// lưới điểm cách nhau ~2 km quanh nhà, để lấy đủ ô dữ liệu đường (giới hạn theo biển)
export const diemQuanh = (lat, lon, km = 4) => {
  const kq = [];
  for (let a = -km; a <= km; a += 2) for (let b = -km; b <= km; b += 2) kq.push([lat + a / 111.2, lon + b / (111.2 * Math.cos(lat * Math.PI / 180))]);
  return kq;
};

export function taoLuuBanDo({ lay = (...a) => fetch(...a), kho = globalThis.caches, doc, ghi, toiDa = TOI_DA }) {
  const dung = () => Number(doc('banDoDung')) || 0;
  let hang = Promise.resolve(), dot = 0, coNen = false; // lượt tải nối đuôi nhau; dot tăng khi xóa: lượt cũ phải bỏ

  // kiểu nền sáng + tối, biểu tượng, chữ tiếng Việt: thiếu thì mất mạng không vẽ được (nhỏ, không tính vào giới hạn)
  async function luuNen(c) {
    const giu = async url => { const r = await lay(url); if (!r.ok) return null; await c.put(url, r.clone()); return r; };
    const ve = new Set();
    for (const ten of ['liberty', 'fiord']) {
      const r = await giu(`${GOC}/styles/${ten}`);
      const k = r && await r.json();
      if (!k) continue;
      for (const l of k.layers ?? []) { const f = l.layout?.['text-font']; if (Array.isArray(f) && f.every(x => typeof x === 'string')) ve.add(f.join(',')); }
      if (typeof k.sprite === 'string') for (const duoi of ['.json', '.png', '@2x.json', '@2x.png']) await giu(k.sprite + duoi);
      if (k.glyphs) for (const f of ve) for (const dai of ['0-255', '256-511', '7680-7935', '8192-8447']) {
        const url = k.glyphs.replace('{fontstack}', encodeURIComponent(f).replace(/%2C/g, ',')).replace('{range}', dai);
        if (!await c.match(url)) await giu(url);
      }
    }
  }

  async function lamLuot(ds, duLieu, d) {
    if (d !== dot) return { moi: 0, hong: 0, dung: dung(), day: false };
    const c = await kho.open(KHO_BD);
    const tj = await lay(`${GOC}/planet`);
    await c.put(`${GOC}/planet`, tj.clone?.() ?? tj);
    const mau = (await tj.json()).tiles[0];
    let moi = 0, hong = 0, day = false, i = 0;
    const lam = async () => {
      while (i < ds.length && !day && d === dot) {
        const [z, x, y] = ds[i++].split('/'), url = mau.replace('{z}', z).replace('{x}', x).replace('{y}', y), khoa = khoaO(url);
        if (await c.match(khoa)) continue;
        try {
          const r = await lay(url);
          if (!r.ok) { hong++; continue; }
          const b = await r.blob();
          if (d !== dot) break;
          if (dung() + b.size > toiDa) { day = true; break; }
          // giữ chỗ trước khi ghi (4 luồng song song không cùng vượt giới hạn); ghi hỏng thì trả lại
          ghi('banDoDung', String(dung() + b.size));
          try { await c.put(khoa, new Response(b, { headers: { 'Content-Type': 'application/x-protobuf' } })); moi++; }
          catch (e) { ghi('banDoDung', String(dung() - b.size)); throw e; }
        } catch { hong++; }
      }
    };
    await Promise.all([lam(), lam(), lam(), lam()]);
    for (const ten of duLieu) { if (d !== dot) break; try { await lay(`du_lieu/${ten}.json`); } catch { /* sw.js tự lưu khi lấy được */ } }
    if (!coNen && d === dot) try { await luuNen(c); coNen = true; } catch { hong++; }
    return { moi, hong, dung: dung(), day };
  }

  // ds: ['z/x/y'], duLieu: tên ô đường. → {moi, hong: số ô lỗi, dung, day: true nếu chạm giới hạn}
  function luu(ds, duLieu = []) {
    const d = dot, r = hang.then(() => lamLuot(ds, duLieu, d));
    hang = r.catch(() => {});
    return r;
  }
  return { luu, dung, xoa: async () => { dot++; coNen = false; await hang; await kho.delete(KHO_BD); ghi('banDoDung', '0'); } };
}
