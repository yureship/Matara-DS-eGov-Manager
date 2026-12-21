import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { StaffDirectoryEntry, StaffUser } from '../types/leave.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedFingerprintRow {
  rowKey: string;
  date: string;
  fingerprintId: string;
  staffName: string;
  punches: string[];
  officeArrivalTime?: string;
  outTime?: string;
  inTime?: string;
  serviceEndTime?: string;
  rawLine: string;
}

export interface ParsedFingerprintPdfResult {
  detectedDate: string;
  pageCount: number;
  rows: ParsedFingerprintRow[];
  rawLinesPreview: string[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function normalizeDateToken(token: string): string | null {
  const s = token.trim();
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = Number(dmy[3]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }
  const compact = s.match(/^(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/);
  if (compact) {
    return `${compact[1]}-${compact[2]}-${compact[3]}`;
  }
  return null;
}

function to24hHHMM(hStr: string, mStr: string, ampm?: string): string | null {
  let h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m) || m < 0 || m > 59) return null;
  if (ampm) {
    const ap = ampm.toUpperCase();
    if (h < 1 || h > 12) return null;
    if (ap === 'PM' && h < 12) h += 12;
    if (ap === 'AM' && h === 12) h = 0;
  } else if (h < 0 || h > 23) {
    return null;
  }
  return `${pad2(h)}:${pad2(m)}`;
}

function timeMins(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function detectDateFromTextAndFilename(lines: string[], filename = ''): string {
  const fnMatch = filename.match(/(20\d{2})[-_]?(0[1-9]|1[0-2])[-_]?(0[1-9]|[12]\d|3[01])/);
  if (fnMatch) {
    return `${fnMatch[1]}-${fnMatch[2]}-${fnMatch[3]}`;
  }
  const headerLines = lines.slice(0, 15).join(' ');
  const dateMatches = headerLines.match(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})\b/g) || [];
  for (const m of dateMatches) {
    const norm = normalizeDateToken(m);
    if (norm) return norm;
  }
  return new Date().toISOString().slice(0, 10);
}

const SKIP_HEADER_KEYWORDS = [
  'daily in/out',
  'in/out report',
  'attendance report',
  'print date',
  'printed on',
  'generated on',
  'page ',
  'total employees',
  'matara divisional',
  'department',
  'emp code',
  'emp id',
  'employee id',
  'staff id',
  'finger id',
  'check in',
  'check out',
];

export function parseFingerprintLines(lines: string[], fallbackDate: string): ParsedFingerprintRow[] {
  const rows: ParsedFingerprintRow[] = [];
  const timeRegex = /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\s*(AM|PM)?\b/gi;
  const dateTokenRegex = /\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})\b/g;

  let currentSectionDate = fallbackDate;

  lines.forEach((rawLine, lineIdx) => {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line || line.length < 4) return;
    const lower = line.toLowerCase();

    // Update currentSectionDate on multi-day report header lines (e.g., "Daily In Out Report from 2026-12-03 To 2026-12-03" or "Date: 2026-12-04")
    const hasTimes = /\d{1,2}:\d{2}/.test(line);
    const lineDates = line.match(dateTokenRegex) || [];
    if (lineDates.length > 0 && (!hasTimes || /report|date\s*:|from\s+\d|printed/i.test(lower))) {
      // Avoid overwriting from "Printed Date : ..." when "Daily In Out Report from ..." already exists unless no report header seen
      if (!lower.startsWith('printed date') && !lower.startsWith('printed on')) {
        for (const dTok of lineDates) {
          const norm = normalizeDateToken(dTok);
          if (norm) {
            currentSectionDate = norm;
            break;
          }
        }
      }
    }

    if (SKIP_HEADER_KEYWORDS.some((kw) => lower.includes(kw)) && !hasTimes) {
      return;
    }

    // Extract times in order of appearance
    const punchesExtracted: string[] = [];
    let tMatch: RegExpExecArray | null;
    timeRegex.lastIndex = 0;
    while ((tMatch = timeRegex.exec(line)) !== null) {
      const hhmm = to24hHHMM(tMatch[1], tMatch[2], tMatch[3]);
      if (hhmm) punchesExtracted.push(hhmm);
    }

    // Exclude "Work Time" and trailing Late/Early/OT duration columns when a 3rd+ time equals (LastPunch - FirstPunch) within 3 minutes
    // Example: First Punch 08:12:14, Last Punch 18:30:25, Work Time 10:18:11, OT 02:15 -> 10:18 and 02:15 are durations, NOT punches!
    let punchesRaw = [...punchesExtracted];
    if (punchesRaw.length >= 3) {
      const firstM = timeMins(punchesRaw[0]);
      const secondM = timeMins(punchesRaw[1]);
      if (secondM >= firstM) {
        const diffM = secondM - firstM;
        const workIdx = punchesRaw.findIndex((p, idx) => idx >= 2 && Math.abs(diffM - timeMins(p)) <= 3);
        if (workIdx >= 2) {
          punchesRaw = punchesRaw.slice(0, workIdx);
        }
      }
    }

    // Check if row contains an inline date
    let rowDate = currentSectionDate;
    for (const dTok of lineDates) {
      const norm = normalizeDateToken(dTok);
      if (norm) {
        rowDate = norm;
        break;
      }
    }

    // Strip times, dates, and common duration/status markers to inspect ID and Name tokens
    const textWithoutTimes = line
      .replace(timeRegex, ' ')
      .replace(dateTokenRegex, ' ')
      .replace(/\b(?:AM|PM|IN|OUT|ABSENT|PRESENT|LATE|EARLY|OT|HRS?|MINS?|MISS(?:ING)?|AB|ABH|EW|LC|LT|SL|W)\b/gi, ' ')
      .replace(/\*{2,}/g, ' ')
      .replace(/[|;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!textWithoutTimes && punchesRaw.length === 0) return;

    const hasDashSlot =
      /\s[-–—]{1,3}\s/.test(` ${rawLine} `) ||
      /\*{3}/.test(rawLine) ||
      /\babsent\b|\bno punch\b|\bmiss/i.test(lower);
    if (punchesRaw.length === 0 && !hasDashSlot) {
      return;
    }
    if (SKIP_HEADER_KEYWORDS.some((kw) => lower.startsWith(kw))) {
      return;
    }

    const tokens = textWithoutTimes.split(' ').filter(Boolean);
    if (tokens.length === 0) return;

    // Identify Fingerprint / Staff ID token(s) at the start
    let fingerprintId = '';
    let nameStartIdx = 0;
    const isIdLike = (tok: string) => /^[A-Za-z0-9\-_/]{1,20}$/.test(tok) && /\d/.test(tok);

    if (tokens.length >= 3 && /^\d{1,3}$/.test(tokens[0]) && isIdLike(tokens[1]) && tokens[1].length >= 2) {
      fingerprintId = tokens[1];
      nameStartIdx = 2;
    } else if (isIdLike(tokens[0])) {
      fingerprintId = tokens[0];
      nameStartIdx = 1;
    } else {
      const idIdx = tokens.findIndex((tok) => isIdLike(tok));
      if (idIdx >= 0) {
        fingerprintId = tokens[idIdx];
        tokens.splice(idIdx, 1);
      }
    }

    const nameTokens = tokens.slice(nameStartIdx).filter((tok) => !/^\d+(?:\.\d+)?$/.test(tok) && tok !== '-');
    const staffName = nameTokens.join(' ').trim();

    if (!fingerprintId && !staffName) return;

    const sortedPunches = Array.from(new Set(punchesRaw)).sort((a, b) => timeMins(a) - timeMins(b));
    const officeArrivalTime = sortedPunches[0];
    const serviceEndTime = sortedPunches.length >= 2 ? sortedPunches[sortedPunches.length - 1] : undefined;
    const outTime = sortedPunches.length >= 4 ? sortedPunches[1] : undefined;
    const inTime = sortedPunches.length >= 4 ? sortedPunches[2] : undefined;

    rows.push({
      rowKey: `fp-${rowDate}-${fingerprintId || lineIdx}-${lineIdx}`,
      date: rowDate,
      fingerprintId: fingerprintId.toUpperCase(),
      staffName,
      punches: sortedPunches,
      officeArrivalTime,
      outTime,
      inTime,
      serviceEndTime,
      rawLine: line,
    });
  });

  return rows;
}

export async function parseFingerprintPdfFile(file: File): Promise<ParsedFingerprintPdfResult> {
  const buf = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
  const pdf = await loadingTask.promise;

  const allLines: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    interface PositionedItem {
      str: string;
      x: number;
      y: number;
    }
    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if (!raw || typeof raw !== 'object' || !('str' in raw)) continue;
      const str = String((raw as { str: string }).str || '').trim();
      if (!str) continue;
      const transform = (raw as { transform?: number[] }).transform || [1, 0, 0, 1, 0, 0];
      items.push({
        str,
        x: Number(transform[4] || 0),
        y: Number(transform[5] || 0),
      });
    }

    // Group by Y coordinate (top-to-bottom descending in PDF coords)
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lineBuckets: { y: number; items: PositionedItem[] }[] = [];
    const Y_TOLERANCE = 3.5;

    for (const it of items) {
      const last = lineBuckets[lineBuckets.length - 1];
      if (last && Math.abs(last.y - it.y) <= Y_TOLERANCE) {
        last.items.push(it);
      } else {
        lineBuckets.push({ y: it.y, items: [it] });
      }
    }

    for (const bucket of lineBuckets) {
      bucket.items.sort((a, b) => a.x - b.x);
      const joined = bucket.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
      if (joined) allLines.push(joined);
    }
  }

  const detectedDate = detectDateFromTextAndFilename(allLines, file.name);
  const rows = parseFingerprintLines(allLines, detectedDate).map((r, i) => ({
    ...r,
    rowKey: `${file.name}-${r.rowKey}-${i}`,
  }));

  return {
    detectedDate,
    pageCount: pdf.numPages,
    rows,
    rawLinesPreview: allLines.slice(0, 60),
  };
}

export async function parseMultipleFingerprintPdfFiles(files: File[]): Promise<ParsedFingerprintPdfResult> {
  const allRows: ParsedFingerprintRow[] = [];
  const allPreviews: string[] = [];
  let totalPages = 0;
  let firstDate = new Date().toISOString().slice(0, 10);

  for (let idx = 0; idx < files.length; idx++) {
    const res = await parseFingerprintPdfFile(files[idx]);
    if (idx === 0) firstDate = res.detectedDate;
    totalPages += res.pageCount;
    allRows.push(...res.rows);
    if (allPreviews.length < 60) {
      allPreviews.push(...res.rawLinesPreview.slice(0, 60 - allPreviews.length));
    }
  }

  return {
    detectedDate: firstDate,
    pageCount: totalPages,
    rows: allRows,
    rawLinesPreview: allPreviews,
  };
}

function normCode(val?: string): string {
  return String(val || '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-_/]+/g, '');
}
function stripZeros(val?: string): string {
  return normCode(val).replace(/^0+/, '');
}
function digitsOnly(val?: string): string {
  return String(val || '').replace(/\D+/g, '').replace(/^0+/, '');
}

export function matchFingerprintRowToStaff<T extends StaffUser | StaffDirectoryEntry>(
  fpId: string,
  staffName: string,
  staffList: T[]
): T | undefined {
  const pool = staffList.filter((u) => u.role !== 'SUPER_ADMIN');
  const token = normCode(fpId);
  const tokenNz = stripZeros(fpId);
  const digits = digitsOnly(fpId);

  if (token) {
    const exactFp = pool.find((u) => normCode(u.fingerprintId) === token);
    if (exactFp) return exactFp;
    const exactEmp = pool.find((u) => normCode(u.employeeCode) === token);
    if (exactEmp) return exactEmp;
    if (tokenNz) {
      const nzMatch = pool.find(
        (u) => stripZeros(u.fingerprintId) === tokenNz || stripZeros(u.employeeCode) === tokenNz
      );
      if (nzMatch) return nzMatch;
    }
    if (digits && digits.length >= 2) {
      const dMatches = pool.filter(
        (u) => digitsOnly(u.fingerprintId) === digits || digitsOnly(u.employeeCode) === digits
      );
      if (dMatches.length === 1) return dMatches[0];
    }
  }

  if (staffName && staffName.trim().length >= 4) {
    const cleanName = staffName.trim().toLowerCase();
    const exactName = pool.find((u) => u.fullName.trim().toLowerCase() === cleanName);
    if (exactName) return exactName;
    const words = cleanName.split(/\s+/).filter((w) => w.length >= 3);
    if (words.length >= 2) {
      const partial = pool.filter((u) => {
        const target = u.fullName.toLowerCase();
        return words.every((w) => target.includes(w));
      });
      if (partial.length === 1) return partial[0];
    }
  }

  return undefined;
}
