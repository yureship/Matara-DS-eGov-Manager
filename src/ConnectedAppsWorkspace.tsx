import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  Check,
  ExternalLink,
  FolderOpen,
  Globe,
  Info,
  Link2,
  MonitorPlay,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { AppLanguage, ExternalAppsConfig, StaffMember } from '../types';
import { t } from '../utils/i18n';
import { StaffUpdatePayload } from './BranchAccessManager';
import { ModuleAccessModal } from './ModuleAccessModal';

interface ConnectedAppsWorkspaceProps {
  mode: 'leave_management' | 'personal_files';
  config: ExternalAppsConfig;
  canConfigure: boolean;
  staffMembers?: StaffMember[];
  lang: AppLanguage;
  onSaveConfig: (
    next: Pick<
      ExternalAppsConfig,
      'leaveAppUrl' | 'leaveAppLabel' | 'personalFilesAppUrl' | 'personalFilesAppLabel'
    >
  ) => Promise<void>;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
}

function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const ConnectedAppsWorkspace: React.FC<ConnectedAppsWorkspaceProps> = ({
  mode,
  config,
  canConfigure,
  staffMembers,
  lang,
  onSaveConfig,
  onUpdateStaff,
}) => {
  const isLeave = mode === 'leave_management';
  const activeUrl = (isLeave ? config.leaveAppUrl : config.personalFilesAppUrl).trim();
  const activeLabel =
    (isLeave ? config.leaveAppLabel : config.personalFilesAppLabel) ||
    (isLeave ? 'Leave Management System' : 'Personal Files Management System');

  const [showEmbed, setShowEmbed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [leaveUrlDraft, setLeaveUrlDraft] = useState(config.leaveAppUrl || '');
  const [leaveLabelDraft, setLeaveLabelDraft] = useState(config.leaveAppLabel || 'Leave Management App');
  const [personalUrlDraft, setPersonalUrlDraft] = useState(config.personalFilesAppUrl || '');
  const [personalLabelDraft, setPersonalLabelDraft] = useState(config.personalFilesAppLabel || 'Personal Files App');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setLeaveUrlDraft(config.leaveAppUrl || '');
    setLeaveLabelDraft(config.leaveAppLabel || 'Leave Management App');
    setPersonalUrlDraft(config.personalFilesAppUrl || '');
    setPersonalLabelDraft(config.personalFilesAppLabel || 'Personal Files App');
    setShowEmbed(false);
    setFeedback(null);
  }, [config, mode]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeHttpsUrl(leaveUrlDraft) || !isSafeHttpsUrl(personalUrlDraft)) {
      setFeedback({
        type: 'err',
        text: t(
          lang,
          'කරුණාකර වලංගු https:// වෙබ් ලිපිනයක් ඇතුළත් කරන්න.',
          'Please enter a valid https:// web URL.',
          'சரியான https:// இணைய முகவரியை உள்ளிடவும்.'
        ),
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await onSaveConfig({
        leaveAppUrl: leaveUrlDraft.trim(),
        leaveAppLabel: leaveLabelDraft.trim() || 'Leave Management App',
        personalFilesAppUrl: personalUrlDraft.trim(),
        personalFilesAppLabel: personalLabelDraft.trim() || 'Personal Files App',
      });
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          'සම්බන්ධිත යෙදුම් සබැඳි (URLs) සාර්ථකව සුරකින ලදී.',
          'Connected app URLs saved successfully.',
          'இணைக்கப்பட்ட செயலிகளின் முகவரிகள் சேமிக்கப்பட்டன.'
        ),
      });
      setShowSettings(false);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save app URLs.',
      });
    } finally {
      setSaving(false);
    }
  };

  const IconComp = isLeave ? CalendarCheck : FolderOpen;
  const accentCard = isLeave
    ? 'bg-emerald-100 dark:bg-emerald-950/75 border-emerald-300 dark:border-emerald-700'
    : 'bg-sky-100 dark:bg-sky-950/75 border-sky-300 dark:border-sky-700';

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className={`rounded-2xl border p-5 flex flex-wrap items-start justify-between gap-4 ${accentCard}`}>
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
            <IconComp className={`w-6 h-6 ${isLeave ? 'text-emerald-700 dark:text-emerald-300' : 'text-sky-700 dark:text-sky-300'}`} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-950 dark:text-white">
              {isLeave
                ? t(lang, 'නිවාඩු කළමනාකරණය (Leave Management)', 'Leave Management System', 'விடுமுறை முகாமைத்துவம்')
                : t(lang, 'පුද්ගලික ලිපිගොනු (Personal Files)', 'Personal Files Management', 'தனிப்பட்ட கோப்புகள்')}
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5">
              {isLeave
                ? t(
                    lang,
                    'කාර්යාලයේ නිවාඩු ඉල්ලුම්පත්, අනුමැතීන් සහ නිවාඩු ශේෂයන් කළමනාකරණය කරන සම්බන්ධිත යෙදුම.',
                    'Connected application for staff leave applications, approvals, and balances.',
                    'பணியாளர் விடுமுறை விண்ணப்பங்கள் மற்றும் அங்கீகாரங்களுக்கான இணைக்கப்பட்ட செயலி.'
                  )
                : t(
                    lang,
                    'නිලධාරීන්ගේ පුද්ගලික ලිපිගොනු, සේවා ඉතිහාසය සහ ලේඛන කළමනාකරණය කරන සම්බන්ධිත යෙදුම.',
                    'Connected application for officer personal files, service history, and documents.',
                    'உத்தியோகத்தர்களின் தனிப்பட்ட கோப்புகள் மற்றும் சேவை ஆவணங்களுக்கான இணைக்கப்பட்ட செயலி.'
                  )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canConfigure && staffMembers && onUpdateStaff && (
            <button
              type="button"
              onClick={() => setShowAccessModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-xs font-semibold text-white cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t(lang, 'නිලධාරී ප්‍රවේශය', 'Officer Access', 'அதிகாரி அணுகல்')}</span>
            </button>
          )}
          {canConfigure && (
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
              <span>{t(lang, 'සම්බන්ධක සැකසුම්', 'Admin App Settings', 'செயலி அமைப்புகள்')}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Admin URL Configuration Panel */}
      {canConfigure && showSettings && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-slate-950 dark:text-white font-bold text-sm">
            <Link2 className="w-4 h-4 text-purple-700 dark:text-purple-400" />
            <span>
              {t(
                lang,
                'කලින් සෑදූ Leave හා Personal File Apps සම්බන්ධ කරන්න',
                'Connect Existing Leave & Personal File Apps',
                'முன்பு உருவாக்கிய செயலிகளை இணைக்கவும்'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3.5">
              <label className="block text-xs font-bold text-emerald-950 dark:text-emerald-100">
                {t(lang, 'නිවාඩු කළමනාකරණ App නම (Leave)', 'Leave App Display Name', 'Leave செயலி பெயர்')}
              </label>
              <input
                type="text"
                value={leaveLabelDraft}
                onChange={(e) => setLeaveLabelDraft(e.target.value)}
                placeholder="Matara DS Leave Management"
                className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <label className="block text-xs font-bold text-emerald-950 dark:text-emerald-100 pt-1">
                {t(
                  lang,
                  'Leave Google Apps Script URL (/exec)',
                  'Leave Google Apps Script URL (/exec)',
                  'Leave Google Apps Script URL (/exec)'
                )}
              </label>
              <input
                type="url"
                value={leaveUrlDraft}
                onChange={(e) => setLeaveUrlDraft(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-3.5">
              <label className="block text-xs font-bold text-sky-950 dark:text-sky-100">
                {t(lang, 'පුද්ගලික ලිපිගොනු App නම (Personal File)', 'Personal Files App Name', 'Personal File பெயர்')}
              </label>
              <input
                type="text"
                value={personalLabelDraft}
                onChange={(e) => setPersonalLabelDraft(e.target.value)}
                placeholder="Matara DS Personal Files"
                className="w-full px-3 py-2 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <label className="block text-xs font-bold text-sky-950 dark:text-sky-100 pt-1">
                {t(
                  lang,
                  'Personal Files Google Apps Script URL (/exec)',
                  'Personal Files Google Apps Script URL (/exec)',
                  'Personal Files Google Apps Script URL (/exec)'
                )}
              </label>
              <input
                type="url"
                value={personalUrlDraft}
                onChange={(e) => setPersonalUrlDraft(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full px-3 py-2 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                  : t(lang, 'URL සුරකින්න', 'Save Connected URLs', 'சேமிக்கவும்')}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Active App Card or Setup Guide */}
      {activeUrl && isSafeHttpsUrl(activeUrl) ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <Globe className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'සම්බන්ධිතයි (Connected)', 'Connected App Ready', 'இணைக்கப்பட்டுள்ளது')}</span>
              </div>
              <p className="font-bold text-base text-slate-950 dark:text-white mt-0.5 truncate">
                {activeLabel}
              </p>
              <p className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300 truncate">
                {activeUrl}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEmbed((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <MonitorPlay className="w-4 h-4" />
                <span>
                  {showEmbed
                    ? t(lang, 'Preview වසන්න', 'Hide Inline Preview', 'முன்னோட்டத்தை மறை')
                    : t(lang, 'මෙහිම විවෘත කරන්න', 'Preview Inside App', 'உள்ளே காண்க')}
                </span>
              </button>

              <a
                href={activeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t(lang, 'නව Tab එකක විවෘත කරන්න', 'Open Full App', 'முழு செயலியை திற')}</span>
              </a>
            </div>
          </div>

          {showEmbed && (
            <div className="space-y-2">
              <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                {t(
                  lang,
                  'සටහන: සමහර වෙබ් අඩවි (Google Apps Script / Firebase / Cloudflare Security Headers) iframe ඇතුළත පෙන්වීම අවහිර කරයි. එසේ පෙනුනොත් "Open Full App" බොත්තම ඔබා නව Tab එකක විවෘත කරන්න.',
                  'Note: Some apps block inline iframe embedding for security. If blank, click "Open Full App" to launch in a new tab.',
                  'குறிப்பு: சில செயலிகள் iframe காட்சியைத் தடுக்கலாம். அப்போது "Open Full App" என்பதை அழுத்தவும்.'
                )}
              </p>
              <div className="w-full h-[680px] rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-white">
                <iframe
                  src={activeUrl}
                  title={activeLabel}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200 shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">
                {t(
                  lang,
                  'මෙම යෙදුම තවමත් සම්බන්ධ කර නොමැත',
                  'This Connected App Is Not Configured Yet',
                  'இந்தச் செயலி இன்னும் இணைக்கப்படவில்லை'
                )}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {canConfigure
                  ? t(
                      lang,
                      'ඉහත "සම්බන්ධක සැකසුම් (Admin App Settings)" බොත්තම ඔබා ඔබ කලින් සාදා ඇති යෙදුමේ https:// URL එක ඇතුළත් කර සුරකින්න.',
                      'Click "Admin App Settings" above and paste the https:// URL of your deployed app to link it here.',
                      'மேலுள்ள அமைப்புகள் பொத்தானை அழுத்தி https:// முகவரியை சேமிக்கவும்.'
                    )
                  : t(
                      lang,
                      'පද්ධති පරිපාලක (System Admin / Super Admin) විසින් මෙම යෙදුමේ URL එක සම්බන්ධ කළ පසු මෙහි දිස්වේ.',
                      'Once a System Admin or Super Admin links the app URL, it will appear right here.',
                      'நிர்வாகி URL ஐ இணைத்த பிறகு இது இங்கே தோன்றும்.'
                    )}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 p-4 space-y-2 text-xs text-slate-800 dark:text-slate-200">
            <p className="font-bold text-purple-950 dark:text-purple-200">
              {t(lang, 'කලින් සෑදූ App සම්බන්ධ කරන පියවර:', 'Quick Steps to Connect Your Existing App:', 'இணைக்கும் படிகள்:')}
            </p>
            <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
              <li>
                {t(
                  lang,
                  'ඔබගේ Leave Management / Personal Files යෙදුම Cloudflare Pages, Vercel, Netlify, හෝ Google Apps Script වෙත Deploy කර එහි Live https:// ලිපිනය Copy කරන්න.',
                  'Deploy your existing Leave or Personal Files app (e.g. Cloudflare Pages, Vercel, Apps Script) and copy its live https:// URL.',
                  'உங்கள் செயலியை வெளியிட்டு அதன் live https:// URL ஐ நகலெடுக்கவும்.'
                )}
              </li>
              <li>
                {t(
                  lang,
                  'Super Admin හෝ System Admin ලෙස Log වී ඉහත "සම්බන්ධක සැකසුම්" ඔබන්න.',
                  'Sign in as Super Admin or System Admin and click "Admin App Settings" above.',
                  'நிர்வாகியாக உள்நுழைந்து "Admin App Settings" ஐ அழுத்தவும்.'
                )}
              </li>
              <li>
                {t(
                  lang,
                  'URL එක Paste කර "Save Connected URLs" ඔබන්න. එවිට සියලුම නිලධාරීන්ට කෙලින්ම Office Ops මෙනුවෙන් එම යෙදුම විවෘත කළ හැක.',
                  'Paste the URL and save. All authorized staff can launch it directly from Office Operations.',
                  'URL ஐ ஒட்டி சேமிக்கவும். அனைத்து உத்தியோகத்தர்களும் நேரடியாக திறக்கலாம்.'
                )}
              </li>
            </ol>
          </div>
        </div>
      )}

      {canConfigure && staffMembers && onUpdateStaff && (
        <ModuleAccessModal
          open={showAccessModal}
          onClose={() => setShowAccessModal(false)}
          scope="connected_apps"
          moduleTitle={
            isLeave
              ? t(lang, 'නිවාඩු කළමනාකරණය (Leave Management)', 'Leave Management System', 'விடுமுறை முகாமைத்துவம்')
              : t(lang, 'පුද්ගලික ලිපිගොනු (Personal Files)', 'Personal Files Management', 'தனிப்பட்ட கோப்புகள்')
          }
          staffMembers={staffMembers}
          lang={lang}
          onUpdateStaff={onUpdateStaff}
        />
      )}
    </div>
  );
};
