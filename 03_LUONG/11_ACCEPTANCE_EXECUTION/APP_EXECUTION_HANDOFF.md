# Chỉ đạo riêng HAK_LUONG_OFFLINE

Kế thừa nhánh V3.3 và PR #233, giữ payroll.close của kế toán lương, 7 role, LU-D02/D06 chờ quyết định riêng nếu đổi quyền. E2E thật, drain tính lương/import/OCR/backup/PDF/chốt kỳ; golden từng NV/kỳ/gross/net/thuế/BH. Windows #115, production 2.1.41 hoặc bản mới xác minh, KCS/CEO #101/#116. Không tự bump để qua gate.

Đọc tám tài liệu chung, giữ V4/key/công thức/phiên bản, HAKR1 production BLOCKED; không merge/release. Agent làm code/test/evidence trong quyền, chỉ chuyển O01–O08 thực sự cần chủ sở hữu.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
