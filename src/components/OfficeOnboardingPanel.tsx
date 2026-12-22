import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import * as XLSX from 'xlsx';
import {
  Building2,
  DatabaseBackup,
  FileSpreadsheet,
  Globe,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { auth } from '../services/firebase';
import {
  saveOfficeDirectoryEntry,
  seedBaselineOfficesCatalog,
} from '../services/firestoreService';
import {
  AppLanguage,
  OfficeDirectoryEntry,
  OfficeType,
} from '../types';
import { getDistrictInfo, SRI_LANKA_DISTRICTS_25 } from '../utils/sriLankaDistrictsData';
import { parseUploadedExcelFile } from '../utils/exportAndExcelUtils';
import { MATARA_GN_DIVISIONS } from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';

interface OfficeOnboardingPanelProps {
  officeDirectory: OfficeDirectoryEntry[];
  lang: AppLanguage;
  onRefreshOffices: () => Promise<void>;
  onExportFullJsonBackup: () => void;
  onExportFullExcelBackup: () => void;
}

export const OfficeOnboardingPanel: React.FC<OfficeOnboardingPanelProps> = ({
  officeDirectory,
  lang,
  onRefreshOffices,
  onExportFullJsonBackup,
  onExportFullExcelBackup,
}) => {
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add / Edit Office Form
  const [officeId, setOfficeId] = useState('');
  const [officeCode, setOfficeCode] = useState('');
  const [officeType, setOfficeType] = useState<OfficeType>('divisional');
  const [districtId, setDistrictId] = useState('MATARA');
  const [nameSi, setNameSi] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameTa, setNameTa] = useState('');
  const [gnText, setGnText] = useState('');
  const [defaultPw, setDefaultPw] = useState('DsUser@2026');

  const filteredDirectory = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return officeDirectory.filter((o) => {
      if (districtFilter !== 'ALL' && o.districtId !== districtFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        (o.nameSi || '').toLowerCase().includes(q) ||
        (o.nameEn || '').toLowerCase().includes(q) ||
        (o.officeCode || '').toLowerCase().includes(q)
      );
    });
  }, [officeDirectory, districtFilter, searchFilter]);

  const handleSeedAll25Districts = async () => {
    const user: User | null = auth.currentUser;
    if (!user) return;
    setBusy(true);
    setFeedback(null);
    try {
      const added = await seedBaselineOfficesCatalog(MATARA_GN_DIVISIONS, user);
      await onRefreshOffices();
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          added > 0
            ? `දිවයිනේ දිස්ත්‍රික් ලේකම් කාර්යාල 25 සහ ඒ යටතේ ඇති ප්‍රාදේශීය ලේකම් කාර්යාල (${added} ක්) සාර්ථකව එක් කරන ලදී.`
            : 'දිස්ත්‍රික් 25 සහ ප්‍රාදේශීය ලේකම් කාර්යාල නාමාවලිය දැනටමත් සම්පූර්ණව පවතී.',
          added > 0
            ? `Seeded ${added} District & Divisional Secretariat offices across all 25 Sri Lankan districts.`
            : 'All 25 District & Divisional Secretariat offices are already registered.',
          added > 0 ? `${added} அலுவலகங்கள் சேர்க்கப்பட்டன.` : 'ஏற்கனவே உள்ளது.'
        ),
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Seed failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadGnExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseUploadedExcelFile(file);
      const firstCol = parsed.headers[0];
      const names = parsed.rows
        .map((r) => String(r[firstCol] || '').trim())
        .filter(Boolean);
      if (names.length === 0) {
        throw new Error('No GN division names found in the first column.');
      }
      setGnText(Array.from(new Set(names)).join('\n'));
      setFeedback({
        type: 'ok',
        text: `${names.length} GN divisions loaded from ${file.name}.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to parse GN list.' });
    }
  };

  const handleSaveOfficeEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !officeId.trim() || !nameEn.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const dInfo = getDistrictInfo(districtId);
      const gnDivisions = gnText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await saveOfficeDirectoryEntry(
        {
          id: officeId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_'),
          officeCode: officeCode.trim() || dInfo.codePrefix,
          officeType,
          districtId,
          provinceName: dInfo.provinceEn,
          nameSi: nameSi.trim() || nameEn.trim(),
          nameEn: nameEn.trim(),
          nameTa: nameTa.trim(),
          parentDistrictOfficeId: dInfo.districtSecretariatId,
          gnDivisions,
          defaultTempPassword: defaultPw.trim() || 'DsUser@2026',
          status: 'active',
        },
        user
      );
      await onRefreshOffices();
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `${nameSi.trim() || nameEn.trim()} කාර්යාල නාමාවලියට සුරකින ලදී.`,
          `Saved office "${nameEn.trim()}" to Island-Wide Directory.`,
          'அலுவலகம் சேமிக்கப்பட்டது.'
        ),
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save office.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLoadIntoForm = (entry: OfficeDirectoryEntry) => {
    setOfficeId(entry.id);
    setOfficeCode(entry.officeCode);
    setOfficeType(entry.officeType);
    setDistrictId(entry.districtId);
    setNameSi(entry.nameSi);
    setNameEn(entry.nameEn);
    setNameTa(entry.nameTa);
    setGnText((entry.gnDivisions || []).join('\n'));
    setDefaultPw(entry.defaultTempPassword || 'DsUser@2026');
  };

  return (
    <div className="space-y-5">
      {/* Island-wide Directory Seeding & Full Backup */}
      <div className="glass-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-4">
          <div className="space-y-1 max-w-2xl">
            <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>
                {t(
                  lang,
                  'දිවයිනේ දිස්ත්‍රික් 25 සහ ප්‍රාදේශීය ලේකම් කාර්යාල නාමාවලිය + පූර්ණ දත්ත උපස්ථ (Backup)',
                  'Island-Wide 25 District & DS Onboarding Wizard + Full Backup',
                  'நாடு தழுவிய 25 மாவட்டங்கள் & முழு காப்பு'
                )}
              </span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ දත්තවලට කිසිදු බලපෑමක් නොවන පරිදි දිවයිනේ ඕනෑම දිස්ත්‍රික් හෝ ප්‍රාදේශීය ලේකම් කාර්යාලයක් සහ එහි ග්‍රාම නිලධාරී වසම් මෙහි සිට එක් කළ හැක.',
                'Register any District Secretariat or Divisional Secretariat with custom GN divisions without touching Matara DS records. Export complete institutional backups anytime.',
                'எந்த மாவட்ட அல்லது பிரதேச செயலகத்தையும் கிராம சேவகர் பிரிவுகளையும் சேர்க்கலாம்.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSeedAll25Districts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {t(
                  lang,
                  'දිස්ත්‍රික් 25 + සියලු ප්‍රා.ලේ (361) එක් කරන්න',
                  'Seed All 25 Districts & 336 DS Offices',
                  '25 மாவட்டங்கள் & பிரதேச செயலகங்களைச் சேர்'
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={onExportFullJsonBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <DatabaseBackup className="w-3.5 h-3.5" />
              <span>JSON Backup</span>
            </button>
            <button
              type="button"
              onClick={onExportFullExcelBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel Backup</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-medium border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Form to Add / Edit Office + Custom GN List */}
          <form onSubmit={handleSaveOfficeEntry} className="space-y-3 border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white/60 dark:bg-slate-900/50">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-emerald-700" />
              <span>{t(lang, 'නව කාර්යාලයක් සහ ග්‍රාම නිලධාරී වසම් එක්/සංස්කරණය කරන්න', 'Register / Update Office & Custom GN Divisions', 'அலுவலகத்தைச் சேர்')}</span>
            </h4>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'දිස්ත්‍රික්කය', 'District', 'மாவட்டம்')}</label>
                <select
                  value={districtId}
                  onChange={(e) => setDistrictId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  {SRI_LANKA_DISTRICTS_25.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nameSi} ({d.nameEn})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'කාර්යාල වර්ගය', 'Office Type', 'வகை')}</label>
                <select
                  value={officeType}
                  onChange={(e) => setOfficeType(e.target.value as OfficeType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="divisional">{t(lang, 'ප්‍රාදේශීය ලේකම් කාර්යාලය (DS)', 'Divisional Secretariat', 'பிரதேச செயலகம்')}</option>
                  <option value="district">{t(lang, 'දිස්ත්‍රික් ලේකම් කාර්යාලය (GA/District)', 'District Secretariat', 'மாவட்ட செயலகம்')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Office ID *</label>
                <input
                  type="text"
                  required
                  value={officeId}
                  onChange={(e) => setOfficeId(e.target.value)}
                  placeholder="e.g. GALLE_FORT"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Code *</label>
                <input
                  type="text"
                  required
                  value={officeCode}
                  onChange={(e) => setOfficeCode(e.target.value)}
                  placeholder="e.g. 31/1"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Default PW</label>
                <input
                  type="text"
                  value={defaultPw}
                  onChange={(e) => setDefaultPw(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'කාර්යාල නම (සිංහල)', 'Name (Sinhala)', 'பெயர் (சிங்களம்)')}</label>
                <input
                  type="text"
                  value={nameSi}
                  onChange={(e) => setNameSi(e.target.value)}
                  placeholder="උදා: ගාල්ල කඩවත්සතර ප්‍රා.ලේ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'කාර්යාල නම (English) *', 'Name (English) *', 'பெயர் (ஆங்கிலம்) *')}</label>
                <input
                  type="text"
                  required
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g. Galle Four Gravets DS"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[11px] font-semibold flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-emerald-700" />
                  <span>{t(lang, 'ග්‍රාම නිලධාරී වසම් ලැයිස්තුව (පේළියකට 1 බැගින්)', 'GN Divisions List (One per line)', 'கிராம சேவகர் பிரிவுகள்')}</span>
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer hover:underline">
                  <Upload className="w-3 h-3" />
                  <span>Upload Excel</span>
                  <input type="file" accept=".xlsx,.xls,.csv" onChange={handleUploadGnExcel} className="hidden" />
                </label>
              </div>
              <textarea
                rows={4}
                value={gnText}
                onChange={(e) => setGnText(e.target.value)}
                placeholder={t(lang, 'වසම් නම් මෙහි paste කරන්න හෝ Excel upload කරන්න...', 'Paste GN division names (one per line) or upload Excel...', 'பிரிவுகளை உள்ளிடவும்...')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'කාර්යාලය සුරකින්න', 'Save Office to Directory', 'சேமி')}</span>
            </button>
          </form>

          {/* Directory List */}
          <div className="space-y-3 border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white/60 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                {t(lang, `ලියාපදිංචි කාර්යාල (${filteredDirectory.length})`, `Registered Offices (${filteredDirectory.length})`, `அலுவலகங்கள் (${filteredDirectory.length})`)}
              </h4>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder={t(lang, 'සොයන්න...', 'Search...', 'தேடு...')}
                    className="pl-7 pr-2.5 py-1.5 w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <select
                  value={districtFilter}
                  onChange={(e) => setDistrictFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="ALL">All 25 Districts</option>
                  {SRI_LANKA_DISTRICTS_25.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nameSi} ({d.nameEn})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-950/60">
              {filteredDirectory.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  {t(lang, 'ඉහත "Seed 25 Districts" බොත්තම ඔබා දිවයිනේ කාර්යාල නාමාවලිය සක්‍රීය කරන්න.', 'Click "Seed 25 Districts" above to initialize the island-wide catalog.', 'இங்கே தரவு இல்லை.')}
                </p>
              ) : (
                filteredDirectory.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {entry.nameSi || entry.nameEn}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">{entry.id}</span> ·{' '}
                        {entry.officeType === 'district' ? 'District Secretariat' : 'Divisional Secretariat'} ·{' '}
                        {entry.gnDivisions?.length || 0} GNs
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLoadIntoForm(entry)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export function downloadFullOfficeJsonBackup(payload: Record<string, unknown>, officeId: string) {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DS_Full_Backup_${officeId}_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadFullOfficeExcelBackup(
  sheets: Array<{ name: string; rows: Array<Record<string, unknown>> }>,
  officeId: string
) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const cleanRows = s.rows.length > 0 ? s.rows.map((r) => {
      const flat: Record<string, string | number | boolean> = {};
      Object.entries(r).forEach(([k, v]) => {
        flat[k] = typeof v === 'object' && v !== null ? JSON.stringify(v) : (v as string | number | boolean ?? '');
      });
      return flat;
    }) : [{ status: 'No records' }];
    const ws = XLSX.utils.json_to_sheet(cleanRows);
    XLSX.utils.book_append_sheet(wb, ws, s.name.replace(/[\\/?*[\]:]/g, '').slice(0, 30) || 'Sheet');
  }
  XLSX.writeFile(wb, `DS_Full_Backup_${officeId}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
