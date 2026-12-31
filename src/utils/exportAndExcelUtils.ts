import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { AdminReportChapter, SectionFieldDefinition } from '../types';

export interface ParsedExcelResult {
  headers: string[];
  columns: SectionFieldDefinition[];
  rows: Record<string, string>[];
}

export interface ParsedDocumentResult extends ParsedExcelResult {
  narrativeText?: string;
  sourceKind: 'excel' | 'word';
}

function slugifyHeader(header: string, index: number): string {
  const ascii = header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return ascii ? `col_${ascii}_${index}` : `col_${index}`;
}

function inferFieldType(label: string, sampleValues: string[]): 'text' | 'number' | 'date' {
  const lower = label.toLowerCase();
  if (lower.includes('date') || label.includes('දිනය') || label.includes('திகதி')) {
    return 'date';
  }
  if (
    lower.includes('amount') ||
    lower.includes('value') ||
    lower.includes('count') ||
    lower.includes('මුදල') ||
    lower.includes('අගය') ||
    lower.includes('ප්‍රමාණය')
  ) {
    return 'number';
  }
  const nonEmpty = sampleValues.filter((v) => v.trim() !== '').slice(0, 10);
  if (nonEmpty.length >= 2 && nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v.trim()))) {
    return 'date';
  }
  if (
    nonEmpty.length >= 2 &&
    nonEmpty.every((v) => !Number.isNaN(Number(v.replace(/[,Rs.LKR\s]/gi, ''))) && /\d/.test(v))
  ) {
    return 'number';
  }
  return 'text';
}

export interface ParsedExcelSheet extends ParsedExcelResult {
  sheetName: string;
}

export interface ParsedExcelWorkbook {
  fileName: string;
  sheets: ParsedExcelSheet[];
}

function parseSingleWorksheet(sheet: XLSX.WorkSheet, sheetName: string): ParsedExcelSheet | null {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  if (!matrix || matrix.length === 0) return null;

  let headerRowIdx = 0;
  let foundHeader = false;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const row = matrix[i] || [];
    const nonEmptyCount = row.filter((cell) => String(cell ?? '').trim() !== '').length;
    if (nonEmptyCount >= 2) {
      headerRowIdx = i;
      foundHeader = true;
      break;
    }
  }
  if (!foundHeader) {
    const firstNonEmpty = matrix.findIndex(
      (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '')
    );
    if (firstNonEmpty === -1) return null;
    headerRowIdx = firstNonEmpty;
  }

  const rawHeaders = (matrix[headerRowIdx] || []).map((cell, idx) => {
    const txt = String(cell ?? '').trim();
    return txt || `Column ${idx + 1}`;
  });
  if (rawHeaders.length === 0) return null;

  const dataMatrix = matrix.slice(headerRowIdx + 1).filter((r) =>
    Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
  );

  const columns: SectionFieldDefinition[] = rawHeaders.map((label, idx) => {
    const sample = dataMatrix.slice(0, 15).map((r) => String((r && r[idx]) ?? '').trim());
    return {
      key: slugifyHeader(label, idx),
      label,
      fieldType: inferFieldType(label, sample),
      isCustom: false,
    };
  });

  const rows: Record<string, string>[] = dataMatrix.map((rowArr) => {
    const obj: Record<string, string> = {};
    columns.forEach((col, idx) => {
      const val = rowArr && rowArr[idx] !== undefined ? String(rowArr[idx] ?? '').trim() : '';
      obj[col.label] = val;
    });
    return obj;
  });

  return {
    sheetName,
    headers: rawHeaders,
    columns,
    rows,
  };
}

export async function parseUploadedExcelWorkbook(file: File): Promise<ParsedExcelWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Excel file contains no sheets.');
  }
  const sheets: ParsedExcelSheet[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const parsed = parseSingleWorksheet(sheet, name);
    if (parsed && parsed.headers.length > 0) {
      sheets.push(parsed);
    }
  }
  if (sheets.length === 0) {
    throw new Error('All sheets in the uploaded Excel workbook are empty.');
  }
  return {
    fileName: file.name,
    sheets,
  };
}

export async function parseUploadedExcelFile(file: File): Promise<ParsedExcelResult> {
  const wb = await parseUploadedExcelWorkbook(file);
  const first = wb.sheets[0];
  return {
    headers: first.headers,
    columns: first.columns,
    rows: first.rows,
  };
}

export function exportRowsToExcelXlsx(params: {
  filename: string;
  sheetName: string;
  headers: string[];
  rows: (string | number)[][];
}) {
  const { filename, sheetName, headers, rows } = params;
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  worksheet['!cols'] = headers.map((h) => ({ wch: Math.min(Math.max(h.length + 6, 16), 42) }));
  const workbook = XLSX.utils.book_new();
  const safeSheetName = sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 30) || 'Records';
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName);
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

function escapeHtml(value: string | number): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportRowsToWordDoc(params: {
  filename: string;
  officeTitle: string;
  sectionTitle: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
}) {
  const { filename, officeTitle, sectionTitle, subtitle, headers, rows } = params;
  const thead = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const tbody = rows
    .map(
      (r) =>
        `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(sectionTitle)}</title>
<style>
  body { font-family: 'Iskoola Pota', 'Noto Sans Sinhala', Arial, sans-serif; color: #06281e; margin: 24px; }
  h1 { font-size: 16pt; margin: 0 0 4px 0; color: #064e3b; }
  h2 { font-size: 13pt; margin: 0 0 6px 0; color: #111827; }
  p { font-size: 10pt; margin: 0 0 12px 0; color: #4b5563; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  th { background-color: #064e3b; color: #ffffff; text-align: left; padding: 6px 8px; border: 1px solid #064e3b; }
  td { padding: 5px 8px; border: 1px solid #cbd5e1; vertical-align: top; }
  tr:nth-child(even) td { background-color: #f8fafc; }
</style>
</head>
<body>
  <h1>${escapeHtml(officeTitle)}</h1>
  <h2>${escapeHtml(sectionTitle)}</h2>
  <p>${escapeHtml(subtitle || '')} &nbsp;|&nbsp; Total Records: ${rows.length} &nbsp;|&nbsp; Date: ${new Date().toISOString().slice(0, 10)}</p>
  <table>
    <thead><tr>${thead}</tr></thead>
    <tbody>${tbody}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.doc') ? filename : `${filename}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function extractTableAndNarrativeFromHtml(html: string): ParsedDocumentResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));

  // Extract non-table paragraphs as narrative
  const cloneBody = doc.body.cloneNode(true) as HTMLElement;
  cloneBody.querySelectorAll('table').forEach((tbl) => tbl.remove());
  const narrativeParagraphs = Array.from(cloneBody.querySelectorAll('p, h1, h2, h3, h4, li'))
    .map((el) => (el.textContent || '').trim())
    .filter(Boolean);
  const narrativeText =
    narrativeParagraphs.length > 0
      ? narrativeParagraphs.join('\n\n')
      : (cloneBody.textContent || '').trim();

  if (tables.length > 0) {
    // Pick the table with the most rows/cells
    let bestTable = tables[0];
    let bestScore = 0;
    for (const tbl of tables) {
      const trs = Array.from(tbl.querySelectorAll('tr'));
      const score = trs.reduce((sum, tr) => sum + tr.querySelectorAll('th, td').length, 0);
      if (score > bestScore) {
        bestScore = score;
        bestTable = tbl;
      }
    }

    const rowEls = Array.from(bestTable.querySelectorAll('tr'));
    const matrix: string[][] = rowEls
      .map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) =>
          (cell.textContent || '').replace(/\s+/g, ' ').trim()
        )
      )
      .filter((cells) => cells.some((c) => c !== ''));

    if (matrix.length > 0) {
      const rawHeaders = matrix[0].map((h, i) => h || `Column ${i + 1}`);
      const dataMatrix = matrix.slice(1);
      const columns: SectionFieldDefinition[] = rawHeaders.map((label, idx) => ({
        key: slugifyHeader(label, idx),
        label,
        fieldType: inferFieldType(
          label,
          dataMatrix.slice(0, 15).map((r) => r[idx] || '')
        ),
        isCustom: false,
      }));
      const rows: Record<string, string>[] = dataMatrix.map((arr) => {
        const obj: Record<string, string> = {};
        columns.forEach((col, idx) => {
          obj[col.label] = arr[idx] ?? '';
        });
        return obj;
      });
      return {
        headers: rawHeaders,
        columns,
        rows,
        narrativeText,
        sourceKind: 'word',
      };
    }
  }

  // Fallback when Word document has only narrative paragraphs and no table
  const lines = narrativeText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    throw new Error('Uploaded Word document has no readable tables or text.');
  }
  const fallbackCol: SectionFieldDefinition = {
    key: 'content_paragraph',
    label: 'විස්තරය / ඡේදය (Paragraph / Detail)',
    fieldType: 'text',
    isCustom: false,
  };
  return {
    headers: [fallbackCol.label],
    columns: [fallbackCol],
    rows: lines.map((line) => ({ [fallbackCol.label]: line })),
    narrativeText,
    sourceKind: 'word',
  };
}

export async function parseUploadedExcelOrWordFile(file: File): Promise<ParsedDocumentResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.convertToHtml({ arrayBuffer });
    return extractTableAndNarrativeFromHtml(res.value || '');
  }
  if (lower.endsWith('.doc')) {
    const text = await file.text();
    if (/<html|<table|<p/i.test(text)) {
      return extractTableAndNarrativeFromHtml(text);
    }
    const cleanLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 2);
    if (cleanLines.length === 0) {
      throw new Error('Legacy binary .doc files cannot be parsed directly; please save as .docx.');
    }
    const col: SectionFieldDefinition = {
      key: 'content_line',
      label: 'විස්තරය (Content)',
      fieldType: 'text',
      isCustom: false,
    };
    return {
      headers: [col.label],
      columns: [col],
      rows: cleanLines.map((line) => ({ [col.label]: line })),
      narrativeText: cleanLines.join('\n'),
      sourceKind: 'word',
    };
  }

  const parsedExcel = await parseUploadedExcelFile(file);
  return {
    ...parsedExcel,
    sourceKind: 'excel',
  };
}

export function exportAdminReportBookWordDoc(params: {
  filename: string;
  reportYear: string;
  officeTitle: string;
  chapters: AdminReportChapter[];
  compiledBy?: string;
  dsApproval?: {
    approvedByName?: string;
    approvedByDesignation?: string;
    approvedAt?: string;
    qrVerifyCode?: string;
  };
}) {
  const { filename, reportYear, officeTitle, chapters, compiledBy, dsApproval } = params;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const resolveImgSrc = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
    return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  let estPage = 3;
  const tocRows = chapters
    .map((ch) => {
      const startPage = estPage;
      const rowEst = Math.max(1, Math.ceil((ch.rows?.length || 0) / 22));
      const blkEst = (ch.blocks?.length || 0) > 0 ? 1 : 0;
      const imgEst = (ch.images?.length || 0) > 0 ? 1 : 0;
      estPage += Math.max(1, rowEst + blkEst + imgEst);
      return `<tr>
        <td style="width:42px;text-align:center;font-weight:bold;">${escapeHtml(ch.chapterNo)}</td>
        <td><strong>${escapeHtml(ch.chapterTitle)}</strong><br/><span style="color:#64748b;font-size:8.5pt;">${escapeHtml(ch.divisionName)}</span></td>
        <td style="width:90px;text-align:center;">${ch.rows?.length || 0} rows / ${(ch.images?.length || 0)} img</td>
        <td style="width:60px;text-align:center;font-weight:bold;">p. ${startPage}</td>
      </tr>`;
    })
    .join('');

  const renderTable = (cols: SectionFieldDefinition[], rows: Array<Record<string, string>>) => {
    if (!cols.length || !rows.length) return '';
    return `<table>
      <thead><tr>${cols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr></thead>
      <tbody>
        ${rows
          .map(
            (row) =>
              `<tr>${cols
                .map((c) => `<td>${escapeHtml(row[c.key] ?? row[c.label] ?? '')}</td>`)
                .join('')}</tr>`
          )
          .join('')}
      </tbody>
    </table>`;
  };

  const chaptersHtml = chapters
    .map((ch) => {
      const cols = ch.columns || [];
      const tableHtml =
        cols.length > 0 && ch.rows.length > 0
          ? renderTable(cols, ch.rows)
          : '';

      const blocksHtml = (ch.blocks || [])
        .map((blk) => {
          const head = blk.heading ? `<h3 style="font-size:11pt;color:#065f46;margin:12px 0 4px 0;">${escapeHtml(blk.heading)}</h3>` : '';
          if (blk.kind === 'text') {
            return `${head}<div class="narrative">${escapeHtml(blk.text || '').replace(/\n/g, '<br/>')}</div>`;
          }
          if (blk.kind === 'table') {
            return `${head}${renderTable(blk.columns || [], blk.rows || [])}`;
          }
          if (blk.kind === 'image_group') {
            const imgs = (blk.images || [])
              .map(
                (im) => `<div style="margin:8px 0;text-align:center;">
                  <img src="${escapeHtml(resolveImgSrc(im.url))}" style="max-width:95%;max-height:420px;border:1px solid #cbd5e1;" />
                  ${im.caption ? `<p style="font-size:9pt;color:#475569;margin:3px 0;">${escapeHtml(im.caption)}</p>` : ''}
                </div>`
              )
              .join('');
            return `${head}${blk.topic ? `<p style="font-weight:bold;color:#047857;margin:6px 0 2px 0;">${escapeHtml(blk.topic)}</p>` : ''}${imgs}`;
          }
          return '';
        })
        .join('');

      const imagesByTopic = new Map<string, typeof ch.images>();
      (ch.images || []).forEach((im) => {
        const key = (im.topic || 'රූප / සිතියම්').trim();
        const arr = imagesByTopic.get(key) || [];
        arr.push(im);
        imagesByTopic.set(key, arr);
      });
      const imagesHtml = Array.from(imagesByTopic.entries())
        .map(([topic, items]) => {
          const body = (items || [])
            .map(
              (im) => `<div style="margin:8px 0;text-align:center;">
                <img src="${escapeHtml(resolveImgSrc(im.url))}" style="max-width:95%;max-height:480px;border:1px solid #cbd5e1;" />
                ${im.caption ? `<p style="font-size:9pt;color:#475569;margin:4px 0;">${escapeHtml(im.caption)}</p>` : ''}
              </div>`
            )
            .join('');
          return `<div style="margin-top:12px;"><h4 style="font-size:10.5pt;color:#065f46;margin:0 0 6px 0;">${escapeHtml(topic)}</h4>${body}</div>`;
        })
        .join('');

      const emptyNote = !ch.narrativeText && !tableHtml && !blocksHtml && !imagesHtml
        ? `<p style="color:#64748b;font-style:italic;">මෙම කොටස සඳහා දත්ත ඇතුළත් කර නොමැත.</p>`
        : '';

      return `
        <div class="chapter-block">
          <h2>${escapeHtml(ch.chapterNo)}. ${escapeHtml(ch.chapterTitle)}</h2>
          <p class="meta">${escapeHtml(ch.divisionName)} &nbsp;|&nbsp; Status: ${escapeHtml(
        ch.status.toUpperCase()
      )} &nbsp;|&nbsp; Updated by: ${escapeHtml(ch.updatedByName || '-')}</p>
          ${
            ch.narrativeText
              ? `<div class="narrative">${escapeHtml(ch.narrativeText).replace(/\n/g, '<br/>')}</div>`
              : ''
          }
          ${tableHtml}
          ${blocksHtml}
          ${imagesHtml}
          ${emptyNote}
        </div>
      `;
    })
    .join('<hr style="margin:24px 0;border:none;border-top:1px solid #cbd5e1;" />');

  const approvalHtml = dsApproval?.qrVerifyCode
    ? `<div style="margin-top:28px;border:2px solid #064e3b;padding:16px;background:#ecfdf5;page-break-inside:avoid;">
        <p style="margin:0;font-weight:bold;color:#064e3b;">QR ඩිජිටල් අනුමත මුද්‍රාව (Divisional Secretariat Final Approval)</p>
        <p style="margin:4px 0 0 0;font-size:9.5pt;">Verification Code: <strong>${escapeHtml(dsApproval.qrVerifyCode)}</strong></p>
        <p style="margin:2px 0 0 0;font-size:9.5pt;">Approved By: <strong>${escapeHtml(dsApproval.approvedByName || '-')}</strong> (${escapeHtml(dsApproval.approvedByDesignation || '-')})</p>
        <p style="margin:2px 0 0 0;font-size:9pt;color:#475569;">Date: ${escapeHtml((dsApproval.approvedAt || new Date().toISOString()).slice(0, 10))}</p>
      </div>`
    : '';

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(officeTitle)} - Annual Admin Report ${escapeHtml(reportYear)}</title>
<style>
  body { font-family: 'Iskoola Pota', 'Noto Sans Sinhala', Arial, sans-serif; color: #06281e; margin: 28px; line-height: 1.5; }
  .cover { text-align: center; border: 4px double #064e3b; padding: 64px 28px; margin-bottom: 32px; background: linear-gradient(180deg, #ecfdf5, #ffffff); page-break-after: always; }
  .toc-page { page-break-after: always; }
  h1 { font-size: 22pt; margin: 12px 0; color: #064e3b; }
  h2 { font-size: 13.5pt; margin: 18px 0 6px 0; color: #064e3b; border-bottom: 1.5px solid #059669; padding-bottom: 4px; }
  .meta { font-size: 8.5pt; color: #475569; margin: 0 0 10px 0; }
  .narrative { font-size: 10.5pt; background: #f8fafc; padding: 10px 14px; border-left: 4px solid #059669; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 9pt; margin-top: 8px; }
  th { background-color: #064e3b; color: #ffffff; text-align: left; padding: 6px 8px; border: 1px solid #064e3b; }
  td { padding: 5px 8px; border: 1px solid #cbd5e1; vertical-align: top; }
  tr:nth-child(even) td { background-color: #f8fafc; }
</style>
</head>
<body>
  <div class="cover">
    <p style="font-size:11pt;letter-spacing:2px;font-weight:bold;color:#065f46;margin:0;">ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය</p>
    <p style="font-size:12pt;font-weight:bold;color:#047857;margin:8px 0 28px 0;">MATARA DS e-GOV MANAGER</p>
    <h1>${escapeHtml(officeTitle)}</h1>
    <p style="font-size:20pt;font-weight:bold;color:#047857;margin:20px 0 8px 0;">වාර්ෂික පාලන වාර්තාව — ${escapeHtml(reportYear)}</p>
    <p style="font-size:11.5pt;color:#334155;margin:0 0 36px 0;">Annual Administration Report &middot; ${chapters.length} Sections Edition</p>
    <p style="font-size:9.5pt;color:#475569;">Compiled by: ${escapeHtml(compiledBy || 'Authorized Compiling Officer')}<br/>Generated: ${new Date().toISOString().slice(0, 10)}</p>
  </div>
  <div class="toc-page">
    <h2>පටුන (Table of Contents — ${chapters.length} Sections)</h2>
    <table>
      <thead><tr><th>No</th><th>කොටස / මාතෘකාව</th><th>අන්තර්ගතය</th><th>පිටුව (Est.)</th></tr></thead>
      <tbody>${tocRows}</tbody>
    </table>
  </div>
  ${chaptersHtml}
  ${approvalHtml}
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.doc') ? filename : `${filename}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function compressProfileImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 14000) {
          resolve(canvas.toDataURL('image/jpeg', 0.45));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
