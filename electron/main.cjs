const { app, BrowserWindow, clipboard, dialog, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { getDbFilePath, readRawDB, resolveDataDir, writeRawDB } = require("./store.cjs");

const APP_VERSION = app.getVersion();
const isDev = !app.isPackaged && process.env.VITE_DEV_SERVER_URL;

// Single instance lock so double-clicking the .exe focuses the running desk
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;

function createWindow() {
  const iconPath = path.join(__dirname, "..", "build", "icon.png");
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: "#0B0B0C",
    title: `GAD Order Desk v${APP_VERSION}`,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

app.on("second-instance", () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

app.whenReady().then(() => {
  const dataDir = resolveDataDir();
  fs.mkdirSync(dataDir, { recursive: true });

  ipcMain.handle("app:info", () => ({
    version: APP_VERSION,
    dataPath: getDbFilePath(dataDir),
    platform: process.platform,
  }));

  ipcMain.handle("db:load", () => {
    return readRawDB(dataDir);
  });

  ipcMain.handle("db:save", (_event, payload) => {
    const res = writeRawDB(payload, dataDir);
    return { ok: res.ok, savedAt: res.savedAt };
  });

  ipcMain.handle("clipboard:write", (_event, text) => {
    clipboard.writeText(String(text ?? ""));
    return true;
  });

  ipcMain.handle("file:export", async (_event, opts) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      defaultPath: opts?.defaultName || "gad-orders-export.json",
      filters: opts?.filters || [{ name: "All Files", extensions: ["*"] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, String(opts?.content ?? ""), "utf8");
    return { canceled: false, filePath };
  });

  ipcMain.handle("file:open", async (_event, opts) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile"],
      filters: opts?.filters || [{ name: "All Files", extensions: ["*"] }],
    });
    if (canceled || !filePaths || filePaths.length === 0) return { canceled: true };
    const content = fs.readFileSync(filePaths[0], "utf8");
    return { canceled: false, filePath: filePaths[0], content };
  });

  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
