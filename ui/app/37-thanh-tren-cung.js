/* 3.9.28: thanh trên cùng luôn hiện đủ mọi mục menu. Trước đây thanh giữ một hàng và menu cuộn ngang với thanh cuộn ẩn: cửa sổ khoảng 1300 px
 * (bảng màu Luxe, có biểu tượng trước mục menu) thì “Định mức” bị che một nửa, “Cài đặt” nằm ngoài khung và nút Tìm tràn mép phải.
 * Đo lại mỗi khi cửa sổ, chữ trên thanh (số việc ở Bàn làm việc, mục chỉ có ở bản cài), mục đang chọn, chế độ hoặc bảng màu đổi:
 *  - bậc 0: như cũ, nếu đủ chỗ;
 *  - bậc 1 (lớp hdrGon): bỏ biểu tượng trước mục menu, ẩn ô chọn nhanh bảng màu (vẫn có ở Cài đặt → Giao diện), nút Tối / Sao lưu / Tìm chỉ còn biểu tượng;
 *  - bậc 2 (thêm lớp hdr2): menu xuống hàng riêng dưới logo, tự xuống dòng nếu vẫn chật. CSS ở cuối khối <style> của ui/app.src.html. */
const THANH_TREN = (() => {
  const h = document.querySelector('header.top'), nav = h && h.querySelector('.nav');
  if (!nav) return {canLai() {}};
  /* không đủ chỗ: menu phải cuộn mới thấy hết, có nút tràn khỏi thanh, hoặc tên phần mềm bị ép còn vài chữ */
  const chat = () => {
    if (nav.scrollWidth > nav.clientWidth + 1 || h.scrollWidth > h.clientWidth + 1) return true;
    const ten = h.querySelector('.brand h1');
    return !!ten && getComputedStyle(ten).display !== 'none' && ten.getBoundingClientRect().width < 120;
  };
  let dangDo = false;
  const canLai = () => {
    if (dangDo) return;
    dangDo = true;
    try {
      h.classList.remove('hdrGon', 'hdr2');
      if (chat()) { h.classList.add('hdrGon'); if (chat()) h.classList.add('hdr2'); }
    } finally { dangDo = false; }
  };
  window.addEventListener('resize', canLai);
  window.addEventListener('load', canLai);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(canLai, () => {});
  if (typeof MutationObserver === 'function') {
    /* theo dõi các phần tử CON của thanh (không theo dõi chính thanh: canLai đổi lớp của thanh) */
    const ob = new MutationObserver(canLai);
    [...h.children].forEach(el => ob.observe(el, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'style']}));
    new MutationObserver(canLai).observe(document.documentElement, {attributes: true, attributeFilter: ['data-skin', 'data-theme']});
  }
  canLai();
  return {canLai};
})();
