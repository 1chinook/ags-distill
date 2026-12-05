import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import type { DistilledContent, ExamTrack } from '../../shared/types';
import { FormulaBlock, MathText } from './MathText';

interface NoteViewProps {
  examTrack: ExamTrack;
  subject: string;
  topic: string;
  sourcePdfName: string;
  pageRange: string;
  content: DistilledContent;
  defaultHideSolutions?: boolean;
}

export const NoteView: React.FC<NoteViewProps> = ({
  examTrack,
  subject,
  topic,
  sourcePdfName,
  pageRange,
  content,
  defaultHideSolutions = false,
}) => {
  const [openSolutions, setOpenSolutions] = useState<Record<number, boolean>>({});
  const [openChecks, setOpenChecks] = useState<Record<number, boolean>>({});
  const [loadedAssets, setLoadedAssets] = useState<Record<string, string>>({});

  useEffect(() => {
    const initial: Record<number, boolean> = {};
    content.exemplarQuestions.forEach((_, idx) => {
      initial[idx] = !defaultHideSolutions;
    });
    setOpenSolutions(initial);
    setOpenChecks({});
  }, [content, defaultHideSolutions]);

  useEffect(() => {
    let active = true;
    const loadMissing = async () => {
      for (const q of content.exemplarQuestions) {
        if (!q.croppedImageDataUrl && q.assetFileName && !loadedAssets[q.assetFileName]) {
          const dataUrl = await window.agsApi.readAssetDataUrl(q.assetFileName);
          if (active && dataUrl) {
            setLoadedAssets((prev) => ({ ...prev, [q.assetFileName!]: dataUrl }));
          }
        }
      }
    };
    loadMissing();
    return () => {
      active = false;
    };
  }, [content.exemplarQuestions]);

  const badgeColor =
    examTrack === 'ÖABT'
      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
      : examTrack === 'AGS'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
      : 'bg-amber-500/20 text-amber-300 border-amber-500/30';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${badgeColor}`}>
            {examTrack}
          </span>
          <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-slate-800 text-slate-300">
            {subject}
          </span>
          <span className="text-xs text-slate-400 ml-auto">
            {sourcePdfName} · s. {pageRange}
          </span>
        </div>
        <h2 className="text-2xl font-bold text-slate-50 tracking-tight">{topic}</h2>
        <div className="mt-3 text-slate-300 leading-relaxed text-sm">
          <MathText text={content.summary} />
        </div>
      </div>

      {/* Key Concepts */}
      {content.keyConcepts.length > 0 && (
        <section className="rounded-xl bg-slate-900/50 border border-slate-800/90 p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300 mb-3">
            <BookOpen className="w-4 h-4 text-indigo-400" />
            Kritik Kavramlar & Kurallar
          </h3>
          <ul className="space-y-2 text-sm text-slate-200">
            {content.keyConcepts.map((concept, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                <span className="leading-relaxed">
                  <MathText text={concept} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Formulas */}
      {content.formulas.length > 0 && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
            <Sparkles className="w-4 h-4 text-violet-400" />
            Önemli Formüller & Kurallar ({content.formulas.length})
          </h3>
          <div className="grid grid-cols-1 gap-3">
            {content.formulas.map((f, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3"
              >
                <div className="font-semibold text-slate-100 text-base">{f.name}</div>
                {f.latex && <FormulaBlock latex={f.latex} />}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-emerald-950/30 border border-emerald-800/30 p-3">
                    <div className="font-semibold text-emerald-300 mb-1 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Ne Zaman Kullanılır?
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      <MathText text={f.whenToUse} />
                    </p>
                  </div>
                  <div className="rounded-lg bg-amber-950/30 border border-amber-800/30 p-3">
                    <div className="font-semibold text-amber-300 mb-1 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Dikkat / Sık Yapılan Hata
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      <MathText text={f.commonPitfall} />
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Exemplar Questions */}
      {content.exemplarQuestions.length > 0 && (
        <section className="space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
            <Lightbulb className="w-4 h-4 text-amber-400" />
            Emsal Sorular ({content.exemplarQuestions.length})
          </h3>
          {content.exemplarQuestions.map((q, idx) => {
            const imgSrc =
              q.croppedImageDataUrl || (q.assetFileName ? loadedAssets[q.assetFileName] : undefined);
            const isOpen = !!openSolutions[idx];

            return (
              <div
                key={idx}
                className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-100 text-sm">
                    Emsal {idx + 1}: {q.title}
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                    Sayfa {q.sourcePage}
                  </span>
                </div>

                <div className="p-5 space-y-4">
                  {imgSrc && (
                    <div className="rounded-lg bg-white p-2.5 border border-slate-700 inline-block max-w-full">
                      <img
                        src={imgSrc}
                        alt={`Emsal ${idx + 1} görseli`}
                        className="max-h-72 object-contain mx-auto rounded"
                      />
                    </div>
                  )}

                  <div className="text-sm text-slate-200 leading-relaxed">
                    <MathText text={q.questionTextLatex} />
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenSolutions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25 border border-indigo-500/30 transition"
                    >
                      {isOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {isOpen ? 'Çözümü Gizle' : 'Çözümü Göster'}
                    </button>

                    {isOpen && (
                      <div className="mt-3 rounded-lg bg-slate-950/70 border border-slate-800 p-4 space-y-3">
                        <ol className="space-y-2 text-sm text-slate-200 list-decimal list-inside">
                          {q.solutionStepsLatex.map((step, sIdx) => (
                            <li key={sIdx} className="leading-relaxed">
                              <MathText text={step} />
                            </li>
                          ))}
                        </ol>
                        <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="font-semibold text-emerald-300">
                            Sonuç: <MathText text={q.finalAnswer} />
                          </span>
                        </div>
                        <div className="rounded-md bg-indigo-950/40 border border-indigo-800/40 px-3 py-2 text-xs text-indigo-200">
                          <strong>Altın Çıkarım:</strong> <MathText text={q.keyTakeaway} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Memory Hooks */}
      {content.memoryHooks.length > 0 && (
        <section className="rounded-xl bg-amber-950/20 border border-amber-800/30 p-5">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-amber-300 mb-3">
            Sınavda Aklına Gelsin
          </h3>
          <ul className="space-y-2 text-sm text-amber-100/90">
            {content.memoryHooks.map((hook, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-amber-400 font-bold">→</span>
                <span>
                  <MathText text={hook} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Quick Checks */}
      {content.quickChecks.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Hızlı Tekrar Kontrolü (Kendini Dene)
          </h3>
          {content.quickChecks.map((qc, idx) => {
            const open = !!openChecks[idx];
            return (
              <div
                key={idx}
                className="rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenChecks((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/40 transition"
                >
                  <span className="text-sm font-medium text-slate-200">
                    {idx + 1}. <MathText text={qc.question} />
                  </span>
                  {open ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {open && (
                  <div className="px-4 py-3 bg-slate-950/60 border-t border-slate-800 text-sm text-emerald-200">
                    <MathText text={qc.answer} />
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
