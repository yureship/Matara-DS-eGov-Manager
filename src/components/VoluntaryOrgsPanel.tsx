import React, { useMemo, useState } from 'react';
import { Building2, Download, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import {
  AppLanguage,
  VoluntaryOrg,
  VoluntaryOrgScope,
  VoluntaryOrgStatus,
} from '../types';
import { VoluntaryOrgInput } from '../services/firestoreService';
import {
  downloadCsvFile,
  MATARA_GN_DIVISIONS,
  VOLUNTARY_ORG_SCOPES,
} from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';

interface VoluntaryOrgsPanelProps {
  orgs: VoluntaryOrg[];
  availableGnDivisions?: string[];
  lang: AppLanguage;
  canManage: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  onCreate: (input: VoluntaryOrgInput) => Promise<void>;
  onUpdate: (id: string, input: Partial<VoluntaryOrgInput>) => Promise<void>;
  onDelete: (org: VoluntaryOrg) => Promise<void>;
}

const ORG_STATUS_LABELS: Record<VoluntaryOrgStatus, { si: string; en: string; ta: string; cls: string }> = {
  active: { si: 'සක්‍රියයි', en: 'Active', ta: 'செயலில்', cls: 'text-emerald-800 dark:text-emerald-300 font-semibold' },
  pending_renewal: { si: 'වාර්ෂික වාර්තා අපේක්ෂිතයි', en: 'Pending Reports', ta: 'அறிக்கை நிலுவை', cls: 'text-amber-800 dark:text-amber-300' },
  inactive: { si: 'අක්‍රියයි', en: 'Inactive', ta: 'செயலற்றது', cls: 'text-rose-700 dark:text-rose-300' },
};

export const VoluntaryOrgsPanel: React.FC<VoluntaryOrgsPanelProps> = ({
  orgs,
  availableGnDivisions = [],
  lang,
  canManage,
  canEdit,
  canDelete,
  canExport,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const gnOptions = useMemo(() => {
    const merged = Array.from(new Set([...availableGnDivisions, ...MATARA_GN_DIVISIONS].filter(Boolean)));
    return merged.length > 0 ? merged : MATARA_GN_DIVISIONS;
  }, [availableGnDivisions]);

  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | VoluntaryOrgScope>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VoluntaryOrg | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VoluntaryOrg | null>(null);

  const [form, setForm] = useState<VoluntaryOrgInput>(() => ({
    orgName: '',
    regNo: '',
    regDate: new Date().toISOString().slice(0, 10),
    address: '',
    gnDivision: gnOptions[0],
    registrationScope: 'ds',
    presidentInfo: '',
    secretaryInfo: '',
    treasurerInfo: '',
    auditReportStatus: 'ඉදිරිපත් කර ඇත',
    actionPlanStatus: 'ඉදිරිපත් කර ඇත',
    progressReportStatus: 'ඉදිරිපත් කර ඇත',
    lastAgmDate: '',
    status: 'active',
  }));

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orgs.filter((o) => {
      if (scopeFilter !== 'all' && o.registrationScope !== scopeFilter) return false;
      if (!q) return true;
      return (
        o.orgName.toLowerCase().includes(q) ||
        o.regNo.toLowerCase().includes(q) ||
        o.gnDivision.toLowerCase().includes(q) ||
        o.presidentInfo.toLowerCase().includes(q)
      );
    });
  }, [orgs, scopeFilter, searchQuery]);

  const openNew = () => {
    setEditing(null);
    setForm({
      orgName: '',
      regNo: '',
      regDate: new Date().toISOString().slice(0, 10),
      address: '',
      gnDivision: gnOptions[0],
      registrationScope: 'ds',
      presidentInfo: '',
      secretaryInfo: '',
      treasurerInfo: '',
      auditReportStatus: 'ඉදිරිපත් කර ඇත',
      actionPlanStatus: 'ඉදිරිපත් කර ඇත',
      progressReportStatus: 'ඉදිරිපත් කර ඇත',
      lastAgmDate: '',
      status: 'active',
    });
    setNotice(null);
    setModalOpen(true);
  };

  const openEdit = (o: VoluntaryOrg) => {
    setEditing(o);
    setForm({
      orgName: o.orgName,
      regNo: o.regNo,
      regDate: o.regDate,
      address: o.address,
      gnDivision: o.gnDivision || gnOptions[0],
      registrationScope: o.registrationScope,
      presidentInfo: o.presidentInfo,
      secretaryInfo: o.secretaryInfo,
      treasurerInfo: o.treasurerInfo,
      auditReportStatus: o.auditReportStatus,
      actionPlanStatus: o.actionPlanStatus,
      progressReportStatus: o.progressReportStatus,
      lastAgmDate: o.lastAgmDate,
      status: o.status,
    });
    setNotice(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.orgName.trim() || !form.regNo.trim() || !form.address.trim()) {
      setNotice(
        t(lang, 'සංවිධානයේ නම, ලියාපදිංචි අංකය සහ ලිපිනය අනිවාර්ය වේ.', 'Organization Name, Reg No, and Address are required.', 'அமைப்பு பெயர், பதிவு எண் மற்றும் முகவரி தேவை.')
      );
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
    const headers = ['සංවිධානයේ නම', 'ලියාපදිංචි අංකය', 'ලියාපදිංචි දිනය', 'ලිපිනය', 'ග්‍රාම නිලධාරී වසම', 'ලියාපදිංචි අධිකාරිය', 'සභාපති', 'ලේකම්', 'භාණ්ඩාගාරික', 'විගණන වාර්තාව', 'ක්‍රියාකාරී සැලැස්ම', 'ප්‍රගති වාර්තාව', 'අවසන් AGM', 'තත්ත්වය'];
    const rows = filtered.map((o) => [
      o.orgName,
      o.regNo,
      o.regDate,
      o.address,
      o.gnDivision,
      VOLUNTARY_ORG_SCOPES[o.registrationScope].authoritySi,
      o.presidentInfo,
      o.secretaryInfo,
      o.treasurerInfo,
      o.auditReportStatus,
      o.actionPlanStatus,
      o.progressReportStatus,
      o.lastAgmDate,
      ORG_STATUS_LABELS[o.status][lang],
    ]);
    downloadCsvFile(`Matara_DS_Voluntary_Orgs_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <div className="glass-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
            <span>
              {t(lang, 'ස්වේච්ඡා සමාජ සේවා සංවිධාන (NGO) ලේඛනය — 1980 අංක 31 පනත', 'Voluntary Social Service Organizations (Act No. 31 of 1980)', 'தன்னார்வத் தொண்டு நிறுவனங்கள் (1980 சட்டம் 31)')}
            </span>
          </h3>
          <p className="text-xs text-emerald-900/70 dark:text-emerald-200/75 mt-1">
            {t(lang, 'සංවිධාන ලියාපදිංචිය, නිලධාරී මණ්ඩල, වාර්ෂික විගණන වාර්තා සහ මහා සභා වාර්තා අධීක්ෂණය.', 'Track registration, office bearers, annual audits, action plans, and AGMs.', 'பதிவு, நிர்வாகிகள், வருடாந்த தணிக்கை மற்றும் பொதுக் கூட்டங்களைக் கண்காணிக்கவும்.')}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          {(Object.keys(VOLUNTARY_ORG_SCOPES) as VoluntaryOrgScope[]).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setScopeFilter(scopeFilter === sc ? 'all' : sc)}
              className={`rounded-xl px-3 py-2 text-left border transition-colors ${
                scopeFilter === sc
                  ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900'
                  : 'bg-emerald-50/75 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 border-emerald-900/15 dark:border-emerald-700/50'
              }`}
            >
              <p className="font-bold font-mono-tabular">
                {orgs.filter((o) => o.registrationScope === sc).length}
              </p>
              <p className="truncate">
                {lang === 'si'
                  ? VOLUNTARY_ORG_SCOPES[sc].authoritySi
                  : lang === 'ta'
                  ? VOLUNTARY_ORG_SCOPES[sc].authorityTa
                  : VOLUNTARY_ORG_SCOPES[sc].authorityEn}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-emerald-800/60 dark:text-emerald-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(lang, 'සංවිධානයේ නම, ලියාපදිංචි අංකය, වසම හෝ සභාපති සොයන්න...', 'Search organization name, reg no, GN division...', 'அமைப்பு பெயர், பதிவு எண் தேடுக...')}
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
          />
        </div>

        <div className="flex items-center gap-2.5">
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
          {canManage && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'නව සංවිධානයක් ලියාපදිංචි කරන්න', 'Register Organization', 'அமைப்பு பதிவு')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="glass-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-emerald-950 dark:text-emerald-50">
              {t(lang, 'ලියාපදිංචි ස්වේච්ඡා සංවිධාන තවමත් ඇතුළත් කර නොමැත.', 'No voluntary organizations registered yet.', 'பதிவுகள் இல்லை.')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-emerald-950/[0.04] dark:bg-emerald-900/40 text-emerald-950 dark:text-emerald-50 border-b border-emerald-900/10 dark:border-emerald-700/40">
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">ලියා. අංකය / දිනය</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">සංවිධානයේ නම සහ ලිපිනය</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">වසම / අධිකාරිය</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">නිලධාරී මණ්ඩලය</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">වාර්ෂික වාර්තා (Circular 06)</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">තත්ත්වය</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap text-right">ක්‍රියාමාර්ග</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/8 dark:divide-emerald-800/40">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-emerald-50/70 dark:hover:bg-emerald-900/35">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <p className="font-mono-tabular font-bold text-emerald-950 dark:text-emerald-50">{o.regNo}</p>
                      <p className="font-mono-tabular text-[11px] text-emerald-900/65 dark:text-emerald-200/70">{o.regDate || '—'}</p>
                    </td>
                    <td className="py-3 px-3 max-w-[220px]">
                      <p className="font-bold text-emerald-950 dark:text-emerald-50 truncate">{o.orgName}</p>
                      <p className="text-[11px] text-emerald-900/75 dark:text-emerald-200/75 truncate">{o.address}</p>
                    </td>
                    <td className="py-3 px-3 max-w-[180px]">
                      <p className="font-medium text-emerald-950 dark:text-emerald-100 truncate">{o.gnDivision}</p>
                      <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/70 truncate">
                        {VOLUNTARY_ORG_SCOPES[o.registrationScope].authoritySi}
                      </p>
                    </td>
                    <td className="py-3 px-3 max-w-[200px] text-[11px] text-emerald-900/85 dark:text-emerald-200/85 space-y-0.5">
                      <p className="truncate">සභා: {o.presidentInfo || '—'}</p>
                      <p className="truncate">ලේක: {o.secretaryInfo || '—'}</p>
                      <p className="truncate">භාණ්: {o.treasurerInfo || '—'}</p>
                    </td>
                    <td className="py-3 px-3 max-w-[210px] text-[11px] text-emerald-900/85 dark:text-emerald-200/85 space-y-0.5">
                      <p className="truncate">විගණන: {o.auditReportStatus || '—'}</p>
                      <p className="truncate">සැලැස්ම: {o.actionPlanStatus || '—'}</p>
                      <p className="truncate">අවසන් AGM: {o.lastAgmDate || '—'}</p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={ORG_STATUS_LABELS[o.status].cls}>
                        {ORG_STATUS_LABELS[o.status][lang]}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(o)}
                            className="p-1.5 rounded-lg text-emerald-800 dark:text-emerald-300 hover:bg-emerald-900/10 dark:hover:bg-emerald-800/50"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(o)}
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/50 dark:bg-black/70 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-surface max-w-3xl w-full rounded-3xl p-6 md:p-7 my-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-700/35 pb-3">
              <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50">
                {editing
                  ? t(lang, 'ස්වේච්ඡා සංවිධාන තොරතුරු යාවත්කාලීන කිරීම', 'Update Voluntary Organization', 'அமைப்பு புதுப்பிப்பு')
                  : t(lang, 'ස්වේච්ඡා සංවිධානයක් ලියාපදිංචි කිරීම (පනත 1980/31)', 'Register Voluntary Organization', 'தொண்டு அமைப்பு பதிவு')}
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

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    01. සංවිධානයේ නම (Organization Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.orgName}
                    onChange={(e) => setForm({ ...form, orgName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    02. ලියාපදිංචි අංකය (Reg No) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.regNo}
                    onChange={(e) => setForm({ ...form, regNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    03. ලියාපදිංචි දිනය (Reg Date)
                  </label>
                  <input
                    type="date"
                    value={form.regDate}
                    onChange={(e) => setForm({ ...form, regDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    05. ග්‍රාම නිලධාරී වසම (GN Division)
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
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    ලියාපදිංචි කිරීමේ බලය (Authority)
                  </label>
                  <select
                    value={form.registrationScope}
                    onChange={(e) =>
                      setForm({ ...form, registrationScope: e.target.value as VoluntaryOrgScope })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  >
                    {(Object.keys(VOLUNTARY_ORG_SCOPES) as VoluntaryOrgScope[]).map((sc) => (
                      <option key={sc} value={sc}>
                        {VOLUNTARY_ORG_SCOPES[sc].authoritySi}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                  04. සංවිධානයේ ලිපිනය (Address) *
                </label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    06. සභාපතිගේ තොරතුරු
                  </label>
                  <input
                    type="text"
                    value={form.presidentInfo}
                    onChange={(e) => setForm({ ...form, presidentInfo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    07. ලේකම්ගේ තොරතුරු
                  </label>
                  <input
                    type="text"
                    value={form.secretaryInfo}
                    onChange={(e) => setForm({ ...form, secretaryInfo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    08. භාණ්ඩාගාරිකගේ තොරතුරු
                  </label>
                  <input
                    type="text"
                    value={form.treasurerInfo}
                    onChange={(e) => setForm({ ...form, treasurerInfo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    09. වාර්ෂික විගණන වාර්තාව
                  </label>
                  <input
                    type="text"
                    value={form.auditReportStatus}
                    onChange={(e) => setForm({ ...form, auditReportStatus: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    10. වාර්ෂික ක්‍රියාකාරී සැලැස්ම
                  </label>
                  <input
                    type="text"
                    value={form.actionPlanStatus}
                    onChange={(e) => setForm({ ...form, actionPlanStatus: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    11. වාර්ෂික ප්‍රගති වාර්තාව
                  </label>
                  <input
                    type="text"
                    value={form.progressReportStatus}
                    onChange={(e) => setForm({ ...form, progressReportStatus: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    12. අවසන් මහා සභා රැස්වීම් වාර්තාව (Last AGM)
                  </label>
                  <input
                    type="text"
                    value={form.lastAgmDate}
                    onChange={(e) => setForm({ ...form, lastAgmDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    13. සංවිධානයේ වත්මන් තත්ත්වය (Status)
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as VoluntaryOrgStatus })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  >
                    <option value="active">{ORG_STATUS_LABELS.active[lang]}</option>
                    <option value="pending_renewal">{ORG_STATUS_LABELS.pending_renewal[lang]}</option>
                    <option value="inactive">{ORG_STATUS_LABELS.inactive[lang]}</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-emerald-900/10 dark:border-emerald-700/35">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl font-semibold bg-emerald-900/5 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-100"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? '...' : t(lang, 'සුරකින්න', 'Save Organization', 'சேமி')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        lang={lang}
        title={t(lang, 'සංවිධාන වාර්තාව මකා දමන්නද?', 'Delete Organization?', 'அமைப்பை நீக்கவா?')}
        description={
          deleteTarget
            ? `${deleteTarget.orgName} (${deleteTarget.regNo})`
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
