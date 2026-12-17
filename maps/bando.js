// Bản đồ phụ: MapLibre + OpenFreeMap (không cần key). Hỏng hay mất mạng thì chỉ mất bản đồ, đồng hồ và hộp đen vẫn chạy.
// Thư viện ở src/vendor (npm run vendor), không nạp từ CDN.
const THU_VIEN = './vendor/';

const nap = the => new Promise((xong, loi) => { the.onload = xong; the.onerror = () => { the.remove(); loi(new Error('thư viện')); }; document.head.append(the); });

export async function napThuVien() {
  const viec = [];
  if (!document.querySelector('link[href$="maplibre-gl.css"]')) viec.push(nap(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: THU_VIEN + 'maplibre-gl.css' })));
  if (!window.maplibregl) viec.push(nap(Object.assign(document.createElement('script'), { src: THU_VIEN + 'maplibre-gl.js' })));
  await Promise.all(viec);
}

export function taoBanDo(khung, o) {
  let map = null, dangNap = false, viTri = null, huong = 0, lanThu = -Infinity;
  let tuyen = null, den = null, theo = true, dan = false, bamGiu = null, baoTheo = () => {}, baoCham = () => {};
  let phu = [], chonPhu = () => {}; // tuyến gợi ý [{diem, i}] và hàm gọi khi chạm vào
  let lucCam = 0, lucVe = 0, matGL = false; // để chẩn đoán "bản đồ đứng im" // tuyến [[lat,lon]…], điểm đến, bám xe, đang dẫn đường, bộ giữ-để-chọn
  const toi = matchMedia('(prefers-color-scheme: dark)');
  const kieu = () => `https://tiles.openfreemap.org/styles/${toi.matches ? 'fiord' : 'liberty'}`;
  toi.addEventListener('change', () => map?.setStyle(kieu()));
  const bao = chu => { khung.querySelector('.cho').textContent = chu; };
  const hong = () => {
    map?.remove(); map = null;
    o.replaceChildren(); // dựng hỏng giữa chừng (không có WebGL) vẫn để lại canvas
    khung.classList.remove('co-ban-do');
    bao('Không hiện được bản đồ. Đồng hồ và hộp đen vẫn chạy.');
  };

  const duLieuTuyen = () => ({ type: 'FeatureCollection', features: tuyen ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: tuyen.map(([a, b]) => [b, a]) } }] : [] });
  const duLieuDen = () => ({ type: 'FeatureCollection', features: den ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [den.lon, den.lat] } }] : [] });
  // đang bám xe thì xe là mũi tên giữa khung; xem tự do thì vẽ chấm đúng chỗ xe trên bản đồ
  const duLieuXe = () => ({ type: 'FeatureCollection', features: !theo && viTri ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: viTri } }] : [] });
  const veXe = () => map?.getSource('xe')?.setData(duLieuXe());
  const duLieuPhu = () => ({ type: 'FeatureCollection', features: phu.map(p => ({ type: 'Feature', properties: { i: p.i }, geometry: { type: 'LineString', coordinates: p.diem.map(([a, b]) => [b, a]) } })) });
  // lớp tuyến + điểm đến: dựng lại sau mỗi lần đổi kiểu nền (sáng/tối)
  function themLop(m) {
    if (m.getSource('tuyen')) return;
    // tuyến gợi ý (xám nhạt) nằm dưới tuyến đang chọn; lớp 'phu-cham' trong suốt, rộng để chạm trúng khi đeo găng
    m.addSource('phu', { type: 'geojson', data: duLieuPhu() });
    m.addLayer({ id: 'phu-day', type: 'line', source: 'phu', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#b9c0cc', 'line-width': 7 } });
    m.addLayer({ id: 'phu-cham', type: 'line', source: 'phu', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 30 } });
    m.addSource('tuyen', { type: 'geojson', data: duLieuTuyen() });
    m.addLayer({ id: 'tuyen-vien', type: 'line', source: 'tuyen', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 12 } });
    m.addLayer({ id: 'tuyen-day', type: 'line', source: 'tuyen', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0a84ff', 'line-width': 7 } });
    m.addSource('xe', { type: 'geojson', data: duLieuXe() });
    m.addLayer({ id: 'xe-cham', type: 'circle', source: 'xe', paint: { 'circle-radius': 9, 'circle-color': '#0a84ff', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
    m.addSource('den', { type: 'geojson', data: duLieuDen() });
    m.addLayer({ id: 'den-cham', type: 'circle', source: 'den', paint: { 'circle-radius': 11, 'circle-color': '#d60000', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
  }
  const capNhatLop = () => { map?.getSource('phu')?.setData(duLieuPhu()); map?.getSource('tuyen')?.setData(duLieuTuyen()); map?.getSource('den')?.setData(duLieuDen()); };

  async function khoiTao() {
    dangNap = true;
    bao('Đang tải bản đồ…');
    try {
      await napThuVien();
      // interactive để chọn điểm được; ngoài lúc chọn, CSS chặn chạm vào bản đồ (#khungBanDo.chon)
      const m = map = new window.maplibregl.Map({ container: o, style: kieu(), center: viTri, zoom: dan ? 17 : 16, bearing: huong, pitch: dan ? 50 : 0,
        interactive: true, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: false } });
      m.touchZoomRotate.disableRotation();
      // người dùng tự kéo / chụm → thôi bám xe (lệnh camera của app không có originalEvent)
      const buong = e => { if (e.originalEvent && theo) capNhat.theoDoi(false); };
      m.on('dragstart', buong); m.on('zoomstart', buong);
      m.on('click', 'phu-cham', e => {
        if (m.queryRenderedFeatures(e.point, { layers: ['tuyen-vien'] }).length) return; // đang chạm đúng tuyến đã chọn
        chonPhu(e.features[0].properties.i);
      });
      m.on('render', () => { lucVe = Date.now(); });
      m.on('webglcontextlost', () => { matGL = true; }); m.on('webglcontextrestored', () => { matGL = false; });
      // đang chạm / đã thả tay: để biết khi nào người dùng "để yên"
      for (const ev of ['touchstart', 'mousedown']) m.on(ev, () => baoCham(true));
      for (const ev of ['touchend', 'touchcancel', 'mouseup', 'dragend', 'zoomend']) m.on(ev, e => { if (e.originalEvent) baoCham(false); });
      let coKieu = false, coO = false;
      m.on('style.load', () => {
        coKieu = true;
        try { themLop(m); } catch (e) { console.error(e); }
        // nhãn theo tên tiếng Việt, không dùng tên tiếng Anh
        for (const l of m.getStyle().layers) {
          if (l.type === 'symbol' && JSON.stringify(l.layout?.['text-field'] ?? '').includes('name')) m.setLayoutProperty(l.id, 'text-field', ['get', 'name']);
        }
      });
      // chỉ coi là có bản đồ khi đã về được ít nhất 1 ô
      m.on('sourcedata', e => { if (e.tile && e.sourceId === 'openmaptiles') { coO = true; khung.classList.add('co-ban-do'); } });
      // hỏng trước khi có ô đầu tiên → bỏ, lát nữa dựng lại; lỗi lẻ sau đó thì kệ
      m.on('error', e => { if (map === m && !coO && (!coKieu || e.sourceId === 'openmaptiles')) hong(); });
    } catch {
      hong(); // lần có vị trí sau thử tiếp
    }
    dangNap = false;
  }

  // dẫn đường: xe nằm thấp (dọc) và lệch phải khi ngang (ô hướng rẽ ở bên trái) — khớp CSS .mui 67,5% / 65%
  const rongPhu = () => dan ? { top: Math.round(o.clientHeight * 0.35), bottom: 0, left: o.clientWidth > o.clientHeight ? Math.round(o.clientWidth * 0.3) : 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: 0 };
  function bamXe() {
    lucCam = Date.now();
    map.jumpTo({ center: viTri, bearing: huong, zoom: dan ? 17 : 16, pitch: dan ? 50 : 0, padding: rongPhu() });
  }

  function capNhat(lat, lon, h, kmh) {
    viTri = [lon, lat];
    // đứng yên thì hướng GPS nhảy lung tung → giữ hướng cũ
    if (Number.isFinite(h) && h >= 0 && kmh >= 8) huong = h;
    if (map) { if (theo) bamXe(); else veXe(); }
    else if (!dangNap && Date.now() - lanThu > 15000) { lanThu = Date.now(); khoiTao(); }
  }
  // vẽ tuyến (null = xóa) và điểm đến {lat, lon}
  capNhat.veTuyen = (diem, d = null) => { tuyen = diem; den = d; capNhatLop(); };
  capNhat.theoDoi = bat => {
    theo = bat;
    khung.classList.toggle('tu-do', !bat);
    if (bat && map && viTri) bamXe();
    veXe(); baoTheo();
  };
  capNhat.dangTheo = () => theo;
  capNhat.trangThai = () => ({ co: !!map, theo, lucCam, lucVe, matGL, cao: khung.clientHeight });
  capNhat.nghe = f => { baoTheo = f; };
  capNhat.ngheCham = f => { baoCham = f; };
  // chế độ dẫn đường: nghiêng, zoom gần, xe nằm thấp trong khung
  capNhat.cheDoDan = bat => { dan = bat; if (map && theo && viTri) bamXe(); };
  capNhat.xemTuyen = () => {
    if (!map || !tuyen?.length) return;
    map.resize(); // khung vừa đổi cỡ (thẻ tuyến hiện ra): tính theo cỡ mới, không thì tuyến bị cắt
    const b = new window.maplibregl.LngLatBounds();
    for (const [a, c] of tuyen) b.extend([c, a]);
    for (const p of phu) for (const [a, c] of p.diem) b.extend([c, a]);
    if (viTri) b.extend(viTri);
    map.easeTo({ pitch: 0, bearing: 0, padding: { top: 30, bottom: 30, left: 30, right: 30 }, duration: 0 });
    map.fitBounds(b, { padding: { top: 40, bottom: 60, left: 40, right: 40 }, duration: 0, maxZoom: 17 }); // đáy chừa dải ghi công
  };
  capNhat.toi = (lat, lon) => map?.jumpTo({ center: [lon, lat], zoom: 17, pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
  capNhat.vePhu = (ds, khiCham) => { phu = ds; if (khiCham) chonPhu = khiCham; capNhatLop(); };
  capNhat.giua = () => { const c = map?.getCenter(); return c ? { lat: c.lat, lon: c.lng } : null; };
  // bật cho kéo/phóng bản đồ để chọn điểm; giữ tay ~0,6 giây trên bản đồ cũng chọn điểm đó (onGiu(lat, lon))
  capNhat.tuongTac = (bat, onGiu) => {
    khung.classList.toggle('chon', !!bat);
    bamGiu?.(); bamGiu = null;
    if (!bat || !map) return;
    let t = null, x0 = 0, y0 = 0;
    const huy = () => { clearTimeout(t); t = null; };
    const xuong = e => {
      if (!e.isPrimary) return huy(); // ngón thứ 2 (chụm tay) → không phải giữ-để-chọn
      x0 = e.clientX; y0 = e.clientY; huy();
      t = setTimeout(() => {
        const r = o.getBoundingClientRect(), p = map.unproject([x0 - r.left, y0 - r.top]);
        t = null; onGiu?.(p.lat, p.lng);
      }, 600);
    };
    const di = e => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) huy(); };
    o.addEventListener('pointerdown', xuong); o.addEventListener('pointermove', di);
    o.addEventListener('pointerup', huy); o.addEventListener('pointercancel', huy);
    bamGiu = () => { huy(); o.removeEventListener('pointerdown', xuong); o.removeEventListener('pointermove', di); o.removeEventListener('pointerup', huy); o.removeEventListener('pointercancel', huy); };
  };
  capNhat.coBanDo = () => !!map && khung.classList.contains('co-ban-do');
  return capNhat;
}
