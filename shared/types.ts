export type ExamTrack = 'ÖABT' | 'AGS' | 'Rutin';

export const SUBJECT_PRESETS: Record<ExamTrack, string[]> = {
  ÖABT: [
    'Analiz (Kalkülüs)',
    'Lineer Cebir',
    'Soyut Cebir',
    'Soyut Matematik & Sayılar Teorisi',
    'Geometri',
    'Analitik Geometri',
    'Diferansiyel Denklemler',
    'Olasılık ve İstatistik',
    'Alan Eğitimi',
  ],
  AGS: [
    'Mevzuat',
    'Eğitimin Temelleri',
    'Tarih',
    'Türkiye Coğrafyası',
    'Sözel Yetenek / Türkçe',
    'Sayısal Yetenek / Matematik',
  ],
  Rutin: [
    'Geometri',
    'Paragraf & Sözel Mantık',
    'Sayısal Mantık',
  ],
};

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-argon';

export interface AppConfig {
  geminiApiKey: string;
  model: GeminiModelId;
  archiveDir: string;
  vaultDir: string;
}

export interface PdfSourceItem {
  id: string;
  name: string;
  relativePath: string;
  fullPath: string;
  category: ExamTrack;
  sizeBytes: number;
}

export interface PageImagePayload {
  pageNumber: number;
  base64Data: string;
  mimeType: 'image/jpeg' | 'image/png';
  width: number;
  height: number;
}

export interface FormulaItem {
  name: string;
  latex: string;
  whenToUse: string;
  commonPitfall: string;
}

export interface BoundingBox {
  ymin: number; // 0-1000
  xmin: number; // 0-1000
  ymax: number; // 0-1000
  xmax: number; // 0-1000
}

export interface ExemplarQuestion {
  title: string;
  sourcePage: number;
  boundingBox?: BoundingBox | null;
  croppedImageDataUrl?: string;
  assetFileName?: string;
  questionTextLatex: string;
  solutionStepsLatex: string[];
  finalAnswer: string;
  keyTakeaway: string;
}

export interface QuickCheckItem {
  question: string;
  answer: string;
}

export interface DistilledContent {
  summary: string;
  keyConcepts: string[];
  formulas: FormulaItem[];
  exemplarQuestions: ExemplarQuestion[];
  memoryHooks: string[];
  quickChecks: QuickCheckItem[];
}

export type DistillQualityMode = 'economy' | 'detailed';

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
  model: GeminiModelId;
}

export interface UsageStats {
  totalDistills: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalThoughtTokens: number;
  totalTokens: number;
}

export interface DistillResponse {
  content: DistilledContent;
  usage: TokenUsage;
}

export interface DistillRequest {
  examTrack: ExamTrack;
  subject: string;
  topic: string;
  pageRange: string;
  sourcePdfName: string;
  sourcePdfPath: string;
  focusNote?: string;
  qualityMode?: DistillQualityMode;
  pages: PageImagePayload[];
}

export type ReviewRating = 'hard' | 'good' | 'easy';

export interface SavedNote {
  id: string;
  examTrack: ExamTrack;
  subject: string;
  topic: string;
  sourcePdfName: string;
  sourcePdfPath: string;
  pageRange: string;
  createdAt: string;
  updatedAt: string;
  obsidianFilePath: string;
  content: DistilledContent;
  // Spaced repetition metadata
  reviewCount: number;
  intervalDays: number;
  nextReviewAt: string;
  lastReviewedAt?: string;
  lastRating?: ReviewRating;
}

export interface SaveNotePayload {
  examTrack: ExamTrack;
  subject: string;
  topic: string;
  sourcePdfName: string;
  sourcePdfPath: string;
  pageRange: string;
  content: DistilledContent;
}

export interface ElectronAPI {
  getConfig: () => Promise<AppConfig>;
  saveConfig: (config: Partial<AppConfig>) => Promise<AppConfig>;
  testGeminiConnection: (apiKey: string, model: GeminiModelId) => Promise<{ ok: boolean; message: string }>;
  scanPdfArchive: (forceRefresh?: boolean) => Promise<PdfSourceItem[]>;
  pickPdfFile: () => Promise<{ fullPath: string; name: string } | null>;
  pickFolder: (title: string) => Promise<string | null>;
  getPdfSize: (fullPath: string) => Promise<number>;
  readPdfRange: (fullPath: string, offset: number, length: number) => Promise<Uint8Array>;
  distillPages: (req: DistillRequest) => Promise<DistillResponse>;
  getUsageStats: () => Promise<UsageStats>;
  saveNote: (payload: SaveNotePayload) => Promise<SavedNote>;
  listNotes: () => Promise<SavedNote[]>;
  deleteNote: (id: string) => Promise<void>;
  recordReview: (id: string, rating: ReviewRating) => Promise<SavedNote>;
  readAssetDataUrl: (assetFileName: string) => Promise<string | null>;
  openInObsidian: (obsidianFilePath: string) => Promise<void>;
  revealInExplorer: (filePath: string) => Promise<void>;
}
