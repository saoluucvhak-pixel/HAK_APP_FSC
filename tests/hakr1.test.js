'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {RecoveryGate,payload}=require('../src/hakr1');
const ctx={productId:'fsc',installId:'install-A',scope:'company',companyId:'A',databaseId:'db-A',accountId:'admin'};
function fixture(){
 const keys=crypto.generateKeyPairSync('ed25519');
 let now=1000000;
 const gate=new RecoveryGate(keys.publicKey.export({type:'spki',format:'pem'}),()=>now);
 const sign=(r,key=keys.privateKey)=>'HAKR1.'+crypto.sign(null,payload(r),key).toString('base64url');
 return {gate,sign,advance:n=>now+=n};
}
test('valid response consumed once',()=>{
 const {gate,sign}=fixture(),r=gate.issue(ctx),wire=sign(r);
 assert.equal(gate.consume(wire,ctx),true);
 assert.equal(gate.consume(wire,ctx),false);
});
for(const field of Object.keys(ctx))test('reject mismatched '+field,()=>{
 const {gate,sign}=fixture(),r=gate.issue(ctx);
 assert.equal(gate.consume(sign(r),{...ctx,[field]:field==='scope'?'installation':'other'}),false);
 assert.equal(gate.consume(sign(r),ctx),false);
});
test('expiry and backwards clock fail closed',()=>{
 for(const delta of [900000,-1]){
  const {gate,sign,advance}=fixture(),r=gate.issue(ctx);advance(delta);
  assert.equal(gate.consume(sign(r),ctx),false);
 }
});
test('reject foreign key and malformed wire',()=>{
 const {gate,sign}=fixture(),r=gate.issue(ctx);
 assert.equal(gate.consume(sign(r,crypto.generateKeyPairSync('ed25519').privateKey),ctx),false);
 assert.equal(gate.consume('HAKA4.invalid',ctx),false);
 assert.equal(gate.consume(sign(r)+'=',ctx),false);
 assert.equal(gate.consume(sign(r),ctx),true);
});
test('cancel and supersede invalidate old challenge',()=>{
 const {gate,sign}=fixture(),a=gate.issue(ctx);gate.cancel();
 assert.equal(gate.consume(sign(a),ctx),false);
 const b=gate.issue(ctx),c=gate.issue(ctx);
 assert.equal(gate.consume(sign(b),ctx),false);
 assert.equal(gate.consume(sign(c),ctx),true);
});

test('HAKR1 resets actual locked account without changing another account',async t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {LocalAccount}=require('../src/local-account');
 const {resetWithRecovery}=require('../src/hakr1');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hakr1-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const a=new LocalAccount(path.join(dir,'A'),{requireSetup:true});
 const b=new LocalAccount(path.join(dir,'B'),{requireSetup:true});
 for(const account of [a,b])assert.equal((await account.request('create',{user:'admin',password:'old-password',confirm:'old-password'})).ok,true);
 const locked=new LocalAccount(path.join(dir,'A')),before=fs.readFileSync(b.file);
 const {gate,sign}=fixture(),wire=sign(gate.issue(ctx));
 const credentials={password:'new-password',confirm:'new-password'};
 assert.equal((await resetWithRecovery(gate,wire,locked,()=>ctx,credentials)).ok,true);
 assert.equal(locked.unlocked,false);
 assert.equal((await resetWithRecovery(gate,wire,locked,()=>ctx,credentials)).ok,false);
 assert.deepEqual(fs.readFileSync(b.file),before);
 assert.equal((await locked.request('login',{user:'admin',password:'old-password'})).ok,false);
 assert.equal((await locked.request('login',{user:'admin',password:'new-password'})).ok,true);
});
test('failed password write consumes approval',async()=>{
 const {resetWithRecovery}=require('../src/hakr1');
 const {gate,sign}=fixture(),wire=sign(gate.issue(ctx));
 let writes=0;
 const account={mode:'account',unlocked:false,record:{user:'admin'},resetPassword:async()=>{writes++;return {ok:false};}};
 const credentials={password:'new-password',confirm:'new-password'};
 assert.equal((await resetWithRecovery(gate,wire,account,()=>ctx,credentials)).ok,false);
 assert.equal((await resetWithRecovery(gate,wire,account,()=>ctx,credentials)).code,'RECOVERY_DENIED');
 assert.equal(writes,1);
});

for(const failure of ['resolver throws','account mismatch'])test('HAKR1 cancels approval when '+failure,async()=>{
 const {resetWithRecovery}=require('../src/hakr1');
 const {gate,sign}=fixture(),wire=sign(gate.issue(ctx));
 let writes=0;
 const account={mode:'account',unlocked:false,record:{user:'admin'},resetPassword:async()=>{writes++;return {ok:true};}};
 const credentials={password:'new-password',confirm:'new-password'};
 const resolve=()=>{if(failure==='resolver throws')throw Error('database unavailable');return {...ctx,accountId:'other'};};
 assert.equal((await resetWithRecovery(gate,wire,account,resolve,credentials)).code,'RECOVERY_DENIED');
 assert.equal((await resetWithRecovery(gate,wire,account,()=>ctx,credentials)).code,'RECOVERY_DENIED');
 assert.equal(writes,0);
});
