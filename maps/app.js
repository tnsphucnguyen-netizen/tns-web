import { taoBoTocDo, taoCanhBaoVuot } from './tocdo.js';
import { gioiHan } from './luat.js';
import * as hd from './hopden.js';
import * as kho from './kho.js';
import { taoBanDo } from './bando.js';
import { danhGiaTatCa, moHinhXe, xeChiTu, doTre } from './hieuchuan.js';
import { guiHangDoi, taoGui, tenTep, URL_HOP_LE, moLinkRutGon } from './guive.js';
import { taoBoKhop, taoBoNapO, THAM_SO as KHOP } from './khop.js';
import { taoDanDuong } from './danduong.js';
import { trangThai, taoChanDoan } from './chandoan.js';
import { moCamNang, baoLoi, xoaHoanTac } from './camnang.js';
import { taoBaoCao } from './baocao.js';
import { docCamera, gopCamera, boCamera, cauCamera, taoCameraTu } from './camera.js';
import { thongKe } from './doichieu.js';
import { boManToi } from './tietkiem.js';
import { taoManHanhTrinh } from './manhanhtrinh.js';
import { taoLuuBanDo, oTuyen, oNha, oDuLieu, diemQuanh } from './ngoaituyen.js';

const $ = id => document.getElementById(id);
const tinhToc = taoBoTocDo(), canhBaoVuot = taoCanhBaoVuot();
const MAT_TIN_HIEU = 4000; // ms không có vị trí mới → không hiện số cũ
let kmh = null, lucNhan = 0, saiSo = null, loiGps = '', mucLoiGps = null, loiGpsVe = '', dangChay = false, amThanh = null, giuSang = null, tiengBip = 0;
const caiDat = { bien: 0, loaiXe: 'moto', khuVuc: 'trong', loaiDuong: 'B' };
try { Object.assign(caiDat, JSON.parse(docLuu('caiDat'))); } catch { /* chưa lưu */ }
delete caiDat.heSo; // bản cũ từng cho nhân hệ số vào số lớn; nay số lớn luôn là tốc độ thật
let lucDocVuot = 0, camPhia = null, mayGhi = null, choGhi = [], loiLuu = '', luc = '', hienTTDen = 0, sanSang = null;
let moXe = null; // mô hình đồng hồ xe từ bài test (null = chưa đủ 2 mốc đạt); khai báo sớm vì ve() dùng
// tự gửi hộp đen (giai đoạn thử): cấu hình do tác giả tự nhập, không có sẵn trong mã
const gui = { bat: false, url: '', ma: '', gon: '', daGui: {}, dang: false, lan: 0 };
try { Object.assign(gui, JSON.parse(docLuu('guiCauHinh')), { daGui: JSON.parse(docLuu('guiDaGui')) ?? {} }); } catch { /* chưa cấu hình */ }
gui.gon = gui.bat ? ' · ☁ …' : '';
const khop = taoBoKhop();
const layO = async ten => {
  const r = await fetch(`du_lieu/${ten}.json`);
  if (r.status === 404) return null; // ô không có đường chính
  if (!r.ok) throw new Error(r.status);
  return r.json();
};
const napO = taoBoNapO(layO);
let viTriCuoi = null; // {lat, lon, saiSo, t} của lần nhận GPS tốt gần nhất
let duong = null; // đường OSM đang khớp, null = dùng lựa chọn của người dùng
const banDo = taoBanDo(document.getElementById('khungBanDo'), document.getElementById('banDo'));

// biển người dùng bấm là biển thật ngoài đường, nên đưa vào thẻ riêng của loại xe
function tinhGioiHan() {
  const the = { ...duong?.the };
  // bản đồ không ghi số làn thì theo lựa chọn của người dùng
  if (caiDat.loaiDuong === 'A' && !the.lanes && !the['lanes:motorcycle'] && !the.dual_carriageway) the.dual_carriageway = 'yes';
  if (caiDat.bien) the[caiDat.loaiXe === 'ganmay' ? 'maxspeed:moped' : 'maxspeed:motorcycle'] = String(caiDat.bien);
  return gioiHan(the, caiDat.loaiXe, caiDat.khuVuc === 'trong');
}

// dẫn đường: kiểm cấm xe máy dọc tuyến bằng dữ liệu đường M4 (bộ nạp riêng, khỏi đẩy ô của bộ khớp xe ra khỏi bộ nhớ)
const napOTuyen = taoBoNapO(layO);
let lucMocCuoi = 0; // khóa t của kho 'moc' phải khác nhau: put cùng t sẽ đè bản ghi cũ
const choMs = ms => new Promise(r => setTimeout(r, ms));
async function theTaiDiem(lat, lon) {
  for (let i = 0; i < 30; i++) {
    const o = napOTuyen(lat, lon, KHOP.banKinhMin);
    if (o.du) return taoBoKhop()(o.ds, { lat, lon, saiSo: 10, huong: null, kmh: null })?.the ?? null;
    await choMs(100);
  }
  return null;
}
const dd = taoDanDuong({
  $, banDo, ve, docLuu, ghiLuu,
  moLink: url => moLinkRutGon(url, gui.url, gui.ma),
  dongBaiTest: () => hienHC(false),
  // bắt đầu dẫn đường: tải trước ô bản đồ dọc tuyến (nền, không chặn gì)
  taiTruocTuyen: diem => { if (docLuu('tuLuuTuyen') !== '0') taiTruoc(oTuyen(diem), oDuLieu(diem)); },
  viTriGan: () => viTriCuoi, // vị trí cũ vẫn đủ để ưu tiên kết quả gần
  viTri: () => viTriCuoi && Date.now() - viTriCuoi.t < 30000 ? viTriCuoi : null,
  tags: theTaiDiem, gioiHanTai: the => gioiHan(the, caiDat.loaiXe, null),
  ghiMoc,
});
// ghi vào hộp đen của chuyến (kho moc): dẫn đường, chẩn đoán; lỗi lưu không được làm hỏng việc đang làm
async function ghiMoc(rec) {
  // chưa bắt đầu chạy (vd dán link ngay khi vừa mở app): giữ bản ghi chẩn đoán, ghi khi hộp đen mở
  if (!sanSang) { if (rec.loai === 'chan_doan') choGhiMoc.push(rec); return; }
  const luc = Math.max(Date.now(), lucMocCuoi + 1);
  lucMocCuoi = luc;
  try { await sanSang; await kho.luuMoc({ t: luc, chuyen: mayGhi.chuyen, ...rec }); } catch (e) { console.error(e); }
}
const choGhiMoc = [];
let lucGps = 0; // lần cuối nhận vị trí (kể cả vị trí kém)
const chanDoan = taoChanDoan(
  () => trangThai({ bayGio: Date.now(), che: dd.che(), an: document.visibilityState === 'hidden', lucGps, lucTot: lucNhan, bd: banDo.trangThai() }),
  chu => ghiMoc({ loai: 'chan_doan', chu }),
);

// camera: dữ liệu OSM đóng gói sẵn (chạy được khi mất mạng) + điểm người dùng thêm
let camOSM = [];
const camTu = taoCameraTu({ doc: docLuu, ghi: ghiLuu });
const xetCam = boCamera();
fetch('camera.json').then(r => r.json()).then(j => { camOSM = docCamera(j); }).catch(() => {});
function capNhatCamera(v) {
  camPhia = xetCam(v, gopCamera(camOSM.concat(camTu.ds())));
  if (!camPhia) return;
  // giới hạn camera trong OSM thường là mức của ô tô: xe máy lấy mức thấp hơn giữa camera và đoạn đang đi
  const gh = tinhGioiHan();
  camPhia.gh = camPhia.cam.kmh && gh.kmh ? Math.min(camPhia.cam.kmh, gh.kmh) : camPhia.cam.kmh;
  if (!camPhia.doc) return;
  const v2 = Math.round(kmh ?? 0), vuaDoc = Date.now() - lucDocVuot < 8000; // vừa đọc "Đang N…" thì không đọc lại
  dd.noi(cauCamera({ kmh: camPhia.gh }, vuaDoc ? 0 : v2), true);
  if (!vuaDoc && camPhia.gh && v2 > camPhia.gh) lucDocVuot = Date.now();
}
function veCamera(thuc) {
  const o = document.getElementById('baoCam'), con = camPhia && Date.now() - lucNhan < MAT_TIN_HIEU;
  o.hidden = !con;
  if (!con) return;
  o.textContent = `📷 ${Math.max(0, Math.round(camPhia.met / 10) * 10)} m${camPhia.gh ? ` · ${camPhia.gh}` : ''}`;
  o.classList.toggle('vuot', !!camPhia.gh && thuc > camPhia.gh);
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
  if (!moi) duong = null; // mất GPS (vào hầm…) thì không giữ giới hạn của đường cũ
  const thuc = moi && kmh !== null ? Math.round(kmh) : null;
  // số lớn và cảnh báo vượt luôn theo tốc độ thật; "đồng hồ xe ≈" chỉ là dòng tham khảo khi bài test đã có ≥ 2 mốc đạt
  $('toc').textContent = thuc ?? '--';
  $('toc').classList.toggle('ba', thuc >= 100);
  // GPS yếu: số mờ kèm ±m để không tin nhầm
  const yeu = thuc !== null && saiSo > 10;
  $('khungToc').classList.toggle('mo', yeu);
  $('saiSo').hidden = !yeu;
  if (yeu) $('saiSo').textContent = `±${Math.round(saiSo)} m`;
  $('xe').hidden = !(caiDat.hienDongHo && moXe && thuc !== null);
  if (!$('xe').hidden) $('xe').textContent = `đồng hồ xe ≈ ${xeChiTu(moXe, kmh)}`;
  const gh = tinhGioiHan();
  $('bien').textContent = gh.cam ? 'CẤM' : gh.kmh;
  const ten = duong && (duong.the.name ?? duong.the.ref);
  const nguon = caiDat.bien ? 'biển bạn chọn' : gh.nguon === 'bien' ? 'biển' : 'ước tính';
  $('nguon').textContent = (gh.cam ? gh.lyDo : nguon) + (ten ? ` · ${ten}` : '');
  $('nguonNgan').textContent = gh.cam ? '' : nguon;
  veCamera(thuc);
  // cấm thì chỉ báo chữ, không bíp: đường gom sát cao tốc chưa có trong dữ liệu dễ khớp nhầm
  const vuot = canhBaoVuot(thuc !== null && !gh.cam && thuc > gh.kmh, Date.now()); // chỉ báo khi vượt liên tục ≥ 2 s
  document.body.classList.toggle('vuot', vuot);
  if (vuot && Date.now() - tiengBip >= 1900) { tiengBip = Date.now(); bip(); }
  if (vuot && Date.now() - lucDocVuot >= 20000) { lucDocVuot = Date.now(); dd.noi(`Đang ${thuc}, giới hạn ${gh.kmh}`, true); }
  for (const b of $('nutBien').children) b.classList.toggle('chon', Number(b.dataset.v) === caiDat.bien);
  if (dangChay) {
    $('trangThai').textContent = (!moi ? 'Đang chờ GPS…' : `GPS ±${Math.round(saiSo)} m` + (giuSang ? ' · giữ sáng' : ' · CHƯA giữ sáng được'));
    $('trangThai').textContent += loiLuu || ` · ● ghi ${mayGhi?.daLuu ?? 0}` + luc;
    if (gui.bat) $('trangThai').textContent += gui.gon;
    // đang dẫn đường chỉ hiện dòng này khi có vấn đề hoặc vừa bấm ⚑
    $('trangThai').classList.toggle('loi', !moi || !!loiLuu || !giuSang || luc.includes('KHÔNG') || Date.now() < hienTTDen);
  }
  if (loiGps !== loiGpsVe) { loiGpsVe = loiGps; $('loiGps').hidden = !loiGps; baoLoi($('loiGps'), loiGps, mucLoiGps); }
}

async function xinGiuSang() {
  try {
    giuSang = await navigator.wakeLock.request('screen');
    giuSang.addEventListener('release', () => { giuSang = null; });
  } catch { giuSang = null; }
}

function nhanViTri(pos) {
  loiGps = '';
  lucGps = Date.now();
  const r = tinhToc(pos);
  saiSo = pos.coords.accuracy;
  // vị trí kém không được làm mới đồng hồ, để số cũ tự hết hạn
  if (!r.boQua) { kmh = r.kmh; lucNhan = Date.now(); }
  const { latitude: lat, longitude: lon, heading } = pos.coords;
  const o = napO(lat, lon, Math.max(KHOP.banKinhMin, 2 * saiSo));
  // đang tải ô mới (qua biên ô) thì giữ đường cũ nếu còn trong các ô đã có, đỡ nhấp nháy
  duong = o.du ? khop(o.ds, { lat, lon, saiSo, huong: heading, kmh: r.boQua ? null : r.kmh })
    : o.ds.some(d => d.id === duong?.id) ? duong : null;
  // hộp đen ghi cả điểm kém chính xác (kèm ±m); chỉ bỏ điểm lặp
  if (r.boQua !== 'trung') {
    const gh = tinhGioiHan();
    const d = hd.taoDiem(pos, { tinh: r.tinh, gioiHan: gh.kmh, nguon: (caiDat.bien ? 'bien-ban-chon' : gh.nguon === 'bien' ? 'ban-do' : 'uoc-tinh') + (duong ? ` osm-w${duong.id}` : ''), hien: r.boQua ? null : r.kmh });
    if (mayGhi) mayGhi.them(d); else choGhi.push(d);
  }
  // sau khi đã ghi hộp đen: bản đồ có hỏng cũng không mất bằng chứng; điểm kém không kéo bản đồ đi
  if (!r.boQua) {
    viTriCuoi = { lat, lon, saiSo, t: Date.now(), huong: heading != null && heading >= 0 && r.kmh >= 8 ? heading : null };
    try { banDo(lat, lon, heading, r.kmh); } catch (e) { console.error(e); }
    try { capNhatCamera(viTriCuoi); } catch (e) { console.error(e); }
    try { dd.capNhatViTri(viTriCuoi); } catch (e) { console.error(e); }
  }
  ve();
}

$('batDau').addEventListener('click', () => {
  dangChay = true;
  $('batDau').hidden = true;
  document.body.classList.add('chay');
  $('khungBanDo').hidden = false;
  // iOS chỉ cho phát tiếng sau một thao tác chạm
  const AC = window.AudioContext || window.webkitAudioContext;
  // nhạc chuông gạt im lặng vẫn phải nghe được cảnh báo
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  if (AC) { amThanh = new AC(); amThanh.resume(); bip(); }
  // iOS chỉ cho đọc giọng sau một lần speak() ngay trong cú chạm: mở khóa bằng câu rỗng, âm lượng 0
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* máy không có giọng đọc */ }
  xinGiuSang().then(ve);
  xoaHoanTac();
  if (!navigator.geolocation) loiGps = 'Máy không hỗ trợ định vị.';
  else navigator.geolocation.watchPosition(nhanViTri,
    e => { loiGps = e.code === 1 ? 'Chưa được quyền vị trí.' : 'Mất GPS.'; mucLoiGps = e.code === 1 ? 'bat-dau' : null; ve(); },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  setInterval(ve, 500);
  setInterval(xaGhi, 5000);
  setInterval(chanDoan, 2000);
  setInterval(xetToiMan, 2000);
  setInterval(() => xetPin().catch(() => {}), 60000);
  $('danhDau').hidden = false;
  $('danDuong').hidden = false;
  guiNgay();
  navigator.storage?.persist?.().catch(() => {});
  sanSang = moMayGhi();
  choGhiMoc.splice(0).forEach(ghiMoc);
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

// ===== Tiết kiệm pin: dừng > 2 phút thì tối màn hình =====
const toiMan = boManToi();
const coBangMo = () => ['panelHanhTrinh', 'panelDich', 'panelCaiDat', 'panelCamNang', 'panelDoiChieu', 'choDan', 'khungHC', 'bangBien'].some(id => !$(id).hidden);
function xetToiMan() {
  const toi = caiDat.tuToi !== false && toiMan.capNhat(Date.now() - lucNhan < MAT_TIN_HIEU ? kmh : null) && !coBangMo();
  $('manToi').hidden = !toi;
}
$('manToi').addEventListener('click', e => { e.stopPropagation(); toiMan.cham(); $('manToi').hidden = true; });
document.addEventListener('pointerdown', e => { if (e.target.closest?.('#manToi') == null) toiMan.cham(); });
let daBaoPin = false;
async function xetPin() {
  if (!navigator.getBattery || daBaoPin) return; // iPhone không cho đọc pin: bỏ qua
  const p = await navigator.getBattery();
  if (p.level < 0.2 && !p.charging) { daBaoPin = true; luc = ' · ⚠ pin dưới 20%, cắm sạc'; hienTTDen = Date.now() + 15000; }
}

// ===== Bản đồ ngoại tuyến =====
const luuBanDo = taoLuuBanDo({ doc: docLuu, ghi: ghiLuu });
const veDungLuong = () => { $('bdDung').textContent = `Đã lưu ${(luuBanDo.dung() / 1e6).toFixed(1).replace('.', ',')} / 150 MB`; };
async function taiTruoc(dsO, duLieu, bao) {
  if (!('caches' in window)) return bao?.('Máy không lưu được bản đồ.');
  try {
    const r = await luuBanDo.luu(dsO, duLieu);
    bao?.(r.day ? 'Đã đầy 150 MB: xóa bớt rồi lưu lại.' : r.hong ? `Chưa lưu đủ: ${r.hong} ô lỗi (mạng yếu?), mới thêm ${r.moi}. Bấm lưu lại khi mạng tốt.` : `✓ Đã lưu thêm ${r.moi} ô bản đồ.`);
  } catch { bao?.('Chưa lưu được (mất mạng?).'); }
  veDungLuong();
}
$('luuNha').addEventListener('click', () => {
  if (!viTriCuoi) return void ($('loiBD').textContent = 'Chưa có GPS.');
  const { lat, lon } = viTriCuoi;
  $('loiBD').textContent = 'Đang lưu…';
  taiTruoc(oNha(lat, lon), oDuLieu(diemQuanh(lat, lon)), c => { $('loiBD').textContent = c; });
});
$('xoaBD').addEventListener('click', async () => { if (!confirm('Xóa bản đồ đã lưu trên máy?')) return; await luuBanDo.xoa(); veDungLuong(); $('loiBD').textContent = 'Đã xóa.'; });
$('nutCaiDat').addEventListener('click', veDungLuong);
$('tuLuuTuyen').checked = docLuu('tuLuuTuyen') !== '0';
$('tuLuuTuyen').addEventListener('change', () => ghiLuu('tuLuuTuyen', $('tuLuuTuyen').checked ? '1' : '0'));
$('tuToi').checked = caiDat.tuToi !== false;
$('tuToi').addEventListener('change', () => { caiDat.tuToi = $('tuToi').checked; ghiLuu('caiDat', JSON.stringify({ ...caiDat, bien: 0 })); });

// ===== Hành trình 3/7/30 ngày =====
const manHanhTrinh = taoManHanhTrinh({
  $, doc: docLuu, ghi: ghiLuu,
  docDiem: async () => { await xaGhi(); return (await kho.tatCaLo()).flatMap(l => l.diem).sort((a, b) => a[0] - b[0]); },
});
$('moHanhTrinh').addEventListener('click', () => { dongCaiDat(); manHanhTrinh.mo(); });

// ===== Đối chiếu tốc độ =====
const baoCao = taoBaoCao({
  dangChay: () => dangChay,
  docDiem: async () => {
    await xaGhi();
    const lo = await kho.tatCaLo(), moc = await kho.tatCaMoc();
    return { diem: lo.flatMap(l => l.diem).sort((a, b) => a[0] - b[0]), moc };
  },
  // mốc "bấm đối chiếu" trong hộp đen (chưa chạy thì gắn vào chuyến gần nhất nếu có)
  ghiDungXe: async t => {
    try {
      await sanSang;
      const chuyen = mayGhi?.chuyen ?? (await kho.loCuoi())?.chuyen;
      if (chuyen != null) { lucMocCuoi = Math.max(t, lucMocCuoi + 1); await kho.luuMoc({ t: lucMocCuoi, chuyen, loai: 'dung_xe' }); }
    } catch (e) { console.error(e); }
  },
  gui: () => URL_HOP_LE.test(gui.url) && gui.ma ? taoGui(gui.url, gui.ma) : null,
});
$('doiChieu').addEventListener('click', () => baoCao.mo().catch(e => { $('bcTom').textContent = 'Không đọc được hộp đen: ' + e.message; }));

$('danhDau').addEventListener('click', async () => {
  const t = Date.now();
  bip();
  await sanSang;
  await xaGhi();
  try {
    await kho.luuMoc({ t, chuyen: mayGhi.chuyen });
    luc = ` · ⚑ đã đánh dấu ${gio(t)}` + (Date.now() - lucNhan < MAT_TIN_HIEU ? '' : ' (CHƯA có GPS, chỉ lưu giờ)');
  } catch { luc = ' · ⚑ KHÔNG LƯU ĐƯỢC ĐÁNH DẤU'; }
  hienTTDen = Date.now() + 6000;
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
  for (const m of moc) if (!m.loai && !theoChuyen.has(m.chuyen)) theoChuyen.set(m.chuyen, []);
  ds.textContent = theoChuyen.size ? '' : 'Chưa có chuyến nào.';
  for (const [chuyen, lo] of [...theoChuyen].sort((a, b) => b[0] - a[0])) {
    const diem = hd.cacDiem(lo), cua = moc.filter(m => m.chuyen === chuyen && !m.loai), nHC = moc.filter(m => m.chuyen === chuyen && m.loai === 'hieu_chuan').length, loaiChuyen = moc.filter(m => m.chuyen === chuyen && m.loai);
    const da = gui.daGui[chuyen], guiXong = da && da.soDiem >= diem.length && da.soMoc >= cua.length + loaiChuyen.length;
    const div = document.createElement('div');
    div.className = 'chuyen';
    const ten = document.createElement('p');
    ten.textContent = `${new Date(diem[0]?.[0] ?? chuyen).toLocaleString('vi-VN')}${diem.length ? ' → ' + gio(diem.at(-1)[0]) : ''} · ${diem.length} điểm · ${cua.length} sự cố${nHC ? ` · ${nHC} mốc hiệu chuẩn` : ''}${guiXong ? ' · ✓ đã gửi' : da ? ' · ⏳ chờ gửi thêm điểm mới' : gui.bat ? ' · ⏳ chưa gửi' : ''}`;
    const hang = document.createElement('div');
    hang.className = 'hang';
    for (const m of cua) hang.append(nut(`Xuất sự cố ${gio(m.t)}`, () => chuanBiXuat(chuyen, [m.t], m.t, loaiChuyen.filter(x => x.loai !== 'hieu_chuan' && Math.abs(x.t - m.t) <= hd.CUA_SO_SU_CO))));
    hang.append(nut('Xuất cả chuyến', () => chuanBiXuat(chuyen, cua.map(m => m.t), undefined, loaiChuyen)));
    hang.append(nut('Xóa', async () => {
      if (mayGhi?.chuyen === chuyen) return alert('Chuyến đang ghi, không xóa được.');
      if (!confirm(`Xóa vĩnh viễn chuyến này${cua.length ? ` và ${cua.length} đánh dấu sự cố` : ''}?`)) return;
      await kho.xoaChuyen(chuyen);
      await lietKe();
    }));
    // thống kê + xem lại trên bản đồ
    const tk = thongKe(diem), so = document.createElement('p');
    so.className = 'ghiChu';
    if (diem.length > 1) {
      so.textContent = `${(tk.quangDuong / 1000).toFixed(1).replace('.', ',')} km · ${Math.round(tk.thoiGian / 60000)} phút · TB ${Math.round(tk.tbDiChuyen)} · cao nhất ${tk.max ? Math.round(tk.max[9] ?? tk.max[3]) : '?'} km/h · vượt ${tk.soLanVuot} lần`;
      hang.prepend(nut('Xem trên bản đồ', async () => { dongCaiDat(); await baoCao.mo({ tu: diem[0][0], den: diem.at(-1)[0] }); }));
    }
    div.append(ten, so, hang);
    ds.append(div);
  }
}

// iOS chỉ cho mở bảng Chia sẻ ngay sau một lần chạm, nên chuẩn bị tệp trước rồi mới hiện nút Gửi
async function chuanBiXuat(chuyen, moc, quanh, mocLoai = []) { // mocLoai: mốc hiệu chuẩn (chỉ xuất cả chuyến) + bản ghi dẫn đường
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
    new File([hd.xuatCsv(diem, trong, mocLoai)], ten + '.csv', { type: 'text/csv' }),
    new File([hd.xuatGpx(diem, { moc, ghiChu, dan: mocLoai.filter(m => m.loai === 'dan_duong') })], ten + '.gpx', { type: 'application/gpx+xml' }),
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

// ===== Cài đặt, cẩm nang =====
const moCaiDat = () => { $('panelCaiDat').hidden = false; };
const dongCaiDat = () => { $('panelCaiDat').hidden = true; xoaHoanTac(); };
$('nutCaiDat').addEventListener('click', moCaiDat);
// gặp biển: chạm biển tròn → bảng nhỏ (không che tốc độ), bấm số là đóng; quên thì tự đóng sau 10 giây
let henBien = null;
const dongBien = () => { clearTimeout(henBien); $('bangBien').hidden = true; };
const moBien = () => { $('panelCaiDat').hidden = true; $('bangBien').hidden = false; clearTimeout(henBien); henBien = setTimeout(dongBien, 10000); };
$('bien').addEventListener('click', moBien);
$('themCam').addEventListener('click', () => {
  const v = viTriCuoi && Date.now() - viTriCuoi.t < 30000 ? viTriCuoi : null;
  if (!v) return void ($('loiCam').textContent = 'Chưa có GPS.');
  const gh = tinhGioiHan();
  const ok = camTu.them({ lat: v.lat, lon: v.lon, kmh: gh.cam ? null : gh.kmh, huong: v.huong });
  $('loiCam').textContent = ok ? '✓ Đã lưu camera ở đây.' : 'Không lưu được (bộ nhớ máy đầy?).';
  setTimeout(() => { $('loiCam').textContent = ''; dongBien(); }, 1500);
});
function veDsCam() {
  const o = $('dsCam'); o.textContent = '';
  if (camTu.ds().length) {
    o.innerHTML = '<h3>Camera bạn đã thêm <button type="button" data-cn="camera">ⓘ</button></h3>';
  }
  camTu.ds().forEach((c, i) => {
    const d = document.createElement('div'); d.className = 'hang';
    const s = document.createElement('span'); s.textContent = `📷 ${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}${c.kmh ? ` · ${c.kmh}` : ''}`;
    d.append(s, nut('Xóa', async () => { camTu.xoa(i); veDsCam(); }));
    o.append(d);
  });
}
$('nutCaiDat').addEventListener('click', () => { veDsCam(); $('docGiong').checked = !dd.tiengTat(); });
$('docGiong').addEventListener('change', () => dd.datTieng(!$('docGiong').checked));
$('moBien').addEventListener('click', moBien);
$('dongBien').addEventListener('click', dongBien);
$('dongCaiDat').addEventListener('click', dongCaiDat);
$('nutCamNang').addEventListener('click', () => moCamNang());
$('dongCamNang').addEventListener('click', () => { $('panelCamNang').hidden = true; });
document.addEventListener('click', e => { const m = e.target.closest?.('[data-cn]')?.dataset.cn; if (m) moCamNang(m); });
$('hienDongHo').checked = !!caiDat.hienDongHo;
$('hienDongHo').addEventListener('change', () => { caiDat.hienDongHo = $('hienDongHo').checked; ghiLuu('caiDat', JSON.stringify({ ...caiDat, bien: 0 })); ve(); });

for (const id of ['loaiXe', 'khuVuc', 'loaiDuong']) {
  $(id).value = caiDat[id];
  $(id).addEventListener('change', () => { caiDat[id] = $(id).value; ghiLuu('caiDat', JSON.stringify({ ...caiDat, bien: 0 })); ve(); });
}
$('nutBien').addEventListener('click', e => {
  if (e.target.dataset.v === undefined) return;
  caiDat.bien = Number(e.target.dataset.v); ghiLuu('caiDat', JSON.stringify({ ...caiDat, bien: 0 })); dongBien(); ve();
});

document.addEventListener('pointerdown', () => amThanh?.resume());
document.addEventListener('visibilitychange', () => {
  if (!dangChay) return;
  chanDoan(); // ẩn / hiện tab ghi ngay, iPhone treo app thì bộ hẹn giờ không chạy
  if (document.visibilityState === 'visible') { xinGiuSang(); amThanh?.resume(); } else xaGhi();
});
window.addEventListener('pagehide', xaGhi);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
ve();

// ===== Bài test đồng hồ xe =====
// hcDaXet: t của mốc → {gps, xeChi} nếu ĐẠT, 0 nếu LOẠI (chỉ xét 1 lần, khi đã đủ dữ liệu quanh mốc)
const hcDaXet = (() => { try { return JSON.parse(docLuu('hcDaXet')) ?? {}; } catch { return {}; } })();
const hcTu = () => Number(docLuu('hcTu')) || 0; // "Quên các mốc cũ" (đổi xe): chỉ tính mốc bấm sau lúc này
const tinhMoXe = () => { moXe = moHinhXe(Object.entries(hcDaXet).filter(([t, v]) => v && Number(t) > hcTu()).map(([, v]) => v)); ve(); };
async function capNhatMoHinh() {
  await xaGhi();
  const moc = (await kho.tatCaMoc()).filter(m => m.loai === 'hieu_chuan' && Date.now() - m.t > 11000 && !(m.t in hcDaXet));
  for (const chuyen of new Set(moc.map(m => m.chuyen))) {
    const diem = hd.cacDiem(await kho.loCuaChuyen(chuyen));
    for (const r of danhGiaTatCa(diem, moc.filter(m => m.chuyen === chuyen))) hcDaXet[r.t] = r.ok ? { gps: r.gps, xeChi: r.xeChi } : 0;
  }
  if (moc.length) ghiLuu('hcDaXet', JSON.stringify(hcDaXet));
  tinhMoXe();
}
tinhMoXe();
capNhatMoHinh().catch(() => {});

let soMocHC = 0;
function hienHC(bat) { if (!bat && $('khungHC').hidden) return; $('khungHC').hidden = !bat; $('khungBanDo').hidden = bat; }
$('hieuChuan').addEventListener('click', () => {
  if (!dangChay || dd.dangDan()) return void ($('loiHC').textContent = dangChay ? 'Dừng dẫn đường rồi mới làm bài test.' : 'Bấm “Bắt đầu chạy” trước.');
  $('loiHC').textContent = '';
  dongCaiDat(); hienHC(true);
});
$('mucHC').addEventListener('click', async e => {
  const xeChi = Number(e.target.dataset.v);
  if (!xeChi) return;
  const t = Date.now();
  bip();
  await sanSang;
  try {
    await kho.luuMoc({ t, chuyen: mayGhi.chuyen, loai: 'hieu_chuan', xeChi });
    $('traHC').textContent = `✓ Đã ghi xe chỉ ${xeChi} lúc ${gio(t)} (${++soMocHC} mốc)` + (Date.now() - lucNhan < MAT_TIN_HIEU ? '' : ' – CHƯA có GPS, mốc này sẽ bị loại');
  } catch { $('traHC').textContent = '✗ Không lưu được mốc'; }
});
$('xongHC').addEventListener('click', async () => {
  hienHC(false); await xaGhi();
  luc = ' · 🧪 bảng kết quả trong ⚙'; // không tự mở: đang chạy thì số tốc độ phải ở yên trên màn hình
  hienBangHC(mayGhi?.chuyen, false).catch(e => alert('Lỗi: ' + e.message));
});
$('xemHC').addEventListener('click', () => hienBangHC().catch(e => { $('bangHC').textContent = 'Không đọc được kho: ' + e.message; }));

const dong = (o, chu) => { const p = document.createElement('p'); p.textContent = chu; o.append(p); };
const dau = x => (x >= 0 ? '+' : '−') + Math.abs(x);

async function hienBangHC(chuyen, cuon = true) {
  await xaGhi();
  const moc = (await kho.tatCaMoc()).filter(m => m.loai === 'hieu_chuan');
  chuyen ??= Math.max(0, ...moc.map(m => m.chuyen));
  const o = $('bangHC');
  const cua = moc.filter(m => m.chuyen === chuyen);
  if (!cua.length) { o.textContent = 'Chưa có mốc nào. Đang chạy: ⚙ → Bài test, giữ đều rồi chạm số xe chỉ.'; return; }
  const diem = hd.cacDiem(await kho.loCuaChuyen(chuyen));
  const hang = danhGiaTatCa(diem, cua);
  await capNhatMoHinh();
  const dangCho = hang.filter(r => Date.now() - r.t <= 11000).length;
  o.textContent = `Chuyến ${new Date(chuyen).toLocaleString('vi-VN')}: ${hang.length} mốc, ${hang.filter(r => r.ok && Date.now() - r.t > 11000).length} đạt${dangCho ? `, ${dangCho} đang chờ` : ''}.`;
  const bang = document.createElement('table');
  bang.innerHTML = '<tr><th>Xe chỉ</th><th>GPS (đoạn đều nhất)</th><th>Lệch</th><th>Kết quả</th></tr>';
  for (const r of hang) {
    const tr = bang.insertRow();
    const cho = Date.now() - r.t <= 11000; // chưa đủ 10 s dữ liệu sau lúc chạm: chưa chấm, kẻo bảng nói khác dòng đề xuất
    tr.className = cho ? '' : r.ok ? 'dat' : 'loai';
    for (const x of [r.xeChi, r.gps ?? '—', r.lech == null ? '—' : dau(r.lech), cho ? 'đang chờ đủ dữ liệu (thêm ~10 s), mở lại bảng sau' : r.ok ? 'ĐẠT' : 'LOẠI: ' + r.lyDo]) tr.insertCell().textContent = x;
  }
  o.append(bang);
  dong(o, moXe
    ? `Đề xuất: đồng hồ xe ≈ ${moXe.loai === 'cong' ? `thật ${dau(moXe.b)} km/h` : `${moXe.a} × thật ${dau(moXe.b)}`} (${moXe.n} mốc đạt từ mọi chuyến, sai số mô hình ±${moXe.rmse} km/h). Dòng nhỏ “đồng hồ xe ≈” trên màn hình chính đã bật.`
    : 'Chưa đủ để đề xuất: cần ít nhất 2 mốc ĐẠT (giữ đều trên 15 km/h rồi chạm đúng số xe chỉ).');
  const tre = doTre(diem);
  dong(o, tre
    ? `Trễ khi đổi tốc độ: ${tre.giay} giây (số app so với GPS thô; lệch trung bình ${tre.lech} km/h trên ${tre.n} điểm đang tăng/giảm ga).`
    : 'Chưa đo được độ trễ: cần đoạn tăng/giảm ga rõ (bước 2: tăng 20 → 50 rồi giảm).');
  const ghi = document.createElement('p');
  ghi.className = 'ghiChu';
  ghi.textContent = 'Số lớn luôn là tốc độ thật (GPS); cảnh báo vượt giới hạn cũng theo tốc độ thật.';
  o.append(ghi);
  const hangNut = document.createElement('div');
  hangNut.className = 'hang';
  hangNut.append(nut('Quên các mốc cũ (đổi xe)', async () => { ghiLuu('hcTu', String(Date.now())); tinhMoXe(); await hienBangHC(chuyen, false); }));
  o.append(hangNut);
  if (cuon) o.scrollIntoView({ block: 'nearest' });
}

// ===== Tự gửi hộp đen về máy tính (giai đoạn thử) =====
const GIAN_CACH_GUI = 180000; // gửi lại chuyến đang chạy mỗi 3 phút nếu có điểm mới (ghi đè cùng tệp)
const luuGui = () => ghiLuu('guiCauHinh', JSON.stringify({ bat: gui.bat, url: gui.url, ma: gui.ma }));

async function dsChuyenGui() {
  const [cacLo, moc] = [await kho.tatCaLo(), await kho.tatCaMoc()];
  const m = new Map();
  for (const l of cacLo) m.set(l.chuyen, { chuyen: l.chuyen, soDiem: (m.get(l.chuyen)?.soDiem ?? 0) + l.diem.length, soMoc: 0 });
  for (const x of moc) { const c = m.get(x.chuyen) ?? m.set(x.chuyen, { chuyen: x.chuyen, soDiem: 0, soMoc: 0 }).get(x.chuyen); c.soMoc++; }
  return [...m.values()].sort((a, b) => a.chuyen - b.chuyen);
}
async function taoTepGui(chuyen) {
  const diem = hd.cacDiem(await kho.loCuaChuyen(chuyen)), moc = (await kho.tatCaMoc()).filter(m => m.chuyen === chuyen);
  return { ten: tenTep(chuyen), csv: hd.xuatCsv(diem, hd.khoangTrong(diem), moc), soDiem: diem.length, soMoc: moc.length };
}
const baoGui = (chu, gon) => { gui.gon = gui.bat ? gon : ''; baoLoi($('guiTrangThai'), chu, chu.startsWith('✓') ? null : 'gui'); ve(); };

async function guiNgay(ep = false) {
  if (!gui.bat || gui.dang) return;
  if (!URL_HOP_LE.test(gui.url) || !gui.ma) return baoGui('Chưa nhập đủ địa chỉ và mã gửi.', ' · ☁ chưa cấu hình');
  if (!ep && Date.now() - gui.lan < GIAN_CACH_GUI) return;
  if (navigator.onLine === false) return baoGui('Đang chờ có mạng để gửi.', ' · ☁ chờ mạng');
  gui.dang = true; gui.lan = Date.now();
  try {
    await xaGhi(); // gửi cả những điểm vừa ghi
    const r = await guiHangDoi({ dsChuyen: await dsChuyenGui(), daGui: c => gui.daGui[c], ghiDaGui: (c, v) => { gui.daGui[c] = v; ghiLuu('guiDaGui', JSON.stringify(gui.daGui)); },
      taoTep: taoTepGui, gui: taoGui(gui.url, gui.ma) });
    if (r.loi) baoGui(`✗ ${r.loi}. Còn ${r.con} chuyến chờ gửi, sẽ thử lại.`, ' · ☁ chờ gửi');
    else baoGui(`✓ Đã gửi hết lúc ${gio(Date.now())}.`, ' · ☁ ✓');
  } catch (e) { baoGui('✗ ' + (e?.message ?? e), ' · ☁ lỗi'); }
  gui.dang = false;
}
$('guiUrl').value = gui.url; $('guiMa').value = gui.ma; $('guiBat').checked = gui.bat;
document.addEventListener('change', e => { const id = e.target.id; if (id === 'guiUrl' || id === 'guiMa') { gui[id === 'guiUrl' ? 'url' : 'ma'] = e.target.value.trim(); luuGui(); } });
$('guiBat').addEventListener('change', () => { gui.bat = $('guiBat').checked; luuGui(); gui.gon = gui.bat ? ' · ☁ …' : ''; guiNgay(true); ve(); });
$('guiNgay').addEventListener('click', () => { gui.bat = $('guiBat').checked = true; luuGui(); guiNgay(true); });
setInterval(() => guiNgay(), 30000);
addEventListener('online', () => guiNgay(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') guiNgay(true); });
guiNgay(true); // mở app: gửi bù các chuyến cũ chưa gửi
