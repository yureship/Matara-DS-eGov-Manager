import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

if (pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export async function extractPdfTextLines(file: File, maxPages = 10): Promise<{
  fullText: string;
  lines: string[];
  pageCount: number;
}> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const count = Math.min(pdf.numPages, maxPages);
  const lines: string[] = [];

  for (let p = 1; p <= count; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    let currentY: number | null = null;
    let buf: string[] = [];

    const flush = () => {
      const joined = buf.join(' ').replace(/\s+/g, ' ').trim();
      if (joined) lines.push(joined);
      buf = [];
    };

    for (const item of content.items as Array<{ str?: string; transform?: number[] }>) {
      const str = String(item.str || '').trim();
      if (!str) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5] / 4) : null;
      if (currentY !== null && y !== null && Math.abs(y - currentY) > 1) {
        flush();
      }
      buf.push(str);
      currentY = y;
    }
    flush();
  }

  return {
    fullText: lines.join('\n'),
    lines,
    pageCount: pdf.numPages,
  };
}

function normalizeIsoDate(raw: string): string {
  const s = raw.trim();
  const iso = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const y = dmy[3];
    const m = b > 12 ? a : b;
    const d = b > 12 ? b : a;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return '';
}

function findValueByLabels(lines: string[], fullText: string, labels: RegExp[]): string {
  for (const labelRe of labels) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(labelRe);
      if (match) {
        const after = line.slice((match.index || 0) + match[0].length).replace(/^[\s:;,\-–—]+/, '').trim();
        if (after && after.length >= 2) return after.slice(0, 180);
        const nextLine = (lines[i + 1] || '').trim();
        if (nextLine && nextLine.length >= 2 && !nextLine.endsWith(':')) {
          return nextLine.slice(0, 180);
        }
      }
    }
    const textMatch = fullText.match(new RegExp(`${labelRe.source}\\s*[:\\-–—]?\\s*([^\\n]{2,180})`, 'i'));
    if (textMatch?.[1]) return textMatch[1].trim().slice(0, 180);
  }
  return '';
}

export interface ParsedOfficialFileFields {
  fileNumber?: string;
  fileName?: string;
  subject?: string;
  openDate?: string;
  divisionHint?: string;
  summary?: string;
  rawLineCount: number;
  pageCount: number;
}

export function parseOfficialFileFromText(
  lines: string[],
  fullText: string,
  fileNameFallback: string,
  pageCount: number
): ParsedOfficialFileFields {
  const fileNoMatch =
    findValueByLabels(lines, fullText, [
      /file\s*(?:no|number|ref)\.?/i,
      /ref(?:erence)?\s*(?:no|number)\.?/i,
      /my\s*no\.?/i,
      /ගොනු\s*අංකය/i,
      /ලිපිගොනු\s*අංකය/i,
      /මගේ\s*අංකය/i,
      /கோப்பு\s*எண்/i,
    ]) ||
    (fullText.match(/\b([A-Z]{2,6}\/[A-Z0-9]{1,8}\/\d{2,4}(?:\/[A-Z0-9]+)*)\b/)?.[1] || '');

  const subjectVal =
    findValueByLabels(lines, fullText, [
      /subject/i,
      /title/i,
      /regarding/i,
      /\bre\b/i,
      /විෂය/i,
      /කරුණ/i,
      /ගොනු\s*නම/i,
      /விடயம்/i,
    ]) || '';

  const dateRaw =
    findValueByLabels(lines, fullText, [
      /open(?:ed)?\s*date/i,
      /date/i,
      /දිනය/i,
      /ආරම්භ\s*කළ\s*දිනය/i,
      /திகதி/i,
    ]) ||
    (fullText.match(/\b(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})\b/)?.[1] || '');

  const divisionHint = findValueByLabels(lines, fullText, [
    /division/i,
    /branch/i,
    /section/i,
    /unit/i,
    /අංශය/i,
    /ප්‍රාදේශීය\s*ලේකම්\s*කාර්යාලය/i,
    /பிரிவு/i,
  ]);

  const cleanFallbackTitle = fileNameFallback.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  const titleCandidate = subjectVal || lines.find((l) => l.length > 6 && l.length < 120) || cleanFallbackTitle;
  const openDate = dateRaw ? normalizeIsoDate(dateRaw) : '';

  return {
    fileNumber: fileNoMatch ? fileNoMatch.slice(0, 60) : undefined,
    fileName: titleCandidate ? titleCandidate.slice(0, 140) : undefined,
    subject: (subjectVal || cleanFallbackTitle).slice(0, 140),
    openDate: openDate || undefined,
    divisionHint: divisionHint || undefined,
    summary: lines.slice(0, 4).join(' | ').slice(0, 300),
    rawLineCount: lines.length,
    pageCount,
  };
}

export interface ParsedPersonalFileFields {
  NIC_NO?: string;
  STAFF_ID?: string;
  PERSONAL_FILE_NO?: string;
  FULL_NAME?: string;
  FULL_NAME_ENGLISH?: string;
  DESIGNATION?: string;
  DIVISION?: string;
  DATE_OF_BIRTH?: string;
  APPOINTMENT_DATE?: string;
  APPOINTMENT_NO?: string;
  OFFICE_JOIN_DATE?: string;
  PHONE_NO?: string;
  ADDRESS?: string;
  EMAIL?: string;
  WOP_NO?: string;
  rawLineCount: number;
  pageCount: number;
}

export function parsePersonalFileFromText(
  lines: string[],
  fullText: string,
  pageCount: number
): ParsedPersonalFileFields {
  const nicMatch = fullText.match(/\b(\d{9}[VXvx]|\d{12})\b/);
  const emailMatch = fullText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  const phoneMatch = fullText.match(/\b(0\d{2}[-\s]?\d{7}|\+94\s?\d{2}[-\s]?\d{7})\b/);

  const fullName = findValueByLabels(lines, fullText, [
    /full\s*name/i,
    /name\s*in\s*full/i,
    /officer\s*name/i,
    /සම්පූර්ණ\s*නම/i,
    /නම/i,
    /முழுப்?\s*பெயர்/i,
  ]);
  const staffId = findValueByLabels(lines, fullText, [
    /staff\s*id/i,
    /emp(?:loyee)?\s*(?:id|no\.?)/i,
    /සේවක\s*අංකය/i,
  ]);
  const pfNo = findValueByLabels(lines, fullText, [
    /personal\s*file\s*(?:no|number)\.?/i,
    /p\.?f\.?\s*no\.?/i,
    /file\s*no\.?/i,
    /පෞද්ගලික\s*ලිපිගොනු\s*අංකය/i,
    /ලිපිගොනු\s*අංකය/i,
    /தனிப்பட்ட\s*கோப்பு\s*எண்/i,
  ]);
  const designation = findValueByLabels(lines, fullText, [
    /designation/i,
    /post\s*held/i,
    /position/i,
    /තනතුර/i,
    /பதவி/i,
  ]);
  const division = findValueByLabels(lines, fullText, [
    /division/i,
    /branch/i,
    /section/i,
    /අංශය/i,
    /பிரிவு/i,
  ]);
  const dobRaw = findValueByLabels(lines, fullText, [
    /date\s*of\s*birth/i,
    /\bdob\b/i,
    /birth\s*date/i,
    /උපන්\s*දිනය/i,
    /பிறந்த\s*திகதி/i,
  ]);
  const appDateRaw = findValueByLabels(lines, fullText, [
    /first\s*appointment\s*date/i,
    /appointment\s*date/i,
    /date\s*of\s*appointment/i,
    /පත්වීම්\s*දිනය/i,
    /පළමු\s*පත්වීම්\s*දිනය/i,
    /நியமனத்\s*திகதி/i,
  ]);
  const appNo = findValueByLabels(lines, fullText, [
    /appointment\s*(?:letter\s*)?no\.?/i,
    /පත්වීම්\s*අංකය/i,
  ]);
  const joinDateRaw = findValueByLabels(lines, fullText, [
    /office\s*join\s*date/i,
    /date\s*joined/i,
    /assumed\s*duties/i,
    /කාර්යාලයට\s*එක්වූ\s*දිනය/i,
    /රාජකාරි\s*භාරගත්\s*දිනය/i,
  ]);
  const address = findValueByLabels(lines, fullText, [
    /permanent\s*address/i,
    /residential\s*address/i,
    /address/i,
    /ලිපිනය/i,
    /முகவரி/i,
  ]);
  const wop = findValueByLabels(lines, fullText, [
    /w\s*&\s*op\s*no\.?/i,
    /wop\s*no\.?/i,
    /වැ\.?\s*අ\.?\s*වි\.?\s*අංකය/i,
    /වැන්දඹු\s*හා\s*අනත්දරු/i,
  ]);

  const isAscii = (s: string) => /^[A-Za-z0-9\s.,'\-/()]+$/.test(s);

  return {
    NIC_NO: nicMatch ? nicMatch[1].toUpperCase() : undefined,
    STAFF_ID: staffId ? staffId.slice(0, 40) : undefined,
    PERSONAL_FILE_NO: pfNo ? pfNo.slice(0, 60) : undefined,
    FULL_NAME: fullName ? fullName.slice(0, 140) : undefined,
    FULL_NAME_ENGLISH: fullName && isAscii(fullName) ? fullName.slice(0, 140) : undefined,
    DESIGNATION: designation ? designation.slice(0, 100) : undefined,
    DIVISION: division ? division.slice(0, 100) : undefined,
    DATE_OF_BIRTH: dobRaw ? normalizeIsoDate(dobRaw) || undefined : undefined,
    APPOINTMENT_DATE: appDateRaw ? normalizeIsoDate(appDateRaw) || undefined : undefined,
    APPOINTMENT_NO: appNo ? appNo.slice(0, 60) : undefined,
    OFFICE_JOIN_DATE: joinDateRaw ? normalizeIsoDate(joinDateRaw) || undefined : undefined,
    PHONE_NO: phoneMatch ? phoneMatch[1].replace(/\s+/g, '') : undefined,
    ADDRESS: address ? address.slice(0, 200) : undefined,
    EMAIL: emailMatch ? emailMatch[0] : undefined,
    WOP_NO: wop ? wop.slice(0, 50) : undefined,
    rawLineCount: lines.length,
    pageCount,
  };
}
