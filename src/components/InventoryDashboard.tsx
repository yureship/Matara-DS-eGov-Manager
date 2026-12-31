import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Boxes,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  History,
  Landmark,
  LayoutGrid,
  Loader2,
  MapPin,
  Package,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  UserCircle2,
  Wrench,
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
import {
  canOfficerEnterMaintenanceEstCost,
  canSyncLinkedInventoryItem,
  getBranchLabel,
  getInventoryCategoryLabel,
  getInventoryStatusLabel,
  getInventoryTypeLabel,
  getMaintenanceCategorySpec,
  getMaintenancePriorityLabel,
  getMaintenanceStatusLabel,
  INVENTORY_CATEGORIES,
  INVENTORY_STATUS_CATALOG,
  INVENTORY_TYPE_CATALOG,
  isOfficerAssignableMaintenanceCategory,
  MAINTENANCE_PRIORITY_CATALOG,
  MaintenancePriorityValue,
  pickOptionLabel,
} from '../utils/officeOpsCatalog';
import {
  exportRowsToExcelXlsx,
  exportRowsToWordDoc,
  parseUploadedExcelFile,
} from '../utils/exportAndExcelUtils';
import { extractPdfTextLines } from '../utils/pdfAutofill';
import { buildRowsWordDocBlob } from '../services/userDriveService';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { SaveToMyDriveButton } from './SaveToMyDriveButton';
import { StoresWorkspace } from './StoresWorkspace';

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
  onOpenMaintenance?: () => void;
}

const INVENTORY_TYPES = INVENTORY_TYPE_CATALOG.map((item) => item.value);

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
  onOpenMaintenance,
}) => {
  const [workspaceMode, setWorkspaceMode] = useState<'stores' | 'inventory'>('stores');
  const [activeTab, setActiveTab] = useState<InventoryTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Inventory Register PDF / Excel Bulk Upload State
  const invFileInputRef = useRef<HTMLInputElement | null>(null);
  const [invImportBusy, setInvImportBusy] = useState(false);
  const [invImportFileName, setInvImportFileName] = useState('');
  const [invImportPreview, setInvImportPreview] = useState<
    Array<{
      itemName: string;
      assetCode: string;
      category: string;
      itemType: string;
      serialNo: string;
      itemStatus: InventoryItemStatus;
      divisionName: string;
      custodianName: string;
      quantity: string;
      unitValue: string;
      locationRoom: string;
      remarks: string;
    }>
  >([]);
  const [showInvImportModal, setShowInvImportModal] = useState(false);

  // Modal state for Create / Edit
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GovernancePlanRecord | null>(null);

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState(INVENTORY_CATEGORIES[0]);
  const [itemType, setItemType] = useState<string>(INVENTORY_TYPES[0]);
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

  // Route to Maintenance Modal
  const [maintTarget, setMaintTarget] = useState<GovernancePlanRecord | null>(null);
  const [maintCategory, setMaintCategory] = useState(INVENTORY_CATEGORIES[0]);
  const [maintBranch, setMaintBranch] = useState(DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName);
  const [maintPriority, setMaintPriority] = useState<MaintenancePriorityValue>('Normal');
  const [maintFaultSubType, setMaintFaultSubType] = useState('');
  const [maintLocationRoom, setMaintLocationRoom] = useState('');
  const [maintBrandModel, setMaintBrandModel] = useState('');
  const [maintVehicleRegNo, setMaintVehicleRegNo] = useState('');
  const [maintVehicleMileage, setMaintVehicleMileage] = useState('');
  const [maintIssue, setMaintIssue] = useState('');
  const [maintEstCost, setMaintEstCost] = useState('');
  const [maintAssignedUid, setMaintAssignedUid] = useState('');
  const [maintSyncDamaged, setMaintSyncDamaged] = useState(true);

  // Asset Maintenance History Modal
  const [historyTarget, setHistoryTarget] = useState<GovernancePlanRecord | null>(null);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<GovernancePlanRecord | null>(null);

  const canManage =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    identity.isExecutiveOversight ||
    Boolean(identity.staffProfile?.canManageOfficeOps) ||
    identity.staffProfile?.role === 'section_head' ||
    identity.staffProfile?.role === 'branch_staff_officer';

  const canEnterEstCost = canOfficerEnterMaintenanceEstCost({
    staff: identity.staffProfile,
    effectiveRole: identity.effectiveRole,
    isExecutiveOversight: identity.isExecutiveOversight,
    isSuperAdmin: identity.isSuperAdmin,
    isSystemAdmin: identity.isSystemAdmin,
  });

  const inventoryRecords = useMemo(
    () => records.filter((r) => r.moduleId === 'inventory'),
    [records]
  );

  const maintenanceByItemId = useMemo(() => {
    const map = new Map<string, GovernancePlanRecord[]>();
    const maints = records
      .filter((r) => r.moduleId === 'maintenance')
      .sort((a, b) => (b.fields?.reportedDate || '').localeCompare(a.fields?.reportedDate || ''));
    for (const m of maints) {
      const invId = (m.linkedSourceId || m.fields?.sourceInventoryId || '').trim();
      if (!invId) continue;
      const list = map.get(invId) || [];
      list.push(m);
      map.set(invId, list);
    }
    return map;
  }, [records]);

  const maintCategorySpec = useMemo(
    () => getMaintenanceCategorySpec(maintCategory),
    [maintCategory]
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

  const openSendToMaintenance = (rec: GovernancePlanRecord) => {
    const cat = rec.fields?.category || INVENTORY_CATEGORIES[0];
    setMaintTarget(rec);
    setMaintCategory(cat);
    setMaintBranch(rec.divisionName || DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName);
    setMaintPriority('Normal');
    setMaintFaultSubType('');
    setMaintLocationRoom(rec.fields?.locationRoom || '');
    setMaintBrandModel(rec.fields?.brandModel || '');
    setMaintVehicleRegNo(
      cat === 'Vehicles & Fleet' ? rec.fields?.vehicleRegNo || rec.fields?.serialNo || '' : ''
    );
    setMaintVehicleMileage('');
    setMaintIssue('');
    setMaintEstCost('');
    setMaintAssignedUid('');
    setMaintSyncDamaged(true);
  };

  const handleSendToMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTarget || !maintIssue.trim()) return;
    setBusy(true);
    setToast(null);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const pickedOfficer = staffMembers.find((m) => m.uid === maintAssignedUid);
      const allowOfficerPick =
        isOfficerAssignableMaintenanceCategory(maintCategory) ||
        Boolean(pickedOfficer && (pickedOfficer.maintenanceCategories || []).includes(maintCategory));

      const fields: Record<string, string> = {
        category: maintCategory,
        maintenanceStatus: 'Pending',
        priority: maintPriority,
        issueDescription: maintIssue.trim(),
        reportedDate: todayIso,
        reportedByName: currentOfficerName,
        sourceInventoryId: maintTarget.id,
      };
      if (maintTarget.fields?.assetCode) fields.assetCode = maintTarget.fields.assetCode;
      if (maintTarget.fields?.serialNo && maintCategorySpec.showSerialNo) {
        fields.serialNo = maintTarget.fields.serialNo;
      }
      if (maintFaultSubType.trim()) fields.faultSubType = maintFaultSubType.trim();
      if (maintLocationRoom.trim() && maintCategorySpec.showLocationRoom) {
        fields.locationRoom = maintLocationRoom.trim();
      }
      if (maintBrandModel.trim() && maintCategorySpec.showBrandModel) {
        fields.brandModel = maintBrandModel.trim();
      }
      if (maintVehicleRegNo.trim() && maintCategorySpec.showVehicleFields) {
        fields.vehicleRegNo = maintVehicleRegNo.trim();
      }
      if (maintVehicleMileage.trim() && maintCategorySpec.showVehicleFields) {
        fields.vehicleMileage = maintVehicleMileage.trim();
      }
      if (canEnterEstCost && maintEstCost.trim()) {
        fields.estimatedCost = maintEstCost.trim();
      }
      if (allowOfficerPick && pickedOfficer) {
        fields.assignedOfficerUid = pickedOfficer.uid;
        fields.assignedOfficerName = pickedOfficer.displayName;
      }

      const createdMaintId = await createGovernancePlan(
        {
          moduleId: 'maintenance',
          subCategory: maintCategory,
          planYear: todayIso.slice(0, 4),
          linkedSourceId: maintTarget.id,
          linkedSourceTitle: maintTarget.titleOrItem,
          divisionName: maintBranch,
          titleOrItem: maintTarget.titleOrItem,
          fields,
          status: 'submitted',
        },
        user,
        currentOfficerName,
        currentRoleLabel
      );

      if (
        maintSyncDamaged &&
        canSyncLinkedInventoryItem({
          staff: identity.staffProfile,
          effectiveRole: identity.effectiveRole,
          isExecutiveOversight: identity.isExecutiveOversight,
          isSuperAdmin: identity.isSuperAdmin,
          isSystemAdmin: identity.isSystemAdmin,
          submittedByUid: maintTarget.submittedByUid,
          currentUid: user.uid,
        })
      ) {
        try {
          await updateGovernancePlan(
            maintTarget.id,
            {
              subCategory: 'Damaged',
              fields: {
                ...(maintTarget.fields || {}),
                itemStatus: 'Damaged',
                lastMaintenanceNote: `Maintenance #${createdMaintId.slice(0, 8)} (${todayIso})`,
              },
              status: 'approved',
            },
            user
          );
        } catch {
          // Non-fatal
        }
      }

      setMaintTarget(null);
      setMaintIssue('');
      setMaintEstCost('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          'භාණ්ඩය නඩත්තු කටයුතු අංශය වෙත සාර්ථකව යොමු කරන ලදී.',
          'Item routed to Maintenance queue.',
          'பொருள் பராமரிப்புப் பிரிவுக்கு அனுப்பப்பட்டது.'
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to route to maintenance.',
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

  const normalizeImportStatus = (raw: string): InventoryItemStatus => {
    const s = raw.trim().toLowerCase();
    if (s.includes('store') || s.includes('ගබඩා')) return 'In Store';
    if (s.includes('damag') || s.includes('හානි')) return 'Damaged';
    if (s.includes('verif') || s.includes('තහවුරු')) return 'Pending Verif.';
    if (s.includes('transfer') || s.includes('මාරු')) return 'Pending Transfer';
    return 'In Use';
  };

  const handleInventoryFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setInvImportBusy(true);
    setInvImportFileName(file.name);
    const defaultDivision =
      identity.staffProfile?.staffDivision || DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName;

    try {
      const lower = file.name.toLowerCase();
      const parsed: Array<{
        itemName: string;
        assetCode: string;
        category: string;
        itemType: string;
        serialNo: string;
        itemStatus: InventoryItemStatus;
        divisionName: string;
        custodianName: string;
        quantity: string;
        unitValue: string;
        locationRoom: string;
        remarks: string;
      }> = [];

      if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
        const result = await parseUploadedExcelFile(file);
        const pick = (row: Record<string, string>, patterns: string[]): string => {
          for (const key of Object.keys(row)) {
            const lk = key.toLowerCase();
            if (patterns.some((p) => lk.includes(p))) {
              const v = String(row[key] ?? '').trim();
              if (v) return v;
            }
          }
          return '';
        };
        for (const row of result.rows) {
          const name = pick(row, ['item name', 'item', 'name', 'description', 'asset', 'භාණ්ඩ', 'නම']);
          if (!name) continue;
          const rawCat = pick(row, ['category', 'group', 'ප්‍රවර්ග']);
          const matchedCat =
            INVENTORY_CATEGORIES.find((c) => rawCat && c.toLowerCase().includes(rawCat.toLowerCase())) ||
            INVENTORY_CATEGORIES[0];
          const rawType = pick(row, ['type', 'වර්ගය']);
          const matchedType =
            INVENTORY_TYPES.find((tp) => rawType && tp.toLowerCase().includes(rawType.toLowerCase())) ||
            INVENTORY_TYPES[0];
          parsed.push({
            itemName: name,
            assetCode: pick(row, ['asset code', 'code', 'ledger', 'කේත']),
            category: matchedCat,
            itemType: matchedType,
            serialNo: pick(row, ['serial', 's/n', 'අනුක්‍රමික']),
            itemStatus: normalizeImportStatus(pick(row, ['status', 'condition', 'තත්ත්ව'])),
            divisionName: pick(row, ['branch', 'division', 'section', 'අංශ']) || defaultDivision,
            custodianName: pick(row, ['custodian', 'officer', 'භාරකරු']) || currentOfficerName,
            quantity: pick(row, ['qty', 'quantity', 'count', 'ප්‍රමාණ']) || '1',
            unitValue: (pick(row, ['value', 'price', 'cost', 'වටිනාකම']).replace(/[^0-9.]/g, '')) || '0',
            locationRoom: pick(row, ['location', 'room', 'ස්ථානය']),
            remarks: pick(row, ['remark', 'note', 'grn', 'සටහන්']),
          });
        }
      } else if (lower.endsWith('.pdf')) {
        const { lines } = await extractPdfTextLines(file, 15);
        for (const line of lines) {
          const cleaned = line.trim();
          if (cleaned.length < 4) continue;
          if (/^(no\.?|s\/n|item\s+name|asset\s+code|page\s+\d+|total|inventory\s+register)/i.test(cleaned)) {
            continue;
          }
          const parts = cleaned.split(/\s{2,}|\t|\|/).map((p) => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            const codeCandidate = parts[0].length <= 28 && /[0-9]/.test(parts[0]) ? parts[0] : '';
            const nameCandidate = codeCandidate ? parts[1] : parts[0];
            if (!nameCandidate || nameCandidate.length < 2) continue;
            parsed.push({
              itemName: nameCandidate,
              assetCode: codeCandidate,
              category: INVENTORY_CATEGORIES[0],
              itemType: INVENTORY_TYPES[0],
              serialNo: parts.length >= 3 ? parts[2].slice(0, 40) : '',
              itemStatus: 'In Store',
              divisionName: defaultDivision,
              custodianName: currentOfficerName,
              quantity: '1',
              unitValue: '0',
              locationRoom: '',
              remarks: `Imported from PDF: ${file.name}`,
            });
          } else {
            const m = cleaned.match(/^([A-Z0-9/-]{3,24})\s+(.{3,120})$/);
            if (m) {
              parsed.push({
                itemName: m[2].trim(),
                assetCode: m[1].trim(),
                category: INVENTORY_CATEGORIES[0],
                itemType: INVENTORY_TYPES[0],
                serialNo: '',
                itemStatus: 'In Store',
                divisionName: defaultDivision,
                custodianName: currentOfficerName,
                quantity: '1',
                unitValue: '0',
                locationRoom: '',
                remarks: `Imported from PDF: ${file.name}`,
              });
            }
          }
        }
      } else {
        setToast({
          type: 'err',
          text: t(lang, 'කරුණාකර PDF, XLSX, XLS හෝ CSV ගොනුවක් තෝරන්න.', 'Please upload a PDF, XLSX, XLS, or CSV file.', 'PDF, XLSX, XLS அல்லது CSV கோப்பைத் தேர்ந்தெடுக்கவும்.'),
        });
        return;
      }

      if (parsed.length === 0) {
        setToast({
          type: 'err',
          text: t(lang, 'ගොනුවෙන් භාණ්ඩ දත්ත හඳුනාගත නොහැකි විය.', 'No inventory items could be parsed from the file.', 'கோப்பிலிருந்து பொருட்கள் எதுவும் வாசிக்கப்படவில்லை.'),
        });
        return;
      }

      setInvImportPreview(parsed.slice(0, 120));
      setShowInvImportModal(true);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse file.',
      });
    } finally {
      setInvImportBusy(false);
    }
  };

  const handleConfirmInventoryImport = async () => {
    if (invImportPreview.length === 0) return;
    setInvImportBusy(true);
    const today = new Date().toISOString().slice(0, 10);
    let createdCount = 0;
    try {
      for (const row of invImportPreview) {
        await createGovernancePlan(
          {
            moduleId: 'inventory',
            subCategory: row.itemStatus,
            planYear: today.slice(0, 4),
            divisionName: row.divisionName,
            titleOrItem: row.itemName,
            status: 'submitted',
            fields: {
              assetCode: row.assetCode,
              category: row.category,
              itemType: row.itemType,
              serialNo: row.serialNo,
              itemStatus: row.itemStatus,
              receivedDate: today,
              quantity: row.quantity || '1',
              unitValue: row.unitValue || '0',
              locationRoom: row.locationRoom,
              custodianName: row.custodianName || currentOfficerName,
              remarks: row.remarks,
            },
          },
          user,
          currentOfficerName,
          currentRoleLabel
        );
        createdCount += 1;
      }
      setShowInvImportModal(false);
      setInvImportPreview([]);
      setToast({
        type: 'ok',
        text: t(
          lang,
          `ඉන්වෙන්ටරි භාණ්ඩ ${createdCount} ක් සාර්ථකව ආයාත කරන ලදී.`,
          `Successfully imported ${createdCount} inventory items.`,
          `${createdCount} சரக்குப் பொருட்கள் வெற்றிகரமாக இறக்குமதி செய்யப்பட்டன.`
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : `Import stopped after ${createdCount} items.`,
      });
    } finally {
      setInvImportBusy(false);
    }
  };

  const officerDivision = identity.staffProfile?.staffDivision || officeConfig.officeNameEn;

  return (
    <div className="space-y-5">
      {/* Top Mode Switcher: Stores & Vote Control vs Assets & Inventory Register */}
      <div className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-2.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWorkspaceMode('stores')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              workspaceMode === 'stores'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>
              {t(
                lang,
                'ගබඩා සහ වැය ශීර්ෂ පාලනය (Stores)',
                'Stores & Vote Control',
                'களஞ்சியம் & வாக்குக் கட்டுப்பாடு'
              )}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('inventory')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              workspaceMode === 'inventory'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20'
                : 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800'
            }`}
          >
            <Landmark className="w-4 h-4" />
            <span>
              {t(
                lang,
                'වත්කම් සහ ඉන්වෙන්ටරි ලේඛනය (Inventory)',
                'Assets & Inventory Register',
                'சொத்து & சரக்குப் பதிவேடு'
              )}
            </span>
          </button>
        </div>
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-2">
          {t(lang, 'ගබඩා සහ ඉන්වෙන්ටරි (Stores & Inventory)', 'Stores & Inventory', 'களஞ்சியம் & சரக்குப் பதிவேடு')}
        </span>
      </div>

      {workspaceMode === 'stores' ? (
        <StoresWorkspace
          identity={identity}
          user={user}
          staffMembers={staffMembers}
          currentOfficerName={currentOfficerName}
          currentRoleLabel={currentRoleLabel}
          officeConfig={officeConfig}
          lang={lang}
        />
      ) : (
        <>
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
            <span>{t(lang, 'ගබඩා සහ ඉන්වෙන්ටරි පාලන පුවරුව (Stores & Inventory)', 'Stores & Inventory Dashboard', 'களஞ்சியம் & சரக்குப் பட்டியல் முகப்பு')}</span>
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

        <div className="no-print flex flex-wrap items-center gap-2">
          <input
            ref={invFileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf"
            onChange={handleInventoryFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={invImportBusy}
            onClick={() => invFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
          >
            {invImportBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{t(lang, 'PDF / Excel උඩුගත කරන්න', 'Upload PDF / Excel', 'PDF / Excel பதிவேற்று')}</span>
          </button>
          <SaveToMyDriveButton
            logicalKey={`inventory_register_${officeConfig.officeCode || 'MATARA_KS'}`}
            title={`Inventory Register — ${officeConfig.officeNameEn}`}
            category="reports"
            lang={lang}
            compact
            getFile={() => ({
              blob: buildRowsWordDocBlob(
                `Assets & Inventory Register (${officeConfig.officeCode})`,
                `${lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn} · Saved on ${new Date().toLocaleDateString()} · Total Items: ${inventoryRecords.length}`,
                ['Item', 'Asset Code', 'Category', 'Type', 'Serial', 'Status', 'Branch', 'Custodian', 'Qty', 'Value'],
                inventoryRecords.map((r) => [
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
                ])
              ),
              fileName: `Inventory_Register_${officeConfig.officeCode.replace(/\W+/g, '_')}.doc`,
              mimeType: 'application/msword',
            })}
          />
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'භාණ්ඩයක් ලියාපදිංචි කරන්න', 'Register Item', 'பொருளைப் பதிவு செய்')}</span>
          </button>
        </div>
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

      {/* Add Item Inline View (3 Languages) */}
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
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'භාණ්ඩයේ / ගොඩනැගිල්ලේ නම *', 'Item Name *', 'பொருளின் பெயர் *')}
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={t(lang, 'උදා: ප්‍රධාන කාර්යාල ගොඩනැගිල්ල / ලැප්ටොප්', 'e.g. HP ProBook 450 G10 Laptop / Main Building', 'எ.கா: மடிக்கணினி / கட்டிடம்')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'ප්‍රවර්ගය (Category)', 'Category', 'வகைப்பாடு')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{getInventoryCategoryLabel(c, lang)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'වත්කම් වර්ගය (Type)', 'Type', 'வகை')}
              </label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {INVENTORY_TYPE_CATALOG.map((tp) => (
                  <option key={tp.value} value={tp.value}>{tp[lang] || tp.en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'අනුක්‍රමික අංකය (Serial No.)', 'Serial Number', 'தொடர் எண்')}
              </label>
              <input
                type="text"
                value={serialNo}
                onChange={(e) => setSerialNo(e.target.value)}
                placeholder="S/N"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'ඉන්වෙන්ටරි / ලෙජර් කේතය', 'Inventory / Asset Code', 'இருப்பு / சொத்துக் குறியீடு')}
              </label>
              <input
                type="text"
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                placeholder={`${officeConfig.officeCode}/INV/001`}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'තත්ත්වය (Status)', 'Status', 'நிலை')}
              </label>
              <select
                value={itemStatus}
                onChange={(e) => setItemStatus(e.target.value as InventoryItemStatus)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {INVENTORY_STATUS_CATALOG.map((s) => (
                  <option key={s.value} value={s.value}>{s[lang] || s.en}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'අංශය / කොට්ඨාසය', 'Branch / Division', 'பிரிவு')}
              </label>
              <select
                value={divisionName}
                onChange={(e) => setDivisionName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                  <option key={b.key} value={b.divisionName}>{getBranchLabel(b.divisionName, lang)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'ලැබුණු දිනය', 'Received Date', 'பெற்ற தேதி')}
              </label>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {t(lang, 'ප්‍රමාණය', 'Qty', 'அளவு')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {t(lang, 'වටිනාකම (රු.)', 'Value (LKR)', 'மதிப்பு (LKR)')}
                </label>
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
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'භාරකරු / නිලධාරී', 'Custodian / Officer', 'பொறுப்பாளர் / அதிகாரி')}
              </label>
              <input
                type="text"
                value={custodianName}
                onChange={(e) => setCustodianName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'වෙළඳ නාමය / මාදිලිය', 'Brand / Model', 'பிராண்ட் / மாதிரி')}
              </label>
              <input
                type="text"
                value={brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
                placeholder={t(lang, 'උදා: HP ProBook 450 / Toyota Hilux', 'e.g. HP ProBook 450 / Canon', 'எ.கா: HP / Canon')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'ස්ථානය / කාමරය', 'Location / Room', 'இடம் / அறை')}
              </label>
              <input
                type="text"
                value={locationRoom}
                onChange={(e) => setLocationRoom(e.target.value)}
                placeholder={t(lang, 'උදා: ප්‍රධාන ශාලාව / 2 වන මහල', 'e.g. Main Hall / Room 02', 'எ.கா: பிரதான மண்டபம்')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'වෙනත් සටහන් / GRN අංකය', 'Remarks / GRN No.', 'குறிப்புகள் / GRN எண்')}
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={t(lang, 'තත්ත්වය / GRN අංකය / අමතර විස්තර', 'Condition / GRN number / notes', 'நிலை / GRN எண்')}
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
      {activeTab === 'reports' && (() => {
        const itItems = inventoryRecords.filter((r) => {
          const cat = String(r.fields?.category || r.fields?.itemCategory || r.fields?.itemName || '').toLowerCase();
          return cat.includes('it') || cat.includes('computer') || cat.includes('hardware') || cat.includes('laptop') || cat.includes('printer') || cat.includes('පරිගණක');
        });
        const itValue = itItems.reduce((sum, r) => sum + (Number(r.fields?.estimatedValue) || 0), 0);
        return (
        <div className="space-y-4">
          {/* Annual Board of Survey Summary Banner */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-800/70 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-indigo-950 dark:text-indigo-200">
                  {t(
                    lang,
                    'වාර්ෂික භාණ්ඩ සමීක්ෂණ වාර්තාව (Annual Board of Survey)',
                    'Annual Board of Survey — Asset Verification Summary',
                    'வருடாந்த பொருள் கணக்கெடுப்பு அறிக்கை (Board of Survey)'
                  )}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {t(
                    lang,
                    'IT දෘඩාංග, කාර්යාල උපකරණ සහ සියලුම වත්කම්වල තත්ත්වය, බෙදාහැරීම සහ වාර්ෂික සමීක්ෂණ සාරාංශය.',
                    'Centralized audit snapshot for IT Hardware, office equipment condition, branch distribution, and annual Board of Survey sign-off.',
                    'IT வன்பொருள், அலுவலக உபகரணங்களின் நிலை மற்றும் வருடாந்த கணக்கெடுப்புச் சுருக்கம்.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t(lang, 'සමීක්ෂණ වාර්තාව මුද්‍රණය', 'Print Board of Survey', 'கணக்கெடுப்பை அச்சிடு')}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 border border-slate-200/70 dark:border-slate-700">
                <div className="font-semibold text-slate-500">{t(lang, 'මුළු වත්කම්', 'Total Assets', 'மொத்த சொத்து')}</div>
                <div className="mt-1 text-xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">{inventoryRecords.length}</div>
              </div>
              <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 p-3 border border-sky-200/70 dark:border-sky-800">
                <div className="font-semibold text-sky-700 dark:text-sky-300">{t(lang, 'IT දෘඩාංග (Hardware)', 'IT Hardware Assets', 'IT வன்பொருள்')}</div>
                <div className="mt-1 text-xl font-extrabold font-mono-tabular text-sky-900 dark:text-sky-100">{itItems.length}</div>
                <div className="text-[10px] font-mono-tabular text-sky-700/80 dark:text-sky-300/80">Rs. {itValue.toLocaleString()}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-3 border border-emerald-200/70 dark:border-emerald-800">
                <div className="font-semibold text-emerald-700 dark:text-emerald-300">{t(lang, 'භාවිතයේ / ගබඩාවේ', 'Active / In Store', 'பயன்பாட்டில் / கிடங்கு')}</div>
                <div className="mt-1 text-xl font-extrabold font-mono-tabular text-emerald-900 dark:text-emerald-100">{stats.inUse + stats.inStore}</div>
              </div>
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 p-3 border border-rose-200/70 dark:border-rose-800">
                <div className="font-semibold text-rose-700 dark:text-rose-300">{t(lang, 'හානි වූ / සමීක්ෂණ අවශ්‍ය', 'Damaged / Unserviceable', 'சேதமடைந்தவை')}</div>
                <div className="mt-1 text-xl font-extrabold font-mono-tabular text-rose-900 dark:text-rose-100">{stats.damaged}</div>
              </div>
            </div>
            <div className="hidden print:grid grid-cols-3 gap-8 pt-8 text-xs text-slate-700 border-t border-slate-300">
              <div>_________________________<br />Board President</div>
              <div>_________________________<br />Subject Officer (Inventory)</div>
              <div>_________________________<br />Divisional Secretary / AO</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {t(lang, 'අංශ අනුව ඉන්වෙන්ටරි සාරාංශය', 'Division-Wise Inventory Summary', 'பிரிவு வாரியான இருப்புச் சுருக்கம்')}
                </h3>
                <p className="text-xs text-slate-500 font-mono-tabular">
                  {t(lang, 'මුළු ඇස්තමේන්තු වටිනාකම:', 'Total Estimated Valuation:', 'மொத்த மதிப்பீடு:')} Rs. {stats.totalValue.toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t(lang, 'වාර්තාව මුද්‍රණය', 'Print Report', 'அறிக்கை அச்சிடு')}</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                    <th className="py-3 px-4 font-bold">{t(lang, 'අංශය / කොට්ඨාසය', 'Branch / Division', 'பிரிவு')}</th>
                    <th className="py-3 px-4 font-bold text-right">{t(lang, 'මුළු', 'Total', 'மொத்தம்')}</th>
                    <th className="py-3 px-4 font-bold text-right">{t(lang, 'ගබඩාවේ', 'In Store', 'கிடங்கில்')}</th>
                    <th className="py-3 px-4 font-bold text-right">{t(lang, 'භාවිතයේ', 'In Use', 'பயன்பாட்டில்')}</th>
                    <th className="py-3 px-4 font-bold text-right">{t(lang, 'හානි වූ', 'Damaged', 'சேதமடைந்த')}</th>
                    <th className="py-3 px-4 font-bold text-right">{t(lang, 'වටිනාකම (රු.)', 'Est. Value (LKR)', 'மதிப்பு (LKR)')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {branchSummary.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        {t(lang, 'තවම ඉන්වෙන්ටරි වාර්තා නොමැත.', 'No inventory records yet.', 'இருப்புப் பதிவுகள் இல்லை.')}
                      </td>
                    </tr>
                  ) : (
                    branchSummary.map(([div, s]) => (
                      <tr key={div} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100">{getBranchLabel(div, lang)}</td>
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
        </div>
        );
      })()}

      {/* Export View */}
      {activeTab === 'export' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-sm">
            <FileSpreadsheet className="w-7 h-7 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'Excel (.xlsx) ලෙස බාගන්න', 'Export to Excel (.xlsx)', 'Excel (.xlsx) ஏற்றுமதி')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                `ලියාපදිංචි කළ සියලු භාණ්ඩ (${inventoryRecords.length}) අනුක්‍රමික අංක සහ වටිනාකම් සමඟ බාගන්න.`,
                `Download all ${inventoryRecords.length} registered inventory items with serials, asset codes, and values.`,
                `பதிவு செய்யப்பட்ட ${inventoryRecords.length} பொருட்களையும் Excel கோப்பாக பதிவிறக்கவும்.`
              )}
            </p>
            <button
              type="button"
              onClick={handleExportExcel}
              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              {t(lang, 'Excel බාගන්න', 'Download Excel', 'Excel பதிவிறக்கு')}
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-sm">
            <FileText className="w-7 h-7 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'Word (.doc) ලෙස බාගන්න', 'Export to Word (.doc)', 'Word (.doc) ஏற்றுமதி')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'අත්සන් සඳහා සූදානම් නිල කාර්යාල ඉන්වෙන්ටරි ලේඛන ලියවිල්ල සකස් කරන්න.',
                'Generate an official formatted Secretariat inventory register document ready for signatures.',
                'கையொப்பத்திற்குத் தயாரான அலுவலக இருப்பு ஆவணத்தை உருவாக்கவும்.'
              )}
            </p>
            <button
              type="button"
              onClick={handleExportWord}
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              {t(lang, 'Word බාගන්න', 'Download Word', 'Word பதிவிறக்கு')}
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-sm">
            <Printer className="w-7 h-7 text-slate-700 dark:text-slate-200" />
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'මුද්‍රණය / PDF සුරැකුම', 'Print / Save PDF', 'அச்சிடு / PDF சேமி')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'සම්පූර්ණ වත්කම් ලේඛනය පිරිසිදුව PDF ලෙස මුද්‍රණය කරන්න.',
                'Print the complete dashboard and asset register cleanly using the browser PDF printer.',
                'முழு சொத்துப் பதிவேட்டையும் PDF ஆக அச்சிடவும்.'
              )}
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              {t(lang, 'මුද්‍රණය / PDF', 'Print / PDF', 'அச்சிடு / PDF')}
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
            <div className="flex items-center gap-3">
              {onOpenMaintenance && (
                <button
                  type="button"
                  onClick={onOpenMaintenance}
                  className="inline-flex items-center gap-1 text-xs font-bold text-orange-700 dark:text-orange-300 hover:underline cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{t(lang, 'නඩත්තු අංශයට යන්න', 'Open Maintenance Queue', 'பராமரிப்புப் பிரிவைத் திற')}</span>
                </button>
              )}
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
          </div>

          {activeTab !== 'dashboard' && (
            <div className="no-print px-5 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(
                    lang,
                    'භාණ්ඩය, අනුක්‍රමික අංකය, කේතය, භාරකරු සොයන්න...',
                    'Search item, serial, code, custodian...',
                    'பொருள், எண், பொறுப்பாளரைத் தேடுக...'
                  )}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="all">{t(lang, 'සියලු ප්‍රවර්ග', 'All Categories', 'அனைத்து வகைப்பாடுகள்')}</option>
                {INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{getInventoryCategoryLabel(c, lang)}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="all">{t(lang, 'සියලු තත්ත්ව', 'All Status', 'அனைத்து நிலை')}</option>
                {INVENTORY_STATUS_CATALOG.map((s) => (
                  <option key={s.value} value={s.value}>{s[lang] || s.en}</option>
                ))}
              </select>
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[200px]"
              >
                <option value="all">{t(lang, 'සියලු අංශ', 'All Branches', 'அனைத்து பிரிவுகள்')}</option>
                {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                  <option key={b.key} value={b.divisionName}>{getBranchLabel(b.divisionName, lang)}</option>
                ))}
              </select>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-800 dark:text-slate-200">
                  <th className="py-3 px-4 font-bold">{t(lang, 'භාණ්ඩය / වත්කම', 'Item', 'பொருள்')}</th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'ප්‍රවර්ගය', 'Category', 'வகைப்பாடு')}</th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'වර්ගය', 'Type', 'வகை')}</th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'අනුක්‍රමික අංකය', 'Serial', 'தொடர் எண்')}</th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'ලැබුණු දිනය', 'Received', 'பெற்ற தேதி')}</th>
                  <th className="py-3 px-4 font-bold text-right no-print">{t(lang, 'ක්‍රියා', 'Actions', 'செயல்கள்')}</th>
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
                    const linkedMaints = maintenanceByItemId.get(rec.id) || [];
                    const hasActiveMaint = linkedMaints.some(
                      (m) => (m.fields?.maintenanceStatus || '') !== 'Completed'
                    );
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-950 dark:text-white">{rec.titleOrItem}</div>
                          <div className="text-[11px] text-slate-500">
                            {rec.fields?.assetCode ? `${rec.fields.assetCode} · ` : ''}
                            {getBranchLabel(rec.divisionName, lang)}
                            {rec.fields?.locationRoom ? ` · ${rec.fields.locationRoom}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {getInventoryCategoryLabel(rec.fields?.category || '', lang)}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {getInventoryTypeLabel(rec.fields?.itemType || '', lang)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-700 dark:text-slate-300">{rec.fields?.serialNo || '-'}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-bold ${STATUS_STYLE[st]}`}>
                              {getInventoryStatusLabel(st, lang)}
                            </span>
                            {linkedMaints.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setHistoryTarget(rec)}
                                title={t(lang, 'නඩත්තු ඉතිහාසය බලන්න', 'View maintenance history', 'பராமரிப்பு வரலாறு')}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                                  hasActiveMaint
                                    ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700'
                                    : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600'
                                }`}
                              >
                                <History className="w-2.5 h-2.5" />
                                <span>{linkedMaints.length}</span>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-600 dark:text-slate-300">
                          {rec.fields?.receivedDate || rec.planYear}
                        </td>
                        <td className="py-3 px-4 text-right no-print">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title={t(lang, 'නඩත්තු ඉතිහාසය', 'Maintenance History', 'வரலாறு')}
                              onClick={() => setHistoryTarget(rec)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <History className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title={t(lang, 'නඩත්තුවට යොමු කරන්න', 'Send to Maintenance', 'பராமரிப்புக்கு அனுப்பு')}
                              onClick={() => openSendToMaintenance(rec)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-50 dark:bg-orange-950/60 border border-orange-200 dark:border-orange-700 text-orange-800 dark:text-orange-200 text-[11px] font-bold hover:bg-orange-100 cursor-pointer"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              <span>{t(lang, 'නඩත්තු', 'Maint.', 'பராமரிப்பு')}</span>
                            </button>
                            {(st === 'Pending Verif.' || st === 'Pending Transfer') && canManage && (
                              <button
                                type="button"
                                title={t(lang, 'තහවුරු කර ගබඩාවට ගන්න', 'Verify / Accept to In Store', 'சரிபார்த்து கிடங்கில் சேர்')}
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
                                  title={t(lang, 'මාරු කිරීමට ඉල්ලන්න', 'Request Transfer', 'இடமாற்றம் கோரு')}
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
                                  title={t(lang, 'සංස්කරණය', 'Edit', 'திருத்து')}
                                  onClick={() => openEditModal(rec)}
                                  className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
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

      {/* Register / Edit Item Modal (3 Languages) */}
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
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'භාණ්ඩයේ / ගොඩනැගිල්ලේ නම *', 'Item Name *', 'பொருளின் பெயர் *')}
                </label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ප්‍රවර්ගය (Category)', 'Category', 'வகைப்பாடு')}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {INVENTORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{getInventoryCategoryLabel(c, lang)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'වර්ගය (Type)', 'Type', 'வகை')}
                </label>
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {INVENTORY_TYPE_CATALOG.map((tp) => (
                    <option key={tp.value} value={tp.value}>{tp[lang] || tp.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'අනුක්‍රමික අංකය', 'Serial Number', 'தொடர் எண்')}
                </label>
                <input
                  type="text"
                  value={serialNo}
                  onChange={(e) => setSerialNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'වත්කම් / ලෙජර් කේතය', 'Asset / Ledger Code', 'சொத்துக் குறியீடு')}
                </label>
                <input
                  type="text"
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder={`${officeConfig.officeCode}/INV/001`}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                </label>
                <select
                  value={itemStatus}
                  onChange={(e) => setItemStatus(e.target.value as InventoryItemStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {INVENTORY_STATUS_CATALOG.map((s) => (
                    <option key={s.value} value={s.value}>{s[lang] || s.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ලැබුණු දිනය', 'Received Date', 'பெற்ற தேதி')}
                </label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'අංශය / කොට්ඨාසය', 'Branch / Division', 'பிரிவு')}
                </label>
                <select
                  value={divisionName}
                  onChange={(e) => setDivisionName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.divisionName}>{getBranchLabel(b.divisionName, lang)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'භාරකරු / නිලධාරී', 'Custodian / Officer', 'பொறுப்பாளர் / அதிகாரி')}
                </label>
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
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ප්‍රමාණය', 'Quantity', 'அளவு')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ඒකක වටිනාකම (රු.)', 'Unit Value (LKR)', 'மதிப்பு (LKR)')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={unitValue}
                  onChange={(e) => setUnitValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'වෙළඳ නාමය / මාදිලිය', 'Brand / Model', 'பிராண்ட் / மாதிரி')}
                </label>
                <input
                  type="text"
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ස්ථානය / කාමරය', 'Location / Room', 'இடம் / அறை')}
                </label>
                <input
                  type="text"
                  value={locationRoom}
                  onChange={(e) => setLocationRoom(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'සටහන් / GRN අංකය', 'Remarks / GRN No.', 'குறிப்புகள் / GRN எண்')}
                </label>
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
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {busy
                  ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                  : editingRecord
                  ? t(lang, 'යාවත්කාලීන කරන්න', 'Update Item', 'புதுப்பி')
                  : t(lang, 'ලියාපදිංචි කරන්න', 'Register Item', 'பதிவு செய்')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Send to Maintenance Modal */}
      {maintTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 overflow-y-auto">
          <form
            onSubmit={handleSendToMaintenance}
            className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-orange-600" />
                <span>{t(lang, 'නඩත්තු කටයුතු වෙත යොමු කරන්න', 'Route Asset to Maintenance', 'பராமரிப்புக்கு அனுப்பு')}</span>
              </h3>
              <button type="button" onClick={() => setMaintTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="rounded-xl bg-orange-50/70 dark:bg-orange-950/35 border border-orange-200 dark:border-orange-800 p-3 text-xs">
              <p className="font-bold text-slate-950 dark:text-white">{maintTarget.titleOrItem}</p>
              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                {maintTarget.fields?.assetCode ? `${maintTarget.fields.assetCode} · ` : ''}
                {getInventoryCategoryLabel(maintCategory, lang)}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ප්‍රවර්ගය (Category)', 'Category', 'வகைப்பாடு')}
                </label>
                <select
                  value={maintCategory}
                  onChange={(e) => {
                    setMaintCategory(e.target.value);
                    setMaintAssignedUid('');
                    setMaintFaultSubType('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {INVENTORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{getInventoryCategoryLabel(c, lang)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'අදාළ අංශය', 'Branch / Division', 'பிரிவு')}
                </label>
                <select
                  value={maintBranch}
                  onChange={(e) => setMaintBranch(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.divisionName}>{getBranchLabel(b.divisionName, lang)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'දෝෂ / නඩත්තු උප-වර්ගය', 'Work / Fault Type', 'பழுதுபார்க்கும் வகை')}
                </label>
                <select
                  value={maintFaultSubType}
                  onChange={(e) => setMaintFaultSubType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">{t(lang, '-- තෝරන්න --', '-- Select --', '-- தேர்க --')}</option>
                  {maintCategorySpec.faultSubTypeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt[lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ප්‍රමුඛතාවය', 'Priority', 'முன்னுரிமை')}
                </label>
                <select
                  value={maintPriority}
                  onChange={(e) => setMaintPriority(e.target.value as MaintenancePriorityValue)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {MAINTENANCE_PRIORITY_CATALOG.map((p) => (
                    <option key={p.value} value={p.value}>{getMaintenancePriorityLabel(p.value, lang)}</option>
                  ))}
                </select>
              </div>

              {maintCategorySpec.showVehicleFields && (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {t(lang, 'වාහන ලියාපදිංචි අංකය *', 'Vehicle Reg. No. *', 'வாகன எண் *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={maintVehicleRegNo}
                      onChange={(e) => setMaintVehicleRegNo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {t(lang, 'ධාවන දුර (Odometer km)', 'Odometer (km)', 'கிலோமீட்டர் (km)')}
                    </label>
                    <input
                      type="text"
                      value={maintVehicleMileage}
                      onChange={(e) => setMaintVehicleMileage(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                    />
                  </div>
                </>
              )}

              {maintCategorySpec.showLocationRoom && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {maintCategorySpec.locationLabel[lang]}
                  </label>
                  <input
                    type="text"
                    value={maintLocationRoom}
                    onChange={(e) => setMaintLocationRoom(e.target.value)}
                    placeholder={maintCategorySpec.locationPlaceholder[lang]}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              )}

              {maintCategorySpec.showBrandModel && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {maintCategorySpec.brandModelLabel[lang]}
                  </label>
                  <input
                    type="text"
                    value={maintBrandModel}
                    onChange={(e) => setMaintBrandModel(e.target.value)}
                    placeholder={maintCategorySpec.brandModelPlaceholder[lang]}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              )}

              {canEnterEstCost ? (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-purple-900 dark:text-purple-200 mb-1">
                    {t(lang, 'ඇස්තමේන්තු වියදම (රු. - ගිණුම් අංශය)', 'Est. Cost (LKR — Accounts Entry)', 'மதிப்பீட்டுச் செலவு')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={maintEstCost}
                    onChange={(e) => setMaintEstCost(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                  />
                </div>
              ) : (
                <div className="sm:col-span-2 rounded-xl bg-purple-50/75 dark:bg-purple-950/35 border border-purple-200 dark:border-purple-800 px-3 py-2 flex items-start gap-2 text-[11px] text-purple-950 dark:text-purple-100">
                  <Landmark className="w-4 h-4 text-purple-700 dark:text-purple-300 shrink-0 mt-0.5" />
                  <span>
                    {t(
                      lang,
                      'ඇස්තමේන්තුගත වියදම (රු.) ඇතුළත් කරනු ලබන්නේ ගිණුම් අංශයේ නිලධාරියා විසිනි.',
                      'Estimated Cost (LKR) is entered only by Accounts Branch officers.',
                      'மதிப்பீட்டுத் தொகை கணக்குப் பிரிவு அதிகாரியால் மட்டுமே உள்ளிடப்படும்.'
                    )}
                  </span>
                </div>
              )}

              <div className="sm:col-span-2">
                {isOfficerAssignableMaintenanceCategory(maintCategory) ? (
                  <>
                    <label className="block text-xs font-semibold mb-1">
                      {t(
                        lang,
                        'වගකිවයුතු නිලධාරියා (ලිපිද්‍රව්‍ය හා පරිභෝජන ද්‍රව්‍ය)',
                        'Assign Individual Officer (Stationery & Consumables)',
                        'பொறுப்பு அதிகாரி (எழுதுபொருள் & நுகர்பொருள்)'
                      )}
                    </label>
                    <select
                      value={maintAssignedUid}
                      onChange={(e) => setMaintAssignedUid(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    >
                      <option value="">{t(lang, '-- නිලධාරියෙකු තෝරන්න --', '-- Select Officer --', '-- அதிகாரியைத் தேர்க --')}</option>
                      {staffMembers.filter((m) => m.status === 'active').map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.displayName} ({m.nic ? `${m.nic} · ` : ''}{m.designation})
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <p className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-3 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                    {t(
                      lang,
                      'මෙම ප්‍රවර්ගය ක්‍රියාත්මක කළ හැක්කේ අංශ ප්‍රධානී හෝ NIC මගින් නම් කළ ප්‍රවර්ග නිලධාරියෙකුට පමණි.',
                      'This category can only be actioned by the Branch/Section Head or an NIC-nominated Category Officer.',
                      'இந்த வகையை பிரிவுத் தலைவர் அல்லது நியமிக்கப்பட்ட அதிகாரி மட்டுமே கையாள முடியும்.'
                    )}
                  </p>
                )}
              </div>

              {canSyncLinkedInventoryItem({
                staff: identity.staffProfile,
                effectiveRole: identity.effectiveRole,
                isExecutiveOversight: identity.isExecutiveOversight,
                isSuperAdmin: identity.isSuperAdmin,
                isSystemAdmin: identity.isSystemAdmin,
                submittedByUid: maintTarget.submittedByUid,
                currentUid: user.uid,
              }) && (
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-[11px] font-bold text-rose-800 dark:text-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={maintSyncDamaged}
                      onChange={(e) => setMaintSyncDamaged(e.target.checked)}
                      className="rounded border-rose-400"
                    />
                    <span>
                      {t(
                        lang,
                        "භාණ්ඩයේ තත්ත්වය 'හානි වී / අලුත්වැඩියා (Damaged)' ලෙස ස්වයංක්‍රීයව යාවත්කාලීන කරන්න",
                        "Auto-update inventory status to 'Damaged'",
                        "பொருளின் நிலையை 'சேதமடைந்துள்ளது' என மாற்றுக"
                      )}
                    </span>
                  </label>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'දෝෂය / නඩත්තු අවශ්‍යතාවය *', 'Defect / Maintenance Requirement *', 'பழுது / பராமரிப்பு விவரம் *')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={maintIssue}
                  onChange={(e) => setMaintIssue(e.target.value)}
                  placeholder={t(lang, 'අලුත්වැඩියා / නඩත්තු විස්තරය සටහන් කරන්න...', 'Describe repair or maintenance needed...', 'தேவையான பராமரிப்பை விவரிக்கவும்...')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setMaintTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {busy
                  ? t(lang, 'යොමු කරමින්...', 'Submitting...', 'அனுப்புகிறது...')
                  : t(lang, 'නඩත්තු පෝලිමට යොමු කරන්න', 'Send to Maintenance', 'பராமரிப்புக்கு அனுப்பு')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Asset Maintenance History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 my-auto text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-600" />
                  <span>{t(lang, 'වත්කම් නඩත්තු ඉතිහාසය', 'Asset Maintenance History', 'சொத்து பராமரிப்பு வரலாறு')}</span>
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  <strong>{historyTarget.titleOrItem}</strong>{' '}
                  {historyTarget.fields?.assetCode ? `(${historyTarget.fields.assetCode})` : ''} ·{' '}
                  {getBranchLabel(historyTarget.divisionName, lang)}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {(() => {
              const linked = maintenanceByItemId.get(historyTarget.id) || [];
              if (linked.length === 0) {
                return (
                  <div className="py-8 text-center text-slate-500 space-y-2">
                    <Wrench className="w-8 h-8 mx-auto text-slate-300" />
                    <p>{t(lang, 'මෙම භාණ්ඩය සඳහා තවම නඩත්තු වාර්තා නොමැත.', 'No maintenance tickets linked to this item yet.', 'பராமரிப்பு பதிவுகள் இல்லை.')}</p>
                  </div>
                );
              }
              return (
                <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
                  {linked.map((m) => {
                    const cat = m.fields?.category || m.subCategory || '';
                    const ms = m.fields?.maintenanceStatus || 'Pending';
                    return (
                      <div key={m.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-tabular font-bold text-slate-700 dark:text-slate-300">
                            {m.fields?.reportedDate || '—'} · {m.submittedByName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10px] font-bold">
                            {getMaintenanceStatusLabel(ms, lang)}
                          </span>
                        </div>
                        {m.fields?.faultSubType && (
                          <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                            {pickOptionLabel(getMaintenanceCategorySpec(cat).faultSubTypeOptions, m.fields.faultSubType, lang)}
                          </p>
                        )}
                        <p className="text-slate-900 dark:text-white">{m.fields?.issueDescription || '—'}</p>
                        <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular pt-1">
                          {m.fields?.estimatedCost && (
                            <span>{t(lang, 'ඇස්තමේන්තු:', 'Est:', 'மதிப்பீடு:')} LKR {m.fields.estimatedCost}</span>
                          )}
                          {(m.fields?.paymentAmount || m.fields?.actualCost) && (
                            <span className="font-bold text-emerald-700 dark:text-emerald-300">
                              {t(lang, 'ගෙවූ / සත්‍ය:', 'Paid/Actual:', 'தொகை:')} LKR {m.fields.paymentAmount || m.fields.actualCost}
                            </span>
                          )}
                          {m.fields?.voucherNo && <span>V#: {m.fields.voucherNo}</span>}
                          {m.fields?.vendorName && <span>{m.fields.vendorName}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              {onOpenMaintenance ? (
                <button
                  type="button"
                  onClick={() => {
                    setHistoryTarget(null);
                    onOpenMaintenance();
                  }}
                  className="text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  {t(lang, 'සම්පූර්ණ නඩත්තු අංශය විවෘත කරන්න →', 'Open Full Maintenance Queue →', 'பராமரிப்புப் பிரிவைத் திற →')}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = historyTarget;
                    setHistoryTarget(null);
                    openSendToMaintenance(target);
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{t(lang, 'නව නඩත්තුවක් යොමු කරන්න', 'New Maintenance', 'புதிய பராமரிப்பு')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  {t(lang, 'වසන්න', 'Close', 'மூடு')}
                </button>
              </div>
            </div>
          </div>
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
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {t(lang, 'භාණ්ඩය මාරු කරන්න', 'Transfer Item', 'பொருளை இடமாற்று')}
              </h3>
              <button type="button" onClick={() => setTransferTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              <strong>{transferTarget.titleOrItem}</strong> ({getBranchLabel(transferTarget.divisionName, lang)})
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {t(lang, 'ගමනාන්ත අංශය', 'Destination Branch / Division', 'செல்லும் பிரிவு')}
              </label>
              <select
                value={transferToBranch}
                onChange={(e) => setTransferToBranch(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                  <option key={b.key} value={b.divisionName}>{getBranchLabel(b.divisionName, lang)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {t(lang, 'භාරගන්නා නිලධාරියාගේ නම', 'Receiving Officer Name', 'பெறும் அதிகாரியின் பெயர்')}
              </label>
              <input
                type="text"
                value={transferToOfficer}
                onChange={(e) => setTransferToOfficer(e.target.value)}
                placeholder={t(lang, 'භාණ්ඩය භාරගන්නා නිලධාරියා', 'Officer receiving the item', 'பொருளைப் பெறும் அதிகாரி')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {t(lang, 'මාරු කිරීමේ හේතුව / සටහන', 'Transfer Reason / Note', 'இடமாற்றக் காரணம் / குறிப்பு')}
              </label>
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
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
              >
                {t(lang, 'මාරු කිරීම යොමු කරන්න', 'Submit Transfer', 'இடமாற்றத்தை அனுப்பு')}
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

      {/* Inventory PDF / Excel Import Preview Modal */}
      {showInvImportModal &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-700 bg-gradient-to-r from-amber-50 to-blue-50 dark:from-slate-800 dark:to-slate-800">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                    <span>
                      {t(
                        lang,
                        `ආයාත පෙරදසුන — ${invImportFileName} (${invImportPreview.length} භාණ්ඩ)`,
                        `Import Preview — ${invImportFileName} (${invImportPreview.length} items)`,
                        `இறக்குமதி முன்னோட்டம் — ${invImportFileName} (${invImportPreview.length})`
                      )}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    {t(
                      lang,
                      'තහවුරු කිරීමෙන් පසු සියලු භාණ්ඩ Firestore ඉන්වෙන්ටරි ලේඛනයට එක් කෙරේ.',
                      'All rows below will be added to your Firestore Inventory Register upon confirmation.',
                      'உறுதிசெய்த பிறகு அனைத்துப் பொருட்களும் பதிவேட்டில் சேர்க்கப்படும்.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInvImportModal(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-auto p-4">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-left">
                      <th className="p-2 border border-slate-200 dark:border-slate-700">#</th>
                      <th className="p-2 border border-slate-200 dark:border-slate-700">Item Name</th>
                      <th className="p-2 border border-slate-200 dark:border-slate-700">Asset Code</th>
                      <th className="p-2 border border-slate-200 dark:border-slate-700">Category</th>
                      <th className="p-2 border border-slate-200 dark:border-slate-700">Serial</th>
                      <th className="p-2 border border-slate-200 dark:border-slate-700">Status</th>
                      <th className="p-2 border border-slate-200 dark:border-slate-700">Qty</th>
                      <th className="p-2 border border-slate-200 dark:border-slate-700">Value (LKR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invImportPreview.map((r, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2 border border-slate-200 dark:border-slate-700 font-mono-tabular">{idx + 1}</td>
                        <td className="p-2 border border-slate-200 dark:border-slate-700 font-semibold">{r.itemName}</td>
                        <td className="p-2 border border-slate-200 dark:border-slate-700 font-mono-tabular">{r.assetCode || '—'}</td>
                        <td className="p-2 border border-slate-200 dark:border-slate-700">{r.category}</td>
                        <td className="p-2 border border-slate-200 dark:border-slate-700 font-mono-tabular">{r.serialNo || '—'}</td>
                        <td className="p-2 border border-slate-200 dark:border-slate-700">{r.itemStatus}</td>
                        <td className="p-2 border border-slate-200 dark:border-slate-700 font-mono-tabular">{r.quantity}</td>
                        <td className="p-2 border border-slate-200 dark:border-slate-700 font-mono-tabular">{r.unitValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                <button
                  type="button"
                  onClick={() => setShowInvImportModal(false)}
                  disabled={invImportBusy}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmInventoryImport}
                  disabled={invImportBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {invImportBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>
                    {t(
                      lang,
                      `සියල්ල ආයාත කරන්න (${invImportPreview.length})`,
                      `Import All (${invImportPreview.length})`,
                      `அனைத்தையும் இறக்குமதி செய் (${invImportPreview.length})`
                    )}
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
        </>
      )}
    </div>
  );
};
