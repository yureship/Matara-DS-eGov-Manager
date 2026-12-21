import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { jsPDF } from 'jspdf';
import {
  isIsoDate,
  normalizeHalfDayEdge,
  shouldExpectFingerprintOnDate,
} from './leaveRules.ts';
import type {
  AttendanceRecord,
  CircularRules,
  FieldDutyEntry,
  HolidayEntry,
  LeaveRequest,
  StaffDirectoryEntry,
} from '../types/leave.ts';

export type AppReconcileCode =
  | 'DL'
  | 'FD'
  | 'CL'
  | 'VL'
  | 'ML'
  | 'LL'
  | 'HD'
  | 'SL'
  | 'LUL'
  | 'HPL'
  | 'LCL'
  | 'FL'
  | 'MT'
  | 'PT'
  | 'NP'
  | 'LCY'
  | 'LCN'
  | 'ABH'
  | 'AB';

export const APP_RECONCILE_CODES: AppReconcileCode[] = [
  'DL',
  'FD',
  'CL',
  'VL',
  'ML',
  'LL',
  'HD',
  'SL',
  'LUL',
  'HPL',
  'LCL',
  'FL',
  'MT',
  'PT',
  'NP',
  'LCY',
  'LCN',
  'ABH',
  'AB',
];

export const LEAVE_TYPE_SHORT_CODES: Record<LeaveRequest['leaveType'], AppReconcileCode> = {
  CASUAL: 'CL',
  VACATION: 'VL',
  LAPSED: 'LL',
  MEDICAL: 'ML',
  HALF_PAY: 'HPL',
  HALF_DAY: 'HD',
  SHORT_LEAVE: 'SL',
  DUTY: 'DL',
  LIEU: 'LUL',
  LOCAL: 'LCL',
  FOREIGN: 'FL',
  MATERNITY: 'MT',
  PATERNITY: 'PT',
  NO_PAY: 'NP',
};

export const APP_CODE_META: Record<
  AppReconcileCode,
  {
    labelEn: string;
    labelSi: string;
    fillRgb: [number, number, number];
    textRgb: [number, number, number];
    badgeClass: string;
  }
> = {
  DL: {
    labelEn: 'Duty Leave',
    labelSi: 'රාජකාරි නිවාඩු',
    fillRgb: [219, 234, 254],
    textRgb: [30, 64, 175],
    badgeClass: 'bg-blue-100 text-blue-900 border-blue-300',
  },
  FD: {
    labelEn: 'Field Duty',
    labelSi: 'බැහැර රාජකාරි',
    fillRgb: [204, 251, 241],
    textRgb: [15, 118, 110],
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300',
  },
  CL: {
    labelEn: 'Casual Leave',
    labelSi: 'අනියම් නිවාඩු',
    fillRgb: [254, 243, 199],
    textRgb: [146, 64, 14],
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  VL: {
    labelEn: 'Vacation Leave',
    labelSi: 'විවේක නිවාඩු',
    fillRgb: [224, 231, 255],
    textRgb: [55, 48, 163],
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  ML: {
    labelEn: 'Medical Leave',
    labelSi: 'වෛද්‍ය නිවාඩු',
    fillRgb: [252, 231, 243],
    textRgb: [157, 23, 77],
    badgeClass: 'bg-pink-100 text-pink-900 border-pink-300',
  },
  LL: {
    labelEn: 'Lapsed Leave',
    labelSi: 'ගියවසර නිවාඩු',
    fillRgb: [224, 242, 254],
    textRgb: [7, 89, 133],
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
  },
  HD: {
    labelEn: 'Half Day',
    labelSi: 'වරු නිවාඩු',
    fillRgb: [243, 232, 255],
    textRgb: [107, 33, 168],
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-300',
  },
  SL: {
    labelEn: 'Short Leave',
    labelSi: 'කෙටි නිවාඩු',
    fillRgb: [237, 233, 254],
    textRgb: [91, 33, 182],
    badgeClass: 'bg-violet-100 text-violet-900 border-violet-300',
  },
  LUL: {
    labelEn: 'Lieu Leave',
    labelSi: 'හිලව් නිවාඩු',
    fillRgb: [236, 252, 203],
    textRgb: [63, 98, 18],
    badgeClass: 'bg-lime-100 text-lime-900 border-lime-300',
  },
  HPL: {
    labelEn: 'Half Pay Leave',
    labelSi: 'අඩ වැටුප්',
    fillRgb: [254, 249, 195],
    textRgb: [133, 77, 14],
    badgeClass: 'bg-yellow-100 text-yellow-900 border-yellow-300',
  },
  LCL: {
    labelEn: 'Local Leave',
    labelSi: 'දේශීය නිවාඩු',
    fillRgb: [207, 250, 254],
    textRgb: [21, 94, 117],
    badgeClass: 'bg-cyan-100 text-cyan-900 border-cyan-300',
  },
  FL: {
    labelEn: 'Foreign Leave',
    labelSi: 'විදේශීය නිවාඩු',
    fillRgb: [209, 250, 229],
    textRgb: [6, 95, 70],
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  MT: {
    labelEn: 'Maternity Leave',
    labelSi: 'ප්‍රසූත නිවාඩු',
    fillRgb: [255, 228, 230],
    textRgb: [159, 18, 57],
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  PT: {
    labelEn: 'Paternity Leave',
    labelSi: 'පීතෘ නිවාඩු',
    fillRgb: [226, 232, 240],
    textRgb: [51, 65, 85],
    badgeClass: 'bg-slate-200 text-slate-900 border-slate-400',
  },
  NP: {
    labelEn: 'No Pay Leave',
    labelSi: 'වැටුප් රහිත',
    fillRgb: [254, 215, 170],
    textRgb: [124, 45, 18],
    badgeClass: 'bg-orange-200 text-orange-950 border-orange-400',
  },
  LCY: {
    labelEn: 'Late Covered',
    labelSi: 'ප්‍රමාද ආවරණය කළා',
    fillRgb: [220, 252, 231],
    textRgb: [22, 101, 52],
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  LCN: {
    labelEn: 'Late Uncovered',
    labelSi: 'ප්‍රමාද ආවරණය නැත',
    fillRgb: [255, 237, 213],
    textRgb: [154, 52, 18],
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
  },
  ABH: {
    labelEn: 'Missed Fingerprint',
    labelSi: 'ඇඟිලි සලකුණු අමතක',
    fillRgb: [254, 226, 226],
    textRgb: [153, 27, 27],
    badgeClass: 'bg-red-100 text-red-900 border-red-300',
  },
  AB: {
    labelEn: 'Absent (No Leave)',
    labelSi: 'නිවාඩු නැත',
    fillRgb: [241, 245, 249],
    textRgb: [153, 27, 27],
    badgeClass: 'bg-red-50 text-red-800 border-red-300',
  },
};

export interface ParsedMonthlyEmployeeRow {
  employeeId: string;
  orderById: string;
  name: string;
  department: string;
  shift: string;
  pageNumber: number;
  statusByDay: string[]; // index 1..31
  inByDay: string[]; // index 1..31
  outByDay: string[]; // index 1..31
  whByDay: string[]; // index 1..31
  otByDay: string[]; // index 1..31
  wd: string;
  lt: string;
  ab: string;
  whTotal: string;
  otTotal: string;
}

export interface ParsedMonthlySummaryPdf {
  organizationName: string;
  yearMonth: string; // YYYY-MM
  year: number;
  month: number;
  daysInMonth: number;
  cutoffDay: number;
  weekdayLabels: string[]; // index 1..31 (e.g. 'Tue')
  pageCount: number;
  printedAt?: string;
  employees: ParsedMonthlyEmployeeRow[];
}

export interface ReconciledMonthlyEmployee extends ParsedMonthlyEmployeeRow {
  matchedStaff: StaffDirectoryEntry | null;
  matchMethod: 'ID' | 'NAME' | 'NONE';
  appByDay: (AppReconcileCode | '')[]; // index 1..31
  appSummary: Record<AppReconcileCode, number>;
}

export interface ReconciledMonthlySummaryReport extends ParsedMonthlySummaryPdf {
  reconciledEmployees: ReconciledMonthlyEmployee[];
  matchedCount: number;
  unmatchedCount: number;
  totalAppCounts: Record<AppReconcileCode, number>;
}

interface PositionedToken {
  str: string;
  x: number;
  y: number;
}

interface TextLine {
  y: number;
  tokens: PositionedToken[];
  text: string;
}

interface ColumnLayout {
  dayX: Record<number, number>;
  wdX?: number;
  ltX?: number;
  abX?: number;
  totalX?: number;
  minDataX: number;
  maxDayGap: number;
  weekdayLabels: string[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function empty32(): string[] {
  return Array.from({ length: 32 }, () => '');
}

function emptyAppSummary(): Record<AppReconcileCode, number> {
  return {
    DL: 0,
    FD: 0,
    CL: 0,
    VL: 0,
    ML: 0,
    LL: 0,
    HD: 0,
    SL: 0,
    LUL: 0,
    HPL: 0,
    LCL: 0,
    FL: 0,
    MT: 0,
    PT: 0,
    NP: 0,
    LCY: 0,
    LCN: 0,
    ABH: 0,
    AB: 0,
  };
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function computeWeekdayLabel(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  return WEEKDAY_SHORT[d.getUTCDay()] || '';
}

function groupTokensIntoLines(tokens: PositionedToken[], yTolerance = 2.6): TextLine[] {
  const sorted = [...tokens].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) return b.y - a.y;
    return a.x - b.x;
  });

  const lines: TextLine[] = [];
  for (const tok of sorted) {
    const existing = lines.find((ln) => Math.abs(ln.y - tok.y) <= yTolerance);
    if (existing) {
      existing.tokens.push(tok);
    } else {
      lines.push({ y: tok.y, tokens: [tok], text: '' });
    }
  }

  for (const ln of lines) {
    ln.tokens.sort((a, b) => a.x - b.x);
    ln.text = ln.tokens.map((t) => t.str).join(' ').replace(/\s+/g, ' ').trim();
  }
  lines.sort((a, b) => b.y - a.y);
  return lines;
}

function detectColumnLayout(lines: TextLine[]): ColumnLayout | null {
  for (let i = 0; i < lines.length; i += 1) {
    const ln = lines[i];
    const dayTokens: { day: number; x: number }[] = [];
    for (const t of ln.tokens) {
      const m = t.str.trim().match(/^(\d{1,2})$/);
      if (m) {
        const d = Number(m[1]);
        if (d >= 1 && d <= 31) {
          dayTokens.push({ day: d, x: t.x });
        }
      }
    }
    const uniqueDays = new Set(dayTokens.map((dt) => dt.day));
    if (uniqueDays.size < 20) continue;

    // Ensure ascending order from left to right
    const dayX: Record<number, number> = {};
    for (const dt of dayTokens) {
      if (dayX[dt.day] === undefined) {
        dayX[dt.day] = dt.x;
      }
    }
    const sortedDays = Object.keys(dayX)
      .map(Number)
      .sort((a, b) => a - b);

    const gaps: number[] = [];
    for (let k = 1; k < sortedDays.length; k += 1) {
      const gap = dayX[sortedDays[k]] - dayX[sortedDays[k - 1]];
      if (gap > 5 && gap < 80) gaps.push(gap);
    }
    const medianGap = gaps.length
      ? [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]
      : 23;

    // Look at current line, previous line (weekday names), and next line for WD/LT/AB/Total
    const headerLines = [lines[i - 1], ln, lines[i + 1]].filter(Boolean) as TextLine[];
    let wdX: number | undefined;
    let ltX: number | undefined;
    let abX: number | undefined;
    let totalX: number | undefined;
    const weekdayLabels = empty32();

    for (const hln of headerLines) {
      for (const tok of hln.tokens) {
        const s = tok.str.trim();
        const su = s.toUpperCase();
        if (su === 'WD' && wdX === undefined) wdX = tok.x;
        else if (su === 'LT' && ltX === undefined) ltX = tok.x;
        else if (su === 'AB' && abX === undefined && tok.x > dayX[sortedDays[sortedDays.length - 1]]) {
          abX = tok.x;
        } else if (su === 'TOTAL' && totalX === undefined) totalX = tok.x;
        else if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test(s)) {
          // Match weekday label to nearest dayX
          let bestDay = 0;
          let bestDist = Infinity;
          for (const d of sortedDays) {
            const dist = Math.abs(tok.x - dayX[d]);
            if (dist < bestDist) {
              bestDist = dist;
              bestDay = d;
            }
          }
          if (bestDay > 0 && bestDist <= medianGap * 0.75) {
            weekdayLabels[bestDay] = s.slice(0, 3);
          }
        }
      }
    }

    const firstDayX = dayX[sortedDays[0]];
    return {
      dayX,
      wdX,
      ltX,
      abX,
      totalX,
      minDataX: firstDayX - medianGap * 0.65,
      maxDayGap: medianGap * 0.65,
      weekdayLabels,
    };
  }
  return null;
}

function assignRowTokensToColumns(
  line: TextLine,
  layout: ColumnLayout
): {
  days: string[];
  wd: string;
  lt: string;
  ab: string;
  total: string;
} {
  const days = empty32();
  let wd = '';
  let lt = '';
  let ab = '';
  let total = '';

  const targets: { key: string; x: number }[] = [];
  for (let d = 1; d <= 31; d += 1) {
    if (layout.dayX[d] !== undefined) {
      targets.push({ key: `D:${d}`, x: layout.dayX[d] });
    }
  }
  if (layout.wdX !== undefined) targets.push({ key: 'WD', x: layout.wdX });
  if (layout.ltX !== undefined) targets.push({ key: 'LT', x: layout.ltX });
  if (layout.abX !== undefined) targets.push({ key: 'AB', x: layout.abX });
  if (layout.totalX !== undefined) targets.push({ key: 'TOTAL', x: layout.totalX });

  for (const tok of line.tokens) {
    const val = tok.str.trim();
    if (!val) continue;
    if (tok.x < layout.minDataX) continue;

    let bestKey = '';
    let bestDist = Infinity;
    for (const tgt of targets) {
      const dist = Math.abs(tok.x - tgt.x);
      if (dist < bestDist) {
        bestDist = dist;
        bestKey = tgt.key;
      }
    }

    const maxAllowed = bestKey.startsWith('D:') ? layout.maxDayGap : layout.maxDayGap * 1.9;
    if (!bestKey || bestDist > maxAllowed) continue;

    if (bestKey.startsWith('D:')) {
      const dayNum = Number(bestKey.slice(2));
      if (!days[dayNum]) days[dayNum] = val;
      else days[dayNum] = `${days[dayNum]} ${val}`.trim();
    } else if (bestKey === 'WD') {
      wd = wd ? `${wd}${val}` : val;
    } else if (bestKey === 'LT') {
      lt = lt ? `${lt}${val}` : val;
    } else if (bestKey === 'AB') {
      ab = ab ? `${ab}${val}` : val;
    } else if (bestKey === 'TOTAL') {
      total = total ? `${total}${val}` : val;
    }
  }

  return { days, wd, lt, ab, total };
}

function getLeftLabel(line: TextLine, layout: ColumnLayout): string {
  return line.tokens
    .filter((t) => t.x < layout.minDataX)
    .map((t) => t.str.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BANNER_REGEX =
  /Employee\s*ID\s*:\s*(\S+)\s*\|\s*O(?:de|d)r\s+by\s+ID\s*:\s*(\S+)\s*\|\s*Name\s*:\s*(.*?)\s*\|\s*Department\s*:\s*(.*?)\s*\|\s*Shift\s*:\s*(.*)$/i;

function isTimeOrStarToken(val: string): boolean {
  const s = val.trim();
  return /^\d{1,2}:\d{2}$/.test(s) || /^\*{2,3}$/.test(s);
}

export async function parseMonthlySummaryPdfBytes(
  bytes: Uint8Array,
  options?: { disableWorker?: boolean }
): Promise<ParsedMonthlySummaryPdf> {
  // Clone bytes because pdf.js may detach the underlying ArrayBuffer
  const dataCopy = new Uint8Array(bytes.byteLength);
  dataCopy.set(bytes);

  const loadingTask = pdfjsLib.getDocument({
    data: dataCopy,
    useSystemFonts: true,
    isEvalSupported: false,
    ...(options?.disableWorker ? { disableWorker: true } : {}),
  } as Parameters<typeof pdfjsLib.getDocument>[0]);

  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  let organizationName = 'Divisional Secretariat - Matara';
  let yearMonth = '';
  let printedAt: string | undefined;
  let lastLayout: ColumnLayout | null = null;
  const weekdayLabels = empty32();
  const employees: ParsedMonthlyEmployeeRow[] = [];

  for (let p = 1; p <= pageCount; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const tokens: PositionedToken[] = [];

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = String(item.str || '').trim();
      if (!str) continue;
      const tx = item.transform;
      // Add half of width to approximate center x for better column alignment
      const width = Number((item as { width?: number }).width || 0);
      tokens.push({
        str,
        x: Number(tx[4]) + width / 2,
        y: Number(tx[5]),
      });
    }

    const lines = groupTokensIntoLines(tokens, 2.6);

    // Header metadata
    for (const ln of lines.slice(0, 12)) {
      if (!yearMonth) {
        const ymMatch = ln.text.match(/(\d{4})-(\d{2})\s+Monthly\s+Summary/i);
        if (ymMatch) {
          yearMonth = `${ymMatch[1]}-${ymMatch[2]}`;
        }
      }
      if (/Divisional\s+Secretariat/i.test(ln.text)) {
        organizationName = ln.text.replace(/Printed\s*Date.*$/i, '').trim();
      }
      if (!printedAt) {
        const prMatch = ln.text.match(/Printed\s*Date\s*:\s*([0-9\-:\s]+)/i);
        if (prMatch) printedAt = prMatch[1].trim();
      }
    }

    const layout: ColumnLayout | null = detectColumnLayout(lines) || lastLayout;
    if (!layout) continue;
    lastLayout = layout;
    for (let d = 1; d <= 31; d += 1) {
      if (layout.weekdayLabels[d] && !weekdayLabels[d]) {
        weekdayLabels[d] = layout.weekdayLabels[d];
      }
    }

    let currentEmp: ParsedMonthlyEmployeeRow | null = null;
    let inOutPhase = 0; // 0 = not started, 1 = waiting/saw In, 2 = saw Out

    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i];

      const bannerMatch = ln.text.match(BANNER_REGEX);
      if (bannerMatch) {
        if (currentEmp) employees.push(currentEmp);
        currentEmp = {
          employeeId: bannerMatch[1].trim(),
          orderById: bannerMatch[2].trim(),
          name: bannerMatch[3].trim(),
          department: bannerMatch[4].trim(),
          shift: bannerMatch[5].trim(),
          pageNumber: p,
          statusByDay: empty32(),
          inByDay: empty32(),
          outByDay: empty32(),
          whByDay: empty32(),
          otByDay: empty32(),
          wd: '',
          lt: '',
          ab: '',
          whTotal: '',
          otTotal: '',
        };
        inOutPhase = 0;
        continue;
      }

      if (!currentEmp) continue;

      const label = getLeftLabel(ln, layout).toLowerCase();

      if (label === 'status') {
        const parsed = assignRowTokensToColumns(ln, layout);
        currentEmp.statusByDay = parsed.days;
        currentEmp.wd = parsed.wd;
        currentEmp.lt = parsed.lt;
        currentEmp.ab = parsed.ab;
        inOutPhase = 0;
        continue;
      }

      if (label === 'wh') {
        const parsed = assignRowTokensToColumns(ln, layout);
        currentEmp.whByDay = parsed.days;
        currentEmp.whTotal = parsed.total;
        inOutPhase = 2;
        continue;
      }

      if (label === 'ot') {
        const parsed = assignRowTokensToColumns(ln, layout);
        currentEmp.otByDay = parsed.days;
        currentEmp.otTotal = parsed.total;
        inOutPhase = 2;
        continue;
      }

      // Handle In / Out rows (stacked inside one visual band with label 'In', 'Out', 'In Out', or empty)
      const parsed = assignRowTokensToColumns(ln, layout);
      const nonEmptyDayValues = parsed.days.filter(Boolean);
      const looksLikeTimeBand =
        nonEmptyDayValues.length >= 3 &&
        nonEmptyDayValues.filter((v) => isTimeOrStarToken(v)).length >= nonEmptyDayValues.length * 0.6;

      if (label === 'in' || label === 'in out' || (label === '' && inOutPhase === 0 && looksLikeTimeBand)) {
        // Check if stacked as two lines within same token or consecutive line
        let filledIn = false;
        let filledOut = false;
        for (let d = 1; d <= 31; d += 1) {
          const raw = parsed.days[d];
          if (!raw) continue;
          const parts = raw.split(/\s+/).filter(Boolean);
          if (parts.length >= 2 && isTimeOrStarToken(parts[0]) && isTimeOrStarToken(parts[1])) {
            currentEmp.inByDay[d] = parts[0];
            currentEmp.outByDay[d] = parts[1];
            filledIn = true;
            filledOut = true;
          } else {
            currentEmp.inByDay[d] = raw;
            filledIn = true;
          }
        }
        if (filledOut) inOutPhase = 2;
        else if (filledIn) inOutPhase = 1;
        continue;
      }

      if (label === 'out' || (label === '' && inOutPhase === 1 && looksLikeTimeBand)) {
        for (let d = 1; d <= 31; d += 1) {
          if (parsed.days[d]) {
            currentEmp.outByDay[d] = parsed.days[d];
          }
        }
        inOutPhase = 2;
      }
    }

    if (currentEmp) {
      employees.push(currentEmp);
    }
  }

  if (!yearMonth) {
    const now = new Date();
    yearMonth = `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}`;
  }

  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || new Date().getUTCFullYear();
  const month = Number(mStr) || 1;
  const daysInMonth = getDaysInMonth(year, month);

  for (let d = 1; d <= daysInMonth; d += 1) {
    if (!weekdayLabels[d]) {
      weekdayLabels[d] = computeWeekdayLabel(year, month, d);
    }
  }

  // Cutoff day = highest day 1..31 with a non-empty Status across all employees
  let cutoffDay = 0;
  for (const emp of employees) {
    for (let d = daysInMonth; d >= 1; d -= 1) {
      if (emp.statusByDay[d] && emp.statusByDay[d].trim() !== '') {
        if (d > cutoffDay) cutoffDay = d;
        break;
      }
    }
  }
  if (cutoffDay === 0) cutoffDay = daysInMonth;

  return {
    organizationName,
    yearMonth,
    year,
    month,
    daysInMonth,
    cutoffDay,
    weekdayLabels,
    pageCount,
    printedAt,
    employees,
  };
}

function buildIdCandidates(raw?: string): string[] {
  if (!raw) return [];
  const norm = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!norm) return [];
  const out = new Set<string>([norm]);
  const noLeadingZeros = norm.replace(/^0+/, '');
  if (noLeadingZeros) out.add(noLeadingZeros);
  // Handle 10xxx pattern from Order by ID (e.g. 10550 -> 550, 10001 -> 1)
  if (/^10\d{3,}$/.test(norm)) {
    const stripped = norm.slice(2).replace(/^0+/, '');
    if (stripped) out.add(stripped);
    out.add(norm.slice(2));
  }
  return Array.from(out);
}

function normalizeNameForMatch(name?: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|miss|ven|rev|dr|prof)\b\.?/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

function matchEmployeeToStaff(
  emp: ParsedMonthlyEmployeeRow,
  staffDirectory: StaffDirectoryEntry[]
): { staff: StaffDirectoryEntry | null; method: 'ID' | 'NAME' | 'NONE' } {
  const empIdCands = new Set([
    ...buildIdCandidates(emp.employeeId),
    ...buildIdCandidates(emp.orderById),
  ]);

  if (empIdCands.size > 0) {
    for (const s of staffDirectory) {
      const staffCands = [
        ...buildIdCandidates(s.fingerprintId),
        ...buildIdCandidates(s.employeeCode),
      ];
      if (staffCands.some((c) => empIdCands.has(c))) {
        return { staff: s, method: 'ID' };
      }
    }
  }

  const empNameNorm = normalizeNameForMatch(emp.name);
  if (empNameNorm.length >= 4) {
    for (const s of staffDirectory) {
      const staffNameNorm = normalizeNameForMatch(s.fullName);
      if (staffNameNorm && staffNameNorm === empNameNorm) {
        return { staff: s, method: 'NAME' };
      }
    }
  }

  return { staff: null, method: 'NONE' };
}

function isLeaveCoveringDate(leave: LeaveRequest, isoDate: string): boolean {
  if (!isIsoDate(leave.startDate) || !isIsoDate(leave.endDate)) return false;
  return leave.startDate <= isoDate && isoDate <= leave.endDate;
}

export function reconcileMonthlySummaryReport(params: {
  parsed: ParsedMonthlySummaryPdf;
  staffDirectory: StaffDirectoryEntry[];
  leaveRequests: LeaveRequest[];
  fieldDuties: FieldDutyEntry[];
  attendanceRecords: AttendanceRecord[];
  holidays: HolidayEntry[];
  rules?: Partial<CircularRules> | null;
}): ReconciledMonthlySummaryReport {
  const {
    parsed,
    staffDirectory,
    leaveRequests,
    fieldDuties,
    attendanceRecords,
    holidays,
    rules,
  } = params;

  const leavesByUser = new Map<string, LeaveRequest[]>();
  for (const r of leaveRequests) {
    if (r.status === 'REJECTED' || r.status === 'CANCELLED' || r.status === 'REVERSED') continue;
    const list = leavesByUser.get(r.userId);
    if (list) list.push(r);
    else leavesByUser.set(r.userId, [r]);
  }

  const fieldDutiesByUserDate = new Map<string, FieldDutyEntry[]>();
  for (const fd of fieldDuties) {
    if (fd.status === 'REJECTED') continue;
    const key = `${fd.userId}::${fd.dutyDate}`;
    const list = fieldDutiesByUserDate.get(key);
    if (list) list.push(fd);
    else fieldDutiesByUserDate.set(key, [fd]);
  }

  const attendanceByUserDate = new Map<string, AttendanceRecord>();
  for (const a of attendanceRecords) {
    attendanceByUserDate.set(`${a.userId}::${a.date}`, a);
  }

  const totalAppCounts = emptyAppSummary();
  let matchedCount = 0;
  let unmatchedCount = 0;

  const reconciledEmployees: ReconciledMonthlyEmployee[] = parsed.employees.map((emp) => {
    const { staff, method } = matchEmployeeToStaff(emp, staffDirectory);
    if (staff) matchedCount += 1;
    else unmatchedCount += 1;

    const appByDay: (AppReconcileCode | '')[] = Array.from({ length: 32 }, () => '');
    const appSummary = emptyAppSummary();

    if (staff) {
      const userLeaves = leavesByUser.get(staff.id) || [];
      for (let d = 1; d <= parsed.cutoffDay; d += 1) {
        const isoDate = `${parsed.yearMonth}-${pad2(d)}`;
        const activeLeaves = userLeaves.filter((r) => isLeaveCoveringDate(r, isoDate));
        const hasFieldDuty = (fieldDutiesByUserDate.get(`${staff.id}::${isoDate}`)?.length || 0) > 0;
        const attRec = attendanceByUserDate.get(`${staff.id}::${isoDate}`);
        const machineStatus = (emp.statusByDay[d] || '').trim().toUpperCase();

        let code: AppReconcileCode | '' = '';

        // 1. DL — Duty Leave
        if (activeLeaves.some((r) => r.leaveType === 'DUTY')) {
          code = 'DL';
        }
        // 2. FD — Field Duty
        else if (hasFieldDuty) {
          code = 'FD';
        }
        // 3. SL — Short Leave
        else if (
          activeLeaves.some((r) => r.leaveType === 'SHORT_LEAVE') ||
          attRec?.lateCoverStatus === 'SHORT_LEAVE'
        ) {
          code = 'SL';
        }
        // 4. HD — Half Day
        else if (
          activeLeaves.some((r) => {
            if (r.leaveType === 'HALF_DAY') return true;
            const edge = normalizeHalfDayEdge(r.leaveType, r.halfDayEdge);
            if (edge === 'START_AFTERNOON' && r.startDate === isoDate) return true;
            if (edge === 'END_MORNING' && r.endDate === isoDate) return true;
            return false;
          }) ||
          attRec?.lateCoverStatus === 'HALF_DAY'
        ) {
          code = 'HD';
        }
        // 5. Specific App Leave Type short code (CL, VL, ML, LL, HPL, LUL, LCL, FL, MT, PT, NP)
        else if (activeLeaves.length > 0) {
          code = LEAVE_TYPE_SHORT_CODES[activeLeaves[0].leaveType] || 'CL';
        }
        // 6. LCY — Late covered
        else if (attRec?.lateCoverStatus === 'LATE_COVERED') {
          code = 'LCY';
        }
        // 7. LCN — Late uncovered
        else if (attRec?.lateCoverStatus === 'LATE_UNCOVERED') {
          code = 'LCN';
        }
        // 8. ABH — Missed fingerprint (only partial/single-punch or flagged missed fingerprint)
        else if (
          attRec?.missedFingerprintFlag === true ||
          (shouldExpectFingerprintOnDate(staff, isoDate, holidays, rules) &&
            (machineStatus === 'ABH' || machineStatus === 'INC'))
        ) {
          code = 'ABH';
        }
        // 9. AB — Absent with NO leave applied in the app
        else if (
          shouldExpectFingerprintOnDate(staff, isoDate, holidays, rules) &&
          (machineStatus === 'AB' || machineStatus === 'N/A' || machineStatus === '')
        ) {
          code = 'AB';
        }

        appByDay[d] = code;
        if (code) {
          appSummary[code] += 1;
          totalAppCounts[code] += 1;
        }
      }
    }

    return {
      ...emp,
      matchedStaff: staff,
      matchMethod: method,
      appByDay,
      appSummary,
    };
  });

  return {
    ...parsed,
    reconciledEmployees,
    matchedCount,
    unmatchedCount,
    totalAppCounts,
  };
}

export function formatAppSummaryCompact(summary: Record<AppReconcileCode, number>): string {
  return APP_RECONCILE_CODES.filter((c) => summary[c] > 0)
    .map((c) => `${c}:${summary[c]}`)
    .join(' ');
}

export function generateMonthlyReconcileLegalPdfBytes(
  report: ReconciledMonthlySummaryReport,
  employeesSubset?: ReconciledMonthlyEmployee[]
): Uint8Array {
  const employees = employeesSubset ?? report.reconciledEmployees;
  // Legal Landscape: 14in x 8.5in = 1008pt x 612pt
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'legal',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth(); // 1008
  const pageH = doc.internal.pageSize.getHeight(); // 612
  const marginX = 18;
  const usableW = pageW - marginX * 2; // 972

  const labelW = 32;
  const dayW = 25; // 31 * 25 = 775
  const wdW = 25;
  const ltW = 20;
  const abW = 25;
  const totalW = 32;
  const appSumW = usableW - (labelW + dayW * 31 + wdW + ltW + abW + totalW); // 63

  const dayStartX = marginX + labelW;
  const wdX = dayStartX + dayW * 31;
  const ltX = wdX + wdW;
  const abX = ltX + ltW;
  const totalX = abX + abW;
  const appSumX = totalX + totalW;

  const employeesPerPage = 5;
  const totalPages = Math.max(1, Math.ceil(employees.length / employeesPerPage));

  const drawPageHeaderAndColumns = (pageNum: number) => {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(report.organizationName || 'Divisional Secretariat - Matara', pageW / 2, 24, {
      align: 'center',
    });
    doc.setFontSize(9.5);
    doc.text(
      `${report.yearMonth} Monthly Attendance Summary — Reconciled with App Records (Legal Landscape)`,
      pageW / 2,
      36,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    if (report.printedAt) {
      doc.text(`Machine Report Printed: ${report.printedAt}`, marginX, 24);
    }
    doc.text(
      `Cutoff Day: ${report.cutoffDay}  |  Matched: ${report.matchedCount}  |  Total Employees: ${employees.length}`,
      pageW - marginX,
      24,
      { align: 'right' }
    );
    doc.text(`Page ${pageNum} of ${totalPages}`, pageW - marginX, 36, { align: 'right' });

    // Column Header Row
    const hy = 44;
    const hh = 20;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.5);
    doc.rect(marginX, hy, usableW, hh, 'FD');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.text('Row', marginX + labelW / 2, hy + 12, { align: 'center' });

    for (let d = 1; d <= 31; d += 1) {
      const cx = dayStartX + (d - 1) * dayW;
      doc.line(cx, hy, cx, hy + hh);
      const isActive = d <= report.daysInMonth;
      const wLabel = isActive ? report.weekdayLabels[d] || '' : '';
      if (isActive && (wLabel === 'Sat' || wLabel === 'Sun')) {
        doc.setFillColor(226, 232, 240);
        doc.rect(cx, hy, dayW, hh, 'F');
        doc.setDrawColor(100, 116, 139);
        doc.rect(cx, hy, dayW, hh, 'S');
      }
      doc.setTextColor(isActive ? 15 : 148, isActive ? 23 : 163, isActive ? 42 : 184);
      doc.text(wLabel, cx + dayW / 2, hy + 8, { align: 'center' });
      doc.text(String(d), cx + dayW / 2, hy + 16, { align: 'center' });
    }

    doc.setTextColor(15, 23, 42);
    const drawSumHdr = (x: number, w: number, text: string) => {
      doc.line(x, hy, x, hy + hh);
      doc.text(text, x + w / 2, hy + 12, { align: 'center' });
    };
    drawSumHdr(wdX, wdW, 'WD');
    drawSumHdr(ltX, ltW, 'LT');
    drawSumHdr(abX, abW, 'AB');
    drawSumHdr(totalX, totalW, 'Total');
    drawSumHdr(appSumX, appSumW, 'App Summary');
  };

  const drawPageFooter = (pageNum: number) => {
    const fy = pageH - 22;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(marginX, fy - 7, pageW - marginX, fy - 7);

    doc.setFontSize(5.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(
      'App: CL=Casual, VL=Vacation, ML=Medical, LL=Lapsed, HD=Half Day, SL=Short Leave, DL=Duty Leave, FD=Field Duty, LUL=Lieu, HPL=Half Pay, LCL=Local, FL=Foreign, MT=Maternity, PT=Paternity, NP=No Pay',
      marginX,
      fy + 2
    );
    doc.text(
      'LCY=Late Covered, LCN=Late Uncovered, ABH=Missed Fingerprint, AB=Absent (No Leave)  |  Machine: W=Working, EW=Early, LC=Late Cover, LT=Late, SL=Short Leave, H=Holiday, AB=Absent, ABH=Half Day, INC=Incomplete',
      marginX,
      fy + 10
    );
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${pageNum} of ${totalPages}`, pageW - marginX, fy + 6, { align: 'right' });
  };

  for (let p = 0; p < totalPages; p += 1) {
    if (p > 0) doc.addPage('legal', 'landscape');
    const pageNum = p + 1;
    drawPageHeaderAndColumns(pageNum);

    const chunk = employees.slice(p * employeesPerPage, (p + 1) * employeesPerPage);
    let y = 70;

    for (const emp of chunk) {
      const bannerH = 13;
      const statusH = 13;
      const inOutH = 21;
      const whH = 12;
      const otH = 12;
      const appH = 15;
      const bodyH = statusH + inOutH + whH + otH + appH;

      // Employee Banner
      doc.setFillColor(226, 232, 240);
      doc.setDrawColor(71, 85, 105);
      doc.setLineWidth(0.5);
      doc.rect(marginX, y, usableW, bannerH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(15, 23, 42);
      const matchTag = emp.matchedStaff
        ? `Matched (${emp.matchMethod === 'ID' ? 'ID' : 'Name'})`
        : 'Unmatched in App';
      const bannerText = `Employee ID: ${emp.employeeId}  |  Order ID: ${emp.orderById}  |  Name: ${emp.name}  |  Dept: ${emp.department || '-'}  |  ${emp.shift || ''}`;
      doc.text(bannerText.slice(0, 155), marginX + 4, y + 8.8);
      doc.setFontSize(6);
      doc.setTextColor(emp.matchedStaff ? 22 : 153, emp.matchedStaff ? 101 : 27, emp.matchedStaff ? 52 : 27);
      doc.text(matchTag, pageW - marginX - 4, y + 8.8, { align: 'right' });

      const ryStatus = y + bannerH;
      const ryInOut = ryStatus + statusH;
      const ryWh = ryInOut + inOutH;
      const ryOt = ryWh + whH;
      const ryApp = ryOt + otH;

      // Outer box
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.45);
      doc.rect(marginX, ryStatus, usableW, bodyH, 'S');

      // Row Labels
      const drawRowLabel = (ry: number, rh: number, text: string, bold = false, bg?: [number, number, number]) => {
        if (bg) {
          doc.setFillColor(bg[0], bg[1], bg[2]);
          doc.rect(marginX, ry, labelW, rh, 'F');
        }
        doc.setDrawColor(148, 163, 184);
        doc.rect(marginX, ry, labelW, rh, 'S');
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(bold ? 6 : 5.6);
        doc.setTextColor(15, 23, 42);
        doc.text(text, marginX + labelW / 2, ry + rh / 2 + 2, { align: 'center' });
      };

      drawRowLabel(ryStatus, statusH, 'Status');
      drawRowLabel(ryInOut, inOutH, 'In/Out');
      drawRowLabel(ryWh, whH, 'WH');
      drawRowLabel(ryOt, otH, 'OT');
      drawRowLabel(ryApp, appH, 'App', true, [224, 242, 254]);

      // Day cells
      for (let d = 1; d <= 31; d += 1) {
        const cx = dayStartX + (d - 1) * dayW;
        const st = (emp.statusByDay[d] || '').trim();
        const stUp = st.toUpperCase();
        const isAfterCutoff = d > report.cutoffDay || d > report.daysInMonth;
        const isHoliday = stUp === 'H';

        // Status cell
        if (isAfterCutoff) {
          doc.setFillColor(241, 245, 249);
          doc.rect(cx, ryStatus, dayW, statusH, 'F');
        } else if (isHoliday) {
          doc.setFillColor(203, 213, 225);
          doc.rect(cx, ryStatus, dayW, statusH, 'F');
        } else if (stUp === 'AB' || stUp === 'ABH') {
          doc.setFillColor(254, 226, 226);
          doc.rect(cx, ryStatus, dayW, statusH, 'F');
        }
        doc.setDrawColor(148, 163, 184);
        doc.rect(cx, ryStatus, dayW, statusH, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.2);
        doc.setTextColor(
          stUp === 'AB' || stUp === 'ABH' ? 153 : 15,
          stUp === 'AB' || stUp === 'ABH' ? 27 : 23,
          stUp === 'AB' || stUp === 'ABH' ? 27 : 42
        );
        if (st && !isAfterCutoff) {
          doc.text(st, cx + dayW / 2, ryStatus + 8.5, { align: 'center' });
        }

        // In/Out cell
        if (isAfterCutoff) {
          doc.setFillColor(241, 245, 249);
          doc.rect(cx, ryInOut, dayW, inOutH, 'F');
        } else if (isHoliday) {
          doc.setFillColor(226, 232, 240);
          doc.rect(cx, ryInOut, dayW, inOutH, 'F');
        }
        doc.setDrawColor(148, 163, 184);
        doc.rect(cx, ryInOut, dayW, inOutH, 'S');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(4.9);
        doc.setTextColor(30, 41, 59);
        const inVal = emp.inByDay[d] || '';
        const outVal = emp.outByDay[d] || '';
        if (inVal) doc.text(inVal, cx + dayW / 2, ryInOut + 8.5, { align: 'center' });
        if (outVal) doc.text(outVal, cx + dayW / 2, ryInOut + 17, { align: 'center' });

        // WH cell
        if (isAfterCutoff) {
          doc.setFillColor(241, 245, 249);
          doc.rect(cx, ryWh, dayW, whH, 'F');
        }
        doc.setDrawColor(148, 163, 184);
        doc.rect(cx, ryWh, dayW, whH, 'S');
        doc.setFontSize(4.8);
        doc.setTextColor(30, 41, 59);
        if (!isAfterCutoff && emp.whByDay[d]) {
          doc.text(emp.whByDay[d], cx + dayW / 2, ryWh + 8, { align: 'center' });
        }

        // OT cell
        if (isAfterCutoff) {
          doc.setFillColor(241, 245, 249);
          doc.rect(cx, ryOt, dayW, otH, 'F');
        }
        doc.setDrawColor(148, 163, 184);
        doc.rect(cx, ryOt, dayW, otH, 'S');
        if (!isAfterCutoff && emp.otByDay[d]) {
          doc.text(emp.otByDay[d], cx + dayW / 2, ryOt + 8, { align: 'center' });
        }

        // App cell (Row 5)
        const appCode = emp.appByDay[d];
        if (isAfterCutoff) {
          doc.setFillColor(241, 245, 249);
          doc.rect(cx, ryApp, dayW, appH, 'F');
        } else if (appCode) {
          const meta = APP_CODE_META[appCode];
          doc.setFillColor(meta.fillRgb[0], meta.fillRgb[1], meta.fillRgb[2]);
          doc.rect(cx, ryApp, dayW, appH, 'F');
        } else {
          doc.setFillColor(248, 250, 252);
          doc.rect(cx, ryApp, dayW, appH, 'F');
        }
        doc.setDrawColor(148, 163, 184);
        doc.rect(cx, ryApp, dayW, appH, 'S');
        if (!isAfterCutoff && appCode) {
          const meta = APP_CODE_META[appCode];
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.4);
          doc.setTextColor(meta.textRgb[0], meta.textRgb[1], meta.textRgb[2]);
          doc.text(appCode, cx + dayW / 2, ryApp + 9.5, { align: 'center' });
        }
      }

      // Summary columns
      const drawSummaryBox = (x: number, w: number, ry: number, rh: number, text: string, bold = false) => {
        doc.setDrawColor(148, 163, 184);
        doc.rect(x, ry, w, rh, 'S');
        if (text) {
          doc.setFont('helvetica', bold ? 'bold' : 'normal');
          doc.setFontSize(5.4);
          doc.setTextColor(15, 23, 42);
          doc.text(text, x + w / 2, ry + rh / 2 + 2, { align: 'center' });
        }
      };

      drawSummaryBox(wdX, wdW, ryStatus, statusH, emp.wd, true);
      drawSummaryBox(ltX, ltW, ryStatus, statusH, emp.lt, true);
      drawSummaryBox(abX, abW, ryStatus, statusH, emp.ab, true);
      drawSummaryBox(totalX, totalW, ryStatus, statusH, '');

      drawSummaryBox(wdX, wdW, ryInOut, inOutH, '');
      drawSummaryBox(ltX, ltW, ryInOut, inOutH, '');
      drawSummaryBox(abX, abW, ryInOut, inOutH, '');
      drawSummaryBox(totalX, totalW, ryInOut, inOutH, '');

      drawSummaryBox(wdX, wdW, ryWh, whH, '');
      drawSummaryBox(ltX, ltW, ryWh, whH, '');
      drawSummaryBox(abX, abW, ryWh, whH, '');
      drawSummaryBox(totalX, totalW, ryWh, whH, emp.whTotal, true);

      drawSummaryBox(wdX, wdW, ryOt, otH, '');
      drawSummaryBox(ltX, ltW, ryOt, otH, '');
      drawSummaryBox(abX, abW, ryOt, otH, '');
      drawSummaryBox(totalX, totalW, ryOt, otH, emp.otTotal, true);

      drawSummaryBox(wdX, wdW, ryApp, appH, '');
      drawSummaryBox(ltX, ltW, ryApp, appH, '');
      drawSummaryBox(abX, abW, ryApp, appH, '');
      drawSummaryBox(totalX, totalW, ryApp, appH, '');

      // App Summary multi-line cell spanning all 5 rows
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(100, 116, 139);
      doc.rect(appSumX, ryStatus, appSumW, bodyH, 'FD');
      const activeCodes = APP_RECONCILE_CODES.filter((c) => emp.appSummary[c] > 0);
      doc.setFontSize(5.4);
      if (activeCodes.length === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        doc.text(emp.matchedStaff ? 'No flags' : '—', appSumX + appSumW / 2, ryStatus + bodyH / 2 + 2, {
          align: 'center',
        });
      } else {
        let sy = ryStatus + 9;
        for (const c of activeCodes) {
          const meta = APP_CODE_META[c];
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(meta.textRgb[0], meta.textRgb[1], meta.textRgb[2]);
          doc.text(`${c}: ${emp.appSummary[c]}`, appSumX + 5, sy);
          sy += 8.4;
          if (sy > ryStatus + bodyH - 2) break;
        }
      }

      y += bannerH + bodyH + 10;
    }

    drawPageFooter(pageNum);
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
