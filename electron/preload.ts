import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppConfig,
  DistillRequest,
  ElectronAPI,
  GeminiModelId,
  ReviewRating,
  SaveNotePayload,
} from '../shared/types';

const api: ElectronAPI = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config: Partial<AppConfig>) => ipcRenderer.invoke('config:save', config),
  testGeminiConnection: (apiKey: string, model: GeminiModelId) =>
    ipcRenderer.invoke('gemini:test', apiKey, model),
  scanPdfArchive: (forceRefresh?: boolean) => ipcRenderer.invoke('archive:scan', forceRefresh),
  pickPdfFile: () => ipcRenderer.invoke('dialog:pickPdf'),
  pickFolder: (title: string) => ipcRenderer.invoke('dialog:pickFolder', title),
  getPdfSize: (fullPath: string) => ipcRenderer.invoke('pdf:getSize', fullPath),
  readPdfRange: (fullPath: string, offset: number, length: number) =>
    ipcRenderer.invoke('pdf:readRange', fullPath, offset, length),
  distillPages: (req: DistillRequest) => ipcRenderer.invoke('gemini:distill', req),
  getUsageStats: () => ipcRenderer.invoke('usage:getStats'),
  saveNote: (payload: SaveNotePayload) => ipcRenderer.invoke('notes:save', payload),
  listNotes: () => ipcRenderer.invoke('notes:list'),
  deleteNote: (id: string) => ipcRenderer.invoke('notes:delete', id),
  recordReview: (id: string, rating: ReviewRating) => ipcRenderer.invoke('notes:review', id, rating),
  readAssetDataUrl: (assetFileName: string) => ipcRenderer.invoke('assets:readDataUrl', assetFileName),
  openInObsidian: (obsidianFilePath: string) => ipcRenderer.invoke('shell:openObsidian', obsidianFilePath),
  revealInExplorer: (filePath: string) => ipcRenderer.invoke('shell:reveal', filePath),
};

contextBridge.exposeInMainWorld('agsApi', api);
