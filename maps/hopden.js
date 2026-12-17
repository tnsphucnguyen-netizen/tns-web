import { giaiMaDuong } from './tuyen.js';
// Lõi hộp đen: điểm ghi, lô băm nối chuỗi, khoảng trống, cắt quanh sự cố, xuất CSV/GPX/SHA-256.
export const CUA_SO_SU_CO = 120000; // ±2 phút
export const KHOANG_TRONG = 5000;   // ms giữa 2 điểm lớn hơn thế là "khoảng trống" (khóa màn hình, mất GPS, đóng app)
export const MIEN_TRU = 'Số liệu GPS điện thoại chỉ để tham khảo, có sai số, không thay thế thiết bị đo đã được kiểm định.';

// thứ tự cố định để băm ổn định; không đổi thứ tự, chỉ thêm ở cuối
export const COT = ['t', 'lat', 'lon', 'gps', 'tinh', 'saiSo', 'huong', 'gioiHan', 'nguon', 'hien']; // hien = số app tính (chưa nhân hệ số xe); chuyến cũ chưa có
const lamTron = (x, n) => Number.isFinite(x) ? Number(x.toFixed(n)) : null;

export function taoDiem(pos, { tinh = null, gioiHan = null, nguon = null, hien = null } = {}) {
  const c = pos.coords;
  return [
    Math.round(pos.timestamp), lamTron(c.latitude, 6), lamTron(c.longitude, 6),
    c.speed != null && c.speed >= 0 ? lamTron(c.speed * 3.6, 1) : null, lamTron(tinh, 1),
    lamTron(c.accuracy, 1), c.heading != null && c.heading >= 0 ? lamTron(c.heading, 0) : null,
    gioiHan, nguon, lamTron(hien, 1),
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

// Các khoảng không có dữ liệu chạm vào cửa sổ [tu, den], kể cả ở hai mép. null = phía đó không còn điểm nào.
export function khoangTrongCua(toanBo, tu, den, nguong = KHOANG_TRONG) {
  const moc = [null, ...toanBo.map(d => d[0]), null], kq = [];
  for (let i = 0; i + 1 < moc.length; i++) {
    const a = moc[i], b = moc[i + 1];
    if (Math.min(b ?? Infinity, den) - Math.max(a ?? -Infinity, tu) > nguong) kq.push({ tu: a, den: b });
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

// moc: mốc hiệu chuẩn {t, xeChi}; ghi vào điểm đầu tiên từ lúc bấm trở đi
export function xuatCsv(diem, trong = [], moc = []) {
  const dau = 'thoi_diem,lat,lon,toc_do_gps_kmh,toc_do_tinh_kmh,sai_so_m,huong_do,gioi_han_kmh,nguon_gioi_han,khoang_trong_truoc_s,ghi_chu,toc_do_app_kmh,xe_chi_kmh';
  // mốc gắn vào điểm đầu tiên từ lúc bấm (bấm sau điểm cuối thì gắn điểm cuối); nhiều mốc cùng dòng thì nối '|'; giờ bấm thật ghi ở ghi_chu
  const xe = new Map(), gioBam = new Map();
  for (const m of moc.filter(m => m.loai === 'hieu_chuan').sort((a, b) => a.t - b.t)) {
    const i = diem.findIndex(d => d[0] >= m.t);
    const k = i >= 0 ? i : diem.length - 1;
    if (k < 0) continue;
    xe.set(k, (xe.has(k) ? xe.get(k) + '|' : '') + m.xeChi);
    gioBam.set(k, [...(gioBam.get(k) ?? []), `hieu chuan xe chi ${m.xeChi} bam luc ${gioIso(m.t)}`]);
  }
  // dẫn đường: điểm đến + độ dài tuyến ghi vào ghi_chu (tuyến đầy đủ nằm trong tệp GPX); chẩn đoán bản đồ cũng ở đây
  for (const m of moc.filter(m => ['dan_duong', 'chan_doan', 'dung_xe'].includes(m.loai)).sort((a, b) => a.t - b.t)) {
    const i = diem.findIndex(d => d[0] >= m.t), k = i >= 0 ? i : diem.length - 1;
    if (k < 0) continue;
    const bo = x => String(x ?? '').replace(/[,;"\r\n\s]+/g, ' ').trim();
    const chu = m.loai === 'chan_doan' ? bo(m.chu) : m.loai === 'dung_xe' ? 'bam doi chieu toc do' : `dan duong ${bo(m.su)} den ${m.den?.lat} ${m.den?.lon} (${bo(m.den?.ten)})${m.dai ? ` tuyen ${m.dai} m` : ''}`;
    gioBam.set(k, [...(gioBam.get(k) ?? []), `${chu} luc ${gioIso(m.t)}`]);
  }
  const dong = diem.map((d, i) => {
    const truoc = trong.find(g => g.den === d[0]);
    const sau = i === diem.length - 1 && trong.find(g => g.tu === d[0]);
    const tu = truoc?.tu ?? (i && d[0] - diem[i - 1][0] > KHOANG_TRONG ? diem[i - 1][0] : null);
    const chu = [
      i === 0 && truoc && (truoc.tu ? `khong co du lieu tu ${gioIso(truoc.tu)}` : 'khong co du lieu truoc diem nay'),
      sau && (sau.den ? `khong co du lieu den ${gioIso(sau.den)}` : 'khong co du lieu sau diem nay'),
      ...(gioBam.get(i) ?? []),
    ].filter(Boolean).join('; ');
    // cột theo vị trí cố định (chuyến cũ chỉ có 9 phần tử): đủ cột ở mọi dòng
    const c = i2 => d[i2] ?? '';
    return [gioIso(d[0]), c(1), c(2), c(3), c(4), c(5), c(6), c(7), c(8), tu ? Math.round((d[0] - tu) / 1000) : '', chu, c(9), xe.get(i) ?? ''].join(',');
  });
  return '\uFEFF' + [dau, ...dong].join('\r\n') + '\r\n';
}

export const moTaTrong = g => `không có dữ liệu ${g.tu ? 'từ ' + gioIso(g.tu) : 'trước đó'} ${g.den ? 'đến ' + gioIso(g.den) : 'trở đi'}`;

const xml = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

// dan: các bản ghi loai 'dan_duong' {t, su, den:{lat,lon,ten}, tuyen: polyline6 | undefined}
export function xuatGpx(diem, { moc = [], ghiChu = '', dan = [] } = {}) {
  // chỉ ghim vị trí khi có điểm GPS sát lúc bấm; không suy vị trí từ điểm cách xa
  const khongViTri = [];
  const den = dan.filter(m => m.den).map(m => `<wpt lat="${m.den.lat}" lon="${m.den.lon}"><time>${new Date(m.t).toISOString()}</time><name>Điểm đến (${xml(m.su ?? '')})${m.den.ten ? ': ' + xml(m.den.ten) : ''}</name></wpt>`).join('\n');
  const rte = dan.filter(m => m.tuyen).map(m => `<rte><name>Tuyến dẫn đường ${xml(m.su ?? '')} ${new Date(m.t).toISOString()}</name>\n${giaiMaDuong(m.tuyen).map(([a, b]) => `<rtept lat="${a}" lon="${b}"/>`).join('\n')}\n</rte>`).join('\n');
  const wpt = moc.map(t => {
    const gan = diem.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a, diem[0]);
    if (gan && Math.abs(gan[0] - t) <= KHOANG_TRONG) return `<wpt lat="${gan[1]}" lon="${gan[2]}"><time>${new Date(t).toISOString()}</time><name>Đánh dấu sự cố</name></wpt>`;
    khongViTri.push(`Đánh dấu lúc ${gioIso(t)}: không có vị trí GPS.`);
    return '';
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
<metadata><desc>${xml([MIEN_TRU, ghiChu, ...khongViTri].filter(Boolean).join(' '))}</desc></metadata>
${[wpt, den].filter(Boolean).join('\n')}
${rte}
<trk><name>TNS Maps</name>
<trkseg>
${doan}</trkseg>
</trk>
</gpx>
`;
}

export const NOI_CHUYEN = 30 * 60000; // mở lại app trong 30 phút thì ghi tiếp chuyến cũ

// Máy ghi: gom điểm, xả lô tuần tự; chuỗi chỉ tiến khi lô đã lưu xong, lưu lỗi thì giữ điểm lại.
export function taoMayGhi(luuLo, loCuoi, bayGio = Date.now()) {
  const tiep = loCuoi && bayGio - loCuoi.diem.at(-1)[0] < NOI_CHUYEN;
  let chuyen = tiep ? loCuoi.chuyen : bayGio, stt = tiep ? loCuoi.stt + 1 : 0, truoc = tiep ? loCuoi.bam : '';
  let dem = [], hang = Promise.resolve(), daLuu = 0;
  async function xaMot() {
    if (!dem.length) return;
    const diem = dem;
    dem = [];
    try {
      const lo = await taoLo(chuyen, stt, truoc, diem);
      await luuLo(lo);
      stt++; truoc = lo.bam; daLuu += diem.length;
    } catch (e) {
      dem = diem.concat(dem);
      // app mở ở 2 nơi giành cùng số lô: chuyển sang chuyến mới, không ghi đè
      if (e?.name === 'ConstraintError') { chuyen = Date.now(); stt = 0; truoc = ''; }
      throw e;
    }
  }
  return {
    get chuyen() { return chuyen; },
    get daLuu() { return daLuu; },
    them: d => { dem.push(d); },
    xa: () => hang = hang.catch(() => {}).then(xaMot),
  };
}
