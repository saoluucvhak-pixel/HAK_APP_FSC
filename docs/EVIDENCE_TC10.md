# Bằng chứng TC-10 — Disable/xóa/hạ quyền admin cuối (kiểm thử riêng từng lớp)

Phạm vi: chạy cục bộ trên Linux (Electron + Playwright, Xvfb), base `d5f7233` (mã sản phẩm `0dc2017`). Chưa có CI Windows cho các thay đổi trong tài liệu này.
Không sửa `HAK_ACCEPTANCE_MATRIX.md`, `HAK_PROGRESS.md`, `HAK_CONFORMANCE_REPORT.md`; đề xuất cập nhật ở mục 6 để hợp nhất.

## 1. Thay đổi mã sản phẩm (cần dựng EXE mới)

`src/main.js` (2 chỗ, không đổi chính sách cấp phép/giao thức/Product ID):

1. `TEST_ONLY_ENV` thêm `'HAKQN_TEST_NO_EXTERNAL_OWNER'` → bản đóng gói (`app.isPackaged`) xóa biến này khỏi môi trường ngay khi khởi động.
2. `selectAccountScope()`: `new CompanyUsers(dir, !app.isPackaged && process.env.HAKQN_TEST_NO_EXTERNAL_OWNER === '1' ? {hasExternalOwner: false} : undefined)` — hai lớp cổng (`!app.isPackaged` và danh sách xóa); không đặt biến thì `undefined` → mặc định `hasExternalOwner=true` như cũ.

`scripts/ci-kiem-goi-san-xuat.js` (kiểm gói phát hành): nếu `main.js` nhắc biến này thì bắt buộc có cổng `!app.isPackaged && ... === '1'` và biến nằm trong `TEST_ONLY_ENV`.
Hành vi sản phẩm cho người dùng cuối không đổi; tuy vậy `src/main.js` thay đổi nên EXE phải dựng lại và chạy lại CI Windows (kèm `ci-kiem-goi-san-xuat` trên asar mới).

Bằng chứng gói sản xuất không nhận biến: `tests/goi-san-xuat.test.js` (2 test mới): (a) chạy đúng hai câu lệnh thật trong `main.js` (khai báo `TEST_ONLY_ENV` + bước xóa) với `app.isPackaged=true` → biến bị xóa, `HAKQN_USERDATA` không bị xóa; với `false` → giữ; (b) `kiemNoiDung` báo lỗi khi bỏ cổng `!app.isPackaged` hoặc bỏ biến khỏi `TEST_ONLY_ENV`. Đột biến M13c (bỏ cổng) → test này FAIL.

## 2. Quy ước 15 lớp (theo báo cáo KCS)

| Lớp | Nội dung | Vị trí |
|---|---|---|
| L1 | ownerOnly: `companyUsers` tồn tại | `src/main.js` `ownerOnly` |
| L2 | ownerOnly: `localAccount.mode === 'account'` | idem |
| L3 | ownerOnly: `localAccount.unlocked` | idem |
| L4 | ownerOnly: `!memberSession` | idem |
| L5 | ownerOnly: `!dangDoi` | idem |
| L6 | bảng quyền: không vai trò nào có `users:*` | `src/account-permissions.js` |
| L7 | cổng `allows()` cho phiên thành viên trong `handle()` | `src/main.js` |
| L8 | cổng phiên khóa `!sessionUnlocked() && !accountChannels.has()` | `src/main.js` |
| L9 | vòng `account:login/create/disable` từ chối `memberSession`/đang bận | `src/main.js` |
| L10 | `account:disable` bị chặn khi còn thành viên hoặc sổ thành viên không đọc được | `src/main.js` |
| L11 | `singleSensitive` chứa `account:disable` (step-up quản trị ở chế độ single) | `src/main.js` |
| L12 | `CompanyUsers`: actor phải là `admin` (add / setDisabled / changePassword / setRole, mỗi phương thức một đột biến) | `src/company-users.js` |
| L13 | `hasExternalOwner=false`: không khóa/hạ quyền quản trị hoạt động cuối (13a setDisabled, 13b setRole, 13c cổng thử) | `src/company-users.js`, `src/main.js` |
| L14 | `reservedName`: không tạo thành viên trùng tên chủ | `src/company-users.js` |
| L15 | `LocalAccount.request('disable')` đòi đúng mật khẩu và tên | `src/local-account.js` |

## 3. Bảng 15 lớp × (test riêng, đột biến, kết quả)

Đột biến: chỉ vô hiệu đúng một lớp trên bản sao ở `/tmp/tc10-mut/<tên>` (script đột biến nằm ngoài repo; chuỗi thay thế liệt kê ở mục 7). Không sửa assertion để đạt. "FAIL" = test mới bắt được. Suite: `unit` = `tests/tc10-15-lop-rieng.test.js` (+ `goi-san-xuat`), `lop` = `scripts/e2e-admin-cuoi-lop.js`, `ipc` = `scripts/e2e-admin-cuoi-ipc-that.js`.

| Lớp | Đột biến | Test bắt riêng (kiểu) | unit | lop | ipc | Kết luận |
|---|---|---|---|---|---|---|
| L1 | M1 bỏ `companyUsers` | e2e `L1 (hồ sơ không có sổ thành viên...)` (hành vi IPC thật: chủ mở khóa, hồ sơ không thuộc công ty; users:* phải FORBIDDEN, không ném lỗi) + unit bảng chân trị | FAIL | FAIL (1) | pass | BẮT (hành vi) |
| L2 | M2 bỏ `mode === 'account'` | e2e `L2` (công ty chế độ single: users:* FORBIDDEN, `company-users.json` không được tạo) + unit | FAIL | FAIL (4) | pass | BẮT (hành vi) |
| L3 | M3 bỏ `unlocked` | unit bảng chân trị `L3` — **phụ thuộc đọc mã nguồn** | FAIL | pass | pass | BẮT chỉ bằng đọc mã; hành vi IPC bị L8/L4/L6/L7 che (mục 4) |
| L4 | M4 bỏ `!memberSession` | unit `L4` — **phụ thuộc đọc mã nguồn** | FAIL | pass | pass | idem |
| L5 | M5 bỏ `!dangDoi` | unit `L5` — **phụ thuộc đọc mã nguồn** (cờ thoáng qua, không dựng ổn định ở e2e) | FAIL | pass | pass | idem |
| L6 | M6 thêm `users:*` vào ADMIN | unit `L6` gọi trực tiếp `allows()` (hành vi mô-đun) | FAIL | pass | pass | BẮT (hành vi mô-đun); IPC bị L3/L4 che |
| L7 | M7 bỏ cổng `allows` | e2e `L7`: thành viên entry/view gọi `bk:list` (kênh chỉ admin) → FORBIDDEN (không dùng users:* vì bị lớp khác che) | pass | FAIL (2) | pass | BẮT (hành vi) |
| L8 | M8 bỏ cổng phiên khóa | e2e `L8`: màn đăng nhập gọi `owners:list/settings:get/saoLuu.list` → ACCOUNT_LOCKED | pass | FAIL (1) | pass | BẮT (hành vi) |
| L9 | M9 bỏ vòng từ chối member/bận | e2e `L9`: hai `account:login` đồng thời, lệnh sau phải FORBIDDEN (khác biệt quan sát được chỉ là mã lỗi; hành vi cuối vẫn bị từ chối bởi `LocalAccount.busy`) + unit bảng chân trị (phần memberSession) | FAIL (lỗi nạp: không trích được biểu thức) | FAIL (1) | pass | BẮT (hành vi một phần: nhánh "bận"); nhánh `memberSession` chỉ bằng đọc mã vì bị L7/L10/`LocalAccount` che |
| L10 | M10 bỏ guard disable | e2e `L10`: chủ gõ ĐÚNG mật khẩu khi còn thành viên → FORBIDDEN; và khi `company-users.json` hỏng → FORBIDDEN, rồi phục hồi bằng khôi phục tệp tốt | pass | FAIL (4, exit 2) | pass | BẮT (hành vi) |
| L11 | M11 bỏ `account:disable` khỏi singleSensitive | e2e `L11`: ở chế độ single `account:disable` phải mở hộp xác thực quản trị (hủy → CANCELLED; xác thực đúng → vẫn không đổi tệp) | pass | FAIL (2) | pass | BẮT (hành vi: step-up). Về DỮ LIỆU là tương đương: unit `L11` chứng minh `LocalAccount.request('disable')` ở single tự không khả dụng và không đổi tệp — lớp này chỉ bắt buộc xác thực, không ngăn thay đổi dữ liệu nào khác |
| L12 | M12a/b/c/d bỏ actor admin ở add/setDisabled/changePassword/setRole | unit `L12` (4 test, mỗi phương thức riêng, tệp không đổi) | FAIL ×4 (mỗi đột biến đúng 1 test) | pass | pass | BẮT (hành vi mô-đun) |
| L13 | M13a bỏ guard setDisabled; M13b bỏ guard setRole; M13c bỏ cổng thử | unit `L13` (setDisabled/setRole riêng) + e2e `ipc` qua IPC thật | FAIL (13a:1, 13b:1, 13c:2) | pass | FAIL (13a:7, 13b:6, 13c:7) | BẮT (hành vi mô-đun và IPC thật) |
| L14 | M14 bỏ `reservedName` | unit `L14` (hoa/thường, khoảng trắng, NFKC full-width) + e2e `L14` (qua IPC) | FAIL | FAIL (4) | pass | BẮT (hành vi) |
| L15 | M15 disable bỏ kiểm mật khẩu | unit `L15` (sai mật khẩu / rỗng / sai tên: tệp không đổi) + e2e `L15` (sai mật khẩu bị từ chối qua IPC; đúng mật khẩu → sang single, giữ nguyên dấu băm) | FAIL | FAIL (3) | pass | BẮT (hành vi) |

Lệnh tái lập (từ gốc worktree; `node_modules` được liên kết):
```
env -u NODE_OPTIONS ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron --test tests/tc10-15-lop-rieng.test.js tests/goi-san-xuat.test.js
env -u NODE_OPTIONS xvfb-run -a node scripts/e2e-admin-cuoi-lop.js
env -u NODE_OPTIONS xvfb-run -a node scripts/e2e-admin-cuoi-ipc-that.js
```
Trên bản gốc (không đột biến): unit 18+7 đạt; `e2e-admin-cuoi-lop` 40 đạt (chạy 5 lần liên tiếp, 0 lỗi, kể cả khi máy đang tải cao); `e2e-admin-cuoi-ipc-that` 16 đạt; `e2e-admin-cuoi` 15 đạt; `e2e-admin-cuoi-bo-sung` 5 đạt.

## 4. Phòng thủ chồng — chứng minh các lớp che nhau (đột biến tổ hợp)

Hành vi IPC không phân biệt L3/L4/L5/L9(member) khi chỉ một lớp bị tắt vì lớp khác vẫn chặn. Bằng chứng (suite `lop` = e2e-admin-cuoi-lop, `cuoi` = e2e-admin-cuoi gốc; "pass" nghĩa là KHÔNG phát hiện được ở IPC):

| Đột biến tổ hợp | unit | lop | cuoi | Ý nghĩa |
|---|---|---|---|---|
| L3 đơn / L4 đơn / L5 đơn | FAIL | pass | — (không chạy) | từng lớp một bị che ở IPC → chỉ bắt bằng đọc mã (bảng chân trị) |
| L3+L4 (bỏ cả hai) | FAIL | pass | pass | còn L6+L7 (bảng quyền + cổng allows) chặn phiên thành viên |
| L3+L4+L6 | FAIL | FAIL | FAIL | khi chỉ còn L7: thành viên admin gọi được `users:*` → e2e bắt (đúng kỳ vọng) |
| L3+L4+L7 | FAIL | FAIL | FAIL | khi chỉ còn L6: idem |
| L3+L8 | FAIL | FAIL | pass | màn đăng nhập gọi `users:*` được (`list: ok:true`) → e2e `L8` bắt |
| L4+L6, L6+L7 | FAIL | pass | pass | còn lớp khác che; e2e gốc không bắt được tổ hợp 2 lớp này |
| L9+L10, L7+L9+L10 | FAIL (nạp) | FAIL | FAIL | chủ gọi `account:disable` đúng mật khẩu → chuyển single, `lop`/`cuoi` bắt |

Hệ quả: chuỗi bảo vệ cho phiên thành viên gồm L3, L4, L6, L7 (4 lớp độc lập); mất cả 4 hoặc 3 lớp trong số đó mà còn lại 1 thì vẫn an toàn, và khi chỉ còn 1 lớp (L6 hoặc L7) thì e2e phát hiện. Từng lớp L3/L4/L5 không có biểu hiện riêng ở IPC — đây là mã chồng chéo có chủ đích (defense in depth), không phải mã chết: tháo tổ hợp đủ thì lộ.

## 5. Đối chiếu dữ liệu, nhật ký và phục hồi

Sau mỗi tình huống bị từ chối, `e2e-admin-cuoi-lop` kiểm: (1) băm SHA-256 `local-account.json` + `company-users.json` không đổi; (2) cấu trúc tệp còn hợp lệ (`version:1`, `hash/salt` 64 hex, vai trò hợp lệ) — không có bản ghi hỏng; (3) không có tệp `.tmp` mồ côi trong thư mục tài khoản; (4) `logs/app.log` không chứa `ERROR/FATAL/TypeError/Unhandled/uncaught`; (5) thao tác hợp lệ ngay sau đó vẫn chạy (chủ đăng nhập lại sau khóa/đăng nhập sai; users:list sau khi khôi phục sổ; chủ `disable` đúng mật khẩu → single giữ nguyên dấu băm; admin thành viên đăng nhập sau khởi động lại).
`e2e-admin-cuoi-ipc-that` kiểm băm hai tệp + danh sách vai trò không đổi sau từng từ chối "quản trị viên cuối", rồi chứng minh phục hồi (kích hoạt lại, hạ quyền quản trị đã khóa, đăng nhập thành viên sau khởi động lại, khóa lại sau khởi động lại vẫn bị chặn) và đối chứng: bỏ biến thử thì hành vi sản phẩm (hasExternalOwner=true) cho khóa quản trị thành viên duy nhất.
Nhật ký: ứng dụng không có audit log riêng cho thao tác tài khoản; `app.log` không ghi từ chối FORBIDDEN (đã kiểm là không có dòng lỗi). Không đề xuất thêm audit log trong phạm vi này.

## 6. Điều kiện tiêu chí và trạng thái đề xuất cho TC-10

Tiêu chí "Disable/xóa/hạ quyền admin cuối" — điều kiện và bằng chứng:

| Điều kiện | Bằng chứng | Trạng thái |
|---|---|---|
| Không vô hiệu hóa/hạ quyền tài khoản chủ qua users:* | `e2e-admin-cuoi` (chủ không nằm trong danh sách; mọi lệnh nhắm chủ ok=false) | Có |
| Quản trị thành viên cuối (nếu không còn chủ bên ngoài) không bị vô hiệu/hạ quyền | `tests/tc10-15-lop-rieng` L13 + **IPC thật** `e2e-admin-cuoi-ipc-that` (có cổng thử); còn đối chứng: ở sản phẩm hasExternalOwner=true nên chủ còn → cho phép theo thiết kế | Có (khóa/hạ quyền admin duy nhất bị từ chối với thông báo bảo vệ; 2 admin khóa 1 được, người còn lại bị chặn) |
| Phiên thành viên (admin/entry/view) và phiên khóa không đụng được users:*/account:disable | `e2e-admin-cuoi`, `-bo-sung`, `-lop` (L7, L8, L10) | Có |
| Từng lớp bảo vệ có test riêng bắt được khi chỉ lớp đó bị vô hiệu | Mục 3 | 11/15 lớp bằng hành vi (L1, L2, L6, L7, L8, L10–L15) + L9 một phần (nhánh bận); L3, L4, L5 chỉ bằng đọc mã (bảng chân trị) vì bị che — có chứng minh che ở mục 4 |
| Dữ liệu không đổi, không bản ghi hỏng, phục hồi sau từ chối | Mục 5 | Có |
| "Xóa" admin cuối | Không có thao tác xóa tài khoản trong sản phẩm: kiểm kê kênh `users:|account:` và API `users` (`e2e-admin-cuoi`: không có remove/delete) | Không có bề mặt để xóa → điều kiện thỏa theo nghĩa "không tồn tại"; nếu sau này thêm thao tác xóa phải thêm lớp bảo vệ và test tương ứng |
| Ngoại lệ đã biết | Khi chưa có thành viên, chủ gõ ĐÚNG mật khẩu có thể `account:disable` để chuyển sang chế độ single (giữ dấu băm; `e2e-admin-cuoi-lop` L15, `e2e-tai-khoan`). Với thành viên đã có thì bị chặn (L10) | Cần chủ sở hữu xác nhận đây không vi phạm tiêu chí |
| CI Windows trên SHA mới, EXE mới dựng, `ci-kiem-goi-san-xuat` trên asar mới | Chưa chạy (mã `src/main.js` thay đổi) | **Chờ** |

Trạng thái đề xuất: **PARTIAL → PASS có điều kiện**. Đề xuất chuyển PASS khi đủ ba điều kiện đóng: (1) CI Windows xanh trên commit chứa thay đổi này (gồm `e2e-admin-cuoi-lop`, `e2e-admin-cuoi-ipc-that` và `ci-kiem-goi-san-xuat` trên asar mới); (2) chủ sở hữu xác nhận "xóa admin cuối" thỏa vì sản phẩm không có thao tác xóa tài khoản, và xác nhận ngoại lệ `account:disable` khi chưa có thành viên; (3) chấp nhận rằng L3/L4/L5 (và nhánh `memberSession` của L9) được bắt bằng bảng chân trị đọc mã nguồn chứ không bằng hành vi IPC, do các lớp che nhau (đã chứng minh ở mục 4). Nếu chủ sở hữu muốn mọi lớp có bằng chứng hành vi riêng, điều kiện đóng là tách `ownerOnly` thành hàm thuần được export (thay đổi mã sản phẩm lớn hơn) — chưa làm theo yêu cầu "giữ thay đổi src tối thiểu".

Đề xuất cập nhật hàng TC-10 (cho người hợp nhất ma trận): thêm vào cột Evidence/Test: `tests/tc10-15-lop-rieng.test.js` (18 test), `scripts/e2e-admin-cuoi-lop.js` (40 kiểm tra), `scripts/e2e-admin-cuoi-ipc-that.js` (16 kiểm tra, HAKQN_TEST_NO_EXTERNAL_OWNER), `tests/goi-san-xuat.test.js` (+2); Actual: nhánh hasExternalOwner=false nay được kiểm qua IPC thật; sửa câu "CHỈ kiểm ở mức mô-đun" và "không với tới được qua IPC" trong cột Giới hạn; ghi Rủi ro: thay đổi `src/main.js` (cổng thử) nên cần EXE mới + CI Windows.

## 7. Phụ lục: chuỗi thay thế của từng đột biến (đã chạy trên bản sao)

- M1–M5: thay `const ownerOnly = () => companyUsers && localAccount && localAccount.mode === 'account' && localAccount.unlocked && !memberSession && !dangDoi;` bằng biểu thức bỏ đúng điều kiện tương ứng.
- M6: thêm `'users:list','users:add','users:setDisabled','users:setRole','users:changePassword'` vào tập `ADMIN` trong `account-permissions.js`.
- M7: xóa dòng `if (memberSession && !allows(sessionRole(), channel)) return forbidden();` trong `handle()`.
- M8: xóa dòng `if (!sessionUnlocked() && !accountChannels.has(channel)) return locked();`.
- M9: xóa dòng `if (memberSession || account.busy || (companyUsers && companyUsers.busy)) return forbidden();`.
- M10: xóa dòng `if (action === 'disable' && companyUsers && (!companyUsers.available || companyUsers.users.length)) return forbidden();`.
- M11: bỏ `'account:disable'` khỏi `singleSensitive`.
- M12a–d: bỏ `actor !== 'admin' ||` ở đầu điều kiện của từng phương thức.
- M13a/b: `if(false && !this.hasExternalOwner ...` ở setDisabled/setRole; M13c: truyền `undefined` thay cho `{hasExternalOwner:false}` (cổng thử luôn tắt).
- M14: bỏ `key(user) === key(reservedName) ||`.
- M15: `if (action !== 'disable' && (...sai mật khẩu hoặc sai tên...))` (disable bỏ qua kiểm tra).
