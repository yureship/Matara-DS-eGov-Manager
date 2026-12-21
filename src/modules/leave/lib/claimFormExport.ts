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
  WidthType,
} from 'docx';
import { trText, type Lang } from './i18n.ts';
import type { General177Claim } from '../types/leave.ts';

const FONT_FAMILY = 'Iskoola Pota';
const BORDER_HEX = '1E293B';
const HEADER_SHADE = 'F1F5F9';

const borders = {
  top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
  left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
  right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
};

function fmtMoney(val?: number): string {
  return Number(val || 0).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatHrsMinsText(decimalHours?: number): string {
  const n = Number(decimalHours || 0);
  if (!Number.isFinite(n) || n <= 0) return '0h 00m';
  const totalMins = Math.round(n * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function cleanTimeDisplay(val?: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${String(val.getHours()).padStart(2, '0')}:${String(val.getMinutes()).padStart(2, '0')}`;
  }
  const raw = String(val).trim();
  if (!raw) return '';
  const clean = raw.replace(/GMT[+-]\d{4}/gi, '');
  const exact = clean.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (exact) {
    return `${String(Number(exact[1])).padStart(2, '0')}:${exact[2]}`;
  }
  if (/1899|1900|GMT|UTC|^\d{4}-\d{2}-\d{2}T/i.test(raw)) {
    const embedded = clean.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);
    if (embedded) {
      return `${String(Number(embedded[1])).padStart(2, '0')}:${embedded[2]}`;
    }
  }
  return '';
}

function tRun(text: string, opts: { bold?: boolean; size?: number; italic?: boolean } = {}): TextRun {
  return new TextRun({
    text,
    font: FONT_FAMILY,
    size: opts.size ?? 19,
    bold: opts.bold ?? false,
    italics: opts.italic ?? false,
    color: '0F172A',
  });
}

function cell(
  text: string,
  opts: {
    bold?: boolean;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    shade?: string;
    colSpan?: number;
    widthPct?: number;
  } = {}
): TableCell {
  return new TableCell({
    borders,
    columnSpan: opts.colSpan,
    width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.shade ? { fill: opts.shade } : undefined,
    margins: { top: 70, bottom: 70, left: 90, right: 90 },
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        children: [tRun(text, { bold: opts.bold, size: opts.size ?? 18 })],
      }),
    ],
  });
}

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadGeneral177Docx(claim: General177Claim, lang: Lang = 'si'): Promise<string> {
  const netPayable = claim.netPayableAmount ?? claim.passedAmount ?? claim.totalClaimedAmount;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [tRun(`පොදු 177 (General 177) · Ref: ${claim.refNumber}`, { bold: true, size: 18 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [
              tRun('සාමාන්‍ය රාජකාරී ගමන් වියදම් ඉල්ලීම් ආකෘති පත්‍රය', { bold: true, size: 24 }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 140 },
            children: [
              tRun(
                `TRAVELLING EXPENSE CLAIM FORM (GENERAL 177) — මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · Month: ${claim.claimMonth}`,
                { bold: true, size: 18 }
              ),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                children: [
                  cell(`නිලධාරියාගේ නම / Name: ${claim.employeeName}`, { widthPct: 50 }),
                  cell(`Staff ID / NIC: ${claim.employeeCode || '—'} / ${claim.nic}`, { widthPct: 50 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(`තනතුර / Designation: ${trText(claim.designation, lang)}`, { widthPct: 50 }),
                  cell(`අංශය / Division: ${trText(claim.division, lang)}`, { widthPct: 50 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(`මූලස්ථානය / HQ: ${claim.headquarters} · Scale: ${claim.salaryScale || '—'}`, { widthPct: 50 }),
                  cell(
                    `ප්‍රවාහන මාධ්‍යය / Mode: ${claim.vehicleType}${claim.vehicleRegNo ? ` (${claim.vehicleRegNo})` : ''}`,
                    { widthPct: 50 }
                  ),
                ],
              }),
            ],
          }),
          new Paragraph({ text: '', spacing: { after: 120 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  cell('දිනය / Date', { bold: true, shade: HEADER_SHADE, widthPct: 12 }),
                  cell('වේලාවන් / Hours', { bold: true, shade: HEADER_SHADE, widthPct: 16 }),
                  cell('සිට → දක්වා හා රාජකාරිය', { bold: true, shade: HEADER_SHADE, widthPct: 26 }),
                  cell('දුර (km)', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 8 }),
                  cell('ගාස්තු', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 9 }),
                  cell('දෛනික', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 9 }),
                  cell('නවාතැන්/වෙනත්', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 10 }),
                  cell('මුළු මුදල (Rs.)', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 10 }),
                ],
              }),
              ...claim.items.map(
                (it) =>
                  new TableRow({
                    children: [
                      cell(
                        it.adjustedDate && it.adjustedDate !== it.dutyDate
                          ? `${it.adjustedDate}\n(Orig: ${it.dutyDate})`
                          : it.dutyDate,
                        { size: 16 }
                      ),
                      cell(
                        `Arr:${cleanTimeDisplay(it.adjustedArrivalTime || it.officeArrivalTime) || '—'}\nOut:${cleanTimeDisplay(it.adjustedOutTime || it.outTime) || it.outTime}\nEnd:${cleanTimeDisplay(it.adjustedServiceEndTime || it.adjustedInTime || it.serviceEndTime || it.inTime) || '—'}\n(${formatHrsMinsText(it.adjustedFieldHours ?? it.fieldHours)})`,
                        { size: 15 }
                      ),
                      cell(`${it.fromPlace} → ${it.toPlace}\n${it.purpose}`, { size: 16 }),
                      cell(String(it.distanceKm || 0), { align: AlignmentType.RIGHT, size: 16 }),
                      cell(fmtMoney(it.passedFareAmount ?? it.fareAmount), { align: AlignmentType.RIGHT, size: 16 }),
                      cell(fmtMoney(it.passedSubsistenceAmount ?? it.subsistenceAmount), {
                        align: AlignmentType.RIGHT,
                        size: 16,
                      }),
                      cell(
                        fmtMoney(
                          Number(it.passedLodgingAmount ?? it.lodgingAmount ?? 0) +
                            Number(it.passedOtherExpenses ?? it.otherExpenses ?? 0)
                        ),
                        { align: AlignmentType.RIGHT, size: 16 }
                      ),
                      cell(fmtMoney(it.passedAmount ?? it.rowTotal), {
                        bold: true,
                        align: AlignmentType.RIGHT,
                        size: 16,
                      }),
                    ],
                  })
              ),
              new TableRow({
                children: [
                  cell('මුළු ඉල්ලූ / අනුමත මුදල (TOTAL)', { bold: true, colSpan: 7, align: AlignmentType.RIGHT, shade: HEADER_SHADE }),
                  cell(
                    `Rs. ${fmtMoney(netPayable)}`,
                    { bold: true, align: AlignmentType.RIGHT, shade: HEADER_SHADE }
                  ),
                ],
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 140, after: 140 },
            children: [tRun(claim.declarationNote || '', { italic: true, size: 17 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                children: [
                  cell(`Claimant:\n${claim.employeeName}`, { align: AlignmentType.CENTER, size: 16 }),
                  cell(`1. Check By:\n${claim.checkedByName || 'Pending'}`, { align: AlignmentType.CENTER, size: 16 }),
                  cell(`2. Pay Recommend:\n${claim.payRecommendedByName || 'Pending'}`, {
                    align: AlignmentType.CENTER,
                    size: 16,
                  }),
                  cell(`3. Pay Approve:\n${claim.gen177ApprovedByName || 'Pending'}`, {
                    align: AlignmentType.CENTER,
                    size: 16,
                  }),
                  cell(
                    `4/5. Accounts & Acct:\n${claim.payApprovedByName || claim.accountsCheckByName || 'Pending'}`,
                    { align: AlignmentType.CENTER, size: 16 }
                  ),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeRef = claim.refNumber.replace(/[^A-Za-z0-9_-]+/g, '_');
  const fileName = `General_177_${safeRef}_${claim.claimMonth}.docx`;
  triggerDownload(blob, fileName);
  return fileName;
}

export async function downloadGeneral35ADocx(claim: General177Claim, lang: Lang = 'si'): Promise<string> {
  const otRows = claim.overtimeItems || [];
  const netPayable = claim.netPayableAmount ?? claim.passedAmount ?? claim.totalClaimedAmount;
  const totalOtHours = otRows.reduce((s, o) => s + Number(o.adjustedHours ?? o.overtimeHours ?? 0), 0);
  const firstRate = otRows[0]?.adjustedHourlyRate ?? otRows[0]?.hourlyRate ?? claim.overtimeHourlyRate ?? 0;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 680, bottom: 680, left: 680, right: 680 },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              tRun('පොදු 35 අ / பொது 35 அ / General 35 a (A4* S.T. & E.) 1/76', { bold: true, size: 18 }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 100 },
            children: [
              tRun('අතිකාල දීමනා වවුචරය · OVERTIME VOUCHER (GENERAL 35A)', { bold: true, size: 24 }),
            ],
          }),
          new Paragraph({
            spacing: { after: 60 },
            children: [
              tRun(`අ. බලය දීම / A. Authorisation · Ref: ${claim.refNumber} · Month: ${claim.claimMonth}`, {
                bold: true,
                size: 19,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                children: [
                  cell(`1.(අ) ඉල්ලුම්කරුගේ නම / Name of Claimant:\n${claim.employeeName} (${claim.employeeCode || claim.nic})`, { widthPct: 55 }),
                  cell(`1.(ආ) පදවි නාමය / Designation:\n${trText(claim.designation, lang)}`, { widthPct: 45 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(`2. සේවා ස්ථානයේ නම / Place of Work:\n${claim.headquarters || 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය'}`, { widthPct: 55 }),
                  cell(`3. ගෙවීම් ඒකකය / Pay Unit:\n${trText(claim.division, lang)}`, { widthPct: 45 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(`4. මාසික වැටුප රු. / Salary per month Rs.:\n${claim.basicSalary ? fmtMoney(claim.basicSalary) : '—'} (${claim.salaryScale || '—'})`, { widthPct: 55 }),
                  cell(`5. පැයකට අතිකාල ගාස්තු රු. / Overtime Rate per hour Rs.:\nRs. ${fmtMoney(firstRate)}`, { widthPct: 45 }),
                ],
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 120, after: 60 },
            children: [
              tRun('ආ. අනුමැතිය / B. Approval — 7. අවසන් කර ඇති අතිකාල වැඩ පිළිබඳ විස්තර / Details of overtime work done', {
                bold: true,
                size: 19,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  cell('(අ/a) දිනය / Date', { bold: true, shade: HEADER_SHADE, widthPct: 14 }),
                  cell('(ආ/b) වේලාව / Time\nFrom — To', { bold: true, shade: HEADER_SHADE, widthPct: 18 }),
                  cell('(ඇ/c) පැය ගණන / No. of hours', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 16 }),
                  cell('(ඈ/d) වැඩ විස්තරය / Description of Work', { bold: true, shade: HEADER_SHADE, widthPct: 28 }),
                  cell('Rate & Claimed (Rs.)', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 12 }),
                  cell('Passed (Rs.)', { bold: true, shade: HEADER_SHADE, align: AlignmentType.RIGHT, widthPct: 12 }),
                ],
              }),
              ...otRows.map((ot) => {
                const hrs = ot.adjustedHours ?? ot.overtimeHours;
                const rate = ot.adjustedHourlyRate ?? ot.hourlyRate;
                return new TableRow({
                  children: [
                    cell(
                      ot.adjustedDate && ot.adjustedDate !== ot.dutyDate
                        ? `${ot.adjustedDate}\n(Orig: ${ot.dutyDate || ''})`
                        : ot.dutyDate || '',
                      { size: 16 }
                    ),
                    cell(`${cleanTimeDisplay(ot.adjustedInTime || ot.inTime) || ot.inTime} – ${cleanTimeDisplay(ot.adjustedOutTime || ot.outTime) || ot.outTime}`, { size: 16 }),
                    cell(`${hrs}h (${formatHrsMinsText(hrs)})`, { align: AlignmentType.RIGHT, size: 16 }),
                    cell(ot.purpose + (ot.accountsRemark ? `\n[${ot.accountsRemark}]` : ''), { size: 16 }),
                    cell(`@${fmtMoney(rate)}\n${fmtMoney(ot.claimedAmount)}`, { align: AlignmentType.RIGHT, size: 16 }),
                    cell(fmtMoney(ot.passedAmount ?? ot.claimedAmount), { bold: true, align: AlignmentType.RIGHT, size: 16 }),
                  ],
                });
              }),
              ...claim.items.map((it) =>
                new TableRow({
                  children: [
                    cell(it.adjustedDate || it.dutyDate, { size: 16 }),
                    cell(`${cleanTimeDisplay(it.adjustedOutTime || it.outTime) || it.outTime} – ${cleanTimeDisplay(it.adjustedInTime || it.serviceEndTime) || '—'}`, { size: 16 }),
                    cell(formatHrsMinsText(it.adjustedFieldHours ?? it.fieldHours), { align: AlignmentType.RIGHT, size: 16 }),
                    cell(`Field: ${it.fromPlace} → ${it.toPlace} (${it.purpose})`, { size: 16 }),
                    cell(fmtMoney(it.rowTotal), { align: AlignmentType.RIGHT, size: 16 }),
                    cell(fmtMoney(it.passedAmount ?? it.rowTotal), { bold: true, align: AlignmentType.RIGHT, size: 16 }),
                  ],
                })
              ),
              new TableRow({
                children: [
                  cell('එකතුව / Total', { bold: true, colSpan: 2, shade: HEADER_SHADE }),
                  cell(`${totalOtHours.toFixed(2)}h (${formatHrsMinsText(totalOtHours)})`, {
                    bold: true,
                    align: AlignmentType.RIGHT,
                    shade: HEADER_SHADE,
                  }),
                  cell('8. ඉල්ලා ඇති මුදල / Amount Claimed', { bold: true, shade: HEADER_SHADE }),
                  cell(`Rs. ${fmtMoney(claim.originalTotalClaimedAmount ?? claim.totalClaimedAmount)}`, {
                    bold: true,
                    align: AlignmentType.RIGHT,
                    shade: HEADER_SHADE,
                  }),
                  cell(`Rs. ${fmtMoney(netPayable)}`, { bold: true, align: AlignmentType.RIGHT, shade: HEADER_SHADE }),
                ],
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 100, after: 80 },
            children: [
              tRun(
                'නියමිත ලෙස හා සාධාරණ ලෙස අතිකාල ඉපැයූ බවට මම පෞද්ගලිකව සෑහීමට පත්වෙමි. / I am personally satisfied that the overtime has been actually and fairly earned.',
                { italic: true, size: 16 }
              ),
            ],
          }),
          new Paragraph({ children: [new PageBreak()] }),
          new Paragraph({
            spacing: { after: 80 },
            children: [tRun('ඇ. ගෙවීම / C. Payment (පොදු 35 අ — Page 2)', { bold: true, size: 21 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                children: [
                  cell('10. දෙපාර්තමේන්තුව / Department: මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය', { widthPct: 50 }),
                  cell(`11. වවුචර් අංකය / Voucher No.: ${claim.voucherNo || claim.refNumber}\nදිනය / Date: ${claim.voucherDate || claim.claimMonth}`, { widthPct: 50 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(`12. ගෙවීමට බලය / Authority for Payment (Ref): ${claim.refNumber}`, { widthPct: 50 }),
                  cell(`13. වැය වර්ගීකරණය / Vote Head: ${claim.voteHead || '—'}`, { widthPct: 50 }),
                ],
              }),
              new TableRow({
                children: [
                  cell(`14. අඩු කිරීම් / Deductions: Rs. ${fmtMoney(claim.deductionsAmount || 0)}`, { widthPct: 50 }),
                  cell(`15. ගෙවිය යුතු ශුද්ධ මුදල / Net Amount Payable: Rs. ${fmtMoney(netPayable)}`, {
                    bold: true,
                    widthPct: 50,
                    shade: HEADER_SHADE,
                  }),
                ],
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 120, after: 120 },
            children: [
              tRun(
                `17. I certify from personal knowledge that the above services were duly authorized and performed and that payment of Rs. ${fmtMoney(netPayable)} is fair and reasonable.`,
                { italic: true, size: 17 }
              ),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                children: [
                  cell(`1. Check By (Claim):\n${claim.checkedByName || 'Pending'}`, { align: AlignmentType.CENTER, size: 16 }),
                  cell(`2. Pay Recommend:\n${claim.payRecommendedByName || 'Pending'}`, { align: AlignmentType.CENTER, size: 16 }),
                  cell(`3. Pay Approve:\n${claim.gen177ApprovedByName || 'Pending'}`, { align: AlignmentType.CENTER, size: 16 }),
                  cell(
                    `4. Accounts Check By:\n${claim.accountsCheckByName || claim.paymentPreparedByName || 'Pending'}`,
                    { align: AlignmentType.CENTER, size: 16 }
                  ),
                  cell(`5. Accountant Approve:\n${claim.payApprovedByName || 'Pending'}`, {
                    align: AlignmentType.CENTER,
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeRef = (claim.voucherNo || claim.refNumber).replace(/[^A-Za-z0-9_-]+/g, '_');
  const fileName = `General_35A_${safeRef}_${claim.claimMonth}.docx`;
  triggerDownload(blob, fileName);
  return fileName;
}
