"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

assert(process.env.LUONG_APP, "Set LUONG_APP to the unpackaged LuongHAK_Offline directory");
const luong = path.resolve(process.env.LUONG_APP);
const { chromium, _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const electron = process.env.ELECTRON_PATH || require(require.resolve("electron", { paths: [luong] }));
const { createCompanyRegistry } = require(path.join(luong, "v33/company-registry.js"));
const { canon, createO04Recovery } = require(path.join(luong, "main/license/recovery-o04.js"));

const ledgerKey = "hak-recovery-qa-ledger-v1";
const vaultPassword = "FixtureQaVaultPassword2026";
const oldPassword = "FixtureOldPassword2026";
const newPassword = "FixtureNewPassword2026";
const username = "qa-admin";
const machine = crypto.randomBytes(16).toString("base64url");
const mst = "0100000001";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "hak-rc2-luong-"));
const html = fs.readFileSync(path.join(__dirname, "HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html"));

function decode(wire) {
  return JSON.parse(Buffer.from(wire.split(".")[1], "base64url"));
}

async function run() {
  const server = http.createServer((req, res) => {
    if (req.url !== "/") { res.writeHead(404).end(); return; }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }).end(html);
  });
  let browser, app;
  try {
    await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("http://127.0.0.1:" + server.address().port + "/#recovery");
    const at = (id) => page.locator("#" + id);
    const status = (pattern) => page.waitForFunction(
      ({ source }) => new RegExp(source).test(document.querySelector("#rqStatus").textContent),
      { source: pattern.source }
    );
    const count = () => at("rqRows").locator("tr").count();
    const noIssue = async (expectedCount) => {
      assert.equal(await at("rqResult").isVisible(), false);
      assert.equal(await at("rqReply").inputValue(), "");
      assert.equal(await count(), expectedCount);
    };
    const inspect = async (wire) => {
      await at("rqWire").fill(wire);
      await at("rqInspect").click();
    };
    const prepare = async (password, verified = true) => {
      await at("rqChannel").selectOption({ index: 1 });
      await at("rqOperator").fill("QA fixture");
      await at("rqReason").fill("RC2 interoperability assurance");
      await at("rqVerified").setChecked(verified);
      await at("rqPassword").fill(password);
    };
    const sign = async (password = vaultPassword) => {
      await prepare(password);
      await at("rqSign").click();
    };

    await at("rqNew").fill(vaultPassword);
    await at("rqRepeat").fill(vaultPassword);
    await at("rqKeyForm").getByRole("button").click();
    await status(/Đã tạo kho khóa QA/);
    const download = page.waitForEvent("download");
    await at("rqPublic").click();
    const publicKeyPath = path.join(root, "qa-public.jwk");
    await (await download).saveAs(publicKeyPath);
    const { x: publicKey } = JSON.parse(fs.readFileSync(publicKeyPath, "utf8"));

    const registry = createCompanyRegistry(root);
    assert.equal(registry.setupInstallAdmin(username, oldPassword).ok, true);
    const co = registry.registerCompany({ name: "Công ty kiểm thử RC2", mst, accessMode: "account" }).company;
    assert(co);
    const launch = (enabled) => _electron.launch({
      executablePath: electron,
      args: ["--no-sandbox", luong],
      env: {
        ...process.env, HAK_USER_DATA: root, HAK_LICENSE_DIR: path.join(root, "test-license"),
        HAK_LICENSE_TEST_PUBKEY: publicKey, HAK_LICENSE_PROTECTOR: "plain", HAK_O04_QA: enabled ? "1" : "0",
        HAK_LICENSE_MACHINE_OVERRIDE: machine, HAK_NO_LAUNCHER: "", HAK_NO_SHELL: "1"
      }
    });
    app = await launch(true);
    const appPage = await app.firstWindow();
    appPage.setDefaultTimeout(12000);
    const launcher = appPage.locator("[data-launcher]");
    await launcher.waitFor();
    await launcher.getByRole("button", { name: /Thêm công ty/ }).click();
    await appPage.getByRole("button", { name: /Quên mật khẩu Install Admin/ }).click();
    const recoveryDialog = appPage.locator("#modal");
    const requestField = recoveryDialog.locator("textarea[readonly]");
    let request = await requestField.inputValue();
    if (!request && process.env.RC2_DIAGNOSTIC_BASELINE === "1") {
      console.log("FAIL BASELINE · Luồng Electron tạo mã nhưng textarea chỉ có thuộc tính value, ô hiển thị trống");
      request = await requestField.getAttribute("value");
    }
    assert.match(request, /^HAKR1\./);
    assert.equal(decode(request).scope.accountId, username);

    const unknown = "HAKR1." + Buffer.from(canon({ ...decode(request), product: "com.hakgroup.unregistered" })).toString("base64url");
    await inspect(unknown);
    await status(/chưa có adapter/);
    assert.equal(await at("rqSign").isDisabled(), true);
    await noIssue(0);
    console.log("PASS RC-51 · Product chưa đăng ký bị từ chối tại trang RC2, không tạo phản hồi hoặc bản ghi");

    await inspect(request);
    await status(/Đã kiểm tra định dạng/);
    await prepare(vaultPassword, false);
    await at("rqSign").click();
    assert.equal(await at("rqVerified").evaluate((el) => el.validity.valueMissing), true);
    await noIssue(0);
    console.log("PASS RC-52 · Thiếu xác minh độc lập, form từ chối phát hành");

    await sign("FixtureWrongPassword2026");
    await page.waitForSelector("#rqStatus.error");
    assert.match(await at("rqStatus").textContent(), /mật khẩu/i);
    await noIssue(0);
    console.log("PASS RC-53 · Vault không xác thực lại, không tạo phản hồi hoặc bản ghi");

    const originalWrite = "originalQaLedgerWrite";
    await page.evaluate(({ key, saved }) => {
      window[saved] = Storage.prototype.setItem;
      Storage.prototype.setItem = function (item, value) {
        if (item === key) throw new DOMException("Lỗi ghi sổ QA", "QuotaExceededError");
        return window[saved].call(this, item, value);
      };
    }, { key: ledgerKey, saved: originalWrite });
    await sign();
    await status(/Lỗi ghi sổ QA/);
    await noIssue(0);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), ledgerKey), null);
    await page.evaluate((saved) => { Storage.prototype.setItem = window[saved]; delete window[saved]; }, originalWrite);
    console.log("PASS RC-54 · Ép lỗi ghi sổ và đối chiếu RC2 không báo thành công hoặc xuất mã");

    for (const field of ["rqOperator", "rqReason"]) {
      await prepare(vaultPassword);
      await at(field).fill("Mã thử: " + request.slice(0, 90));
      await at("rqSign").click();
      await status(/Xóa mã cấp phép/);
      await noIssue(0);
      assert.equal(await page.evaluate((key) => localStorage.getItem(key), ledgerKey), null);
    }
    await sign();
    await status(/Đã phát hành mã QA/);
    const response = await at("rqReply").inputValue();
    assert.equal(decode(response).requestHash, crypto.createHash("sha256").update(request).digest("base64url"));
    assert.equal(await count(), 1);
    await page.reload();
    assert.equal(await count(), 1, "Sổ phải đọc được sau khởi động lại trang");
    await page.evaluate(({ key, note }) => {
      const entries = JSON.parse(localStorage.getItem(key));
      entries[0].operator = note;
      entries[0].reason = note;
      localStorage.setItem(key, JSON.stringify(entries));
    }, { key: ledgerKey, note: response });
    const legacyLedger = await page.evaluate((key) => localStorage.getItem(key), ledgerKey);
    const [ledgerFile] = await Promise.all([page.waitForEvent("download"), at("rqExport").click()]);
    const exported = JSON.parse(fs.readFileSync(await ledgerFile.path(), "utf8"));
    assert.equal(exported.entries.length, 1);
    assert.equal(exported.entries[0].operator, "[Đã ẩn dữ liệu nhạy cảm]");
    assert.equal(exported.entries[0].reason, "[Đã ẩn dữ liệu nhạy cảm]");
    assert.equal(JSON.stringify(exported).includes(response), false);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), ledgerKey), legacyLedger);
    console.log("PASS LC-33 · Trình ký từ chối mã trong hai trường kiểm toán. JSON ẩn mã đã lưu và giữ nguyên sổ cũ.");
    await inspect(request);
    await sign();
    await status(/Yêu cầu đã cấp/);
    await noIssue(1);

    // Historical candidates generated the Company Admin request from the launcher.
    // The current candidate exercises Company Admin from its own login screen in
    // LuongHAK_Offline/tests/e2e/o04-company-rc2.cjs.
    if (process.env.RC2_LEGACY_COMPANY_PROBE === "1") {
      const companyRequest = await appPage.evaluate(() => window.hakRecoveryO04.request("COMPANY_ADMIN", ""));
      assert.equal(companyRequest.ok, true, companyRequest.error);
      await inspect(companyRequest.request);
      await status(/Đã kiểm tra định dạng/);
      const companyDetails = await at("rqDetails").textContent();
      for (const identity of [co.id, co.databaseId, mst]) assert(companyDetails.includes(identity), "Thiếu thông tin đối chiếu công ty");
      await sign();
      await status(/Đã phát hành mã QA/);
      const companyResponse = await at("rqReply").inputValue();
      const companyVerifier = createO04Recovery({ publicKey, machine: () => machine, enabled: true, stateDir: root });
      assert.equal(companyVerifier.verifyResponse(companyResponse, {
        expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin", expectedMst: mst,
        expectedCompanyId: co.id, expectedDatabaseId: co.databaseId
      }).ok, true);
      console.log("PASS COMPANY_ADMIN · Wire từ Electron và phản hồi từ HTML RC2 đi qua verifier thật; candidate chưa có luồng đổi mật khẩu COMPANY_ADMIN qua O04");
    }

    const passwordInput = recoveryDialog.getByPlaceholder(/Mật khẩu mới/);
    const confirmationInput = recoveryDialog.getByLabel("Nhập lại mật khẩu mới");
    const legacyCandidate = process.env.RC2_DIAGNOSTIC_BASELINE === "1" || process.env.RC2_LEGACY_COMPANY_PROBE === "1";
    await recoveryDialog.getByPlaceholder(/Dán phản hồi HAKRA1/).fill(response);
    const resetButton = recoveryDialog.getByRole("button", { name: "Đặt lại mật khẩu" });
    if (process.env.RC2_DIAGNOSTIC_BASELINE !== "1") {
      await passwordInput.fill("abc");
      if (!legacyCandidate) await confirmationInput.fill("abc");
      await resetButton.click();
      await recoveryDialog.getByText(/Mật khẩu mới (?:tối thiểu 8|cần từ 8 đến 256) ký tự/).waitFor();
    }
    await passwordInput.fill(newPassword);
    if (!legacyCandidate) await confirmationInput.fill(newPassword);
    await resetButton.click();
    await appPage.waitForFunction(() => {
      const visibleError = document.querySelector("#modal .warn");
      return !document.querySelector('#modal textarea[readonly]') || (visibleError && visibleError.getClientRects().length && visibleError.textContent.trim());
    });
    const resetError = await recoveryDialog.locator(".warn:visible").allTextContents();
    assert.deepEqual(resetError, [], "Ứng dụng từ chối phản hồi thật từ issuer. " + resetError.join(" | "));
    assert.equal(await appPage.evaluate(() => window.hakCompany.installAdminSession().active), false);
    const login = (password) => appPage.evaluate(({ username: user, password: pw }) => window.hakCompany.loginInstallAdmin(user, pw), { username, password });
    assert.equal((await login(oldPassword)).ok, false);
    assert.equal((await login(newPassword)).ok, true);
    const resetAsInstallAdmin = (wire, password) => appPage.evaluate(({ wire, username: user, password }) =>
      window.hakRecoveryO04.resetInstallAdmin(wire, user, password, password), { wire, username, password });
    const replay = await resetAsInstallAdmin(response, "FixtureLaterPassword2026");
    assert.equal(replay.ok, false);
    assert.match(replay.error, /chống phát lại/);
    assert.equal((await login(newPassword)).ok, true);
    assert.deepEqual(errors, []);
    const journal = fs.readFileSync(path.join(root, "o04-journal.jsonl"), "utf8").trim().split("\n").map((row) => JSON.parse(row).state);
    for (const state of ["PREPARED", "VERIFIED", "STAGED", "COMMITTING", "COMMITTED", "CLEANED"]) assert(journal.includes(state), state);
    console.log("PASS RC-57 INSTALL_ADMIN · Electron → Chromium RC2 → Electron. Mật khẩu mới đăng nhập được, mật khẩu cũ và mã dùng lại bị từ chối");

    if (process.env.RC2_ENOSPC === "1") {
      assert.equal(process.platform, "linux", "RC-38 uses the Linux /dev/full device");
      assert.equal(fs.statSync("/dev/full").isCharacterDevice(), true);
      const next = await appPage.evaluate(() => window.hakRecoveryO04.request("INSTALL_ADMIN", ""));
      assert.equal(next.ok, true, next.error);
      await inspect(next.request);
      await sign();
      await status(/Đã phát hành mã QA/);
      const nextResponse = await at("rqReply").inputValue();
      const names = ["install-admin.json", "o04-pending.json", "o04-grants.json", "o04-consumed.json"];
      const snapshot = () => names.map((name) => {
        try {
          return fs.readFileSync(path.join(root, name), "utf8");
        } catch (error) {
          if (error.code === "ENOENT") return null;
          throw error;
        }
      });
      const before = snapshot();
      const journalPath = path.join(root, "o04-journal.jsonl");
      await app.evaluate((_, journal) => {
        const nativeFs = process.getBuiltinModule("node:fs");
        const append = nativeFs.appendFileSync;
        globalThis.restoreRc2JournalAppend = () => { nativeFs.appendFileSync = append; };
        nativeFs.appendFileSync = function (file, ...args) {
          return append.call(this, file === journal ? "/dev/full" : file, ...args);
        };
      }, journalPath);
      let failed;
      try {
        failed = await resetAsInstallAdmin(nextResponse, "FixtureLaterPassword2026");
      } finally {
        await app.evaluate(() => {
          globalThis.restoreRc2JournalAppend();
          delete globalThis.restoreRc2JournalAppend;
        });
      }
      assert.equal(failed.ok, false);
      assert.match(failed.error, /ENOSPC/);
      const after = snapshot();
      const changed = names.filter((_, i) => before[i] !== after[i]);
      assert.equal((await login(newPassword)).ok, true, "Mật khẩu hợp lệ phải giữ nguyên");
      assert.deepEqual(changed, [], "RC-38 · App chặn ENOSPC và giữ credential. Rollback chưa nguyên vẹn vì đã thay đổi: " + changed.join(", "));
      const recovered = await resetAsInstallAdmin(nextResponse, "FixtureLaterPassword2026");
      assert.equal(recovered.ok, true, recovered.error);
      assert.equal((await login("FixtureLaterPassword2026")).ok, true);
      console.log("PASS RC-38 · Electron giữ nguyên trạng thái khi journal gặp ENOSPC. Sau khi bỏ lỗi, cùng phản hồi đổi mật khẩu thành công");
    }

    await app.close();
    app = await launch(false);
    const disabledPage = await app.firstWindow();
    await disabledPage.locator("[data-launcher]").waitFor();
    assert.equal((await disabledPage.evaluate(() => window.hakRecoveryO04.status())).enabled, false);
    assert.equal((await disabledPage.evaluate(() => window.hakRecoveryO04.request("INSTALL_ADMIN", ""))).code, "O04_DISABLED");
    console.log("PASS Cổng QA · Mở lại Electron với HAK_O04_QA=0 từ chối tạo yêu cầu O04");
  } finally {
    if (app) await app.close();
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
