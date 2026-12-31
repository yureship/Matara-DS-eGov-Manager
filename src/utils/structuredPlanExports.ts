import {
  ACTION_PLAN_COLUMNS_19,
  getColumnsForStream,
  PLAN_STREAM_META,
  PROGRESS_REPORT_COLUMNS_16,
  STRATEGIC_PLAN_COLUMNS_13,
  type PlanStreamId,
  type QuarterScope,
  type StructuredPlanColumnDef,
  type StructuredPlanSheet,
} from '../data/structuredPlanTemplates';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '<br/>');
}

function renderGroupedHeaderRows(cols: StructuredPlanColumnDef[]): string {
  const hasGroups = cols.some((c) => Boolean(c.groupSi));
  if (!hasGroups) {
    return `<tr>${cols
      .map(
        (c) =>
          `<th style="border:1px solid #1e293b;padding:5px 4px;background:#f1f5f9;font-size:9px;text-align:center;vertical-align:middle;">${esc(
            c.labelSi
          )}</th>`
      )
      .join('')}</tr>`;
  }

  let topRow = '';
  let subRow = '';
  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    if (!col.groupSi) {
      topRow += `<th rowspan="2" style="border:1px solid #1e293b;padding:5px 4px;background:#f1f5f9;font-size:9px;text-align:center;vertical-align:middle;">${esc(
        col.labelSi
      )}</th>`;
    } else {
      const grp = col.groupSi;
      let span = 1;
      while (i + span < cols.length && cols[i + span].groupSi === grp) span++;
      topRow += `<th colspan="${span}" style="border:1px solid #1e293b;padding:4px;background:#e2e8f0;font-size:9px;text-align:center;font-weight:bold;">${esc(
        grp
      )}</th>`;
      for (let j = i; j < i + span; j++) {
        subRow += `<th style="border:1px solid #1e293b;padding:4px;background:#f8fafc;font-size:8.5px;text-align:center;vertical-align:middle;">${esc(
          cols[j].labelSi
        )}</th>`;
      }
      i += span - 1;
    }
  }
  return `<tr>${topRow}</tr><tr>${subRow}</tr>`;
}

function renderSheetMetadataBlock(sheet: StructuredPlanSheet): string {
  if (sheet.stream === 'strategic_plan') {
    return `
      <table style="width:100%;border-collapse:collapse;margin-bottom:8px;font-size:9.5px;">
        <tr>
          <td style="width:52%;border:1px solid #1e293b;padding:7px;vertical-align:top;background:#fefce8;">
            <div style="text-align:center;font-weight:bold;font-size:11px;margin-bottom:5px;">
              ක්‍රියාත්මක සැලැස්ම ${esc(sheet.planPeriodLabel || sheet.planYear)}
            </div>
            <div><b>Thrust Area :</b> ${esc(sheet.thrustArea)}</div>
            <div style="margin-top:4px;"><b>Goal :</b> ${esc(sheet.goal)}</div>
            <div style="margin-top:4px;"><b>Objective :</b><br/>${esc(sheet.objective)}</div>
            <div style="margin-top:6px;padding-top:5px;border-top:1px solid #94a3b8;">
              <b>උපායමාර්ගය :</b><br/>${esc(sheet.strategies)}
            </div>
          </td>
          <td style="width:48%;border:1px solid #1e293b;padding:7px;vertical-align:top;background:#f8fafc;">
            <div><b>Output :</b><br/>${esc(sheet.outputText)}</div>
            <div style="margin-top:6px;padding-top:5px;border-top:1px solid #94a3b8;">
              <b>Outcome :</b><br/>${esc(sheet.outcomeText)}
            </div>
          </td>
        </tr>
      </table>`;
  }

  if (sheet.stream === 'action_plan') {
    return `
      <div style="border:1px solid #1e293b;padding:6px 8px;margin-bottom:8px;font-size:9.5px;background:#f8fafc;">
        <div style="text-align:center;font-weight:bold;font-size:12px;margin-bottom:4px;">
          ක්‍රියාකාරී සැලැස්ම - ${esc(sheet.planYear)}
        </div>
        <div><b>Thrust Area :</b> ${esc(sheet.thrustArea)}</div>
        <div><b>Goal :</b> ${esc(sheet.goal)}</div>
        <div><b>Objective :</b><br/>${esc(sheet.objective)}</div>
        <div style="margin-top:4px;font-size:8.5px;color:#334155;">
          <b>අංශය:</b> ${esc(sheet.divisionName)} &nbsp;|&nbsp; <b>විෂය:</b> ${esc(sheet.subjectName)} &nbsp;|&nbsp;
          <b>නිලධාරියා:</b> ${esc(sheet.ownerName)} (${esc(sheet.ownerDesignation)})
        </div>
      </div>`;
  }

  if (sheet.stream === 'progress_report') {
    const scopeLabel =
      sheet.quarterScope === 'ANNUAL' ? 'වාර්ෂික' : `${sheet.quarterScope} කාර්තුව`;
    return `
      <div style="text-align:center;margin-bottom:8px;">
        <div style="font-size:12px;font-weight:bold;">
          ක්‍රියාකාරී සැලැස්ම - ${esc(sheet.planYear)} (${esc(scopeLabel)} ප්‍රගතිය)
        </div>
        <div style="font-size:9.5px;margin-top:3px;">
          <b>අංශය:</b> ${esc(sheet.divisionName)} &nbsp;|&nbsp;
          <b>විෂය:</b> ${esc(sheet.subjectName)} &nbsp;|&nbsp;
          <b>නිලධාරියා:</b> ${esc(sheet.ownerName)}
        </div>
      </div>`;
  }

  return `
    <div style="text-align:center;margin-bottom:8px;">
      <div style="font-size:12px;font-weight:bold;">
        මානව සම්පත් සැලැස්ම - ${esc(sheet.planYear)}
      </div>
      <div style="font-size:9.5px;margin-top:3px;">
        <b>අංශය:</b> ${esc(sheet.divisionName)} &nbsp;|&nbsp;
        <b>විෂය:</b> ${esc(sheet.subjectName)} &nbsp;|&nbsp;
        <b>නිලධාරියා:</b> ${esc(sheet.ownerName)}
      </div>
    </div>`;
}

function renderSheetFooter(sheet: StructuredPlanSheet): string {
  if (sheet.stream === 'progress_report') {
    return `
      <table style="width:100%;margin-top:16px;font-size:9.5px;">
        <tr>
          <td style="width:50%;">විෂය නිලධාරී : <b>${esc(sheet.preparedByName || sheet.ownerName)}</b><br/>තනතුර: ${esc(sheet.preparedByDesignation || sheet.ownerDesignation)}</td>
          <td style="width:50%;text-align:right;">අත්සන : ..............................................<br/>දිනය : ${esc(sheet.preparedDate)}</td>
        </tr>
      </table>`;
  }
  return `
    <table style="width:100%;margin-top:16px;font-size:9.5px;">
      <tr>
        <td style="width:50%;line-height:1.7;">
          <b>සකස් කළේ</b><br/>
          නම : ${esc(sheet.preparedByName || sheet.ownerName)}<br/>
          තනතුර : ${esc(sheet.preparedByDesignation || sheet.ownerDesignation)}<br/>
          අත්සන : ..............................................
        </td>
        <td style="width:50%;vertical-align:bottom;text-align:right;">
          දිනය : ${esc(sheet.preparedDate)}
        </td>
      </tr>
    </table>`;
}

export function buildConsolidatedPlansHtml(
  stream: PlanStreamId,
  sheets: StructuredPlanSheet[],
  officeName: string,
  planYear: string,
  quarterScope: QuarterScope
): string {
  const meta = PLAN_STREAM_META[stream];
  const cols = getColumnsForStream(stream);
  const scopeText =
    stream === 'progress_report'
      ? quarterScope === 'ANNUAL'
        ? 'වාර්ෂික ප්‍රගතිය'
        : `${quarterScope} කාර්තු ප්‍රගතිය`
      : '';

  const coverIndexRows = sheets
    .map(
      (s, idx) => `
      <tr>
        <td style="border:1px solid #475569;padding:5px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #475569;padding:5px;">${esc(s.divisionName)}</td>
        <td style="border:1px solid #475569;padding:5px;">${esc(s.subjectName || s.sheetTitle)}</td>
        <td style="border:1px solid #475569;padding:5px;">${esc(s.ownerName)}<br/><span style="font-size:8px;color:#475569;">${esc(s.ownerDesignation)}</span></td>
        <td style="border:1px solid #475569;padding:5px;text-align:center;">${(s.rows || []).length}</td>
        <td style="border:1px solid #475569;padding:5px;text-align:center;">${esc(s.status)}</td>
      </tr>`
    )
    .join('');

  const sectionsHtml = sheets
    .map((sheet, idx) => {
      const bodyRows = (sheet.rows || [])
        .map((row) => {
          const cells = cols
            .map((col) => {
              const isSdg = sheet.stream === 'strategic_plan' && col.key === 'sdg';
              const bg = isSdg ? 'background:#fef08a;' : '';
              const align = col.align || 'left';
              return `<td style="border:1px solid #1e293b;padding:4px;font-size:8.5px;vertical-align:top;text-align:${align};${bg}">${esc(
                row[col.key] || ''
              )}</td>`;
            })
            .join('');
          return `<tr>${cells}</tr>`;
        })
        .join('');

      return `
        <div class="plan-section" style="page-break-before:always;break-before:page;padding-top:4px;">
          <div style="font-size:8.5px;color:#475569;margin-bottom:4px;text-align:right;">
            ${idx + 1} / ${sheets.length} &mdash; ${esc(sheet.divisionName)} &mdash; ${esc(sheet.subjectName || sheet.sheetTitle)}
          </div>
          ${renderSheetMetadataBlock(sheet)}
          <table style="width:100%;border-collapse:collapse;table-layout:auto;">
            <thead>${renderGroupedHeaderRows(cols)}</thead>
            <tbody>${bodyRows || `<tr><td colspan="${cols.length}" style="border:1px solid #1e293b;padding:12px;text-align:center;color:#64748b;">No rows</td></tr>`}</tbody>
          </table>
          ${renderSheetFooter(sheet)}
        </div>`;
    })
    .join('');

  const totalRows = sheets.reduce((acc, s) => acc + (s.rows || []).length, 0);

  return `
    <div style="font-family:'Noto Sans Sinhala','Iskoola Pota','Segoe UI',Arial,sans-serif;color:#0f172a;">
      <div style="text-align:center;padding:24px 16px 16px;border-bottom:2px solid #0f172a;margin-bottom:16px;">
        <div style="font-size:13px;font-weight:bold;color:#334155;">${esc(officeName)}</div>
        <h1 style="font-size:18px;font-weight:bold;margin:8px 0 4px;">${esc(meta.titleSi)} — ඒකාබද්ධ ලේඛනය (${esc(planYear)})</h1>
        ${scopeText ? `<div style="font-size:12px;color:#0f172a;font-weight:bold;">${esc(scopeText)}</div>` : ''}
        <div style="font-size:10px;color:#475569;margin-top:6px;">
          සංවර්ධන අංශය මගින් දිස්ත්‍රික් ලේකම් කාර්යාලය වෙත යොමු කිරීම සඳහා එක් ගොනුවකට ඒකාබද්ධ කරන ලදී.
        </div>
        <div style="font-size:9.5px;margin-top:8px;">
          <b>මුළු සැලසුම් සංඛ්‍යාව:</b> ${sheets.length} &nbsp;|&nbsp;
          <b>මුළු ක්‍රියාකාරකම් පේළි:</b> ${totalRows} &nbsp;|&nbsp;
          <b>සකස් කළ දිනය:</b> ${esc(new Date().toISOString().slice(0, 10))}
        </div>
      </div>
      <div style="font-size:11px;font-weight:bold;margin-bottom:6px;">ඇතුළත් සැලසුම් සාරාංශ ලේඛනය</div>
      <table style="width:100%;border-collapse:collapse;font-size:9.5px;">
        <thead>
          <tr style="background:#e2e8f0;">
            <th style="border:1px solid #475569;padding:5px;width:36px;">#</th>
            <th style="border:1px solid #475569;padding:5px;">අංශය</th>
            <th style="border:1px solid #475569;padding:5px;">විෂය / සැලැස්ම</th>
            <th style="border:1px solid #475569;padding:5px;">නිලධාරියා</th>
            <th style="border:1px solid #475569;padding:5px;width:54px;">පේළි</th>
            <th style="border:1px solid #475569;padding:5px;width:90px;">තත්ත්වය</th>
          </tr>
        </thead>
        <tbody>${coverIndexRows}</tbody>
      </table>
      ${sectionsHtml}
    </div>`;
}

export function buildConsolidatedPlansWordBlob(
  stream: PlanStreamId,
  sheets: StructuredPlanSheet[],
  officeName: string,
  planYear: string,
  quarterScope: QuarterScope
): { blob: Blob; fileName: string; mimeType: string } {
  const meta = PLAN_STREAM_META[stream];
  const bodyHtml = buildConsolidatedPlansHtml(stream, sheets, officeName, planYear, quarterScope);
  const wordHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${esc(meta.titleSi)} ${esc(planYear)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm 8mm 10mm 8mm; }
  body { font-family: 'Noto Sans Sinhala', 'Iskoola Pota', Arial, sans-serif; font-size: 9px; color: #0f172a; }
  table { border-collapse: collapse; }
  th, td { word-wrap: break-word; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;

  const suffix = stream === 'progress_report' ? `_${quarterScope}` : '';
  const countPart = sheets.length === 1 ? 'Single' : `Consolidated_${sheets.length}`;
  const fileName = `${meta.filePrefix}_${planYear}${suffix}_${countPart}.doc`;
  const mimeType = 'application/msword';
  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
  return { blob, fileName, mimeType };
}

export function exportConsolidatedPlansWordDoc(
  stream: PlanStreamId,
  sheets: StructuredPlanSheet[],
  officeName: string,
  planYear: string,
  quarterScope: QuarterScope
): string {
  const { blob, fileName } = buildConsolidatedPlansWordBlob(
    stream,
    sheets,
    officeName,
    planYear,
    quarterScope
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}

export interface ParsedPlanPdfResult {
  thrustArea?: string;
  goal?: string;
  objective?: string;
  strategies?: string;
  outputText?: string;
  outcomeText?: string;
  rows: Record<string, string>[];
}

function captureBlock(lines: string[], startRe: RegExp, stopRe: RegExp): string {
  const startIdx = lines.findIndex((l) => startRe.test(l));
  if (startIdx < 0) return '';
  const collected: string[] = [];
  const first = lines[startIdx].replace(startRe, '').replace(/^[\s:;.\-–—]+/, '').trim();
  if (first) collected.push(first);
  for (let i = startIdx + 1; i < Math.min(lines.length, startIdx + 14); i++) {
    if (stopRe.test(lines[i])) break;
    collected.push(lines[i].trim());
  }
  return collected.join('\n').trim();
}

/**
 * Best-effort structured parser for Action Plan (19-col), Strategic Plan (13-col),
 * Progress Report (16-col), and HR Plan PDFs.
 * Always lets the officer inspect & edit rows before saving.
 */
export function parsePlanPdfToRows(stream: PlanStreamId, rawLines: string[]): ParsedPlanPdfResult {
  const lines = rawLines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const cols =
    stream === 'action_plan'
      ? ACTION_PLAN_COLUMNS_19
      : stream === 'strategic_plan'
      ? STRATEGIC_PLAN_COLUMNS_13
      : stream === 'progress_report'
      ? PROGRESS_REPORT_COLUMNS_16
      : getColumnsForStream(stream);

  const sectionBreak = /^(thrust\s*area|goal|objective|උපාය\s*මාර්ග|output|outcome|සංකේතය|ක්‍රියාකාරකම්|ඒකකය)/i;

  const thrustArea = captureBlock(lines, /^thrust\s*area\s*[:\-–—]?/i, sectionBreak);
  const goal = captureBlock(lines, /^goal\s*[:\-–—]?/i, sectionBreak);
  const objective = captureBlock(lines, /^objective\s*\d*\s*[:\-–—]?/i, sectionBreak);
  const strategies = captureBlock(lines, /^(උපාය\s*මාර්ගය?|strategies?)\s*[:\-–—]?/i, sectionBreak);
  const outputText = captureBlock(lines, /^out\s*put\s*[:\-–—]?/i, sectionBreak);
  const outcomeText = captureBlock(lines, /^out\s*come\s*[:\-–—]?/i, sectionBreak);

  const skipRe =
    /^(thrust\s*area|goal|objective|උපාය|output|outcome|සකස්\s*කළේ|නම\s*:|තනතුර|අත්සන|විෂය\s*නිලධාරී|ක්‍රියාකාරී\s*සැලැස්ම|ක්‍රියාත්මක\s*සැලැස්ම|සංකේතය|කාල\s*රාමුව|වාර්ෂික\s*ඉලක්කය)/i;

  const tableLines = lines.filter((line) => {
    if (line.length < 6) return false;
    if (skipRe.test(line)) return false;
    if (/^\d+\s*\/\s*\d+$/.test(line)) return false;
    return true;
  });

  const rows: Record<string, string>[] = [];
  let rowIndex = 0;

  for (const line of tableLines) {
    // Prefer tab / pipe / multi-space separated columns first
    let parts = line
      .split(/\t|\s*\|\s*|\s{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    // Heuristic: numbered line such as "01 Activity text ..."
    const numbered = line.match(/^(\d{1,3}|[A-Z]{1,3}-?\d{1,3})[.)\s]+(.+)$/);
    if (parts.length < 2 && !numbered) continue;

    rowIndex++;
    const row: Record<string, string> = {};
    for (const c of cols) row[c.key] = '';

    if (parts.length >= 2) {
      for (let i = 0; i < Math.min(parts.length, cols.length); i++) {
        row[cols[i].key] = parts[i];
      }
      if (!row.code) row.code = String(rowIndex).padStart(2, '0');
    } else if (numbered) {
      row.code = numbered[1];
      const rest = numbered[2].trim();
      const nums = rest.match(/\b\d+(?:\.\d+)?%?\b/g) || [];
      if (stream === 'action_plan') {
        row.activity = rest.slice(0, 260);
        if (nums[0]) row.targetPrevYear = nums[0];
        if (nums[1]) row.targetCurrentYear = nums[1];
      } else if (stream === 'strategic_plan') {
        row.activity = rest.slice(0, 260);
        if (nums[0]) row.prevYearActual = nums[0];
        if (nums[1]) row.annualTarget = nums[1];
      } else if (stream === 'progress_report') {
        row.activity = rest.slice(0, 260);
        if (nums[0]) row.prevYearActual = nums[0];
        if (nums[1]) row.annualTarget = nums[1];
      } else {
        row.designation = rest.slice(0, 220);
        if (nums[0]) row.approvedCadre = nums[0];
        if (nums[1]) row.existingStaff = nums[1];
      }
    }

    rows.push(row);
    if (rows.length >= 100) break;
  }

  return {
    thrustArea: thrustArea || undefined,
    goal: goal || undefined,
    objective: objective || undefined,
    strategies: strategies || undefined,
    outputText: outputText || undefined,
    outcomeText: outcomeText || undefined,
    rows,
  };
}
