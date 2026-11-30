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
function begin(dir,mst) {
  if(!/^\d{10}(?:\d{3})?$/.test(mst))throw Error('Invalid target MST');
  const file=path.join(dir,FILE);
  if(fs.existsSync(file))throw Error('Unresolved company transaction');
  const body=JSON.stringify({version:1,mst,before:NAMES.map(n=>readSnapshot(dir,n))});
  atomic(file,JSON.stringify({body,sha256:digest(body)}));
}
function read(dir) {
  let raw;
  try{raw=fs.readFileSync(path.join(dir,FILE),'utf8');}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
  if(raw.length>MAX*4)throw Error('Journal too large');
  const env=JSON.parse(raw);
  if(typeof env.body!=='string'||digest(env.body)!==env.sha256)throw Error('Journal checksum mismatch');
  const d=JSON.parse(env.body);
  if(d.version!==1||!/^\d{10}(?:\d{3})?$/.test(d.mst)||!Array.isArray(d.before)||d.before.length!==NAMES.length)throw Error('Invalid company journal');
  for(const b of d.before)if(b!==null&&(typeof b!=='string'||Buffer.from(b,'base64').length>MAX||Buffer.from(b,'base64').toString('base64')!==b))throw Error('Invalid journal snapshot');
  return d;
}
function rollback(dir) {
  const d=read(dir);
  if(!d)return false;
  NAMES.forEach((n,i)=>{
    const file=path.join(dir,n),b=d.before[i];
    if(b===null)fs.rmSync(file,{force:true});
    else atomic(file,Buffer.from(b,'base64'));
  });
  fs.unlinkSync(path.join(dir,FILE));
  return true;
}
function commit(dir) {
  if(!read(dir))throw Error('Missing company journal');
  fs.unlinkSync(path.join(dir,FILE));
}
module.exports={FILE,begin,rollback,commit};
