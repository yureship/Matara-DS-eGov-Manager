import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Users,
  CalendarPlus,
  Sliders,
  Trash2,
  Shield,
  CheckCircle2,
  AlertCircle,
  Download,
  RefreshCw,
  Search,
  Pencil,
  Check,
  Printer,
  FilePlus2,
  History,
  UserCog,
  Building2,
  Plus,
  FileDown,
  StickyNote,
  Upload,
  KeyRound,
  Paperclip,
  X,
  FileSpreadsheet,
  ClipboardCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { downloadFullLeaveBackupXlsx } from '../lib/excelBackup.ts';
import { formatFileSize, prepareDutyLetterFile } from '../lib/fileAttachment.ts';
import { pickLang, t, trText, type Lang } from '../lib/i18n.ts';
import {
  downloadLeaveOfficerGuideDocx,
  downloadSystemAdminGuideDocx,
} from '../lib/userGuideExport.ts';
import {
  WEEKDAY_OPTIONS,
  addCalendarDays,
  calculateWorkingDays,
  getDefaultPastYearBalance,
  getLastLeaveDateBeforeReturn,
  getPastYearsList,
  getWeekdayLabel,
  isWeekendHolidayLeaveEligible,
  matchesAssignedDesignation,
  requiresGnDivision,
  resolveFingerprintPolicy,
  splitMonthsAndDays,
} from '../lib/leaveRules.ts';
import type {
  AppointmentType,
  AuditLogEntry,
  CircularRules,
  DivisionName,
  FieldDutyEntry,
  FingerprintPolicyMode,
  HolidayEntry,
  LeaveRequest,
  LeaveType,
  OrgCatalogs,
  StaffUser,
  UserRole,
  WorkStationType,
} from '../types/leave.ts';
import { LeaveReportsTab } from './LeaveReportsTab.tsx';
import { StaffLeaveLookupTab } from './StaffLeaveLookupTab.tsx';
import { Podu190Modal } from './Podu190Modal.tsx';
import { BulkPodu190Modal } from './BulkPodu190Modal.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import {
  CANONICAL_BRANCHES_10,
  isCanonicalLeaveDivision,
  type CanonicalBranchKey,
} from '../../../utils/canonicalBranches';

interface AdminConsoleProps {
  currentUser: StaffUser;
  users: StaffUser[];
  requests: LeaveRequest[];
  fieldDuties?: FieldDutyEntry[];
  holidays: HolidayEntry[];
  rules: CircularRules;
  catalogs: OrgCatalogs;
  auditLogs: AuditLogEntry[];
  lang?: Lang;
  onRefresh: () => void;
  onAssignStaffBranch?: (userIdOrNic: string, branchKey: CanonicalBranchKey) => Promise<void>;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  currentUser,
  users,
  requests,
  fieldDuties = [],
  holidays,
  rules,
  catalogs,
  auditLogs,
  lang = 'en',
  onRefresh,
  onAssignStaffBranch,
}) => {
  const canManageUsers = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'SYSTEM_ADMIN';
  // Manual entry, prior-year history import, and balance adjustments are strictly Leave Officer duties
  const canAdjustBalance = currentUser.role === 'LEAVE_OFFICER';
  const canEditStaffId =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'LEAVE_OFFICER';

  const [tab, setTab] = useState<
    'users' | 'staff-lookup' | 'catalogs' | 'reports' | 'holidays' | 'rules' | 'audit'
  >(canEditStaffId ? 'users' : 'audit');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [staffSearch, setStaffSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<string>('ALL');
  const [assignBranchDraft, setAssignBranchDraft] = useState<Record<string, CanonicalBranchKey>>({});
  const [assignBusyId, setAssignBusyId] = useState<string | null>(null);

  // Inline Staff ID editor state
  const [editingStaffIdUserId, setEditingStaffIdUserId] = useState<string | null>(null);
  const [staffIdDraft, setStaffIdDraft] = useState('');

  // Confirmation modals for System Admin transfer & normal user removal
  const [transferTarget, setTransferTarget] = useState<StaffUser | null>(null);
  const [removeTarget, setRemoveTarget] = useState<StaffUser | null>(null);

  // Leave Officer Designation Scope modal
  const [scopeTarget, setScopeTarget] = useState<StaffUser | null>(null);
  const [scopeDesignations, setScopeDesignations] = useState<string[]>([]);

  // Edit Division / GN Division / Designation / Appointment Date / Optional Staff ID & Fingerprint ID modal
  const [editOrgTarget, setEditOrgTarget] = useState<StaffUser | null>(null);
  const [editDiv, setEditDiv] = useState('');
  const [editGnDiv, setEditGnDiv] = useState('');
  const [editWorkStation, setEditWorkStation] = useState<WorkStationType | ''>('');
  const [editFpPolicy, setEditFpPolicy] = useState<FingerprintPolicyMode | ''>('');
  const [editFpRequiredDay, setEditFpRequiredDay] = useState<number>(1);
  const [editDesig, setEditDesig] = useState('');
  const [editApptDate, setEditApptDate] = useState('');
  const [editEmpCodeDraft, setEditEmpCodeDraft] = useState('');
  const [editFingerprintIdDraft, setEditFingerprintIdDraft] = useState('');

  // Workflow Officer Roles & Fingerprint ID Appointment modal (Super Admin & System Admin)
  const [workflowTarget, setWorkflowTarget] = useState<StaffUser | null>(null);
  const [wfIsClaim, setWfIsClaim] = useState(false);
  const [wfIsFinancial, setWfIsFinancial] = useState(false);
  const [wfIsPayApprove, setWfIsPayApprove] = useState(false);
  const [wfIsAccounts, setWfIsAccounts] = useState(false);
  const [wfIsAccountant, setWfIsAccountant] = useState(false);
  const [wfFingerprintId, setWfFingerprintId] = useState('');
  const [wfWorkStation, setWfWorkStation] = useState<WorkStationType | ''>('');
  const [wfFpPolicy, setWfFpPolicy] = useState<FingerprintPolicyMode | ''>('');
  const [wfFpRequiredDay, setWfFpRequiredDay] = useState<number>(1);
  const [wfBusy, setWfBusy] = useState(false);

  // Admin Reset / Change Officer Password modal
  const [resetPwTarget, setResetPwTarget] = useState<StaffUser | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [resetPwConfirm, setResetPwConfirm] = useState('');
  const [resetPwMustChange, setResetPwMustChange] = useState(true);
  const [resetPwBusy, setResetPwBusy] = useState(false);

  // Catalog additions state
  const [newCatalogDiv, setNewCatalogDiv] = useState('');
  const [newCatalogDesig, setNewCatalogDesig] = useState('');
  const [newCatalogGn, setNewCatalogGn] = useState('');

  // Podu 190 Printable Register Modals
  const [poduOfficer, setPoduOfficer] = useState<StaffUser | null>(null);
  const [showBulkPodu190, setShowBulkPodu190] = useState(false);

  // Podu 190 Year-Specific Special Note modal (Leave Officer only)
  const [noteTarget, setNoteTarget] = useState<StaffUser | null>(null);
  const [noteYear, setNoteYear] = useState<number>(() => new Date().getFullYear());
  const [noteDraft, setNoteDraft] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const activePoduOfficer = useMemo(
    () => (poduOfficer ? users.find((u) => u.id === poduOfficer.id) || poduOfficer : null),
    [poduOfficer, users]
  );

  // Add user modal state
  const [showAddUser, setShowAddUser] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newNic, setNewNic] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmpCode, setNewEmpCode] = useState('');
  const [newFingerprintId, setNewFingerprintId] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newDivision, setNewDivision] = useState<DivisionName>(CANONICAL_BRANCHES_10[0].leaveLabel);
  const [newGnDivision, setNewGnDivision] = useState('');
  const [newWorkStation, setNewWorkStation] = useState<WorkStationType | ''>('');
  const [newFpPolicy, setNewFpPolicy] = useState<FingerprintPolicyMode | ''>('');
  const [newFpRequiredDay, setNewFpRequiredDay] = useState<number>(1);
  const [newRole, setNewRole] = useState<UserRole>('USER');
  const [newIsClaimOfficer, setNewIsClaimOfficer] = useState(false);
  const [newIsFinancialOfficer, setNewIsFinancialOfficer] = useState(false);
  const [newIsPayApproveOfficer, setNewIsPayApproveOfficer] = useState(false);
  const [newIsAccountsBranchOfficer, setNewIsAccountsBranchOfficer] = useState(false);
  const [newIsAccountant, setNewIsAccountant] = useState(false);
  const [newAssignedDesignations, setNewAssignedDesignations] = useState<string[]>([]);
  const [newAppointment, setNewAppointment] = useState<AppointmentType>('PERMANENT');
  const [newApptDate, setNewApptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newCarriedForward, setNewCarriedForward] = useState(0);
  const [newPassword, setNewPassword] = useState('Leave@2026');

  // Balance adjustment modal (all leave categories)
  const [adjustTarget, setAdjustTarget] = useState<StaffUser | null>(null);
  const [adjCasualAlloc, setAdjCasualAlloc] = useState(21);
  const [adjCasualUsed, setAdjCasualUsed] = useState(0);
  const [adjVacAlloc, setAdjVacAlloc] = useState(24);
  const [adjVacCF, setAdjVacCF] = useState(0);
  const [adjVacUsed, setAdjVacUsed] = useState(0);
  const [adjMedAlloc, setAdjMedAlloc] = useState(21);
  const [adjMedUsed, setAdjMedUsed] = useState(0);
  const [adjDutyUsed, setAdjDutyUsed] = useState(0);
  const [adjNoPayUsed, setAdjNoPayUsed] = useState(0);
  const [adjSpecialUsed, setAdjSpecialUsed] = useState(0);
  const [adjReason, setAdjReason] = useState('');

  // Manual Final Leave Entry modal (Leave Officer / Super Admin)
  const [showManualLeave, setShowManualLeave] = useState(false);
  const [manStaffId, setManStaffId] = useState('');
  const [manLeaveType, setManLeaveType] = useState<LeaveType>('CASUAL');
  const [manStartDate, setManStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manReturnDate, setManReturnDate] = useState(() =>
    addCalendarDays(new Date().toISOString().slice(0, 10), 1)
  );
  const [manWorkingDays, setManWorkingDays] = useState(1);
  const [manBalanceImpact, setManBalanceImpact] = useState<'VACATION' | 'NO_PAY'>('VACATION');
  const [manLapsedYear, setManLapsedYear] = useState(() => String(new Date().getFullYear() - 1));
  const [manMonths, setManMonths] = useState(0);
  const [manDays, setManDays] = useState(1);
  const [manDeduct, setManDeduct] = useState(true);
  const [manDutyLetterName, setManDutyLetterName] = useState('');
  const [manDutyLetterSize, setManDutyLetterSize] = useState<number | undefined>(undefined);
  const [manDutyLetterDataUrl, setManDutyLetterDataUrl] = useState('');
  const [manDutyLetterBusy, setManDutyLetterBusy] = useState(false);
  const [manMedicalCertRef, setManMedicalCertRef] = useState('');
  const [manMedLetterName, setManMedLetterName] = useState('');
  const [manMedLetterSize, setManMedLetterSize] = useState<number | undefined>(undefined);
  const [manMedLetterDataUrl, setManMedLetterDataUrl] = useState('');
  const [manMedLetterBusy, setManMedLetterBusy] = useState(false);
  const [manReason, setManReason] = useState('');

  // Dedicated Lieu Leave (හිලව් නිවාඩු) Manual Entry modal (Leave Officer direct entry — no Super Admin approval needed)
  const [showLieuModal, setShowLieuModal] = useState(false);
  const [lieuStaffId, setLieuStaffId] = useState('');
  const [lieuDutyDate, setLieuDutyDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lieuStartDate, setLieuStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lieuReturnDate, setLieuReturnDate] = useState(() =>
    addCalendarDays(new Date().toISOString().slice(0, 10), 1)
  );
  const [lieuWorkingDays, setLieuWorkingDays] = useState(1);
  const [lieuDeduct, setLieuDeduct] = useState(true);
  const [lieuNote, setLieuNote] = useState('');
  const [lieuBusy, setLieuBusy] = useState(false);

  // Past-Year Bulk History Import state (Leave Officer)
  const [showBulkHistory, setShowBulkHistory] = useState(false);
  const [histMode, setHistMode] = useState<'PAST_BALANCES' | 'ROWS'>('PAST_BALANCES');
  const [past5Paste, setPast5Paste] = useState('');
  const [past5Records, setPast5Records] = useState<
    {
      identifier: string;
      fullName?: string;
      yearBalances: Record<string, { casualUsed: number; vacationUsed: number }>;
    }[]
  >([]);
  const [histPaste, setHistPaste] = useState('');
  const [histRows, setHistRows] = useState<
    {
      employeeCode: string;
      leaveType: string;
      startDate: string;
      endDate: string;
      workingDays: number;
      balanceImpact?: 'VACATION' | 'NO_PAY';
      durationMonths?: number;
      durationDays?: number;
      reason: string;
    }[]
  >([]);
  const [histDeductCurrent, setHistDeductCurrent] = useState(false);
  const [histBusy, setHistBusy] = useState(false);

  // Holiday form
  const [holDate, setHolDate] = useState('');
  const [holName, setHolName] = useState('');
  const [holNameSi, setHolNameSi] = useState('');
  const [holCategory, setHolCategory] = useState<'POYA' | 'PUBLIC' | 'MERCANTILE'>('PUBLIC');

  // Rules form
  const [rulesDraft, setRulesDraft] = useState<CircularRules>(rules);

  // Bulk Import modal state
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [bulkRows, setBulkRows] = useState<
    {
      fullName: string;
      designation: string;
      nic: string;
      email: string;
      division: DivisionName;
      gnDivision?: string;
      workStation?: WorkStationType;
      role: UserRole;
      appointmentType: AppointmentType;
    }[]
  >([]);
  const [bulkTempPassword, setBulkTempPassword] = useState('Leave@2026');
  const [bulkRandomPw, setBulkRandomPw] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkResult, setBulkResult] = useState<{
    createdCount: number;
    skipped: { row: number; name: string; nic: string; reason: string }[];
    credentials: { employeeCode: string; fullName: string; nic: string; role: UserRole; tempPassword: string }[];
  } | null>(null);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: {
          email: newEmail,
          fullName: newName,
          nic: newRole === 'SUPER_ADMIN' ? '' : newNic,
          username: newUsername.trim() || undefined,
          employeeCode: newRole === 'SUPER_ADMIN' ? '' : newEmpCode,
          fingerprintId: newRole === 'SUPER_ADMIN' ? '' : newFingerprintId.trim(),
          designation: newDesignation,
          division: newDivision,
          gnDivision: newGnDivision.trim() || undefined,
          workStation: newRole === 'SUPER_ADMIN' ? undefined : newWorkStation || undefined,
          fingerprintPolicy: newRole === 'SUPER_ADMIN' ? undefined : newFpPolicy || undefined,
          fingerprintRequiredDay:
            newRole !== 'SUPER_ADMIN' && newFpPolicy === 'WEEKLY_DAY' ? newFpRequiredDay : undefined,
          role: newRole,
          isClaimOfficer: newRole !== 'SUPER_ADMIN' && newIsClaimOfficer,
          isFinancialOfficer: newRole !== 'SUPER_ADMIN' && newIsFinancialOfficer,
          isPayApproveOfficer: newRole !== 'SUPER_ADMIN' && newIsPayApproveOfficer,
          isAccountsBranchOfficer: newRole !== 'SUPER_ADMIN' && newIsAccountsBranchOfficer,
          isAccountant: newRole !== 'SUPER_ADMIN' && newIsAccountant,
          assignedDesignations: newRole === 'LEAVE_OFFICER' ? newAssignedDesignations : undefined,
          appointmentType: newAppointment,
          appointmentDate: newApptDate,
          carriedForward: Number(newCarriedForward) || 0,
          password: newPassword,
        },
      });
      setShowAddUser(false);
      setNewEmail('');
      setNewName('');
      setNewNic('');
      setNewUsername('');
      setNewEmpCode('');
      setNewFingerprintId('');
      setNewDesignation('');
      setNewGnDivision('');
      setNewWorkStation('');
      setNewFpPolicy('');
      setNewFpRequiredDay(rules.prajaFingerprintDayOfWeek ?? 1);
      setNewIsClaimOfficer(false);
      setNewIsFinancialOfficer(false);
      setNewIsPayApproveOfficer(false);
      setNewIsAccountsBranchOfficer(false);
      setNewIsAccountant(false);
      setNewAssignedDesignations([]);
      setNewApptDate(new Date().toISOString().slice(0, 10));
      setNewPassword('Leave@2026');
      setFeedback({ type: 'ok', text: 'Officer account provisioned successfully.' });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create officer' });
    }
  };

  const scopedUsersForLeaveOfficer = useMemo(() => {
    if (currentUser.role !== 'LEAVE_OFFICER') return users;
    return users.filter(
      (u) => u.role !== 'SUPER_ADMIN' && matchesAssignedDesignation(currentUser, u.designation)
    );
  }, [users, currentUser]);

  const unassignedUsers = useMemo(() => {
    return users.filter((u) => !isCanonicalLeaveDivision(u.division));
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (divisionFilter === '__UNASSIGNED__') {
        if (isCanonicalLeaveDivision(u.division)) return false;
      } else if (divisionFilter !== 'ALL' && u.division !== divisionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.employeeCode.toLowerCase().includes(q) ||
        (u.fingerprintId || '').toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.nic || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        u.designation.toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q) ||
        (u.gnDivision || '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [users, staffSearch, divisionFilter]);

  const past5Years = useMemo(() => getPastYearsList(new Date().getFullYear(), 5), []);

  const manualMatchedOfficer = useMemo(() => {
    const q = manStaffId.trim().replace(/\s+/g, '').toUpperCase();
    if (!q) return undefined;
    return users.find(
      (u) =>
        (u.nic && u.nic.replace(/\s+/g, '').toUpperCase() === q) ||
        (u.employeeCode && u.employeeCode.replace(/\s+/g, '').toUpperCase() === q)
    );
  }, [users, manStaffId]);

  const lieuMatchedOfficer = useMemo(() => {
    const q = lieuStaffId.trim().replace(/\s+/g, '').toUpperCase();
    if (!q) return undefined;
    return users.find(
      (u) =>
        (u.nic && u.nic.replace(/\s+/g, '').toUpperCase() === q) ||
        (u.employeeCode && u.employeeCode.replace(/\s+/g, '').toUpperCase() === q)
    );
  }, [users, lieuStaffId]);

  const handleSaveStaffId = async (target: StaffUser) => {
    const trimmed = staffIdDraft.trim().toUpperCase();
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${target.id}`, {
        method: 'PATCH',
        body: { employeeCode: trimmed },
      });
      setEditingStaffIdUserId(null);
      setFeedback({
        type: 'ok',
        text: trimmed
          ? `Staff ID updated to ${trimmed} for ${target.fullName}.`
          : `Staff ID cleared for ${target.fullName}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Staff ID update failed' });
    }
  };

  const handleConfirmAppointSystemAdmin = async () => {
    if (!transferTarget) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{ deactivatedAdmins: string[] }>(
        `/api/users/${transferTarget.id}/appoint-system-admin`,
        { method: 'POST' }
      );
      const prevNote =
        res.deactivatedAdmins.length > 0
          ? ` Previous System Admin inactivated: ${res.deactivatedAdmins.join(', ')}.`
          : '';
      setFeedback({
        type: 'ok',
        text: `${transferTarget.fullName} (${transferTarget.employeeCode || transferTarget.nic}) appointed as System Admin.${prevNote}`,
      });
      setTransferTarget(null);
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'System Admin transfer failed' });
      setTransferTarget(null);
    }
  };

  const handleConfirmRemoveUser = async () => {
    if (!removeTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${removeTarget.id}`, { method: 'DELETE' });
      setFeedback({
        type: 'ok',
        text: `Removed account ${removeTarget.fullName} (${removeTarget.employeeCode || removeTarget.nic}). Historical leave & audit logs remain preserved.`,
      });
      setRemoveTarget(null);
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to remove officer' });
      setRemoveTarget(null);
    }
  };

  const usesMonthsAndDaysMan = (lt: LeaveType, impact: 'VACATION' | 'NO_PAY') =>
    lt === 'HALF_PAY' ||
    lt === 'NO_PAY' ||
    ((lt === 'FOREIGN' || lt === 'LOCAL') && impact === 'NO_PAY');

  const openManualLeaveModal = (prefillOfficer?: StaffUser) => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultRet = addCalendarDays(today, 1);
    const d =
      calculateWorkingDays(
        today,
        today,
        'CASUAL',
        holidays,
        'NONE',
        isWeekendHolidayLeaveEligible(prefillOfficer)
      ) || 1;
    setManStaffId(prefillOfficer ? prefillOfficer.nic || prefillOfficer.employeeCode : '');
    setManLeaveType('CASUAL');
    setManStartDate(today);
    setManReturnDate(defaultRet);
    setManWorkingDays(d);
    setManBalanceImpact('VACATION');
    setManLapsedYear(String(past5Years[past5Years.length - 1] ?? new Date().getFullYear() - 1));
    setManMonths(0);
    setManDays(d);
    setManDeduct(true);
    setManDutyLetterName('');
    setManDutyLetterSize(undefined);
    setManDutyLetterDataUrl('');
    setManMedicalCertRef('');
    setManMedLetterName('');
    setManMedLetterSize(undefined);
    setManMedLetterDataUrl('');
    setManReason('');
    setShowManualLeave(true);
  };

  const handleManDutyLetterChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    setManDutyLetterBusy(true);
    try {
      const prepared = await prepareDutyLetterFile(file);
      setManDutyLetterName(prepared.name);
      setManDutyLetterSize(prepared.size);
      setManDutyLetterDataUrl(prepared.dataUrl);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to process attachment.' });
    } finally {
      setManDutyLetterBusy(false);
    }
  };

  const handleManMedLetterChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    setManMedLetterBusy(true);
    try {
      const prepared = await prepareDutyLetterFile(file);
      setManMedLetterName(prepared.name);
      setManMedLetterSize(prepared.size);
      setManMedLetterDataUrl(prepared.dataUrl);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to process Doctor Letter attachment.' });
    } finally {
      setManMedLetterBusy(false);
    }
  };

  const handleSubmitManualLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const useMD = usesMonthsAndDaysMan(manLeaveType, manBalanceImpact);
    const isSingleInstant = manLeaveType === 'HALF_DAY' || manLeaveType === 'SHORT_LEAVE';
    const effEnd = isSingleInstant
      ? manStartDate
      : getLastLeaveDateBeforeReturn(manStartDate, manReturnDate, manLeaveType);
    if (!effEnd || effEnd < manStartDate) {
      setFeedback({
        type: 'err',
        text: 'Date of Return to Service must be after the Leave Start Date.',
      });
      return;
    }
    try {
      await apiRequest('/api/leaves/manual-entry', {
        method: 'POST',
        body: {
          identifier: manStaffId.trim().toUpperCase(),
          leaveType: manLeaveType,
          startDate: manStartDate,
          endDate: effEnd,
          returnToServiceDate: isSingleInstant ? manStartDate : manReturnDate,
          workingDays: Number(manWorkingDays),
          balanceImpact: manLeaveType === 'FOREIGN' || manLeaveType === 'LOCAL' ? manBalanceImpact : undefined,
          lapsedSourceYear: manLeaveType === 'LAPSED' ? manLapsedYear : undefined,
          durationMonths: useMD ? Number(manMonths) : undefined,
          durationDays: useMD ? Number(manDays) : undefined,
          deductBalance: manDeduct,
          medicalCertRef: manLeaveType === 'MEDICAL' && manMedicalCertRef.trim() ? manMedicalCertRef.trim() : undefined,
          medicalLetterDataUrl: manLeaveType === 'MEDICAL' && manMedLetterDataUrl ? manMedLetterDataUrl : undefined,
          medicalLetterName: manLeaveType === 'MEDICAL' && manMedLetterDataUrl ? manMedLetterName : undefined,
          medicalLetterSize: manLeaveType === 'MEDICAL' && manMedLetterDataUrl ? manMedLetterSize : undefined,
          dutyLetterDataUrl: manLeaveType === 'DUTY' && manDutyLetterDataUrl ? manDutyLetterDataUrl : undefined,
          dutyLetterName: manLeaveType === 'DUTY' && manDutyLetterDataUrl ? manDutyLetterName : undefined,
          dutyLetterSize: manLeaveType === 'DUTY' && manDutyLetterDataUrl ? manDutyLetterSize : undefined,
          reason: manReason,
        },
      });
      setShowManualLeave(false);
      setFeedback({
        type: 'ok',
        text: `Manual final leave (${manLeaveType}, ${useMD ? `${manMonths}m ${manDays}d / ` : ''}${manWorkingDays}d) recorded for ${manStaffId.toUpperCase()}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Manual entry failed' });
    }
  };

  const openLieuModal = (prefillOfficer?: StaffUser) => {
    const today = new Date().toISOString().slice(0, 10);
    setLieuStaffId(prefillOfficer ? prefillOfficer.nic || prefillOfficer.employeeCode : '');
    setLieuDutyDate(today);
    setLieuStartDate(today);
    setLieuReturnDate(addCalendarDays(today, 1));
    setLieuWorkingDays(
      calculateWorkingDays(
        today,
        today,
        'LIEU',
        holidays,
        'NONE',
        isWeekendHolidayLeaveEligible(prefillOfficer)
      ) || 1
    );
    setLieuDeduct(true);
    setLieuNote('');
    setShowLieuModal(true);
  };

  const handleSubmitLieuLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const effEnd = getLastLeaveDateBeforeReturn(lieuStartDate, lieuReturnDate, 'LIEU');
    if (!effEnd || effEnd < lieuStartDate) {
      setFeedback({ type: 'err', text: 'Date of Return to Service must be after the Lieu Start Date.' });
      return;
    }
    setLieuBusy(true);
    try {
      const formattedReason = `[Duty Worked: ${lieuDutyDate.trim() || 'Authorized Holiday/Weekend'}] ${lieuNote.trim()}`;
      await apiRequest('/api/leaves/manual-entry', {
        method: 'POST',
        body: {
          identifier: lieuStaffId.trim().toUpperCase(),
          leaveType: 'LIEU',
          startDate: lieuStartDate,
          endDate: effEnd,
          returnToServiceDate: lieuReturnDate,
          workingDays: Number(lieuWorkingDays),
          deductBalance: lieuDeduct,
          reason: formattedReason,
        },
      });
      setShowLieuModal(false);
      setFeedback({
        type: 'ok',
        text: `Lieu Leave (${lieuWorkingDays}d, Duty Worked: ${lieuDutyDate}) recorded directly for ${lieuStaffId.toUpperCase()} — Super Admin approval not required.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to record Lieu Leave' });
    } finally {
      setLieuBusy(false);
    }
  };

  const loadScopedOfficersIntoPast5Grid = () => {
    const next = scopedUsersForLeaveOfficer
      .filter((u) => u.role !== 'SUPER_ADMIN')
      .map((u) => {
        const yearBalances: Record<string, { casualUsed: number; vacationUsed: number }> = {};
        for (const yr of past5Years) {
          const yrKey = String(yr);
          const existing = u.pastBalances?.[yrKey];
          yearBalances[yrKey] = {
            casualUsed: existing ? existing.casualUsed : 0,
            vacationUsed: existing ? existing.vacationUsed : 0,
          };
        }
        return {
          identifier: (u.nic || u.employeeCode || '').toUpperCase(),
          fullName: u.fullName,
          yearBalances,
        };
      })
      .filter((r) => r.identifier);
    setPast5Records(next);
  };

  const parsePastedPast5Balances = (raw: string) => {
    setPast5Paste(raw);
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const allowedSet = new Set(past5Years.map(String));
    const map = new Map<
      string,
      { identifier: string; fullName?: string; yearBalances: Record<string, { casualUsed: number; vacationUsed: number }> }
    >();

    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].includes('\t')
        ? lines[i].split('\t').map((c) => c.trim())
        : lines[i].split(',').map((c) => c.trim());
      if (cols.length < 3) continue;
      const first = cols[0].toLowerCase();
      if (i === 0 && (first === 'nic' || first === 'staff id' || first === 'employee code' || first === 'identifier')) {
        continue;
      }
      const idRaw = cols[0].replace(/\s+/g, '').toUpperCase();
      const matched = users.find(
        (u) =>
          (u.nic && u.nic.replace(/\s+/g, '').toUpperCase() === idRaw) ||
          (u.employeeCode && u.employeeCode.replace(/\s+/g, '').toUpperCase() === idRaw)
      );
      if (!idRaw) continue;
      const yrStr = cols[1].trim();
      if (!allowedSet.has(yrStr)) continue;
      const casualUsed = Math.max(0, Number(cols[2]) || 0);
      const vacationUsed = Math.max(0, Number(cols[3]) || 0);
      let rec = map.get(idRaw);
      if (!rec) {
        const yearBalances: Record<string, { casualUsed: number; vacationUsed: number }> = {};
        for (const yr of past5Years) {
          const yk = String(yr);
          const existing = matched?.pastBalances?.[yk];
          yearBalances[yk] = {
            casualUsed: existing ? existing.casualUsed : 0,
            vacationUsed: existing ? existing.vacationUsed : 0,
          };
        }
        rec = {
          identifier: idRaw,
          fullName: matched?.fullName,
          yearBalances,
        };
        map.set(idRaw, rec);
      }
      rec.yearBalances[yrStr] = { casualUsed, vacationUsed };
    }
    setPast5Records(Array.from(map.values()));
  };

  const parsePastedHistory = (raw: string) => {
    setHistPaste(raw);
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: typeof histRows = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].includes('\t')
        ? lines[i].split('\t').map((c) => c.trim())
        : lines[i].split(',').map((c) => c.trim());
      if (cols.length < 4) continue;
      const first = cols[0].toLowerCase();
      if (
        i === 0 &&
        (first === 'staff id' || first === 'employee code' || first === 'employeecode' || first === 'nic')
      ) {
        continue;
      }
      const employeeCode = cols[0].replace(/\s+/g, '').toUpperCase();
      const leaveType = cols[1].toUpperCase().replace(/\s+/g, '_');
      const startDate = cols[2];
      const endDate = cols[3] || cols[2];
      const workingDays = cols[4] ? Number(cols[4]) : 1;
      const reason = cols[5] || `Past-year record (${startDate.slice(0, 4)})`;
      const rawImpact = (cols[6] || '').toUpperCase().replace(/\s+/g, '_');
      const balanceImpact =
        leaveType === 'FOREIGN' || leaveType === 'LOCAL'
          ? rawImpact === 'NO_PAY'
            ? 'NO_PAY'
            : 'VACATION'
          : undefined;
      if (employeeCode && leaveType && startDate) {
        parsed.push({
          employeeCode,
          leaveType,
          startDate,
          endDate,
          workingDays: Number.isFinite(workingDays) ? workingDays : 1,
          balanceImpact,
          reason,
        });
      }
    }
    setHistRows(parsed);
  };

  const handleSubmitBulkHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (histMode === 'PAST_BALANCES') {
      if (past5Records.length === 0) return;
      setHistBusy(true);
      setFeedback(null);
      try {
        const res = await apiRequest<{
          updatedCount: number;
          skipped: { row: number; staffId: string; reason: string }[];
        }>('/api/leaves/bulk-history', {
          method: 'POST',
          body: {
            mode: 'PAST_BALANCES',
            records: past5Records.map((r) => ({
              identifier: r.identifier,
              yearBalances: r.yearBalances,
            })),
          },
        });
        setShowBulkHistory(false);
        setPast5Paste('');
        setPast5Records([]);
        setFeedback({
          type: 'ok',
          text: `Saved past 5 years Casual & Vacation balances for ${res.updatedCount} officer(s)${
            res.skipped.length > 0 ? ` (${res.skipped.length} skipped)` : ''
          }.`,
        });
        onRefresh();
      } catch (err) {
        setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Past 5 years import failed' });
      } finally {
        setHistBusy(false);
      }
      return;
    }

    if (histRows.length === 0) return;
    setHistBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        createdCount: number;
        skipped: { row: number; staffId: string; reason: string }[];
      }>('/api/leaves/bulk-history', {
        method: 'POST',
        body: { rows: histRows, deductCurrentBalance: histDeductCurrent },
      });
      setShowBulkHistory(false);
      setHistPaste('');
      setHistRows([]);
      setFeedback({
        type: 'ok',
        text: `Imported ${res.createdCount} past-year leave record(s)${
          res.skipped.length > 0 ? ` (${res.skipped.length} skipped)` : ''
        }.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Past-year import failed' });
    } finally {
      setHistBusy(false);
    }
  };

  const handleToggleActive = async (target: StaffUser) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${target.id}`, {
        method: 'PATCH',
        body: { active: !target.active },
      });
      setFeedback({
        type: 'ok',
        text: `${target.fullName} marked as ${!target.active ? 'Active' : 'Inactive'}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  const openWorkflowRolesModal = (target: StaffUser) => {
    setWorkflowTarget(target);
    setWfIsClaim(Boolean(target.isClaimOfficer));
    setWfIsFinancial(Boolean(target.isFinancialOfficer));
    setWfIsPayApprove(Boolean(target.isPayApproveOfficer));
    setWfIsAccounts(Boolean(target.isAccountsBranchOfficer));
    setWfIsAccountant(Boolean(target.isAccountant));
    setWfFingerprintId(target.fingerprintId || '');
    setWfWorkStation(target.workStation || '');
    setWfFpPolicy(target.fingerprintPolicy || '');
    setWfFpRequiredDay(target.fingerprintRequiredDay ?? (rules.prajaFingerprintDayOfWeek ?? 1));
  };

  const handleSaveWorkflowRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workflowTarget) return;
    setFeedback(null);
    setWfBusy(true);
    try {
      await apiRequest(`/api/users/${workflowTarget.id}/workflow-roles`, {
        method: 'PATCH',
        body: {
          isClaimOfficer: wfIsClaim,
          isFinancialOfficer: wfIsFinancial,
          isPayApproveOfficer: wfIsPayApprove,
          isAccountsBranchOfficer: wfIsAccounts,
          isAccountant: wfIsAccountant,
          fingerprintId: wfFingerprintId.trim(),
          workStation: wfWorkStation || '',
          fingerprintPolicy: wfFpPolicy || '',
          fingerprintRequiredDay: wfFpPolicy === 'WEEKLY_DAY' ? wfFpRequiredDay : undefined,
        },
      });
      setFeedback({
        type: 'ok',
        text: `Updated workflow appointments, Fingerprint ID & Attendance Policy for ${workflowTarget.fullName}.`,
      });
      setWorkflowTarget(null);
      onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update workflow appointments',
      });
    } finally {
      setWfBusy(false);
    }
  };

  const handleChangeRole = async (target: StaffUser, nextRole: UserRole) => {
    if (nextRole === 'LEAVE_OFFICER') {
      setScopeTarget(target);
      setScopeDesignations(target.assignedDesignations || []);
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${target.id}`, {
        method: 'PATCH',
        body: { role: nextRole },
      });
      setFeedback({
        type: 'ok',
        text: `${target.fullName} role updated to ${nextRole}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Role update failed' });
    }
  };

  const handleSaveLeaveOfficerScope = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scopeTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${scopeTarget.id}/leave-officer-scope`, {
        method: 'PATCH',
        body: { assignedDesignations: scopeDesignations },
      });
      const label = scopeDesignations.length > 0 ? scopeDesignations.join(', ') : 'All Designations';
      setFeedback({
        type: 'ok',
        text: `${scopeTarget.fullName} configured as Leave Officer (${label}).`,
      });
      setScopeTarget(null);
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save Leave Officer scope' });
    }
  };

  const openEditOrgModal = (target: StaffUser) => {
    setEditOrgTarget(target);
    setEditDiv(target.division);
    setEditGnDiv(target.gnDivision || '');
    setEditWorkStation(target.workStation || '');
    setEditFpPolicy(target.fingerprintPolicy || '');
    setEditFpRequiredDay(target.fingerprintRequiredDay ?? (rules.prajaFingerprintDayOfWeek ?? 1));
    setEditDesig(target.designation);
    setEditApptDate(target.appointmentDate || '');
    setEditEmpCodeDraft(target.employeeCode || '');
    setEditFingerprintIdDraft(target.fingerprintId || '');
  };

  const handleSaveOrgAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editOrgTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${editOrgTarget.id}`, {
        method: 'PATCH',
        body: {
          division: editDiv,
          gnDivision: editGnDiv.trim(),
          workStation: editWorkStation || '',
          ...(editApptDate.trim() ? { appointmentDate: editApptDate.trim() } : {}),
          ...(canManageUsers
            ? {
                designation: editDesig.trim(),
                fingerprintPolicy: editFpPolicy || '',
                fingerprintRequiredDay: editFpPolicy === 'WEEKLY_DAY' ? editFpRequiredDay : undefined,
              }
            : {}),
          ...(canEditStaffId
            ? {
                employeeCode: editEmpCodeDraft.trim().toUpperCase(),
                fingerprintId: editFingerprintIdDraft.trim().toUpperCase(),
              }
            : {}),
        },
      });
      setFeedback({
        type: 'ok',
        text: `Updated designation, division, work station, and appointment details for ${editOrgTarget.fullName}.`,
      });
      setEditOrgTarget(null);
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update officer details' });
    }
  };

  const openResetPasswordModal = (target: StaffUser) => {
    setResetPwTarget(target);
    setResetPwValue('');
    setResetPwConfirm('');
    setResetPwMustChange(true);
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwTarget) return;
    setFeedback(null);
    if (resetPwValue.length < 8) {
      setFeedback({ type: 'err', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (resetPwValue !== resetPwConfirm) {
      setFeedback({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    setResetPwBusy(true);
    try {
      await apiRequest(`/api/users/${resetPwTarget.id}/reset-password`, {
        method: 'POST',
        body: {
          newPassword: resetPwValue,
          mustChangePassword: resetPwMustChange,
        },
      });
      setFeedback({
        type: 'ok',
        text: `Password updated for ${resetPwTarget.fullName} (${resetPwTarget.nic || resetPwTarget.employeeCode || resetPwTarget.email}).`,
      });
      setResetPwTarget(null);
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to reset password' });
    } finally {
      setResetPwBusy(false);
    }
  };

  const [confirmCommonPwSync, setConfirmCommonPwSync] = useState(false);
  const [commonPwSyncBusy, setCommonPwSyncBusy] = useState(false);

  const handleResetUnchangedToLeave2026 = async () => {
    setFeedback(null);
    setCommonPwSyncBusy(true);
    try {
      const res = await apiRequest<{ updatedCount: number }>('/api/users/reset-unchanged-passwords', {
        method: 'POST',
        body: {},
      });
      setConfirmCommonPwSync(false);
      setFeedback({
        type: 'ok',
        text: `Updated common temporary password to Leave@2026 for ${res.updatedCount} unchanged officer account(s).`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update common passwords' });
    } finally {
      setCommonPwSyncBusy(false);
    }
  };

  const [confirmDeleteCatalog, setConfirmDeleteCatalog] = useState<{
    kind: 'divisions' | 'designations' | 'gn-divisions';
    name: string;
  } | null>(null);
  const [deletingCatalog, setDeletingCatalog] = useState(false);

  const handleAddCatalogItem = async (
    kind: 'divisions' | 'designations' | 'gn-divisions',
    value: string,
    clearFn: () => void,
    label: string
  ) => {
    const trimmed = value.trim();
    if (trimmed.length < 2) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/catalogs/${kind}`, {
        method: 'POST',
        body: { name: trimmed },
      });
      clearFn();
      setFeedback({ type: 'ok', text: `Added new ${label}: "${trimmed}".` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : `Failed to add ${label}` });
    }
  };

  const handleDeleteCatalogItem = async (
    kind: 'divisions' | 'designations' | 'gn-divisions',
    name: string,
    label: string
  ) => {
    setFeedback(null);
    setDeletingCatalog(true);
    try {
      await apiRequest(`/api/catalogs/${kind}`, {
        method: 'DELETE',
        body: { name },
      });
      setConfirmDeleteCatalog(null);
      setFeedback({ type: 'ok', text: `Deleted ${label}: "${name}".` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : `Failed to delete ${label}` });
    } finally {
      setDeletingCatalog(false);
    }
  };

  const parsePastedStaff = (raw: string) => {
    setPasteText(raw);
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: typeof bulkRows = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].includes('\t')
        ? lines[i].split('\t').map((c) => c.trim())
        : lines[i].split(',').map((c) => c.trim());
      if (cols.length < 2) continue;
      const firstLower = cols[0].toLowerCase();
      if (
        i === 0 &&
        (firstLower === 'name' || firstLower === 'full name' || firstLower === 'fullname' || firstLower === 'officer name')
      ) {
        continue;
      }
      // Support: Name | Designation | NIC | [Division] | [Role] | [Email] | [GN Division] | [WorkStation]
      const fullName = cols[0] || '';
      const designation = cols[1] || 'Staff Officer';
      const nic = (cols[2] || '').toUpperCase().replace(/\s+/g, '');
      const divMatch = catalogs.divisions.find((d) => d.toLowerCase() === (cols[3] || '').toLowerCase());
      const roleCandidate = (cols[4] || '').toUpperCase().replace(/\s+/g, '_') as UserRole;
      const validRole: UserRole =
        roleCandidate === 'LEAVE_OFFICER' || roleCandidate === 'SYSTEM_ADMIN' || roleCandidate === 'USER'
          ? roleCandidate
          : 'USER';
      const email = cols[5] && cols[5].includes('@') ? cols[5] : '';
      const gnDivision = cols[6] || '';
      const wsRaw = (cols[7] || '').toUpperCase().replace(/[\s-]+/g, '_');
      const workStation: WorkStationType | undefined =
        wsRaw === 'OFFICE' || wsRaw.includes('OFFICE') || wsRaw.includes('KARYA')
          ? 'OFFICE'
          : wsRaw === 'GN_WASAM' || wsRaw.includes('WASAM')
            ? 'GN_WASAM'
            : undefined;
      if (fullName && nic) {
        parsed.push({
          fullName,
          designation,
          nic,
          email,
          division: divMatch || catalogs.divisions[0] || CANONICAL_BRANCHES_10[0].leaveLabel,
          gnDivision: gnDivision || undefined,
          workStation,
          role: validRole,
          appointmentType: 'PERMANENT',
        });
      }
    }
    setBulkRows(parsed);
  };

  const handlePullFromSheet = async () => {
    setBulkBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        users: {
          fullName: string;
          designation: string;
          nic: string;
          email?: string;
          division?: string;
          gnDivision?: string;
          workStation?: string;
          role?: string;
          appointmentType?: string;
        }[];
      }>('/api/integrations/apps-script/pull-users', { method: 'POST' });

      const mapped: typeof bulkRows = (res.users || []).map((u) => {
        const divMatch = catalogs.divisions.find((d) => d.toLowerCase() === (u.division || '').toLowerCase());
        const r = (u.role || '').toUpperCase() as UserRole;
        const validRole: UserRole =
          r === 'LEAVE_OFFICER' || r === 'SYSTEM_ADMIN' || r === 'USER' ? r : 'USER';
        const wsRaw = (u.workStation || '').toUpperCase().replace(/[\s-]+/g, '_');
        const workStation: WorkStationType | undefined =
          wsRaw === 'OFFICE' ? 'OFFICE' : wsRaw === 'GN_WASAM' ? 'GN_WASAM' : undefined;
        return {
          fullName: u.fullName,
          designation: u.designation || 'Staff Officer',
          nic: u.nic.toUpperCase().replace(/\s+/g, ''),
          email: u.email || '',
          division: divMatch || catalogs.divisions[0] || CANONICAL_BRANCHES_10[0].leaveLabel,
          gnDivision: u.gnDivision || undefined,
          workStation,
          role: validRole,
          appointmentType: 'PERMANENT',
        };
      });
      setBulkRows(mapped);
      if (mapped.length === 0) {
        setFeedback({
          type: 'err',
          text: 'No valid rows (Name + NIC) found in your Google Sheet Users or Staff_Import tab.',
        });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to pull from Google Sheet' });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    parsePastedStaff(text);
  };

  const handleExecuteBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bulkRows.length === 0) return;
    setBulkBusy(true);
    setFeedback(null);

    const CHUNK_SIZE = 50;
    let totalCreated = 0;
    const allSkipped: { row: number; name: string; nic: string; reason: string }[] = [];
    const allCredentials: {
      employeeCode: string;
      fullName: string;
      nic: string;
      role: UserRole;
      tempPassword: string;
    }[] = [];

    try {
      setBulkProgress({ done: 0, total: bulkRows.length });
      for (let offset = 0; offset < bulkRows.length; offset += CHUNK_SIZE) {
        const chunk = bulkRows.slice(offset, offset + CHUNK_SIZE);
        const res = await apiRequest<{
          createdCount: number;
          skipped: { row: number; name: string; nic: string; reason: string }[];
          credentials: {
            employeeCode: string;
            fullName: string;
            nic: string;
            role: UserRole;
            tempPassword: string;
          }[];
        }>('/api/users/bulk-import', {
          method: 'POST',
          body: {
            rows: chunk,
            generateRandomPasswords: bulkRandomPw,
            temporaryPassword: bulkRandomPw ? undefined : bulkTempPassword,
          },
        });
        totalCreated += res.createdCount || 0;
        for (const s of res.skipped || []) {
          allSkipped.push({ ...s, row: offset + s.row });
        }
        for (const c of res.credentials || []) {
          allCredentials.push(c);
        }
        setBulkProgress({
          done: Math.min(offset + chunk.length, bulkRows.length),
          total: bulkRows.length,
        });
      }

      setBulkResult({
        createdCount: totalCreated,
        skipped: allSkipped,
        credentials: allCredentials,
      });
      setFeedback({
        type: 'ok',
        text: `Imported ${totalCreated} officer accounts (${allSkipped.length} skipped).`,
      });
      onRefresh();
    } catch (err) {
      if (totalCreated > 0) {
        setBulkResult({
          createdCount: totalCreated,
          skipped: allSkipped,
          credentials: allCredentials,
        });
        onRefresh();
      }
      setFeedback({
        type: 'err',
        text:
          totalCreated > 0
            ? `Imported ${totalCreated} officers before batch interrupted: ${err instanceof Error ? err.message : 'Bulk import failed'}`
            : err instanceof Error
              ? err.message
              : 'Bulk import failed',
      });
    } finally {
      setBulkProgress(null);
      setBulkBusy(false);
    }
  };

  const downloadCredentialsCsv = (
    creds: { employeeCode: string; fullName: string; nic: string; role: UserRole; tempPassword: string }[]
  ) => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [
      ['EmployeeCode', 'FullName', 'Login_NIC', 'Role', 'TemporaryPassword'].join(','),
      ...creds.map((c) => [c.employeeCode, c.fullName, c.nic, c.role, c.tempPassword].map(esc).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matara_ds_staff_credentials_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openAdjustModal = (target: StaffUser) => {
    setAdjustTarget(target);
    setAdjCasualAlloc(target.balance.casualAllocated);
    setAdjCasualUsed(target.balance.casualUsed);
    setAdjVacAlloc(target.balance.vacationAllocated);
    setAdjVacCF(target.balance.vacationCarriedForward);
    setAdjVacUsed(target.balance.vacationUsed);
    setAdjMedAlloc(target.balance.medicalAllocated);
    setAdjMedUsed(target.balance.medicalUsed);
    setAdjDutyUsed(target.balance.dutyUsed || 0);
    setAdjNoPayUsed(target.balance.noPayUsed || 0);
    setAdjSpecialUsed(target.balance.specialUsed || 0);
    setAdjReason('');
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${adjustTarget.id}/adjust-balance`, {
        method: 'POST',
        body: {
          casualAllocated: Number(adjCasualAlloc),
          casualUsed: Number(adjCasualUsed),
          vacationAllocated: Number(adjVacAlloc),
          vacationCarriedForward: Number(adjVacCF),
          vacationUsed: Number(adjVacUsed),
          medicalAllocated: Number(adjMedAlloc),
          medicalUsed: Number(adjMedUsed),
          dutyUsed: Number(adjDutyUsed),
          noPayUsed: Number(adjNoPayUsed),
          specialUsed: Number(adjSpecialUsed),
          reason: adjReason,
        },
      });
      setAdjustTarget(null);
      setFeedback({ type: 'ok', text: `Leave balance updated for ${adjustTarget.fullName}.` });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Adjustment failed' });
    }
  };

  const openSpecialNoteModal = (target: StaffUser) => {
    const defaultYear = new Date().getFullYear();
    setNoteTarget(target);
    setNoteYear(defaultYear);
    setNoteDraft(target.specialNotes?.[String(defaultYear)] || '');
  };

  const handleNoteYearChange = (nextYear: number) => {
    setNoteYear(nextYear);
    setNoteDraft(noteTarget?.specialNotes?.[String(nextYear)] || '');
  };

  const handleSaveSpecialNote = async (e: React.FormEvent, overrideNote?: string) => {
    e.preventDefault();
    if (!noteTarget) return;
    const finalNote = overrideNote !== undefined ? overrideNote : noteDraft;
    setNoteBusy(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${noteTarget.id}/special-note`, {
        method: 'PUT',
        body: { year: String(noteYear), note: finalNote },
      });
      setNoteTarget(null);
      setFeedback({
        type: 'ok',
        text: finalNote.trim()
          ? `Saved ${noteYear} Podu 190 Special Note for ${noteTarget.fullName}.`
          : `Cleared ${noteYear} Podu 190 Special Note for ${noteTarget.fullName}.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save Special Note',
      });
    } finally {
      setNoteBusy(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/holidays', {
        method: 'POST',
        body: { date: holDate, name: holName, nameSi: holNameSi || holName, category: holCategory },
      });
      setHolDate('');
      setHolName('');
      setHolNameSi('');
      setFeedback({ type: 'ok', text: 'Gazette holiday added to calendar.' });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add holiday' });
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/holidays/${id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to delete holiday' });
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/rules', { method: 'PUT', body: rulesDraft });
      setFeedback({ type: 'ok', text: 'Circular rules updated and logged to audit register.' });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save rules' });
    }
  };

  const handleFullExcelBackup = () => {
    try {
      const res = downloadFullLeaveBackupXlsx({
        users,
        requests,
        holidays,
        rules,
        exportedBy: `${currentUser.fullName} (${currentUser.role})`,
        userId: currentUser.id,
      });
      setFeedback({
        type: 'ok',
        text: `Downloaded Full Leave Backup: ${res.fileName} (${res.officerCount} officers, ${res.pastRowsCount} past-year records, ${res.requestCount} leave requests).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to generate Excel backup',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Administration, Establishments Code Rules & Audit Register
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Manage divisional officers, role permissions, Gazette holidays, and circular thresholds.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {(currentUser.role === 'SYSTEM_ADMIN' || currentUser.role === 'SUPER_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  void downloadSystemAdminGuideDocx();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-indigo-900 dark:text-indigo-200 bg-indigo-100/80 dark:bg-indigo-950/50 hover:bg-indigo-200/80 dark:hover:bg-indigo-900/60 border border-indigo-300/70 dark:border-indigo-400/35 rounded-lg transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>System Admin Guide (.docx)</span>
              </button>
            )}
            {(currentUser.role === 'LEAVE_OFFICER' ||
              currentUser.role === 'SYSTEM_ADMIN' ||
              currentUser.role === 'SUPER_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  void downloadLeaveOfficerGuideDocx();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-teal-900 dark:text-teal-200 bg-teal-100/80 dark:bg-teal-950/50 hover:bg-teal-200/80 dark:hover:bg-teal-900/60 border border-teal-300/70 dark:border-teal-400/35 rounded-lg transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Leave Officer Guide (.docx)</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900/75 border border-white/70 dark:border-white/15 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'users'
                ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            Staff & Balances ({users.length})
          </button>
          {canEditStaffId && (
            <>
              <button
                type="button"
                onClick={() => setTab('staff-lookup')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'staff-lookup'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                {t(lang, 'staffLeaveLookupTab')}
              </button>
              <button
                type="button"
                onClick={() => setTab('catalogs')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'catalogs'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                Divisions &amp; Designations
              </button>
              <button
                type="button"
                onClick={() => setTab('reports')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'reports'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                Reports (වාර්තා)
              </button>
            </>
          )}
          {canManageUsers && (
            <>
              <button
                type="button"
                onClick={() => setTab('holidays')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'holidays'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                Holidays ({holidays.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setRulesDraft(rules);
                  setTab('rules');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === 'rules'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                Circular Rules
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'audit'
                ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            Audit Logs ({auditLogs.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-500/40 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {tab === 'users' && (
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Divisional Staff Roster & Leave Ledgers
              </h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Find by Name, NIC, Staff ID..."
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 w-64 text-xs rounded-lg glass-input"
                />
              </div>
              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg glass-input"
              >
                <option value="ALL">
                  {pickLang(lang, `All 10 Branches (${users.length})`, `සියලු අංශ 10 (${users.length})`)}
                </option>
                {CANONICAL_BRANCHES_10.map((b) => (
                  <option key={b.key} value={b.leaveLabel}>
                    {lang === 'si' ? b.labelSi : lang === 'ta' ? b.labelTa : b.labelEn}
                  </option>
                ))}
                {unassignedUsers.length > 0 && (
                  <option value="__UNASSIGNED__">
                    {pickLang(lang, `Unassigned (${unassignedUsers.length})`, `අංශ 10ට අයත් නොවන (${unassignedUsers.length})`)}
                  </option>
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canEditStaffId && (
                <>
                  <button
                    type="button"
                    onClick={handleFullExcelBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-950 dark:text-emerald-100 bg-emerald-200/80 dark:bg-emerald-600/30 hover:bg-emerald-200 dark:hover:bg-emerald-600/45 border border-emerald-400/70 dark:border-emerald-400/45 rounded-lg transition-colors whitespace-nowrap shadow-sm"
                    title="Download single Excel (.xlsx) workbook with all staff, current balances, past 5 years leave, all leave requests, and holidays"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{t(lang, 'fullLeaveBackup')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkPodu190(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-100/90 dark:bg-emerald-500/20 hover:bg-emerald-200/80 dark:hover:bg-emerald-500/30 border border-emerald-300/70 dark:border-emerald-400/35 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Bulk පොදු 190 (Word / PDF)</span>
                  </button>
                </>
              )}
              {canAdjustBalance && (
                <>
                  <button
                    type="button"
                    onClick={() => openLieuModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-900 dark:text-teal-200 bg-teal-100/90 dark:bg-teal-500/20 hover:bg-teal-200/80 dark:hover:bg-teal-500/30 border border-teal-300/70 dark:border-teal-400/35 rounded-lg transition-colors whitespace-nowrap"
                    title="Leave Officer direct Lieu Leave (හිලව් නිවාඩු) entry — Super Admin approval not required"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>+ හිලව් නිවාඩු (Lieu Leave)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openManualLeaveModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-900 dark:text-cyan-200 bg-sky-100/90 dark:bg-cyan-500/20 hover:bg-sky-200/80 dark:hover:bg-cyan-500/30 border border-sky-300/70 dark:border-cyan-400/35 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Manual / Correction Entry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkHistory(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-900 dark:text-indigo-200 bg-indigo-50/90 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200/80 dark:border-indigo-400/35 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Import Past Years</span>
                  </button>
                </>
              )}
              {canManageUsers && (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmCommonPwSync(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-500/20 hover:bg-amber-100 dark:hover:bg-amber-500/30 border border-amber-200/80 dark:border-amber-400/35 rounded-lg transition-colors whitespace-nowrap"
                    title="Update temporary password to Leave@2026 for all officers who have not changed their initial password yet"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Common PW → Leave@2026</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkResult(null);
                      setShowBulkImport(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-100 bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Bulk Paste / Sheet Import</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddUser(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all whitespace-nowrap shadow-sm"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Officer</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {confirmCommonPwSync && canManageUsers && (
            <div className="px-6 py-3 bg-amber-50/90 dark:bg-amber-950/50 border-b border-amber-200/80 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-950 dark:text-amber-200">
                <span className="font-semibold">Confirm Common Password Update:</span>{' '}
                Set temporary password to <code className="font-mono font-bold px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60">Leave@2026</code> for all officers who have not changed their initial password yet? (Users who already set a personal password and Super Admin are untouched.)
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmCommonPwSync(false)}
                  disabled={commonPwSyncBusy}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 border border-slate-200 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResetUnchangedToLeave2026}
                  disabled={commonPwSyncBusy}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg disabled:opacity-50"
                >
                  {commonPwSyncBusy ? 'Updating...' : 'Confirm → Leave@2026'}
                </button>
              </div>
            </div>
          )}

          {unassignedUsers.length > 0 && (
            <div className="px-6 py-4 bg-amber-50/90 dark:bg-amber-950/35 border-b border-amber-200/80 dark:border-amber-500/30 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-amber-950 dark:text-amber-200">
                    {pickLang(
                      lang,
                      `Unassigned / Other-Branch Officers (${unassignedUsers.length})`,
                      `අංශ 10ට අයත් නොවන / නොපවරන ලද නිලධාරීන් (${unassignedUsers.length})`
                    )}
                  </div>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300">
                    {pickLang(
                      lang,
                      'These officers are not assigned to one of the 10 canonical branches. Only Super Admin can assign/change their branch here.',
                      'මෙම නිලධාරීන් ප්‍රධාන අංශ 10ට අනුයුක්ත වී නොමැත. Super Admin හට පමණක් ඔවුන්ගේ අංශය මෙතැනින් පැවරිය හැක.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDivisionFilter((prev) => (prev === '__UNASSIGNED__' ? 'ALL' : '__UNASSIGNED__'))}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-amber-400/70 bg-white/85 dark:bg-slate-900/70 text-amber-900 dark:text-amber-200 cursor-pointer"
                >
                  {divisionFilter === '__UNASSIGNED__'
                    ? pickLang(lang, 'Show All Staff', 'සියලු නිලධාරීන් පෙන්වන්න')
                    : pickLang(lang, 'Filter Unassigned', 'වගුවේ පෙරන්න')}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {unassignedUsers.map((u) => {
                  const chosen = assignBranchDraft[u.id] || CANONICAL_BRANCHES_10[0].key;
                  return (
                    <div
                      key={`leave-unassigned-${u.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-500/20 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">{u.fullName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {u.designation} · {u.division || '—'} {u.nic ? `(${u.nic})` : ''}
                        </div>
                      </div>
                      {currentUser.role === 'SUPER_ADMIN' && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={chosen}
                            onChange={(e) =>
                              setAssignBranchDraft((prev) => ({
                                ...prev,
                                [u.id]: e.target.value as CanonicalBranchKey,
                              }))
                            }
                            className="px-2 py-1 text-[11px] rounded-lg glass-input"
                          >
                            {CANONICAL_BRANCHES_10.map((b) => (
                              <option key={b.key} value={b.key}>
                                {lang === 'si' ? b.labelSi : lang === 'ta' ? b.labelTa : b.labelEn}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={assignBusyId === u.id}
                            onClick={async () => {
                              const found = CANONICAL_BRANCHES_10.find((b) => b.key === chosen);
                              if (!found) return;
                              setAssignBusyId(u.id);
                              setFeedback(null);
                              try {
                                await apiRequest(`/api/users/${encodeURIComponent(u.id)}`, {
                                  method: 'PATCH',
                                  body: { division: found.leaveLabel },
                                });
                                if (onAssignStaffBranch) {
                                  await onAssignStaffBranch(u.nic || u.id, chosen);
                                }
                                setFeedback({
                                  type: 'ok',
                                  text: `${u.fullName} → ${found.labelSi}`,
                                });
                                onRefresh();
                              } catch (err) {
                                setFeedback({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : 'Branch assignment failed',
                                });
                              } finally {
                                setAssignBusyId(null);
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-[#1E3A5F] hover:brightness-110 dark:bg-cyan-600 text-white disabled:opacity-50 cursor-pointer"
                          >
                            {assignBusyId === u.id ? '...' : pickLang(lang, 'Assign', 'පවරන්න')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Staff ID & Officer</th>
                  <th className="py-3 px-4">Division & Role</th>
                  <th className="py-3 px-4 text-right">Casual</th>
                  <th className="py-3 px-4 text-right">Vacation</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-sm">
                {filteredUsers.map((u) => {
                  const casRem = u.balance.casualAllocated - u.balance.casualUsed;
                  const vacRem =
                    u.balance.vacationAllocated + u.balance.vacationCarriedForward - u.balance.vacationUsed;
                  const isEditingId = editingStaffIdUserId === u.id;
                  const isProtectedSuper = u.role === 'SUPER_ADMIN';

                  return (
                    <tr key={u.id} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <StaffAvatar name={u.fullName} avatarUrl={u.avatarUrl} size="sm" />
                          <div>
                            <div className="font-medium text-slate-900 dark:text-white">{u.fullName}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono flex flex-wrap items-center gap-1.5 mt-0.5">
                          {isEditingId ? (
                            <span className="inline-flex items-center gap-1">
                              <input
                                type="text"
                                value={staffIdDraft}
                                onChange={(e) => setStaffIdDraft(e.target.value)}
                                className="w-24 px-1.5 py-0.5 text-xs font-mono rounded glass-input"
                                aria-label={`Edit Staff ID for ${u.fullName}`}
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveStaffId(u)}
                                className="p-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 rounded"
                                title="Save Staff ID"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingStaffIdUserId(null)}
                                className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white rounded"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <span className="font-semibold text-slate-800 dark:text-cyan-300">
                                {u.employeeCode || (u.username ? `@${u.username}` : 'No Staff ID')}
                              </span>
                              {canEditStaffId && !isProtectedSuper && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStaffIdUserId(u.id);
                                    setStaffIdDraft(u.employeeCode);
                                  }}
                                  className="p-0.5 text-slate-400 hover:text-[#1E3A5F] dark:hover:text-cyan-300"
                                  title="Edit Staff ID"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          )}
                          <span>·</span>
                          <span>{u.nic || u.username || '—'}</span>
                          {u.fingerprintId && (
                            <>
                              <span>·</span>
                              <span className="text-sky-700 dark:text-cyan-300 font-semibold">FP: {u.fingerprintId}</span>
                            </>
                          )}
                          <span>·</span>
                          <span>Appt: {u.appointmentDate || '—'}</span>
                          <span>·</span>
                          <span>{u.email}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                          <span>{trText(u.division, lang)}</span>
                          {canEditStaffId && !isProtectedSuper && (
                            <button
                              type="button"
                              onClick={() => openEditOrgModal(u)}
                              className="p-0.5 text-slate-400 hover:text-[#1E3A5F] dark:hover:text-cyan-300"
                              title="Edit Designation / Division / GN Division"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        {u.gnDivision && (
                          <div className="text-[11px] font-medium text-sky-700 dark:text-cyan-300 mt-0.5">
                            GN Division: {u.gnDivision}
                          </div>
                        )}
                        {(() => {
                          const fpPolicy = resolveFingerprintPolicy(u, rules);
                          if (!u.workStation && fpPolicy.mode === 'DAILY') return null;
                          return (
                            <div className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                              {u.workStation === 'OFFICE' && (
                                <span className="text-emerald-700 dark:text-emerald-300">
                                  {pickLang(lang, 'Office-Based', 'කාර්යාලගත')}
                                </span>
                              )}
                              {u.workStation === 'GN_WASAM' && (
                                <span className="text-sky-700 dark:text-cyan-300">
                                  {pickLang(lang, 'GN Wasam', 'ග්‍රා.නි. වසම්')}
                                </span>
                              )}
                              {u.workStation && fpPolicy.mode !== 'DAILY' && ' · '}
                              {fpPolicy.mode === 'EXEMPT' && (
                                <span className="text-amber-700 dark:text-amber-300">
                                  {pickLang(lang, 'FP: Exempt', 'ඇඟිලි සලකුණු: නොමැත')}
                                </span>
                              )}
                              {fpPolicy.mode === 'WEEKLY_DAY' && fpPolicy.requiredDay != null && (
                                <span className="text-indigo-700 dark:text-indigo-300">
                                  {pickLang(
                                    lang,
                                    `FP: Weekly (${getWeekdayLabel(fpPolicy.requiredDay, lang)})`,
                                    `ඇඟිලි සලකුණු: ${getWeekdayLabel(fpPolicy.requiredDay, lang)}`
                                  )}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                          <span>{trText(u.designation, lang)}</span>
                          <span aria-hidden="true">·</span>
                          {canManageUsers && u.id !== currentUser.id && !isProtectedSuper ? (
                            <select
                              aria-label={`Role for ${u.fullName}`}
                              value={u.role}
                              onChange={(e) => handleChangeRole(u, e.target.value as UserRole)}
                              className="px-1.5 py-0.5 text-xs font-medium rounded glass-input"
                            >
                              <option value="USER">USER (Staff)</option>
                              <option value="LEAVE_OFFICER">LEAVE_OFFICER</option>
                              <option value="SYSTEM_ADMIN">SYSTEM_ADMIN</option>
                            </select>
                          ) : (
                            <span className="font-mono text-slate-700 dark:text-cyan-300">{u.role}</span>
                          )}
                        </div>
                        {(u.isClaimOfficer || u.isFinancialOfficer || u.isPayApproveOfficer || u.isAccountsBranchOfficer || u.isAccountant) && (
                          <div className="text-[11px] font-medium text-sky-800 dark:text-cyan-300 mt-0.5">
                            Workflow:{' '}
                            {[
                              u.isClaimOfficer ? '1. Check By (Claim)' : '',
                              u.isFinancialOfficer ? '2. Pay Recommend (177 / 35A)' : '',
                              u.isPayApproveOfficer ? '3. Pay Approve (177 / 35A)' : '',
                              u.isAccountsBranchOfficer ? '4. Accounts Check By (177 / 35A Edit)' : '',
                              u.isAccountant ? '5. Accountant Approve' : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {u.role === 'LEAVE_OFFICER' && (
                          <div className="text-[11px] text-indigo-700 dark:text-indigo-300 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>
                              Scope:{' '}
                              {u.assignedDesignations && u.assignedDesignations.length > 0
                                ? u.assignedDesignations.join(', ')
                                : 'All Designations'}
                            </span>
                            {canManageUsers && (
                              <button
                                type="button"
                                onClick={() => {
                                  setScopeTarget(u);
                                  setScopeDesignations(u.assignedDesignations || []);
                                }}
                                className="font-semibold underline hover:text-indigo-900 dark:hover:text-cyan-200"
                              >
                                Edit Scope
                              </button>
                            )}
                          </div>
                        )}
                        {u.specialNotes?.[String(new Date().getFullYear())] && (
                          <div
                            className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 truncate max-w-xs"
                            title={u.specialNotes[String(new Date().getFullYear())]}
                          >
                            විශේෂ සටහන් ({new Date().getFullYear()}):{' '}
                            {trText(u.specialNotes[String(new Date().getFullYear())], lang)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">{casRem}</span>
                        <span className="text-slate-400"> / {u.balance.casualAllocated}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">{vacRem}</span>
                        <span className="text-slate-400">
                          {' '}
                          / {u.balance.vacationAllocated + u.balance.vacationCarriedForward}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span className={u.active ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>
                          {u.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPoduOfficer(u)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline"
                          title="Print Official General 190 (පොදු 190) Register"
                        >
                          <Printer className="w-3 h-3" />
                          <span>පොදු 190</span>
                        </button>
                        {canEditStaffId && !isProtectedSuper && (
                          <button
                            type="button"
                            onClick={() => openEditOrgModal(u)}
                            className="text-xs font-medium text-sky-700 dark:text-cyan-300 hover:underline"
                          >
                            {t(lang, 'editDesignationBtn')}
                          </button>
                        )}
                        {canManageUsers && !isProtectedSuper && (
                          <button
                            type="button"
                            onClick={() => openResetPasswordModal(u)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:underline"
                            title="Reset / Change Officer Password"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>{t(lang, 'resetPasswordBtn')}</span>
                          </button>
                        )}
                        {canAdjustBalance &&
                          !isProtectedSuper &&
                          matchesAssignedDesignation(currentUser, u.designation) && (
                            <>
                              <button
                                type="button"
                                onClick={() => openLieuModal(u)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:underline"
                                title="Record Lieu Leave (හිලව් නිවාඩු) directly without Super Admin approval"
                              >
                                <CalendarPlus className="w-3 h-3" />
                                <span>+ Lieu</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openSpecialNoteModal(u)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300 hover:underline"
                                title="Add or Edit Year-Specific Special Note (විශේෂ සටහන්) for General 190"
                              >
                                <StickyNote className="w-3 h-3" />
                                <span>
                                  {u.specialNotes?.[String(new Date().getFullYear())] ? 'Edit 190 Note' : '190 Special Note'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openAdjustModal(u)}
                                className="text-xs font-medium text-[#1E3A5F] dark:text-cyan-300 hover:underline"
                              >
                                Balance
                              </button>
                            </>
                          )}
                        {canManageUsers && !isProtectedSuper && (
                          <button
                            type="button"
                            onClick={() => openWorkflowRolesModal(u)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 dark:text-cyan-300 hover:underline"
                            title="Appoint Check By / Accounts 35A / Pay Recommend / Pay Approve officers & Fingerprint ID"
                          >
                            <ClipboardCheck className="w-3 h-3" />
                            <span>Appoint Roles / FP</span>
                          </button>
                        )}
                        {canManageUsers && u.id !== currentUser.id && !isProtectedSuper && (
                          <>
                            {!(u.role === 'SYSTEM_ADMIN' && u.active) && (
                              <button
                                type="button"
                                onClick={() => setTransferTarget(u)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-cyan-200 hover:underline"
                                title="Appoint as System Admin (inactivates previous System Admin)"
                              >
                                <UserCog className="w-3 h-3" />
                                <span>Set SysAdmin</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline"
                            >
                              {u.active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRemoveTarget(u)}
                              className="text-xs font-medium text-red-700 dark:text-red-300 hover:underline"
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'staff-lookup' && canEditStaffId && (
        <StaffLeaveLookupTab
          users={users}
          requests={requests}
          fieldDuties={fieldDuties}
          lang={lang}
          onOpenPodu190={setPoduOfficer}
        />
      )}

      {tab === 'reports' && canEditStaffId && (
        <LeaveReportsTab
          users={users}
          requests={requests}
          rules={rules}
          lang={lang}
          onOpenPodu190={setPoduOfficer}
          onOpenBulkPodu190={() => setShowBulkPodu190(true)}
          onDownloadFullBackup={handleFullExcelBackup}
        />
      )}

      {tab === 'holidays' && canManageUsers && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddHoliday}
            className="lg:col-span-4 glass-surface rounded-2xl p-6 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
              <CalendarPlus className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
              <span>Add Gazette / Poya Holiday</span>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Date</label>
              <input
                type="date"
                required
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Holiday Name (English)
              </label>
              <input
                type="text"
                required
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Holiday Name (සිංහල)
              </label>
              <input
                type="text"
                value={holNameSi}
                onChange={(e) => setHolNameSi(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Category</label>
              <select
                value={holCategory}
                onChange={(e) => setHolCategory(e.target.value as 'POYA' | 'PUBLIC' | 'MERCANTILE')}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              >
                <option value="PUBLIC">Public & Bank Holiday</option>
                <option value="POYA">Full Moon Poya Day</option>
                <option value="MERCANTILE">Special Mercantile / District</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all shadow-sm"
            >
              Add to Holiday Register
            </button>
          </form>

          <div className="lg:col-span-8 glass-surface rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Registered Public & Poya Holidays (Excluded from Leave Day Count)
              </h3>
            </div>
            <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-200/50 dark:divide-white/10">
              {holidays.map((h) => (
                <div key={h.id} className="px-6 py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">{h.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums text-slate-700 dark:text-cyan-300">{h.date}</span> · {h.category} · {h.nameSi}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteHoliday(h.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-300 rounded-md hover:bg-red-50 dark:hover:bg-red-950/60"
                    title="Remove holiday"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'rules' && canManageUsers && (
        <form onSubmit={handleSaveRules} className="glass-surface rounded-2xl p-6 space-y-6">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 pb-4">
            <Sliders className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
            <span>Establishments Code & PA Circular Parameters</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Casual Leave (Permanent / Yr)
              </label>
              <input
                type="number"
                value={rulesDraft.casualEntitlementPermanent}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, casualEntitlementPermanent: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Max Consecutive Casual Days
              </label>
              <input
                type="number"
                value={rulesDraft.maxConsecutiveCasualDays}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, maxConsecutiveCasualDays: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Vacation Leave (Permanent / Yr)
              </label>
              <input
                type="number"
                value={rulesDraft.vacationEntitlementPermanent}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, vacationEntitlementPermanent: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Vacation Carry-Forward Max
              </label>
              <input
                type="number"
                value={rulesDraft.vacationCarryForwardMax}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, vacationCarryForwardMax: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Short Leave Max / Month
              </label>
              <input
                type="number"
                value={rulesDraft.shortLeaveMaxPerMonth}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, shortLeaveMaxPerMonth: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Leave Officer Approval Cap (Days)
              </label>
              <input
                type="number"
                value={rulesDraft.leaveOfficerApprovalCapDays}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, leaveOfficerApprovalCapDays: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Medical Leave (Full Pay / Yr)
              </label>
              <input
                type="number"
                value={rulesDraft.medicalEntitlementFullPay}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, medicalEntitlementFullPay: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                MC Required After Consecutive Days
              </label>
              <input
                type="number"
                value={rulesDraft.mcRequiredAfterDays}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, mcRequiredAfterDays: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {pickLang(
                  lang,
                  'Praja Savibala Officer Weekly Fingerprint Day',
                  'ප්‍රජා සවිබල ගැන්වීමේ නිලධාරීන්ගේ සතිපතා ඇඟිලි සලකුණු දිනය'
                )}
              </label>
              <select
                value={rulesDraft.prajaFingerprintDayOfWeek ?? 1}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, prajaFingerprintDayOfWeek: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              >
                {WEEKDAY_OPTIONS.map((d) => (
                  <option key={d.day} value={d.day}>
                    {d.en} / {d.si}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Circular Reference Citation
              </label>
              <input
                type="text"
                value={rulesDraft.circularReference}
                onChange={(e) => setRulesDraft({ ...rulesDraft, circularReference: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all shadow-sm"
            >
              Save Circular Parameters
            </button>
          </div>
        </form>
      )}

      {tab === 'audit' && (
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Immutable Security & Leave Action Audit Log
            </h3>
          </div>
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {log.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-900 dark:text-white">{log.actorName}</span> ·{' '}
                      <span className="text-slate-500 dark:text-slate-400">{log.actorRole}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono font-medium text-[#1E3A5F] dark:text-cyan-300 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'catalogs' && canEditStaffId && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Divisions (Locked to 10 Canonical Branches) */}
          <div className="glass-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-3">
              <Building2 className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {pickLang(lang, '10 Canonical Branches (Divisions)', 'ප්‍රධාන අංශ 10 (Divisions)')}
              </h3>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {pickLang(
                lang,
                'Divisions are standardized across e-Gov Manager, Leave Management, and Personal Files to the exact 10 branches below.',
                'e-Gov Manager, Leave සහ Personal Files පද්ධති 3 තුළම පහත ප්‍රධාන අංශ 10 පමණක් භාවිතා වේ.'
              )}
            </p>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
              {CANONICAL_BRANCHES_10.map((b) => (
                <div key={b.key} className="py-2 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200 font-medium">
                  <span className="truncate" title={b.leaveLabel}>
                    {lang === 'si' ? b.labelSi : lang === 'ta' ? b.labelTa : b.labelEn}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 shrink-0">
                    {b.key}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Designations */}
          <div className="glass-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-3">
              <Users className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Designations ({catalogs.designations.length})
              </h3>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddCatalogItem('designations', newCatalogDesig, () => setNewCatalogDesig(''), 'Designation');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                placeholder="Add new designation..."
                value={newCatalogDesig}
                onChange={(e) => setNewCatalogDesig(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg glass-input"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 border border-white/25 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
              {catalogs.designations.map((d) => {
                const isConfirming = confirmDeleteCatalog?.kind === 'designations' && confirmDeleteCatalog.name === d;
                return (
                  <div key={d} className="py-2 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200 font-medium">
                    <span className="truncate" title={d}>{d}</span>
                    {isConfirming ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={deletingCatalog}
                          onClick={() => handleDeleteCatalogItem('designations', d, 'Designation')}
                          className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded disabled:opacity-50"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCatalog(null)}
                          className="px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 rounded"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        title={`Delete "${d}"`}
                        onClick={() => setConfirmDeleteCatalog({ kind: 'designations', name: d })}
                        className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/50 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grama Niladhari Divisions */}
          <div className="glass-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-3">
              <Building2 className="w-4 h-4 text-sky-700 dark:text-cyan-300" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                GN Divisions / ග්‍රා.නි. වසම් ({catalogs.gnDivisions.length})
              </h3>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddCatalogItem('gn-divisions', newCatalogGn, () => setNewCatalogGn(''), 'GN Division');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                placeholder="Add GN Division (e.g. Walgama South)..."
                value={newCatalogGn}
                onChange={(e) => setNewCatalogGn(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg glass-input"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 border border-white/25 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
              {catalogs.gnDivisions.map((g) => {
                const isConfirming = confirmDeleteCatalog?.kind === 'gn-divisions' && confirmDeleteCatalog.name === g;
                return (
                  <div key={g} className="py-2 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200 font-medium">
                    <span className="truncate" title={g}>{g}</span>
                    {isConfirming ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={deletingCatalog}
                          onClick={() => handleDeleteCatalogItem('gn-divisions', g, 'GN Division')}
                          className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded disabled:opacity-50"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCatalog(null)}
                          className="px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 rounded"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        title={`Delete "${g}"`}
                        onClick={() => setConfirmDeleteCatalog({ kind: 'gn-divisions', name: g })}
                        className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/50 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <datalist id="admin-designations-list">
        {catalogs.designations.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <datalist id="admin-gn-divisions-list">
        {catalogs.gnDivisions.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>

      {/* Add User Modal */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Provision New Officer
              </h3>
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Full Name</label>
                  <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Official Email (Optional / අනිවාර්ය නොවේ)
                  </label>
                  <input type="email" placeholder="Optional" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg glass-input" />
                </div>
                {newRole === 'SUPER_ADMIN' ? (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Super Admin Login Username (No NIC or Staff ID required)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="e.g. ds_matara"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Employee Code / Staff ID (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="Leave blank or enter manually"
                        value={newEmpCode}
                        onChange={(e) => setNewEmpCode(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">NIC Number (Login ID)</label>
                      <input type="text" required value={newNic} onChange={(e) => setNewNic(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Fingerprint Machine ID (Optional / ඇඟිලි සලකුණු අංකය)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 104 or FP-104 (used to auto-match biometric PDF)"
                        value={newFingerprintId}
                        onChange={(e) => setNewFingerprintId(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Designation</label>
                  <input
                    type="text"
                    required
                    list="admin-designations-list"
                    placeholder="Select or type designation..."
                    value={newDesignation}
                    onChange={(e) => setNewDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Division</label>
                  <select value={newDivision} onChange={(e) => setNewDivision(e.target.value as DivisionName)} className="w-full px-3 py-2 text-sm rounded-lg glass-input">
                    {catalogs.divisions.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                {newRole !== 'SUPER_ADMIN' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Work Station (සේවා ස්ථානය)', 'සේවා ස්ථානය')}
                    </label>
                    <select
                      value={newWorkStation}
                      onChange={(e) => setNewWorkStation(e.target.value as WorkStationType | '')}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    >
                      <option value="">{pickLang(lang, 'Auto by Designation', 'තනතුර අනුව ස්වයංක්‍රීය')}</option>
                      <option value="OFFICE">{pickLang(lang, 'Office-Based (කාර්යාලගත — No GN Wasam)', 'කාර්යාලගත (ග්‍රා.නි. වසමක් අවශ්‍ය නොවේ)')}</option>
                      <option value="GN_WASAM">{pickLang(lang, 'GN Wasam Field Officer (ග්‍රා.නි. වසම්)', 'ග්‍රා.නි. වසම් සේවා')}</option>
                    </select>
                  </div>
                )}
                {newRole !== 'SUPER_ADMIN' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Fingerprint Machine Policy', 'ඇඟිලි සලකුණු ප්‍රතිපත්තිය')}
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={newFpPolicy}
                        onChange={(e) => setNewFpPolicy(e.target.value as FingerprintPolicyMode | '')}
                        className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                      >
                        <option value="">{pickLang(lang, 'Auto by Role / Designation', 'තනතුර අනුව ස්වයංක්‍රීය')}</option>
                        <option value="DAILY">{pickLang(lang, 'Daily Punch Required', 'දිනපතා අනිවාර්යයි')}</option>
                        <option value="WEEKLY_DAY">{pickLang(lang, 'Weekly Designated Day', 'සතියේ නම් කළ එක් දිනයක්')}</option>
                        <option value="EXEMPT">{pickLang(lang, 'Exempt (Does Not Use Machine)', 'යන්ත්‍රය භාවිතා නොකරයි')}</option>
                      </select>
                      {newFpPolicy === 'WEEKLY_DAY' && (
                        <select
                          value={newFpRequiredDay}
                          onChange={(e) => setNewFpRequiredDay(Number(e.target.value))}
                          className="w-40 px-2.5 py-2 text-sm rounded-lg glass-input"
                        >
                          {WEEKDAY_OPTIONS.map((d) => (
                            <option key={d.day} value={d.day}>{d.en}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                )}
                {(requiresGnDivision(newDesignation, newDivision, newWorkStation || undefined) || newGnDivision) && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-sky-800 dark:text-cyan-300 mb-1">
                      Serving Grama Niladhari Division / සේවා ග්‍රාම නිලධාරී වසම
                    </label>
                    <input
                      type="text"
                      required={requiresGnDivision(newDesignation, newDivision, newWorkStation || undefined)}
                      list="admin-gn-divisions-list"
                      placeholder="Select or type GN Division (e.g. Matara Town East)..."
                      value={newGnDivision}
                      onChange={(e) => setNewGnDivision(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">System Role</label>
                  <select value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)} className="w-full px-3 py-2 text-sm rounded-lg glass-input">
                    <option value="USER">Normal User (Staff Officer)</option>
                    <option value="LEAVE_OFFICER">Leave Officer (Leave Office)</option>
                    <option value="SYSTEM_ADMIN">System Admin</option>
                    {currentUser.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">Super Admin</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Appointment Grade</label>
                  <select value={newAppointment} onChange={(e) => setNewAppointment(e.target.value as AppointmentType)} className="w-full px-3 py-2 text-sm rounded-lg glass-input">
                    <option value="PERMANENT">Permanent Officer (21C / 24V)</option>
                    <option value="PRIMARY_MINOR">Primary / Minor Grade (21C / 14V)</option>
                    <option value="PROBATION">Probation (12C / 0V)</option>
                    <option value="CONTRACT">Contract / Casual (12C / 0V)</option>
                  </select>
                </div>
                {newRole !== 'SUPER_ADMIN' && (
                  <div className="sm:col-span-2 p-3 rounded-xl bg-sky-50/75 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-400/30 space-y-2">
                    <div className="text-xs font-semibold text-sky-950 dark:text-cyan-200">
                      General 177 / General 35A Workflow Roles (Multiple roles can be assigned to one officer):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newIsClaimOfficer}
                          onChange={(e) => setNewIsClaimOfficer(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>1. Check By / Claim Officer</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newIsFinancialOfficer}
                          onChange={(e) => setNewIsFinancialOfficer(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>2. Pay Recommend Officer (177 / 35A)</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newIsPayApproveOfficer}
                          onChange={(e) => setNewIsPayApproveOfficer(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>3. Pay Approve Officer (177 / 35A)</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newIsAccountsBranchOfficer}
                          onChange={(e) => setNewIsAccountsBranchOfficer(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>4. Accounts Branch Check By Officer (177 / 35A)</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer sm:col-span-2">
                        <input
                          type="checkbox"
                          checked={newIsAccountant}
                          onChange={(e) => setNewIsAccountant(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>5. Accountant (Final Payment Approval)</span>
                      </label>
                    </div>
                  </div>
                )}
                {newRole === 'LEAVE_OFFICER' && (
                  <div className="sm:col-span-2 p-3 rounded-xl bg-indigo-50/75 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-400/30 space-y-2">
                    <div className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                      Assigned Officer Designations for this Leave Officer (leave unchecked for All):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                      {catalogs.designations.map((desig) => (
                        <label key={desig} className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newAssignedDesignations.includes(desig)}
                            onChange={(e) => {
                              setNewAssignedDesignations((prev) =>
                                e.target.checked ? [...prev, desig] : prev.filter((x) => x !== desig)
                              );
                            }}
                            className="rounded border-slate-300"
                          />
                          <span className="truncate">{desig}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Date of First Appointment (පත්වීම් දිනය)
                  </label>
                  <input
                    type="date"
                    required
                    value={newApptDate}
                    onChange={(e) => setNewApptDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Brought-Forward Vacation Days</label>
                  <input type="number" min={0} max={rules.vacationCarryForwardMax} value={newCarriedForward} onChange={(e) => setNewCarriedForward(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      Temporary Password (පොදු මුරපදය — default: Leave@2026)
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewPassword('Leave@2026')}
                      className="text-[11px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      Use Leave@2026
                    </button>
                  </div>
                  <input type="text" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button type="button" onClick={() => setShowAddUser(false)} className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg">Create Officer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave Officer Designation Scope Modal */}
      {scopeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl rounded-2xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Leave Officer Designation Scope
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {scopeTarget.fullName} ({scopeTarget.employeeCode || scopeTarget.nic})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScopeTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLeaveOfficerScope} className="p-6 space-y-4">
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Select the specific officer designations this Leave Officer manages. Leave all unchecked to allow managing all designations.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto p-3 rounded-xl bg-slate-50/85 dark:bg-slate-950/55 border border-slate-200/80 dark:border-white/12">
                {catalogs.designations.map((desig) => (
                  <label key={desig} className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scopeDesignations.includes(desig)}
                      onChange={(e) => {
                        setScopeDesignations((prev) =>
                          e.target.checked ? [...prev, desig] : prev.filter((x) => x !== desig)
                        );
                      }}
                      className="rounded border-slate-300"
                    />
                    <span className="truncate">{desig}</span>
                  </label>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setScopeDesignations([])}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Clear (Allow All Designations)
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setScopeTarget(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 border border-white/25 rounded-lg"
                  >
                    Save Leave Officer Scope
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Designation / Division / GN Division / Appointment Date Modal */}
      {editOrgTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl rounded-2xl w-full max-w-md overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Edit Designation, Division &amp; Appointment
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {editOrgTarget.fullName} ({editOrgTarget.employeeCode || editOrgTarget.nic})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditOrgTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOrgAssignment} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Designation (තනතුර)
                </label>
                {canManageUsers ? (
                  <input
                    type="text"
                    required
                    list="admin-designations-list"
                    value={editDesig}
                    onChange={(e) => setEditDesig(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                ) : (
                  <div className="px-3 py-2 text-sm rounded-lg bg-slate-100/80 dark:bg-slate-950/50 text-slate-700 dark:text-slate-300">
                    {editDesig}
                  </div>
                )}
              </div>
              {canEditStaffId && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Employee Code / Staff ID (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Leave blank if not assigned"
                      value={editEmpCodeDraft}
                      onChange={(e) => setEditEmpCodeDraft(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Fingerprint ID (ඇඟිලි සලකුණු අංකය)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 104"
                      value={editFingerprintIdDraft}
                      onChange={(e) => setEditFingerprintIdDraft(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Date of First Appointment (පත්වීම් දිනය)
                </label>
                <input
                  type="date"
                  value={editApptDate}
                  onChange={(e) => setEditApptDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Division (අංශය)
                </label>
                <select
                  value={editDiv}
                  onChange={(e) => setEditDiv(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                >
                  {catalogs.divisions.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Work Station (සේවා ස්ථානය)', 'සේවා ස්ථානය')}
                </label>
                <select
                  value={editWorkStation}
                  onChange={(e) => setEditWorkStation(e.target.value as WorkStationType | '')}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                >
                  <option value="">{pickLang(lang, 'Auto by Designation', 'තනතුර අනුව ස්වයංක්‍රීය')}</option>
                  <option value="OFFICE">{pickLang(lang, 'Office-Based (කාර්යාලගත — No GN Wasam)', 'කාර්යාලගත (ග්‍රා.නි. වසමක් අවශ්‍ය නොවේ)')}</option>
                  <option value="GN_WASAM">{pickLang(lang, 'GN Wasam Field Officer (ග්‍රා.නි. වසම්)', 'ග්‍රා.නි. වසම් සේවා')}</option>
                </select>
              </div>
              {canManageUsers && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {pickLang(lang, 'Fingerprint Machine Policy', 'ඇඟිලි සලකුණු ප්‍රතිපත්තිය')}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={editFpPolicy}
                      onChange={(e) => setEditFpPolicy(e.target.value as FingerprintPolicyMode | '')}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    >
                      <option value="">{pickLang(lang, 'Auto by Role / Designation', 'තනතුර අනුව ස්වයංක්‍රීය')}</option>
                      <option value="DAILY">{pickLang(lang, 'Daily Punch Required', 'දිනපතා අනිවාර්යයි')}</option>
                      <option value="WEEKLY_DAY">{pickLang(lang, 'Weekly Designated Day', 'සතියේ නම් කළ එක් දිනයක්')}</option>
                      <option value="EXEMPT">{pickLang(lang, 'Exempt (Does Not Use Machine)', 'යන්ත්‍රය භාවිතා නොකරයි')}</option>
                    </select>
                    {editFpPolicy === 'WEEKLY_DAY' && (
                      <select
                        value={editFpRequiredDay}
                        onChange={(e) => setEditFpRequiredDay(Number(e.target.value))}
                        className="w-40 px-2.5 py-2 text-sm rounded-lg glass-input"
                      >
                        {WEEKDAY_OPTIONS.map((d) => (
                          <option key={d.day} value={d.day}>{d.en}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Grama Niladhari Division / සේවා ග්‍රාම නිලධාරී වසම{' '}
                  {requiresGnDivision(editDesig, editDiv, editWorkStation || undefined)
                    ? '(Required for GN / Field Officer)'
                    : '(Optional — Not Required)'}
                </label>
                <input
                  type="text"
                  required={requiresGnDivision(editDesig, editDiv, editWorkStation || undefined)}
                  list="admin-gn-divisions-list"
                  placeholder="Select or type GN Division..."
                  value={editGnDiv}
                  onChange={(e) => setEditGnDiv(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setEditOrgTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 border border-white/25 rounded-lg"
                >
                  Save Officer Details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Reset / Change Officer Password Modal */}
      {resetPwTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-amber-400/25 shadow-2xl rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Reset / Change Officer Password
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {resetPwTarget.fullName} ({resetPwTarget.nic || resetPwTarget.employeeCode || resetPwTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetPwTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetUserPassword} className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  New Password (min 8 characters)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetPwValue('Leave@2026');
                    setResetPwConfirm('Leave@2026');
                  }}
                  className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                >
                  Use Leave@2026
                </button>
              </div>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Enter new password..."
                value={resetPwValue}
                onChange={(e) => setResetPwValue(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              />
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Re-enter new password..."
                  value={resetPwConfirm}
                  onChange={(e) => setResetPwConfirm(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetPwMustChange}
                  onChange={(e) => setResetPwMustChange(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Require officer to change password on next sign-in</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setResetPwTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetPwBusy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-amber-600 to-orange-600 hover:brightness-110 border border-white/25 rounded-lg disabled:opacity-50"
                >
                  {resetPwBusy ? 'Resetting...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Balance Modal (All Categories) */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Adjust Leave Balances · {adjustTarget.fullName}
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-cyan-300">
                  {adjustTarget.employeeCode ? `Staff ID: ${adjustTarget.employeeCode}` : `NIC: ${adjustTarget.nic || '—'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdjustBalance} className="p-6 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Casual Allocated</label>
                  <input type="number" step="0.5" min={0} value={adjCasualAlloc} onChange={(e) => setAdjCasualAlloc(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Casual Used</label>
                  <input type="number" step="0.5" min={0} value={adjCasualUsed} onChange={(e) => setAdjCasualUsed(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Vacation Allocated</label>
                  <input type="number" step="0.5" min={0} value={adjVacAlloc} onChange={(e) => setAdjVacAlloc(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Vacation B/F</label>
                  <input type="number" step="0.5" min={0} value={adjVacCF} onChange={(e) => setAdjVacCF(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Vacation Used</label>
                  <input type="number" step="0.5" min={0} value={adjVacUsed} onChange={(e) => setAdjVacUsed(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Medical Allocated</label>
                  <input type="number" step="0.5" min={0} value={adjMedAlloc} onChange={(e) => setAdjMedAlloc(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Medical Used</label>
                  <input type="number" step="0.5" min={0} value={adjMedUsed} onChange={(e) => setAdjMedUsed(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Duty Used (Days)</label>
                  <input type="number" step="0.5" min={0} value={adjDutyUsed} onChange={(e) => setAdjDutyUsed(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Special Used (Mat/Pat/Lieu)</label>
                  <input type="number" step="0.5" min={0} value={adjSpecialUsed} onChange={(e) => setAdjSpecialUsed(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">No-Pay Used (Days)</label>
                  <input type="number" step="0.5" min={0} value={adjNoPayUsed} onChange={(e) => setAdjNoPayUsed(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input" />
                  {adjNoPayUsed > 0 && (
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {(() => {
                        const md = splitMonthsAndDays(adjNoPayUsed);
                        return `(${md.months} Mths ${md.days} Days)`;
                      })()}
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 text-xs font-mono tabular-nums text-slate-700 dark:text-cyan-200 flex flex-wrap gap-4">
                <span>Casual Rem: <strong>{Math.max(0, adjCasualAlloc - adjCasualUsed)}</strong></span>
                <span>Vacation Rem: <strong>{Math.max(0, adjVacAlloc + adjVacCF - adjVacUsed)}</strong></span>
                <span>Medical Rem: <strong>{Math.max(0, adjMedAlloc - adjMedUsed)}</strong></span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Mandatory Audit Reason / File Reference</label>
                <input type="text" required placeholder="e.g. Service transfer balance verified per File MDS/EST/44" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg glass-input" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button type="button" onClick={() => setAdjustTarget(null)} className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg">Save Adjustment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Year-Specific Podu 190 Special Note Modal (Leave Officer Only) */}
      {noteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  පොදු 190 විශේෂ සටහන් (Special Note) · {noteTarget.fullName}
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-cyan-300">
                  {noteTarget.employeeCode ? `Staff ID: ${noteTarget.employeeCode} · ` : ''}{trText(noteTarget.designation, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => handleSaveSpecialNote(e)} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1" htmlFor="special-note-year">
                    Applicable Year (වර්ෂය)
                  </label>
                  <select
                    id="special-note-year"
                    value={noteYear}
                    onChange={(e) => handleNoteYearChange(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  >
                    {Array.from(
                      new Set([
                        ...Array.from({ length: 8 }, (_, idx) => new Date().getFullYear() + 1 - idx),
                        ...Object.keys(noteTarget.specialNotes || {}).map(Number),
                      ])
                    )
                      .filter((y) => Number.isFinite(y) && y >= 2000 && y <= 2100)
                      .sort((a, b) => b - a)
                      .map((yr) => (
                        <option key={yr} value={yr}>
                          {yr} {noteTarget.specialNotes?.[String(yr)] ? '• (Has Note)' : ''}
                        </option>
                      ))}
                  </select>
                </div>
                {Object.keys(noteTarget.specialNotes || {}).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.keys(noteTarget.specialNotes || {})
                      .sort((a, b) => b.localeCompare(a))
                      .map((yrKey) => (
                        <button
                          key={yrKey}
                          type="button"
                          onClick={() => handleNoteYearChange(Number(yrKey))}
                          className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors ${
                            String(noteYear) === yrKey
                              ? 'bg-amber-100 dark:bg-amber-500/25 border-amber-400 text-amber-950 dark:text-amber-100 font-semibold'
                              : 'bg-slate-100/80 dark:bg-white/10 border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {yrKey}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1" htmlFor="special-note-text">
                  Special Note for {noteYear} (Appears on General 190 PDF &amp; Word)
                </label>
                <textarea
                  id="special-note-text"
                  rows={4}
                  maxLength={1000}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Enter official special note for this year (e.g. Acting appointment, transfer details, leave adjustment remark)..."
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Printed under &quot;විශේෂ සටහන් (Special Note)&quot; on General 190</span>
                  <span className="font-mono tabular-nums">{noteDraft.length} / 1000</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <div>
                  {noteTarget.specialNotes?.[String(noteYear)] && (
                    <button
                      type="button"
                      disabled={noteBusy}
                      onClick={(e) => handleSaveSpecialNote(e, '')}
                      className="px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/30 rounded-lg disabled:opacity-50"
                    >
                      Clear {noteYear} Note
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNoteTarget(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={noteBusy}
                    className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg disabled:opacity-50"
                  >
                    {noteBusy ? 'Saving...' : `Save ${noteYear} Note`}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Final Leave Entry Modal (Leave Officer / Super Admin) */}
      {showManualLeave && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Manual / Correction &amp; Prior-Year Leave Entry
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  For correcting mistaken leave types (වැරදුණු නිවාඩු නිවැරදි කිරීමට) or entering prior-year records into පොදු 190.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManualLeave(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitManualLeave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Lookup by NIC or Staff ID
                  </label>
                  <input
                    type="text"
                    required
                    list="staff-id-list"
                    placeholder="Enter NIC or Staff ID"
                    value={manStaffId}
                    onChange={(e) => setManStaffId(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg glass-input"
                  />
                  <datalist id="staff-id-list">
                    {scopedUsersForLeaveOfficer.map((u) => (
                      <option key={u.id} value={u.nic || u.employeeCode}>
                        {u.fullName}{u.employeeCode ? ` (${u.employeeCode})` : ''} — {u.designation}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Final Leave Type
                  </label>
                  <select
                    value={manLeaveType}
                    onChange={(e) => {
                      const nextType = e.target.value as LeaveType;
                      setManLeaveType(nextType);
                      const nextRet =
                        nextType === 'HALF_DAY' || nextType === 'SHORT_LEAVE'
                          ? manStartDate
                          : manReturnDate <= manStartDate
                            ? addCalendarDays(manStartDate, 1)
                            : manReturnDate;
                      setManReturnDate(nextRet);
                      const effEnd =
                        nextType === 'HALF_DAY' || nextType === 'SHORT_LEAVE'
                          ? manStartDate
                          : getLastLeaveDateBeforeReturn(manStartDate, nextRet, nextType);
                      const d = effEnd
                        ? calculateWorkingDays(
                            manStartDate,
                            effEnd,
                            nextType,
                            holidays,
                            'NONE',
                            isWeekendHolidayLeaveEligible(manualMatchedOfficer)
                          )
                        : 0;
                      setManWorkingDays(d);
                      const md = splitMonthsAndDays(d);
                      setManMonths(md.months);
                      setManDays(md.days);
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  >
                    <option value="CASUAL">Casual Leave (අනියම්)</option>
                    <option value="VACATION">Vacation Leave (වාර්ෂික)</option>
                    <option value="MEDICAL">Medical Leave (වෛද්‍ය / අසනීප නිවාඩු)</option>
                    <option value="LAPSED">Lapsed Vacation / Ikuth Niwadu (ඉකුත් විවේක නිවාඩු)</option>
                    <option value="HALF_PAY">Half Pay Leave (අඩ වැටුප් / පඩි භාග)</option>
                    <option value="HALF_DAY">Half Day</option>
                    <option value="SHORT_LEAVE">Short Leave</option>
                    <option value="DUTY">Duty Leave</option>
                    <option value="LIEU">Lieu Leave (හිලව් නිවාඩු)</option>
                    <option value="LOCAL">Local Leave — Study / Training / Special (දේශීය නිවාඩු)</option>
                    <option value="FOREIGN">Foreign Leave — Out of Island (විදේශීය නිවාඩු)</option>
                    <option value="MATERNITY">Maternity Leave</option>
                    <option value="PATERNITY">Paternity Leave</option>
                    <option value="NO_PAY">No-Pay Leave (වැටුප් රහිත)</option>
                  </select>
                </div>
              </div>

              {(manLeaveType === 'FOREIGN' || manLeaveType === 'LOCAL') && (
                <div className="p-3 rounded-xl bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/30 space-y-2">
                  <div className="text-[11px] font-medium text-amber-900 dark:text-amber-200">
                    ප්‍රාදේශීය ලේකම්ගේ ලිඛිත අනුමැතිය අනුව Leave Officer හට කෙලින්ම ඇතුළත් කළ හැක. ශේෂය අඩු කළ යුතු කාණ්ඩය තෝරන්න:
                  </div>
                  <select
                    value={manBalanceImpact}
                    onChange={(e) => setManBalanceImpact(e.target.value as 'VACATION' | 'NO_PAY')}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  >
                    <option value="VACATION">Deduct from Vacation Leave Balance (විවේක නිවාඩු ශේෂයෙන් අඩු කරන්න)</option>
                    <option value="NO_PAY">Record under No-Pay Leave (වැටුප් රහිත ලෙස සටහන් කරන්න)</option>
                  </select>
                </div>
              )}

              {manLeaveType === 'LAPSED' && (
                <div className="p-3 rounded-xl bg-indigo-50/85 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-400/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                      Past 5 Years Vacation Balances (ඉකුත් විවේක නිවාඩු ශේෂය)
                    </div>
                    <select
                      value={manLapsedYear}
                      onChange={(e) => setManLapsedYear(e.target.value)}
                      className="px-2.5 py-1 text-xs font-mono font-semibold rounded-lg glass-input"
                      aria-label="Deduct Lapsed Leave from Year"
                    >
                      {past5Years.map((yr) => {
                        const pb =
                          manualMatchedOfficer?.pastBalances?.[String(yr)] ||
                          (manualMatchedOfficer
                            ? getDefaultPastYearBalance(yr, manualMatchedOfficer.appointmentType, rules)
                            : null);
                        const rem = pb ? Math.max(0, pb.vacationAllocated - pb.vacationUsed) : 0;
                        return (
                          <option key={yr} value={String(yr)}>
                            Deduct from {yr} {pb ? `(Vac Rem: ${rem}d)` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  {manualMatchedOfficer ? (
                    <div className="overflow-x-auto border border-indigo-200/70 dark:border-indigo-500/25 rounded-lg">
                      <table className="w-full text-left border-collapse text-[11px] font-mono tabular-nums">
                        <thead className="bg-indigo-100/70 dark:bg-indigo-900/50 text-indigo-950 dark:text-indigo-200">
                          <tr>
                            <th className="py-1.5 px-2.5">Year</th>
                            <th className="py-1.5 px-2.5 text-right">Vac Alloc</th>
                            <th className="py-1.5 px-2.5 text-right">Vac Used</th>
                            <th className="py-1.5 px-2.5 text-right">Vac Remaining</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-indigo-200/50 dark:divide-indigo-500/20 text-slate-800 dark:text-slate-200">
                          {past5Years.map((yr) => {
                            const pb =
                              manualMatchedOfficer.pastBalances?.[String(yr)] ||
                              getDefaultPastYearBalance(yr, manualMatchedOfficer.appointmentType, rules);
                            const rem = Math.max(0, pb.vacationAllocated - pb.vacationUsed);
                            return (
                              <tr
                                key={yr}
                                className={
                                  String(yr) === manLapsedYear
                                    ? 'bg-indigo-100/60 dark:bg-cyan-500/15 font-bold'
                                    : ''
                                }
                              >
                                <td className="py-1 px-2.5">{yr}</td>
                                <td className="py-1 px-2.5 text-right">{pb.vacationAllocated}</td>
                                <td className="py-1 px-2.5 text-right">{pb.vacationUsed}</td>
                                <td className="py-1 px-2.5 text-right text-emerald-700 dark:text-emerald-300">{rem}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-[11px] text-indigo-800 dark:text-indigo-200">
                      Select or enter the officer&apos;s NIC / Staff ID above to inspect their past 5 years Vacation Leave balances.
                    </p>
                  )}
                </div>
              )}

              {manualMatchedOfficer && (
                <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-cyan-950/40 border border-sky-200/80 dark:border-cyan-400/30 text-xs text-slate-800 dark:text-cyan-100">
                  <strong>{manualMatchedOfficer.fullName}</strong> · {trText(manualMatchedOfficer.designation, lang)} ({trText(manualMatchedOfficer.division, lang)})
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Leave Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={manStartDate}
                    onChange={(e) => {
                      const v = e.target.value;
                      setManStartDate(v);
                      const nextRet =
                        manLeaveType === 'HALF_DAY' || manLeaveType === 'SHORT_LEAVE'
                          ? v
                          : manReturnDate <= v
                            ? addCalendarDays(v, 1)
                            : manReturnDate;
                      setManReturnDate(nextRet);
                      const effEnd =
                        manLeaveType === 'HALF_DAY' || manLeaveType === 'SHORT_LEAVE'
                          ? v
                          : getLastLeaveDateBeforeReturn(v, nextRet, manLeaveType);
                      const d = effEnd
                        ? calculateWorkingDays(
                            v,
                            effEnd,
                            manLeaveType,
                            holidays,
                            'NONE',
                            isWeekendHolidayLeaveEligible(manualMatchedOfficer)
                          )
                        : 0;
                      setManWorkingDays(d);
                      const md = splitMonthsAndDays(d);
                      setManMonths(md.months);
                      setManDays(md.days);
                      if (v.length >= 4 && Number(v.slice(0, 4)) !== new Date().getFullYear()) {
                        setManDeduct(false);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {manLeaveType === 'HALF_DAY' || manLeaveType === 'SHORT_LEAVE'
                      ? 'Leave Date'
                      : 'Date of Return to Service (නැවත සේවයට පැමිණෙන දිනය)'}
                  </label>
                  <input
                    type="date"
                    required
                    min={
                      manLeaveType === 'HALF_DAY' || manLeaveType === 'SHORT_LEAVE'
                        ? manStartDate
                        : addCalendarDays(manStartDate, 1)
                    }
                    value={manLeaveType === 'HALF_DAY' || manLeaveType === 'SHORT_LEAVE' ? manStartDate : manReturnDate}
                    disabled={manLeaveType === 'HALF_DAY' || manLeaveType === 'SHORT_LEAVE'}
                    onChange={(e) => {
                      const ret = e.target.value;
                      setManReturnDate(ret);
                      const effEnd = getLastLeaveDateBeforeReturn(manStartDate, ret, manLeaveType);
                      const d = effEnd
                        ? calculateWorkingDays(
                            manStartDate,
                            effEnd,
                            manLeaveType,
                            holidays,
                            'NONE',
                            isWeekendHolidayLeaveEligible(manualMatchedOfficer)
                          )
                        : 0;
                      setManWorkingDays(d);
                      const md = splitMonthsAndDays(d);
                      setManMonths(md.months);
                      setManDays(md.days);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-60"
                  />
                </div>
              </div>

              {usesMonthsAndDaysMan(manLeaveType, manBalanceImpact) ? (
                <div className="p-3 rounded-xl bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 space-y-2">
                  <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    පොදු 190 (Podu 190) වාර්තාවේ <strong>මාස (Months)</strong> සහ <strong>දින (Days)</strong> ලෙස දැක්වීම සඳහා:
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        මාස (Months)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={manMonths}
                        onChange={(e) => {
                          const m = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          setManMonths(m);
                          setManWorkingDays(Number((m * 30 + manDays).toFixed(1)));
                        }}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        දින (Days)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={31}
                        value={manDays}
                        onChange={(e) => {
                          const d = Math.max(0, Number(e.target.value) || 0);
                          setManDays(d);
                          setManWorkingDays(Number((manMonths * 30 + d).toFixed(1)));
                        }}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Total Days
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={1825}
                        required
                        value={manWorkingDays}
                        onChange={(e) => setManWorkingDays(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Final Working Days</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={1825}
                    required
                    value={manWorkingDays}
                    onChange={(e) => setManWorkingDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
              )}

              <label className="flex items-start gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manDeduct}
                  onChange={(e) => setManDeduct(e.target.checked)}
                  className="rounded border-slate-300 mt-0.5"
                />
                <span>
                  Deduct from current-year balance (uncheck for prior-year records or pure register corrections)
                </span>
              </label>

              {manLeaveType === 'DUTY' && (
                <div className="p-3 rounded-xl bg-sky-50/75 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-400/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-sky-950 dark:text-cyan-200 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{t(lang, 'dutyLetterLabel')}</span>
                    </label>
                    <span className="text-[11px] text-sky-800/80 dark:text-cyan-300/80">
                      {t(lang, 'dutyLetterUploadHint')}
                    </span>
                  </div>
                  {manDutyLetterDataUrl ? (
                    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-sky-200/80 dark:border-sky-500/30">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{manDutyLetterName}</p>
                        {manDutyLetterSize !== undefined && (
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {formatFileSize(manDutyLetterSize)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setManDutyLetterName('');
                          setManDutyLetterSize(undefined);
                          setManDutyLetterDataUrl('');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 rounded-md shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{t(lang, 'removeDutyLetter')}</span>
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-sky-300 dark:border-cyan-400/40 bg-white/65 dark:bg-slate-900/50 hover:bg-white/90 dark:hover:bg-slate-900/75 text-xs font-medium text-sky-900 dark:text-cyan-200 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{manDutyLetterBusy ? 'Processing...' : 'Attach Duty Letter (PDF, JPG, PNG, WebP)'}</span>
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        disabled={manDutyLetterBusy}
                        onChange={handleManDutyLetterChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}

              {manLeaveType === 'MEDICAL' && (
                <div className="p-3 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-400/30 space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                      Medical Certificate / Doctor Ref No. (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. MC-2026-0412"
                      value={manMedicalCertRef}
                      onChange={(e) => setManMedicalCertRef(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-lg glass-input"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{t(lang, 'medicalLetterLabel')}</span>
                    </label>
                    <span className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                      {t(lang, 'medicalLetterUploadHint')}
                    </span>
                  </div>
                  {manMedLetterDataUrl ? (
                    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-emerald-200/80 dark:border-emerald-500/30">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{manMedLetterName}</p>
                        {manMedLetterSize !== undefined && (
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {formatFileSize(manMedLetterSize)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setManMedLetterName('');
                          setManMedLetterSize(undefined);
                          setManMedLetterDataUrl('');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 rounded-md shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{t(lang, 'removeDutyLetter')}</span>
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-emerald-300 dark:border-emerald-400/40 bg-white/65 dark:bg-slate-900/50 hover:bg-white/90 dark:hover:bg-slate-900/75 text-xs font-medium text-emerald-900 dark:text-emerald-200 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{manMedLetterBusy ? 'Processing...' : 'Attach Doctor Letter / Medical Certificate (PDF, JPG, PNG, WebP)'}</span>
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        disabled={manMedLetterBusy}
                        onChange={handleManMedLetterChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Official Note / Leave Reason
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Recorded from paper General 125 / approved file entry"
                  value={manReason}
                  onChange={(e) => setManReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button type="button" onClick={() => setShowManualLeave(false)} className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg">Record Final Leave</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Lieu Leave (හිලව් නිවාඩු) Manual Entry Modal — Leave Officer Direct Entry */}
      {showLieuModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-teal-400/25 shadow-2xl rounded-2xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  හිලව් නිවාඩු ඇතුළත් කිරීම (Add Lieu Leave)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Leave Officer Direct Entry · Super Admin අනුමැතිය අවශ්‍ය නොවේ (Establishments Code Ch. XII §25)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLieuModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitLieuLeave} className="p-6 space-y-4">
              <div className="p-3 rounded-xl bg-teal-50/90 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-500/30 text-xs text-teal-900 dark:text-teal-100 leading-relaxed">
                මෙමගින් ඇතුළත් කරන <strong>හිලව් නිවාඩු (LIEU)</strong> කෙලින්ම <strong>Approved</strong> ලෙස{' '}
                <strong>පොදු 190</strong> ලේඛනයට සහ Special Used ගිණුමට එක් වේ. Casual / Vacation ශේෂයන්ගෙන් අඩු නොවේ.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Officer NIC or Staff ID
                  </label>
                  <input
                    type="text"
                    required
                    list="lieu-staff-id-list"
                    placeholder="Enter NIC or Staff ID"
                    value={lieuStaffId}
                    onChange={(e) => setLieuStaffId(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg glass-input"
                  />
                  <datalist id="lieu-staff-id-list">
                    {scopedUsersForLeaveOfficer.map((u) => (
                      <option key={u.id} value={u.nic || u.employeeCode}>
                        {u.fullName}{u.employeeCode ? ` (${u.employeeCode})` : ''} — {u.designation}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    රාජකාරි කළ දිනය (Holiday / Weekend Worked)
                  </label>
                  <input
                    type="date"
                    required
                    value={lieuDutyDate}
                    onChange={(e) => setLieuDutyDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
              </div>

              {lieuMatchedOfficer && (
                <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-cyan-950/40 border border-sky-200/80 dark:border-cyan-400/30 text-xs text-slate-800 dark:text-cyan-100">
                  <strong>{lieuMatchedOfficer.fullName}</strong> · {trText(lieuMatchedOfficer.designation, lang)} ({trText(lieuMatchedOfficer.division, lang)})
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Lieu Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={lieuStartDate}
                    onChange={(e) => {
                      const v = e.target.value;
                      setLieuStartDate(v);
                      const nextRet = lieuReturnDate <= v ? addCalendarDays(v, 1) : lieuReturnDate;
                      setLieuReturnDate(nextRet);
                      const effEnd = getLastLeaveDateBeforeReturn(v, nextRet, 'LIEU');
                      setLieuWorkingDays(
                        (effEnd
                          ? calculateWorkingDays(
                              v,
                              effEnd,
                              'LIEU',
                              holidays,
                              'NONE',
                              isWeekendHolidayLeaveEligible(lieuMatchedOfficer)
                            )
                          : 0) || 1
                      );
                      if (v.length >= 4 && Number(v.slice(0, 4)) !== new Date().getFullYear()) {
                        setLieuDeduct(false);
                      } else {
                        setLieuDeduct(true);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Date of Return to Service
                  </label>
                  <input
                    type="date"
                    required
                    min={addCalendarDays(lieuStartDate, 1)}
                    value={lieuReturnDate}
                    onChange={(e) => {
                      const ret = e.target.value;
                      setLieuReturnDate(ret);
                      const effEnd = getLastLeaveDateBeforeReturn(lieuStartDate, ret, 'LIEU');
                      setLieuWorkingDays(
                        (effEnd
                          ? calculateWorkingDays(
                              lieuStartDate,
                              effEnd,
                              'LIEU',
                              holidays,
                              'NONE',
                              isWeekendHolidayLeaveEligible(lieuMatchedOfficer)
                            )
                          : 0) || 1
                      );
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Working Days
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={365}
                    required
                    value={lieuWorkingDays}
                    onChange={(e) => setLieuWorkingDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lieuDeduct}
                  onChange={(e) => setLieuDeduct(e.target.checked)}
                  className="rounded border-slate-300 mt-0.5"
                />
                <span>
                  Update current-year Special Used count (uncheck if entering a prior-year record)
                </span>
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Duty Details / Approval Note (රාජකාරි විස්තරය / ලිපි අංකය)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mobile service / Election / Disaster duty authorized by AO"
                  value={lieuNote}
                  onChange={(e) => setLieuNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setShowLieuModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={lieuBusy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-teal-700 to-emerald-700 hover:brightness-110 border border-white/25 rounded-lg disabled:opacity-60"
                >
                  {lieuBusy ? 'Saving...' : 'Save Lieu Leave (Approve Directly)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* System Admin Transfer Confirmation Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl rounded-2xl w-full max-w-md overflow-hidden p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Appoint New System Admin
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              Appointing <strong>{transferTarget.fullName}</strong> (
              <span className="font-mono">{transferTarget.employeeCode || transferTarget.nic}</span>) as{' '}
              <strong>SYSTEM_ADMIN</strong> will automatically mark any previous System Admin account as{' '}
              <strong>Inactive</strong> and revoke their active session.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAppointSystemAdmin}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 border border-white/25 rounded-lg"
              >
                Confirm Appointment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove Normal User Confirmation Modal */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-red-400/30 shadow-2xl rounded-2xl w-full max-w-md overflow-hidden p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Remove Staff Account
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              Remove <strong>{removeTarget.fullName}</strong> (
              <span className="font-mono">{removeTarget.employeeCode || removeTarget.nic}</span> · {removeTarget.role}) from active staff accounts? Historical leave entries and audit trail records will remain intact.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveUser}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 border border-white/20 rounded-lg"
              >
                Remove Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* General 190 (පොදු 190) Printable Officer Register */}
      {activePoduOfficer && (
        <Podu190Modal
          officer={activePoduOfficer}
          requests={requests}
          lang={lang}
          onClose={() => setPoduOfficer(null)}
          canEditSpecialNote={
            canAdjustBalance &&
            activePoduOfficer.role !== 'SUPER_ADMIN' &&
            matchesAssignedDesignation(currentUser, activePoduOfficer.designation)
          }
          onUpdated={onRefresh}
        />
      )}

      {/* Bulk All Officers General 190 Export Modal */}
      {showBulkPodu190 && (
        <BulkPodu190Modal users={users} requests={requests} lang={lang} onClose={() => setShowBulkPodu190(false)} />
      )}

      {/* Bulk Paste / Google Sheet Import Modal */}
      {showBulkImport && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-4xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Bulk Staff Import (Google Sheet Copy-Paste or Direct Pull)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Paste rows directly from Google Sheets / Excel (Name, Designation, NIC) or load from your connected Sheet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkImport(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {bulkResult ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/40 text-sm text-emerald-900 dark:text-emerald-200">
                    Created <strong>{bulkResult.createdCount}</strong> officer accounts.{' '}
                    {bulkResult.skipped.length > 0 && (
                      <span>Skipped {bulkResult.skipped.length} duplicate or incomplete rows.</span>
                    )}
                  </div>
                  {bulkResult.credentials.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Officers sign in using their <strong>NIC</strong> and temporary password (must change on first login).
                        </p>
                        <button
                          type="button"
                          onClick={() => downloadCredentialsCsv(bulkResult.credentials)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 border border-white/25 rounded-lg whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Credentials CSV</span>
                        </button>
                      </div>
                      <div className="max-h-64 overflow-y-auto border border-slate-200/80 dark:border-white/12 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50/80 dark:bg-slate-900/70 border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300">
                            <tr>
                              <th className="py-2 px-3">Code</th>
                              <th className="py-2 px-3">Name</th>
                              <th className="py-2 px-3">Login NIC</th>
                              <th className="py-2 px-3">Role</th>
                              <th className="py-2 px-3">Temp Password</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 font-mono text-slate-800 dark:text-slate-200">
                            {bulkResult.credentials.map((c, idx) => (
                              <tr key={`${c.nic}-${c.employeeCode || idx}`}>
                                <td className="py-2 px-3">{c.employeeCode || '—'}</td>
                                <td className="py-2 px-3 font-sans">{c.fullName}</td>
                                <td className="py-2 px-3">{c.nic}</td>
                                <td className="py-2 px-3">{c.role}</td>
                                <td className="py-2 px-3 font-semibold text-slate-900 dark:text-cyan-300">{c.tempPassword}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowBulkImport(false)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 border border-white/25 rounded-lg"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleExecuteBulkImport} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      Paste columns or upload CSV/TSV: <span className="font-mono text-slate-900 dark:text-cyan-300">Full Name | Designation | NIC</span> (optional: Division, Role, Email)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E3A5F] dark:text-cyan-200 bg-slate-100/90 dark:bg-cyan-500/15 hover:bg-slate-200 dark:hover:bg-cyan-500/25 border border-slate-200/70 dark:border-cyan-400/30 rounded-lg whitespace-nowrap cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload CSV / TSV</span>
                        <input
                          type="file"
                          accept=".csv,.tsv,.txt"
                          disabled={bulkBusy}
                          onChange={handleBulkCsvFile}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={handlePullFromSheet}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E3A5F] dark:text-cyan-200 bg-slate-100/90 dark:bg-cyan-500/15 hover:bg-slate-200 dark:hover:bg-cyan-500/25 border border-slate-200/70 dark:border-cyan-400/30 rounded-lg whitespace-nowrap"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${bulkBusy ? 'animate-spin' : ''}`} />
                        <span>Load from Connected Google Sheet</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={5}
                    value={pasteText}
                    onChange={(e) => parsePastedStaff(e.target.value)}
                    placeholder={`N.P. Silva\tManagement Service Officer\t198523401234\nK.G. Perera\tDevelopment Officer\t199012345678`}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg glass-input"
                  />

                  {bulkRows.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Preview ({bulkRows.length} officers ready) — Assign Leave Officer or Division before importing:
                      </p>
                      <div className="max-h-60 overflow-y-auto border border-slate-200/80 dark:border-white/12 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50/80 dark:bg-slate-900/70 border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300">
                            <tr>
                              <th className="py-2 px-3">Full Name</th>
                              <th className="py-2 px-3">Designation</th>
                              <th className="py-2 px-3">NIC</th>
                              <th className="py-2 px-3">Division</th>
                              <th className="py-2 px-3">Work Station</th>
                              <th className="py-2 px-3">GN Division</th>
                              <th className="py-2 px-3">Role</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                            {bulkRows.map((row, idx) => (
                              <tr key={`${row.nic}-${idx}`}>
                                <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">{row.fullName}</td>
                                <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{row.designation}</td>
                                <td className="py-2 px-3 font-mono text-slate-800 dark:text-cyan-300">{row.nic}</td>
                                <td className="py-2 px-3">
                                  <select
                                    value={row.division}
                                    onChange={(e) => {
                                      const next = [...bulkRows];
                                      next[idx] = { ...next[idx], division: e.target.value as DivisionName };
                                      setBulkRows(next);
                                    }}
                                    className="px-2 py-1 text-xs rounded glass-input"
                                  >
                                    {catalogs.divisions.map((d) => (
                                      <option key={d} value={d}>{d}</option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-2 px-3">
                                  <select
                                    value={row.workStation || ''}
                                    onChange={(e) => {
                                      const next = [...bulkRows];
                                      const v = e.target.value as WorkStationType | '';
                                      next[idx] = { ...next[idx], workStation: v || undefined };
                                      setBulkRows(next);
                                    }}
                                    className="px-2 py-1 text-xs rounded glass-input"
                                  >
                                    <option value="">Auto</option>
                                    <option value="OFFICE">Office</option>
                                    <option value="GN_WASAM">GN Wasam</option>
                                  </select>
                                </td>
                                <td className="py-2 px-3">
                                  <input
                                    type="text"
                                    list="admin-gn-divisions-list"
                                    placeholder={requiresGnDivision(row.designation, row.division, row.workStation) ? 'Select GN Division' : 'Optional'}
                                    value={row.gnDivision || ''}
                                    onChange={(e) => {
                                      const next = [...bulkRows];
                                      next[idx] = { ...next[idx], gnDivision: e.target.value || undefined };
                                      setBulkRows(next);
                                    }}
                                    className="w-36 px-2 py-1 text-xs rounded glass-input"
                                  />
                                </td>
                                <td className="py-2 px-3">
                                  <select
                                    value={row.role}
                                    onChange={(e) => {
                                      const next = [...bulkRows];
                                      next[idx] = { ...next[idx], role: e.target.value as UserRole };
                                      setBulkRows(next);
                                    }}
                                    className="px-2 py-1 text-xs rounded glass-input"
                                  >
                                    <option value="USER">Normal User</option>
                                    <option value="LEAVE_OFFICER">Leave Officer</option>
                                    <option value="SYSTEM_ADMIN">System Admin</option>
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 space-y-3">
                    {!bulkRandomPw && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                          Common Temporary Password (පොදු මුරපදය — min 8 chars)
                        </label>
                          <input
                          type="text"
                          required={!bulkRandomPw}
                          minLength={8}
                          placeholder="Leave@2026"
                          value={bulkTempPassword}
                          onChange={(e) => setBulkTempPassword(e.target.value)}
                          className="w-full max-w-sm px-3 py-1.5 text-sm font-mono rounded-lg glass-input"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          Officers log in with their NIC number and this shared temporary password, then change it to their own password after signing in.
                        </p>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Or generate unique random temporary passwords per officer (downloadable CSV)
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={bulkRandomPw}
                        onClick={() => setBulkRandomPw(!bulkRandomPw)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 ${
                          bulkRandomPw
                            ? 'bg-sky-600 dark:bg-cyan-500 border-sky-500 dark:border-cyan-300 dark:shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                            : 'bg-slate-300/80 dark:bg-slate-800 border-slate-400/50 dark:border-white/15'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                            bulkRandomPw ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                    <button
                      type="button"
                      onClick={() => setShowBulkImport(false)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={bulkBusy || bulkRows.length === 0}
                      className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg disabled:opacity-50"
                    >
                      {bulkBusy
                        ? bulkProgress
                          ? `Importing ${bulkProgress.done} / ${bulkProgress.total} officers...`
                          : 'Importing...'
                        : `Create ${bulkRows.length} Officer Account(s)`}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Past-Year Leave History Import Modal */}
      {showBulkHistory && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl rounded-2xl w-full max-w-5xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t(lang, 'past5YearsHistory')} (පෙර වසර 5ක නිවාඩු දත්ත)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Import or edit Casual Leave &amp; Vacation Leave used counts for the past 5 years ({past5Years.join(', ')}), or paste individual leave rows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkHistory(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitBulkHistory} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-3">
                <button
                  type="button"
                  onClick={() => setHistMode('PAST_BALANCES')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    histMode === 'PAST_BALANCES'
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] dark:bg-cyan-600 dark:border-cyan-400'
                      : 'bg-slate-100/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-white/15'
                  }`}
                >
                  Past 5 Years (Casual &amp; Vacation Counts)
                </button>
                <button
                  type="button"
                  onClick={() => setHistMode('ROWS')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    histMode === 'ROWS'
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] dark:bg-cyan-600 dark:border-cyan-400'
                      : 'bg-slate-100/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-white/15'
                  }`}
                >
                  Individual Historical Leave Rows
                </button>
              </div>

              {histMode === 'PAST_BALANCES' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-sky-50/80 dark:bg-cyan-950/40 border border-sky-200/80 dark:border-cyan-400/30 text-xs text-slate-700 dark:text-cyan-100">
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        Paste from Excel/Sheets: <span className="font-mono">NIC or Staff ID | Year | Casual Used | Vacation Used</span>
                      </p>
                      <p className="text-[11px] opacity-85 font-mono">
                        Example: 199012345678&#9;2025&#9;14&#9;18
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={loadScopedOfficersIntoPast5Grid}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-900 dark:text-cyan-100 bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-slate-700 border border-indigo-200 dark:border-cyan-400/30 rounded-lg shadow-sm"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Load Scoped Officers into Editable Grid</span>
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={past5Paste}
                    onChange={(e) => parsePastedPast5Balances(e.target.value)}
                    placeholder={`199012345678\t${past5Years[4] ?? 2025}\t12\t18\n199012345678\t${past5Years[3] ?? 2024}\t10\t20`}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg glass-input"
                  />

                  {past5Records.length > 0 && (
                    <div className="max-h-72 overflow-auto border border-slate-200/80 dark:border-white/12 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200">
                          <tr>
                            <th className="py-2 px-3">Officer / NIC</th>
                            {past5Years.map((yr) => (
                              <th key={yr} className="py-2 px-2 text-center font-mono border-l border-slate-200/60 dark:border-white/10">
                                <div>{yr}</div>
                                <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">Cas / Vac Used</div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                          {past5Records.map((rec, rIdx) => (
                            <tr key={`${rec.identifier}-${rIdx}`} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                              <td className="py-2 px-3 min-w-[160px]">
                                <div className="font-medium text-slate-900 dark:text-white truncate max-w-[180px]">
                                  {rec.fullName || rec.identifier}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500 dark:text-cyan-300">
                                  {rec.identifier}
                                </div>
                              </td>
                              {past5Years.map((yr) => {
                                const yrKey = String(yr);
                                const entry = rec.yearBalances[yrKey] || { casualUsed: 0, vacationUsed: 0 };
                                return (
                                  <td key={yr} className="py-1.5 px-2 border-l border-slate-200/60 dark:border-white/10">
                                    <div className="flex items-center justify-center gap-1">
                                      <input
                                        type="number"
                                        min={0}
                                        max={60}
                                        step="0.5"
                                        aria-label={`${rec.identifier} ${yr} Casual Used`}
                                        value={entry.casualUsed}
                                        onChange={(e) => {
                                          const val = Math.max(0, Number(e.target.value) || 0);
                                          setPast5Records((prev) =>
                                            prev.map((row, idx) =>
                                              idx === rIdx
                                                ? {
                                                    ...row,
                                                    yearBalances: {
                                                      ...row.yearBalances,
                                                      [yrKey]: { ...entry, casualUsed: val },
                                                    },
                                                  }
                                                : row
                                            )
                                          );
                                        }}
                                        className="w-12 px-1 py-1 text-center font-mono text-xs rounded glass-input"
                                        title={`${yr} Casual Used`}
                                      />
                                      <input
                                        type="number"
                                        min={0}
                                        max={60}
                                        step="0.5"
                                        aria-label={`${rec.identifier} ${yr} Vacation Used`}
                                        value={entry.vacationUsed}
                                        onChange={(e) => {
                                          const val = Math.max(0, Number(e.target.value) || 0);
                                          setPast5Records((prev) =>
                                            prev.map((row, idx) =>
                                              idx === rIdx
                                                ? {
                                                    ...row,
                                                    yearBalances: {
                                                      ...row.yearBalances,
                                                      [yrKey]: { ...entry, vacationUsed: val },
                                                    },
                                                  }
                                                : row
                                            )
                                          );
                                        }}
                                        className="w-12 px-1 py-1 text-center font-mono text-xs rounded glass-input"
                                        title={`${yr} Vacation Used`}
                                      />
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-cyan-950/40 border border-sky-200/80 dark:border-cyan-400/30 text-xs text-slate-700 dark:text-cyan-100 space-y-1">
                    <p className="font-semibold">Supported Leave Types: CASUAL, VACATION, MEDICAL, LAPSED, HALF_PAY, HALF_DAY, SHORT_LEAVE, DUTY, LIEU, LOCAL, FOREIGN, MATERNITY, PATERNITY, NO_PAY</p>
                    <p className="text-[11px] opacity-85">Optional 7th column for LOCAL/FOREIGN: VACATION or NO_PAY</p>
                    <p className="font-mono text-[11px]">Example: 199012345678&#9;CASUAL&#9;2025-04-08&#9;2025-04-09&#9;2&#9;Sinhala New Year Leave</p>
                  </div>

                  <textarea
                    rows={6}
                    value={histPaste}
                    onChange={(e) => parsePastedHistory(e.target.value)}
                    placeholder={`199012345678\tCASUAL\t2025-04-08\t2025-04-09\t2\tPersonal\n198812345678\tVACATION\t2024-11-12\t2024-11-14\t3\tAnnual Leave`}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg glass-input"
                  />

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={histDeductCurrent}
                      onChange={(e) => setHistDeductCurrent(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>
                      Deduct from current-year balance if date matches current year (keep unchecked for prior years 2024, 2025, etc.)
                    </span>
                  </label>

                  {histRows.length > 0 && (
                    <div className="max-h-52 overflow-y-auto border border-slate-200/80 dark:border-white/12 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50/80 dark:bg-slate-900/70 border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300">
                          <tr>
                            <th className="py-2 px-3">NIC / Staff ID</th>
                            <th className="py-2 px-3">Type</th>
                            <th className="py-2 px-3">Dates</th>
                            <th className="py-2 px-3 text-right">Days</th>
                            <th className="py-2 px-3">Reason</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 font-mono text-slate-800 dark:text-slate-200">
                          {histRows.map((r, idx) => (
                            <tr key={idx}>
                              <td className="py-1.5 px-3 font-semibold">{r.employeeCode}</td>
                              <td className="py-1.5 px-3">{r.leaveType}</td>
                              <td className="py-1.5 px-3">{r.startDate} → {r.endDate}</td>
                              <td className="py-1.5 px-3 text-right">{r.workingDays}</td>
                              <td className="py-1.5 px-3 font-sans truncate max-w-xs">{r.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setShowBulkHistory(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    histBusy ||
                    (histMode === 'PAST_BALANCES' ? past5Records.length === 0 : histRows.length === 0)
                  }
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg disabled:opacity-50"
                >
                  {histBusy
                    ? 'Saving...'
                    : histMode === 'PAST_BALANCES'
                      ? `Save Past 5 Years (${past5Records.length} Officer(s))`
                      : `Import ${histRows.length} Record(s)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Workflow Officer Appointments & Fingerprint ID Modal */}
      {workflowTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl rounded-2xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Appoint Workflow Officers &amp; Fingerprint ID
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {workflowTarget.fullName} ({workflowTarget.employeeCode || workflowTarget.nic})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWorkflowTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveWorkflowRoles} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Assign General 177 (පොදු 177), Accounts General 35A (පොදු 35අ), and Biometric Fingerprint matching roles.{' '}
                <strong>One officer can hold multiple workflow roles simultaneously (එක් නිලධාරියෙකුට භූමිකා කිහිපයක් ලබා දිය හැක).</strong>
              </p>

              <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12">
                <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wfIsClaim}
                    onChange={(e) => setWfIsClaim(e.target.checked)}
                    className="rounded border-slate-300 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">1. Check By / Claim Officer (පරීක්ෂා කරන නිලධාරි)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Verifies Field Duty statements &amp; performs General 177 &quot;Check By&quot; stage.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wfIsFinancial}
                    onChange={(e) => setWfIsFinancial(e.target.checked)}
                    className="rounded border-slate-300 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">2. Pay Recommend Officer (ගෙවීම් නිර්දේශ නිලධාරි — පොදු 177 / 35A)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Recommends checked General 177 &amp; General 35A claims for Pay Approve.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wfIsPayApprove}
                    onChange={(e) => setWfIsPayApprove(e.target.checked)}
                    className="rounded border-slate-300 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">3. Pay Approve Officer (ගෙවීම් අනුමත නිලධාරි — පොදු 177 / 35A)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Approves General 177 &amp; General 35A claims &amp; forwards to Accounts Branch Check By Officer.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wfIsAccounts}
                    onChange={(e) => setWfIsAccounts(e.target.checked)}
                    className="rounded border-slate-300 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">4. Accounts Branch Check By Officer (ගිණුම් අංශ Check By — 177 / 35A)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Re-checks approved General 177 &amp; 35A vouchers, edits dates, times, hours &amp; amounts if needed, and forwards to Accountant Approve.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wfIsAccountant}
                    onChange={(e) => setWfIsAccountant(e.target.checked)}
                    className="rounded border-slate-300 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">5. Accountant (ගණකාධිකාරී — අවසන් අනුමැතිය)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Grants final Accountant Approval for General 177 / 35A vouchers and notifies applicant that Payment is Ready.
                    </div>
                  </div>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Biometric Fingerprint Machine ID (ඇඟිලි සලකුණු අංකය)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 104 or FP-104"
                  value={wfFingerprintId}
                  onChange={(e) => setWfFingerprintId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg glass-input"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Used to match rows automatically when the Leave Officer uploads the Daily In/Out PDF report.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {pickLang(lang, 'Work Station (සේවා ස්ථානය)', 'සේවා ස්ථානය')}
                  </label>
                  <select
                    value={wfWorkStation}
                    onChange={(e) => setWfWorkStation(e.target.value as WorkStationType | '')}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  >
                    <option value="">{pickLang(lang, 'Auto by Designation', 'තනතුර අනුව ස්වයංක්‍රීය')}</option>
                    <option value="OFFICE">{pickLang(lang, 'Office-Based (කාර්යාලගත)', 'කාර්යාලගත')}</option>
                    <option value="GN_WASAM">{pickLang(lang, 'GN Wasam (ග්‍රා.නි. වසම්)', 'ග්‍රා.නි. වසම්')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {pickLang(lang, 'Fingerprint Machine Policy', 'ඇඟිලි සලකුණු ප්‍රතිපත්තිය')}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={wfFpPolicy}
                      onChange={(e) => setWfFpPolicy(e.target.value as FingerprintPolicyMode | '')}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    >
                      <option value="">{pickLang(lang, 'Auto by Role', 'තනතුර අනුව')}</option>
                      <option value="DAILY">{pickLang(lang, 'Daily', 'දිනපතා')}</option>
                      <option value="WEEKLY_DAY">{pickLang(lang, 'Weekly Day', 'සතියේ එක් දිනක්')}</option>
                      <option value="EXEMPT">{pickLang(lang, 'Exempt', 'භාවිතා නොකරයි')}</option>
                    </select>
                    {wfFpPolicy === 'WEEKLY_DAY' && (
                      <select
                        value={wfFpRequiredDay}
                        onChange={(e) => setWfFpRequiredDay(Number(e.target.value))}
                        className="w-36 px-2 py-2 text-sm rounded-lg glass-input"
                      >
                        {WEEKDAY_OPTIONS.map((d) => (
                          <option key={d.day} value={d.day}>{d.en}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setWorkflowTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={wfBusy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg disabled:opacity-50"
                >
                  {wfBusy ? 'Saving...' : 'Save Appointments'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
