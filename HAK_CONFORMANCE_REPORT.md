## Bảo trì 12/12/2026 — PR #137

Ma trận 210 tiêu chí hiện gồm **104 PASS, 96 PARTIAL, 10 BLOCKED**. Đóng 20 PARTIAL theo kiểm thử trực tiếp. Chủ sở hữu duyệt ngưỡng `issuedAt` 120 giây, nghiệm thu TC-10 trong phạm vi thao tác tài khoản hiện có và dùng mẫu Excel chung ở TC-26. Cấu hình tra cứu vẫn nằm riêng trong cơ sở dữ liệu từng công ty. Chủ sở hữu cũng duyệt quy trình đối chiếu danh bạ trên bản sao, phạm vi cấp lại/xác thực từng thao tác và giới hạn thu hồi giấy phép FSC offline. Giới hạn Recovery QA và các điều kiện ngoài được theo dõi theo từng hàng. Đây là báo cáo của PR nháp bảo trì.

## Lịch sử 07/12/2026 (đợt 8) — SHA mã `f852e255c31567d88a6497d8a1f9f63363e85153`

Mục này thay thế số đếm cũ ở các đoạn bên dưới (đã lỗi thời). Ma trận 210 tiêu chí: **86 PASS, 114 PARTIAL, 0 NO_EVIDENCE, 10 BLOCKED**. CI Windows xanh (run 47787175635, 47787170684: 1351 unit test, e2e 168/168 bộ, 3482 kiểm tra). EXE 3.9.1 SHA-256 `8e5ae6337d28049afd9eddd850d3a4ac966a6a7365469fe13431c21b7217db1f`, qa=false, chưa ký. KCS độc lập đã kiểm mã sản phẩm đổi, 18 hàng PASS mới (hàng RC chỉ phạm vi QA), TC-10 và TC-26.
Điều kiện nghiệm thu còn mở: nâng cấp 3.9.0 đã kích hoạt trên Windows QA, Google thật, phần cứng, bộ cài đã ký, issuer production, duyệt dung sai issuedAt 120 s, và quyết định của chủ sở hữu cho TC-10/TC-26 (chi tiết docs/GOI_NGHIEM_THU_THAT.md). HAKR1/HAKRA1 production TẮT; chưa merge, tag, ký hay phát hành.

## Kiểm tra và tích hợp ngày 04/12/2026

- CI #541 đã hoàn tất tại `f4e5efd0d5b4416e3237101b14a321f9e1f3a54a`. Chất lượng mã, Word/PDF và build Windows đều đạt. Windows chạy 156/156 bộ Electron với 3.256 kiểm tra đạt và 6 mục bỏ qua theo công cụ hoặc fixture. Word/PDF qua 159 kiểm tra. Job phát hành được bỏ qua. [CI #541](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47078452736)
- Kiểm trực tiếp artifact 15708326916. EXE 132.968.080 byte có SHA-256 `1fa30c9593d995dfd8d27e780f239ac6dc1a35655d88c364a20edaf9277c1f5d`. BUILD_INFO và SHA256SUMS khớp. 96 tệp ứng dụng trong app.asar trùng mã nguồn, gói x64 dùng public key HAK V4 production và `qa=false`. Cài chồng silent từ 3.9.0 đạt trên hồ sơ chưa có giấy phép. [Artifact](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47078452736/artifacts/15708326916)
- PR #122 đã nằm trong lịch sử PR #123. PR #124 và #125 là các nhánh của License Center QA. Khi tích hợp vault, giữ adapter FSC, hash, golden vectors và bộ kiểm thử hiện hữu. HAKR1 production tiếp tục tắt.
- Nhóm thay đổi sau #541 gồm rollback Recovery khi lỗi ghi COMMITTED, kiểm mất mốc thời gian QA, kiểm Setup với SQLite ở thư mục ngoài, tách tệp in tạm theo hồ sơ và lượt in, ca khôi phục riêng bảo toàn bản nháp và danh mục, và các ca kiểm Setup repair, rollback, gỡ và cài lại. Bộ cài #541 dùng để tham chiếu SHA cũ.
- SHA mã tích hợp `3eeac7d350eb411be1ba91ebc78b1c7a6ddb1a3f`. Unit Linux 1.160/1.160 đạt tại `f3aa2e1c574524afd64772dbcf5f293d8e091402`. Commit tiếp theo chỉ đổi cách fixture Electron truy cập filesystem trong main process. Đối chiếu trước đó của KCS áp dụng đúng `f4e5efd`. [Báo cáo KCS](HAK_KCS_INDEPENDENT_REPORT.md)
- Electron Linux trên mã tích hợp đạt 361/361 trong 5 bộ, gồm `congty-giayphep` 197, `lorung` 60, `ux01-isolation` 22, `reports` 48 và `inde` 34. Ca lỗi ghi COMMITTED qua IPC giữ credential và trạng thái khóa. Ứng dụng nhận yêu cầu mới và đổi mật khẩu thành công sau khi bỏ lỗi ghi. Kiểm bằng khóa QA và lỗi chèn tại ghi journal.
- Các cổng nghiệm thu còn mở gồm Windows trên candidate tích hợp, nâng cấp hồ sơ 3.9.0 đã kích hoạt, thử mất điện/ngắt ổ vật lý, OAuth thật, hợp nhất chọn lọc vault QA, và KCS trên artifact cuối. Mốc hiện tại có 3 PASS, 190 PARTIAL, 17 BLOCKED trên 210 dòng.

## Mốc kiểm tiếp theo ngày 03/12/2026

- SHA `5050d7b1e6fc8b61b869ff74e306285ad5bc6c08` qua 3/3 job ở [CI 47036902331](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331). Windows cài sạch, chạy, ghi, nâng cấp và kiểm Setup mở song song đạt. Windows Electron 156/156 bộ, 3.241 kiểm tra đạt, 6 mục bỏ qua theo công cụ hoặc fixture. Word/PDF chạy 159 kiểm tra.
- [Artifact 15688907920](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331/artifacts/15688907920) có EXE 132.967.615 byte, SHA-256 `eb5430d5b56f13361b7a14d5679ca81a8e0caec854eeece4f25100be368b5d02`. ZIP khớp digest GitHub. BUILD_INFO.txt, BUILD_INFO.json và SHA256SUMS.txt khớp. Đối chiếu trực tiếp 96 tệp `src/` và `renderer/` trong app.asar đều khớp SHA. Gói dùng policy HAK V4 chính thức, qa=false. Nâng cấp trên hồ sơ chưa có giấy phép đạt, Authenticode chưa ký.
- LT-13 nằm tại SHA mã `f6aac3b52b18e549efb11763ea0661c3c470d1bd`. Nhập lặp theo lô giữ JSON, dấu thời gian nguồn, băm lô và không tạo bản nháp. Phiếu cân chỉ cập nhật dấu nguồn sau khi lưu thành công. Đối chiếu 206/206 XML bản in không khác. Cần CI đúng HEAD nhận LT-13 trước khi xác nhận artifact mới.
- Bản sửa `058f58ff32dfed68d65951dedfa590edd9fe48d7` giữ nguyên dữ liệu đọc lại từ SQLite và hai bản nháp khi lần ghi tra cứu thất bại. Thử lại ghi thông tin vào đúng lô, giữ phiếu đã lưu và chỉ đưa phiếu nhập vào bản nháp. Trong khi ghi, hộp thoại chặn thao tác trùng và luồng Lưu và đóng đợi hoàn tất. Linux đạt 1.155/1.155 unit, Electron lookup2 đạt 41/41, đối chiếu 206/206 tệp `word/document.xml` với baseline 3.9.0. [Kiểm tra PR #123](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/123/checks)
- Trên cùng SHA mã, 29/29 ca sao lưu, khôi phục và bản nháp đạt. Khôi phục riêng giữ bản nháp lô khác và giữ mục công ty hiện hành khi trùng ID. Ctrl+B báo lỗi và dừng sao lưu khi ghi chờ thất bại. Một lô lỗi tạo bản dự phòng Sheets không chặn ghi lô khác. Bằng chứng ở `tests/backup-quick-and-granular-draft.test.js`, `tests/granular-restore.test.js`, `tests/khosaoluu.test.js` và `tests/nhap-kiem-ky.test.js`.
- Kiểm lại HAKR1/HAKRA1 ở `c0f5f88d416ea988039cefc54a04f9d8835a4b82` trên Linux và Chromium với khóa QA. 12/12 ca đạt, kể cả cả hai phạm vi COMPANY_ADMIN và INSTALL_ADMIN. RC-27 đã xác nhận xử lý tệp đồng hồ hỏng. Mất mốc thời gian đã khởi tạo và khôi phục an toàn còn cần bằng chứng riêng.
- Ma trận 210 mục có 3 PASS, 190 PARTIAL và 17 BLOCKED. G0–G4 còn chứng cứ bắt buộc và G5 còn điều kiện phát hành. Máy Windows giữ được hồ sơ đã kích hoạt, mất điện vật lý và KCS quyết định trên SHA cuối thuộc đợt nghiệm thu riêng.

# FSC 3.9.1 — kết quả đối chiếu ngày 03/12/2026

- SHA `5ddf3f15e78eb6007a7bfcf3e46f364f541537ee` đạt 3/3 job ở CI #526. Windows 3.218 kiểm tra Electron, 156/156 bộ, 6 bỏ qua theo công cụ. Ubuntu Word/PDF chạy đủ 159 kiểm tra. Đối chiếu 206/206 bản in trên fixture giữ nguyên XML. [CI #526](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/46924190874)
- Đã kiểm file EXE 132.971.394 byte, SHA-256 `065c4b3e48930fcdcf9ada840c02381b615bf1ea622d8098b42e40d39081525b`. CI đã nâng cấp từ production 3.9.0 trên hồ sơ chưa có giấy phép và kiểm SHA SQLite. [Artifact của SHA trước](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/46924190874/artifacts/15633718740)
- Cổng G0–G4 PARTIAL, G5 BLOCKED theo hồ sơ KCS độc lập của SHA trên. Cutover, kiểm Setup đồng thời và audit cuối cần CI đúng HEAD tích hợp. [KCS độc lập](HAK_KCS_INDEPENDENT_REPORT.md)
- Windows unit có 4 ca bỏ qua; 3 ca đặc thù môi trường chạy trên Ubuntu không root. LT-13 ở đường `lkApply` còn thiếu cập nhật timestamp nguồn, trong khi đường hợp đồng `gsApply` đã có E2E giữ timestamp khi áp dụng lặp.
- Sau khi bổ sung kiểm thử A/B, SHA `5a1256d7bac6bd84a4ec8d040430ac692ee339b4` đạt 196/196 ca Electron của `congty-giayphep`. TC-02 từ chối phản hồi hoặc payload sai công ty và giữ license B hợp lệ. Ma trận hiện có 2 PASS, 191 PARTIAL, 17 BLOCKED.
---

# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

Ma trận 210 tiêu chí: HAK_ACCEPTANCE_MATRIX.md. TC-39/63 PARTIAL: thay đổi code lockout và test mới, chưa chứng minh crash/migration đầy đủ. RC và recovery phụ thuộc BLOCKED. G0 PARTIAL, G1–G4 NOT_RUN tại candidate, G5 BLOCKED chưa phê duyệt. Không có PASS mới. Nguồn hiện hữu: docs/RA_SOAT_2026-11-30.md, docs/CAP_PHEP_HAK_V4.md, docs/KET_QUA_KIEM_THU.md; bằng chứng lịch sử giữ nguyên SHA.


## Checkpoint registry — baseline PR #122 fc253dd19e3ede13f162750a8e6b1a556e4b1c60
- Phát hiện registry v1 không kiểm tra duplicate canonical MST, version, tên license hợp lệ nhưng lệch MST hoặc dùng chung legacy license. Bổ sung guard read/write/mutation; semantic conflict trả lỗi thay vì tự dựng lại, giữ file gốc và .bad. Giữ luồng phục hồi JSON lỗi cú pháp hiện hành và chuẩn hóa tên file sai định dạng theo test cũ.
- Thêm 2 test hồi quy; chưa chạy CI tại SHA mới. TC-03/39 PARTIAL, databaseId và legacy owner migration còn cần làm. Không đổi license protocol hoặc nghiệp vụ.


## Checkpoint P0 — legacy ownership & member lockout
Base candidate: `96a6d01a5a62b55415da30603143a54e03f78bc5`. Thêm kiểm tra owner trước mở/gắn/chọn lại DB: marker đúng ưu tiên; DB cũ có hồ sơ mà thiếu MST hoặc danh mục MST xung đột thì từ chối; không đổi logic nhập danh mục đối tác. Lockout từng thành viên lưu bền; đăng nhập thành viên khác không xóa khóa đích; giữ bucket throttle chung cho tên không tồn tại và trạng thái chung legacy. Thêm 2 test hồi quy. TC-36/39/63 PARTIAL, chưa chạy test đúng candidate SHA. Chưa hoàn tất databaseId, path isolation, full backup identity và E2E; không đổi license/protocol/business/version. CI trước đang queued; run mới cần xác minh.


## P0 database identity / preflight
Base `0f89ec2f0dd0699c1e6817a576a9a18d565facbe`. Bổ sung UUID v4 và Product ID vào marker SQLite hiện hữu; giữ UUID khi cập nhật giấy phép cùng MST, từ chối marker sai/incomplete; legacy marker vẫn đọc được. Trước openStore kiểm tra DB chỉ đọc qua DM.inspect + owner guard, không tạo DB trắng cho hồ sơ đã đăng ký. 1 regression test mới, chưa chạy. TC-35/36/57 PARTIAL: chưa ràng buộc registry databaseId, restore manifest, relocation và toàn bộ paths; không coi đây là hoàn tất. Không đổi giao thức hoặc key. CI trước queued; cần test đúng HEAD mới.


## P0 registry binding — checkpoint 73aa2022957cb262c1786ce354be64a6be253479
Bổ sung databaseId duy nhất và bất biến trong registry v1; pin sau khi xác minh MST/Product ID và mở DB production-policy hợp lệ. Kiểm tra trước mở, chọn lại thư mục, reattach, relocation có đích sẵn, restore toàn bộ SQLite. DB cùng MST khác UUID hoặc backup cũ thiếu UUID bị chặn tạm thời, chưa có workflow xác nhận thay thế/legacy recovery; không coi TC-35 PASS. QA bypass giữ nguyên. JSON/partial restore, backup manifest, fault injection và path isolation còn thiếu. Thêm một test registry; chưa chạy đúng SHA mới. CI trước queued. Không đổi key/ID/V4/phiên bản/công thức.


## P0 — storage-level identity and path guards
Checkpoint parent `3378adc14b13a466796454f1f0ca6557f763282f`. Validate SQLite binding at storage relocation source/destination/staging/open and full SQLite restore; preserve existing unbound compatibility only when both are unbound. Reject mismatch rather than silently replacing UUID. Add reserved-path and foreign backup overlap checks to new/reattach/open/relocation paths; retain legacy direct MST child exception. Add 3 regression tests (identity mismatch, logical snapshot and UUID copy, paths). Existing fault tests remain. NOT_RUN on new SHA; missing-drive/migration crash/Windows upgrade still require exact-head evidence. JSON/partial restore, full manifest, confirmed admin replacement, TOCTOU and all-path audit remain incomplete. No production key/protocol/business/version change.


## P0 manual backup integrity — parent 47ed42a55b211061615a86188efc9a95ec256008
Added per-file versioned .hakmanifest for bound full manual JSON/SQLite backups (MST, product, databaseId, schema/app version, UTC, size, SHA-256); verify on backup inspection and SQLite staging. Always derive successful paired JSON from SQLite snapshot; second-drive copy checks SHA-256. Added 2 regression tests. Unbound legacy backup compatibility preserved; manifest absence is not proof of origin. Limitations: automatic/pre-migration backup manifests, external import sidecar preservation, trusted JSON restore authorization, same-MST different-UUID confirmation, recovery, fault/E2E/Windows upgrade remain incomplete. Hash is not authentication. No tests executed at candidate; CI pending. No key/protocol/version/business change.


## P0 automatic backup and imported manifest
Parent `d506da76fa028e7aea8fe8888827f9c43ecc6c4b`. Automatic bound SQLite backups now generate/verify manifest, preserve old pair during replacement, check same binding before overwriting and verify secondary drive hashes. Imported SQLite preserves verified source sidecar with renamed file entry; pruning/deletion removes corresponding sidecar. Added one regression test. Pair publication fail-closed on mismatch, not a fully journaled crash-recovery protocol; interrupted pair may need manual recovery. No manifest for old unbound or pre-migration backups yet. Trusted JSON restore, admin UUID replacement and exact-head CI remain incomplete. No PASS claimed.


## CI regression checkpoint
Run #46657369010, HEAD `b6b531a38adab891f172f2a08fcc980acfc63f9d`: Windows 1067/1080 pass, 10 fail, 3 skip; Linux 1069/1080 pass, 10 fail, 1 skip. Quality and production audit pass; installer/E2E skipped. Identical failures: 6 backup/relocation sidecar tests, 2 path diagnostics, 1 CHANGELOG, 1 protected single conversion expectation. Fix empty sidecars on owned backup/staging only; preserve security policy; test asserts same credentials plus persisted throttle. Existing corruption diagnostic restored before path check, still rejects unsafe paths. Candidate not yet tested. New backup manifest/fault tests passed at parent where observed, no full acceptance PASS. Journal crash replay, admin restore and production upgrade pending.


## P0 backup journal candidate — separate stacked branch
Base `0b9eea74ac0ab81366d399312ab3451ec4ce39b8`; CI #46664547051 queued at verification. Add write-ahead per-destination journal, fsync files (directory fsync on non-Windows), hash-verified old pair, idempotent replay on automatic backup/copy, block restore/delete/prune with unresolved journal. Five pure filesystem tests for simulated crash at journal/manifest/payload, malformed journal, unexpected bytes. No test run yet at this head. Limitations: Windows actual power loss and concurrent processes not certified; pre-migration/JSON admin recovery and A-B-C-A remain pending. No key/protocol/version/business change.


## Local evidence — backup journal fault tests
Linux Node v22.16.0, source HEAD `9b233748b005de1fa6a42bb158ef850298c6d65f`, verified Git blob src/backup-manifest.js `5668831df776736f2875b37aa8b927dfa0644595`, original test blob `bb03c95e48c700d62fbed2b6579d120bd240daf5`. `node --test tests/backup-journal.test.js`: original 5/5 PASS (218 ms); expanded suite 7/7 PASS (331 ms), zero failures/skips. Added real filesystem directory rename/unavailable with injected EIO, reconnect, missing rollback copy then retry. This is temporary test payload, not physical unplug or Windows power loss. Full repo clone blocked by DNS, no SQLite/Electron/full upgrade certification. No release. Admin restore and legacy recovery still pending.


## P0 restore step-up and migration snapshot candidate
Parent `856ed5a6ee3050f21ece82d9eff2bee91dceb04f`. Added owner account step-up primitive and member admin reauthentication scoped to current session/company/store for restore/import/delete IPC. Existing protected single step-up preserved. Bound snapshots before migration and other Store snapshots get SHA-256 manifest and journal publication; check source/stage hash and SQLite integrity, close database on constructor failure, verify deduplicated bound snapshot. Added 2 tests. Not yet executed on exact HEAD. Different UUID and ambiguous legacy restore still blocked; trusted JSON source binding and partial restore lineage remain pending. CI #46664547051 in progress; Windows upgrade and physical failure not certified. No key/protocol/version/business changes.


## P0 restore source validation candidate
Parent `cab7f07bac5b2c050fd1f5f91d882cba7a85b607`: reject nonempty WAL, nonregular backup files, and mismatched SQLite binding in partial restore; verify bound JSON manifest and scope exact JSON hash to main-process current store/account/session, consume once before import. Two new tests; no execution at candidate HEAD yet. Legacy bound restore without matching manifest and transformed UI JSON are deliberately blocked pending verified legacy and UI compatibility workflow. JSON manifest is integrity metadata, not cryptographic provenance. Physical drive, A-B-C-A and production upgrade pending. CI parent still running. No release.


## CI #46664547051 — regression checkpoint
Exact HEAD `0b9eea74ac0ab81366d399312ab3451ec4ce39b8`: Windows 1077 pass/0 fail/3 skip; Linux 1079 pass/0 fail/1 skip. Quality and Linux upgrade/PDF passed. E2E 155 suites, one failed suite, two failed checks. Wrong-MST diagnostic and same-MST different UUID expectation corrected in `0b61f887275fbfedfc2df90e8de61f98ea39c9b8`; CI #46683272973 pending. Stacked candidate incorporates that checkpoint, no release.


## Restore staging identity and three-company module test
Parent `212abcde2aa8b86b87d25a52d23482d9a7f6d36b`: fix undefined DM reference in restore source guard; recheck SQLite binding on staged bytes and JSON hash/identity on actual read; add A-B-C-A Store reopen and cross-company partial restore test. Module test only, not full Electron session isolation. Tests not yet executed. CI #46683272973 running on PR122; PR123 no run observed. Legacy and UUID replacement remain blocked; no release.


## CI coverage and recovery classification
Parent `7b3b91478584cc9326f1bbf93b2a18a54a6cde7f`: enable full existing workflow for stacked PR base and exact backup-journal branch push; release condition unchanged (tag or explicit release dispatch only). Existing production predecessor v3.8.0 installer SHA pin remains unchanged. Add recovery classification and seven assertions: same UUID, independent same MST, legacy marker, ambiguous legacy, foreign MST/product, unverified target. Classification does not grant restore authorization or modify registry; legacy/UUID replacement remain blocked until explicit authenticated recovery is implemented. No new test results yet; full Electron A-B-C-A pending. Prior local journal test claims not independently verified; require CI evidence. No release.


## CI #46690903739 — corrective checkpoint
Exact HEAD `5f25e3bfab4df73c2d6175be71974f588fc463fc` failed quality and unit tests. Windows 765 tests, 731 pass/33 fail/1 skip; Linux logs identify same Store syntax error. Root cause: malformed regex replacement in snapshotFile duplicated a large suffix of store.js and omitted declarations. Reconstruct Store from verified PR122 checkpoint `0b61f887275fbfedfc2df90e8de61f98ea39c9b8`, retain only intended constructor/snapshot changes, restore regex and binding/schema declarations; reject pending journal in dedup. No tests disabled. E2E, installer and predecessor upgrade skipped for PR123. PR122 E2E, installer smoke and relocation passed, predecessor 3.8.0 step running at observation. New head requires full CI; legacy and UUID replacement still blocked. No release.


## CI #46694610738 — restore guard order
Exact tested SHA `f291ad533b6aa9230ab3b86df05a57793a615f15`: quality PASS; Windows 1093 tests (1089 pass, 1 fail, 3 skip), Linux 1093 (1091 pass, 1 fail, 1 skip). Same failure: live DB rejected by WAL guard before expected active-file diagnostic. Fix active database identity check before inspection, including hard-link alias, retain WAL rejection and original assertions. Add alias regression. Existing A-B-C-A module, recovery classification and journal tests passed in this run; no full Electron A-B-C-A evidence. PR122 CI #46683272973 all non-release jobs passed, including official 3.8.0 installer check and QA predecessor data upgrade (not equivalent to live licensed production migration). PR123 E2E/installer skipped; new head pending CI. Legacy/UUID override remains blocked. No release.


## Exceptional recovery candidate
Parent `2b4fae643cbf9fdd5d4494d6097d79e9775d70a7`: add one-shot staged SQLite business-data recovery for legacy original MST marker with consistent company rows, or same-MST different UUID with verified manifest. Native warning shows source/target UUID and SHA, cancel default; fresh admin authentication and session/registry checks before commit. Target UUID remains unchanged: NOT physical database replacement. Unverified legacy, foreign identities, external exceptional import and legacy JSON remain blocked. Legacy provenance is operator attestation, not signature. Add injected write rollback/one-shot/UUID preservation test; not executed yet. Full Electron A-B-C-A and 210-criteria acceptance pending. No release.


## External exceptional SQLite and Electron isolation candidate
Parent `f3020daac1b89ff2e816e869afba500dacb019b5`: external SQLite pick now permits eligible exceptional sources only into the backup repository after staged digest/identity checks; actual restore still requires native confirmation and fresh admin authentication. No automatic data write. Legacy JSON remains blocked. Add real Electron third-company setup and A-B-C-A launches with distinct owner fixtures and UUID checks; role/token/draft isolation and native dialog cancel/approve tests still pending. New tests not executed. Matrix remains PARTIAL/BLOCKED; no release.


## Native recovery cancellation E2E candidate
Parent `5f73d90c195d01ff8584bd0bf6d08e365b29d72b`: add external legacy fixture with original MST marker, actual Electron restorePick and restore IPC, real admin credential window, intercept only native dialog response to simulate Cancel. Assert default/cancel index, MST/UUID/SHA text, unchanged owners and UUID. Approval/wrong-password and different roles remain untested in Electron. Matrix inventory: 210 criteria; TC 63 PARTIAL/9 BLOCKED; LC 40 PARTIAL/8 BLOCKED; FSC 30 PARTIAL; RC 60 BLOCKED. No PASS promoted. CI pending.


## Recovery approval and negative authentication E2E
Parent `7bed75cca9b84f5666fd99408ffdf6e400879cda`: subscribe to admin window before IPC and before first credential submission to avoid missing second prompt; add second-prompt cancel, incorrect password and correct password cases with unchanged owner list on denial and UUID preserved on success. Revalidate registry binding after asynchronous confirmation/authentication. OS dialog response simulated, actual Electron IPC and credential windows. No new PASS; tests pending CI. Session-switch, role/token/draft/backup isolation, legacy JSON and physical UUID replacement remain outstanding. Previous CI runs canceled are not evidence. No release.


## Recovery session and backup isolation checkpoint
Parent `eb6518b80172bd6061855cff5a16cc553a1f4d8a`: block company switching while admin prompt is active, recheck full session state before exceptional commit; bind verified JSON to actual manifest identity, target UUID and 120-second expiry. Add Electron concurrent switch denial and A-B-C-A auto backup list/foreign backup verify IPC assertions. New tests not executed. This is switch prevention, not a forced session-change fault injection. Account/role/token/draft isolation, legacy JSON provenance and physical UUID replacement remain outstanding. CI #46776273487 quality passed, other jobs running at observation; no new PASS promoted. No release.


## Legacy JSON counterpart and scoped member E2E
Parent `c9b541301f76192a35553e19ab5d32df7cb613ac`: permit manifest-less JSON only if complete serialized payload matches a same-UUID SQLite sibling with verified manifest; no trust in company rows alone. Existing verified JSON one-shot/session expiry and admin gate retained. Exact serialization deliberately conservative; standalone legacy JSON and different UUID JSON remain blocked. Add unit fixture and real Electron A-B-C-A member registry/role/owner-only denial assertions. Token/draft isolation, physical replacement journal and fault injection still pending. No tests executed for this commit; no new acceptance PASS. No release.

## Tự rà soát các điều kiện của revision 02/12/2026

- G0 giữ PARTIAL. Xác nhận repo FSC, Product ID `com.hakgroup.hakqn`, App ID `vn.hakgroup.hakqn.hosokhaithac`, baseline production `v3.9.0` tại `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Bộ cài `HAKQN-HoSoKhaiThac-Setup-3.9.0.exe`, 132.944.892 byte, SHA-256 `f87d999076dd090b8421b5e478dd221882a579e68891bad384cce92a3e4abfa1`. Phiên bản ứng viên 3.9.1. Mốc CI xanh trước khi cập nhật là `89dc97b`, dùng làm bằng chứng lịch sử.
- G1–G2 giữ PARTIAL. Manifest V2 dùng cho sao lưu toàn bộ, xuất trực tiếp, tự động và snapshot có định danh. V1 vẫn kiểm tra được. Dọn vòng đời chỉ áp dụng với bản V2 đúng loại và định danh SQLite; dữ liệu không rõ nguồn vẫn được giữ. Cảnh báo hết hạn trên màn làm việc kiểm lại mỗi phút hoặc khi quay lại cửa sổ. Xác thực IPC tiếp tục do tiến trình chính kiểm soát.
- G3 giữ PARTIAL. Backup/restore và đổi công ty đã chạy Electron Linux. Pipeline Windows bổ sung bộ cài production liền trước, kiểm SHA-256, cài thử và từ chối khi thiếu giấy phép. Nâng cấp/gỡ/cài lại có dữ liệu dùng QA từ đúng commit nguồn cũ. Một bước riêng cài đè production 3.9.0 bằng bộ cài production mới, so hash tệp cài với gói và kiểm tra SQLite không đổi trong hồ sơ chưa cấp phép. Còn kết quả Windows của ứng viên mới và xác minh bằng giấy phép production thật.
- G4 giữ PARTIAL. Tầng QA thực hiện ký/xác minh Ed25519, grant một lần, journal trước khi ghi credential và đăng nhập lại cho hai scope; adapter thử chưa xác minh tương thích dây HAKR1/HAKRA1. QA SID gọi `LogonUserW` và đối chiếu SID với tài khoản Windows tạm. Còn bootstrap, enrollment, migration, UI step-up, thu hồi session thực tế và quy trình đổi SID.
- G5 vẫn chờ điều kiện phát hành. Bằng chứng đợt này là tự rà soát và QA, chưa có KCS độc lập. Giữ PR nháp, theo dõi CI ứng viên qua PR #123.


## Nghiệm thu kỹ thuật QA — Candidate `c65c11000b6ee34bd9e5f6139f3f366594f09f20` (02/12/2026)

- **CI tham chiếu tại `3a6fdb65aa6bfbdaf85dbb877dd1c4c3952ac0ea`**:
  - Run `46895219227` (`push`): `quality` PASS, `e2e-pdf` PASS, `build` FAIL ở bước `Kiểm thử đầu-cuối (Electron)` (154/155 bộ đạt; `e2e-datlai-mat-khau` timeout 15000ms tại dòng 140 `#resetNewForm:not([hidden])` vòng HTML quản trị).
  - Run `46895234049` (`pull_request` #123): cả 3 job (`quality`, `e2e-pdf`, `build`) PASS; `release` skipped.
- **Kiểm thử cục bộ Windows tại `c65c11000b6ee34bd9e5f6139f3f366594f09f20`**:
  - `npm test`: 1152 ca (1148 đạt, 0 lỗi, 4 bỏ qua — gồm `hakr1.test.js`, `recovery-grant.test.js`, `recovery-license-center-e2e.test.js`, `recovery-rc01-rc60.test.js`, `physical-replace-and-recovery.test.js`, `database-lease-extended.test.js`, `google-auth.test.js`, `installer-preflight.test.js`, `installer-nsh.test.js`).
  - E2E trọng tâm (`e2e-capphep` 57/57, `e2e-capphep-html` 16/16, `e2e-datlai-mat-khau` 36/36, `e2e-congty-giayphep` 175/175, `e2e-tai-khoan` 4/4, `e2e-khoi-phuc-ngoai` 15/15): 303/303 đạt.
- **Kiểm thử cổng cài đặt NSIS thật (`HAKQN-HoSoKhaiThac-Setup-3.9.1-QA.exe`, SHA-256 `C0542361E40BCDAACE79993E351AFB562052C75B92C3DD26794456C9D3EE43FC`)**:
  - Cài im lặng `/S`, smoke `create`/`verify`, `--hakqn-license-check` chỉ đọc (không đổi file/DB), APP đang chạy (thoát mã 3), `company-switch-journal.json` chưa commit (thoát mã 3, giữ nguyên file), khóa ghi/backup DB đang giữ (thoát mã 3), `acquireSetupLock` đồng thời (`--hakqn-license-check` thoát mã 3, mở app bị chặn bởi `dialog.showErrorBox`), cài đặt bị dừng cưỡng chế & khôi phục `/S`, cập nhật im lặng bảo toàn DB.
- **Nâng cấp production `V3.9.0` → `3.9.1`**:
  - Tải `HAKQN-HoSoKhaiThac-Setup-3.9.0.exe` từ GitHub Release `v3.9.0`, đối chiếu kích thước `132,944,892` byte và SHA-256 `F87D999076DD090B8421B5E478DD221882A579E68891BAD384CCE92A3E4ABFA1` khớp `BUILD_INFO.txt`.
  - Cài đè QA 3.9.1 và gỡ/cài lại bảo toàn nguyên vẹn từng byte 7 tệp nền (`settings.json`, `companies.json`, `local-account.json`, `license-4001234567.haklic`, `license-clock.bin`, `hakqn.sqlite`, `backup-v390-manual.sqlite`).
  - Cài đè Official `3.9.1` (`2A9365F73FCCD2E8EA23D8167287D753A98AFB58D13AC21E0053B9D929089087`) lên V3.9.0: `app.asar` khớp bản đóng gói, `--hakqn-license-check` thoát mã 1 không chạm SQLite, `--hakqn-activate-install` mở màn kích hoạt và giữ `setupLock` (chặn check song song với mã 3).
- **Bộ cài ứng viên cuối (`dist/HAKQN-HoSoKhaiThac-Setup-3.9.1.exe`)**:
  - Version `3.9.1`, Product ID `com.hakgroup.hakqn`, App ID `vn.hakgroup.hakqn.hosokhaithac`.
  - Kích thước `132,963,895` byte, SHA-256 `2A9365F73FCCD2E8EA23D8167287D753A98AFB58D13AC21E0053B9D929089087`.
  - `node scripts/license-policy.js asar dist/win-unpacked/resources/app.asar`: `qa=false`, khóa HAK chính thức `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`; `better-sqlite3` native `.node` đã unpack.
- **Trạng thái bàn giao**: **SẴN SÀNG KIỂM (KCS ĐỘC LẬP)** với phạm vi ngoại lệ còn mở: cần push `c65c110` để lấy full CI 155 bộ E2E trên GitHub Actions và kiểm tra bằng giấy phép production V4 thật do chủ sở hữu cấp trên máy sạch; HAKR1 production vẫn tắt (`hakr1Enabled=false`) cho tới khi được phê duyệt.

## Tiếp quản P0 đợt 9–10 — ứng viên `c71aa1843bcc06b776468bce81fb14e304282b0f` (08/12/2026)

- Không đổi mã sản phẩm trong đợt 9–10; chỉ test, harness, kịch bản NTFS và hồ sơ. Không đổi trạng thái hàng nào trong ma trận (86 PASS / 114 PARTIAL / 10 BLOCKED).
- Lỗi chập chờn đã xác định nguyên nhân gốc và sửa: S6 (đường 8.3), `e2e-datlai-mat-khau` (harness bắt nhầm lần tải `.hakkey`), LC-35/LC-41 (test trộn đồng hồ thật/ảo).
- CI `c71aa18`: run push 47952765915 và run PR 47952776926 xanh — unit Windows 1434/0/5 (5 ca chmod/symlink chạy và đạt ở Linux không root: 1439/0/0), NTFS 81/81, e2e 170/170, cài/nâng cấp từ 1.0.0 → 3.9.0, gỡ/cài lại, cài đè bản phát hành.
- Bộ cài phát hành ứng viên (run 47952765915, artifact 16124207588): 132970905 byte, SHA-256 `6D5383C16F8EA122DE8C1515563046DBBC5B6F0EA4353B0FF304FD24DDAB8A79`; chưa ký Authenticode, chưa attestation. Bản dựng không tất định (run PR cùng commit ra EXE khác byte).
- Gemini PR #129 (`21813ab`): synthetic 11/12 ca PASS (synthetic), ca 9 PARTIAL; chưa gọi API thật.
- Trạng thái: **chờ KCS độc lập lần 2** (`docs/KCS_LAN2_BAN_GIAO_3.9.1.md`) và các điều kiện ngoài (`docs/GOI_NGHIEM_THU_THAT.md`). Agent không tự kết luận nghiệm thu.
