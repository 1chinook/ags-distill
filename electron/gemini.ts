import { GoogleGenAI } from '@google/genai';
import type {
  DistilledContent,
  DistillRequest,
  DistillResponse,
  GeminiModelId,
  TokenUsage,
} from '../shared/types';

/**
 * Electron's Node 20 undici throws `TypeError: unusable` when @google/genai's
 * internal retry/timeout clones a Request with a ReadableStream body.
 * Materializing the Request body into a fresh Uint8Array avoids the undici bug completely.
 */
const safeFetch: typeof fetch = async (input, init) => {
  if (input instanceof Request) {
    const method = (init?.method ?? input.method ?? 'GET').toUpperCase();
    const headers = new Headers(input.headers);
    if (init?.headers) {
      new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    }
    let body: BodyInit | undefined = init?.body ?? undefined;
    if (body === undefined && method !== 'GET' && method !== 'HEAD') {
      const ab = await input.arrayBuffer();
      if (ab.byteLength > 0) {
        body = new Uint8Array(ab);
      }
    }
    return globalThis.fetch(input.url, {
      method,
      headers,
      body,
      signal: init?.signal ?? input.signal,
    });
  }
  return globalThis.fetch(input, init);
};

function createGenAIClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      fetch: safeFetch,
      timeout: 120_000,
    },
  });
}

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
        'Konunun özünü ve sınavda neyi ölçtüğünü 2-3 cümlede özetleyen yoğun büyük resim (Türkçe, inline matematikte $...$ kullan). Dolgu cümle yazma.',
    },
    keyConcepts: {
      type: 'array',
      maxItems: 5,
      items: { type: 'string' },
      description:
        'YALNIZCA sınavda fark yaratan, unutulması muhtemel kritik tanım/teorem/istisna noktaları (en fazla 5 madde). Sıradan, bariz veya tekrarlayan açıklamaları ATLA.',
    },
    formulas: {
      type: 'array',
      maxItems: 5,
      items: {
        type: 'object',
        required: ['name', 'latex', 'whenToUse', 'commonPitfall'],
        properties: {
          name: { type: 'string', description: 'Kilit formül veya kuralın kısa adı' },
          latex: {
            type: 'string',
            description:
              'Saf LaTeX ifadesi ($ veya $$ koymadan). Sözel/mevzuat derslerinde tek satırlık kilit kural özeti.',
          },
          whenToUse: { type: 'string', description: 'Hangi sınav soru tipinde / durumda kullanılır?' },
          commonPitfall: { type: 'string', description: 'En sık yapılan sınav tuzağı veya istisna' },
        },
      },
      description: 'YALNIZCA ezberlenmesi gereken veya hız kazandıran kilit formüller/kurallar (en fazla 5 adet). Bariz/türev ara adımları ALMA.',
    },
    exemplarQuestions: {
      type: 'array',
      maxItems: 3,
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
          title: { type: 'string', description: 'Emsal sorunun öğrettiği özgün kalıbı özetleyen kısa başlık' },
          sourcePage: {
            type: 'integer',
            description: 'Sorunun bulunduğu gerçek PDF sayfa numarası (verilen sayfalardan biri olmalı)',
          },
          boundingBox: {
            type: 'object',
            required: ['ymin', 'xmin', 'ymax', 'xmax'],
            properties: {
              ymin: { type: 'integer', description: '0-1000 arası normalize üst y koordinatı (sadece bu tek sorunun üst sınırı)' },
              xmin: { type: 'integer', description: '0-1000 arası normalize sol x koordinatı (sadece bu tek sorunun sol sınırı)' },
              ymax: { type: 'integer', description: '0-1000 arası normalize alt y koordinatı (sadece bu tek sorunun alt sınırı)' },
              xmax: { type: 'integer', description: '0-1000 arası normalize sağ x koordinatı (sadece bu tek sorunun sağ sınırı)' },
            },
            description:
              'Yalnızca seçilen TEK emsal sorunun metnini ve varsa şeklini sıkıca saran kırpma çerçevesi (0-1000). Asla tüm sayfayı veya diğer soruları kapsama.',
          },
          questionTextLatex: {
            type: 'string',
            description: 'Sorunun temiz metni (Türkçe, matematik ifadeleri $...$ içinde).',
          },
          solutionStepsLatex: {
            type: 'array',
            items: { type: 'string' },
            description: 'Kısa, net ve öğretici çözüm adımları (her adımda matematik ifadeleri $...$ içinde).',
          },
          finalAnswer: { type: 'string', description: 'Kesin sonuç / şık' },
          keyTakeaway: {
            type: 'string',
            description: 'Bu sorudan çıkarılacak tek cümlelik altın ders ("Bu kalıbı görünce şunu yap").',
          },
        },
      },
      description: 'Tüm sayfalardaki onlarca soru/örnek arasından YALNIZCA farklı kalıpları temsil eden en seçkin 1-3 emsal soru.',
    },
    memoryHooks: {
      type: 'array',
      maxItems: 3,
      items: { type: 'string' },
      description: 'Sınavda soruyu görür görmez refleks oluşturacak en kritik 2-3 kısa yol / tuzak uyarısı.',
    },
    quickChecks: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        required: ['question', 'answer'],
        properties: {
          question: { type: 'string', description: 'En kritik noktayı yoklayan kısa aktif hatırlama sorusu' },
          answer: { type: 'string', description: 'Tek cümlelik net cevap' },
        },
      },
      description: 'En kritik 2-3 aktif hatırlama (flashcard) sorusu.',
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
    'Sen 4. sınıf Matematik ve Bilgisayar Bilimleri öğrencisi için çalışan, acımasız derecede seçici bir MEB-AGS ve ÖABT Lise Matematik DAMITMA (80/20 Pareto) asistanısın.',
    'Görevin: Verilen PDF sayfalarını baştan sona özetlemek veya her şeyi kopyalamak DEĞİLDİR! Görevin, sayfaların %80\'lik gürültüsünü (giriş metinleri, bariz tanımlar, kolay alıştırmalar, birbirinin tekrarı sorular) ELEYİP, yalnızca sınavda puan getiren en kritik %20\'lik özü çıkarmaktır.',
    '',
    'SEÇİCİLİK VE ELEME KURALLARI (ÇOK ÖNEMLİ):',
    '1. HER ŞEYİ ALMA: Basit alıştırmaları, tekrar eden örnekleri, bariz ön bilgileri, uzun metin açıklamalarını ve dolgu cümlelerini KESİNLİKLE ATLA.',
    '2. Sadece verilen sayfalardaki gerçek içeriğe dayan; kaynakta olmayan uydurma bilgi ekleme.',
    '3. Dil: Yoğun, net, gereksiz kelimesiz Türkçe.',
    isMathHeavy
      ? '4. `formulas` (en fazla 5 adet): Sadece ezberlenmesi şart olan veya sınavda hız kazandıran kilit formül/teoremleri al. Temel/bariz ara eşitlikleri alma. Satır içi ifadelerde $...$, `latex` alanında $ işareti olmadan saf LaTeX yaz.'
      : '4. `formulas` (en fazla 5 adet): Sözel/Mevzuat/Eğitim/Tarih/Coğrafya konularında yalnızca sınavda en çok karıştırılan kilit kural/istisna/madde özetlerini al.',
    '5. `exemplarQuestions` (en fazla 3 adet): Sayfalarda 10-20 soru olsa bile HEPSİNİ ALMA! Yalnızca farklı bir çözüm stratejisi öğreten, zor/ayırt edici veya konunun kalbini tek başına temsil eden en seçkin 1 ila 3 emsal soruyu seç. Aynı kalıptan iki soru seçme.',
    '6. `boundingBox`: Seçtiğin her emsal soru için `sourcePage` numarasını doğru ver ve `boundingBox` (0-1000 normalize: ymin, xmin, ymax, xmax) çerçevesini YALNIZCA o tek sorunun metnini ve şeklini sıkıca saracak şekilde hesapla — asla tüm sayfayı veya komşu soruları içine alma.',
    '7. Çözüm adımlarını doğrula; işlem hatası yapma. Yanıtı yalnızca JSON şemasına uygun döndür.',
  ].join('\n');
}

export async function distillPagesWithGemini(
  apiKey: string,
  model: GeminiModelId,
  req: DistillRequest
): Promise<DistillResponse> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API anahtarı ayarlanmamış. Lütfen Ayarlar sekmesinden API anahtarınızı girin.');
  }
  if (!req.pages.length) {
    throw new Error('Damıtılacak sayfa görseli bulunamadı.');
  }

  const ai = createGenAIClient(apiKey);
  const isDetailed = req.qualityMode === 'detailed';
  const imageResolution = isDetailed ? 'medium' : 'low';
  const thinkingLevel = isDetailed ? 'medium' : 'low';

  const contentParts: Array<
    | { type: 'text'; text: string }
    | {
        type: 'image';
        data: string;
        mime_type: 'image/jpeg' | 'image/png';
        resolution?: 'low' | 'medium' | 'high';
      }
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
        'Aşağıda seçilen sayfaların görselleri sırasıyla verilmiştir. Her şeyi değil, YALNIZCA en kritik noktaları, kilit formülleri ve farklı kalıpları temsil eden en seçkin 1-3 emsal soruyu damıt.',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];

  for (const page of req.pages) {
    contentParts.push({
      type: 'text',
      text: `--- SAYFA ${page.pageNumber} ---`,
    });
    contentParts.push({
      type: 'image',
      data: page.base64Data,
      mime_type: page.mimeType,
      resolution: imageResolution,
    });
  }

  const requestBody = {
    model,
    store: false,
    system_instruction: buildSystemInstruction(req),
    generation_config: {
      thinking_level: thinkingLevel,
    },
    input: [
      {
        type: 'user_input' as const,
        content: contentParts,
      },
    ],
    response_format: {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: DISTILL_JSON_SCHEMA,
    },
  };

  let interaction;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      interaction = await ai.interactions.create(requestBody);
      break;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('unusable') ||
        msg.includes('ECONNRESET') ||
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('timeout');
      if (attempt < 2 && isTransient) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }
  if (!interaction) {
    throw lastErr instanceof Error ? lastErr : new Error('Gemini isteği başarısız oldu.');
  }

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

  const u = interaction.usage;
  const inputTokens = u?.total_input_tokens ?? 0;
  const outputTokens = u?.total_output_tokens ?? 0;
  const thoughtTokens = u?.total_thought_tokens ?? 0;
  const totalTokens = u?.total_tokens ?? inputTokens + outputTokens + thoughtTokens;

  const usage: TokenUsage = {
    inputTokens,
    outputTokens,
    thoughtTokens,
    totalTokens,
    model,
  };

  return {
    content: {
      summary: parsed.summary || '',
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts.slice(0, 5) : [],
      formulas: Array.isArray(parsed.formulas) ? parsed.formulas.slice(0, 5) : [],
      exemplarQuestions: Array.isArray(parsed.exemplarQuestions) ? parsed.exemplarQuestions.slice(0, 3) : [],
      memoryHooks: Array.isArray(parsed.memoryHooks) ? parsed.memoryHooks.slice(0, 3) : [],
      quickChecks: Array.isArray(parsed.quickChecks) ? parsed.quickChecks.slice(0, 3) : [],
    },
    usage,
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
    const ai = createGenAIClient(apiKey);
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
