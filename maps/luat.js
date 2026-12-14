// Tốc độ tối đa theo Thông tư 38/2024/TT-BGTVT (hiệu lực 01/01/2025). Đổi luật = sửa bảng LUAT.
// Đang có dự thảo sửa Điều 4, 6, 9 (11/2026): rà lại trước mỗi bản phát hành.
export const LUAT = {
  ten: 'TT 38/2024/TT-BGTVT',
  // Điều 6: nhom A = đường đôi / một chiều ≥ 2 làn; B = hai chiều / một chiều 1 làn
  moto: { trong: { A: 60, B: 50 }, ngoai: { A: 70, B: 60 } },
  ganmay: 40, // Điều 7
};

// "50" → 50, "30 mph" → 48, "50;60" → 50, còn lại (none, signals, VN:urban…) → null
export function docSo(s) {
  const ds = String(s ?? '').split(';').map(x => {
    const m = x.trim().match(/^(\d{1,3})(?:\s*(km\/h|kmh|mph))?$/i);
    return m && Number(m[1]) > 0 ? Math.round(m[2]?.toLowerCase() === 'mph' ? m[1] * 1.609 : Number(m[1])) : null;
  }).filter(x => x !== null);
  return ds.length ? Math.min(...ds) : null;
}

function khuDanCu(the, nguCanh) {
  if (typeof nguCanh === 'boolean') return nguCanh;
  const s = [the['maxspeed:type'], the['source:maxspeed'], the['zone:traffic'], the.maxspeed].join(' ');
  if (/VN:urban/i.test(s)) return true;
  if (/VN:rural/i.test(s)) return false;
  return null;
}

function duongNhomA(the) {
  if (the.dual_carriageway === 'yes') return true;
  // đường đôi trong OSM thường là 2 tuyến oneway; chỉ tính A khi có ≥ 2 làn để nghiêng về mức thấp
  if (!['yes', '-1', '1', 'true'].includes(the.oneway)) return false;
  return Number(the['lanes:motorcycle'] ?? the.lanes) >= 2;
}

/**
 * @param the thẻ OSM của đoạn đường ({} nếu chưa biết)
 * @param loaiXe 'moto' (>50 cm³) | 'ganmay'
 * @param khuDongDanCu true | false | null (chưa biết → coi là trong khu đông dân cư)
 * @returns {kmh, cam, nguon: 'bien' | 'uocTinh', lyDo}
 */
export function gioiHan(the = {}, loaiXe = 'moto', khuDongDanCu = null) {
  const xe = loaiXe === 'ganmay' ? 'moped' : 'motorcycle';
  if (/^motorway(_link)?$/.test(the.highway) || the.motorroad === 'yes') {
    return { kmh: null, cam: true, nguon: 'uocTinh', lyDo: 'Đường cao tốc: cấm xe máy' };
  }
  if (the[xe] === 'no') return { kmh: null, cam: true, nguon: 'bien', lyDo: 'Đường cấm loại xe này' };

  const trong = khuDanCu(the, khuDongDanCu);
  const nhom = duongNhomA(the) ? 'A' : 'B';
  const theoLuat = loaiXe === 'ganmay' ? LUAT.ganmay : LUAT.moto[trong === false ? 'ngoai' : 'trong'][nhom];
  const lyDoLuat = loaiXe === 'ganmay' ? 'Xe gắn máy: tối đa 40' :
    `${trong === false ? 'Ngoài' : trong === null ? 'Chưa rõ, coi là trong' : 'Trong'} khu đông dân cư, ${nhom === 'A' ? 'đường đôi / một chiều ≥ 2 làn' : 'đường hai chiều / một chiều 1 làn'}`;

  // chưa biết hướng đi nên forward/backward lấy mức thấp
  const rieng = docSo(the[`maxspeed:${xe}`]);
  const huong = [docSo(the['maxspeed:forward']), docSo(the['maxspeed:backward'])].filter(x => x !== null);
  const chung = [docSo(the.maxspeed), ...huong].filter(x => x !== null);
  const bien = rieng ?? (chung.length ? Math.min(...chung) : null);
  if (bien === null) return { kmh: theoLuat, cam: false, nguon: 'uocTinh', lyDo: lyDoLuat };

  if (loaiXe === 'ganmay') return { kmh: Math.min(LUAT.ganmay, bien), cam: false, nguon: 'bien', lyDo: `Biển ${bien}, xe gắn máy tối đa 40` };
  // maxspeed chung > 70 trong OSM thường là mức của ô tô → không dùng cho mô tô
  if (rieng === null && bien > LUAT.moto.ngoai.A) {
    return { kmh: theoLuat, cam: false, nguon: 'uocTinh', lyDo: `Thẻ ghi ${bien} (có thể của ô tô). ${lyDoLuat}` };
  }
  return { kmh: bien, cam: false, nguon: 'bien', lyDo: 'Theo biển báo' };
}
