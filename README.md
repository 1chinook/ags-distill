# ags-distill

ÖABT Lise Matematik ve MEB-AGS hazırlığı için PDF kaynaklarındaki seçili sayfa aralıklarından **önemli formülleri**, **orijinal kırpılmış görselleriyle emsal soruları** ve **aktif hatırlama tekrar kartlarını** damıtan masaüstü uygulaması (Electron + React + TypeScript + Gemini API).

## Özellikler

- **PDF Arşiv Tarayıcı:** `AGS` arşiv klasöründeki tüm PDF kaynaklarını ÖABT / AGS / Rutin kategorilerine göre otomatik tarar ve arar.
- **Sayfa Aralığı Önizleme & Multimodal Damıtma:** Seçilen sayfaları yüksek çözünürlüklü görsellere çevirir ve Gemini 4 (`gemini-4-hydrogen` / `gemini-4-neon`) ile formülleri (LaTeX), kavramları ve emsal soruları çıkarır.
- **Otomatik Şekil/Soru Kırpma:** Geometri ve ÖABT sorularındaki orijinal şekilleri PDF sayfasından otomatik kırpıp PNG olarak kaydeder.
- **Obsidian Vault Entegrasyonu:** Üretilen notları YAML frontmatter, KaTeX/LaTeX formüller, açılır çözüm blokları ve kırpılmış görsellerle doğrudan `AGS Hazırlık/Notlar/` klasörüne yazar.
- **Aralıklı Tekrar (Active Recall):** Kaydedilen konuları tekrar gününe göre sıralar; önce soruları gösterip hatırlamanı ister, sonra performansına göre bir sonraki tekrar tarihini planlar.

## Çalıştırma

```bash
npm install
npm start
```

İlk açılışta **Ayarlar** sekmesinden Gemini API anahtarınızı girip **Bağlantıyı Test Et** ile doğrulayabilirsiniz.
