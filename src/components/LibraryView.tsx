import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  ExternalLink,
  FolderOpen,
  Search,
  Trash2,
  Clock,
} from 'lucide-react';
import type { ExamTrack, SavedNote } from '../../shared/types';
import { NoteView } from './NoteView';

interface LibraryViewProps {
  notes: SavedNote[];
  onDeleteNote: (id: string) => Promise<void>;
}

export const LibraryView: React.FC<LibraryViewProps> = ({ notes, onDeleteNote }) => {
  const [query, setQuery] = useState('');
  const [trackFilter, setTrackFilter] = useState<'ALL' | ExamTrack>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (trackFilter !== 'ALL' && n.examTrack !== trackFilter) return false;
      if (!q) return true;
      return (
        n.topic.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.sourcePdfName.toLowerCase().includes(q) ||
        n.content.summary.toLowerCase().includes(q)
      );
    });
  }, [notes, query, trackFilter]);

  const activeNote =
    filtered.find((n) => n.id === selectedId) || filtered[0] || null;

  const handleDelete = async (id: string) => {
    await onDeleteNote(id);
    if (selectedId === id) {
      setSelectedId(null);
    }
  };

  return (
    <div className="h-full grid grid-cols-12 gap-5 overflow-hidden">
      {/* Left List */}
      <div className="col-span-4 flex flex-col gap-3 overflow-hidden rounded-xl bg-slate-900/60 border border-slate-800 p-4">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Konu, ders veya formül ara..."
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(['ALL', 'ÖABT', 'AGS', 'Rutin'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTrackFilter(t)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                trackFilter === t
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              {t === 'ALL' ? 'Tümü' : t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">
              Henüz kayıtlı not yok. Damıt sekmesinden ilk notunu oluştur!
            </div>
          ) : (
            filtered.map((n) => {
              const selected = activeNote?.id === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedId(n.id)}
                  className={`w-full text-left p-3 rounded-xl border transition space-y-1.5 ${
                    selected
                      ? 'bg-indigo-600/20 border-indigo-500/60'
                      : 'bg-slate-950/50 border-slate-800/70 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-indigo-300">
                      {n.examTrack} · {n.subject}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {n.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {n.topic}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate">
                      {n.content.formulas.length} formül · {n.content.exemplarQuestions.length} emsal
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      {n.reviewCount} tekrar
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Detail */}
      <div className="col-span-8 flex flex-col overflow-hidden rounded-xl bg-slate-900/40 border border-slate-800">
        {activeNote ? (
          <>
            <div className="px-5 py-3 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-400 truncate">
                Sonraki tekrar: <strong className="text-slate-200">{activeNote.nextReviewAt.slice(0, 10)}</strong>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.agsApi.openInObsidian(activeNote.obsidianFilePath)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Obsidian'da Aç
                </button>
                <button
                  type="button"
                  onClick={() => window.agsApi.revealInExplorer(activeNote.obsidianFilePath)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                  title="Klasörde Göster"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(activeNote.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/40 text-rose-300 text-xs"
                  title="Notu Sil"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <NoteView
                key={activeNote.id}
                examTrack={activeNote.examTrack}
                subject={activeNote.subject}
                topic={activeNote.topic}
                sourcePdfName={activeNote.sourcePdfName}
                pageRange={activeNote.pageRange}
                content={activeNote.content}
                defaultHideSolutions={true}
              />
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-2">
            <BookMarked className="w-10 h-10 text-slate-700" />
            <div className="text-sm">Görüntülemek için soldan bir not seçin</div>
          </div>
        )}
      </div>
    </div>
  );
};
