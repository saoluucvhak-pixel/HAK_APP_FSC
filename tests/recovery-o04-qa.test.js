'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createPublicKey,generateKeyPairSync}=require('node:crypto');
const test=require('node:test'),assert=require('node:assert/strict');
const O=require('../src/recovery-o04-qa');
const {RecoverySession}=require('../src/recovery-o04-session');
const {LocalAccount}=require('../src/local-account');
const V=require('./fixtures/o04-baocaongay-v1.json');
const {issue}=require('./helpers/o04-issuer');
const b64=n=>Buffer.alloc(16,n).toString('base64url');

test('Báo cáo ngày wire V1.0 golden Ed25519 response verifies end to end',()=>{
  const body=JSON.parse(V.grants[0].canonical),store={pending:new Map()};
  const {product,machine,installationId,scope}=body;
  let counter=10;
  const issued=O.createRequest({product,machine,installationId,scope,store,now:1800000000,rng:()=>Buffer.alloc(16,counter++)});
  assert.deepEqual(O.readRequestWire(issued.wire).request,issued.request);
  const publicKey=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:V.publicKey},format:'jwk'});
  const options={publicKey,now:1800000100,store,expected:{kinds:['COMPANY_ADMIN']},
    env:{product,machine,installationId,companyId:scope.companyId,mst:scope.mst,database:scope.databaseId,accountActive:id=>id===scope.accountId}};
  assert.equal(O.keyId(publicKey),V.keyId);
  for(const vector of V.canonical)assert.equal(O.canonicalize(vector.input),vector.expected);
  const [prefix,payload,signature]=V.grants.find(vector=>vector.valid).wire.split('.');
  const badSignature=Buffer.from(signature,'base64url');
  badSignature[0]^=1;
  assert.throws(()=>O.verifyGrant(options,[prefix,payload,badSignature.toString('base64url')].join('.')),e=>e.code==='SIGNATURE');
  for(const vector of V.grants) {
    if(vector.valid)assert.deepEqual(O.verifyGrant(options,vector.wire).grant,body);
    else assert.throws(()=>O.verifyGrant(options,vector.wire));
  }
});

for(const kind of ['COMPANY_ADMIN','INSTALL_ADMIN'])test('durable O04 QA reset and replay guard for '+kind,async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hak-o04-wire-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const original={user:'qa-owner',password:'fixture-old-pass-1',confirm:'fixture-old-pass-1'};
  assert.ok((await new LocalAccount(dir,{requireSetup:true}).request('create',original)).ok);
  let account=new LocalAccount(dir), accountId=account.ensureRecoveryId();
  const scope={accountId,kind,...(kind==='COMPANY_ADMIN'&&{companyId:'4001234567',mst:'4001234567',databaseId:'11111111-2222-4333-8444-555555555555'})};
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const opts={context:{product:'com.hakgroup.hakqn',scope,machine:b64(1),installationId:b64(2)},publicKey,now:()=>1800000100,
    protect:s=>Buffer.from(s),unprotect:bytes=>bytes.toString()};
  const wire=new RecoverySession({...opts,account}).issue(), reply=issue(wire,privateKey,opts.now());
  account=new LocalAccount(dir);
  const afterRestart=new RecoverySession({...opts,account});
  assert.equal(account.record.accountId,accountId);
  afterRestart.verify(reply);
  const credentials={password:'fixture-new-pass-2',confirm:'fixture-new-pass-2'};
  assert.ok((await afterRestart.reset(credentials)).ok);
  account=new LocalAccount(dir);
  assert.throws(()=>new RecoverySession({...opts,account}).verify(reply),/đã dùng/);
  assert.ok(!(await account.request('login',original)).ok);
  assert.ok((await account.request('login',{user:original.user,password:credentials.password})).ok);
});
