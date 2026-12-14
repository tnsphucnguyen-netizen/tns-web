// Bản đồ phụ: MapLibre + OpenFreeMap (không cần key). Hỏng hay mất mạng thì chỉ mất bản đồ, đồng hồ và hộp đen vẫn chạy.
// Thư viện ở src/vendor (npm run vendor), không nạp từ CDN.
const THU_VIEN = './vendor/';

const nap = the => new Promise((xong, loi) => { the.onload = xong; the.onerror = () => { the.remove(); loi(new Error('thư viện')); }; document.head.append(the); });

export function taoBanDo(khung, o) {
  let map = null, dangNap = false, viTri = null, huong = 0, lanThu = -Infinity;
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

  async function khoiTao() {
    dangNap = true;
    bao('Đang tải bản đồ…');
    try {
      const viec = [];
      if (!document.querySelector('link[href$="maplibre-gl.css"]')) viec.push(nap(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: THU_VIEN + 'maplibre-gl.css' })));
      if (!window.maplibregl) viec.push(nap(Object.assign(document.createElement('script'), { src: THU_VIEN + 'maplibre-gl.js' })));
      await Promise.all(viec);
      const m = map = new window.maplibregl.Map({ container: o, style: kieu(), center: viTri, zoom: 16, bearing: huong,
        interactive: false, attributionControl: { compact: false } });
      let coKieu = false, coO = false;
      m.on('style.load', () => {
        coKieu = true;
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

  return function capNhat(lat, lon, h, kmh) {
    viTri = [lon, lat];
    // đứng yên thì hướng GPS nhảy lung tung → giữ hướng cũ
    if (Number.isFinite(h) && h >= 0 && kmh >= 8) huong = h;
    if (map) map.jumpTo({ center: viTri, bearing: huong });
    else if (!dangNap && Date.now() - lanThu > 15000) { lanThu = Date.now(); khoiTao(); }
  };
}
