// IndexedDB: kho 'lo' (lô điểm, khóa [chuyen, stt]) và 'moc' (đánh dấu sự cố, khóa t). Không tự xóa gì.
let db;
function mo() {
  return db ??= new Promise((ok, loi) => {
    const r = indexedDB.open('tns-maps', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('lo', { keyPath: ['chuyen', 'stt'] });
      r.result.createObjectStore('moc', { keyPath: 't' });
    };
    // iOS có thể cắt kết nối khi app xuống nền: quên kết nối để lần sau mở lại
    r.onsuccess = () => { r.result.onclose = () => { db = null; }; ok(r.result); };
    r.onerror = () => { db = null; loi(r.error); };
  });
}

async function giaoDich(ten, kieu, lam, thuLai = true) {
  try {
    const d = await mo();
    return await new Promise((ok, loi) => {
      const tx = d.transaction(ten, kieu);
      const r = lam(tx.objectStore(ten));
      // chờ giao dịch xong (đã ghi đĩa), không chỉ yêu cầu xong
      tx.oncomplete = () => ok(r?.result);
      // chỉ nghe onabort: ở onerror thì tx.error còn null, mất tên ConstraintError
      tx.onabort = () => loi(tx.error ?? new Error('Giao dịch bị hủy'));
    });
  } catch (e) {
    if (!thuLai || e?.name === 'ConstraintError') throw e;
    db = null; // kết nối hỏng: mở lại và thử một lần nữa
    return giaoDich(ten, kieu, lam, false);
  }
}

const cuaChuyen = chuyen => IDBKeyRange.bound([chuyen, 0], [chuyen, Infinity]);

// add (không phải put): trùng số lô thì báo lỗi, không ghi đè bằng chứng
export const luuLo = lo => giaoDich('lo', 'readwrite', s => s.add(lo));
export const loCuoi = () => giaoDich('lo', 'readonly', s => s.openCursor(null, 'prev')).then(c => c?.value);
export const luuMoc = moc => giaoDich('moc', 'readwrite', s => s.put(moc));
export const tatCaMoc = () => giaoDich('moc', 'readonly', s => s.getAll());
export const loCuaChuyen = chuyen => giaoDich('lo', 'readonly', s => s.getAll(cuaChuyen(chuyen)));
// shortcut: đọc cả kho để liệt kê chuyến; thêm kho tóm tắt chuyến nếu danh sách mở chậm
export const tatCaLo = () => giaoDich('lo', 'readonly', s => s.getAll());
export async function xoaChuyen(chuyen) {
  await giaoDich('lo', 'readwrite', s => s.delete(cuaChuyen(chuyen)));
  for (const m of await tatCaMoc()) if (m.chuyen === chuyen) await giaoDich('moc', 'readwrite', s => s.delete(m.t));
}
