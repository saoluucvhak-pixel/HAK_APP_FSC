# License Center V2.0 RC2 · Recovery QA

HTML `HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html`
SHA-256 `0cc26712830ee3ce4d38254cecb77462a2ab7f908ac2a317897ce3290e8f751e`

## Tích hợp và đối chiếu

- HTML gốc chứa adapter FSC tại `5ddf3f15e78eb6007a7bfcf3e46f364f541537ee`.
- Checklist Lương `docs/HAK_RC2_LUONG_ADAPTER_PATCH.md` và verifier `LuongHAK_Offline/main/license/recovery-o04.js` thuộc `HAK_LUONG_OFFLINE` tại `bedd6df5bbb15951b7cd1ecfb6250ee5bb838377`.
- Verifier Lương và test tương thích ở SHA này dùng trường `issuedAt` trong request và SHA-256 của toàn bộ chuỗi `HAKR1.…` cho `requestHash`. HTML tuân theo wire thực tế. FSC và Báo cáo ngày tiếp tục dùng `createdAt` và hash JSON canonical của request.
- Lương dùng `hak-recovery-response-v1\n` với Ed25519. Phản hồi khóa đúng Product ID, mục đích, máy, bản cài, request và toàn bộ scope. `COMPANY_ADMIN` đòi hỏi MST, companyId và databaseId. Các trường công ty phải để trống trong `INSTALL_ADMIN`.
- Quy trình QA dùng vault thử riêng, xác minh quyền ngoài ứng dụng, nhập lại mật khẩu trước khi ký và ghi sổ thành công trước khi hiện mã. Sổ QA trên trình duyệt dùng Web Locks và đối chiếu nội dung sau ghi.
- Danh mục cấp phép V4 giữ bảy Product ID. Adapter Recovery QA có mặt cho bốn APP. Việc mở Recovery production cần hợp đồng chung, chính sách trust, nghiệm thu từng app và phê duyệt riêng.

## Kiểm thử độc lập

Từ checkout FSC đã cài dependency, đặt `HAK_LUONG_ROOT` trỏ đến checkout Lương đã ghim SHA ở trên. `HAK_RC2_CHROMIUM` nhận đường dẫn Chromium/Chrome/Edge khi cần. Chạy lệnh sau với Node.js 24 và trình duyệt hỗ trợ WebCrypto Ed25519, Web Locks.

```sh
node --test 10_LICENSE_CENTER/tests/luong-recovery-rc2.test.js tests/recovery-license-center-e2e.test.js
```

Test mở HTML thật trên loopback, sinh vault thử và dùng token của HTML với verifier hai repo. Nhóm Lương kiểm `COMPANY_ADMIN` và `INSTALL_ADMIN`, sai phạm vi, sai mật khẩu vault, phát hành đồng thời hai tab, từ chối phát lại, wire sai biến thể, APP chưa có adapter, sổ hỏng và lỗi ghi sổ. Nhóm FSC kiểm thay mật khẩu, xóa lockout, thu hồi phiên và từ chối phát lại qua mô-đun `RecoveryGrant`.

`tests/luong-golden-vectors.json` chứa hai cặp request/response bất biến, khóa công khai QA và chữ ký được tạo qua HTML thật. Để tái kiểm tra TTL, dùng `issuedAt` trong cặp vector làm mốc thời gian giả lập. Sau khi hết hạn, chỉ dùng vector để kiểm chứng chữ ký và mã hóa.

E2E với Lương xác minh phát hành, verifier và consume grant. Nghiệm thu thay credential, mất tiến trình và thu hồi phiên trên ứng dụng Electron Lương còn cần kiểm tra trong repo Lương. Kiểm tra với khóa production, thiết bị đã kích hoạt và vault thật vẫn chờ đúng thẩm quyền.

## Tích hợp #124/#125 (06/12/2026)

Lấy từ `qa/luong-rc2-vault-controls`: HTML issuer (kho khóa QA tự khóa, đổi mật khẩu kho, sao lưu AES-GCM, sổ có journal), `license-ledger-e2e.cjs`, `recovery-qa-luong-e2e.cjs`, workflow `qa-license-center-vault.yml` (chuyển sang chạy khi push nhánh PR #123). HTML mới chỉ có adapter BC/LG/XH; adapter FSC (`com.hakgroup.hakqn`, `COMPANY_ADMIN`/`INSTALL_ADMIN`, hash JSON chuẩn tắc, `createdAt`) được thêm lại vào HTML. Không dùng adapter Lương cho FSC. SHA-256 HTML hiện tại: `0cc26712830ee3ce4d38254cecb77462a2ab7f908ac2a317897ce3290e8f751e`. Chỉ dùng khóa QA; HAKR1/HAKRA1 production vẫn tắt.
