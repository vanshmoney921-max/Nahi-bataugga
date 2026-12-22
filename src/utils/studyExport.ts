import type { Bookmark, Flashcard, FolioDocument } from '../types/folio';
import { getAllPagesForDoc, listFlashcards } from '../db/storage';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Compile every Bookmark, Sticky Note, Typed Text item, and Scratchpad into a clean
 * downloadable Markdown study sheet (.md).
 */
export async function exportStudySummaryMarkdown(
  doc: FolioDocument,
  bookmarks: Bookmark[]
): Promise<number> {
  const pages = (await getAllPagesForDoc(doc.id)).sort((a, b) => a.pageNumber - b.pageNumber);
  const lines: string[] = [];
  lines.push(`# ${doc.title}`);
  lines.push(`*Exported from Bookit on ${new Date().toLocaleDateString()} · ${doc.pageCount} pages*`);
  lines.push('');

  let count = 0;

  if (doc.scratchpadText && doc.scratchpadText.trim()) {
    lines.push('## Scratchpad Notes');
    lines.push(doc.scratchpadText.trim());
    lines.push('');
    count++;
  }

  if (bookmarks.length > 0) {
    lines.push('## Bookmarks');
    for (const bm of [...bookmarks].sort((a, b) => a.pageNumber - b.pageNumber)) {
      lines.push(`- **Page ${bm.pageNumber}** — ${bm.label || 'Bookmarked page'}${bm.note ? `: ${bm.note}` : ''}`);
      count++;
    }
    lines.push('');
  }

  const annotated = pages.filter(
    (p) => (p.stickyNotes?.length || 0) > 0 || (p.texts?.length || 0) > 0 || (p.stamps?.length || 0) > 0
  );
  if (annotated.length > 0) {
    lines.push('## Page Notes & Highlights');
    for (const p of annotated) {
      lines.push(`### Page ${p.pageNumber}`);
      for (const st of p.stamps || []) {
        lines.push(`- ${st.emoji} **${st.label}**`);
        count++;
      }
      for (const sn of p.stickyNotes || []) {
        if (sn.text.trim()) {
          lines.push(`> **[Sticky · ${sn.color}]** ${sn.text.trim().replace(/\n/g, '\n> ')}`);
          lines.push('');
          count++;
        }
      }
      for (const t of p.texts || []) {
        if (t.text.trim()) {
          lines.push(`- ${t.text.trim()}`);
          count++;
        }
      }
      lines.push('');
    }
  }

  if (count === 0) {
    lines.push('*No bookmarks, sticky notes, typed text, or scratchpad notes found in this document yet.*');
  }

  downloadFile(
    `${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'bookit'}_study_sheet.md`,
    lines.join('\n'),
    'text/markdown;charset=utf-8'
  );
  return count;
}

/**
 * Download a print-ready HTML study guide combining bookmarks, notes, stamps, scratchpad, and flashcards.
 */
export async function exportStudySummaryHtml(
  doc: FolioDocument,
  bookmarks: Bookmark[]
): Promise<number> {
  const [pagesRaw, cards] = await Promise.all([
    getAllPagesForDoc(doc.id),
    listFlashcards(doc.id),
  ]);
  const pages = pagesRaw.sort((a, b) => a.pageNumber - b.pageNumber);
  let count = 0;

  const sections: string[] = [];
  if (doc.scratchpadText?.trim()) {
    count++;
    sections.push(`<section><h2>Scratchpad</h2><p class="scratch">${escapeHtml(doc.scratchpadText.trim()).replace(/\n/g, '<br>')}</p></section>`);
  }

  if (bookmarks.length > 0) {
    const items = [...bookmarks]
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .map((bm) => {
        count++;
        return `<li><strong>Page ${bm.pageNumber}</strong> — ${escapeHtml(bm.label || 'Bookmarked page')}${bm.note ? `<div class="note">${escapeHtml(bm.note)}</div>` : ''}</li>`;
      })
      .join('');
    sections.push(`<section><h2>Bookmarks</h2><ul class="clean">${items}</ul></section>`);
  }

  const annotated = pages.filter(
    (p) => (p.stickyNotes?.length || 0) > 0 || (p.texts?.length || 0) > 0 || (p.stamps?.length || 0) > 0
  );
  if (annotated.length > 0) {
    const blocks = annotated
      .map((p) => {
        const inner: string[] = [];
        for (const st of p.stamps || []) {
          count++;
          inner.push(`<div class="stamp">${escapeHtml(st.emoji)} ${escapeHtml(st.label)}</div>`);
        }
        for (const sn of p.stickyNotes || []) {
          if (sn.text.trim()) {
            count++;
            inner.push(`<div class="sticky sticky-${escapeHtml(sn.color)}">${escapeHtml(sn.text.trim()).replace(/\n/g, '<br>')}</div>`);
          }
        }
        for (const t of p.texts || []) {
          if (t.text.trim()) {
            count++;
            inner.push(`<p class="text-item">${escapeHtml(t.text.trim()).replace(/\n/g, '<br>')}</p>`);
          }
        }
        return `<div class="page-block"><h3>Page ${p.pageNumber}</h3>${inner.join('')}</div>`;
      })
      .join('');
    sections.push(`<section><h2>Page Notes &amp; Highlights</h2>${blocks}</section>`);
  }

  if (cards.length > 0) {
    const rows = cards
      .map((c) => {
        count++;
        return `<tr><td>${escapeHtml(c.front)}</td><td>${escapeHtml(c.back)}</td><td class="num">p.${c.pageNumber}</td></tr>`;
      })
      .join('');
    sections.push(`<section><h2>Flashcards (${cards.length})</h2><table><thead><tr><th>Question</th><th>Answer</th><th class="num">Page</th></tr></thead><tbody>${rows}</tbody></table></section>`);
  }

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(doc.title)} — Bookit Study Guide</title>
<style>
  body { font-family: Georgia, 'Times New Roman', serif; color: #0f172a; max-width: 780px; margin: 40px auto; padding: 0 24px; line-height: 1.6; background: #fff; }
  header { border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 28px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
  h1 { margin: 0; font-size: 28px; letter-spacing: -0.02em; }
  .meta { font-family: system-ui, -apple-system, sans-serif; font-size: 12px; color: #64748b; margin-top: 6px; }
  h2 { font-family: system-ui, -apple-system, sans-serif; font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: #334155; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 32px; }
  h3 { font-family: system-ui, -apple-system, sans-serif; font-size: 13px; color: #1d4ed8; margin: 16px 0 8px; }
  .clean { list-style: none; padding: 0; margin: 0; }
  .clean li { padding: 8px 0; border-bottom: 1px solid #f1f5f9; }
  .note { color: #475569; font-size: 14px; margin-top: 3px; }
  .sticky { padding: 10px 14px; border-radius: 6px; margin: 8px 0; font-family: system-ui, -apple-system, sans-serif; font-size: 13px; }
  .sticky-yellow { background: #fef9c3; }
  .sticky-mint { background: #dcfce7; }
  .sticky-sky { background: #e0f2fe; }
  .sticky-rose { background: #ffe4e6; }
  .stamp { font-family: system-ui, -apple-system, sans-serif; font-size: 12px; font-weight: 600; color: #334155; margin: 4px 0; }
  .scratch { background: #f8fafc; padding: 14px; border-radius: 6px; border: 1px solid #e2e8f0; font-family: system-ui, -apple-system, sans-serif; font-size: 14px; }
  .text-item { margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; font-family: system-ui, -apple-system, sans-serif; font-size: 13px; margin-top: 8px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  th { color: #64748b; font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .print-btn { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #fff; border: 0; padding: 8px 14px; border-radius: 6px; font-size: 12px; cursor: pointer; }
  @media print { .print-btn { display: none; } body { margin: 16px auto; } }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(doc.title)}</h1>
      <div class="meta">Bookit Study Guide · ${doc.pageCount} pages · Exported ${new Date().toLocaleDateString()}</div>
    </div>
    <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
  </header>
  ${sections.length ? sections.join('') : '<p>No annotations, bookmarks, or flashcards found in this document yet.</p>'}
</body>
</html>`;

  downloadFile(
    `${doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'bookit'}_study_guide.html`,
    html,
    'text/html;charset=utf-8'
  );
  return count;
}

/**
 * Export flashcards as UTF-8 CSV compatible with Anki, Quizlet, and spreadsheets.
 */
export function exportFlashcardsCsv(cards: Flashcard[], docTitleMap?: Map<string, string>): number {
  const esc = (v: string) => `"${v.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
  const lines = ['Front,Back,Source,Page,IntervalDays'];
  for (const c of cards) {
    const src = docTitleMap?.get(c.docId) || 'Bookit Notebook';
    lines.push([esc(c.front), esc(c.back), esc(src), String(c.pageNumber), String(c.intervalDays)].join(','));
  }
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadFile(`bookit_flashcards_${dateStr}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
  return cards.length;
}
