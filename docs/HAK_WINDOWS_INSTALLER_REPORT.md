## Mốc kiểm tiếp theo ngày 03/12/2026

- SHA `5050d7b1e6fc8b61b869ff74e306285ad5bc6c08` qua 3/3 job ở [CI 47036902331](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331). Windows cài sạch, chạy, ghi, nâng cấp và kiểm Setup mở song song đạt. Windows Electron 156/156 bộ, 3.241 kiểm tra đạt, 6 mục bỏ qua theo công cụ hoặc fixture. Word/PDF chạy 159 kiểm tra.
- [Artifact 15688907920](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331/artifacts/15688907920) có EXE 132.967.615 byte, SHA-256 `eb5430d5b56f13361b7a14d5679ca81a8e0caec854eeece4f25100be368b5d02`. ZIP khớp digest GitHub. BUILD_INFO.txt, BUILD_INFO.json và SHA256SUMS.txt khớp. Đối chiếu trực tiếp 96 tệp `src/` và `renderer/` trong app.asar đều khớp SHA. Gói dùng policy HAK V4 chính thức, qa=false. Nâng cấp trên hồ sơ chưa có giấy phép đạt, Authenticode chưa ký.
- LT-13 nằm tại SHA mã `f6aac3b52b18e549efb11763ea0661c3c470d1bd`. Nhập lặp theo lô giữ JSON, dấu thời gian nguồn, băm lô và không tạo bản nháp. Phiếu cân chỉ cập nhật dấu nguồn sau khi lưu thành công. Đối chiếu 206/206 XML bản in không khác. Cần CI đúng HEAD nhận LT-13 trước khi xác nhận artifact mới.
- Ma trận 210 mục có 3 PASS, 190 PARTIAL và 17 BLOCKED. G0–G4 còn chứng cứ bắt buộc và G5 còn điều kiện phát hành. Máy Windows giữ được hồ sơ đã kích hoạt, mất điện vật lý và KCS quyết định trên SHA cuối thuộc đợt nghiệm thu riêng.

# FSC 3.9.1 — bộ cài và bằng chứng Windows

Baseline phát hành v3.9.0 được băm lại SHA-256 `f87d999076dd090b8421b5e478dd221882a579e68891bad384cce92a3e4abfa1`. Artifact #526 của SHA `5ddf3f15e78eb6007a7bfcf3e46f364f541537ee` khớp BUILD_INFO và đã cài đè silent trên hồ sơ chưa cấp phép. Workflow tích hợp bổ sung smoke Setup, APP đang mở và journal, cùng BUILD_INFO.json và SHA256SUMS.txt. [Bằng chứng baseline](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/releases/tag/v3.9.0)

Trên máy Windows nghiệm thu, sao lưu hồ sơ trước khi nâng cấp và đóng toàn bộ APP. Chọn cập nhật vào thư mục cũ, xác nhận license, tài khoản, cấu hình, bản nháp, dữ liệu và bản in trước khi dùng tiếp. Khi phải hoàn tác, bảo toàn thư mục dữ liệu và dùng bản dự phòng đã kiểm cùng phiên bản tương thích. KCS phải đối chiếu chính file EXE cuối.
---

# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

Kế thừa docs/GHI_CHU_PHAT_HANH_3.9.0.md và CI PR #120 run 46639069925. Main run 46647882388 đang chạy tại lúc khảo sát. PR #122 candidate chưa test. V3.8.0 production → migration QA trước đó không chứng minh giữ giấy phép production; cần test bằng khóa giả lập, cài mới/update/reinstall, hash BUILD_INFO và QA/production asar. Không phát hành.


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
