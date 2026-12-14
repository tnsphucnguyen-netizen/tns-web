// IndexedDB: kho 'lo' (lô điểm, khóa [chuyen, stt]) và 'moc' (đánh dấu sự cố, khóa t). Không tự xóa gì.
let db;
function mo() {
  return db ??= new Promise((ok, loi) => {
    const r = indexedDB.open('tns-maps', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('lo', { keyPath: ['chuyen', 'stt'] });
      r.result.createObjectStore('moc', { keyPath: 't' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { db = null; loi(r.error); };
  });
}

async function giaoDich(ten, kieu, lam) {
  const d = await mo();
  return new Promise((ok, loi) => {
    const tx = d.transaction(ten, kieu);
    const r = lam(tx.objectStore(ten));
    // chờ giao dịch xong (đã ghi đĩa), không chỉ yêu cầu xong
    tx.oncomplete = () => ok(r?.result);
    tx.onerror = tx.onabort = () => loi(tx.error);
  });
}

const cuaChuyen = chuyen => IDBKeyRange.bound([chuyen, 0], [chuyen, Infinity]);

export const luuLo = lo => giaoDich('lo', 'readwrite', s => s.put(lo));
export const luuMoc = moc => giaoDich('moc', 'readwrite', s => s.put(moc));
export const tatCaMoc = () => giaoDich('moc', 'readonly', s => s.getAll());
export const loCuaChuyen = chuyen => giaoDich('lo', 'readonly', s => s.getAll(cuaChuyen(chuyen)));
// shortcut: đọc cả kho để liệt kê chuyến; thêm kho tóm tắt chuyến nếu danh sách mở chậm
export const tatCaLo = () => giaoDich('lo', 'readonly', s => s.getAll());
export async function xoaChuyen(chuyen) {
  await giaoDich('lo', 'readwrite', s => s.delete(cuaChuyen(chuyen)));
  for (const m of await tatCaMoc()) if (m.chuyen === chuyen) await giaoDich('moc', 'readwrite', s => s.delete(m.t));
}
