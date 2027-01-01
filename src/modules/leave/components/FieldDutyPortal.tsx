import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  Fingerprint,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { DigitalQrApprovalStamp } from '../../../components/DigitalQrApprovalStamp.tsx';
import { apiRequest, getAuthToken } from '../lib/api.ts';
import { cleanTimeDisplay, formatHrsMinsText } from '../lib/claimFormExport.ts';
import {
  dismissPaymentBackupReminderToday,
  downloadMonthlyPaymentsBackupXlsx,
  getLastPaymentBackupInfo,
  getPreviousMonthKey,
  isPaymentBackupDismissedToday,
  isPaymentSubjectOfficer,
} from '../lib/excelBackup.ts';
import { pickLang, t, trText, type Lang } from '../lib/i18n.ts';
import { getNonFieldLeaveDatesMap, matchesAssignedDesignation } from '../lib/leaveRules.ts';
import {
  actionPortalFieldDuty,
  checkPortalFieldDuties,
  deletePortalFieldDuty,
  upsertPortalFieldDuty,
} from '../lib/portalLocalStore.ts';
import type {
  AttendanceRecord,
  CircularRules,
  FieldDutyEntry,
  General177Claim,
  HolidayEntry,
  LeaveRequest,
  MissedFingerprintAck,
  StaffDirectoryEntry,
  StaffUser,
} from '../types/leave.ts';
import { AttendancePortal } from './AttendancePortal.tsx';
import { General177Portal } from './General177Portal.tsx';
import { OfficerAutocomplete } from './OfficerAutocomplete.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';

interface FieldDutyPortalProps {
  currentUser: StaffUser;
  fieldDuties: FieldDutyEntry[];
  general177Claims?: General177Claim[];
  attendanceRecords?: AttendanceRecord[];
  missedFingerprintAcks?: MissedFingerprintAck[];
  leaveRequests?: LeaveRequest[];
  holidays?: HolidayEntry[];
  rules?: CircularRules | null;
  coveringOptions: StaffDirectoryEntry[];
  allUsers: StaffUser[];
  lang: Lang;
  isPortalLocalMode?: boolean;
  onRefresh: () => void;
}

const FD_APPROVER_STORAGE_PREFIX = 'mds_saved_fd_approver_v1:';

function loadSavedFdApprover(userId: string, options: StaffDirectoryEntry[]): string {
  if (typeof window === 'undefined' || !userId) return '';
  try {
    const raw = window.localStorage.getItem(`${FD_APPROVER_STORAGE_PREFIX}${userId}`);
    if (!raw) return '';
    return options.some((o) => o.id === raw) ? raw : '';
  } catch {
    return '';
  }
}

function saveFdApprover(userId: string, approverId: string): void {
  if (typeof window === 'undefined' || !userId || !approverId) return;
  try {
    window.localStorage.setItem(`${FD_APPROVER_STORAGE_PREFIX}${userId}`, approverId);
  } catch {
    // Ignore storage error
  }
}

const DISMISSED_FP_FD_PREFIX = 'mds_dismissed_fp_fd_v1:';

function loadDismissedFpFdDates(userId: string): string[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = window.localStorage.getItem(`${DISMISSED_FP_FD_PREFIX}${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === 'string') : [];
  } catch {
    return [];
  }
}

function saveDismissedFpFdDates(userId: string, dates: string[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(`${DISMISSED_FP_FD_PREFIX}${userId}`, JSON.stringify(dates));
  } catch {
    // Ignore storage error
  }
}

function calcHoursBetween(outTime: string, endTime: string): string {
  const o = cleanTimeDisplay(outTime);
  const e = cleanTimeDisplay(endTime);
  const m1 = o.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  const m2 = e.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!m1 || !m2) return '';
  const mins1 = Number(m1[1]) * 60 + Number(m1[2]);
  const mins2 = Number(m2[1]) * 60 + Number(m2[2]);
  if (mins2 <= mins1) return '';
  return String(Math.round(((mins2 - mins1) / 60) * 100) / 100);
}

function formatMonthLabel(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym || 'All Months';
  const [y, m] = ym.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  return `${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} (${ym})`;
}

export const FieldDutyPortal: React.FC<FieldDutyPortalProps> = ({
  currentUser,
  fieldDuties,
  general177Claims = [],
  attendanceRecords = [],
  missedFingerprintAcks = [],
  leaveRequests = [],
  holidays = [],
  rules = null,
  coveringOptions,
  allUsers,
  lang,
  isPortalLocalMode = false,
  onRefresh,
}) => {
  const isSubjectOfficer =
    currentUser.role === 'LEAVE_OFFICER' ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'SUPER_ADMIN';
  const isClaimAuthorized =
    Boolean(currentUser.isClaimOfficer) ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'SUPER_ADMIN';
  const isAccountsAuthorized =
    Boolean(currentUser.isAccountsBranchOfficer) ||
    Boolean(currentUser.isAccountant) ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'SUPER_ADMIN';
  const isCheckingOfficer = Boolean(
    currentUser.isAccountsBranchOfficer ||
      currentUser.isFinancialOfficer ||
      currentUser.isPayApproveOfficer ||
      currentUser.isAccountant
  );
  const canViewFieldRegister = isSubjectOfficer || isClaimAuthorized || isCheckingOfficer;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [paymentBackupMonth, setPaymentBackupMonth] = useState<string>(() => getPreviousMonthKey());
  const [payBackupTick, setPayBackupTick] = useState(0);

  useEffect(() => {
    const onPayBackup = () => setPayBackupTick((n) => n + 1);
    window.addEventListener('matara-payment-backup-recorded', onPayBackup);
    return () => window.removeEventListener('matara-payment-backup-recorded', onPayBackup);
  }, []);

  const canUsePaymentBackup =
    isPaymentSubjectOfficer(currentUser) ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'SUPER_ADMIN';

  const paymentBackupBanner = useMemo(() => {
    void payBackupTick;
    if (!isPaymentSubjectOfficer(currentUser)) return null;
    const now = new Date();
    const prevKey = getPreviousMonthKey(now);
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevLabel = `${prevDate.toLocaleDateString(lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US', {
      year: 'numeric',
      month: 'long',
    })} (${prevKey})`;
    const last = getLastPaymentBackupInfo(currentUser.id);
    const needs = last?.month !== prevKey;
    const isStartOrNever = now.getDate() <= 10 || !last;
    if (!needs || !isStartOrNever || isPaymentBackupDismissedToday(currentUser.id)) return null;
    return { prevKey, prevLabel, last };
  }, [currentUser, lang, payBackupTick]);

  // Build unified directory of staff for officer lookup in Subject Officer / Claim Officer views
  const staffDirectory = useMemo<StaffDirectoryEntry[]>(() => {
    if (allUsers.length > 0) {
      return allUsers
        .filter((u) => u.role !== 'SUPER_ADMIN')
        .map((u) => ({
          id: u.id,
          employeeCode: u.employeeCode,
          fingerprintId: u.fingerprintId,
          nic: u.nic,
          fullName: u.fullName,
          designation: u.designation,
          division: u.division,
          gnDivision: u.gnDivision,
          workStation: u.workStation,
          fingerprintPolicy: u.fingerprintPolicy,
          fingerprintRequiredDay: u.fingerprintRequiredDay,
          role: u.role,
          isClaimOfficer: Boolean(u.isClaimOfficer),
          isAccountsBranchOfficer: Boolean(u.isAccountsBranchOfficer),
          isFinancialOfficer: Boolean(u.isFinancialOfficer),
          isPayApproveOfficer: Boolean(u.isPayApproveOfficer),
          isAccountant: Boolean(u.isAccountant),
          avatarUrl: u.avatarUrl,
        }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
    }
    const selfEntry: StaffDirectoryEntry = {
      id: currentUser.id,
      employeeCode: currentUser.employeeCode,
      fingerprintId: currentUser.fingerprintId,
      nic: currentUser.nic,
      fullName: currentUser.fullName,
      designation: currentUser.designation,
      division: currentUser.division,
      gnDivision: currentUser.gnDivision,
      workStation: currentUser.workStation,
      fingerprintPolicy: currentUser.fingerprintPolicy,
      fingerprintRequiredDay: currentUser.fingerprintRequiredDay,
      role: currentUser.role,
      isClaimOfficer: Boolean(currentUser.isClaimOfficer),
      isAccountsBranchOfficer: Boolean(currentUser.isAccountsBranchOfficer),
      isFinancialOfficer: Boolean(currentUser.isFinancialOfficer),
      isPayApproveOfficer: Boolean(currentUser.isPayApproveOfficer),
      isAccountant: Boolean(currentUser.isAccountant),
      avatarUrl: currentUser.avatarUrl,
    };
    const merged = currentUser.role === 'SUPER_ADMIN' ? [...coveringOptions] : [selfEntry, ...coveringOptions];
    const unique = new Map<string, StaffDirectoryEntry>();
    merged.forEach((m) => unique.set(m.id, m));
    return Array.from(unique.values()).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [allUsers, coveringOptions, currentUser]);

  const approverOptions = useMemo(
    () => coveringOptions.filter((o) => o.id !== currentUser.id),
    [coveringOptions, currentUser.id]
  );

  // Pending approvals strictly for currentUser
  const myPendingApprovals = useMemo(
    () =>
      fieldDuties.filter(
        (fd) =>
          fd.status === 'PENDING' &&
          (fd.approveOfficerId === currentUser.id ||
            (currentUser.role === 'SUPER_ADMIN' && fd.userId !== currentUser.id))
      ),
    [fieldDuties, currentUser.id, currentUser.role]
  );

  const [tab, setTab] = useState<'my' | 'attendance' | 'approvals' | 'claim' | 'gen177' | 'gen35a' | 'accounts35a'>('my');

  // Filters
  const [myMonth, setMyMonth] = useState<string>(currentMonth);
  const [myShowAllMonths, setMyShowAllMonths] = useState<boolean>(false);

  const [logMonth, setLogMonth] = useState<string>(currentMonth);
  const [logShowAllMonths, setLogShowAllMonths] = useState<boolean>(false);
  const [logOfficerId, setLogOfficerId] = useState<string>('');
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');

  const [claimMonth, setClaimMonth] = useState<string>(currentMonth);
  const [claimOfficerId, setClaimOfficerId] = useState<string>('');
  const claimOfficerInitRef = useRef(false);
  const [claimBatchNote, setClaimBatchNote] = useState<string>('');

  useEffect(() => {
    if (!claimOfficerInitRef.current && staffDirectory.length > 0) {
      claimOfficerInitRef.current = true;
      setClaimOfficerId(staffDirectory[0].id);
    }
  }, [staffDirectory]);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create / Edit / Post-Approval Complete Field Duty Modal
  const [entryModal, setEntryModal] = useState<{
    mode: 'CREATE' | 'EDIT' | 'COMPLETE_POST_APPROVAL';
    existing?: FieldDutyEntry;
  } | null>(null);
  const [fdDate, setFdDate] = useState(new Date().toISOString().slice(0, 10));
  const [fdOfficeArrivalTime, setFdOfficeArrivalTime] = useState('08:30');
  const [fdOutTime, setFdOutTime] = useState('09:00');
  const [fdInTime, setFdInTime] = useState('');
  const [fdServiceEndTime, setFdServiceEndTime] = useState('');
  const [fdHours, setFdHours] = useState('0');
  const [fdHoursManual, setFdHoursManual] = useState(false);
  const [fdDistanceKm, setFdDistanceKm] = useState('');
  const [fdPurpose, setFdPurpose] = useState('');
  const [fdLocation, setFdLocation] = useState('');
  const [fdApproverId, setFdApproverId] = useState('');
  const [fdEditNote, setFdEditNote] = useState('');
  const [fdBusy, setFdBusy] = useState(false);
  const [fdError, setFdError] = useState('');
  const [fdLockInfo, setFdLockInfo] = useState<{
    fromFingerprint: boolean;
    dateLocked: boolean;
    arrivalLocked: boolean;
    outLocked: boolean;
    inLocked: boolean;
    endLocked: boolean;
  }>({
    fromFingerprint: false,
    dateLocked: false,
    arrivalLocked: false,
    outLocked: false,
    inLocked: false,
    endLocked: false,
  });
  const [dismissedFpDates, setDismissedFpDates] = useState<string[]>(() => loadDismissedFpFdDates(currentUser.id));
  const [showDeletedFpTray, setShowDeletedFpTray] = useState(false);

  useEffect(() => {
    setDismissedFpDates(loadDismissedFpFdDates(currentUser.id));
  }, [currentUser.id]);

  // Delete Pending Modal
  const [deleteTarget, setDeleteTarget] = useState<FieldDutyEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Approve / Reject Modal
  const [actionTarget, setActionTarget] = useState<{
    entry: FieldDutyEntry;
    action: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [qrPassTarget, setQrPassTarget] = useState<FieldDutyEntry | null>(null);

  // Claim Check Modal (single row)
  const [checkRowTarget, setCheckRowTarget] = useState<FieldDutyEntry | null>(null);
  const [checkRowNote, setCheckRowNote] = useState('');
  const [checkBusy, setCheckBusy] = useState(false);

  // Monthly Print Statement Modal
  const [printReport, setPrintReport] = useState<{
    title: string;
    officer: {
      fullName: string;
      employeeCode: string;
      nic?: string;
      designation: string;
      division: string;
    };
    month: string;
    rows: FieldDutyEntry[];
    isClaimStatement?: boolean;
  } | null>(null);

  const matchedFingerprintForModal = useMemo(
    () =>
      entryModal?.mode === 'CREATE'
        ? attendanceRecords.find((a) => a.userId === currentUser.id && a.date === fdDate) || null
        : null,
    [attendanceRecords, currentUser.id, entryModal?.mode, fdDate]
  );

  const isStaffAdmin =
    currentUser.role === 'LEAVE_OFFICER' ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'SUPER_ADMIN';

  const myNonFieldLeaveDates = useMemo(
    () => getNonFieldLeaveDatesMap(leaveRequests, currentUser.id),
    [leaveRequests, currentUser.id]
  );

  const getAutoExitForAttendance = (att: AttendanceRecord): string => {
    const leaveOnDate = myNonFieldLeaveDates.get(att.date);
    const explicitOut = cleanTimeDisplay(att.outTime);
    const arr = cleanTimeDisplay(att.officeArrivalTime);
    const end = cleanTimeDisplay(att.serviceEndTime);
    if (leaveOnDate) {
      if (leaveOnDate.leaveType === 'HALF_DAY' || leaveOnDate.leaveType === 'SHORT_LEAVE') {
        return '';
      }
      const punchesCount = att.punches?.length || 0;
      if (!explicitOut || (punchesCount === 2 && explicitOut === end)) {
        return '';
      }
    }
    if (explicitOut) return explicitOut;
    if (!arr || !end) return '';
    if (holidays.some((h) => h.date === att.date)) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(att.date)) {
      const day = new Date(`${att.date}T00:00:00Z`).getUTCDay();
      if (day === 0 || day === 6) return '';
    }
    const [ah, am] = arr.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    if (eh * 60 + em < 16 * 60 && (eh * 60 + em) - (ah * 60 + am) >= 15) {
      return end;
    }
    return '';
  };

  const applyFingerprintDefaultsForDate = (targetDate: string, lockDateToo = false) => {
    const fpRec = attendanceRecords.find((a) => a.userId === currentUser.id && a.date === targetDate);
    const arrClean = fpRec ? cleanTimeDisplay(fpRec.officeArrivalTime) : '';
    const outClean = fpRec ? getAutoExitForAttendance(fpRec) : '';

    const nextArr = arrClean || '';
    const nextOut = outClean || '09:00';

    setFdOfficeArrivalTime(nextArr);
    setFdOutTime(nextOut);
    // Stage 1 keeps In / End / Hours blank until post-approval Stage 2 completion
    setFdInTime('');
    setFdServiceEndTime('');
    setFdHours('0');
    setFdHoursManual(false);
    setFdLockInfo({
      fromFingerprint: Boolean(fpRec),
      dateLocked: Boolean(fpRec) && lockDateToo && !isStaffAdmin,
      arrivalLocked: Boolean(arrClean) && !isStaffAdmin,
      outLocked: Boolean(outClean) && !isStaffAdmin,
      inLocked: false,
      endLocked: false,
    });
  };

  const openCreateModal = (prefillDate?: string, lockDate = false) => {
    const targetDate = prefillDate || new Date().toISOString().slice(0, 10);
    const savedApp = loadSavedFdApprover(currentUser.id, approverOptions);
    setFdDate(targetDate);
    applyFingerprintDefaultsForDate(targetDate, lockDate);
    setFdPurpose('');
    setFdLocation('');
    setFdDistanceKm('');
    setFdApproverId(savedApp);
    setFdEditNote('');
    setFdError('');
    setEntryModal({ mode: 'CREATE' });
  };

  const handleFieldDateChange = (nextDate: string) => {
    setFdDate(nextDate);
    if (entryModal?.mode === 'CREATE' && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      applyFingerprintDefaultsForDate(nextDate, false);
    }
  };

  const openEditModal = (entry: FieldDutyEntry, postApprovalMode = false) => {
    const matchedFp = attendanceRecords.find((a) => a.userId === entry.userId && a.date === entry.dutyDate);
    const fpArr = matchedFp ? cleanTimeDisplay(matchedFp.officeArrivalTime) : '';
    const fpOut = matchedFp ? (cleanTimeDisplay(matchedFp.outTime) || getAutoExitForAttendance(matchedFp)) : '';
    const fpIn = matchedFp ? cleanTimeDisplay(matchedFp.inTime) : '';
    const fpRawEnd = matchedFp ? cleanTimeDisplay(matchedFp.serviceEndTime) : '';
    const fpEnd = fpRawEnd && fpRawEnd !== fpOut ? fpRawEnd : '';

    const resolvedArr = fpArr || cleanTimeDisplay(entry.officeArrivalTime) || '';
    const resolvedOut = fpOut || cleanTimeDisplay(entry.outTime) || entry.outTime;
    const resolvedIn = cleanTimeDisplay(entry.inTime) || fpIn || '';
    const resolvedEnd =
      cleanTimeDisplay(entry.serviceEndTime) || fpEnd || resolvedIn || (postApprovalMode ? '16:15' : '');
    const calcHrs =
      entry.fieldHours > 0
        ? String(entry.fieldHours)
        : calcHoursBetween(resolvedOut, resolvedEnd || resolvedIn) || '';

    setFdDate(entry.dutyDate);
    setFdOfficeArrivalTime(resolvedArr);
    setFdOutTime(resolvedOut);
    setFdInTime(resolvedIn);
    setFdServiceEndTime(resolvedEnd);
    setFdHours(calcHrs || '0');
    setFdHoursManual(entry.fieldHours > 0);
    setFdDistanceKm(entry.distanceKm && entry.distanceKm > 0 ? String(entry.distanceKm) : '');
    setFdPurpose(entry.purpose);
    setFdLocation(entry.location);
    setFdApproverId(entry.approveOfficerId || '');
    setFdEditNote(entry.editNote || '');
    setFdError('');
    const isSelfPending = entry.userId === currentUser.id && entry.status === 'PENDING' && !isStaffAdmin;
    const isSelfPostApproval = postApprovalMode && entry.userId === currentUser.id && !isStaffAdmin;
    setFdLockInfo({
      fromFingerprint: Boolean(matchedFp),
      dateLocked: Boolean(matchedFp) && (isSelfPending || isSelfPostApproval),
      arrivalLocked: Boolean(fpArr) && (isSelfPending || isSelfPostApproval),
      outLocked: Boolean(fpOut) && (isSelfPending || isSelfPostApproval),
      inLocked: false,
      endLocked: false,
    });
    setEntryModal({
      mode: postApprovalMode ? 'COMPLETE_POST_APPROVAL' : 'EDIT',
      existing: entry,
    });
  };

  const handleTimeChange = (field: 'out' | 'in' | 'end', val: string) => {
    const nextOut = field === 'out' ? val : fdOutTime;
    const nextIn = field === 'in' ? val : fdInTime;
    const nextEnd = field === 'end' ? val : fdServiceEndTime;
    if (field === 'out') setFdOutTime(val);
    if (field === 'in') {
      setFdInTime(val);
      if (!fdServiceEndTime || fdServiceEndTime === fdInTime) {
        setFdServiceEndTime(val);
      }
    }
    if (field === 'end') setFdServiceEndTime(val);
    if (!fdHoursManual) {
      const effectiveEnd = field === 'in' && (!fdServiceEndTime || fdServiceEndTime === fdInTime) ? val : nextEnd || nextIn;
      const computed = calcHoursBetween(nextOut, effectiveEnd);
      if (computed) setFdHours(computed);
    }
  };

  const canSubjectOfficerEditEntry = (entry: FieldDutyEntry): boolean => {
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'SYSTEM_ADMIN') return true;
    if (currentUser.role === 'LEAVE_OFFICER') {
      return matchesAssignedDesignation(currentUser, entry.designation);
    }
    return false;
  };

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryModal) return;
    setFdError('');
    const isStage1 =
      entryModal.mode === 'CREATE' ||
      (entryModal.mode === 'EDIT' && entryModal.existing?.status === 'PENDING');
    const hrs = isStage1 ? 0 : Number(fdHours);
    if (!isStage1 && (!Number.isFinite(hrs) || hrs <= 0 || hrs > 24)) {
      setFdError(
        pickLang(
          lang,
          'Please enter return/end time and valid Field Duty hours (> 0 and <= 24).',
          'ආපසු පැමිණි / සේවා අවසන් වේලාව සහ වලංගු ක්ෂේත්‍ර පැය ගණන (> 0 සහ <= 24) ඇතුළත් කරන්න.'
        )
      );
      return;
    }
    if (isStage1 && !fdApproverId) {
      setFdError(
        pickLang(
          lang,
          'Please select an Approving Officer before submitting Field Duty.',
          'බැහැර රාජකාරි ඉල්ලීම යොමු කිරීමට අවම වශයෙන් අනුමත කරන නිලධාරියෙකු (Approving Officer) තෝරාගත යුතුය.'
        )
      );
      return;
    }
    setFdBusy(true);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    const createBody = {
      dutyDate: fdDate,
      officeArrivalTime: fdOfficeArrivalTime.trim() || undefined,
      outTime: fdOutTime,
      inTime: '',
      serviceEndTime: '',
      fieldHours: 0,
      purpose: fdPurpose.trim(),
      location: fdLocation.trim(),
      approveOfficerId: fdApproverId,
    };
    const distKmNum = fdDistanceKm.trim() === '' ? 0 : Math.max(0, Number(fdDistanceKm) || 0);
    const patchBody = isStage1
      ? {
          dutyDate: fdDate,
          officeArrivalTime: fdOfficeArrivalTime.trim(),
          outTime: fdOutTime,
          inTime: '',
          serviceEndTime: '',
          fieldHours: 0,
          purpose: fdPurpose.trim(),
          location: fdLocation.trim(),
          approveOfficerId: fdApproverId,
          editNote: fdEditNote.trim() || undefined,
        }
      : {
          dutyDate: fdDate,
          officeArrivalTime: fdOfficeArrivalTime.trim(),
          outTime: fdOutTime,
          inTime: fdInTime.trim(),
          serviceEndTime: fdServiceEndTime.trim() || fdInTime.trim(),
          fieldHours: hrs,
          distanceKm: distKmNum,
          purpose: fdPurpose.trim(),
          location: fdLocation.trim(),
          approveOfficerId: fdApproverId,
          editNote: fdEditNote.trim() || undefined,
        };
    try {
      if (entryModal.mode === 'CREATE') {
        if (usePortalFallback) {
          upsertPortalFieldDuty(createBody, currentUser, approverOptions);
        } else {
          await apiRequest('/api/field-duties', { method: 'POST', body: createBody });
        }
        saveFdApprover(currentUser.id, fdApproverId);
        setFeedback({
          type: 'ok',
          text: pickLang(
            lang,
            `Field Duty request submitted for ${fdDate}. You can add Return Time & Hours after approval.`,
            `${fdDate} සඳහා බැහැර රාජකාරි ඉල්ලීම යොමු කරන ලදී. අනුමැතියෙන් පසු ආපසු පැමිණි වේලාව සහ පැය ගණන සම්පූර්ණ කරන්න.`
          ),
        });
      } else if (entryModal.existing) {
        if (usePortalFallback) {
          upsertPortalFieldDuty(patchBody, currentUser, approverOptions, entryModal.existing.id);
        } else {
          await apiRequest(`/api/field-duties/${entryModal.existing.id}`, { method: 'PATCH', body: patchBody });
        }
        setFeedback({
          type: 'ok',
          text:
            entryModal.mode === 'COMPLETE_POST_APPROVAL'
              ? pickLang(
                  lang,
                  `Return time & hours (${hrs}h) recorded for ${entryModal.existing.refNumber}.`,
                  `${entryModal.existing.refNumber} සඳහා ආපසු පැමිණි වේලාව සහ පැය (${hrs}h) සම්පූර්ණ කරන ලදී.`
                )
              : `Field Duty ${entryModal.existing.refNumber} updated.`,
        });
      }
      setEntryModal(null);
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        if (entryModal.mode === 'CREATE') {
          upsertPortalFieldDuty(createBody, currentUser, approverOptions);
          saveFdApprover(currentUser.id, fdApproverId);
          setFeedback({ type: 'ok', text: `Field Duty submitted locally for ${fdDate}.` });
        } else if (entryModal.existing) {
          upsertPortalFieldDuty(patchBody, currentUser, approverOptions, entryModal.existing.id);
          setFeedback({ type: 'ok', text: `Field Duty ${entryModal.existing.refNumber} updated locally.` });
        }
        setEntryModal(null);
        onRefresh();
      } else {
        setFdError(msg || 'Unable to save Field Duty entry.');
      }
    } finally {
      setFdBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      const deletedDate = deleteTarget.dutyDate;
      const hadFpRecord = attendanceRecords.some((a) => a.userId === currentUser.id && a.date === deletedDate);
      if (usePortalFallback) {
        deletePortalFieldDuty(deleteTarget.id);
      } else {
        await apiRequest(`/api/field-duties/${deleteTarget.id}`, { method: 'DELETE' });
      }
      if (hadFpRecord && !dismissedFpDates.includes(deletedDate)) {
        const nextDismissed = [...dismissedFpDates, deletedDate];
        setDismissedFpDates(nextDismissed);
        saveDismissedFpFdDates(currentUser.id, nextDismissed);
      }
      setFeedback({ type: 'ok', text: `Deleted pending Field Duty ${deleteTarget.refNumber}.` });
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        deletePortalFieldDuty(deleteTarget.id);
        setFeedback({ type: 'ok', text: `Deleted pending Field Duty ${deleteTarget.refNumber}.` });
        setDeleteTarget(null);
        onRefresh();
      } else {
        setFeedback({ type: 'err', text: msg || 'Delete failed.' });
        setDeleteTarget(null);
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDismissAutoFpDate = (date: string) => {
    if (dismissedFpDates.includes(date)) return;
    const next = [...dismissedFpDates, date];
    setDismissedFpDates(next);
    saveDismissedFpFdDates(currentUser.id, next);
    setFeedback({
      type: 'ok',
      text: pickLang(
        lang,
        `Removed ${date} from Field Duties. You can restore it anytime from Deleted Fingerprint Dates below.`,
        `${date} දිනය බැහැර රාජකාරිවලින් ඉවත් කළා. අවශ්‍ය නම් පහත "ඉවත් කළ දින" වෙතින් නැවත ගත හැක.`
      ),
    });
  };

  const handleRestoreAutoFpDate = (date: string) => {
    const next = dismissedFpDates.filter((d) => d !== date);
    setDismissedFpDates(next);
    saveDismissedFpFdDates(currentUser.id, next);
    setFeedback({
      type: 'ok',
      text: pickLang(lang, `Restored ${date} to My Field Duties.`, `${date} දිනය නැවත මගේ ක්ෂේත්‍ර රාජකාරි වෙත එක් කරන ලදී.`),
    });
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    setActionBusy(true);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      if (usePortalFallback) {
        actionPortalFieldDuty(actionTarget.entry.id, actionTarget.action, currentUser, actionNote.trim());
      } else {
        await apiRequest(`/api/field-duties/${actionTarget.entry.id}/action`, {
          method: 'POST',
          body: {
            action: actionTarget.action,
            note: actionNote.trim(),
          },
        });
      }
      setFeedback({
        type: 'ok',
        text: `${actionTarget.action === 'APPROVE' ? 'Approved' : 'Rejected'} ${actionTarget.entry.refNumber}.`,
      });
      setActionTarget(null);
      setActionNote('');
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        actionPortalFieldDuty(actionTarget.entry.id, actionTarget.action, currentUser, actionNote.trim());
        setFeedback({
          type: 'ok',
          text: `${actionTarget.action === 'APPROVE' ? 'Approved' : 'Rejected'} ${actionTarget.entry.refNumber} locally.`,
        });
        setActionTarget(null);
        setActionNote('');
        onRefresh();
      } else {
        setFeedback({ type: 'err', text: msg || 'Action failed.' });
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleCheckSingleRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkRowTarget) return;
    setCheckBusy(true);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      if (usePortalFallback) {
        checkPortalFieldDuties({ id: checkRowTarget.id, checkNote: checkRowNote.trim() }, currentUser);
      } else {
        await apiRequest('/api/field-duties/check', {
          method: 'POST',
          body: {
            id: checkRowTarget.id,
            checkNote: checkRowNote.trim(),
          },
        });
      }
      setFeedback({
        type: 'ok',
        text: `Marked Checked By on ${checkRowTarget.refNumber}.`,
      });
      setCheckRowTarget(null);
      setCheckRowNote('');
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        checkPortalFieldDuties({ id: checkRowTarget.id, checkNote: checkRowNote.trim() }, currentUser);
        setFeedback({
          type: 'ok',
          text: `Marked Checked By locally on ${checkRowTarget.refNumber}.`,
        });
        setCheckRowTarget(null);
        setCheckRowNote('');
        onRefresh();
      } else {
        setFeedback({ type: 'err', text: msg || 'Check By failed.' });
      }
    } finally {
      setCheckBusy(false);
    }
  };

  const handleCheckEntireMonth = async () => {
    if (!claimOfficerId || !/^\d{4}-\d{2}$/.test(claimMonth)) return;
    setCheckBusy(true);
    setFeedback(null);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      let updatedCount = 0;
      if (usePortalFallback) {
        updatedCount = checkPortalFieldDuties(
          { userId: claimOfficerId, month: claimMonth, checkNote: claimBatchNote.trim() },
          currentUser
        ).updatedCount;
      } else {
        const res = await apiRequest<{ updatedCount: number }>('/api/field-duties/check', {
          method: 'POST',
          body: {
            userId: claimOfficerId,
            month: claimMonth,
            checkNote: claimBatchNote.trim(),
          },
        });
        updatedCount = res.updatedCount;
      }
      setFeedback({
        type: 'ok',
        text: `Claim Officer Checked By applied to ${updatedCount} approved field duty record(s) for ${claimMonth}.`,
      });
      setClaimBatchNote('');
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        const updatedCount = checkPortalFieldDuties(
          { userId: claimOfficerId, month: claimMonth, checkNote: claimBatchNote.trim() },
          currentUser
        ).updatedCount;
        setFeedback({
          type: 'ok',
          text: `Claim Officer Checked By applied locally to ${updatedCount} approved field duty record(s) for ${claimMonth}.`,
        });
        setClaimBatchNote('');
        onRefresh();
      } else {
        setFeedback({ type: 'err', text: msg || 'Monthly Checked By failed.' });
      }
    } finally {
      setCheckBusy(false);
    }
  };

  // Filtered datasets
  const myEntries = useMemo(() => {
    return fieldDuties
      .filter((fd) => {
        if (fd.userId !== currentUser.id) return false;
        if (!myShowAllMonths && myMonth && !fd.dutyDate.startsWith(myMonth)) return false;
        return true;
      })
      .sort((a, b) => a.dutyDate.localeCompare(b.dutyDate) || a.outTime.localeCompare(b.outTime));
  }, [fieldDuties, currentUser.id, myMonth, myShowAllMonths]);

  const myFingerprintFieldCandidates = useMemo(() => {
    const savedDates = new Set(fieldDuties.filter((fd) => fd.userId === currentUser.id).map((fd) => fd.dutyDate));
    const dismissedSet = new Set(dismissedFpDates);
    const active: {
      id: string;
      date: string;
      arr: string;
      outTime: string;
      inTime: string;
      endTime: string;
      hours: string;
    }[] = [];
    const deleted: {
      id: string;
      date: string;
      arr: string;
      outTime: string;
      inTime: string;
      endTime: string;
    }[] = [];

    for (const att of attendanceRecords) {
      if (att.userId !== currentUser.id) continue;
      if (!myShowAllMonths && myMonth && !att.date.startsWith(myMonth)) continue;
      if (savedDates.has(att.date)) continue;
      if (myNonFieldLeaveDates.has(att.date)) continue;
      const effOut = getAutoExitForAttendance(att);
      if (!effOut) continue;
      const arr = cleanTimeDisplay(att.officeArrivalTime);
      const inT = cleanTimeDisplay(att.inTime);
      const rawEnd = cleanTimeDisplay(att.serviceEndTime);
      const displayEnd = rawEnd && rawEnd !== effOut ? rawEnd : (inT || '16:15');
      const hrs = calcHoursBetween(effOut, displayEnd || inT) || '4';
      const item = {
        id: att.id,
        date: att.date,
        arr,
        outTime: effOut,
        inTime: inT,
        endTime: rawEnd,
        hours: hrs,
      };
      if (dismissedSet.has(att.date)) {
        deleted.push(item);
      } else {
        active.push(item);
      }
    }
    active.sort((a, b) => a.date.localeCompare(b.date));
    deleted.sort((a, b) => b.date.localeCompare(a.date));
    return { active, deleted };
  }, [attendanceRecords, fieldDuties, currentUser.id, myMonth, myShowAllMonths, dismissedFpDates, holidays, myNonFieldLeaveDates]);

  const myStats = useMemo(() => {
    const approved = myEntries.filter((e) => e.status === 'APPROVED');
    const totalHours = myEntries.reduce((s, e) => s + Number(e.fieldHours || 0), 0);
    const approvedHours = approved.reduce((s, e) => s + Number(e.fieldHours || 0), 0);
    return {
      count: myEntries.length,
      autoPendingCount: myFingerprintFieldCandidates.active.length,
      approvedCount: approved.length,
      totalHours: Math.round(totalHours * 100) / 100,
      approvedHours: Math.round(approvedHours * 100) / 100,
    };
  }, [myEntries, myFingerprintFieldCandidates.active.length]);

  const staffById = useMemo(() => {
    const map = new Map<string, StaffDirectoryEntry>();
    for (const s of staffDirectory) {
      map.set(s.id, s);
    }
    return map;
  }, [staffDirectory]);

  const subjectLogEntries = useMemo(() => {
    const q = logSearchQuery.trim().toLowerCase();
    return fieldDuties
      .filter((fd) => {
        if (!canViewFieldRegister) return false;
        if (logOfficerId && fd.userId !== logOfficerId) return false;
        if (!logShowAllMonths && logMonth && !fd.dutyDate.startsWith(logMonth)) return false;
        if (q) {
          const staff = staffById.get(fd.userId);
          const haystack = [
            fd.employeeCode,
            staff?.employeeCode,
            staff?.fingerprintId,
            staff?.nic,
            fd.employeeName,
            staff?.fullName,
            fd.designation,
            staff?.designation,
            fd.refNumber,
            fd.purpose,
            fd.location,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.dutyDate.localeCompare(b.dutyDate) || a.employeeName.localeCompare(b.employeeName));
  }, [fieldDuties, canViewFieldRegister, logOfficerId, logMonth, logShowAllMonths, logSearchQuery, staffById]);

  const selectedLogOfficer = useMemo(
    () => staffDirectory.find((s) => s.id === logOfficerId) || null,
    [staffDirectory, logOfficerId]
  );

  const selectedClaimOfficer = useMemo(
    () => staffDirectory.find((s) => s.id === claimOfficerId) || null,
    [staffDirectory, claimOfficerId]
  );

  const claimEntries = useMemo(() => {
    if (!claimOfficerId) return [];
    return fieldDuties
      .filter((fd) => fd.userId === claimOfficerId && (!claimMonth || fd.dutyDate.startsWith(claimMonth)))
      .sort((a, b) => a.dutyDate.localeCompare(b.dutyDate) || a.outTime.localeCompare(b.outTime));
  }, [fieldDuties, claimOfficerId, claimMonth]);

  const claimApprovedCount = useMemo(
    () => claimEntries.filter((fd) => fd.status === 'APPROVED').length,
    [claimEntries]
  );
  const claimCheckedCount = useMemo(
    () => claimEntries.filter((fd) => Boolean(fd.checkedByName)).length,
    [claimEntries]
  );
  const claimApprovedHours = useMemo(
    () =>
      Math.round(
        claimEntries
          .filter((fd) => fd.status === 'APPROVED')
          .reduce((s, fd) => s + Number(fd.fieldHours || 0), 0) * 100
      ) / 100,
    [claimEntries]
  );

  const renderStatusBadge = (status: FieldDutyEntry['status']) => {
    if (status === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25">
          <CheckCircle2 className="w-3 h-3" />
          <span>{pickLang(lang, 'Approved', 'අනුමතයි', 'அனுமதிக்கப்பட்டது')}</span>
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-red-500/15 text-red-800 dark:text-red-300 border border-red-500/25">
          <XCircle className="w-3 h-3" />
          <span>{pickLang(lang, 'Rejected', 'ප්‍රතික්ෂේපයි', 'நிராகரிக்கப்பட்டது')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25">
        <Clock className="w-3 h-3" />
        <span>{pickLang(lang, 'Pending', 'පරීක්ෂාවට', 'நிலுவையில்')}</span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="glass-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#1E3A5F] to-cyan-700 text-white flex items-center justify-center shrink-0 shadow-md">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {t(lang, 'fieldDutyTitle')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {t(lang, 'fieldDutySub')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canUsePaymentBackup && (
            <div className="flex items-center gap-1.5 bg-white/75 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/15 rounded-xl px-2.5 py-1.5">
              <input
                type="month"
                aria-label="Payment backup month"
                value={paymentBackupMonth}
                onChange={(e) => setPaymentBackupMonth(e.target.value)}
                className="text-xs font-mono bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const res = downloadMonthlyPaymentsBackupXlsx({
                    currentUser,
                    targetMonth: paymentBackupMonth,
                    users: allUsers,
                    claims: general177Claims,
                    fieldDuties,
                    attendanceRecords,
                  });
                  setFeedback({
                    type: 'ok',
                    text: `${t(lang, 'paymentBackupCompleted').replace('{month}', res.targetMonth)} — ${res.fileName} (${res.claimCount} claims, ${res.officerCount} officers, Rs. ${res.totalNetPayable.toFixed(2)})`,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 rounded-lg transition-colors whitespace-nowrap"
                title="Download Excel backup of General 177, General 35A, Field Duty & Overtime payments for the selected month"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{pickLang(lang, 'Payments Backup (.xlsx)', 'ගෙවීම් Backup (.xlsx)', 'கொடுப்பனவு Backup (.xlsx)')}</span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 rounded-xl shadow-md transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'recordFieldDutyBtn')}</span>
          </button>
        </div>
      </div>

      {paymentBackupBanner && (
        <div className="rounded-2xl p-4 bg-amber-50/90 dark:bg-amber-950/45 border border-amber-300/80 dark:border-amber-400/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0 mt-0.5">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-bold text-amber-950 dark:text-amber-100">
                {t(lang, 'monthlyPaymentBackupTitle').replace('{month}', paymentBackupBanner.prevLabel)}
              </div>
              <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                {t(lang, 'monthlyPaymentBackupDesc').replace('{month}', paymentBackupBanner.prevLabel)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => dismissPaymentBackupReminderToday(currentUser.id)}
              className="px-3 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200 bg-white/75 dark:bg-white/10 border border-amber-300/70 rounded-lg"
            >
              {t(lang, 'remindLater')}
            </button>
            <button
              type="button"
              onClick={() => {
                const res = downloadMonthlyPaymentsBackupXlsx({
                  currentUser,
                  targetMonth: paymentBackupBanner.prevKey,
                  users: allUsers,
                  claims: general177Claims,
                  fieldDuties,
                  attendanceRecords,
                });
                setFeedback({
                  type: 'ok',
                  text: `${t(lang, 'paymentBackupCompleted').replace('{month}', paymentBackupBanner.prevLabel)} — ${res.fileName} (${res.claimCount} claims, Rs. ${res.totalNetPayable.toFixed(2)})`,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>
                {t(lang, 'downloadPaymentBackupBtn').replace('{month}', paymentBackupBanner.prevKey)}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Zero Leave Deduction Banner */}
      <div className="rounded-xl px-4 py-3 bg-sky-500/12 border border-sky-500/25 text-xs text-sky-900 dark:text-cyan-200 flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-sky-700 dark:text-cyan-300 shrink-0" />
        <span>{t(lang, 'fieldDutyNoLeaveDeduction')}</span>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-500/15 border-red-500/30 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('my')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'my'
              ? 'bg-[#1E3A5F] text-white shadow-md dark:bg-cyan-600'
              : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/70'
          }`}
        >
          {t(lang, 'myFieldDutiesTab')} ({myEntries.length})
        </button>

        <button
          type="button"
          onClick={() => setTab('attendance')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'attendance'
              ? 'bg-[#1E3A5F] text-white shadow-md dark:bg-cyan-600'
              : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/70'
          }`}
        >
          {t(lang, 'attendanceNavTab')}
        </button>

        <button
          type="button"
          onClick={() => setTab('approvals')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'approvals'
              ? 'bg-[#1E3A5F] text-white shadow-md dark:bg-cyan-600'
              : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/70'
          }`}
        >
          <span>{t(lang, 'approveFieldDutiesTab')}</span>
          {myPendingApprovals.length > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-amber-400 text-slate-950">
              {myPendingApprovals.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('gen177')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'gen177'
              ? 'bg-[#1E3A5F] text-white shadow-md dark:bg-cyan-600'
              : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/70'
          }`}
        >
          {t(lang, 'general177Tab')}
        </button>

        <button
          type="button"
          onClick={() => setTab('gen35a')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'gen35a'
              ? 'bg-indigo-700 text-white shadow-md dark:bg-indigo-600'
              : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/70'
          }`}
        >
          {t(lang, 'general35aTab')}
        </button>

        {isClaimAuthorized && (
          <button
            type="button"
            onClick={() => setTab('claim')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              tab === 'claim'
                ? 'bg-[#1E3A5F] text-white shadow-md dark:bg-cyan-600'
                : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/70'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>{t(lang, 'claimOfficerTab')}</span>
          </button>
        )}

        {isAccountsAuthorized && (
          <button
            type="button"
            onClick={() => setTab('accounts35a')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              tab === 'accounts35a'
                ? 'bg-[#1E3A5F] text-white shadow-md dark:bg-cyan-600'
                : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/70'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>{t(lang, 'accountsVoucherTab')}</span>
          </button>
        )}
      </div>

      {/* TAB 1: MY FIELD DUTIES */}
      {tab === 'my' && (
        <div className="space-y-4">
          <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="my-fd-month" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {pickLang(lang, 'Month:', 'මාසය:', 'மாதம்:')}
                </label>
                <input
                  id="my-fd-month"
                  type="month"
                  disabled={myShowAllMonths}
                  value={myMonth}
                  onChange={(e) => setMyMonth(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono rounded-lg glass-input disabled:opacity-50"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={myShowAllMonths}
                  onChange={(e) => setMyShowAllMonths(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>{pickLang(lang, 'All Months', 'සියලු මාස', 'அனைத்து மாதங்களும்')}</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="px-3 py-1.5 rounded-lg bg-white/60 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 text-xs">
                {pickLang(lang, 'Outings:', 'බැහැර යාම්:', 'வெளிப்பணிகள்:')}{' '}
                <strong className="font-mono">{myStats.count}</strong> ·{' '}
                {pickLang(lang, 'Approved:', 'අනුමත:', 'அனுமதி:')}{' '}
                <strong className="font-mono text-emerald-700 dark:text-emerald-300">{myStats.approvedCount}</strong> ·{' '}
                {pickLang(lang, 'Total Hours:', 'මුළු පැය:', 'மொத்த மணி:')}{' '}
                <strong className="font-mono text-[#1E3A5F] dark:text-cyan-300">
                  {formatHrsMinsText(myStats.totalHours)} ({myStats.totalHours}h)
                </strong>
              </div>
              <button
                type="button"
                disabled={myEntries.length === 0}
                onClick={() =>
                  setPrintReport({
                    title: 'මාසික ක්ෂේත්‍ර රාජකාරි ලේඛනය / MONTHLY FIELD DUTY REGISTER',
                    officer: currentUser,
                    month: myShowAllMonths ? 'All Months' : myMonth,
                    rows: myEntries,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white bg-white/80 dark:bg-white/10 hover:bg-white border border-slate-300/80 dark:border-white/15 rounded-xl disabled:opacity-40"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t(lang, 'printMonthlyFieldRegister')}</span>
              </button>
            </div>
          </div>

          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">{t(lang, 'fieldDate')}</th>
                    <th className="py-3 px-4">{pickLang(lang, 'Times (Arr / Out / In / End)', 'වේලාවන් (පැමිණි / පිටවූ / ආපසු / අවසන්)', 'நேரங்கள்')}</th>
                    <th className="py-3 px-4 text-right">{pickLang(lang, 'Hours', 'පැය ගණන', 'மணிநேரம்')}</th>
                    <th className="py-3 px-4">{t(lang, 'fieldPurpose')} &amp; {t(lang, 'fieldLocation')}</th>
                    <th className="py-3 px-4">{pickLang(lang, 'Approver & Status', 'අනුමත කරන්නා හා තත්ත්වය', 'அனுமதியாளர் & நிலை')}</th>
                    <th className="py-3 px-4">{t(lang, 'checkedByLabel')}</th>
                    <th className="py-3 px-4 text-right">{pickLang(lang, 'Actions', 'ක්‍රියාමාර්ග', 'செயல்கள்')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                  {myEntries.length === 0 && myFingerprintFieldCandidates.active.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                        {pickLang(
                          lang,
                          `No Field Duty entries recorded for ${myShowAllMonths ? 'any month' : myMonth}.`,
                          `${myShowAllMonths ? 'කිසිදු මාසයක්' : myMonth} සඳහා ක්ෂේත්‍ර රාජකාරි සටහන් නොමැත.`,
                          `${myMonth} இல் களக் கடமைப் பதிவுகள் இல்லை.`
                        )}{' '}
                        <strong>{t(lang, 'recordFieldDutyBtn')}</strong>
                      </td>
                    </tr>
                  ) : (
                    <>
                      {myFingerprintFieldCandidates.active.map((cand) => (
                        <tr key={`fp-cand-${cand.date}`} className="bg-sky-50/70 dark:bg-cyan-950/25 hover:bg-sky-100/70 dark:hover:bg-cyan-950/40">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-900 dark:text-white">{cand.date}</div>
                            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-800 dark:text-cyan-300 mt-0.5">
                              <Fingerprint className="w-3 h-3" />
                              <span>{pickLang(lang, 'Auto from Fingerprint', 'ඇඟිලි සලකුණෙන් (Auto)')}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <div>
                              {pickLang(lang, 'Arr:', 'පැමිණි:', 'வருகை:')} <strong>{cand.arr || '—'}</strong> ·{' '}
                              {pickLang(lang, 'Out:', 'පිටවූ:', 'வெளியே:')} <strong>{cand.outTime}</strong>
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              {pickLang(lang, 'In:', 'ආපසු:', 'திரும்ப:')} {cand.inTime || '—'} ·{' '}
                              {pickLang(lang, 'End:', 'අවසන්:', 'முடிவு:')} {cand.endTime || '—'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-sky-800 dark:text-cyan-300">
                            <div>{cand.hours}h</div>
                            <div className="text-[10px] font-normal text-slate-500">({formatHrsMinsText(Number(cand.hours))})</div>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-900 dark:text-amber-200 border border-amber-500/30">
                              {pickLang(
                                lang,
                                'Biometric exit detected — add duty, location & approver',
                                'බැහැර යාම හඳුනාගත්තා — රාජකාරිය හා ස්ථානය ඇතුළත් කරන්න'
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-500">—</td>
                          <td className="py-3 px-4 text-slate-400">—</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openCreateModal(cand.date, true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1E3A5F] hover:brightness-110 dark:bg-cyan-600 rounded-lg"
                              >
                                <Plus className="w-3 h-3" />
                                <span>{pickLang(lang, 'Add Details', 'තොරතුරු ඇතුළත් කරන්න')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismissAutoFpDate(cand.date)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 border border-red-200 dark:border-red-500/30 rounded-lg"
                                title={pickLang(lang, 'Delete / hide this date', 'මෙම දිනය ඉවත් කරන්න')}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {myEntries.map((fd) => (
                        <tr key={fd.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-900 dark:text-white">{fd.dutyDate}</div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{fd.refNumber}</div>
                          </td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <div>
                              {pickLang(lang, 'Arr:', 'පැමිණි:', 'வருகை:')} <strong>{cleanTimeDisplay(fd.officeArrivalTime) || '—'}</strong> ·{' '}
                              {pickLang(lang, 'Out:', 'පිටවූ:', 'வெளியே:')} <strong>{cleanTimeDisplay(fd.outTime) || fd.outTime}</strong>
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              {pickLang(lang, 'In:', 'ආපසු:', 'திரும்ப:')} {cleanTimeDisplay(fd.inTime) || '—'} ·{' '}
                              {pickLang(lang, 'End:', 'අවසන්:', 'முடிவு:')} {cleanTimeDisplay(fd.serviceEndTime) || '—'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-cyan-300">
                            {fd.fieldHours > 0 ? (
                              <>
                                <div>{fd.fieldHours}h</div>
                                <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  ({formatHrsMinsText(fd.fieldHours)})
                                </div>
                              </>
                            ) : (
                              <span className="inline-block text-[10px] font-sans font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/30">
                                {pickLang(lang, 'Pending Return', 'ආපසු පැමිණි පසු')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-semibold text-slate-900 dark:text-white">{fd.purpose}</div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span>{fd.location}</span>
                              </span>
                              {fd.distanceKm && fd.distanceKm > 0 ? (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-800 dark:text-cyan-200 font-mono text-[10px] font-bold">
                                  {fd.distanceKm} km
                                </span>
                              ) : null}
                            </div>
                            {fd.editedBy && (
                              <div className="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5">
                                {pickLang(lang, 'Edited by', 'සංස්කරණය:', 'திருத்தியவர்')} {fd.editedBy}{fd.editNote ? ` (${fd.editNote})` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div>{renderStatusBadge(fd.status)}</div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                              {fd.approvedBy || fd.approveOfficerName}
                            </div>
                            {fd.approvalNote && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 italic">{fd.approvalNote}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {fd.checkedByName ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/15 text-sky-800 dark:text-cyan-300 border border-sky-500/25">
                                  <FileCheck2 className="w-3 h-3" />
                                  <span>{pickLang(lang, 'Checked', 'පරීක්ෂා කළා', 'சரிபார்க்கப்பட்டது')}</span>
                                </span>
                                <div className="text-[11px] text-slate-700 dark:text-slate-200 mt-0.5">{fd.checkedByName}</div>
                                {fd.checkNote && <div className="text-[10px] text-slate-500">{fd.checkNote}</div>}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {fd.status === 'APPROVED' && fd.userId === currentUser.id && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(fd, true)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border ${
                                    !fd.serviceEndTime || fd.fieldHours <= 0
                                      ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-500 shadow-sm'
                                      : 'text-sky-800 dark:text-cyan-200 bg-sky-50 dark:bg-cyan-950/50 hover:bg-sky-100 border-sky-300 dark:border-cyan-500/40'
                                  }`}
                                  title={pickLang(lang, 'Edit end/return time, hours & distance (km)', 'අවසන් වූ වේලාව, පැය සහ දුර ප්‍රමාණය (km) සංස්කරණය කරන්න')}
                                >
                                  <Clock className="w-3 h-3" />
                                  <span>
                                    {!fd.serviceEndTime || fd.fieldHours <= 0
                                      ? pickLang(lang, 'Complete Return, Hours & Distance', 'අවසන් වේලාව / දුර ඇතුළත් කරන්න')
                                      : pickLang(lang, 'Edit End Time / Distance (km)', 'අවසන් වේලාව / දුර Edit')}
                                  </span>
                                </button>
                              )}
                              {fd.status === 'APPROVED' && (
                                <button
                                  type="button"
                                  onClick={() => setQrPassTarget(fd)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-500/40 rounded-lg"
                                  title={pickLang(lang, 'QR Approval Seal', 'QR අනුමැති මුද්‍රාව', 'QR அனுமதி')}
                                >
                                  <QrCode className="w-3 h-3" />
                                  <span>{pickLang(lang, 'QR Pass', 'QR අනුමැතිය', 'QR முத்திரை')}</span>
                                </button>
                              )}
                              {(fd.status === 'PENDING' || canSubjectOfficerEditEntry(fd)) && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(fd, false)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 hover:bg-white border border-slate-300 dark:border-white/15 rounded-lg"
                                  title={fd.status === 'PENDING' ? 'Edit before approval' : 'Subject Officer edit'}
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{pickLang(lang, 'Edit', 'සංස්කරණය', 'திருத்து')}</span>
                                </button>
                              )}
                              {fd.status === 'PENDING' && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(fd)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 border border-red-200 dark:border-red-500/30 rounded-lg"
                                  title={pickLang(lang, 'Delete pending entry', 'මකන්න', 'நீக்கு')}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {myFingerprintFieldCandidates.deleted.length > 0 && (
            <div className="glass-surface rounded-2xl p-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowDeletedFpTray((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span className="inline-flex items-center gap-2">
                  <RotateCcw className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-300" />
                  <span>
                    {pickLang(
                      lang,
                      `Deleted / Hidden Fingerprint Field Dates (${myFingerprintFieldCandidates.deleted.length}) — Click to Restore`,
                      `ඉවත් කළ ඇඟිලි සලකුණු දින (${myFingerprintFieldCandidates.deleted.length}) — නැවත ගැනීමට Click කරන්න`
                    )}
                  </span>
                </span>
                <span className="text-[11px] text-sky-700 dark:text-cyan-300">
                  {showDeletedFpTray ? pickLang(lang, 'Hide', 'සඟවන්න') : pickLang(lang, 'Show', 'පෙන්වන්න')}
                </span>
              </button>
              {showDeletedFpTray && (
                <div className="divide-y divide-slate-200/60 dark:divide-white/10 pt-1">
                  {myFingerprintFieldCandidates.deleted.map((del) => (
                    <div key={`del-fp-${del.date}`} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-mono text-slate-700 dark:text-slate-300">
                        <strong className="text-slate-900 dark:text-white">{del.date}</strong> · Arr {del.arr || '—'} · Out {del.outTime} · End {del.endTime || '—'}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreAutoFpDate(del.date)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 rounded-lg"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{pickLang(lang, 'Restore Date', 'දිනය නැවත ගන්න')}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APPROVALS & SUBJECT OFFICER MONTHLY LOG */}
      {tab === 'approvals' && (
        <div className="space-y-5">
          {/* Pending Approvals Queue assigned to currentUser */}
          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {pickLang(
                    lang,
                    `Pending Field Duty Approvals Assigned to You (${myPendingApprovals.length})`,
                    `ඔබ වෙත යොමු කළ ක්ෂේත්‍ර රාජකාරි අනුමැති (${myPendingApprovals.length})`,
                    `உங்களுக்கு அனுப்பப்பட்ட களக் கடமை அனுமதிகள் (${myPendingApprovals.length})`
                  )}
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {pickLang(
                  lang,
                  'Single-officer approval',
                  'එක් නිලධාරියෙකු අනුමත කිරීම ප්‍රමාණවත්ය',
                  'ஒரு உத்தியோகத்தரின் அனுமதி போதுமானது'
                )}
              </span>
            </div>

            {myPendingApprovals.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {pickLang(
                  lang,
                  'No pending Field Duty outings awaiting your approval.',
                  'ඔබගේ අනුමැතිය සඳහා පොරොත්තු ක්ෂේත්‍ර රාජකාරි නොමැත.',
                  'உங்கள் அனுமதிக்காகக் காத்திருக்கும் களக் கடமைகள் எதுவும் இல்லை.'
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/60 dark:divide-white/10">
                {myPendingApprovals.map((fd) => (
                  <div key={fd.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/40 dark:hover:bg-white/5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#1E3A5F] dark:text-cyan-300">{fd.refNumber}</span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">{fd.employeeName}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          ({fd.employeeCode || '—'} · {trText(fd.designation, lang)})
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-3">
                        <span className="font-mono font-semibold">{fd.dutyDate}</span>
                        <span className="font-mono">
                          Out {cleanTimeDisplay(fd.outTime) || fd.outTime}
                          {fd.fieldHours > 0
                            ? ` → End ${cleanTimeDisplay(fd.serviceEndTime) || '—'} (${fd.fieldHours}h)`
                            : ` (${pickLang(lang, 'Return after approval', 'ආපසු වේලාව අනුමැතියෙන් පසු')})`}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        <strong>{pickLang(lang, 'Duty:', 'රාජකාරිය:', 'கடமை:')}</strong> {fd.purpose} ·{' '}
                        <strong>{pickLang(lang, 'Location:', 'ස්ථානය:', 'இடம்:')}</strong> {fd.location}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActionNote('Approved');
                          setActionTarget({ entry: fd, action: 'APPROVE' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t(lang, 'approve')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionNote('');
                          setActionTarget({ entry: fd, action: 'REJECT' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 border border-red-200 dark:border-red-500/30 rounded-xl"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{t(lang, 'reject')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Subject Officer / Claim / Checking Officer Monthly Log + Post-Approval Edit + Print */}
          {canViewFieldRegister && (
            <div className="glass-surface rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {pickLang(
                        lang,
                        'Subject Officer Monthly Field Duty Register',
                        'විෂය නිලධාරි මාසික ක්ෂේත්‍ර රාජකාරි ලේඛනය',
                        'பொருள் உத்தியோகத்தர் மாதாந்த களக் கடமைப் பதிவேடு'
                      )}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {pickLang(
                        lang,
                        'Filter by officer & month, print A4 monthly statements, or edit entries after approval if corrections are required.',
                        'නිලධාරියා සහ මාසය අනුව පෙරහන් කර A4 මාසික ප්‍රකාශ මුද්‍රණය කරන්න හෝ අවශ්‍ය සංශෝධන සිදු කරන්න.',
                        'உத்தியோகத்தர் மற்றும் மாதம் வாரியாக வடிகட்டி A4 அறிக்கைகளை அச்சிடுங்கள்.'
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={subjectLogEntries.length === 0}
                    onClick={() =>
                      setPrintReport({
                        title: 'මාසික ක්ෂේත්‍ර රාජකාරි ලේඛනය / MONTHLY FIELD DUTY REGISTER',
                        officer: selectedLogOfficer
                          ? selectedLogOfficer
                          : {
                              fullName: 'All Officers (Divisional Secretariat Register)',
                              employeeCode: 'ALL STAFF',
                              designation: 'All Designations',
                              division: 'Matara Divisional Secretariat',
                            },
                        month: logShowAllMonths ? 'All Months' : logMonth,
                        rows: subjectLogEntries,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] dark:bg-cyan-600 rounded-xl disabled:opacity-40"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'printMonthlyFieldRegister')}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <label htmlFor="log-fd-month" className="font-semibold text-slate-700 dark:text-slate-200">
                      {pickLang(lang, 'Month:', 'මාසය:', 'மாதம்:')}
                    </label>
                    <input
                      id="log-fd-month"
                      type="month"
                      disabled={logShowAllMonths}
                      value={logMonth}
                      onChange={(e) => setLogMonth(e.target.value)}
                      className="px-3 py-1.5 font-mono rounded-lg glass-input disabled:opacity-50"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={logShowAllMonths}
                      onChange={(e) => setLogShowAllMonths(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>{pickLang(lang, 'All Months', 'සියලු මාස', 'அனைத்து மாதங்களும்')}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <label htmlFor="log-fd-officer" className="font-semibold text-slate-700 dark:text-slate-200">
                      {pickLang(lang, 'Officer:', 'නිලධාරියා:', 'உத்தியோகத்தர்:')}
                    </label>
                    <select
                      id="log-fd-officer"
                      value={logOfficerId}
                      onChange={(e) => setLogOfficerId(e.target.value)}
                      className="px-3 py-1.5 rounded-lg glass-input max-w-xs"
                    >
                      <option value="">
                        {pickLang(lang, `All Officers (${staffDirectory.length})`, `සියලු නිලධාරීන් (${staffDirectory.length})`)}
                      </option>
                      {staffDirectory.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.employeeCode || s.nic})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={logSearchQuery}
                      onChange={(e) => setLogSearchQuery(e.target.value)}
                      placeholder={pickLang(
                        lang,
                        'Search Staff ID, NIC or Name...',
                        'Staff ID, NIC හෝ නම සොයන්න...'
                      )}
                      className="w-full pl-8 pr-7 py-1.5 rounded-lg glass-input text-xs"
                    />
                    {logSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setLogSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4">{pickLang(lang, 'Officer', 'නිලධාරියා', 'உத்தியோகத்தர்')}</th>
                      <th className="py-3 px-4">{pickLang(lang, 'Date & Times', 'දිනය හා වේලාවන්', 'திகதி & நேரம்')}</th>
                      <th className="py-3 px-4 text-right">{pickLang(lang, 'Hours', 'පැය ගණන', 'மணி')}</th>
                      <th className="py-3 px-4">{pickLang(lang, 'Duty & Location', 'රාජකාරිය හා ස්ථානය', 'கடமை & இடம்')}</th>
                      <th className="py-3 px-4">{pickLang(lang, 'Approval & Checked By', 'අනුමැතිය හා Checked By', 'அனுமதி & சரிபார்ப்பு')}</th>
                      <th className="py-3 px-4 text-right">{pickLang(lang, 'Edit', 'සංස්කරණය', 'திருத்து')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                    {subjectLogEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                          {pickLang(lang, 'No Field Duty records found for the selected filter.', 'තෝරාගත් පෙරහන සඳහා ක්ෂේත්‍ර රාජකාරි සටහන් නොමැත.')}
                        </td>
                      </tr>
                    ) : (
                      subjectLogEntries.map((fd) => (
                        <tr key={fd.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{fd.employeeName}</div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {fd.employeeCode || '—'} · {trText(fd.designation, lang)}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <div className="font-bold text-slate-900 dark:text-white">{fd.dutyDate}</div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              Out {cleanTimeDisplay(fd.outTime) || fd.outTime} · In {cleanTimeDisplay(fd.inTime) || '—'} · End {cleanTimeDisplay(fd.serviceEndTime) || '—'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-cyan-300">
                            <div>{fd.fieldHours}h</div>
                            <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                              ({formatHrsMinsText(fd.fieldHours)})
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-medium text-slate-900 dark:text-white">{fd.purpose}</div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">{fd.location}</div>
                            {fd.editedBy && (
                              <div className="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5">
                                {pickLang(lang, 'Edited by', 'සංස්කරණය:', 'திருத்தியவர்')} {fd.editedBy}{fd.editNote ? ` (${fd.editNote})` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">{renderStatusBadge(fd.status)}</div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                              {fd.approvedBy || fd.approveOfficerName}
                            </div>
                            {fd.checkedByName && (
                              <div className="text-[10px] font-semibold text-sky-700 dark:text-cyan-300 mt-0.5">
                                Checked By: {fd.checkedByName}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {fd.status === 'APPROVED' && (
                                <button
                                  type="button"
                                  onClick={() => setQrPassTarget(fd)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-500/40 rounded-lg"
                                >
                                  <QrCode className="w-3 h-3" />
                                  <span>{pickLang(lang, 'QR Pass', 'QR අනුමැතිය', 'QR முத்திரை')}</span>
                                </button>
                              )}
                              {canSubjectOfficerEditEntry(fd) && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(fd)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 hover:bg-white border border-slate-300 dark:border-white/15 rounded-lg"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{pickLang(lang, 'Edit', 'සංස්කරණය', 'திருத்து')}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CLAIM OFFICER REVIEW & CHECKED BY */}
      {tab === 'claim' && isClaimAuthorized && (
        <div className="space-y-4">
          <div className="glass-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {pickLang(
                    lang,
                    'Claim Officer Verification — Monthly Field Outings & Checked By',
                    'Claim නිලධාරි පරීක්ෂාව — මාසික ක්ෂේත්‍ර රාජකාරි හා Checked By',
                    'Claim உத்தியோகத்தர் சரிபார்ப்பு — மாதாந்த களக் கடமைகள்'
                  )}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {pickLang(
                    lang,
                    'Select an officer and month to review their Field Duty outings and endorse with Checked By.',
                    'නිලධාරියෙකු හා මාසය තෝරා ක්ෂේත්‍ර රාජකාරි පරීක්ෂා කර Checked By සලකුණු කරන්න.',
                    'உத்தியோகத்தர் மற்றும் மாதத்தைத் தேர்ந்தெடுத்து சரிபார்க்கவும்.'
                  )}
                </p>
              </div>
              {selectedClaimOfficer && (
                <button
                  type="button"
                  disabled={claimEntries.length === 0}
                  onClick={() =>
                    setPrintReport({
                      title: 'ක්ෂේත්‍ර රාජකාරි ගෙවීම් / හිමිකම් පරීක්ෂණ ප්‍රකාශය · MONTHLY CLAIM FIELD DUTY STATEMENT',
                      officer: selectedClaimOfficer,
                      month: claimMonth,
                      rows: claimEntries,
                      isClaimStatement: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white bg-white/80 dark:bg-white/10 border border-slate-300 dark:border-white/15 rounded-xl disabled:opacity-40"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, 'Print Claim Statement', 'ප්‍රකාශය මුද්‍රණය කරන්න', 'அறிக்கையை அச்சிடு')}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-5">
                <OfficerAutocomplete
                  label={pickLang(lang, 'Select Officer', 'නිලධාරියා තෝරන්න', 'உத்தியோகத்தரைத் தேர்ந்தெடுக்கவும்')}
                  placeholder={pickLang(lang, 'Search by Name, Staff ID, or NIC...', 'නම, Staff ID හෝ NIC මගින් සොයන්න...')}
                  options={staffDirectory}
                  selectedId={claimOfficerId}
                  onSelect={(id) => setClaimOfficerId(id)}
                  lang={lang}
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="claim-fd-month" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Month', 'මාසය', 'மாதம்')}
                </label>
                <input
                  id="claim-fd-month"
                  type="month"
                  value={claimMonth}
                  onChange={(e) => setClaimMonth(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                />
              </div>
              <div className="md:col-span-4">
                <label htmlFor="claim-batch-note" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Claim Check Note (Optional)', 'පරීක්ෂණ සටහන (අනිවාර්ය නොවේ)')}
                </label>
                <input
                  id="claim-batch-note"
                  type="text"
                  maxLength={200}
                  placeholder={pickLang(lang, 'e.g. Mileage & diary verified', 'උදා: ගමන් විස්තර හා දිනපොත පරීක්ෂා කළා')}
                  value={claimBatchNote}
                  onChange={(e) => setClaimBatchNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                />
              </div>
            </div>

            {selectedClaimOfficer && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="px-3 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
                    {pickLang(lang, 'Entries:', 'සටහන්:')} <strong className="font-mono">{claimEntries.length}</strong> ·{' '}
                    {pickLang(lang, 'Approved:', 'අනුමත:')}{' '}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-300">{claimApprovedCount}</strong> ·{' '}
                    {pickLang(lang, 'Approved Hours:', 'අනුමත පැය:')}{' '}
                    <strong className="font-mono text-[#1E3A5F] dark:text-cyan-300">
                      {formatHrsMinsText(claimApprovedHours)} ({claimApprovedHours}h)
                    </strong>{' '}
                    · {pickLang(lang, 'Checked:', 'පරීක්ෂා කළ:')}{' '}
                    <strong className="font-mono text-sky-700 dark:text-cyan-300">{claimCheckedCount}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkBusy || claimApprovedCount === 0}
                  onClick={handleCheckEntireMonth}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 rounded-xl shadow-md disabled:opacity-40"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>{checkBusy ? pickLang(lang, 'Applying...', 'යොදමින්...') : t(lang, 'markMonthCheckedBtn')}</span>
                </button>
              </div>
            )}
          </div>

          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">{pickLang(lang, 'Date & Ref', 'දිනය හා යොමුව')}</th>
                    <th className="py-3 px-4">{pickLang(lang, 'Times (Out / In / End)', 'වේලාවන් (පිටවූ / ආපසු / අවසන්)')}</th>
                    <th className="py-3 px-4 text-right">{pickLang(lang, 'Hours', 'පැය ගණන')}</th>
                    <th className="py-3 px-4">{pickLang(lang, 'Duty & Location', 'රාජකාරිය හා ස්ථානය')}</th>
                    <th className="py-3 px-4">{pickLang(lang, 'Approval Status', 'අනුමැති තත්ත්වය')}</th>
                    <th className="py-3 px-4">{t(lang, 'checkedByLabel')}</th>
                    <th className="py-3 px-4 text-right">{pickLang(lang, 'Action', 'ක්‍රියාමාර්ග')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                  {claimEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                        {pickLang(
                          lang,
                          `No Field Duty entries for ${selectedClaimOfficer?.fullName || 'selected officer'} in ${claimMonth}.`,
                          `${claimMonth} සඳහා ${selectedClaimOfficer?.fullName || 'තෝරාගත් නිලධාරියාගේ'} ක්ෂේත්‍ර රාජකාරි සටහන් නොමැත.`
                        )}
                      </td>
                    </tr>
                  ) : (
                    claimEntries.map((fd) => (
                      <tr key={fd.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          <div className="font-bold text-slate-900 dark:text-white">{fd.dutyDate}</div>
                          <div className="text-[10px] text-slate-500">{fd.refNumber}</div>
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          <div>Out {cleanTimeDisplay(fd.outTime) || fd.outTime}</div>
                          <div className="text-slate-500">In {cleanTimeDisplay(fd.inTime) || '—'} · End {cleanTimeDisplay(fd.serviceEndTime) || '—'}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-cyan-300">
                          <div>{fd.fieldHours}h</div>
                          <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                            ({formatHrsMinsText(fd.fieldHours)})
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-semibold text-slate-900 dark:text-white">{fd.purpose}</div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">{fd.location}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div>{renderStatusBadge(fd.status)}</div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            {fd.approvedBy || fd.approveOfficerName}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {fd.checkedByName ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/15 text-sky-800 dark:text-cyan-300 border border-sky-500/25">
                                <FileCheck2 className="w-3 h-3" />
                                <span>{pickLang(lang, 'Checked', 'පරීක්ෂා කළා')}</span>
                              </span>
                              <div className="text-[11px] font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                                {fd.checkedByName}
                              </div>
                              {fd.checkedAt && (
                                <div className="text-[10px] font-mono text-slate-500">
                                  {fd.checkedAt.slice(0, 10)}
                                </div>
                              )}
                              {fd.checkNote && <div className="text-[10px] text-slate-500">{fd.checkNote}</div>}
                            </div>
                          ) : (
                            <span className="text-slate-400">{pickLang(lang, 'Not checked yet', 'තවම පරීක්ෂා කර නැත')}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {fd.status === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCheckRowNote(fd.checkNote || '');
                                setCheckRowTarget(fd);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 dark:text-cyan-200 bg-sky-100 dark:bg-cyan-500/20 hover:bg-sky-200 border border-sky-300 dark:border-cyan-400/30 rounded-lg"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span>{fd.checkedByName ? pickLang(lang, 'Re-Check', 'නැවත පරීක්ෂා') : t(lang, 'markCheckedBtn')}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <AttendancePortal
          currentUser={currentUser}
          attendanceRecords={attendanceRecords}
          missedFingerprintAcks={missedFingerprintAcks}
          fieldDuties={fieldDuties}
          leaveRequests={leaveRequests}
          holidays={holidays}
          rules={rules}
          staffDirectory={staffDirectory}
          approverOptions={approverOptions}
          lang={lang}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'gen177' && (
        <General177Portal
          mode="GEN177"
          currentUser={currentUser}
          claims={general177Claims}
          fieldDuties={fieldDuties}
          attendanceRecords={attendanceRecords}
          staffDirectory={staffDirectory}
          lang={lang}
          isPortalLocalMode={isPortalLocalMode}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'gen35a' && (
        <General177Portal
          mode="GEN35A"
          currentUser={currentUser}
          claims={general177Claims}
          fieldDuties={fieldDuties}
          attendanceRecords={attendanceRecords}
          staffDirectory={staffDirectory}
          lang={lang}
          isPortalLocalMode={isPortalLocalMode}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'accounts35a' && isAccountsAuthorized && (
        <General177Portal
          mode="ACCOUNTS35A"
          currentUser={currentUser}
          claims={general177Claims}
          fieldDuties={fieldDuties}
          attendanceRecords={attendanceRecords}
          staffDirectory={staffDirectory}
          lang={lang}
          isPortalLocalMode={isPortalLocalMode}
          onRefresh={onRefresh}
        />
      )}

      {/* CREATE / EDIT / POST-APPROVAL COMPLETION FIELD DUTY MODAL */}
      {entryModal && (() => {
        const isStage1Modal =
          entryModal.mode === 'CREATE' ||
          (entryModal.mode === 'EDIT' && entryModal.existing?.status === 'PENDING');
        const isPostApprovalComplete = entryModal.mode === 'COMPLETE_POST_APPROVAL';
        return createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto no-print">
          <div className="glass-surface rounded-2xl w-full max-w-xl p-5 sm:p-6 space-y-4 my-4 max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {entryModal.mode === 'CREATE'
                    ? pickLang(lang, 'Stage 1: Request Field Duty Departure', 'අදියර 1: ක්ෂේත්‍ර රාජකාරි බැහැර යාම ඉල්ලීම', 'கட்டம் 1: களக் கடமை விண்ணப்பம்')
                    : isPostApprovalComplete
                      ? pickLang(lang, `Stage 2: Complete Return & Hours (${entryModal.existing?.refNumber})`, `අදියර 2: ආපසු පැමිණි වේලාව සහ පැය (${entryModal.existing?.refNumber})`)
                      : pickLang(lang, `Edit Field Duty (${entryModal.existing?.refNumber})`, `බැහැර රාජකාරිය සංස්කරණය (${entryModal.existing?.refNumber})`)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isStage1Modal
                    ? pickLang(
                        lang,
                        'Enter Departure Date, Out Time, Purpose, Location & Approving Officer. Arrival/Return & Hours are completed after approval.',
                        'පිටවන දිනය, වේලාව, රාජකාරිය, ස්ථානය සහ අනුමත කරන නිලධාරියා පමණක් යොදන්න. අනුමැතියෙන් පසු ආපසු වේලාව හා පැය සම්පූර්ණ කරන්න.'
                      )
                    : isPostApprovalComplete
                      ? pickLang(
                          lang,
                          'Fingerprint records auto-update Office Arrival / Out / Return times when matched.',
                          'ඇඟිලි සලකුණු වාර්තා ඇති විට පැමිණි / පිටවූ වේලාවන් ස්වයංක්‍රීයව යාවත්කාලීන වේ.'
                        )
                      : pickLang(lang, 'Post-approval Subject Officer edit (recorded in audit log)', 'අනුමැතියෙන් පසු විෂය නිලධාරි සංස්කරණය (Audit Log හි සටහන් වේ)')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryModal(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {fdError && (
              <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-900 dark:text-red-200">
                {fdError}
              </div>
            )}

            <form onSubmit={handleSubmitEntry} className="space-y-3.5">
              {!isStage1Modal && fdLockInfo.fromFingerprint && (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 shrink-0" />
                  <span>
                    {pickLang(
                      lang,
                      '✓ Arrival & Out times auto-synced from Biometric Fingerprint attendance record.',
                      '✓ ඇඟිලි සලකුණු වාර්තාවෙන් කාර්යාල පැමිණි / පිටවූ වේලාවන් ස්වයංක්‍රීයව යාවත්කාලීන වී ඇත.'
                    )}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {t(lang, 'fieldDate')}
                    {fdLockInfo.dateLocked && <Lock className="inline w-3 h-3 ml-1 text-amber-600" />}
                  </label>
                  <input
                    type="date"
                    required
                    disabled={fdLockInfo.dateLocked || isPostApprovalComplete}
                    value={fdDate}
                    onChange={(e) => handleFieldDateChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-70"
                  />
                  {entryModal.mode === 'CREATE' && myNonFieldLeaveDates.get(fdDate) && (
                    <div className="mt-1 text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                      {pickLang(
                        lang,
                        'Half-Day / Short Leave / Leave recorded on this date — excluded from automatic Field Duty detection.',
                        'මෙම දිනයේ වරු / කෙටි / සාමාන්‍ය නිවාඩුවක් ඇති බැවින් ස්වයංක්‍රීය බැහැර රාජකාරි සඳහා ඇතුළත් නොවේ.'
                      )}
                    </div>
                  )}
                </div>

                {!isStage1Modal && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {t(lang, 'officeArrivalTime')}
                      {fdLockInfo.arrivalLocked && <Lock className="inline w-3 h-3 ml-1 text-amber-600" />}
                    </label>
                    <input
                      type="time"
                      disabled={fdLockInfo.arrivalLocked}
                      value={fdOfficeArrivalTime}
                      onChange={(e) => setFdOfficeArrivalTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-70"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {t(lang, 'outTime')}
                    {fdLockInfo.outLocked && <Lock className="inline w-3 h-3 ml-1 text-amber-600" />}
                  </label>
                  <input
                    type="time"
                    required
                    disabled={fdLockInfo.outLocked}
                    value={fdOutTime}
                    onChange={(e) => handleTimeChange('out', e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-70"
                  />
                </div>

                {!isStage1Modal && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        {t(lang, 'inTime')} ({pickLang(lang, 'Optional', 'විකල්ප')})
                        {fdLockInfo.inLocked && <Lock className="inline w-3 h-3 ml-1 text-amber-600" />}
                      </label>
                      <input
                        type="time"
                        disabled={fdLockInfo.inLocked}
                        value={fdInTime}
                        onChange={(e) => handleTimeChange('in', e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-70"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        {t(lang, 'serviceEndTime')} *
                        {fdLockInfo.endLocked && <Lock className="inline w-3 h-3 ml-1 text-amber-600" />}
                      </label>
                      <input
                        type="time"
                        required
                        disabled={fdLockInfo.endLocked}
                        value={fdServiceEndTime}
                        onChange={(e) => handleTimeChange('end', e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-70"
                      />
                    </div>
                  </>
                )}
              </div>

              {!isStage1Modal && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      {t(lang, 'fieldHours')} ({pickLang(lang, 'Hrs & Mins:', 'පැය හා මිනිත්තු:')}{' '}
                      <strong className="font-mono text-[#1E3A5F] dark:text-cyan-300">
                        {formatHrsMinsText(Number(fdHours) || 0)}
                      </strong>
                      )
                    </label>
                    {fdHoursManual && (
                      <button
                        type="button"
                        onClick={() => {
                          setFdHoursManual(false);
                          const computed = calcHoursBetween(fdOutTime, fdServiceEndTime || fdInTime);
                          if (computed) setFdHours(computed);
                        }}
                        className="text-[11px] text-cyan-700 dark:text-cyan-300 hover:underline"
                      >
                        {pickLang(lang, 'Auto-calculate from Out → End', 'පිටවූ → අවසන් අනුව ස්වයංක්‍රීය ගණනය')}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    max="24"
                    required
                    value={fdHours}
                    onChange={(e) => {
                      setFdHoursManual(true);
                      setFdHours(e.target.value);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10.5px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {pickLang(lang, 'Quick calculate:', 'ක්ෂණික ගණනය:')}
                    </span>
                    {calcHoursBetween(fdOfficeArrivalTime, fdServiceEndTime) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFdHoursManual(true);
                          setFdHours(calcHoursBetween(fdOfficeArrivalTime, fdServiceEndTime));
                        }}
                        className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-900 dark:text-cyan-200 border border-sky-500/30 hover:bg-sky-500/25 font-mono"
                      >
                        {pickLang(lang, 'Arrival→End:', 'පැමිණි→අවසන්:')} {calcHoursBetween(fdOfficeArrivalTime, fdServiceEndTime)}h (
                        {formatHrsMinsText(Number(calcHoursBetween(fdOfficeArrivalTime, fdServiceEndTime)))})
                      </button>
                    )}
                    {calcHoursBetween(fdOutTime, fdServiceEndTime) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFdHoursManual(false);
                          setFdHours(calcHoursBetween(fdOutTime, fdServiceEndTime));
                        }}
                        className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-900 dark:text-indigo-200 border border-indigo-500/30 hover:bg-indigo-500/25 font-mono"
                      >
                        {pickLang(lang, 'Out→End:', 'පිටවූ→අවසන්:')} {calcHoursBetween(fdOutTime, fdServiceEndTime)}h (
                        {formatHrsMinsText(Number(calcHoursBetween(fdOutTime, fdServiceEndTime)))})
                      </button>
                    )}
                    {calcHoursBetween(fdOutTime, fdInTime) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFdHoursManual(true);
                          setFdHours(calcHoursBetween(fdOutTime, fdInTime));
                        }}
                        className="px-2 py-0.5 rounded bg-slate-500/15 text-slate-800 dark:text-slate-200 border border-slate-400/30 hover:bg-slate-500/25 font-mono"
                      >
                        {pickLang(lang, 'Out→Return:', 'පිටවූ→ආපසු:')} {calcHoursBetween(fdOutTime, fdInTime)}h (
                        {formatHrsMinsText(Number(calcHoursBetween(fdOutTime, fdInTime)))})
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!isStage1Modal && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {pickLang(
                      lang,
                      'Distance Traveled (km) — auto-fills General 177 claim',
                      'ගමන් කළ දුර ප්‍රමාණය (km) — පොදු 177 වෙත ස්වයංක්‍රීයව එක්වේ',
                      'பயண தூரம் (km)'
                    )}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="2000"
                    placeholder={pickLang(lang, 'e.g. 14.5', 'උදා: 14.5')}
                    value={fdDistanceKm}
                    onChange={(e) => setFdDistanceKm(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t(lang, 'fieldPurpose')}
                </label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  readOnly={isPostApprovalComplete}
                  placeholder={pickLang(lang, 'e.g. Field inspection / GN Division visit / Mobile service', 'උදා: ක්ෂේත්‍ර පරීක්ෂාව / ග්‍රාම නිලධාරී වසම් පරීක්ෂාව / ජංගම සේවය')}
                  value={fdPurpose}
                  onChange={(e) => setFdPurpose(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input read-only:opacity-75"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t(lang, 'fieldLocation')}
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  readOnly={isPostApprovalComplete}
                  placeholder={pickLang(lang, 'e.g. Matara Town East GN Division / Weligama', 'උදා: මාතර නගරය නැගෙනහිර ග්‍රා.නි. වසම / වැලිගම')}
                  value={fdLocation}
                  onChange={(e) => setFdLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input read-only:opacity-75"
                />
              </div>

              {isStage1Modal && (
                <OfficerAutocomplete
                  label={t(lang, 'fieldApproveOfficer')}
                  optionalNote={pickLang(lang, 'Required', 'අනිවාර්යයි')}
                  placeholder={pickLang(lang, 'Search Approving Officer by Name, Staff ID, or NIC...', 'නම, Staff ID හෝ NIC මගින් අනුමත කරන නිලධාරියා සොයන්න...')}
                  options={approverOptions}
                  selectedId={fdApproverId}
                  onSelect={(id) => setFdApproverId(id)}
                  required
                  lang={lang}
                />
              )}

              {entryModal.mode === 'EDIT' && entryModal.existing?.status !== 'PENDING' && (
                <div>
                  <label className="block text-xs font-medium text-amber-800 dark:text-amber-300 mb-1">
                    {pickLang(lang, 'Subject Officer Correction Note (Optional)', 'විෂය නිලධාරි සංශෝධන සටහන (අනිවාර්ය නොවේ)')}
                  </label>
                  <input
                    type="text"
                    maxLength={250}
                    placeholder={pickLang(lang, 'Reason for post-approval edit...', 'සංශෝධනයට හේතුව...')}
                    value={fdEditNote}
                    onChange={(e) => setFdEditNote(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setEntryModal(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-xl"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={fdBusy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 rounded-xl disabled:opacity-50"
                >
                  {fdBusy
                    ? t(lang, 'savingBtn')
                    : entryModal.mode === 'CREATE'
                      ? pickLang(lang, 'Submit Field Duty Request', 'බැහැර යාමේ ඉල්ලීම යොමු කරන්න')
                      : isPostApprovalComplete
                        ? pickLang(lang, 'Save Return Time & Hours', 'ආපසු වේලාව සහ පැය සුරකින්න')
                        : pickLang(lang, 'Save Changes', 'වෙනස්කම් සුරකින්න')}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
        );
      })()}

      {/* DELETE PENDING CONFIRM MODAL */}
      {deleteTarget && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="glass-surface rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {pickLang(lang, 'Delete Pending Field Duty?', 'පොරොත්තු ක්ෂේත්‍ර රාජකාරි සටහන මකන්නද?')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {pickLang(
                lang,
                `Remove ${deleteTarget.refNumber} on ${deleteTarget.dutyDate} (${deleteTarget.location})?`,
                `${deleteTarget.dutyDate} දිනැති ${deleteTarget.refNumber} (${deleteTarget.location}) ඉවත් කරන්නද?`
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl disabled:opacity-50"
              >
                {deleteBusy ? pickLang(lang, 'Deleting...', 'මකමින්...') : pickLang(lang, 'Confirm Delete', 'මකා දැමීම තහවුරු කරන්න')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* APPROVE / REJECT MODAL */}
      {actionTarget && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form onSubmit={handleConfirmAction} className="glass-surface rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {actionTarget.action === 'APPROVE'
                ? pickLang(lang, 'Approve Field Duty', 'බැහැර රාජකාරිය අනුමත කරන්න')
                : pickLang(lang, 'Reject Field Duty', 'බැහැර රාජකාරිය ප්‍රතික්ෂේප කරන්න')}{' '}
              · {actionTarget.entry.refNumber}
            </h3>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div>
                <strong>{pickLang(lang, 'Officer:', 'නිලධාරියා:')}</strong> {actionTarget.entry.employeeName}
              </div>
              <div>
                <strong>{pickLang(lang, 'Date & Hours:', 'දිනය හා පැය:')}</strong> {actionTarget.entry.dutyDate} ({actionTarget.entry.fieldHours}h / {formatHrsMinsText(actionTarget.entry.fieldHours)})
              </div>
              <div>
                <strong>{pickLang(lang, 'Duty:', 'රාජකාරිය:')}</strong> {actionTarget.entry.purpose} ({actionTarget.entry.location})
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {actionTarget.action === 'REJECT'
                  ? pickLang(lang, 'Rejection Reason (Required)', 'ප්‍රතික්ෂේප කිරීමට හේතුව (අනිවාර්යයි)')
                  : pickLang(lang, 'Approval Remark (Optional)', 'අනුමැති සටහන (අනිවාර්ය නොවේ)')}
              </label>
              <textarea
                rows={2}
                required={actionTarget.action === 'REJECT'}
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder={
                  actionTarget.action === 'REJECT'
                    ? pickLang(lang, 'Specify reason...', 'හේතුව සඳහන් කරන්න...')
                    : pickLang(lang, 'Optional approval note...', 'අනුමැති සටහන...')
                }
                className="w-full px-3 py-2 text-xs rounded-lg glass-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-xl disabled:opacity-50 ${
                  actionTarget.action === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {actionBusy
                  ? pickLang(lang, 'Processing...', 'සැකසෙමින්...')
                  : actionTarget.action === 'APPROVE'
                    ? pickLang(lang, 'Confirm Approve', 'අනුමැතිය තහවුරු කරන්න')
                    : pickLang(lang, 'Confirm Reject', 'ප්‍රතික්ෂේප කිරීම තහවුරු කරන්න')}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* CLAIM CHECK SINGLE ROW MODAL */}
      {checkRowTarget && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form onSubmit={handleCheckSingleRow} className="glass-surface rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {pickLang(lang, 'Claim Officer Verification (Checked By)', 'Claim නිලධාරි පරීක්ෂාව (Checked By)')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {pickLang(lang, 'Endorse', 'සහතික කරන්න:')} <strong>{checkRowTarget.refNumber}</strong> ({checkRowTarget.employeeName} ·{' '}
              <span className="font-mono">{checkRowTarget.dutyDate}</span> · {formatHrsMinsText(checkRowTarget.fieldHours)}).
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {pickLang(lang, 'Verification Remark (Optional)', 'පරීක්ෂණ සටහන (අනිවාර්ය නොවේ)')}
              </label>
              <input
                type="text"
                maxLength={200}
                value={checkRowNote}
                onChange={(e) => setCheckRowNote(e.target.value)}
                placeholder={pickLang(lang, 'e.g. Mileage claim checked with field diary', 'උදා: ගමන් වියදම් හා දිනපොත පරීක්ෂා කළා')}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCheckRowTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={checkBusy}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] rounded-xl disabled:opacity-50"
              >
                {checkBusy ? t(lang, 'savingBtn') : t(lang, 'markCheckedBtn')}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* FIELD DUTY QR DEPARTURE APPROVAL PASS */}
      {qrPassTarget && createPortal(
        <div className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto podu-print-portal">
          <div className="bg-white text-slate-900 border border-slate-300 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 podu-print-container">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {pickLang(
                    lang,
                    'Field Duty Departure Approval Pass (QR Verified)',
                    'ක්ෂේත්‍ර රාජකාරි බැහැර යාමේ QR අනුමැති පත්‍රිකාව',
                    'களக் கடமை புறப்பாடு QR அனுமதி'
                  )}
                </h3>
                <p className="text-xs text-slate-600 font-mono">
                  {qrPassTarget.refNumber} · {qrPassTarget.dutyDate}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A5F] text-white text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, 'Print', 'මුද්‍රණය', 'அச்சிடு')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrPassTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div>
                <span className="text-[10px] text-slate-500 block">Officer / නිලධාරියා</span>
                <strong>{qrPassTarget.employeeName}</strong> ({qrPassTarget.employeeCode})
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Designation / Division</span>
                <strong>{qrPassTarget.designation}</strong> · {qrPassTarget.division}
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Out / Return / Field Hours</span>
                <strong className="font-mono">
                  {cleanTimeDisplay(qrPassTarget.outTime)} – {cleanTimeDisplay(qrPassTarget.inTime || qrPassTarget.serviceEndTime)} ({qrPassTarget.fieldHours}h)
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Destination / Duty Location</span>
                <strong>{qrPassTarget.location}</strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[10px] text-slate-500 block">Purpose / රාජකාරි කටයුත්ත</span>
                <strong>{qrPassTarget.purpose}</strong>
              </div>
            </div>

            <DigitalQrApprovalStamp
              verifyCode={`FD-${(qrPassTarget.refNumber || qrPassTarget.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 14)}`}
              officeName={qrPassTarget.division || 'Matara Divisional Secretariat'}
              docType="field_duty"
              docRef={qrPassTarget.refNumber}
              docTitle={`Field Duty Departure Pass (${qrPassTarget.dutyDate})`}
              subjectName={qrPassTarget.employeeName}
              approvedByName={qrPassTarget.approvedBy || qrPassTarget.approveOfficerName || qrPassTarget.employeeName}
              approvedByDesignation={qrPassTarget.checkedByName ? `Approved & Checked (${qrPassTarget.checkedByName})` : 'Approving Officer'}
              approvedAtIso={qrPassTarget.approvedAt || qrPassTarget.createdAt}
              summaryNote={`${qrPassTarget.location} · ${qrPassTarget.fieldHours}h`}
              lang={lang === 'si' ? 'si' : lang === 'ta' ? 'ta' : 'en'}
            />
          </div>
        </div>,
        document.body
      )}

      {/* PRINTABLE MONTHLY FIELD DUTY STATEMENT PORTAL (A4 Portrait) */}
      {printReport && (
        <FieldDutyPrintModal
          report={printReport}
          lang={lang}
          onClose={() => setPrintReport(null)}
        />
      )}
    </div>
  );
};

interface FieldDutyPrintModalProps {
  report: {
    title: string;
    officer: {
      fullName: string;
      employeeCode: string;
      nic?: string;
      designation: string;
      division: string;
    };
    month: string;
    rows: FieldDutyEntry[];
    isClaimStatement?: boolean;
  };
  lang: Lang;
  onClose: () => void;
}

const FieldDutyPrintModal: React.FC<FieldDutyPrintModalProps> = ({ report, lang, onClose }) => {
  useEffect(() => {
    document.body.classList.add('printing-podu190');
    return () => {
      document.body.classList.remove('printing-podu190');
    };
  }, []);

  const totalHours = Math.round(
    report.rows.reduce((sum, r) => sum + Number(r.fieldHours || 0), 0) * 100
  ) / 100;
  const approvedHours = Math.round(
    report.rows
      .filter((r) => r.status === 'APPROVED')
      .reduce((sum, r) => sum + Number(r.fieldHours || 0), 0) * 100
  ) / 100;
  const latestChecker = report.rows.find((r) => r.checkedByName);

  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto podu-print-portal">
      <div className="bg-white border border-slate-300 shadow-2xl rounded-2xl w-full max-w-5xl overflow-hidden my-6 podu-print-container">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50 no-print">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              {pickLang(lang, 'Print Monthly Field Duty Register (A4)', 'මාසික ක්ෂේත්‍ර රාජකාරි ලේඛනය මුද්‍රණය (A4)')}
            </h3>
            <p className="text-xs text-slate-600">
              {report.officer.fullName} · {formatMonthLabel(report.month)} · {report.rows.length}{' '}
              {pickLang(lang, 'entries', 'සටහන්')} ({formatHrsMinsText(totalHours)} / {totalHours} hrs)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Print / Save PDF', 'මුද්‍රණය / PDF සුරකින්න')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="podu190-sheet bg-white text-black px-8 py-7 text-xs">
          <div className="text-center border-b-2 border-black pb-3 mb-4">
            <div className="text-sm font-bold">මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · MATARA DIVISIONAL SECRETARIAT</div>
            <div className="text-base font-bold mt-1">{report.title}</div>
            <div className="text-[11px] mt-0.5">
              මාසය / Month: <strong>{formatMonthLabel(report.month)}</strong>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-3 mb-4 text-[11px]">
            <div className="col-span-6">
              <strong>නිලධාරියාගේ නම / Officer Name:</strong> {report.officer.fullName}
            </div>
            <div className="col-span-6">
              <strong>Staff ID / NIC:</strong> {report.officer.employeeCode || report.officer.nic || '—'}
            </div>
            <div className="col-span-6">
              <strong>තනතුර / Designation:</strong> {trText(report.officer.designation, lang)}
            </div>
            <div className="col-span-6">
              <strong>අංශය / Division:</strong> {trText(report.officer.division, lang)}
            </div>
          </div>

          <table className="w-full border-collapse border border-black text-[10.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-black px-1.5 py-1.5 text-center">#</th>
                <th className="border border-black px-1.5 py-1.5 text-center">දිනය / Date</th>
                {report.officer.employeeCode === 'ALL STAFF' && (
                  <th className="border border-black px-1.5 py-1.5 text-left">නිලධාරියා / Officer</th>
                )}
                <th className="border border-black px-1.5 py-1.5 text-center">පැමිණි / Arr</th>
                <th className="border border-black px-1.5 py-1.5 text-center">Out</th>
                <th className="border border-black px-1.5 py-1.5 text-center">In</th>
                <th className="border border-black px-1.5 py-1.5 text-center">සේවය අවසන් / End</th>
                <th className="border border-black px-1.5 py-1.5 text-center">පැය / Hrs</th>
                <th className="border border-black px-1.5 py-1.5 text-left">බැහැර රාජකාරිය හා ස්ථානය / Duty &amp; Location</th>
                <th className="border border-black px-1.5 py-1.5 text-left">අනුමත කළේ / Approved By</th>
                <th className="border border-black px-1.5 py-1.5 text-left">පරීක්ෂා කළේ / Checked By</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r, i) => (
                <tr key={r.id}>
                  <td className="border border-black px-1.5 py-1 text-center font-mono">{i + 1}</td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono whitespace-nowrap">
                    {r.dutyDate}
                  </td>
                  {report.officer.employeeCode === 'ALL STAFF' && (
                    <td className="border border-black px-1.5 py-1 text-left">
                      {r.employeeName} ({r.employeeCode})
                    </td>
                  )}
                  <td className="border border-black px-1.5 py-1 text-center font-mono">{cleanTimeDisplay(r.officeArrivalTime) || '—'}</td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono">{cleanTimeDisplay(r.outTime) || r.outTime}</td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono">{cleanTimeDisplay(r.inTime) || '—'}</td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono">{cleanTimeDisplay(r.serviceEndTime) || '—'}</td>
                  <td className="border border-black px-1.5 py-1 text-center font-mono font-bold">
                    {formatHrsMinsText(r.fieldHours)}
                    <div className="text-[9px] font-normal text-slate-600">{r.fieldHours}h</div>
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">
                    <div>{r.purpose}</div>
                    <div className="text-[9.5px] text-slate-700">Location: {r.location}</div>
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">
                    {r.status === 'APPROVED'
                      ? r.approvedBy || r.approveOfficerName
                      : `${r.status} (${r.approveOfficerName})`}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">
                    {r.checkedByName ? `${r.checkedByName} (${(r.checkedAt || '').slice(0, 10)})` : '—'}
                  </td>
                </tr>
              ))}
              <tr className="font-bold bg-slate-50">
                <td
                  colSpan={report.officer.employeeCode === 'ALL STAFF' ? 7 : 6}
                  className="border border-black px-2 py-1.5 text-right"
                >
                  මුළු පැය ගණන / Total Field Hours ({report.rows.length} outings · Approved: {formatHrsMinsText(approvedHours)} / {approvedHours}h):
                </td>
                <td className="border border-black px-1.5 py-1.5 text-center font-mono">
                  {formatHrsMinsText(totalHours)}
                  <div className="text-[9px] font-normal text-slate-600">{totalHours}h</div>
                </td>
                <td colSpan={3} className="border border-black px-2 py-1.5 text-left text-[10px]">
                  සටහන: ක්ෂේත්‍ර රාජකාරි බැහැර යාම් නිවාඩු දින ලෙස නොසැලකේ (Not counted as leave).
                </td>
              </tr>
            </tbody>
          </table>

          <div className="grid grid-cols-3 gap-6 mt-10 pt-4 text-[10.5px] text-center">
            <div>
              <div className="border-t border-dotted border-black pt-1.5 font-semibold">
                නිලධාරියාගේ අත්සන / Officer Signature
              </div>
              <div className="text-[9.5px] text-slate-600 mt-0.5">{report.officer.fullName}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1.5 font-semibold">
                අනුමත කළ නිලධාරි / Approving Officer
              </div>
              <div className="text-[9.5px] text-slate-600 mt-0.5">Date: .........................</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1.5 font-semibold">
                පරීක්ෂා කළේ (Checked By — Claim Officer)
              </div>
              <div className="text-[9.5px] text-slate-600 mt-0.5">
                {latestChecker?.checkedByName
                  ? `${latestChecker.checkedByName} · ${(latestChecker.checkedAt || '').slice(0, 10)}`
                  : 'Signature & Date: .........................'}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-2">
            <DigitalQrApprovalStamp
              verifyCode={`FDR-${(report.officer.employeeCode || report.officer.nic || 'STAFF').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}-${report.month.replace(/[^0-9]/g, '')}`}
              officeName={report.officer.division || 'Matara Divisional Secretariat'}
              docType="field_duty"
              docRef={`${report.officer.employeeCode}/${report.month}`}
              docTitle={`Monthly Field Duty Register (${report.month})`}
              subjectName={report.officer.fullName}
              approvedByName={latestChecker?.checkedByName || report.rows.find((r) => r.status === 'APPROVED')?.approvedBy || report.officer.fullName}
              approvedByDesignation={latestChecker?.checkedByName ? 'Claim / Checking Officer' : 'Approving Officer'}
              summaryNote={`${report.rows.length} outings · ${approvedHours}h Approved`}
              lang={lang === 'si' ? 'si' : lang === 'ta' ? 'ta' : 'en'}
              compact
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
