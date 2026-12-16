// Giao diện dẫn đường: chọn điểm → xem tuyến → dẫn từng bước. Lõi thuần ở diemden.js, tuyen.js, dan.js.
import { docToaDo, taoTimKiem, taoDiemLuu } from './diemden.js';
import { taoTinhTuyen, canhBaoTuyen, kiemCamTheoDuLieu, dinhDangKc, dinhDangTg, muiTen, maHoaDuong } from './tuyen.js';
import { taoDan, THAM_SO } from './dan.js';

export function taoDanDuong(P) {
  const { $, banDo, viTri, tags, gioiHanTai, ghiMoc, ve } = P;
  const tim = P.tim ?? taoTimKiem(), tinhTuyen = P.tinhTuyen ?? taoTinhTuyen();
  const luu = taoDiemLuu({ doc: P.docLuu, ghi: P.ghiLuu });
  const synth = window.speechSynthesis;
  let che = 'nghi', den = null, tuyen = null, dan = null, lan = 0, phien = 0, lanTim = 0, tinhLai = false, canhCao = false, daToi = false, loiGiu = '', tatTieng = P.docLuu('danTiengTat') === '1', hetGio = null;

  const hien = (id, bat) => { $(id).hidden = !bat; };
  const chu = (id, c) => { $(id).textContent = c; };

  // ---- giọng đọc ----
  const giong = () => synth?.getVoices?.().find(v => /^vi\b/i.test(v.lang?.replace('_', '-')));
  function noi(c) {
    if (tatTieng || !synth) return;
    const v = giong();
    if (!v) return; // máy không có giọng Việt: chỉ hiện chữ
    const u = new SpeechSynthesisUtterance(c);
    u.lang = v.lang; u.rate = 1; // đặt ngôn ngữ, iOS tự chọn giọng Việt đã cài
    if (synth.speaking && synth.pending) synth.cancel(); // hàng đợi dồn thì bỏ câu cũ
    synth.speak(u);
  }
  const capNhatNutTieng = () => { $('tiengDan').textContent = tatTieng ? '🔇' : '🔊'; $('tiengDan').setAttribute('aria-label', tatTieng ? 'Bật tiếng chỉ đường' : 'Tắt tiếng chỉ đường'); };
  $('tiengDan').addEventListener('click', () => { tatTieng = !tatTieng; P.ghiLuu('danTiengTat', tatTieng ? '1' : '0'); if (tatTieng) synth?.cancel(); capNhatNutTieng(); });
  capNhatNutTieng();

  // ---- trạng thái màn hình ----
  function datChe(c) {
    che = c;
    document.body.classList.toggle('dan', c === 'dan');
    hien('huongRe', c === 'dan');
    hien('thanhDan', c !== 'nghi');
    hien('dBatDau', c === 'xem' || c === 'giu'); hien('dLuu', c === 'xem'); hien('dChon', c === 'chon'); hien('dTinhLai', false);
    $('dBatDau').textContent = c === 'giu' ? '▶ Tiếp tục dẫn' : '▶ Bắt đầu đi';
    $('dHuy').textContent = c === 'dan' ? 'Dừng dẫn đường' : c === 'giu' ? '✕ Xóa tuyến' : 'Hủy';
    hien('tamBan', c === 'chon');
    banDo.cheDoDan(c === 'dan');
    banDo.tuongTac(c === 'chon', (lat, lon) => chonDich({ lat, lon, ten: tenToaDo(lat, lon) }));
    banDo.theoDoi(c === 'nghi' || c === 'dan' || c === 'giu');
    ve();
  }
  // nút trên bản đồ: "Về vị trí" khi đang xem tự do; "Xem cả tuyến" khi có tuyến
  function nutBanDo() {
    hien('veViTri', !banDo.dangTheo() && che !== 'chon');
    hien('xemCa', !!tuyen && che !== 'nghi' && che !== 'chon');
  }
  banDo.nghe(nutBanDo);
  $('veViTri').addEventListener('click', () => banDo.theoDoi(true));
  $('xemCa').addEventListener('click', () => { banDo.theoDoi(false); banDo.xemTuyen(); });
  const tenToaDo = (lat, lon) => `Điểm trên bản đồ (${lat.toFixed(5)}, ${lon.toFixed(5)})`;
  const thanh = (tom, canh = '') => { chu('tomTat', tom); chu('canhBao', canh); hien('canhBao', !!canh); };

  // ---- khung chọn điểm ----
  const sach = n => { while (n.firstChild) n.firstChild.remove(); };
  function veDiemLuu() {
    const o = $('diemLuu'); sach(o);
    const ds = luu.ds();
    hien('khungDiemLuu', ds.length > 0);
    for (const d of ds) {
      const b = document.createElement('button'); b.textContent = '⭐ ' + d.ten;
      b.addEventListener('click', () => chonDich(d));
      const x = document.createElement('button'); x.textContent = '✕'; x.setAttribute('aria-label', `Xóa ${d.ten}`);
      x.addEventListener('click', () => { luu.xoa(d.ten); veDiemLuu(); });
      const g = document.createElement('span'); g.className = 'diemLuu'; g.append(b, x); o.append(g);
    }
  }
  function veKetQua(ds, loi = '') {
    const o = $('ketQuaTim'); sach(o);
    chu('loiTim', loi);
    for (const r of ds) {
      const b = document.createElement('button'); b.className = 'kq';
      const a = document.createElement('b'); a.textContent = r.ten;
      const c = document.createElement('span'); c.textContent = r.dc ?? '';
      b.append(a, document.createElement('br'), c);
      b.addEventListener('click', () => chonDich({ lat: r.lat, lon: r.lon, ten: r.ten }));
      o.append(b);
    }
  }
  let hoanTim = null;
  $('oTim').addEventListener('input', () => {
    clearTimeout(hoanTim);
    const luotTim = ++lanTim;
    const q = $('oTim').value.trim();
    const td = docToaDo(q);
    if (td?.loi) return veKetQua([], td.loi);
    if (td) return veKetQua([{ ten: `Tọa độ ${td.lat}, ${td.lon}`, dc: 'Đi tới điểm này', lat: td.lat, lon: td.lon }]);
    if (q.length < 2) return veKetQua([]);
    chu('loiTim', 'Đang tìm…');
    hoanTim = setTimeout(async () => {
      try {
        const r = await tim(q, viTri());
        if (!r || luotTim !== lanTim) return; // đã có câu gõ mới hơn (hoặc đã đóng khung)
        veKetQua(r.ds, r.ds.length ? '' : 'Không tìm thấy. Thử gõ thêm tên đường hoặc quận.');
      } catch { if (luotTim === lanTim) veKetQua([], 'Không tìm được (mất mạng hoặc dịch vụ tìm kiếm bận). Bạn vẫn có thể chọn điểm hay đi, dán tọa độ hoặc chọn trên bản đồ.'); }
    }, 300);
  });
  const moKhung = () => { lanTim++; hien('panelDich', true); veDiemLuu(); veKetQua([]); $('oTim').value = ''; setTimeout(() => $('oTim').focus(), 50); };
  const dongKhung = () => { lanTim++; hien('panelDich', false); };
  // đang giữ tuyến mà mở khung rồi đóng thì tuyến vẫn còn; chỉ chọn điểm mới mới thay
  $('danDuong').addEventListener('click', () => { if (che === 'dan') return; if (che !== 'giu') huy(false); moKhung(); });
  $('dongDich').addEventListener('click', dongKhung);
  $('chonBanDo').addEventListener('click', () => {
    if (!banDo.coBanDo()) return chu('loiTim', 'Bản đồ chưa sẵn sàng (cần GPS và mạng). Thử lại sau vài giây.');
    dongKhung(); datChe('chon'); thanh('Kéo bản đồ để đặt dấu + vào điểm cần đến, hoặc giữ tay lên điểm đó.');
  });
  $('dChon').addEventListener('click', () => {
    const c = banDo.giua();
    if (c) chonDich({ ...c, ten: tenToaDo(c.lat, c.lon) });
  });

  // ---- tính tuyến, xem ----
  async function chonDich(d) {
    dongKhung();
    den = d;
    tuyen = dan = null; phien++;
    const toi = ++lan;
    const tu = viTri();
    datChe('xem');
    hien('dBatDau', false); hien('dLuu', false);
    banDo.veTuyen(null, d);
    if (!tu) return thanh('Chưa có vị trí GPS để tính tuyến. Chờ vài giây rồi thử lại.');
    thanh(`Đang tính tuyến tới ${d.ten}…`);
    let moi;
    try {
      moi = await tinhTuyen(tu, d);
    } catch (e) {
      if (toi === lan && che === 'xem') thanh(navigator.onLine === false ? 'Mất mạng nên chưa tính được tuyến.' : String(e.message ?? e));
      return;
    }
    if (toi !== lan || che !== 'xem') return; // đã chọn điểm khác / hủy: bỏ tuyến về muộn, không đè lên tuyến hiện hành
    tuyen = moi;
    const toiLuc = new Date(Date.now() + tuyen.tg * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    thanh(`${d.ten}: ${dinhDangKc(tuyen.dai)} · ${dinhDangTg(tuyen.tg)} · tới khoảng ${toiLuc}`, canhBaoTuyen(tuyen).join(' '));
    hien('dBatDau', true); hien('dLuu', true);
    banDo.veTuyen(tuyen.diem, d); banDo.xemTuyen(); nutBanDo();
    // kiểm lần 2 bằng dữ liệu đường đã tải trên máy (chỉ cảnh báo, không chặn)
    kiemCamTheoDuLieu(tuyen.diem, tags, gioiHanTai, 150, 500, () => toi === lan && che !== 'nghi').then(r => {
      if (toi !== lan || che === 'nghi') return;
      const them = r.cam.length ? `Dữ liệu bản đồ báo ${r.cam.length} chỗ có thể cấm xe máy (${r.cam[0].lyDo}). Xem biển báo, đừng đi đoạn cấm.` : r.coDuLieu === 0 ? 'Chưa kiểm được đoạn cấm xe máy theo dữ liệu đường (ngoài vùng dữ liệu).' : '';
      if (them) { const dayDu = [canhBaoTuyen(tuyen).join(' '), them].filter(Boolean).join(' '); if (che === 'dan') canh('⚠ ' + them); else { chu('canhBao', dayDu); hien('canhBao', true); } }
    }).catch(() => {});
  }
  $('dLuu').addEventListener('click', () => {
    const ten = prompt('Lưu điểm này với tên (Nhà, Công ty…):', (den?.ten ?? '').slice(0, 30));
    if (ten && den) luu.luu(ten, den.lat, den.lon);
  });

  // ---- dẫn đường ----
  const ghi = (su, c = {}) => ghiMoc({ loai: 'dan_duong', su, den: den && { lat: den.lat, lon: den.lon, ten: den.ten }, ...c });
  function batDan(su) {
    canhCao = false; tinhLai = false; phien++; clearTimeout(hetGio);
    datChe('dan');
    hien('khungBanDo', true);
    chu('cauDan', 'Giữ màn hình sáng, cắm sạc. Tuân thủ biển báo, đừng nhìn máy lâu.');
    chu('canhDan', ''); hien('canhDan', false);
    ghi(su, su === 'bat_dau' ? { tuyen: maHoaDuong(tuyen.diem), dai: tuyen.dai, tg: tuyen.tg } : {});
    const v = viTri();
    if (v) capNhatViTri(v);
  }
  $('dBatDau').addEventListener('click', () => {
    if (!tuyen) return;
    if (che === 'giu') { dan.tiepTuc(); return batDan('tiep_tuc'); }
    dan = taoDan(tuyen); daToi = false;
    batDan('bat_dau');
  });
  // Dừng dẫn ≠ xóa tuyến: tuyến vẫn vẽ, chỉ thôi đọc giọng và thôi tự tính lại
  function giuTuyen() {
    clearTimeout(hetGio); phien++; tinhLai = false; loiGiu = '';
    synth?.cancel();
    datChe('giu'); nutBanDo();
    chu('tomTat', `Tuyến tới ${den.ten}`); hien('canhBao', false);
    const v = viTri();
    if (v) capNhatViTri(v);
  }
  $('dHuy').addEventListener('click', () => {
    if (che === 'dan' && !daToi) { ghi('dung'); return giuTuyen(); }
    if (che === 'chon' && dan) return giuTuyen(); // bỏ việc chọn điểm mới, tuyến đang giữ còn nguyên
    huy(true);
  });
  function huy(ghiHuy) {
    if ((che === 'dan' || che === 'giu') && ghiHuy && !daToi) ghi('huy');
    clearTimeout(hetGio); lan++; phien++; tinhLai = false;
    synth?.cancel();
    den = tuyen = dan = null;
    banDo.veTuyen(null, null);
    datChe('nghi'); nutBanDo();
  }
  $('dTinhLai').addEventListener('click', async () => {
    const v = viTri();
    if (!v || che !== 'giu' || tinhLai) return;
    const p = ++phien;
    tinhLai = true; loiGiu = ''; hien('dTinhLai', false); chu('canhBao', 'Đang tính lại…'); hien('canhBao', true);
    try {
      const moi = await tinhTuyen({ lat: v.lat, lon: v.lon, huong: v.huong }, den);
      if (p !== phien || che !== 'giu') return;
      tuyen = moi; dan = taoDan(moi, THAM_SO, { khongNoiDau: true });
      banDo.veTuyen(moi.diem, den);
      ghi('tinh_lai', { tuyen: maHoaDuong(moi.diem), dai: moi.dai, tg: moi.tg });
    } catch (e) {
      if (p !== phien || che !== 'giu') return;
      loiGiu = `Không tính lại được (${navigator.onLine === false ? 'mất mạng' : e.message ?? e}).`;
    }
    tinhLai = false;
    const nay = viTri();
    if (nay) capNhatViTri(nay);
  });
  // trạng thái giữ tuyến: 1 dòng còn bao xa / tới lúc nào; rời tuyến chỉ báo chữ + nút Tính lại
  function veGiu(r) {
    const roi = r.lac && !r.toiNoi;
    if (!roi) loiGiu = '';
    const toiLuc = new Date(Date.now() + r.conTg * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    thanh(r.toiNoi ? `Đã tới nơi: ${den.ten}` : `Còn ${dinhDangKc(r.conLai)} · tới lúc ${toiLuc}`, tinhLai ? 'Đang tính lại…' : roi ? loiGiu || 'Đã rời tuyến.' : '');
    hien('dTinhLai', roi && !tinhLai);
    hien('dBatDau', !r.toiNoi);
  }

  function canh(c) { chu('canhDan', c); hien('canhDan', !!c); }
  async function tinhLaiTuyen(v, t) {
    const p = phien;
    tinhLai = true; dan.datTinhLai(t);
    canh('Lệch tuyến, đang tính lại…');
    try {
      if (navigator.onLine === false) throw new Error('mất mạng');
      const moi = await tinhTuyen({ lat: v.lat, lon: v.lon, huong: v.huong }, den);
      if (che !== 'dan' || p !== phien) return; // phiên dẫn đường đã dừng/đổi trong lúc chờ
      tuyen = moi; dan = taoDan(moi, THAM_SO, { khongNoiDau: true, lanTinhLai: t });
      banDo.veTuyen(moi.diem, den);
      canh(''); noi('Đã tính lại tuyến.');
      ghi('tinh_lai', { tuyen: maHoaDuong(moi.diem), dai: moi.dai, tg: moi.tg });
    } catch (e) {
      if (che === 'dan' && p === phien) canh(`Không tính lại được (${e.message ?? e}). Giữ tuyến cũ, sẽ thử lại.`);
    }
    if (p === phien) tinhLai = false;
  }

  // v: {lat, lon, saiSo, t}
  function capNhatViTri(v) {
    if ((che !== 'dan' && che !== 'giu') || !dan) return;
    const r = dan.capNhat(v);
    if (r.nhac.some(n => n.khoa === 'toi')) { daToi = true; ghi('toi'); }
    if (che === 'giu') return veGiu(r); // không đọc giọng, không tự tính lại
    const m = muiTen(r.buoc);
    chu('mui', m.ky + m.chu); $('mui').style.transform = `rotate(${m.goc}deg)`;
    chu('kc', r.toiNoi ? 'Đã tới nơi' : dinhDangKc(r.kc));
    chu('tenDuong', r.toiNoi ? den.ten : (r.buoc.ten || r.buoc.chu));
    if (!r.toiNoi) chu('cauDan', `${r.buoc.chu} · còn ${dinhDangKc(r.conLai)} · ${dinhDangTg(r.conTg)}`);
    for (const n of r.nhac) {
      noi(n.chu);
      if (n.khoa === 'toi') { chu('cauDan', 'Bạn đã tới nơi.'); clearTimeout(hetGio); hetGio = setTimeout(() => huy(false), 20000); }
    }
    if (!canhCao && r.buoc.caoToc && r.kc <= 1000) { canhCao = true; noi('Phía trước tuyến đi vào cao tốc, xe máy bị cấm.'); canh('⚠ Tuyến có đoạn cao tốc: xe máy bị cấm.'); }
    if (r.canTinhLai && !tinhLai && !r.toiNoi) tinhLaiTuyen(v, v.t);
    else if (!r.lac && !tinhLai && !canhCao) canh('');
  }

  return { capNhatViTri, dangDan: () => che === 'dan', che: () => che };
}
