// Cẩm nang trong app, câu lỗi 1 dòng kèm nút "Xem cách làm", và xóa lịch sử gõ để iOS không bật "Lắc để hoàn tác".
const $ = id => document.getElementById(id);

export function moCamNang(muc) {
  $('panelCamNang').hidden = false;
  (muc ? $(`cn-${muc}`) : $('panelCamNang').firstElementChild)?.scrollIntoView({ block: 'start' });
}

export function baoLoi(o, chu, muc) {
  o.textContent = chu;
  if (!chu || !muc) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'xemCach'; b.textContent = 'Xem cách làm';
  b.addEventListener('click', () => moCamNang(muc));
  o.append(' ', b);
}

// iOS bật hộp "Hoàn tác" khi lắc máy (đường xóc) nếu trang còn lịch sử gõ: thay ô nhập bằng phần tử mới.
// Ô tìm để trống; ô cấu hình giữ giá trị (gán bằng mã không tạo lịch sử). Sự kiện gắn ở document nên không mất.
export function xoaHoanTac() {
  for (const cu of document.querySelectorAll('input[type=search], input[type=url], input[type=password], input[type=text]')) {
    cu.blur();
    const moi = cu.cloneNode(false);
    moi.value = cu.type === 'search' ? '' : cu.value;
    cu.replaceWith(moi);
  }
}
