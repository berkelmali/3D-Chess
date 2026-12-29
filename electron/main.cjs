// 3D Chess: Cathedral Mate - Electron masaüstü başlatıcısı
// Oyunu internet ve API anahtarı olmadan, paketin içindeki dosyalardan çalıştırır.
const { app, BrowserWindow, protocol, net, Menu, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const DIST_DIR = path.join(__dirname, '..', 'dist');

// Oyunun önceki adıyla oluşan veri klasörü. Yeni klasör henüz yoksa profil, giriş ve
// ayarlar bir kereliğine buradan kopyalanır; eski klasöre dokunulmaz, var olan dosyaların üzerine yazılmaz.
const LEGACY_DATA_DIR_NAME = 'Wizard Chess 3D';
function migrateLegacyUserData() {
  if (app.commandLine.hasSwitch('user-data-dir')) return;
  try {
    const target = app.getPath('userData');
    const legacy = path.join(app.getPath('appData'), LEGACY_DATA_DIR_NAME);
    if (target === legacy || !fs.existsSync(path.join(legacy, 'Local Storage'))) return;
    // Electron yeni klasörü erken oluşturabilir; bu yüzden klasöre değil, içinde kayıt olup olmadığına bakılır.
    if (fs.existsSync(path.join(target, 'Local Storage'))) return;
    fs.cpSync(legacy, target, { recursive: true, force: false, errorOnExist: false });
  } catch (err) {
    console.error('Eski veri klasörü taşınamadı:', err);
  }
}
migrateLegacyUserData();

// Eski / listede engellenmiş ekran kartlarında da 3D çalışsın; GPU yoksa yazılımsal çizime düşsün
app.commandLine.appendSwitch('ignore-gpu-blocklist');
// İki ekran kartlı dizüstülerde Windows yavaş olanı seçiyordu
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

// "app://" özel protokolü: fetch() ile yerel dosya okumayı (3D modeller) güvenle sağlar.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

// Davet bağlantısı: cathedralmate://join/KOD. Oyun kapalıysa bağlantı oyunu açar ve odaya katılır;
// açıksa aynı pencereye iletilir (ikinci kopya açılmaz).
const LINK_SCHEME = 'cathedralmate';
function linkCode(argv) {
  for (const a of argv || []) {
    const m = /^cathedralmate:\/\/join\/([A-Za-z0-9]{5})/i.exec(String(a));
    if (m) return m[1].toUpperCase();
  }
  return null;
}
let mainWindow = null;
let startCode = linkCode(process.argv);
function sendLink(code) {
  if (!code || !mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  mainWindow.webContents
    .executeJavaScript(`window.dispatchEvent(new CustomEvent('cm:deeplink', { detail: ${JSON.stringify(code)} }))`)
    .catch(() => {});
}
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => sendLink(linkCode(argv)));
}
app.on('open-url', (e, url) => {
  e.preventDefault();
  const code = linkCode([url]);
  if (mainWindow) sendLink(code);
  else startCode = code;
});
try {
  // Taşınabilir exe her açılışta geçici klasöre açılır: kayıt asıl exe dosyasına yapılır
  const exe = process.env.PORTABLE_EXECUTABLE_FILE;
  if (process.defaultApp) {
    if (process.argv.length >= 2) app.setAsDefaultProtocolClient(LINK_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
  } else if (exe) app.setAsDefaultProtocolClient(LINK_SCHEME, exe, []);
  else app.setAsDefaultProtocolClient(LINK_SCHEME);
} catch (err) {
  console.error('Bağlantı türü kaydedilemedi:', err);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0b0a09',
    title: '3D Chess: Cathedral Mate — Berk Elmalı',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });

  // Harici bağlantılar oyunun içinde değil, varsayılan tarayıcıda açılsın.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // F11: tam ekran, F12: geliştirici araçları (sorun giderme için)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); }
    if (input.key === 'F12') { win.webContents.toggleDevTools(); event.preventDefault(); }
  });

  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.loadURL('app://game/index.html' + (startCode ? `#join=${startCode}` : ''));
  startCode = null;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
    const filePath = path.normalize(path.join(DIST_DIR, rel));
    if (!filePath.startsWith(DIST_DIR)) {
      return new Response('Forbidden', { status: 403 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => app.quit());
