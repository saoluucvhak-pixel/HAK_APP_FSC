# Nhiều công ty trên một máy — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Máy dùng được nhiều công ty: chọn thư mục dữ liệu trong Setup, chọn công ty khi mở app, đổi công ty trong app, và tạo dữ liệu mới (chọn thư mục) khi nhập giấy phép của công ty chưa có.

**Architecture:** Thêm danh sách công ty `companies.json` (userData) do module thuần `src/congty-ds.js` quản lý. Mỗi công ty có file giấy phép `license-<mst>.haklic` và một thư mục dữ liệu riêng. `settings.json` vẫn là nguồn cho `Settings.resolve`: khi kích hoạt công ty nào thì ghi `dataDir` và các thư mục sao lưu của công ty đó vào `settings.json`, nên toàn bộ code đọc `Settings.resolve` hiện có không phải sửa. Giấy phép KHÔNG có thông tin công ty giữ nguyên hành vi một-công-ty cũ.

**Tech Stack:** Electron, better-sqlite3, NSIS (electron-builder), `node:test` chạy bằng Electron (`npm test`), e2e Playwright-Electron (`scripts/e2e-*.js`).

**Spec:** `docs/superpowers/specs/2026-11-30-nhieu-cong-ty-design.md`

## Global Constraints

- Không đổi `LICENSE_PRODUCT = 'com.hakgroup.hakqn'`, chữ ký/định dạng giấy phép, cấu trúc SQLite (không thêm migration).
- Giữ `lechCongTyCuaStore`: dữ liệu công ty này không được gắn với giấy phép công ty khác.
- Cổng cấp phép đứng trước mọi kênh IPC: chỉ kênh `license:*` và `congty:*` (chọn/tạo công ty, không trả dữ liệu hồ sơ) gọi được khi chưa có giấy phép hợp lệ.
- Ghi file cấu hình nguyên tử (file tạm + `rename`), như `Settings.save`.
- Thông báo cho người dùng bằng tiếng Việt, nêu cụ thể nguyên nhân và đường dẫn.
- MST chuẩn hóa bằng `CongTyGp.chuanMst` (chỉ chữ số, 10 hoặc 13 số); không xóa dữ liệu cũ khi chuyển đổi.
- Phiên bản lên `3.9.0` (`package.json`) và thêm mục vào `CHANGELOG.md`.

## Review Focus

- Hai công ty cùng trỏ một thư mục dữ liệu: phải từ chối khi tạo/đổi thư mục (tránh ghi chồng dữ liệu).
- Thư mục dữ liệu của công ty nằm trên USB đã rút: màn chọn báo "thiếu thư mục", KHÔNG tự tạo dữ liệu trống hay chuyển sang mặc định.
- `companies.json` hỏng hoặc cắt dở: giữ bản `.bad`, không làm mất giấy phép đã lưu, vẫn thêm được công ty.
- Đổi công ty khi đang đổi thư mục dữ liệu (`relocating`) hoặc đang sao lưu: chặn có thông báo, không đóng Store giữa chừng.
- Thư mục sao lưu tùy chỉnh của công ty A không bị công ty B dùng; giấy phép hết hạn của A không chặn mở B.

---

### Task 1: Danh sách công ty (`src/congty-ds.js`)

**Files:**
- Create: `src/congty-ds.js`
- Test: `tests/congty-ds.test.js`

**Interfaces:**
- Produces (module thuần Node, không import Electron):
  - `FILE = 'companies.json'`
  - `tenFileGiayPhep(mst: string) -> string` → `'license-<mst chuẩn hóa>.haklic'`; ném lỗi nếu MST không 10/13 số.
  - `docDs(dir: string) -> {v: 1, active: string, items: Item[], hong: boolean}`; file thiếu → rỗng; JSON hỏng → copy sang `companies.json.bad` (nếu chưa có), trả rỗng với `hong: true`.
  - `ghiDs(dir, ds) -> void` (nguyên tử; chỉ ghi `v, active, items`).
  - `them(ds, item: {mst, ten, dataDir, licenseFile, caiDat?}) -> ds` — mới (không đổi `ds` gốc). Ném `Error` có `code`: `'TRUNG_MST'` nếu MST đã có, `'TRUNG_THU_MUC'` nếu `path.resolve(dataDir)` trùng (so không phân biệt hoa/thường trên Windows, xét `process.platform`) thư mục của mục khác.
  - `tim(ds, mst) -> Item | null`
  - `capNhat(ds, mst, patch: Partial<Item>) -> ds` (cùng kiểm tra `TRUNG_THU_MUC` khi đổi `dataDir`).
  - `datHoatDong(ds, mst, nowIso: string) -> ds` (đặt `active`, `lastUsed`).
  - `trangThai(item, dir: string) -> {thuMuc: 'ok'|'THIEU_THU_MUC'|'THIEU_FILE', giayPhep: 'ok'|'THIEU'}` (dùng `fs`; `dir` = userData chứa file giấy phép).
  - `Item = {mst: string, ten: string, dataDir: string, licenseFile: string, lastUsed: string, caiDat: {backupDirSql: string, backupDirJson: string, backupDir2: string}}`; `dataDir === ''` nghĩa là thư mục mặc định (userData).

- [ ] **Step 1: Write the failing tests** in `tests/congty-ds.test.js` (mẫu `tests/congtygp.test.js`: `node:test`, thư mục tạm `tmp(t)`):
  - `docDs` thư mục trống → `{items: [], active: '', hong: false}`.
  - `ghiDs` rồi `docDs` trả lại đúng; không còn file `.tmp` trong thư mục.
  - `them` hai lần cùng MST (`'4001234567'` và `' 400 123 4567 '`) → ném `code === 'TRUNG_MST'`; `them` hai MST khác cùng `dataDir` → `'TRUNG_THU_MUC'`; hai mục `dataDir: ''` (cùng mặc định) cũng bị `'TRUNG_THU_MUC'`.
  - `them` với MST `'12345'` → ném lỗi (không phải 10/13 số).
  - `tenFileGiayPhep('4001234567-001') === 'license-4001234567001.haklic'`.
  - `docDs` với `companies.json` nội dung `{"v":1,` → `hong === true`, `items` rỗng, file `companies.json.bad` tồn tại, gọi lần hai không ghi đè `.bad`.
  - `trangThai` với `dataDir` không tồn tại → `thuMuc: 'THIEU_THU_MUC'`; thư mục có nhưng không có `hakqn.sqlite` → `'THIEU_FILE'`; không có file giấy phép → `giayPhep: 'THIEU'`.
  - `datHoatDong` đặt `active` và `lastUsed` và không đổi `ds` đầu vào (so sánh sâu trước/sau).
- [ ] **Step 2: Run to verify it fails.** Run: `npm test` (hoặc `ELECTRON_RUN_AS_NODE=1 npx electron --test tests/congty-ds.test.js`). Expected: FAIL, `Cannot find module '../src/congty-ds'`.
- [ ] **Step 3: Implement `src/congty-ds.js`** theo Interfaces. Dùng `CongTyGp.chuanMst` cho MST; ghi nguyên tử như `Settings.save`.
- [ ] **Step 4: Run to verify it passes.** Run: lệnh ở Step 2. Expected: tất cả PASS.
- [ ] **Step 5: Commit**
```bash
git add src/congty-ds.js tests/congty-ds.test.js
git commit -m "Danh sách công ty trên máy (companies.json): thêm, tìm, chống trùng MST/thư mục"
```

---

### Task 2: Giấy phép theo từng công ty (`GiayPhep` nhận tên file, đổi tên file)

**Files:**
- Modify: `src/giayphep.js` (constructor, thêm `doiTenFile`)
- Test: `tests/giayphep-ten-file.test.js`

**Interfaces:**
- Consumes: `tests/helpers/hak-issuer.js` (`taoKhoaThu`, `maPhanHoi`, `taoFile`, `b64`) như `tests/capphep.test.js`.
- Produces: `new GiayPhep({..., fileName?: string})` (mặc định `FILE_NAME`); `giayPhep.doiTenFile(fileName: string) -> void` đổi `this.file` và `rename` file đã lưu sang tên mới trong cùng `dir` (nếu file đích đã có thì thay thế; tên chỉ được là tên file, không có dấu phân cách đường dẫn, kết thúc `.haklic`); `giayPhep.fileName -> string`.

- [ ] **Step 1: Write the failing test** (`tests/giayphep-ten-file.test.js`): kích hoạt thành công bằng `taoYeuCau`/`nhan` với `protect`/`unprotect` là hàm đồng nhất → file `license.haklic` có; `doiTenFile('license-4001234567.haklic')` → file cũ mất, file mới có, `kiemTra()` trên một `GiayPhep` mới với `fileName` đó trả `valid === true`; `doiTenFile('../x.haklic')` và `doiTenFile('a.txt')` ném lỗi; hai `GiayPhep` khác `fileName` cùng `dir` không thấy giấy phép của nhau (`kiemTra` của cái chưa có file trả `code === 'MISSING'`).
- [ ] **Step 2: Run to verify it fails.** Expected: FAIL (`doiTenFile is not a function`).
- [ ] **Step 3: Implement** `fileName` trong constructor và `doiTenFile` trong `src/giayphep.js`; `luu` dùng `this.file`.
- [ ] **Step 4: Run** `npm test` → PASS (kể cả `tests/capphep.test.js` hiện có).
- [ ] **Step 5: Commit**
```bash
git add src/giayphep.js tests/giayphep-ten-file.test.js
git commit -m "Giấy phép: tên file theo công ty và đổi tên file sau kích hoạt"
```

---

### Task 3: Khởi động theo danh sách công ty + chuyển đổi máy cũ (`src/main.js`)

**Files:**
- Modify: `src/main.js` (`makeLicense`, `app.whenReady`, `openStore` liên quan, thêm `kichHoatCongTy`)
- Create: `src/congty-chuyen.js` (thuần Node: logic chuyển đổi máy cũ và áp cài đặt)
- Test: `tests/congty-chuyen.test.js`

**Interfaces:**
- Consumes: Task 1 (`docDs`, `ghiDs`, `them`, `tim`, `datHoatDong`, `capNhat`, `tenFileGiayPhep`), Task 2 (`fileName`, `doiTenFile`), `Settings.load/save`, `CongTyGp.docCauHinh`.
- Produces (`src/congty-chuyen.js`):
  - `chuyenMayCu(userDir: string, congTy: {mst: string, ten: string}, nowIso: string) -> {da: boolean}`: nếu CHƯA có `companies.json` và có `license.haklic`, tạo mục với `dataDir` lấy từ `Settings.load(userDir).dataDir`, `licenseFile = tenFileGiayPhep(mst)`, `caiDat` lấy từ settings hiện tại, đặt `active`; ghi `companies.json`; KHÔNG đổi tên file giấy phép ở đây (main đổi tên bằng `doiTenFile` sau khi `kiemTra()` đạt, rồi giữ bản `license.haklic.bak`). Gọi lần hai trả `{da: false}`.
  - `ganCaiDat(userDir: string, item: Item) -> void`: ghi `dataDir` và ba thư mục sao lưu của `item` vào `settings.json` (giữ các trường khác).
  - `luuCaiDatHienTai(ds, userDir: string, mst: string) -> ds`: đọc `settings.json` hiện tại, lưu ba thư mục sao lưu vào `caiDat` của mục `mst`.
- Produces (`main.js`): `makeLicense(fileName?: string) -> GiayPhep`; `kichHoatCongTy(mst: string) -> {ok: boolean, error?: string}`: lưu cài đặt công ty đang dùng, `ganCaiDat` của công ty đích, `license = makeLicense(item.licenseFile)`, `await license.kiemTra()`, `datHoatDong`, ghi `companies.json`; KHÔNG mở dữ liệu (nơi gọi gọi `openStore()`/tải màn hình).

- [ ] **Step 1: Write the failing tests** (`tests/congty-chuyen.test.js`): máy cũ (`license.haklic` + `settings.json` có `dataDir: D` và `backupDirSql: B`) → `chuyenMayCu` tạo đúng một mục `{dataDir: D, caiDat.backupDirSql: B}`, `active` = MST; gọi lại → `{da: false}` và không đổi file; không có `license.haklic` → `{da: false}`; `ganCaiDat` ghi `dataDir` của công ty đích và không làm mất `remindDays`; `luuCaiDatHienTai` rồi `ganCaiDat` sang công ty khác rồi quay lại → `backupDirSql` của công ty đầu về đúng, và công ty thứ hai không thấy `backupDirSql` của công ty đầu.
- [ ] **Step 2: Run to verify it fails.** Expected: FAIL (`Cannot find module '../src/congty-chuyen'`).
- [ ] **Step 3: Implement `src/congty-chuyen.js`** theo Interfaces.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Wire `src/main.js`.** Trong `app.whenReady` trước `license.kiemTra()`: đọc `docDs(userData)`; nếu chưa có danh sách thì tạo `license = makeLicense()` (tên cũ), `kiemTra()`, và nếu hợp lệ + `CongTyGp.docCauHinh(license.config).ok` thì `chuyenMayCu` rồi `doiTenFile(item.licenseFile)` (lỗi đổi tên chỉ ghi log, giữ chạy). Nếu có danh sách và `active` hợp lệ thì `license = makeLicense(tim(ds, active).licenseFile)` và `kiemTra()`. Giấy phép không có thông tin công ty: giữ nguyên luồng cũ (không dùng danh sách). `kichHoatCongTy` như Interfaces. Sửa `licenseChannels` thành `license:*` + `congty:ds`, `congty:chon`, `congty:taoMoi`, `congty:thuMucMoi` (các kênh này chỉ làm việc với danh sách và giấy phép, không đọc hồ sơ).
- [ ] **Step 6: Run** `npm test` và `node scripts/e2e-all.js congty-giayphep capphep --bail` (xvfb tự dùng) → PASS (luồng một công ty cũ không đổi).
- [ ] **Step 7: Commit**
```bash
git add src/congty-chuyen.js tests/congty-chuyen.test.js src/main.js
git commit -m "Khởi động theo danh sách công ty; chuyển đổi máy đã kích hoạt bản cũ"
```

---

### Task 4: Kích hoạt công ty mới và tạo dữ liệu theo giấy phép (`license:submit`, màn kích hoạt)

**Files:**
- Modify: `src/main.js` (`license:submit`, thêm `congty:taoMoi`, `congty:thuMucMoi`, đối số `--hakqn-data-dir=`), `src/preload.js`, `renderer/kichhoat.html`, `renderer/kichhoat.js`, `renderer/kichhoat.css`
- Test: `scripts/e2e-nhieu-cong-ty.js` (tạo ở task này, mở rộng ở Task 5), đăng ký trong `SUITES` của `scripts/e2e-all.js`

**Interfaces:**
- Consumes: Task 1–3.
- Produces:
  - `window.hak.congTy.thuMucMoi() -> {ok, canceled?, dir?, error?}` (mở hộp chọn thư mục qua `pickFolder`, kiểm tra `Settings.checkFolder` và `Settings.checkSpace(dir, 0)`).
  - `window.hak.congTy.taoMoi(dir: string) -> {ok, error?}`: tạo `hakqn.sqlite` trống tại `dir/<MST>` (thư mục con tạo mới), `ganVaoStore`, thêm vào danh sách, đổi `license.doiTenFile(...)`, `kichHoatCongTy`, mở dữ liệu. Chỉ chạy khi có giấy phép vừa nhận (`license.valid`) mà MST chưa có trong danh sách.
  - `license:submit` trả thêm `moi: {mst, ten, thuMucMacDinh}` khi giấy phép nhận được có công ty mà MST chưa có trong danh sách (hoặc danh sách đang trống), thay cho việc tự mở dữ liệu; nếu MST đã có thì cập nhật giấy phép của mục đó rồi mở như cũ.
  - Đối số `--hakqn-data-dir=<đường dẫn>` (Setup truyền): nếu có, `taoMoi` dùng thư mục đó, không hỏi.
- Hành vi: khi `taoMoi` thành công, màn kích hoạt hiện khung "Tạo dữ liệu cho công ty này" (tên và MST theo giấy phép, đường dẫn, nút Chọn thư mục, nút Tạo dữ liệu, nút Hủy); thư mục đích đã có `hakqn.sqlite` thì không ghi đè: dùng `DM.inspect` — cùng MST thì dùng dữ liệu có sẵn, khác MST thì từ chối với tên công ty đang có.

- [ ] **Step 1: Write the failing e2e** `scripts/e2e-nhieu-cong-ty.js` (copy khung khởi động của `scripts/e2e-congty-giayphep.js`: `taoKhoaThu`, `launch`, `guiGiayPhep`; đặt `HAKQN_PICK_DIR` để giả chọn thư mục) với kịch bản: (1) máy trống, kích hoạt giấy phép công ty MST `4001234567` → màn "Tạo dữ liệu" hiện đúng tên/MST; chọn thư mục tạm `D1` → có `D1/4001234567/hakqn.sqlite`, `companies.json` có 1 mục, `license-4001234567.haklic` tồn tại. (2) khởi động lại, đổi `HAKQN_LICENSE_...` để nhập giấy phép công ty MST `0309999999` ở "Thêm công ty" (làm ở Task 5) — để trống ở task này. (3) Lệch công ty: dữ liệu `D1` đã gắn MST `4001234567`, cố `taoMoi` vào thư mục `D1/4001234567` cho MST `0309999999` → bị từ chối, không đổi `companies.json`. Đăng ký tên `e2e-nhieu-cong-ty` vào `SUITES`.
- [ ] **Step 2: Run to verify it fails.** Run: `node scripts/e2e-all.js nhieu-cong-ty`. Expected: FAIL (chưa có khung "Tạo dữ liệu").
- [ ] **Step 3: Implement** `license:submit`, `congty:thuMucMoi`, `congty:taoMoi`, preload `window.hak.congTy`, khung giao diện trong `renderer/kichhoat.*` (kiểu như khung hiện có, CSP `script-src 'self'` giữ nguyên, không script nội tuyến).
- [ ] **Step 4: Run** `node scripts/e2e-all.js nhieu-cong-ty congty-giayphep capphep` → PASS.
- [ ] **Step 5: Commit**
```bash
git add src scripts renderer
git commit -m "Nhập giấy phép công ty mới: tạo dữ liệu mới, chọn thư mục lưu; nhận --hakqn-data-dir từ Setup"
```

---

### Task 5: Màn chọn công ty và chức năng Đổi công ty

**Files:**
- Create: `renderer/congty.html`, `renderer/congty.js`, `renderer/congty.css`
- Modify: `src/main.js` (khởi động, `congty:ds`, `congty:chon`, `congty:doi`, menu Tệp, tách logic hỏi lưu lô), `src/preload.js`, `scripts/e2e-nhieu-cong-ty.js`

**Interfaces:**
- Consumes: Task 1–4.
- Produces:
  - `window.hak.congTy.ds() -> {ok, active: string, items: [{mst, ten, dataDir, lastUsed, thuMuc, giayPhep}]}` (đã gắn `trangThai`).
  - `window.hak.congTy.chon(mst: string) -> {ok, error?}`: `kichHoatCongTy`, `openStore()`, vào thẳng không cần màn kích hoạt nếu giấy phép hợp lệ; mục thiếu thư mục/giấy phép hết hạn trả `{ok: false, error}` nêu rõ, không đổi `active`.
  - `window.hak.congTy.them() -> {ok}`: đặt `license` thành `makeLicense()` rỗng và mở `kichhoat.html` (dùng khung Task 4).
  - `congty:doi` (kênh thường, cần giấy phép): chạy `xuLyLoChuaLuu()` (tách từ trình xử lý `close` của cửa sổ; trả `false` nếu người dùng chọn Quay lại), đóng `store`, tải `congty.html`. Chặn bằng thông báo khi `relocating` hoặc `backingUp`.
  - Menu: Tệp → "Đổi công ty…" (kích hoạt `congty:doi`).
  - Khởi động: danh sách ≥2 mục → mở `congty.html` (mục `active` được chọn sẵn); đúng 1 mục → vào thẳng.

- [ ] **Step 1: Extend the failing e2e** (`scripts/e2e-nhieu-cong-ty.js`): (a) tạo công ty thứ hai (MST `0309999999`) qua "Thêm công ty" ở thư mục `D2` → `companies.json` có 2 mục; (b) khởi động lại → thấy màn chọn công ty với 2 dòng, dòng công ty dùng lần trước được chọn sẵn; chọn công ty A → hồ sơ mở và `hak.settings`/tiêu đề cho thấy đúng thư mục `D1`; (c) Tệp → Đổi công ty khi có lô chưa lưu (`HAKQN_CLOSE=save`) → lô lưu vào `D1`, mở được công ty B, dữ liệu B không chứa lô của A; (d) thư mục `D2` bị đổi tên → màn chọn báo "không thấy thư mục", chọn B báo lỗi, `active` vẫn là A; (e) công ty A có `backupDirSql` tùy chỉnh, mở B → `settings.json` không còn `backupDirSql` của A.
- [ ] **Step 2: Run to verify it fails.** Run: `node scripts/e2e-all.js nhieu-cong-ty`. Expected: FAIL.
- [ ] **Step 3: Implement** màn `renderer/congty.*` (kiểu theo `kichhoat.*`/`account.css`, CSP chặt như các màn kia), các IPC, tách `xuLyLoChuaLuu`, menu.
- [ ] **Step 4: Run** `node scripts/e2e-all.js nhieu-cong-ty congty-giayphep capphep dongapp` và `npm test` → PASS.
- [ ] **Step 5: Commit**
```bash
git add renderer src scripts
git commit -m "Màn chọn công ty và chức năng Đổi công ty (Tệp → Đổi công ty…)"
```

---

### Task 6: Setup chọn thư mục dữ liệu (`build/installer.nsh`) + đồng bộ đường dẫn khi đổi thư mục dữ liệu

**Files:**
- Modify: `build/installer.nsh`, `src/main.js` (`settings:setData` cập nhật danh sách), `scripts/ci-install.ps1` (nếu truyền tham số cài), `tests/` (kiểm tra tĩnh nsh)
- Test: `tests/installer-nsh.test.js`

**Interfaces:**
- Consumes: Task 4 (`--hakqn-data-dir=`).
- Produces: biến NSIS `$HakqnDataDir`; trang `HakqnDataDirPage`/`HakqnDataDirLeave` đặt sau `customPageAfterChangeDir` (trước trang chế độ); `settings:setData` gọi `DS.capNhat(ds, activeMst, {dataDir: want})` sau khi `commitConfig` thành công.

- [ ] **Step 1: Write the failing test** `tests/installer-nsh.test.js`: đọc `build/installer.nsh`, khẳng định có `Page custom HakqnDataDirPage HakqnDataDirLeave` nằm sau trang cài thư mục, trang bị bỏ qua khi `${Silent}`, và cả hai lệnh `ExecWait` kích hoạt có `--hakqn-data-dir="$HakqnDataDir"` (đặt trong dấu nháy kép; thư mục có dấu cách vẫn nguyên).
- [ ] **Step 2: Run to verify it fails.** Expected: FAIL.
- [ ] **Step 3: Implement** trang NSIS (ô nhập + nút Duyệt bằng `nsDialogs::SelectFolderDialog`, mặc định `$LOCALAPPDATA\HAKQN\DuLieu`; thư mục không tồn tại thì tạo; không ghi được thì báo và ở lại trang); truyền đối số; trong `main.js` cập nhật danh sách khi đổi thư mục dữ liệu.
- [ ] **Step 4: Run** `npm test` → PASS. Ghi chú trong tài liệu: cần chạy workflow Build Windows installer trên GitHub để kiểm tra trang NSIS thật (không chạy được trên Linux).
- [ ] **Step 5: Commit**
```bash
git add build src tests scripts
git commit -m "Setup: chọn thư mục dữ liệu; đổi thư mục dữ liệu cập nhật danh sách công ty"
```

---

### Task 7: Tài liệu, phiên bản, rà soát cuối

**Files:**
- Modify: `package.json` (version `3.9.0`), `CHANGELOG.md`, `README.md`, `docs/HUONG_DAN.md`

- [ ] **Step 1:** Cập nhật version, mục CHANGELOG (đã làm gì, cách chuyển đổi máy cũ, giả định "mỗi công ty một giấy phép"), README (bảng mã nguồn thêm `src/congty-ds.js`, `src/congty-chuyen.js`; mục Bộ cài nêu trang thư mục dữ liệu), HUONG_DAN (chọn/đổi công ty, thêm công ty).
- [ ] **Step 2: Run đầy đủ.** Run: `npm run build:html && npm test && npm run test:e2e`. Expected: tất cả PASS; mọi lỗi nêu đủ output trước khi báo xong.
- [ ] **Step 3: Commit**
```bash
git add package.json CHANGELOG.md README.md docs
git commit -m "Phiên bản 3.9.0: nhiều công ty trên một máy"
```
