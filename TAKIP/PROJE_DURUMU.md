# ags-distill · Proje durumu

| Alan | Değer |
| --- | --- |
| Aşama | Yerel kullanım |
| Son doğrulama | 2026-12-05: Genel çalışma alanı şablonuna geçirildi; `npm run typecheck`, `start.ps1` AST ayrıştırma ve takip doğrulaması geçti. |
| Sıradaki kilometre taşı | Gerçek PDF damıtma ve Obsidian aktarım akışının örnek kaynaklarla doğrulanması |
| Kaynak | ../README.md |

## Çalışma günlüğü

| Tarih | Yapılan iş | Doğrulama | Kalan |
| --- | --- | --- | --- |
| 2026-12-05 | Proje genel çalışma alanı şablonuna alındı (`AGENTS.md`, `TAKIP/`, `.agents/skills.json`, `start.ps1`, `ports.json`, logo ve `UYGULAMALAR\01-Web-ve-Uretkenlik\AGS Distill.exe`). | `npm run typecheck`, `start.ps1` AST ayrıştırma ve `node .takip/GUNCELLE.mjs ags-distill` geçti. | IS-002, IS-003. |
| 2026-12-05 | Arşiv tarayıcısına (`electron/store.ts`, `electron/main.ts`) Windows `.lnk` kısayol çözümleme (`shell.readShortcutLink`, hem PDF hem klasör kısayolları, döngü/tekrar korumalı) ve `AGS Hazırlık` (`vaultDir`) tarama desteği eklendi. | `npm run build` (`tsc`, `vite build`, `esbuild`) geçti. | IS-002, IS-003. |
| 2026-12-05 | Gemini Interactions v1 `user_input` adım şeması düzeltildi (`input[i].type='image'` 400 hatası giderildi); 80/20 Pareto seçicilik promptu, `maxItems` şema sınırları (`keyConcepts<=5`, `formulas<=5`, `exemplarQuestions<=3`, `memoryHooks<=3`, `quickChecks<=3`) ve daha sıkı kırpma payı (`paddingPercent=6`) eklendi (`electron/gemini.ts`, `src/utils/pdf.ts`). | `npm run build` (`tsc`, `vite build`, `esbuild`) geçti. | IS-002, IS-003. |
| 2026-12-07 | Bellek sızıntıları giderildi (`LibraryView` `NoteView` key, `NoteView` asset sıfırlama, `DistillView` PDFDocumentProxy `.destroy()`, `pdf.ts` canvas/page temizliği) ve `/temizle` uygulandı (kullanılmayan dışa aktarımlar temizlendi). | `tsc --noEmit --incremental false` ve `npm run build` geçti. | IS-002, IS-003. |

Her teslimde günlüğün sonuna bir satır ekle. Durum ve kilometre taşı değiştiğinde üst tablodaki ilgili satırı güncelle. Excel bu kayıtlardan üretilir.
