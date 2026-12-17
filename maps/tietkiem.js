// Tiết kiệm pin: dừng xe hơn 2 phút thì làm tối màn hình (lớp phủ đen; vẫn giữ sáng để GPS và hộp đen chạy).
export const SAU = 120000;

export function boManToi(bayGio = Date.now) {
  let dungTu = null;
  return {
    // kmh = null (mất GPS) thì sáng: không che màn khi không biết xe có chạy không
    capNhat(kmh) {
      if (kmh == null || kmh >= 3) dungTu = null; else dungTu ??= bayGio();
      return dungTu !== null && bayGio() - dungTu >= SAU;
    },
    cham() { dungTu = null; }, // chạm màn hình: sáng lại, tính lại từ đầu
  };
}
