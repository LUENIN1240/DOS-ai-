const { contextBridge, ipcRenderer } = require('electron');

// 安全桥接
contextBridge.exposeInMainWorld('dosWindow', {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    closeToTray: () => ipcRenderer.send('window:close-to-tray')
});

window.addEventListener('DOMContentLoaded', () => {
    document.title = 'DOS';
});
