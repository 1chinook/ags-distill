import React, { useEffect, useMemo, useState } from 'react';
import { BookMarked, Brain, Settings, Sparkles } from 'lucide-react';
import type { AppConfig, ReviewRating, SavedNote, UsageStats } from '../shared/types';
import { DistillView } from './components/DistillView';
import { LibraryView } from './components/LibraryView';
import { ReviewView } from './components/ReviewView';
import { SettingsView } from './components/SettingsView';

type Tab = 'distill' | 'library' | 'review' | 'settings';

export function App() {
  const [tab, setTab] = useState<Tab>('distill');
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [notes, setNotes] = useState<SavedNote[]>([]);
  const [usageStats, setUsageStats] = useState<UsageStats | null>(null);

  const refreshUsageStats = async () => {
    const stats = await window.agsApi.getUsageStats();
    setUsageStats(stats);
  };

  useEffect(() => {
    const boot = async () => {
      const [cfg, list, stats] = await Promise.all([
        window.agsApi.getConfig(),
        window.agsApi.listNotes(),
        window.agsApi.getUsageStats(),
      ]);
      setConfig(cfg);
      setNotes(list);
      setUsageStats(stats);
    };
    boot();
  }, []);

  const dueCount = useMemo(() => {
    const now = new Date().toISOString();
    return notes.filter((n) => n.nextReviewAt <= now).length;
  }, [notes]);

  const handleSaveConfig = async (patch: Partial<AppConfig>) => {
    const next = await window.agsApi.saveConfig(patch);
    setConfig(next);
  };

  const handleNoteSaved = (saved: SavedNote) => {
    setNotes((prev) => [saved, ...prev.filter((n) => n.id !== saved.id)]);
  };

  const handleDeleteNote = async (id: string) => {
    await window.agsApi.deleteNote(id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const handleRecordReview = async (id: string, rating: ReviewRating) => {
    const updated = await window.agsApi.recordReview(id, rating);
    setNotes((prev) => prev.map((n) => (n.id === id ? updated : n)));
  };

  const navItems: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'distill', label: 'Damıt', icon: <Sparkles className="w-4 h-4" /> },
    {
      id: 'library',
      label: 'Kütüphane',
      icon: <BookMarked className="w-4 h-4" />,
      badge: notes.length > 0 ? notes.length : undefined,
    },
    {
      id: 'review',
      label: 'Tekrar',
      icon: <Brain className="w-4 h-4" />,
      badge: dueCount > 0 ? dueCount : undefined,
    },
    { id: 'settings', label: 'Ayarlar', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="h-screen w-screen flex bg-slate-950 text-slate-100 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 border-r border-slate-800/80 bg-slate-950 flex flex-col p-4">
        <div className="mb-6 px-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md shadow-indigo-950">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-50">ags-distill</h1>
              <p className="text-[10px] text-slate-400">ÖABT & AGS Not Damıtıcı</p>
            </div>
          </div>
        </div>

        <nav className="space-y-1 flex-1">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition ${
                  active
                    ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/40'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      item.id === 'review'
                        ? 'bg-amber-500/25 text-amber-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-800/80 px-2 text-[11px] text-slate-500 space-y-1">
          <div className="truncate">Model: {config?.model ?? '...'}</div>
          {usageStats && (
            <div className="truncate text-slate-400">
              Toplam: {usageStats.totalTokens.toLocaleString('tr-TR')} token ({usageStats.totalDistills} not)
            </div>
          )}
          <div className="truncate">Obsidian Vault bağlı</div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 overflow-hidden">
        {tab === 'distill' && (
          <DistillView
            hasApiKey={Boolean(config?.geminiApiKey)}
            onOpenSettings={() => setTab('settings')}
            onNoteSaved={handleNoteSaved}
            onUsageUpdated={refreshUsageStats}
          />
        )}
        {tab === 'library' && (
          <LibraryView notes={notes} onDeleteNote={handleDeleteNote} />
        )}
        {tab === 'review' && (
          <ReviewView notes={notes} onRecordReview={handleRecordReview} />
        )}
        {tab === 'settings' && config && (
          <SettingsView config={config} onSaveConfig={handleSaveConfig} />
        )}
      </main>
    </div>
  );
}

export default App;
