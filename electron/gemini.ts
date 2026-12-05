import { GoogleGenAI } from '@google/genai';
import type { DistilledContent, DistillRequest, GeminiModelId } from '../shared/types';

const DISTILL_JSON_SCHEMA = {
  type: 'object',
  required: [
    'summary',
    'keyConcepts',
    'formulas',
    'exemplarQuestions',
    'memoryHooks',
    'quickChecks',
  ],
  properties: {
    summary: {
      type: 'string',
      description:
        'Konuyu aylar sonra bakıldığında 30 saniyede hatırlatacak, net ve akıcı 3-4 cümlelik büyük resim özeti (Türkçe, inline matematikte $...$ kullan).',
    },
    keyConcepts: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Sayfalardaki en kritik tanımlar, teoremler, özellikler veya mevzuat/kavram maddeleri (en fazla 8 madde).',
    },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'latex', 'whenToUse', 'commonPitfall'],
        properties: {
          name: { type: 'string', description: 'Formül veya kuralın kısa adı' },
          latex: {
            type: 'string',
            description:
              'Saf LaTeX ifadesi ($ veya $$ koymadan). Matematik/geometri dışındaki sözel/mevzuat derslerinde kısa kural özeti yazılabilir.',
          },
          whenToUse: { type: 'string', description: 'Hangi soru tipinde / durumda kullanılır?' },
          commonPitfall: { type: 'string', description: 'Öğrencilerin en sık yaptığı hata veya dikkat edilecek istisna' },
        },
      },
      description: 'Önemli formüller, kurallar veya yapısal şablonlar.',
    },
    exemplarQuestions: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'title',
          'sourcePage',
          'boundingBox',
          'questionTextLatex',
          'solutionStepsLatex',
          'finalAnswer',
          'keyTakeaway',
        ],
        properties: {
          title: { type: 'string', description: 'Emsal sorunun öğrettiği kalıbı özetleyen başlık' },
          sourcePage: {
            type: 'integer',
            description: 'Sorunun bulunduğu gerçek PDF sayfa numarası (verilen sayfalardan biri olmalı)',
          },
          boundingBox: {
            type: 'object',
            required: ['ymin', 'xmin', 'ymax', 'xmax'],
            properties: {
              ymin: { type: 'integer', description: '0-1000 arası normalize üst y koordinatı' },
              xmin: { type: 'integer', description: '0-1000 arası normalize sol x koordinatı' },
              ymax: { type: 'integer', description: '0-1000 arası normalize alt y koordinatı' },
              xmax: { type: 'integer', description: '0-1000 arası normalize sağ x koordinatı' },
            },
            description:
              'Sorunun (varsa geometri şekli dahil) sayfadaki kırpma çerçevesi (0-1000 normalize koordinat). Şekil ve soru metnini tam kapsasın.',
          },
          questionTextLatex: {
            type: 'string',
            description: 'Sorunun temiz metni (Türkçe, matematik ifadeleri $...$ içinde).',
          },
          solutionStepsLatex: {
            type: 'array',
            items: { type: 'string' },
            description: 'Adım adım, net ve öğretici çözüm adımları (her adımda matematik ifadeleri $...$ içinde).',
          },
          finalAnswer: { type: 'string', description: 'Kesin sonuç / şık' },
          keyTakeaway: {
            type: 'string',
            description: 'Bu sorudan çıkarılacak tek cümlelik altın ders ("Bu kalıbı görünce şunu yap").',
          },
        },
      },
      description: 'Sayfalardaki konuyu en iyi özetleyen 1 ila 3 emsal (temsilci) soru.',
    },
    memoryHooks: {
      type: 'array',
      items: { type: 'string' },
      description: 'Sınavda görüldüğünde konuyu anında tetikleyecek akılda kalıcı ipuçları / kısa yollar (2-5 madde).',
    },
    quickChecks: {
      type: 'array',
      items: {
        type: 'object',
        required: ['question', 'answer'],
        properties: {
          question: { type: 'string', description: 'Tekrar sırasında kendini sınamak için kısa aktif hatırlama sorusu' },
          answer: { type: 'string', description: 'Kısa ve net cevap' },
        },
      },
      description: '2-4 adet aktif hatırlama (flashcard) sorusu.',
    },
  },
};

function buildSystemInstruction(req: DistillRequest): string {
  const isMathHeavy =
    req.examTrack === 'ÖABT' ||
    req.subject.toLowerCase().includes('geometri') ||
    req.subject.toLowerCase().includes('matematik') ||
    req.subject.toLowerCase().includes('analiz') ||
    req.subject.toLowerCase().includes('cebir') ||
    req.subject.toLowerCase().includes('diferansiyel') ||
    req.subject.toLowerCase().includes('olasılık');

  return [
    'Sen 4. sınıf Matematik ve Bilgisayar Bilimleri öğrencisi için çalışan uzman bir MEB-AGS ve ÖABT Lise Matematik çalışma asistanısın.',
    'Görevin: Verilen PDF sayfalarını görsel olarak dikkatlice inceleyip, öğrencinin aylar sonra tek bakışta konuyu eksiksiz hatırlamasını sağlayacak yüksek kaliteli bir damıtılmış çalışma notu üretmektir.',
    '',
    'KURALLAR:',
    '1. Sadece verilen sayfalardaki gerçek içeriğe dayan; kaynakta olmayan uydurma bilgi ekleme.',
    '2. Dil: Net, akademik ama akıcı Türkçe.',
    isMathHeavy
      ? '3. Matematiksel ifadelerde temiz LaTeX kullan: satır içi ifadeler için $...$, formül kartlarının `latex` alanında ise $ işareti olmadan saf LaTeX yaz (örn. \\alpha + \\beta = 180^\\circ).'
      : '3. Sözel/Mevzuat/Eğitim/Tarih/Coğrafya konularında `formulas` alanını "Kritik Kurallar / Şemalar / Madde Özetleri" olarak kullan; `latex` alanına kısa kural/anahtar ifade yaz.',
    '4. `exemplarQuestions` için sayfalardaki en öğretici, konunun kalbini temsil eden 1 ila 3 soruyu seç. Her soru için `sourcePage` değerini tam olarak sana bildirilen sayfa numarası olarak ver ve `boundingBox` alanını (0-1000 normalize: ymin, xmin, ymax, xmax) sorunun metni + varsa geometri şekli tam içine alacak şekilde dikkatlice hesapla.',
    '5. Çözüm adımlarını gerçekten doğrula; işlem hatası yapma.',
    '6. Yanıtı yalnızca istenen JSON şemasına uygun döndür.',
  ].join('\n');
}

export async function distillPagesWithGemini(
  apiKey: string,
  model: GeminiModelId,
  req: DistillRequest
): Promise<DistilledContent> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API anahtarı ayarlanmamış. Lütfen Ayarlar sekmesinden API anahtarınızı girin.');
  }
  if (!req.pages.length) {
    throw new Error('Damıtılacak sayfa görseli bulunamadı.');
  }

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mime_type: 'image/png' }
  > = [
    {
      type: 'text',
      text: [
        `Sınav Türü: ${req.examTrack}`,
        `Ders: ${req.subject}`,
        `Konu: ${req.topic}`,
        `Kaynak PDF: ${req.sourcePdfName}`,
        `Seçilen Sayfa Aralığı: ${req.pageRange}`,
        req.focusNote?.trim() ? `Öğrencinin Ek Odak Notu: ${req.focusNote.trim()}` : '',
        '',
        'Aşağıda seçilen sayfaların görselleri sırasıyla verilmiştir. Her görselin üstünde sayfa numarası belirtilmiştir.',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];

  for (const page of req.pages) {
    inputBlocks.push({
      type: 'text',
      text: `--- SAYFA ${page.pageNumber} ---`,
    });
    inputBlocks.push({
      type: 'image',
      data: page.base64Png,
      mime_type: 'image/png',
    });
  }

  const interaction = await ai.interactions.create({
    model,
    system_instruction: buildSystemInstruction(req),
    input: inputBlocks,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: DISTILL_JSON_SCHEMA,
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error('Gemini boş bir yanıt döndürdü. Lütfen tekrar deneyin.');
  }

  let parsed: DistilledContent;
  try {
    parsed = JSON.parse(rawText) as DistilledContent;
  } catch {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    parsed = JSON.parse(cleaned) as DistilledContent;
  }

  return {
    summary: parsed.summary || '',
    keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
    formulas: Array.isArray(parsed.formulas) ? parsed.formulas : [],
    exemplarQuestions: Array.isArray(parsed.exemplarQuestions) ? parsed.exemplarQuestions : [],
    memoryHooks: Array.isArray(parsed.memoryHooks) ? parsed.memoryHooks : [],
    quickChecks: Array.isArray(parsed.quickChecks) ? parsed.quickChecks : [],
  };
}

export async function testGeminiConnection(
  apiKey: string,
  model: GeminiModelId
): Promise<{ ok: boolean; message: string }> {
  if (!apiKey || !apiKey.trim()) {
    return { ok: false, message: 'API anahtarı boş olamaz.' };
  }
  try {
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const interaction = await ai.interactions.create({
      model,
      input: 'Sadece "BAĞLANTI_OK" yaz.',
    });
    const out = (interaction.output_text || '').trim();
    return { ok: true, message: `Bağlantı başarılı (${model}): ${out || 'OK'}` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Bağlantı hatası: ${msg}` };
  }
}
