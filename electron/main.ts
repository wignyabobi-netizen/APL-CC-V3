import fs from 'node:fs';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  protocol,
  safeStorage,
  screen,
  session,
  shell,
  type IpcMainInvokeEvent,
} from 'electron';
import { ManagedBridgeManager, resolveBridgeEntryPath } from './bridgeManager';
import { migrateWebDataToDesktop } from './migration';
import {
  APP_ORIGIN,
  APP_PROTOCOL_SCHEME,
  buildContentSecurityPolicy,
  getMimeType,
  isTrustedRendererUrl,
  resolveAppAssetPath,
} from './protocol';
import { DesktopSecretStore } from './secrets';
import { checkGithubReleaseUpdate } from './updater';
import { loadWindowState, saveWindowState } from './windowState';

const DEV_SERVER_URL = !app.isPackaged ? process.env.APL_CC_DEV_URL || '' : '';
const APP_VERSION = app.getVersion() || '3.0.0';
const BRIDGE_PORT = Number(process.env.CLAUDE_BRIDGE_PORT || 47120);
const MAX_PICKED_FILE_BYTES = 2 * 1024 * 1024;
const MAX_INLINE_TEXT_CHARS = 32_000;

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.json', '.yaml', '.yml', '.toml', '.xml', '.csv',
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.go', '.rs', '.java',
  '.kt', '.c', '.cpp', '.h', '.hpp', '.cs', '.rb', '.php', '.sh', '.ps1', '.bat',
  '.sql', '.html', '.css', '.scss', '.log', '.diff', '.patch',
]);

process.env.APL_CC_APP_VERSION = APP_VERSION;

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let bridgeManager: ManagedBridgeManager | null = null;
let secretStore: DesktopSecretStore | null = null;
let isQuitting = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
}

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const frameUrl = event.senderFrame?.url;
  if (!isTrustedRendererUrl(frameUrl, DEV_SERVER_URL || undefined)) {
    throw new Error('Rejected IPC call from untrusted renderer frame.');
  }
}

function sendMenuAction(action: string): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('apl:menu:action', action);
  }
}

function buildNativeMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { label: 'About APL-CC-V3', click: () => sendMenuAction('open-about') },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Chat', accelerator: 'CmdOrCtrl+N', click: () => sendMenuAction('new-chat') },
        { label: 'Export Active Chat (Markdown)', click: () => sendMenuAction('export-markdown') },
        { type: 'separator' },
        { label: 'Settings', accelerator: 'CmdOrCtrl+,', click: () => sendMenuAction('open-settings') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Command Palette',
          accelerator: 'CmdOrCtrl+K',
          click: () => sendMenuAction('command-palette'),
        },
        { label: 'Toggle Sidebar', click: () => sendMenuAction('toggle-sidebar') },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(!app.isPackaged ? [{ type: 'separator' as const }, { role: 'toggleDevTools' as const }] : []),
      ],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Connection Diagnostics', click: () => sendMenuAction('open-diagnostics') },
        { label: 'Check for Updates...', click: () => sendMenuAction('check-updates') },
        { type: 'separator' },
        { label: 'About APL-CC-V3', click: () => sendMenuAction('open-about') },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerAppProtocol(): void {
  const distDir = path.resolve(app.getAppPath(), 'dist');
  protocol.handle(APP_PROTOCOL_SCHEME, async (request) => {
    const resolved = resolveAppAssetPath(distDir, request.url);
    if (!resolved) {
      return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } });
    }
    try {
      const data = await fs.promises.readFile(resolved);
      return new Response(data, {
        status: 200,
        headers: {
          'content-type': getMimeType(resolved),
          'x-content-type-options': 'nosniff',
        },
      });
    } catch {
      return new Response('Internal Error', { status: 500 });
    }
  });
}

function installSecurityHeaders(): void {
  const bridgeOrigin = `http://127.0.0.1:${BRIDGE_PORT}`;
  const csp = buildContentSecurityPolicy(bridgeOrigin, DEV_SERVER_URL || undefined);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...(details.responseHeaders || {}) };
    if (isTrustedRendererUrl(details.url, DEV_SERVER_URL || undefined)) {
      headers['Content-Security-Policy'] = [csp];
      headers['X-Content-Type-Options'] = ['nosniff'];
      headers['X-Frame-Options'] = ['DENY'];
    }
    callback({ responseHeaders: headers });
  });
}

function redactText(raw: string, secrets: string[]): string {
  let out = raw;
  for (const s of secrets) {
    if (s && s.length >= 6) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  out = out.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]');
  out = out.replace(/(sk-ant-[A-Za-z0-9_-]{8,})/g, '[REDACTED]');
  out = out.replace(/(sk-[A-Za-z0-9]{16,})/g, '[REDACTED]');
  out = out.replace(/((?:token|api[_-]?key|secret|password)\s*[=:]\s*["']?)[^\s"',}]+/gi, '$1[REDACTED]');
  return out;
}

function registerIpcHandlers(): void {
  ipcMain.handle('apl:bridge:getInfo', (event) => {
    assertTrustedSender(event);
    return (
      bridgeManager?.getInfo() || {
        url: `http://127.0.0.1:${BRIDGE_PORT}`,
        managed: true,
        running: false,
        port: BRIDGE_PORT,
      }
    );
  });

  ipcMain.handle('apl:bridge:getToken', (event) => {
    assertTrustedSender(event);
    return bridgeManager?.getToken() || null;
  });

  ipcMain.handle('apl:bridge:restart', async (event) => {
    assertTrustedSender(event);
    if (!bridgeManager) return { ok: false, error: 'Bridge manager unavailable.' };
    return bridgeManager.restart();
  });

  ipcMain.handle('apl:secrets:isAvailable', (event) => {
    assertTrustedSender(event);
    return secretStore?.isAvailable() ?? false;
  });

  ipcMain.handle('apl:secrets:get', async (event, key: unknown) => {
    assertTrustedSender(event);
    if (typeof key !== 'string' || !secretStore) return null;
    return secretStore.get(key);
  });

  ipcMain.handle('apl:secrets:set', async (event, key: unknown, value: unknown) => {
    assertTrustedSender(event);
    if (typeof key !== 'string' || typeof value !== 'string' || !secretStore) {
      return { ok: false, error: 'Invalid secret arguments.' };
    }
    return secretStore.set(key, value);
  });

  ipcMain.handle('apl:secrets:delete', async (event, key: unknown) => {
    assertTrustedSender(event);
    if (typeof key !== 'string' || !secretStore) return false;
    return secretStore.delete(key);
  });

  ipcMain.handle(
    'apl:dialog:pickLocalFiles',
    async (event, options: { multiple?: boolean; acceptExtensions?: string[] }) => {
      assertTrustedSender(event);
      if (!mainWindow) return [];
      const properties: Array<'openFile' | 'multiSelections'> = ['openFile'];
      if (options?.multiple) properties.push('multiSelections');
      const result = await dialog.showOpenDialog(mainWindow, { properties });
      if (result.canceled || result.filePaths.length === 0) return [];
      const picked = [];
      for (const filePath of result.filePaths.slice(0, 5)) {
        try {
          const stat = await fs.promises.stat(filePath);
          if (!stat.isFile() || stat.size > MAX_PICKED_FILE_BYTES) continue;
          const name = path.basename(filePath);
          const ext = path.extname(name).toLowerCase();
          const mimeType = getMimeType(name);
          let textContent: string | undefined;
          if (TEXT_EXTENSIONS.has(ext) || name.toLowerCase().endsWith('.env.example')) {
            const raw = await fs.promises.readFile(filePath, 'utf8');
            textContent = raw.slice(0, MAX_INLINE_TEXT_CHARS);
          }
          picked.push({ name, path: filePath, size: stat.size, mimeType, textContent });
        } catch {
          // Skip unreadable files
        }
      }
      return picked;
    }
  );

  ipcMain.handle('apl:logs:exportRedacted', async (event, extraLines: unknown) => {
    assertTrustedSender(event);
    if (!mainWindow) return { ok: false, error: 'Window unavailable.' };
    const saveRes = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `apl-cc-v3-diagnostics-${new Date().toISOString().slice(0, 10)}.log`,
      filters: [{ name: 'Log files', extensions: ['log', 'txt'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, error: 'Cancelled.' };
    }
    const secretsToMask = [bridgeManager?.getToken() || ''];
    const apiKey = await secretStore?.get('freeLlmApiKey');
    if (apiKey) secretsToMask.push(apiKey);

    const chunks: string[] = [
      `APL-CC-V3 Desktop Diagnostics (${APP_VERSION})`,
      `Platform: ${process.platform} ${process.arch} · Electron ${process.versions.electron}`,
      `Exported: ${new Date().toISOString()}`,
      '',
    ];
    if (Array.isArray(extraLines)) {
      for (const line of extraLines) {
        if (typeof line === 'string') chunks.push(line);
      }
    }
    const logDir = bridgeManager?.getLogDir();
    if (logDir && fs.existsSync(logDir)) {
      const files = fs
        .readdirSync(logDir)
        .filter((f) => f.endsWith('.log'))
        .sort()
        .slice(-2);
      for (const file of files) {
        try {
          chunks.push('', `--- ${file} ---`);
          chunks.push(fs.readFileSync(path.join(logDir, file), 'utf8'));
        } catch {
          // Skip unreadable log
        }
      }
    }
    const safeOutput = redactText(chunks.join('\n'), secretsToMask);
    await fs.promises.writeFile(saveRes.filePath, safeOutput, 'utf8');
    return { ok: true, savedPath: saveRes.filePath };
  });

  ipcMain.handle('apl:migration:migrateFromWeb', (event, payload: unknown) => {
    assertTrustedSender(event);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: 'Invalid migration payload.' };
    }
    return migrateWebDataToDesktop({
      userDataDir: app.getPath('userData'),
      payload: payload as Record<string, unknown>,
    });
  });

  ipcMain.handle('apl:updater:checkForUpdates', async (event) => {
    assertTrustedSender(event);
    return checkGithubReleaseUpdate({ currentVersion: APP_VERSION });
  });

  ipcMain.handle('apl:shell:openExternal', async (event, rawUrl: unknown) => {
    assertTrustedSender(event);
    if (typeof rawUrl !== 'string') return false;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      await shell.openExternal(parsed.toString());
      return true;
    } catch {
      return false;
    }
  });
}

function createMainWindow(): void {
  const userDataDir = app.getPath('userData');
  const displays = screen.getAllDisplays().map((d) => d.workArea);
  const bounds = loadWindowState(userDataDir, displays);

  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 760,
    minHeight: 540,
    title: 'Claude Code Studio',
    backgroundColor: '#0B0B0D',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
    },
  });

  mainWindow = win;
  if (bounds.isMaximized) win.maximize();

  win.once('ready-to-show', () => {
    win.show();
  });

  const persistBounds = () => {
    if (win.isDestroyed()) return;
    const normal = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
    saveWindowState(userDataDir, {
      x: normal.x,
      y: normal.y,
      width: normal.width,
      height: normal.height,
      isMaximized: win.isMaximized(),
    });
  };
  win.on('resize', persistBounds);
  win.on('move', persistBounds);
  win.on('close', persistBounds);

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') {
        void shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed URL
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedRendererUrl(targetUrl, DEV_SERVER_URL || undefined)) {
      event.preventDefault();
    }
  });

  win.webContents.on('render-process-gone', async (_event, details) => {
    if (isQuitting || win.isDestroyed()) return;
    const choice = await dialog.showMessageBox(win, {
      type: 'error',
      title: 'Renderer Stopped',
      message: `The window stopped unexpectedly (${details.reason}).`,
      buttons: ['Reload', 'Quit'],
      defaultId: 0,
    });
    if (choice.response === 0) {
      void win.loadURL(DEV_SERVER_URL || `${APP_ORIGIN}/`);
    } else {
      app.quit();
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  const startUrl = DEV_SERVER_URL || `${APP_ORIGIN}/`;
  void win.loadURL(startUrl);
}

app.whenReady().then(async () => {
  const userDataDir = app.getPath('userData');
  secretStore = new DesktopSecretStore(userDataDir, safeStorage);
  const storedToken = await secretStore.get('bridgeToken');
  bridgeManager = new ManagedBridgeManager({
    userDataDir,
    bridgeEntryPath: resolveBridgeEntryPath(),
    port: BRIDGE_PORT,
    devServerUrl: DEV_SERVER_URL || undefined,
    initialToken: storedToken,
  });
  if (secretStore.isAvailable() && !storedToken) {
    await secretStore.set('bridgeToken', bridgeManager.getToken());
  }

  registerAppProtocol();
  installSecurityHeaders();
  registerIpcHandlers();
  buildNativeMenu();

  await bridgeManager.start();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', async (event) => {
  if (isQuitting) return;
  isQuitting = true;
  if (bridgeManager) {
    event.preventDefault();
    await bridgeManager.stop();
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
