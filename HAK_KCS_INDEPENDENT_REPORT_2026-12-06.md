# Báo cáo KCS độc lập — FSC 3.9.1, ứng viên ec939ef (nhánh claude/sleepy-cerf-t7f6nu)

Ngày kiểm: 06/12/2026. Người kiểm: KCS độc lập, chỉ đọc mã (không sửa mã nguồn, không commit/push). Máy kiểm: Linux (root), Electron chạy bằng `env -u NODE_OPTIONS`, `xvfb-run`.
Phạm vi commit: d40b7c3 + 9687663 + f74492a + ec939ef (HEAD). Thư mục tạm của KCS: `/tmp/kcs` (ngoài repo). Bản đóng gói thử dựng bằng `electron-builder --linux dir` ra `/tmp/kcs/dist`, không ghi vào repo.

## 0. Kết luận

**KHÔNG kết luận "đủ điều kiện nghiệm thu".** Lý do: còn 1 BLOCKER về bằng chứng (không có CI/Windows cho ứng viên hiện tại), 2 MAJOR, và các mục không thể kiểm trong môi trường này (Windows installer, Google thật).

Điểm tốt đã xác nhận bằng lệnh: logic chặn OAuth đúng với PR #130; bộ cài production không chứa hook QA; HAKR1/HAKRA1 production đang TẮT; toàn bộ test đơn vị và các e2e đã chạy đều đạt.

| Mức | Mã | Tóm tắt |
|---|---|---|
| BLOCKER | B1 | Không có bằng chứng CI/Windows cho ec939ef, f74492a, 9687663; build Windows của d40b7c3 vẫn `in_progress`; ma trận chỉ có 3/210 dòng PASS |
| MAJOR | M1 | `recovery.lock` không có cơ chế dọn khóa mồ côi: tiến trình chết khi đang giữ khóa thì lần mở sau `recover()` ném RECOVERY_BUSY, app `exit(3)` (chỉ khi cổng HAKR1 bật) |
| MAJOR | M2 | Ma trận nghiệm thu không phản ánh bằng chứng thật: 105 dòng cùng một câu "Actual" mẫu, 39/60 dòng RC không có test nào nêu tên ID, bốn ca recovery (TC-33/50/54/56) vẫn ghi BLOCKED dù đã có e2e |
| MINOR | m1–m8 | Xem từng mục bên dưới |

## 1. Hợp nhất OAuth (PR #130, commit 8f58030) — ĐẠT về logic, chưa thấy lỗ hổng

Bằng chứng: `git show 8f58030 -- src/google-auth.js src/main.js ui/` đối chiếu với `src/google-auth.js` và `src/main.js` hiện tại.

Các thành phần của #130 còn đủ:
- `refreshBlocked`: google-auth.js khởi tạo trong constructor; `logout()` đặt true trước `clearRefresh()`. Nếu `clearRefresh()` ném lỗi thì cờ giữ nguyên true, chặn nạp lại.
- `logoutPending()`: tệp `.logout-pending` tồn tại hoặc lỗi lstat khác ENOENT đều tính là đang chặn (đóng-an-toàn). Được dùng ở `loadRefresh`, `saveRefresh`, `status`, `login`, `accessToken`, `migrateLegacyToken`.
- `isCurrent(gen)`: kiểm `aborted`, `generation` và `o.isCurrent()`. Có kiểm sau mỗi `await` (token request, fetchEmail, exportXlsx 3 chỗ).
- main.js: `googleLogoutEpoch` và `activeTask`, kiểm `targetAuth.logoutPending()` trong `syncSheets`, mã `token_storage` không rơi xuống đường công khai, handler `google:logout` không dựng lại `gauth` khi logout lỗi, `googleTask` trả `SESSION_CHANGED` khi epoch đổi.
- UI (`ui/app/17-a-tra-cuu.js`, đã có trong `renderer/index.html`) hiện nút "Thử đăng xuất lại" khi `logoutPending`.

Phần mới hơn của ứng viên so với #130: `resumeAllowed` (không tự nối lại phiên Google khi mở lại app) và nhánh "không ghi được dấu chặn vẫn xóa token, không xóa được thì cắt về 0 byte". Đã đọc từng đường:
- Logout lỗi cả hai bước: token bị cắt 0 byte (giải mã thất bại, `loadRefresh` trả null). Tiến trình sau cũng không nạp được vì `resumeAllowed=false` cho đến khi đăng nhập lại.
- Dấu chặn ghi được nhưng xóa token lỗi: marker còn, `logoutPending=true` ở mọi tiến trình, `login` và `accessToken` bị chặn.
- Callback muộn sau logout: server cục bộ bị `abort()` đóng; nếu còn kịp tới thì `isCurrent(gen)` sai và trả 410 rồi reject. Đổi mã sau logout: `generation` đã tăng nên bỏ, không gọi `saveRefresh`.
- Ghi từ context đã thu hồi: `saveRefresh` kiểm `isCurrent()` đồng bộ ngay trước khi ghi; `abort()` đặt `aborted=true` vĩnh viễn; `googleForWorkspace` dựng instance mới theo context (product, installation, companyId, databaseId, accountId) có hash riêng.

Lệnh đã chạy (đều đạt): `node scripts/test.js` (gồm `tests/google-auth-session.test.js`, `google-auth.test.js`, `google-ca04-05.test.js`); `xvfb-run node scripts/e2e-google-gia-lap.js` → "KẾT QUẢ: ĐẠT"; `e2e-google-ca03.js` (A→B→C→A, `authPrompts=4 tokenRequests=4 exports=4`) → "KẾT QUẢ: ĐẠT".

Điểm lưu ý, không phải lỗ hổng đang khai thác được:
- **m1 (MINOR, lý thuyết):** `login()` chỉ lưu token khi Google trả `refresh_token`. Nếu một lần đăng nhập không có refresh token (Google không trả khi không `prompt=consent`, mà mã luôn gửi `prompt=consent`) thì tệp token cũ của tài khoản trước vẫn còn trên đĩa, và sau 1 giờ `accessToken()` sẽ nạp token cũ đó (vì `resumeAllowed` đã true). Chưa tái hiện được vì cần Google trả thiếu refresh token. Cách chặn đơn giản: khi đăng nhập mới không có refresh token thì xóa tệp cũ.
- **m2 (MINOR):** nếu ghi dấu chặn thất bại giữa chừng (ENOSPC sau khi `wx` đã tạo tệp rỗng), tệp rỗng ở lại và `login` bị chặn đến khi bấm "Thử đăng xuất lại". UI có nút này nên không kẹt, chỉ gây khó chịu.

KHÔNG kiểm được: Google thật (OAuth thật, thu hồi từ phía Google, cấp lại refresh token). Chỉ kiểm bằng máy chủ Google giả `tests/helpers/google-gia-lap.js`.

## 2. Hook QA/test key/bypass không nằm trong bộ cài production — ĐẠT, có một rủi ro cố hữu

Bằng chứng đóng gói thật (không chỉ đọc cấu hình):
- `package.json` `build.files` = `["src/**","renderer/**","package.json"]`; không có `tests/`, `scripts/`, `10_LICENSE_CENTER/`, `docs/`.
- Chạy `npx electron-builder --linux dir -c.npmRebuild=false -c.directories.output=/tmp/kcs/dist` (exit 0), rồi `@electron/asar listPackage app.asar`: 222 mục; thư mục gốc chỉ có `package.json`, `renderer`, `src` (cộng `node_modules`); lọc `tests|scripts|google-gia|10_LICENSE|helpers|e2e` chỉ khớp `node_modules/better-sqlite3/src/util/helpers.cpp` (tên trùng ngẫu nhiên, không phải hook).
- `src/license-policy.json` trong asar: `qa:false`, khóa chính thức, không có `hakr1Enabled` / `hakr1PublicKey`. `node scripts/license-policy.js asar app.asar` → "khóa HAK chính thức SHA-256 d30874bf…, qa=false". `node scripts/license-policy.js check` đạt.
- Điều kiện kích hoạt hook, đều nằm trong `src/main.js`:
  - dòng 31–33: `TEST_ONLY_ENV` (gồm `HAKQN_TEST_GOOGLE_BASE`, `HAKQN_RECOVERY_HAKR1_KEY`, `HAKQN_LICENSE_ENFORCE/ISSUER/PLAIN/MACHINE`, `HAKQN_PHYSICAL_RESTORE_QA`…) bị xóa khi `app.isPackaged`.
  - dòng 317: `gBase = !app.isPackaged && process.env.HAKQN_TEST_GOOGLE_BASE`.
  - dòng 1985: `qaEnvKey = dev && process.env.HAKQN_RECOVERY_HAKR1_KEY`; `qaPolicyKey` đòi `LICENSE_POLICY.qa===true && hakr1Enabled===true`. Khi không có khóa thì `getRecoveryGate()` trả null → HAKR1/HAKRA1 production TẮT.
  - makeLicense: `bypass = qa===true || (dev && ENFORCE!=='1')`; `issuer` và `layMaMay` chỉ đổi khi `dev`.
  - dòng 1536: `physicalRestoreQa` đòi `!app.isPackaged`.
  - `rendererPath` chỉ nhận đường dẫn khi `!app.isPackaged`; `additionalArguments --hakqn-test-hooks` chỉ khi không đóng gói; `smoke` kiểm `testEnvOff` và `noTestHooks` khi đóng gói.
- CI build-windows.yml: dòng 154 dựng bản QA (`license-policy.js qa`) để thử cài; dòng 466–470 trả về `official`, chạy `check` và `asar`, so asar bản QA với bản phát hành bằng `ci-compare-asar.js` (chặn nếu khác ngoài `license-policy.json`).

Thử tìm đường bypass thật:
- Biến môi trường còn lại mà không bị xóa khi đóng gói: `HAKQN_USERDATA`, `HAKQN_DB`, `HAKQN_SMOKE*`, `HAKQN_DS_LOI`. Không cái nào bỏ qua giấy phép; `HAKQN_DS_LOI=thoat` chỉ trả lời hộp thoại "Thoát". Xem m3.
- Chạy thử file thực thi đóng gói trên Linux với `HAKQN_LICENSE_ENFORCE=0 HAKQN_LICENSE_ISSUER=… HAKQN_LICENSE_PLAIN=1 HAKQN_TEST_GOOGLE_BASE=… HAKQN_RECOVERY_HAKR1_KEY=… HAKQN_SMOKE=…`: ứng dụng mở nhưng không ghi được `smoke.json` trong 90 giây và tự dừng do timeout. Không đủ để kết luận "đã xóa biến" qua smoke (môi trường Linux không có safeStorage/keyring đầy đủ), nên mục này dựa vào đọc mã và kiểm asar, không dựa vào lần chạy đó.
- **m3 (MINOR):** `HAKQN_SMOKE`, `HAKQN_SMOKE_PHASE` không nằm trong `TEST_ONLY_ENV` và không bị chặn bởi `!isPackaged`; `smoke()` pha `create` gọi `store.save()` ghi chủ rừng thử "CHỦ RỪNG THỬ NGHIỆM". Cần có `store` mở nên cần người đã qua cổng giấy phép/đăng nhập; không phải bypass, nhưng là đường ghi dữ liệu không qua giao diện nếu máy người dùng lỡ có biến này. Nên đưa vào danh sách xóa khi đóng gói hoặc chỉ cho phép khi có cờ build.
- **m4 (MINOR, rủi ro cố hữu):** `license-policy.json` nằm trong `app.asar` không ký (`signAndEditExecutable:false`, không dùng asar integrity/fuses). Ai sửa được asar trên máy mình có thể đặt `qa:true` (bỏ kiểm tra giấy phép) hoặc thêm `hakr1Enabled` với khóa của họ. Tương tự việc thay khóa công khai trong mã: bản chất giấy phép offline, không phải lỗi riêng của đợt này, nhưng nên ghi vào rủi ro chấp nhận và cân nhắc asar integrity.
- **m5 (MINOR):** `tests/hook-google-khong-dong-goi.test.js` chỉ kiểm bằng regex trên mã nguồn và `package.json`; không mở asar. Kiểm asar thật ở trên là bằng chứng mạnh hơn; nên đưa việc liệt kê asar vào CI.

KHÔNG kiểm được: bộ cài NSIS trên Windows (không có runner Windows); chạy bản đóng gói đủ pha smoke trên Windows.

## 3. Recovery (HAKR1/HAKRA1) — logic giao thức tốt; một lỗi vận hành; e2e có assertion yếu

Lệnh đã chạy:
- `env -u NODE_OPTIONS xvfb-run -a node scripts/e2e-recovery-qa.js` → 20/20 dòng "ĐẠT", 0 "LỖI", "Tất cả đạt", exit 0 (TC-33, 50, 54, 56).
- `env -u NODE_OPTIONS node --test tests/recovery-*.test.js tests/hakr1.test.js` → 14 pass, 0 fail.
- `node scripts/test.js` toàn bộ → tests 1180, pass 1178, fail 0, skipped 2 (hai ca chmod 000/NO_PERMISSION bị bỏ vì chạy bằng root; commit ec939ef nói đã chuyển sang chạy bằng user thường trong workflow, KCS chưa chạy workflow đó).

`src/hakr1.js`:
- Request/response chuẩn tắc JSON, khóa đúng tập trường (`assertExactKeys`), `requestHash` ràng buộc, kiểm `kid` với khóa ghim, kiểm product, machine, installationId, requestId, scope (cả hai chiều với request và context), miền chữ ký `hak-recovery-response-v1\n`, Ed25519.
- TTL: yêu cầu chờ 24 giờ, phản hồi 15 phút, grant 5 phút, lệch đồng hồ 60 giây; `grantExpiresAt = min(now+300, request.expiresAt, resp.expiresAt+skew)`.
- Replay: `spent/<requestId>` và `spent-resp/<responseId>` ghi sau commit; `authorize` xóa `pending` ngay khi chấp nhận nên phát lại lần hai gặp `RECOVERY_NO_PENDING`.

`src/recovery-grant.js`: journal PREPARED→VERIFIED→STAGED→COMMITTING→COMMITTED→CLEANED, snapshot mã hóa kèm hash, kiểm toán bắt buộc trước commit, `recover()` lăn lại/ lăn tới theo trạng thái, đồng hồ có neo bền (`requireClockAnchor`). Đây là thiết kế đúng. Có test: crash trước commit, sau COMMITTED, journal hỏng, audit lỗi, thiếu neo đồng hồ (`tests/recovery-grant.test.js` dòng 129, 167, 184, 223); hakr1.test.js dòng 97–109 kiểm phản hồi bị ký sai phạm vi (kind, mst, databaseId, accountId) — vậy cách ly phạm vi được kiểm ở mức đơn vị.

Adapter FSC trong `10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html`: SHA-256 thực tế `0cc26712…f751e` khớp `RECOVERY_QA_INTEGRATION.md`. Có `'com.hakgroup.hakqn': {kind:'FSC', scopes:['COMPANY_ADMIN','INSTALL_ADMIN']}`, `fscMst`/`fscAccount` khớp `normalizeScope`, dùng `createdAt` và hash JSON chuẩn tắc, miền chữ ký đúng, `validateQaVault` từ chối khóa QA trùng khóa production (`prodX`). Phát hành QA đã được e2e dùng thật (HTML trong Chromium ký, app Electron xác minh).

**M1 (MAJOR, chỉ khi bật cổng HAKR1):** khóa `recovery.lock` được tạo bằng `openSync(..., 'wx')` (`recovery-grant.js` dòng 141–175) và chỉ bị xóa trong `finally`. Không có kiểm tra tiến trình còn sống hay hết hạn. Kịch bản tái hiện: tiến trình chết (mất điện, kill) trong `reset()` đang giữ khóa, trạng thái journal là COMMITTING hoặc sau đó. Lần mở sau, `main.js` dòng 2550–2560 gọi `gate.recover()`, nó cũng gọi `withLock` → `EEXIST` → ném `RECOVERY_BUSY` → app hiện "Nhật ký khôi phục mật khẩu bị hỏng" và `app.exit(3)`. Đã tái hiện bằng `/tmp/kcs/stale.js`: tạo `recovery.lock` mồ côi và journal COMMITTING, `recover()` ném `RECOVERY_BUSY Recovery transaction already in progress`. Hậu quả: chính tình huống journal sinh ra để xử lý lại không phục hồi được và app không mở cho đến khi xóa tay `recovery.lock`. Production không ảnh hưởng vì cổng TẮT; nhưng phải sửa trước khi bật HAKR1 hoặc cutover (kiểm pid/hết hạn khóa trong `recover()`, hoặc để `recover()` chạy trước và coi khóa mồ côi là của tiến trình đã chết).

Đánh giá assertion của `scripts/e2e-recovery-qa.js` (có thực chất không):
- Phần lớn thực chất: yêu cầu có đúng product/scope/MST/databaseId; credential A giữ nguyên byte (`before.equals(...)`); phản hồi issuer HTML thật; phát lại bị từ chối; đăng nhập bằng mật khẩu mới thành công (chờ `#side`, ném lỗi nếu không); hết hạn thì `license.status().valid===false` và `owners.list().ok===false`, `loadSync().ok===false`.
- **m6 (MINOR):** dòng 139 `ok('...lockout được xóa, đăng nhập mật khẩu mới...', true)` là biểu thức luôn đúng. Giá trị thật nằm ở `waitForSelector('#side')` ngay trước (ném lỗi nếu thất bại), nên không tạo kết quả sai nhưng dòng "ĐẠT" không tự chứng minh gì.
- **m6b (MINOR):** dòng 137 và 154 ("mật khẩu cũ không còn dùng được", "Install Admin cũ bị từ chối") chỉ kiểm phần tử `#side`/`#installLock` vắng mặt sau `sleep(500)`. Nếu đăng nhập chậm hơn 500 ms thì có thể đạt giả. Lần đăng nhập mật khẩu mới ngay sau đó chứng minh phía thuận nên rủi ro thấp.
- **m6c (MINOR):** TC-33 ("phản hồi công ty B/DB khác bị từ chối") dùng `wireTuPhamVi` tạo yêu cầu bằng một `RecoveryGrant` và máy/installationId ngẫu nhiên khác, nên bị từ chối vì `requestHash`/`requestId` không khớp yêu cầu đang chờ của app, chưa chứng minh riêng kiểm phạm vi. Phạm vi được kiểm riêng ở `tests/hakr1.test.js` 97–109, nên tổng thể vẫn có độ phủ; nhưng tên ca e2e nói nhiều hơn điều nó chứng minh. Thông báo lỗi không được in khi đạt, nên không phân biệt được lý do.

Xác nhận HAKR1/HAKRA1 production TẮT: `getRecoveryGate()` trả null khi không có `HAKQN_RECOVERY_HAKR1_KEY` (chỉ dev) và không có `qa:true + hakr1Enabled` trong policy; policy trong asar `qa:false` không có `hakr1Enabled`. Ngoài ra `installStatus().recoveryQa = !!getRecoveryGate()` sẽ là false ở production.

KHÔNG kiểm được: issuer với vault/khóa production thật; thiết bị Windows đã kích hoạt; kiểm "mất tiến trình" ở mức tiến trình Electron thật cho recovery (chỉ kiểm ở mức đơn vị bằng journal giả).

## 4. `scripts/e2e-het-han-giua-phien.js` — thực chất, một assertion yếu

Đã chạy: `env -u NODE_OPTIONS xvfb-run -a node scripts/e2e-het-han-giua-phien.js` → 6/6 "ĐẠT", "Tất cả đạt".
- Thực chất: dùng khóa thử ký giấy phép hết hạn sau ~75 giây; ghi thật `window.hak.save()` trước hạn thành công; sau hạn (app vẫn mở) `save` trả `ok:false`, `loadSync` trả `ok:false`; sau khi đóng app, đọc tệp SQLite thấy chuỗi `truoc-han-` và không thấy `sau-han-`. Việc chuỗi trước hạn có trong tệp chứng tỏ đường ghi thật hoạt động nên kết quả "không có sau-han" không tầm thường.
- **m7 (MINOR):** assertion "SQLite không đổi một byte" (`sha(dbFile) === sauGhi`) yếu vì store dùng `journal_mode = WAL` (`store.js` dòng 196): ghi bị chấp nhận vào `-wal` sẽ không đổi tệp chính. Assertion cuối sau khi đóng app (checkpoint) bù được. Nên băm cả `-wal`.
- Không kiểm các IPC ghi khác ngoài `db:save`; ca chỉ đại diện cho một kênh ghi.

## 5. Ma trận HAK_ACCEPTANCE_MATRIX.md — nhiều dòng thiếu bằng chứng riêng, không có PASS giả

Cấu trúc: 210 dòng (12 cột): 3 PASS, 190 PARTIAL, 17 BLOCKED. Kiểm tự động toàn bộ: mọi đường dẫn `scripts|tests|src|ui|docs|10_LICENSE_CENTER` được nêu đều tồn tại (0 thiếu); 7 SHA khác nhau đều là commit thật trong repo; không dòng nào thiếu SHA.

Ba dòng PASS và kiểm chứng (đều có bằng chứng thật):
| Dòng | Kiểm |
|---|---|
| TC-02 | SHA 5050d7b có trong lịch sử; `gh api actions/runs/47036902331` → head_sha trùng, `success`; job 144015360477 `build` success; artifact `e2e-report-5050d7b…` (15688314275) tồn tại, chưa hết hạn; `scripts/e2e-congty-giayphep.js` tồn tại |
| TC-27 | cùng run/job; artifact `HAKQN-Setup-5050d7b…` (15688907920) tồn tại |
| TC-38 | `tests/database-lease.test.js` tồn tại, hai tiến trình; job unit success; đã chạy lại trong `node scripts/test.js` đạt |

Hạn chế của ba dòng PASS: bằng chứng ở 5050d7b (03/12), cách HEAD nhiều commit; chính dòng TC-27 ghi "Tiếp tục xác nhận build ở HEAD mới". Không có dòng PASS nào thiếu bằng chứng (danh sách dòng PASS thiếu bằng chứng: **không có**).

Đối chiếu tự động cả 210 dòng (đường dẫn, SHA) và đọc tay mẫu ≥28 dòng PARTIAL/BLOCKED/PASS (TC-01, 02, 27, 33, 38, 50, 54, 56, 61, 64; LC-01, 02, 18, 25–33 mẫu liên tiếp, 39, 48; RC-01, 20, 31, 50, 56): kiểm SHA, tệp test, số đếm "N/N". Kết quả chạy lại các e2e được nêu số:
- e2e-ux01-isolation (TC-01 nêu 22/22): chạy lại → "ĐẠT TOÀN BỘ", exit 0. Số assertion tĩnh trong mã ≈ 20 (ước lượng bằng regex, không khẳng định khớp 22).
- e2e-capphep-html (nêu 16/16): chạy lại, exit 0, 6 dòng đạt cuối cùng hiển thị.
- e2e-capphep (nêu 57/57): chạy lại, exit 0.
- `node scripts/test.js`: 1180 test, 1178 đạt, 0 lỗi, 2 bỏ qua (ma trận ghi 1148/1152 ở c65c110, nay lớn hơn do bổ sung test).

Phát hiện về chất lượng bằng chứng:
- **M2a (MAJOR):** cột "Actual" của 105 dòng PARTIAL (TC-05…TC-16…, LC-01…LC-48…) cùng một câu "SQLite binding/preflight added; integration and CI pending." và 46 dòng khác cùng câu "Tầng QA/unit/Chromium E2E đạt trên c65c110…". Cột "Test" của toàn bộ LC-01…LC-48 liệt kê cùng ba bộ test (e2e-capphep, e2e-capphep-html, tests/capphep*). Câu "Actual" không phải mô tả kết quả của từng tiêu chí, nên ma trận không cho phép truy ngược từng tiêu chí tới một assertion cụ thể.
- **M2b (MAJOR):** 60 dòng RC: 39 dòng (RC-01…19, 23–25, 28, 31, 32, 35–37, 39–41, 45–47, 50, 56, 58–60) không có ID `RC-nn` nào xuất hiện trong bất kỳ tệp test/script; chỉ 3 khối test có tên RC-… (rc01-rc60.test.js dòng 69, 123, 165). Cột "Actual" ghi "Tầng QA/unit/Chromium E2E đạt" cho chúng; một phần có thể được phủ gián tiếp bởi hakr1.test.js / recovery-grant.test.js nhưng không được chỉ ra ID↔assertion. Đây là khoảng trống bằng chứng, chưa phải PASS giả (tất cả đang PARTIAL).
- **M2c:** bốn dòng TC-33, TC-50, TC-54, TC-56 và LC-18…LC-24, LC-39, RC-51…56 ghi BLOCKED ("Chưa có đặc tả và phê duyệt HAKR1") ở c65c110, trong khi nay đã có `scripts/e2e-recovery-qa.js` chạy đạt. Ma trận chưa cập nhật (không nâng trạng thái là đúng thận trọng, nhưng bằng chứng mới không được ghi nhận, nên ma trận không khớp thực trạng).
- 189/210 dòng cố định ở SHA c65c110 (cũ); chỉ 21 dòng có SHA mới hơn. Mọi kết quả "local Win11" (171 dòng ghi "46895234049/build + local Win11") không có log trong repo để KCS kiểm chứng; run 46895234049 tồn tại nhưng không kiểm chứng được phần "local Win11".
- **B1 (BLOCKER):** `gh api commits/<sha>/check-runs` cho ec939ef, f74492a, 9687663 trả rỗng (không có CI); với d40b7c3: hai run "Build Windows installer" (47612053877, 47612061040) vẫn `in_progress` (job `build`), chỉ hai job Ubuntu (chất lượng mã, bố cục Word) `success`. Run gần nhất có kết luận đủ trên nhánh PR #123: d1e54e8 trên nhánh `test/google-no-auto-resume` (success), 2f69c99 trên `chatgpt/fsc-v33-backup-journal` (success). Vì vậy ứng viên cuối không có Windows build/installer/e2e Windows đã hoàn tất, trong khi ma trận cần "Windows candidate và KCS" cho hầu hết tiêu chí.

## 6. Cơ sở dữ liệu (datamove, journal thay thế, database lease, drain) — chưa tìm thấy lỗi mất dữ liệu tái hiện được

Phạm vi đọc: `src/datamove.js` toàn bộ (relocate, replaceDatabase, recoverReplaceJournal, recoverInterruptedLocked), `src/database-lease.js`, đường drain trong `main.js` (`drainingCompany`, `businessInFlight`, `restoreSqliteQa`, `CHAN_DOI`).

Nhận định:
- `database-lease.js` dùng khóa OS của SQLite (`BEGIN IMMEDIATE` giữ cho đến khi đóng), không xóa tệp khóa; không có lỗi "khóa mồ côi" như M1 vì khóa tự nhả khi tiến trình chết. `handoff`/`retain` đếm tham chiếu đúng.
- `replaceDatabase`: stage có băm, journal v2 có checksum và kiểm cấu trúc chặt, xác minh Registry, rollback theo `published`/`retired`, recovery phân biệt committed/uncommitted theo băm tệp sống và tệp đã đổi tên tạm. Journal ghi `retired` theo danh sách tệp tồn tại lúc ghi journal (kể cả `-wal`), còn đường commit chỉ đổi tên tệp còn tồn tại sau `store.close()`; phục hồi bỏ qua tệp vắng mặt (`!regularFile(rp) continue`), nên không lỗi.
- `relocate`: chỉ lưu đường dẫn mới sau khi mở DB mới và `integrity_check`; bản dự phòng có kiểm đếm bản ghi trước khi ghi đè.
- Đường `replaceDatabase` từ giao diện (`restoreSqliteQa`) chỉ hoạt động khi `HAKQN_PHYSICAL_RESTORE_QA=1` và `!app.isPackaged` (main.js dòng 1536): **không chạm được ở bản production**; nên rủi ro mất dữ liệu ở đường này không ảnh hưởng người dùng cuối hiện tại. Khi bật sau này thì đường này đòi `businessInFlight===1` và đặt `drainingCompany` đúng.
- **Ghi chú không phải lỗi đã tái hiện:** sau lần thay thế thất bại giữa chừng khi `store` đã đóng, caller dựa vào `error.rolledBack` để mở lại; nếu rollback thất bại thì đặt `dataIssue='RESTORE_RECOVERY_REQUIRED'` (đóng-an-toàn). Hợp lý.
- **m8 (MINOR):** `recoverInterruptedLocked` chỉ dọn tệp `*.thay-*` khi đích vắng mặt; sau crash giữa lúc commit cấu hình và dọn tệp cũ, tệp `hakqn.sqlite*.thay-<stamp>` của lần `relocate` có thể còn lại vô thời hạn (tốn dung lượng, không mất dữ liệu).

Các test liên quan đã chạy trong `node scripts/test.js` đạt: datamove, database-lease, database-lease-extended, backup-journal, granular-restore, company-journal, congty-* (crash tại settings/committed...). KCS không viết kịch bản crash mới ngoài M1.

KHÔNG kiểm được: hành vi khóa SQLite trên ổ mạng/OneDrive/Windows; mất điện thật; ca NO_PERMISSION khi chạy user thường.

## 7. Những gì KCS KHÔNG kiểm được (không ghi PASS)

- Bộ cài NSIS Windows: cài, gỡ, nâng cấp 3.9.0 → 3.9.1, shortcut, `build/installer.nsh`, `-WX` ở HEAD. Không có runner Windows; CI Windows của ứng viên cuối chưa hoàn tất.
- Google thật: OAuth Desktop, thu hồi quyền ở Google, quota thật. Chỉ kiểm bằng máy chủ giả.
- Issuer/vault/khóa production và thiết bị Windows đã kích hoạt cho recovery.
- DPAPI / `safeStorage` thật trên Windows (test dùng `HAKQN_LICENSE_PLAIN=1`).
- Chạy bản đóng gói đủ pha smoke (thử trên Linux không hoàn tất, xem mục 2).
- Hai ca chmod 000/NO_PERMISSION (chạy bằng root nên bị bỏ qua).
- Số "local Win11" trong ma trận (171 dòng).

## 8. Điều kiện cần trước khi có thể xét nghiệm thu

1. Có Windows CI hoàn tất (build, cài/gỡ/nâng cấp, e2e) cho đúng HEAD ứng viên, kèm liệt kê `app.asar` và `license-policy.js asar` trên bản Official (B1).
2. Cập nhật ma trận: mô tả "Actual" riêng cho từng tiêu chí, ánh xạ ID RC-xx ↔ tên test/assertion cho 39 dòng RC chưa có, ghi nhận bằng chứng recovery mới cho TC-33/50/54/56 và LC-18…24 (M2).
3. Nếu có kế hoạch bật HAKR1: sửa M1 và bổ sung ca kiểm "khóa mồ côi" trước khi bật.
4. Xử lý hoặc chấp nhận bằng văn bản các MINOR m1–m8.

Tệp phụ KCS (ngoài repo): `/tmp/kcs/e2e-recovery.log`, `/tmp/kcs/npmtest.log`, `/tmp/kcs/e2e-multi.log`, `/tmp/kcs/stale.js`, `/tmp/kcs/builder.log`.
