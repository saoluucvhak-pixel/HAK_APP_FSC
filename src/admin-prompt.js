'use strict';
const {BrowserWindow,ipcMain}=require('electron');
const path=require('node:path');

// One dedicated, sandboxed window. Only its top frame may submit credentials.
function requestAdmin(parent,verify,operation) {
  return new Promise(resolve=>{
    let done=false,busy=false,child;
    const channel='admin-prompt:submit';
    const finish=result=>{
      if(done)return;
      done=true;
      ipcMain.removeListener(channel,onSubmit);
      if(child&&!child.isDestroyed())child.destroy();
      resolve(result);
    };
    const onSubmit=async(e,credentials)=>{
      if(done||!child||child.isDestroyed()||e.sender!==child.webContents||
         e.senderFrame!==child.webContents.mainFrame)return;
      if(credentials===null){finish({ok:false,code:'CANCELLED',error:'Đã hủy xác thực quản trị.'});return;}
      if(busy)return;
      if(typeof credentials?.user!=='string'||typeof credentials?.password!=='string'||
         credentials.user.length>64||credentials.password.length>256)return;
      busy=true;
      try{finish(await verify(credentials));}
      catch(_){finish({ok:false,error:'Không xác thực được quản trị.'});}
    };
    try {
      child=new BrowserWindow({parent,modal:true,width:460,height:430,resizable:false,
        minimizable:false,maximizable:false,show:false,autoHideMenuBar:true,
        title:'Xác thực quản trị',webPreferences:{preload:path.join(__dirname,'admin-prompt-preload.js'),
        contextIsolation:true,nodeIntegration:false,sandbox:true}});
      child.removeMenu();
      child.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      child.webContents.on('will-navigate',e=>e.preventDefault());
      child.webContents.on('render-process-gone',()=>finish({ok:false,code:'CANCELLED'}));
      child.once('closed',()=>finish({ok:false,code:'CANCELLED',error:'Đã hủy xác thực quản trị.'}));
      ipcMain.on(channel,onSubmit);
      child.once('ready-to-show',()=>{if(!done)child.show();});
      child.loadFile(path.join(__dirname,'..','renderer','admin-prompt.html')).catch(()=>finish({ok:false,error:'Không mở được cửa sổ xác thực.'}));
    } catch(_){finish({ok:false,error:'Không mở được cửa sổ xác thực.'});}
  });
}
module.exports={requestAdmin};
