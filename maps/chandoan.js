// Chẩn đoán lỗi "bản đồ đứng im": ghi vào hộp đen (cột ghi_chu) CHỈ KHI trạng thái đổi, không ghi mỗi giây.
import { gioIso } from './hopden.js';

const gio = t => t ? gioIso(t).slice(11, 19) : '-';

// bd = banDo.trangThai(): {co, theo, lucCam, lucVe, matGL, cao}; lucGps = lần nhận vị trí bất kỳ, lucTot = vị trí dùng được
export function trangThai({ bayGio, che, an, lucGps, lucTot, bd }) {
  const moi = t => bayGio - t < 5000;
  const gps = moi(lucTot) ? 'co' : moi(lucGps) ? 'kem' : 'khong';
  // đang bám xe, có vị trí, không bị ẩn mà > 5 giây không gọi camera / không vẽ khung nào = đứng
  const dung = t => bd.co && bd.theo && gps === 'co' && !an && !moi(t) ? 'dung' : 'chay';
  return {
    khoa: `che=${che} bam=${bd.theo ? 'bam' : 'tu-do'} gps=${gps} map=${bd.co ? 'co' : 'khong'} cam=${dung(bd.lucCam)} ve=${dung(bd.lucVe)} gl=${bd.matGL ? 'mat' : 'ok'} khung=${bd.cao > 50 ? 'ok' : bd.cao} tab=${an ? 'an' : 'hien'}`,
    them: `cam_luc=${gio(bd.lucCam)} ve_luc=${gio(bd.lucVe)} gps_luc=${gio(lucGps)} cao=${bd.cao}`,
  };
}

export function taoChanDoan(lay, ghi) {
  let truoc = '';
  return () => {
    const { khoa, them } = lay();
    if (khoa === truoc) return false;
    truoc = khoa;
    ghi(`cd ${khoa} ${them}`);
    return true;
  };
}
