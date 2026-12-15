// Lõi tốc độ: nhận vị trí GPS, trả tốc độ hiển thị (km/h).
export const THAM_SO = {
  saiSoToiDa: 30,   // m – vị trí kém hơn thì không dùng để hiển thị
  dtToiThieu: 0.5,  // s
  dtToiDa: 10,      // s – quá khoảng này coi như mất tín hiệu, tính lại từ đầu
  nguongDung: 3,    // km/h – thấp hơn là đứng yên
  dichToiThieu: 3,  // m – dịch ít hơn là rung GPS (chỉ dùng khi phải tự tính)
  heSoSaiSo: 1.5,   // dịch ít hơn hệ số × sai số cũng là rung
  cuaSo: 3,         // s – tự tính trên cửa sổ này để bớt nhiễu
  dtMuot: 4,        // s – gián đoạn lâu hơn thì bỏ số đang làm mượt
  heSoMuot: 0.35,   // hệ số làm mượt khi đi đều (1 = không làm mượt); đo trên chuyến thật 15/12: số nhảy 0,50 → 0,35 km/h
  nhanTren: 4,      // km/h – số mới lệch số đang hiện từ mức này trở lên thì bám hẳn (không làm mượt)
};

export function khoangCach(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(a));
}

export function taoBoTocDo(ts = THAM_SO) {
  let dem = [], muot = null; // dem: các điểm dùng được trong vài giây gần nhất
  // nhan({timestamp, coords}) → {kmh, gps, tinh, boQua}; kmh null = chưa biết
  return function nhan({ timestamp: t, coords: c }) {
    const bo = lyDo => ({ kmh: muot, gps: null, tinh: null, boQua: lyDo });
    if (!(c.accuracy <= ts.saiSoToiDa)) return bo('saiSo');
    const cuoi = dem.at(-1);
    const dt = cuoi ? (t - cuoi.t) / 1000 : null;
    if (dt === 0) return bo('trung'); // vị trí lặp lại: không được làm mới đồng hồ
    if (dt !== null && (dt > ts.dtToiDa || dt < 0)) dem = [];
    if (dt !== null && (dt > ts.dtMuot || dt < 0)) muot = null; // không trộn số cũ sau khi mất GPS
    while (dem.length > 1 && t - dem[0].t > ts.cuaSo * 1000) dem.shift();

    const gps = Number.isFinite(c.speed) && c.speed >= 0 ? c.speed * 3.6 : null;
    // shortcut: đường dự phòng khi máy không cho speed; đi chậm hơn ~1,8×sai số (km/h) sẽ hiện 0
    let tinh = null;
    const dtCua = dem.length ? (t - dem[0].t) / 1000 : 0;
    if (dtCua >= ts.dtToiThieu) {
      const m = khoangCach(dem[0].lat, dem[0].lon, c.latitude, c.longitude);
      tinh = m < Math.max(ts.dichToiThieu, ts.heSoSaiSo * c.accuracy) ? 0 : m / dtCua * 3.6;
    }
    if (!dem.length || (t - dem.at(-1).t) / 1000 >= ts.dtToiThieu) dem.push({ t, lat: c.latitude, lon: c.longitude });

    const v = gps ?? tinh;
    if (v !== null) {
      // về 0 ngay khi dừng; khi vừa lăn bánh không kéo số cũ 0 vào trung bình
      if (v < ts.nguongDung) muot = 0;
      else if (!muot) muot = v;
      else {
        // đi đều thì làm mượt cho êm; lệch càng lớn (đang tăng/giảm ga) càng bám nhanh để không trễ
        const a = ts.heSoMuot + (1 - ts.heSoMuot) * Math.min(1, Math.abs(v - muot) / ts.nhanTren);
        muot += a * (v - muot);
      }
    }
    return { kmh: muot, gps, tinh, boQua: null };
  };
}
