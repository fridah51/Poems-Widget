import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('desktop', {
    platform: process.platform,

    getPoems: () => ipcRenderer.invoke('poems:get-all')
});
