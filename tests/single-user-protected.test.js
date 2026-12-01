'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {LocalAccount} = require('../src/local-account');
const {openCompanyAccount} = require('../src/company-account');
const credentials = {user:'company-admin',password:'Single-Test-2026!',confirm:'Single-Test-2026!'};

test('protected single-user choice persists, opens without login and requires valid administrative credentials', async t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'hak-single-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const a=openCompanyAccount(root,'4001234567');
  assert.equal(a.mode,'setup');
  assert.equal((await a.configureSingle({...credentials,confirm:'incorrect'})).ok,false);
  assert.equal(a.mode,'setup');
  assert.equal((await a.configureSingle(credentials)).ok,true);
  assert.equal(a.mode,'single');
  assert.equal(a.unlocked,true);
  assert.equal(a.status().protectedSingle,true);
  const reopened=openCompanyAccount(root,'4001234567');
  assert.equal(reopened.mode,'single');
  assert.equal(reopened.unlocked,true);
  assert.equal(reopened.status().protectedSingle,true);
  assert.equal((await reopened.verifySingle({...credentials,password:'incorrect'})).ok,false);
  assert.equal((await reopened.verifySingle(credentials)).ok,true);
  assert.equal((await reopened.configureSingle(credentials)).ok,false);
  assert.equal(openCompanyAccount(root,'4001234568').mode,'setup');
  const raw=fs.readFileSync(reopened.file,'utf8');
  assert.ok(!raw.includes(credentials.password));
  assert.ok(/^[a-f0-9]{64}$/.test(JSON.parse(raw).hash));
});

test('legacy single-user record is readable but has no step-up authority',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'hak-single-old-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'local-account.json'),JSON.stringify({version:1,mode:'single'}));
  const a=new LocalAccount(root,{requireSetup:true});
  assert.equal(a.mode,'single');
  assert.equal(a.status().protectedSingle,false);
  assert.equal((await a.verifySingle(credentials)).ok,false);
});

test('malformed protected single-user credential fails closed',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'hak-single-bad-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'local-account.json'),JSON.stringify({version:1,mode:'single',user:'admin',hash:'bad'}));
  const a=new LocalAccount(root,{requireSetup:true});
  assert.equal(a.mode,'unavailable');
  assert.equal(a.unlocked,false);
});

test('protected single-to-multiple conversion cannot overwrite administrator credentials',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'hak-single-convert-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const a=openCompanyAccount(root,'4001234567');
  assert.equal((await a.configureSingle(credentials)).ok,true);
  const before=JSON.parse(fs.readFileSync(a.file,'utf8'));
  const wrong={user:'other-admin',password:'Different-Test-2026!',confirm:'Different-Test-2026!'};
  assert.equal((await a.request('create',wrong)).ok,false);
  assert.equal(a.mode,'single');
  // Credentials/mode unchanged, but a failed verification must persist its throttle.
  assert.deepEqual(JSON.parse(fs.readFileSync(a.file,'utf8')),{...before,lockout:{failures:1,retryAt:0}});
  assert.equal((await a.request('create',credentials)).ok,true);
  assert.deepEqual(JSON.parse(fs.readFileSync(a.file,'utf8')),{...before,mode:'account'});
  const reopened=openCompanyAccount(root,'4001234567');
  assert.equal(reopened.mode,'account');
  assert.equal(reopened.unlocked,false);
  assert.equal((await reopened.request('login',wrong)).ok,false);
  assert.equal((await reopened.request('login',credentials)).ok,true);
  assert.equal((await reopened.request('disable',credentials)).ok,true);
  assert.deepEqual(JSON.parse(fs.readFileSync(a.file,'utf8')),before);
  assert.equal((await reopened.verifySingle(credentials)).ok,true);
});

test('owner account step-up verifies password without changing account mode',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hak-stepup-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const a=openCompanyAccount(root,'4001234567');assert.equal((await a.request('create',credentials)).ok,true);
 const before=JSON.parse(fs.readFileSync(a.file,'utf8'));
 assert.equal((await a.verifyAdmin({...credentials,password:'incorrect'})).ok,false);
 assert.equal(a.mode,'account');assert.equal(a.unlocked,true);
 assert.equal((await a.verifyAdmin(credentials)).ok,true);
 assert.deepEqual(JSON.parse(fs.readFileSync(a.file,'utf8')),before);
 a.unlocked=false;assert.equal((await a.verifyAdmin(credentials)).ok,false);
});
