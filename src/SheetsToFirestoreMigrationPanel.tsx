import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppLanguage, ExternalAppsConfig, StaffMember } from '../types';
import { t } from '../utils/i18n';
import {
  clearLocalLegacyGasCaches,
  downloadJsonBackup,
  migrateLeaveSheetToFirestore,
  migratePersonalFilesSheetToFirestore,
  type LeaveMigrationResult,
  type MigrationProgress,
  type PfmsMigrationResult,
} from '../services/sheetsToFirestoreMigration';

interface SheetsToFirestoreMigrationPanelProps {
  mode: 'leave_management' | 'personal_files';
  config: ExternalAppsConfig;
  officeId: string;
  districtId: string;
  officeName?: string;
  staffMembers: StaffMember[];
  lang: AppLanguage;
  getFirebaseIdToken: () => Promise<string | null>;
  onSwitchToFirestoreOnly: (target: 'leave_management' | 'personal_files') => Promise<void>;
}

export const SheetsToFirestoreMigrationPanel: React.FC<SheetsToFirestoreMigrationPanelProps> = ({
  mode,
  config,
  officeId,
  districtId,
  officeName,
  staffMembers,
  lang,
  getFirebaseIdToken,
  onSwitchToFirestoreOnly,
}) => {
  const isLeave = mode === 'leave_management';
  const rawSavedUrl = (isLeave ? config.leaveAppUrl : config.personalFilesAppUrl).trim();
  const isGasEndpoint = (u: string) =>
    /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:$|\?)/i.test(u.trim());
  const resolveInitialGasUrl = (): string => {
    if (isGasEndpoint(rawSavedUrl)) return rawSavedUrl;
    try {
      const localKey = isLeave ? 'mds_apps_script_url' : 'matara_pfms_gas_webapp_url';
      const localVal = (window.localStorage.getItem(localKey) || '').trim();
      if (isGasEndpoint(localVal)) return localVal;
    } catch {
      // Ignore storage access errors
    }
    return '';
  };
  const isAlreadyFirestoreOnly = !rawSavedUrl;

  const [sourceUrl, setSourceUrl] = useState(resolveInitialGasUrl);
  const [includeDocs, setIncludeDocs] = useState(true);
  const [autoDownloadBackup, setAutoDownloadBackup] = useState(true);
  const [showPfmsLogin, setShowPfmsLogin] = useState(false);
  const [pfmsNic, setPfmsNic] = useState('');
  const [pfmsPassword, setPfmsPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<MigrationProgress | null>(null);
  const [leaveResult, setLeaveResult] = useState<LeaveMigrationResult | null>(null);
  const [pfmsResult, setPfmsResult] = useState<PfmsMigrationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [cutoverConfirmOpen, setCutoverConfirmOpen] = useState(false);
  const [cutoverBusy, setCutoverBusy] = useState(false);
  const [cutoverDoneMsg, setCutoverDoneMsg] = useState('');

  useEffect(() => {
    setSourceUrl(resolveInitialGasUrl());
    setErrorMsg('');
    setCutoverDoneMsg('');
  }, [rawSavedUrl, mode]);

  const handleRunImport = async () => {
    setErrorMsg('');
    setCutoverDoneMsg('');
    const targetUrl = sourceUrl.trim();
    if (!targetUrl) {
      setErrorMsg(
        t(
          lang,
          'කරුණාකර පැරණි Google Apps Script URL (/exec) එක ඇතුළත් කරන්න.',
          'Please paste the existing Google Apps Script URL (/exec) first.',
          'Google Apps Script URL (/exec) ஐ உள்ளிடவும்.'
        )
      );
      return;
    }
    setBusy(true);
    setProgress({ stage: t(lang, 'ආරම්භ වෙමින්...', 'Starting...', 'தொடங்குகிறது...'), current: 0, total: 1 });
    try {
      if (isLeave) {
        const res = await migrateLeaveSheetToFirestore({
          scriptUrl: targetUrl,
          officeId,
          districtId,
          officeName,
          portalStaffMembers: staffMembers,
          getFirebaseIdToken,
          onProgress: setProgress,
        });
        setLeaveResult(res);
        if (autoDownloadBackup) {
          downloadJsonBackup(
            `leave_google_sheet_backup_${officeId}_${new Date().toISOString().slice(0, 10)}.json`,
            res.bundle
          );
        }
      } else {
        const res = await migratePersonalFilesSheetToFirestore({
          gasUrl: targetUrl,
          officeId,
          districtId,
          includeDocs,
          pfmsCredentials:
            pfmsNic.trim() && pfmsPassword
              ? { nicNo: pfmsNic.trim(), password: pfmsPassword }
              : undefined,
          getFirebaseIdToken,
          onProgress: setProgress,
        });
        setPfmsResult(res);
        setPfmsPassword('');
        if (autoDownloadBackup) {
          downloadJsonBackup(
            `personal_files_google_sheet_backup_${officeId}_${new Date().toISOString().slice(0, 10)}.json`,
            res.bundle
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      if (!isLeave && /UrlFetchApp|script\.external_request|SSO verification failed/i.test(msg)) {
        setShowPfmsLogin(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCutover = async () => {
    setCutoverBusy(true);
    setErrorMsg('');
    try {
      await onSwitchToFirestoreOnly(mode);
      clearLocalLegacyGasCaches();
      setCutoverConfirmOpen(false);
      setCutoverDoneMsg(
        t(
          lang,
          'සාර්ථකයි! මෙම කොටස දැන් 100% Firestore-Only ලෙස ක්‍රියාත්මක වේ. පැරණි Google Sheet එක ආරක්ෂිත backup එකක් ලෙස එලෙසම පවතී.',
          'Success! This module is now running 100% Firestore-Only. Your original Google Sheet remains untouched as a backup.',
          'வெற்றி! இந்தப் பகுதி இப்போது 100% Firestore-Only முறையில் இயங்குகிறது.'
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setCutoverBusy(false);
    }
  };

  const pct =
    progress && progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/80 bg-gradient-to-br from-indigo-50/90 via-white to-purple-50/70 dark:from-indigo-950/50 dark:via-slate-900 dark:to-purple-950/40 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Database className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-950 dark:text-white">
              {isLeave
                ? t(
                    lang,
                    'Leave Portal: Google Sheet → Firestore එක්වර මාරු කිරීම (One-Time Import)',
                    'Leave Portal: Google Sheet → Firestore One-Time Import',
                    'Leave Portal: Google Sheet → Firestore ஒருமுறை இறக்குமதி'
                  )
                : t(
                    lang,
                    'Personal Files: Google Sheet → Firestore එක්වර මාරු කිරීම (One-Time Import)',
                    'Personal Files: Google Sheet → Firestore One-Time Import',
                    'Personal Files: Google Sheet → Firestore ஒருமுறை இறக்குமதி'
                  )}
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              {t(
                lang,
                'පැරණි Google Sheet දත්ත වලට කිසිදු හානියක් නොවී Firestore එකට පිටපත් කර, වේගවත් Firestore-Only mode එකට මාරු වන්න.',
                'Safely copy all existing Google Sheet data into Firestore with a JSON backup, then switch to fast Firestore-Only mode.',
                'பழைய Google Sheet தரவை பாதுகாப்பாக Firestore-க்கு நகலெடுத்து Firestore-Only முறைக்கு மாறவும்.'
              )}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
            isAlreadyFirestoreOnly
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {isAlreadyFirestoreOnly
            ? t(lang, 'දැන් Firestore-Only', 'Firestore-Only Active', 'Firestore-Only இயக்கத்தில்')
            : t(lang, 'Google Sheet (GAS) සක්‍රීයයි', 'Google Sheet (GAS) Active', 'Google Sheet இயக்கத்தில்')}
        </span>
      </div>

      {/* Step 1: Source URL */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-bold text-slate-800 dark:text-slate-200">
          {t(
            lang,
            'පියවර 1: දත්ත ලබාගන්නා Google Apps Script URL (/exec)',
            'Step 1: Source Google Apps Script URL (/exec)',
            'படி 1: Google Apps Script URL (/exec)'
          )}
        </label>
        <input
          type="url"
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          placeholder="https://script.google.com/macros/s/AKfycb.../exec"
          disabled={busy}
          className="w-full px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
        />
        <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-700 dark:text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={autoDownloadBackup}
              onChange={(e) => setAutoDownloadBackup(e.target.checked)}
              className="rounded border-slate-300 text-indigo-700"
            />
            <span>
              {t(
                lang,
                'Import කිරීමේදී JSON Backup එකක් බාගත කරන්න',
                'Auto-download JSON backup during import',
                'JSON காப்புப்பிரதியை தானாகப் பதிவிறக்கவும்'
              )}
            </span>
          </label>
          {!isLeave && (
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDocs}
                onChange={(e) => setIncludeDocs(e.target.checked)}
                className="rounded border-slate-300 text-indigo-700"
              />
              <span>
                {t(
                  lang,
                  'Google Drive ලේඛන සබැඳි (Document Links) ද එක් කරන්න',
                  'Also import Google Drive document links',
                  'Google Drive ஆவண இணைப்புகளையும் இறக்குமதி செய்க'
                )}
              </span>
            </label>
          )}
        </div>

        {!isLeave && (
          <div className="pt-2 space-y-2">
            <button
              type="button"
              onClick={() => setShowPfmsLogin((prev) => !prev)}
              className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 underline cursor-pointer"
            >
              {showPfmsLogin
                ? t(
                    lang,
                    'විකල්ප Personal Files Admin පිවිසුම සඟවන්න',
                    'Hide Personal Files Admin login',
                    'Personal Files நிர்வாக உள்நுழைவை மறைக்கவும்'
                  )
                : t(
                    lang,
                    'SSO / UrlFetchApp දෝෂයක් එන්නේද? Personal Files Admin NIC & Password මගින් කෙලින්ම Import කරන්න',
                    'Getting an SSO / UrlFetchApp error? Sign in with Personal Files Admin NIC & Password',
                    'SSO / UrlFetchApp பிழையா? Personal Files நிர்வாக NIC & கடவுச்சொல் மூலம் இறக்குமதி செய்க'
                  )}
            </button>

            {showPfmsLogin && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/40 p-3 space-y-2">
                <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                  {t(
                    lang,
                    'මෙම ක්‍රමය Google Apps Script හි UrlFetchApp අවසරය නොමැතිවම දත්ත කෙලින්ම ලබා ගනී (මුරපදය කිසිවිටෙක සුරකින්නේ නැත).',
                    'This bypasses UrlFetchApp authorization and reads directly from your Google Sheet (your password is never stored).',
                    'இது UrlFetchApp அனுமதியின்றி நேரடியாகத் தரவைப் பெறும் (கடவுச்சொல் சேமிக்கப்படாது).'
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pfmsNic}
                    onChange={(e) => setPfmsNic(e.target.value)}
                    placeholder={t(lang, 'Admin NIC / Username', 'Admin NIC / Username', 'Admin NIC / Username')}
                    disabled={busy}
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="password"
                    value={pfmsPassword}
                    onChange={(e) => setPfmsPassword(e.target.value)}
                    placeholder={t(lang, 'Personal Files Password', 'Personal Files Password', 'Personal Files Password')}
                    disabled={busy}
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleRunImport}
          disabled={busy || !sourceUrl.trim()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm cursor-pointer"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRightLeft className="w-4 h-4" />}
          <span>
            {busy
              ? t(lang, 'Import වෙමින් පවතී...', 'Importing...', 'இறக்குமதி ஆகிறது...')
              : t(
                  lang,
                  'පියවර 2: Backup & Firestore වෙත Import කරන්න',
                  'Step 2: Backup & Import to Firestore',
                  'படி 2: காப்புப்பிரதி & Firestore இறக்குமதி'
                )}
          </span>
        </button>

        {!isAlreadyFirestoreOnly && (
          <button
            type="button"
            onClick={() => setCutoverConfirmOpen(true)}
            disabled={busy || cutoverBusy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {t(
                lang,
                'පියවර 3: Firestore-Only Mode සක්‍රීය කරන්න',
                'Step 3: Switch to Firestore-Only Mode',
                'படி 3: Firestore-Only முறைக்கு மாறவும்'
              )}
            </span>
          </button>
        )}
      </div>

      {/* Progress Bar */}
      {progress && busy && (
        <div className="space-y-1.5 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-indigo-200 dark:border-indigo-800 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-900 dark:text-indigo-200">
            <span>{progress.stage}</span>
            <span>{pct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-indigo-100 dark:bg-indigo-900/60 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-600 to-purple-600 transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {/* Error */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-900 dark:text-rose-100 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{errorMsg}</span>
        </div>
      )}

      {/* Cutover Done */}
      {cutoverDoneMsg && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-100 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{cutoverDoneMsg}</span>
        </div>
      )}

      {/* Leave Import Summary */}
      {leaveResult && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950/70 p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {t(lang, 'Leave දත්ත Firestore වෙත Import විය', 'Leave Data Imported to Firestore', 'Leave தரவு இறக்குமதி செய்யப்பட்டது')}
            </span>
            <button
              type="button"
              onClick={() =>
                downloadJsonBackup(
                  `leave_google_sheet_backup_${officeId}_${new Date().toISOString().slice(0, 10)}.json`,
                  leaveResult.bundle
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON Backup</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/50 p-2">
              <div className="text-slate-500 dark:text-slate-400">Staff Profiles</div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                {leaveResult.usersImported} <span className="text-[10px] font-normal text-emerald-700 dark:text-emerald-300">({leaveResult.mappedUsersCount} mapped)</span>
              </div>
            </div>
            <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/50 p-2">
              <div className="text-slate-500 dark:text-slate-400">Leave Requests</div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">{leaveResult.requestsImported}</div>
            </div>
            <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/50 p-2">
              <div className="text-slate-500 dark:text-slate-400">Field Duties / 177</div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                {leaveResult.fieldDutiesImported} / {leaveResult.claimsImported}
              </div>
            </div>
            <div className="rounded-lg bg-indigo-50 dark:bg-indigo-950/50 p-2">
              <div className="text-slate-500 dark:text-slate-400">Attendance / Acks</div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                {leaveResult.attendanceImported} / {leaveResult.missedAcksImported}
              </div>
            </div>
          </div>
          {leaveResult.errors.length > 0 && (
            <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg p-2 space-y-0.5 max-h-28 overflow-y-auto">
              <div className="font-bold">Notes / Warnings ({leaveResult.errors.length}):</div>
              {leaveResult.errors.slice(0, 10).map((er, i) => (
                <div key={i}>• {er}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PFMS Import Summary */}
      {pfmsResult && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950/70 p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              {t(
                lang,
                'Personal Files දත්ත Firestore වෙත Import විය',
                'Personal Files Data Imported to Firestore',
                'Personal Files தரவு இறக்குமதி செய்யப்பட்டது'
              )}
            </span>
            <button
              type="button"
              onClick={() =>
                downloadJsonBackup(
                  `personal_files_google_sheet_backup_${officeId}_${new Date().toISOString().slice(0, 10)}.json`,
                  pfmsResult.bundle
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON Backup</span>
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-lg bg-sky-50 dark:bg-sky-950/50 p-2">
              <div className="text-slate-500 dark:text-slate-400">Personal Files</div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">{pfmsResult.recordsImported}</div>
            </div>
            <div className="rounded-lg bg-sky-50 dark:bg-sky-950/50 p-2">
              <div className="text-slate-500 dark:text-slate-400">Document Links</div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">{pfmsResult.docsImported}</div>
            </div>
            <div className="rounded-lg bg-sky-50 dark:bg-sky-950/50 p-2">
              <div className="text-slate-500 dark:text-slate-400">Skipped</div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">{pfmsResult.skipped}</div>
            </div>
          </div>
          {pfmsResult.errors.length > 0 && (
            <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg p-2 space-y-0.5 max-h-28 overflow-y-auto">
              <div className="font-bold">Notes / Warnings ({pfmsResult.errors.length}):</div>
              {pfmsResult.errors.slice(0, 10).map((er, i) => (
                <div key={i}>• {er}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal for Firestore-Only Cutover */}
      {cutoverConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => !cutoverBusy && setCutoverConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {t(
                    lang,
                    'Firestore-Only Mode වෙත මාරු වීම තහවුරු කරන්න',
                    'Confirm Switch to Firestore-Only Mode',
                    'Firestore-Only முறைக்கு மாற்றத்தை உறுதிப்படுத்தவும்'
                  )}
                </h4>
              </div>
              <button
                type="button"
                disabled={cutoverBusy}
                onClick={() => setCutoverConfirmOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t(
                lang,
                'මෙමගින් Apps Script URL සබැඳිය පද්ධතියෙන් ඉවත් කර සියලු නිලධාරීන් සඳහා කෙලින්ම වේගවත් Firestore දත්ත සමුදාය සක්‍රීය කෙරේ. ඔබගේ පැරණි Google Sheet එක මකා නොදමන අතර backup එකක් ලෙස එලෙසම පවතී. (කරුණාකර පළමුව පියවර 2 Import එක සම්පූර්ණ කර ඇති බව තහවුරු කරගන්න.)',
                'This clears the Apps Script URL from office settings and enables direct fast Firestore for all officers. Your original Google Sheet is NOT deleted and remains safe as a backup. (Make sure you completed Step 2 import first.)',
                'இது Apps Script URL-ஐ நீக்கி அனைத்து அதிகாரிகளுக்கும் வேகமான Firestore-ஐ இயக்கும். பழைய Google Sheet அழிக்கப்படாது.'
              )}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={cutoverBusy}
                onClick={() => setCutoverConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
              </button>
              <button
                type="button"
                disabled={cutoverBusy}
                onClick={handleConfirmCutover}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-60"
              >
                {cutoverBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {t(lang, 'ඔව්, Firestore-Only කරන්න', 'Yes, Switch Now', 'ஆம், மாற்றவும்')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
