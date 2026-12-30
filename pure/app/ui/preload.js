'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('tea',{
  action:(id,arg)=>ipcRenderer.invoke('action',id,arg),
  watch:fn=>ipcRenderer.on('changes',(_,state)=>fn(state)),
  power:fn=>ipcRenderer.on('power',(_,locked)=>fn(locked)),
  navigate:fn=>ipcRenderer.on('tab',(_,tab)=>fn(tab))
});
