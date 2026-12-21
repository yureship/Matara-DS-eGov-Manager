import { Beneficiary, BeneficiaryGroup, GenderOption, SheetColumnMapping } from '../types';
import { parseSriLankanNic } from '../utils/sriLankaUtils';
import { BeneficiaryInput } from './firestoreService';

export const EXPECTED_SHEET_HEADERS = [
  'අනු අංකය',
  'ලේඛන අංකය',
  'නම',
  'භාරකරුගේ නම',
  'ලිපිනය',
  'ආබාධිත භාවය',
  'දුරකථන අංකය',
  'ජා.හැ.අංකය',
  'උපන් දිනය',
  'ස්ත්‍රී පුරුෂ භාවය',
  'QR අංකය',
  'පුණරුත්තාපන සැලසුම්',
];

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}

export interface SpreadsheetMeta {
  title: string;
  sheets: { sheetId: number; title: string; rowCount: number }[];
}

export async function fetchSpreadsheetMeta(
  rawIdOrUrl: string,
  accessToken: string
): Promise<SpreadsheetMeta> {
  const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets(properties(sheetId,title,gridProperties.rowCount))`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sheets API (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return {
    title: data.properties?.title || 'Google Sheet',
    sheets: (data.sheets || []).map((s: { properties: { sheetId: number; title: string; gridProperties?: { rowCount?: number } } }) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      rowCount: s.properties.gridProperties?.rowCount ?? 1000,
    })),
  };
}

export async function fetchSheetValues(
  rawIdOrUrl: string,
  sheetTitle: string,
  accessToken: string
): Promise<string[][]> {
  const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);
  const range = `'${sheetTitle.replace(/'/g, "''")}'!A1:Z2000`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sheets Read Error (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return (data.values as string[][]) || [];
}

/**
 * Batch-reads up to 66 GN Division tabs via Google Sheets API v4 values:batchGet
 * preserving exact raw values and assigning gnDivision = exact tab title.
 */
export async function fetchAllTabsViaOAuth(
  rawIdOrUrl: string,
  sheetTitles: string[],
  accessToken: string
): Promise<{ rows: BeneficiaryInput[]; tabCount: number }> {
  const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);
  const collected: BeneficiaryInput[] = [];
  const batchSize = 20;

  for (let i = 0; i < sheetTitles.length; i += batchSize) {
    const chunk = sheetTitles.slice(i, i + batchSize);
    const params = chunk
      .map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'!A1:Z1000`)}`)
      .join('&');

    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchGet?${params}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Sheets Batch Read Error (${res.status}): ${errText}`);
    }
    const data = await res.json();
    const valueRanges = (data.valueRanges || []) as { values?: unknown[][] }[];
    valueRanges.forEach((vr, idx) => {
      const tabTitle = chunk[idx];
      const values = vr.values || [];
      if (values.length > 1) {
        const mapping = autoDetectColumnMapping(values[0]);
        const parsed = mapSheetRowsToBeneficiaries(values, mapping, tabTitle);
        collected.push(...parsed);
      }
    });
  }

  return { rows: collected, tabCount: sheetTitles.length };
}

const cellText = (val: unknown): string =>
  val === undefined || val === null ? '' : String(val).trim();

const normalizeSheetDob = (rawDob: string): string => {
  if (!rawDob) return '';
  if (/^\d{4}-\d{2}-\d{2}T.*Z$/i.test(rawDob)) {
    const d = new Date(rawDob);
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Colombo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
    }
  }
  return rawDob.slice(0, 20);
};

export function autoDetectColumnMapping(headers: unknown[]): SheetColumnMapping {
  const findIdx = (keywords: string[], fallback: number): number => {
    const idx = headers.findIndex((h) => {
      const norm = cellText(h).toLowerCase();
      return keywords.some((k) => norm.includes(k.toLowerCase()));
    });
    return idx >= 0 ? idx : fallback;
  };

  return {
    serialNo: findIdx(['අනු', 'serial', 'no'], 0),
    fileNo: findIdx(['ලේඛන', 'file', 'doc'], 1),
    name: findIdx(['නම', 'name'], 2),
    guardianName: findIdx(['භාරකරු', 'guardian'], 3),
    address: findIdx(['ලිපිනය', 'address'], 4),
    disabilityStatus: findIdx(['ආබාධිත', 'disability', 'status'], 5),
    phone: findIdx(['දුරකථන', 'phone', 'tel', 'mobile'], 6),
    nic: findIdx(['ජා.හැ', 'nic', 'id'], 7),
    dob: findIdx(['උපන්', 'dob', 'birth'], 8),
    gender: findIdx(['ස්ත්‍රී', 'පුරුෂ', 'gender', 'sex'], 9),
    qrCode: findIdx(['qr'], 10),
    rehabPlan: findIdx(['පුණරුත්තාපන', 'පුනරුත්ථාපන', 'rehab', 'plan'], 11),
  };
}

function normalizeGender(raw: unknown, nicDobGender?: GenderOption): GenderOption {
  const g = cellText(raw).toLowerCase();
  if (g.includes('ස්ත්‍රී') || g.includes('female') || g === 'f' || g.includes('ගැහැණු')) {
    return 'Female';
  }
  if (g.includes('පුරුෂ') || g.includes('male') || g === 'm' || g.includes('පිරිමි')) {
    return 'Male';
  }
  return nicDobGender || 'Male';
}

function inferBeneficiaryGroup(disabilityStatus: string, dob: string): BeneficiaryGroup {
  const d = cellText(disabilityStatus).toLowerCase();
  const mentionsElderly =
    d.includes('වැඩිහිටි') || d.includes('elder') || d.includes('70+');
  const mentionsDisability =
    d.includes('ආබාධිත') ||
    d.includes('ශාරීරික') ||
    d.includes('දෘශ්‍ය') ||
    d.includes('ශ්‍රවණ') ||
    d.includes('disab') ||
    d.includes('physical') ||
    d.includes('visual');

  if (mentionsElderly && mentionsDisability) return 'both';
  if (mentionsElderly) return 'elderly';

  if (dob) {
    const birthYear = parseInt(dob.slice(0, 4), 10);
    if (!Number.isNaN(birthYear) && new Date().getFullYear() - birthYear >= 70) {
      return mentionsDisability ? 'both' : 'elderly';
    }
  }
  return 'disabled';
}

export function mapSheetRowsToBeneficiaries(
  rows: unknown[][],
  mapping: SheetColumnMapping,
  gnTabName?: string
): BeneficiaryInput[] {
  if (rows.length <= 1) return [];
  const dataRows = rows.slice(1);
  const resolvedGn = cellText(gnTabName) || 'Other Matara DS GN';

  return dataRows
    .filter((row) => Array.isArray(row) && row.some((cell) => cellText(cell).length > 0))
    .map((row, idx) => {
      const get = (colIdx: number) => (colIdx >= 0 ? cellText(row[colIdx]) : '');
      const rawNic = get(mapping.nic);
      const nicInfo = rawNic ? parseSriLankanNic(rawNic) : null;
      const rawDob = normalizeSheetDob(get(mapping.dob));
      const dob = rawDob || (nicInfo?.valid ? nicInfo.dob : '');
      const gender = normalizeGender(get(mapping.gender), nicInfo?.valid ? nicInfo.gender : undefined);
      const disabilityStatus = get(mapping.disabilityStatus) || 'ආබාධිත / Elderly';
      const serialNo = get(mapping.serialNo) || String(idx + 1);

      return {
        serialNo,
        fileNo: get(mapping.fileNo) || `MTR-${serialNo}`,
        name: get(mapping.name) || 'Unnamed Beneficiary',
        guardianName: get(mapping.guardianName),
        address: get(mapping.address) || 'Matara',
        gnDivision: resolvedGn,
        disabilityStatus,
        beneficiaryGroup: inferBeneficiaryGroup(disabilityStatus, dob),
        phone: get(mapping.phone),
        nic: rawNic,
        dob,
        gender,
        qrCode: get(mapping.qrCode), // Preserved verbatim (manual QR supported)
        rehabPlan: get(mapping.rehabPlan),
      };
    });
}

function toSheetRow12(b: Beneficiary): string[] {
  return [
    b.serialNo,
    b.fileNo,
    b.name,
    b.guardianName,
    b.address,
    b.disabilityStatus,
    b.phone,
    b.nic,
    b.dob,
    b.gender === 'Female' ? 'ස්ත්‍රී' : b.gender === 'Male' ? 'පුරුෂ' : 'Other',
    b.qrCode,
    b.rehabPlan,
  ];
}

export async function appendBeneficiariesToSheet(
  rawIdOrUrl: string,
  sheetTitle: string,
  beneficiaries: Beneficiary[],
  accessToken: string,
  includeHeaderIfEmpty = false
): Promise<number> {
  const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);

  // Deduplicate against existing sheet rows so existing tab data is never altered or duplicated
  const existingValues = await fetchSheetValues(rawIdOrUrl, sheetTitle, accessToken);
  const existingKeys = new Set<string>();
  for (let i = 1; i < existingValues.length; i++) {
    const r = existingValues[i] || [];
    const ser = cellText(r[0]).toLowerCase();
    const fileNo = cellText(r[1]).toLowerCase();
    const name = cellText(r[2]).toLowerCase();
    const nic = cellText(r[7]).toUpperCase();
    if (nic) existingKeys.add(`nic|${nic}`);
    if (fileNo && name) existingKeys.add(`file|${fileNo}|${name}`);
    if (ser && name) existingKeys.add(`ser|${ser}|${name}`);
  }

  const newOnly = beneficiaries.filter((b) => {
    const nic = cellText(b.nic).toUpperCase();
    const fileNo = cellText(b.fileNo).toLowerCase();
    const name = cellText(b.name).toLowerCase();
    const ser = cellText(b.serialNo).toLowerCase();
    if (nic && existingKeys.has(`nic|${nic}`)) return false;
    if (fileNo && name && existingKeys.has(`file|${fileNo}|${name}`)) return false;
    if (ser && name && existingKeys.has(`ser|${ser}|${name}`)) return false;
    return true;
  });

  if (newOnly.length === 0) return 0;

  const rows: string[][] = [];
  if (includeHeaderIfEmpty && existingValues.length === 0) {
    rows.push(EXPECTED_SHEET_HEADERS);
  }
  for (const b of newOnly) {
    rows.push(toSheetRow12(b));
  }

  const range = `'${sheetTitle.replace(/'/g, "''")}'!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sheets Write Error (${res.status}): ${errText}`);
  }

  return newOnly.length;
}

/**
 * Routes each beneficiary strictly to its matching GN Division tab (of the 66 tabs).
 */
export async function appendBeneficiariesByGnTabOAuth(
  rawIdOrUrl: string,
  availableTabs: string[],
  beneficiaries: Beneficiary[],
  accessToken: string
): Promise<{ appended: number; tabsUpdated: number }> {
  const tabLookup = new Map<string, string>();
  for (const t of availableTabs) {
    tabLookup.set(t.trim().toLowerCase(), t);
  }

  const grouped = new Map<string, Beneficiary[]>();
  for (const b of beneficiaries) {
    const targetTab = tabLookup.get((b.gnDivision || '').trim().toLowerCase());
    if (!targetTab) continue;
    const list = grouped.get(targetTab) || [];
    list.push(b);
    grouped.set(targetTab, list);
  }

  let appended = 0;
  let tabsUpdated = 0;
  for (const [tabTitle, list] of grouped.entries()) {
    const count = await appendBeneficiariesToSheet(rawIdOrUrl, tabTitle, list, accessToken, true);
    if (count > 0) {
      appended += count;
      tabsUpdated++;
    }
  }
  return { appended, tabsUpdated };
}

// --- Google Apps Script Serverless Endpoint Sync (supports all 66 GN tabs!) ---
export interface AppsScriptTabsResult {
  spreadsheetTitle?: string;
  tabs: { title: string; rowCount: number }[];
}

export async function fetchAppsScriptTabs(
  appsScriptUrl: string,
  secretToken: string
): Promise<AppsScriptTabsResult> {
  const url = new URL(appsScriptUrl.trim());
  if (secretToken.trim()) {
    url.searchParams.set('token', secretToken.trim());
  }
  url.searchParams.set('action', 'tabs');

  const res = await fetch(url.toString(), { method: 'GET' });
  if (!res.ok) {
    throw new Error(`Apps Script Error (${res.status})`);
  }
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || 'Apps Script returned an error');
  }
  if (Array.isArray(json.tabs)) {
    return {
      spreadsheetTitle: json.spreadsheetTitle || '',
      tabs: json.tabs,
    };
  }
  // Backwards compatible fallback if user's script only had single-tab doGet
  return {
    spreadsheetTitle: json.spreadsheetTitle || '',
    tabs: json.sheetName ? [{ title: String(json.sheetName), rowCount: Array.isArray(json.rows) ? json.rows.length : 0 }] : [],
  };
}

export async function fetchFromAppsScript(
  appsScriptUrl: string,
  secretToken: string,
  tabName?: string
): Promise<{ rows: BeneficiaryInput[]; tabs: string[]; activeTab: string }> {
  const url = new URL(appsScriptUrl.trim());
  if (secretToken.trim()) {
    url.searchParams.set('token', secretToken.trim());
  }
  url.searchParams.set('action', tabName === '__ALL__' ? 'listAll' : 'list');
  if (tabName && tabName !== '__ALL__') {
    url.searchParams.set('tab', tabName);
  }

  const res = await fetch(url.toString(), { method: 'GET' });
  if (!res.ok) {
    throw new Error(`Apps Script Error (${res.status})`);
  }
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || 'Invalid Apps Script response');
  }

  const discoveredTabs: string[] = Array.isArray(json.tabs)
    ? json.tabs.map((t: { title?: string } | string) => (typeof t === 'string' ? t : String(t.title || ''))).filter(Boolean)
    : json.sheetName
    ? [String(json.sheetName)]
    : [];

  // Multi-tab mode (all 66 GN tabs!)
  if (Array.isArray(json.tabBatches)) {
    const all: BeneficiaryInput[] = [];
    for (const batch of json.tabBatches) {
      const headers = Array.isArray(batch.headers) ? batch.headers : EXPECTED_SHEET_HEADERS;
      const mapping = autoDetectColumnMapping(headers);
      const batchRows = Array.isArray(batch.rows) ? batch.rows : [];
      if (batchRows.length > 0) {
        all.push(...mapSheetRowsToBeneficiaries([headers, ...batchRows], mapping, String(batch.tabName || '')));
      }
    }
    return {
      rows: all,
      tabs: discoveredTabs,
      activeTab: '__ALL__',
    };
  }

  if (!Array.isArray(json.rows)) {
    throw new Error(json.error || 'Invalid Apps Script rows payload');
  }

  const headers = Array.isArray(json.headers) ? json.headers : EXPECTED_SHEET_HEADERS;
  const mapping = Array.isArray(json.headers)
    ? autoDetectColumnMapping(json.headers)
    : {
        serialNo: 0,
        fileNo: 1,
        name: 2,
        guardianName: 3,
        address: 4,
        disabilityStatus: 5,
        phone: 6,
        nic: 7,
        dob: 8,
        gender: 9,
        qrCode: 10,
        rehabPlan: 11,
      };
  const resolvedTab = String(json.sheetName || tabName || '');
  return {
    rows: mapSheetRowsToBeneficiaries([headers, ...json.rows], mapping, resolvedTab),
    tabs: discoveredTabs,
    activeTab: resolvedTab,
  };
}

export async function pushToAppsScript(
  appsScriptUrl: string,
  secretToken: string,
  beneficiaries: Beneficiary[],
  targetTab?: string
): Promise<{ count: number; tabsUpdated?: number }> {
  const res = await fetch(appsScriptUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      token: secretToken.trim(),
      action: targetTab === '__BY_GN__' ? 'syncByGnTab' : 'syncBeneficiaries',
      tabName: targetTab && targetTab !== '__BY_GN__' ? targetTab : undefined,
      records: beneficiaries.map((b) => ({
        gnDivision: b.gnDivision,
        row: toSheetRow12(b),
      })),
      // Backwards-compatible flat array for older single-tab deployments
      rows: beneficiaries.map(toSheetRow12),
    }),
  });
  if (!res.ok) {
    throw new Error(`Apps Script Push Error (${res.status})`);
  }
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || 'Apps Script rejected sync');
  }
  return {
    count: json.count ?? beneficiaries.length,
    tabsUpdated: json.tabsUpdated,
  };
}
