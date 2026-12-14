// Lõi hộp đen: điểm ghi, lô băm nối chuỗi, khoảng trống, cắt quanh sự cố, xuất CSV/GPX/SHA-256.
export const CUA_SO_SU_CO = 120000; // ±2 phút
export const KHOANG_TRONG = 5000;   // ms giữa 2 điểm lớn hơn thế là "khoảng trống" (khóa màn hình, mất GPS, đóng app)
export const MIEN_TRU = 'Số liệu GPS điện thoại chỉ để tham khảo, có sai số, không thay thế thiết bị đo đã được kiểm định.';

// thứ tự cố định để băm ổn định; không đổi thứ tự, chỉ thêm ở cuối
export const COT = ['t', 'lat', 'lon', 'gps', 'tinh', 'saiSo', 'huong', 'gioiHan', 'nguon'];
const lamTron = (x, n) => Number.isFinite(x) ? Number(x.toFixed(n)) : null;

export function taoDiem(pos, { tinh = null, gioiHan = null, nguon = null } = {}) {
  const c = pos.coords;
  return [
    Math.round(pos.timestamp), lamTron(c.latitude, 6), lamTron(c.longitude, 6),
    c.speed >= 0 ? lamTron(c.speed * 3.6, 1) : null, lamTron(tinh, 1),
    lamTron(c.accuracy, 1), c.heading >= 0 ? lamTron(c.heading, 0) : null,
    gioiHan, nguon,
  ];
}

export async function sha256(duLieu) {
  const bytes = typeof duLieu === 'string' ? new TextEncoder().encode(duLieu) : duLieu;
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}

const bamLo = l => sha256(JSON.stringify([l.chuyen, l.stt, l.truoc, l.diem]));

export async function taoLo(chuyen, stt, truoc, diem) {
  const l = { chuyen, stt, truoc, diem };
  l.bam = await bamLo(l);
  return l;
}

// Trả số thứ tự lô hỏng đầu tiên, null nếu chuỗi nguyên vẹn.
// Giới hạn: không phát hiện được việc cắt bỏ các lô cuối.
export async function kiemChuoi(cacLo) {
  const xep = [...cacLo].sort((a, b) => a.stt - b.stt);
  for (let i = 0; i < xep.length; i++) {
    const l = xep[i];
    if (l.stt !== i || l.truoc !== (i ? xep[i - 1].bam : '') || l.bam !== await bamLo(l)) return i;
  }
  return null;
}

export const cacDiem = cacLo => [...cacLo].sort((a, b) => a.chuyen - b.chuyen || a.stt - b.stt).flatMap(l => l.diem);
export const catQuanh = (diem, t, ban = CUA_SO_SU_CO) => diem.filter(d => Math.abs(d[0] - t) <= ban);

export function khoangTrong(diem, nguong = KHOANG_TRONG) {
  const kq = [];
  for (let i = 1; i < diem.length; i++) {
    if (diem[i][0] - diem[i - 1][0] > nguong) kq.push({ tu: diem[i - 1][0], den: diem[i][0] });
  }
  return kq;
}

// ISO 8601 theo giờ máy, kèm độ lệch múi giờ để đối chiếu không nhầm
export function gioIso(t) {
  const lech = -new Date(t).getTimezoneOffset();
  const hai = n => String(n).padStart(2, '0');
  return new Date(t + lech * 60000).toISOString().slice(0, 23) +
    (lech < 0 ? '-' : '+') + hai(Math.floor(Math.abs(lech) / 60)) + ':' + hai(Math.abs(lech) % 60);
}

export function xuatCsv(diem) {
  const dau = 'thoi_diem,lat,lon,toc_do_gps_kmh,toc_do_tinh_kmh,sai_so_m,huong_do,gioi_han_kmh,nguon_gioi_han,khoang_trong_truoc_s';
  const dong = diem.map((d, i) => {
    const ho = i && d[0] - diem[i - 1][0] > KHOANG_TRONG ? Math.round((d[0] - diem[i - 1][0]) / 1000) : '';
    return [gioIso(d[0]), ...d.slice(1).map(x => x ?? ''), ho].join(',');
  });
  return '﻿' + [dau, ...dong].join('\r\n') + '\r\n';
}

const xml = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function xuatGpx(diem, { moc = [], ghiChu = '' } = {}) {
  const wpt = moc.map(t => {
    const gan = diem.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a, diem[0]);
    return gan ? `<wpt lat="${gan[1]}" lon="${gan[2]}"><time>${new Date(t).toISOString()}</time><name>Đánh dấu sự cố</name></wpt>` : '';
  }).join('\n');
  // ngắt đoạn ở khoảng trống để không vẽ đường bịa
  let doan = '', truoc = null;
  for (const d of diem) {
    if (truoc !== null && d[0] - truoc > KHOANG_TRONG) doan += '</trkseg>\n<trkseg>\n';
    truoc = d[0];
    const v = d[3] ?? d[4];
    doan += `<trkpt lat="${d[1]}" lon="${d[2]}"><time>${new Date(d[0]).toISOString()}</time><cmt>${v ?? '?'} km/h; ±${d[5] ?? '?'} m${d[7] ? `; giới hạn ${d[7]} (${xml(d[8] ?? '')})` : ''}</cmt></trkpt>\n`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="TNS Maps" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><desc>${xml([MIEN_TRU, ghiChu].filter(Boolean).join(' '))}</desc></metadata>
${wpt}
<trk><name>TNS Maps</name>
<trkseg>
${doan}</trkseg>
</trk>
</gpx>
`;
}
