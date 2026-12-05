import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AppConfig,
  ExamTrack,
  PdfSourceItem,
  ReviewRating,
  SavedNote,
  TokenUsage,
  UsageStats,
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
  private archiveCachePath: string;
  private usageStatsPath: string;

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.configPath = path.join(userDataDir, 'config.json');
    this.notesPath = path.join(userDataDir, 'notes-index.json');
    this.archiveCachePath = path.join(userDataDir, 'archive-cache.json');
    this.usageStatsPath = path.join(userDataDir, 'usage-stats.json');
  }

  getUsageStats(): UsageStats {
    try {
      if (fs.existsSync(this.usageStatsPath)) {
        const raw = JSON.parse(fs.readFileSync(this.usageStatsPath, 'utf-8')) as Partial<UsageStats>;
        return {
          totalDistills: raw.totalDistills ?? 0,
          totalInputTokens: raw.totalInputTokens ?? 0,
          totalOutputTokens: raw.totalOutputTokens ?? 0,
          totalThoughtTokens: raw.totalThoughtTokens ?? 0,
          totalTokens: raw.totalTokens ?? 0,
        };
      }
    } catch {
      // ignore
    }
    return {
      totalDistills: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalThoughtTokens: 0,
      totalTokens: 0,
    };
  }

  recordUsage(usage: TokenUsage): UsageStats {
    const cur = this.getUsageStats();
    const next: UsageStats = {
      totalDistills: cur.totalDistills + 1,
      totalInputTokens: cur.totalInputTokens + usage.inputTokens,
      totalOutputTokens: cur.totalOutputTokens + usage.outputTokens,
      totalThoughtTokens: cur.totalThoughtTokens + usage.thoughtTokens,
      totalTokens: cur.totalTokens + usage.totalTokens,
    };
    try {
      fs.writeFileSync(this.usageStatsPath, JSON.stringify(next, null, 2), 'utf-8');
    } catch {
      // non-fatal
    }
    return next;
  }

  getCachedArchive(archiveDir: string, vaultDir: string): PdfSourceItem[] | null {
    try {
      if (!fs.existsSync(this.archiveCachePath)) return null;
      const parsed = JSON.parse(fs.readFileSync(this.archiveCachePath, 'utf-8')) as {
        archiveDir: string;
        vaultDir: string;
        items: PdfSourceItem[];
      };
      if (
        parsed.archiveDir === archiveDir &&
        parsed.vaultDir === vaultDir &&
        Array.isArray(parsed.items)
      ) {
        return parsed.items;
      }
    } catch {
      // ignore corrupted cache
    }
    return null;
  }

  saveCachedArchive(archiveDir: string, vaultDir: string, items: PdfSourceItem[]): void {
    try {
      fs.writeFileSync(
        this.archiveCachePath,
        JSON.stringify({ archiveDir, vaultDir, updatedAt: new Date().toISOString(), items }),
        'utf-8'
      );
    } catch {
      // non-fatal
    }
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

export interface ScanArchiveOptions {
  extraDirs?: string[];
  resolveShortcut?: (lnkPath: string) => string | null;
}

export async function scanPdfArchiveAsync(
  archiveDir: string,
  options: ScanArchiveOptions = {}
): Promise<PdfSourceItem[]> {
  const roots: { dir: string; prefix: string }[] = [];
  if (archiveDir && fs.existsSync(archiveDir)) {
    roots.push({ dir: path.resolve(archiveDir), prefix: '' });
  }

  for (const extra of options.extraDirs || []) {
    if (!extra || !fs.existsSync(extra)) continue;
    const resolved = path.resolve(extra);
    if (roots.some((r) => r.dir.toLowerCase() === resolved.toLowerCase())) continue;
    roots.push({ dir: resolved, prefix: path.basename(resolved) });
  }

  if (roots.length === 0) return [];

  const results: PdfSourceItem[] = [];
  const seenPdfPaths = new Set<string>();
  const visitedDirs = new Set<string>();
  const seenShortcutNames = new Set<string>();

  const addPdf = (targetPath: string, displayName: string, relativePath: string) => {
    const resolvedPdf = path.resolve(targetPath);
    const key = resolvedPdf.toLowerCase();
    if (seenPdfPaths.has(key)) return;

    seenPdfPaths.add(key);
    results.push({
      id: crypto.createHash('md5').update(key).digest('hex').slice(0, 12),
      name: displayName,
      relativePath,
      fullPath: resolvedPdf,
      category: inferCategory(relativePath),
      sizeBytes: 0,
    });
  };

  const walk = async (dir: string, virtualBase: string, depth: number) => {
    if (depth > 6) return;
    const dirKey = path.resolve(dir).toLowerCase();
    if (visitedDirs.has(dirKey)) return;
    visitedDirs.add(dirKey);

    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    const subdirs: { dir: string; rel: string }[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === '_assets' || entry.name === 'node_modules') {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      const relPath = virtualBase ? path.join(virtualBase, entry.name) : entry.name;
      const lowerName = entry.name.toLowerCase();

      if (entry.isDirectory()) {
        subdirs.push({ dir: fullPath, rel: relPath });
      } else if (entry.isFile() && lowerName.endsWith('.pdf')) {
        addPdf(fullPath, entry.name, relPath);
      } else if (entry.isFile() && lowerName.endsWith('.lnk') && options.resolveShortcut) {
        // Deduplicate identical daily shortcuts (e.g. same "[RUTİN] MY Geometri 1.lnk" repeated in 160 day folders)
        if (seenShortcutNames.has(lowerName)) continue;
        seenShortcutNames.add(lowerName);

        const target = options.resolveShortcut(fullPath);
        if (!target) continue;
        if (target.toLowerCase().endsWith('.pdf')) {
          if (fs.existsSync(target)) {
            const pdfName = path.basename(target);
            const relDir = path.dirname(relPath);
            const displayRel = relDir === '.' ? pdfName : path.join(relDir, pdfName);
            addPdf(target, pdfName, displayRel);
          }
        } else {
          try {
            const st = await fs.promises.stat(target);
            if (st.isDirectory()) {
              const folderLabel = entry.name.replace(/\.lnk$/i, '');
              const nextVirtual = virtualBase ? path.join(virtualBase, folderLabel) : folderLabel;
              subdirs.push({ dir: target, rel: nextVirtual });
            }
          } catch {
            // ignore broken shortcut target
          }
        }
      }
    }

    await Promise.all(subdirs.map((sub) => walk(sub.dir, sub.rel, depth + 1)));
  };

  for (const root of roots) {
    await walk(root.dir, root.prefix, 0);
  }

  return results.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}
