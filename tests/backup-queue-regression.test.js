'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Exercise the actual main-process function with controlled backup completion.
function fixture() {
  const source = fs.readFileSync(path.join(__dirname,'../src/main.js'),'utf8');
  const start = source.indexOf('function runAutoBackup(');
  const end = source.indexOf('const autoBackupStale',start);
  assert.ok(start >= 0 && end > start);
  const pending = [];
  const ctx = vm.createContext({
    Settings:{load:()=>({autoKeep:7,autoChuKy:'ngay'})},
    app:{getPath:()=>'/test'},
    store:{rev:1},loc:{backupDir:'/test/backups'},
    autoBk:null,autoBkP:null,autoBkRev:null,
    AutoBackup:{tuDong:()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))},
    log:()=>{},path
  });
  vm.runInContext(source.slice(start,end),ctx);
  return {ctx,pending,run:()=>ctx.runAutoBackup(),busy:()=>ctx.autoBkP!==null};
}
const tick = () => new Promise(resolve=>setImmediate(resolve));
test('completed backup releases the company-switch guard',async()=>{
  const f=fixture();
  const p=f.run();
  await tick();
  assert.equal(f.busy(),true);
  f.pending[0].resolve({ok:true,skipped:true});
  await p;
  assert.equal(f.busy(),false);
});
test('queued backups remain serialized until the last task settles',async()=>{
  const f=fixture();
  const a=f.run(),b=f.run();
  await tick();
  assert.equal(f.pending.length,1);
  f.pending[0].resolve({ok:true,skipped:true});
  await a;
  await tick();
  assert.equal(f.pending.length,2);
  assert.equal(f.busy(),true);
  f.pending[1].resolve({ok:true,skipped:true});
  await b;
  assert.equal(f.busy(),false);
});
test('backup rejection releases the guard and allows retry',async()=>{
  const f=fixture();
  const a=f.run();
  await tick();
  f.pending[0].reject(new Error('test backup failure'));
  await a;
  assert.equal(f.busy(),false);
  assert.equal(f.ctx.autoBk.ok,false);
  const b=f.run();
  await tick();
  f.pending[1].resolve({ok:true,skipped:true});
  await b;
  assert.equal(f.busy(),false);
});
