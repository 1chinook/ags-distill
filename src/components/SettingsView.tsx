import React, { useState } from 'react';
import { CheckCircle2, FolderOpen, KeyRound, Loader2, Save, Wifi } from 'lucide-react';
import type { AppConfig, GeminiModelId } from '../../shared/types';

interface SettingsViewProps {
  config: AppConfig;
  onSaveConfig: (patch: Partial<AppConfig>) => Promise<void>;
}

const MODEL_OPTIONS: { id: GeminiModelId; label: string; desc: string }[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Önerilen)',
    desc: 'Hızlı, dengeli ve multimodal PDF/geometri analizi için ideal.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (Ultra Hızlı)',
    desc: 'En hızlı ve en düşük maliyetli seçenek — hızlı tarama ve sözel/AGS notları için.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    desc: 'Üst düzey muhakeme — karmaşık ÖABT ispat ve analiz soruları için.',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    desc: 'Verimli ve tutarlı muhakeme döngüleri için.',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({ config, onSaveConfig }) => {
  const [apiKey, setApiKey] = useState(config.geminiApiKey);
  const [model, setModel] = useState<GeminiModelId>(config.model);
  const [archiveDir, setArchiveDir] = useState(config.archiveDir);
  const [vaultDir, setVaultDir] = useState(config.vaultDir);

  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      await onSaveConfig({
        geminiApiKey: apiKey.trim(),
        model,
        archiveDir: archiveDir.trim(),
        vaultDir: vaultDir.trim(),
      });
      setSavedOk(true);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await window.agsApi.testGeminiConnection(apiKey.trim(), model);
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  const pickArchive = async () => {
    const dir = await window.agsApi.pickFolder('PDF Arşiv Klasörünü Seç');
    if (dir) setArchiveDir(dir);
  };

  const pickVault = async () => {
    const dir = await window.agsApi.pickFolder('Obsidian Vault Klasörünü Seç');
    if (dir) setVaultDir(dir);
  };

  return (
    <div className="h-full overflow-y-auto pr-2">
      <div className="max-w-2xl space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Ayarlar</h2>
          <p className="text-xs text-slate-400 mt-1">
            API anahtarın yalnızca bu bilgisayarda yerel olarak saklanır; asla dışarıya veya Git'e gönderilmez.
          </p>
        </div>

        {/* Gemini API */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <KeyRound className="w-4 h-4 text-indigo-400" />
            Gemini API Yapılandırması
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Gemini API Anahtarı</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza..."
              className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Model Seçimi</label>
            <div className="space-y-2">
              {MODEL_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition ${
                    model === opt.id
                      ? 'bg-indigo-600/15 border-indigo-500/60'
                      : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="model"
                    checked={model === opt.id}
                    onChange={() => setModel(opt.id)}
                    className="mt-0.5 accent-indigo-500"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{opt.label}</div>
                    <div className="text-[11px] text-slate-400">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={testing || !apiKey.trim()}
              onClick={handleTest}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-200"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
              Bağlantıyı Test Et
            </button>

            {testResult && (
              <span
                className={`text-xs ${testResult.ok ? 'text-emerald-300' : 'text-rose-300'}`}
              >
                {testResult.message}
              </span>
            )}
          </div>
        </div>

        {/* Folder Paths */}
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
          <div className="text-sm font-semibold text-slate-100">Klasör Yolları</div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">PDF Kaynak Arşiv Klasörü</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={archiveDir}
                onChange={(e) => setArchiveDir(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={pickArchive}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Seç
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Obsidian Vault Klasörü (Notlar buraya doğrudan <code>&lt;Ders&gt;/</code> klasörlerine yazılır)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={vaultDir}
                onChange={(e) => setVaultDir(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 font-mono focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={pickVault}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Seç
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Ayarları Kaydet
          </button>
          {savedOk && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              Kaydedildi
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
