import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BoundingBox, PageImagePayload } from '../../shared/types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface RenderedPage extends PageImagePayload {
  dataUrl: string;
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

export async function getPdfPageCount(pdfBytes: Uint8Array): Promise<number> {
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdf = await loadingTask.promise;
  const count = pdf.numPages;
  await pdf.destroy();
  return count;
}

export async function renderPdfPages(
  pdfBytes: Uint8Array,
  pageNumbers: number[],
  scale = 2.0
): Promise<RenderedPage[]> {
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdf = await loadingTask.promise;
  const rendered: RenderedPage[] = [];

  try {
    for (const pageNum of pageNumbers) {
      if (pageNum < 1 || pageNum > pdf.numPages) continue;
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;
      const dataUrl = canvas.toDataURL('image/png');
      const base64Png = dataUrl.replace(/^data:image\/png;base64,/, '');

      rendered.push({
        pageNumber: pageNum,
        dataUrl,
        base64Png,
        width: canvas.width,
        height: canvas.height,
      });
    }
  } finally {
    await pdf.destroy();
  }

  return rendered;
}

export async function cropBoundingBoxFromPage(
  pageDataUrl: string,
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

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const sx = Math.floor((xmin / 1000) * img.width);
      const sy = Math.floor((ymin / 1000) * img.height);
      const sw = Math.max(1, Math.ceil(((xmax - xmin) / 1000) * img.width));
      const sh = Math.max(1, Math.ceil(((ymax - ymin) / 1000) * img.height));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(undefined);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sw, sh);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(undefined);
    img.src = pageDataUrl;
  });
}
