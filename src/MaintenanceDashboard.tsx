import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Lock,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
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
import { DS_BRANCH_AND_SOCIAL_OPTIONS, isExecutiveRole, STAFF_ROLE_LABELS } from '../utils/sriLankaUtils';
import {
  canOfficerActionMaintenanceCategory,
  canOfficerApproveMaintenancePayments,
  canOfficerEnterMaintenanceEstCost,
  canOfficerHandleMaintenancePayments,
  canSyncLinkedInventoryItem,
  getBranchLabel,
  getInventoryCategoryLabel,
  getInventoryStatusLabel,
  getMaintenanceCategorySpec,
  getMaintenancePriorityLabel,
  getMaintenanceStatusLabel,
  getOfficerMaintenanceBranchScope,
  getPaymentMethodLabel,
  INVENTORY_CATEGORIES,
  INVENTORY_CATEGORY_CATALOG,
  isAccountsBranchStaff,
  isOfficerAssignableMaintenanceCategory,
  MAINTENANCE_PRIORITY_CATALOG,
  MAINTENANCE_STATUS_CATALOG,
  MaintenancePriorityValue,
  MaintenanceStatusValue,
  PAYMENT_METHOD_CATALOG,
  pickOptionLabel,
} from '../utils/officeOpsCatalog';
import { exportRowsToExcelXlsx, exportRowsToWordDoc } from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { StaffUpdatePayload } from './BranchAccessManager';

type MaintenanceTab =
  | 'requests'
  | 'new_request'
  | 'accounts_payments'
  | 'access_control'
  | 'reports';

interface MaintenanceDashboardProps {
  records: GovernancePlanRecord[];
  staffMembers: StaffMember[];
  identity: ResolvedIdentity;
  user: User;
  currentOfficerName: string;
  currentRoleLabel: string;
  officeConfig: OfficeBrandingConfig;
  lang: AppLanguage;
  onRefresh: () => Promise<void>;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
  onOpenInventory?: () => void;
}

const MAINT_STATUS_BADGE: Record<MaintenanceStatusValue, string> = {
  Pending: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
  'In Progress': 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700',
  'Sent to Accounts': 'bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700',
  'Pending Accountant Approval': 'bg-purple-100 text-purple-900 border-purple-300 dark:bg-purple-950/70 dark:text-purple-200 dark:border-purple-700',
  'Payment Approved': 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700',
  Completed: 'bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-700',
  Returned: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
};

const PRIORITY_BADGE: Record<MaintenancePriorityValue, string> = {
  Normal: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  Urgent: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
  Emergency: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
};

function resolveMaintenanceStatus(r: GovernancePlanRecord): MaintenanceStatusValue {
  const raw = (r.fields?.maintenanceStatus || '').trim();
  const valid = MAINTENANCE_STATUS_CATALOG.find((s) => s.value === raw);
  if (valid) return valid.value;
  if (r.status === 'final') return 'Completed';
  if (r.status === 'approved') return 'Payment Approved';
  return 'Pending';
}

function resolvePriority(r: GovernancePlanRecord): MaintenancePriorityValue {
  const raw = (r.fields?.priority || '').trim();
  if (raw === 'Urgent' || raw === 'Emergency') return raw;
  return 'Normal';
}

function mapMaintenanceToGovStatus(ms: MaintenanceStatusValue): GovernancePlanStatus {
  if (ms === 'Completed') return 'final';
  if (ms === 'Payment Approved') return 'approved';
  return 'submitted';
}

function parseCostNum(val?: string): number {
  const n = Number(String(val || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export const MaintenanceDashboard: React.FC<MaintenanceDashboardProps> = ({
  records,
  staffMembers,
  identity,
  user,
  currentOfficerName,
  currentRoleLabel,
  officeConfig,
  lang,
  onRefresh,
  onUpdateStaff,
  onOpenInventory,
}) => {
  const [activeTab, setActiveTab] = useState<MaintenanceTab>('requests');
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isExecutiveOversight =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'assistant_ds' ||
    identity.effectiveRole === 'administrative_officer' ||
    identity.effectiveRole === 'district_secretary' ||
    identity.effectiveRole === 'district_admin';

  const branchScope = useMemo(
    () =>
      getOfficerMaintenanceBranchScope({
        staff: identity.staffProfile,
        assignedBranches: identity.assignedBranches,
        assignedSections: identity.assignedSections,
        isExecutiveOversight,
        isSuperAdmin: identity.isSuperAdmin,
        isSystemAdmin: identity.isSystemAdmin,
        isDistrictOversight: identity.isDistrictOversight,
      }),
    [identity, isExecutiveOversight]
  );

  // New request form state
  const [selectedInventoryId, setSelectedInventoryId] = useState('');
  const [invPickerCategory, setInvPickerCategory] = useState('all');
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState<string>(INVENTORY_CATEGORIES[0]);
  const [reqBranch, setReqBranch] = useState<string>(
    branchScope.allowedDivisions[0] ||
      identity.staffProfile?.staffDivision ||
      DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName
  );
  const [reqPriority, setReqPriority] = useState<MaintenancePriorityValue>('Normal');
  const [reqIssue, setReqIssue] = useState('');
  const [reqEstCost, setReqEstCost] = useState('');
  const [reqAssetCode, setReqAssetCode] = useState('');
  const [reqSerialNo, setReqSerialNo] = useState('');
  const [reqBrandModel, setReqBrandModel] = useState('');
  const [reqLocationRoom, setReqLocationRoom] = useState('');
  const [reqVehicleRegNo, setReqVehicleRegNo] = useState('');
  const [reqVehicleMileage, setReqVehicleMileage] = useState('');
  const [reqFaultSubType, setReqFaultSubType] = useState('');
  const [reqAffectedQty, setReqAffectedQty] = useState('');
  const [reqSyncInvDamaged, setReqSyncInvDamaged] = useState(true);
  const [reqAssignedUid, setReqAssignedUid] = useState('');

  // Technical Action Modal state
  const [actionTarget, setActionTarget] = useState<GovernancePlanRecord | null>(null);
  const [actStatus, setActStatus] = useState<MaintenanceStatusValue>('In Progress');
  const [actVendor, setActVendor] = useState('');
  const [actEstCost, setActEstCost] = useState('');
  const [actActualCost, setActActualCost] = useState('');
  const [actTechNote, setActTechNote] = useState('');
  const [actCompletionDate, setActCompletionDate] = useState('');
  const [actAssignedUid, setActAssignedUid] = useState('');
  const [actRestoreInventory, setActRestoreInventory] = useState(true);

  // Accounts Payment & Accountant Approval Modal state
  const [payTarget, setPayTarget] = useState<GovernancePlanRecord | null>(null);
  const [payEstCost, setPayEstCost] = useState('');
  const [payVoucherNo, setPayVoucherNo] = useState('');
  const [payInvoiceNo, setPayInvoiceNo] = useState('');
  const [payPayeeName, setPayPayeeName] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<string>(PAYMENT_METHOD_CATALOG[0].value);
  const [payRefNo, setPayRefNo] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payAccountsRemarks, setPayAccountsRemarks] = useState('');
  const [payAccountantRemarks, setPayAccountantRemarks] = useState('');

  // NIC Search Access Manager state
  const [nicSearch, setNicSearch] = useState('');
  const [accessBusyUid, setAccessBusyUid] = useState<string | null>(null);

  // Confirm delete state
  const [deleteTarget, setDeleteTarget] = useState<GovernancePlanRecord | null>(null);

  const canManageAccess =
    isExecutiveOversight ||
    identity.effectiveRole === 'section_head' ||
    identity.effectiveRole === 'branch_staff_officer';

  const canHandlePayments = canOfficerHandleMaintenancePayments({
    staff: identity.staffProfile,
    isExecutiveOversight,
    isSuperAdmin: identity.isSuperAdmin,
  });

  const canApprovePayments = canOfficerApproveMaintenancePayments({
    staff: identity.staffProfile,
    effectiveRole: identity.effectiveRole,
    isExecutiveOversight,
    isSuperAdmin: identity.isSuperAdmin,
  });

  const isAccountsMember = isAccountsBranchStaff(identity.staffProfile);

  const canEnterEstCost = canOfficerEnterMaintenanceEstCost({
    staff: identity.staffProfile,
    effectiveRole: identity.effectiveRole,
    isExecutiveOversight,
    isSuperAdmin: identity.isSuperAdmin,
    isSystemAdmin: identity.isSystemAdmin,
  });

  const maintenanceRecords = useMemo(
    () =>
      records
        .filter((r) => r.moduleId === 'maintenance')
        .sort((a, b) =>
          (b.fields?.reportedDate || '').localeCompare(a.fields?.reportedDate || '')
        ),
    [records]
  );

  const inventoryRecords = useMemo(
    () =>
      records
        .filter((r) => r.moduleId === 'inventory')
        .sort((a, b) => (a.titleOrItem || '').localeCompare(b.titleOrItem || '')),
    [records]
  );

  // Role & Branch-scoped Inventory items for the New Request picker
  const scopedInventoryForForm = useMemo(() => {
    return inventoryRecords.filter((item) => {
      if (!branchScope.allBranches && !branchScope.allowedDivisions.includes(item.divisionName)) {
        return false;
      }
      if (invPickerCategory !== 'all' && (item.fields?.category || '') !== invPickerCategory) {
        return false;
      }
      return true;
    });
  }, [inventoryRecords, branchScope, invPickerCategory]);

  const scopedBranchOptions = useMemo(() => {
    if (branchScope.allBranches) return DS_BRANCH_AND_SOCIAL_OPTIONS;
    const filtered = DS_BRANCH_AND_SOCIAL_OPTIONS.filter((b) =>
      branchScope.allowedDivisions.includes(b.divisionName)
    );
    return filtered.length > 0 ? filtered : DS_BRANCH_AND_SOCIAL_OPTIONS;
  }, [branchScope]);

  const selectedInventoryItem = useMemo(
    () => inventoryRecords.find((x) => x.id === selectedInventoryId) || null,
    [inventoryRecords, selectedInventoryId]
  );

  const categoryFormSpec = useMemo(() => getMaintenanceCategorySpec(reqCategory), [reqCategory]);

  const activeOfficers = useMemo(
    () =>
      staffMembers
        .filter((s) => s.status === 'active')
        .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '')),
    [staffMembers]
  );

  const canActionRecord = (r: GovernancePlanRecord): boolean => {
    const cat = r.fields?.category || r.subCategory || '';
    return canOfficerActionMaintenanceCategory({
      staff: identity.staffProfile,
      effectiveRole: identity.effectiveRole,
      isExecutiveOversight,
      isSuperAdmin: identity.isSuperAdmin,
      category: cat,
      assignedOfficerUid: r.fields?.assignedOfficerUid,
      currentUid: user.uid,
    });
  };

  const canDeleteRecord = (r: GovernancePlanRecord): boolean => {
    return (
      isExecutiveOversight ||
      Boolean(identity.staffProfile?.canDeleteBeneficiary) ||
      Boolean(identity.staffProfile?.canManageOfficeOps) ||
      r.submittedByUid === user.uid
    );
  };

  const handleSelectInventoryItem = (invId: string) => {
    setSelectedInventoryId(invId);
    if (!invId) return;
    const item = inventoryRecords.find((x) => x.id === invId);
    if (!item) return;
    const itemCat = item.fields?.category || INVENTORY_CATEGORIES[0];
    setReqTitle(item.titleOrItem || '');
    setReqCategory(itemCat);
    if (branchScope.allBranches || branchScope.allowedDivisions.includes(item.divisionName)) {
      setReqBranch(item.divisionName || DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName);
    }
    setReqAssetCode(item.fields?.assetCode || '');
    setReqSerialNo(item.fields?.serialNo || '');
    setReqBrandModel(item.fields?.brandModel || '');
    setReqLocationRoom(item.fields?.locationRoom || '');
    setReqVehicleRegNo(
      itemCat === 'Vehicles & Fleet' ? item.fields?.vehicleRegNo || item.fields?.serialNo || '' : ''
    );
    setReqFaultSubType('');
    setReqAffectedQty(
      itemCat === 'Stationery & Consumables' ||
        itemCat === 'Office Furniture' ||
        itemCat === 'Other Assets'
        ? item.fields?.quantity || '1'
        : ''
    );
    setReqAssignedUid('');
  };

  // Filtered requests
  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return maintenanceRecords.filter((r) => {
      const ms = resolveMaintenanceStatus(r);
      const pr = resolvePriority(r);
      const cat = r.fields?.category || r.subCategory || '';
      if (branchFilter !== 'all' && r.divisionName !== branchFilter) return false;
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
      if (statusFilter !== 'all' && ms !== statusFilter) return false;
      if (priorityFilter !== 'all' && pr !== priorityFilter) return false;
      if (!q) return true;
      const hay = [
        r.titleOrItem,
        r.divisionName,
        cat,
        r.fields?.assetCode,
        r.fields?.serialNo,
        r.fields?.issueDescription,
        r.fields?.vendorName,
        r.fields?.voucherNo,
        r.fields?.payeeName,
        r.submittedByName,
        r.fields?.assignedOfficerName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [maintenanceRecords, branchFilter, categoryFilter, statusFilter, priorityFilter, searchQuery]);

  // Accounts Queue (shows ALL maintenance requests across all branches so Accounts can track or enter payments)
  const accountsQueueRecords = useMemo(() => {
    return [...maintenanceRecords].sort((a, b) => {
      const rank = (r: GovernancePlanRecord) => {
        const s = resolveMaintenanceStatus(r);
        if (s === 'Pending Accountant Approval') return 0;
        if (s === 'Sent to Accounts') return 1;
        if (s === 'Returned') return 2;
        if (s === 'Payment Approved') return 3;
        if (s === 'In Progress') return 4;
        if (s === 'Pending') return 5;
        return 6;
      };
      return rank(a) - rank(b);
    });
  }, [maintenanceRecords]);

  // KPI metrics
  const kpis = useMemo(() => {
    let pendingCount = 0;
    let atAccountsCount = 0;
    let awaitingAccountantCount = 0;
    let approvedTotalLkr = 0;
    for (const r of maintenanceRecords) {
      const st = resolveMaintenanceStatus(r);
      if (st === 'Pending' || st === 'In Progress' || st === 'Returned') pendingCount++;
      if (st === 'Sent to Accounts') atAccountsCount++;
      if (st === 'Pending Accountant Approval') awaitingAccountantCount++;
      if (st === 'Payment Approved' || st === 'Completed') {
        approvedTotalLkr +=
          parseCostNum(r.fields?.paymentAmount) ||
          parseCostNum(r.fields?.actualCost) ||
          parseCostNum(r.fields?.estimatedCost);
      }
    }
    return {
      total: maintenanceRecords.length,
      pendingCount,
      atAccountsCount,
      awaitingAccountantCount,
      approvedTotalLkr,
    };
  }, [maintenanceRecords]);

  // Category-eligible officers for New Request / Action picker
  const getEligibleOfficersForCategory = (cat: string) => {
    if (isOfficerAssignableMaintenanceCategory(cat)) return activeOfficers;
    return activeOfficers.filter(
      (s) =>
        isExecutiveRole(s.role) ||
        s.role === 'section_head' ||
        s.role === 'branch_staff_officer' ||
        Boolean(s.canManageOfficeOps) ||
        (Array.isArray(s.maintenanceCategories) && s.maintenanceCategories.includes(cat))
    );
  };

  const syncLinkedInventoryStatus = async (
    invId: string | undefined,
    nextInvStatus: 'Damaged' | 'In Use',
    maintenanceIdOrNote?: string
  ) => {
    if (!invId) return;
    const targetInv = inventoryRecords.find((x) => x.id === invId);
    if (!targetInv) return;
    const allowed = canSyncLinkedInventoryItem({
      staff: identity.staffProfile,
      effectiveRole: identity.effectiveRole,
      isExecutiveOversight,
      isSuperAdmin: identity.isSuperAdmin,
      isSystemAdmin: identity.isSystemAdmin,
      submittedByUid: targetInv.submittedByUid,
      currentUid: user.uid,
    });
    if (!allowed) return;
    try {
      await updateGovernancePlan(
        targetInv.id,
        {
          subCategory: nextInvStatus,
          fields: {
            ...(targetInv.fields || {}),
            itemStatus: nextInvStatus,
            ...(maintenanceIdOrNote ? { lastMaintenanceNote: maintenanceIdOrNote } : {}),
            verifiedBy: currentOfficerName,
            verifiedDate: new Date().toISOString().slice(0, 10),
          },
          status: 'approved',
        },
        user
      );
    } catch {
      // Non-fatal: do not block maintenance ticket persistence if inventory rule prevents update
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle.trim() || !reqIssue.trim()) return;
    setBusy(true);
    setToast(null);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const picked = activeOfficers.find((s) => s.uid === reqAssignedUid);
      const allowPick =
        isOfficerAssignableMaintenanceCategory(reqCategory) ||
        Boolean(picked && (picked.maintenanceCategories || []).includes(reqCategory));

      const dynamicFields: Record<string, string> = {
        category: reqCategory,
        maintenanceStatus: 'Pending',
        priority: reqPriority,
        issueDescription: reqIssue.trim(),
        reportedDate: todayIso,
        reportedByName: currentOfficerName,
      };
      if (reqAssetCode.trim()) dynamicFields.assetCode = reqAssetCode.trim();
      if (reqSerialNo.trim() && categoryFormSpec.showSerialNo) {
        dynamicFields.serialNo = reqSerialNo.trim();
      }
      if (reqLocationRoom.trim() && categoryFormSpec.showLocationRoom) {
        dynamicFields.locationRoom = reqLocationRoom.trim();
      }
      if (reqBrandModel.trim() && categoryFormSpec.showBrandModel) {
        dynamicFields.brandModel = reqBrandModel.trim();
      }
      if (reqVehicleRegNo.trim() && categoryFormSpec.showVehicleFields) {
        dynamicFields.vehicleRegNo = reqVehicleRegNo.trim();
      }
      if (reqVehicleMileage.trim() && categoryFormSpec.showVehicleFields) {
        dynamicFields.vehicleMileage = reqVehicleMileage.trim();
      }
      if (reqFaultSubType.trim()) dynamicFields.faultSubType = reqFaultSubType.trim();
      if (reqAffectedQty.trim() && categoryFormSpec.showAffectedQty) {
        dynamicFields.affectedQty = reqAffectedQty.trim();
      }
      if (canEnterEstCost && reqEstCost.trim()) {
        dynamicFields.estimatedCost = reqEstCost.trim();
      }
      if (allowPick && picked) {
        dynamicFields.assignedOfficerUid = picked.uid;
        dynamicFields.assignedOfficerName = picked.displayName;
      }
      if (selectedInventoryId) {
        dynamicFields.sourceInventoryId = selectedInventoryId;
      }

      const createdId = await createGovernancePlan(
        {
          moduleId: 'maintenance',
          subCategory: reqCategory,
          planYear: todayIso.slice(0, 4),
          ...(selectedInventoryId ? { linkedSourceId: selectedInventoryId } : {}),
          ...(selectedInventoryId ? { linkedSourceTitle: reqTitle.trim() } : {}),
          divisionName: reqBranch,
          titleOrItem: reqTitle.trim(),
          fields: dynamicFields,
          status: 'submitted',
        },
        user,
        currentOfficerName,
        currentRoleLabel
      );

      if (selectedInventoryId && reqSyncInvDamaged) {
        await syncLinkedInventoryStatus(
          selectedInventoryId,
          'Damaged',
          `Maintenance #${createdId.slice(0, 8)} (${todayIso})`
        );
      }

      setSelectedInventoryId('');
      setReqTitle('');
      setReqIssue('');
      setReqEstCost('');
      setReqAssetCode('');
      setReqSerialNo('');
      setReqBrandModel('');
      setReqLocationRoom('');
      setReqVehicleRegNo('');
      setReqVehicleMileage('');
      setReqFaultSubType('');
      setReqAffectedQty('');
      setReqAssignedUid('');
      setActiveTab('requests');
      setToast({
        type: 'ok',
        text: t(
          lang,
          'නඩත්තු ඉල්ලීම සාර්ථකව ඇතුළත් කරන ලදී.',
          'Maintenance request logged successfully.',
          'பராமரிப்பு கோரிக்கை வெற்றிகரமாக பதிவு செய்யப்பட்டது.'
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit maintenance request.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openActionModal = (r: GovernancePlanRecord) => {
    setActionTarget(r);
    setActStatus(resolveMaintenanceStatus(r));
    setActVendor(r.fields?.vendorName || '');
    setActEstCost(r.fields?.estimatedCost || '');
    setActActualCost(r.fields?.actualCost || '');
    setActTechNote(r.fields?.technicalNotes || '');
    setActCompletionDate(r.fields?.completionDate || '');
    setActAssignedUid(r.fields?.assignedOfficerUid || '');
    setActRestoreInventory(true);
  };

  const handleSaveTechnicalAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    setBusy(true);
    setToast(null);
    try {
      const cat = actionTarget.fields?.category || actionTarget.subCategory || '';
      const picked = activeOfficers.find((s) => s.uid === actAssignedUid);
      const allowPick =
        isOfficerAssignableMaintenanceCategory(cat) ||
        Boolean(picked && (picked.maintenanceCategories || []).includes(cat));
      const updatedFields: Record<string, string> = {
        ...(actionTarget.fields || {}),
        maintenanceStatus: actStatus,
        actionedByName: currentOfficerName,
        actionedDate: new Date().toISOString().slice(0, 10),
      };
      if (actVendor.trim()) updatedFields.vendorName = actVendor.trim();
      if (canEnterEstCost) {
        if (actEstCost.trim()) updatedFields.estimatedCost = actEstCost.trim();
        else delete updatedFields.estimatedCost;
      }
      if (actActualCost.trim()) updatedFields.actualCost = actActualCost.trim();
      if (actTechNote.trim()) updatedFields.technicalNotes = actTechNote.trim();
      if (actCompletionDate) updatedFields.completionDate = actCompletionDate;
      if (allowPick && picked) {
        updatedFields.assignedOfficerUid = picked.uid;
        updatedFields.assignedOfficerName = picked.displayName;
      }

      await updateGovernancePlan(
        actionTarget.id,
        {
          subCategory: cat,
          fields: updatedFields,
          status: mapMaintenanceToGovStatus(actStatus),
        },
        user
      );

      const linkedInvId = actionTarget.linkedSourceId || actionTarget.fields?.sourceInventoryId;
      if (actStatus === 'Completed' && actRestoreInventory && linkedInvId) {
        await syncLinkedInventoryStatus(
          linkedInvId,
          'In Use',
          `Repaired / Completed (${new Date().toISOString().slice(0, 10)})`
        );
      }

      setActionTarget(null);
      setToast({
        type: 'ok',
        text: t(
          lang,
          'නඩත්තු තත්ත්වය යාවත්කාලීන කරන ලදී.',
          'Maintenance status updated.',
          'பராமரிப்பு நிலை புதுப்பிக்கப்பட்டது.'
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update maintenance record.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openPaymentModal = (r: GovernancePlanRecord) => {
    setPayTarget(r);
    setPayEstCost(r.fields?.estimatedCost || '');
    setPayVoucherNo(r.fields?.voucherNo || '');
    setPayInvoiceNo(r.fields?.invoiceNo || '');
    setPayPayeeName(r.fields?.payeeName || r.fields?.vendorName || '');
    setPayAmount(
      r.fields?.paymentAmount || r.fields?.actualCost || r.fields?.estimatedCost || ''
    );
    setPayMethod(r.fields?.paymentMethod || PAYMENT_METHOD_CATALOG[0].value);
    setPayRefNo(r.fields?.paymentRefNo || '');
    setPayDate(r.fields?.paymentDate || new Date().toISOString().slice(0, 10));
    setPayAccountsRemarks(r.fields?.accountsRemarks || '');
    setPayAccountantRemarks(r.fields?.accountantRemarks || '');
  };

  const savePaymentWorkflow = async (nextStatus: MaintenanceStatusValue) => {
    if (!payTarget) return;
    setBusy(true);
    setToast(null);
    try {
      const cat = payTarget.fields?.category || payTarget.subCategory || '';
      const todayIso = new Date().toISOString().slice(0, 10);
      const updatedFields: Record<string, string> = {
        ...(payTarget.fields || {}),
        maintenanceStatus: nextStatus,
        paymentMethod: payMethod,
        paymentDate: payDate,
        ...(payEstCost.trim() ? { estimatedCost: payEstCost.trim() } : {}),
        ...(payVoucherNo.trim() ? { voucherNo: payVoucherNo.trim() } : {}),
        ...(payInvoiceNo.trim() ? { invoiceNo: payInvoiceNo.trim() } : {}),
        ...(payPayeeName.trim() ? { payeeName: payPayeeName.trim() } : {}),
        ...(payAmount.trim() ? { paymentAmount: payAmount.trim() } : {}),
        ...(payRefNo.trim() ? { paymentRefNo: payRefNo.trim() } : {}),
        ...(payAccountsRemarks.trim() ? { accountsRemarks: payAccountsRemarks.trim() } : {}),
        ...(payAccountantRemarks.trim() ? { accountantRemarks: payAccountantRemarks.trim() } : {}),
        ...(nextStatus === 'Pending Accountant Approval'
          ? {
              paymentSubmittedBy: currentOfficerName,
              paymentSubmittedDate: todayIso,
            }
          : {}),
        ...(nextStatus === 'Payment Approved' || nextStatus === 'Returned' || nextStatus === 'Completed'
          ? {
              accountantDecisionBy: currentOfficerName,
              accountantDecisionDate: todayIso,
            }
          : {}),
      };
      await updateGovernancePlan(
        payTarget.id,
        {
          subCategory: cat,
          fields: updatedFields,
          status: mapMaintenanceToGovStatus(nextStatus),
        },
        user
      );

      if (nextStatus === 'Completed') {
        const linkedInvId = payTarget.linkedSourceId || payTarget.fields?.sourceInventoryId;
        if (linkedInvId) {
          await syncLinkedInventoryStatus(linkedInvId, 'In Use', `Paid & Completed (${todayIso})`);
        }
      }

      setPayTarget(null);
      setToast({
        type: 'ok',
        text:
          nextStatus === 'Pending Accountant Approval'
            ? t(
                lang,
                'ගෙවීම් විස්තර ගණකාධිකාරී අනුමැතිය සඳහා යොමු කරන ලදී.',
                'Payment details submitted to Accountant for approval.',
                'கணக்காளர் அனுமதிக்காக சமர்ப்பிக்கப்பட்டது.'
              )
            : nextStatus === 'Payment Approved'
              ? t(
                  lang,
                  'ගණකාධිකාරී විසින් ගෙවීම අනුමත කරන ලදී.',
                  'Payment approved by Accountant.',
                  'கொடுப்பனவு கணக்காளரால் அனுமதிக்கப்பட்டது.'
                )
              : nextStatus === 'Completed'
                ? t(
                    lang,
                    'නඩත්තුව සම්පූර්ණ ලෙස සටහන් කරන ලදී.',
                    'Maintenance marked completed.',
                    'பராமரிப்பு நிறைவடைந்தது.'
                  )
                : t(
                    lang,
                    'ගෙවීම් ඉල්ලීම සංශෝධනය සඳහා ආපසු හරවන ලදී.',
                    'Returned for revision.',
                    'திருத்தத்திற்காக திருப்பி அனுப்பப்பட்டது.'
                  ),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Payment update failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  // NIC Search Access Control helpers
  const canEditTargetStaffCategories = (target: StaffMember): boolean => {
    if (!onUpdateStaff) return false;
    if (isExecutiveOversight) return true;
    if (identity.effectiveRole !== 'section_head') return false;
    const myBranches = identity.assignedBranches || [];
    const mySections = identity.assignedSections || [];
    const targetBranches = target.assignedBranches || [];
    const targetSections = target.assignedSections || [];
    return (
      (myBranches.length > 0 && targetBranches.some((b) => myBranches.includes(b))) ||
      (mySections.length > 0 && targetSections.some((s) => mySections.includes(s)))
    );
  };

  const nicFilteredStaff = useMemo(() => {
    const q = nicSearch.trim().toLowerCase();
    return activeOfficers
      .filter((s) => {
        if (!q) return true;
        return (
          (s.nic || '').toLowerCase().includes(q) ||
          (s.displayName || '').toLowerCase().includes(q) ||
          (s.designation || '').toLowerCase().includes(q) ||
          (s.staffDivision || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [activeOfficers, nicSearch]);

  const handleToggleMaintenanceCategory = async (target: StaffMember, cat: string) => {
    if (!onUpdateStaff) return;
    setAccessBusyUid(target.uid);
    try {
      const current = Array.isArray(target.maintenanceCategories)
        ? target.maintenanceCategories
        : [];
      const next = current.includes(cat)
        ? current.filter((c) => c !== cat)
        : [...current, cat];
      await onUpdateStaff(target.uid, { maintenanceCategories: next });
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${target.displayName} හට "${getInventoryCategoryLabel(cat, lang)}" ප්‍රවේශය යාවත්කාලීන කරන ලදී.`,
          `Updated "${getInventoryCategoryLabel(cat, lang)}" access for ${target.displayName}.`,
          `${target.displayName} க்கான அனுமதி புதுப்பிக்கப்பட்டது.`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update category access.',
      });
    } finally {
      setAccessBusyUid(null);
    }
  };

  const handleTogglePaymentRole = async (
    target: StaffMember,
    field: 'canHandleMaintenancePayments' | 'canApproveMaintenancePayments'
  ) => {
    if (!onUpdateStaff) return;
    setAccessBusyUid(target.uid);
    try {
      await onUpdateStaff(target.uid, { [field]: !target[field] });
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${target.displayName} හට ගිණුම් ගෙවීම් අවසරය යාවත්කාලීන කරන ලදී.`,
          `Updated maintenance payment permission for ${target.displayName}.`,
          `${target.displayName} க்கான கொடுப்பனவு அனுமதி புதுப்பிக்கப்பட்டது.`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update payment permission.',
      });
    } finally {
      setAccessBusyUid(null);
    }
  };

  // Branch & Category Report summaries
  const branchSummary = useMemo(() => {
    const map = new Map<
      string,
      { branch: string; total: number; pending: number; approvedLkr: number }
    >();
    for (const r of maintenanceRecords) {
      const br = r.divisionName || 'General';
      const entry = map.get(br) || { branch: br, total: 0, pending: 0, approvedLkr: 0 };
      entry.total += 1;
      const ms = resolveMaintenanceStatus(r);
      if (ms !== 'Completed' && ms !== 'Payment Approved') entry.pending += 1;
      if (ms === 'Payment Approved' || ms === 'Completed') {
        entry.approvedLkr +=
          parseCostNum(r.fields?.paymentAmount) ||
          parseCostNum(r.fields?.actualCost) ||
          parseCostNum(r.fields?.estimatedCost);
      }
      map.set(br, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [maintenanceRecords]);

  const categorySummary = useMemo(() => {
    return INVENTORY_CATEGORY_CATALOG.map((cat) => {
      const rows = maintenanceRecords.filter(
        (r) => (r.fields?.category || r.subCategory) === cat.value
      );
      const totalLkr = rows.reduce(
        (sum, r) =>
          sum +
          (parseCostNum(r.fields?.paymentAmount) ||
            parseCostNum(r.fields?.actualCost) ||
            parseCostNum(r.fields?.estimatedCost)),
        0
      );
      return {
        value: cat.value,
        label: cat[lang] || cat.en,
        count: rows.length,
        totalLkr,
      };
    });
  }, [maintenanceRecords, lang]);

  const handleExportExcel = () => {
    exportRowsToExcelXlsx({
      filename: `Matara_DS_Maintenance_Register_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: 'Maintenance',
      headers: [
        t(lang, 'වාර්තා අංකය', 'Ref ID', 'குறியீடு'),
        t(lang, 'වත්කම / ගොඩනැගිල්ල', 'Asset / Building', 'சொத்து / கட்டிடம்'),
        t(lang, 'වර්ගය', 'Category', 'வகை'),
        t(lang, 'අංශය', 'Branch', 'பிரிவு'),
        t(lang, 'ප්‍රමුඛතාව', 'Priority', 'முன்னுரிமை'),
        t(lang, 'තත්ත්වය', 'Status', 'நிலை'),
        t(lang, 'ගැටලුව / විස්තරය', 'Issue Description', 'விபரம்'),
        t(lang, 'ඇස්තමේන්තු මුදල (රු.)', 'Est. Cost (LKR)', 'மதிப்பீடு'),
        t(lang, 'වවුචර් අංකය', 'Voucher No.', 'வவுச்சர்'),
        t(lang, 'ගෙවූ මුදල (රු.)', 'Payment (LKR)', 'கொடுப்பனவு'),
      ],
      rows: filteredRequests.map((r) => [
        r.fields?.assetCode || r.id.slice(0, 8),
        r.titleOrItem,
        getInventoryCategoryLabel(r.fields?.category || r.subCategory || '', lang),
        getBranchLabel(r.divisionName, lang),
        getMaintenancePriorityLabel(resolvePriority(r), lang),
        getMaintenanceStatusLabel(resolveMaintenanceStatus(r), lang),
        r.fields?.issueDescription || '',
        r.fields?.estimatedCost || '',
        r.fields?.voucherNo || '',
        r.fields?.paymentAmount || r.fields?.actualCost || '',
      ]),
    });
  };

  const handleExportWord = () => {
    exportRowsToWordDoc({
      filename: `Matara_DS_Maintenance_Report_${new Date().toISOString().slice(0, 10)}.doc`,
      officeTitle:
        lang === 'si'
          ? officeConfig.officeNameSi
          : lang === 'ta'
            ? officeConfig.officeNameTa || officeConfig.officeNameEn
            : officeConfig.officeNameEn,
      sectionTitle: t(
        lang,
        'නඩත්තු හා ගිණුම් ගෙවීම් වාර්තාව',
        'Maintenance & Payments Report',
        'பராமரிப்பு மற்றும் கொடுப்பனவு அறிக்கை'
      ),
      subtitle: `${new Date().toISOString().slice(0, 10)}`,
      headers: [
        t(lang, 'වත්කම / ගොඩනැගිල්ල', 'Asset / Building', 'சொத்து'),
        t(lang, 'වර්ගය', 'Category', 'வகை'),
        t(lang, 'අංශය', 'Branch', 'பிரிவு'),
        t(lang, 'තත්ත්වය', 'Status', 'நிலை'),
        t(lang, 'මුදල (රු.)', 'Amount (LKR)', 'தொகை'),
      ],
      rows: filteredRequests.map((r) => [
        r.titleOrItem,
        getInventoryCategoryLabel(r.fields?.category || r.subCategory || '', lang),
        getBranchLabel(r.divisionName, lang),
        getMaintenanceStatusLabel(resolveMaintenanceStatus(r), lang),
        r.fields?.paymentAmount || r.fields?.actualCost || r.fields?.estimatedCost || '—',
      ]),
    });
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header Banner */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-indigo-700 text-white flex items-center justify-center shrink-0">
            <Wrench className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white tracking-tight">
              {t(
                lang,
                'නඩත්තු කටයුතු හා ගිණුම් ගෙවීම් කළමනාකරණය',
                'Maintenance & Accounts Payment Management',
                'பராமரிப்பு மற்றும் கணக்கு கொடுப்பனவு முகாமைத்துவம்'
              )}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {t(
                lang,
                'ගොඩනැගිලි ඇතුළු ඉන්වෙන්ටරි වර්ග 11ම අංශ අනුව නඩත්තුව, NIC නම් කිරීම සහ ගණකාධිකාරී අනුමැතිය',
                'Branch-wise maintenance across all 11 categories (incl. Buildings), NIC officer nominations & Accountant payment approval',
                'கட்டிடங்கள் உட்பட 11 பிரிவுகளின் பராமரிப்பு, NIC நியமனம் & கணக்காளர் அனுமதி'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {onOpenInventory && (
            <button
              type="button"
              onClick={onOpenInventory}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold border border-slate-300 dark:border-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {t(lang, 'ඉන්වෙන්ටරි වෙත යන්න', 'Open Inventory', 'சரக்குப் பட்டியலைத் திற')}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('new_request')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>
              {t(lang, 'නව නඩත්තු ඉල්ලීමක්', 'New Maintenance Request', 'புதிய பராமரிப்பு கோரிக்கை')}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t(lang, 'මුළු නඩත්තු ඉල්ලීම්', 'Total Requests', 'மொத்த கோரிக்கைகள்')}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-slate-950 dark:text-white mt-1">
            {kpis.total}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 p-4">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            {t(lang, 'ක්‍රියාත්මක / පොරොත්තු', 'Pending / In Progress', 'நிலுவை / நடைபெறும்')}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-amber-900 dark:text-amber-200 mt-1">
            {kpis.pendingCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800/60 p-4">
          <p className="text-xs font-semibold text-purple-800 dark:text-purple-300">
            {t(
              lang,
              'ගිණුම් / ගණකාධිකාරී අනුමැතියට',
              'At Accounts / Accountant',
              'கணக்குப் பிரிவு / கணக்காளர்'
            )}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-purple-900 dark:text-purple-200 mt-1">
            {kpis.atAccountsCount + kpis.awaitingAccountantCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 p-4">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {t(lang, 'අනුමත ගෙවීම් එකතුව (රු.)', 'Approved Payments (LKR)', 'அனுமதிக்கப்பட்ட தொகை (LKR)')}
          </p>
          <p className="text-2xl font-extrabold font-mono-tabular text-emerald-900 dark:text-emerald-200 mt-1">
            {kpis.approvedTotalLkr.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Category & Workflow Policy Banner */}
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
        <div className="flex items-start sm:items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            {t(
              lang,
              'ලිපිද්‍රව්‍ය හා පරිභෝජන ද්‍රව්‍ය (Stationery & Consumables) පමණක් එක් එක් නිලධාරියෙකුට පැවරිය හැක. ගොඩනැගිලි, පරිගණක, වාහන ඇතුළු අනෙකුත් වර්ග අංශ ප්‍රධානී හෝ NIC මඟින් නම් කළ නිලධාරියෙකුට පමණක් ක්‍රියාත්මක කළ හැක.',
              'Only Stationery & Consumables may be assigned to an individual officer. All other categories (including Buildings) require a Branch/Section Head or an officer nominated via NIC.',
              'எழுதுபொருள் மற்றும் நுகர்பொருட்கள் மட்டுமே தனிப்பட்ட உத்தியோகத்தர்களுக்கு ஒதுக்கப்படும். ஏனைய பிரிவுகளுக்கு பிரிவுத் தலைவர் அல்லது NIC மூலம் நியமிக்கப்பட்ட அதிகாரி மட்டுமே நடவடிக்கை எடுக்க முடியும்.'
            )}
          </span>
        </div>
        {canManageAccess && (
          <button
            type="button"
            onClick={() => setActiveTab('access_control')}
            className="text-indigo-700 dark:text-indigo-300 font-bold hover:underline whitespace-nowrap cursor-pointer"
          >
            {t(lang, 'NIC අනුව ප්‍රවේශ දෙන්න →', 'Manage NIC Access →', 'NIC அணுகல் →')}
          </button>
        )}
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 no-print">
        {(
          [
            {
              id: 'requests' as MaintenanceTab,
              label: t(lang, `නඩත්තු ඉල්ලීම් (${maintenanceRecords.length})`, `Requests (${maintenanceRecords.length})`, `கோரிக்கைகள் (${maintenanceRecords.length})`),
              icon: <Wrench className="w-3.5 h-3.5" />,
              show: true,
            },
            {
              id: 'new_request' as MaintenanceTab,
              label: t(lang, 'නව ඉල්ලීමක්', 'New Request', 'புதிய கோரிக்கை'),
              icon: <Plus className="w-3.5 h-3.5" />,
              show: true,
            },
            {
              id: 'accounts_payments' as MaintenanceTab,
              label: t(
                lang,
                `ගිණුම් අංශ ගෙවීම් සහ ගණකාධිකාරී (${kpis.atAccountsCount + kpis.awaitingAccountantCount})`,
                `Accounts & Accountant (${kpis.atAccountsCount + kpis.awaitingAccountantCount})`,
                `கணக்கு & கணக்காளர் (${kpis.atAccountsCount + kpis.awaitingAccountantCount})`
              ),
              icon: <Landmark className="w-3.5 h-3.5" />,
              show: canHandlePayments || canApprovePayments || isAccountsMember || isExecutiveOversight,
            },
            {
              id: 'access_control' as MaintenanceTab,
              label: t(lang, 'NIC ප්‍රවේශ නම් කිරීම', 'NIC Access Assignment', 'NIC அணுகல் நியமனம்'),
              icon: <UserCheck className="w-3.5 h-3.5" />,
              show: canManageAccess,
            },
            {
              id: 'reports' as MaintenanceTab,
              label: t(lang, 'වාර්තා සහ බාගැනීම්', 'Reports & Export', 'அறிக்கைகள்'),
              icon: <BarChart3 className="w-3.5 h-3.5" />,
              show: true,
            },
          ] as const
        )
          .filter((tab) => tab.show)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
      </div>

      {/* TAB 1: MAINTENANCE REQUESTS QUEUE */}
      {activeTab === 'requests' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, 'වත්කම, වවුචරය හෝ විස්තරය සොයන්න...', 'Search asset, voucher, issue...', 'தேடுக...')}
                className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
              />
            </div>

            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs font-semibold"
            >
              <option value="all">{t(lang, 'සියලුම අංශ (All Branches)', 'All Branches', 'அனைத்துப் பிரிவுகள்')}</option>
              {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                <option key={b.key} value={b.divisionName}>
                  {getBranchLabel(b.divisionName, lang)}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs font-semibold"
            >
              <option value="all">{t(lang, 'සියලුම වර්ග (All Categories)', 'All Categories', 'அனைத்து வகைகள்')}</option>
              {INVENTORY_CATEGORY_CATALOG.map((c) => (
                <option key={c.value} value={c.value}>
                  {c[lang]}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs font-semibold"
            >
              <option value="all">{t(lang, 'සියලුම තත්ත්ව (All Status)', 'All Status', 'அனைத்து நிலைகள்')}</option>
              {MAINTENANCE_STATUS_CATALOG.map((s) => (
                <option key={s.value} value={s.value}>
                  {s[lang]}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs font-semibold"
            >
              <option value="all">{t(lang, 'සියලුම ප්‍රමුඛතා', 'All Priorities', 'அனைத்து முன்னுரிமை')}</option>
              {MAINTENANCE_PRIORITY_CATALOG.map((p) => (
                <option key={p.value} value={p.value}>
                  {p[lang]}
                </option>
              ))}
            </select>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Wrench className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {t(lang, 'නඩත්තු ඉල්ලීම් හමු නොවීය.', 'No maintenance requests found.', 'பராமரிப்பு கோரிக்கைகள் இல்லை.')}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('new_request')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'පළමු නඩත්තු ඉල්ලීම ඇතුළත් කරන්න', 'Log First Request', 'முதல் கோரிக்கையைச் சேர்')}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">{t(lang, 'වත්කම / ගොඩනැගිල්ල', 'Asset / Building', 'சொத்து / கட்டிடம்')}</th>
                    <th className="py-3 px-3">{t(lang, 'වර්ගය සහ අංශය', 'Category & Branch', 'வகை & பிரிவு')}</th>
                    <th className="py-3 px-3">{t(lang, 'ප්‍රමුඛතාව / තත්ත්වය', 'Priority & Status', 'முன்னுரிமை & நிலை')}</th>
                    <th className="py-3 px-3 text-right">{t(lang, 'ඇස්තමේන්තු / ගෙවීම් (රු.)', 'Est. / Paid (LKR)', 'மதிப்பீடு / தொகை')}</th>
                    <th className="py-3 px-4 text-right no-print">{t(lang, 'ක්‍රියාමාර්ග', 'Actions', 'நடவடிக்கைகள்')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredRequests.map((r) => {
                    const cat = r.fields?.category || r.subCategory || '';
                    const ms = resolveMaintenanceStatus(r);
                    const pr = resolvePriority(r);
                    const allowAction = canActionRecord(r);
                    const isStationery = isOfficerAssignableMaintenanceCategory(cat);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-slate-950 dark:text-white">{r.titleOrItem}</p>
                            {(r.linkedSourceId || r.fields?.sourceInventoryId) && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 text-[10px] font-bold">
                                <Package className="w-2.5 h-2.5" />
                                INV
                              </span>
                            )}
                          </div>
                          {(r.fields?.faultSubType || r.fields?.locationRoom || r.fields?.vehicleRegNo || r.fields?.brandModel) && (
                            <p className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 mt-0.5">
                              {[
                                r.fields?.faultSubType
                                  ? pickOptionLabel(getMaintenanceCategorySpec(cat).faultSubTypeOptions, r.fields.faultSubType, lang)
                                  : '',
                                r.fields?.vehicleRegNo ? `🚗 ${r.fields.vehicleRegNo}` : '',
                                r.fields?.vehicleMileage ? `${r.fields.vehicleMileage} km` : '',
                                r.fields?.locationRoom ? `📍 ${r.fields.locationRoom}` : '',
                                r.fields?.brandModel || '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
                            {r.fields?.issueDescription || '—'}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                            {r.fields?.reportedDate || ''} · {r.submittedByName}
                            {r.fields?.assignedOfficerName
                              ? ` → ${r.fields.assignedOfficerName}`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <p className="font-bold text-slate-900 dark:text-slate-100">
                            {getInventoryCategoryLabel(cat, lang)}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            {getBranchLabel(r.divisionName, lang)}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {isStationery
                              ? t(lang, 'නිලධාරී පැවරුම් අවසර ඇත', 'Officer assignable', 'அதிகாரி ஒதுக்கலாம்')
                              : t(lang, 'අංශ ප්‍රධානී / නම් කළ නිලධාරී පමණි', 'Branch Head / Nominated only', 'தலைவர் / நியமித்தவர் மட்டும்')}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top space-y-1.5">
                          <div>
                            <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${PRIORITY_BADGE[pr]}`}>
                              {getMaintenancePriorityLabel(pr, lang)}
                            </span>
                          </div>
                          <div>
                            <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${MAINT_STATUS_BADGE[ms]}`}>
                              {getMaintenanceStatusLabel(ms, lang)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top text-right font-mono-tabular">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {r.fields?.paymentAmount || r.fields?.actualCost || r.fields?.estimatedCost || '—'}
                          </p>
                          {r.fields?.voucherNo && (
                            <p className="text-[10px] text-indigo-700 dark:text-indigo-300 mt-0.5">
                              V#: {r.fields.voucherNo}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right no-print">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openActionModal(r)}
                              title={
                                allowAction
                                  ? t(lang, 'නඩත්තු ක්‍රියාමාර්ග සටහන් කරන්න', 'Record action', 'நடவடிக்கை')
                                  : t(lang, 'විස්තර බලන්න (සීමිත ප්‍රවේශය)', 'View details (Restricted)', 'விபரம் காண்க')
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                allowAction
                                  ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-700'
                                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {!allowAction && <Lock className="w-3 h-3" />}
                              <span>{t(lang, 'ක්‍රියාමාර්ග', 'Action', 'நடவடிக்கை')}</span>
                            </button>

                            {(canHandlePayments || canApprovePayments || isAccountsMember) && (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-purple-700 hover:bg-purple-800 text-white cursor-pointer"
                              >
                                <CreditCard className="w-3 h-3" />
                                <span>{t(lang, 'ගෙවීම් / අනුමැතිය', 'Payment', 'கொடுப்பனவு')}</span>
                              </button>
                            )}

                            {canDeleteRecord(r) && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(r)}
                                title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: NEW MAINTENANCE REQUEST */}
      {activeTab === 'new_request' && (
        <form
          onSubmit={handleCreateRequest}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <Wrench className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
                <span>{t(lang, 'නව නඩත්තු ඉල්ලීමක් ලියාපදිංචි කරන්න', 'Register Maintenance Request', 'புதிய பராமரிப்பு கோரிக்கை')}</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {branchScope.allBranches
                  ? t(
                      lang,
                      'සියලුම අංශවල ඉන්වෙන්ටරි වත්කම් වලින් තෝරා ගැනීමේ අවසරය ඔබට ඇත.',
                      'Full-office access: you may select inventory assets across all branches.',
                      'அனைத்துப் பிரிவுகளிலிருந்தும் சொத்துக்களைத் தேர்ந்தெடுக்கலாம்.'
                    )
                  : t(
                      lang,
                      `ඔබගේ භූමිකාව අනුව (${branchScope.allowedDivisions.map((d) => getBranchLabel(d, lang)).join(', ')}) ඉන්වෙන්ටරි භාණ්ඩ පමණක් පෙන්වනු ලැබේ.`,
                      `Role-scoped view: showing inventory items assigned to ${branchScope.allowedDivisions.map((d) => getBranchLabel(d, lang)).join(', ')}.`,
                      `உங்கள் பிரிவுக்குரிய பொருட்கள் மட்டுமே காட்டப்படுகின்றன.`
                    )}
              </p>
            </div>
            {onOpenInventory && (
              <button
                type="button"
                onClick={onOpenInventory}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer"
              >
                <Package className="w-3.5 h-3.5" />
                <span>{t(lang, 'ඉන්වෙන්ටරි ලේඛනය බලන්න →', 'Browse Inventory Register →', 'சரக்குப் பதிவேடு →')}</span>
              </button>
            )}
          </div>

          {/* Role & Branch-Scoped Inventory Picker Card */}
          <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {t(
                    lang,
                    `ඔබගේ අංශයේ ඉන්වෙන්ටරි භාණ්ඩයකින් තෝරන්න (${scopedInventoryForForm.length})`,
                    `Select Branch Inventory Asset (${scopedInventoryForForm.length} available)`,
                    `சரக்குப் பொருளைத் தேர்ந்தெடுக்கவும் (${scopedInventoryForForm.length})`
                  )}
                </span>
              </label>
              <select
                value={invPickerCategory}
                onChange={(e) => setInvPickerCategory(e.target.value)}
                className="glass-input px-2.5 py-1.5 rounded-lg text-[11px] font-semibold"
              >
                <option value="all">{t(lang, 'සියලුම වර්ග පෙරන්න', 'Filter by Category: All', 'அனைத்து வகைகள்')}</option>
                {INVENTORY_CATEGORY_CATALOG.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c[lang]}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={selectedInventoryId}
              onChange={(e) => handleSelectInventoryItem(e.target.value)}
              className="glass-input w-full px-3 py-2.5 rounded-xl text-xs font-semibold"
            >
              <option value="">
                {t(
                  lang,
                  '-- හස්තීයව / නව ගොඩනැගිලි නඩත්තුවක් ඇතුළත් කරන්න --',
                  '-- Manual Entry / Unlisted Building or Asset --',
                  '-- கைமுறை உள்ளீடு --'
                )}
              </option>
              {scopedInventoryForForm.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.titleOrItem}
                  {item.fields?.assetCode ? ` [${item.fields.assetCode}]` : ''} ·{' '}
                  {getInventoryCategoryLabel(item.fields?.category || '', lang)} ·{' '}
                  {getBranchLabel(item.divisionName, lang)} (
                  {getInventoryStatusLabel(item.fields?.itemStatus || item.subCategory || 'In Use', lang)})
                </option>
              ))}
            </select>

            {selectedInventoryItem && (
              <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-blue-950 dark:text-blue-100 space-y-0.5">
                  <p className="font-bold">
                    ✓ {selectedInventoryItem.titleOrItem}
                    {selectedInventoryItem.fields?.brandModel ? ` · ${selectedInventoryItem.fields.brandModel}` : ''}
                  </p>
                  <p className="text-blue-800/90 dark:text-blue-200/90">
                    {t(lang, 'භාරකරු:', 'Custodian:', 'பொறுப்பாளர்:')} {selectedInventoryItem.fields?.custodianName || '—'} ·{' '}
                    {t(lang, 'වත්මන් තත්ත්වය:', 'Current Status:', 'நிலை:')}{' '}
                    <strong>{getInventoryStatusLabel(selectedInventoryItem.fields?.itemStatus || selectedInventoryItem.subCategory || 'In Use', lang)}</strong>
                  </p>
                </div>
                {canSyncLinkedInventoryItem({
                  staff: identity.staffProfile,
                  effectiveRole: identity.effectiveRole,
                  isExecutiveOversight,
                  isSuperAdmin: identity.isSuperAdmin,
                  isSystemAdmin: identity.isSystemAdmin,
                  submittedByUid: selectedInventoryItem.submittedByUid,
                  currentUid: user.uid,
                }) && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-800 dark:text-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reqSyncInvDamaged}
                      onChange={(e) => setReqSyncInvDamaged(e.target.checked)}
                      className="rounded border-rose-400"
                    />
                    <span>
                      {t(
                        lang,
                        "ඉන්වෙන්ටරි තත්ත්වය 'හානි වී / අලුත්වැඩියා' ලෙස සලකුණු කරන්න",
                        "Mark linked inventory status as 'Damaged'",
                        "சரக்கு நிலையை 'சேதமடைந்தது' எனக் குறிக்கவும்"
                      )}
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t(lang, 'වත්කමේ / ගොඩනැගිල්ලේ නම *', 'Asset / Building Name *', 'சொத்து / கட்டிடம் பெயர் *')}
              </label>
              <input
                type="text"
                required
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder={t(
                  lang,
                  'උදා: ප්‍රධාන කාර්යාල ගොඩනැගිලි වහලය / A4 මුද්‍රණ යන්ත්‍රය',
                  'e.g., Main Building Roof / HP LaserJet Printer',
                  'எ.கா: பிரதான கட்டிடம் / அச்சுப்பொறி'
                )}
                className="glass-input w-full px-3 py-2.5 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t(lang, 'නඩත්තු වර්ගය (Category) *', 'Maintenance Category *', 'வகை *')}
              </label>
              <select
                value={reqCategory}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setReqCategory(nextCat);
                  setReqAssignedUid('');
                  setReqFaultSubType('');
                  if (nextCat !== 'Vehicles & Fleet') {
                    setReqVehicleRegNo('');
                    setReqVehicleMileage('');
                  }
                }}
                className="glass-input w-full px-3 py-2.5 rounded-xl text-xs font-semibold"
              >
                {INVENTORY_CATEGORY_CATALOG.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c[lang]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t(lang, 'අදාළ අංශය (Branch / Division) *', 'Branch / Division *', 'பிரிவு *')}
              </label>
              <select
                value={reqBranch}
                onChange={(e) => setReqBranch(e.target.value)}
                className="glass-input w-full px-3 py-2.5 rounded-xl text-xs font-semibold"
              >
                {scopedBranchOptions.map((b) => (
                  <option key={b.key} value={b.divisionName}>
                    {getBranchLabel(b.divisionName, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t(lang, 'ප්‍රමුඛතාව (Priority)', 'Priority', 'முன்னுரிமை')}
              </label>
              <select
                value={reqPriority}
                onChange={(e) => setReqPriority(e.target.value as MaintenancePriorityValue)}
                className="glass-input w-full px-3 py-2.5 rounded-xl text-xs font-semibold"
              >
                {MAINTENANCE_PRIORITY_CATALOG.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p[lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* DYNAMIC CATEGORY-SPECIFIC SUB-FORM */}
          <div className="rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-800/70 p-4 space-y-3">
            <p className="text-[11px] font-extrabold text-indigo-950 dark:text-indigo-200 uppercase tracking-wide flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-300" />
              <span>
                {getInventoryCategoryLabel(reqCategory, lang)} —{' '}
                {t(lang, 'වර්ගයට අදාළ විශේෂිත තොරතුරු', 'Category-Specific Details', 'வகைக்குரிய விபரங்கள்')}
              </span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'දෝෂ / නඩත්තු උප-වර්ගය', 'Specific Work / Fault Type', 'பழுதுபார்க்கும் வகை')}
                </label>
                <select
                  value={reqFaultSubType}
                  onChange={(e) => setReqFaultSubType(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                >
                  <option value="">
                    {t(lang, '-- උප-වර්ගය තෝරන්න --', '-- Select Work / Fault Type --', '-- வகையைத் தேர்க --')}
                  </option>
                  {categoryFormSpec.faultSubTypeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'වත්කම් / ගොඩනැගිලි කේතය', 'Asset / Ledger Code', 'சொத்து குறியீடு')}
                </label>
                <input
                  type="text"
                  value={reqAssetCode}
                  onChange={(e) => setReqAssetCode(e.target.value)}
                  placeholder={`${officeConfig.officeCode}/INV/...`}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>

              {categoryFormSpec.showVehicleFields && (
                <>
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      {t(lang, 'වාහන ලියාපදිංචි අංකය *', 'Vehicle Registration No. *', 'வாகனப் பதிவு எண் *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={reqVehicleRegNo}
                      onChange={(e) => setReqVehicleRegNo(e.target.value)}
                      placeholder={t(lang, 'උදා: WP CAD-4512 / SP 62-1234', 'e.g. WP CAD-4512', 'எ.கா: WP CAD-4512')}
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      {t(lang, 'වත්මන් ධාවන දුර (Odometer km)', 'Current Odometer Reading (km)', 'தற்போதைய கிலோமீட்டர் (km)')}
                    </label>
                    <input
                      type="text"
                      value={reqVehicleMileage}
                      onChange={(e) => setReqVehicleMileage(e.target.value)}
                      placeholder="124500"
                      className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                    />
                  </div>
                </>
              )}

              {categoryFormSpec.showLocationRoom && (
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {categoryFormSpec.locationLabel[lang]}
                  </label>
                  <input
                    type="text"
                    required={reqCategory === 'Buildings'}
                    value={reqLocationRoom}
                    onChange={(e) => setReqLocationRoom(e.target.value)}
                    placeholder={categoryFormSpec.locationPlaceholder[lang]}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              )}

              {categoryFormSpec.showBrandModel && (
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {categoryFormSpec.brandModelLabel[lang]}
                  </label>
                  <input
                    type="text"
                    value={reqBrandModel}
                    onChange={(e) => setReqBrandModel(e.target.value)}
                    placeholder={categoryFormSpec.brandModelPlaceholder[lang]}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              )}

              {categoryFormSpec.showSerialNo && (
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {reqCategory === 'Vehicles & Fleet'
                      ? t(lang, 'චැසි / එන්ජින් අංකය (Chassis / Engine No.)', 'Chassis / Serial No.', 'சேஸிஸ் / தொடர் எண்')
                      : t(lang, 'අනුක්‍රමික අංකය (Serial No.)', 'Serial Number', 'தொடர் எண்')}
                  </label>
                  <input
                    type="text"
                    value={reqSerialNo}
                    onChange={(e) => setReqSerialNo(e.target.value)}
                    placeholder="S/N"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                  />
                </div>
              )}

              {categoryFormSpec.showAffectedQty && (
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'ඒකක / අවශ්‍ය ප්‍රමාණය (Qty / Units)', 'Affected / Requested Qty', 'அளவு / எண்ணிக்கை')}
                  </label>
                  <input
                    type="text"
                    value={reqAffectedQty}
                    onChange={(e) => setReqAffectedQty(e.target.value)}
                    placeholder={t(lang, 'උදා: 2 / පෙට්ටි 1', 'e.g. 2 Units / 1 Box', 'எ.கா: 2')}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Estimated Cost: Restricted exclusively to Accounts Branch / Payment Officers / Exec Oversight */}
            {canEnterEstCost ? (
              <div>
                <label className="block font-bold text-purple-900 dark:text-purple-200 mb-1">
                  {t(lang, 'ඇස්තමේන්තුගත වියදම (රු. - ගිණුම් අංශය)', 'Estimated Cost (LKR — Accounts Entry)', 'மதிப்பீட்டுச் செலவு (LKR)')}
                </label>
                <input
                  type="text"
                  value={reqEstCost}
                  onChange={(e) => setReqEstCost(e.target.value)}
                  placeholder="15000"
                  className="glass-input w-full px-3 py-2.5 rounded-xl text-xs font-mono-tabular"
                />
              </div>
            ) : (
              <div className="rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 px-3.5 py-2.5 flex items-start gap-2 text-purple-950 dark:text-purple-100">
                <Landmark className="w-4 h-4 text-purple-700 dark:text-purple-300 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-snug">
                  <p className="font-bold">
                    {t(lang, 'ඇස්තමේන්තුගත වියදම (රු.) — ගිණුම් අංශය මගින්', 'Estimated Cost — Accounts Branch Only', 'மதிப்பீடு — கணக்குப் பிரிவு மட்டும்')}
                  </p>
                  <p className="opacity-85 mt-0.5">
                    {t(
                      lang,
                      'ඇස්තමේන්තුගත මුදල ඇතුළත් කරනු ලබන්නේ ගිණුම් අංශයේ නඩත්තු ගෙවීම් නිලධාරියා විසිනි.',
                      'Cost estimates are assessed and entered by an Accounts Branch officer after request submission.',
                      'கோரிக்கைக்குப் பின் கணக்குப் பிரிவு அதிகாரியால் மதிப்பீடு உள்ளிடப்படும்.'
                    )}
                  </p>
                </div>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                {isOfficerAssignableMaintenanceCategory(reqCategory)
                  ? t(
                      lang,
                      'පවරන නිලධාරියා (ලිපිද්‍රව්‍ය හා පරිභෝජන ද්‍රව්‍ය)',
                      'Assign Officer (Stationery & Consumables)',
                      'அதிகாரியை ஒதுக்குங்கள்'
                    )
                  : t(
                      lang,
                      'වගකිවයුතු අංශ ප්‍රධානී / NIC නම් කළ නිලධාරී',
                      'Section Head / NIC-Nominated Officer',
                      'பிரிவுத் தலைவர் / NIC அதிகாரி'
                    )}
              </label>
              <select
                value={reqAssignedUid}
                onChange={(e) => setReqAssignedUid(e.target.value)}
                className="glass-input w-full px-3 py-2.5 rounded-xl text-xs font-semibold"
              >
                <option value="">
                  {t(lang, '-- අංශ ප්‍රධානී / පොදු නඩත්තු පෝලිම --', '-- Branch Head / Category Queue --', '-- பிரிவு வரிசை --')}
                </option>
                {getEligibleOfficersForCategory(reqCategory).map((off) => (
                  <option key={off.uid} value={off.uid}>
                    {off.displayName} ({off.nic || 'NIC —'}) · {off.designation}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t(lang, 'දෝෂය / නඩත්තු අවශ්‍යතාවයේ විස්තරය *', 'Issue / Maintenance Description *', 'பிரச்சினை / பராமரிப்பு விபரம் *')}
              </label>
              <textarea
                required
                rows={3}
                value={reqIssue}
                onChange={(e) => setReqIssue(e.target.value)}
                placeholder={t(
                  lang,
                  'සිදු කළ යුතු අලුත්වැඩියා / නඩත්තු කටයුතු පැහැදිලිව සඳහන් කරන්න...',
                  'Describe the fault or repair required...',
                  'தேவையான பழுதுபார்ப்பை விவரிக்கவும்...'
                )}
                className="glass-input w-full px-3 py-2.5 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
            >
              {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {busy
                ? t(lang, 'සුරකිමින්...', 'Submitting...', 'சமர்ப்பிக்கிறது...')
                : t(lang, 'නඩත්තු ඉල්ලීම යොමු කරන්න', 'Submit Request', 'கோரிக்கையை சமர்ப்பி')}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: ACCOUNTS BRANCH MAINTENANCE PAYMENTS & ACCOUNTANT APPROVAL */}
      {activeTab === 'accounts_payments' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Landmark className="w-5 h-5 text-purple-700 dark:text-purple-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold text-purple-950 dark:text-purple-100">
                  {t(
                    lang,
                    'ගිණුම් අංශ නඩත්තු ගෙවීම් සහ ගණකාධිකාරී අනුමත කිරීමේ පෝලිම',
                    'Accounts Branch Maintenance Payments & Accountant Approval Queue',
                    'கணக்குப் பிரிவு பராமரிப்பு கொடுப்பனவு & கணக்காளர் அனுமதி'
                  )}
                </p>
                <p className="text-purple-900/80 dark:text-purple-200/80 mt-0.5">
                  {t(
                    lang,
                    'ගිණුම් අංශයේ නඩත්තු ගෙවීම් නිලධාරියාට සියලු අංශවල නඩත්තු ඉල්ලීම් බලා වවුචර්/ඉන්වොයිස් විස්තර ඇතුළත් කර ගණකාධිකාරී අනුමැතියට යොමු කළ හැක.',
                    'Accounts Payment Officers can inspect all maintenance requests across every branch, enter voucher/payment details, and submit to the Accountant for approval.',
                    'கணக்குப் பிரிவு அதிகாரி அனைத்துப் பிரிவுகளின் பராமரிப்பு கோரிக்கைகளையும் பார்த்து வவுச்சர் விபரங்களை உள்ளிட்டு கணக்காளரின் அனுமதிக்கு அனுப்பலாம்.'
                  )}
                </p>
              </div>
            </div>
            <div className="text-[11px] font-bold text-purple-900 dark:text-purple-200">
              {canApprovePayments
                ? t(lang, 'භූමිකාව: ගණකාධිකාරී අනුමත කිරීමේ බලය ඇත', 'Role: Accountant Approver Active', 'பங்கு: கணக்காளர் அனுமதி')
                : canHandlePayments
                  ? t(lang, 'භූමිකාව: ගෙවීම් සැකසුම් නිලධාරී', 'Role: Payment Entry Officer', 'பங்கு: கொடுப்பனவு அதிகாரி')
                  : t(lang, 'දසුන: ගිණුම් අංශ නිරීක්ෂණ', 'View: Accounts Observer', 'பார்வை: கணக்குப் பிரிவு')}
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {accountsQueueRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {t(lang, 'නඩත්තු ඉල්ලීම් නොමැත.', 'No maintenance records found.', 'பதிவுகள் இல்லை.')}
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">{t(lang, 'වත්කම සහ අංශය', 'Asset & Branch', 'சொத்து & பிரிவு')}</th>
                    <th className="py-3 px-3">{t(lang, 'වර්ගය', 'Category', 'வகை')}</th>
                    <th className="py-3 px-3">{t(lang, 'තත්ත්වය', 'Workflow Status', 'நிலை')}</th>
                    <th className="py-3 px-3">{t(lang, 'වවුචරය / ගෙවීම් ලබන්නා', 'Voucher / Payee', 'வவுச்சர் / பெறுநர்')}</th>
                    <th className="py-3 px-3 text-right">{t(lang, 'මුදල (රු.)', 'Amount (LKR)', 'தொகை')}</th>
                    <th className="py-3 px-4 text-right no-print">{t(lang, 'ගිණුම් ක්‍රියාමාර්ග', 'Payment Action', 'நடவடிக்கை')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {accountsQueueRecords.map((r) => {
                    const ms = resolveMaintenanceStatus(r);
                    const cat = r.fields?.category || r.subCategory || '';
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 align-top">
                          <p className="font-bold text-slate-950 dark:text-white">{r.titleOrItem}</p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {getBranchLabel(r.divisionName, lang)}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {r.fields?.issueDescription || ''}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top font-semibold text-slate-800 dark:text-slate-200">
                          {getInventoryCategoryLabel(cat, lang)}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${MAINT_STATUS_BADGE[ms]}`}>
                            {getMaintenanceStatusLabel(ms, lang)}
                          </span>
                          {r.fields?.accountantDecisionBy && (
                            <p className="text-[10px] text-slate-500 mt-1">
                              {r.fields.accountantDecisionBy} ({r.fields.accountantDecisionDate})
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <p className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                            {r.fields?.voucherNo ? `V#: ${r.fields.voucherNo}` : '—'}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {r.fields?.payeeName || r.fields?.vendorName || '—'}
                          </p>
                          {r.fields?.paymentMethod && (
                            <p className="text-[10px] text-slate-500">
                              {getPaymentMethodLabel(r.fields.paymentMethod, lang)}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top text-right font-mono-tabular font-bold text-slate-950 dark:text-white">
                          {r.fields?.paymentAmount || r.fields?.actualCost || r.fields?.estimatedCost || '—'}
                        </td>
                        <td className="py-3 px-4 align-top text-right no-print">
                          {(canHandlePayments || canApprovePayments) && (
                            <button
                              type="button"
                              onClick={() => openPaymentModal(r)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>
                                {ms === 'Pending Accountant Approval' && canApprovePayments
                                  ? t(lang, 'ගණකාධිකාරී අනුමැතිය', 'Approve / Return', 'அனுமதி / திருப்பு')
                                  : t(lang, 'ගෙවීම් විස්තර / යොමු කරන්න', 'Enter Payment', 'கொடுப்பனவு உள்ளீடு')}
                              </span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: NIC SEARCH CATEGORY & ACCOUNTS PAYMENT ACCESS MANAGER */}
      {activeTab === 'access_control' && canManageAccess && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
                <span>
                  {t(
                    lang,
                    'NIC අංකයෙන් සොයා නඩත්තු වර්ග සහ ගිණුම් ගෙවීම් ප්‍රවේශ ලබා දීම',
                    'NIC Search — Maintenance Category & Accounts Payment Access',
                    'NIC தேடல் — பராமரிப்பு வகை மற்றும் கொடுப்பனவு அணுகல்'
                  )}
                </span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {t(
                  lang,
                  'ගොඩනැගිලි, පරිගණක, වාහන වැනි වර්ග සඳහා නම් කරන නිලධාරීන් NIC අංකයෙන් සොයා තෝරන්න. ගිණුම් අංශ ගෙවීම් නිලධාරීන් සහ ගණකාධිකාරී අනුමත කිරීම් විධායක/පරිපාලක මට්ටමින් ලබා දිය හැක.',
                  'Search any active officer by NIC to grant category-specific maintenance permissions. Executives/Admins can also assign Accounts Payment Officer & Accountant Approver access.',
                  'NIC மூலம் அதிகாரியைத் தேடி பராமரிப்புப் பிரிவுகளையும் கணக்கு கொடுப்பனவு அனுமதிகளையும் வழங்கவும்.'
                )}
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={nicSearch}
                onChange={(e) => setNicSearch(e.target.value)}
                placeholder={t(lang, 'NIC අංකය, නම හෝ තනතුර ඇතුළත් කරන්න...', 'Search by NIC, name, or designation...', 'NIC / பெயர் தேடுக...')}
                className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs font-semibold"
              />
            </div>
          </div>

          <div className="space-y-3">
            {nicFilteredStaff.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                {t(lang, 'ගැලපෙන නිලධාරීන් හමු නොවීය.', 'No matching active officers found.', 'உத்தியோகத்தர்கள் இல்லை.')}
              </p>
            ) : (
              nicFilteredStaff.map((staff) => {
                const isExec = isExecutiveRole(staff.role);
                const editableCats = canEditTargetStaffCategories(staff);
                const currentCats = Array.isArray(staff.maintenanceCategories)
                  ? staff.maintenanceCategories
                  : [];
                const isBusy = accessBusyUid === staff.uid;
                const isAcc = isAccountsBranchStaff(staff);

                return (
                  <div
                    key={staff.uid}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-extrabold text-slate-950 dark:text-white">
                          {staff.displayName}
                          <span className="ml-2 text-[11px] font-mono-tabular font-bold text-indigo-700 dark:text-indigo-300">
                            NIC: {staff.nic || 'N/A'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {staff.designation} · {staff.staffDivision || STAFF_ROLE_LABELS[staff.role]?.[lang]}
                        </p>
                      </div>

                      {/* Accounts Branch Payment Roles (Admin / Exec only) */}
                      {!isExec && isExecutiveOversight && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleTogglePaymentRole(staff, 'canHandleMaintenancePayments')
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                              staff.canHandleMaintenancePayments
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {staff.canHandleMaintenancePayments && <Check className="w-3 h-3" />}
                            <span>
                              {t(
                                lang,
                                isAcc ? 'ගිණුම් නඩත්තු ගෙවීම් නිලධාරී' : '+ නඩත්තු ගෙවීම් නිලධාරී',
                                isAcc ? 'Accounts Payment Officer' : '+ Payment Officer',
                                'கொடுப்பனவு அதிகாரி'
                              )}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleTogglePaymentRole(staff, 'canApproveMaintenancePayments')
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                              staff.canApproveMaintenancePayments
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {staff.canApproveMaintenancePayments && <Check className="w-3 h-3" />}
                            <span>
                              {t(
                                lang,
                                'ගණකාධිකාරී අනුමත කිරීමේ බලය',
                                'Accountant Approver',
                                'கணக்காளர் அனுமதி'
                              )}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>

                    {isExec ? (
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {t(
                          lang,
                          'විධායක / පරිපාලන භූමිකාව නිසා සියලු නඩත්තු වර්ග සහ අනුමැතිය සඳහා පූර්ණ ප්‍රවේශය ඇත.',
                          'Executive / Admin role automatically holds full maintenance & approval access.',
                          'நிர்வாகப் பங்கு தானாகவே முழு அணுகலைக் கொண்டுள்ளது.'
                        )}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {t(
                            lang,
                            'නඩත්තු කටයුතු කළ හැකි වර්ග නම් කරන්න (Categories):',
                            'Nominated Maintenance Categories:',
                            'நியமிக்கப்பட்ட பராமரிப்பு வகைகள்:'
                          )}
                          {!editableCats && (
                            <span className="ml-2 text-amber-700 dark:text-amber-300 font-normal">
                              (
                              {t(
                                lang,
                                'අංශ ප්‍රධානීන්ට තම අංශයේ නිලධාරීන් පමණක් නම් කළ හැක',
                                'Section Heads may only edit officers within their own branch',
                                'பிரிவுத் தலைவர்கள் தங்கள் பிரிவு அதிகாரிகளை மட்டுமே திருத்தலாம்'
                              )}
                              )
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {INVENTORY_CATEGORY_CATALOG.map((cat) => {
                            const active = currentCats.includes(cat.value);
                            return (
                              <button
                                key={cat.value}
                                type="button"
                                disabled={isBusy || !editableCats}
                                onClick={() => handleToggleMaintenanceCategory(staff, cat.value)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                                  active
                                    ? 'bg-indigo-700 text-white border-indigo-700'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                {active ? '✓ ' : '+ '}
                                {cat[lang]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 5: REPORTS & EXPORT */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-950 dark:text-white">
                {t(lang, 'අංශ හා වර්ග අනුව නඩත්තු සාරාංශ වාර්තා', 'Maintenance Summary by Branch & Category', 'பிரிவு & வகை வாரியான பராமரிப்பு அறிக்கை')}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {t(lang, 'Excel, Word හෝ Print ලෙස වාර්තා බාගත කරන්න.', 'Export filtered register to Excel, Word, or Print.', 'Excel / Word பதிவிறக்கவும்.')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleExportWord}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Word (.doc)</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t(lang, 'මුද්‍රණය (Print)', 'Print', 'அச்சிடு')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <span>{t(lang, 'අංශ අනුව නඩත්තු ඉල්ලීම්', 'By Branch / Division', 'பிரிவு வாரியாக')}</span>
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {branchSummary.map((row) => (
                  <div key={row.branch} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {getBranchLabel(row.branch, lang)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {t(lang, `පොරොත්තු: ${row.pending}`, `Pending: ${row.pending}`, `நிலுவை: ${row.pending}`)}
                      </p>
                    </div>
                    <div className="text-right font-mono-tabular shrink-0">
                      <p className="font-extrabold text-slate-950 dark:text-white">{row.total}</p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        LKR {row.approvedLkr.toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
                {branchSummary.length === 0 && (
                  <p className="text-slate-500 py-4 text-center">{t(lang, 'දත්ත නොමැත.', 'No records.', 'பதிவுகள் இல்லை.')}</p>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <span>{t(lang, 'වර්ග 11 අනුව නඩත්තු සාරාංශය', 'By Inventory Category (All 11)', '11 வகை வாரியாக')}</span>
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {categorySummary.map((row) => (
                  <div key={row.value} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{row.label}</span>
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
                      <strong>{row.count}</strong> · LKR {row.totalLkr.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TECHNICAL ACTION / UPDATE STATUS */}
      {actionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm no-print">
          <form
            onSubmit={handleSaveTechnicalAction}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto space-y-4 text-xs"
          >
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                  {actionTarget.titleOrItem}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {getInventoryCategoryLabel(
                    actionTarget.fields?.category || actionTarget.subCategory || '',
                    lang
                  )}{' '}
                  · {getBranchLabel(actionTarget.divisionName, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!canActionRecord(actionTarget) && (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 p-3 text-amber-950 dark:text-amber-100 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {t(
                    lang,
                    'මෙම වර්ගයේ නඩත්තු කටයුතු සංස්කරණය කළ හැක්කේ අංශ ප්‍රධානී හෝ මෙම වර්ගය සඳහා NIC මඟින් නම් කළ නිලධාරියෙකුට පමණි.',
                    'Only a Branch/Section Head or an officer nominated via NIC for this category may update this request.',
                    'பிரிவுத் தலைவர் அல்லது NIC மூலம் நியமிக்கப்பட்ட அதிகாரி மட்டுமே இதைத் திருத்த முடியும்.'
                  )}
                </span>
              </div>
            )}

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 space-y-1.5">
              <p className="font-bold text-slate-700 dark:text-slate-300">
                {t(lang, 'වාර්තා කළ ගැටලුව:', 'Reported Issue:', 'விபரம்:')}
              </p>
              <p className="text-slate-900 dark:text-white whitespace-pre-wrap">
                {actionTarget.fields?.issueDescription || '—'}
              </p>
              {(actionTarget.fields?.faultSubType ||
                actionTarget.fields?.locationRoom ||
                actionTarget.fields?.vehicleRegNo ||
                actionTarget.fields?.brandModel ||
                actionTarget.fields?.serialNo) && (
                <div className="flex flex-wrap gap-1.5 pt-1 text-[10px]">
                  {actionTarget.fields?.faultSubType && (
                    <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-bold">
                      {pickOptionLabel(
                        getMaintenanceCategorySpec(actionTarget.fields?.category || actionTarget.subCategory || '').faultSubTypeOptions,
                        actionTarget.fields.faultSubType,
                        lang
                      )}
                    </span>
                  )}
                  {actionTarget.fields?.locationRoom && (
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      📍 {actionTarget.fields.locationRoom}
                    </span>
                  )}
                  {actionTarget.fields?.vehicleRegNo && (
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-tabular">
                      🚗 {actionTarget.fields.vehicleRegNo} {actionTarget.fields?.vehicleMileage ? `(${actionTarget.fields.vehicleMileage} km)` : ''}
                    </span>
                  )}
                  {actionTarget.fields?.brandModel && (
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      {actionTarget.fields.brandModel}
                    </span>
                  )}
                  {actionTarget.fields?.serialNo && (
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono-tabular">
                      S/N: {actionTarget.fields.serialNo}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'නඩත්තු තත්ත්වය', 'Maintenance Status', 'நிலை')}
                </label>
                <select
                  disabled={!canActionRecord(actionTarget)}
                  value={actStatus}
                  onChange={(e) => setActStatus(e.target.value as MaintenanceStatusValue)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                >
                  {MAINTENANCE_STATUS_CATALOG.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'සැපයුම්කරු / කාර්මිකයා', 'Vendor / Technician', 'விற்பனையாளர் / தொழில்நுட்பர்')}
                </label>
                <input
                  type="text"
                  disabled={!canActionRecord(actionTarget)}
                  value={actVendor}
                  onChange={(e) => setActVendor(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(
                    lang,
                    canEnterEstCost ? 'ඇස්තමේන්තු මුදල (රු.)' : 'ඇස්තමේන්තු මුදල (ගිණුම් අංශයට පමණි)',
                    canEnterEstCost ? 'Estimated Cost (LKR)' : 'Estimated Cost (Accounts Only)',
                    'மதிப்பீடு (LKR)'
                  )}
                </label>
                <input
                  type="text"
                  disabled={!canEnterEstCost}
                  value={actEstCost}
                  onChange={(e) => setActEstCost(e.target.value)}
                  placeholder={canEnterEstCost ? '0' : t(lang, 'ගිණුම් අංශය විසින් ඇතුළත් කරයි', 'Entered by Accounts Branch', 'கணக்குப் பிரிவு மட்டும்')}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular disabled:opacity-70"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'සත්‍ය වියදම (රු.)', 'Actual Cost (LKR)', 'உண்மையான செலவு (LKR)')}
                </label>
                <input
                  type="text"
                  disabled={!canActionRecord(actionTarget)}
                  value={actActualCost}
                  onChange={(e) => setActActualCost(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'නිම කළ දිනය', 'Completion Date', 'நிறைவு தேதி')}
                </label>
                <input
                  type="date"
                  disabled={!canActionRecord(actionTarget)}
                  value={actCompletionDate}
                  onChange={(e) => setActCompletionDate(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'පවරන නිලධාරියා', 'Assigned Officer', 'பொறுப்பு அதிகாரி')}
                </label>
                <select
                  disabled={!canActionRecord(actionTarget)}
                  value={actAssignedUid}
                  onChange={(e) => setActAssignedUid(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                >
                  <option value="">{t(lang, '-- අංශ ප්‍රධානී / පොදු --', '-- Section Head / Queue --', '-- பொது வரிசை --')}</option>
                  {getEligibleOfficersForCategory(
                    actionTarget.fields?.category || actionTarget.subCategory || ''
                  ).map((off) => (
                    <option key={off.uid} value={off.uid}>
                      {off.displayName} ({off.nic || 'NIC —'})
                    </option>
                  ))}
                </select>
              </div>

              {actStatus === 'Completed' &&
                (actionTarget.linkedSourceId || actionTarget.fields?.sourceInventoryId) && (
                  <div className="sm:col-span-2 rounded-xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3 py-2">
                    <label className="inline-flex items-center gap-2 text-[11px] font-bold text-teal-900 dark:text-teal-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={actRestoreInventory}
                        onChange={(e) => setActRestoreInventory(e.target.checked)}
                        className="rounded border-teal-400"
                      />
                      <span>
                        {t(
                          lang,
                          "සම්බන්ධිත ඉන්වෙන්ටරි භාණ්ඩය නැවත 'භාවිතයේ පවතී (In Use)' ලෙස යාවත්කාලීන කරන්න",
                          "Automatically restore linked Inventory asset status back to 'In Use'",
                          "இணைக்கப்பட்ட சொத்தின் நிலையை மீண்டும் 'பயன்பாட்டில் உள்ளது' என மாற்றுக"
                        )}
                      </span>
                    </label>
                  </div>
                )}

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'තාක්ෂණික / ක්‍රියාමාර්ග සටහන්', 'Technical / Action Notes', 'நடவடிக்கை குறிப்புகள்')}
                </label>
                <textarea
                  rows={3}
                  disabled={!canActionRecord(actionTarget)}
                  value={actTechNote}
                  onChange={(e) => setActTechNote(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              {canActionRecord(actionTarget) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setActStatus('Sent to Accounts');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t(lang, 'ගිණුම් අංශයට යොමු කිරීම තෝරන්න', 'Mark Ready for Accounts', 'கணக்குப் பிரிவுக்கு அனுப்பு')}</span>
                </button>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setActionTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
                >
                  {t(lang, 'වසන්න', 'Close', 'மூடு')}
                </button>
                {canActionRecord(actionTarget) && (
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    {busy ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'වෙනස්කම් සුරකින්න', 'Save Update', 'சேமி')}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ACCOUNTS PAYMENT ENTRY & ACCOUNTANT APPROVAL */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm no-print">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-purple-700 dark:text-purple-400" />
                  <span>{t(lang, 'ගිණුම් අංශ ගෙවීම් සහ ගණකාධිකාරී අනුමැතිය', 'Accounts Payment & Accountant Approval', 'கணக்கு கொடுப்பனவு & கணக்காளர் அனுமதி')}</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {payTarget.titleOrItem} · {getBranchLabel(payTarget.divisionName, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-purple-900 dark:text-purple-200 mb-1">
                  {t(lang, 'ඇස්තමේන්තුගත වියදම (රු. LKR)', 'Estimated Cost (LKR)', 'மதிப்பீட்டுச் செலவு (LKR)')}
                </label>
                <input
                  type="text"
                  disabled={!canHandlePayments && !canApprovePayments && !canEnterEstCost}
                  value={payEstCost}
                  onChange={(e) => setPayEstCost(e.target.value)}
                  placeholder="0"
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'වවුචර් අංකය (Voucher No.) *', 'Voucher No. *', 'வவுச்சர் எண் *')}
                </label>
                <input
                  type="text"
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payVoucherNo}
                  onChange={(e) => setPayVoucherNo(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ඉන්වොයිස් / බිල්පත් අංකය', 'Invoice / Bill No.', 'விலைப்பட்டியல் எண்')}
                </label>
                <input
                  type="text"
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payInvoiceNo}
                  onChange={(e) => setPayInvoiceNo(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ගෙවීම් ලබන්නා / ආයතනය', 'Payee / Vendor Name', 'பெறுநர் பெயர்')}
                </label>
                <input
                  type="text"
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payPayeeName}
                  onChange={(e) => setPayPayeeName(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ගෙවීම් මුදල (රු. LKR) *', 'Payment Amount (LKR) *', 'கொடுப்பனவுத் தொகை (LKR) *')}
                </label>
                <input
                  type="text"
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ගෙවීම් ක්‍රමය', 'Payment Method', 'கொடுப்பனவு முறை')}
                </label>
                <select
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                >
                  {PAYMENT_METHOD_CATALOG.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'චෙක්පත් / GovPay යොමු අංකය', 'Cheque / GovPay Ref. No.', 'காசோலை / குறிப்பு எண்')}
                </label>
                <input
                  type="text"
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payRefNo}
                  onChange={(e) => setPayRefNo(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ගෙවීම් දිනය', 'Payment Date', 'கொடுப்பனவு தேதி')}
                </label>
                <input
                  type="date"
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ගිණුම් අංශ ගෙවීම් නිලධාරී සටහන', 'Accounts Officer Remarks', 'கணக்கு அதிகாரி குறிப்பு')}
                </label>
                <textarea
                  rows={2}
                  disabled={!canHandlePayments && !canApprovePayments}
                  value={payAccountsRemarks}
                  onChange={(e) => setPayAccountsRemarks(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>

              {canApprovePayments && (
                <div className="sm:col-span-2">
                  <label className="block font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                    {t(lang, 'ගණකාධිකාරී අනුමත කිරීමේ සටහන', 'Accountant Approval Remarks', 'கணக்காளர் அனுமதி குறிப்பு')}
                  </label>
                  <textarea
                    rows={2}
                    value={payAccountantRemarks}
                    onChange={(e) => setPayAccountantRemarks(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                {t(lang, 'වසන්න', 'Close', 'மூடு')}
              </button>

              {canHandlePayments && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => savePaymentWorkflow('Pending Accountant Approval')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {t(
                      lang,
                      'ගණකාධිකාරී අනුමැතියට යොමු කරන්න',
                      'Submit to Accountant for Approval',
                      'கணக்காளர் அனுமதிக்கு அனுப்பு'
                    )}
                  </span>
                </button>
              )}

              {canApprovePayments && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => savePaymentWorkflow('Returned')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t(lang, 'ආපසු හරවන්න', 'Return', 'திருப்பி அனுப்பு')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => savePaymentWorkflow('Payment Approved')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t(lang, 'ගෙවීම අනුමත කරන්න', 'Approve Payment', 'கொடுப்பனவை அனுமதி')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => savePaymentWorkflow('Completed')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{t(lang, 'සම්පූර්ණ ලෙස සලකුණු කරන්න', 'Mark Completed', 'நிறைவடைந்தது')}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title={t(lang, 'නඩත්තු වාර්තාව මකන්නද?', 'Delete Maintenance Record?', 'பதிவை நீக்கவா?')}
          description={t(
            lang,
            `"${deleteTarget.titleOrItem}" මකා දැමීම ස්ථිරය.`,
            `Deleting "${deleteTarget.titleOrItem}" is permanent.`,
            `"${deleteTarget.titleOrItem}" நிரந்தரமாக நீக்கப்படும்.`
          )}
          confirmLabel={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
          cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
          variant="danger"
          lang={lang}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={async () => {
            if (!deleteTarget) return;
            await deleteGovernancePlan(deleteTarget.id);
            setDeleteTarget(null);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
};
