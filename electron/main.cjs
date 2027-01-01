const { app, BrowserWindow, Menu, shell, protocol, net, ipcMain, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

const LOCAL_APP_URL = 'app://alshamsawya/';
const LOCAL_APP_ORIGIN = 'app://alshamsawya';
const FALLBACK_LIVE_URL = 'https://alshamsawya.egcraft.workers.dev/';
const FALLBACK_LIVE_ORIGIN = new URL(FALLBACK_LIVE_URL).origin;
const DESKTOP_PROTOCOL_SCHEME = 'alshamsawya';

const CHIP_WIDTH = 260;
const CHIP_HEIGHT = 64;
const CHIP_MARGIN = 20;

let chipWindow = null;
let chipLoadListenerAttached = false;
let currentUpdateState = { status: 'idle', percent: 0, version: '' };
let activeMainWindowRef = null;
let desktopAutoUpdaterRef = null;
let pendingOAuthCallback = null;
let activeLoopbackServer = null;
let activeLoopbackTimer = null;
let activeLoopbackNonce = '';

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

function notifyRendererUpdateState() {
  try {
    if (
      activeMainWindowRef &&
      !activeMainWindowRef.isDestroyed() &&
      !activeMainWindowRef.webContents.isDestroyed()
    ) {
      activeMainWindowRef.webContents.send('desktop-update-state', {
        ...currentUpdateState,
        currentVersion: app.getVersion(),
      });
    }
  } catch {
    // ignore IPC forward errors
  }
}

function pushUpdateState(next) {
  currentUpdateState = {
    status: next?.status || 'idle',
    percent: Number(next?.percent) || 0,
    version: typeof next?.version === 'string' ? next.version : currentUpdateState.version || '',
  };

  notifyRendererUpdateState();

  // Silent chip only runs in packaged builds
  if (!app.isPackaged) return;

  if (currentUpdateState.status === 'idle' || currentUpdateState.status === 'checking') {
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

function bringMainWindowToFront() {
  try {
    if (!activeMainWindowRef || activeMainWindowRef.isDestroyed()) return;
    if (activeMainWindowRef.isMinimized()) activeMainWindowRef.restore();
    activeMainWindowRef.show();
    activeMainWindowRef.focus();
  } catch {
    // ignore focus errors
  }
}

function closeActiveLoopbackServer() {
  if (activeLoopbackTimer) {
    clearTimeout(activeLoopbackTimer);
    activeLoopbackTimer = null;
  }
  activeLoopbackNonce = '';
  if (activeLoopbackServer) {
    try {
      activeLoopbackServer.close();
    } catch {
      // ignore close errors
    }
    activeLoopbackServer = null;
  }
}

function parseOAuthCallbackUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const code = parsed.searchParams.get('code') || '';
    const error = parsed.searchParams.get('error') || '';
    const errorDescription = parsed.searchParams.get('error_description') || '';
    const hashParams = new URLSearchParams((parsed.hash || '').replace(/^#/, ''));
    const accessToken = hashParams.get('access_token') || parsed.searchParams.get('access_token') || '';
    const refreshToken = hashParams.get('refresh_token') || parsed.searchParams.get('refresh_token') || '';
    if (!code && !accessToken && !error) return null;
    return {
      url: rawUrl,
      code,
      accessToken,
      refreshToken,
      error,
      errorDescription,
    };
  } catch {
    return null;
  }
}

function deliverOAuthCallbackToRenderer(payload) {
  if (!payload) return;
  pendingOAuthCallback = payload;
  bringMainWindowToFront();
  try {
    if (
      activeMainWindowRef &&
      !activeMainWindowRef.isDestroyed() &&
      !activeMainWindowRef.webContents.isDestroyed()
    ) {
      activeMainWindowRef.webContents.send('desktop-oauth-callback', payload);
    }
  } catch {
    // renderer will also pull via consumePendingCallback
  }
}

function handleDesktopProtocolUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.toLowerCase().startsWith(`${DESKTOP_PROTOCOL_SCHEME}://`)) {
    return false;
  }
  const parsed = parseOAuthCallbackUrl(rawUrl);
  if (parsed) {
    closeActiveLoopbackServer();
    deliverOAuthCallbackToRenderer(parsed);
    return true;
  }
  bringMainWindowToFront();
  return true;
}

const LOOPBACK_SUCCESS_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>تم تسجيل الدخول — الشمساوية</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B2C2D;color:#F7F3EA;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px;}
    .card{max-width:360px;background:#10393B;border:1px solid rgba(251,191,36,.45);border-radius:20px;padding:28px 24px;box-shadow:0 20px 50px rgba(0,0,0,.35);}
    h1{margin:0 0 10px;font-size:20px;color:#FBBF24;}
    p{margin:0 0 18px;font-size:14px;line-height:1.6;opacity:.92;}
    button{background:#EA580C;color:#fff;border:none;border-radius:12px;padding:10px 20px;font-weight:700;font-size:14px;cursor:pointer;}
  </style>
</head>
<body>
  <div class="card">
    <h1>تم تسجيل الدخول بنجاح ✓</h1>
    <p>تمت إعادتك تلقائياً إلى تطبيق الشمساوية. يمكنك إغلاق هذه الصفحة الآن.</p>
    <button type="button" onclick="window.close()">إغلاق الصفحة</button>
  </div>
  <script>
    try { window.open('', '_self'); window.close(); } catch (e) {}
    setTimeout(function(){ try { window.close(); } catch (e) {} }, 300);
  </script>
</body>
</html>`;

function setupDesktopOAuthBridge() {
  ipcMain.removeHandler('desktop-oauth-begin');
  ipcMain.handle('desktop-oauth-begin', () => {
    closeActiveLoopbackServer();
    return new Promise((resolve) => {
      const nonce = crypto.randomBytes(16).toString('hex');
      activeLoopbackNonce = nonce;

      const server = http.createServer((req, res) => {
        try {
          const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
          if (reqUrl.pathname !== '/auth-callback') {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not found');
            return;
          }
          const incomingNonce = reqUrl.searchParams.get('nonce') || '';
          const expectedBuf = Buffer.from(activeLoopbackNonce, 'utf8');
          const actualBuf = Buffer.from(incomingNonce, 'utf8');
          const nonceMatches =
            expectedBuf.length > 0 &&
            expectedBuf.length === actualBuf.length &&
            crypto.timingSafeEqual(expectedBuf, actualBuf);

          if (!nonceMatches) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Invalid state');
            return;
          }

          const payload = parseOAuthCallbackUrl(reqUrl.toString());
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(LOOPBACK_SUCCESS_HTML);

          if (payload) {
            deliverOAuthCallbackToRenderer(payload);
          }
          setTimeout(() => closeActiveLoopbackServer(), 1500);
        } catch {
          try {
            res.writeHead(400);
            res.end('Bad request');
          } catch {}
        }
      });

      server.on('error', () => {
        closeActiveLoopbackServer();
        resolve({ port: 0, nonce: '' });
      });

      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = addr && typeof addr === 'object' ? addr.port : 0;
        activeLoopbackServer = server;
        activeLoopbackTimer = setTimeout(() => closeActiveLoopbackServer(), 5 * 60 * 1000);
        resolve({ port, nonce });
      });
    });
  });

  ipcMain.removeHandler('desktop-oauth-open-external');
  ipcMain.handle('desktop-oauth-open-external', async (_event, url) => {
    if (typeof url !== 'string' || !isAllowedExternalUrl(url)) {
      return { opened: false };
    }
    try {
      await shell.openExternal(url);
      return { opened: true };
    } catch {
      return { opened: false };
    }
  });

  ipcMain.removeHandler('desktop-oauth-consume');
  ipcMain.handle('desktop-oauth-consume', () => {
    const out = pendingOAuthCallback;
    pendingOAuthCallback = null;
    return out;
  });
}

function setupAutoUpdater() {
  ipcMain.removeHandler('desktop-update-get-state');
  ipcMain.handle('desktop-update-get-state', () => ({
    ...currentUpdateState,
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
  }));

  ipcMain.removeHandler('desktop-update-check');
  ipcMain.handle('desktop-update-check', async () => {
    if (!app.isPackaged || !desktopAutoUpdaterRef) {
      return { ok: true, status: 'idle', currentVersion: app.getVersion() };
    }
    try {
      pushUpdateState({ status: 'checking', percent: 0 });
      await desktopAutoUpdaterRef.checkForUpdates();
      return { ok: true, ...currentUpdateState, currentVersion: app.getVersion() };
    } catch {
      pushUpdateState({ status: 'idle', percent: 0 });
      return { ok: false, status: 'idle', currentVersion: app.getVersion() };
    }
  });

  ipcMain.removeHandler('desktop-update-install');
  ipcMain.handle('desktop-update-install', async () => {
    if (!app.isPackaged || !desktopAutoUpdaterRef) {
      return { ok: false };
    }
    try {
      if (currentUpdateState.status === 'ready') {
        setImmediate(() => {
          try {
            desktopAutoUpdaterRef.quitAndInstall(false, true);
          } catch {
            pushUpdateState({ status: 'idle', percent: 0 });
          }
        });
        return { ok: true, installing: true };
      }
      if (currentUpdateState.status === 'available') {
        pushUpdateState({ status: 'downloading', percent: 0 });
        await desktopAutoUpdaterRef.downloadUpdate();
        return { ok: true, downloading: true };
      }
      await desktopAutoUpdaterRef.checkForUpdates();
      return { ok: true, checking: true };
    } catch {
      pushUpdateState({ status: 'idle', percent: 0 });
      return { ok: false };
    }
  });

  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    desktopAutoUpdaterRef = autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      pushUpdateState({ status: 'checking', percent: 0 });
    });

    autoUpdater.on('update-available', (info) => {
      pushUpdateState({
        status: 'downloading',
        percent: 0,
        version: typeof info?.version === 'string' ? info.version : '',
      });
    });

    autoUpdater.on('update-not-available', () => {
      pushUpdateState({ status: 'idle', percent: 0, version: '' });
    });

    autoUpdater.on('download-progress', (progress) => {
      const percent = Math.max(0, Math.min(100, Math.round(Number(progress?.percent) || 0)));
      pushUpdateState({ status: 'downloading', percent });
    });

    autoUpdater.on('update-downloaded', (info) => {
      pushUpdateState({
        status: 'ready',
        percent: 100,
        version: typeof info?.version === 'string' ? info.version : currentUpdateState.version,
      });
    });

    autoUpdater.on('error', () => {
      pushUpdateState({ status: 'idle', percent: 0 });
    });

    ipcMain.removeAllListeners('update-chip-action');
    ipcMain.on('update-chip-action', () => {
      if (currentUpdateState.status !== 'ready') return;
      try {
        autoUpdater.quitAndInstall(false, true);
      } catch {
        pushUpdateState({ status: 'idle', percent: 0 });
      }
    });

    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 4000);
    setInterval(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 15 * 60 * 1000);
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
  activeMainWindowRef = win;
  win.webContents.on('did-finish-load', () => {
    notifyRendererUpdateState();
  });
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

  app.on('second-instance', (_event, argv) => {
    const deepLink = Array.isArray(argv)
      ? argv.find((arg) => typeof arg === 'string' && arg.toLowerCase().startsWith(`${DESKTOP_PROTOCOL_SCHEME}://`))
      : null;
    if (deepLink) {
      handleDesktopProtocolUrl(deepLink);
    } else if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDesktopProtocolUrl(url);
  });

  app.whenReady().then(() => {
    try {
      if (process.defaultApp && process.argv.length >= 2) {
        app.setAsDefaultProtocolClient(DESKTOP_PROTOCOL_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
      } else {
        app.setAsDefaultProtocolClient(DESKTOP_PROTOCOL_SCHEME);
      }
    } catch {
      // ignore protocol registration errors in restricted sandboxes
    }

    Menu.setApplicationMenu(null);
    registerAppProtocol();
    setupDesktopOAuthBridge();
    mainWindow = createMainWindow();
    setupAutoUpdater();

    const initialDeepLink = process.argv.find(
      (arg) => typeof arg === 'string' && arg.toLowerCase().startsWith(`${DESKTOP_PROTOCOL_SCHEME}://`)
    );
    if (initialDeepLink) {
      handleDesktopProtocolUrl(initialDeepLink);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    closeActiveLoopbackServer();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
