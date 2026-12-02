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
