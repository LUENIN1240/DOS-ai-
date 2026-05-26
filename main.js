const { app, BrowserWindow, Tray, Menu, ipcMain } = require('electron');
const path = require('path');
const http = require('http');
const { loadEnv } = require('./src/env');
const { startServer } = require('./src/server');

loadEnv();

let win, tray, serverHandle;
let isQuitting = false;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

ipcMain.on('window:minimize', () => {
    if (win) win.minimize();
});

ipcMain.on('window:toggle-maximize', () => {
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
});

ipcMain.on('window:close-to-tray', () => {
    if (win) win.close();
});

function getMusicDir() {
    if (process.env.DOS_MUSIC_DIR) return process.env.DOS_MUSIC_DIR;
    if (app.isPackaged) return path.join('D:\\', 'DOS', 'music');
    return path.join(__dirname, 'music');
}

function getAvatarDir() {
    if (process.env.DOS_AVATAR_DIR) return process.env.DOS_AVATAR_DIR;
    if (app.isPackaged) return path.join('D:\\', 'DOS', 'avatars');
    return path.join(__dirname, 'avatars');
}

function waitForServer(url, timeout) {
    return new Promise((resolve) => {
        const start = Date.now();
        const check = () => {
            const req = http.get(url, (res) => {
                res.resume();
                resolve();
            })
                .on('error', () => {
                    if (Date.now() - start > timeout) resolve(); // 超时也继续
                    else setTimeout(check, 500);
                });
            req.setTimeout(2000, () => req.destroy());
        };
        check();
    });
}

async function createWindow() {
    serverHandle = await startServer({
        host: '127.0.0.1',
        port: 0,
        musicDir: getMusicDir(),
        publicDir: path.join(__dirname, 'public'),
        avatarDir: getAvatarDir()
    });

    await waitForServer(serverHandle.url, 15000);

    win = new BrowserWindow({
        width: 1140, height: 780, frame: false,
        backgroundColor: '#03030a',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });
    win.loadURL(serverHandle.url);
    win.setTitle('DOS');

    const iconPath = path.join(__dirname, 'public', 'app-icon.ico');
    try {
        tray = new Tray(iconPath);
        tray.setToolTip('DOS');
        tray.setContextMenu(Menu.buildFromTemplate([
            { label: 'Show', click: () => win.show() },
            { label: 'Quit', click: () => { isQuitting = true; app.quit(); } }
        ]));
        tray.on('click', () => { win.isVisible() ? win.hide() : win.show(); });
    } catch(e) {}

    win.on('close', e => {
        if (isQuitting) return;
        e.preventDefault();
        win.hide();
    });
}

app.whenReady().then(createWindow);
app.on('before-quit', () => {
    isQuitting = true;
    if (serverHandle && serverHandle.server) serverHandle.server.close();
});
app.on('window-all-closed', () => {});
