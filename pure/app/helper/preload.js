'use strict';
const {contextBridge,ipcRenderer:ipc}=require('electron');
contextBridge.exposeInMainWorld('petControl',{
  read:()=>ipc.invoke('saren:read'),
  ready:()=>ipc.send('pet:first-frame'),
  pose:v=>ipc.send('saren:pose',v),
  menu:()=>ipc.send('saren:menu'),
  settings:()=>ipc.send('saren:settings'),
  bind:fn=>ipc.on('saren:command',(_,msg)=>fn(msg)),
  onDisplays:fn=>ipc.on('pet:displays',(_,geo)=>fn(geo)),
  setBounds:v=>ipc.send('pet:set-bounds',v),
  setInteractive:v=>ipc.send('pet:set-interactive',!!v),
  setInputBusy:v=>ipc.send('pet:input-busy',!!v)
});
