const { app, BrowserWindow, Menu, shell, dialog, session, ipcMain } = require('electron');
const path = require('path');

const APP_URL = 'https://christ-testament-global-mission-4li.vercel.app';
const ALLOWED_ORIGIN_HOSTS = new Set([
  'christ-testament-global-mission-4li.vercel.app',
]);

let mainWindow = null;
let startupRetries = 0;

function isInternalUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (ALLOWED_ORIGIN_HOSTS.has(parsed.hostname)) return true;
    if (parsed.hostname.endsWith('.neon.tech') || parsed.hostname.endsWith('.neonauth.com')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function buildAppMenu(win) {
  const navigate = (route) => {
    if (win && !win.isDestroyed()) {
      win.loadURL(`${APP_URL}${route}`);
    }
  };

  const template = [
    {
      label: 'CTGM Ministry',
      submenu: [
        { label: 'Home', click: () => navigate('/') },
        { label: 'Daily Scriptures & Prayers', click: () => navigate('/scriptures') },
        { label: 'Events & Calendar', click: () => navigate('/events') },
        { label: 'Sermons & Media Gallery', click: () => navigate('/media') },
        { label: 'Ministry, Leaders & Projects', click: () => navigate('/ministry') },
        { label: 'Stewardship & M-Pesa Giving', click: () => navigate('/giving') },
        { label: 'About & Prayer Wall', click: () => navigate('/about') },
        { type: 'separator' },
        { label: 'Member Profile & My Notes', click: () => navigate('/profile') },
        { label: 'Leadership Studio', click: () => navigate('/studio') },
        { type: 'separator' },
        { role: 'quit', label: 'Exit CTGM Software' },
      ],
    },
    {
      label: 'Navigation',
      submenu: [
        {
          label: 'Back',
          accelerator: 'Alt+Left',
          click: () => {
            if (win?.webContents.navigationHistory?.canGoBack()) {
              win.webContents.navigationHistory.goBack();
            } else if (win?.webContents.canGoBack()) {
              win.webContents.goBack();
            }
          },
        },
        {
          label: 'Forward',
          accelerator: 'Alt+Right',
          click: () => {
            if (win?.webContents.navigationHistory?.canGoForward()) {
              win.webContents.navigationHistory.goForward();
            } else if (win?.webContents.canGoForward()) {
              win.webContents.goForward();
            }
          },
        },
        {
          label: 'Refresh Page',
          accelerator: 'F5',
          click: () => {
            if (!win || win.isDestroyed()) return;
            const currentUrl = win.webContents.getURL();
            if (currentUrl.startsWith('file://')) {
              win.loadURL(APP_URL);
            } else {
              win.reload();
            }
          },
        },
        { role: 'forceReload', label: 'Hard Refresh' },
        { type: 'separator' },
        {
          label: 'Print Current Page / Report',
          accelerator: 'CmdOrCtrl+P',
          click: () => win?.webContents.print(),
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Open in Default Web Browser',
          click: () => {
            const url = win?.webContents.getURL();
            shell.openExternal(url && !url.startsWith('file://') ? url : APP_URL);
          },
        },
        {
          label: 'Clear Saved Cache (Keep Sign-In)',
          click: async () => {
            await session.defaultSession.clearCache();
            if (win && !win.isDestroyed()) win.loadURL(APP_URL);
          },
        },
        { type: 'separator' },
        {
          label: 'About CTGM Desktop Software',
          click: () => {
            dialog.showMessageBox(win, {
              type: 'info',
              title: 'Christ Testament Global Mission',
              message: 'Christ Testament Global Mission Desktop Software',
              detail:
                `Version: ${app.getVersion()}\nConnected Portal: ${APP_URL}\nOfficial Ministry Management & Member Platform.`,
            });
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  startupRetries = 0;
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'Christ Testament Global Mission',
    backgroundColor: '#161E2E',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      partition: 'persist:ctgm',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  buildAppMenu(mainWindow);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternalUrl(url)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && !isInternalUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    const url = mainWindow?.webContents.getURL() || '';
    if (!url.startsWith('file://')) {
      startupRetries = 0;
    }
  });

  mainWindow.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      // Only handle failures on the top-level main frame, never subframes/iframes/prefetches
      if (!isMainFrame) return;
      // Ignore user-aborted or cancelled navigations
      if (errorCode === -3) return;
      if (!validatedURL || validatedURL.startsWith('file://')) return;

      // Retry automatically up to 2 times for transient cold-start DNS/network hiccups
      if (startupRetries < 2) {
        startupRetries += 1;
        setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.loadURL(validatedURL);
          }
        }, 1200);
        return;
      }

      mainWindow.loadFile(path.join(__dirname, 'offline.html'), {
        query: {
          code: String(errorCode),
          reason: String(errorDescription || 'Unable to reach portal'),
          url: validatedURL,
        },
      });
    }
  );

  mainWindow.loadURL(APP_URL);
}

ipcMain.on('ctgm:retry', (_event, targetUrl) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    startupRetries = 0;
    mainWindow.loadURL(
      typeof targetUrl === 'string' && targetUrl.startsWith('https://') ? targetUrl : APP_URL
    );
  }
});

ipcMain.on('ctgm:open-browser', () => {
  shell.openExternal(APP_URL);
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
