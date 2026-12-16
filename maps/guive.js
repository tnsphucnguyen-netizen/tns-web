// Gửi hộp đen về máy tính (giai đoạn thử): Google Apps Script của tác giả. Dữ liệu gốc vẫn nằm trong IndexedDB;
// "hàng đợi" = các chuyến chưa gửi đủ. Tên tệp cố định theo chuyến nên gửi lại là ghi đè, không bao giờ trùng tệp.
import { gioIso } from './hopden.js';

export const URL_HOP_LE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
export const tenTep = chuyen => 'tns-maps_' + gioIso(chuyen).slice(0, 19).replace(/[:T]/g, '-') + '_chuyen.csv';

export function taoGui(url, ma, lay = fetch) {
  if (!URL_HOP_LE.test(url)) throw new Error('Địa chỉ phải dạng https://script.google.com/macros/s/…/exec');
  return async tep => {
    // text/plain để trình duyệt không hỏi trước (CORS); mã gửi nằm trong thân, không nằm trên địa chỉ
    const r = await lay(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ma, hanh: 'gui', ten: tep.ten, csv: tep.csv }), signal: AbortSignal.timeout(30000) });
    let j;
    try { j = await r.json(); } catch { throw new Error('Máy chủ không trả JSON (chưa triển khai đúng quyền “Mọi người”?)'); }
    if (!j.ok) throw new Error(j.loi === 'sai ma' ? 'Sai mã gửi' : (j.loi ?? 'máy chủ từ chối'));
  };
}

// Nhờ Apps Script của tác giả mở link rút gọn Google Maps (trình duyệt bị chặn khác miền). Trả địa chỉ đầy đủ.
export async function moLinkRutGon(url, urlGui, ma, lay = fetch) {
  if (!URL_HOP_LE.test(urlGui) || !ma) throw new Error('Muốn đọc link rút gọn cần nhập địa chỉ và mã ở mục “Gửi hộp đen về máy tính” (cuối trang). Hoặc mở link trong Safari rồi chép địa chỉ dài.');
  const r = await lay(urlGui, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ma, hanh: 'mo_link', url }), signal: AbortSignal.timeout(20000) });
  let j;
  try { j = await r.json(); } catch { throw new Error('Máy chủ Apps Script không trả lời đúng.'); }
  if (j.ok && typeof j.url === 'string') return j.url;
  if (j.loi === 'sai ma') throw new Error('Sai mã gửi.');
  // bản Apps Script cũ chưa biết lệnh mo_link nên chê "tên tệp"
  if (j.loi === 'ten tep khong hop le' || j.loi === 'lenh la') throw new Error('Apps Script chưa được triển khai bản mới (xem hướng dẫn gửi hộp đen).');
  throw new Error('Không mở được link này.');
}

/**
 * @param dsChuyen [{chuyen, soDiem, soMoc}] hiện có trong kho
 * @param daGui chuyen → {soDiem, soMoc} | undefined;  ghiDaGui(chuyen, {soDiem, soMoc})
 * @param taoTep chuyen → {ten, csv, soDiem, soMoc};  gui(tep) ném lỗi nếu chưa tới nơi
 * @returns {xong, con, loi}  con = số chuyến còn chờ gửi; dừng ở lỗi đầu tiên (mất mạng thì khỏi thử tiếp)
 */
export async function guiHangDoi({ dsChuyen, daGui, ghiDaGui, taoTep, gui }) {
  const can = dsChuyen.filter(c => {
    if (!c.soDiem && !c.soMoc) return false;
    const da = daGui(c.chuyen);
    return !da || da.soDiem < c.soDiem || da.soMoc < c.soMoc;
  });
  let xong = 0;
  for (const c of can) {
    try {
      const tep = await taoTep(c.chuyen);
      await gui(tep);
      ghiDaGui(c.chuyen, { soDiem: tep.soDiem, soMoc: tep.soMoc });
      xong++;
    } catch (e) {
      return { xong, con: can.length - xong, loi: e?.message ?? String(e) };
    }
  }
  return { xong, con: 0, loi: null };
}
