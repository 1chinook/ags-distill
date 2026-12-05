import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { distillPagesWithGemini, testGeminiConnection } from './gemini';
import { exportNoteToObsidian } from './obsidian';
import { LocalStore, scanPdfArchiveAsync } from './store';
import type {
  AppConfig,
  DistillRequest,
  GeminiModelId,
  ReviewRating,
  SavedNote,
  SaveNotePayload,
} from '../shared/types';

let mainWindow: BrowserWindow | null = null;
let store: LocalStore;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#020617',
    title: 'ags-distill — ÖABT & AGS Akıllı Not Damıtıcı',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function resolveWindowsShortcut(lnkPath: string): string | null {
  if (process.platform !== 'win32') return null;
  try {
    const details = shell.readShortcutLink(lnkPath);
    return details?.target || null;
  } catch {
    return null;
  }
}

function registerIpcHandlers() {
  ipcMain.handle('config:get', () => store.getConfig());

  ipcMain.handle('config:save', (_ev, patch: Partial<AppConfig>) => store.saveConfig(patch));

  ipcMain.handle('gemini:test', (_ev, apiKey: string, model: GeminiModelId) =>
    testGeminiConnection(apiKey, model)
  );

  ipcMain.handle('archive:scan', async (_ev, forceRefresh?: boolean) => {
    const cfg = store.getConfig();
    if (!forceRefresh) {
      const cached = store.getCachedArchive(cfg.archiveDir, cfg.vaultDir);
      if (cached && cached.length > 0) {
        return cached;
      }
    }
    const items = await scanPdfArchiveAsync(cfg.archiveDir, {
      extraDirs: cfg.vaultDir ? [cfg.vaultDir] : [],
      resolveShortcut: resolveWindowsShortcut,
    });
    store.saveCachedArchive(cfg.archiveDir, cfg.vaultDir, items);
    return items;
  });

  ipcMain.handle('dialog:pickPdf', async () => {
    const cfg = store.getConfig();
    const res = await dialog.showOpenDialog({
      title: 'Kaynak PDF Seç',
      defaultPath: fs.existsSync(cfg.archiveDir) ? cfg.archiveDir : undefined,
      filters: [{ name: 'PDF Dosyaları', extensions: ['pdf'] }],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const fullPath = res.filePaths[0];
    return { fullPath, name: path.basename(fullPath) };
  });

  ipcMain.handle('dialog:pickFolder', async (_ev, title: string) => {
    const res = await dialog.showOpenDialog({
      title,
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  const resolvePdfPath = (fullPath: string): string => {
    let resolved = fullPath;
    if (resolved && resolved.toLowerCase().endsWith('.lnk')) {
      const target = resolveWindowsShortcut(resolved);
      if (target) resolved = target;
    }
    if (!resolved || !resolved.toLowerCase().endsWith('.pdf')) {
      throw new Error('Geçersiz PDF dosya yolu.');
    }
    return resolved;
  };

  ipcMain.handle('pdf:getSize', async (_ev, fullPath: string) => {
    const resolved = resolvePdfPath(fullPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`PDF dosyası bulunamadı: ${resolved}`);
    }
    const stat = await fs.promises.stat(resolved);
    return stat.size;
  });

  ipcMain.handle('pdf:readRange', async (_ev, fullPath: string, offset: number, length: number) => {
    const resolved = resolvePdfPath(fullPath);
    const fh = await fs.promises.open(resolved, 'r');
    try {
      const safeOffset = Math.max(0, Math.floor(offset));
      const safeLength = Math.max(1, Math.min(4 * 1024 * 1024, Math.floor(length)));
      const buf = Buffer.allocUnsafe(safeLength);
      const { bytesRead } = await fh.read(buf, 0, safeLength, safeOffset);
      return new Uint8Array(buf.buffer, buf.byteOffset, bytesRead);
    } finally {
      await fh.close();
    }
  });

  ipcMain.handle('gemini:distill', async (_ev, req: DistillRequest) => {
    const cfg = store.getConfig();
    const res = await distillPagesWithGemini(cfg.geminiApiKey, cfg.model, req);
    store.recordUsage(res.usage);
    return res;
  });

  ipcMain.handle('usage:getStats', () => store.getUsageStats());

  ipcMain.handle('notes:save', (_ev, payload: SaveNotePayload) => {
    const cfg = store.getConfig();
    if (!cfg.vaultDir || !fs.existsSync(cfg.vaultDir)) {
      throw new Error(`Obsidian Vault klasörü bulunamadı: ${cfg.vaultDir}`);
    }
    const now = new Date();
    const nextReview = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
    const id = `${now.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')}`;

    const draft: SavedNote = {
      id,
      examTrack: payload.examTrack,
      subject: payload.subject,
      topic: payload.topic,
      sourcePdfName: payload.sourcePdfName,
      sourcePdfPath: payload.sourcePdfPath,
      pageRange: payload.pageRange,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      obsidianFilePath: '',
      content: payload.content,
      reviewCount: 0,
      intervalDays: 1,
      nextReviewAt: nextReview.toISOString(),
    };

    const exported = exportNoteToObsidian(cfg.vaultDir, draft);
    return store.upsertNote(exported);
  });

  ipcMain.handle('notes:list', () => store.listNotes());

  ipcMain.handle('notes:delete', (_ev, id: string) => {
    const removed = store.deleteNote(id);
    if (removed?.obsidianFilePath && fs.existsSync(removed.obsidianFilePath)) {
      try {
        fs.unlinkSync(removed.obsidianFilePath);
      } catch {
        // ignore if locked by Obsidian
      }
    }
  });

  ipcMain.handle('notes:review', (_ev, id: string, rating: ReviewRating) => {
    const updated = store.recordReview(id, rating);
    const cfg = store.getConfig();
    if (cfg.vaultDir && fs.existsSync(cfg.vaultDir)) {
      try {
        exportNoteToObsidian(cfg.vaultDir, updated);
      } catch {
        // non-fatal
      }
    }
    return updated;
  });

  ipcMain.handle('assets:readDataUrl', (_ev, assetFileName: string) => {
    if (!assetFileName || assetFileName.includes('..') || assetFileName.includes('/') || assetFileName.includes('\\')) {
      return null;
    }
    const cfg = store.getConfig();
    const candidates = [
      path.join(cfg.vaultDir, '_assets', assetFileName),
      path.join(cfg.vaultDir, 'Notlar', '_assets', assetFileName),
    ];
    const fullPath = candidates.find((p) => fs.existsSync(p));
    if (!fullPath) return null;
    const base64 = fs.readFileSync(fullPath).toString('base64');
    return `data:image/png;base64,${base64}`;
  });

  ipcMain.handle('shell:openObsidian', async (_ev, obsidianFilePath: string) => {
    if (!obsidianFilePath) return;
    const uri = `obsidian://open?path=${encodeURIComponent(obsidianFilePath)}`;
    await shell.openExternal(uri);
  });

  ipcMain.handle('shell:reveal', (_ev, filePath: string) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
    }
  });
}

app.whenReady().then(() => {
  store = new LocalStore(app.getPath('userData'));
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
