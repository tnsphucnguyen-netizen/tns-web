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
  giaToc: 6,        // m/s² – đổi tốc độ nhanh hơn thế là ngoài khả năng xe máy (chuyến thật 15/12: −2,0 … 2,4)
  nhayToi: 15,      // km/h trong ≤ 1,5 s mà quãng đường đi được vẫn khớp số cũ → cũng là đột biến
  giuToiDa: 2,      // s – giữ số cũ tối đa bấy lâu nếu các điểm sau không xác nhận
  vuotToiThieu: 2,  // s – vượt giới hạn liên tục bấy lâu mới báo
};

// vượt giới hạn phải liên tục ≥ vuotToiThieu giây mới báo (một điểm lạc không làm bíp)
export function taoCanhBaoVuot(ts = THAM_SO) {
  let tu = null;
  return (vuot, bayGio) => {
    if (!vuot) { tu = null; return false; }
    tu ??= bayGio;
    return bayGio - tu >= ts.vuotToiThieu * 1000;
  };
}

export function khoangCach(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(a));
}

export function taoBoTocDo(ts = THAM_SO) {
  let dem = [], muot = null; // dem: các điểm dùng được trong vài giây gần nhất
  let tin = null, ngo = null; // tin: điểm tốc độ đã nhận gần nhất; ngo: điểm vô lý đang chờ xác nhận
  // đổi từ điểm a sang tốc độ v tại (t, c) có ngoài khả năng xe máy không
  function voLy(a, v, t, c) {
    const dt = Math.max(1, (t - a.t) / 1000), lech = Math.abs(v - a.v);
    if (lech / 3.6 / dt > ts.giaToc) return true;
    if (lech <= ts.nhayToi || dt > 1.5 || a.v < ts.nguongDung) return false;
    const theoViTri = khoangCach(a.lat, a.lon, c.latitude, c.longitude) / dt * 3.6;
    return Math.abs(theoViTri - a.v) < Math.abs(theoViTri - v);
  }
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

    let v = gps ?? tinh, nhanLai = false;
    if (v !== null) {
      // về 0 thì nhận ngay (không bao giờ gây báo nhầm); còn lại: điểm vô lý phải được điểm sau xác nhận
      // số tự tính từ vị trí không đáng tin bằng GPS: không lấy nó làm chuẩn để bác số GPS
      if (v >= ts.nguongDung && tin && !(tin.uocTinh && gps !== null) && t - tin.t <= ts.dtMuot * 1000 && voLy(tin, v, t, c)) {
        const xacNhan = ngo && !voLy(ngo, v, t, c), quaHan = ngo && t - ngo.tu >= ts.giuToiDa * 1000;
        if (!xacNhan && !quaHan) {
          ngo = { v, t, lat: c.latitude, lon: c.longitude, tu: ngo?.tu ?? t };
          // không đặt boQua: vị trí vẫn dùng cho bản đồ và hộp đen, chỉ số tốc độ giữ nguyên
          return { kmh: muot, gps, tinh, boQua: null, dotBien: true };
        }
        nhanLai = true; // đã xác nhận: nhận hẳn, không trộn với số cũ
      }
      ngo = null;
      tin = { v, t, lat: c.latitude, lon: c.longitude, uocTinh: gps === null };
      // về 0 ngay khi dừng; khi vừa lăn bánh không kéo số cũ 0 vào trung bình
      if (v < ts.nguongDung) muot = 0;
      else if (!muot || nhanLai) muot = v;
      else {
        // đi đều thì làm mượt cho êm; lệch càng lớn (đang tăng/giảm ga) càng bám nhanh để không trễ
        const a = ts.heSoMuot + (1 - ts.heSoMuot) * Math.min(1, Math.abs(v - muot) / ts.nhanTren);
        muot += a * (v - muot);
      }
    }
    return { kmh: muot, gps, tinh, boQua: null };
  };
}
