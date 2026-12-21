import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  MapPin,
  Package,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  GovernancePlanRecord,
  GovernancePlanStatus,
  OfficeBrandingConfig,
  StaffMember,
} from '../types';
import {
  createGovernancePlan,
  deleteGovernancePlan,
  ResolvedIdentity,
  updateGovernancePlan,
} from '../services/firestoreService';
import { User } from 'firebase/auth';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from '../utils/sriLankaUtils';
import { exportRowsToExcelXlsx, exportRowsToWordDoc } from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';

type InventoryTab =
  | 'dashboard'
  | 'add'
  | 'catalog'
  | 'transfers'
  | 'acceptances'
  | 'reports'
  | 'export';

type InventoryItemStatus =
  | 'In Store'
  | 'In Use'
  | 'Damaged'
  | 'Pending Verif.'
  | 'Pending Transfer';

interface InventoryDashboardProps {
  records: GovernancePlanRecord[];
  staffMembers: StaffMember[];
  identity: ResolvedIdentity;
  user: User;
  currentOfficerName: string;
  currentRoleLabel: string;
  officeConfig: OfficeBrandingConfig;
  lang: AppLanguage;
  onRefresh: () => Promise<void>;
}

const INVENTORY_CATEGORIES = [
  'IT & Computers',
  'Office Furniture',
  'Electrical & AC',
  'Printers & Scanners',
  'Vehicles & Fleet',
  'Machinery & Tools',
  'Stationery & Consumables',
  'Audio / Visual',
  'Safety & Security',
  'Other Assets',
];

const INVENTORY_TYPES = [
  'Fixed Asset',
  'Consumable',
  'Capital Equipment',
  'Minor Equipment',
  'Furniture',
];

const STATUS_STYLE: Record<InventoryItemStatus, string> = {
  'In Store': 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700',
  'In Use': 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700',
  Damaged: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  'Pending Verif.': 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
  'Pending Transfer': 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/70 dark:text-purple-200 dark:border-purple-700',
};

function getItemStatus(rec: GovernancePlanRecord): InventoryItemStatus {
  const raw = (rec.fields?.itemStatus || rec.subCategory || '').trim();
  if (
    raw === 'In Store' ||
    raw === 'In Use' ||
    raw === 'Damaged' ||
    raw === 'Pending Verif.' ||
    raw === 'Pending Transfer'
  ) {
    return raw;
  }
  if (rec.status === 'draft') return 'Pending Verif.';
  if (rec.status === 'submitted') return 'In Store';
  return 'In Use';
}

export const InventoryDashboard: React.FC<InventoryDashboardProps> = ({
  records,
  staffMembers,
  identity,
  user,
  currentOfficerName,
  currentRoleLabel,
  officeConfig,
  lang,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<InventoryTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal state for Create / Edit
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GovernancePlanRecord | null>(null);

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState(INVENTORY_CATEGORIES[0]);
  const [itemType, setItemType] = useState(INVENTORY_TYPES[0]);
  const [serialNo, setSerialNo] = useState('');
  const [assetCode, setAssetCode] = useState('');
  const [itemStatus, setItemStatus] = useState<InventoryItemStatus>('In Store');
  const [divisionName, setDivisionName] = useState(
    identity.staffProfile?.staffDivision || DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName
  );
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [quantity, setQuantity] = useState('1');
  const [unitValue, setUnitValue] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [locationRoom, setLocationRoom] = useState('');
  const [custodianName, setCustodianName] = useState(currentOfficerName);
  const [remarks, setRemarks] = useState('');

  // Transfer Modal
  const [transferTarget, setTransferTarget] = useState<GovernancePlanRecord | null>(null);
  const [transferToBranch, setTransferToBranch] = useState(DS_BRANCH_AND_SOCIAL_OPTIONS[1].divisionName);
  const [transferToOfficer, setTransferToOfficer] = useState('');
  const [transferNote, setTransferNote] = useState('');

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<GovernancePlanRecord | null>(null);

  const canManage =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    identity.isExecutiveOversight ||
    Boolean(identity.staffProfile?.canManageOfficeOps) ||
    identity.staffProfile?.role === 'section_head' ||
    identity.staffProfile?.role === 'branch_staff_officer';

  const inventoryRecords = useMemo(
    () => records.filter((r) => r.moduleId === 'inventory'),
    [records]
  );

  const stats = useMemo(() => {
    let inStore = 0;
    let inUse = 0;
    let damaged = 0;
    let pendingVerif = 0;
    let pendingTransfer = 0;
    let totalValue = 0;
    for (const r of inventoryRecords) {
      const st = getItemStatus(r);
      if (st === 'In Store') inStore++;
      else if (st === 'In Use') inUse++;
      else if (st === 'Damaged') damaged++;
      else if (st === 'Pending Verif.') pendingVerif++;
      else if (st === 'Pending Transfer') pendingTransfer++;
      const qty = Number(r.fields?.quantity || 1) || 1;
      const val = Number(r.fields?.unitValue || 0) || 0;
      totalValue += qty * val;
    }
    return {
      total: inventoryRecords.length,
      inStore,
      inUse,
      damaged,
      pendingVerif,
      pendingTransfer,
      totalValue,
    };
  }, [inventoryRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventoryRecords.filter((r) => {
      const st = getItemStatus(r);
      if (activeTab === 'transfers' && st !== 'Pending Transfer' && !r.fields?.transferToBranch) return false;
      if (activeTab === 'acceptances' && st !== 'Pending Verif.') return false;
      if (categoryFilter !== 'all' && (r.fields?.category || '') !== categoryFilter) return false;
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (branchFilter !== 'all' && (r.divisionName || '') !== branchFilter) return false;
      if (!q) return true;
      return (
        (r.titleOrItem || '').toLowerCase().includes(q) ||
        (r.fields?.serialNo || '').toLowerCase().includes(q) ||
        (r.fields?.assetCode || '').toLowerCase().includes(q) ||
        (r.fields?.category || '').toLowerCase().includes(q) ||
        (r.fields?.custodianName || '').toLowerCase().includes(q) ||
        (r.divisionName || '').toLowerCase().includes(q)
      );
    });
  }, [inventoryRecords, activeTab, searchQuery, categoryFilter, statusFilter, branchFilter]);

  const branchSummary = useMemo(() => {
    const map = new Map<string, { total: number; inStore: number; inUse: number; damaged: number; value: number }>();
    for (const r of inventoryRecords) {
      const key = r.divisionName || 'Unassigned';
      const entry = map.get(key) || { total: 0, inStore: 0, inUse: 0, damaged: 0, value: 0 };
      entry.total++;
      const st = getItemStatus(r);
      if (st === 'In Store') entry.inStore++;
      if (st === 'In Use') entry.inUse++;
      if (st === 'Damaged') entry.damaged++;
      entry.value += (Number(r.fields?.quantity || 1) || 1) * (Number(r.fields?.unitValue || 0) || 0);
      map.set(key, entry);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [inventoryRecords]);

  const resetForm = () => {
    setEditingRecord(null);
    setItemName('');
    setCategory(INVENTORY_CATEGORIES[0]);
    setItemType(INVENTORY_TYPES[0]);
    setSerialNo('');
    setAssetCode('');
    setItemStatus('In Store');
    setDivisionName(
      identity.staffProfile?.staffDivision || DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName
    );
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setQuantity('1');
    setUnitValue('');
    setBrandModel('');
    setLocationRoom('');
    setCustodianName(currentOfficerName);
    setRemarks('');
  };

  const openCreateModal = () => {
    resetForm();
    setShowItemModal(true);
  };

  const openEditModal = (rec: GovernancePlanRecord) => {
    setEditingRecord(rec);
    setItemName(rec.titleOrItem || '');
    setCategory(rec.fields?.category || INVENTORY_CATEGORIES[0]);
    setItemType(rec.fields?.itemType || INVENTORY_TYPES[0]);
    setSerialNo(rec.fields?.serialNo || '');
    setAssetCode(rec.fields?.assetCode || '');
    setItemStatus(getItemStatus(rec));
    setDivisionName(rec.divisionName || DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName);
    setReceivedDate(rec.fields?.receivedDate || new Date().toISOString().slice(0, 10));
    setQuantity(rec.fields?.quantity || '1');
    setUnitValue(rec.fields?.unitValue || '');
    setBrandModel(rec.fields?.brandModel || '');
    setLocationRoom(rec.fields?.locationRoom || '');
    setCustodianName(rec.fields?.custodianName || currentOfficerName);
    setRemarks(rec.fields?.remarks || '');
    setShowItemModal(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    setBusy(true);
    setToast(null);
    try {
      const govStatus: GovernancePlanStatus =
        itemStatus === 'Pending Verif.' ? 'draft' : itemStatus === 'Pending Transfer' ? 'submitted' : 'approved';
      const fields: Record<string, string> = {
        ...(editingRecord?.fields || {}),
        category,
        itemType,
        serialNo: serialNo.trim(),
        assetCode: assetCode.trim(),
        itemStatus,
        receivedDate,
        quantity: quantity.trim() || '1',
        unitValue: unitValue.trim(),
        brandModel: brandModel.trim(),
        locationRoom: locationRoom.trim(),
        custodianName: custodianName.trim(),
        remarks: remarks.trim(),
      };
      const planYear = (receivedDate || String(new Date().getFullYear())).slice(0, 4);

      if (editingRecord) {
        await updateGovernancePlan(
          editingRecord.id,
          {
            subCategory: itemStatus,
            planYear,
            divisionName,
            titleOrItem: itemName.trim(),
            fields,
            status: govStatus,
          },
          user
        );
        setToast({
          type: 'ok',
          text: t(lang, 'භාණ්ඩ තොරතුරු යාවත්කාලීන කරන ලදී.', 'Inventory item updated.', 'பொருள் புதுப்பிக்கப்பட்டது.'),
        });
      } else {
        await createGovernancePlan(
          {
            moduleId: 'inventory',
            subCategory: itemStatus,
            planYear,
            divisionName,
            titleOrItem: itemName.trim(),
            fields,
            status: govStatus,
          },
          user,
          currentOfficerName,
          currentRoleLabel
        );
        setToast({
          type: 'ok',
          text: t(lang, 'නව භාණ්ඩය ලියාපදිංචි කරන ලදී.', 'New inventory item registered.', 'புதிய பொருள் பதிவு செய்யப்பட்டது.'),
        });
      }
      setShowItemModal(false);
      resetForm();
      if (activeTab === 'add') setActiveTab('dashboard');
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save inventory item.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatus = async (rec: GovernancePlanRecord, nextStatus: InventoryItemStatus) => {
    setBusy(true);
    setToast(null);
    try {
      await updateGovernancePlan(
        rec.id,
        {
          subCategory: nextStatus,
          divisionName:
            nextStatus === 'In Store' && rec.fields?.transferToBranch
              ? rec.fields.transferToBranch
              : rec.divisionName,
          fields: {
            ...(rec.fields || {}),
            itemStatus: nextStatus,
            ...(nextStatus === 'In Store' && rec.fields?.transferToOfficer
              ? { custodianName: rec.fields.transferToOfficer }
              : {}),
            verifiedBy: currentOfficerName,
            verifiedDate: new Date().toISOString().slice(0, 10),
          },
          status: nextStatus === 'Pending Verif.' ? 'draft' : 'approved',
        },
        user
      );
      setToast({
        type: 'ok',
        text: `${rec.titleOrItem} → ${nextStatus}`,
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    setBusy(true);
    setToast(null);
    try {
      await updateGovernancePlan(
        transferTarget.id,
        {
          subCategory: 'Pending Transfer',
          fields: {
            ...(transferTarget.fields || {}),
            itemStatus: 'Pending Transfer',
            transferFromBranch: transferTarget.divisionName,
            transferToBranch,
            transferToOfficer: transferToOfficer.trim(),
            transferNote: transferNote.trim(),
            transferDate: new Date().toISOString().slice(0, 10),
          },
          status: 'submitted',
        },
        user
      );
      setTransferTarget(null);
      setTransferNote('');
      setTransferToOfficer('');
      setToast({
        type: 'ok',
        text: t(lang, 'මාරු කිරීමේ ඉල්ලීම සටහන් කරන ලදී.', 'Transfer request recorded.', 'இடமாற்றக் கோரிக்கை பதிவு செய்யப்பட்டது.'),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Transfer failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    exportRowsToExcelXlsx({
      filename: `Inventory_Register_${officeConfig.officeCode.replace(/\W+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: 'Inventory',
      headers: [
        'Item Name',
        'Asset Code',
        'Category',
        'Type',
        'Serial No',
        'Status',
        'Branch / Division',
        'Custodian',
        'Qty',
        'Unit Value (LKR)',
        'Received Date',
        'Location',
        'Remarks',
      ],
      rows: inventoryRecords.map((r) => [
        r.titleOrItem || '',
        r.fields?.assetCode || '',
        r.fields?.category || '',
        r.fields?.itemType || '',
        r.fields?.serialNo || '',
        getItemStatus(r),
        r.divisionName || '',
        r.fields?.custodianName || '',
        r.fields?.quantity || '1',
        r.fields?.unitValue || '0',
        r.fields?.receivedDate || '',
        r.fields?.locationRoom || '',
        r.fields?.remarks || '',
      ]),
    });
  };

  const handleExportWord = () => {
    exportRowsToWordDoc({
      filename: `Inventory_Register_${new Date().toISOString().slice(0, 10)}.doc`,
      officeTitle: lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn,
      sectionTitle: `Inventory & Fixed Assets Register (Code: ${officeConfig.officeCode})`,
      subtitle: `Exported on ${new Date().toLocaleDateString()} · Total Items: ${inventoryRecords.length}`,
      headers: ['Item', 'Category', 'Type', 'Serial', 'Status', 'Branch', 'Received'],
      rows: inventoryRecords.map((r) => [
        r.titleOrItem || '',
        r.fields?.category || '',
        r.fields?.itemType || '',
        r.fields?.serialNo || '-',
        getItemStatus(r),
        r.divisionName || '',
        r.fields?.receivedDate || '',
      ]),
    });
  };

  const topTabs: { key: InventoryTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'dashboard', label: t(lang, 'පුවරුව', 'Dashboard', 'முகப்பு'), icon: LayoutGrid },
    { key: 'add', label: t(lang, 'එක් කරන්න', 'Add Item', 'சேர்'), icon: PackagePlus },
    { key: 'catalog', label: t(lang, 'නාමාවලිය', 'Catalog', 'பட்டியல்'), icon: BookOpen },
    { key: 'transfers', label: t(lang, 'මාරු කිරීම්', 'Transfers', 'இடமாற்றம்'), icon: ArrowLeftRight },
    { key: 'acceptances', label: t(lang, 'භාරගැනීම්', 'Acceptances', 'ஏற்பு'), icon: CheckCircle2 },
    { key: 'reports', label: t(lang, 'වාර්තා', 'Reports', 'அறிக்கை'), icon: BarChart3 },
    { key: 'export', label: t(lang, 'බාගන්න', 'Export', 'ஏற்றுமதி'), icon: Download },
  ];

  const officerDivision = identity.staffProfile?.staffDivision || officeConfig.officeNameEn;

  return (
    <div className="space-y-5">
      {/* Top Horizontal Icon Tab Bar */}
      <nav className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm px-4 py-3 flex items-center gap-2 overflow-x-auto">
        {topTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                if (tab.key === 'add') {
                  resetForm();
                }
                setActiveTab(tab.key);
              }}
              className="flex flex-col items-center justify-center gap-1.5 min-w-[74px] px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer shrink-0 group"
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-blue-50 dark:group-hover:bg-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  active
                    ? 'text-blue-700 dark:text-blue-300'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-display font-extrabold text-slate-950 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-600 text-white inline-flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </span>
            <span>{t(lang, 'ඉන්වෙන්ටරි පාලන පුවරුව', 'Inventory Dashboard', 'இருப்புப் பட்டியல் முகப்பு')}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2.5 mt-1.5 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              {officeConfig.officeCode}
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="truncate max-w-[260px]">{officerDivision}</span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="inline-flex items-center gap-1 font-medium">
              <UserCircle2 className="w-3.5 h-3.5 text-slate-400" />
              {currentOfficerName}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-200 text-[11px] font-bold">
              {currentRoleLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="no-print inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'භාණ්ඩයක් ලියාපදිංචි කරන්න', 'Register Item', 'பொருளைப் பதிவு செய்')}</span>
        </button>
      </div>

      {toast && (
        <div
          className={`no-print rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 6 Flat Vibrant KPI Stat Tiles (matching reference screenshot) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <button
          type="button"
          onClick={() => { setStatusFilter('all'); setActiveTab('catalog'); }}
          className="rounded-2xl p-5 bg-indigo-500 hover:bg-indigo-600 text-white text-center shadow-sm transition-colors cursor-pointer"
        >
          <p className="text-xs font-semibold text-white/90">{t(lang, 'මුළු භාණ්ඩ', 'Total Items', 'மொத்தம்')}</p>
          <p className="text-3xl font-display font-extrabold font-mono-tabular mt-2">{stats.total}</p>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('In Store'); setActiveTab('catalog'); }}
          className="rounded-2xl p-5 bg-emerald-500 hover:bg-emerald-600 text-white text-center shadow-sm transition-colors cursor-pointer"
        >
          <p className="text-xs font-semibold text-white/90">{t(lang, 'ගබඩාවේ', 'In Store', 'கிடங்கில்')}</p>
          <p className="text-3xl font-display font-extrabold font-mono-tabular mt-2">{stats.inStore}</p>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('In Use'); setActiveTab('catalog'); }}
          className="rounded-2xl p-5 bg-cyan-500 hover:bg-cyan-600 text-white text-center shadow-sm transition-colors cursor-pointer"
        >
          <p className="text-xs font-semibold text-white/90">{t(lang, 'භාවිතයේ', 'In Use', 'பயன்பாட்டில்')}</p>
          <p className="text-3xl font-display font-extrabold font-mono-tabular mt-2">{stats.inUse}</p>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('Damaged'); setActiveTab('catalog'); }}
          className="rounded-2xl p-5 bg-rose-500 hover:bg-rose-600 text-white text-center shadow-sm transition-colors cursor-pointer"
        >
          <p className="text-xs font-semibold text-white/90">{t(lang, 'හානි වූ', 'Damaged', 'சேதமடைந்த')}</p>
          <p className="text-3xl font-display font-extrabold font-mono-tabular mt-2">{stats.damaged}</p>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('Pending Verif.'); setActiveTab('acceptances'); }}
          className="rounded-2xl p-5 bg-amber-500 hover:bg-amber-600 text-white text-center shadow-sm transition-colors cursor-pointer"
        >
          <p className="text-xs font-semibold text-white/90">{t(lang, 'තහවුරු නොකළ', 'Pending Verif.', 'நிலுவை சரி.')}</p>
          <p className="text-3xl font-display font-extrabold font-mono-tabular mt-2">{stats.pendingVerif}</p>
        </button>

        <button
          type="button"
          onClick={() => { setStatusFilter('Pending Transfer'); setActiveTab('transfers'); }}
          className="rounded-2xl p-5 bg-purple-500 hover:bg-purple-600 text-white text-center shadow-sm transition-colors cursor-pointer"
        >
          <p className="text-xs font-semibold text-white/90">{t(lang, 'මාරු කිරීමට', 'Pending Transfer', 'இடமாற்ற நிலுவை')}</p>
          <p className="text-3xl font-display font-extrabold font-mono-tabular mt-2">{stats.pendingTransfer}</p>
        </button>
      </div>

      {/* Add Item Inline View */}
      {activeTab === 'add' && (
        <form
          onSubmit={handleSaveItem}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm space-y-4"
        >
          <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-blue-600" />
            <span>{t(lang, 'නව ඉන්වෙන්ටරි භාණ්ඩයක් ලියාපදිංචි කරන්න', 'Register New Inventory Item', 'புதிய பொருளைப் பதிவு செய்')}</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Item Name *</label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. HP ProBook 450 G10 Laptop"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {INVENTORY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Type</label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {INVENTORY_TYPES.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Serial Number</label>
              <input
                type="text"
                value={serialNo}
                onChange={(e) => setSerialNo(e.target.value)}
                placeholder="S/N"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Inventory / Asset Code</label>
              <input
                type="text"
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                placeholder={`${officeConfig.officeCode}/INV/001`}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Status</label>
              <select
                value={itemStatus}
                onChange={(e) => setItemStatus(e.target.value as InventoryItemStatus)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {(['In Store', 'In Use', 'Damaged', 'Pending Verif.', 'Pending Transfer'] as InventoryItemStatus[]).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Branch / Division</label>
              <select
                value={divisionName}
                onChange={(e) => setDivisionName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                  <option key={b.key} value={b.divisionName}>{b.divisionName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Received Date</label>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Qty</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Value (LKR)</label>
                <input
                  type="number"
                  min={0}
                  value={unitValue}
                  onChange={(e) => setUnitValue(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Custodian / Officer</label>
              <input
                type="text"
                value={custodianName}
                onChange={(e) => setCustodianName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Remarks / Location</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Room / condition / GRN number"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {busy ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'ලියාපදිංචි කරන්න', 'Save Item', 'சேமி')}
            </button>
          </div>
        </form>
      )}

      {/* Reports View */}
      {activeTab === 'reports' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {t(lang, 'අංශ අනුව ඉන්වෙන්ටරි සාරාංශය', 'Division-Wise Inventory Summary', 'பிரிவு வாரியான இருப்புச் சுருக்கம்')}
              </h3>
              <p className="text-xs text-slate-500 font-mono-tabular">
                Total Estimated Valuation: Rs. {stats.totalValue.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  <th className="py-3 px-4 font-bold">Branch / Division</th>
                  <th className="py-3 px-4 font-bold text-right">Total</th>
                  <th className="py-3 px-4 font-bold text-right">In Store</th>
                  <th className="py-3 px-4 font-bold text-right">In Use</th>
                  <th className="py-3 px-4 font-bold text-right">Damaged</th>
                  <th className="py-3 px-4 font-bold text-right">Est. Value (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {branchSummary.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No inventory records yet.
                    </td>
                  </tr>
                ) : (
                  branchSummary.map(([div, s]) => (
                    <tr key={div} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100">{div}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{s.total}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-emerald-700 dark:text-emerald-300">{s.inStore}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-sky-700 dark:text-sky-300">{s.inUse}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-rose-700 dark:text-rose-300">{s.damaged}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular">{s.value.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Export View */}
      {activeTab === 'export' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-sm">
            <FileSpreadsheet className="w-7 h-7 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">Export to Excel (.xlsx)</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Download all {inventoryRecords.length} registered inventory items with serials, asset codes, and values.
            </p>
            <button
              type="button"
              onClick={handleExportExcel}
              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Download Excel
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-sm">
            <FileText className="w-7 h-7 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">Export to Word (.doc)</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Generate an official formatted Secretariat inventory register document ready for signatures.
            </p>
            <button
              type="button"
              onClick={handleExportWord}
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              Download Word
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-sm">
            <Printer className="w-7 h-7 text-slate-700 dark:text-slate-200" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">Print / Save PDF</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Print the complete dashboard and asset register cleanly using the browser PDF printer.
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              Print / PDF
            </button>
          </div>
        </div>
      )}

      {/* Main Items Table (Dashboard / Catalog / Transfers / Acceptances) */}
      {(activeTab === 'dashboard' ||
        activeTab === 'catalog' ||
        activeTab === 'transfers' ||
        activeTab === 'acceptances') && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <span>
                {activeTab === 'dashboard'
                  ? t(lang, 'මෑතකදී එක් කළ භාණ්ඩ', 'Recently Added Items', 'சமீபத்தில் சேர்த்தவை')
                  : activeTab === 'catalog'
                  ? t(lang, 'සම්පූර්ණ භාණ්ඩ නාමාවලිය', 'Complete Asset Catalog', 'முழு சொத்துப் பட்டியல்')
                  : activeTab === 'transfers'
                  ? t(lang, 'භාණ්ඩ මාරු කිරීම්', 'Pending & Recorded Transfers', 'இடமாற்றங்கள்')
                  : t(lang, 'භාරගැනීමට / තහවුරු කිරීමට', 'Pending Acceptances & Verifications', 'நிலுவை ஏற்புகள்')}
              </span>
            </h3>
            {activeTab === 'dashboard' && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setActiveTab('catalog');
                }}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                {t(lang, 'සියල්ල බලන්න', 'View All', 'அனைத்தையும் பார்')}
              </button>
            )}
          </div>

          {activeTab !== 'dashboard' && (
            <div className="no-print px-5 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item, serial, code, custodian..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="all">All Categories</option>
                {INVENTORY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="all">All Status</option>
                {(['In Store', 'In Use', 'Damaged', 'Pending Verif.', 'Pending Transfer'] as InventoryItemStatus[]).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[180px]"
              >
                <option value="all">All Branches</option>
                {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                  <option key={b.key} value={b.divisionName}>{b.divisionName}</option>
                ))}
              </select>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-800 dark:text-slate-200">
                  <th className="py-3 px-4 font-bold">Item</th>
                  <th className="py-3 px-4 font-bold">Category</th>
                  <th className="py-3 px-4 font-bold">Type</th>
                  <th className="py-3 px-4 font-bold">Serial</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Received</th>
                  <th className="py-3 px-4 font-bold text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center">
                      <Package className="w-10 h-10 mx-auto text-slate-400 mb-2" />
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {t(lang, 'තවම භාණ්ඩ ලියාපදිංචි කර නොමැත.', 'No items registered yet.', 'பொருட்கள் எதுவும் பதிவு செய்யப்படவில்லை.')}
                      </p>
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-1.5 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                      >
                        {t(lang, 'පළමු භාණ්ඩය ලියාපදිංචි කරන්න', 'Register your first item', 'முதல் பொருளைப் பதிவு செய்')}
                      </button>
                    </td>
                  </tr>
                ) : (
                  (activeTab === 'dashboard' ? filteredRecords.slice(0, 12) : filteredRecords).map((rec) => {
                    const st = getItemStatus(rec);
                    const canRowEdit = canManage || rec.submittedByUid === user.uid;
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-950 dark:text-white">{rec.titleOrItem}</div>
                          <div className="text-[11px] text-slate-500">
                            {rec.fields?.assetCode ? `${rec.fields.assetCode} · ` : ''}
                            {rec.divisionName}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{rec.fields?.category || '-'}</td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{rec.fields?.itemType || '-'}</td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-700 dark:text-slate-300">{rec.fields?.serialNo || '-'}</td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-bold ${STATUS_STYLE[st]}`}>
                            {st}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-600 dark:text-slate-300">
                          {rec.fields?.receivedDate || rec.planYear}
                        </td>
                        <td className="py-3 px-4 text-right no-print">
                          <div className="inline-flex items-center gap-1">
                            {(st === 'Pending Verif.' || st === 'Pending Transfer') && canManage && (
                              <button
                                type="button"
                                title="Verify / Accept to In Store"
                                onClick={() => handleQuickStatus(rec, 'In Store')}
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            {canRowEdit && (
                              <>
                                <button
                                  type="button"
                                  title="Request Transfer"
                                  onClick={() => {
                                    setTransferTarget(rec);
                                    setTransferToBranch(DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName);
                                  }}
                                  className="p-1.5 rounded-lg text-purple-700 hover:bg-purple-50 dark:hover:bg-purple-950/60 cursor-pointer"
                                >
                                  <ArrowLeftRight className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Edit"
                                  onClick={() => openEditModal(rec)}
                                  className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete"
                                  onClick={() => setDeleteTarget(rec)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Register / Edit Item Modal */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveItem}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {editingRecord
                  ? t(lang, 'භාණ්ඩ තොරතුරු සංස්කරණය', 'Edit Inventory Item', 'பொருளைத் திருத்து')
                  : t(lang, 'නව භාණ්ඩයක් ලියාපදිංචි කරන්න', 'Register New Item', 'புதிய பொருளைப் பதிவு செய்')}
              </h3>
              <button type="button" onClick={() => setShowItemModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Item Name *</label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {INVENTORY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Type</label>
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {INVENTORY_TYPES.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Serial Number</label>
                <input
                  type="text"
                  value={serialNo}
                  onChange={(e) => setSerialNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Asset / Ledger Code</label>
                <input
                  type="text"
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder={`${officeConfig.officeCode}/INV/001`}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select
                  value={itemStatus}
                  onChange={(e) => setItemStatus(e.target.value as InventoryItemStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {(['In Store', 'In Use', 'Damaged', 'Pending Verif.', 'Pending Transfer'] as InventoryItemStatus[]).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Received Date</label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Branch / Division</label>
                <select
                  value={divisionName}
                  onChange={(e) => setDivisionName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.divisionName}>{b.divisionName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Custodian / Officer</label>
                <input
                  type="text"
                  list="inv-staff-list"
                  value={custodianName}
                  onChange={(e) => setCustodianName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <datalist id="inv-staff-list">
                  {staffMembers.filter((m) => m.status === 'active').map((m) => (
                    <option key={m.uid} value={m.displayName} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Unit Value (LKR)</label>
                <input
                  type="number"
                  min={0}
                  value={unitValue}
                  onChange={(e) => setUnitValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Remarks / Location / Brand</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Saving...' : editingRecord ? 'Update Item' : 'Register Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transfer Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <form
            onSubmit={handleRequestTransfer}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">Transfer Item</h3>
              <button type="button" onClick={() => setTransferTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              <strong>{transferTarget.titleOrItem}</strong> ({transferTarget.divisionName})
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Destination Branch / Division</label>
              <select
                value={transferToBranch}
                onChange={(e) => setTransferToBranch(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                  <option key={b.key} value={b.divisionName}>{b.divisionName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Receiving Officer Name</label>
              <input
                type="text"
                value={transferToOfficer}
                onChange={(e) => setTransferToOfficer(e.target.value)}
                placeholder="Officer receiving the item"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Transfer Reason / Note</label>
              <textarea
                rows={2}
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
              >
                Submit Transfer
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        lang={lang}
        title={t(lang, 'භාණ්ඩය ඉවත් කරන්නද?', 'Delete Inventory Item?', 'பொருளை நீக்கவா?')}
        description={`${deleteTarget?.titleOrItem || ''} (${deleteTarget?.fields?.serialNo || ''})`}
        confirmLabel={t(lang, 'ඉවත් කරන්න', 'Delete', 'நீக்கு')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
        variant="danger"
        loading={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          try {
            await deleteGovernancePlan(deleteTarget.id);
            setDeleteTarget(null);
            await onRefresh();
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
};
