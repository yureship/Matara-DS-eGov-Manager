import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Cloud,
  Copy,
  FileSpreadsheet,
  KeyRound,
  Layers,
  RefreshCw,
} from 'lucide-react';
import {
  AppLanguage,
  Beneficiary,
  BranchId,
  DivisionProgramModule,
  DivisionProgramStatus,
  SectionId,
  SheetColumnMapping,
  SystemSetting,
  WorkspaceSectionId,
} from '../types';
import {
  BeneficiaryInput,
  DivisionProgramInput,
  VoluntaryOrgInput,
} from '../services/firestoreService';
import { getSheetsAccessToken, setSheetsAccessToken } from '../services/firebase';
import {
  appendBeneficiariesByGnTabOAuth,
  appendBeneficiariesToSheet,
  autoDetectColumnMapping,
  EXPECTED_SHEET_HEADERS,
  extractSpreadsheetId,
  fetchAllTabsViaOAuth,
  fetchAppsScriptTabs,
  fetchFromAppsScript,
  fetchSheetValues,
  fetchSpreadsheetMeta,
  mapSheetRowsToBeneficiaries,
  pushToAppsScript,
  SpreadsheetMeta,
} from '../services/sheetsService';
import {
  DEFAULT_SHEET_OWNER_EMAIL,
  DIVISION_PROGRAM_CATALOG,
  DS_BRANCHES_8,
  isBranchId,
  SERVICE_SECTIONS_16,
} from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';

interface SheetsAndServerlessHubProps {
  beneficiaries: Beneficiary[];
  allSheetSettings: Record<string, SystemSetting>;
  assignedBranches: BranchId[];
  assignedSections: SectionId[];
  isExecutiveOversight: boolean;
  lang: AppLanguage;
  canSyncSheets: boolean;
  onReauthorizeSheets: (preferredEmail?: string) => Promise<string | null>;
  onSaveSetting: (
    setting: Omit<SystemSetting, 'updatedByUid' | 'updatedAt'>,
    docId?: string
  ) => Promise<void>;
  onImportRows: (
    rows: BeneficiaryInput[],
    sourceLabel: string
  ) => Promise<{ imported: number; skippedDuplicates: number }>;
  onImportSectionPrograms: (
    rows: DivisionProgramInput[],
    sourceLabel: string
  ) => Promise<{ imported: number }>;
  onImportSectionOrgs: (
    rows: VoluntaryOrgInput[],
    sourceLabel: string
  ) => Promise<{ imported: number }>;
}

const APPS_SCRIPT_TEMPLATE = `/**
 * Matara Divisional Secretariat - Social Services Division
 * Serverless Google Apps Script Backend (Supports 66 GN Division Sheet Tabs)
 */
const RESERVED_TABS = ['WelfareActivities', 'DivisionPrograms', 'VoluntaryOrgs'];
const SHEET_HEADERS_12 = [
  'අනු අංකය', 'ලේඛන අංකය', 'නම', 'භාරකරුගේ නම', 'ලිපිනය',
  'ආබාධිත භාවය', 'දුරකථන අංකය', 'ජා.හැ.අංකය', 'උපන් දිනය',
  'ස්ත්‍රී පුරුෂ භාවය', 'QR අංකය', 'පුණරුත්තාපන සැලසුම්'
];

function getSecretToken_() {
  return PropertiesService.getScriptProperties().getProperty('API_SECRET') || '';
}

function authorize_(token) {
  const expected = getSecretToken_();
  return Boolean(expected) && token === expected;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function listGnTabs_(ss) {
  return ss.getSheets()
    .filter(function (s) { return RESERVED_TABS.indexOf(s.getName()) === -1; })
    .map(function (s) { return { title: s.getName(), rowCount: Math.max(0, s.getLastRow() - 1) }; });
}

function readSingleTab_(sheet) {
  if (!sheet || sheet.getLastRow() === 0) return { headers: SHEET_HEADERS_12, rows: [] };
  const values = sheet.getDataRange().getDisplayValues();
  return {
    headers: values.length > 0 ? values[0] : SHEET_HEADERS_12,
    rows: values.length > 1 ? values.slice(1) : [],
  };
}

function appendUniqueRowsToTab_(sheet, incomingRows) {
  if (!sheet || !incomingRows || incomingRows.length === 0) return 0;
  if (sheet.getLastRow() === 0) sheet.appendRow(SHEET_HEADERS_12);
  const existing = sheet.getDataRange().getDisplayValues();
  const seen = {};
  for (var i = 1; i < existing.length; i++) {
    var r = existing[i];
    var ser = String(r[0] || '').trim().toLowerCase();
    var fileNo = String(r[1] || '').trim().toLowerCase();
    var name = String(r[2] || '').trim().toLowerCase();
    var nic = String(r[7] || '').trim().toUpperCase();
    if (nic) seen['nic|' + nic] = true;
    if (fileNo && name) seen['file|' + fileNo + '|' + name] = true;
    if (ser && name) seen['ser|' + ser + '|' + name] = true;
  }
  var toAppend = [];
  for (var j = 0; j < incomingRows.length; j++) {
    var row = incomingRows[j];
    var rSer = String(row[0] || '').trim().toLowerCase();
    var rFile = String(row[1] || '').trim().toLowerCase();
    var rName = String(row[2] || '').trim().toLowerCase();
    var rNic = String(row[7] || '').trim().toUpperCase();
    if (rNic && seen['nic|' + rNic]) continue;
    if (rFile && rName && seen['file|' + rFile + '|' + rName]) continue;
    if (rSer && rName && seen['ser|' + rSer + '|' + rName]) continue;
    if (rNic) seen['nic|' + rNic] = true;
    if (rFile && rName) seen['file|' + rFile + '|' + rName] = true;
    if (rSer && rName) seen['ser|' + rSer + '|' + rName] = true;
    toAppend.push(row);
  }
  if (toAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, 12).setValues(toAppend);
  }
  return toAppend.length;
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (!authorize_(params.token || '')) return jsonOut_({ ok: false, error: 'Unauthorized' });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const action = params.action || 'list';
  const tabs = listGnTabs_(ss);
  if (action === 'tabs') {
    return jsonOut_({ ok: true, spreadsheetTitle: ss.getName(), tabs: tabs });
  }
  if (action === 'listAll') {
    const tabBatches = [];
    const sheets = ss.getSheets();
    for (var i = 0; i < sheets.length; i++) {
      var sh = sheets[i];
      if (RESERVED_TABS.indexOf(sh.getName()) !== -1) continue;
      var parsed = readSingleTab_(sh);
      if (parsed.rows.length > 0) {
        tabBatches.push({ tabName: sh.getName(), headers: parsed.headers, rows: parsed.rows });
      }
    }
    return jsonOut_({ ok: true, spreadsheetTitle: ss.getName(), tabs: tabs, tabBatches: tabBatches });
  }
  const requestedTab = params.tab || '';
  const targetSheet = (requestedTab ? ss.getSheetByName(requestedTab) : null) || ss.getSheets()[0];
  const single = readSingleTab_(targetSheet);
  return jsonOut_({
    ok: true,
    spreadsheetTitle: ss.getName(),
    sheetName: targetSheet ? targetSheet.getName() : '',
    tabs: tabs,
    headers: single.headers,
    rows: single.rows,
  });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!authorize_(body.token)) return jsonOut_({ ok: false, error: 'Unauthorized' });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (body.action === 'syncByGnTab' && Array.isArray(body.records)) {
      const sheetByNormName = {};
      ss.getSheets().forEach(function (sh) { sheetByNormName[sh.getName().trim().toLowerCase()] = sh; });
      const grouped = {};
      for (var i = 0; i < body.records.length; i++) {
        var rec = body.records[i];
        var key = String((rec && rec.gnDivision) || '').trim().toLowerCase();
        if (!key || !sheetByNormName[key]) continue;
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(rec.row);
      }
      var totalAdded = 0, tabsUpdated = 0;
      Object.keys(grouped).forEach(function (k) {
        var added = appendUniqueRowsToTab_(sheetByNormName[k], grouped[k]);
        if (added > 0) { totalAdded += added; tabsUpdated++; }
      });
      return jsonOut_({ ok: true, count: totalAdded, tabsUpdated: tabsUpdated });
    }
    if (body.action === 'syncBeneficiaries' && Array.isArray(body.rows)) {
      const targetTab = body.tabName || '';
      const sheet = (targetTab ? ss.getSheetByName(targetTab) : null) || ss.getSheets()[0];
      const added = appendUniqueRowsToTab_(sheet, body.rows);
      return jsonOut_({ ok: true, count: added, sheetName: sheet.getName() });
    }
    return jsonOut_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}`;

const CLOUDFLARE_WORKER_TEMPLATE = `// Cloudflare Worker Secure Proxy (keeps APPS_SCRIPT_SECRET off the browser)
export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const incomingUrl = new URL(request.url);
    const targetUrl = new URL(env.APPS_SCRIPT_URL);
    if (request.method === 'GET') {
      targetUrl.searchParams.set('token', env.APPS_SCRIPT_SECRET);
      targetUrl.searchParams.set('action', incomingUrl.searchParams.get('action') || 'list');
      const tab = incomingUrl.searchParams.get('tab');
      if (tab) targetUrl.searchParams.set('tab', tab);
      const res = await fetch(targetUrl.toString());
      return new Response(await res.text(), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    if (request.method === 'POST') {
      const payload = await request.json();
      payload.token = env.APPS_SCRIPT_SECRET;
      const res = await fetch(env.APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      return new Response(await res.text(), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    return new Response('Method Not Allowed', { status: 405, headers: cors });
  },
};`;

const cellText = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());

export const SheetsAndServerlessHub: React.FC<SheetsAndServerlessHubProps> = ({
  beneficiaries,
  allSheetSettings,
  assignedBranches,
  assignedSections,
  isExecutiveOversight,
  lang,
  canSyncSheets,
  onReauthorizeSheets,
  onSaveSetting,
  onImportRows,
  onImportSectionPrograms,
  onImportSectionOrgs,
}) => {
  // Available Sheet Config Targets: Primary (14/15 66-GN Registry) + 8 Core DS Branches + 16 Social Services Sections
  const sectionTargets = useMemo(() => {
    const items: {
      docId: string;
      sectionKey: '01_02' | WorkspaceSectionId;
      labelSi: string;
      labelEn: string;
      labelTa: string;
      programModule?: DivisionProgramModule;
    }[] = [
      {
        docId: 'sheet_config',
        sectionKey: '01_02',
        labelSi: '14 & 15. ආබාධිත හා වැඩිහිටි ලේඛනය (වසම් ටැබ් 66)',
        labelEn: '14 & 15. Disability & Elderly Registry (66 GN Tabs)',
        labelTa: '14 & 15. மாற்றுத்திறன் & முதியோர் பதிவு (66 பிரிவுகள்)',
      },
      ...DS_BRANCHES_8.map((b) => ({
        docId: `section_${b.id}`,
        sectionKey: b.id as BranchId,
        labelSi: `අංශය ${b.labelSi}`,
        labelEn: `Branch ${b.labelEn}`,
        labelTa: `பிரிவு ${b.labelTa}`,
      })),
      ...SERVICE_SECTIONS_16.map((s) => ({
        docId: `section_${s.id}`,
        sectionKey: s.id as SectionId,
        labelSi: s.labelSi,
        labelEn: s.labelEn,
        labelTa: s.labelTa,
        programModule: (s.id === '08'
          ? 'vocational_livelihood'
          : s.id === '16'
          ? 'field_inspection'
          : 'medical_destitute') as DivisionProgramModule,
      })),
    ];

    if (isExecutiveOversight) return items;
    const allowedSec = new Set<SectionId>(assignedSections);
    const allowedBr = new Set<BranchId>(assignedBranches);
    return items.filter((item) => {
      if (item.sectionKey === '01_02') {
        return allowedSec.has('14') || allowedSec.has('15') || allowedSec.has('01') || allowedSec.has('02');
      }
      if (isBranchId(item.sectionKey)) return allowedBr.has(item.sectionKey);
      return allowedSec.has(item.sectionKey);
    });
  }, [isExecutiveOversight, assignedBranches, assignedSections]);

  const [selectedDocId, setSelectedDocId] = useState<string>(
    () => sectionTargets[0]?.docId || 'sheet_config'
  );

  const activeTarget = useMemo(
    () => sectionTargets.find((x) => x.docId === selectedDocId) || sectionTargets[0],
    [sectionTargets, selectedDocId]
  );

  const activeSetting = allSheetSettings[activeTarget?.docId || 'sheet_config'] || null;
  const isPrimaryRegistrySheet = activeTarget?.docId === 'sheet_config';

  const [subTab, setSubTab] = useState<'oauth' | 'serverless'>('oauth');
  const [ownerEmail, setOwnerEmail] = useState(
    activeSetting?.ownerEmail || DEFAULT_SHEET_OWNER_EMAIL
  );
  const [sheetInput, setSheetInput] = useState(activeSetting?.spreadsheetId || '');
  const [meta, setMeta] = useState<SpreadsheetMeta | null>(null);
  const [selectedTab, setSelectedTab] = useState(activeSetting?.sheetTitle || '');
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<SheetColumnMapping | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [appsScriptUrl, setAppsScriptUrl] = useState(activeSetting?.appsScriptUrl || '');
  const [appsScriptSecret, setAppsScriptSecret] = useState('');
  const [gasTabs, setGasTabs] = useState<{ title: string; rowCount: number }[]>([]);
  const [gasSelectedTab, setGasSelectedTab] = useState<string>('__ALL__');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [confirmAction, setConfirmAction] = useState<
    | null
    | { kind: 'import_oauth' }
    | { kind: 'import_all_oauth' }
    | { kind: 'push_oauth' }
    | { kind: 'push_all_oauth' }
    | { kind: 'import_gas' }
    | { kind: 'push_gas'; mode: 'single' | 'by_gn' }
  >(null);

  // Sync local inputs when switching section docId
  useEffect(() => {
    const s = allSheetSettings[selectedDocId];
    setSheetInput(s?.spreadsheetId || '');
    setSelectedTab(s?.sheetTitle || '');
    setAppsScriptUrl(s?.appsScriptUrl || '');
    setOwnerEmail(s?.ownerEmail || DEFAULT_SHEET_OWNER_EMAIL);
    setMeta(null);
    setRawRows([]);
    setMapping(null);
    setGasTabs(
      Array.isArray(s?.discoveredTabs)
        ? s.discoveredTabs.map((tTitle) => ({ title: tTitle, rowCount: 0 }))
        : []
    );
    setFeedback(null);
  }, [selectedDocId, allSheetSettings]);

  const ensureToken = async (): Promise<string | null> => {
    const existing = getSheetsAccessToken();
    if (existing) return existing;
    return await onReauthorizeSheets(ownerEmail || DEFAULT_SHEET_OWNER_EMAIL);
  };

  const handleLoadSpreadsheet = async () => {
    if (!sheetInput.trim()) {
      setFeedback({ type: 'err', text: 'Please paste your Google Sheet URL or Spreadsheet ID.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      let token = await ensureToken();
      if (!token) {
        setFeedback({ type: 'err', text: 'Google Sheets permission was not granted.' });
        return;
      }

      let loadedMeta: SpreadsheetMeta;
      try {
        loadedMeta = await fetchSpreadsheetMeta(sheetInput, token);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        if (msg.includes('401') || msg.includes('403') || msg.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT')) {
          setSheetsAccessToken(null);
          token = await onReauthorizeSheets(ownerEmail || DEFAULT_SHEET_OWNER_EMAIL);
          if (!token) throw firstErr;
          loadedMeta = await fetchSpreadsheetMeta(sheetInput, token);
        } else {
          throw firstErr;
        }
      }

      setMeta(loadedMeta);
      const tabToLoad =
        loadedMeta.sheets.find((s) => s.title === selectedTab)?.title ||
        loadedMeta.sheets[0]?.title ||
        '';
      setSelectedTab(tabToLoad);

      if (tabToLoad) {
        const values = await fetchSheetValues(sheetInput, tabToLoad, token);
        setRawRows(values);
        if (values.length > 0 && isPrimaryRegistrySheet) {
          setMapping(autoDetectColumnMapping(values[0]));
        }
      }

      const allTitles = loadedMeta.sheets.map((s) => s.title);
      if (canSyncSheets && activeTarget) {
        await onSaveSetting(
          {
            sectionId: activeTarget.sectionKey,
            ownerEmail: ownerEmail.trim() || DEFAULT_SHEET_OWNER_EMAIL,
            spreadsheetId: extractSpreadsheetId(sheetInput),
            sheetTitle: tabToLoad,
            appsScriptUrl: appsScriptUrl.trim(),
            discoveredTabs: allTitles,
            lastSyncedAt: new Date().toISOString(),
          },
          activeTarget.docId
        );
      }
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `"${loadedMeta.title}" සමඟ සම්බන්ධ විය — ටැබ් ${loadedMeta.sheets.length} ක් හඳුනා ගන්නා ලදී.`,
          `Connected to "${loadedMeta.title}" — ${loadedMeta.sheets.length} tab(s) detected.`,
          `"${loadedMeta.title}" உடன் இணைக்கப்பட்டது — ${loadedMeta.sheets.length} தாவல்கள் கண்டறியப்பட்டன.`
        ),
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Failed to connect.';
      if (
        code === 'auth/popup-closed-by-user' ||
        msg.includes('popup-closed-by-user') ||
        code === 'auth/popup-blocked' ||
        msg.includes('popup-blocked')
      ) {
        setFeedback({
          type: 'err',
          text: t(
            lang,
            'Google අවසර කවුළුව වැසී ඇත හෝ අවහිර වී ඇත. නව Tab එකක App එක විවෘත කර උත්සාහ කරන්න — නැතහොත් Apps Script ටැබය භාවිතා කරන්න.',
            'The Google authorization popup was closed or blocked. Open in a new tab or use Apps Script.',
            'பாப்-அப் தடுக்கப்பட்டது. புதிய தாவலில் திறக்கவும் அல்லது Apps Script பயன்படுத்தவும்.'
          ),
        });
      } else {
        setFeedback({ type: 'err', text: msg });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleManualAuthorize = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const token = await onReauthorizeSheets(ownerEmail || DEFAULT_SHEET_OWNER_EMAIL);
      if (token) {
        setFeedback({
          type: 'ok',
          text: t(
            lang,
            `${ownerEmail || DEFAULT_SHEET_OWNER_EMAIL} සඳහා Google Sheets අවසරය ලබා දෙන ලදී.`,
            `Google Sheets authorized for ${ownerEmail || DEFAULT_SHEET_OWNER_EMAIL}.`,
            `${ownerEmail || DEFAULT_SHEET_OWNER_EMAIL} க்கு Google Sheets அனுமதி வழங்கப்பட்டது.`
          ),
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Authorization failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchTab = async (newTab: string) => {
    setSelectedTab(newTab);
    const token = getSheetsAccessToken();
    if (!token || !sheetInput.trim()) return;
    setBusy(true);
    try {
      const values = await fetchSheetValues(sheetInput, newTab, token);
      setRawRows(values);
      if (values.length > 0 && isPrimaryRegistrySheet) {
        setMapping(autoDetectColumnMapping(values[0]));
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Tab load failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDiscoverGasTabs = async () => {
    if (!appsScriptUrl.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetchAppsScriptTabs(appsScriptUrl, appsScriptSecret);
      setGasTabs(res.tabs);
      const tabTitles = res.tabs.map((tItem) => tItem.title);
      if (canSyncSheets && tabTitles.length > 0 && activeTarget) {
        await onSaveSetting(
          {
            sectionId: activeTarget.sectionKey,
            ownerEmail: ownerEmail.trim() || DEFAULT_SHEET_OWNER_EMAIL,
            spreadsheetId: extractSpreadsheetId(sheetInput),
            sheetTitle: tabTitles[0] || selectedTab,
            appsScriptUrl: appsScriptUrl.trim(),
            discoveredTabs: tabTitles,
            lastSyncedAt: new Date().toISOString(),
          },
          activeTarget.docId
        );
      }
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `"${res.spreadsheetTitle || 'Google Sheet'}" වෙතින් ටැබ් ${res.tabs.length} ක් හඳුනා ගන්නා ලදී.`,
          `Detected ${res.tabs.length} tab(s) from "${res.spreadsheetTitle || 'Google Sheet'}".`,
          `${res.tabs.length} தாவல்கள் கண்டறியப்பட்டன.`
        ),
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Tab discovery failed.' });
    } finally {
      setBusy(false);
    }
  };

  const mapRawRowsToSectionPrograms = (
    rows: string[][],
    mod: DivisionProgramModule,
    tabName: string
  ): DivisionProgramInput[] => {
    if (rows.length <= 1) return [];
    const headers = rows[0].map((h) => cellText(h).toLowerCase());
    const findCol = (keys: string[], fallback: number) => {
      const idx = headers.findIndex((h) => keys.some((k) => h.includes(k)));
      return idx >= 0 ? idx : fallback;
    };
    const nameIdx = findCol(['නම', 'name', 'මව', 'ගුරු', 'පෙර පාසල', 'entity'], 1);
    const refIdx = findCol(['අංකය', 'ref', 'ලේඛන', 'serial'], 0);
    const nicIdx = findCol(['nic', 'ජා.හැ', 'id'], 2);
    const phoneIdx = findCol(['දුරකථන', 'phone', 'tel'], 3);
    const gnIdx = findCol(['වසම', 'gn'], 4);
    const detailIdx = findCol(['විස්තර', 'detail', 'program'], 5);
    const amtIdx = findCol(['මුදල', 'ප්‍රමාණ', 'amount', 'rs'], 6);
    const dateIdx = findCol(['දිනය', 'date'], 7);
    const notesIdx = findCol(['සටහන්', 'remark', 'note'], 8);

    const cfg = DIVISION_PROGRAM_CATALOG[mod];
    return rows
      .slice(1)
      .filter((r) => Array.isArray(r) && r.some((c) => cellText(c).length > 0))
      .map((r, i) => ({
        programModule: mod,
        referenceNo: cellText(r[refIdx]) || `SH-${i + 1}`,
        beneficiaryOrEntityName: cellText(r[nameIdx]) || cellText(r[0]) || `Record ${i + 1}`,
        nicOrId: cellText(r[nicIdx]),
        phone: cellText(r[phoneIdx]),
        gnDivision: cellText(r[gnIdx]) || tabName || 'Matara DS',
        programDetail: cellText(r[detailIdx]) || cfg.presets[0],
        amountOrMetric: cellText(r[amtIdx]) || cfg.defaultAmount,
        status: 'active' as DivisionProgramStatus,
        recordDate: cellText(r[dateIdx]) || new Date().toISOString().slice(0, 10),
        remarks: cellText(r[notesIdx]),
      }));
  };

  const mapRawRowsToVoluntaryOrgs = (rows: string[][], tabName: string): VoluntaryOrgInput[] => {
    if (rows.length <= 1) return [];
    return rows
      .slice(1)
      .filter((r) => Array.isArray(r) && r.some((c) => cellText(c).length > 0))
      .map((r, i) => ({
        orgName: cellText(r[0]) || `Organization ${i + 1}`,
        regNo: cellText(r[1]) || `NGO-${i + 1}`,
        regDate: cellText(r[2]) || new Date().toISOString().slice(0, 10),
        address: cellText(r[3]) || 'Matara',
        gnDivision: cellText(r[4]) || tabName || 'Matara DS',
        registrationScope: 'ds',
        presidentInfo: cellText(r[5]),
        secretaryInfo: cellText(r[6]),
        treasurerInfo: cellText(r[7]),
        auditReportStatus: cellText(r[8]) || 'Pending',
        actionPlanStatus: cellText(r[9]) || 'Pending',
        progressReportStatus: cellText(r[10]) || 'Pending',
        lastAgmDate: cellText(r[11]),
        status: 'active',
      }));
  };

  const executeConfirmedSync = async () => {
    if (!confirmAction || !activeTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (confirmAction.kind === 'import_oauth') {
        if (rawRows.length <= 1) throw new Error('No data rows found below the header row.');

        if (isPrimaryRegistrySheet) {
          if (!mapping) throw new Error('Column mapping not ready.');
          const parsed = mapSheetRowsToBeneficiaries(rawRows, mapping, selectedTab);
          const { imported, skippedDuplicates } = await onImportRows(parsed, `Google Sheet (${selectedTab})`);
          setFeedback({
            type: 'ok',
            text: t(
              lang,
              `"${selectedTab}" ටැබයෙන් නව වාර්තා ${imported} ක් ඇතුළත් විය (${skippedDuplicates} මඟ හරින ලදී).`,
              `Imported ${imported} new records from "${selectedTab}" (${skippedDuplicates} existing skipped).`,
              `"${selectedTab}" இலிருந்து ${imported} பதிவுகள் சேர்க்கப்பட்டன.`
            ),
          });
        } else if (activeTarget.sectionKey === '09') {
          const parsedOrgs = mapRawRowsToVoluntaryOrgs(rawRows, selectedTab);
          const { imported } = await onImportSectionOrgs(parsedOrgs, `Section 09 (${selectedTab})`);
          setFeedback({
            type: 'ok',
            text: `Imported ${imported} Voluntary Organizations from "${selectedTab}".`,
          });
        } else if (activeTarget.programModule) {
          const parsedPrograms = mapRawRowsToSectionPrograms(
            rawRows,
            activeTarget.programModule,
            selectedTab
          );
          const { imported } = await onImportSectionPrograms(
            parsedPrograms,
            `Section ${activeTarget.sectionKey} (${selectedTab})`
          );
          setFeedback({
            type: 'ok',
            text: t(
              lang,
              `අංශය ${activeTarget.sectionKey} (${selectedTab}) වෙතින් වැඩසටහන් වාර්තා ${imported} ක් ආයාත කරන ලදී.`,
              `Imported ${imported} records into Section ${activeTarget.sectionKey} from "${selectedTab}".`,
              `பிரிவு ${activeTarget.sectionKey} இல் ${imported} பதிவுகள் சேர்க்கப்பட்டன.`
            ),
          });
        }
      } else if (confirmAction.kind === 'import_all_oauth') {
        if (!meta || meta.sheets.length === 0) throw new Error('Load spreadsheet tabs first.');
        const token = await ensureToken();
        if (!token) throw new Error('Google Sheets authorization required.');
        const allTitles = meta.sheets.map((s) => s.title);
        const { rows, tabCount } = await fetchAllTabsViaOAuth(sheetInput, allTitles, token);
        const { imported, skippedDuplicates } = await onImportRows(rows, `All ${tabCount} GN Tabs`);
        setFeedback({
          type: 'ok',
          text: t(
            lang,
            `වසම් ටැබ් ${tabCount} කින් නව වාර්තා ${imported} ක් ඇතුළත් විය (${skippedDuplicates} වෙනස් නොකර මඟ හරින ලදී).`,
            `Imported ${imported} records across ${tabCount} GN tabs (${skippedDuplicates} skipped unchanged).`,
            `${tabCount} பிரிவுகளில் இருந்து ${imported} பதிவுகள் சேர்க்கப்பட்டன.`
          ),
        });
      } else if (confirmAction.kind === 'push_oauth') {
        const token = await ensureToken();
        if (!token) throw new Error('Google Sheets authorization required.');
        const tabRecords = beneficiaries.filter((b) => b.gnDivision === selectedTab);
        const toSend = tabRecords.length > 0 ? tabRecords : beneficiaries;
        const count = await appendBeneficiariesToSheet(sheetInput, selectedTab, toSend, token, rawRows.length === 0);
        setFeedback({
          type: 'ok',
          text: `Appended ${count} new record(s) to "${selectedTab}" without altering existing rows.`,
        });
      } else if (confirmAction.kind === 'push_all_oauth') {
        if (!meta) throw new Error('Load spreadsheet tabs first.');
        const token = await ensureToken();
        if (!token) throw new Error('Google Sheets authorization required.');
        const { appended, tabsUpdated } = await appendBeneficiariesByGnTabOAuth(
          sheetInput,
          meta.sheets.map((s) => s.title),
          beneficiaries,
          token
        );
        setFeedback({
          type: 'ok',
          text: `Appended ${appended} new record(s) across ${tabsUpdated} matching GN tab(s).`,
        });
      } else if (confirmAction.kind === 'import_gas') {
        const res = await fetchFromAppsScript(appsScriptUrl, appsScriptSecret, gasSelectedTab);
        if (res.tabs.length > 0) {
          setGasTabs(res.tabs.map((tItem) => ({ title: tItem, rowCount: 0 })));
          if (canSyncSheets) {
            await onSaveSetting(
              {
                sectionId: activeTarget.sectionKey,
                ownerEmail: ownerEmail.trim() || DEFAULT_SHEET_OWNER_EMAIL,
                spreadsheetId: extractSpreadsheetId(sheetInput),
                sheetTitle: res.activeTab === '__ALL__' ? res.tabs[0] : res.activeTab,
                appsScriptUrl: appsScriptUrl.trim(),
                discoveredTabs: res.tabs,
                lastSyncedAt: new Date().toISOString(),
              },
              activeTarget.docId
            );
          }
        }
        const label =
          gasSelectedTab === '__ALL__'
            ? `All ${res.tabs.length || 1} GN Tabs (Apps Script)`
            : `Apps Script (${res.activeTab || gasSelectedTab})`;
        const { imported, skippedDuplicates } = await onImportRows(res.rows, label);
        setFeedback({
          type: 'ok',
          text: `Imported ${imported} new records across ${res.tabs.length || 1} tab(s) (${skippedDuplicates} unchanged).`,
        });
      } else if (confirmAction.kind === 'push_gas') {
        const modeTab = confirmAction.mode === 'by_gn' ? '__BY_GN__' : gasSelectedTab;
        const toPush =
          confirmAction.mode === 'single' && gasSelectedTab !== '__ALL__'
            ? beneficiaries.filter((b) => b.gnDivision === gasSelectedTab)
            : beneficiaries;
        const res = await pushToAppsScript(
          appsScriptUrl,
          appsScriptSecret,
          toPush.length > 0 ? toPush : beneficiaries,
          modeTab
        );
        setFeedback({
          type: 'ok',
          text: `Synced ${res.count} new record(s)${res.tabsUpdated ? ` across ${res.tabsUpdated} GN tabs` : ''} without modifying existing sheet data.`,
        });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Sync failed.' });
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  const copyCode = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  if (!activeTarget) {
    return (
      <div className="glass-surface rounded-2xl p-8 text-center text-xs text-emerald-900/75 dark:text-emerald-200/80">
        No section sheets available for your assigned sections.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section Sheet Selector (Primary 01/02 66 GN Tabs + Sections 03-12 via matarasocialservice@gmail.com) */}
      <section className="glass-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
              <span>
                {t(
                  lang,
                  'අංශ 08 සහ සමාජ සේවා කොටස් 16 සඳහා Google Sheets සම්බන්ධතා (matarasocialservice@gmail.com)',
                  '8-Branch & 16-Section Google Sheets Hub (matarasocialservice@gmail.com)',
                  '8 பிரிவுகள் மற்றும் 16 சமூக சேவைப் பிரிவுகளுக்கான Google Sheets இணைப்பு'
                )}
              </span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {t(
                lang,
                'ප්‍රධාන වසම් 66 ලේඛනය (14 & 15) මෙන්ම අංශ 01–08 සහ සමාජ සේවා විෂය කොටස් 01–16 සඳහා වෙනම Google Sheet ගොනු සම්බන්ධ කරන්න.',
                'Manage the primary 66-GN-tab spreadsheet (14 & 15) and connect separate Google Sheets for all 8 DS Branches and 16 Social Services Sections.',
                'முதன்மை 66 பிரிவுகள் Sheet மற்றும் அனைத்து 8 பிரிவுகள், 16 சமூக சேவைப் பிரிவுகளுக்கான Sheets ஐ இணைக்கவும்.'
              )}
            </p>
          </div>

          <div className="text-xs text-slate-700 dark:text-slate-200 font-mono-tabular">
            {Object.keys(allSheetSettings).length} / 25{' '}
            {t(lang, 'Sheets සම්බන්ධිතයි', 'Linked Configs', 'இணைக்கப்பட்டது')}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
              {t(lang, 'සම්බන්ධ කරන අංශය තෝරන්න:', 'Select Section Sheet Target:', 'பிரிவைத் தேர்ந்தெடுக்கவும்:')}
            </label>
            <select
              value={activeTarget.docId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
            >
              {sectionTargets.map((item) => {
                const linked = Boolean(
                  allSheetSettings[item.docId]?.spreadsheetId ||
                    allSheetSettings[item.docId]?.appsScriptUrl
                );
                return (
                  <option key={item.docId} value={item.docId}>
                    {linked ? '✓ ' : ''}
                    {lang === 'si' ? item.labelSi : lang === 'ta' ? item.labelTa : item.labelEn}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
              {t(lang, 'Google Sheet හිමිකරු Email (OAuth Hint):', 'Sheet Owner Google Account:', 'Sheet உரிமையாளர் மின்னஞ்சல்:')}
            </label>
            <input
              type="email"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              placeholder={DEFAULT_SHEET_OWNER_EMAIL}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-mono-tabular text-emerald-950 dark:text-emerald-50"
            />
          </div>
        </div>
      </section>

      {/* Sub-navigation (Direct OAuth vs Serverless Apps Script) */}
      <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 p-1 rounded-xl bg-emerald-950/6 dark:bg-emerald-900/40">
          <button
            type="button"
            onClick={() => {
              setSubTab('oauth');
              setFeedback(null);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'oauth'
                ? 'bg-emerald-900 dark:bg-emerald-600 text-white'
                : 'text-emerald-900/75 dark:text-emerald-200/80 hover:text-emerald-950 dark:hover:text-white'
            }`}
          >
            {t(lang, 'සෘජු Google Sheet (OAuth)', 'Direct Google Sheet (OAuth)', 'நேரடி Google Sheet (OAuth)')}
          </button>
          {isPrimaryRegistrySheet && (
            <button
              type="button"
              onClick={() => {
                setSubTab('serverless');
                setFeedback(null);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                subTab === 'serverless'
                  ? 'bg-emerald-900 dark:bg-emerald-600 text-white'
                  : 'text-emerald-900/75 dark:text-emerald-200/80 hover:text-emerald-950 dark:hover:text-white'
              }`}
            >
              {t(lang, 'Apps Script + වසම් ටැබ් 66', 'Apps Script & 66 GN Tabs', 'Apps Script (66 பிரிவுகள்)')}
            </button>
          )}
        </div>

        <div className="text-xs text-emerald-900/70 dark:text-emerald-200/75">
          {activeSetting?.discoveredTabs && activeSetting.discoveredTabs.length > 0 && (
            <span className="font-semibold text-emerald-900 dark:text-emerald-200 mr-2">
              {activeSetting.discoveredTabs.length} tabs ·
            </span>
          )}
          {activeSetting?.lastSyncedAt
            ? `Last synced: ${new Date(activeSetting.lastSyncedAt).toLocaleString()}`
            : t(lang, 'තවමත් සමමුහුර්ත කර නොමැත', 'Not synced yet', 'இன்னும் இணைக்கப்படவில்லை')}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-5 py-3.5 text-xs font-medium border space-y-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <p>{feedback.text}</p>
        </div>
      )}

      {subTab === 'oauth' || !isPrimaryRegistrySheet ? (
        <div className="space-y-6">
          <section className="glass-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
                  <span>
                    {lang === 'si'
                      ? activeTarget.labelSi
                      : lang === 'ta'
                      ? activeTarget.labelTa
                      : activeTarget.labelEn}
                  </span>
                </h3>
                <p className="text-xs text-emerald-900/70 dark:text-emerald-200/75 mt-1">
                  {t(
                    lang,
                    `${ownerEmail || DEFAULT_SHEET_OWNER_EMAIL} ගිණුමේ Google Sheet URL හෝ ID ඇතුළත් කර අවසර ලබාදෙන්න.`,
                    `Connect the Google Sheet owned by ${ownerEmail || DEFAULT_SHEET_OWNER_EMAIL} and import rows into this section.`,
                    `${ownerEmail || DEFAULT_SHEET_OWNER_EMAIL} கணக்கின் Google Sheet URL ஐ இணைக்கவும்.`
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={handleManualAuthorize}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200 border border-amber-300/70 dark:border-amber-700 text-xs font-semibold hover:bg-amber-200 shrink-0 disabled:opacity-60"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  {getSheetsAccessToken()
                    ? t(lang, 'නැවත අවසර දෙන්න', 'Switch / Re-authorize Google', 'அனுமதி புதுப்பி')
                    : t(lang, 'matarasocialservice@gmail අවසරය', 'Authorize Google Sheets', 'Google அனுமதி')}
                </span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/1ABC.../edit"
                className="flex-1 px-4 py-2.5 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
              />
              <button
                type="button"
                onClick={handleLoadSpreadsheet}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                <span>
                  {t(lang, 'Sheet හඳුනාගෙන සුරකින්න', 'Detect Tabs & Save', 'தாவல்களைக் கண்டறி & சேமி')}
                </span>
              </button>
            </div>

            {meta && (
              <div className="pt-3 border-t border-emerald-900/10 dark:border-emerald-700/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                      {t(lang, 'ටැබය තෝරන්න:', 'Select Tab:', 'தாவல்:')}
                    </label>
                    <select
                      value={selectedTab}
                      onChange={(e) => handleSwitchTab(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
                    >
                      {meta.sheets.map((s) => (
                        <option key={s.sheetId} value={s.title}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-emerald-900/70 dark:text-emerald-200/75 font-mono-tabular">
                      {meta.sheets.length} tabs · {Math.max(0, rawRows.length - 1)} rows
                    </span>
                  </div>
                </div>

                {canSyncSheets && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy || rawRows.length <= 1}
                      onClick={() => setConfirmAction({ kind: 'import_oauth' })}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50"
                    >
                      <ArrowDownToLine className="w-4 h-4" />
                      <span>
                        {t(
                          lang,
                          `තෝරාගත් ටැබය ආයාත කරන්න (${Math.max(0, rawRows.length - 1)})`,
                          `Import Selected Tab (${Math.max(0, rawRows.length - 1)})`,
                          `தாவலை இறக்கு (${Math.max(0, rawRows.length - 1)})`
                        )}
                      </span>
                    </button>

                    {isPrimaryRegistrySheet && (
                      <>
                        <button
                          type="button"
                          disabled={busy || meta.sheets.length === 0}
                          onClick={() => setConfirmAction({ kind: 'import_all_oauth' })}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-950 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50"
                        >
                          <Layers className="w-4 h-4" />
                          <span>
                            {t(
                              lang,
                              `සියලුම වසම් ටැබ් (${meta.sheets.length}) ආයාත කරන්න`,
                              `Import All ${meta.sheets.length} GN Tabs`,
                              `அனைத்து ${meta.sheets.length} தாவல்கள்`
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || beneficiaries.length === 0}
                          onClick={() => setConfirmAction({ kind: 'push_oauth' })}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/20 dark:border-emerald-700/50 text-emerald-950 dark:text-emerald-100 text-xs font-semibold hover:bg-emerald-50 disabled:opacity-50"
                        >
                          <ArrowUpFromLine className="w-4 h-4" />
                          <span>
                            {t(lang, `"${selectedTab}" වෙත නව දත්ත යවන්න`, `Append to "${selectedTab}"`, `"${selectedTab}" இல் சேர்`)}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || beneficiaries.length === 0}
                          onClick={() => setConfirmAction({ kind: 'push_all_oauth' })}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
                        >
                          <ArrowUpFromLine className="w-4 h-4" />
                          <span>
                            {t(lang, 'වසම අනුව අදාළ ටැබ් 66 ටම යවන්න', 'Push Each to Matching GN Tab', 'பிரிவு வாரியாக அனுப்பு')}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {isPrimaryRegistrySheet && rawRows.length > 0 && mapping && (
            <section className="glass-surface rounded-2xl p-6 space-y-4">
              <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-50">
                {t(lang, 'හඳුනාගත් තීරු (Detected Column Mapping)', 'Detected Sheet Headers', 'கண்டறியப்பட்ட நெடுவரிசைகள்')}
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
                {(
                  [
                    ['serialNo', 'අනු අංකය'],
                    ['fileNo', 'ලේඛන අංකය'],
                    ['name', 'නම'],
                    ['guardianName', 'භාරකරුගේ නම'],
                    ['address', 'ලිපිනය'],
                    ['disabilityStatus', 'ආබාධිත භාවය'],
                    ['phone', 'දුරකථන අංකය'],
                    ['nic', 'ජා.හැ.අංකය'],
                    ['dob', 'උපන් දිනය'],
                    ['gender', 'ස්ත්‍රී පුරුෂ භාවය'],
                    ['qrCode', 'QR අංකය'],
                    ['rehabPlan', 'පුණරුත්තාපන සැලසුම්'],
                  ] as [keyof SheetColumnMapping, string][]
                ).map(([fieldKey, label]) => (
                  <div
                    key={fieldKey}
                    className="rounded-xl bg-white/80 dark:bg-emerald-950/70 border border-emerald-900/10 dark:border-emerald-700/40 p-2.5"
                  >
                    <p className="font-semibold text-emerald-950 dark:text-emerald-100 truncate mb-1">
                      {label}
                    </p>
                    <select
                      value={mapping[fieldKey]}
                      onChange={(e) => setMapping({ ...mapping, [fieldKey]: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded-lg bg-emerald-50/70 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-[11px] text-emerald-950 dark:text-emerald-50"
                    >
                      {rawRows[0].map((colHeader, idx) => (
                        <option key={idx} value={idx}>
                          Col {idx + 1}: {String(colHeader ?? '')}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <section className="glass-surface rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                <Cloud className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
                <span>
                  {t(
                    lang,
                    'Google Apps Script / Cloudflare (වසම් ටැබ් 66 සමමුහුර්තකරණය)',
                    'Serverless Apps Script / Cloudflare Worker (66 GN Tabs)',
                    'Apps Script / Cloudflare (66 பிரிவுகள்)'
                  )}
                </span>
              </h3>
              <p className="text-xs text-emerald-900/70 dark:text-emerald-200/75 mt-1">
                {t(
                  lang,
                  'Google Sheet හි වසම් 66 ටැබ් සියල්ලම ස්වයංක්‍රීයව හඳුනාගෙන පවතින දත්ත වෙනස් නොවී අදාළ වසම් ටැබයටම සමමුහුර්ත කරයි.',
                  'Automatically discovers all 66 GN tabs and syncs new rows to matching GN tabs without altering existing data.',
                  '66 கிராம சேவகர் தாவல்களையும் கண்டறிந்து தரவு மாற்றமின்றி ஒத்திசைக்கும்.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                  Apps Script Web App / Worker URL
                </label>
                <input
                  type="url"
                  value={appsScriptUrl}
                  onChange={(e) => setAppsScriptUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-mono-tabular text-emerald-950 dark:text-emerald-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                  API Secret Token (kept in memory only)
                </label>
                <input
                  type="password"
                  value={appsScriptSecret}
                  onChange={(e) => setAppsScriptSecret(e.target.value)}
                  placeholder="Enter your ScriptProperties API_SECRET"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-mono-tabular text-emerald-950 dark:text-emerald-50"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={busy || !appsScriptUrl.trim()}
                onClick={handleDiscoverGasTabs}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-700/25 dark:border-emerald-600/50 text-emerald-950 dark:text-emerald-100 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50"
              >
                <Layers className="w-4 h-4" />
                <span>
                  {t(lang, `වසම් ටැබ් හඳුනාගන්න (${gasTabs.length})`, `Detect All GN Tabs (${gasTabs.length})`, `தாவல்கள் (${gasTabs.length})`)}
                </span>
              </button>

              <select
                value={gasSelectedTab}
                onChange={(e) => setGasSelectedTab(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold min-w-[220px] text-emerald-950 dark:text-emerald-50"
              >
                <option value="__ALL__">
                  {t(lang, `සියලුම වසම් ටැබ් (${gasTabs.length || 'All'})`, `All Discovered GN Tabs (${gasTabs.length || 'All'})`, `அனைத்து தாவல்கள்`)}
                </option>
                {gasTabs.map((tItem) => (
                  <option key={tItem.title} value={tItem.title}>
                    {tItem.title} {tItem.rowCount > 0 ? `(${tItem.rowCount})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {canSyncSheets && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={busy || !appsScriptUrl.trim()}
                  onClick={() => setConfirmAction({ kind: 'import_gas' })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  <span>
                    {gasSelectedTab === '__ALL__'
                      ? t(lang, 'සියලුම වසම් ටැබ් වෙතින් ගන්න', 'Import All GN Tabs', 'அனைத்து தாவல்களில் இருந்து இறக்கு')
                      : t(lang, `"${gasSelectedTab}" ටැබයෙන් ගන්න`, `Import "${gasSelectedTab}"`, `"${gasSelectedTab}" இறக்கு`)}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy || !appsScriptUrl.trim() || beneficiaries.length === 0}
                  onClick={() => setConfirmAction({ kind: 'push_gas', mode: 'by_gn' })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
                >
                  <ArrowUpFromLine className="w-4 h-4" />
                  <span>
                    {t(lang, 'අදාළ වසම් ටැබ් වෙතම යවන්න', 'Push Each to Matching GN Tab', 'பிரிவு வாரியாக அனுப்பு')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveSetting(
                      {
                        sectionId: activeTarget.sectionKey,
                        ownerEmail: ownerEmail.trim() || DEFAULT_SHEET_OWNER_EMAIL,
                        spreadsheetId: extractSpreadsheetId(sheetInput),
                        sheetTitle:
                          gasSelectedTab === '__ALL__' ? gasTabs[0]?.title || selectedTab : gasSelectedTab,
                        appsScriptUrl: appsScriptUrl.trim(),
                        discoveredTabs: gasTabs.map((tItem) => tItem.title),
                        lastSyncedAt: new Date().toISOString(),
                      },
                      activeTarget.docId
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-950/5 dark:bg-emerald-900/40 text-emerald-950 dark:text-emerald-100 text-xs font-semibold hover:bg-emerald-950/10"
                >
                  {t(lang, 'Endpoint සුරකින්න', 'Save Endpoint URL', 'சேமி')}
                </button>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="glass-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-50">
                    1. Google Apps Script (Code.gs — 66 GN Tabs)
                  </h4>
                  <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/70">
                    Extensions → Apps Script → Paste & Deploy New Version
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyCode('gas', APPS_SCRIPT_TEMPLATE)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold"
                >
                  {copiedKey === 'gas' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'gas' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-emerald-950 text-emerald-100 text-[11px] font-mono-tabular overflow-x-auto max-h-72">
                {APPS_SCRIPT_TEMPLATE}
              </pre>
            </section>

            <section className="glass-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-50">
                    2. Cloudflare Worker Proxy (worker.js)
                  </h4>
                  <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/70">
                    Cloudflare Worker env secrets (APPS_SCRIPT_URL, APPS_SCRIPT_SECRET)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyCode('cf', CLOUDFLARE_WORKER_TEMPLATE)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold"
                >
                  {copiedKey === 'cf' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'cf' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-emerald-950 text-emerald-100 text-[11px] font-mono-tabular overflow-x-auto max-h-72">
                {CLOUDFLARE_WORKER_TEMPLATE}
              </pre>
            </section>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        lang={lang}
        title={
          confirmAction?.kind === 'push_oauth' ||
          confirmAction?.kind === 'push_all_oauth' ||
          confirmAction?.kind === 'push_gas'
            ? t(lang, 'Google Sheet වෙත නව දත්ත යැවීම තහවුරු කරන්න', 'Confirm Updating Google Sheet?', 'Google Sheet புதுப்பிப்பை உறுதி செய்யவா?')
            : t(lang, 'Google Sheet වෙතින් දත්ත ආයාත කිරීම තහවුරු කරන්න', 'Confirm Importing from Google Sheet?', 'Google Sheet இறக்குமதியை உறுதி செய்யவா?')
        }
        description={
          confirmAction?.kind === 'push_oauth'
            ? `This will append only NEW beneficiary records to tab "${selectedTab}" without overwriting existing rows.`
            : confirmAction?.kind === 'push_all_oauth'
            ? `This will route and append only NEW beneficiary records to their exact matching GN Division tab across ${meta?.sheets.length || 0} sheet tabs.`
            : confirmAction?.kind === 'import_all_oauth'
            ? `This will read all ${meta?.sheets.length || 0} GN Division tabs, preserve exact values, and import new beneficiary records.`
            : confirmAction?.kind === 'import_oauth'
            ? isPrimaryRegistrySheet
              ? `This will import new beneficiary rows from tab "${selectedTab}" (${EXPECTED_SHEET_HEADERS.slice(0, 4).join(', ')}...).`
              : `This will import rows from tab "${selectedTab}" into Section ${activeTarget.sectionKey}.`
            : confirmAction?.kind === 'push_gas'
            ? `This will safely append only NEW records to their matching GN Division tab via Apps Script.`
            : `This will fetch exact rows from ${gasSelectedTab === '__ALL__' ? 'all discovered GN tabs' : `"${gasSelectedTab}"`} via Apps Script.`
        }
        confirmLabel={t(lang, 'තහවුරු කර ක්‍රියාත්මක කරන්න', 'Confirm & Proceed', 'உறுதி செய்து தொடர்')}
        loading={busy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeConfirmedSync}
      />
    </div>
  );
};
