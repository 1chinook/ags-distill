# ags-distill · Yapılacaklar

Öncelik P1, P2 veya P3. Durum için Bekliyor, Çalışılıyor, Engelli, Doğrulanacak veya Tamamlandı kullan.

| Kimlik | Öncelik | Durum | İş | Kabul ölçütü | Kaynak |
| --- | --- | --- | --- | --- | --- |
| IS-001 | P2 | Tamamlandı | Genel çalışma alanı şablonuna ve başlatıcı altyapısına entegre et | `AGENTS.md`, `TAKIP/`, `start.ps1`, `ports.json` ve `AGS Distill.exe` başlatıcısı doğrulanır. | ../start.ps1 |
| IS-002 | P2 | Bekliyor | Örnek PDF sayfa aralığıyla Gemini damıtma ve şekil kırpma akışını doğrula | Formüller (KaTeX/LaTeX), kırpılmış PNG görseller ve emsal sorular hatasız üretilir. | ../electron/gemini.ts |
| IS-003 | P3 | Bekliyor | Obsidian Vault dışa aktarımı ve aralıklı tekrar planlaması için otomatik test ekle | Frontmatter, görsel bağlantıları ve tekrar aralığı hesabı birim testlerle doğrulanır. | ../electron/obsidian.ts |
