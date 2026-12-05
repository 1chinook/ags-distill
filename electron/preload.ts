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
  scanPdfArchive: () => ipcRenderer.invoke('archive:scan'),
  pickPdfFile: () => ipcRenderer.invoke('dialog:pickPdf'),
  pickFolder: (title: string) => ipcRenderer.invoke('dialog:pickFolder', title),
  readPdfBytes: (fullPath: string) => ipcRenderer.invoke('pdf:readBytes', fullPath),
  distillPages: (req: DistillRequest) => ipcRenderer.invoke('gemini:distill', req),
  saveNote: (payload: SaveNotePayload) => ipcRenderer.invoke('notes:save', payload),
  listNotes: () => ipcRenderer.invoke('notes:list'),
  deleteNote: (id: string) => ipcRenderer.invoke('notes:delete', id),
  recordReview: (id: string, rating: ReviewRating) => ipcRenderer.invoke('notes:review', id, rating),
  readAssetDataUrl: (assetFileName: string) => ipcRenderer.invoke('assets:readDataUrl', assetFileName),
  openInObsidian: (obsidianFilePath: string) => ipcRenderer.invoke('shell:openObsidian', obsidianFilePath),
  revealInExplorer: (filePath: string) => ipcRenderer.invoke('shell:reveal', filePath),
};

contextBridge.exposeInMainWorld('agsApi', api);
