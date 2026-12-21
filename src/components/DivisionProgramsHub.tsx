import React, { useEffect, useMemo, useState } from 'react';
import { Download, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import {
  AppLanguage,
  DivisionProgramModule,
  DivisionProgramRecord,
  DivisionProgramStatus,
  SectionId,
} from '../types';
import { DivisionProgramInput } from '../services/firestoreService';
import {
  DIVISION_PROGRAM_CATALOG,
  downloadCsvFile,
  getSectionByProgramModule,
  MATARA_GN_DIVISIONS,
} from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';

interface DivisionProgramsHubProps {
  records: DivisionProgramRecord[];
  availableGnDivisions?: string[];
  assignedSections?: SectionId[];
  isExecutiveOversight?: boolean;
  lang: AppLanguage;
  canManage: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  initialModule?: DivisionProgramModule | 'all';
  onCreate: (input: DivisionProgramInput) => Promise<void>;
  onUpdate: (id: string, input: Partial<DivisionProgramInput>) => Promise<void>;
  onDelete: (record: DivisionProgramRecord) => Promise<void>;
}

const PROGRAM_STATUS_LABELS: Record<DivisionProgramStatus, { si: string; en: string; ta: string; cls: string }> = {
  pending: { si: 'පරීක්ෂාවට', en: 'Pending', ta: 'நிலுவையில்', cls: 'text-amber-800 dark:text-amber-300' },
  verified: { si: 'තහවුරු කළ', en: 'Verified', ta: 'உறுதிப்படுத்திய', cls: 'text-sky-800 dark:text-sky-300' },
  active: { si: 'ක්‍රියාත්මකයි', en: 'Active', ta: 'செயலில்', cls: 'text-emerald-800 dark:text-emerald-300 font-semibold' },
  completed: { si: 'සම්පූර්ණයි', en: 'Completed', ta: 'நிறைவு', cls: 'text-emerald-950 dark:text-emerald-100 font-bold' },
  referred: { si: 'යොමු කළ', en: 'Referred', ta: 'பரிந்துரை', cls: 'text-purple-800 dark:text-purple-300' },
};

const ALL_MODULES = Object.keys(DIVISION_PROGRAM_CATALOG) as DivisionProgramModule[];

export const DivisionProgramsHub: React.FC<DivisionProgramsHubProps> = ({
  records,
  availableGnDivisions = [],
  assignedSections = ['03', '04', '05', '06', '07', '08', '10', '11', '12'],
  isExecutiveOversight = true,
  lang,
  canManage,
  canEdit,
  canDelete,
  canExport,
  initialModule = 'all',
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const allowedModules = useMemo(() => {
    if (isExecutiveOversight) return ALL_MODULES;
    const secSet = new Set<SectionId>(assignedSections);
    const list = ALL_MODULES.filter((m) => secSet.has(getSectionByProgramModule(m)));
    return list.length > 0 ? list : [];
  }, [isExecutiveOversight, assignedSections]);

  const gnOptions = useMemo(() => {
    const merged = Array.from(new Set([...availableGnDivisions, ...MATARA_GN_DIVISIONS].filter(Boolean)));
    return merged.length > 0 ? merged : MATARA_GN_DIVISIONS;
  }, [availableGnDivisions]);

  const [moduleFilter, setModuleFilter] = useState<'all' | DivisionProgramModule>(() => {
    if (initialModule !== 'all' && allowedModules.includes(initialModule)) return initialModule;
    if (!isExecutiveOversight && allowedModules.length === 1) return allowedModules[0];
    return 'all';
  });
  const [gnFilter, setGnFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DivisionProgramRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DivisionProgramRecord | null>(null);

  const defaultMod: DivisionProgramModule = allowedModules[0] || 'nutrition';

  const [form, setForm] = useState<DivisionProgramInput>(() => ({
    programModule: defaultMod,
    referenceNo: '',
    beneficiaryOrEntityName: '',
    nicOrId: '',
    phone: '',
    gnDivision: gnOptions[0],
    programDetail: DIVISION_PROGRAM_CATALOG[defaultMod].presets[0],
    amountOrMetric: DIVISION_PROGRAM_CATALOG[defaultMod].defaultAmount,
    status: 'active',
    recordDate: new Date().toISOString().slice(0, 10),
    remarks: '',
  }));

  useEffect(() => {
    if (initialModule === 'all' || allowedModules.includes(initialModule)) {
      setModuleFilter(initialModule);
    }
  }, [initialModule, allowedModules]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allowedSet = new Set(allowedModules);
    return records.filter((r) => {
      if (!allowedSet.has(r.programModule)) return false;
      if (moduleFilter !== 'all' && r.programModule !== moduleFilter) return false;
      if (gnFilter !== 'all' && r.gnDivision !== gnFilter) return false;
      if (!q) return true;
      return (
        r.beneficiaryOrEntityName.toLowerCase().includes(q) ||
        r.referenceNo.toLowerCase().includes(q) ||
        r.nicOrId.toLowerCase().includes(q) ||
        r.programDetail.toLowerCase().includes(q) ||
        r.gnDivision.toLowerCase().includes(q)
      );
    });
  }, [records, allowedModules, moduleFilter, gnFilter, searchQuery]);

  const countsByModule = useMemo(() => {
    const map = {} as Record<DivisionProgramModule, number>;
    for (const m of ALL_MODULES) map[m] = 0;
    for (const r of records) {
      map[r.programModule] = (map[r.programModule] || 0) + 1;
    }
    return map;
  }, [records]);

  const pickModuleInForm = (mod: DivisionProgramModule) => {
    const cfg = DIVISION_PROGRAM_CATALOG[mod];
    setForm((prev) => ({
      ...prev,
      programModule: mod,
      programDetail: cfg.presets[0],
      amountOrMetric: cfg.defaultAmount,
    }));
  };

  const openNew = () => {
    const mod: DivisionProgramModule =
      moduleFilter !== 'all' && allowedModules.includes(moduleFilter)
        ? moduleFilter
        : allowedModules[0] || 'nutrition';
    const cfg = DIVISION_PROGRAM_CATALOG[mod];
    setEditing(null);
    setForm({
      programModule: mod,
      referenceNo: `MTR-${String(records.length + 1).padStart(3, '0')}`,
      beneficiaryOrEntityName: '',
      nicOrId: '',
      phone: '',
      gnDivision: gnFilter !== 'all' ? gnFilter : gnOptions[0],
      programDetail: cfg.presets[0],
      amountOrMetric: cfg.defaultAmount,
      status: 'active',
      recordDate: new Date().toISOString().slice(0, 10),
      remarks: '',
    });
    setNotice(null);
    setModalOpen(true);
  };

  const openEdit = (r: DivisionProgramRecord) => {
    setEditing(r);
    setForm({
      programModule: r.programModule,
      referenceNo: r.referenceNo,
      beneficiaryOrEntityName: r.beneficiaryOrEntityName,
      nicOrId: r.nicOrId,
      phone: r.phone,
      gnDivision: r.gnDivision || gnOptions[0],
      programDetail: r.programDetail,
      amountOrMetric: r.amountOrMetric,
      status: r.status,
      recordDate: r.recordDate,
      remarks: r.remarks,
    });
    setNotice(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.beneficiaryOrEntityName.trim()) {
      setNotice(t(lang, 'කරුණාකර නම / ආයතනය ඇතුළත් කරන්න.', 'Please enter name or entity.', 'பெயரை உள்ளிடவும்.'));
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      if (editing) {
        await onUpdate(editing.id, form);
      } else {
        await onCreate(form);
      }
      setModalOpen(false);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['දිනය', 'වැඩසටහන් අංශය', 'ලේඛන අංකය', 'නම / පෙර පාසල', 'ජා.හැ. / ලියා. අංකය', 'දුරකථන', 'වසම', 'විස්තරය', 'මුදල / ප්‍රමාණය', 'තත්ත්වය', 'සටහන්'];
    const rows = filtered.map((r) => [
      r.recordDate,
      DIVISION_PROGRAM_CATALOG[r.programModule].labelSi,
      r.referenceNo,
      r.beneficiaryOrEntityName,
      r.nicOrId,
      r.phone,
      r.gnDivision,
      r.programDetail,
      r.amountOrMetric,
      PROGRAM_STATUS_LABELS[r.status][lang],
      r.remarks,
    ]);
    downloadCsvFile(`Matara_DS_Programs_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Accessible Division Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {allowedModules.map((mod) => {
          const cfg = DIVISION_PROGRAM_CATALOG[mod];
          const isActive = moduleFilter === mod;
          return (
            <button
              key={mod}
              type="button"
              onClick={() => setModuleFilter(isActive ? 'all' : mod)}
              className={`rounded-2xl p-4 text-left border transition-all ${cfg.pastelBg} ${
                isActive ? 'border-emerald-800 dark:border-emerald-400 ring-2 ring-emerald-700/30' : cfg.pastelBorder
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold text-emerald-900/70 dark:text-emerald-200/80">
                  {getSectionByProgramModule(mod)} · {cfg.sectionSi}
                </p>
                <span className="font-mono-tabular text-lg font-bold text-emerald-950 dark:text-emerald-50">
                  {countsByModule[mod]}
                </span>
              </div>
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-50 mt-1">
                {lang === 'si' ? cfg.labelSi : lang === 'ta' ? cfg.labelTa : cfg.labelEn}
              </p>
              <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/75 mt-1 truncate">
                {cfg.presets[0]}
              </p>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="glass-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-emerald-800/60 dark:text-emerald-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'නම, පෙර පාසල, NIC හෝ අංකය සොයන්න...', 'Search mother, teacher, preschool, NIC...', 'பெயர், முன்பள்ளி, NIC தேடுக...')}
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
            />
          </div>

          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as 'all' | DivisionProgramModule)}
            className="px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
          >
            <option value="all">
              {t(lang, `සියලුම වැඩසටහන් (${allowedModules.length})`, `All Programs (${allowedModules.length})`, `அனைத்து திட்டங்கள் (${allowedModules.length})`)}
            </option>
            {allowedModules.map((m) => (
              <option key={m} value={m}>
                {lang === 'si'
                  ? DIVISION_PROGRAM_CATALOG[m].labelSi
                  : lang === 'ta'
                  ? DIVISION_PROGRAM_CATALOG[m].labelTa
                  : DIVISION_PROGRAM_CATALOG[m].labelEn}
              </option>
            ))}
          </select>

          <select
            value={gnFilter}
            onChange={(e) => setGnFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold max-w-[200px] text-emerald-950 dark:text-emerald-50"
          >
            <option value="all">{t(lang, 'සියලුම වසම්', 'All GN Divisions', 'அனைத்து பிரிவுகள்')}</option>
            {gnOptions.map((gn) => (
              <option key={gn} value={gn}>
                {gn}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/85 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold text-emerald-900 dark:text-emerald-100 hover:bg-white"
            >
              <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
              <span>CSV</span>
            </button>
          )}
          {canManage && allowedModules.length > 0 && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'නව වැඩසටහන් වාර්තාවක්', 'Add Program Record', 'புதிய பதிவு')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-emerald-950 dark:text-emerald-50">
              {t(lang, 'මෙම කාණ්ඩය යටතේ වාර්තා තවමත් ඇතුළත් කර නොමැත.', 'No program records logged yet.', 'பதிவுகள் இல்லை.')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-emerald-950/[0.04] dark:bg-emerald-900/40 text-emerald-950 dark:text-emerald-50 border-b border-emerald-900/10 dark:border-emerald-700/40">
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">දිනය / අංකය</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">වැඩසටහන</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">නම / පෙර පාසල</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">වසම (GN)</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">විස්තරය / මුදල</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">තත්ත්වය</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap text-right">ක්‍රියාමාර්ග</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/8 dark:divide-emerald-800/40">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-emerald-50/70 dark:hover:bg-emerald-900/35">
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <p className="font-mono-tabular font-semibold text-emerald-950 dark:text-emerald-50">{r.recordDate}</p>
                      <p className="font-mono-tabular text-[11px] text-emerald-900/65 dark:text-emerald-200/70">{r.referenceNo}</p>
                    </td>
                    <td className="py-3 px-3.5 max-w-[180px]">
                      <p className="font-semibold text-emerald-950 dark:text-emerald-50 truncate">
                        {lang === 'si'
                          ? DIVISION_PROGRAM_CATALOG[r.programModule].labelSi
                          : lang === 'ta'
                          ? DIVISION_PROGRAM_CATALOG[r.programModule].labelTa
                          : DIVISION_PROGRAM_CATALOG[r.programModule].labelEn}
                      </p>
                      <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/70 truncate">
                        {DIVISION_PROGRAM_CATALOG[r.programModule].sectionSi}
                      </p>
                    </td>
                    <td className="py-3 px-3.5 max-w-[200px]">
                      <p className="font-semibold text-emerald-950 dark:text-emerald-50 truncate">{r.beneficiaryOrEntityName}</p>
                      <p className="font-mono-tabular text-[11px] text-emerald-900/70 dark:text-emerald-200/75">
                        {r.nicOrId || '—'} {r.phone ? `· ${r.phone}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3.5 text-emerald-900 dark:text-emerald-200 max-w-[160px] truncate">{r.gnDivision}</td>
                    <td className="py-3 px-3.5 max-w-[240px]">
                      <p className="text-emerald-950 dark:text-emerald-50 truncate">{r.programDetail}</p>
                      <p className="font-mono-tabular text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        {r.amountOrMetric}
                      </p>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <span className={PROGRAM_STATUS_LABELS[r.status].cls}>
                        {PROGRAM_STATUS_LABELS[r.status][lang]}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            className="p-1.5 rounded-lg text-emerald-800 dark:text-emerald-300 hover:bg-emerald-900/10 dark:hover:bg-emerald-800/50"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            className="p-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/50 dark:bg-black/70 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-surface max-w-2xl w-full rounded-3xl p-6 md:p-7 my-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-700/35 pb-3">
              <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50">
                {editing
                  ? t(lang, 'වැඩසටහන් වාර්තාව සංස්කරණය', 'Update Program Record', 'பதிவு புதுப்பிப்பு')
                  : t(lang, 'නව අංශ වැඩසටහන් වාර්තාවක් ඇතුළත් කිරීම', 'Log Matara DS Division Program', 'புதிய திட்டப் பதிவு')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-emerald-900/60 dark:text-emerald-200/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {notice && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-4 py-2 text-xs text-rose-800 dark:text-rose-200">
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    වැඩසටහන් කාණ්ඩය (Program Module) *
                  </label>
                  <select
                    value={form.programModule}
                    onChange={(e) => pickModuleInForm(e.target.value as DivisionProgramModule)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
                  >
                    {allowedModules.map((m) => (
                      <option key={m} value={m}>
                        {DIVISION_PROGRAM_CATALOG[m].labelSi}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    ලේඛන / යොමු අංකය (Reference No) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.referenceNo}
                    onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    ප්‍රතිලාභියාගේ / මවගේ / ගුරු / පෙර පාසලේ නම *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.beneficiaryOrEntityName}
                    onChange={(e) => setForm({ ...form, beneficiaryOrEntityName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    ග්‍රාම නිලධාරී වසම (GN Division)
                  </label>
                  <select
                    value={form.gnDivision}
                    onChange={(e) => setForm({ ...form, gnDivision: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  >
                    {gnOptions.map((gn) => (
                      <option key={gn} value={gn}>
                        {gn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    ජා.හැ. / ලියා. අංකය (NIC / Reg ID)
                  </label>
                  <input
                    type="text"
                    value={form.nicOrId}
                    onChange={(e) => setForm({ ...form, nicOrId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    දුරකථන අංකය (Phone)
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    දිනය (Date) *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.recordDate}
                    onChange={(e) => setForm({ ...form, recordDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                  වැඩසටහන් විස්තරය (Service / Program Detail) *
                </label>
                <input
                  type="text"
                  required
                  list="program-presets"
                  value={form.programDetail}
                  onChange={(e) => setForm({ ...form, programDetail: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                />
                <datalist id="program-presets">
                  {DIVISION_PROGRAM_CATALOG[form.programModule].presets.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    මුදල / දරුවන් ගණන / ප්‍රමාණය
                  </label>
                  <input
                    type="text"
                    value={form.amountOrMetric}
                    onChange={(e) => setForm({ ...form, amountOrMetric: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    තත්ත්වය (Status)
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as DivisionProgramStatus })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  >
                    <option value="pending">{PROGRAM_STATUS_LABELS.pending[lang]}</option>
                    <option value="verified">{PROGRAM_STATUS_LABELS.verified[lang]}</option>
                    <option value="active">{PROGRAM_STATUS_LABELS.active[lang]}</option>
                    <option value="completed">{PROGRAM_STATUS_LABELS.completed[lang]}</option>
                    <option value="referred">{PROGRAM_STATUS_LABELS.referred[lang]}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                  සටහන් / නිර්දේශ (GN / MOH / NCPA Notes)
                </label>
                <textarea
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-emerald-900/10 dark:border-emerald-700/35">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900/5 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-100"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? '...' : t(lang, 'සුරකින්න', 'Save Record', 'சேமி')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        lang={lang}
        title={t(lang, 'වාර්තාව මකා දමන්නද?', 'Delete Program Record?', 'பதிவை நீக்கவா?')}
        description={
          deleteTarget
            ? `${deleteTarget.beneficiaryOrEntityName} (${deleteTarget.referenceNo})`
            : ''
        }
        confirmLabel={t(lang, 'මකා දමන්න', 'Delete', 'நீக்கு')}
        variant="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDelete(deleteTarget);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
