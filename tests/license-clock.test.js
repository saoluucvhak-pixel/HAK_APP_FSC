'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {LicenseClock}=require('../src/license-clock');
const {GiayPhep}=require('../src/giayphep');
function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-clock-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let now=1800000000000;
  const key=crypto.randomBytes(32);
  const protect=s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);const body=Buffer.concat([c.update(s,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]);};
  const unprotect=b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8');};
  return {dir,advance:n=>{now+=n;},make:over=>new LicenseClock({dir,protect,unprotect,now:()=>now,...over})};
}
test('clock persists across restart and tolerates small correction without decreasing trusted time',t=>{
  const f=fixture(t),a=f.make();
  const start=a.check().now;
  f.advance(60000);
  assert.equal(a.check().now,start+60000);
  f.advance(-30000);
  assert.equal(a.check().now,start+60000);
  const b=f.make();
  assert.equal(b.check().now,start+60000);
  f.advance(-120001);
  assert.equal(b.check().code,'CLOCK_ROLLBACK');
  assert.equal(f.make().check().code,'CLOCK_ROLLBACK');
  f.advance(150001);
  assert.equal(b.check().ok,true);
});
test('clock state is shared by multiple company license objects',t=>{
  const f=fixture(t),clock=f.make();
  const start=clock.check().now;
  const make=mst=>{const gp=new GiayPhep({dir:f.dir,product:'com.hakgroup.hakqn',clock});gp.trangThai={valid:true,expiresAt:start/1000+86400,config:{mst}};return gp;};
  const a=make('4001234567'),b=make('0309999999');
  assert.equal(a.valid,true);assert.equal(b.valid,true);
  f.advance(-120001);
  assert.equal(a.valid,false);assert.equal(b.valid,false);
  assert.equal(b.status().code,'CLOCK_ROLLBACK');
});
test('corrupted clock or failed protection blocks authorization',t=>{
  const f=fixture(t),clock=f.make();
  assert.equal(clock.check().ok,true);
  fs.writeFileSync(clock.file,'corrupted');
  const b=f.make();
  assert.equal(b.check().code,'CLOCK_UNAVAILABLE');
  assert.equal(fs.readFileSync(clock.file,'utf8'),'corrupted');
  fs.rmSync(clock.file);
  const c=f.make({protect:()=>{throw Error('storage failure');}});
  assert.equal(c.check().code,'CLOCK_UNAVAILABLE');
  assert.equal(fs.existsSync(c.file),false);
});
test('check-only kiểm tra đồng hồ mà không tạo hoặc cập nhật mốc thời gian', t => {
  const f = fixture(t), check = f.make({readOnly:true}), writer = f.make();
  assert.equal(check.check({force:true}).ok, true);
  assert.equal(fs.existsSync(check.file), false);
  assert.equal(writer.check().ok, true);
  const before = fs.readFileSync(writer.file);
  f.advance(60001);
  assert.equal(f.make({readOnly:true}).check({force:true}).ok, true);
  assert.deepEqual(fs.readFileSync(writer.file), before);
  f.advance(-240001);
  assert.equal(f.make({readOnly:true}).check().code, 'CLOCK_ROLLBACK');
});
