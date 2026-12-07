import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BoundingBox, PageImagePayload } from '../../shared/types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfDocHandle = pdfjsLib.PDFDocumentProxy;

export interface RenderedPage extends PageImagePayload {
  dataUrl: string;
}

class ElectronRangeTransport extends pdfjsLib.PDFDataRangeTransport {
  private fullPath: string;

  constructor(fullPath: string, length: number) {
    super(length, null);
    this.fullPath = fullPath;
  }

  override requestDataRange(begin: number, end: number): void {
    const length = Math.max(1, end - begin);
    window.agsApi
      .readPdfRange(this.fullPath, begin, length)
      .then((chunk) => {
        this.onDataRange(begin, chunk);
      })
      .catch((err) => {
        console.error('PDF range read failed:', err);
      });
  }
}

export async function openPdfDocument(fullPath: string): Promise<PdfDocHandle> {
  const size = await window.agsApi.getPdfSize(fullPath);
  const rangeTransport = new ElectronRangeTransport(fullPath, size);
  const loadingTask = pdfjsLib.getDocument({
    range: rangeTransport,
    rangeChunkSize: 65536 * 4, // 256 KB chunks
    disableAutoFetch: true,
    disableStream: true,
  });
  return loadingTask.promise;
}

export function parsePageRange(input: string, maxPages: number): number[] {
  const pages = new Set<number>();
  const parts = input
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      const start = Number.parseInt(startStr, 10);
      const end = Number.parseInt(endStr, 10);
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        const lo = Math.max(1, Math.min(start, end));
        const hi = Math.min(maxPages, Math.max(start, end));
        for (let p = lo; p <= hi; p++) {
          pages.add(p);
        }
      }
    } else {
      const num = Number.parseInt(part, 10);
      if (!Number.isNaN(num) && num >= 1 && num <= maxPages) {
        pages.add(num);
      }
    }
  }

  return Array.from(pages).sort((a, b) => a - b);
}

/**
 * Renders requested pages to compact JPEG (~180-250 KB/page instead of 4 MB PNG)
 * so Gemini upload & analysis is 15-20x faster while keeping math/figures sharp.
 */
export async function renderPdfPagesCompact(
  pdf: PdfDocHandle,
  pageNumbers: number[],
  maxWidth = 1280,
  jpegQuality = 0.8
): Promise<RenderedPage[]> {
  const rendered: RenderedPage[] = [];

  for (const pageNum of pageNumbers) {
    if (pageNum < 1 || pageNum > pdf.numPages) continue;
    const page = await pdf.getPage(pageNum);
    const canvas = document.createElement('canvas');
    try {
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(1.6, maxWidth / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale });

      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
      const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');

      rendered.push({
        pageNumber: pageNum,
        dataUrl,
        base64Data,
        mimeType: 'image/jpeg',
        width: canvas.width,
        height: canvas.height,
      });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
  }

  return rendered;
}

/**
 * Renders ONLY the exemplar question's page at high DPI and crops the exact bounding box to PNG.
 */
export async function renderAndCropPageRegion(
  pdf: PdfDocHandle,
  pageNumber: number,
  box: BoundingBox,
  paddingPercent = 12
): Promise<string | undefined> {
  const ymin = Math.max(0, Math.min(1000, box.ymin - paddingPercent));
  const xmin = Math.max(0, Math.min(1000, box.xmin - paddingPercent));
  const ymax = Math.max(0, Math.min(1000, box.ymax + paddingPercent));
  const xmax = Math.max(0, Math.min(1000, box.xmax + paddingPercent));

  if (ymax <= ymin + 15 || xmax <= xmin + 15) {
    return undefined;
  }
  if (pageNumber < 1 || pageNumber > pdf.numPages) {
    return undefined;
  }

  const page = await pdf.getPage(pageNumber);
  const fullCanvas = document.createElement('canvas');
  const cropCanvas = document.createElement('canvas');
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2.2, 1800 / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });

    fullCanvas.width = Math.ceil(viewport.width);
    fullCanvas.height = Math.ceil(viewport.height);
    const fullCtx = fullCanvas.getContext('2d');
    if (!fullCtx) return undefined;

    fullCtx.fillStyle = '#ffffff';
    fullCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
    await page.render({ canvasContext: fullCtx, viewport }).promise;

    const sx = Math.floor((xmin / 1000) * fullCanvas.width);
    const sy = Math.floor((ymin / 1000) * fullCanvas.height);
    const sw = Math.max(1, Math.ceil(((xmax - xmin) / 1000) * fullCanvas.width));
    const sh = Math.max(1, Math.ceil(((ymax - ymin) / 1000) * fullCanvas.height));

    cropCanvas.width = sw;
    cropCanvas.height = sh;
    const cropCtx = cropCanvas.getContext('2d');
    if (!cropCtx) return undefined;

    cropCtx.fillStyle = '#ffffff';
    cropCtx.fillRect(0, 0, sw, sh);
    cropCtx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    return cropCanvas.toDataURL('image/png');
  } finally {
    fullCanvas.width = 0;
    fullCanvas.height = 0;
    cropCanvas.width = 0;
    cropCanvas.height = 0;
    page.cleanup();
  }
}
