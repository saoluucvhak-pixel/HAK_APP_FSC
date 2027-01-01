# HAK_APP_FSC — Hồ sơ nghiệm thu theo HAK MASTER V4.0

## Bàn giao V3.9.26

Release `v3.9.26` phát hành ngày 02/01/2027 lúc 00:08 (giờ Việt Nam) từ commit `3d46000beb82ee8e40809f742498c31f8261cc7c` trên main, sau khi gộp PR #173 (squash; đầu nhánh `00a714e4ff1f`, đã hòa main `63dacaf` của PR #172). Tag `v3.9.26` trỏ đúng commit này. Release tạo bởi run chạy tay `workflow_dispatch` (`release_tag=v3.9.26`, run 53159676663) theo yêu cầu của chủ sở hữu. Lần đầu job `release` dừng vì GitHub trả HTTP 500 khi tạo Release (bộ cài đã dựng và kiểm xong); chạy lại riêng job đó một lần thì đăng được, cùng bộ cài của lượt dựng. [Release v3.9.26](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.26) · [PR #173](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/173)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.26.exe` có kích thước **133.393.115 byte** và SHA-256 **`0f2cd8636cd209b18c48c537a762f8b416e3711a6929a2d4f10a3985b6b4fb72`**. Đã tải EXE trực tiếp từ Release, tính lại SHA-256 và đối chiếu với `SHA256SUMS.txt`, `BUILD_INFO.txt` và `BUILD_INFO.json`: khớp. Build Info xác nhận phiên bản 3.9.26, commit nguồn `3d46000beb82`, CI run 53159676663, Product ID `com.hakgroup.hakqn`, giao thức HAK V4, khóa công khai SHA-256 `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` (không đổi) và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.26/HAKQN-HoSoKhaiThac-Setup-3.9.26.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.26/SHA256SUMS.txt)
- Nội dung: phiếu nhập kho theo từng phiếu cân (file Word, hai phiếu một trang, khổ giấy lỗ 240 × 279 mm hoặc A4 như công cụ in phiếu cân, `src/phieunhapkho.js`); sửa xóa trống ô tấn khi sửa phiếu (giữ kg); khóa nút “Điền điểm tâm từ ranh giới” ở lô chỉ đọc; ô khổ giấy nhận sự kiện change, ô nhập không tràn khung; kèm các sửa của PR #172 (đóng gói dừng khi kiểm gói lỗi, khóa xóa chủ rừng có lô đã chốt, kg lệch tấn là lỗi chặn, đếm ghi chú in đúng). Chi tiết ở `CHANGELOG.md` và `docs/GHI_CHU_PHAT_HANH_3.9.26.md`.
- CI của PR #173 ở `00a714e`: Build Windows installer, Windows NTFS ACL (Standard User), QA License Center vault and management archive đều đạt; e2e 189 bộ, trong đó `e2e-bang-ke-khoi-luong-xe` 19 bước đạt (xuất phiếu nhập kho khổ 240 × 279 và A4, sửa phiếu xóa ô tấn giữ kg). Workflow FSC OAuth session regression chỉ chạy khi đổi tệp đăng nhập Google, PR #173 không đổi nên không chạy; các bước của nó (`node --check` 5 tệp, 3 tệp kiểm thử) đã chạy tay trên máy làm việc, 27 ca đạt.
- Không đổi: `src/mamay.js` (bảng băm), `renderer/PhieuCan.html`, HAKR1 (`src/hakr1.js`), nội dung pháp lý BM-01..BM-20 (`src/noidunghopdong.js`), Product ID và giấy phép (so với v3.9.25, các tệp này không có thay đổi).

## Bàn giao V3.9.11 – V3.9.25

Các bản phát hành trên GitHub Releases sau V3.9.10, số liệu lấy từ từng Release (commit đích của tag, giờ đăng theo giờ Việt Nam, kích thước EXE, SHA-256 ghi trong `SHA256SUMS.txt` của Release). Không có bản 3.9.23: số này chỉ dùng trên nhánh PR #169 rồi đổi thành 3.9.25 khi hòa main. Bản 3.9.24 và 3.9.25 đã tải EXE về tính lại SHA-256, khớp `SHA256SUMS.txt` và `BUILD_INFO.json`; các bản còn lại đối chiếu theo `SHA256SUMS.txt`. Nội dung từng bản ở `CHANGELOG.md`.

| Bản | Đăng (giờ VN) | Commit | PR | Kích thước EXE (byte) | SHA-256 bộ cài |
|---|---|---|---|---|---|
| 3.9.11 | 16/12/2026 11:49 | `4365a55ad194` | #152 | 133.248.994 | `9f5a1a67ab522ca57c434a7f994a4424715b3e1b6bfa98ca703d3f57cee6a569` |
| 3.9.12 | 17/12/2026 00:18 | `9688ebbb2897` | #154 | 133.248.783 | `600cdbbb1dc18625d2c5d82c082d9e36675744dcb3fdd80a77848a9e53077649` |
| 3.9.13 | 17/12/2026 08:13 | `1de1a8781e1b` | #155 | 133.250.698 | `4249d150cfefde92268b332fd58926d1cf0b20f6acca36344188a6eedb2284f7` |
| 3.9.14 | 17/12/2026 12:00 | `e25c38dd8cda` | #156 | 133.254.538 | `1f62883e492af2ba903cd8c7382b5ac4e20ed05d3a44d0e15f2f632010a2b3ba` |
| 3.9.15 | 17/12/2026 17:25 | `70e6cb09fb88` | #157 | 133.255.570 | `cb87f506b9c99a48f1f493e0b09b8652922b5642abbdd414605619ded8cc7e22` |
| 3.9.16 | 18/12/2026 04:23 | `2086d213a882` | #158 | 133.256.216 | `e206eca23e96363d03d4f61c79b8ea1d0f6059ea2eef1a4da39025d151f0e98c` |
| 3.9.17 | 21/12/2026 05:09 | `17c1b1ca6f31` | #162 | 133.360.107 | `ef7f612fe5fe4b13e165892d2dfde137287c5558a3c18923b76b43ae32b65e56` |
| 3.9.18 | 22/12/2026 11:21 | `a64c124814d4` | #163 | 133.360.490 | `e8dec491caceb3d9d3c27c93149cab63bee8c90fb71a4d5f529bcc6a6117d09e` |
| 3.9.19 | 27/12/2026 22:55 | `37e20ee3db23` | #165 | 133.360.500 | `f10ca03461d9e040a17c3bc1ff5635a1f17aeabc5e6c3ce06e565329d559315b` |
| 3.9.20 | 30/12/2026 13:05 | `880560029f58` | #167 | 133.360.707 | `5b1377ba76cb809e6f22787cd664edb76bd49ee6a92e279e4614584595c1d1fa` |
| 3.9.21 | 31/12/2026 16:17 | `d3f93ab23c53` | #168 | 133.360.648 | `0aa0bc1f04cae3da884f1e45de5aa99331236b61cd80ae2c988e7b70cfc8011d` |
| 3.9.22 | 01/01/2027 12:48 | `6fda3dfa96e4` | #170 | 133.374.223 | `b394d3df4dbd8bbe7ad5be75e072e4a8dbfcc30aa2e78176e926741c2ebcc728` |
| 3.9.24 | 01/01/2027 16:16 | `3021b90b9de6` | #171 | 133.383.882 | `3c6e48a63bb035d890cad6a19114a5019e8a05502e823e5eaebefbaf015506de` |
| 3.9.25 | 01/01/2027 17:34 | `11370a0477b1` | #169 | 133.384.286 | `4c3eadd38927f3f2a0ea4a1e1d1692fc81b3adce0b74dc225f69ae2e35be5e7a` |

## Nhánh và PR nháp cũ chờ chủ repo chốt

Ba PR nháp đã đóng (không gộp) nhưng nhánh vẫn còn trên GitHub. Chưa xóa nhánh nào; chủ repo quyết định giữ hay xóa.

- PR #124 “Tích hợp adapter Lương cho License Center RC2 QA”, nhánh `qa/luong-rc2-interop` (đầu `6acc4e914444`), đóng 14/12/2026.
- PR #125 “Hoàn tất kiểm định kho khóa và gói quản trị RC2 QA”, nhánh `qa/luong-rc2-vault-controls` (đầu `b229c15972ea`), đóng 14/12/2026.
- PR #129 “Gemini synthetic task runner V1 — GM-03/04/05/06 candidate”, nhánh `gemini/synthetic-task-runner-v1` (đầu `3ac64c67b967`), đóng 27/12/2026.

## Bàn giao V3.9.10

Release `v3.9.10` phát hành ngày 14/12/2026 lúc 13:20 (giờ Việt Nam) từ commit `f3687a19768fc1403eb770ecd3789c2d1229f919` trên main, sau khi gộp PR #149 (đầu nhánh `45c628f47417e868821727b4b8c385949580f71b`). Tag `v3.9.10` trỏ đúng commit này. Tag được tạo bởi run phát hành chạy tay (`workflow_dispatch`, `release_tag=v3.9.10`) theo phê duyệt của chủ sở hữu, vì môi trường phiên làm việc không cho đẩy tag trực tiếp. [Release v3.9.10](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.10) · [PR #149](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/149)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.10.exe` có kích thước **133.105.576 byte** và SHA-256 **`0e4f52cdf9b5b398695827118b2a7ee96c691ddbd50fc1c79067b641d8c45fa6`**. Đã tải EXE trực tiếp từ Release, tính lại SHA-256 và đối chiếu với `SHA256SUMS.txt` và `BUILD_INFO.json`: khớp. Build Info xác nhận phiên bản 3.9.10, commit nguồn `f3687a19768f`, CI run 49216829071, Product ID `com.hakgroup.hakqn`, giao thức HAK V4, khóa công khai SHA-256 `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` (không đổi so với v3.9.9) và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.10/HAKQN-HoSoKhaiThac-Setup-3.9.10.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.10/SHA256SUMS.txt)
- Run phát hành [49216829071](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49216829071) đạt kiểm tra chất lượng, Word/PDF, build Windows (gồm cài, chặn Setup, đổi thư mục dữ liệu và nâng cấp từ các bộ cài cũ) và job `release`. Unit Windows **1.719 test: 1.715 đạt, 0 lỗi, 4 bỏ qua**. Electron **186/186 bộ, 3.944 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua do thiếu công cụ**, trong đó `e2e-v3910` đạt 75 kiểm tra. Word/PDF **6/6 bộ, 159 kiểm tra đạt, 0 lỗi hoặc bỏ qua**; unit Linux **1.719/1.719 đạt**.
- Ba workflow của PR #149 đạt trước khi merge: [Build Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49207912781) · [NTFS ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49207912804) · [License Center](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49207912748). FSC OAuth session regression không chạy vì PR không chạm đường dẫn của workflow đó. Hai lần build đầu của PR đỏ ở `e2e-v3910`: lần 1 (`320de0d`) đo được nút logo của `header.top` bị ép 34 > 27 px ở 800 px (lỗi thật của giao diện, đã sửa trong `1aa0af3`); lần 2 (`1aa0af3`) ba kiểm tra của kịch bản gọi hàm nội bộ của giao diện (`formatNumber`, `thMo`) và đòi tên công ty đứng cuối chân trang trong khi docx thêm “Trang 1/1”; đã sửa kịch bản trong `45c628f`, ứng dụng không đổi.
- Sửa đồng bộ dữ liệu: đối soát sản lượng (`32-b`) dùng `klHoSoCu` khi lô chưa có phiếu cân (nhất quán `src/tonghop.js` và `33-in-tron-bo-pdf.js`), ghi nguồn hồ sơ cũ, không còn 0 tấn và lệch giả 100%; bảng toàn bộ lô ở tổng quan (`homeBangToanBoLoHtml`) dùng `klHoSoCu` cho cột “Đã cân” và tỷ lệ đạt như `T.tt` và báo cáo; `nkDocx` lấy tên công ty đang mở cho tiêu đề và chân trang.
- Giao diện: mini GIS (`34`) đổi lưới cứng 280px + 220px sang hàng `flex-wrap`; ở 700–950 px nút logo của `header.top` giữ đủ 34 px; `scripts/e2e-v3910.js` đo bounding-box của `header.top`, `#ctxBar`, màn Thông tin rừng, Nhân công, Xe và phiếu cân, `#dsHdNc`, `#dsHdVc`, `#miniGisBox` ở 800/1024/1280 px (không cuộn ngang, không tràn khung, không chồng ô cùng hàng, `#ctxBar` không đè header khi cuộn); ảnh chụp nằm trong artifact báo cáo e2e (`reports/e2e/shots-v3910`).
- Kiểm thử mới: `tests/v3910-dong-bo.test.js` (11 test; 6 test lỗi trên mã v3.9.9), `tests/v3910-commit-recovery.test.js` (9 test cho nhánh `commitRecovery`/`khoiPhuc` của `bk:restore`, trước đây chưa có test), e2e BM-02 đội chỉ có Tổ trưởng, ghi chú tổng hợp `thVe`, đối soát lô hồ sơ cũ, tổng quan và phụ lục nhật ký.
- Giữ bất biến: `src/mamay.js` (`bangBam`), `renderer/PhieuCan.html`, HAKR1, cấu trúc pháp lý BM-01..BM-20, Product ID và giấy phép.
- Giới hạn còn lại: kiểm tra trực quan bộ cài Windows dựa trên số đo và ảnh chụp e2e của CI, chưa ai thử bằng tay trên máy thật; bộ cài chưa ký Authenticode. Ma trận giữ 104 PASS, 96 PARTIAL, 10 BLOCKED.

---

## Bàn giao V3.9.9

Release `v3.9.9` phát hành ngày 14/12/2026 lúc 01:31 (giờ Việt Nam) từ commit `870f4a6f464c1d9473a714f5ba16e470822dcd91` trên main, sau khi gộp PR #147 (đầu nhánh `663c462b0566c68a96e7ae357f364c3c287a4f35`). Tag `v3.9.9` trỏ đúng commit này. Tag được tạo bởi run phát hành chạy tay (`workflow_dispatch`, `release_tag=v3.9.9`) theo phê duyệt của chủ sở hữu, vì môi trường phiên làm việc không cho đẩy tag trực tiếp. [Release v3.9.9](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.9) · [PR #147](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/147)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.9.exe` có kích thước **133.105.465 byte** và SHA-256 **`fece214e8d440a60098137b370fcc9ea08a4d3565e2fa7f051bea0a24b08ac36`**. Đã tải EXE trực tiếp từ Release, tính lại SHA-256 và đối chiếu với `SHA256SUMS.txt` và `BUILD_INFO.json`: khớp. Build Info xác nhận phiên bản 3.9.9, commit nguồn `870f4a6f464c`, CI run 49140901604, Product ID `com.hakgroup.hakqn`, giao thức HAK V4, khóa công khai SHA-256 `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` (không đổi so với v3.9.8) và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.9/HAKQN-HoSoKhaiThac-Setup-3.9.9.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.9/SHA256SUMS.txt)
- Run phát hành [49140901604](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49140901604) đạt kiểm tra chất lượng, Word/PDF, build Windows và job `release`. Unit Windows **1.699 test: 1.695 đạt, 0 lỗi, 4 bỏ qua**. Electron **185/185 bộ, 3.869 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua do thiếu công cụ**. Word/PDF **6/6 bộ, 159 kiểm tra đạt, 0 lỗi hoặc bỏ qua**; unit Linux **1.699/1.699 đạt**.
- Bốn workflow của PR #147 đạt trước khi merge: [Build Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49132987612) · [NTFS ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49132987630) · [FSC OAuth session regression](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49132987613) · [License Center](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49132987593). Lần build thứ hai của PR (đầu nhánh `5e14443`) đỏ một kiểm tra mới của `e2e-chan-bieu-mau`: nút BM-02 (`data-kind=bhld`) nằm ở nhóm “Bảo hộ, đào tạo…” (`xtab=ld`) của tab Xuất hồ sơ, kịch bản tìm ở nhóm mặc định `hd`; đã sửa kịch bản trong `663c462`, ứng dụng không đổi. `e2e-capphep-html` đạt 17/17 trên Windows ở cả hai lần build sau khi sửa nguyên nhân gốc.
- Sửa lỗi đã xác minh: `BM_THEO.doi` có `02` nên `bmConDuoc()` không khóa nút BM-02 khi chỉ một đội lỗi; BM-02 không còn bỏ qua đội chỉ có Tổ trưởng; nạp phiếu cân Sheets vào bản nháp luôn đặt `loCanSaoLuuSheets` và giữ tới `saoLuuTruocKhiLuuLo()`; bộ lọc in phiếu cân gắn `fid`, bản đã lưu nhớ theo lô, lần lưu và `dbEpoch` thay cho `HB.loadSync()` mỗi lần vẽ, `dbCapNhatKhoiPhucRieng` tăng `daLuuLan` sau khi khôi phục từng lô; `chuRung()` tính `klHoSoCu` và trang tổng hợp (`thVe`) hiện `ghiChu` dưới bảng, `nguoi()` tính đúng chuyến/tấn ở lô một đội và phiếu chưa gán `doiId`; in trọn bộ PDF dùng `noiLapHienTai()`.
- `e2e-capphep-html` trên Windows CI: nguyên nhân gốc của lần đỏ ở run 49093202906 là mã máy tham chiếu của kịch bản được tính bằng `maMay()` lúc app Electron và Chromium đang chạy; lệnh PowerShell của tiến trình kiểm thử quá 6 giây nên mất phần sê-ri và ra mã khác app (app vẫn đúng, các bước mở lại sau đó đạt). Kịch bản nay tính mã tham chiếu trước khi mở trình duyệt, mỗi lệnh hệ thống 30 giây và thử lại tối đa 3 lần; các bước kích hoạt chờ màn kích hoạt trả lời thay cho chờ cố định 500–800 ms. `src/mamay.js` giữ nguyên.
- Bản in chuẩn `tests/fixtures/ban-in-chuan.json`: rà lại 15 dòng đổi ở v3.9.8 (mục lục 30→31 dòng của ba lô nhiều đội, BM-02 tách `Doi_1`/`Doi_2`, BM-12 4→5 dòng, BM-19 7→8 dòng thêm tổ trưởng thứ hai): khớp số tệp và quy tắc xuất theo đội; nay có test bất biến trong `tests/v399-sua-loi.test.js` (10 test). Các lô chuẩn đều có thành viên ở mọi đội nên sửa BM-02 không đổi bản chuẩn.
- Giữ bất biến: `src/mamay.js` (`bangBam`), `renderer/PhieuCan.html`, HAKR1 và nội dung pháp lý BM-01..BM-20.
- Giới hạn còn lại: ghi chú tổng hợp và nút BM-02 theo đội mới được kiểm tra bằng test tĩnh và e2e, chưa ai thử bằng tay trên bộ cài thật; bộ cài chưa ký Authenticode. Ma trận giữ 104 PASS, 96 PARTIAL, 10 BLOCKED.

---

## Bàn giao V3.9.8

Release `v3.9.8` phát hành ngày 13/12/2026 lúc 20:04 (giờ Việt Nam) từ commit `f6a6ecdffe938f5663a8e1b0f8c9cfee4b04f04f` trên main, sau khi gộp PR #145 (đầu nhánh `2979c7c9b676b5afd57d9f3cd2629b2bf49776c4`). Tag `v3.9.8` trỏ đúng commit này. Tag được tạo bởi run phát hành chạy tay (`workflow_dispatch`, `release_tag=v3.9.8`) theo phê duyệt của chủ sở hữu, vì môi trường phiên làm việc không cho đẩy tag trực tiếp. [Release v3.9.8](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.8) · [PR #145](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/145)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.8.exe` có kích thước **133.103.562 byte** và SHA-256 **`41ddd1c301087c5b01b9c61b771c908c47daf8f2abb9f28b0172f456a975641e`**. Đã tải EXE trực tiếp từ Release, tính lại SHA-256 và đối chiếu với `SHA256SUMS.txt` và `BUILD_INFO.json`: khớp. Build Info xác nhận phiên bản 3.9.8, commit nguồn `f6a6ecdffe93`, CI run 49105982082, Product ID `com.hakgroup.hakqn`, giao thức HAK V4, khóa công khai SHA-256 `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` (không đổi so với v3.9.7) và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.8/HAKQN-HoSoKhaiThac-Setup-3.9.8.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.8/SHA256SUMS.txt)
- Run phát hành [49105982082](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49105982082) đạt kiểm tra chất lượng, Word/PDF, build Windows và job `release`. Unit Windows **1.689 test: 1.685 đạt, 0 lỗi, 4 bỏ qua**. Electron **185/185 bộ, 3.867 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua do thiếu công cụ**. Word/PDF **6/6 bộ, 159 kiểm tra đạt, 0 lỗi hoặc bỏ qua**.
- Bốn workflow của PR #145 đạt trước khi merge: [Build Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49099484320) · [NTFS ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49099484327) · [FSC OAuth session regression](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49099484324) · [License Center](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49099484338). Lần build đầu của PR (đầu nhánh `5ff9bd4`) đỏ vì bốn e2e (`e2e-ngaychup`, `e2e-danhmuc-hopdong`, `e2e-khoa-chi-doc`, `e2e-chan-bieu-mau`) còn mô phỏng hành vi cũ; đã sửa kịch bản e2e và `lkApply` trong `2979c7c`, `e2e-capphep-html` đỏ một lần trên Windows nhưng đạt khi chạy lại cục bộ và trên bản gộp (chưa xác định nguyên nhân gốc, nghi chập chờn).
- Phiên bản này sửa in ấn: chặn lỗi khi lô chưa có Tổ trưởng, BM-12 và BM-19 liệt kê đủ tổ trưởng các đội, BM-02 lập theo từng đội, bên vận chuyển là doanh nghiệp (BM-04, 09, 10, 19) in MST, trụ sở, người đại diện, chức vụ và ô ký đóng dấu, nơi lập lấy từ công ty đang mở, báo cáo dùng tên công ty đang mở, mã BM nhận ra tệp trong thư mục con, in trọn bộ PDF dùng danh xưng và khối lượng hồ sơ cũ. Sửa dữ liệu: việc cần làm, tổng hợp, tìm kiếm và nhập từ danh mục đọc `dmDoiTuong`/`dmXe` trước (dòng cũ chỉ bù), `tripsOf` loại phiếu khớp nhiều đội xe, `dienTichGps`. Khóa lô chặn thêm các thao tác ghi, bỏ id `hdMoiTen` trùng, sao lưu thư mục thứ hai tách khỏi cổng `afterAutoBackup`. Không đổi `src/mamay.js`, `renderer/PhieuCan.html`, HAKR1, giấy phép hay cấu trúc pháp lý BM-01..BM-20.
- Giới hạn còn lại: bản in chuẩn `tests/fixtures/ban-in-chuan.json` của lô nhiều đội đổi 15 dòng (mục lục, BM-02, BM-12, BM-19) và cần chủ sở hữu rà soát; thay đổi giao diện mới được kiểm tra bằng test tĩnh và e2e, chưa ai thử bằng tay trên bộ cài thật; `lkApply` không còn nằm trong chặn chung mà tự chặn theo lô đích; bộ cài chưa ký Authenticode. Ma trận giữ 104 PASS, 96 PARTIAL, 10 BLOCKED.

---

## Bàn giao V3.9.7

Release `v3.9.7` phát hành ngày 13/12/2026 lúc 15:27 (giờ Việt Nam) từ commit `1b7873d74578da3e382eff7a8167ac0c4715b1ec` trên main, sau khi gộp PR #142 (đầu nhánh `76e03a219c7db122c1ebbbc3740799ba8ca58a57`). Tag `v3.9.7` trỏ đúng commit này. Tag được tạo bởi run phát hành chạy tay (`workflow_dispatch`, `release_tag=v3.9.7`) theo phê duyệt của chủ sở hữu, vì môi trường phiên làm việc không cho đẩy tag trực tiếp. [Release v3.9.7](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.7) · [PR #142](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/142)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.7.exe` có kích thước **133.099.796 byte** và SHA-256 **`1431c9ac645406859f2e297e599e4cca068a5a7d011cf2ccf30bb0985e00ee5a`**. Đã tải EXE trực tiếp từ Release, tính lại SHA-256 và đối chiếu với `SHA256SUMS.txt` và `BUILD_INFO.json`: khớp. Build Info xác nhận phiên bản 3.9.7, commit nguồn `1b7873d74578`, CI run 49080765217, Product ID `com.hakgroup.hakqn`, giao thức HAK V4, khóa công khai SHA-256 `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.7/HAKQN-HoSoKhaiThac-Setup-3.9.7.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.7/SHA256SUMS.txt)
- Run phát hành đạt kiểm tra chất lượng, Word/PDF, build Windows và job `release`. Unit Windows **1.675 test: 1.671 đạt, 0 lỗi, 4 bỏ qua**. Electron **185/185 bộ, 3.867 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua do thiếu công cụ**. Word/PDF **6/6 bộ, 159 kiểm tra đạt, 0 lỗi hoặc bỏ qua**; unit Linux không root **1.675/1.675 đạt**. [CI tag](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49080765217)
- Ba workflow áp dụng cho PR #142 đạt trước khi merge: [Build Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49074251313) · [NTFS ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49074251377) · [License Center](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49074251324). Workflow `FSC OAuth session regression` không chạy vì PR không đụng tệp nào trong bộ lọc đường dẫn của workflow; các bộ test của workflow này nằm trong bộ unit đã xanh ở trên.
- Phiên bản này sửa hồ sơ in Word/PDF (viền bảng, dòng ký, tên BM theo mã tài liệu, lọc theo loại lô, định dạng ngày, ngắt trang chữ ký), chồng chéo giao diện và luồng nhập (biến CSS cho thanh đầu trang, bộ lọc ký, trình nghe `#normVer` trùng, thẻ sao lưu tự động không dùng, điều kiện dấu ✓, nhập từ danh mục) và đặt cổng sao lưu `afterAutoBackup` trước nhập/khôi phục (`import:apply`, `lot:apply`, `bk:restore`, `bk:restoreOwner`, `bk:restoreForest`). Bổ sung ba bộ test hồi quy mới. `scripts/e2e-cai-de.js` được chuẩn hóa dấu phẩy thừa trong XML của bản v1.4.33 (lỗi `.join('')` cũ) để so sánh BM-14 đúng. Không đổi giấy phép, khóa, Product ID, `src/mamay.js`, `PhieuCan.html`, cấu trúc pháp lý BM-01..BM-20; HAKR1 production ở trạng thái tắt.
- Giới hạn còn lại: hành vi thanh đầu trang/ctxBar dính mới chỉ được kiểm tra tĩnh, chưa kiểm tra trực quan trên màn hình hẹp; bỏ chọn `optMuaHang` nay xóa `info.vanChuyen` (cần chủ sở hữu xác nhận); test khôi phục của cổng sao lưu dùng mock, nhánh `physical`/`commitRecovery` chưa được kiểm tra. Ma trận giữ 104 PASS, 96 PARTIAL, 10 BLOCKED. Bộ cài chưa ký Authenticode.

---

## Bàn giao V3.9.6

Release `v3.9.6` phát hành ngày 13/12/2026 lúc 11:18 (giờ Việt Nam) từ commit `864d39b3dfdc0bd82d6bb80a9464935cd7b2d0d9` trên main, sau khi squash PR #140 (đầu nhánh `8dd99d70742b5b75988db80d09a9feb130dd6a29`). Tag `v3.9.6` trỏ đúng commit này. Tag được tạo bởi run phát hành chạy tay (`workflow_dispatch`, `release_tag=v3.9.6`) theo phê duyệt của chủ sở hữu, vì môi trường phiên làm việc không cho đẩy tag trực tiếp. [Release v3.9.6](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.6) · [PR #140](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/140)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.6.exe` có kích thước **133.098.297 byte** và SHA-256 **`60562f1c134339ab375857d01758a8cec73e8333fac8e3750a720d30f4b9d0ae`**. Đã tải EXE trực tiếp từ Release, tính lại SHA-256 và đối chiếu với `SHA256SUMS.txt` và `BUILD_INFO.json`: khớp. Build Info xác nhận phiên bản 3.9.6, commit nguồn `864d39b3dfdc`, CI run 49059567816, Product ID `com.hakgroup.hakqn`, giao thức HAK V4, khóa công khai SHA-256 `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.6/HAKQN-HoSoKhaiThac-Setup-3.9.6.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.6/SHA256SUMS.txt)
- Run phát hành đạt kiểm tra chất lượng, Word/PDF, build Windows và job `release`. Unit Windows **1.643 test: 1.639 đạt, 0 lỗi, 4 bỏ qua**. Electron **185/185 bộ, 3.867 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua do thiếu công cụ**. Word/PDF **6/6 bộ, 159 kiểm tra đạt, 0 lỗi hoặc bỏ qua**; unit Linux không root **1.643/1.643 đạt**. [CI tag](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49059567816)
- Ba workflow áp dụng cho PR #140 đạt trước khi merge: [Build Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49053006094) · [NTFS ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49053006126) · [License Center](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/49053006113). Workflow `FSC OAuth session regression` không chạy vì PR không đụng tệp nào trong bộ lọc đường dẫn của workflow (và workflow không có chạy tay); chủ sở hữu đã chấp nhận ba workflow áp dụng. Ba bộ test của workflow này (`google-auth-session`, `mo-url-ngoai`, `khung-ipc-activation`) vẫn nằm trong bộ unit đã chạy xanh ở trên.
- Phiên bản này sửa hai lỗi phục hồi sau khi ứng dụng bị tắt đột ngột: nhật ký sao lưu được ghi nguyên tử (trước đó tắt giữa lúc ghi để lại nhật ký rỗng chặn mọi lần sao lưu sau), và khôi phục cơ sở dữ liệu bị ngắt sau khi Store đã mở bản mới được hoàn tác an toàn thay vì dừng ở `REPLACE_RECOVERY_REQUIRED`. Bổ sung kiểm thử SIGKILL theo từng thao tác ghi và từng pha, chạy trên Windows và Linux (`docs/EVIDENCE_BACKUP_JOURNAL_P0.md`). Không đổi giấy phép, khóa, Product ID, mẫu in hay định dạng dữ liệu; HAKR1 production ở trạng thái tắt.
- Ma trận giữ 104 PASS, 96 PARTIAL, 10 BLOCKED. TC-13, TC-35, TC-37, TC-48 giữ PARTIAL: còn thiếu mất điện/rút nguồn vật lý thật, hai ổ NTFS vật lý khác volume và hộp thoại xác nhận admin trong Electron (TC-35). Bộ cài chưa ký Authenticode.

---

## Bàn giao V3.9.5

Release `v3.9.5` phát hành ngày 12/12/2026 lúc 23:59 (giờ Việt Nam) từ commit `c7692a142b10b750ad088420ebaf23d88f7bb41f` trên main, sau khi gộp PR #139. Cây nguồn của tag trùng với head PR `359a5b8ab67db6e0e8ac1bc574bc83bd952dafcf` đã chạy CI. [Release v3.9.5](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.5) · [PR #139](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/139)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.5.exe` có kích thước **133.098.096 byte** và SHA-256 **`03dcc4879a358c6459cbbaf143b6fc6ee921416b9d801ce713f040b82bc36615`**. Đã tính lại SHA-256 trên EXE tải trực tiếp từ Release và đối chiếu với `SHA256SUMS.txt`, `BUILD_INFO.json`, `BUILD_INFO.txt` và digest trên GitHub. Build Info xác nhận phiên bản 3.9.5, commit nguồn, CI run 48993877686, khóa HAK V4 chính thức và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.5/HAKQN-HoSoKhaiThac-Setup-3.9.5.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.5/SHA256SUMS.txt) · [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.5/BUILD_INFO.json)
- CI tag đạt kiểm tra cấu trúc, Word/PDF, Windows và phát hành. Unit Windows **1.567 đạt, 0 lỗi, 4 bỏ qua**. Electron **185/185 bộ, 3.867 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua do thiếu công cụ**. Word/PDF **6/6 bộ, 159 kiểm tra đạt, 0 lỗi hoặc bỏ qua**. Các bước cài, mở, ghi, mở lại và nâng cấp Windows đều đạt, gồm cài đè production v3.9.0. [CI tag](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48993877686)
- Cả bốn workflow của PR #139 đạt trước khi merge. [Build Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48986695947) · [NTFS ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48986695971) · [FSC OAuth](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48986695942) · [License Center](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48986695939)
- Phiên bản này đồng bộ thao tác điền nhanh, xóa giấy tờ và xóa bảng qua bản nháp lô. Luồng lưu/xóa chờ các lượt tự sao lưu có thể xung đột với snapshot. Kiểm tra cấu trúc đạt 0 lỗi và 0 vòng phụ thuộc. HAKR1 production ở trạng thái tắt.

---

## Bàn giao V3.9.4

Release `v3.9.4` phát hành ngày 12/12/2026 lúc 17:31 (giờ Việt Nam) từ commit `5a04d7cfd3ba1f571a5d07fbd14a42110878c552`, đã squash PR #138. Cây nguồn của tag trùng head PR `243a4345d3750a3177e6a8dfa2ac3c2888d74fda` đã chạy CI. [Release v3.9.4](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.4) · [PR #138](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/138)

- Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.4.exe` có kích thước **133.097.311 byte** và SHA-256 **`03a26959e324b6b635fe069f277a63f1ec117fc7850f8dad2013d0192ba5fff4`**. Đã tính lại trên EXE tải trực tiếp từ Release và đối chiếu với `SHA256SUMS.txt`, `BUILD_INFO.json`, `BUILD_INFO.txt` và metadata asset. Build Info xác nhận version 3.9.4, SHA nguồn, CI run 48956928656, khóa công khai HAK V4 chính thức và `qa=false`. [Tải EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.4/HAKQN-HoSoKhaiThac-Setup-3.9.4.exe) · [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.4/SHA256SUMS.txt) · [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.4/BUILD_INFO.json)
- Run tag đạt kiểm tra chất lượng, Word/PDF, Windows và job phát hành. Windows unit **1.561 đạt, 0 lỗi, 4 bỏ qua**. Electron **185/185 bộ, 3.867 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua do thiếu công cụ**. Word/PDF **6/6 bộ, 159 kiểm tra đạt, 0 lỗi hoặc bỏ qua**. Các bước cài, mở, ghi, mở lại và nâng cấp từ các bản cũ, gồm cài đè production 3.9.0, đều đạt. [CI tag](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48956928656) · [NTFS ACL tag](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48956928688)
- Bốn workflow của PR #138 đã xanh trước khi merge, gồm [Build Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48950402102), [NTFS ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48950402223), [FSC OAuth Ubuntu/Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48950402192) và [License Center Chrome/Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48950402121).
- Bản 3.9.4 dùng ghi nguyên tử có fsync cho sáu tệp trạng thái và hoàn tác ngữ cảnh khi cửa sổ Recovery tải lỗi. Kiểm tra cấu trúc đạt 0 lỗi và 0 vòng phụ thuộc, HAKR1 production ở trạng thái tắt. Ma trận giữ 104 PASS, 96 PARTIAL và 10 BLOCKED theo phạm vi từng tiêu chí.

---

## Bàn giao V3.9.3

Release `v3.9.3` được phát hành ngày 10/12/2026 từ commit `a3d0613fb1d4e423649e701f8421b5569a1ef7ec` (PR [#135](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/135)). Workflow gắn thẻ **CI run 48553311519** hoàn tất `success` ở các job build, quality, Word/PDF và release. [Release v3.9.3](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.3) · [CI run v3.9.3](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48553311519)

- Bộ cài x64 `HAKQN-HoSoKhaiThac-Setup-3.9.3.exe`: **132.984.718 byte**. SHA-256 **`b440a60f89c35fcbd712b2065d5e43042c6569a095909eb64ea08451e73ad3ed`**. Giá trị khớp `SHA256SUMS.txt`, `BUILD_INFO.json`, metadata Release và phép tính lại trên EXE tải trực tiếp từ Release. `BUILD_INFO.json` xác nhận `version=3.9.3`, đúng commit trên, `ciRun=48553311519`, khóa công khai HAK V4 chính thức và `qa=false`.
- Kiểm thử trên run tag: unit **1.551 đạt / 0 lỗi / 4 bỏ qua**; Electron E2E **185/185 bộ, 3.867 đạt / 0 lỗi / 6 bỏ qua do thiếu công cụ**; Word/PDF **6/6 bộ, 159 kiểm tra, 0 lỗi hoặc bỏ qua**. [Báo cáo E2E của run tag](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48553311519/artifacts/16414270354)
- Bốn workflow PR trên head `789df311a6c6e4304d4a2cd01f3d9370699b543f` đều `success` trước khi merge: Build Windows **48540041850**, Windows NTFS ACL **48540041843**, FSC OAuth session regression **48540041672**, QA License Center **48540041661**. Build Windows bao gồm E2E Electron, đóng gói và kiểm thử cài/nâng cấp.
- Bằng chứng phát hành: [SHA256SUMS.txt](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.3/SHA256SUMS.txt) · [BUILD_INFO.json](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.3/BUILD_INFO.json) · [EXE](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/download/v3.9.3/HAKQN-HoSoKhaiThac-Setup-3.9.3.exe).

---

# HAK_APP_FSC 3.9.2 — Nghiệm thu theo HAK MASTER V4.0

Ngày đối chiếu 10/12/2026, giờ Việt Nam. Phạm vi PR #134 và `.hakquality.json`.

- Mã kiểm thử `1adf968aa987c18ec41d26fc105e1a00d4db0b61`. Windows 1.548/1.552 kiểm thử đơn vị, Electron 185/185 bộ, 3.867 kiểm tra đạt, 0 lỗi. Sáu mục bỏ qua do thiếu LibreOffice hoặc mã nguồn cũ được chạy ở job Ubuntu. Ubuntu 1.552/1.552 kiểm thử đơn vị, Word/PDF 6/6 bộ, 159 kiểm tra, 0 lỗi hoặc bỏ qua. Windows hoàn thành 33 bước, bỏ qua 2 bước chẩn đoán chỉ chạy khi lỗi. Kiểm cài đè thật với 1.4.33, 1.4.38, 2.0.0, 2.3.0, 3.8.0 và 3.9.0. [Build Windows và Word/PDF](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48467566404)
- Windows Standard User đạt. Windows unit có bốn ca bỏ qua theo hệ điều hành. OAuth theo phiên đạt trên Windows và Ubuntu. Vault QA đạt trên Chrome và Edge. [ACL](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48467566422) · [OAuth](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48467566318) · [Vault QA](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48467566355)
- Bộ cài v1.4.33 dựng từ mã nguồn đã ghim tại commit `91534882c1fe28ec4e12e8cb64714afae3279ae2`. SHA-256 `9121631cb37abd48390cb98ee6f3b2387f6d22f5774a946786a45b45a284aeb3`. Chính bản cũ đã cài tạo SQLite thử. Setup 3.9.2 cài đè cùng thư mục, kiểm tra lại SQLite, dữ liệu, giao diện và sao lưu tự động. [Artifact kiểm định](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48467566404/artifacts/16368117661)
- `PASS` có bằng chứng đạt. `FAIL` là lỗi hoặc thiếu bằng chứng bắt buộc. `N/A` có lý do. `NOT_RUN` thuộc kiểm thử tùy chọn.

| TC | Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|---|
| TC01 | Đủ nghiệp vụ đã thống nhất | PASS | Electron theo lô, hợp đồng, nhân công, đội xe, phiếu cân và nghiệm thu |
| TC02 | Công thức tính chính xác | PASS | khoan, luongpc, dongia-vitri, report-standard, BM-08 và BM-14 |
| TC03 | Nhập, sửa, xóa đúng nghiệp vụ | PASS | nhaplieu, gopdulieu, danhmuc30 và luuvaolo |
| TC04 | Kiểm dữ liệu sai và trùng | PASS | idtrung, cheo-lo, phieu30 và khoi-phuc-json-xau |
| TC05 | Tổng hợp, báo cáo, đối chiếu | PASS | reports, doichieu, doisoat, baocao-doi và tongquan |
| TC06 | Nhập xuất đúng định dạng | PASS | excel-abc, excel-bangcon, export, phieucan và Sheets giả lập |
| TC07 | Hồ sơ in đủ và chính xác | PASS | fsc-ban-in-chuan đối chiếu bộ 206 tài liệu và mã biểu mẫu |
| TC08 | Bố cục, phân trang, chữ ký | PASS | Word/PDF qua LibreOffice, gồm sohd, inde, bm08, chuky, nghiemthu-dot2 và cai-de |
| TC09 | Lưu trữ ổn định | PASS | chot-sqlite, toanven, dongapp và journal khi tiến trình bị dừng |
| TC10 | Cách ly giữa công ty | PASS | nhieu-cong-ty, ux01-isolation, OAuth session và NTFS ACL |
| TC11 | Phân quyền và tài khoản | PASS | tai-khoan, admin-cuoi-lop, điều kiện step-up và Windows Standard User |
| TC12 | Sao lưu | PASS | tusaoluu, kho-sao-luu, luudelta và sao lưu trước migration |
| TC13 | Khôi phục | PASS | khoi-phuc-ngoai, tc35, tc36, dữ liệu HTML cũ và journal |
| TC14 | Bảo toàn dữ liệu khi nâng cấp | PASS | SQLite từ v1.4.33 do app cũ tạo, dữ liệu v3.9.0 và các bản kiểm được ghi theo run |
| TC15 | Phục hồi nâng cấp lỗi | PASS | journal, sao lưu trước nâng cấp, rollback khi app.asar bị khóa và repair |
| TC16 | Rủi ro bảo mật nghiêm trọng | PASS | Audit runtime, trusted IPC, ACL, policy asar, fuses và OAuth theo phạm vi đã kiểm |
| TC17 | Giấy phép offline thống nhất | PASS | HAK4/HAKA4, capphep và congty-giayphep |
| TC18 | Kích hoạt giấy phép hợp lệ | PASS | Cấp phép E2E bằng khóa QA và tạo dữ liệu công ty thật trên SQLite |
| TC19 | Từ chối giấy phép không hợp lệ | PASS | Sai máy, chữ ký, sản phẩm, hạn, đồng hồ lùi và production từ chối hồ sơ thiếu giấy phép |
| TC20 | Bảo toàn giấy phép hợp lệ | PASS | Nâng cấp giấy phép QA có chữ ký qua DPAPI Windows, đối chiếu bytes. Nâng cấp installer production đã kiểm trên hồ sơ chưa kích hoạt |
| TC21 | Bảo vệ khóa ký production | PASS | Chỉ public key chính thức trong gói, policy production và kiểm tách QA |
| TC22 | Kiểm thử tự động tách production | PASS | Bản QA dùng cấu hình riêng, đối chiếu ASAR QA/production và kiểm fuses |
| TC23 | Tạo bộ cài Windows | PASS | Artifact x64, BUILD_INFO và SHA256SUMS |
| TC24 | Cài, mở và gỡ ứng dụng | PASS | Smoke cài mới, mở, ghi, mở lại, gỡ và cài lại giữ SQLite |
| TC25 | Kiểm thử nâng cấp | PASS | Windows cài đè trên profile do các bản gốc tạo và kiểm tra baseline production |
| TC26 | Lỗi nghiêm trọng ảnh hưởng vận hành | PASS | Kết quả bắt buộc trên SHA này và hồi quy các luồng sửa tại PR #134 |
| TC27 | Giao diện thuận tiện | PASS | Kịch bản kích hoạt, chọn công ty, chọn chế độ tài khoản, thoát app và lọc. Đánh giá chủ quan NOT_RUN |
| TC28 | Kiểm thử bắt buộc đạt | PASS | Bốn workflow theo đúng commit đã kiểm |
| TC29 | Phiên bản, SHA-256 và commit nguồn | PASS | Đối chiếu EXE với BUILD_INFO.txt, BUILD_INFO.json và SHA256SUMS.txt |
| TC30 | Kiểm tra độc lập và bàn giao | PASS | Runner CI dựng và kiểm độc lập. Bàn giao chính thức ghi sau khi xác minh Release |

v2.3.0 được dựng từ nguồn ghim `b375aa5ea820f81acfa4786f8d7f80079429d9bd`, SHA-256 `34e83a566012f03db57aa65f5071673b08f4eb44bcfb56dee157a2bf8beac836`. Windows xác nhận lô đã chốt còn nguyên, đúng phiên bản và chỉ đọc sau nâng cấp. Các ca cài đè từ asset v1.0.0, v1.4.0 và v2.2.0 ghi NOT_RUN vì asset lịch sử đã bị dọn. Ca hồi quy từ dữ liệu mẫu tiếp tục được kiểm tra. Kiểm tra độc lập bằng runner và đối chiếu artifact đã chạy. KCS thủ công cho lần này ghi NOT_RUN theo V4.0.

Ràng buộc được giữ theo V4.0. HAKR1 production tắt. Gói Windows chưa ký Authenticode. OAuth chạy qua fixture, chưa thử bằng tài khoản Google thật. Ca production 3.9.0 dùng hồ sơ chưa kích hoạt. Hồi quy giấy phép hợp lệ dùng khóa QA trên Windows. Bộ mẫu Word hiện hành dùng làm chuẩn so.

## Bàn giao V3.9.2

Artifact kiểm định 16368117661 chứa EXE x64 132.984.584 byte. SHA-256 `12797ff777d5578821ee03ba746fb88ef3f856940dfdf69ba1e178a3bcfed1dd` khớp BUILD_INFO.txt, BUILD_INFO.json và SHA256SUMS.txt. Gói dùng khóa công khai HAK V4 chính thức, `qa=false`. Kết quả bàn giao bản phát hành sẽ ghi sau khi xác minh tag và Release. [Artifact kiểm định](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/48467566404/artifacts/16368117661)

<details>
<summary>Lịch sử nghiệm thu V3.9.1</summary>

# HAK_APP_FSC 3.9.1 — Nghiệm thu theo HAK MASTER V4.0

Căn cứ: HAK_MASTER_V4.0.md (đóng băng 08/12/2026) và .hakquality.json. Ngày đánh giá: 08/12/2026, cập nhật 09/12/2026 sau rà soát Bước 1–4.
Bằng chứng mới nhất: GitHub Actions **run 48161755390** trên commit **ec5fa95** (PR #123 + rà soát bảo mật/cấu trúc): unit 1541 test (1537 đạt, 0 lỗi),
e2e Electron **185/185 bộ, 3858 kiểm tra đạt, 0 lỗi**, bố cục PDF đạt, bước cài đặt/nâng cấp/đóng gói 15–29 đạt. Lượt trước đó:
Bằng chứng chính: GitHub Actions **run 48074250321** trên commit **5e28f69** (nhánh PR #123), GitHub-hosted Windows Runner + Ubuntu:
unit 1524 test (1520 đạt, 0 lỗi, 4 bỏ qua chmod — ứng với bước NTFS ACL thật), e2e Electron **184/184 bộ, 3848 kiểm tra đạt**,
bố cục Word qua PDF 6/6 bộ (159 kiểm tra), 29 bước cài đặt/nâng cấp/đóng gói đều đạt. Lượt chạy trên thẻ phát hành v3.9.1 dựng và kiểm lại toàn bộ trước khi tạo Release.

Chốt PASS trên đúng commit phát hành: lượt CI của thẻ v3.9.1 (dựng lại độc lập, kiểm lại toàn bộ trước khi tạo Release) — số liệu ở mục Bàn giao.

Trạng thái: PASS = có bằng chứng đạt · FAIL = lỗi hoặc thiếu bằng chứng bắt buộc · N/A = không áp dụng · NOT_RUN = kiểm thử tùy chọn chưa chạy.

| TC | Tiêu chí | Trạng thái | Bằng chứng (CI run 48074250321 trừ khi ghi khác) |
|---|---|---|---|
| TC01 | Đầy đủ chức năng nghiệp vụ đã thống nhất | PASS | 184 bộ e2e: lô rừng, hợp đồng, nhân công, đội xe, phiếu cân, chấm công, định mức, nghiệm thu 2 đợt, danh mục, tra cứu |
| TC02 | Công thức tính toán chính xác | PASS | e2e-khoan, e2e-luongpc, e2e-dongia-vitri, e2e-tien-ich, tests/report-standard; bản in BM-08/14 kiểm thành tiền |
| TC03 | Nhập, sửa, xóa đúng nghiệp vụ | PASS | e2e-nhaplieu, e2e-gopdulieu, e2e-danhmuc30, e2e-luuvaolo, e2e-motcachluu |
| TC04 | Kiểm soát dữ liệu sai và trùng | PASS | e2e-idtrung, e2e-cheo-lo(-ngay), e2e-phieu30, e2e-gopdulieu (phiếu trùng số khác dữ liệu), e2e-khoi-phuc-json-xau |
| TC05 | Tổng hợp, báo cáo, đối chiếu chính xác | PASS | e2e-reports, e2e-doichieu(30), e2e-doisoat, e2e-baocao-doi, e2e-tongquan |
| TC06 | Nhập xuất đúng định dạng | PASS | e2e-excel-abc, e2e-excel-bangcon, e2e-export (ZIP không trùng tên), e2e-phieucan, Google Sheets giả lập |
| TC07 | Hồ sơ in đầy đủ, chính xác | PASS | e2e-fsc-ban-in-chuan: 206 tài liệu BM-01..BM-20 của 8 lô đọc lại, đúng mã biểu mẫu, không khác bản chuẩn; e2e-inan2, e2e-bm08 |
| TC08 | Bố cục, phân trang, chữ ký đúng quy cách | PASS | Ubuntu/LibreOffice dựng PDF: e2e-sohd, e2e-inde, e2e-bm08, e2e-chuky, e2e-nghiemthu-dot2, e2e-cai-de (159 kiểm tra); khổ A4, hướng, lề trong bản chuẩn. Giới hạn: bản chuẩn là bản in hiện tại, chưa đối chiếu mẫu giấy FSC ban hành |
| TC09 | Lưu trữ ổn định | PASS | e2e-chot-sqlite, e2e-toanven, e2e-dongapp, SIGKILL thật từng pha (tests/tc14-sigkill-gia-han, TC-53/58/63) |
| TC10 | Cách ly dữ liệu giữa công ty | PASS | e2e-nhieu-cong-ty(-sua), e2e-ux01-isolation, e2e-tc24-bo-nho-trinh-duyet, e2e-mau-hai-cong-ty, Google A→B→C→A (ca03, ca06) |
| TC11 | Phân quyền và bảo vệ tài khoản | PASS | e2e-tai-khoan, e2e-admin-cuoi(-*), e2e-tc32-step-up-che-do, e2e-tc22-go-ket-noi-lai (TC-67 đã sửa), lockout bền, NTFS ACL Standard User (bước 7) |
| TC12 | Sao lưu hoạt động | PASS | e2e-tusaoluu, e2e-kho-sao-luu, e2e-saoluu2, e2e-luudelta, sao lưu trước nâng cấp |
| TC13 | Khôi phục hoạt động | PASS | e2e-khoi-phuc-ngoai, e2e-tc35 (cùng MST khác UUID), e2e-tc36, e2e-fsc29-html-cu (sao lưu bản HTML cũ), journal thay thế CSDL |
| TC14 | Không mất dữ liệu khi nâng cấp | PASS | Bước 19–27: nâng cấp từ bộ cài thật v1.0.0, v1.4.0, v1.4.33, 1.4.38, 2.0.0, v2.2.0, v2.3.0, v3.8.0, production 3.9.0; e2e-nangcap(-v14, 30, 2111) |
| TC15 | Phục hồi khi nâng cấp lỗi | PASS | sao lưu tự động trước nâng cấp (truoc-nang-cap-*), e2e-tc59 (lỗi giữa chép và commit migration giấy phép, giết cứng → phục hồi journal), Setup chặn khi còn journal (bước 16–17) |
| TC16 | Không còn rủi ro bảo mật nghiêm trọng chưa kiểm soát | PASS | Run 48161755390: cửa sổ in phiếu cân chặn will-navigate (e2e-phieucan, đối chứng), openExternal Google chỉ https://accounts.google.com/ (tests/mo-url-ngoai, 11 ca), e2e-xss-excel-danh-muc (đối chứng bỏ esc → LỖI); Electron fuses RunAsNode/NODE_OPTIONS/--inspect TẮT trong EXE phát hành (ci-kiem-fuse, bước 28); e2e-lc34 (nội dung nhập không thực thi), e2e-tc61-ipc-nguon, CSP; Google chỉ tin endpoint Google |
| TC17 | Cấp phép offline thống nhất | PASS | HAK4/HAKA4 giữ nguyên; tests cấp phép, e2e-capphep(-html), e2e-congty-giayphep |
| TC18 | Kích hoạt giấy phép hợp lệ | PASS | e2e-capphep, e2e-congty-giayphep, bước 29 (cài đè production 3.9.0 bằng artifact chính thức) |
| TC19 | Từ chối giấy phép sai, giả mạo, hết hạn | PASS | tests giấy phép (chữ ký, máy, sản phẩm, hạn, đồng hồ lùi), e2e-het-han-giua-phien, e2e-tc04-dong-ho-gia |
| TC20 | Bảo toàn giấy phép hợp lệ khi nâng cấp | PASS | bước 26–27, 29 (nâng cấp production 3.9.0 giữ giấy phép); ci-license-upgrade; e2e-chuyen-may-cu, e2e-tc59 (bản đích giống từng byte nguồn) |
| TC21 | Bảo vệ khóa ký production của chủ sở hữu | PASS | Khóa ký production không có trong repo/CI; license-policy.js official/check/asar và ci-kiem-goi-san-xuat chặn gói phát hành mang khóa thử hoặc qa=true |
| TC22 | Kiểm thử QA tự động, cách ly production | PASS | Khóa QA do tests/helpers/hak-issuer tạo; bản QA (bước 13) "KHÔNG BAO GIỜ phát hành"; ci-compare-asar: bản phát hành chỉ khác bản QA ở src/license-policy.json |
| TC23 | Tạo bộ cài Windows | PASS | bước 13–14, 28: HAKQN-HoSoKhaiThac-Setup-3.9.1.exe, BUILD_INFO, SHA256SUMS |
| TC24 | Kiểm thử cài đặt, khởi động, gỡ cài đặt | PASS | bước 15 (cài, mở, ghi, đóng, mở lại), 27 (gỡ, cài lại), 16 (chặn Setup khi app đang mở) |
| TC25 | Kiểm thử nâng cấp | PASS | bước 19–27, 29 |
| TC26 | Không còn lỗi nghiêm trọng ảnh hưởng vận hành | PASS | Toàn bộ bộ kiểm thử đạt; lỗi phát hiện trong đợt đã sửa (xem CHANGELOG 3.9.1) |
| TC27 | Giao diện thuận tiện | PASS | e2e-skins, e2e-tuong-phan, e2e-thu-tu-tab, e2e-pc-hep, e2e-loc-nhanh, e2e-timkiem, e2e-viec-can-lam, e2e-hop-thoai-nhan. Đánh giá chủ quan người dùng: NOT_RUN |
| TC28 | Kiểm thử bắt buộc đạt | PASS | run 48161755390 (ec5fa95) và 48074250321 (5e28f69): build, quality, e2e-pdf đều success; 0 kiểm tra lỗi. Lượt cuối trên đầu nhánh được merge: xem Bàn giao |
| TC29 | Bộ cài có phiên bản, SHA-256, commit nguồn | PASS | BUILD_INFO.txt/.json + SHA256SUMS.txt; job release kiểm khớp commit, kích thước, SHA-256 trước khi tạo Release |
| TC30 | Kiểm tra độc lập và bàn giao bộ cài | PASS (tự động) | Mọi test mới có đối chứng âm (làm hỏng mã → test báo lỗi); CI dựng lại độc lập trên runner sạch. Người kiểm tra độc lập (KCS): NOT_RUN — tùy chọn theo V4.0 |

## Chất lượng mã (.hakquality.json, maxLines 1000)

- hak_code_quality_test (ghim b78d9b2): 0 lỗi, 2 cảnh báo long-file, 0 vòng phụ thuộc (trước rà soát: 5 cảnh báo, 1 vòng doituong ↔ xedm).
- Còn vượt 1000 dòng, có lý do: package-lock.json (npm sinh tự động); 10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html
  (1092 dòng, công cụ QA một-file được harness FSC và repo Lương nạp nguyên tệp; không đóng gói vào app). Mã ứng dụng (src/, ui/) không file nào vượt.
- scripts/kiem-kich-thuoc.js --ngat-cau-truc chạy trong CI: chặn mã ứng dụng vượt maxLines và mọi vòng require (đối chứng: tạo vòng / file 1001 dòng → exit 1).

## Ngoại lệ đã được chủ sở hữu phê duyệt (giữ nguyên)

- HAKR1 production TẮT (không tự bật); quyết định LU-D07, LU-D08, TC-50 theo LU-D03.
- Thiết kế offline không có nguồn thời gian độc lập: không tuyên bố chống được khôi phục snapshot toàn bộ VM/OS (TC71_QUYET_DINH_CHINH_SACH.md).
- Không ký số: Windows SmartScreen có thể cảnh báo khi cài (V4.0 không bắt buộc Code Signing).

## Giới hạn thực tế

- Google: kiểm thử bằng máy chủ Google giả lập; chưa chạy với tài khoản Google thật trong CI (NOT_RUN, không đưa token lên GitHub).
- Bản chuẩn bản in là bản in hiện tại; khớp mẫu giấy FSC ban hành do người dùng xác nhận khi dùng thực tế.
- Migration bản HTML cũ thử với dữ liệu giả lập đúng định dạng; chưa thử tệp thật của khách hàng.

## Bàn giao

| Mục | Giá trị |
|---|---|
| Phiên bản | 3.9.1 (Stable nội bộ) |
| Commit nguồn | 223906f1979dadec51f15a2bcded81a4f0717457 (merge PR #123 vào main; thẻ v3.9.1 trỏ đúng commit này; cây mã trùng đầu nhánh 6f06376 đã kiểm thử) |
| CI Run ID | Lượt phát hành v3.9.1: 48214422951 (223906f, attempt 1 — quality, e2e-pdf, build 33/33 bước, release đều success; 1537/1541 unit đạt, 0 lỗi; e2e 185/185 bộ, 3858 kiểm tra, 0 lỗi). Lượt PR trên 6f06376: 48204545229 (build), 48204545237 (NTFS ACL), 48204545206 (OAuth). Trước đó: 48161755390 (ec5fa95), 48074250321 (5e28f69) |
| Bộ cài | HAKQN-HoSoKhaiThac-Setup-3.9.1.exe, 132982664 byte — https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.1 (Stable: không prerelease, không draft; 4 tệp: exe, BUILD_INFO.txt, BUILD_INFO.json, SHA256SUMS.txt) |
| SHA-256 | 1ebe7f33e3b36521932f58f10548680dfb4307c05f9a9e261b549282ae2302f3 (khớp SHA256SUMS.txt, BUILD_INFO.txt/.json và digest GitHub) |
| Cấp phép | HAK V4, khóa công khai chính thức d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a, qa=false; fuses RunAsNode/NODE_OPTIONS/--inspect TẮT (ci-kiem-fuse); app.asar phát hành khớp bản đã cài thử 229 file (ci-compare-asar) |

Ma trận 210 tiêu chí cũ (HAK_ACCEPTANCE_MATRIX.md) và docs/PHAN_LOAI_DOT11/12.md giữ để tham chiếu lịch sử theo V4.0.

</details>
