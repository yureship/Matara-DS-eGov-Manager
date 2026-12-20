import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { trText, type Lang } from './i18n.ts';
import type { LeaveRequest, StaffUser } from '../types/leave.ts';

export interface Podu190Row {
  id: string;
  from: string;
  to: string;
  annualVacDays: string;
  casVacDays: string;
  lapsedVacDays: string;
  commutedMths: string;
  commutedDays: string;
  halfPayMths: string;
  halfPayDays: string;
  noPayMths: string;
  noPayDays: string;
  reason: string;
}

export interface Podu190Totals {
  annualVacDays: number;
  casVacDays: number;
  lapsedVacDays: number;
  commutedMths: number;
  commutedDays: number;
  halfPayMths: number;
  halfPayDays: number;
  noPayMths: number;
  noPayDays: number;
}

export interface Podu190Ledger {
  officer: StaffUser;
  year: number;
  rows: Podu190Row[];
  totals: Podu190Totals;
  customSpecialNote: string;
  specialNote: string;
}

function fmtNum(val: number): string {
  if (!val) return '';
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

function splitMonthsAndDays(days: number): { mths: number; remDays: number } {
  if (!days || days <= 0) return { mths: 0, remDays: 0 };
  if (days >= 30) {
    const mths = Math.floor(days / 30);
    const remDays = Number((days % 30).toFixed(1));
    return { mths, remDays };
  }
  return { mths: 0, remDays: days };
}

export function buildPodu190Ledger(
  officer: StaffUser,
  requests: LeaveRequest[],
  year: number,
  lang: Lang = 'en'
): Podu190Ledger {
  const yearStr = String(year);
  const matching = requests
    .filter((r) => r.userId === officer.id && r.startDate.startsWith(yearStr) && r.status === 'APPROVED')
    .slice()
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.createdAt.localeCompare(b.createdAt));

  const totals: Podu190Totals = {
    annualVacDays: 0,
    casVacDays: 0,
    lapsedVacDays: 0,
    commutedMths: 0,
    commutedDays: 0,
    halfPayMths: 0,
    halfPayDays: 0,
    noPayMths: 0,
    noPayDays: 0,
  };

  const rows: Podu190Row[] = matching.map((r) => {
    const d = Number(r.workingDays || 0);
    const hasExplicitMthsDays =
      (r.durationMonths !== undefined && Number.isFinite(Number(r.durationMonths))) ||
      (r.durationDays !== undefined && Number.isFinite(Number(r.durationDays)));
    const resolveMthsDays = () =>
      hasExplicitMthsDays
        ? {
            mths: Math.max(0, Math.floor(Number(r.durationMonths || 0))),
            remDays: Math.max(0, Number(Number(r.durationDays || 0).toFixed(1))),
          }
        : splitMonthsAndDays(d);

    let annualVacDays = '';
    let casVacDays = '';
    let lapsedVacDays = '';
    let commutedMths = '';
    let commutedDays = '';
    let halfPayMths = '';
    let halfPayDays = '';
    let noPayMths = '';
    let noPayDays = '';

    const tags: string[] = [];

    if (r.leaveType === 'VACATION') {
      annualVacDays = fmtNum(d);
      totals.annualVacDays += d;
    } else if (r.leaveType === 'FOREIGN' || r.leaveType === 'LOCAL') {
      const label = r.leaveType === 'FOREIGN' ? 'Foreign Leave (විදේශීය)' : 'Local Leave (දේශීය)';
      if (r.balanceImpact === 'NO_PAY') {
        const sp = resolveMthsDays();
        noPayMths = sp.mths > 0 ? String(sp.mths) : '';
        noPayDays = sp.remDays > 0 || sp.mths > 0 ? (sp.remDays === 0 ? '0' : fmtNum(sp.remDays)) : '';
        totals.noPayMths += sp.mths;
        totals.noPayDays += sp.remDays;
        tags.push(`${label} · No-Pay (${sp.mths}m ${fmtNum(sp.remDays) || '0'}d)`);
      } else {
        annualVacDays = fmtNum(d);
        totals.annualVacDays += d;
        tags.push(`${label} · Vacation (${fmtNum(d)}d)`);
      }
    } else if (r.leaveType === 'CASUAL' || r.leaveType === 'HALF_DAY') {
      casVacDays = fmtNum(d);
      totals.casVacDays += d;
      if (r.leaveType === 'HALF_DAY') {
        tags.push(`Half Day${r.halfDaySession ? ` (${r.halfDaySession})` : ''}`);
      }
    } else if (r.leaveType === 'LAPSED') {
      lapsedVacDays = fmtNum(d);
      totals.lapsedVacDays += d;
    } else if (r.leaveType === 'MEDICAL') {
      const sp = resolveMthsDays();
      commutedMths = sp.mths > 0 ? String(sp.mths) : '';
      commutedDays = sp.remDays > 0 || sp.mths > 0 ? (sp.remDays === 0 ? '0' : fmtNum(sp.remDays)) : '';
      totals.commutedMths += sp.mths;
      totals.commutedDays += sp.remDays;
      if (r.medicalCertRef) {
        tags.push(`MC: ${r.medicalCertRef}`);
      }
    } else if (r.leaveType === 'HALF_PAY') {
      const sp = resolveMthsDays();
      halfPayMths = sp.mths > 0 ? String(sp.mths) : '';
      halfPayDays = sp.remDays > 0 || sp.mths > 0 ? (sp.remDays === 0 ? '0' : fmtNum(sp.remDays)) : '';
      totals.halfPayMths += sp.mths;
      totals.halfPayDays += sp.remDays;
    } else if (r.leaveType === 'NO_PAY') {
      const sp = resolveMthsDays();
      noPayMths = sp.mths > 0 ? String(sp.mths) : '';
      noPayDays = sp.remDays > 0 || sp.mths > 0 ? (sp.remDays === 0 ? '0' : fmtNum(sp.remDays)) : '';
      totals.noPayMths += sp.mths;
      totals.noPayDays += sp.remDays;
    } else if (r.leaveType === 'SHORT_LEAVE') {
      tags.push(`Short Leave${r.shortLeaveSlot ? ` (${r.shortLeaveSlot})` : ''}`);
    } else if (r.leaveType === 'DUTY') {
      tags.push(`Duty Leave (${fmtNum(d)}d)`);
    } else if (r.leaveType === 'LIEU') {
      tags.push(`Lieu Leave (${fmtNum(d)}d)`);
    } else if (r.leaveType === 'MATERNITY' || r.leaveType === 'PATERNITY') {
      tags.push(`${r.leaveType === 'MATERNITY' ? 'Maternity' : 'Paternity'} Leave (${fmtNum(d)}d)`);
    }

    if (r.halfDayEdge === 'START_AFTERNOON') {
      tags.push('Starts Afternoon (-0.5d)');
    } else if (r.halfDayEdge === 'END_MORNING') {
      tags.push('Reports Afternoon on Return Date (-0.5d)');
    }

    const prefix = tags.length > 0 ? `[${tags.join(' · ')}] ` : '';
    const translatedReason = trText(r.reason || '', lang);
    const reason = `${prefix}${translatedReason}`.trim();

    return {
      id: r.id,
      from: r.startDate,
      to: r.endDate,
      annualVacDays,
      casVacDays,
      lapsedVacDays,
      commutedMths,
      commutedDays,
      halfPayMths,
      halfPayDays,
      noPayMths,
      noPayDays,
      reason,
    };
  });

  if (totals.commutedDays >= 30) {
    totals.commutedMths += Math.floor(totals.commutedDays / 30);
    totals.commutedDays = Number((totals.commutedDays % 30).toFixed(1));
  }
  if (totals.halfPayDays >= 30) {
    totals.halfPayMths += Math.floor(totals.halfPayDays / 30);
    totals.halfPayDays = Number((totals.halfPayDays % 30).toFixed(1));
  }
  if (totals.noPayDays >= 30) {
    totals.noPayMths += Math.floor(totals.noPayDays / 30);
    totals.noPayDays = Number((totals.noPayDays % 30).toFixed(1));
  }

  const rawSpecialNote = (officer.specialNotes?.[yearStr] || '').trim();
  const customSpecialNote = rawSpecialNote ? trText(rawSpecialNote, lang) : '';

  return {
    officer,
    year,
    rows,
    totals,
    customSpecialNote,
    specialNote: customSpecialNote,
  };
}

export const PODU190_ROWS_PER_PAGE = 26;

export function paginatePodu190Rows(
  rows: Podu190Row[],
  rowsPerPage: number = PODU190_ROWS_PER_PAGE
): Podu190Row[][] {
  const safePerPage = Math.max(1, Math.floor(rowsPerPage));
  if (rows.length === 0) return [[]];
  const pages: Podu190Row[][] = [];
  for (let i = 0; i < rows.length; i += safePerPage) {
    pages.push(rows.slice(i, i + safePerPage));
  }
  return pages;
}

const THIN_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const CELL_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
};
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };

const FONT_NAME = 'Noto Sans Sinhala';

function run(text: string, opts?: { bold?: boolean; size?: number; italics?: boolean }): TextRun {
  return new TextRun({
    text,
    bold: opts?.bold ?? false,
    italics: opts?.italics ?? false,
    size: opts?.size ?? 17, // 8.5pt
    font: FONT_NAME,
    color: '000000',
  });
}

function headerCell(
  lines: { text: string; bold?: boolean; size?: number }[],
  opts?: { rowSpan?: number; columnSpan?: number; widthPct?: number }
): TableCell {
  return new TableCell({
    rowSpan: opts?.rowSpan,
    columnSpan: opts?.columnSpan,
    verticalAlign: VerticalAlign.CENTER,
    borders: CELL_BORDERS,
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    margins: { top: 40, bottom: 40, left: 40, right: 40 },
    children: lines.map(
      (l) =>
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 15, line: 210 },
          children: [run(l.text, { bold: l.bold ?? true, size: l.size ?? 15 })],
        })
    ),
  });
}

function dataCell(
  text: string,
  opts?: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; bold?: boolean; widthPct?: number }
): TableCell {
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    borders: CELL_BORDERS,
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    margins: { top: 38, bottom: 38, left: 45, right: 45 },
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.CENTER,
        spacing: { before: 0, after: 0, line: 215 },
        children: [run(text || ' ', { bold: opts?.bold ?? false, size: 16 })],
      }),
    ],
  });
}

function buildOfficerPageDocxChildren(
  ledger: Podu190Ledger,
  pageRows: Podu190Row[],
  pageIndex: number,
  totalPages: number,
  rowsPerPage: number,
  lang: Lang
): (Paragraph | Table)[] {
  const { officer, rows, totals, customSpecialNote } = ledger;
  const isFirstPage = pageIndex === 0;
  const isLastPage = pageIndex === totalPages - 1;

  // Top-right "190 පොදු ආකෘති පත්‍රය" box (plus subtle page indicator when overflowed)
  const formTagTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  run(
                    totalPages > 1 ? `පිටුව ${pageIndex + 1} / ${totalPages} (Page ${pageIndex + 1} of ${totalPages})` : ' ',
                    { size: 15 }
                  ),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            borders: CELL_BORDERS,
            margins: { top: 45, bottom: 45, left: 90, right: 90 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [run('190 පොදු ආකෘති පත්‍රය', { bold: true, size: 17 })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const titleSi = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 20 },
    children: [run('නිවාඩු ලේඛනය', { bold: true, size: 28 })],
  });

  const titleEn = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 120 },
    children: [run('LEAVE REGISTER', { bold: true, size: 24 })],
  });

  // Officer metadata block (Name, Date of First Appointment, Designation — matching Form 190)
  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 54, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            margins: { top: 15, bottom: 35, left: 0, right: 140 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 25 },
                children: [run('නම (Name)', { size: 18 })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 35 },
                border: { bottom: { style: BorderStyle.DOTTED, size: 6, color: '333333' } },
                children: [run(officer.fullName, { bold: true, size: 18 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 46, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            margins: { top: 15, bottom: 35, left: 80, right: 0 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 25 },
                children: [run('පත්වීම් දිනය (Date of First Appointment)', { size: 18 })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 35 },
                border: { bottom: { style: BorderStyle.DOTTED, size: 6, color: '333333' } },
                children: [run(officer.appointmentDate || ' ', { bold: true, size: 18 })],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            width: { size: 54, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            margins: { top: 15, bottom: 80, left: 0, right: 140 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 25 },
                children: [run('තනතුර (Designation)', { size: 18 })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 35 },
                border: { bottom: { style: BorderStyle.DOTTED, size: 6, color: '333333' } },
                children: [run(trText(officer.designation, lang), { size: 18 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 46, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            margins: { top: 15, bottom: 80, left: 80, right: 0 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [run(' ')],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 12-column percentages matching official Legal Form 190 proportions
  const colWidths = [9, 9, 6.5, 6.5, 6.5, 5.5, 5.5, 5.5, 5.5, 5.5, 5.5, 29.5];

  const headerRow1 = new TableRow({
    tableHeader: true,
    children: [
      headerCell([{ text: 'කවදා සිට' }, { text: 'From' }], { rowSpan: 3, widthPct: colWidths[0] }),
      headerCell([{ text: 'කවදා තෙක්ද' }, { text: 'To' }], { rowSpan: 3, widthPct: colWidths[1] }),
      headerCell([{ text: 'සම්පූර්ණ පඩි පිට' }, { text: 'FULL PAY' }], { columnSpan: 3, widthPct: 19.5 }),
      headerCell([{ text: 'පරිවර්තිත පඩි' }, { text: 'භාග නිවාඩු' }, { text: 'Commuted Half Pay' }], {
        rowSpan: 2,
        columnSpan: 2,
        widthPct: 11,
      }),
      headerCell([{ text: 'පඩි භාග' }, { text: 'Half Pay' }], { columnSpan: 2, widthPct: 11 }),
      headerCell([{ text: 'පඩි රහිත' }, { text: 'No Pay' }], { columnSpan: 2, widthPct: 11 }),
      headerCell(
        [
          { text: 'නිවාඩු දීමට හේතුව නොහොත්' },
          { text: 'අසනීපයේ ස්වභාවය' },
          { text: 'Reason for Leave or Nature of Sickness' },
        ],
        { rowSpan: 3, widthPct: colWidths[11] }
      ),
    ],
  });

  const vacHeaderLines = isFirstPage
    ? [{ text: 'විවේක' }, { text: 'Vac.' }]
    : [{ text: 'වාර්ෂික' }, { text: 'Annual Vac.' }];

  const headerRow2 = new TableRow({
    tableHeader: true,
    children: [
      headerCell([{ text: 'අනියම්' }, { text: 'Cas. Vac.' }], { widthPct: colWidths[2] }),
      headerCell(vacHeaderLines, { widthPct: colWidths[3] }),
      headerCell([{ text: 'ඉකුත් විවේක' }, { text: 'Lapsed Vac.' }], { widthPct: colWidths[4] }),
      headerCell([{ text: 'මාස' }, { text: 'Mths.' }], { columnSpan: 2, widthPct: 11 }),
      headerCell([{ text: 'මාස' }, { text: 'Mths.' }], { columnSpan: 2, widthPct: 11 }),
    ],
  });

  const headerRow3 = new TableRow({
    tableHeader: true,
    children: [
      headerCell([{ text: 'දින' }, { text: 'Days' }], { widthPct: colWidths[2] }),
      headerCell([{ text: 'දින' }, { text: 'Days' }], { widthPct: colWidths[3] }),
      headerCell([{ text: 'දින' }, { text: 'Days' }], { widthPct: colWidths[4] }),
      headerCell([{ text: 'මාස' }, { text: 'Mths.' }], { widthPct: colWidths[5] }),
      headerCell([{ text: 'දින' }, { text: 'Days' }], { widthPct: colWidths[6] }),
      headerCell([{ text: 'මාස' }, { text: 'Mths.' }], { widthPct: colWidths[7] }),
      headerCell([{ text: 'දින' }, { text: 'Days' }], { widthPct: colWidths[8] }),
      headerCell([{ text: 'මාස' }, { text: 'Mths.' }], { widthPct: colWidths[9] }),
      headerCell([{ text: 'දින' }, { text: 'Days' }], { widthPct: colWidths[10] }),
    ],
  });

  const bodyRows: TableRow[] = pageRows.map(
    (r) =>
      new TableRow({
        children: [
          dataCell(r.from, { widthPct: colWidths[0] }),
          dataCell(r.to, { widthPct: colWidths[1] }),
          dataCell(r.casVacDays, { widthPct: colWidths[2] }),
          dataCell(r.annualVacDays, { widthPct: colWidths[3] }),
          dataCell(r.lapsedVacDays, { widthPct: colWidths[4] }),
          dataCell(r.commutedMths, { widthPct: colWidths[5] }),
          dataCell(r.commutedDays, { widthPct: colWidths[6] }),
          dataCell(r.halfPayMths, { widthPct: colWidths[7] }),
          dataCell(r.halfPayDays, { widthPct: colWidths[8] }),
          dataCell(r.noPayMths, { widthPct: colWidths[9] }),
          dataCell(r.noPayDays, { widthPct: colWidths[10] }),
          dataCell(r.reason, { align: AlignmentType.LEFT, widthPct: colWidths[11] }),
        ],
      })
  );

  const blankRowsNeeded = Math.max(0, rowsPerPage - pageRows.length);
  for (let i = 0; i < blankRowsNeeded; i++) {
    bodyRows.push(
      new TableRow({
        children: colWidths.map((w) => dataCell(' ', { widthPct: w })),
      })
    );
  }

  const tableRows: TableRow[] = [headerRow1, headerRow2, headerRow3, ...bodyRows];

  if (isLastPage && rows.length > 0) {
    tableRows.push(
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 2,
            verticalAlign: VerticalAlign.CENTER,
            borders: CELL_BORDERS,
            margins: { top: 45, bottom: 45, left: 60, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [run('එකතුව / Total', { bold: true, size: 16 })],
              }),
            ],
          }),
          dataCell(fmtNum(totals.casVacDays), { bold: true, widthPct: colWidths[2] }),
          dataCell(fmtNum(totals.annualVacDays), { bold: true, widthPct: colWidths[3] }),
          dataCell(fmtNum(totals.lapsedVacDays), { bold: true, widthPct: colWidths[4] }),
          dataCell(totals.commutedMths ? String(totals.commutedMths) : '', { bold: true, widthPct: colWidths[5] }),
          dataCell(fmtNum(totals.commutedDays), { bold: true, widthPct: colWidths[6] }),
          dataCell(totals.halfPayMths ? String(totals.halfPayMths) : '', { bold: true, widthPct: colWidths[7] }),
          dataCell(fmtNum(totals.halfPayDays), { bold: true, widthPct: colWidths[8] }),
          dataCell(totals.noPayMths ? String(totals.noPayMths) : '', { bold: true, widthPct: colWidths[9] }),
          dataCell(fmtNum(totals.noPayDays), { bold: true, widthPct: colWidths[10] }),
          dataCell(' ', { align: AlignmentType.LEFT, widthPct: colWidths[11] }),
        ],
      })
    );
  }

  const ledgerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: tableRows,
  });

  const nbNoteSi = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 90, after: 15 },
    children: [run('සටහන: වර්ෂය අවසානයේ එක් එක් තීරුවේ එකතුව ගණනය කළ යුතුය.', { size: 16 })],
  });

  const nbNoteEn = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 80 },
    children: [run('N.B. - The columns should be totalled at the end of each year.', { size: 16 })],
  });

  const children: (Paragraph | Table)[] = [
    formTagTable,
    titleSi,
    titleEn,
    metaTable,
    ledgerTable,
    nbNoteSi,
    nbNoteEn,
  ];

  if (isLastPage) {
    children.push(
      new Paragraph({
        spacing: { before: 30, after: 50 },
        children: customSpecialNote
          ? [
              run('විශේෂ සටහන් (Special Note): ', { bold: true, size: 17 }),
              run(customSpecialNote, { size: 17 }),
            ]
          : [run('විශේෂ සටහන් (Special Note)', { size: 17 })],
      })
    );
  }

  return children;
}

function buildOfficerDocxChildren(
  ledger: Podu190Ledger,
  rowsPerPage = PODU190_ROWS_PER_PAGE,
  lang: Lang = 'en'
): (Paragraph | Table)[] {
  const pages = paginatePodu190Rows(ledger.rows, rowsPerPage);
  const children: (Paragraph | Table)[] = [];
  pages.forEach((pageRows, pageIdx) => {
    children.push(
      ...buildOfficerPageDocxChildren(ledger, pageRows, pageIdx, pages.length, rowsPerPage, lang)
    );
    if (pageIdx < pages.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });
  return children;
}

export async function downloadPodu190Docx(
  officers: StaffUser[],
  requests: LeaveRequest[],
  year: number,
  filename: string,
  lang: Lang = 'en'
): Promise<void> {
  if (officers.length === 0) return;

  const allChildren: (Paragraph | Table)[] = [];
  officers.forEach((officer, idx) => {
    const ledger = buildPodu190Ledger(officer, requests, year, lang);
    allChildren.push(...buildOfficerDocxChildren(ledger, PODU190_ROWS_PER_PAGE, lang));
    if (idx < officers.length - 1) {
      allChildren.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            // US Legal Portrait: 8.5 in x 14 in (1 inch = 1440 twips)
            size: {
              width: 12240,
              height: 20160,
            },
            margin: {
              top: 560,
              right: 580,
              bottom: 560,
              left: 580,
            },
          },
        },
        children: allChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
