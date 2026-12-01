'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('adminPrompt',{
  submit:(user,password)=>ipcRenderer.send('admin-prompt:submit',{user,password}),
  cancel:()=>ipcRenderer.send('admin-prompt:submit',null)
});
