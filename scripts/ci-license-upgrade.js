'use strict';
// Windows source-level upgrade: real activation, DPAPI and signed test license.
// Never inject the test issuer into a packaged or published application.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { _electron: electron } = require('playwright-core');
const { taoKhoaThu, maPhanHoi, taoFile } = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const old = process.env.HAKQN_BASELINE_SOURCE;
const mst = '4001234567';
const cfg = {TenCty:'HAK CI TEST COMPANY', DiaChi:'QA', MST:mst, SDT:''};
const run = async () => {
  assert.equal(process.platform,'win32');
  assert.ok(old, 'Missing pinned baseline source');
  assert.equal(require(path.join(old,'package.json')).version,'3.8.0');
  const ud = fs.mkdtempSync(path.join(os.tmpdir(),'hakqn-dpapi-upgrade-'));
  const key = taoKhoaThu();
  const env = {...process.env, HAKQN_USERDATA:ud, HAKQN_LICENSE_ENFORCE:'1',
    HAKQN_LICENSE_ISSUER:key.publicKey, HAKQN_CLOSE:'discard'};
  for (const k of ['HAKQN_LICENSE_PLAIN','HAKQN_LICENSE_MACHINE','HAKQN_SMOKE',
    'HAKQN_SMOKE_PHASE','HAKQN_DB']) delete env[k];
  let app;
  const launch = async dir => {
    const policy = require(path.join(dir,'src/license-policy.json'));
    // Current CI checkout is QA for installer tests; use an isolated copy
    // of its source policy with qa=false, restored in finally by caller.
    assert.equal(policy.qa,false);
    return electron.launch({executablePath:require('electron'),args:[dir,'--no-sandbox'],env,timeout:60000});
  };
  const policyFile = path.join(root,'src/license-policy.json');
  const original = fs.readFileSync(policyFile);
  try {
    const policy = JSON.parse(original.toString('utf8'));
    policy.qa=false;
    fs.writeFileSync(policyFile,JSON.stringify(policy));
    app=await launch(old);
    let w=await app.firstWindow();
    await w.waitForFunction(()=>/^HAK4\./.test(document.getElementById('requestCode')?.value||''),null,{timeout:60000});
    const wire=await w.inputValue('#requestCode');
    await w.fill('#replyCode',maPhanHoi(wire,key));
    await w.setInputFiles('#setupFile',{name:'test.haksetup',mimeType:'application/json',buffer:taoFile(wire,key,{config:cfg})});
    await w.click('#activateBtn');
    await w.waitForSelector('#side',{timeout:60000});
    await app.close(); app=null;
    const source=path.join(ud,'license.haklic');
    const bytes=fs.readFileSync(source);
    assert.ok(bytes.length>0);
    assert.throws(()=>JSON.parse(bytes.toString('utf8')));
    const db=path.join(ud,'hakqn.sqlite');
    assert.equal(require('../src/congtygp').docDuLieu(db).marker,mst);
    // Reopen the same profile with current application and the same issuer.
    app=await launch(root); w=await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="'+mst+'"]',{timeout:60000});
    assert.equal(await w.$('#requestCode'),null);
    const ds=JSON.parse(fs.readFileSync(path.join(ud,'companies.json'),'utf8'));
    assert.equal(ds.active,mst);
    assert.equal(ds.items.length,1);
    assert.equal(ds.items[0].mst,mst);
    assert.ok(fs.readFileSync(source).equals(bytes));
    assert.ok(fs.readFileSync(path.join(ud,'license-'+mst+'.haklic')).equals(bytes));
    assert.equal(require('../src/congtygp').docDuLieu(db).marker,mst);
    assert.equal((await w.evaluate(()=>window.hak.owners.list())).ok,false);
    await app.close();app=null;
    app=await launch(root);w=await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="'+mst+'"]',{timeout:60000});
    assert.equal(await w.$('#requestCode'),null);
    console.log('PASS: v3.8 signed test license / Windows DPAPI / v3.9 migration and restart');
  } finally {
    if(app) await app.close().catch(()=>{});
    fs.writeFileSync(policyFile,original);
    fs.rmSync(ud,{recursive:true,force:true});
  }
};
run().catch(e=>{console.error(e);process.exitCode=1;});
