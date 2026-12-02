'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {generateKeyPairSync,sign} = require('node:crypto');
const test = require('node:test');
const {LocalAccount} = require('../src/local-account');
const {RecoveryGrant} = require('../src/recovery-grant');

const MINUTE = 60000;
const oldPassword = 'Fixture-Initial-Password';
const newPassword = 'Fixture-Renewed-Password';
// Fixture only. It exercises signature verification, not O04 wire compatibility.
const bytesOf = (claims,domain='qa/o04/sign/recovery-response') => Buffer.from(JSON.stringify([domain,claims]));

function fixture(t,scope='COMPANY_ADMIN') {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-o04-qa-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const context={productId:'com.hakgroup.hakqn',installId:'qa-install',scope,accountId:'qa-admin',mst:scope==='COMPANY_ADMIN'?'4001234567':null};
  const key=generateKeyPairSync('ed25519');
  let clock=1850000000000;
  const journalDir=path.join(dir,'credential-journal');
  const gate=new RecoveryGrant({publicKey:key.publicKey,now:()=>clock,journalDir,
    signedResponse:({claims,signature})=>({claims,signature,bytes:bytesOf(claims)})});
  const issueResponse=(request,{changes={},domain,keyOverride}={})=>{
    const claims={...request,issuedAt:clock,expiresAt:clock+15*MINUTE,...changes};
    return {claims,signature:sign(null,bytesOf(claims,domain),keyOverride||key.privateKey)};
  };
  return {dir,context,gate,journalDir,issueResponse,advance:ms=>{clock+=ms;}};
}

for(const scope of ['COMPANY_ADMIN','INSTALL_ADMIN']) test('QA issuer → grant → credential reset → re-login for '+scope,async t=>{
  const {dir,context,gate,journalDir,issueResponse}=fixture(t,scope);
  const accountDir=path.join(dir,'target'), unrelatedDir=path.join(dir,'other');
  const initial={user:context.accountId,password:oldPassword,confirm:oldPassword};
  assert.ok((await new LocalAccount(accountDir,{requireSetup:true}).request('create',initial)).ok);
  assert.ok((await new LocalAccount(unrelatedDir,{requireSetup:true}).request('create',initial)).ok);
  const otherBefore=fs.readFileSync(path.join(unrelatedDir,'local-account.json'));
  const account=new LocalAccount(accountDir);
  const request=gate.issue(context), response=issueResponse(request);
  assert.equal(request.expiresAt-request.issuedAt,24*60*MINUTE);
  assert.deepEqual(gate.authorize(response,context),{ok:true,expiresAt:request.issuedAt+5*MINUTE});
  const revocations=[];
  const credentials={password:newPassword,confirm:newPassword};
  const [result,replay]=await Promise.all([
    gate.reset(account,()=>context,credentials,x=>revocations.push(x.scope)),
    gate.reset(account,()=>context,credentials,()=>assert.fail('replayed'))
  ]);
  assert.ok(result.ok);
  assert.ok(!replay.ok&&!gate.authorize(response,context).ok);
  assert.deepEqual(revocations,[scope]);
  assert.equal(account.unlocked,false);
  assert.equal(JSON.parse(fs.readFileSync(path.join(journalDir,request.requestId+'.spent'),'utf8')).scope,scope);
  assert.ok(!(await account.request('login',initial)).ok);
  assert.ok((await account.request('login',{user:context.accountId,password:newPassword})).ok);
  assert.deepEqual(fs.readFileSync(path.join(unrelatedDir,'local-account.json')),otherBefore);
});

test('QA verification rejects tampering, scope and signature domain; grant expires',async t=>{
  const {context,gate,issueResponse,advance}=fixture(t);
  let request=gate.issue(context);
  const wrongKey=generateKeyPairSync('ed25519').privateKey;
  for(const options of [
    {domain:'qa/o04/sign/recovery-request'},{keyOverride:wrongKey},
    ...Object.entries({productId:'other',installId:'other',requestId:'other',scope:'INSTALL_ADMIN',accountId:'other',mst:'0309999999',purpose:'ACTIVATE'}).map(([key,value])=>({changes:{[key]:value}}))
  ]) assert.ok(!gate.authorize(issueResponse(request,options),context).ok);
  assert.ok(!gate.authorize(issueResponse(request,{changes:{issuedAt:request.issuedAt+MINUTE+1}}),context).ok);
  assert.ok(gate.authorize(issueResponse(request),context).ok);
  advance(5*MINUTE);
  assert.ok(!(await gate.reset(null,()=>context,{password:newPassword,confirm:newPassword},()=>assert.fail())).ok);
  request=gate.issue(context);
  const old=issueResponse(request);
  advance(16*MINUTE);
  assert.ok(!gate.authorize(old,context).ok);
  advance(24*60*MINUTE);
  assert.ok(!gate.authorize(issueResponse(request),context).ok);
});
