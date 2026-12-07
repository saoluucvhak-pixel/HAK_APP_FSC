# Bàn giao KCS độc lập lần 2 — FSC 3.9.1 (ứng viên, chưa phát hành)

Tài liệu này là **hồ sơ đầu vào** cho người KCS có thẩm quyền. Agent không ký, không kết luận thay KCS, không nâng trạng thái nào lên PASS.

## 1. Đối tượng kiểm

| Mục | Giá trị |
|---|---|
| PR | saoluucvhak-pixel/HAK_APP_FSC#123 (nhánh `chatgpt/fsc-v33-backup-journal`) |
| SHA mã nguồn ứng viên | `106bb4f` (các commit sau chỉ đổi tài liệu, `[skip ci]`) |
| CI build + installer | Run 47873043273 (push) và 47873061107 (PR) — xem mục 3 |
| CI NTFS Standard User | Run 47873043254 / job 146817372990: 66/66 đạt |
| PR Gemini | saoluucvhak-pixel/HAK_APP_FSC#129 HEAD `a1c82f9`: offline, chất lượng mã, PDF, build đều xanh; chỉ synthetic, **không gọi API Gemini thật** |

Không dùng kết quả CI của EXE cũ để nghiệm thu EXE này. Mọi bằng chứng EXE phải đối chiếu SHA-256 ghi ở mục 3.

## 2. Ma trận 210 tiêu chí (đếm tại commit tài liệu cuối)

| Trạng thái | Số hàng |
|---|---|
| PASS | 86 |
| PARTIAL | 114 |
| BLOCKED | 10 |

Đợt tiếp quản này **không đổi trạng thái hàng nào**; chỉ bổ sung bằng chứng cho TC-38, TC-42, LC-02 (vẫn PARTIAL). Các hàng PASS do đợt trước ghi; KCS cần kiểm lại tại SHA ở mục 1.
Một CI xanh không có nghĩa 210 tiêu chí đều đạt.

## 3. Bộ cài ứng viên

_(điền từ log job `build` của run ở mục 1; artifact không tải được từ môi trường agent do proxy chặn blob storage)_

## 4. Việc KCS cần làm

1. Đối chiếu SHA-256 EXE trong log CI với EXE KCS nhận qua kênh riêng.
2. Kiểm lại các hàng PASS ngẫu nhiên và mọi hàng PARTIAL có ghi "KCS độc lập kiểm lại".
3. Đọc `docs/P0-02-BANG-CHUNG.md`, `docs/P0-03-NTFS-BANG-CHUNG.md`, `docs/TC10-TC42-BANG-CHUNG.md`, `docs/GEMINI_12_CA_SYNTHETIC.md` (trên nhánh PR #129).
4. Các điều kiện bên ngoài còn thiếu: `docs/GOI_NGHIEM_THU_THAT.md` (Windows QA đã kích hoạt thật, Google OAuth thật, phần cứng, ký số, issuer production, attestation, Gemini API thật, phê duyệt).
5. Ghi biên bản KCS lần 2 kèm SHA và SHA-256 EXE.

## 5. Giới hạn đã biết (không che)

- Không có attestation nguồn gốc bộ cài trong CI.
- NTFS chạy trên runner GitHub Windows, không phải máy QA vật lý; không kiểm mất điện thật, ổ mạng, ổ ngoài.
- TC-26, TC-10, LC-08 vẫn PARTIAL; LC-08 thuộc License Center (ngoài phạm vi FSC).
- Lỗi chập chờn `e2e-datlai-mat-khau` (run 47860446924) chưa xác định nguyên nhân gốc; đã thêm chẩn đoán harness ở `106bb4f`.
