'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/admin-prompt.js'),'utf8');
const channel='admin-prompt:submit';
function fixture(){
  const ipc=new EventEmitter();
  let child;
  class Window extends EventEmitter {
    constructor(options){super();child=this;this.options=options;this.webContents=new EventEmitter();this.webContents.mainFrame={};this.webContents.setWindowOpenHandler=fn=>{this.open=fn;};}
    removeMenu(){}
    show(){}
    loadFile(){return Promise.resolve();}
    isDestroyed(){return !!this.destroyed;}
    destroy(){this.destroyed=true;this.emit('closed');}
  }
  const module={exports:{}};
  vm.runInNewContext(source,{module,__dirname:path.join(__dirname,'../src'),require:id=>id==='electron'?{BrowserWindow:Window,ipcMain:ipc}:require(id)});
  return {request:module.exports.requestAdmin,ipc,get child(){return child;},send(credentials,which='valid'){
    const sender=which==='other'?{}:child.webContents;
    const senderFrame=which==='frame'?{}:child.webContents.mainFrame;
    ipc.emit(channel,{sender,senderFrame},credentials);
  }};
}
const creds={user:'test-admin',password:'test-password'};
test('isolated admin prompt rejects unrelated sender and subframe',async()=>{
  const f=fixture();let calls=0;
  const result=f.request({},async()=>{calls++;return {ok:true};});
  f.send(creds,'other');f.send(creds,'frame');
  assert.equal(calls,0);
  assert.equal(f.child.options.webPreferences.sandbox,true);
  assert.equal(f.child.options.webPreferences.contextIsolation,true);
  assert.equal(f.child.options.webPreferences.nodeIntegration,false);
  assert.equal(f.child.open().action,'deny');
  f.send(creds);
  assert.equal((await result).ok,true);
  assert.equal(calls,1);
  assert.equal(f.ipc.listenerCount(channel),0);
  assert.equal(f.child.isDestroyed(),true);
});
test('cancellation wins over pending successful verification',async()=>{
  const f=fixture();let release,calls=0;
  const result=f.request({},()=>{calls++;return new Promise(resolve=>{release=resolve;});});
  f.send(creds);f.send(creds);
  assert.equal(calls,1);
  f.send(null);
  const cancelled=await result;
  assert.equal(cancelled.ok,false);
  assert.equal(cancelled.code,'CANCELLED');
  release({ok:true});
  await Promise.resolve();
  assert.equal((await result).ok,false);
  assert.equal(f.ipc.listenerCount(channel),0);
});
test('invalid credentials fail and closing the window cancels',async()=>{
  const f=fixture();
  const result=f.request({},async()=>({ok:false,error:'wrong password'}));
  f.send(creds);
  assert.equal((await result).ok,false);
  const g=fixture();
  const closed=g.request({},async()=>{throw Error('must not verify');});
  g.child.destroy();
  assert.equal((await closed).code,'CANCELLED');
  assert.equal(g.ipc.listenerCount(channel),0);
});
