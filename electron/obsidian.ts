import fs from 'fs';
import path from 'path';
import type { SavedNote } from '../shared/types';

export function slugifyTr(input: string): string {
  const map: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  return input
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'not';
}

function sanitizeFolderName(name: string): string {
  return name.replace(/[<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Genel';
}

function formatDateTr(iso: string): string {
  return iso.slice(0, 10);
}

export function buildObsidianMarkdown(note: SavedNote): string {
  const { content } = note;
  const tagExam = slugifyTr(note.examTrack);
  const tagSubject = slugifyTr(note.subject);

  const lines: string[] = [
    '---',
    `id: "${note.id}"`,
    `sinav: "${note.examTrack}"`,
    `ders: "${note.subject}"`,
    `konu: "${note.topic}"`,
    `kaynak: "${note.sourcePdfName}"`,
    `sayfalar: "${note.pageRange}"`,
    `tarih: ${formatDateTr(note.createdAt)}`,
    `sonraki_tekrar: ${formatDateTr(note.nextReviewAt)}`,
    'tags:',
    `  - ags-distill`,
    `  - ${tagExam}`,
    `  - ${tagSubject}`,
    '---',
    '',
    `# ${note.topic}`,
    '',
    `> **Sınav:** ${note.examTrack} · **Ders:** ${note.subject} · **Kaynak:** \`${note.sourcePdfName}\` (s. ${note.pageRange})`,
    '',
    '## Büyük Resim Özeti',
    '',
    content.summary,
    '',
  ];

  if (content.keyConcepts.length > 0) {
    lines.push('## Kritik Kavramlar & Kurallar', '');
    for (const concept of content.keyConcepts) {
      lines.push(`- ${concept}`);
    }
    lines.push('');
  }

  if (content.formulas.length > 0) {
    lines.push('## Önemli Formüller & Kurallar', '');
    for (const f of content.formulas) {
      lines.push(`### ${f.name}`, '');
      if (f.latex.trim()) {
        lines.push('$$', f.latex.trim(), '$$', '');
      }
      lines.push(`- **Ne zaman kullanılır:** ${f.whenToUse}`);
      lines.push(`- **Dikkat / Tuzak:** ${f.commonPitfall}`, '');
    }
  }

  if (content.exemplarQuestions.length > 0) {
    lines.push('## Emsal Sorular', '');
    content.exemplarQuestions.forEach((q, idx) => {
      lines.push(`### Emsal ${idx + 1}: ${q.title} *(s. ${q.sourcePage})*`, '');
      if (q.assetFileName) {
        lines.push(`![[${q.assetFileName}]]`, '');
      }
      lines.push(q.questionTextLatex, '');
      lines.push('> [!tip]- Çözümü Göster');
      q.solutionStepsLatex.forEach((step, sIdx) => {
        lines.push(`> ${sIdx + 1}. ${step}`);
      });
      lines.push(`> `);
      lines.push(`> **Sonuç:** ${q.finalAnswer}`);
      lines.push('');
      lines.push(`> **Altın Çıkarım:** ${q.keyTakeaway}`, '');
    });
  }

  if (content.memoryHooks.length > 0) {
    lines.push('## Sınavda Aklına Gelsin', '');
    for (const hook of content.memoryHooks) {
      lines.push(`- ${hook}`);
    }
    lines.push('');
  }

  if (content.quickChecks.length > 0) {
    lines.push('## Hızlı Tekrar Kontrolü', '');
    content.quickChecks.forEach((qc, idx) => {
      lines.push(`> [!question]- ${idx + 1}. ${qc.question}`);
      lines.push(`> ${qc.answer}`, '');
    });
  }

  return lines.join('\n');
}

export function exportNoteToObsidian(vaultDir: string, note: SavedNote): SavedNote {
  const notesRoot = path.join(vaultDir, 'Notlar');
  const assetsDir = path.join(notesRoot, '_assets');
  const targetDir = path.join(
    notesRoot,
    sanitizeFolderName(note.examTrack),
    sanitizeFolderName(note.subject)
  );

  fs.mkdirSync(assetsDir, { recursive: true });
  fs.mkdirSync(targetDir, { recursive: true });

  // Save cropped PNG assets if present
  const updatedExemplars = note.content.exemplarQuestions.map((q, idx) => {
    if (q.croppedImageDataUrl && q.croppedImageDataUrl.startsWith('data:image/')) {
      const base64Data = q.croppedImageDataUrl.replace(/^data:image\/\w+;base64,/, '');
      const assetFileName = `${note.id}-emsal-${idx + 1}.png`;
      const assetFullPath = path.join(assetsDir, assetFileName);
      fs.writeFileSync(assetFullPath, Buffer.from(base64Data, 'base64'));
      return {
        ...q,
        assetFileName,
        croppedImageDataUrl: undefined, // avoid bloating JSON index; read from disk via IPC
      };
    }
    return q;
  });

  const datePrefix = formatDateTr(note.createdAt);
  const fileName = `${datePrefix}_${slugifyTr(note.topic)}.md`;
  const fullMdPath = path.join(targetDir, fileName);

  const finalizedNote: SavedNote = {
    ...note,
    obsidianFilePath: fullMdPath,
    content: {
      ...note.content,
      exemplarQuestions: updatedExemplars,
    },
  };

  const md = buildObsidianMarkdown(finalizedNote);
  fs.writeFileSync(fullMdPath, md, 'utf-8');

  return finalizedNote;
}
