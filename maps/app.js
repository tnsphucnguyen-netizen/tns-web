import { taoBoTocDo } from './tocdo.js';

const $ = id => document.getElementById(id);
const tinhToc = taoBoTocDo();
const MAT_TIN_HIEU = 4000; // ms không có vị trí mới → không hiện số cũ
let kmh = null, lucNhan = 0, saiSo = null, loiGps = '', dangChay = false, amThanh = null, giuSang = null, tiengBip = 0;
let gioiHan = Number(docLuu('gioiHan')) || 50;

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
  $('bien').textContent = gioiHan;
  $('nguon').textContent = 'bạn chọn';
  const vuot = v !== null && v > gioiHan;
  document.body.classList.toggle('vuot', vuot);
  if (vuot && Date.now() - tiengBip >= 1900) { tiengBip = Date.now(); bip(); }
  for (const b of $('nutBien').children) b.classList.toggle('chon', Number(b.dataset.v) === gioiHan);
  if (dangChay) {
    $('trangThai').textContent = loiGps || (!moi ? 'Đang chờ GPS…' : `GPS ±${Math.round(saiSo)} m` + (giuSang ? ' · đang giữ sáng' : ' · CHƯA giữ sáng được'));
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
  ve();
});

$('nutBien').addEventListener('click', e => {
  const v = Number(e.target.dataset.v);
  if (v) { gioiHan = v; ghiLuu('gioiHan', v); ve(); }
});

document.addEventListener('pointerdown', () => amThanh?.resume());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && dangChay) { xinGiuSang(); amThanh?.resume(); }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
ve();
