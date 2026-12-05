import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AppConfig,
  ExamTrack,
  PdfSourceItem,
  ReviewRating,
  SavedNote,
} from '../shared/types';

export const DEFAULT_CONFIG: AppConfig = {
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  model: 'gemini-4-hydrogen',
  archiveDir: 'C:\\Users\\fikri\\OneDrive\\Desktop\\AGS',
  vaultDir: 'C:\\Users\\fikri\\OneDrive\\Desktop\\AGS Hazırlık',
};

export class LocalStore {
  private configPath: string;
  private notesPath: string;

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.configPath = path.join(userDataDir, 'config.json');
    this.notesPath = path.join(userDataDir, 'notes-index.json');
  }

  getConfig(): AppConfig {
    try {
      if (fs.existsSync(this.configPath)) {
        const raw = JSON.parse(fs.readFileSync(this.configPath, 'utf-8')) as Partial<AppConfig>;
        return {
          ...DEFAULT_CONFIG,
          ...raw,
        };
      }
    } catch {
      // fallback to defaults
    }
    return { ...DEFAULT_CONFIG };
  }

  saveConfig(patch: Partial<AppConfig>): AppConfig {
    const next: AppConfig = {
      ...this.getConfig(),
      ...patch,
    };
    fs.writeFileSync(this.configPath, JSON.stringify(next, null, 2), 'utf-8');
    return next;
  }

  listNotes(): SavedNote[] {
    try {
      if (fs.existsSync(this.notesPath)) {
        const list = JSON.parse(fs.readFileSync(this.notesPath, 'utf-8')) as SavedNote[];
        if (Array.isArray(list)) {
          return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }
      }
    } catch {
      // ignore corrupted file
    }
    return [];
  }

  private writeNotes(notes: SavedNote[]): void {
    fs.writeFileSync(this.notesPath, JSON.stringify(notes, null, 2), 'utf-8');
  }

  upsertNote(note: SavedNote): SavedNote {
    const notes = this.listNotes();
    const idx = notes.findIndex((n) => n.id === note.id);
    if (idx >= 0) {
      notes[idx] = note;
    } else {
      notes.unshift(note);
    }
    this.writeNotes(notes);
    return note;
  }

  deleteNote(id: string): SavedNote | null {
    const notes = this.listNotes();
    const target = notes.find((n) => n.id === id) || null;
    const filtered = notes.filter((n) => n.id !== id);
    this.writeNotes(filtered);
    return target;
  }

  recordReview(id: string, rating: ReviewRating): SavedNote {
    const notes = this.listNotes();
    const idx = notes.findIndex((n) => n.id === id);
    if (idx < 0) {
      throw new Error('Not bulunamadı.');
    }
    const note = notes[idx];
    const now = new Date();
    let nextInterval = 1;
    if (rating === 'hard') {
      nextInterval = 1;
    } else if (rating === 'good') {
      nextInterval = note.reviewCount === 0 ? 3 : Math.max(3, Math.round(note.intervalDays * 2));
    } else {
      nextInterval = note.reviewCount === 0 ? 7 : Math.max(7, Math.round(note.intervalDays * 2.5));
    }

    const nextDate = new Date(now.getTime() + nextInterval * 24 * 60 * 60 * 1000);
    const updated: SavedNote = {
      ...note,
      reviewCount: note.reviewCount + 1,
      intervalDays: nextInterval,
      lastReviewedAt: now.toISOString(),
      nextReviewAt: nextDate.toISOString(),
      lastRating: rating,
      updatedAt: now.toISOString(),
    };

    notes[idx] = updated;
    this.writeNotes(notes);
    return updated;
  }
}

function inferCategory(relativePath: string): ExamTrack {
  const lower = relativePath.toLowerCase();
  if (
    lower.includes('geometri') ||
    lower.includes('my geo') ||
    lower.includes('paragraf') ||
    lower.includes('sözel mantık') ||
    lower.includes('sozel mantik')
  ) {
    return 'Rutin';
  }
  if (
    lower.includes('öabt') ||
    lower.includes('oabt') ||
    lower.includes('konumatics') ||
    lower.includes('sorumatics') ||
    lower.includes('aytmatics') ||
    lower.includes('bilgematics') ||
    lower.includes('analiz') ||
    lower.includes('lineer') ||
    lower.includes('soyut') ||
    lower.includes('diferansiyel')
  ) {
    return 'ÖABT';
  }
  return 'AGS';
}

export function scanPdfArchive(archiveDir: string): PdfSourceItem[] {
  if (!archiveDir || !fs.existsSync(archiveDir)) {
    return [];
  }

  const results: PdfSourceItem[] = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 6) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) {
        let sizeBytes = 0;
        try {
          sizeBytes = fs.statSync(fullPath).size;
        } catch {
          // ignore
        }
        const relativePath = path.relative(archiveDir, fullPath);
        results.push({
          id: crypto.createHash('md5').update(fullPath).digest('hex').slice(0, 12),
          name: entry.name,
          relativePath,
          fullPath,
          category: inferCategory(relativePath),
          sizeBytes,
        });
      }
    }
  };

  walk(archiveDir, 0);
  return results.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}
