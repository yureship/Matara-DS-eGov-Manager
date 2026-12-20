import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Download,
  HeartHandshake,
  Home,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  Beneficiary,
  WelfareActivity,
  WelfareCategory,
  WelfareStatus,
} from '../types';
import { WelfareInput } from '../services/firestoreService';
import { downloadCsvFile, SOCIAL_SERVICE_CATALOG } from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';

interface WelfareActivitiesProps {
  beneficiaries: Beneficiary[];
  welfareActivities: WelfareActivity[];
  lang: AppLanguage;
  canManageWelfare: boolean;
  canDelete: boolean;
  isSystemOrSuperAdmin: boolean;
  canExport: boolean;
  initialCategory?: WelfareCategory | 'all';
  preselectedBeneficiary?: Beneficiary | null;
  onClearPreselected?: () => void;
  onCreateWelfare: (input: WelfareInput) => Promise<void>;
  onUpdateWelfareStatus: (id: string, status: WelfareStatus) => Promise<void>;
  onDeleteWelfare: (activity: WelfareActivity) => Promise<void>;
}

const STATUS_LABELS: Record<WelfareStatus, { si: string; en: string; ta: string; colorClass: string }> = {
  requested: { si: 'ඉල්ලුම් කර ඇත', en: 'Requested', ta: 'கோரப்பட்டது', colorClass: 'text-amber-800 dark:text-amber-300' },
  approved: { si: 'අනුමතයි', en: 'Approved', ta: 'அங்கீகரிக்கப்பட்டது', colorClass: 'text-sky-800 dark:text-sky-300' },
  disbursed: { si: 'ලබා දී ඇත', en: 'Disbursed', ta: 'வழங்கப்பட்டது', colorClass: 'text-emerald-800 dark:text-emerald-300' },
  completed: { si: 'සම්පූර්ණයි', en: 'Completed', ta: 'நிறைவு', colorClass: 'text-emerald-950 dark:text-emerald-200 font-bold' },
  rejected: { si: 'ප්‍රතික්ෂේපයි', en: 'Rejected', ta: 'நிராகரிக்கப்பட்டது', colorClass: 'text-rose-700 dark:text-rose-300' },
};

export const WelfareActivities: React.FC<WelfareActivitiesProps> = ({
  beneficiaries,
  welfareActivities,
  lang,
  canManageWelfare,
  canDelete,
  isSystemOrSuperAdmin,
  canExport,
  initialCategory = 'all',
  preselectedBeneficiary,
  onClearPreselected,
  onCreateWelfare,
  onUpdateWelfareStatus,
  onDeleteWelfare,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | WelfareCategory>(initialCategory);
  const [statusFilter, setStatusFilter] = useState<'all' | WelfareStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WelfareActivity | null>(null);

  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [serviceCategory, setServiceCategory] = useState<WelfareCategory>('allowance');
  const [serviceTitle, setServiceTitle] = useState(SOCIAL_SERVICE_CATALOG.allowance.items[0]);
  const [amountOrQty, setAmountOrQty] = useState('Rs. 7,500');
  const [numericAmount, setNumericAmount] = useState<number>(7500);
  const [status, setStatus] = useState<WelfareStatus>('approved');
  const [dateIssued, setDateIssued] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (initialCategory) setCategoryFilter(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    if (preselectedBeneficiary) {
      setBeneficiaryId(preselectedBeneficiary.id);
      setModalOpen(true);
      if (onClearPreselected) onClearPreselected();
    }
  }, [preselectedBeneficiary, onClearPreselected]);

  const handleCategoryPick = (cat: WelfareCategory) => {
    setServiceCategory(cat);
    const defaultItem = SOCIAL_SERVICE_CATALOG[cat].items[0];
    setServiceTitle(defaultItem);
    if (cat === 'allowance') {
      setAmountOrQty('Rs. 7,500');
      setNumericAmount(7500);
    } else if (cat === 'equipment') {
      setAmountOrQty('1 Unit');
      setNumericAmount(0);
    } else if (cat === 'housing_aid') {
      setAmountOrQty('Rs. 150,000');
      setNumericAmount(150000);
    } else {
      setAmountOrQty('1 Plan / ID');
      setNumericAmount(0);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return welfareActivities.filter((w) => {
      if (categoryFilter !== 'all' && w.serviceCategory !== categoryFilter) return false;
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.beneficiaryName.toLowerCase().includes(q) ||
        w.beneficiaryNic.toLowerCase().includes(q) ||
        w.serviceTitle.toLowerCase().includes(q) ||
        w.remarks.toLowerCase().includes(q)
      );
    });
  }, [welfareActivities, categoryFilter, statusFilter, searchQuery]);

  const categoryCounts = useMemo(() => {
    return {
      allowance: welfareActivities.filter((w) => w.serviceCategory === 'allowance').length,
      equipment: welfareActivities.filter((w) => w.serviceCategory === 'equipment').length,
      housing_aid: welfareActivities.filter((w) => w.serviceCategory === 'housing_aid').length,
      rehabilitation: welfareActivities.filter((w) => w.serviceCategory === 'rehabilitation').length,
    };
  }, [welfareActivities]);

  const openNewModal = () => {
    setBeneficiaryId(beneficiaries[0]?.id || '');
    handleCategoryPick('allowance');
    setStatus('approved');
    setDateIssued(new Date().toISOString().slice(0, 10));
    setRemarks('');
    setNotice(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBen = beneficiaries.find((b) => b.id === beneficiaryId);
    if (!targetBen) {
      setNotice(
        t(lang, 'කරුණාකර ලියාපදිංචි ප්‍රතිලාභියෙකු තෝරන්න.', 'Please select a registered beneficiary first.', 'பயனாளியைத் தேர்ந்தெடுக்கவும்.')
      );
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await onCreateWelfare({
        beneficiaryId: targetBen.id,
        beneficiaryName: targetBen.name,
        beneficiaryNic: targetBen.nic,
        serviceCategory,
        serviceTitle,
        amountOrQty,
        numericAmount: Number(numericAmount) || 0,
        status,
        dateIssued,
        remarks,
      });
      setModalOpen(false);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to save welfare record.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const headers = ['Beneficiary', 'NIC', 'Category', 'Service / Aid', 'Amount / Qty', 'Value (Rs.)', 'Status', 'Date', 'Handled By', 'Remarks'];
    const rows = filtered.map((w) => [
      w.beneficiaryName,
      w.beneficiaryNic,
      w.serviceCategory,
      w.serviceTitle,
      w.amountOrQty,
      w.numericAmount,
      w.status,
      w.dateIssued,
      w.handledByName,
      w.remarks,
    ]);
    downloadCsvFile(`Matara_DS_Social_Welfare_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Pastel Category Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(
          [
            {
              id: 'allowance',
              icon: Banknote,
              si: 'දීමනා ලබාදීම',
              en: 'Allowances',
              ta: 'கொடுப்பனவுகள்',
              style: 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60 text-amber-950 dark:text-amber-50',
              iconColor: 'text-amber-700 dark:text-amber-300',
            },
            {
              id: 'equipment',
              icon: Package,
              si: 'උපකරණ ලබාදීම',
              en: 'Assistive Equipment',
              ta: 'உபகரணங்கள்',
              style: 'bg-sky-50/90 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-800/60 text-sky-950 dark:text-sky-50',
              iconColor: 'text-sky-700 dark:text-sky-300',
            },
            {
              id: 'housing_aid',
              icon: Home,
              si: 'නිවාස ආධාර',
              en: 'Housing Aid',
              ta: 'வீட்டுவசதி',
              style: 'bg-rose-50/85 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60 text-rose-950 dark:text-rose-50',
              iconColor: 'text-rose-700 dark:text-rose-300',
            },
            {
              id: 'rehabilitation',
              icon: HeartHandshake,
              si: 'පුණරුත්තාපන සැලසුම්',
              en: 'Rehabilitation & IDs',
              ta: 'புனர்வாழ்வு',
              style: 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-50',
              iconColor: 'text-emerald-700 dark:text-emerald-300',
            },
          ] as const
        ).map((card) => {
          const Icon = card.icon;
          const active = categoryFilter === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setCategoryFilter(active ? 'all' : card.id)}
              className={`text-left rounded-2xl p-4 border transition-all flex items-center justify-between ${
                card.style
              } ${active ? 'ring-2 ring-emerald-800 dark:ring-emerald-400' : 'hover:opacity-95'}`}
            >
              <div>
                <p className="text-xs font-semibold opacity-80">
                  {lang === 'si' ? card.si : lang === 'ta' ? card.ta : card.en}
                </p>
                <p className="text-2xl font-bold font-mono-tabular mt-1">
                  {categoryCounts[card.id]}
                </p>
              </div>
              <Icon className={`w-6 h-6 ${card.iconColor}`} />
            </button>
          );
        })}
      </div>

      {/* Filter & Action Toolbar */}
      <div className="glass-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-emerald-800/60 dark:text-emerald-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'ප්‍රතිලාභී නම, NIC හෝ සේවාව සොයන්න...', 'Search beneficiary, NIC, or service...', 'பயனாளி, NIC தேடுக...')}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/85 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | WelfareStatus)}
            className="px-3 py-2.5 rounded-xl bg-white/85 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
          >
            <option value="all">{t(lang, 'සියලුම තත්ත්වයන්', 'All Statuses', 'அனைத்து நிலைகள்')}</option>
            <option value="requested">{STATUS_LABELS.requested[lang]}</option>
            <option value="approved">{STATUS_LABELS.approved[lang]}</option>
            <option value="disbursed">{STATUS_LABELS.disbursed[lang]}</option>
            <option value="completed">{STATUS_LABELS.completed[lang]}</option>
            <option value="rejected">{STATUS_LABELS.rejected[lang]}</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold text-emerald-900 dark:text-emerald-100 hover:bg-white"
            >
              <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
              <span>CSV</span>
            </button>
          )}
          {canManageWelfare && (
            <button
              type="button"
              onClick={openNewModal}
              disabled={beneficiaries.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'නව සමාජ සේවා ආධාරයක්', 'Record Welfare Service', 'உதவி சேர்')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Welfare Table */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-emerald-950 dark:text-emerald-50">
              {t(lang, 'තෝරාගත් කාණ්ඩය යටතේ සමාජ සේවා වාර්තා නොමැත.', 'No welfare records found for this filter.', 'பதிவுகள் இல்லை.')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-emerald-950/[0.04] dark:bg-emerald-900/40 text-emerald-950 dark:text-emerald-50 border-b border-emerald-900/10 dark:border-emerald-700/40">
                  <th className="py-3 px-4 font-semibold">දිනය</th>
                  <th className="py-3 px-4 font-semibold">ප්‍රතිලාභියා</th>
                  <th className="py-3 px-4 font-semibold">අංශය (Category)</th>
                  <th className="py-3 px-4 font-semibold">සේවාව / ආධාරය</th>
                  <th className="py-3 px-4 font-semibold">ප්‍රමාණය / මුදල</th>
                  <th className="py-3 px-4 font-semibold">තත්ත්වය</th>
                  <th className="py-3 px-4 font-semibold">නිලධාරියා</th>
                  <th className="py-3 px-4 font-semibold text-right">ක්‍රියාමාර්ග</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/8 dark:divide-emerald-800/40">
                {filtered.map((w) => {
                  const catInfo = SOCIAL_SERVICE_CATALOG[w.serviceCategory];
                  const stInfo = STATUS_LABELS[w.status];
                  const isTerminal = w.status === 'completed' || w.status === 'rejected';
                  const canAdvance = canManageWelfare && (!isTerminal || isSystemOrSuperAdmin);

                  return (
                    <tr key={w.id} className="hover:bg-emerald-50/70 dark:hover:bg-emerald-900/35 transition-colors">
                      <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-emerald-950 dark:text-emerald-100">
                        {w.dateIssued}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-emerald-950 dark:text-emerald-50">{w.beneficiaryName}</p>
                        <p className="text-[11px] font-mono-tabular text-emerald-900/65 dark:text-emerald-200/70">
                          {w.beneficiaryNic || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-emerald-900 dark:text-emerald-200">
                        {lang === 'si' ? catInfo.labelSi : lang === 'ta' ? catInfo.labelTa : catInfo.labelEn}
                      </td>
                      <td className="py-3 px-4 font-medium text-emerald-950 dark:text-emerald-50 max-w-[240px]">
                        <p className="truncate">{w.serviceTitle}</p>
                        {w.remarks && (
                          <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/70 truncate">{w.remarks}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-emerald-950 dark:text-emerald-50 whitespace-nowrap">
                        {w.amountOrQty}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {canAdvance ? (
                          <select
                            value={w.status}
                            onChange={(e) =>
                              onUpdateWelfareStatus(w.id, e.target.value as WelfareStatus)
                            }
                            className={`px-2 py-1 rounded-lg bg-white/85 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-xs font-semibold ${stInfo.colorClass}`}
                          >
                            <option value="requested">{STATUS_LABELS.requested[lang]}</option>
                            <option value="approved">{STATUS_LABELS.approved[lang]}</option>
                            <option value="disbursed">{STATUS_LABELS.disbursed[lang]}</option>
                            <option value="completed">{STATUS_LABELS.completed[lang]}</option>
                            <option value="rejected">{STATUS_LABELS.rejected[lang]}</option>
                          </select>
                        ) : (
                          <span className={`inline-flex items-center gap-1 ${stInfo.colorClass}`}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {stInfo[lang]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-emerald-900/75 dark:text-emerald-200/75 whitespace-nowrap">
                        {w.handledByName}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {(canDelete || isSystemOrSuperAdmin) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(w)}
                            className="p-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60"
                            title="Delete record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Welfare Activity Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/50 dark:bg-black/70 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-surface max-w-xl w-full rounded-3xl p-6 md:p-8 my-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-700/35 pb-4">
              <h3 className="text-lg font-bold text-emerald-950 dark:text-emerald-50">
                {t(lang, 'සමාජ සේවා ආධාර / උපකරණ සටහන් කිරීම', 'Log Social Service Welfare Assistance', 'உதவிப் பதிவு')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-emerald-900/60 dark:text-emerald-200/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {notice && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200">
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                  ප්‍රතිලාභියා තෝරන්න (Beneficiary) *
                </label>
                <select
                  value={beneficiaryId}
                  onChange={(e) => setBeneficiaryId(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 rounded-xl bg-white/90 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                >
                  {beneficiaries.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.serialNo} · {b.name} ({b.nic || b.fileNo})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1.5">
                  සමාජ සේවා කාණ්ඩය (Service Category)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(SOCIAL_SERVICE_CATALOG) as WelfareCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryPick(cat)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border text-left transition-colors ${
                        serviceCategory === cat
                          ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900'
                          : 'bg-white/80 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 border-emerald-900/15 dark:border-emerald-700/50'
                      }`}
                    >
                      {lang === 'si'
                        ? SOCIAL_SERVICE_CATALOG[cat].labelSi
                        : lang === 'ta'
                        ? SOCIAL_SERVICE_CATALOG[cat].labelTa
                        : SOCIAL_SERVICE_CATALOG[cat].labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                  සේවාව / උපකරණය / දීමනාව (Specific Aid Item) *
                </label>
                <select
                  value={serviceTitle}
                  onChange={(e) => setServiceTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/90 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                >
                  {SOCIAL_SERVICE_CATALOG[serviceCategory].items.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    ප්‍රමාණය / විස්තරය
                  </label>
                  <input
                    type="text"
                    required
                    value={amountOrQty}
                    onChange={(e) => setAmountOrQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    මූල්‍ය වටිනාකම (Rs.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={numericAmount}
                    onChange={(e) => setNumericAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    දිනය (Date)
                  </label>
                  <input
                    type="date"
                    required
                    value={dateIssued}
                    onChange={(e) => setDateIssued(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm font-mono-tabular text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    තත්ත්වය (Status)
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as WelfareStatus)}
                    className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  >
                    <option value="requested">{STATUS_LABELS.requested[lang]}</option>
                    <option value="approved">{STATUS_LABELS.approved[lang]}</option>
                    <option value="disbursed">{STATUS_LABELS.disbursed[lang]}</option>
                    <option value="completed">{STATUS_LABELS.completed[lang]}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                    සටහන් (Remarks)
                  </label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-emerald-900/15 dark:border-emerald-700/50 text-sm text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-emerald-900/10 dark:border-emerald-700/35">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-emerald-900 dark:text-emerald-100 bg-emerald-900/5 dark:bg-emerald-900/40"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-900 dark:bg-emerald-600 hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? '...' : t(lang, 'වාර්තාව සුරකින්න', 'Save Welfare Record', 'சேமி')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        lang={lang}
        title={t(lang, 'ආධාර වාර්තාව මකා දමන්නද?', 'Delete Welfare Record?', 'பதிவை நீக்கவா?')}
        description={
          deleteTarget
            ? `${deleteTarget.beneficiaryName} — ${deleteTarget.serviceTitle} (${deleteTarget.amountOrQty})`
            : ''
        }
        confirmLabel={t(lang, 'මකා දමන්න', 'Delete', 'நீக்கு')}
        variant="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteWelfare(deleteTarget);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
