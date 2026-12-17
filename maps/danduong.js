// Giao diện dẫn đường: chọn điểm → xem tuyến → dẫn từng bước. Lõi thuần ở diemden.js, tuyen.js, dan.js.
import { docToaDo, taoTimKiem, taoDiemLuu, taoLichSu, locDiemLuu, kmGiua, CACH_LAY_TOA_DO, chuTrongLink, timGanDung } from './diemden.js';
import { taoTinhTuyen, canhBaoTuyen, kiemCamTheoDuLieu, dinhDangKc, dinhDangTg, maHoaDuong, giaiMaDuong, duongChinh } from './tuyen.js';
import { muiTen } from './muiten.js';
import { taoDan, THAM_SO } from './dan.js';
import { baoLoi, xoaHoanTac } from './camnang.js';

export function taoDanDuong(P) {
  const { $, banDo, viTri, tags, gioiHanTai, ghiMoc, ve } = P;
  const tim = P.tim ?? taoTimKiem(), tinhTuyen = P.tinhTuyen ?? taoTinhTuyen();
  const luu = taoDiemLuu({ doc: P.docLuu, ghi: P.ghiLuu }), lichSu = taoLichSu({ doc: P.docLuu, ghi: P.ghiLuu });
  let xoaLuc = 0, suaTu = null; // đang chỉnh ghim: chọn xong thì bỏ điểm sai khỏi lịch sử
  const synth = window.speechSynthesis;
  let conGiay = null, hinhBuoc = null, che = 'nghi', den = null, tuyen = null, dan = null, lan = 0, phien = 0, lanTim = 0, tinhLai = false, canhCao = false, daToi = false, loiGiu = '', tuBam = null, cu = null, canhTuyen = '', dangHoi = false, choGps = false, lanDan = 0, cacTuyen = [], giuBaoDen = 0, tatTieng = P.docLuu('danTiengTat') === '1', hetGio = null;

  const hien = (id, bat) => { $(id).hidden = !bat; };
  const chu = (id, c) => { $(id).textContent = c; };
  function vuaTen(c = $('tenDuong').textContent) {
    const e = $('tenDuong');
    e.textContent = c; e.style.fontSize = '';
    for (let co = parseFloat(getComputedStyle(e).fontSize); co > 14 && e.scrollHeight > e.clientHeight + 2;) e.style.fontSize = `${co = Math.max(14, co - 1)}px`;
    // vẫn bị "…": hiện cả câu chỉ đường bên dưới (kể cả khi nằm ngang)
    $('huongRe').classList.toggle('dai', e.scrollHeight > e.clientHeight + 2);
  }
  window.addEventListener('resize', () => vuaTen());

  // ---- giọng đọc ----
  const giong = () => synth?.getVoices?.().find(v => /^vi\b/i.test(v.lang?.replace('_', '-')));
  // phu: câu cảnh báo (camera, vượt tốc) — xếp hàng, không bao giờ hủy câu chỉ đường đang chờ
  function noi(c, phu = false) {
    if (tatTieng || !synth) return;
    const v = giong();
    if (!v) return; // máy không có giọng Việt: chỉ hiện chữ
    const u = new SpeechSynthesisUtterance(c);
    u.lang = v.lang; u.rate = 1; // đặt ngôn ngữ, iOS tự chọn giọng Việt đã cài
    if (!phu && synth.speaking && synth.pending) synth.cancel(); // câu chỉ đường mới nhất quan trọng hơn câu cũ dồn hàng
    synth.speak(u);
  }
  const capNhatNutTieng = () => { $('tiengDan').textContent = tatTieng ? '🔇' : '🔊'; $('tiengDan').setAttribute('aria-label', tatTieng ? 'Bật tiếng chỉ đường' : 'Tắt tiếng chỉ đường'); };
  const datTieng = tat => { tatTieng = tat; P.ghiLuu('danTiengTat', tat ? '1' : '0'); if (tat) synth?.cancel(); capNhatNutTieng(); };
  $('tiengDan').addEventListener('click', () => datTieng(!tatTieng));
  capNhatNutTieng();

  // ---- trạng thái màn hình ----
  function datChe(c) {
    che = c;
    clearTimeout(tuBam);
    if (c !== 'xem') choGps = false;
    if (c !== 'chon') suaTu = null;
    hien('dSua', c === 'xem' && !!den?.ganDung);
    hien('dGui', c === 'dan' || c === 'giu');
    if (c !== 'xem') { banDo.vePhu([]); hien('cacTuyen', false); }
    hien('moGoogle', c === 'xem' && !!den); hien('nhacGoogle', c === 'xem' && !!den);
    document.body.classList.toggle('dan', c === 'dan');
    hien('huongRe', c === 'dan');
    hien('thanhDan', c !== 'nghi');
    hien('dBatDau', c === 'xem' || c === 'giu'); hien('dLuu', c === 'xem'); hien('dChon', c === 'chon'); hien('dTinhLai', false);
    $('dBatDau').textContent = c === 'giu' ? '▶ Tiếp tục dẫn đường' : '▶ Dẫn đường';
    $('dHuy').textContent = c === 'dan' ? '✕' : c === 'giu' ? '✕ Xóa tuyến' : 'Hủy';
    $('dHuy').setAttribute('aria-label', c === 'dan' ? 'Dừng dẫn đường' : $('dHuy').textContent);
    hien('tamBan', c === 'chon');
    banDo.cheDoDan(c === 'dan');
    banDo.tuongTac(c === 'chon', chonGhim);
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
  $('xemCa').addEventListener('click', () => { banDo.theoDoi(false); banDo.xemTuyen(); henBam(); });
  // đang dẫn đường mà để yên 10 giây sau khi xem chỗ khác thì tự bám lại xe
  function henBam() {
    clearTimeout(tuBam);
    if (che === 'dan' && !banDo.dangTheo()) tuBam = setTimeout(() => { if (che === 'dan') banDo.theoDoi(true); }, 10000);
  }
  banDo.ngheCham(dang => dang ? clearTimeout(tuBam) : henBam());

  // tuyến đang đi được nhớ trong máy: tắt app mở lại vẫn còn, tới khi Xóa tuyến hoặc tới nơi
  const nhoTuyen = () => P.ghiLuu('tuyenGiu', JSON.stringify({ den, tuyen: { ...tuyen, diem: maHoaDuong(tuyen.diem) } }));
  const quenTuyen = () => P.ghiLuu('tuyenGiu', '');
  const tenToaDo = (lat, lon) => `Điểm trên bản đồ (${lat.toFixed(5)}, ${lon.toFixed(5)})`;
  const thanh = (tom, canh = '') => { chu('tomTat', tom); chu('canhBao', canh); hien('canhBao', !!canh); };

  // chọn điểm trên bản đồ (nút hoặc giữ tay); đang chỉnh ghim thì bỏ điểm sai khỏi lịch sử
  function chonGhim(lat, lon) { if (suaTu) lichSu.xoa(suaTu); chonDich({ lat, lon, ten: tenToaDo(lat, lon) }); }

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
      x.addEventListener('click', () => { if (!confirm(`Xóa “${d.ten}” khỏi Điểm của tôi?`)) return; luu.xoa(d.ten); veDiemLuu(); });
      const g = document.createElement('span'); g.className = 'diemLuu'; g.append(b, x); o.append(g);
    }
  }
  const nutChu = (chuNut, lam, lop = '') => { const b = document.createElement('button'); b.textContent = chuNut; b.className = lop; b.addEventListener('click', lam); return b; };
  async function luuVaoDiem(lat, lon, goiY) {
    if (dangHoi) return;
    dangHoi = true;
    const truoc = che;
    // tên đường chỉ để điền sẵn: chờ tối đa 2 giây
    const san = await Promise.race([Promise.resolve(goiY), new Promise(r => setTimeout(r, 2000, ''))]);
    dangHoi = false;
    if (che !== truoc) return; // đã bấm Bắt đầu đi / Hủy trong lúc chờ: đừng bật hộp thoại giữa lúc chạy
    const ten = prompt('Tên điểm (Nhà, Công ty…):', (san ?? '').slice(0, 30))?.trim().slice(0, 30);
    if (!ten) return;
    if (luu.ds().some(d => d.ten === ten) && !confirm(`Đã có “${ten}”. Thay bằng vị trí mới?`)) return;
    if (!luu.luu(ten, lat, lon)) alert('Không lưu được: Điểm của tôi tối đa 100 điểm (xóa bớt rồi lưu lại), hoặc bộ nhớ máy đang đầy.');
    else for (const d of lichSu.ds()) if (d.ten === ten && kmGiua(d, { lat, lon }) >= 0.015) lichSu.xoa(d);
    veDiemLuu();
  }
  // cua: Điểm của tôi khớp chữ gõ · ds: kết quả tìm · diem: tọa độ vừa dán · google: chữ để tìm tiếp trên Google Maps
  function datLinkGoogle() {
    const q = $('oTim').value.trim();
    $('timGoogle').href = q.length >= 2 && !docToaDo(q) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : 'https://www.google.com/maps/@?api=1&map_action=map';
  }
  // lỗi nào mở mục cẩm nang nào (dòng "đang …" không phải lỗi)
  const mucLoi = c => /đang/i.test(c) ? null : /mã gửi|Apps Script|địa chỉ và mã/i.test(c) ? 'gui' : /tọa độ|link/i.test(c) ? 'google' : null;
  function veKetQua({ cua = [], ds = [], loi = '', diem = null } = {}) {
    const o = $('ketQuaTim'); sach(o); sach($('lichSu'));
    baoLoi($('loiTim'), loi, mucLoi(loi));
    const tu = viTri();
    for (const r of [...cua.map(d => ({ ...d, ten: '⭐ ' + d.ten, goc: d.ten, dc: 'Điểm của tôi' })), ...ds]) {
      const b = nutChu('', () => chonDich({ lat: r.lat, lon: r.lon, ten: r.ganDung ? `Gần đúng: ${r.ten}` : r.goc ?? r.ten, ganDung: r.ganDung, dc: r.dc }), 'kq');
      const a = document.createElement('b'); a.textContent = r.ten;
      const c = document.createElement('span'); c.textContent = [tu && dinhDangKc(kmGiua(tu, r) * 1000), r.dc].filter(Boolean).join(' · ');
      b.append(a, document.createElement('br'), c);
      o.append(b);
    }
    // chỉ khi bấm lưu mới hỏi tên đường (điền sẵn để sửa), khỏi gửi tọa độ đi khi không cần
    if (diem) o.append(nutChu('☆ Lưu vào Điểm của tôi', () => luuVaoDiem(diem.lat, diem.lon, tim.tenDuong?.(diem.lat, diem.lon))));
    datLinkGoogle();
  }
  const veDiem = d => veKetQua({ ds: [{ ten: `Tọa độ ${d.lat}, ${d.lon}`, dc: 'Đi tới điểm này', lat: d.lat, lon: d.lon }], diem: d });
  // chạm ô đang trống: các điểm đã đến gần đây
  function veLichSu() {
    veKetQua();
    const tu = viTri(), o = $('lichSu'), ds = lichSu.ds();
    if (ds.length) { const h = document.createElement('h3'); h.textContent = 'Đến gần đây'; o.append(h); }
    for (const d of ds) {
      const b = nutChu('', () => chonDich(d), 'kq');
      const a = document.createElement('b'); a.textContent = '🕘 ' + d.ten;
      const c = document.createElement('span'); c.textContent = [tu && dinhDangKc(kmGiua(tu, d) * 1000), d.dc].filter(Boolean).join(' · ');
      b.append(a, document.createElement('br'), c);
      const x = nutChu('✕', () => { if (Date.now() - xoaLuc < 600) return; xoaLuc = Date.now(); lichSu.xoa(d); veLichSu(); }); x.setAttribute('aria-label', `Xóa ${d.ten} khỏi lịch sử`);
      const g = document.createElement('div'); g.className = 'ls'; g.append(b, x); o.append(g);
    }
  }
  let hoanTim = null;
  function xuLyO(bamTim) {
    clearTimeout(hoanTim);
    const luotTim = ++lanTim, con = () => luotTim === lanTim; // đã gõ câu khác hoặc đóng khung thì bỏ kết quả cũ
    const q = $('oTim').value.trim();
    const td = docToaDo(q);
    if (td?.rutGon || td?.link) {
      veKetQua({ loi: 'Đang mở link…' });
      hoanTim = setTimeout(async () => {
        const r = await giaiLink(td, c => { if (con()) veKetQua({ loi: c }); });
        if (!con()) return;
        if (r.toa) return veDiem(r.toa);
        if (r.gan) return veKetQua({ ds: r.gan.map(x => ({ ...x, ganDung: true })), loi: 'Link không có tọa độ. Gần đúng – kiểm lại trên bản đồ:' });
        veKetQua({ loi: r.loi });
      }, 300);
      return;
    }
    if (td?.loi) return veKetQua({ loi: td.loi });
    if (td) return veDiem(td);
    const cua = locDiemLuu(luu.ds(), q); // Điểm của tôi trước, không cần mạng
    if (!q) return veLichSu();
    if (q.length < 2) return veKetQua({ cua });
    veKetQua({ cua, loi: 'Đang tìm…' });
    hoanTim = setTimeout(async () => {
      try {
        const r = await tim(q, viTri(), bamTim);
        if (!r || !con()) return;
        veKetQua({ cua, ds: r.ds, loi: r.ds.length || cua.length ? '' : 'Không tìm thấy.' });
      } catch { if (con()) veKetQua({ cua, loi: 'Không tìm được (mất mạng?). Bấm Tìm trên bàn phím để thử lại.' }); }
    }, bamTim ? 0 : 300);
  }
  // gắn ở document: ô tìm bị thay mới để xóa lịch sử gõ (lắc máy không hiện "Hoàn tác")
  document.addEventListener('input', e => { if (e.target.id === 'oTim') xuLyO(false); });
  document.addEventListener('click', e => { if (e.target.id === 'oTim' && !e.target.value.trim()) veLichSu(); });
  // nút Tìm trên bàn phím: tìm ngay và được hỏi thêm Nominatim
  document.addEventListener('keydown', e => { if (e.target.id === 'oTim' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); xuLyO(true); } });
  const moKhung = () => { lanTim++; hien('panelDich', true); veDiemLuu(); $('oTim').value = ''; veKetQua(); setTimeout(() => $('oTim').focus(), 50); };
  const dongKhung = () => { lanTim++; clearTimeout(hoanTim); hien('panelDich', false); xoaHoanTac(); };
  // đang giữ tuyến mà mở khung rồi đóng thì tuyến vẫn còn; chỉ chọn điểm mới mới thay
  $('danDuong').addEventListener('click', () => {
    if (che === 'dan') return;
    if (cu || (che === 'chon' && dan)) quayLaiTuyen(); else if (che !== 'giu') huy(false);
    moKhung();
  });
  $('dongDich').addEventListener('click', dongKhung);
  $('xoaLS').addEventListener('click', () => { if (!confirm('Xóa lịch sử tìm kiếm? (Điểm của tôi vẫn giữ)')) return; lichSu.xoaHet(); $('xoaLS').textContent = 'Đã xóa lịch sử'; });
  $('nutCaiDat').addEventListener('click', () => { $('xoaLS').textContent = 'Xóa lịch sử tìm kiếm'; });
  $('chonBanDo').addEventListener('click', () => {
    if (!banDo.coBanDo()) return chu('loiTim', 'Bản đồ chưa sẵn sàng (cần GPS và mạng). Thử lại sau vài giây.');
    dongKhung(); datChe('chon'); thanh('Kéo bản đồ đặt dấu + đúng chỗ.');
  });
  $('dChon').addEventListener('click', () => {
    const c = banDo.giua();
    if (c) chonGhim(c.lat, c.lon);
  });

  // link Google → {toa} | {gan: [...]} | {loi}; `day` = địa chỉ đầy đủ sau khi mở (để ghi chẩn đoán)
  async function giaiLink(td, baoCho) {
    const link = td.rutGon ?? td.link;
    let day = link, loi = '';
    baoCho('Đang mở link…');
    try { day = await P.moLink(link); } // Apps Script lo cả việc lấy tọa độ của địa điểm có tên
    catch (e) { loi = navigator.onLine === false ? 'Mất mạng nên chưa mở được link.' : e.message; }
    const r = docToaDo(day);
    if (r?.lat !== undefined) return { toa: r, day };
    const chuTim = chuTrongLink(day) || chuTrongLink(link);
    if (chuTim) {
      baoCho('Link không có tọa độ, đang tìm theo tên và địa chỉ…');
      const gan = await timGanDung(tim, chuTim, P.viTriGan?.() ?? viTri());
      if (gan.length) return { gan, day };
    }
    return { loi: td.rutGon && loi ? loi : CACH_LAY_TOA_DO, day };
  }

  // ---- tính tuyến, xem ----
  const canhGoc = () => [den?.ganDung ? 'Vị trí gần đúng – kiểm lại trên bản đồ.' : '', ...canhBaoTuyen(tuyen)].filter(Boolean).join(' ');
  async function chonDich(d) {
    if (!$('panelDich').hidden) dongKhung();
    if (dan) cu = { den, tuyen, dan }; // đang giữ tuyến: xem thử điểm khác, Hủy thì quay lại tuyến cũ
    den = d; lichSu.them(d);
    tuyen = dan = null; phien++; canhTuyen = '';
    cacTuyen = []; banDo.vePhu([]); hien('cacTuyen', false);
    const toi = ++lan;
    const tu = viTri();
    choGps = false;
    $('moGoogle').href = `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lon}&travelmode=two-wheeler`;
    datChe('xem');
    hien('dBatDau', false); hien('dLuu', false);
    banDo.veTuyen(null, d);
    // vừa từ app khác quay về thì GPS cũ: chờ vị trí mới rồi tự tính
    if (!tu) { choGps = true; return thanh(`${d.ten}: đang chờ GPS…`); }
    thanh(`Đang tính tuyến tới ${d.ten}…`);
    let cac;
    try {
      cac = tinhTuyen.nhieu ? await tinhTuyen.nhieu(tu, d) : [await tinhTuyen(tu, d)];
    } catch (e) {
      if (toi === lan && che === 'xem') thanh(navigator.onLine === false ? 'Mất mạng nên chưa tính được tuyến.' : String(e.message ?? e));
      return;
    }
    if (toi !== lan || che !== 'xem') return; // đã chọn điểm khác / hủy: bỏ tuyến về muộn, không đè lên tuyến hiện hành
    cacTuyen = [...cac].sort((a, b) => a.caoToc - b.caoToc); // tuyến dính cao tốc (cấm xe máy) xếp sau
    hien('dBatDau', true); hien('dLuu', true);
    chonTuyen(0);
    banDo.xemTuyen();
  }
  // đặt tuyến đang chọn (chỉ ở màn xem tuyến)
  function chonTuyen(i) {
    if (che !== 'xem' || !cacTuyen[i]) return;
    const t = tuyen = cacTuyen[i], toi = lan;
    const toiLuc = new Date(Date.now() + t.tg * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    canhTuyen = [canhGoc(), t.them].filter(Boolean).join(' ');
    thanh(`${den.ten} · tới khoảng ${toiLuc}`, canhTuyen);
    banDo.veTuyen(t.diem, den);
    banDo.vePhu(cacTuyen.map((x, k) => ({ diem: x.diem, i: k })).filter(x => x.i !== i), chonTuyen);
    veThe(); nutBanDo();
    // kiểm lần 2 bằng dữ liệu đường đã tải trên máy (chỉ cảnh báo, không chặn); mỗi tuyến kiểm 1 lần
    if (t.them !== undefined) return;
    t.them = '';
    kiemCamTheoDuLieu(t.diem, tags, gioiHanTai, 150, 500, () => toi === lan && che !== 'nghi').then(r => {
      if (toi !== lan || che === 'nghi') return;
      t.them = r.cam.length ? `Dữ liệu bản đồ báo ${r.cam.length} chỗ có thể cấm xe máy (${r.cam[0].lyDo}). Xem biển báo, đừng đi đoạn cấm.` : r.coDuLieu === 0 ? 'Chưa kiểm được đoạn cấm xe máy theo dữ liệu đường (ngoài vùng dữ liệu).' : '';
      if (!t.them || tuyen !== t) return;
      canhTuyen = [canhGoc(), t.them].filter(Boolean).join(' ');
      if (che === 'dan') canh('⚠ ' + t.them); else { chu('canhBao', canhTuyen); hien('canhBao', true); }
    }).catch(() => {});
  }
  // mỗi tuyến 1 thẻ: phút · km · qua đường dài nhất
  function veThe() {
    const o = $('cacTuyen'); sach(o);
    hien('cacTuyen', che === 'xem' && cacTuyen.length > 0);
    const duoc = cacTuyen.filter(t => !t.caoToc), chon = duoc.length ? duoc : cacTuyen; // "Nhanh nhất" chỉ tính tuyến xe máy đi được
    const nhanh = cacTuyen.indexOf(chon.reduce((a, b) => b.tg < a.tg ? b : a, chon[0]));
    cacTuyen.forEach((t, i) => {
      const b = nutChu('', () => chonTuyen(i), t === tuyen ? 'chon' : '');
      b.setAttribute('aria-pressed', String(t === tuyen));
      const dong = (chuDong, the = 'span') => { const x = document.createElement(the); x.textContent = chuDong; b.append(x); };
      dong(`${dinhDangTg(t.tg)} · ${dinhDangKc(t.dai)}`, 'b');
      const qua = duongChinh(t);
      if (qua) dong(`qua ${qua}`);
      if (i === nhanh && cacTuyen.length > 1) dong('Nhanh nhất', 'em');
      if (t.caoToc) dong('⚠ có cao tốc');
      o.append(b);
    });
  }
  $('dSua').addEventListener('click', () => {
    if (!banDo.coBanDo()) return thanh('Bản đồ chưa sẵn sàng.');
    const d = den;
    datChe('chon'); banDo.toi(d.lat, d.lon); suaTu = d;
    thanh('Kéo bản đồ đặt dấu + đúng chỗ.');
  });
  $('dLuu').addEventListener('click', () => {
    if (den) luuVaoDiem(den.lat, den.lon, /^(Tọa độ|Điểm trên bản đồ|Điểm từ Google Maps)/.test(den.ten) ? tim.tenDuong?.(den.lat, den.lon) : den.ten);
  });

  // ---- gửi "đang tới": người dùng tự chọn Zalo / tin nhắn trong bảng Chia sẻ ----
  $('dGui').addEventListener('click', () => {
    const v = viTri() ?? P.viTriGan?.();
    const chuGui = `Đang tới${conGiay == null ? '' : `, còn khoảng ${dinhDangTg(conGiay)}`}.${v ? ` Vị trí hiện tại: https://www.google.com/maps?q=${v.lat.toFixed(6)},${v.lon.toFixed(6)}` : ''}`;
    if (navigator.share) navigator.share({ text: chuGui }).catch(() => {});
    else prompt('Chép rồi gửi:', chuGui);
  });

  // ---- dẫn đường ----
  const ghi = (su, c = {}) => ghiMoc({ loai: 'dan_duong', su, den: den && { lat: den.lat, lon: den.lon, ten: den.ten }, ...c });
  function batDan(su) {
    xoaHoanTac();
    P.dongBaiTest?.(); // bản đồ phủ kín màn hình: không để khung bài test nằm dưới
    giuBaoDen = 0;
    canhCao = false; tinhLai = false; daToi = false; cu = null; phien++; clearTimeout(hetGio);
    datChe('dan');
    hien('khungBanDo', true);
    chu('cauDan', ''); chu('etaDan', '');
    chu('canhDan', ''); hien('canhDan', false);
    nhoTuyen();
    ghi(su, { tuyen: maHoaDuong(tuyen.diem), dai: tuyen.dai, tg: tuyen.tg });
    P.taiTruocTuyen?.(tuyen.diem);
    const v = viTri();
    if (v) capNhatViTri(v);
  }
  $('dBatDau').addEventListener('click', () => {
    if (!tuyen) return;
    if (che === 'giu') { dan.tiepTuc(); return batDan('tiep_tuc'); }
    dan = taoDan(tuyen); daToi = false; conGiay = null;
    batDan('bat_dau');
  });
  // Dừng dẫn ≠ xóa tuyến: tuyến vẫn vẽ, chỉ thôi đọc giọng và thôi tự tính lại
  function giuTuyen() {
    clearTimeout(hetGio); phien++; tinhLai = false; loiGiu = '';
    synth?.cancel();
    datChe('giu'); nutBanDo();
    thanh(`Tuyến tới ${den.ten}`, canhTuyen);
    const v = viTri();
    if (v) capNhatViTri(v);
  }
  function quayLaiTuyen() {
    if (cu) { ({ den, tuyen, dan } = cu); cu = null; canhTuyen = canhGoc(); }
    lan++;
    banDo.veTuyen(tuyen.diem, den);
    giuTuyen();
  }
  $('dHuy').addEventListener('click', () => {
    if (che === 'dan' && !daToi) { ghi('dung'); return giuTuyen(); }
    if ((che === 'xem' || che === 'chon') && (cu || dan)) return quayLaiTuyen(); // bỏ việc chọn điểm mới, tuyến đang giữ còn nguyên
    // 2: nút này nằm gần chỗ "Dừng dẫn đường" → hỏi lại, khỏi chạm đúp là mất tuyến
    if (che === 'giu' && !confirm(`Xóa tuyến tới ${den.ten}?`)) return;
    huy(true);
  });
  function huy(ghiHuy) {
    if ((che === 'dan' || che === 'giu') && ghiHuy && !daToi) ghi('huy');
    clearTimeout(hetGio); lan++; phien++; tinhLai = false;
    synth?.cancel();
    den = tuyen = dan = cu = null; canhTuyen = ''; cacTuyen = [];
    quenTuyen();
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
      conGiay = null; P.taiTruocTuyen?.(moi.diem);
      tuyen = moi; dan = taoDan(moi, THAM_SO, { khongNoiDau: true }); daToi = false; canhTuyen = canhGoc();
      banDo.veTuyen(moi.diem, den); nhoTuyen();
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
    thanh(r.toiNoi ? `Đã tới nơi: ${den.ten}` : `Còn ${dinhDangKc(r.conLai)} · tới lúc ${toiLuc}`, [tinhLai ? 'Đang tính lại…' : roi ? loiGiu || 'Đã rời tuyến.' : '', canhTuyen].filter(Boolean).join(' '));
    hien('dTinhLai', roi && !tinhLai);
    hien('dBatDau', !r.toiNoi);
  }

  function canh(c) { chu('canhDan', c); hien('canhDan', !!c); }
  async function tinhLaiTuyen(v, t, conCu) { // conCu: số giây còn lại theo tuyến cũ
    const p = phien;
    tinhLai = true; dan.datTinhLai(t);
    canh('Lệch tuyến, đang tính lại…');
    try {
      if (navigator.onLine === false) throw new Error('mất mạng');
      noi('Đang tìm đường mới');
      const moi = await tinhTuyen({ lat: v.lat, lon: v.lon, huong: v.huong }, den);
      if (che !== 'dan' || p !== phien) return; // phiên dẫn đường đã dừng/đổi trong lúc chờ
      conGiay = null; P.taiTruocTuyen?.(moi.diem);
      tuyen = moi; dan = taoDan(moi, THAM_SO, { khongNoiDau: true, lanTinhLai: t }); canhCao = false; canhTuyen = canhGoc();
      banDo.veTuyen(moi.diem, den); nhoTuyen();
      const them = Math.round((moi.tg - conCu) / 60);
      canh(them ? `Tuyến mới: ${them > 0 ? '+' : '−'}${Math.abs(them)} phút` : 'Tuyến mới: thời gian không đổi');
      giuBaoDen = Date.now() + 15000;
      noi('Đã tính lại tuyến.');
      ghi('tinh_lai', { tuyen: maHoaDuong(moi.diem), dai: moi.dai, tg: moi.tg });
    } catch (e) {
      if (che === 'dan' && p === phien) canh(`Không tính lại được (${e.message ?? e}). Giữ tuyến cũ, sẽ thử lại.`);
    }
    if (p === phien) tinhLai = false;
  }

  // v: {lat, lon, saiSo, t}
  function capNhatViTri(v) {
    if (choGps && che === 'xem') return chonDich(den);
    if ((che !== 'dan' && che !== 'giu') || !dan) return;
    const r = dan.capNhat(v);
    conGiay = r.conTg;
    if (r.nhac.some(n => n.khoa === 'toi')) { daToi = true; quenTuyen(); ghi('toi'); }
    if (che === 'giu') return veGiu(r); // không đọc giọng, không tự tính lại
    // chỉ là hình tĩnh của app + số lối ra; vẽ lại khi đổi bước
    if (hinhBuoc !== r.buoc) { hinhBuoc = r.buoc; $('mui').innerHTML = muiTen(r.buoc); }
    const loiRa = (r.buoc.loai === 26 || r.buoc.loai === 27) && r.buoc.vong ? `Lối ra thứ ${r.buoc.vong}` : '';
    const toi = { 4: 'Tới nơi', 5: 'Tới nơi, bên phải', 6: 'Tới nơi, bên trái' }[r.buoc.loai];
    chu('kc', r.toiNoi ? 'Đã tới nơi' : dinhDangKc(r.kc));
    vuaTen(r.toiNoi ? den.ten : toi ?? ([loiRa, r.buoc.ten].filter(Boolean).join(' · ') || r.buoc.chu));
    if (!r.toiNoi) chu('cauDan', r.buoc.chu);
    chu('etaDan', r.toiNoi ? 'Đã tới nơi' : `${dinhDangKc(r.conLai)} · ${dinhDangTg(r.conTg)} · tới ${new Date(Date.now() + r.conTg * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`);
    for (const n of r.nhac) {
      noi(n.chu);
      if (n.khoa === 'toi') { chu('cauDan', 'Bạn đã tới nơi.'); clearTimeout(hetGio); hetGio = setTimeout(() => huy(false), 20000); }
    }
    if (!canhCao && r.buoc.caoToc && r.kc <= 1000) { canhCao = true; noi('Phía trước tuyến đi vào cao tốc, xe máy bị cấm.'); canh('⚠ Tuyến có đoạn cao tốc: xe máy bị cấm.'); }
    if (r.canTinhLai && !tinhLai && !r.toiNoi) tinhLaiTuyen(v, v.t, r.conTg);
    else if (!r.lac && !tinhLai && !canhCao && Date.now() > giuBaoDen) canh('');
  }

  // mở lại app: tuyến đang giữ hiện lại ngay (chưa dẫn, chờ GPS)
  try {
    const n = JSON.parse(P.docLuu('tuyenGiu'));
    const diem = giaiMaDuong(n.tuyen.diem);
    if (diem.length > 1 && n.tuyen.buoc.length && n.den) {
      conGiay = null; den = n.den; tuyen = { ...n.tuyen, diem }; dan = taoDan(tuyen); canhTuyen = canhGoc();
      banDo.veTuyen(diem, den);
      datChe('giu'); nutBanDo();
      thanh(`Tuyến đang giữ: ${den.ten}`, canhTuyen);
      hien('dBatDau', false);
    }
  } catch { /* chưa có hoặc hỏng: bỏ qua */ }

  // ---- chọn điểm trên Google Maps rồi quay về dán (iOS: PWA không nhận "Chia sẻ", đọc clipboard phải có cú chạm) ----
  const HAN_CHO = 600000; // cờ cho_link sống 10 phút
  const CHUA_THAY = 'Chưa thấy link Google Maps.';
  let henCho = null;
  const lucCho = () => Number(P.docLuu('cho_link')) || 0;
  const conCho = () => Date.now() - lucCho() < HAN_CHO;
  const baoDan = (c, muc = null) => baoLoi($('loiDan'), c, muc);
  function dongCho() { clearTimeout(henCho); P.ghiLuu('cho_link', ''); hien('choDan', false); }
  function hienCho() {
    if (document.visibilityState === 'hidden' || !lucCho()) return;
    if (!conCho()) return dongCho();
    if ($('choDan').hidden) { baoDan(''); veUngVien([]); } // đang hiện thì giữ nguyên danh sách đang chọn
    hien('choDan', true);
    clearTimeout(henCho); henCho = setTimeout(dongCho, HAN_CHO - (Date.now() - lucCho()));
  }
  const nhanDiem = d => { dongCho(); dongKhung(); chonDich(d); };
  function veUngVien(ds) {
    const o = $('ungVien'); sach(o);
    for (const x of ds) {
      const tu = viTri();
      const b = nutChu('', () => nhanDiem({ lat: x.lat, lon: x.lon, ten: `Gần đúng: ${x.ten}`, ganDung: true }), 'kq');
      const a = document.createElement('b'); a.textContent = x.ten;
      const c = document.createElement('span'); c.textContent = [tu && dinhDangKc(kmGiua(tu, x) * 1000), x.dc].filter(Boolean).join(' · ');
      b.append(a, document.createElement('br'), c);
      o.append(b);
    }
  }
  // link ghi vào hộp đen để xem Google cho dạng nào; không phải link Google thì KHÔNG ghi nội dung (có thể là tin riêng)
  const maHoa = u => u.slice(0, 300).replace(/,/g, '%2C').replace(/;/g, '%3B').replace(/["\s]/g, '%20');
  $('timGoogle').addEventListener('click', () => {
    P.ghiLuu('cho_link', String(Date.now()));
    setTimeout(dongKhung, 0); // để trình duyệt mở link xong mới giấu khung
  });
  $('boDan').addEventListener('click', dongCho);
  $('danDiem').addEventListener('click', async () => {
    let c;
    try { c = await navigator.clipboard.readText(); } // phải gọi ngay trong cú chạm; iOS hiện bong bóng "Dán"
    catch { return baoDan('Chưa dán được. Chạm nút lần nữa rồi chọn “Dán” ở bong bóng hiện ra.'); }
    const link = String(c).match(/https?:\/\/\S*(?:google\.|goo\.gl)\S*/i)?.[0];
    const luot = ++lanDan;
    veUngVien([]);
    let kq = 'bo', day = '';
    try {
      const td = docToaDo(c);
      if (!td) { kq = 'khong phai link'; return baoDan(CHUA_THAY, 'google'); }
      let toa = td.lat !== undefined ? td : null, gan = null, loi = td.loi;
      if (!toa && (td.rutGon || td.link)) ({ toa = null, gan = null, loi, day } = await giaiLink(td, c => baoDan(c)));
      if (luot !== lanDan) return;
      if (!conCho()) return dongCho(); // đã Bỏ hoặc hết hạn trong lúc chờ mở link
      // chỉ dùng tọa độ cho chuyến này, không lấy/lưu tên địa điểm của Google
      if (toa) { kq = 'toa do'; return nhanDiem({ lat: toa.lat, lon: toa.lon, ten: `Điểm từ Google Maps (${toa.lat.toFixed(5)}, ${toa.lon.toFixed(5)})` }); }
      if (gan) { kq = `gan dung ${gan.length}`; baoDan('Chọn chỗ đúng (gần đúng).', 'google'); return veUngVien(gan); }
      kq = 'khong co toa do'; const c2 = loi ?? CACH_LAY_TOA_DO; baoDan(c2, mucLoi(c2) ?? 'google');
    } finally {
      ghiMoc({ loai: 'chan_doan', chu: `dan link=${link ? maHoa(link) : 'khong phai link Google'}${day && day !== link ? ` mo=${maHoa(day)}` : ''} kq=${kq}` });
    }
  });
  document.addEventListener('visibilitychange', hienCho);
  window.addEventListener('pageshow', hienCho);
  window.addEventListener('focus', hienCho);
  hienCho(); // iOS có thể đã tắt app trong lúc ở Google Maps

  return { capNhatViTri, dangDan: () => che === 'dan', che: () => che, noi, datTieng, tiengTat: () => tatTieng };
}
