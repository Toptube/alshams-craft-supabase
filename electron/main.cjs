const { app, BrowserWindow, Menu, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const LOCAL_APP_URL = 'app://alshamsawya/';
const LOCAL_APP_ORIGIN = 'app://alshamsawya';
const FALLBACK_LIVE_URL = 'https://alshamsawya.egcraft.workers.dev/';
const FALLBACK_LIVE_ORIGIN = new URL(FALLBACK_LIVE_URL).origin;

// Must be called before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function getBundledDistRoot() {
  return path.join(process.resourcesPath, 'app-dist');
}

function hasBundledDist() {
  try {
    return fs.existsSync(path.join(getBundledDistRoot(), 'index.html'));
  } catch {
    return false;
  }
}

function isAllowedExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

function isExternalNavigation(rawUrl, activeOrigin) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.origin !== activeOrigin;
  } catch {
    return false;
  }
}

function registerAppProtocol() {
  protocol.handle('app', (request) => {
    const reqUrl = new URL(request.url);

    // Forward relative /api/* requests seamlessly to the live backend when online
    if (reqUrl.pathname.startsWith('/api/') || reqUrl.pathname === '/api') {
      const targetUrl = `${FALLBACK_LIVE_ORIGIN}${reqUrl.pathname}${reqUrl.search}`;
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      return net.fetch(targetUrl, {
        method: request.method,
        headers: request.headers,
        body: hasBody ? request.body : undefined,
        duplex: hasBody ? 'half' : undefined,
      });
    }

    const root = path.resolve(getBundledDistRoot());
    let pathname = '/';
    try {
      pathname = decodeURIComponent(reqUrl.pathname);
    } catch {
      pathname = '/index.html';
    }
    if (!pathname || pathname === '/') pathname = '/index.html';

    // Strip leading slashes and guard strictly against path traversal outside app-dist
    const relativePath = pathname.replace(/^\/+/, '');
    let file = path.resolve(root, relativePath);
    if (file !== root && !file.startsWith(root + path.sep)) {
      file = path.join(root, 'index.html');
    }

    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(root, 'index.html');
    }
    if (!fs.existsSync(file)) {
      return new Response('Not found', { status: 404 });
    }

    return net.fetch(pathToFileURL(file).toString());
  });
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    setInterval(() => {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }, 6 * 60 * 60 * 1000);
  } catch (err) {
    console.warn('[AutoUpdater] Setup skipped:', err?.message || err);
  }
}

function createMainWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const useLocalBundle = hasBundledDist();
  const startUrl = useLocalBundle ? LOCAL_APP_URL : FALLBACK_LIVE_URL;
  const activeOrigin = useLocalBundle ? LOCAL_APP_ORIGIN : FALLBACK_LIVE_ORIGIN;

  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0B2C2D',
    show: false,
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setMenu(null);

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  // Open new-window / target="_blank" links in the user's default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  // Open navigations away from app://alshamsawya (or fallback live origin) in system browser
  win.webContents.on('will-navigate', (event, url) => {
    if (isExternalNavigation(url, activeOrigin) && isAllowedExternalUrl(url)) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });

  win.loadURL(startUrl);
  return win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  let mainWindow = null;

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerAppProtocol();
    mainWindow = createMainWindow();
    setupAutoUpdater();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
