import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  FolderOpen,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import {
  SUBJECT_PRESETS,
  type DistilledContent,
  type DistillQualityMode,
  type ExamTrack,
  type PdfSourceItem,
  type SavedNote,
  type TokenUsage,
} from '../../shared/types';
import {
  openPdfDocument,
  parsePageRange,
  renderAndCropPageRegion,
  renderPdfPagesCompact,
  type PdfDocHandle,
  type RenderedPage,
} from '../utils/pdf';
import { NoteView } from './NoteView';

interface DistillViewProps {
  hasApiKey: boolean;
  onOpenSettings: () => void;
  onNoteSaved: (note: SavedNote) => void;
  onUsageUpdated: () => void;
}

export const DistillView: React.FC<DistillViewProps> = ({
  hasApiKey,
  onOpenSettings,
  onNoteSaved,
  onUsageUpdated,
}) => {
  const [archive, setArchive] = useState<PdfSourceItem[]>([]);
  const [scanning, setScanning] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTrack, setFilterTrack] = useState<'ALL' | ExamTrack>('ALL');

  // Selected source & form state
  const [selectedPdf, setSelectedPdf] = useState<{ fullPath: string; name: string } | null>(null);
  const pdfDocRef = useRef<PdfDocHandle | null>(null);
  const [openingPdf, setOpeningPdf] = useState(false);
  const [totalPages, setTotalPages] = useState<number>(0);

  const [examTrack, setExamTrack] = useState<ExamTrack>('Rutin');
  const [subject, setSubject] = useState<string>('Geometri');
  const [topic, setTopic] = useState<string>('');
  const [pageRange, setPageRange] = useState<string>('1-3');
  const [focusNote, setFocusNote] = useState<string>('');
  const [qualityMode, setQualityMode] = useState<DistillQualityMode>('economy');

  // Processing & output state
  const [renderedPages, setRenderedPages] = useState<RenderedPage[]>([]);
  const [renderedKey, setRenderedKey] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [distilling, setDistilling] = useState(false);
  const [stageText, setStageText] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [distilled, setDistilled] = useState<DistilledContent | null>(null);
  const [lastUsage, setLastUsage] = useState<TokenUsage | null>(null);
  const [savedResult, setSavedResult] = useState<SavedNote | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!distilling) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.round((Date.now() - start) / 100) / 10);
    }, 200);
    return () => window.clearInterval(timer);
  }, [distilling]);

  const mountedRef = useRef(true);
  const openReqIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      openReqIdRef.current += 1;
      pdfDocRef.current?.destroy().catch(() => {});
      pdfDocRef.current = null;
    };
  }, []);

  const loadArchive = async (forceRefresh = false) => {
    setScanning(true);
    try {
      const items = await window.agsApi.scanPdfArchive(forceRefresh);
      setArchive(items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    loadArchive(false);
  }, []);

  const filteredArchive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archive.filter((item) => {
      if (filterTrack !== 'ALL' && item.category !== filterTrack) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.relativePath.toLowerCase().includes(q)
      );
    });
  }, [archive, searchQuery, filterTrack]);

  const selectPdfSource = async (fullPath: string, name: string, category?: ExamTrack) => {
    const reqId = ++openReqIdRef.current;
    setErrorMsg(null);
    setDistilled(null);
    setSavedResult(null);
    setRenderedPages([]);
    setRenderedKey('');
    setSelectedPdf({ fullPath, name });
    setOpeningPdf(true);

    if (category) {
      setExamTrack(category);
      const presets = SUBJECT_PRESETS[category];
      if (!presets.includes(subject)) {
        setSubject(presets[0]);
      }
    }

    try {
      if (pdfDocRef.current) {
        const oldDoc = pdfDocRef.current;
        pdfDocRef.current = null;
        await oldDoc.destroy().catch(() => {});
      }
      const doc = await openPdfDocument(fullPath);
      if (!mountedRef.current || openReqIdRef.current !== reqId) {
        await doc.destroy().catch(() => {});
        return;
      }
      pdfDocRef.current = doc;
      setTotalPages(doc.numPages);
    } catch (err) {
      if (!mountedRef.current || openReqIdRef.current !== reqId) return;
      pdfDocRef.current = null;
      setTotalPages(0);
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      if (mountedRef.current && openReqIdRef.current === reqId) {
        setOpeningPdf(false);
      }
    }
  };

  const handleBrowsePdf = async () => {
    const picked = await window.agsApi.pickPdfFile();
    if (picked) {
      await selectPdfSource(picked.fullPath, picked.name);
    }
  };

  const handlePreviewPages = async (): Promise<RenderedPage[] | null> => {
    if (!pdfDocRef.current || !selectedPdf) {
      setErrorMsg('Önce bir PDF kaynağı seçin.');
      return null;
    }
    const pageNums = parsePageRange(pageRange, totalPages || 999);
    if (pageNums.length === 0) {
      setErrorMsg(`Geçerli bir sayfa aralığı girin (örn: 5-8). Toplam sayfa: ${totalPages}`);
      return null;
    }
    if (pageNums.length > 12) {
      setErrorMsg('Tek seferde en fazla 12 sayfa damıtabilirsiniz. Lütfen aralığı daraltın.');
      return null;
    }

    const key = `${selectedPdf.fullPath}::${pageNums.join(',')}`;
    if (renderedKey === key && renderedPages.length === pageNums.length) {
      return renderedPages;
    }

    setErrorMsg(null);
    setLoadingPreview(true);
    try {
      const pages = await renderPdfPagesCompact(pdfDocRef.current, pageNums);
      setRenderedPages(pages);
      setRenderedKey(key);
      return pages;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDistill = async () => {
    if (!hasApiKey) {
      setErrorMsg('Gemini API anahtarı tanımlı değil. Lütfen Ayarlar sekmesinden ekleyin.');
      return;
    }
    if (!selectedPdf || !pdfDocRef.current) {
      setErrorMsg('Önce bir PDF kaynağı seçin.');
      return;
    }
    if (!topic.trim()) {
      setErrorMsg('Lütfen çalıştığınız konu adını yazın (örn: Düzlemde Açılar).');
      return;
    }

    setErrorMsg(null);
    setSavedResult(null);
    setDistilling(true);

    try {
      setStageText('Sayfalar hazırlanıyor...');
      const pages = await handlePreviewPages();
      if (!pages || pages.length === 0) {
        setDistilling(false);
        return;
      }

      setStageText('Gemini analiz ediyor...');
      const { content: rawResult, usage } = await window.agsApi.distillPages({
        examTrack,
        subject: subject.trim() || 'Genel',
        topic: topic.trim(),
        pageRange: pageRange.trim(),
        sourcePdfName: selectedPdf.name,
        sourcePdfPath: selectedPdf.fullPath,
        focusNote: focusNote.trim() || undefined,
        qualityMode,
        pages: pages.map((p) => ({
          pageNumber: p.pageNumber,
          base64Data: p.base64Data,
          mimeType: p.mimeType,
          width: p.width,
          height: p.height,
        })),
      });

      setLastUsage(usage);
      onUsageUpdated();

      setStageText('Emsal şekiller kırpılıyor...');
      const doc = pdfDocRef.current;
      const fallbackPage = pages[0]?.pageNumber ?? 1;

      const enrichedExemplars = await Promise.all(
        rawResult.exemplarQuestions.map(async (q) => {
          if (doc && q.boundingBox) {
            const pageNum =
              pages.some((p) => p.pageNumber === q.sourcePage) ? q.sourcePage : fallbackPage;
            const cropped = await renderAndCropPageRegion(doc, pageNum, q.boundingBox);
            return { ...q, croppedImageDataUrl: cropped };
          }
          return q;
        })
      );

      setDistilled({
        ...rawResult,
        exemplarQuestions: enrichedExemplars,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setDistilling(false);
      setStageText('');
    }
  };

  const handleSave = async () => {
    if (!distilled || !selectedPdf) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const saved = await window.agsApi.saveNote({
        examTrack,
        subject: subject.trim() || 'Genel',
        topic: topic.trim(),
        sourcePdfName: selectedPdf.name,
        sourcePdfPath: selectedPdf.fullPath,
        pageRange: pageRange.trim(),
        content: distilled,
      });
      setSavedResult(saved);
      onNoteSaved(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full grid grid-cols-12 gap-5 overflow-hidden">
      {/* Left Column: Source Picker + Metadata Form */}
      <div className="col-span-5 flex flex-col gap-4 overflow-y-auto pr-1">
        {!hasApiKey && (
          <div className="rounded-xl bg-amber-950/40 border border-amber-700/50 p-3.5 flex items-center justify-between gap-3">
            <div className="text-xs text-amber-200">
              Gemini API anahtarı henüz girilmedi. Damıtma için anahtar gerekli.
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold shrink-0"
            >
              Ayarlara Git
            </button>
          </div>
        )}

        {/* PDF Archive Selector */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">1. Kaynak PDF Seç</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => loadArchive(true)}
                title="Arşivi Yeniden Tara"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleBrowsePdf}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Gözat
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Arşivde PDF ara (örn: Geometri, Konumatics, Mevzuat)..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(['ALL', 'ÖABT', 'AGS', 'Rutin'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterTrack(tab)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  filterTrack === tab
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'ALL' ? `Tümü (${archive.length})` : tab}
              </button>
            ))}
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {filteredArchive.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">
                {scanning ? 'PDF arşivi taranıyor...' : 'Eşleşen PDF bulunamadı.'}
              </div>
            ) : (
              filteredArchive.slice(0, 60).map((item) => {
                const active = selectedPdf?.fullPath === item.fullPath;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectPdfSource(item.fullPath, item.name, item.category)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs transition flex items-start gap-2 ${
                      active
                        ? 'bg-indigo-600/20 border-indigo-500/60 text-indigo-100'
                        : 'bg-slate-950/50 border-slate-800/70 text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0 text-indigo-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.name}</div>
                      <div className="truncate text-[11px] text-slate-500">{item.relativePath}</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {selectedPdf && (
            <div className="text-xs rounded-lg bg-indigo-950/40 border border-indigo-800/40 px-3 py-2 text-indigo-200 flex items-center justify-between">
              <span className="truncate font-medium">{selectedPdf.name}</span>
              <span className="shrink-0 ml-2 text-indigo-300">
                {openingPdf ? 'Açılıyor...' : `${totalPages} sayfa`}
              </span>
            </div>
          )}
        </div>

        {/* Topic & Page Range Form */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-3.5">
          <h2 className="text-sm font-semibold text-slate-100">2. Çalıştığın Konu & Sayfalar</h2>

          <div className="grid grid-cols-3 gap-1.5">
            {(['ÖABT', 'AGS', 'Rutin'] as ExamTrack[]).map((tr) => (
              <button
                key={tr}
                type="button"
                onClick={() => {
                  setExamTrack(tr);
                  setSubject(SUBJECT_PRESETS[tr][0]);
                }}
                className={`py-2 rounded-lg text-xs font-semibold border transition ${
                  examTrack === tr
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {tr}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Ders</label>
              <select
                value={SUBJECT_PRESETS[examTrack].includes(subject) ? subject : '__custom'}
                onChange={(e) => {
                  if (e.target.value !== '__custom') setSubject(e.target.value);
                }}
                className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              >
                {SUBJECT_PRESETS[examTrack].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Sayfa Aralığı {totalPages > 0 ? `(1-${totalPages})` : ''}
              </label>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="örn: 12-16 veya 12, 15"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Konu Adı</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="örn: Düzlemde Açılar, Lagrange Teoremi, 1982 Anayasası Temel İlkeler"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Ek Odak Notu <span className="text-slate-500">(opsiyonel)</span>
            </label>
            <textarea
              rows={2}
              value={focusNote}
              onChange={(e) => setFocusNote(e.target.value)}
              placeholder="örn: Z kuralı, M kuralı ve kırık çizgi formüllerini özellikle vurgula"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          {/* Token Quality Mode Toggle */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/70 border border-slate-800 px-3 py-2">
            <span className="text-[11px] text-slate-400">Token Modu</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setQualityMode('economy')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                  qualityMode === 'economy'
                    ? 'bg-emerald-600/25 text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Tasarruf (Önerilen)
              </button>
              <button
                type="button"
                onClick={() => setQualityMode('detailed')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                  qualityMode === 'detailed'
                    ? 'bg-indigo-600/25 text-indigo-200 border border-indigo-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Yüksek Detay
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-rose-950/50 border border-rose-800/60 px-3 py-2 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!selectedPdf || loadingPreview || distilling}
              onClick={handlePreviewPages}
              className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-200 transition"
            >
              {loadingPreview ? 'Yükleniyor...' : 'Sayfaları Önizle'}
            </button>
            <button
              type="button"
              disabled={!selectedPdf || distilling}
              onClick={handleDistill}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-semibold text-white transition shadow-lg shadow-indigo-950/50"
            >
              {distilling ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {stageText || 'Gemini Damıtıyor...'} ({elapsedSec.toFixed(1)}s)
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Formül & Emsal Soru Damıt
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Right Column: Page Thumbnails & Distilled Note Preview */}
      <div className="col-span-7 flex flex-col overflow-hidden rounded-xl bg-slate-900/40 border border-slate-800">
        {/* Top Action Bar */}
        <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="text-sm font-semibold text-slate-200 truncate">
              {distilled
                ? 'Damıtılmış Çalışma Notu Önizlemesi'
                : renderedPages.length > 0
                ? `Seçilen Sayfalar (${renderedPages.length} sayfa)`
                : 'Önizleme Alanı'}
            </div>
            {distilled && lastUsage && lastUsage.totalTokens > 0 && (
              <span
                title={`Model: ${lastUsage.model} | Giriş: ${lastUsage.inputTokens} | Çıkış: ${lastUsage.outputTokens} | Düşünme: ${lastUsage.thoughtTokens}`}
                className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] text-slate-300 shrink-0"
              >
                {lastUsage.totalTokens.toLocaleString('tr-TR')} token
                <span className="text-slate-500 ml-1">
                  ({lastUsage.inputTokens.toLocaleString('tr-TR')}↗ / {(lastUsage.outputTokens + lastUsage.thoughtTokens).toLocaleString('tr-TR')}↘)
                </span>
              </span>
            )}
          </div>

          {distilled && (
            <div className="flex items-center gap-2">
              {savedResult ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    Obsidian & Kütüphaneye Kaydedildi
                  </span>
                  <button
                    type="button"
                    onClick={() => window.agsApi.openInObsidian(savedResult.obsidianFilePath)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Obsidian'da Aç
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Obsidian'a & Kütüphaneye Kaydet
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {distilled && selectedPdf ? (
            <NoteView
              examTrack={examTrack}
              subject={subject}
              topic={topic}
              sourcePdfName={selectedPdf.name}
              pageRange={pageRange}
              content={distilled}
            />
          ) : renderedPages.length > 0 ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-400">
                Doğru sayfalar seçildiyse sol alttaki <strong>Formül & Emsal Soru Damıt</strong> butonuna tıkla.
              </p>
              <div className="grid grid-cols-2 gap-4">
                {renderedPages.map((p) => (
                  <div
                    key={p.pageNumber}
                    className="rounded-lg bg-slate-950 border border-slate-800 overflow-hidden"
                  >
                    <div className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-900 border-b border-slate-800">
                      Sayfa {p.pageNumber}
                    </div>
                    <img
                      src={p.dataUrl}
                      alt={`Sayfa ${p.pageNumber}`}
                      className="w-full h-auto bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto text-slate-500 space-y-3">
              <Sparkles className="w-10 h-10 text-indigo-500/50" />
              <div className="text-sm font-medium text-slate-300">
                Çalıştığın sayfaları birkaç saniyede kalıcı nota dönüştür
              </div>
              <p className="text-xs leading-relaxed">
                Soldan PDF kaynağını seç, çalıştığın konu adını ve sayfa aralığını yaz. Gemini sayfaları görsel olarak okuyup önemli formülleri, orijinal kırpılmış şekillerle emsal soruları ve tekrar sorularını çıkarsın.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
