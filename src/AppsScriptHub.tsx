import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Download,
  RefreshCw,
  Link2,
  Shield,
  CheckCircle2,
  AlertCircle,
  CloudDownload,
} from 'lucide-react';
import {
  getAppsScriptStatus,
  getBackendMode,
  getConfiguredAppsScriptUrl,
  isAppsScriptLockedByEnv,
  loadAllFromGoogleSheet,
  saveAppsScriptConfig,
  syncAllToGoogleSheet,
  testAppsScriptConnection,
} from '../lib/api.ts';
import { APPS_SCRIPT_CODE_GS, APPS_SCRIPT_MANIFEST } from '../lib/appsScriptTemplate.ts';
import type { Lang } from '../lib/i18n.ts';
import type { AppsScriptConfig } from '../types/leave.ts';

interface AppsScriptHubProps {
  lang: Lang;
  isPortalLocalMode?: boolean;
  onDataLoaded?: () => Promise<void> | void;
}

export const AppsScriptHub: React.FC<AppsScriptHubProps> = ({
  lang,
  isPortalLocalMode = false,
  onDataLoaded,
}) => {
  const [config, setConfig] = useState<AppsScriptConfig | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [sharedSecret, setSharedSecret] = useState('');
  const [autoSyncOnMutation, setAutoSyncOnMutation] = useState(true);

  const [activeCodeTab, setActiveCodeTab] = useState<'code' | 'manifest'>('code');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmLoad, setConfirmLoad] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadConfig = async () => {
    const localUrl = getConfiguredAppsScriptUrl() || '';
    if (isPortalLocalMode) {
      setWebhookUrl(localUrl);
      setConfig({
        webhookUrl: localUrl,
        hasSharedSecret: false,
        autoSyncOnMutation: true,
        lastSyncStatus: 'IDLE',
      });
      setFeedback(null);
      return;
    }
    try {
      const data = await getAppsScriptStatus();
      setConfig(data.config);
      setWebhookUrl(data.config.webhookUrl || localUrl);
      setAutoSyncOnMutation(
        data.config.webhookUrl ? data.config.autoSyncOnMutation : true
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load configuration';
      if (/session expired|invalid/i.test(msg)) {
        setWebhookUrl(localUrl);
        setFeedback(null);
      } else {
        setFeedback({ type: 'err', text: msg });
      }
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const ensureConfigSaved = async () => {
    const trimmedUrl = webhookUrl.trim();
    if (!trimmedUrl) {
      throw new Error('Please enter your deployed Google Apps Script Web App URL first.');
    }
    const hasUnsavedUrl = trimmedUrl !== (config?.webhookUrl || '');
    const hasNewSecret = sharedSecret.trim().length > 0;
    const hasUnsavedToggle = config ? autoSyncOnMutation !== config.autoSyncOnMutation : false;
    if (hasUnsavedUrl || hasNewSecret || hasUnsavedToggle) {
      const saved = await saveAppsScriptConfig({
        webhookUrl: trimmedUrl,
        sharedSecret: sharedSecret.trim() || undefined,
        autoSyncOnMutation,
      });
      setConfig(saved.config);
      setSharedSecret('');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const data = await saveAppsScriptConfig({
        webhookUrl: webhookUrl.trim(),
        sharedSecret: sharedSecret.trim() || undefined,
        autoSyncOnMutation,
      });
      setConfig(data.config);
      setSharedSecret('');
      setFeedback({ type: 'ok', text: 'Apps Script connection settings saved securely on the server.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestOrSync = async (mode: 'test' | 'sync') => {
    setSyncing(true);
    setFeedback(null);
    try {
      await ensureConfigSaved();
      const res =
        mode === 'test' ? await testAppsScriptConnection() : await syncAllToGoogleSheet();
      setFeedback({ type: 'ok', text: res.message });
      await loadConfig();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Sync failed' });
      await loadConfig();
    } finally {
      setSyncing(false);
    }
  };

  const handleLoadFromSheet = async () => {
    setSyncing(true);
    setConfirmLoad(false);
    setFeedback(null);
    try {
      await ensureConfigSaved();
      const res = await loadAllFromGoogleSheet();
      setFeedback({ type: 'ok', text: res.message });
      await loadConfig();
      if (onDataLoaded) {
        await onDataLoaded();
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load data from Google Sheet' });
      await loadConfig();
    } finally {
      setSyncing(false);
    }
  };

  const codeToDisplay = activeCodeTab === 'code' ? APPS_SCRIPT_CODE_GS : APPS_SCRIPT_MANIFEST;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(codeToDisplay);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const serverlessMode = getBackendMode() === 'serverless';
  const envLocked = isAppsScriptLockedByEnv();
  const isConfigured = serverlessMode
    ? Boolean(config?.webhookUrl)
    : Boolean(config?.webhookUrl && config?.hasSharedSecret);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Google Sheets & Google Apps Script Integration
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-3xl">
            {lang === 'si'
              ? 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ නිල Google Sheet වෙත ස්වයංක්‍රීයව දත්ත සුරැකීම සහ එතනින් නැවත load කරගැනීම සඳහා පහත Apps Script (Code.gs) කේතය යොදාගන්න.'
              : lang === 'ta'
                ? 'மாத்தறை பிரதேச செயலகத்தின் உத்தியோகபூர்வ Google Sheet உடன் தரவைத் தானாக சேமிக்கவும் மீட்டெடுக்கவும் கீழே உள்ள Apps Script (Code.gs) குறியீட்டைப் பயன்படுத்தவும்.'
                : 'Deploy the security-hardened Code.gs script inside your Matara DS Google Sheet and connect the Web App URL below for persistent Google Sheets storage and synchronization.'}
          </p>
        </div>
      </div>

      {serverlessMode && (
        <div className="p-4 rounded-xl border bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-500/35 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            {lang === 'si'
              ? '100% Serverless Mode සක්‍රීයයි: Cloudflare Pages / GitHub Pages වෙතින් Node server එකක් නොමැතිව සෘජුවම Google Apps Script හරහා Google Sheet එකට සම්බන්ධ වී ඇත.'
              : '100% Serverless Mode Active: Connected directly from the static web app (Cloudflare Pages / GitHub Pages) to Google Apps Script & Google Sheets with no Node server required.'}
          </span>
        </div>
      )}

      {!isConfigured && config !== null && (
        <div className="p-4 rounded-xl border bg-amber-50/90 dark:bg-amber-950/50 border-amber-200 dark:border-amber-400/35 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            {lang === 'si'
              ? 'Google Apps Script Web App URL සහ API Secret තවම සම්බන්ධ කර නොමැත. පහත පෝරමයේ Web App URL සහ API Secret ඇතුළත් කර "Test Connection" ඔබන්න.'
              : 'Google Apps Script Web App URL or API Secret is not configured yet. Enter your deployed Web App URL and matching API_SECRET below, then click "Test Connection".'}
          </span>
        </div>
      )}

      {config?.lastSyncStatus === 'ERROR' && config.lastSyncMessage && !feedback && (
        <div className="p-4 rounded-xl border bg-red-50/90 dark:bg-red-950/60 border-red-200 dark:border-red-500/40 text-xs sm:text-sm text-red-800 dark:text-red-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Last Google Sheet sync failed: {config.lastSyncMessage}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-500/40 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Connection Form + Deployment Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-200/70 dark:border-white/10 pb-4">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-display font-semibold">
              <Link2 className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
              <span>Web App Bridge Configuration</span>
            </div>
            {config?.lastSyncAt && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Last sync: {config.lastSyncAt.slice(0, 19).replace('T', ' ')} ({config.lastSyncStatus})
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              Deployed Google Apps Script Web App URL
            </label>
            <input
              type="url"
              disabled={serverlessMode && envLocked}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-70"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {serverlessMode && envLocked
                ? 'Locked via VITE_APPS_SCRIPT_URL build environment variable.'
                : (
                  <>
                    Restricted strictly to{' '}
                    <code className="text-slate-700 dark:text-cyan-300">https://script.google.com/macros/s/</code> endpoints.
                  </>
                )}
            </p>
          </div>

          {!serverlessMode && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Shared API Secret (Matches Script Properties{' '}
                <code className="text-slate-700 dark:text-cyan-300">API_SECRET</code>)
              </label>
              <input
                type="password"
                placeholder={config?.hasSharedSecret ? '•••••••••••••••• (Configured — enter to replace)' : 'Enter strong shared secret'}
                value={sharedSecret}
                onChange={(e) => setSharedSecret(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-white/55 dark:bg-slate-950/45 border border-white/80 dark:border-white/12">
            <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              Automatically save all changes (staff, leaves, balances, Podu 190, rules) to Google Sheet
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoSyncOnMutation}
              onClick={() => setAutoSyncOnMutation(!autoSyncOnMutation)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 ${
                autoSyncOnMutation
                  ? 'bg-sky-600 dark:bg-cyan-500 border-sky-500 dark:border-cyan-300 dark:shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                  : 'bg-slate-300/80 dark:bg-slate-800 border-slate-400/50 dark:border-white/15'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  autoSyncOnMutation ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/70 dark:border-white/10">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all disabled:opacity-50 whitespace-nowrap shadow-sm dark:shadow-[0_0_20px_-4px_rgba(34,211,238,0.4)]"
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
            <button
              type="button"
              disabled={syncing || (!webhookUrl.trim() && !config?.webhookUrl)}
              onClick={() => handleTestOrSync('test')}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              Test Connection
            </button>
            <button
              type="button"
              disabled={syncing || (!webhookUrl.trim() && !config?.webhookUrl)}
              onClick={() => handleTestOrSync('sync')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-500/40 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Sync All Data to Google Sheet</span>
            </button>
            <button
              type="button"
              disabled={syncing || (!webhookUrl.trim() && !config?.webhookUrl)}
              onClick={() => setConfirmLoad(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-sky-900 dark:text-cyan-200 bg-sky-50 dark:bg-cyan-950/50 hover:bg-sky-100 dark:hover:bg-cyan-900/50 border border-sky-200 dark:border-cyan-500/40 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>Load Data from Google Sheet</span>
            </button>
          </div>

          {confirmLoad && (
            <div className="p-4 rounded-xl bg-sky-50/90 dark:bg-cyan-950/50 border border-sky-200 dark:border-cyan-400/35 space-y-3 text-xs text-slate-800 dark:text-cyan-100">
              <p className="font-semibold">
                Restore all staff accounts, leave records, Podu 190 notes, holidays, and rules from the connected Google Sheet?
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                This will replace the current workspace records with the snapshot saved in your Google Sheet.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleLoadFromSheet}
                  className="px-3.5 py-1.5 font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 rounded-lg"
                >
                  {syncing ? 'Loading...' : 'Confirm Load from Sheet'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLoad(false)}
                  className="px-3.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </form>

        <div className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-display font-semibold border-b border-slate-200/70 dark:border-white/10 pb-4">
            <Shield className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
            <span>Deployment Checklist (Google Sheet + Script)</span>
          </div>
          <ol className="space-y-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-decimal list-inside">
            <li>
              Create a new Google Sheet named <span className="font-mono font-semibold text-slate-900 dark:text-white">Matara_DS_Leave_Management_DB</span> in your official Google Drive.
            </li>
            <li>
              Open <span className="font-semibold text-slate-900 dark:text-white">Extensions → Apps Script</span>, delete default code, and paste <span className="font-mono font-semibold text-slate-900 dark:text-cyan-300">Code.gs</span> below.
            </li>
            <li>
              <strong>Optional (Node Bridge Mode only):</strong> In Apps Script <span className="font-semibold text-slate-900 dark:text-white">Project Settings → Script Properties</span>, add <span className="font-mono font-semibold text-slate-900 dark:text-cyan-300">API_SECRET</span> if using a Node server. For <strong>100% Serverless Mode</strong> (Cloudflare/GitHub Pages), <span className="font-mono">SESSION_SECRET</span> is auto-generated safely inside Script Properties.
            </li>
            <li>
              Select <span className="font-mono font-semibold text-slate-900 dark:text-cyan-300">initializeSpreadsheet</span> in the top toolbar and click <span className="font-semibold text-slate-900 dark:text-white">Run</span> once. Accept the permission prompt (including <strong>Google Drive</strong> access so Duty/Medical PDF & image uploads are stored neatly in <span className="font-mono">Matara_DS_Leave_Attachments/&lt;YYYY&gt;/</span> instead of inside Sheet cells). Master tabs (<span className="font-mono">Users, Circular_Rules, Org_Catalogs, Auth_Credentials, Leave_Attachments</span>) and yearly tabs (<span className="font-mono">Leave_Requests_YYYY, Field_Duty_YYYY, Attendance_YYYY, General_177_YYYY, Missed_Fingerprint_Acks_YYYY, User_Balances_YYYY, Holidays_YYYY, Audit_Logs_YYYY</span>) are auto-created every year.
            </li>
            <li>
              Click <span className="font-semibold text-slate-900 dark:text-white">Deploy → New deployment → Web app</span>, set Execute as <span className="font-semibold">Me</span> and Access to <span className="font-semibold">Anyone</span>. <em>(If you update <span className="font-mono">Code.gs</span> later, re-authorize Google Drive if prompted and use <span className="font-semibold">Deploy → Manage deployments → Edit → New version</span>.)</em>
            </li>
            <li>
              Paste the deployed Web App URL (<span className="font-mono">/exec</span>) on the left or set <span className="font-mono">VITE_APPS_SCRIPT_URL</span> in Cloudflare Pages / GitHub Actions before building <span className="font-mono">dist/</span>.
            </li>
          </ol>
        </div>
      </div>

      {/* Code Viewer */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-4 bg-slate-50/75 dark:bg-slate-900/65">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-950/70 border border-white/60 dark:border-white/12 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveCodeTab('code')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeCodeTab === 'code'
                  ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 shadow-sm border border-transparent dark:border-cyan-400/35'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Code.gs (Apps Script Backend)
            </button>
            <button
              type="button"
              onClick={() => setActiveCodeTab('manifest')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeCodeTab === 'manifest'
                  ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 shadow-sm border border-transparent dark:border-cyan-400/35'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              appsscript.json
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/85 dark:bg-white/10 border border-slate-300/80 dark:border-white/15 hover:bg-white dark:hover:bg-white/15 rounded-lg transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleDownload(
                  activeCodeTab === 'code' ? 'Code.gs' : 'appsscript.json',
                  codeToDisplay
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download {activeCodeTab === 'code' ? 'Code.gs' : 'appsscript.json'}</span>
            </button>
          </div>
        </div>

        <pre className="p-6 text-xs font-mono text-slate-800 dark:text-cyan-100 bg-slate-50/50 dark:bg-slate-950/75 overflow-x-auto max-h-[460px] leading-relaxed">
          <code>{codeToDisplay}</code>
        </pre>
      </div>
    </div>
  );
};
