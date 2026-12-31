const { app, BrowserWindow, Menu, shell, protocol, net, ipcMain, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const LOCAL_APP_URL = 'app://alshamsawya/';
const LOCAL_APP_ORIGIN = 'app://alshamsawya';
const FALLBACK_LIVE_URL = 'https://alshamsawya.egcraft.workers.dev/';
const FALLBACK_LIVE_ORIGIN = new URL(FALLBACK_LIVE_URL).origin;

const CHIP_WIDTH = 260;
const CHIP_HEIGHT = 64;
const CHIP_MARGIN = 20;

let chipWindow = null;
let chipLoadListenerAttached = false;
let currentUpdateState = { status: 'idle', percent: 0 };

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

function positionChipBottomLeft(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const { x, y, height } = screen.getPrimaryDisplay().workArea;
    const chipX = x + CHIP_MARGIN;
    const chipY = y + height - CHIP_HEIGHT - CHIP_MARGIN;
    win.setPosition(chipX, chipY, false);
  } catch {
    // ignore positioning issues
  }
}

function createChipWindow() {
  const win = new BrowserWindow({
    width: CHIP_WIDTH,
    height: CHIP_HEIGHT,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'update-chip-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.on('closed', () => {
    chipWindow = null;
    chipLoadListenerAttached = false;
  });

  win.loadFile(path.join(__dirname, 'update-chip.html'));
  return win;
}

function pushUpdateState(next) {
  currentUpdateState = next || { status: 'idle', percent: 0 };

  // Silent chip only runs in packaged builds
  if (!app.isPackaged) return;

  if (currentUpdateState.status === 'idle') {
    if (chipWindow && !chipWindow.isDestroyed()) {
      chipWindow.hide();
    }
    return;
  }

  if (!chipWindow || chipWindow.isDestroyed()) {
    chipWindow = createChipWindow();
    chipLoadListenerAttached = false;
  }

  const syncAndShow = () => {
    if (!chipWindow || chipWindow.isDestroyed()) return;
    if (currentUpdateState.status === 'idle') {
      chipWindow.hide();
      return;
    }
    const wasVisible = chipWindow.isVisible();
    if (!wasVisible) {
      positionChipBottomLeft(chipWindow);
    }
    chipWindow.webContents.send('update-state', currentUpdateState);
    if (!wasVisible) {
      chipWindow.showInactive();
    }
  };

  if (chipWindow.webContents.isLoading()) {
    if (!chipLoadListenerAttached) {
      chipLoadListenerAttached = true;
      chipWindow.webContents.once('did-finish-load', () => {
        chipLoadListenerAttached = false;
        syncAndShow();
      });
    }
  } else {
    syncAndShow();
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('update-available', () => {
      pushUpdateState({ status: 'downloading', percent: 0 });
    });

    autoUpdater.on('download-progress', (progress) => {
      const percent = Math.max(0, Math.min(100, Math.round(Number(progress?.percent) || 0)));
      pushUpdateState({ status: 'downloading', percent });
    });

    autoUpdater.on('update-downloaded', () => {
      pushUpdateState({ status: 'ready', percent: 100 });
    });

    autoUpdater.on('error', () => {
      pushUpdateState({ status: 'idle', percent: 0 });
    });

    ipcMain.removeAllListeners('update-chip-action');
    ipcMain.on('update-chip-action', () => {
      if (currentUpdateState.status !== 'ready') return;
      try {
        autoUpdater.quitAndInstall();
      } catch {
        pushUpdateState({ status: 'idle', percent: 0 });
      }
    });

    autoUpdater.checkForUpdates().catch(() => {});
    setInterval(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 6 * 60 * 60 * 1000);
  } catch {
    pushUpdateState({ status: 'idle', percent: 0 });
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

  win.on('closed', () => {
    if (chipWindow && !chipWindow.isDestroyed()) {
      chipWindow.destroy();
      chipWindow = null;
    }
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

  function forwardMainProcessError(err, source) {
    try {
      if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
        return;
      }
      const payload = {
        name: (err && typeof err.name === 'string' && err.name) || 'MainProcessError',
        message:
          err instanceof Error
            ? err.message
            : typeof err === 'string'
            ? err
            : (err && typeof err.message === 'string' && err.message) || String(err || 'Unknown main process error'),
        stack: err && typeof err.stack === 'string' ? err.stack : '',
        source: `electron.${source}`,
      };
      mainWindow.webContents.send('main-process-error', payload);
    } catch {
      // never throw from error reporter
    }
  }

  process.on('uncaughtException', (err) => {
    forwardMainProcessError(err, 'uncaughtException');
  });

  process.on('unhandledRejection', (reason) => {
    forwardMainProcessError(reason, 'unhandledRejection');
  });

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
