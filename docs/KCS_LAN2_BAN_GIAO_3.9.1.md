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

Số liệu lấy từ log job `build`, run 47873043273 (push, `106bb4f8c526281abae284439245ab7e8b081261`), job 146817373988. Agent không tải được artifact vì proxy chặn blob storage, nên không tự băm lại.

| Bản | Kích thước | SHA-256 | Ghi chú |
|---|---|---|---|
| QA (khóa thử, chỉ để kiểm cài đặt, KHÔNG phát hành) | 132970854 | `AA72903C463CDA4ABCC1F7E4AC3670A0CE0F457D31C0DD9C0BA9CFB19AA033F7` | cài/mở/ghi/đóng, nâng cấp từ 1.0.0 → 3.9.0 |
| Ứng viên phát hành (khóa HAK chính thức `d30874bf…`, qa=false) | 132970905 | `369ED05C7CA015143CB46EFFD91D0AFAC1AFCD18CA78A194ADE1128CA017E302` | artifact `HAKQN-Setup-106bb4f…`, ID 16089811913; khớp bản QA 212 file, chỉ khác `src/license-policy.json` |

Không ký số (không có chứng chỉ), không attestation. Kết quả trong cùng job: unit 1429 đạt / 0 lỗi / 5 bỏ qua (1434), NTFS 66/66, e2e 170/170 bộ (3508 kiểm tra đạt, 6 phần bỏ qua do thiếu công cụ).

Lượt chạy `pull_request` song song (run 47873061107) có `e2e-datlai-mat-khau` LỖI (169/170). Nguyên nhân gốc đã xác định nhờ chẩn đoán harness: harness bắt nhầm lần tải `HAK-KhoaChung.hakkey` (HTML tải ngay sau khi tạo khóa) thay cho `HAK-CaiDat.haksetup`; HTML vẫn báo cấp thành công. Đây là lỗi harness, không phải lỗi sản phẩm. Đã sửa harness ở commit kế tiếp; **ứng viên cuối là SHA của commit đó**, phải lấy SHA-256 từ CI của chính commit đó, không dùng bảng trên.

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

### Cập nhật: `d16e8d8`

Run push 47887913913: unit 1429/0/5, NTFS 66/66, e2e 170/170 (gồm `e2e-datlai-mat-khau` 38/38). Bộ cài QA `8912E30AF27695C93D5B00A0356589992A09DB2D4F21045BB8595504DB1E1620` (132970859 byte); ứng viên phát hành `74EF44A03C154FBE0654A01668626BD6C5299D5399DEC54DEE18EB5DE8557D12` (132970956 byte), artifact ID 16095902200.
Run pull_request 47887925952 hỏng unit LC-35 do test phụ thuộc thời gian (xem `docs/P0-02-BANG-CHUNG.md`); đã sửa ở commit kế tiếp. **Không dùng bộ cài `d16e8d8` làm ứng viên cuối.**
