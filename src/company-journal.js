'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const FILE = 'company-switch-journal.json';
const NAMES = ['companies.json','settings.json'];
const MAX = 16 * 1024 * 1024;
function readSnapshot(dir,name) {
  try {
    const b=fs.readFileSync(path.join(dir,name));
    if(b.length>MAX) throw Error('Snapshot too large: '+name);
    return b.toString('base64');
  } catch(e) { if(e.code==='ENOENT')return null;throw e; }
}
function atomic(file,bytes) {
  const tmp=file+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
  let fd;
  try {
    fd=fs.openSync(tmp,'wx',0o600);
    fs.writeFileSync(fd,bytes);
    fs.fsyncSync(fd);
    fs.closeSync(fd);fd=undefined;
    fs.renameSync(tmp,file);
  } finally {
    if(fd!==undefined)fs.closeSync(fd);
    fs.rmSync(tmp,{force:true});
  }
}
function digest(s){return crypto.createHash('sha256').update(s).digest('hex');}
function namesFor(mst,includeLicense) { return includeLicense ? [...NAMES,'license-'+mst+'.haklic'] : NAMES; }
function prepare(dir,mst,{includeLicense=false,databaseReplacement=false}={}) {
  if(!/^\d{10}(?:\d{3})?$/.test(mst))throw Error('Invalid target MST');
  if(includeLicense&&databaseReplacement)throw Error('Invalid database replacement journal');
  const file=path.join(dir,FILE);
  const names=namesFor(mst,includeLicense);
  const snapshot=()=>names.map(name=>readSnapshot(dir,name));
  if(fs.existsSync(file))throw Error('Unresolved company transaction');
  const before=snapshot();
  const body=JSON.stringify({version:2,mst,includeLicense:!!includeLicense,...(databaseReplacement&&{databaseReplacement:true}),before});
  const bytes=JSON.stringify({body,sha256:digest(body)});
  return {
    sha256:digest(bytes),
    publish() {
      if(fs.existsSync(file))throw Error('Unresolved company transaction');
      if(snapshot().some((value,index)=>value!==before[index]))throw Error('Company files changed after preparing the journal');
      atomic(file,bytes);
    }
  };
}
function begin(dir,mst,options) {
  prepare(dir,mst,options).publish();
}
function read(dir) {
  let raw;
  try{raw=fs.readFileSync(path.join(dir,FILE),'utf8');}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
  if(raw.length>MAX*5)throw Error('Journal too large');
  const env=JSON.parse(raw);
  if(typeof env.body!=='string'||digest(env.body)!==env.sha256)throw Error('Journal checksum mismatch');
  const d=JSON.parse(env.body);
  if(![1,2].includes(d.version)||!/^\d{10}(?:\d{3})?$/.test(d.mst)||(d.version===2&&typeof d.includeLicense!=='boolean')||!Array.isArray(d.before)||d.before.length!==namesFor(d.mst,d.version===2&&d.includeLicense).length)throw Error('Invalid company journal');
  if(d.databaseReplacement!==undefined&&(d.version!==2||d.databaseReplacement!==true||d.includeLicense))throw Error('Invalid database replacement journal');
  for(const b of d.before)if(b!==null&&(typeof b!=='string'||Buffer.from(b,'base64').length>MAX||Buffer.from(b,'base64').toString('base64')!==b))throw Error('Invalid journal snapshot');
  return d;
}
function assertReplacementOwner(d, databaseReplacement) {
  if(d?.databaseReplacement&&!databaseReplacement)
    throw Object.assign(Error('Cần phục hồi giao dịch SQLite trước khi xử lý Registry.'),{code:'DATABASE_REPLACE_RECOVERY_REQUIRED'});
}
function rollback(dir,{databaseReplacement=false}={}) {
  const d=read(dir);
  if(!d)return false;
  assertReplacementOwner(d,databaseReplacement);
  namesFor(d.mst,d.version===2&&d.includeLicense).forEach((n,i)=>{
    const file=path.join(dir,n),b=d.before[i];
    if(b===null)fs.rmSync(file,{force:true});
    else atomic(file,Buffer.from(b,'base64'));
  });
  fs.unlinkSync(path.join(dir,FILE));
  return true;
}
function commit(dir,{databaseReplacement=false}={}) {
  const d=read(dir);
  if(!d)throw Error('Missing company journal');
  assertReplacementOwner(d,databaseReplacement);
  fs.unlinkSync(path.join(dir,FILE));
}
module.exports={FILE,prepare,begin,rollback,commit};
