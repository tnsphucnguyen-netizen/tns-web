import { taoBoTocDo } from './tocdo.js';
import { gioiHan } from './luat.js';
import * as hd from './hopden.js';
import * as kho from './kho.js';

const $ = id => document.getElementById(id);
const tinhToc = taoBoTocDo();
const MAT_TIN_HIEU = 4000; // ms không có vị trí mới → không hiện số cũ
let kmh = null, lucNhan = 0, saiSo = null, loiGps = '', dangChay = false, amThanh = null, giuSang = null, tiengBip = 0;
const caiDat = { bien: 0, loaiXe: 'moto', khuVuc: 'trong', loaiDuong: 'B' };
try { Object.assign(caiDat, JSON.parse(docLuu('caiDat'))); } catch { /* chưa lưu */ }
let mayGhi = null, choGhi = [], loiLuu = '', luc = '', sanSang = null;

// biển người dùng bấm là biển thật ngoài đường, nên đưa vào thẻ riêng của loại xe
function tinhGioiHan() {
  const the = caiDat.loaiDuong === 'A' ? { dual_carriageway: 'yes' } : {};
  if (caiDat.bien) the[caiDat.loaiXe === 'ganmay' ? 'maxspeed:moped' : 'maxspeed:motorcycle'] = String(caiDat.bien);
  return gioiHan(the, caiDat.loaiXe, caiDat.khuVuc === 'trong');
}

function docLuu(k) { try { return localStorage.getItem(k); } catch { return null; } }
function ghiLuu(k, v) { try { localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } }

function bip() {
  if (!amThanh) return;
  if (amThanh.state !== 'running') amThanh.resume(); // cuộc gọi / Siri làm ngắt tiếng
  const o = amThanh.createOscillator(), g = amThanh.createGain();
  o.frequency.value = 880; g.gain.value = 0.6;
  o.connect(g).connect(amThanh.destination);
  o.start(); o.stop(amThanh.currentTime + 0.25);
}

function ve() {
  const moi = Date.now() - lucNhan < MAT_TIN_HIEU;
  const v = moi && kmh !== null ? Math.round(kmh) : null;
  $('toc').textContent = v ?? '--';
  const gh = tinhGioiHan();
  $('bien').textContent = gh.kmh;
  $('nguon').textContent = gh.nguon === 'bien' ? 'theo biển bạn chọn' : 'ước tính theo luật';
  const vuot = v !== null && v > gh.kmh;
  document.body.classList.toggle('vuot', vuot);
  if (vuot && Date.now() - tiengBip >= 1900) { tiengBip = Date.now(); bip(); }
  for (const b of $('nutBien').children) b.classList.toggle('chon', Number(b.dataset.v) === caiDat.bien);
  if (dangChay) {
    $('trangThai').textContent = loiGps || (!moi ? 'Đang chờ GPS…' : `GPS ±${Math.round(saiSo)} m` + (giuSang ? ' · đang giữ sáng' : ' · CHƯA giữ sáng được'));
    $('trangThai').textContent += loiLuu || ` · ● ghi ${mayGhi?.daLuu ?? 0} điểm` + luc;
  }
}

async function xinGiuSang() {
  try {
    giuSang = await navigator.wakeLock.request('screen');
    giuSang.addEventListener('release', () => { giuSang = null; });
  } catch { giuSang = null; }
}

function nhanViTri(pos) {
  loiGps = '';
  const r = tinhToc(pos);
  saiSo = pos.coords.accuracy;
  // vị trí kém không được làm mới đồng hồ, để số cũ tự hết hạn
  if (!r.boQua) { kmh = r.kmh; lucNhan = Date.now(); }
  // hộp đen ghi cả điểm kém chính xác (kèm ±m); chỉ bỏ điểm lặp
  if (r.boQua !== 'trung') {
    const gh = tinhGioiHan();
    const d = hd.taoDiem(pos, { tinh: r.tinh, gioiHan: gh.kmh, nguon: gh.nguon === 'bien' ? 'bien-ban-chon' : 'uoc-tinh' });
    if (mayGhi) mayGhi.them(d); else choGhi.push(d);
  }
  ve();
}

$('batDau').addEventListener('click', () => {
  dangChay = true;
  $('batDau').hidden = true;
  // iOS chỉ cho phát tiếng sau một thao tác chạm
  const AC = window.AudioContext || window.webkitAudioContext;
  // nhạc chuông gạt im lặng vẫn phải nghe được cảnh báo
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  if (AC) { amThanh = new AC(); amThanh.resume(); bip(); }
  xinGiuSang().then(ve);
  if (!navigator.geolocation) loiGps = 'Máy không hỗ trợ định vị.';
  else navigator.geolocation.watchPosition(nhanViTri,
    e => { loiGps = e.code === 1 ? 'Chưa được quyền vị trí: Cài đặt → Quyền riêng tư → Dịch vụ định vị.' : 'Mất GPS: ' + e.message; ve(); },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  setInterval(ve, 500);
  setInterval(xaGhi, 5000);
  $('danhDau').hidden = false;
  navigator.storage?.persist?.().catch(() => {});
  sanSang = moMayGhi();
  ve();
});

async function moMayGhi() {
  let cuoi;
  try { cuoi = await kho.loCuoi(); } catch { loiLuu = ' · KHÔNG ĐỌC ĐƯỢC KHO – hộp đen có thể không lưu'; }
  mayGhi = hd.taoMayGhi(kho.luuLo, cuoi);
  choGhi.forEach(mayGhi.them);
  choGhi = [];
}

async function xaGhi() {
  if (!mayGhi) return;
  try { await mayGhi.xa(); loiLuu = ''; } catch (e) { loiLuu = ' · HỘP ĐEN KHÔNG LƯU ĐƯỢC (' + (e?.name || e) + ')'; }
  ve();
}

const gio = t => new Date(t).toLocaleTimeString('vi-VN');

$('danhDau').addEventListener('click', async () => {
  const t = Date.now();
  bip();
  await sanSang;
  await xaGhi();
  try {
    await kho.luuMoc({ t, chuyen: mayGhi.chuyen });
    luc = ` · ⚑ đã đánh dấu ${gio(t)}` + (Date.now() - lucNhan < MAT_TIN_HIEU ? '' : ' (CHƯA có GPS, chỉ lưu giờ)');
  } catch { luc = ' · ⚑ KHÔNG LƯU ĐƯỢC ĐÁNH DẤU'; }
  ve();
});

function nut(chu, lam) {
  const b = document.createElement('button');
  b.textContent = chu;
  b.addEventListener('click', () => lam().catch(e => alert('Lỗi: ' + e.message)));
  return b;
}

async function lietKe() {
  await xaGhi();
  const [cacLo, moc] = [await kho.tatCaLo(), await kho.tatCaMoc()];
  const theoChuyen = Map.groupBy ? Map.groupBy(cacLo, l => l.chuyen)
    : cacLo.reduce((m, l) => m.set(l.chuyen, [...(m.get(l.chuyen) || []), l]), new Map());
  const ds = $('dsChuyen');
  // chuyến chỉ có đánh dấu (chưa bắt được GPS) vẫn phải hiện ra
  for (const m of moc) if (!theoChuyen.has(m.chuyen)) theoChuyen.set(m.chuyen, []);
  ds.textContent = theoChuyen.size ? '' : 'Chưa có chuyến nào.';
  for (const [chuyen, lo] of [...theoChuyen].sort((a, b) => b[0] - a[0])) {
    const diem = hd.cacDiem(lo), cua = moc.filter(m => m.chuyen === chuyen);
    const div = document.createElement('div');
    div.className = 'chuyen';
    const ten = document.createElement('p');
    ten.textContent = `${new Date(diem[0]?.[0] ?? chuyen).toLocaleString('vi-VN')}${diem.length ? ' → ' + gio(diem.at(-1)[0]) : ''} · ${diem.length} điểm · ${cua.length} sự cố`;
    const hang = document.createElement('div');
    hang.className = 'hang';
    for (const m of cua) hang.append(nut(`Xuất sự cố ${gio(m.t)}`, () => chuanBiXuat(chuyen, [m.t], m.t)));
    hang.append(nut('Xuất cả chuyến', () => chuanBiXuat(chuyen, cua.map(m => m.t))));
    hang.append(nut('Xóa', async () => {
      if (mayGhi?.chuyen === chuyen) return alert('Chuyến đang ghi, không xóa được.');
      if (!confirm(`Xóa vĩnh viễn chuyến này${cua.length ? ` và ${cua.length} đánh dấu sự cố` : ''}?`)) return;
      await kho.xoaChuyen(chuyen);
      await lietKe();
    }));
    div.append(ten, hang);
    ds.append(div);
  }
}

// iOS chỉ cho mở bảng Chia sẻ ngay sau một lần chạm, nên chuẩn bị tệp trước rồi mới hiện nút Gửi
async function chuanBiXuat(chuyen, moc, quanh) {
  await xaGhi();
  const lo = await kho.loCuaChuyen(chuyen);
  const hong = await hd.kiemChuoi(lo);
  const toanBo = hd.cacDiem(lo);
  const diem = quanh ? hd.catQuanh(toanBo, quanh) : toanBo;
  // cửa sổ chưa trôi hết thì phần tương lai không phải "mất dữ liệu"
  const den = quanh ? Math.min(quanh + hd.CUA_SO_SU_CO, Date.now()) : toanBo.at(-1)?.[0];
  const trong = quanh ? hd.khoangTrongCua(toanBo, Math.max(quanh - hd.CUA_SO_SU_CO, chuyen), den) : hd.khoangTrong(toanBo);
  const chuoiBam = hong === null ? 'Chuỗi băm trong app: nguyên vẹn.' : `CẢNH BÁO: chuỗi băm trong app hỏng từ lô ${hong}.`;
  const ghiChu = [chuoiBam, ...trong.map(g => `Khoảng trống: ${hd.moTaTrong(g)}.`)].join(' ');
  const ten = 'tns-maps_' + hd.gioIso(quanh ?? chuyen).slice(0, 19).replace(/[:T]/g, '-') + (quanh ? '_su-co' : '_chuyen');
  const tep = [
    new File([hd.xuatCsv(diem, trong)], ten + '.csv', { type: 'text/csv' }),
    new File([hd.xuatGpx(diem, { moc, ghiChu })], ten + '.gpx', { type: 'application/gpx+xml' }),
  ];
  const bam = await Promise.all(tep.map(async f => `${await hd.sha256(await f.arrayBuffer())}  ${f.name}`));
  tep.push(new File([bam.join('\n') + '\n'], ten + '.sha256.txt', { type: 'text/plain' }));

  const o = $('tepXuat');
  const conLai = quanh ? Math.ceil((quanh + hd.CUA_SO_SU_CO - Date.now()) / 1000) : 0;
  o.textContent = `${diem.length} điểm. ${chuoiBam} ${trong.length} khoảng không có dữ liệu.` +
    (conLai > 0 ? ` Còn ${conLai} giây nữa mới đủ 2 phút sau sự cố – xuất lại sau.` : '');
  if (navigator.canShare?.({ files: tep })) {
    o.append(nut('Gửi / Lưu 3 tệp', () => navigator.share({ files: tep }).catch(e => { if (e.name !== 'AbortError') throw e; })));
  }
  for (const f of tep) {
    const l = document.createElement('a');
    l.href = URL.createObjectURL(f);
    l.download = f.name;
    l.textContent = '⬇ ' + f.name;
    o.append(l);
  }
  o.scrollIntoView({ block: 'nearest' });
}

$('xemChuyen').addEventListener('click', () => lietKe().catch(e => { $('dsChuyen').textContent = 'Không đọc được kho: ' + e.message; }));

for (const id of ['loaiXe', 'khuVuc', 'loaiDuong']) {
  $(id).value = caiDat[id];
  $(id).addEventListener('change', () => { caiDat[id] = $(id).value; ghiLuu('caiDat', JSON.stringify({ ...caiDat, bien: 0 })); ve(); });
}
$('nutBien').addEventListener('click', e => {
  if (e.target.dataset.v === undefined) return;
  caiDat.bien = Number(e.target.dataset.v); ghiLuu('caiDat', JSON.stringify({ ...caiDat, bien: 0 })); ve();
});

document.addEventListener('pointerdown', () => amThanh?.resume());
document.addEventListener('visibilitychange', () => {
  if (!dangChay) return;
  if (document.visibilityState === 'visible') { xinGiuSang(); amThanh?.resume(); } else xaGhi();
});
window.addEventListener('pagehide', xaGhi);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
ve();
