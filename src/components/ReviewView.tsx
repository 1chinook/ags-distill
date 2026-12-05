import React, { useMemo, useState } from 'react';
import { Brain, CheckCircle2, Eye, RotateCcw } from 'lucide-react';
import type { ReviewRating, SavedNote } from '../../shared/types';
import { MathText } from './MathText';
import { NoteView } from './NoteView';

interface ReviewViewProps {
  notes: SavedNote[];
  onRecordReview: (id: string, rating: ReviewRating) => Promise<void>;
}

export const ReviewView: React.FC<ReviewViewProps> = ({ notes, onRecordReview }) => {
  const [practiceAll, setPracticeAll] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sessionIndex, setSessionIndex] = useState(0);

  const dueNotes = useMemo(() => {
    const nowIso = new Date().toISOString();
    return notes
      .filter((n) => n.nextReviewAt <= nowIso)
      .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt));
  }, [notes]);

  const queue = practiceAll ? notes : dueNotes;
  const current = queue[sessionIndex % Math.max(1, queue.length)] || null;

  const handleRate = async (rating: ReviewRating) => {
    if (!current) return;
    setSubmitting(true);
    try {
      await onRecordReview(current.id, rating);
      setRevealed(false);
      if (practiceAll) {
        setSessionIndex((i) => i + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (notes.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 space-y-3">
        <Brain className="w-12 h-12 text-indigo-500/40" />
        <div className="text-base font-semibold text-slate-200">Tekrar edilecek not henüz yok</div>
        <p className="text-xs max-w-sm">
          Damıt sekmesinden çalıştığın konuları kaydettiğinde, aralıklı tekrar (spaced repetition) planın burada otomatik oluşur.
        </p>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
        <CheckCircle2 className="w-14 h-14 text-emerald-400" />
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-slate-100">Bugünkü tüm tekrarlar tamam!</h2>
          <p className="text-sm text-slate-400">
            Zamanı gelen başka not kalmadı. İstersen tüm kütüphane üzerinden serbest tekrar yapabilirsin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPracticeAll(true);
            setSessionIndex(0);
            setRevealed(false);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          <RotateCcw className="w-4 h-4" />
          Tüm Notlarla Serbest Tekrar Başlat ({notes.length})
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden gap-4">
      {/* Top Status Bar */}
      <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/70 border border-slate-800">
        <div className="flex items-center gap-3 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-300 font-semibold">
            {practiceAll ? 'Serbest Tekrar Modu' : `Bugün Tekrar Edilecek: ${dueNotes.length}`}
          </span>
          <span className="text-slate-400">
            {current.examTrack} · {current.subject} · {current.reviewCount}. tekrar
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setPracticeAll((p) => !p);
            setSessionIndex(0);
            setRevealed(false);
          }}
          className="text-xs text-slate-300 hover:text-white underline underline-offset-4"
        >
          {practiceAll ? `Sadece Bugünkülere Dön (${dueNotes.length})` : `Tüm Notları Çalış (${notes.length})`}
        </button>
      </div>

      {/* Main Recall Stage */}
      <div className="flex-1 overflow-y-auto rounded-xl bg-slate-900/40 border border-slate-800 p-6">
        {!revealed ? (
          <div className="max-w-2xl mx-auto py-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="text-xs uppercase tracking-widest text-indigo-400 font-semibold">
                Aktif Hatırlama — Önce Zihninden Çağır
              </div>
              <h2 className="text-3xl font-bold text-slate-50">{current.topic}</h2>
              <p className="text-xs text-slate-400">
                {current.sourcePdfName} · s. {current.pageRange}
              </p>
            </div>

            {current.content.quickChecks.length > 0 && (
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Kendine Şunları Sor:
                </div>
                <ul className="space-y-2.5 text-sm text-slate-200">
                  {current.content.quickChecks.map((qc, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="text-indigo-400 font-bold">{idx + 1}.</span>
                      <span>
                        <MathText text={qc.question} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-950/60 transition"
              >
                <Eye className="w-4 h-4" />
                Formülleri, Emsal Soruyu ve Çözümü Göster
              </button>
            </div>
          </div>
        ) : (
          <NoteView
            examTrack={current.examTrack}
            subject={current.subject}
            topic={current.topic}
            sourcePdfName={current.sourcePdfName}
            pageRange={current.pageRange}
            content={current.content}
            defaultHideSolutions={false}
          />
        )}
      </div>

      {/* Bottom Rating Controls */}
      {revealed && (
        <div className="px-5 py-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-400">
            Bu konuyu ne kadar rahat hatırladın?
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleRate('hard')}
              className="px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 text-xs font-semibold transition"
            >
              Zorlandım · Yarın Tekrar (1 gün)
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleRate('good')}
              className="px-4 py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 text-xs font-semibold transition"
            >
              Hatırladım ({current.reviewCount === 0 ? 3 : Math.max(3, Math.round(current.intervalDays * 2))} gün)
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleRate('easy')}
              className="px-4 py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold transition"
            >
              Çok İyi ({current.reviewCount === 0 ? 7 : Math.max(7, Math.round(current.intervalDays * 2.5))} gün)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
