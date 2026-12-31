import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  FolderOpen,
  Globe,
  HardDrive,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  Paperclip,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Settings,
  Sheet,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  Camera,
  X,
  XCircle,
} from 'lucide-react';
import { AdminConsole } from './components/AdminConsole.tsx';
import { AnnualLeaveChart } from './components/AnnualLeaveChart.tsx';
import { AppsScriptHub } from './components/AppsScriptHub.tsx';
import { DashboardLeaveCalendar } from './components/DashboardLeaveCalendar.tsx';
import { FieldDutyPortal } from './components/FieldDutyPortal.tsx';
import { LeaveAdviceModal } from './components/LeaveAdviceModal.tsx';
import { LeaveApplyModal, LEAVE_TYPE_OPTIONS } from './components/LeaveApplyModal.tsx';
import { OfficerAutocomplete } from './components/OfficerAutocomplete.tsx';
import { Podu190Modal } from './components/Podu190Modal.tsx';
import { StaffAvatar } from './components/StaffAvatar.tsx';
import {
  apiRequest,
  connectServerlessAppsScript,
  ensureAuthTokenMatchesOwner,
  getBackendMode,
  getAuthToken,
  getConfiguredAppsScriptUrl,
  isAppsScriptLockedByEnv,
  setInjectedAppsScriptUrl,
  probeAuthStatus,
  ServerlessSetupRequiredError,
  setAuthToken,
  setConfiguredAppsScriptUrl,
  setFirestoreLeaveContext,
  setUnauthorizedHandler,
  ssoLoginWithFirebaseToken,
} from './lib/api.ts';
import type { Lang } from './lib/i18n.ts';
import {
  dismissBackupReminderToday,
  dismissPaymentBackupReminderToday,
  dismissStorageAlertToday,
  downloadFullLeaveBackupXlsx,
  downloadMonthlyPaymentsBackupXlsx,
  downloadYearlyAttendanceOtExcel,
  downloadYearlyClaimsExcel,
  downloadYearlyFieldDutyExcel,
  downloadYearlyLeaveExcel,
  formatBytesHuman,
  getBackupMonthKey,
  getLastBackupInfo,
  getLastPaymentBackupInfo,
  getPreviousMonthKey,
  isBackupDismissedToday,
  isPaymentBackupDismissedToday,
  isPaymentSubjectOfficer,
  isStorageAlertDismissedToday,
} from './lib/excelBackup.ts';
import { dataUrlToObjectUrl, formatFileSize, prepareDutyLetterFile } from './lib/fileAttachment.ts';
import { loadPortalClaims, loadPortalFieldDuties } from './lib/portalLocalStore.ts';
import { saveOfficersForUser } from './lib/savedOfficers.ts';
import {
  LANG_OPTIONS,
  getLeaveTypeLabel,
  getLocalizedHolidayName,
  mergeDynamicTranslations,
  pickLang,
  t,
  trText,
} from './lib/i18n.ts';
import {
  DEFAULT_DESIGNATIONS,
  DEFAULT_DIVISIONS,
  DEFAULT_GN_DIVISIONS,
  DEFAULT_HOLIDAYS,
  addCalendarDays,
  calculateWorkingDays,
  computeUserMissedFingerprintReminders,
  countShortLeavesInMonth,
  getDefaultPastYearBalance,
  getDefaultReturnToServiceDate,
  getLastLeaveDateBeforeReturn,
  getPastYearsList,
  getWeekdayLabel,
  isDivisionalSecretaryAccount,
  isWeekendHolidayLeaveEligible,
  matchesAssignedDesignation,
  mergeWithDefaultHolidays,
  requiresGnDivision,
  resolveFingerprintPolicy,
  splitMonthsAndDays,
  supportsHalfDayEdge,
  validateLeaveAgainstCode,
} from './lib/leaveRules.ts';
import type {
  AttendanceRecord,
  AuditLogEntry,
  CircularRules,
  DivisionName,
  FieldDutyEntry,
  General177Claim,
  HalfDayEdge,
  HalfDaySession,
  HolidayEntry,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  MissedFingerprintAck,
  OrgCatalogs,
  StaffDirectoryEntry,
  StaffUser,
  StorageQuotaStatus,
  TranslationDictionary,
  WorkStationType,
} from './types/leave.ts';

import type { CanonicalBranchKey } from '../../utils/canonicalBranches';

type ActiveView =
  | 'dashboard'
  | 'my-leaves'
  | 'field-duty'
  | 'approvals'
  | 'calendar'
  | 'admin'
  | 'apps-script'
  | 'security';

export interface LeavePortalUser {
  uid: string;
  email?: string;
  nic?: string;
  displayName: string;
  designation?: string;
  division?: string;
  assignedBranches?: string[];
  assignedSections?: string[];
  role: string;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  isExecutiveOversight?: boolean;
}

export interface LeavePortalStaffMember {
  uid: string;
  displayName: string;
  designation?: string;
  staffDivision?: string;
  assignedBranches?: string[];
  assignedSections?: string[];
  nic?: string;
  email?: string;
  role?: string;
  photoURL?: string;
  status?: string;
}

export interface LeaveModuleWorkspaceProps {
  externalScriptUrl?: string;
  officeId?: string;
  districtId?: string;
  officeName?: string;
  embedded?: boolean;
  mainLang: Lang;
  mainTheme: 'light' | 'dark';
  prefillIdentifier?: string;
  canConfigureUrls?: boolean;
  onOpenSettings?: () => void;
  getFirebaseIdToken?: () => Promise<string | null>;
  portalUser?: LeavePortalUser;
  portalStaffMembers?: LeavePortalStaffMember[];
  onSaveAppsScriptUrl?: (url: string) => Promise<void>;
  onAssignStaffBranch?: (userIdOrNic: string, branchKey: CanonicalBranchKey) => Promise<void>;
}

const DEFAULT_PORTAL_LEAVE_RULES: CircularRules = {
  casualEntitlementPermanent: 21,
  casualEntitlementProbationMonthly: 1,
  maxConsecutiveCasualDays: 5,
  vacationEntitlementPermanent: 24,
  vacationEntitlementMinor: 14,
  vacationCarryForwardMax: 24,
  medicalEntitlementFullPay: 21,
  mcRequiredAfterDays: 3,
  shortLeaveMaxPerMonth: 2,
  shortLeaveMinutes: 90,
  maternityLeaveDays: 84,
  paternityLeaveDays: 3,
  leaveOfficerApprovalCapDays: 7,
  circularReference: 'Establishments Code Chapter XII (Portal Mode)',
};

function mapPortalRoleToLeaveRole(p: LeavePortalUser): StaffUser['role'] {
  if (p.isSuperAdmin || p.role === 'super_admin') return 'SUPER_ADMIN';
  if (
    p.isSystemAdmin ||
    p.role === 'system_admin' ||
    p.isExecutiveOversight ||
    p.role === 'divisional_secretary' ||
    p.role === 'assistant_ds'
  ) {
    return 'SYSTEM_ADMIN';
  }
  if (p.role === 'section_head' || p.role === 'administrative_officer') {
    return 'LEAVE_OFFICER';
  }
  return 'USER';
}

function buildPortalLeaveUser(p: LeavePortalUser): StaffUser {
  const year = new Date().getFullYear();
  return {
    id: p.uid,
    employeeCode: p.nic || p.uid.slice(0, 8).toUpperCase(),
    nic: p.nic || '',
    email: p.email || '',
    fullName: p.displayName || 'Officer',
    designation: p.designation || 'Officer',
    division: p.division || 'Divisional Secretariat - Matara',
    role: mapPortalRoleToLeaveRole(p),
    appointmentType: 'PERMANENT',
    active: true,
    avatarUrl: '',
    balance: {
      year,
      casualAllocated: 21,
      casualUsed: 0,
      vacationAllocated: 24,
      vacationCarriedForward: 0,
      vacationUsed: 0,
      medicalAllocated: 21,
      medicalUsed: 0,
      dutyUsed: 0,
      noPayUsed: 0,
    },
  };
}

interface WorkspaceBootstrapBundle {
  user: StaffUser;
  rules: CircularRules;
  holidays: HolidayEntry[];
  catalogs?: OrgCatalogs;
  translations?: TranslationDictionary;
  requests: LeaveRequest[];
  fieldDuties: FieldDutyEntry[];
  claims: General177Claim[];
  attendance: AttendanceRecord[];
  missedAcks?: MissedFingerprintAck[];
  staff: StaffDirectoryEntry[];
  users?: StaffUser[];
}

const LEAVE_WS_CACHE_PREFIX = 'mds_leave_ws_cache_v1::';

function getLeaveWsCacheKey(officeId?: string, ownerKey?: string | null): string {
  return `${LEAVE_WS_CACHE_PREFIX}${officeId || 'MATARA_KS'}::${ownerKey || 'ANON'}`;
}

function loadLeaveWorkspaceSnapshot(officeId?: string, ownerKey?: string | null): WorkspaceBootstrapBundle | null {
  if (typeof window === 'undefined' || !ownerKey) return null;
  try {
    const raw = window.sessionStorage.getItem(getLeaveWsCacheKey(officeId, ownerKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts?: number; data?: WorkspaceBootstrapBundle };
    if (!parsed?.data?.user || !parsed?.data?.rules) return null;
    // Expire cached snapshot after 30 minutes
    if (typeof parsed.ts === 'number' && Date.now() - parsed.ts > 30 * 60 * 1000) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function saveLeaveWorkspaceSnapshot(
  officeId: string | undefined,
  ownerKey: string | null,
  data: WorkspaceBootstrapBundle
): void {
  if (typeof window === 'undefined' || !ownerKey) return;
  try {
    const compactRequests = (data.requests || []).slice(0, 250).map((r) => ({
      ...r,
      medicalLetterDataUrl: undefined,
      dutyLetterDataUrl: undefined,
    }));
    const compactStaff = (data.staff || []).slice(0, 350).map((s) => ({
      ...s,
      avatarUrl: undefined,
    }));
    const compactUsers = (data.users || []).slice(0, 350).map((u) => ({
      ...u,
      avatarUrl: undefined,
    }));
    const compact: WorkspaceBootstrapBundle = {
      user: data.user,
      rules: data.rules,
      holidays: data.holidays || [],
      catalogs: data.catalogs,
      requests: compactRequests,
      fieldDuties: (data.fieldDuties || []).slice(0, 200),
      claims: (data.claims || []).slice(0, 200),
      attendance: (data.attendance || []).slice(0, 300),
      missedAcks: (data.missedAcks || []).slice(0, 150),
      staff: compactStaff,
      users: compactUsers,
    };
    window.sessionStorage.setItem(
      getLeaveWsCacheKey(officeId, ownerKey),
      JSON.stringify({ ts: Date.now(), data: compact })
    );
  } catch {
    // Ignore sessionStorage quota restrictions
  }
}

function clearLeaveWorkspaceSnapshot(officeId?: string, ownerKey?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (ownerKey) {
      window.sessionStorage.removeItem(getLeaveWsCacheKey(officeId, ownerKey));
    }
  } catch {
    // Ignore
  }
}

export function LeaveModuleWorkspace({
  externalScriptUrl,
  officeId = 'MATARA_KS',
  districtId = 'MATARA',
  officeName,
  embedded: _embedded = false,
  mainLang,
  mainTheme,
  prefillIdentifier = '',
  onOpenSettings: _onOpenSettings,
  getFirebaseIdToken,
  portalUser,
  portalStaffMembers = [],
  onSaveAppsScriptUrl,
  onAssignStaffBranch,
}: LeaveModuleWorkspaceProps) {
  const [lang, setLang] = useState<Lang>(mainLang);
  const [theme, setTheme] = useState<'light' | 'dark'>(mainTheme);
  const [isPortalLocalMode, setIsPortalLocalMode] = useState(false);
  const isPortalLocalModeRef = useRef(false);
  isPortalLocalModeRef.current = isPortalLocalMode;
  const [quickSheetUrl, setQuickSheetUrl] = useState('');
  const [quickSheetBusy, setQuickSheetBusy] = useState(false);
  const [quickSheetFeedback, setQuickSheetFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showQuickSheetForm, setShowQuickSheetForm] = useState(false);

  useEffect(() => {
    setLang(mainLang);
  }, [mainLang]);

  useEffect(() => {
    setTheme(mainTheme);
  }, [mainTheme]);

  useEffect(() => {
    setFirestoreLeaveContext(
      portalUser
        ? {
            officeId,
            districtId,
            officeName,
            portalUser,
            portalStaffMembers,
          }
        : null
    );
  }, [officeId, districtId, officeName, portalUser, portalStaffMembers]);

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    initialized: boolean;
    hasEnvPasscode: boolean;
    needsServerlessConnect: boolean;
    serverlessUrl: string | null;
    isEnvLocked: boolean;
    serverlessError: string;
  }>({
    checked: false,
    initialized: true,
    hasEnvPasscode: false,
    needsServerlessConnect: false,
    serverlessUrl: null,
    isEnvLocked: false,
    serverlessError: '',
  });

  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [rules, setRules] = useState<CircularRules | null>(null);
  const [holidays, setHolidays] = useState<HolidayEntry[]>(() => [...DEFAULT_HOLIDAYS]);
  const [holidayYearFilter, setHolidayYearFilter] = useState<string>('ALL');
  const [catalogs, setCatalogs] = useState<OrgCatalogs>({
    divisions: DEFAULT_DIVISIONS,
    designations: DEFAULT_DESIGNATIONS,
    gnDivisions: DEFAULT_GN_DIVISIONS,
  });
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [fieldDuties, setFieldDuties] = useState<FieldDutyEntry[]>([]);
  const [general177Claims, setGeneral177Claims] = useState<General177Claim[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [missedFingerprintAcks, setMissedFingerprintAcks] = useState<MissedFingerprintAck[]>([]);
  const [coveringOptions, setCoveringOptions] = useState<StaffDirectoryEntry[]>([]);
  const [allUsers, setAllUsers] = useState<StaffUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const [purgeMessage, setPurgeMessage] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [adviceRequest, setAdviceRequest] = useState<LeaveRequest | null>(null);
  const [showMyPodu190, setShowMyPodu190] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [backupRefreshTick, setBackupRefreshTick] = useState(0);
  const [backupToast, setBackupToast] = useState('');
  const [storageStatus, setStorageStatus] = useState<StorageQuotaStatus | null>(null);
  const [archiveYear, setArchiveYear] = useState<string>(() => String(new Date().getFullYear()));

  // Filters
  const [statusFilter, setStatusFilter] = useState<'ALL' | LeaveStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dashboardAuditRoleFilter, setDashboardAuditRoleFilter] = useState<
    'ALL' | 'USER' | 'LEAVE_OFFICER' | 'SYSTEM_ADMIN'
  >('ALL');

  // Approval action modal
  const [reviewModal, setReviewModal] = useState<{
    request: LeaveRequest;
    action: 'RECOMMEND' | 'APPROVE' | 'REJECT';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewLapsedYear, setReviewLapsedYear] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Reverse leave modal (pre-approval)
  const [reverseModal, setReverseModal] = useState<LeaveRequest | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  // Edit pending leave details & nominated officers modal (Applicant — only while Pending and before officers tick)
  const [editOfficersModal, setEditOfficersModal] = useState<LeaveRequest | null>(null);
  const [editLeaveType, setEditLeaveType] = useState<LeaveType>('CASUAL');
  const [editStartDate, setEditStartDate] = useState('');
  const [editReturnDate, setEditReturnDate] = useState('');
  const [editSession, setEditSession] = useState<HalfDaySession>('MORNING');
  const [editHalfDayEdge, setEditHalfDayEdge] = useState<HalfDayEdge>('NONE');
  const [editBalanceImpact, setEditBalanceImpact] = useState<'VACATION' | 'NO_PAY'>('VACATION');
  const [editReason, setEditReason] = useState('');
  const [editCovOfficerId, setEditCovOfficerId] = useState('');
  const [editRecOfficerId, setEditRecOfficerId] = useState('');
  const [editAppOfficerId, setEditAppOfficerId] = useState('');
  const [editDutyLetterName, setEditDutyLetterName] = useState('');
  const [editDutyLetterSize, setEditDutyLetterSize] = useState<number | undefined>(undefined);
  const [editDutyLetterDataUrl, setEditDutyLetterDataUrl] = useState('');
  const [editHasExistingDutyLetter, setEditHasExistingDutyLetter] = useState(false);
  const [editDutyLetterCleared, setEditDutyLetterCleared] = useState(false);
  const [editDutyLetterBusy, setEditDutyLetterBusy] = useState(false);
  const [editMedicalCertRef, setEditMedicalCertRef] = useState('');
  const [editMedLetterName, setEditMedLetterName] = useState('');
  const [editMedLetterSize, setEditMedLetterSize] = useState<number | undefined>(undefined);
  const [editMedLetterDataUrl, setEditMedLetterDataUrl] = useState('');
  const [editHasExistingMedLetter, setEditHasExistingMedLetter] = useState(false);
  const [editMedLetterCleared, setEditMedLetterCleared] = useState(false);
  const [editMedLetterBusy, setEditMedLetterBusy] = useState(false);
  const [editOfficersBusy, setEditOfficersBusy] = useState(false);
  const [editOfficersError, setEditOfficersError] = useState('');

  // Duty / Medical letter preview & download modal
  const [letterModal, setLetterModal] = useState<{
    request: LeaveRequest;
    kind: 'duty' | 'medical';
    loading: boolean;
    error: string;
    dataUrl: string;
    objectUrl: string | null;
    fileName: string;
    mimeType: string;
    size?: number;
    driveFileUrl?: string;
  } | null>(null);

  // Edit / Correct leave modal (Leave Officer — pending, recommended, or approved)
  const [correctModal, setCorrectModal] = useState<LeaveRequest | null>(null);
  const [corrLeaveType, setCorrLeaveType] = useState<LeaveType>('CASUAL');
  const [corrStartDate, setCorrStartDate] = useState('');
  const [corrReturnDate, setCorrReturnDate] = useState('');
  const [corrEndDate, setCorrEndDate] = useState('');
  const [corrHalfDayEdge, setCorrHalfDayEdge] = useState<HalfDayEdge>('NONE');
  const [corrWorkingDays, setCorrWorkingDays] = useState(1);
  const [corrBalanceImpact, setCorrBalanceImpact] = useState<'VACATION' | 'NO_PAY'>('VACATION');
  const [corrLapsedYear, setCorrLapsedYear] = useState('');
  const [corrMonths, setCorrMonths] = useState(0);
  const [corrDays, setCorrDays] = useState(1);
  const [corrMedicalCertRef, setCorrMedicalCertRef] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [corrNote, setCorrNote] = useState('');

  // Self-service profile form state
  const [profFullName, setProfFullName] = useState('');
  const [profStaffId, setProfStaffId] = useState('');
  const [profFingerprintId, setProfFingerprintId] = useState('');
  const [profUsername, setProfUsername] = useState('');
  const [profNic, setProfNic] = useState('');
  const [profEmail, setProfEmail] = useState('');
  const [profDesignation, setProfDesignation] = useState('');
  const [profDivision, setProfDivision] = useState<DivisionName>(DEFAULT_DIVISIONS[0]);
  const [profGnDivision, setProfGnDivision] = useState('');
  const [profWorkStation, setProfWorkStation] = useState<WorkStationType | ''>('');
  const [profAppointmentDate, setProfAppointmentDate] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [profAvatarUrl, setProfAvatarUrl] = useState('');
  const [profFeedback, setProfFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [profBusy, setProfBusy] = useState(false);
  const [fpAckBusyDate, setFpAckBusyDate] = useState<string | null>(null);

  // Password change state
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [sessionNotice, setSessionNotice] = useState('');
  const [ssoBusy, setSsoBusy] = useState(false);
  const ssoAttemptedRef = useRef(false);
  const ssoRunIdRef = useRef(0);
  const manualLogoutRef = useRef(false);

  const needsBackgroundRefreshRef = useRef(false);

  const checkBootstrapStatus = useCallback(async () => {
    const configuredUrl = getConfiguredAppsScriptUrl();
    if (portalUserRef.current && configuredUrl) {
      setAuthStatus({
        checked: true,
        initialized: true,
        hasEnvPasscode: false,
        needsServerlessConnect: false,
        serverlessUrl: configuredUrl,
        isEnvLocked: isAppsScriptLockedByEnv(),
        serverlessError: '',
      });
      return;
    }
    try {
      const status = await probeAuthStatus();
      setAuthStatus({
        checked: true,
        initialized: status.initialized,
        hasEnvPasscode: status.hasEnvPasscode,
        needsServerlessConnect: false,
        serverlessUrl: status.scriptUrl,
        isEnvLocked: status.isEnvLocked,
        serverlessError: '',
      });
    } catch (err) {
      const fallbackUrl = getConfiguredAppsScriptUrl();
      const errMsg =
        err instanceof ServerlessSetupRequiredError
          ? ''
          : err instanceof Error
            ? err.message
            : 'Unable to connect to Google Apps Script.';
      setAuthStatus({
        checked: true,
        initialized: true,
        hasEnvPasscode: false,
        needsServerlessConnect: !fallbackUrl || Boolean(errMsg),
        serverlessUrl: fallbackUrl,
        isEnvLocked: isAppsScriptLockedByEnv(),
        serverlessError: errMsg,
      });
    }
  }, []);

  const handleConnectServerless = async (url: string) => {
    const res = await connectServerlessAppsScript(url);
    setAuthStatus({
      checked: true,
      initialized: res.initialized,
      hasEnvPasscode: res.hasEnvPasscode,
      needsServerlessConnect: false,
      serverlessUrl: res.scriptUrl,
      isEnvLocked: isAppsScriptLockedByEnv(),
      serverlessError: '',
    });
  };

  const handleDisconnectServerless = () => {
    setAuthToken(null);
    setConfiguredAppsScriptUrl(null);
    setAuthStatus({
      checked: true,
      initialized: true,
      hasEnvPasscode: false,
      needsServerlessConnect: true,
      serverlessUrl: null,
      isEnvLocked: false,
      serverlessError: '',
    });
  };

  const prevContextKeyRef = useRef<string | null>(null);
  const portalUserRef = useRef(portalUser);
  portalUserRef.current = portalUser;
  const getFirebaseIdTokenRef = useRef(getFirebaseIdToken);
  getFirebaseIdTokenRef.current = getFirebaseIdToken;
  const langRef = useRef(lang);
  langRef.current = lang;

  const portalOwnerKey = portalUser
    ? `${portalUser.uid || ''}::${(portalUser.nic || '').trim().toUpperCase()}::${(portalUser.email || '').trim().toLowerCase()}`
    : null;

  useEffect(() => {
    setInjectedAppsScriptUrl(
      externalScriptUrl ? externalScriptUrl : null,
      externalScriptUrl !== undefined
    );
    const tokenMatches = ensureAuthTokenMatchesOwner(portalOwnerKey);
    const nextContextKey = `${officeId || 'MATARA_KS'}::${externalScriptUrl ?? 'DEFAULT'}::${portalOwnerKey || 'ANON'}`;
    const contextChanged = prevContextKeyRef.current !== null && prevContextKeyRef.current !== nextContextKey;
    if (!tokenMatches || contextChanged) {
      ssoAttemptedRef.current = false;
      ssoRunIdRef.current += 1;
      setSsoBusy(false);
      manualLogoutRef.current = false;
      needsBackgroundRefreshRef.current = false;
      if (!tokenMatches) setAuthToken(null);
      setCurrentUser(null);
      setRequests([]);
      setFieldDuties([]);
      setGeneral177Claims([]);
      setAttendanceRecords([]);
      setMissedFingerprintAcks([]);
      setAllUsers([]);
      setAuditLogs([]);
      setRules(null);
      setIsPortalLocalMode(false);
      setSessionNotice('');
    }
    prevContextKeyRef.current = nextContextKey;

    if (portalUserRef.current && portalOwnerKey && (getAuthToken() || getBackendMode() === 'firestore')) {
      const cached = loadLeaveWorkspaceSnapshot(officeId, portalOwnerKey);
      if (cached) {
        setCurrentUser(cached.user);
        setRules(cached.rules);
        setHolidays(mergeWithDefaultHolidays(cached.holidays));
        if (cached.catalogs) setCatalogs(cached.catalogs);
        setRequests(cached.requests || []);
        setFieldDuties(cached.fieldDuties || []);
        setGeneral177Claims(cached.claims || []);
        setAttendanceRecords(cached.attendance || []);
        setMissedFingerprintAcks(cached.missedAcks || []);
        setCoveringOptions(cached.staff || []);
        setAllUsers(cached.users || []);
        needsBackgroundRefreshRef.current = true;
      }
    }

    checkBootstrapStatus();
  }, [officeId, externalScriptUrl, portalOwnerKey, checkBootstrapStatus]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      if (portalUser) {
        ssoAttemptedRef.current = true;
        setIsPortalLocalMode(true);
        setGeneral177Claims(loadPortalClaims());
        setFieldDuties(loadPortalFieldDuties());
        setSessionNotice(
          lang === 'si'
            ? 'Google Sheet සැසිය කල් ඉකුත් වූ බැවින් ප්‍රධාන පද්ධති ගිණුමෙන් සෘජුවම ක්‍රියාත්මක වේ.'
            : lang === 'ta'
              ? 'Google Sheet அமர்வு காலாவதியானதால் பிரதான கணக்கின் மூலம் நேரடியாக இயங்குகிறது.'
              : 'Switched to direct portal session because the Google Sheet session expired.'
        );
        return;
      }
      setCurrentUser(null);
      setRequests([]);
      setFieldDuties([]);
      setGeneral177Claims([]);
      setAttendanceRecords([]);
      setMissedFingerprintAcks([]);
      setAllUsers([]);
      setAuditLogs([]);
      setSessionNotice(
        lang === 'si'
          ? 'ඔබගේ පිවිසුම් සැසිය කල් ඉකුත් වී ඇත (සේවාදායකය නැවත ආරම්භ වීම හෝ කාලය අවසන් වීම නිසා). කරුණාකර නැවත පිවිසෙන්න.'
          : lang === 'ta'
            ? 'உங்கள் உள்நுழைவு அமர்வு காலாவதியானது. தயவுசெய்து மீண்டும் உள்நுழையவும்.'
            : 'Your session expired or the server restarted. Please sign in again.'
      );
      checkBootstrapStatus();
    });
    return () => setUnauthorizedHandler(null);
  }, [lang, checkBootstrapStatus, portalUser]);

  useEffect(() => {
    const onBackupRecorded = () => setBackupRefreshTick((n) => n + 1);
    window.addEventListener('matara-backup-recorded', onBackupRecorded);
    window.addEventListener('matara-payment-backup-recorded', onBackupRecorded);
    window.addEventListener('matara-storage-alert-dismissed', onBackupRecorded);
    return () => {
      window.removeEventListener('matara-backup-recorded', onBackupRecorded);
      window.removeEventListener('matara-payment-backup-recorded', onBackupRecorded);
      window.removeEventListener('matara-storage-alert-dismissed', onBackupRecorded);
    };
  }, []);

  const monthlyBackupState = useMemo(() => {
    void backupRefreshTick;
    if (!currentUser || currentUser.role !== 'LEAVE_OFFICER') {
      return {
        showReminder: false,
        needsBackup: false,
        isStartOfMonthOrNeverBackedUp: false,
        monthKey: '',
        monthLabel: '',
        lastBackup: null as ReturnType<typeof getLastBackupInfo>,
      };
    }
    const now = new Date();
    const monthKey = getBackupMonthKey(now);
    const monthLabel = now.toLocaleDateString(
      lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US',
      { year: 'numeric', month: 'long' }
    );
    const dayOfMonth = now.getDate();
    const lastBackup = getLastBackupInfo(currentUser.id);
    const needsBackup = lastBackup?.month !== monthKey;
    const isStartOfMonthOrNeverBackedUp = dayOfMonth <= 10 || !lastBackup;
    const showReminder =
      needsBackup && isStartOfMonthOrNeverBackedUp && !isBackupDismissedToday(currentUser.id);
    return {
      showReminder,
      needsBackup,
      isStartOfMonthOrNeverBackedUp,
      monthKey,
      monthLabel,
      lastBackup,
    };
  }, [currentUser, lang, backupRefreshTick]);

  const monthlyPaymentBackupState = useMemo(() => {
    void backupRefreshTick;
    if (!currentUser || !isPaymentSubjectOfficer(currentUser)) {
      return {
        showReminder: false,
        needsBackup: false,
        isStartOfMonthOrNeverBackedUp: false,
        prevMonthKey: '',
        prevMonthLabel: '',
        lastBackup: null as ReturnType<typeof getLastPaymentBackupInfo>,
      };
    }
    const now = new Date();
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthKey = getPreviousMonthKey(now);
    const prevMonthLabel = `${prevDate.toLocaleDateString(
      lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US',
      { year: 'numeric', month: 'long' }
    )} (${prevMonthKey})`;
    const dayOfMonth = now.getDate();
    const lastBackup = getLastPaymentBackupInfo(currentUser.id);
    const needsBackup = lastBackup?.month !== prevMonthKey;
    const isStartOfMonthOrNeverBackedUp = dayOfMonth <= 10 || !lastBackup;
    const showReminder =
      needsBackup && isStartOfMonthOrNeverBackedUp && !isPaymentBackupDismissedToday(currentUser.id);
    return {
      showReminder,
      needsBackup,
      isStartOfMonthOrNeverBackedUp,
      prevMonthKey,
      prevMonthLabel,
      lastBackup,
    };
  }, [currentUser, lang, backupRefreshTick]);

  const applyWorkspaceBundle = useCallback(
    (bundle: WorkspaceBootstrapBundle, userProfile?: StaffUser) => {
      const activePortalUser = portalUserRef.current;
      if (activePortalUser) {
        const isPortalSuper =
          Boolean(activePortalUser.isSuperAdmin) || activePortalUser.role === 'super_admin';
        const portalNic = (activePortalUser.nic || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const bundleNic = (bundle.user?.nic || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const roleEscalatedToSuper = !isPortalSuper && bundle.user?.role === 'SUPER_ADMIN';
        const nicMismatch = Boolean(portalNic && bundleNic && portalNic !== bundleNic);
        if (roleEscalatedToSuper || nicMismatch) {
          setAuthToken(null);
          setCurrentUser(null);
          setRequests([]);
          setFieldDuties([]);
          setGeneral177Claims([]);
          setAttendanceRecords([]);
          setMissedFingerprintAcks([]);
          setAllUsers([]);
          setAuditLogs([]);
          ssoAttemptedRef.current = false;
          ssoRunIdRef.current += 1;
          throw new Error('Leave session belonged to another user and has been reset.');
        }
      }

      const activeUser = userProfile || bundle.user;
      const mergedHolidays = mergeWithDefaultHolidays(bundle.holidays || []);
      setCurrentUser(bundle.user);
      setRules(bundle.rules);
      setHolidays(mergedHolidays);
      if (bundle.catalogs) setCatalogs(bundle.catalogs);
      if (bundle.translations) mergeDynamicTranslations(bundle.translations);
      setRequests(bundle.requests || []);
      setFieldDuties(bundle.fieldDuties || []);
      setGeneral177Claims(bundle.claims || []);
      setAttendanceRecords(bundle.attendance || []);
      setMissedFingerprintAcks(bundle.missedAcks || []);
      setCoveringOptions(bundle.staff || []);

      const hasWorkflowDirectoryAccess =
        activeUser.role !== 'USER' ||
        Boolean(activeUser.isClaimOfficer) ||
        Boolean(activeUser.isAccountsBranchOfficer) ||
        Boolean(activeUser.isFinancialOfficer) ||
        Boolean(activeUser.isPayApproveOfficer) ||
        Boolean(activeUser.isAccountant);
      setAllUsers(hasWorkflowDirectoryAccess ? bundle.users || [] : []);

      needsBackgroundRefreshRef.current = false;
      saveLeaveWorkspaceSnapshot(officeId, portalOwnerKey, {
        ...bundle,
        holidays: mergedHolidays,
      });

      if (activeUser.role !== 'USER') {
        void Promise.all([
          apiRequest<{ auditLogs: AuditLogEntry[] }>('/api/audit')
            .then((auditRes) => setAuditLogs(auditRes.auditLogs || []))
            .catch(() => setAuditLogs([])),
          apiRequest<{ storageStatus: StorageQuotaStatus }>('/api/storage-status')
            .then((stRes) => {
              setStorageStatus(stRes?.storageStatus || null);
              if (stRes?.storageStatus?.availableYears?.length) {
                setArchiveYear((prev) =>
                  stRes.storageStatus.availableYears.includes(prev)
                    ? prev
                    : stRes.storageStatus.availableYears[0]
                );
              }
            })
            .catch(() => setStorageStatus(null)),
        ]);
      } else {
        setAuditLogs([]);
        setStorageStatus(null);
      }
    },
    [officeId, portalOwnerKey]
  );

  const loadWorkspaceData = useCallback(async (userProfile?: StaffUser, forceLive = false) => {
    if ((!forceLive && isPortalLocalModeRef.current) || !getAuthToken()) {
      setGeneral177Claims(loadPortalClaims());
      setFieldDuties(loadPortalFieldDuties());
      return;
    }
    const backendMode = getBackendMode();
    if (backendMode === 'serverless' || backendMode === 'firestore') {
      try {
        const bundle = await apiRequest<WorkspaceBootstrapBundle>('/api/bootstrap-workspace');
        applyWorkspaceBundle(bundle, userProfile);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('Unsupported route')) {
          throw err;
        }
        // Backward-compatible fallback if older Code.gs is still deployed
      }
    }

    const me = await apiRequest<{
      user: StaffUser;
      rules: CircularRules;
      holidays: HolidayEntry[];
      catalogs?: OrgCatalogs;
      translations?: TranslationDictionary;
    }>('/api/me');
    const activeUser = userProfile || me.user;
    setCurrentUser(me.user);
    setRules(me.rules);
    setHolidays(mergeWithDefaultHolidays(me.holidays));
    if (me.catalogs) {
      setCatalogs(me.catalogs);
    }
    if (me.translations) {
      mergeDynamicTranslations(me.translations);
    }

    const hasWorkflowDirectoryAccess =
      activeUser.role !== 'USER' ||
      Boolean(activeUser.isClaimOfficer) ||
      Boolean(activeUser.isAccountsBranchOfficer) ||
      Boolean(activeUser.isFinancialOfficer) ||
      Boolean(activeUser.isPayApproveOfficer) ||
      Boolean(activeUser.isAccountant);

    const [leavesRes, fdRes, g177Res, attRes, coverRes] = await Promise.all([
      apiRequest<{ requests: LeaveRequest[] }>('/api/leaves'),
      apiRequest<{ fieldDuties: FieldDutyEntry[] }>('/api/field-duties'),
      apiRequest<{ claims: General177Claim[] }>('/api/general-177').catch(() => ({
        claims: [] as General177Claim[],
      })),
      apiRequest<{ attendance: AttendanceRecord[]; missedAcks?: MissedFingerprintAck[] }>('/api/attendance').catch(() => ({
        attendance: [] as AttendanceRecord[],
        missedAcks: [] as MissedFingerprintAck[],
      })),
      apiRequest<{ staff: StaffDirectoryEntry[] }>('/api/staff/covering-options'),
    ]);
    setRequests(leavesRes.requests);
    setFieldDuties(fdRes.fieldDuties || []);
    setGeneral177Claims(g177Res.claims || []);
    setAttendanceRecords(attRes.attendance || []);
    setMissedFingerprintAcks(attRes.missedAcks || []);
    setCoveringOptions(coverRes.staff);

    if (hasWorkflowDirectoryAccess && activeUser.role !== 'USER') {
      const [usersRes, auditRes, stRes] = await Promise.all([
        apiRequest<{ users: StaffUser[] }>('/api/users').catch(() => ({ users: [] as StaffUser[] })),
        apiRequest<{ auditLogs: AuditLogEntry[] }>('/api/audit').catch(() => ({ auditLogs: [] as AuditLogEntry[] })),
        apiRequest<{ storageStatus: StorageQuotaStatus }>('/api/storage-status').catch(() => null),
      ]);
      setAllUsers(usersRes.users || []);
      setAuditLogs(auditRes.auditLogs || []);
      setStorageStatus(stRes?.storageStatus || null);
      if (stRes?.storageStatus?.availableYears?.length) {
        setArchiveYear((prev) =>
          stRes.storageStatus.availableYears.includes(prev) ? prev : stRes.storageStatus.availableYears[0]
        );
      }
    } else if (hasWorkflowDirectoryAccess) {
      const usersRes = await apiRequest<{ users: StaffUser[] }>('/api/users').catch(() => ({
        users: [] as StaffUser[],
      }));
      setAllUsers(usersRes.users || []);
      setAuditLogs([]);
      setStorageStatus(null);
    } else {
      setAllUsers([]);
      setAuditLogs([]);
      setStorageStatus(null);
    }
  }, [applyWorkspaceBundle]);

  useEffect(() => {
    if (!authStatus.checked || authStatus.needsServerlessConnect) return;
    if (currentUser && !needsBackgroundRefreshRef.current) return;
    if (!getAuthToken()) return;
    let cancelled = false;
    needsBackgroundRefreshRef.current = false;
    loadWorkspaceData().catch(() => {
      if (!cancelled) {
        setAuthToken(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authStatus.checked, authStatus.needsServerlessConnect, currentUser, loadWorkspaceData]);

  const activatePortalLeaveFallback = useCallback(
    (customNotice?: string) => {
      if (!portalUser) return;
      setAuthToken(null);
      const year = new Date().getFullYear();
      const mappedPortalUser = buildPortalLeaveUser(portalUser);
      const activeMembers = portalStaffMembers.filter(
        (m) => m && m.uid && m.status !== 'rejected' && m.status !== 'inactive'
      );
      const mappedUsers: StaffUser[] = activeMembers.map((m) => ({
        id: m.uid,
        employeeCode: m.nic || m.uid.slice(0, 8).toUpperCase(),
        nic: m.nic || '',
        email: m.email || '',
        fullName: m.displayName || 'Officer',
        designation: m.designation || 'Officer',
        division: m.staffDivision || 'Divisional Secretariat - Matara',
        role: mapPortalRoleToLeaveRole({
          uid: m.uid,
          email: m.email,
          nic: m.nic,
          displayName: m.displayName || 'Officer',
          designation: m.designation,
          division: m.staffDivision,
          role: m.role || 'staff',
        }),
        appointmentType: 'PERMANENT',
        active: true,
        avatarUrl: m.photoURL || '',
        balance: {
          year,
          casualAllocated: 21,
          casualUsed: 0,
          vacationAllocated: 24,
          vacationCarriedForward: 0,
          vacationUsed: 0,
          medicalAllocated: 21,
          medicalUsed: 0,
          dutyUsed: 0,
          noPayUsed: 0,
        },
      }));
      const mappedDirectory: StaffDirectoryEntry[] = mappedUsers.map((u) => ({
        id: u.id,
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        designation: u.designation,
        division: u.division,
        role: u.role,
        avatarUrl: u.avatarUrl,
        nic: u.nic,
      }));
      setIsPortalLocalMode(true);
      setCurrentUser(mappedPortalUser);
      setRules(DEFAULT_PORTAL_LEAVE_RULES);
      setHolidays([...DEFAULT_HOLIDAYS]);
      setGeneral177Claims(loadPortalClaims());
      setFieldDuties(loadPortalFieldDuties());
      setAllUsers(mappedUsers.length > 0 ? mappedUsers : [mappedPortalUser]);
      setCoveringOptions(
        mappedDirectory.length > 0
          ? mappedDirectory
          : [
              {
                id: mappedPortalUser.id,
                employeeCode: mappedPortalUser.employeeCode,
                fullName: mappedPortalUser.fullName,
                designation: mappedPortalUser.designation,
                division: mappedPortalUser.division,
                role: mappedPortalUser.role,
                avatarUrl: mappedPortalUser.avatarUrl,
                nic: mappedPortalUser.nic,
              },
            ]
      );
      setAuthStatus((prev) => ({ ...prev, initialized: true }));
      setActiveView('dashboard');
      setSessionNotice(
        customNotice ||
          (lang === 'si'
            ? 'ප්‍රධාන පද්ධති ගිණුමෙන් සෘජුවම නිවාඩු කළමනාකරණ පුවරුවට පිවිස ඇත. සජීවී Google Sheet දත්ත සඳහා Admin සැකසුම් යටතේ නව Leave Code.gs Deploy කරන්න.'
            : lang === 'ta'
              ? 'பிரதான கணக்கின் மூலம் நேரடியாக விடுமுறை முகப்புப் பக்கத்திற்குள் உள்நுழைந்துள்ளீர்கள். நேரடி Google Sheet ஒத்திசைவுக்கு புதிய Code.gs ஐ Deploy செய்யவும்.'
              : 'Opened Leave Management dashboard directly from your portal account. Deploy the latest Leave Code.gs in Admin settings for live Google Sheet sync.')
      );
    },
    [portalUser, portalStaffMembers, lang]
  );

  const handleAuthenticated = useCallback(async (user: StaffUser) => {
    manualLogoutRef.current = false;
    isPortalLocalModeRef.current = false;
    setIsPortalLocalMode(false);
    setSessionNotice('');
    setAuthStatus((prev) => ({ ...prev, initialized: true }));
    try {
      await loadWorkspaceData(user, true);
      setActiveView('dashboard');
    } catch (err) {
      setAuthToken(null);
      setCurrentUser(null);
      setRules(null);
      throw err;
    }
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (!authStatus.checked) return;
    if (currentUser || getAuthToken()) return;
    if (ssoAttemptedRef.current || manualLogoutRef.current) return;

    const activePortalUser = portalUserRef.current;
    const activeTokenGetter = getFirebaseIdTokenRef.current;

    // Bypass standalone login immediately if GAS is not yet connected (except Unified Cloud Firestore mode)
    const isFirestoreMode = getBackendMode() === 'firestore';
    if (!isFirestoreMode && (authStatus.needsServerlessConnect || !activeTokenGetter)) {
      if (activePortalUser) {
        ssoAttemptedRef.current = true;
        activatePortalLeaveFallback();
      }
      return;
    }

    ssoAttemptedRef.current = true;
    const runId = ++ssoRunIdRef.current;
    setSsoBusy(true);

    (async () => {
      try {
        const idToken = activeTokenGetter ? await activeTokenGetter() : null;
        if (runId !== ssoRunIdRef.current) return;
        const effectiveToken = idToken || (isFirestoreMode && activePortalUser ? 'unified-cloud' : null);
        if (effectiveToken) {
          const res = await ssoLoginWithFirebaseToken<StaffUser, WorkspaceBootstrapBundle>(
            effectiveToken,
            !isFirestoreMode
          );
          if (runId !== ssoRunIdRef.current) return;
          if (res && res.token && res.user) {
            const ownerKey = activePortalUser
              ? `${activePortalUser.uid || ''}::${(activePortalUser.nic || '').trim().toUpperCase()}::${(activePortalUser.email || '').trim().toLowerCase()}`
              : null;
            setAuthToken(res.token, ownerKey);
            if (res.bootstrap) {
              manualLogoutRef.current = false;
              isPortalLocalModeRef.current = false;
              setIsPortalLocalMode(false);
              setSessionNotice('');
              setAuthStatus((prev) => ({ ...prev, initialized: true }));
              applyWorkspaceBundle(res.bootstrap, res.user);
              setActiveView('dashboard');
            } else {
              await handleAuthenticated(res.user);
            }
            return;
          }
        }
        if (runId === ssoRunIdRef.current && activePortalUser) {
          activatePortalLeaveFallback();
        }
      } catch (err) {
        if (runId !== ssoRunIdRef.current) return;
        const msg = err instanceof Error ? err.message : '';
        const curLang = langRef.current;
        const configuredGasUrl = getConfiguredAppsScriptUrl();
        const notice = msg.includes('SSO_UNVERIFIED')
          ? curLang === 'si'
            ? 'Google Sheet සම්බන්ධ වී ඇත, නමුත් ස්වයංක්‍රීය SSO තහවුරු කිරීම අසාර්ථක විය. පරණ Code.gs හි නව අනුවාදය Deploy කරන්න (Google Sheet දත්ත වෙනස් නොවේ).'
            : curLang === 'ta'
              ? 'Google Sheet இணைக்கப்பட்டுள்ளது, ஆனால் தானியங்கி SSO தோல்வியடைந்தது. புதிய Code.gs ஐ Deploy செய்யவும்.'
              : 'Google Sheet is connected, but SSO verification failed. Re-deploy the latest Code.gs (sheet data stays intact).'
          : msg.includes('SSO_NOT_CONFIGURED')
            ? curLang === 'si'
              ? 'ස්වයංක්‍රීය පිවිසුම සඳහා Google Apps Script හි නව Code.gs Deploy කරන්න (දැනට ඇති Google Sheet දත්ත ආරක්ෂිතයි).'
              : curLang === 'ta'
                ? 'தானியங்கி உள்நுழைவுக்கு புதிய Code.gs ஐ புதுப்பித்து Deploy செய்யவும்.'
                : 'Re-deploy the latest Code.gs in Google Apps Script to load all live Google Sheet data automatically.'
            : configuredGasUrl && /script\.external_request|UrlFetchApp\.fetch/i.test(msg)
              ? curLang === 'si'
                ? 'Google Sheet SSO අවසරය (UrlFetchApp) තවම ලබා දී නැත: Apps Script → appsscript.json update කරන්න, "authorizeSsoExternalRequest" තෝරා Run → Review permissions → Allow ඔබන්න, ඉන්පසු Manage deployments → Edit → New version → Deploy කරන්න.'
                : 'Apps Script lacks UrlFetchApp permission (script.external_request). Update appsscript.json, run authorizeSsoExternalRequest -> Review permissions -> Allow, then Deploy -> Manage deployments -> Edit -> New version.'
            : configuredGasUrl && msg
              ? curLang === 'si'
                ? `Google Sheet දත්ත ලබාගැනීමේදී දෝෂයක් ඇතිවිය: ${msg}`
                : curLang === 'ta'
                  ? `Google Sheet தரவை ஏற்றுவதில் பிழை: ${msg}`
                  : `Could not load Google Sheet data: ${msg}`
              : undefined;
        if (activePortalUser) {
          activatePortalLeaveFallback(notice);
        } else if (notice) {
          setSessionNotice(notice);
        }
      } finally {
        if (runId === ssoRunIdRef.current) {
          setSsoBusy(false);
        }
      }
    })();
  }, [
    authStatus.checked,
    authStatus.needsServerlessConnect,
    currentUser,
    officeId,
    externalScriptUrl,
    activatePortalLeaveFallback,
    handleAuthenticated,
    applyWorkspaceBundle,
  ]);

  const handleLogout = () => {
    manualLogoutRef.current = true;
    clearLeaveWorkspaceSnapshot(officeId, portalOwnerKey);
    setIsPortalLocalMode(false);
    setAuthToken(null);
    setCurrentUser(null);
    setActiveView('dashboard');
    setRequests([]);
    setFieldDuties([]);
    setGeneral177Claims([]);
    setAttendanceRecords([]);
    setMissedFingerprintAcks([]);
    setAllUsers([]);
    setAuditLogs([]);
    setStorageStatus(null);
    checkBootstrapStatus();
  };

  useEffect(() => {
    if (currentUser) {
      setProfFullName(currentUser.fullName);
      setProfStaffId(currentUser.employeeCode);
      setProfFingerprintId(currentUser.fingerprintId || '');
      setProfUsername(currentUser.username || '');
      setProfNic(currentUser.nic || '');
      setProfEmail(currentUser.email);
      setProfDesignation(currentUser.designation);
      setProfDivision(currentUser.division);
      setProfGnDivision(currentUser.gnDivision || '');
      setProfWorkStation(currentUser.workStation || '');
      setProfAppointmentDate(currentUser.appointmentDate || '');
      setProfPhone(currentUser.phone || '');
      setProfAddress(currentUser.address || '');
      setProfAvatarUrl(currentUser.avatarUrl || '');
    }
  }, [currentUser]);

  const myRequests = useMemo(() => {
    if (!currentUser) return [];
    return requests.filter((r) => r.userId === currentUser.id);
  }, [requests, currentUser]);

  const coveringForRequests = useMemo(() => {
    if (!currentUser) return [];
    return requests.filter(
      (r) =>
        r.coveringOfficerId === currentUser.id &&
        (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED')
    );
  }, [requests, currentUser]);

  const prioritizedReviewers = useMemo(() => {
    const rank = (role: StaffDirectoryEntry['role']) =>
      role === 'LEAVE_OFFICER' ? 0 : role === 'SYSTEM_ADMIN' ? 1 : 2;
    return [...coveringOptions].sort((a, b) => rank(a.role) - rank(b.role));
  }, [coveringOptions]);

  const hasAssignedReviewTasks = useMemo(() => {
    if (!currentUser) return false;
    return requests.some(
      (r) =>
        (r.status === 'PENDING' || r.status === 'RECOMMENDED') &&
        (r.coveringOfficerId === currentUser.id ||
          r.recommendOfficerId === currentUser.id ||
          r.approveOfficerId === currentUser.id)
    );
  }, [requests, currentUser]);

  const isLeaveInOfficerScope = useCallback(
    (r: LeaveRequest) => {
      if (!currentUser) return false;
      if (currentUser.role !== 'LEAVE_OFFICER') return true;
      return (
        matchesAssignedDesignation(currentUser, r.designation) ||
        r.recommendOfficerId === currentUser.id ||
        r.approveOfficerId === currentUser.id
      );
    },
    [currentUser]
  );

  const pendingApprovalsCount = useMemo(() => {
    if (!currentUser) return 0;
    return requests.filter((r) => {
      const isActionable = r.status === 'PENDING' || r.status === 'RECOMMENDED';
      if (!isActionable) return false;

      const coverDone = !r.coveringOfficerId || r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt);
      if (r.coveringOfficerId === currentUser.id && !coverDone) {
        return true;
      }
      if (!coverDone) return false;
      if (r.userId === currentUser.id && currentUser.role !== 'SUPER_ADMIN') return false;

      const needsSuper = r.requiresSuperAdmin && r.leaveType !== 'LIEU';
      const recDone = !r.recommendOfficerId || r.status === 'RECOMMENDED' || Boolean(r.recommendedAt);
      const isDsAccount = isDivisionalSecretaryAccount(currentUser);

      if (currentUser.role === 'SUPER_ADMIN') {
        return recDone;
      }
      if (isDsAccount) {
        const waitingRecDs = r.status === 'PENDING' && r.recommendOfficerId === currentUser.id;
        const waitingAppDs =
          recDone &&
          (r.approveOfficerId === currentUser.id ||
            (needsSuper && !r.approveOfficerId) ||
            currentUser.role === 'SYSTEM_ADMIN');
        return waitingRecDs || waitingAppDs;
      }
      if (currentUser.role === 'LEAVE_OFFICER') {
        if (!isLeaveInOfficerScope(r) && r.recommendOfficerId !== currentUser.id && r.approveOfficerId !== currentUser.id) {
          return false;
        }
        const waitingRec =
          r.status === 'PENDING' &&
          (r.recommendOfficerId === currentUser.id || (!r.recommendOfficerId && needsSuper));
        const waitingApp =
          recDone &&
          !needsSuper &&
          (!r.approveOfficerId || r.approveOfficerId === currentUser.id);
        return waitingRec || waitingApp;
      }
      if (currentUser.role === 'SYSTEM_ADMIN') {
        return (r.status === 'PENDING' && !recDone) || (recDone && !needsSuper);
      }
      const waitingRecUser = r.status === 'PENDING' && r.recommendOfficerId === currentUser.id;
      const waitingAppUser = recDone && !needsSuper && r.approveOfficerId === currentUser.id;
      return waitingRecUser || waitingAppUser;
    }).length;
  }, [requests, currentUser, isLeaveInOfficerScope]);

  const myFpPolicy = useMemo(
    () => (currentUser ? resolveFingerprintPolicy(currentUser, rules) : null),
    [currentUser, rules]
  );

  const unackedMissedFingerprint = useMemo(() => {
    if (!currentUser) {
      return [] as {
        date: string;
        recordId?: string;
        title: string;
        reason: string;
      }[];
    }
    const summary = computeUserMissedFingerprintReminders({
      user: currentUser,
      attendanceRecords,
      fieldDuties,
      holidays,
      leaveRequests: requests,
      rules,
    });
    const myAckDates = new Set(
      missedFingerprintAcks.filter((m) => m.userId === currentUser.id).map((m) => m.date)
    );
    const byDate = new Map<
      string,
      {
        date: string;
        recordId?: string;
        title: string;
        reason: string;
      }
    >();
    for (const rec of summary.flagged) {
      if (rec.missedAckAt || myAckDates.has(rec.date)) continue;
      if (!byDate.has(rec.date)) {
        byDate.set(rec.date, {
          date: rec.date,
          recordId: rec.id,
          title: rec.missedFingerprintType || pickLang(lang, 'Missed Fingerprint', 'ඇඟිලි සලකුණ අමතක වීම'),
          reason:
            rec.missedFingerprintNote ||
            pickLang(
              lang,
              `Arrival: ${rec.officeArrivalTime || 'Missing'} · End: ${rec.serviceEndTime || 'Missing'}`,
              `පැමිණීම: ${rec.officeArrivalTime || 'නැත'} · අවසන්: ${rec.serviceEndTime || 'නැත'}`
            ),
        });
      }
    }
    for (const m of summary.missingDays) {
      if (myAckDates.has(m.date)) continue;
      if (!byDate.has(m.date)) {
        byDate.set(m.date, {
          date: m.date,
          title: pickLang(lang, 'No Fingerprint Punch Recorded', 'ඇඟිලි සලකුණු සටහන් වී නැත'),
          reason: pickLang(lang, m.reasonEn, m.reasonSi, m.reasonTa),
        });
      }
    }
    for (const fd of summary.fdWithoutArrival) {
      if (myAckDates.has(fd.dutyDate)) continue;
      if (!byDate.has(fd.dutyDate)) {
        byDate.set(fd.dutyDate, {
          date: fd.dutyDate,
          title: pickLang(lang, 'Field Duty Missing Morning Arrival', 'බැහැර රාජකාරි දිනයේ උදෑසන පැමිණීම නැත'),
          reason: pickLang(
            lang,
            `Field Duty (${fd.refNumber}) recorded without morning Office Arrival Time.`,
            `බැහැර රාජකාරිය (${fd.refNumber}) උදෑසන කාර්යාල පැමිණි වේලාව නොමැතිව සටහන් කර ඇත.`
          ),
        });
      }
    }
    return Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [currentUser, attendanceRecords, fieldDuties, holidays, requests, rules, missedFingerprintAcks, lang]);

  const pendingFieldApprovalsCount = useMemo(() => {
    if (!currentUser) return 0;
    const isAdminUser = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'SYSTEM_ADMIN';
    const fdPending = fieldDuties.filter(
      (fd) =>
        fd.status === 'PENDING' &&
        (fd.approveOfficerId === currentUser.id ||
          (currentUser.role === 'SUPER_ADMIN' && fd.userId !== currentUser.id))
    ).length;

    const claimPending = general177Claims.filter((c) => {
      if (c.status === 'SUBMITTED' && (currentUser.isClaimOfficer || isAdminUser)) return true;
      if (c.status === 'CHECKED' && (currentUser.isFinancialOfficer || isAdminUser)) return true;
      if (c.status === 'PAY_RECOMMENDED' && (currentUser.isPayApproveOfficer || isAdminUser)) return true;
      if (c.status === 'GEN177_APPROVED' && (currentUser.isAccountsBranchOfficer || isAdminUser)) return true;
      if (c.status === 'PAYMENT_PREPARED' && (currentUser.isAccountant || isAdminUser)) return true;
      if (c.status === 'RETURNED' && c.userId === currentUser.id) return true;
      if (c.status === 'PAY_APPROVED' && c.userId === currentUser.id && !c.paymentReadyAckAt) return true;
      return false;
    }).length;

    const otPending = attendanceRecords.filter(
      (a) =>
        a.overtimeHours > 0 &&
        a.overtimeStatus === 'PENDING' &&
        (a.overtimeApproveOfficerId === currentUser.id ||
          (currentUser.role === 'SUPER_ADMIN' && a.userId !== currentUser.id))
    ).length;

    const missedCount = unackedMissedFingerprint.length;

    return fdPending + claimPending + otPending + missedCount;
  }, [fieldDuties, general177Claims, attendanceRecords, unackedMissedFingerprint.length, currentUser]);

  const notifications = useMemo(() => {
    if (!currentUser) return [] as {
      id: string;
      kind: 'ACTING' | 'RECOMMEND' | 'APPROVE' | 'FIELD_DUTY' | 'DECISION' | 'BACKUP' | 'PAYMENT_READY';
      title: string;
      subtitle: string;
      targetView: ActiveView;
    }[];

    const list: {
      id: string;
      kind: 'ACTING' | 'RECOMMEND' | 'APPROVE' | 'FIELD_DUTY' | 'DECISION' | 'BACKUP' | 'PAYMENT_READY';
      title: string;
      subtitle: string;
      targetView: ActiveView;
    }[] = [];

    if (
      currentUser.role === 'LEAVE_OFFICER' &&
      monthlyBackupState.needsBackup &&
      monthlyBackupState.isStartOfMonthOrNeverBackedUp
    ) {
      list.push({
        id: `backup-${monthlyBackupState.monthKey}`,
        kind: 'BACKUP',
        title: t(lang, 'monthlyBackupNotifTitle').replace('{month}', monthlyBackupState.monthLabel),
        subtitle: t(lang, 'fullLeaveBackup'),
        targetView: 'dashboard',
      });
    }

    if (
      isPaymentSubjectOfficer(currentUser) &&
      monthlyPaymentBackupState.needsBackup &&
      monthlyPaymentBackupState.isStartOfMonthOrNeverBackedUp
    ) {
      list.push({
        id: `pay-backup-${monthlyPaymentBackupState.prevMonthKey}`,
        kind: 'BACKUP',
        title: t(lang, 'monthlyPaymentBackupNotifTitle').replace('{month}', monthlyPaymentBackupState.prevMonthLabel),
        subtitle: t(lang, 'fieldDutyNav'),
        targetView: 'field-duty',
      });
    }

    for (const r of requests) {
      const isActionableStatus = r.status === 'PENDING' || r.status === 'RECOMMENDED';
      if (!isActionableStatus) continue;

      const coverDone = !r.coveringOfficerId || r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt);

      // Step 1: Covering Officer must tick/accept first before Recommend or Approve officers are notified
      if (r.coveringOfficerId === currentUser.id && !coverDone) {
        list.push({
          id: `act-${r.id}`,
          kind: 'ACTING',
          title:
            lang === 'si'
              ? `වැඩබලන (Acting) ඉල්ලීමක්: ${r.employeeName}`
              : lang === 'ta'
                ? `பதிலி கடமை (Acting) கோரிக்கை: ${r.employeeName}`
                : `Acting Cover Request: ${r.employeeName}`,
          subtitle: `${r.employeeCode ? `${r.employeeCode} · ` : ''}${r.startDate} → ${r.endDate} (${getLeaveTypeLabel(r.leaveType, lang)})`,
          targetView: 'dashboard',
        });
      }

      if (!coverDone) continue;

      const notSelf = r.userId !== currentUser.id || currentUser.role === 'SUPER_ADMIN';
      if (!notSelf) continue;

      const needsSuper = r.requiresSuperAdmin && r.leaveType !== 'LIEU';
      const recDone = !r.recommendOfficerId || r.status === 'RECOMMENDED' || Boolean(r.recommendedAt);

      // Step 2: Recommending Officer (unlocked only after Covering Officer has ticked)
      if (r.status === 'PENDING' && r.recommendOfficerId === currentUser.id) {
        list.push({
          id: `rec-${r.id}`,
          kind: 'RECOMMEND',
          title:
            lang === 'si'
              ? `නිර්දේශ කිරීමට (Recommend): ${r.employeeName}`
              : lang === 'ta'
                ? `பரிந்துரைக்க (Recommend): ${r.employeeName}`
                : `Recommend Assigned: ${r.employeeName}`,
          subtitle: `${r.employeeCode ? `${r.employeeCode} · ` : ''}${r.refNumber} · ${r.workingDays}d ${getLeaveTypeLabel(r.leaveType, lang)}`,
          targetView: 'approvals',
        });
      } else if (
        r.status === 'PENDING' &&
        !r.recommendOfficerId &&
        needsSuper &&
        currentUser.role !== 'SUPER_ADMIN' &&
        currentUser.role !== 'USER' &&
        isLeaveInOfficerScope(r)
      ) {
        list.push({
          id: `rec-${r.id}`,
          kind: 'RECOMMEND',
          title:
            lang === 'si'
              ? `නිර්දේශ කිරීමට (Recommend): ${r.employeeName}`
              : lang === 'ta'
                ? `பரிந்துரை தேவை: ${r.employeeName}`
                : `Recommend Required: ${r.employeeName}`,
          subtitle: `${r.employeeCode ? `${r.employeeCode} · ` : ''}${r.refNumber} · ${r.workingDays}d ${getLeaveTypeLabel(r.leaveType, lang)}`,
          targetView: 'approvals',
        });
      } else if (recDone) {
        // Step 3: Approving Officer (unlocked only after Covering + Recommending steps have ticked)
        if (r.approveOfficerId === currentUser.id && (!needsSuper || currentUser.role === 'SUPER_ADMIN')) {
          list.push({
            id: `app-${r.id}`,
            kind: 'APPROVE',
            title:
              lang === 'si'
                ? `අනුමැතිය සඳහා (Approve): ${r.employeeName}`
                : lang === 'ta'
                  ? `அனுமதிக்க (Approve): ${r.employeeName}`
                  : `Approval Assigned: ${r.employeeName}`,
            subtitle: `${r.employeeCode ? `${r.employeeCode} · ` : ''}${r.refNumber} · ${r.workingDays}d ${getLeaveTypeLabel(r.leaveType, lang)}`,
            targetView: 'approvals',
          });
        } else if (currentUser.role !== 'USER' && isLeaveInOfficerScope(r)) {
          if (
            currentUser.role === 'SUPER_ADMIN' ||
            (currentUser.role === 'LEAVE_OFFICER' && !needsSuper && !r.approveOfficerId)
          ) {
            list.push({
              id: `app-${r.id}`,
              kind: 'APPROVE',
              title:
                lang === 'si'
                  ? `අනුමැතිය සඳහා (Approve): ${r.employeeName}`
                  : lang === 'ta'
                    ? `அனுமதி தேவை: ${r.employeeName}`
                    : `Approval Needed: ${r.employeeName}`,
              subtitle: `${r.employeeCode ? `${r.employeeCode} · ` : ''}${r.refNumber} · ${r.workingDays}d ${getLeaveTypeLabel(r.leaveType, lang)}`,
              targetView: 'approvals',
            });
          }
        }
      }
    }

    for (const fd of fieldDuties) {
      if (
        fd.status === 'PENDING' &&
        (fd.approveOfficerId === currentUser.id ||
          (currentUser.role === 'SUPER_ADMIN' && fd.userId !== currentUser.id))
      ) {
        list.push({
          id: `fd-${fd.id}`,
          kind: 'FIELD_DUTY',
          title:
            lang === 'si'
              ? `ක්ෂේත්‍ර රාජකාරි අනුමැතිය: ${fd.employeeName}`
              : lang === 'ta'
                ? `களக் கடமை அனுமதி: ${fd.employeeName}`
                : `Field Duty Approval: ${fd.employeeName}`,
          subtitle: `${fd.dutyDate} (${fd.fieldHours}h · ${fd.location})`,
          targetView: 'field-duty',
        });
      }
    }

    const isAdminUser = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'SYSTEM_ADMIN';
    for (const c of general177Claims) {
      const formLabel =
        c.formType === 'GEN_35A' || c.claimKind === 'OVERTIME' ? 'පොදු 35A' : 'පොදු 177';
      if (c.status === 'SUBMITTED' && (currentUser.isClaimOfficer || isAdminUser)) {
        list.push({
          id: `g177-chk-${c.id}`,
          kind: 'FIELD_DUTY',
          title: `1. ${formLabel} Check By: ${c.employeeName}`,
          subtitle: `${c.refNumber} · ${c.claimMonth} · Rs. ${c.totalClaimedAmount.toFixed(2)}`,
          targetView: 'field-duty',
        });
      } else if (c.status === 'CHECKED' && (currentUser.isFinancialOfficer || isAdminUser)) {
        list.push({
          id: `g177-rec-${c.id}`,
          kind: 'FIELD_DUTY',
          title: `2. ${formLabel} Pay Recommend: ${c.employeeName}`,
          subtitle: `${c.refNumber} · ${c.claimMonth} · Rs. ${c.totalClaimedAmount.toFixed(2)}`,
          targetView: 'field-duty',
        });
      } else if (c.status === 'PAY_RECOMMENDED' && (currentUser.isPayApproveOfficer || isAdminUser)) {
        list.push({
          id: `g177-papp-${c.id}`,
          kind: 'FIELD_DUTY',
          title: `3. ${formLabel} Pay Approve: ${c.employeeName}`,
          subtitle: `${c.refNumber} · ${c.claimMonth} · Rs. ${c.totalClaimedAmount.toFixed(2)}`,
          targetView: 'field-duty',
        });
      } else if (c.status === 'GEN177_APPROVED' && (currentUser.isAccountsBranchOfficer || isAdminUser)) {
        list.push({
          id: `g177-acc-${c.id}`,
          kind: 'FIELD_DUTY',
          title: `4. Accounts Branch Check By (${formLabel}): ${c.employeeName}`,
          subtitle: `${c.refNumber} · ${c.claimMonth} · Rs. ${c.totalClaimedAmount.toFixed(2)}`,
          targetView: 'field-duty',
        });
      } else if (c.status === 'PAYMENT_PREPARED' && (currentUser.isAccountant || isAdminUser)) {
        list.push({
          id: `g177-app-${c.id}`,
          kind: 'FIELD_DUTY',
          title: `5. Accountant Approve (${formLabel}): ${c.employeeName}`,
          subtitle: `${c.voucherNo || c.refNumber} · Rs. ${(c.netPayableAmount ?? c.totalClaimedAmount ?? 0).toFixed(2)}`,
          targetView: 'field-duty',
        });
      } else if (c.status === 'PAY_APPROVED' && c.userId === currentUser.id && !c.paymentReadyAckAt) {
        list.push({
          id: `g177-ready-${c.id}`,
          kind: 'PAYMENT_READY',
          title: `ගෙවීම සූදානම් / Payment Ready (${formLabel})`,
          subtitle: `${c.voucherNo || c.refNumber} · Rs. ${(c.netPayableAmount ?? c.passedAmount ?? c.totalClaimedAmount ?? 0).toFixed(2)}`,
          targetView: 'field-duty',
        });
      } else if (c.status === 'RETURNED' && c.userId === currentUser.id) {
        list.push({
          id: `g177-ret-${c.id}`,
          kind: 'FIELD_DUTY',
          title: `${formLabel} Returned: ${c.refNumber}`,
          subtitle: c.returnReason || c.claimMonth,
          targetView: 'field-duty',
        });
      }
    }

    for (const a of attendanceRecords) {
      if (
        a.overtimeHours > 0 &&
        a.overtimeStatus === 'PENDING' &&
        (a.overtimeApproveOfficerId === currentUser.id ||
          (currentUser.role === 'SUPER_ADMIN' && a.userId !== currentUser.id))
      ) {
        list.push({
          id: `ot-${a.id}`,
          kind: 'FIELD_DUTY',
          title: `Overtime Approval: ${a.employeeName}`,
          subtitle: `${a.date} · ${a.overtimeHours}h (${a.overtimePurpose || 'Overtime'})`,
          targetView: 'field-duty',
        });
      }
    }

    for (const m of unackedMissedFingerprint) {
      list.push({
        id: `fp-miss-${m.date}`,
        kind: 'FIELD_DUTY',
        title: `${t(lang, 'missedFingerprintAlert')} (${m.date})`,
        subtitle: m.reason,
        targetView: 'dashboard',
      });
    }

    for (const r of myRequests.filter((x) => x.status === 'APPROVED' || x.status === 'REJECTED').slice(0, 3)) {
      list.push({
        id: `dec-${r.id}`,
        kind: 'DECISION',
        title: `${r.refNumber} · ${r.status}`,
        subtitle: `${getLeaveTypeLabel(r.leaveType, lang)} (${r.startDate} → ${r.endDate})`,
        targetView: 'my-leaves',
      });
    }

    return list;
  }, [
    requests,
    fieldDuties,
    general177Claims,
    attendanceRecords,
    unackedMissedFingerprint,
    myRequests,
    currentUser,
    lang,
    isLeaveInOfficerScope,
    monthlyBackupState,
    monthlyPaymentBackupState,
  ]);

  const actionAlertCount = useMemo(
    () => notifications.filter((n) => n.kind !== 'DECISION').length,
    [notifications]
  );

  const filteredRequests = useMemo(() => {
    const source =
      activeView === 'my-leaves'
        ? myRequests
        : activeView === 'approvals' && currentUser?.role === 'USER'
          ? requests.filter(
              (r) =>
                r.coveringOfficerId === currentUser.id ||
                r.recommendOfficerId === currentUser.id ||
                r.approveOfficerId === currentUser.id
            )
          : activeView === 'approvals' && currentUser?.role === 'LEAVE_OFFICER'
            ? requests.filter((r) => isLeaveInOfficerScope(r) || r.coveringOfficerId === currentUser.id)
            : requests;
    const q = searchQuery.trim().toLowerCase();
    return source.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.refNumber.toLowerCase().includes(q) ||
        r.employeeName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.division.toLowerCase().includes(q) ||
        r.leaveType.toLowerCase().includes(q)
      );
    });
  }, [activeView, myRequests, requests, currentUser, statusFilter, searchQuery, isLeaveInOfficerScope]);

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseModal) return;
    setActionBusy(true);
    setActionError('');
    try {
      await apiRequest(`/api/leaves/${reverseModal.id}/action`, {
        method: 'POST',
        body: { action: 'REVERSE', note: reverseReason },
      });
      setReverseModal(null);
      setReverseReason('');
      await loadWorkspaceData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reverse leave request');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfFeedback({ type: 'err', text: 'Please choose a JPG, PNG, or WebP image.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const compressed = canvas.toDataURL('image/jpeg', 0.84);
        setProfAvatarUrl(compressed);
        setProfFeedback(null);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const openCorrectModal = (reqItem: LeaveRequest) => {
    setCorrectModal(reqItem);
    setCorrLeaveType(reqItem.leaveType);
    setCorrStartDate(reqItem.startDate);
    setCorrEndDate(reqItem.endDate);
    setCorrReturnDate(
      reqItem.returnToServiceDate ||
        getDefaultReturnToServiceDate(reqItem.endDate, reqItem.leaveType, reqItem.halfDayEdge)
    );
    setCorrHalfDayEdge(supportsHalfDayEdge(reqItem.leaveType) ? reqItem.halfDayEdge || 'NONE' : 'NONE');
    setCorrWorkingDays(reqItem.workingDays);
    setCorrBalanceImpact(reqItem.balanceImpact || 'VACATION');
    setCorrLapsedYear(reqItem.lapsedSourceYear || '');
    if (reqItem.durationMonths !== undefined || reqItem.durationDays !== undefined) {
      setCorrMonths(Number(reqItem.durationMonths || 0));
      setCorrDays(Number(reqItem.durationDays || 0));
    } else {
      const md = splitMonthsAndDays(reqItem.workingDays);
      setCorrMonths(md.months);
      setCorrDays(md.days);
    }
    setCorrMedicalCertRef(reqItem.medicalCertRef || '');
    setCorrReason(reqItem.reason);
    setCorrNote('');
    setActionError('');
  };

  const usesMonthsAndDaysCorr = (lt: LeaveType, impact: 'VACATION' | 'NO_PAY') =>
    lt === 'HALF_PAY' ||
    lt === 'NO_PAY' ||
    ((lt === 'FOREIGN' || lt === 'LOCAL') && impact === 'NO_PAY');

  const handleConfirmCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctModal) return;
    setActionBusy(true);
    setActionError('');
    const useMD = usesMonthsAndDaysCorr(corrLeaveType, corrBalanceImpact);
    try {
      await apiRequest(`/api/leaves/${correctModal.id}/correct`, {
        method: 'POST',
        body: {
          leaveType: corrLeaveType,
          startDate: corrStartDate,
          endDate: corrEndDate,
          returnToServiceDate:
            corrLeaveType === 'HALF_DAY' || corrLeaveType === 'SHORT_LEAVE'
              ? corrStartDate
              : corrReturnDate,
          halfDayEdge: supportsHalfDayEdge(corrLeaveType) ? corrHalfDayEdge : 'NONE',
          workingDays: Number(corrWorkingDays),
          balanceImpact:
            corrLeaveType === 'FOREIGN' || corrLeaveType === 'LOCAL' ? corrBalanceImpact : undefined,
          lapsedSourceYear:
            corrLeaveType === 'LAPSED' ? corrLapsedYear || undefined : undefined,
          durationMonths: useMD ? Number(corrMonths) : undefined,
          durationDays: useMD ? Number(corrDays) : undefined,
          medicalCertRef: corrLeaveType === 'MEDICAL' ? corrMedicalCertRef.trim() || undefined : undefined,
          reason: corrReason,
          correctionNote: corrNote,
        },
      });
      setCorrectModal(null);
      setCorrNote('');
      await loadWorkspaceData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save leave changes');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfFeedback(null);
    if (currentUser?.role === 'SUPER_ADMIN' && profUsername.trim().length < 3) {
      setProfFeedback({
        type: 'err',
        text: 'Super Admin login username must be at least 3 characters.',
      });
      return;
    }
    setProfBusy(true);
    try {
      const payload =
        currentUser?.role === 'SUPER_ADMIN'
          ? {
              fullName: profFullName,
              username: profUsername.trim(),
              email: profEmail,
              designation: profDesignation,
              division: profDivision,
              gnDivision: profGnDivision.trim(),
              workStation: profWorkStation || undefined,
              appointmentDate: profAppointmentDate.trim(),
              phone: profPhone,
              address: profAddress,
              avatarUrl: profAvatarUrl,
            }
          : {
              fullName: profFullName,
              employeeCode: profStaffId,
              fingerprintId: profFingerprintId.trim(),
              username: profUsername,
              nic: profNic,
              email: profEmail,
              designation: profDesignation,
              division: profDivision,
              gnDivision: profGnDivision.trim(),
              workStation: profWorkStation || undefined,
              appointmentDate: profAppointmentDate.trim(),
              phone: profPhone,
              address: profAddress,
              avatarUrl: profAvatarUrl,
            };

      const res = await apiRequest<{ user: StaffUser; catalogs?: OrgCatalogs }>('/api/me/profile', {
        method: 'PATCH',
        body: payload,
      });
      setCurrentUser(res.user);
      if (res.catalogs) setCatalogs(res.catalogs);
      setProfFeedback({
        type: 'ok',
        text:
          lang === 'si'
            ? 'ඔබගේ පැතිකඩ සහ ඡායාරූපය සාර්ථකව යාවත්කාලීන කරන ලදී.'
            : lang === 'ta'
              ? 'உங்கள் சுயவிவரம், புகைப்படம் மற்றும் விவரங்கள் வெற்றிகரமாகப் புதுப்பிக்கப்பட்டன.'
              : currentUser?.role === 'SUPER_ADMIN'
                ? 'Your profile, photo, and username were updated successfully.'
                : 'Your profile, photo, and Staff ID were updated successfully.',
      });
      await loadWorkspaceData(res.user);
    } catch (err) {
      setProfFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Profile update failed' });
    } finally {
      setProfBusy(false);
    }
  };

  const openReviewModalFor = (reqItem: LeaveRequest, action: 'RECOMMEND' | 'APPROVE' | 'REJECT') => {
    setReviewNote('');
    setActionError('');
    if (action === 'APPROVE' && reqItem.leaveType === 'LAPSED' && rules) {
      const applicant = allUsers.find((u) => u.id === reqItem.userId);
      const pastYears = getPastYearsList();
      const preferred =
        reqItem.lapsedSourceYear ||
        pastYears
          .map((y) => {
            const pb =
              applicant?.pastBalances?.[String(y)] ||
              getDefaultPastYearBalance(y, applicant?.appointmentType || 'PERMANENT', rules);
            return { y: String(y), rem: Math.max(0, pb.vacationAllocated - pb.vacationUsed) };
          })
          .find((item) => item.rem >= reqItem.workingDays)?.y ||
        String(pastYears[0]);
      setReviewLapsedYear(preferred);
    } else {
      setReviewLapsedYear('');
    }
    setReviewModal({ request: reqItem, action });
  };

  const editIsSingleDaySlot = editLeaveType === 'HALF_DAY' || editLeaveType === 'SHORT_LEAVE';
  const editSupportsHalfDayEdge = supportsHalfDayEdge(editLeaveType);
  const editEffectiveHalfDayEdge: HalfDayEdge = editSupportsHalfDayEdge ? editHalfDayEdge : 'NONE';
  const editEffectiveEnd = editIsSingleDaySlot
    ? editStartDate
    : getLastLeaveDateBeforeReturn(editStartDate, editReturnDate, editLeaveType, editEffectiveHalfDayEdge);
  const editEffectiveReturnDate = editIsSingleDaySlot ? editStartDate : editReturnDate;

  const editPendingValidation = useMemo(() => {
    if (!editOfficersModal || !currentUser || !rules) return null;
    const todayStr = new Date().toISOString().slice(0, 10);
    const pseudoUsers: StaffUser[] = coveringOptions.map((c) => ({
      id: c.id,
      employeeCode: c.employeeCode,
      nic: c.nic,
      email: '',
      fullName: c.fullName,
      designation: c.designation,
      division: c.division as StaffUser['division'],
      role: c.role,
      avatarUrl: c.avatarUrl,
      appointmentType: 'PERMANENT',
      appointmentDate: todayStr,
      active: true,
      mustChangePassword: false,
      balance: currentUser.balance,
      createdAt: todayStr,
    }));
    return validateLeaveAgainstCode({
      user: currentUser,
      leaveType: editLeaveType,
      startDate: editStartDate,
      endDate: editEffectiveEnd,
      halfDayEdge: editEffectiveHalfDayEdge,
      balanceImpact: editLeaveType === 'FOREIGN' || editLeaveType === 'LOCAL' ? editBalanceImpact : undefined,
      medicalCertRef: editLeaveType === 'MEDICAL' ? editMedicalCertRef.trim() || undefined : undefined,
      hasMedicalLetter:
        editLeaveType === 'MEDICAL' &&
        (Boolean(editMedLetterDataUrl) || (editHasExistingMedLetter && !editMedLetterCleared)),
      coveringOfficerId: editCovOfficerId || undefined,
      existingRequests: requests.filter((r) => r.id !== editOfficersModal.id),
      allUsers: [currentUser, ...pseudoUsers],
      holidays,
      rules,
    });
  }, [
    editOfficersModal,
    currentUser,
    rules,
    coveringOptions,
    editLeaveType,
    editStartDate,
    editEffectiveEnd,
    editEffectiveHalfDayEdge,
    editBalanceImpact,
    editMedicalCertRef,
    editMedLetterDataUrl,
    editHasExistingMedLetter,
    editMedLetterCleared,
    editCovOfficerId,
    requests,
    holidays,
  ]);

  const openEditOfficersModal = (reqItem: LeaveRequest) => {
    const isSingle = reqItem.leaveType === 'HALF_DAY' || reqItem.leaveType === 'SHORT_LEAVE';
    const retDate = isSingle
      ? reqItem.startDate
      : reqItem.returnToServiceDate ||
        getDefaultReturnToServiceDate(reqItem.endDate, reqItem.leaveType, reqItem.halfDayEdge);
    setEditLeaveType(reqItem.leaveType);
    setEditStartDate(reqItem.startDate);
    setEditReturnDate(retDate);
    setEditSession(
      reqItem.leaveType === 'HALF_DAY'
        ? reqItem.halfDaySession || 'MORNING'
        : reqItem.leaveType === 'SHORT_LEAVE'
          ? (reqItem.shortLeaveSlot === 'AFTERNOON' ? 'AFTERNOON' : 'MORNING')
          : 'MORNING'
    );
    setEditHalfDayEdge(supportsHalfDayEdge(reqItem.leaveType) ? reqItem.halfDayEdge || 'NONE' : 'NONE');
    setEditBalanceImpact(reqItem.balanceImpact || 'VACATION');
    setEditReason(reqItem.reason || '');
    setEditCovOfficerId(reqItem.coveringOfficerId || '');
    setEditRecOfficerId(reqItem.recommendOfficerId || '');
    setEditAppOfficerId(reqItem.approveOfficerId === 'DS_SANCTION' ? '' : (reqItem.approveOfficerId || ''));
    setEditDutyLetterName(reqItem.dutyLetterName || '');
    setEditDutyLetterSize(reqItem.dutyLetterSize);
    setEditDutyLetterDataUrl('');
    setEditHasExistingDutyLetter(Boolean(reqItem.hasDutyLetter || reqItem.dutyLetterDataUrl));
    setEditDutyLetterCleared(false);
    setEditDutyLetterBusy(false);
    setEditMedicalCertRef(reqItem.medicalCertRef || '');
    setEditMedLetterName(reqItem.medicalLetterName || '');
    setEditMedLetterSize(reqItem.medicalLetterSize);
    setEditMedLetterDataUrl('');
    setEditHasExistingMedLetter(Boolean(reqItem.hasMedicalLetter || reqItem.medicalLetterDataUrl));
    setEditMedLetterCleared(false);
    setEditMedLetterBusy(false);
    setEditOfficersError('');
    setEditOfficersModal(reqItem);
  };

  const handleEditDutyLetterChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditOfficersError('');
    setEditDutyLetterBusy(true);
    try {
      const prepared = await prepareDutyLetterFile(file);
      setEditDutyLetterName(prepared.name);
      setEditDutyLetterSize(prepared.size);
      setEditDutyLetterDataUrl(prepared.dataUrl);
      setEditDutyLetterCleared(false);
    } catch (err) {
      setEditOfficersError(err instanceof Error ? err.message : 'Unable to process attachment.');
    } finally {
      setEditDutyLetterBusy(false);
    }
  };

  const handleEditMedLetterChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditOfficersError('');
    setEditMedLetterBusy(true);
    try {
      const prepared = await prepareDutyLetterFile(file);
      setEditMedLetterName(prepared.name);
      setEditMedLetterSize(prepared.size);
      setEditMedLetterDataUrl(prepared.dataUrl);
      setEditMedLetterCleared(false);
    } catch (err) {
      setEditOfficersError(err instanceof Error ? err.message : 'Unable to process Doctor Letter attachment.');
    } finally {
      setEditMedLetterBusy(false);
    }
  };

  const closeLetterModal = () => {
    setLetterModal((prev) => {
      if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return null;
    });
  };

  const openLetterModal = async (reqItem: LeaveRequest, kind: 'duty' | 'medical') => {
    const inlineDataUrl = kind === 'medical' ? reqItem.medicalLetterDataUrl : reqItem.dutyLetterDataUrl;
    const inlineName =
      kind === 'medical'
        ? reqItem.medicalLetterName || 'doctor-letter'
        : reqItem.dutyLetterName || 'duty-letter';
    const inlineMime =
      kind === 'medical'
        ? reqItem.medicalLetterMime || 'application/pdf'
        : reqItem.dutyLetterMime || 'application/pdf';
    const inlineSize = kind === 'medical' ? reqItem.medicalLetterSize : reqItem.dutyLetterSize;

    setLetterModal((prev) => {
      if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return {
        request: reqItem,
        kind,
        loading: !inlineDataUrl,
        error: '',
        dataUrl: inlineDataUrl || '',
        objectUrl: inlineDataUrl ? dataUrlToObjectUrl(inlineDataUrl) : null,
        fileName: inlineName,
        mimeType: inlineMime,
        size: inlineSize,
      };
    });
    if (inlineDataUrl) return;
    try {
      const endpoint =
        kind === 'medical' ? `/api/leaves/${reqItem.id}/medical-letter` : `/api/leaves/${reqItem.id}/duty-letter`;
      const res = await apiRequest<{
        requestId?: string;
        fileName?: string;
        mimeType?: string;
        size?: number;
        dataUrl?: string;
        driveFileUrl?: string;
        dutyLetterName?: string;
        dutyLetterMime?: string;
        dutyLetterSize?: number;
        dutyLetterDataUrl?: string;
        medicalLetterName?: string;
        medicalLetterMime?: string;
        medicalLetterSize?: number;
        medicalLetterDataUrl?: string;
      }>(endpoint);
      const resolvedDataUrl =
        res.dataUrl || (kind === 'medical' ? res.medicalLetterDataUrl : res.dutyLetterDataUrl) || '';
      const resolvedName =
        res.fileName || (kind === 'medical' ? res.medicalLetterName : res.dutyLetterName) || inlineName;
      const resolvedMime =
        res.mimeType || (kind === 'medical' ? res.medicalLetterMime : res.dutyLetterMime) || inlineMime;
      const resolvedSize =
        res.size ?? (kind === 'medical' ? res.medicalLetterSize : res.dutyLetterSize) ?? inlineSize;
      const objUrl = resolvedDataUrl ? dataUrlToObjectUrl(resolvedDataUrl) : null;
      setLetterModal((prev) => {
        if (!prev || prev.request.id !== reqItem.id || prev.kind !== kind) {
          if (objUrl) URL.revokeObjectURL(objUrl);
          return prev;
        }
        if (prev.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return {
          ...prev,
          loading: false,
          error: resolvedDataUrl ? '' : 'Attachment file content unavailable.',
          dataUrl: resolvedDataUrl,
          objectUrl: objUrl,
          fileName: resolvedName,
          mimeType: resolvedMime,
          size: resolvedSize,
          driveFileUrl: res.driveFileUrl,
        };
      });
    } catch (err) {
      setLetterModal((prev) => {
        if (!prev || prev.request.id !== reqItem.id || prev.kind !== kind) return prev;
        return {
          ...prev,
          loading: false,
          error:
            err instanceof Error
              ? err.message
              : kind === 'medical'
                ? 'Failed to load Doctor Letter.'
                : 'Failed to load Duty Leave letter.',
        };
      });
    }
  };

  const handleSaveEditedOfficers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editOfficersModal) return;
    if (editPendingValidation && !editPendingValidation.valid) {
      setEditOfficersError(editPendingValidation.errors.join(' '));
      return;
    }
    if (!editAppOfficerId) {
      setEditOfficersError(
        pickLang(
          lang,
          'Please select an Approving Officer (minimum required) before saving.',
          'අවම වශයෙන් අනුමත කරන නිලධාරියෙකු (Approving Officer) තෝරාගැනීම අනිවාර්ය වේ.',
          'குறைந்தபட்சம் அங்கீகரிக்கும் அதிகாரியைத் தேர்ந்தெடுக்க வேண்டும்.'
        )
      );
      return;
    }
    setEditOfficersBusy(true);
    setEditOfficersError('');
    try {
      const bodyPayload: Record<string, unknown> = {
        leaveType: editLeaveType,
        startDate: editStartDate,
        endDate: editEffectiveEnd,
        returnToServiceDate: editEffectiveReturnDate,
        balanceImpact: editLeaveType === 'FOREIGN' || editLeaveType === 'LOCAL' ? editBalanceImpact : undefined,
        halfDaySession: editLeaveType === 'HALF_DAY' ? editSession : undefined,
        halfDayEdge: editSupportsHalfDayEdge ? editHalfDayEdge : 'NONE',
        shortLeaveSlot: editLeaveType === 'SHORT_LEAVE' ? editSession : undefined,
        medicalCertRef: editLeaveType === 'MEDICAL' ? editMedicalCertRef.trim() || '' : undefined,
        reason: editReason.trim(),
        coveringOfficerId: editCovOfficerId || '',
        recommendOfficerId: editRecOfficerId || '',
        approveOfficerId: editAppOfficerId || '',
      };
      if (editLeaveType !== 'DUTY' || editDutyLetterCleared) {
        bodyPayload.dutyLetterDataUrl = '';
      } else if (editDutyLetterDataUrl) {
        bodyPayload.dutyLetterDataUrl = editDutyLetterDataUrl;
        bodyPayload.dutyLetterName = editDutyLetterName;
        bodyPayload.dutyLetterSize = editDutyLetterSize;
      }
      if (editLeaveType !== 'MEDICAL' || editMedLetterCleared) {
        bodyPayload.medicalLetterDataUrl = '';
      } else if (editMedLetterDataUrl) {
        bodyPayload.medicalLetterDataUrl = editMedLetterDataUrl;
        bodyPayload.medicalLetterName = editMedLetterName;
        bodyPayload.medicalLetterSize = editMedLetterSize;
      }
      const res = await apiRequest<{ request: LeaveRequest; translations?: TranslationDictionary }>(
        `/api/leaves/${editOfficersModal.id}/officers`,
        {
          method: 'PATCH',
          body: bodyPayload,
        }
      );
      if (res.translations) mergeDynamicTranslations(res.translations);
      if (currentUser && editOfficersModal.userId === currentUser.id) {
        saveOfficersForUser(currentUser.id, {
          coveringOfficerId: editCovOfficerId,
          recommendOfficerId: editRecOfficerId,
          approveOfficerId: editAppOfficerId,
        });
      }
      setEditOfficersModal(null);
      await loadWorkspaceData();
    } catch (err) {
      setEditOfficersError(err instanceof Error ? err.message : 'Unable to update leave request');
    } finally {
      setEditOfficersBusy(false);
    }
  };

  const handleAcceptCoverDuty = async (reqItem: LeaveRequest) => {
    setActionBusy(true);
    setActionError('');
    try {
      await apiRequest(`/api/leaves/${reqItem.id}/action`, {
        method: 'POST',
        body: { action: 'ACCEPT_COVER' },
      });
      await loadWorkspaceData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to accept covering duty');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    setActionBusy(true);
    setActionError('');
    try {
      await apiRequest(`/api/leaves/${reviewModal.request.id}/action`, {
        method: 'POST',
        body: {
          action: reviewModal.action,
          note: reviewNote,
          lapsedSourceYear:
            reviewModal.action === 'APPROVE' && reviewModal.request.leaveType === 'LAPSED'
              ? reviewLapsedYear || undefined
              : undefined,
        },
      });
      setReviewModal(null);
      setReviewNote('');
      setReviewLapsedYear('');
      await loadWorkspaceData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (newPassword.length < 8) {
      setPwFeedback({ type: 'err', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwFeedback({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    try {
      const res = await apiRequest<{ token: string; user: StaffUser }>('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword: curPassword, newPassword },
      });
      setAuthToken(res.token);
      setCurrentUser(res.user);
      setCurPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwFeedback({ type: 'ok', text: 'Password updated and session refreshed securely.' });
    } catch (err) {
      setPwFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to change password' });
    }
  };

  const exportCsv = (rows: LeaveRequest[]) => {
    const headers = [
      'RefNumber',
      'EmployeeCode',
      'OfficerName',
      'Division',
      'LeaveType',
      'StartDate',
      'EndDate',
      'WorkingDays',
      'Status',
      'CoveringOfficer',
      'ReviewedBy',
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.refNumber,
          r.employeeCode,
          r.employeeName,
          r.division,
          r.leaveType,
          r.startDate,
          r.endDate,
          r.workingDays,
          r.status,
          r.coveringOfficerName || '',
          r.reviewedBy || '',
        ]
          .map(escapeCell)
          .join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `matara_ds_leave_register_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authStatus.checked || ssoBusy) {
    return (
      <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 glass-canvas flex items-center justify-center text-sm text-slate-700 dark:text-slate-200">
        {ssoBusy
          ? pickLang(
              lang,
              'Signing into Leave Management Portal automatically...',
              'නිවාඩු කළමනාකරණ පද්ධතියට ස්වයංක්‍රීයව පිවිසෙමින් පවතී...',
              'விடுமுறை முகாமைத்துவ அமைப்பில் தானாக உள்நுழைகிறது...'
            )
          : 'Loading Matara Divisional Secretariat Leave Portal...'}
      </div>
    );
  }

  if (!currentUser || !rules) {
    if (portalUser && !manualLogoutRef.current) {
      return (
        <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 glass-canvas flex items-center justify-center text-sm text-slate-700 dark:text-slate-200">
          {pickLang(
            lang,
            'Opening Leave Management Dashboard...',
            'නිවාඩු කළමනාකරණ පුවරුව විවෘත වෙමින් පවතී...',
            'விடுமுறை முகாமைத்துவ முகப்பு திறக்கப்படுகிறது...'
          )}
        </div>
      );
    }
    return (
      <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 glass-canvas flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {pickLang(
            lang,
            'Please sign in through the main e-Gov Portal to access Leave Management.',
            'නිවාඩු කළමනාකරණ පද්ධතියට පිවිසීමට කරුණාකර ප්‍රධාන e-Gov පද්ධතිය හරහා පිවිසෙන්න.',
            'விடுமுறை முகாமைத்துவ அமைப்பை அணுக பிரதான e-Gov தளத்தின் மூலம் உள்நுழையவும்.'
          )}
        </p>
        {sessionNotice && (
          <p className="max-w-md text-xs text-amber-800 dark:text-amber-300">{sessionNotice}</p>
        )}
        {portalUser && (
          <button
            type="button"
            onClick={() => {
              manualLogoutRef.current = false;
              ssoAttemptedRef.current = false;
              activatePortalLeaveFallback();
            }}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {pickLang(
              lang,
              'Open with Portal Account',
              'ප්‍රධාන ගිණුමෙන් නැවත විවෘත කරන්න',
              'பிரதான கணக்கின் மூலம் மீண்டும் திறக்கவும்'
            )}
          </button>
        )}
      </div>
    );
  }

  const bal = currentUser.balance;
  const casualRem = Math.max(0, bal.casualAllocated - bal.casualUsed);
  const vacTotal = bal.vacationAllocated + bal.vacationCarriedForward;
  const vacRem = Math.max(0, vacTotal - bal.vacationUsed);
  const currentMonth = new Date().toISOString().slice(0, 10);
  const shortUsedMonth = countShortLeavesInMonth(requests, currentUser.id, currentMonth);

  const isReviewer =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'LEAVE_OFFICER';
  const isAdmin = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'SYSTEM_ADMIN';

  const navItems: { id: ActiveView; label: string; icon: React.ReactNode; show: boolean; count?: number }[] = [
    { id: 'dashboard', label: t(lang, 'dashboard'), icon: <LayoutDashboard className="w-4 h-4" />, show: true },
    { id: 'my-leaves', label: t(lang, 'myLeaves'), icon: <FileText className="w-4 h-4" />, show: true },
    {
      id: 'field-duty',
      label: t(lang, 'fieldDutyNav'),
      icon: <Briefcase className="w-4 h-4" />,
      show: true,
      count: pendingFieldApprovalsCount,
    },
    {
      id: 'approvals',
      label: t(lang, 'approvalsQueue'),
      icon: <FileCheck2 className="w-4 h-4" />,
      show: isReviewer || hasAssignedReviewTasks,
      count: pendingApprovalsCount,
    },
    { id: 'calendar', label: t(lang, 'divisionCalendar'), icon: <CalendarDays className="w-4 h-4" />, show: true },
    { id: 'admin', label: t(lang, 'adminConsole'), icon: <Settings className="w-4 h-4" />, show: isReviewer },
    { id: 'apps-script', label: t(lang, 'appsScriptHub'), icon: <Sheet className="w-4 h-4" />, show: isAdmin },
  ];

  const renderWorkflowTracker = (r: LeaveRequest) => {
    const hasCover = Boolean(r.coveringOfficerId);
    const coverDone = !hasCover || r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt);
    const hasRec = Boolean(r.recommendOfficerId) || (r.requiresSuperAdmin && r.leaveType !== 'LIEU');
    const recDone = r.status === 'RECOMMENDED' || Boolean(r.recommendedAt) || r.status === 'APPROVED';
    const appDone = r.status === 'APPROVED';
    const isClosedNegative = r.status === 'REJECTED' || r.status === 'CANCELLED' || r.status === 'REVERSED';

    const pillClass = (state: 'done' | 'waiting' | 'locked' | 'skip' | 'closed') => {
      if (state === 'done') {
        return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-400/35';
      }
      if (state === 'waiting') {
        return 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-400/35';
      }
      if (state === 'locked') {
        return 'bg-slate-200/70 dark:bg-white/5 text-slate-500 dark:text-slate-400 border-slate-300/60 dark:border-white/10';
      }
      if (state === 'closed') {
        return 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-400/35';
      }
      return 'bg-slate-100/70 dark:bg-white/5 text-slate-400 dark:text-slate-500 border-slate-200/60 dark:border-white/10';
    };

    const step1State = !hasCover ? 'skip' : coverDone ? 'done' : isClosedNegative ? 'closed' : 'waiting';
    const step2State = !hasRec
      ? 'skip'
      : recDone
        ? 'done'
        : isClosedNegative
          ? 'closed'
          : coverDone
            ? 'waiting'
            : 'locked';
    const step3State = appDone
      ? 'done'
      : isClosedNegative
        ? 'closed'
        : coverDone && (!hasRec || recDone)
          ? 'waiting'
          : 'locked';

    return (
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium">
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${pillClass(step1State)}`}
          title={r.coveringOfficerName ? `Covering: ${r.coveringOfficerName}` : 'No Covering Officer'}
        >
          <span>{step1State === 'done' ? '✓' : step1State === 'waiting' ? '⏳' : '—'}</span>
          <span>{t(lang, 'coverStep')}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${pillClass(step2State)}`}
          title={r.recommendOfficerName ? `Recommend: ${r.recommendOfficerName}` : 'Recommending Officer'}
        >
          <span>
            {step2State === 'done' ? '✓' : step2State === 'waiting' ? '⏳' : step2State === 'locked' ? '🔒' : '—'}
          </span>
          <span>{t(lang, 'recommendStep')}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${pillClass(step3State)}`}
          title={r.approveOfficerName ? `Approve: ${r.approveOfficerName}` : 'Approving Officer'}
        >
          <span>
            {step3State === 'done'
              ? '✓'
              : step3State === 'waiting'
                ? '⏳'
                : step3State === 'closed'
                  ? '✕'
                  : '🔒'}
          </span>
          <span>{t(lang, 'approveStep')}</span>
        </span>
      </div>
    );
  };

  const renderStatusLabel = (status: LeaveStatus) => {
    if (status === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{t(lang, 'approved')}</span>
        </span>
      );
    }
    if (status === 'REVERSED') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t(lang, 'reversed')}</span>
        </span>
      );
    }
    if (status === 'REJECTED' || status === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-300">
          <XCircle className="w-3.5 h-3.5" />
          <span>{status === 'REJECTED' ? t(lang, 'rejected') : t(lang, 'cancelled')}</span>
        </span>
      );
    }
    if (status === 'RECOMMENDED') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-300">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{t(lang, 'recommended')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
        <Clock className="w-3.5 h-3.5" />
        <span>{t(lang, 'pending')}</span>
      </span>
    );
  };

  return (
    <div className="min-h-[720px] rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-x-clip glass-canvas flex flex-col shadow-sm relative">

      {/* Mobile Dark Glass Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-72 glass-dark-sidebar text-slate-100 h-full flex flex-col z-10">
            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-white truncate pr-2">
                {officeName ? `${officeName} — Leave Portal` : 'Matara DS Leave Portal'}
              </span>
              <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1.5 text-slate-300 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems
                .filter((n) => n.show)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-lg ${
                      activeView === item.id
                        ? 'bg-white/16 dark:bg-cyan-500/20 text-white border border-white/20 dark:border-cyan-400/35'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono tabular-nums text-amber-200 dark:text-cyan-200">{item.count}</span>
                    )}
                  </button>
                ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Specular Frosted Top Bar */}
        <header className="sticky top-0 z-20 bg-white/80 dark:bg-slate-950/75 backdrop-blur-xl border-b border-white/80 dark:border-cyan-400/20 px-3 sm:px-6 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 basis-[130px]">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden shrink-0 p-1.5 sm:p-2 text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
              <span className="hidden sm:inline">{officeName || t(lang, 'officeTitle')}</span>
              <span className="hidden sm:inline mx-1.5">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {navItems.find((n) => n.id === activeView)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 relative">
            {/* Notification Bell + Live Action Popover (Desktop anchored; Mobile full-width sheet below) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((prev) => !prev)}
                aria-label={t(lang, 'notifications')}
                className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium rounded-lg bg-white/85 dark:bg-slate-900/80 text-slate-800 dark:text-cyan-100 border border-white/90 dark:border-cyan-400/30 shadow-sm hover:bg-white dark:hover:bg-slate-800 transition-all whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                {actionAlertCount > 0 && (
                  <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-cyan-300">
                    {actionAlertCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="hidden sm:block absolute right-0 mt-2 w-96 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-white/90 dark:border-cyan-400/30 shadow-2xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                      {t(lang, 'notifications')} ({notifications.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/60 dark:divide-white/10">
                    {notifications.length === 0 ? (
                      <p className="p-5 text-xs text-slate-500 dark:text-slate-400 text-center">
                        {t(lang, 'noNotifications')}
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setActiveView(n.targetView);
                            setShowNotifications(false);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-sky-50/70 dark:hover:bg-white/5 transition-colors space-y-0.5"
                        >
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</div>
                          <div className="text-[11px] font-mono text-slate-600 dark:text-cyan-300">{n.subtitle}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowApplyModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all whitespace-nowrap shrink-0 shadow-sm dark:shadow-[0_0_20px_-4px_rgba(34,211,238,0.4)]"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'applyLeave')}</span>
            </button>
          </div>

          {/* Mobile Full-Width Apply Leave Action Row (never clips off right edge) */}
          <div className="w-full sm:hidden">
            <button
              type="button"
              onClick={() => setShowApplyModal(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all shadow-sm"
            >
              <FilePlus2 className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'applyLeave')}</span>
            </button>
          </div>
        </header>

        {/* Top Icon-Tile Navigation Strip (Matching Post Mail Layout) */}
        <div className="no-print bg-white/80 dark:bg-slate-950/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10 px-3 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2 sm:gap-3 overflow-x-auto flex-1 pb-0.5">
            {navItems
              .filter((n) => n.show)
              .map((item) => {
                const isAct = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className="group relative flex flex-col items-center gap-1.5 min-w-[68px] sm:min-w-[76px] px-1 py-0.5 transition-all cursor-pointer shrink-0"
                  >
                    <div
                      className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                        isAct
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 ring-2 ring-blue-400/40'
                          : 'bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 group-hover:bg-slate-200/80 dark:group-hover:bg-slate-700/90 group-hover:text-slate-900 dark:group-hover:text-white'
                      }`}
                    >
                      {item.icon}
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono tabular-nums text-[10px] font-bold flex items-center justify-center border ${
                            isAct
                              ? 'bg-amber-400 text-slate-950 border-white'
                              : 'bg-rose-500 text-white border-white dark:border-slate-950'
                          }`}
                        >
                          {item.count > 99 ? '99+' : item.count}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-bold leading-tight text-center whitespace-nowrap max-w-[100px] truncate ${
                        isAct
                          ? 'text-blue-600 dark:text-sky-400'
                          : 'text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
          </div>
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 shrink-0">
            <StaffAvatar name={currentUser.fullName} avatarUrl={currentUser.avatarUrl} size="sm" />
            <div className="leading-tight max-w-[180px]">
              <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                {currentUser.fullName}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-cyan-300 truncate">
                {currentUser.employeeCode || currentUser.role}
              </div>
            </div>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-3 sm:p-6 max-w-7xl w-full mx-auto space-y-4 sm:space-y-6 no-print">

          {(() => {
            const activeMode = getBackendMode();
            const activeGasUrl = getConfiguredAppsScriptUrl();
            const isAdminViewer =
              currentUser.role === 'SUPER_ADMIN' ||
              currentUser.role === 'SYSTEM_ADMIN' ||
              currentUser.role === 'LEAVE_OFFICER';
            const showSheetConnectBar =
              isAdminViewer &&
              (isPortalLocalMode ||
                activeMode !== 'serverless' ||
                requests.length === 0 ||
                showQuickSheetForm);
            const handleQuickConnectSheet = async (e: React.FormEvent) => {
              e.preventDefault();
              setQuickSheetBusy(true);
              setQuickSheetFeedback(null);
              try {
                const trimmed = quickSheetUrl.trim();
                const res = await connectServerlessAppsScript(trimmed);
                setInjectedAppsScriptUrl(res.scriptUrl, false);
                if (onSaveAppsScriptUrl) {
                  await onSaveAppsScriptUrl(res.scriptUrl);
                }
                isPortalLocalModeRef.current = false;
                setIsPortalLocalMode(false);
                setAuthToken(null);
                setCurrentUser(null);
                setRules(null);
                ssoAttemptedRef.current = false;
                ssoRunIdRef.current += 1;
                setShowQuickSheetForm(false);
                setAuthStatus({
                  checked: true,
                  initialized: res.initialized,
                  hasEnvPasscode: res.hasEnvPasscode,
                  needsServerlessConnect: false,
                  serverlessUrl: res.scriptUrl,
                  isEnvLocked: isAppsScriptLockedByEnv(),
                  serverlessError: '',
                });
                setQuickSheetFeedback({
                  type: 'ok',
                  text: pickLang(
                    lang,
                    'Google Sheet connected! Loading all leave data...',
                    'Google Sheet සම්බන්ධ විය! සියලුම නිවාඩු දත්ත පූරණය වෙමින් පවතී...',
                    'Google Sheet இணைக்கப்பட்டது! தரவு ஏற்றப்படுகிறது...'
                  ),
                });
              } catch (err) {
                setQuickSheetFeedback({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to connect Google Apps Script URL.',
                });
              } finally {
                setQuickSheetBusy(false);
              }
            };

            return (
              <div className="space-y-3 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-white/75 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        activeMode === 'serverless' && !isPortalLocalMode
                          ? 'bg-emerald-500'
                          : isPortalLocalMode
                            ? 'bg-amber-500'
                            : 'bg-sky-500'
                      }`}
                    />
                    <span className="font-semibold">
                      {activeMode === 'serverless' && !isPortalLocalMode
                        ? pickLang(
                            lang,
                            `Source: Google Sheet (Live) · ${requests.length} leaves`,
                            `දත්ත මූලාශ්‍රය: Google Sheet (Live) · නිවාඩු ${requests.length}`,
                            `மூலம்: Google Sheet (Live) · ${requests.length}`
                          )
                        : isPortalLocalMode
                          ? pickLang(
                              lang,
                              `Source: Direct Portal Fallback · ${requests.length} leaves`,
                              `දත්ත මූලාශ්‍රය: Google Sheet සම්බන්ධ නැත (Fallback) · නිවාඩු ${requests.length}`,
                              `மூலம்: Fallback · ${requests.length}`
                            )
                          : pickLang(
                              lang,
                              `Source: Unified Cloud (Firestore) · ${requests.length} leaves`,
                              `දත්ත මූලාශ්‍රය: ඒකාබද්ධ Cloud (Firestore) · නිවාඩු ${requests.length}`,
                              `மூலம்: Cloud (Firestore) · ${requests.length}`
                            )}
                    </span>
                  </div>
                  {isAdminViewer && (
                    <div className="flex flex-wrap items-center gap-2">
                      {activeGasUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            ssoAttemptedRef.current = false;
                            ssoRunIdRef.current += 1;
                            isPortalLocalModeRef.current = false;
                            setIsPortalLocalMode(false);
                            setAuthToken(null);
                            setCurrentUser(null);
                            setRules(null);
                            void checkBootstrapStatus();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {pickLang(
                            lang,
                            'Reload Google Sheet',
                            'Google Sheet නැවත පූරණය කරන්න',
                            'மீண்டும் ஏற்று'
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setQuickSheetUrl(activeGasUrl || '');
                          setShowQuickSheetForm((p) => !p);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {showQuickSheetForm
                          ? pickLang(lang, 'Hide URL Box', 'සඟවන්න', 'மறை')
                          : activeGasUrl
                            ? pickLang(lang, 'Change Sheet URL', 'Google Sheet URL වෙනස් කරන්න', 'URL மாற்று')
                            : pickLang(
                                lang,
                                'Connect December Google Sheet',
                                'පරණ Google Sheet (දෙසැම්බර් දත්ත) සම්බන්ධ කරන්න',
                                'Google Sheet இணை'
                              )}
                      </button>
                    </div>
                  )}
                </div>

                {showSheetConnectBar && (officeId === 'MATARA_KS' || showQuickSheetForm || isPortalLocalMode) && (
                  <div className="rounded-xl p-4 bg-amber-50/95 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-600/60 space-y-3 text-xs text-amber-950 dark:text-amber-100">
                    {!activeGasUrl ? (
                      <p className="leading-relaxed">
                        {pickLang(
                          lang,
                          'Your previous Leave app saved December data in Google Sheets. Paste your Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec) below to load all December records immediately.',
                          'දෙසැම්බර් මාසයේ පරණ Leave app එකෙන් දැමූ දත්ත තිබෙන්නේ ඔබේ Google Sheet එකේය. මෙම Live App එකට තවම එම Google Apps Script Web App URL (/exec) එක සම්බන්ධ කර නැත. පහතින් එය Paste කර "සම්බන්ධ කර දත්ත ලබාගන්න" ඔබන්න.',
                          'டிசம்பர் மாத விடுமுறை தரவு Google Sheet இல் உள்ளது. அதை ஏற்ற https://script.google.com/macros/s/.../exec URL ஐ கீழே ஒட்டவும்.'
                        )}
                      </p>
                    ) : (
                      sessionNotice && <p className="leading-relaxed font-medium">{sessionNotice}</p>
                    )}
                    <form onSubmit={handleQuickConnectSheet} className="flex flex-wrap items-center gap-2">
                      <input
                        type="url"
                        required
                        value={quickSheetUrl}
                        onChange={(e) => setQuickSheetUrl(e.target.value)}
                        placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                        className="flex-1 min-w-[240px] px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-amber-400 dark:border-amber-600 text-xs font-mono text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={quickSheetBusy}
                        className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                      >
                        {quickSheetBusy
                          ? pickLang(lang, 'Connecting...', 'සම්බන්ධ වෙමින්...', 'இணைக்கிறது...')
                          : pickLang(
                              lang,
                              'Connect & Load Data',
                              'සම්බන්ධ කර දත්ත ලබාගන්න',
                              'இணைத்து தரவை ஏற்று'
                            )}
                      </button>
                    </form>
                    {quickSheetFeedback && !(quickSheetFeedback.type === 'ok' && sessionNotice) && (
                      <p
                        className={`text-xs font-semibold ${
                          quickSheetFeedback.type === 'ok'
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : 'text-red-700 dark:text-red-300'
                        }`}
                      >
                        {quickSheetFeedback.text}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {isPortalLocalMode && sessionNotice && (
            <div className="p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/55 border border-amber-200 dark:border-amber-400/35 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 backdrop-blur-md">
              <span>{sessionNotice}</span>
              <button
                type="button"
                onClick={() => setSessionNotice('')}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-amber-200/70 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 transition-colors shrink-0"
              >
                {pickLang(lang, 'Dismiss', 'වසන්න', 'மூடு')}
              </button>
            </div>
          )}

          {actionError && (
            <div className="p-3.5 rounded-xl bg-red-50/90 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200">
              {actionError}
            </div>
          )}

          {activeView === 'dashboard' && (
            <div className="space-y-6">
              {/* Officer Welcome Glass Strip */}
              <div className="glass-surface rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <StaffAvatar name={currentUser.fullName} avatarUrl={currentUser.avatarUrl} size="md" />
                  <div className="min-w-0">
                    <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                      {currentUser.fullName}
                    </h1>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {trText(currentUser.designation, lang)} · {trText(currentUser.division, lang)}
                      {currentUser.gnDivision ? ` (${currentUser.gnDivision})` : ''}
                      {currentUser.employeeCode ? (
                        <>
                          {' '}·{' '}
                          <span className="font-mono font-medium text-slate-800 dark:text-cyan-300">
                            {currentUser.employeeCode}
                          </span>
                        </>
                      ) : currentUser.username ? (
                        <>
                          {' '}·{' '}
                          <span className="font-mono font-medium text-slate-800 dark:text-cyan-300">
                            @{currentUser.username}
                          </span>
                        </>
                      ) : null}{' '}
                      · {currentUser.appointmentType}
                      {currentUser.appointmentDate ? (
                        <>
                          {' '}· {t(lang, 'appointmentDateLabel')}:{' '}
                          <span className="font-mono font-medium text-slate-800 dark:text-cyan-300 tabular-nums">
                            {currentUser.appointmentDate}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowMyPodu190(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-cyan-200 bg-white/80 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-cyan-400/30 rounded-lg transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'podu190')}</span>
                  </button>
                  <div className="text-xs text-slate-600 dark:text-cyan-200/80 font-mono tabular-nums">
                    {rules.circularReference}
                  </div>
                </div>
              </div>

              {backupToast && (
                <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/55 border border-emerald-200 dark:border-emerald-400/35 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    <span>{backupToast}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBackupToast('')}
                    className="p-1 text-emerald-700 dark:text-emerald-300 hover:opacity-75"
                    aria-label="Close confirmation"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {currentUser.role === 'LEAVE_OFFICER' && monthlyBackupState.showReminder && (
                <div className="rounded-2xl p-5 bg-amber-50/90 dark:bg-amber-950/45 border border-amber-300/80 dark:border-amber-400/35 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-amber-500/15 dark:bg-amber-500/20 border border-amber-400/40 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0 mt-0.5">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-display text-sm font-bold text-amber-950 dark:text-amber-100">
                        {t(lang, 'monthlyBackupReminderTitle').replace('{month}', monthlyBackupState.monthLabel)}
                      </h2>
                      <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                        {t(lang, 'monthlyBackupReminderDesc')}
                      </p>
                      {monthlyBackupState.lastBackup?.downloadedAt && (
                        <p className="text-[11px] font-mono tabular-nums text-amber-800/80 dark:text-amber-300/80">
                          Last Backup: {monthlyBackupState.lastBackup.downloadedAt.slice(0, 10)} ({monthlyBackupState.lastBackup.month})
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => dismissBackupReminderToday(currentUser.id)}
                      className="px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-amber-300/70 dark:border-white/15 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {t(lang, 'remindLater')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = downloadFullLeaveBackupXlsx({
                          users: allUsers,
                          requests,
                          holidays,
                          rules,
                          exportedBy: `${currentUser.fullName} (${currentUser.role})`,
                          userId: currentUser.id,
                        });
                        setBackupToast(
                          `${t(lang, 'backupCompletedThisMonth').replace('{month}', monthlyBackupState.monthLabel)} — ${res.fileName} (${res.officerCount} officers, ${res.requestCount} requests)`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 border border-emerald-500/40 rounded-lg transition-colors whitespace-nowrap shadow-sm"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>{t(lang, 'fullLeaveBackup')}</span>
                    </button>
                  </div>
                </div>
              )}

              {isPaymentSubjectOfficer(currentUser) && monthlyPaymentBackupState.showReminder && (
                <div className="rounded-2xl p-5 bg-sky-50/90 dark:bg-sky-950/45 border border-sky-300/80 dark:border-cyan-400/35 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-sky-500/15 dark:bg-cyan-500/20 border border-sky-400/40 text-sky-800 dark:text-cyan-200 flex items-center justify-center shrink-0 mt-0.5">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-display text-sm font-bold text-sky-950 dark:text-cyan-100">
                        {t(lang, 'monthlyPaymentBackupTitle').replace('{month}', monthlyPaymentBackupState.prevMonthLabel)}
                      </h2>
                      <p className="text-xs text-sky-900/90 dark:text-cyan-200/90">
                        {t(lang, 'monthlyPaymentBackupDesc').replace('{month}', monthlyPaymentBackupState.prevMonthLabel)}
                      </p>
                      {monthlyPaymentBackupState.lastBackup?.downloadedAt && (
                        <p className="text-[11px] font-mono tabular-nums text-sky-800/80 dark:text-cyan-300/80">
                          Last Payment Backup: {monthlyPaymentBackupState.lastBackup.downloadedAt.slice(0, 10)} ({monthlyPaymentBackupState.lastBackup.month})
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => dismissPaymentBackupReminderToday(currentUser.id)}
                      className="px-3 py-2 text-xs font-medium text-sky-900 dark:text-cyan-200 bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-sky-300/70 dark:border-white/15 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {t(lang, 'remindLater')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = downloadMonthlyPaymentsBackupXlsx({
                          currentUser,
                          targetMonth: monthlyPaymentBackupState.prevMonthKey,
                          users: allUsers,
                          claims: general177Claims,
                          fieldDuties,
                          attendanceRecords,
                        });
                        setBackupToast(
                          `${t(lang, 'paymentBackupCompleted').replace('{month}', monthlyPaymentBackupState.prevMonthLabel)} — ${res.fileName} (${res.claimCount} claims, ${res.officerCount} officers, Rs. ${res.totalNetPayable.toFixed(2)})`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] dark:bg-cyan-600 dark:hover:bg-cyan-500 border border-cyan-500/40 rounded-lg transition-colors whitespace-nowrap shadow-sm"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>
                        {t(lang, 'downloadPaymentBackupBtn').replace('{month}', monthlyPaymentBackupState.prevMonthKey)}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* 15 GB Google Account Storage Monitor + <= 5 GB Low-Storage Reminder & Separate Yearly Downloads */}
              {(currentUser.role === 'SUPER_ADMIN' ||
                currentUser.role === 'SYSTEM_ADMIN' ||
                currentUser.role === 'LEAVE_OFFICER') &&
                (() => {
                  void backupRefreshTick;
                  const fallbackYears = Array.from(
                    new Set([
                      String(new Date().getFullYear()),
                      ...requests.map((r) => (r.startDate || r.createdAt || '').slice(0, 4)),
                      ...fieldDuties.map((fd) => (fd.dutyDate || fd.createdAt || '').slice(0, 4)),
                      ...attendanceRecords.map((a) => (a.date || '').slice(0, 4)),
                      ...general177Claims.map((c) => (c.claimMonth || c.createdAt || '').slice(0, 4)),
                    ])
                  )
                    .filter((y) => /^\d{4}$/.test(y))
                    .sort((a, b) => b.localeCompare(a));

                  const yearOptions =
                    storageStatus?.availableYears && storageStatus.availableYears.length > 0
                      ? storageStatus.availableYears
                      : fallbackYears;
                  const selectedArchiveYr = yearOptions.includes(archiveYear)
                    ? archiveYear
                    : yearOptions[0] || String(new Date().getFullYear());
                  const selectedYearStats = storageStatus?.yearlyBreakdown.find(
                    (y) => y.year === selectedArchiveYr
                  );

                  const isLowStorage = Boolean(storageStatus?.lowStorageAlert);
                  const showUrgentLowBanner =
                    isLowStorage && !isStorageAlertDismissedToday(currentUser.id);
                  const usedPct = storageStatus?.limitBytes
                    ? Math.min(100, Math.round((storageStatus.usedBytes / storageStatus.limitBytes) * 100))
                    : 0;

                  return (
                    <div className="space-y-4">
                      {showUrgentLowBanner && storageStatus && (
                        <div className="rounded-2xl p-5 bg-rose-50/95 dark:bg-rose-950/55 border-2 border-rose-400/80 dark:border-rose-400/50 space-y-3 shadow-sm">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-700 dark:text-rose-200 flex items-center justify-center shrink-0 mt-0.5">
                                <AlertTriangle className="w-5 h-5" />
                              </div>
                              <div className="min-w-0 space-y-1">
                                <h2 className="font-display text-sm font-bold text-rose-950 dark:text-rose-100">
                                  {pickLang(
                                    lang,
                                    `Google Account Remaining Storage Low (<= 5 GB Alert): ${formatBytesHuman(storageStatus.remainingBytes)} left of ${formatBytesHuman(storageStatus.limitBytes)}`,
                                    `Google ගිණුමේ ඉතිරි ඉඩ ප්‍රමාණය 5 GB හෝ ඊට අඩු වී ඇත! (${formatBytesHuman(storageStatus.limitBytes)} න් ${formatBytesHuman(storageStatus.remainingBytes)} ඉතිරියි)`,
                                    `Google கணக்கின் மீதமுள்ள சேமிப்பு 5 GB அல்லது அதற்கும் குறைவாக உள்ளது! (${formatBytesHuman(storageStatus.remainingBytes)} மீதம்)`
                                  )}
                                </h2>
                                <p className="text-xs text-rose-900/90 dark:text-rose-200/90 leading-relaxed">
                                  {pickLang(
                                    lang,
                                    'Please download previous years’ Leave, Field Duty, Attendance/OT, Claims (177/35A), and Google Drive Duty/Medical letters separately below, then archive or remove old files from Drive to free storage.',
                                    'Google ගිණුමේ ධාරිතාව 15 GB බැවින් ඉඩ නිදහස් කිරීමට පහතින් පෙර වසරවල නිවාඩු, බැහැර රාජකාරි, පැමිණීම/OT, 177/35A ගෙවීම් සහ Google Drive PDF/ඡායාරූප වෙන වෙනම download කරගන්න.',
                                    'சேமிப்பிடத்தை காலி செய்ய முந்தைய ஆண்டுகளின் விடுமுறை, களக் கடமை, வருகை/OT, 177/35A கோரிக்கைகள் மற்றும் Drive கோப்புகளைத் தனித்தனியாக பதிவிறக்கவும்.'
                                  )}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => dismissStorageAlertToday(currentUser.id)}
                              className="px-3 py-1.5 text-xs font-medium text-rose-900 dark:text-rose-200 bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-rose-300/80 dark:border-white/15 rounded-lg whitespace-nowrap shrink-0"
                            >
                              {t(lang, 'remindLater')}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="glass-surface rounded-2xl p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                                isLowStorage
                                  ? 'bg-rose-500/15 border-rose-400/40 text-rose-700 dark:text-rose-300'
                                  : 'bg-[#1E3A5F]/10 dark:bg-cyan-500/15 border-slate-300/60 dark:border-cyan-400/30 text-[#1E3A5F] dark:text-cyan-300'
                              }`}
                            >
                              <HardDrive className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                                {pickLang(
                                  lang,
                                  'Google Account Storage (15 GB) & Separate Yearly Archives',
                                  'Google ගිණුම් ඉඩ ප්‍රමාණය (15 GB) සහ වාර්ෂික දත්ත වෙන වෙනම බාගැනීම',
                                  'Google சேமிப்பகம் (15 GB) & வருடாந்த தனித்தனி பதிவிறக்கங்கள்'
                                )}
                              </h3>
                              <p className="text-xs text-slate-600 dark:text-slate-300">
                                {storageStatus ? (
                                  <>
                                    Used{' '}
                                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                      {formatBytesHuman(storageStatus.usedBytes)}
                                    </span>{' '}
                                    of{' '}
                                    <span className="font-mono font-semibold tabular-nums">
                                      {formatBytesHuman(storageStatus.limitBytes)}
                                    </span>{' '}
                                    · Remaining{' '}
                                    <span
                                      className={`font-mono font-semibold tabular-nums ${
                                        isLowStorage
                                          ? 'text-rose-700 dark:text-rose-300'
                                          : 'text-emerald-700 dark:text-emerald-300'
                                      }`}
                                    >
                                      {formatBytesHuman(storageStatus.remainingBytes)}
                                    </span>{' '}
                                    (5 GB alert threshold) · Drive Attachments:{' '}
                                    <span className="font-mono tabular-nums">
                                      {storageStatus.attachmentsCount} file(s) ({formatBytesHuman(storageStatus.attachmentsBytes)})
                                    </span>
                                  </>
                                ) : (
                                  'Year-by-year Sheets (Leave_Requests_YYYY, Field_Duty_YYYY, Attendance_YYYY, General_177_YYYY) & Google Drive attachment subfolders'
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                              Year:
                            </label>
                            <select
                              value={selectedArchiveYr}
                              onChange={(e) => setArchiveYear(e.target.value)}
                              className="px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg glass-input"
                            >
                              {yearOptions.map((y) => (
                                <option key={y} value={y}>
                                  {y}
                                </option>
                              ))}
                            </select>
                            {storageStatus?.attachmentsFolderUrl && (
                              <a
                                href={storageStatus.attachmentsFolderUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-900 dark:text-cyan-200 bg-sky-50 dark:bg-cyan-950/60 hover:bg-sky-100 dark:hover:bg-cyan-900/60 border border-sky-200 dark:border-cyan-500/40 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                                <span>Drive Letters Folder</span>
                                <ExternalLink className="w-3 h-3 opacity-75" />
                              </a>
                            )}
                          </div>
                        </div>

                        {storageStatus && (
                          <div className="space-y-1">
                            <div className="w-full h-2 rounded-full bg-slate-200/85 dark:bg-slate-800/80 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isLowStorage
                                    ? 'bg-rose-600 dark:bg-rose-400'
                                    : usedPct >= 50
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-600 dark:bg-cyan-400'
                                }`}
                                style={{ width: `${Math.max(2, usedPct)}%` }}
                              />
                            </div>
                            {storageStatus.note && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {storageStatus.note}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const res = downloadYearlyLeaveExcel({
                                year: selectedArchiveYr,
                                users: allUsers,
                                requests,
                                holidays,
                                rules,
                              });
                              setBackupToast(`Downloaded ${res.fileName} (${res.count} leave records for ${selectedArchiveYr})`);
                            }}
                            className="inline-flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 rounded-xl transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" />
                              <span className="truncate">Leave ({selectedArchiveYr})</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-300 tabular-nums shrink-0">
                              {selectedYearStats
                                ? selectedYearStats.leavesCount
                                : requests.filter((r) => (r.startDate || r.createdAt || '').startsWith(selectedArchiveYr)).length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const res = downloadYearlyFieldDutyExcel({
                                year: selectedArchiveYr,
                                fieldDuties,
                              });
                              setBackupToast(`Downloaded ${res.fileName} (${res.count} field duty entries for ${selectedArchiveYr})`);
                            }}
                            className="inline-flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 rounded-xl transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Download className="w-3.5 h-3.5 text-sky-700 dark:text-cyan-300 shrink-0" />
                              <span className="truncate">Field Duty ({selectedArchiveYr})</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-300 tabular-nums shrink-0">
                              {selectedYearStats
                                ? selectedYearStats.fieldDutiesCount
                                : fieldDuties.filter((fd) => (fd.dutyDate || fd.createdAt || '').startsWith(selectedArchiveYr)).length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const res = downloadYearlyAttendanceOtExcel({
                                year: selectedArchiveYr,
                                attendanceRecords,
                              });
                              setBackupToast(`Downloaded ${res.fileName} (${res.count} attendance & OT rows for ${selectedArchiveYr})`);
                            }}
                            className="inline-flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 rounded-xl transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Download className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-300 shrink-0" />
                              <span className="truncate">OT &amp; Attendance ({selectedArchiveYr})</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-300 tabular-nums shrink-0">
                              {selectedYearStats
                                ? selectedYearStats.attendanceCount
                                : attendanceRecords.filter((a) => (a.date || '').startsWith(selectedArchiveYr)).length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const res = downloadYearlyClaimsExcel({
                                year: selectedArchiveYr,
                                claims: general177Claims,
                              });
                              setBackupToast(`Downloaded ${res.fileName} (${res.count} Gen 177/35A claims for ${selectedArchiveYr})`);
                            }}
                            className="inline-flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 rounded-xl transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                              <span className="truncate">177 / 35A Claims ({selectedArchiveYr})</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-300 tabular-nums shrink-0">
                              {selectedYearStats
                                ? selectedYearStats.claimsCount
                                : general177Claims.filter((c) => (c.claimMonth || c.createdAt || '').startsWith(selectedArchiveYr)).length}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* Payment Ready Alert Banner for Current User */}
              {(() => {
                const readyClaims = general177Claims.filter(
                  (c) => c.userId === currentUser.id && c.status === 'PAY_APPROVED' && !c.paymentReadyAckAt
                );
                if (readyClaims.length === 0) return null;
                return (
                  <div className="rounded-2xl p-5 bg-emerald-50/90 dark:bg-emerald-950/45 border border-emerald-300/80 dark:border-emerald-400/35 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-400/40 text-emerald-800 dark:text-emerald-200 flex items-center justify-center shrink-0 mt-0.5">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h2 className="font-display text-sm font-bold text-emerald-950 dark:text-emerald-100">
                          ගෙවීම සූදානම් / Your Payment is Ready ({readyClaims.length})
                        </h2>
                        <p className="text-xs text-emerald-900/90 dark:text-emerald-200/90">
                          ගණකාධිකාරී අනුමැතිය ලැබී ඇති බැවින් ඔබගේ පහත ගෙවීම සූදානම් කර ඇත.
                        </p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {readyClaims.map((c) => {
                        const is35a = c.formType === 'GEN_35A' || c.claimKind === 'OVERTIME';
                        const net = c.netPayableAmount ?? c.passedAmount ?? c.totalClaimedAmount ?? 0;
                        return (
                          <div
                            key={c.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 bg-white/80 dark:bg-slate-900/60 border border-emerald-200/80 dark:border-emerald-400/25 text-xs"
                          >
                            <div className="space-y-0.5">
                              <div className="font-semibold text-emerald-950 dark:text-emerald-100">
                                {is35a ? 'පොදු 35A' : 'පොදු 177'} · {c.refNumber}
                                {c.voucherNo ? ` · Voucher: ${c.voucherNo}` : ''} ·{' '}
                                <span className="font-mono font-bold">Rs. {Number(net).toFixed(2)}</span>
                              </div>
                              <div className="text-[11px] text-emerald-900/80 dark:text-emerald-200/80">
                                {c.paymentReadyMessage ||
                                  `ඔබගේ ${c.claimMonth} මාසයේ ගෙවීම ගණකාධිකාරී විසින් අනුමත කර ගෙවීම සඳහා සූදානම් කර ඇත.`}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setActiveView('field-duty')}
                                className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-white/10 hover:bg-emerald-50 border border-emerald-300 dark:border-emerald-400/35 rounded-lg"
                              >
                                View Claim
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/api/general-177/${c.id}/ack-payment-ready`, {
                                      method: 'POST',
                                    });
                                    await loadWorkspaceData();
                                  } catch (err) {
                                    setActionError(err instanceof Error ? err.message : 'Failed to acknowledge');
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>දැක්කා (Seen)</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Dashboard Missed Fingerprint Reminder Banner */}
              {unackedMissedFingerprint.length > 0 && (
                <div className="rounded-2xl p-5 bg-amber-50/90 dark:bg-amber-950/45 border border-amber-300/80 dark:border-amber-400/35 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-amber-500/15 dark:bg-amber-500/20 border border-amber-400/40 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0 mt-0.5">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h2 className="font-display text-sm font-bold text-amber-950 dark:text-amber-100">
                          {t(lang, 'missedFingerprintAlert')} ({unackedMissedFingerprint.length})
                        </h2>
                        <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
                          {pickLang(
                            lang,
                            'Dates with any applied leave are automatically excluded. Click "දැක්කා (Seen)" to acknowledge.',
                            'නිවාඩු ඉල්ලා ඇති දින ස්වයංක්‍රීයව ඉවත් කර ඇත. සනාථ කිරීමට "දැක්කා (Seen)" ක්ලික් කරන්න.'
                          )}
                          {myFpPolicy?.mode === 'WEEKLY_DAY' && myFpPolicy.requiredDay != null && (
                            <>
                              {' '}· {pickLang(lang, 'Required weekly fingerprint day', 'අනිවාර්ය ඇඟිලි සලකුණු දිනය')}:{' '}
                              <strong>{getWeekdayLabel(myFpPolicy.requiredDay, lang)}</strong>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('field-duty')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 dark:text-amber-100 bg-white/80 dark:bg-white/10 hover:bg-white border border-amber-300/70 dark:border-amber-400/35 rounded-lg shrink-0"
                    >
                      <Fingerprint className="w-3.5 h-3.5" />
                      <span>{t(lang, 'attendanceNavTab')}</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {unackedMissedFingerprint.map((item) => (
                      <div
                        key={item.date}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 bg-white/80 dark:bg-slate-900/60 border border-amber-200/80 dark:border-amber-400/25 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="font-semibold text-amber-950 dark:text-amber-100">
                            <span className="font-mono">{item.date}</span> · {item.title}
                          </div>
                          <div className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
                            {item.reason}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={fpAckBusyDate === item.date}
                          onClick={async () => {
                            setFpAckBusyDate(item.date);
                            setActionError('');
                            try {
                              await apiRequest('/api/attendance/ack-missed', {
                                method: 'POST',
                                body: {
                                  date: item.date,
                                  recordId: item.recordId,
                                  reason: item.reason,
                                },
                              });
                              await loadWorkspaceData();
                            } catch (err) {
                              setActionError(err instanceof Error ? err.message : 'Unable to mark reminder as seen.');
                            } finally {
                              setFpAckBusyDate(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm disabled:opacity-50 shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {fpAckBusyDate === item.date
                              ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                              : pickLang(lang, 'Seen (දැක්කා)', 'දැක්කා (Seen)')}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3-Column Frosted Metric Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="glass-surface rounded-2xl p-5 transition-transform duration-150 hover:-translate-y-0.5">
                  <p className="text-xs font-semibold text-slate-600 dark:text-cyan-300">{t(lang, 'casualLeave')}</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {casualRem} <span className="text-sm font-normal text-slate-500 dark:text-slate-400">/ {bal.casualAllocated}</span>
                  </p>
                  <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-600 dark:bg-cyan-400 dark:shadow-[0_0_12px_rgba(34,211,238,0.55)]"
                      style={{ width: `${Math.min(100, (casualRem / Math.max(1, bal.casualAllocated)) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {t(lang, 'usedDaysLabel')} {bal.casualUsed} {t(lang, 'daysUnit')} · {t(lang, 'maxConsecutiveLabel')} {rules.maxConsecutiveCasualDays}
                  </p>
                </div>

                <div className="glass-surface rounded-2xl p-5 transition-transform duration-150 hover:-translate-y-0.5">
                  <p className="text-xs font-semibold text-slate-600 dark:text-indigo-300">{t(lang, 'vacationLeave')}</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {vacRem} <span className="text-sm font-normal text-slate-500 dark:text-slate-400">/ {vacTotal}</span>
                  </p>
                  <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 dark:shadow-[0_0_12px_rgba(129,140,248,0.55)]"
                      style={{ width: `${Math.min(100, (vacRem / Math.max(1, vacTotal)) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {t(lang, 'includesCarriedFwd')}: {bal.vacationCarriedForward} {t(lang, 'daysUnit')}
                  </p>
                </div>

                <div className="glass-surface rounded-2xl p-5 transition-transform duration-150 hover:-translate-y-0.5">
                  <p className="text-xs font-semibold text-slate-600 dark:text-amber-300">{t(lang, 'shortLeave')}</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {Math.max(0, rules.shortLeaveMaxPerMonth - shortUsedMonth)}{' '}
                    <span className="text-sm font-normal text-slate-500 dark:text-slate-400">/ {rules.shortLeaveMaxPerMonth}</span>
                  </p>
                  <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 dark:bg-amber-400 dark:shadow-[0_0_12px_rgba(251,191,36,0.55)]"
                      style={{
                        width: `${Math.min(
                          100,
                          (Math.max(0, rules.shortLeaveMaxPerMonth - shortUsedMonth) /
                            Math.max(1, rules.shortLeaveMaxPerMonth)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {t(lang, 'remainingForMonth')
                      .replace('{m}', currentMonth.slice(0, 7))
                      .replace('{mins}', String(rules.shortLeaveMinutes))}
                  </p>
                </div>
              </div>

              {/* Past 5 Years Leave Summary Table (Visible to All Officers on Dashboard) */}
              {(() => {
                const pastYearsDesc = getPastYearsList(new Date().getFullYear(), 5).slice().reverse();
                const pastRows = pastYearsDesc.map((yr) => {
                  const recorded = currentUser.pastBalances?.[String(yr)];
                  const b = recorded || getDefaultPastYearBalance(yr, currentUser.appointmentType, rules);
                  const cRem = Math.max(0, Number(b.casualAllocated || 0) - Number(b.casualUsed || 0));
                  const vRem = Math.max(0, Number(b.vacationAllocated || 0) - Number(b.vacationUsed || 0));
                  return {
                    yr,
                    recorded: Boolean(recorded),
                    casualAllocated: Number(b.casualAllocated || 0),
                    casualUsed: Number(b.casualUsed || 0),
                    casualRem: cRem,
                    vacationAllocated: Number(b.vacationAllocated || 0),
                    vacationUsed: Number(b.vacationUsed || 0),
                    vacationRem: vRem,
                  };
                });
                const totalCasUsed = pastRows.reduce((s, x) => s + x.casualUsed, 0);
                const totalCasRem = pastRows.reduce((s, x) => s + x.casualRem, 0);
                const totalVacUsed = pastRows.reduce((s, x) => s + x.vacationUsed, 0);
                const totalVacRem = pastRows.reduce((s, x) => s + x.vacationRem, 0);

                return (
                  <div className="glass-surface rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/12 dark:bg-cyan-500/15 border border-indigo-300/40 dark:border-cyan-400/30 text-indigo-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                          <History className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {t(lang, 'past5YearsDashboardTitle')}
                          </h2>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {t(lang, 'past5YearsDashboardSub')}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-cyan-300">
                        {pastYearsDesc[pastYearsDesc.length - 1]} – {pastYearsDesc[0]}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <th className="py-2.5 px-4">{t(lang, 'yearLabel')}</th>
                            <th className="py-2.5 px-4 text-right">{t(lang, 'casualLeave')} ({t(lang, 'allocatedLabel')})</th>
                            <th className="py-2.5 px-4 text-right">{t(lang, 'casualLeave')} ({t(lang, 'usedDaysLabel')})</th>
                            <th className="py-2.5 px-4 text-right">{t(lang, 'casualLeave')} ({t(lang, 'remainingLabel')})</th>
                            <th className="py-2.5 px-4 text-right">{t(lang, 'vacationLeave')} ({t(lang, 'allocatedLabel')})</th>
                            <th className="py-2.5 px-4 text-right">{t(lang, 'vacationLeave')} ({t(lang, 'usedDaysLabel')})</th>
                            <th className="py-2.5 px-4 text-right">{t(lang, 'vacationLeave')} ({t(lang, 'remainingLabel')})</th>
                            <th className="py-2.5 px-4 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60 dark:divide-white/10 text-xs">
                          {pastRows.map((row) => (
                            <tr key={row.yr} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                              <td className="py-2.5 px-4 font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                                {row.yr}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {row.casualAllocated}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                {row.casualUsed}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-sky-700 dark:text-cyan-300">
                                {row.casualRem}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {row.vacationAllocated}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                {row.vacationUsed}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-300">
                                {row.vacationRem}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <span
                                  className={
                                    row.recorded
                                      ? 'font-medium text-emerald-700 dark:text-emerald-300'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }
                                >
                                  {row.recorded ? t(lang, 'recordedLabel') : t(lang, 'entitlementLabel')}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-slate-200/80 dark:border-white/15 bg-slate-50/80 dark:bg-slate-900/70 text-xs font-semibold text-slate-900 dark:text-white">
                            <td className="py-2.5 px-4">5-Year Total</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">—</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">{totalCasUsed}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-sky-700 dark:text-cyan-300">{totalCasRem}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">—</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">{totalVacUsed}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-300">{totalVacRem}</td>
                            <td className="py-2.5 px-4 text-right text-slate-500 dark:text-slate-400">—</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Monthly Leave Calendar for All Users (Current & Prior Months) */}
              <DashboardLeaveCalendar
                requests={requests}
                holidays={holidays}
                currentUser={currentUser}
                lang={lang}
                officeId={officeId}
                districtId={districtId}
              />

              {/* Live Annual Leave Chart */}
              <AnnualLeaveChart requests={requests} currentUser={currentUser} lang={lang} />

              {/* Central Leave Activity & Right Frosted Context Pane */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 glass-surface rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t(lang, 'recentPersonalLeaves')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveView('my-leaves')}
                      className="text-xs font-medium text-[#1E3A5F] dark:text-cyan-300 hover:underline"
                    >
                      {t(lang, 'viewAll')}
                    </button>
                  </div>
                  {myRequests.length === 0 ? (
                    <div className="p-10 text-center">
                      <p className="text-sm text-slate-600 dark:text-slate-300">{t(lang, 'noLeavesYet')}</p>
                      <button
                        type="button"
                        onClick={() => setShowApplyModal(true)}
                        className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all shadow-sm"
                      >
                        {t(lang, 'applyLeave')}
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200/60 dark:divide-white/10">
                      {myRequests.slice(0, 5).map((r) => {
                        const canEditPendingOfficers =
                          r.userId === currentUser.id &&
                          r.status === 'PENDING' &&
                          !(r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt)) &&
                          !r.recommendedAt &&
                          !r.reviewedAt;
                        return (
                          <div key={r.id} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                            <div className="space-y-1">
                              <p className="text-sm font-medium text-slate-900 dark:text-white">
                                {getLeaveTypeLabel(r.leaveType, lang)} ·{' '}
                                <span className="font-mono text-xs text-slate-600 dark:text-cyan-300">{r.refNumber}</span>
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                                {r.startDate} → {r.endDate} · {r.workingDays} {t(lang, 'daysUnit')}
                                {r.returnToServiceDate ? ` · Return: ${r.returnToServiceDate}` : ''}
                              </p>
                              {renderWorkflowTracker(r)}
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              {renderStatusLabel(r.status)}
                              {(r.hasDutyLetter || r.dutyLetterName || r.dutyLetterDataUrl) && (
                                <button
                                  type="button"
                                  onClick={() => openLetterModal(r, 'duty')}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-cyan-300 hover:underline"
                                  title={r.dutyLetterName || t(lang, 'viewDutyLetter')}
                                >
                                  <Paperclip className="w-3 h-3" />
                                  <span>{t(lang, 'viewDutyLetter')}</span>
                                </button>
                              )}
                              {(r.hasMedicalLetter || r.medicalLetterName || r.medicalLetterDataUrl) && (
                                <button
                                  type="button"
                                  onClick={() => openLetterModal(r, 'medical')}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
                                  title={r.medicalLetterName || t(lang, 'viewMedicalLetter')}
                                >
                                  <Paperclip className="w-3 h-3" />
                                  <span>{t(lang, 'viewMedicalLetter')}</span>
                                </button>
                              )}
                              {canEditPendingOfficers && (
                                <button
                                  type="button"
                                  onClick={() => openEditOfficersModal(r)}
                                  title={t(lang, 'editOfficersLockedNote')}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{t(lang, 'editOfficersBtn')}</span>
                                </button>
                              )}
                              {(r.status === 'PENDING' || r.status === 'RECOMMENDED') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReverseReason('');
                                    setReverseModal(r);
                                  }}
                                  className="text-xs font-medium text-amber-700 dark:text-amber-300 hover:underline"
                                >
                                  {t(lang, 'reverseLeave')}
                                </button>
                              )}
                              {r.status === 'APPROVED' && (
                                <button
                                  type="button"
                                  onClick={() => setAdviceRequest(r)}
                                  className="text-xs font-medium text-[#1E3A5F] dark:text-cyan-300 hover:underline"
                                >
                                  {t(lang, 'printAdvice')}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 space-y-6">
                  <div className="glass-surface rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {t(lang, 'coveringDutiesTitle')}
                      </h2>
                    </div>
                    {coveringForRequests.length === 0 ? (
                      <p className="p-6 text-xs text-slate-600 dark:text-slate-300">
                        {t(lang, 'noCoveringDuties')}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/60 dark:divide-white/10">
                        {coveringForRequests.slice(0, 6).map((r) => {
                          const coverDone = r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt);
                          const canAcceptCover =
                            !coverDone && (r.status === 'PENDING' || r.status === 'RECOMMENDED');
                          return (
                            <div key={r.id} className="px-6 py-3.5 text-xs space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-slate-900 dark:text-white">{r.employeeName}</span>
                                <span className="font-mono text-[11px] text-slate-500 dark:text-cyan-300">{r.refNumber}</span>
                              </div>
                              <div className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                                {r.startDate} → {r.endDate} · {trText(r.division, lang)}
                              </div>
                              {renderWorkflowTracker(r)}
                              <div className="flex items-center justify-between gap-2 pt-1">
                                {renderStatusLabel(r.status)}
                                {canAcceptCover ? (
                                  <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => handleAcceptCoverDuty(r)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md shadow-sm disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>{t(lang, 'acceptCoverDuty')}</span>
                                  </button>
                                ) : coverDone ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{t(lang, 'coverAccepted')}</span>
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="glass-surface rounded-2xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {t(lang, 'upcomingHolidaysTitle')}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveView('calendar')}
                        className="text-xs font-medium text-[#1E3A5F] dark:text-cyan-300 hover:underline"
                      >
                        {t(lang, 'fullList')}
                      </button>
                    </div>
                    <div className="divide-y divide-slate-200/60 dark:divide-white/10">
                      {holidays
                        .filter((h) => h.date >= currentMonth)
                        .slice(0, 3)
                        .map((h) => (
                          <div key={h.id} className="px-6 py-3 flex items-center justify-between gap-3 text-xs">
                            <span className="font-medium text-slate-900 dark:text-white truncate">
                              {getLocalizedHolidayName(h, lang)}
                            </span>
                            <span className="font-mono tabular-nums text-slate-600 dark:text-cyan-300 shrink-0">
                              {h.date}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>

              {(currentUser.role === 'SYSTEM_ADMIN' ||
                currentUser.role === 'LEAVE_OFFICER' ||
                currentUser.role === 'SUPER_ADMIN') && (
                <div className="glass-surface rounded-2xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-sky-500/15 dark:bg-cyan-500/20 border border-sky-400/30 dark:border-cyan-400/35 text-sky-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                        <History className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          {lang === 'si'
                            ? 'පරිශීලක, නිවාඩු නිලධාරී සහ පද්ධති පරිපාලක විගණන වාර්තා (Audit Activity)'
                            : 'Staff, Leave Officer & System Admin Audit Activity'}
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'si'
                            ? 'පද්ධතියේ සිදුවූ පිවිසුම්, නිවාඩු අයදුම් සහ අනුමත කිරීම් පිළිබඳ නවතම විස්තර.'
                            : 'Live trail of User, Leave Officer, and System Admin actions across the portal.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 p-1 bg-slate-100/80 dark:bg-slate-900/75 border border-white/70 dark:border-white/15 rounded-lg">
                        {(
                          [
                            { id: 'ALL', label: lang === 'si' ? 'සියල්ල' : 'All' },
                            { id: 'USER', label: 'User' },
                            { id: 'LEAVE_OFFICER', label: 'Leave Officer' },
                            { id: 'SYSTEM_ADMIN', label: 'System Admin' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDashboardAuditRoleFilter(opt.id)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                              dashboardAuditRoleFilter === opt.id
                                ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveView('admin')}
                        className="text-xs font-medium text-[#1E3A5F] dark:text-cyan-300 hover:underline px-2 py-1"
                      >
                        {lang === 'si' ? 'සම්පූර්ණ ලේඛනය' : 'Full Register'}
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const visibleAudit = auditLogs
                      .filter((log) => {
                        if (
                          currentUser.role !== 'SUPER_ADMIN' &&
                          log.actorRole !== 'USER' &&
                          log.actorRole !== 'LEAVE_OFFICER' &&
                          log.actorRole !== 'SYSTEM_ADMIN'
                        ) {
                          return false;
                        }
                        if (
                          dashboardAuditRoleFilter !== 'ALL' &&
                          log.actorRole !== dashboardAuditRoleFilter
                        ) {
                          return false;
                        }
                        return true;
                      })
                      .slice(0, 20);

                    if (visibleAudit.length === 0) {
                      return (
                        <p className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                          {lang === 'si'
                            ? 'තෝරාගත් කාණ්ඩය සඳහා විගණන සටහන් නොමැත.'
                            : 'No audit events recorded for the selected role filter.'}
                        </p>
                      );
                    }

                    return (
                      <div className="overflow-x-auto max-h-96 overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200/70 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                              <th className="px-4 py-2.5 font-semibold">Officer / Role</th>
                              <th className="px-4 py-2.5 font-semibold">Action</th>
                              <th className="px-4 py-2.5 font-semibold">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                            {visibleAudit.map((log) => (
                              <tr
                                key={log.id}
                                className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors"
                              >
                                <td className="px-4 py-2.5 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {new Date(log.timestamp).toLocaleString()}
                                </td>
                                <td className="px-4 py-2.5 whitespace-nowrap">
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {log.actorName}
                                  </span>{' '}
                                  <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-cyan-300 border border-slate-200/70 dark:border-white/10">
                                    {log.actorRole}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-[#1E3A5F] dark:text-cyan-300 whitespace-nowrap">
                                  {log.action}
                                </td>
                                <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">
                                  {log.details}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {(activeView === 'my-leaves' || activeView === 'approvals') && (
            <div className="glass-surface rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {activeView === 'my-leaves' ? t(lang, 'myLeaves') : t(lang, 'approvalsQueue')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeView === 'approvals'
                      ? `Leave Officer can approve standard leave up to ${rules.leaveOfficerApprovalCapDays} working days; Special/Extended leave requires Divisional Secretary final sanction.`
                      : 'Track application progress, cancel pending requests, or print official Leave Advice.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder={t(lang, 'searchPlaceholder')}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 text-xs rounded-lg glass-input"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100/80 dark:bg-slate-900/75 border border-white/70 dark:border-white/15 rounded-lg">
                    {(['ALL', 'PENDING', 'RECOMMENDED', 'APPROVED', 'REVERSED', 'REJECTED'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          statusFilter === st
                            ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                        }`}
                      >
                        {st === 'ALL' ? t(lang, 'allFilter') : t(lang, st.toLowerCase())}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => exportCsv(filteredRequests)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/15 rounded-lg whitespace-nowrap transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t(lang, 'exportCsv')}</span>
                  </button>
                </div>
              </div>

              {filteredRequests.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t(lang, 'noMatchingRecords')}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <th className="py-3 px-4">Reference &amp; Officer</th>
                        <th className="py-3 px-4">Leave Type &amp; Period</th>
                        <th className="py-3 px-4 text-right">{t(lang, 'workingDays')}</th>
                        <th className="py-3 px-4">Acting / Recommend / Approve</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-sm">
                      {filteredRequests.map((r) => {
                        const isDesignatedCover = r.coveringOfficerId === currentUser.id;
                        const isDesignatedRecommender = r.recommendOfficerId === currentUser.id;
                        const isDesignatedApprover = r.approveOfficerId === currentUser.id;
                        const coverDone = !r.coveringOfficerId || r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt);
                        const recDone = !r.recommendOfficerId || r.status === 'RECOMMENDED' || Boolean(r.recommendedAt);
                        const canAcceptCoverInQueue =
                          isDesignatedCover &&
                          !coverDone &&
                          (r.status === 'PENDING' || r.status === 'RECOMMENDED');

                        const isDsAccount = isDivisionalSecretaryAccount(currentUser);
                        const canAct =
                          activeView === 'approvals' &&
                          (r.status === 'PENDING' || r.status === 'RECOMMENDED') &&
                          (r.userId !== currentUser.id || currentUser.role === 'SUPER_ADMIN') &&
                          (isLeaveInOfficerScope(r) || isDesignatedRecommender || isDesignatedApprover || isDsAccount);
                        const needsSuper = r.requiresSuperAdmin && r.leaveType !== 'LIEU';
                        const canRecommendAction =
                          r.status === 'PENDING' &&
                          ((needsSuper && !isDsAccount) || isDesignatedRecommender);
                        const canApproveDirectly =
                          isDsAccount ||
                          (!needsSuper && (currentUser.role === 'LEAVE_OFFICER' || isDesignatedApprover));
                        const canEditLeave =
                          activeView === 'approvals' &&
                          (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED') &&
                          currentUser.role === 'LEAVE_OFFICER' &&
                          isLeaveInOfficerScope(r);
                        const canApplicantEditOfficers =
                          r.userId === currentUser.id &&
                          r.status === 'PENDING' &&
                          !(r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt)) &&
                          !r.recommendedAt &&
                          !r.reviewedAt;
                        const applicantAvatar =
                          r.userId === currentUser.id
                            ? currentUser.avatarUrl
                            : coveringOptions.find((c) => c.id === r.userId)?.avatarUrl ||
                              allUsers.find((u) => u.id === r.userId)?.avatarUrl;

                        return (
                          <tr key={r.id} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <StaffAvatar name={r.employeeName} avatarUrl={applicantAvatar} size="sm" />
                                <div>
                                  <div className="font-mono text-xs font-semibold text-slate-900 dark:text-cyan-300">{r.refNumber}</div>
                                  <div className="text-xs font-medium text-slate-800 dark:text-white">
                                    {r.employeeName}{' '}
                                    {r.employeeCode ? (
                                      <span className="font-mono text-slate-500 dark:text-cyan-300/90">({r.employeeCode})</span>
                                    ) : null}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400">
                                    {trText(r.designation, lang)} · {trText(r.division, lang)}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                {getLeaveTypeLabel(r.leaveType, lang)}
                                {(r.leaveType === 'FOREIGN' || r.leaveType === 'LOCAL') && r.balanceImpact
                                  ? ` · ${r.balanceImpact === 'NO_PAY' ? 'No-Pay' : 'Vacation'}`
                                  : ''}
                                {r.leaveType === 'LAPSED' && r.lapsedSourceYear
                                  ? ` · ${r.lapsedSourceYear} Bal`
                                  : ''}
                                {r.requiresSuperAdmin ? ' · DS Sanction' : ''}
                                {r.isManualEntry ? ' · Manual' : ''}
                                {r.correctedAt ? ' · Amended' : ''}
                              </div>
                              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-300">
                                {r.startDate} → {r.endDate}
                                {r.returnToServiceDate ? ` (Ret: ${r.returnToServiceDate})` : ''}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs" title={trText(r.reason, lang)}>
                                {trText(r.reason, lang)}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                              {r.durationMonths !== undefined && r.durationMonths > 0
                                ? `${r.durationMonths}m ${r.durationDays || 0}d (${r.workingDays}d)`
                                : r.workingDays}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                              {renderWorkflowTracker(r)}
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                                <div>
                                  <span className="text-slate-400">Act:</span> {r.coveringOfficerName || '—'}
                                  {r.coveringOfficerId && (
                                    <span className={`ml-1 font-semibold ${coverDone ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'}`}>
                                      ({coverDone ? '✓ Accepted' : 'Pending'})
                                    </span>
                                  )}
                                </div>
                                {r.recommendOfficerName && (
                                  <div>
                                    <span className="text-slate-400">Rec:</span> {r.recommendOfficerName}
                                  </div>
                                )}
                                {r.approveOfficerName && (
                                  <div>
                                    <span className="text-slate-400">App:</span> {r.approveOfficerName}
                                  </div>
                                )}
                                {(r.hasDutyLetter || r.dutyLetterName || r.dutyLetterDataUrl) && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => openLetterModal(r, 'duty')}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-cyan-300 hover:underline"
                                      title={r.dutyLetterName || t(lang, 'viewDutyLetter')}
                                    >
                                      <Paperclip className="w-3 h-3 shrink-0" />
                                      <span className="truncate max-w-[160px]">
                                        {r.dutyLetterName || t(lang, 'dutyLetterAttached')}
                                      </span>
                                    </button>
                                  </div>
                                )}
                                {(r.hasMedicalLetter || r.medicalLetterName || r.medicalLetterDataUrl) && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => openLetterModal(r, 'medical')}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
                                      title={r.medicalLetterName || t(lang, 'viewMedicalLetter')}
                                    >
                                      <Paperclip className="w-3 h-3 shrink-0" />
                                      <span className="truncate max-w-[160px]">
                                        {r.medicalLetterName || t(lang, 'medicalLetterAttached')}
                                      </span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4">{renderStatusLabel(r.status)}</td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              {r.status === 'APPROVED' && (
                                <button
                                  type="button"
                                  onClick={() => setAdviceRequest(r)}
                                  className="text-xs font-medium text-[#1E3A5F] dark:text-cyan-300 hover:underline"
                                >
                                  {t(lang, 'adviceLabel')}
                                </button>
                              )}
                              {canEditLeave && (
                                <button
                                  type="button"
                                  onClick={() => openCorrectModal(r)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline"
                                  title="Edit dates, leave type, days, or lapsed source year"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{r.status === 'APPROVED' ? t(lang, 'correctLabel') : t(lang, 'editLeaveBtn')}</span>
                                </button>
                              )}
                              {canApplicantEditOfficers && (
                                <button
                                  type="button"
                                  onClick={() => openEditOfficersModal(r)}
                                  title={t(lang, 'editOfficersLockedNote')}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{t(lang, 'editOfficersBtn')}</span>
                                </button>
                              )}
                              {r.userId === currentUser.id &&
                                (r.status === 'PENDING' || r.status === 'RECOMMENDED') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReverseReason('');
                                      setReverseModal(r);
                                    }}
                                    className="text-xs font-medium text-amber-700 dark:text-amber-300 hover:underline"
                                  >
                                    {t(lang, 'reverseShort')}
                                  </button>
                                )}
                              {canAcceptCoverInQueue && (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => handleAcceptCoverDuty(r)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 border border-emerald-200/80 dark:border-emerald-400/30 rounded-md disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{t(lang, 'acceptCoverDuty')}</span>
                                </button>
                              )}
                              {canAct && (
                                <>
                                  {canRecommendAction && (
                                    <button
                                      type="button"
                                      disabled={!coverDone || actionBusy}
                                      title={!coverDone ? t(lang, 'waitingCoverLock') : undefined}
                                      onClick={() => openReviewModalFor(r, 'RECOMMEND')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200/80 dark:border-sky-400/30 rounded-md disabled:opacity-45 disabled:cursor-not-allowed"
                                    >
                                      {!coverDone && <Lock className="w-3 h-3" />}
                                      <span>{t(lang, 'recommend')}</span>
                                    </button>
                                  )}
                                  {canApproveDirectly && (
                                    <button
                                      type="button"
                                      disabled={!coverDone || !recDone || actionBusy}
                                      title={
                                        !coverDone
                                          ? t(lang, 'waitingCoverLock')
                                          : !recDone
                                            ? t(lang, 'waitingRecLock')
                                            : undefined
                                      }
                                      onClick={() => openReviewModalFor(r, 'APPROVE')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-400/30 rounded-md disabled:opacity-45 disabled:cursor-not-allowed"
                                    >
                                      {(!coverDone || !recDone) && <Lock className="w-3 h-3" />}
                                      <span>{t(lang, 'approve')}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openReviewModalFor(r, 'REJECT')}
                                    className="px-2.5 py-1 text-xs font-medium text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/60 border border-red-200/80 dark:border-red-400/30 rounded-md"
                                  >
                                    {t(lang, 'reject')}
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
              )}
            </div>
          )}

          {activeView === 'calendar' && (
            <div className="space-y-6">
              <DashboardLeaveCalendar
                requests={requests}
                holidays={holidays}
                currentUser={currentUser}
                lang={lang}
                officeId={officeId}
                districtId={districtId}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                <div className="lg:col-span-7 glass-surface rounded-2xl overflow-hidden">
                  <div className="px-4 sm:px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {t(lang, 'holidayListTitle')}{' '}
                        {holidayYearFilter === 'ALL' ? '(2026–2027)' : `(${holidayYearFilter})`}
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {t(lang, 'holidayListSub')}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900/75 border border-white/70 dark:border-white/15">
                      {(['ALL', '2027', '2026'] as const).map((yrOpt) => (
                        <button
                          key={yrOpt}
                          type="button"
                          onClick={() => setHolidayYearFilter(yrOpt)}
                          className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors ${
                            holidayYearFilter === yrOpt
                              ? 'bg-white dark:bg-cyan-500/25 text-slate-900 dark:text-cyan-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {yrOpt === 'ALL' ? pickLang(lang, 'All', 'සියල්ල', 'அனைத்தும்') : yrOpt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="divide-y divide-slate-200/60 dark:divide-white/10 max-h-[560px] overflow-y-auto">
                    {holidays
                      .filter((h) => holidayYearFilter === 'ALL' || h.date.startsWith(`${holidayYearFilter}-`))
                      .map((h) => (
                        <div key={h.id} className="px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white">{getLocalizedHolidayName(h, lang)}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {lang === 'en' ? h.nameSi : h.name}
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums text-xs shrink-0">
                            <span className="font-semibold text-slate-900 dark:text-cyan-300">{h.date}</span>
                            <span className="block text-slate-500 dark:text-slate-400">{h.category}</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="lg:col-span-5 glass-surface rounded-2xl overflow-hidden h-fit">
                  <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {t(lang, 'approvedAbsencesTitle')}
                    </h2>
                  </div>
                  <div className="divide-y divide-slate-200/60 dark:divide-white/10 max-h-[560px] overflow-y-auto">
                    {requests.filter((r) => r.status === 'APPROVED').length === 0 ? (
                      <p className="p-6 text-xs text-slate-500 dark:text-slate-400">{t(lang, 'noApprovedAbsences')}</p>
                    ) : (
                      requests
                        .filter((r) => r.status === 'APPROVED')
                        .slice(0, 20)
                        .map((r) => (
                          <div key={r.id} className="px-6 py-3 text-xs space-y-1">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {r.employeeName} · <span className="font-normal text-slate-500 dark:text-slate-400">{trText(r.division, lang)}</span>
                            </div>
                            <div className="font-mono tabular-nums text-slate-600 dark:text-cyan-300">
                              {r.startDate} → {r.endDate} ({r.workingDays}d {getLeaveTypeLabel(r.leaveType, lang)})
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeView === 'field-duty' && (
            <FieldDutyPortal
              currentUser={currentUser}
              fieldDuties={fieldDuties}
              general177Claims={general177Claims}
              attendanceRecords={attendanceRecords}
              missedFingerprintAcks={missedFingerprintAcks}
              leaveRequests={requests}
              holidays={holidays}
              rules={rules}
              coveringOptions={coveringOptions}
              allUsers={allUsers}
              lang={lang}
              isPortalLocalMode={isPortalLocalMode || !getAuthToken()}
              onRefresh={() => loadWorkspaceData()}
            />
          )}

          {activeView === 'admin' && isReviewer && (
            <div className="space-y-4">
              {isAdmin && (
                <div className="rounded-2xl border border-rose-300/80 dark:border-rose-700/60 bg-rose-50/80 dark:bg-rose-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 text-xs">
                    <p className="font-extrabold text-rose-900 dark:text-rose-100 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      {pickLang(
                        lang,
                        '2027/01/01 නව ආරම්භය — පැරණි නිවාඩු සහ ක්ෂේත්‍ර රාජකාරි දත්ත මකා දැමීම',
                        '2027/01/01 Fresh Start — Clear Pre-2027 Leave & Field Duty Data',
                        '2027/01/01 புதிய ஆரம்பம் — பழைய விடுமுறை & களப்பணி தரவு நீக்கம்'
                      )}
                    </p>
                    <p className="text-[11px] text-rose-800/85 dark:text-rose-200/80">
                      {pickLang(
                        lang,
                        `2027-01-01 දිනට පෙර ඇති නිවාඩු (${requests.filter((r) => (r.startDate || '').slice(0, 10) < '2027-01-01').length}) සහ ක්ෂේත්‍ර රාජකාරි (${fieldDuties.filter((f) => (f.dutyDate || '').slice(0, 10) < '2027-01-01').length}) Firestore තුළින් ස්ථිරවම ඉවත් කර 2027/01/01 සිට නව දත්ත සටහන් කිරීම ආරම්භ කරන්න.`,
                        `Found ${requests.filter((r) => (r.startDate || '').slice(0, 10) < '2027-01-01').length} leave request(s) and ${fieldDuties.filter((f) => (f.dutyDate || '').slice(0, 10) < '2027-01-01').length} field duty record(s) dated before 2027-01-01.`,
                        `2027-01-01-க்கு முந்தைய விடுமுறை (${requests.filter((r) => (r.startDate || '').slice(0, 10) < '2027-01-01').length}) மற்றும் களப்பணி (${fieldDuties.filter((f) => (f.dutyDate || '').slice(0, 10) < '2027-01-01').length}) பதிவுகள்.`
                      )}
                    </p>
                    {purgeMessage && (
                      <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 pt-1">
                        {purgeMessage}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={purgeBusy}
                    onClick={() => setPurgeConfirmOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {pickLang(
                        lang,
                        '2027ට පෙර දත්ත මකන්න',
                        'Clear Pre-2027 Data',
                        '2027-க்கு முந்தைய தரவை நீக்கு'
                      )}
                    </span>
                  </button>
                </div>
              )}

              {purgeConfirmOpen && (
                <div className="fixed inset-0 z-[140] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 p-5 shadow-2xl space-y-4">
                    <h3 className="text-sm font-extrabold text-rose-900 dark:text-rose-100">
                      {pickLang(
                        lang,
                        '2027/01/01 ට පෙර සියලු නිවාඩු සහ ක්ෂේත්‍ර රාජකාරි දත්ත මකා දමන්නද?',
                        'Permanently delete all pre-2027 Leave & Field Duty records?',
                        '2027-க்கு முந்தைய விடுமுறை & களப்பணி தரவுகளை நிரந்தரமாக நீக்கவா?'
                      )}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {pickLang(
                        lang,
                        'මෙම ක්‍රියාව ආපසු හැරවිය නොහැක. කාර්යාලයේ 2027-01-01 දිනට පෙර ඇති සියලු නිවාඩු අයදුම්පත් සහ ක්ෂේත්‍ර රාජකාරි වාර්තා Firestore දත්ත ගබඩාවෙන් මකා දැමේ. අවශ්‍ය නම් පළමුව Excel backup එකක් බාගත කරගන්න.',
                        'This action cannot be undone. All Leave Requests and Field Duty entries dated before 2027-01-01 in this office will be permanently deleted from Firestore. Download an Excel backup first if needed.',
                        'இந்தச் செயலைத் திரும்பப் பெற முடியாது. தேவைப்பட்டால் முதலில் Excel காப்புப் பிரதியை பதிவிறக்கவும்.'
                      )}
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={purgeBusy}
                        onClick={() => setPurgeConfirmOpen(false)}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {pickLang(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                      </button>
                      <button
                        type="button"
                        disabled={purgeBusy}
                        onClick={async () => {
                          setPurgeBusy(true);
                          setPurgeMessage('');
                          try {
                            const res = await apiRequest<{
                              ok: boolean;
                              deletedLeaves: number;
                              deletedFieldDuties: number;
                            }>('/api/admin/purge-pre-2027', { method: 'POST' });
                            setPurgeMessage(
                              pickLang(
                                lang,
                                `සාර්ථකව මකා දමන ලදී: නිවාඩු ${res.deletedLeaves}, ක්ෂේත්‍ර රාජකාරි ${res.deletedFieldDuties}.`,
                                `Deleted ${res.deletedLeaves} leave request(s) and ${res.deletedFieldDuties} field duty record(s).`,
                                `நீக்கப்பட்டது: விடுமுறை ${res.deletedLeaves}, களப்பணி ${res.deletedFieldDuties}.`
                              )
                            );
                            setPurgeConfirmOpen(false);
                            loadWorkspaceData();
                          } catch (err) {
                            setPurgeMessage(
                              err instanceof Error ? err.message : 'Cleanup failed.'
                            );
                            setPurgeConfirmOpen(false);
                          } finally {
                            setPurgeBusy(false);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {purgeBusy
                          ? pickLang(lang, 'මකමින්...', 'Deleting...', 'நீக்குகிறது...')
                          : pickLang(lang, 'ස්ථිරවම මකන්න', 'Yes, Delete Permanently', 'ஆம், நிரந்தரமாக நீக்கு')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <AdminConsole
                currentUser={currentUser}
                users={allUsers}
                requests={requests}
                fieldDuties={fieldDuties}
                holidays={holidays}
                rules={rules}
                catalogs={catalogs}
                auditLogs={auditLogs}
                lang={lang}
                onRefresh={() => loadWorkspaceData()}
                onAssignStaffBranch={onAssignStaffBranch}
              />
            </div>
          )}

          {activeView === 'apps-script' && isAdmin && (
            <AppsScriptHub
              lang={lang}
              isPortalLocalMode={isPortalLocalMode || !getAuthToken()}
              onDataLoaded={() => loadWorkspaceData()}
            />
          )}

          {activeView === 'security' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Self-Service Officer Profile Card */}
              <div className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/15 dark:bg-cyan-500/20 border border-sky-400/30 dark:border-cyan-400/35 text-sky-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {t(lang, 'profile')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                      {currentUser.role === 'SUPER_ADMIN'
                        ? 'Update your profile, contact details, or login username (no NIC or Staff ID required).'
                        : 'Update your personal officer profile, Staff ID, contact details, or login username.'}
                    </p>
                  </div>
                </div>

                {profFeedback && (
                  <div
                    className={`p-3 rounded-lg border text-xs font-medium ${
                      profFeedback.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                        : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-500/40 text-red-800 dark:text-red-200'
                    }`}
                  >
                    {profFeedback.text}
                  </div>
                )}

                <form onSubmit={handleUpdateProfile} className="space-y-4">
                  {/* Profile Picture Uploader */}
                  <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/55 border border-slate-200/80 dark:border-white/12">
                    <StaffAvatar
                      name={profFullName || currentUser.fullName}
                      avatarUrl={profAvatarUrl}
                      size="lg"
                    />
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Officer Profile Picture (පැතිකඩ ඡායාරූපය)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Visible beside your name when officers nominate Acting, Recommending, or Approving roles (JPG, PNG, or WebP).
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E3A5F] dark:text-cyan-200 bg-white dark:bg-cyan-500/20 hover:bg-sky-50 dark:hover:bg-cyan-500/30 border border-slate-200 dark:border-cyan-400/35 rounded-lg cursor-pointer transition-colors">
                          <Camera className="w-3.5 h-3.5" />
                          <span>{profAvatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleAvatarFileChange}
                            className="hidden"
                          />
                        </label>
                        {profAvatarUrl && (
                          <button
                            type="button"
                            onClick={() => setProfAvatarUrl('')}
                            className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50/90 dark:bg-red-950/40 hover:bg-red-100 border border-red-200/80 dark:border-red-500/35 rounded-lg"
                          >
                            Remove Photo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={profFullName}
                        onChange={(e) => setProfFullName(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                      />
                    </div>
                    {currentUser.role !== 'SUPER_ADMIN' && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                            {t(lang, 'staffId')}
                          </label>
                          <input
                            type="text"
                            required
                            value={profStaffId}
                            onChange={(e) => setProfStaffId(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg glass-input"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                            Fingerprint Machine ID (ඇඟිලි සලකුණු අංකය)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. 104"
                            value={profFingerprintId}
                            onChange={(e) => setProfFingerprintId(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg glass-input"
                          />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Login Username {currentUser.role === 'SUPER_ADMIN' ? '(Required)' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        required={currentUser.role === 'SUPER_ADMIN'}
                        minLength={currentUser.role === 'SUPER_ADMIN' ? 3 : undefined}
                        value={profUsername}
                        placeholder="e.g. ds_matara"
                        onChange={(e) => setProfUsername(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                    {currentUser.role !== 'SUPER_ADMIN' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                          NIC Number
                        </label>
                        <input
                          type="text"
                          required
                          value={profNic}
                          onChange={(e) => setProfNic(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Official Email ({t(lang, 'optionalLabel')})
                      </label>
                      <input
                        type="email"
                        placeholder={t(lang, 'optionalLabel')}
                        value={profEmail}
                        onChange={(e) => setProfEmail(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Designation</label>
                      <input
                        type="text"
                        required
                        list="profile-designations-list"
                        value={profDesignation}
                        onChange={(e) => setProfDesignation(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Division</label>
                      <select
                        value={profDivision}
                        onChange={(e) => setProfDivision(e.target.value as DivisionName)}
                        className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                      >
                        {catalogs.divisions.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    {currentUser.role !== 'SUPER_ADMIN' &&
                      (/samurdhi|grama|praja|community|field/i.test(profDesignation) ||
                        profDivision === 'Field & Grama Niladhari' ||
                        profDivision === 'Samurdhi Development' ||
                        Boolean(profWorkStation)) && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                            {pickLang(lang, 'Work Station', 'සේවා ස්ථානය')}
                          </label>
                          <select
                            value={profWorkStation}
                            onChange={(e) => setProfWorkStation(e.target.value as WorkStationType | '')}
                            className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                          >
                            <option value="">{pickLang(lang, 'Auto by Designation', 'තනතුර අනුව ස්වයංක්‍රීය')}</option>
                            <option value="OFFICE">{pickLang(lang, 'Office-Based (කාර්යාලගත — No GN Wasam)', 'කාර්යාලගත (ග්‍රා.නි. වසමක් අවශ්‍ය නොවේ)')}</option>
                            <option value="GN_WASAM">{pickLang(lang, 'GN Wasam Field Officer (ග්‍රා.නි. වසම්)', 'ග්‍රා.නි. වසම් සේවා')}</option>
                          </select>
                        </div>
                      )}
                    {(requiresGnDivision(profDesignation, profDivision, profWorkStation || undefined) || profGnDivision) && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-sky-800 dark:text-cyan-300 mb-1">
                          {t(lang, 'gnDivisionLabel')}
                        </label>
                        <input
                          type="text"
                          required={requiresGnDivision(profDesignation, profDivision, profWorkStation || undefined)}
                          list="profile-gn-divisions-list"
                          placeholder="Select or type Grama Niladhari Division..."
                          value={profGnDivision}
                          onChange={(e) => setProfGnDivision(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                        />
                      </div>
                    )}
                    <datalist id="profile-designations-list">
                      {catalogs.designations.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                    <datalist id="profile-gn-divisions-list">
                      {catalogs.gnDivisions.map((g) => (
                        <option key={g} value={g} />
                      ))}
                    </datalist>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Contact Phone</label>
                      <input
                        type="text"
                        placeholder="07X-XXXXXXX"
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        {t(lang, 'appointmentDateLabel')}
                      </label>
                      <input
                        type="date"
                        value={profAppointmentDate}
                        onChange={(e) => setProfAppointmentDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg glass-input"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {t(lang, 'appointmentDateManagedNote')}
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Residential Address</label>
                    <input
                      type="text"
                      placeholder="Address in Sri Lanka"
                      value={profAddress}
                      onChange={(e) => setProfAddress(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={profBusy}
                      className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all shadow-sm disabled:opacity-60"
                    >
                      {profBusy ? t(lang, 'savingBtn') : t(lang, 'saveProfileBtn')}
                    </button>
                  </div>
                </form>
              </div>

              {/* Password Card */}
              <div className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-5 h-fit">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {t(lang, 'pwSecurityTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                    {t(lang, 'pwSecuritySub')}
                  </p>
                </div>
                {currentUser.mustChangePassword && (
                  <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-400/40 bg-amber-50/90 dark:bg-amber-950/50 text-xs font-medium text-amber-900 dark:text-amber-200">
                    {lang === 'si'
                      ? 'ඔබ පොදු / තාවකාලික මුරපදයකින් පිවිස ඇත. ආරක්ෂාව සඳහා කරුණාකර දැන් ඔබගේම නව මුරපදයක් සකසන්න.'
                      : 'You signed in with a common temporary password. Please set your personal password now before continuing.'}
                  </div>
                )}
                {pwFeedback && (
                  <div
                    className={`p-3 rounded-lg border text-xs font-medium space-y-2 ${
                      pwFeedback.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                        : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-500/40 text-red-800 dark:text-red-200'
                    }`}
                  >
                    <p>{pwFeedback.text}</p>
                    {pwFeedback.type === 'ok' && !currentUser.mustChangePassword && (
                      <button
                        type="button"
                        onClick={() => setActiveView('dashboard')}
                        className="inline-flex items-center px-3 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md"
                      >
                        {lang === 'si' ? 'Dashboard වෙත යන්න' : 'Go to Dashboard'}
                      </button>
                    )}
                  </div>
                )}
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {t(lang, 'currentPwLabel')}
                    </label>
                    <input
                      type="password"
                      required
                      value={curPassword}
                      onChange={(e) => setCurPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {t(lang, 'newPwLabel')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {t(lang, 'confirmPwLabel')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all shadow-sm dark:shadow-[0_0_20px_-4px_rgba(34,211,238,0.4)]"
                  >
                    {t(lang, 'updatePasswordBtn')}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Full-Width Notifications Sheet (prevents viewport clipping) */}
      {showNotifications && (
        <div className="sm:hidden fixed inset-0 z-50 no-print">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            onClick={() => setShowNotifications(false)}
          />
          <div className="fixed inset-x-3 top-20 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-white/90 dark:border-cyan-400/30 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
              <span className="font-display text-xs font-bold text-slate-900 dark:text-white">
                {t(lang, 'notifications')} ({notifications.length})
              </span>
              <button
                type="button"
                onClick={() => setShowNotifications(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-y-auto divide-y divide-slate-200/60 dark:divide-white/10">
              {notifications.length === 0 ? (
                <p className="p-5 text-xs text-slate-500 dark:text-slate-400 text-center">
                  {t(lang, 'noNotifications')}
                </p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setActiveView(n.targetView);
                      setShowNotifications(false);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-sky-50/70 dark:hover:bg-white/5 transition-colors space-y-0.5"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</div>
                    <div className="text-[11px] font-mono text-slate-600 dark:text-cyan-300">{n.subtitle}</div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showApplyModal && (
        <LeaveApplyModal
          user={currentUser}
          coveringOptions={coveringOptions}
          existingRequests={requests}
          holidays={holidays}
          rules={rules}
          lang={lang}
          onClose={() => setShowApplyModal(false)}
          onSubmitted={(createdRequest) => {
            if (createdRequest) {
              setRequests((prev) => [createdRequest, ...prev.filter((r) => r.id !== createdRequest.id)]);
            }
            void loadWorkspaceData();
          }}
        />
      )}

      {adviceRequest && (
        <LeaveAdviceModal request={adviceRequest} lang={lang} onClose={() => setAdviceRequest(null)} />
      )}

      {showMyPodu190 && (
        <Podu190Modal officer={currentUser} requests={requests} lang={lang} onClose={() => setShowMyPodu190(false)} />
      )}

      {reverseModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-amber-400/30 shadow-2xl rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'reverseLeave')}
              </h3>
              <button
                type="button"
                onClick={() => setReverseModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReverse} className="p-6 space-y-4">
              <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 rounded-xl p-3 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {reverseModal.refNumber} · {reverseModal.leaveType}
                </p>
                <p className="font-mono tabular-nums">
                  {reverseModal.startDate} → {reverseModal.endDate} ({reverseModal.workingDays}d)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Reversing an unapproved request frees those dates and records an entry in the Audit Register.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Reason for Reversal (Recorded in Audit Log)
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  placeholder="e.g. Duty rescheduled / wrong date entered"
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReverseModal(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 border border-white/20 rounded-lg"
                >
                  {actionBusy ? 'Reversing...' : 'Confirm Reverse'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {correctModal && (() => {
        const corrApplicant = allUsers.find((u) => u.id === correctModal.userId);
        const pastYears = getPastYearsList();
        const isSingleDayCorr = corrLeaveType === 'HALF_DAY' || corrLeaveType === 'SHORT_LEAVE';
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print overflow-y-auto">
            <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-indigo-400/30 shadow-2xl rounded-2xl w-full max-w-lg overflow-hidden my-8">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {correctModal.status === 'APPROVED'
                      ? 'Edit / Correct Approved Leave (නිවාඩු නිවැරදි කිරීම)'
                      : 'Edit Submitted Leave Request (නිවාඩු සංස්කරණය)'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {correctModal.refNumber} · {correctModal.employeeName}
                    {correctModal.employeeCode ? ` (${correctModal.employeeCode})` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCorrectModal(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleConfirmCorrect} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Corrected Leave Type
                    </label>
                    <select
                      value={corrLeaveType}
                      onChange={(e) => {
                        const next = e.target.value as LeaveType;
                        setCorrLeaveType(next);
                        const nextEdge: HalfDayEdge = supportsHalfDayEdge(next) ? corrHalfDayEdge : 'NONE';
                        if (!supportsHalfDayEdge(next)) setCorrHalfDayEdge('NONE');
                        const nextSingle = next === 'HALF_DAY' || next === 'SHORT_LEAVE';
                        const nextRet = nextSingle
                          ? corrStartDate
                          : nextEdge !== 'END_MORNING' && corrReturnDate <= corrStartDate
                            ? addCalendarDays(corrStartDate, 1)
                            : corrReturnDate < corrStartDate
                              ? corrStartDate
                              : corrReturnDate;
                        setCorrReturnDate(nextRet);
                        const nextEnd = nextSingle
                          ? corrStartDate
                          : getLastLeaveDateBeforeReturn(corrStartDate, nextRet, next, nextEdge);
                        setCorrEndDate(nextEnd);
                        const d = calculateWorkingDays(
                          corrStartDate,
                          nextEnd,
                          next,
                          holidays,
                          nextEdge,
                          isWeekendHolidayLeaveEligible(corrApplicant)
                        );
                        setCorrWorkingDays(d);
                        const md = splitMonthsAndDays(d);
                        setCorrMonths(md.months);
                        setCorrDays(md.days);
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    >
                      <option value="CASUAL">Casual Leave</option>
                      <option value="VACATION">Vacation Leave</option>
                      <option value="MEDICAL">Medical Leave (වෛද්‍ය / අසනීප නිවාඩු)</option>
                      <option value="LAPSED">Lapsed Vacation (ඉකුත් නිවාඩු)</option>
                      <option value="HALF_PAY">Half Pay Leave (අඩ වැටුප්)</option>
                      <option value="HALF_DAY">Half Day</option>
                      <option value="SHORT_LEAVE">Short Leave</option>
                      <option value="DUTY">Duty Leave</option>
                      <option value="LIEU">Lieu Leave (හිලව්)</option>
                      <option value="LOCAL">Local Leave (දේශීය)</option>
                      <option value="FOREIGN">Foreign Leave (විදේශීය)</option>
                      <option value="MATERNITY">Maternity Leave</option>
                      <option value="PATERNITY">Paternity Leave</option>
                      <option value="NO_PAY">No-Pay Leave</option>
                    </select>
                  </div>
                  {(corrLeaveType === 'FOREIGN' || corrLeaveType === 'LOCAL') && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Deduct From (ශේෂය)
                      </label>
                      <select
                        value={corrBalanceImpact}
                        onChange={(e) => setCorrBalanceImpact(e.target.value as 'VACATION' | 'NO_PAY')}
                        className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                      >
                        <option value="VACATION">Vacation Balance (විවේක නිවාඩු)</option>
                        <option value="NO_PAY">No-Pay (වැටුප් රහිත)</option>
                      </select>
                    </div>
                  )}
                  {usesMonthsAndDaysCorr(corrLeaveType, corrBalanceImpact) ? (
                    <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                          මාස (Months)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={corrMonths}
                          onChange={(e) => {
                            const m = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            setCorrMonths(m);
                            setCorrWorkingDays(Number((m * 30 + corrDays).toFixed(1)));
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
                          value={corrDays}
                          onChange={(e) => {
                            const d = Math.max(0, Number(e.target.value) || 0);
                            setCorrDays(d);
                            setCorrWorkingDays(Number((corrMonths * 30 + d).toFixed(1)));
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
                          value={corrWorkingDays}
                          onChange={(e) => setCorrWorkingDays(Number(e.target.value))}
                          className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Corrected Working Days
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={1825}
                        required
                        value={corrWorkingDays}
                        onChange={(e) => setCorrWorkingDays(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      From Date
                    </label>
                    <input
                      type="date"
                      required
                      value={corrStartDate}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCorrStartDate(v);
                        const nextRet = isSingleDayCorr
                          ? v
                          : corrHalfDayEdge !== 'END_MORNING' && corrReturnDate <= v
                            ? addCalendarDays(v, 1)
                            : corrReturnDate < v
                              ? v
                              : corrReturnDate;
                        setCorrReturnDate(nextRet);
                        const end = isSingleDayCorr
                          ? v
                          : getLastLeaveDateBeforeReturn(v, nextRet, corrLeaveType, corrHalfDayEdge);
                        setCorrEndDate(end);
                        const d = calculateWorkingDays(
                          v,
                          end,
                          corrLeaveType,
                          holidays,
                          corrHalfDayEdge,
                          isWeekendHolidayLeaveEligible(corrApplicant)
                        );
                        setCorrWorkingDays(d);
                        const md = splitMonthsAndDays(d);
                        setCorrMonths(md.months);
                        setCorrDays(md.days);
                      }}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {t(lang, 'returnToServiceDate')}
                    </label>
                    <input
                      type="date"
                      required
                      disabled={isSingleDayCorr}
                      min={
                        isSingleDayCorr || corrHalfDayEdge === 'END_MORNING'
                          ? corrStartDate
                          : addCalendarDays(corrStartDate, 1)
                      }
                      value={isSingleDayCorr ? corrStartDate : corrReturnDate}
                      onChange={(e) => {
                        const v = e.target.value;
                        setCorrReturnDate(v);
                        const end = getLastLeaveDateBeforeReturn(corrStartDate, v, corrLeaveType, corrHalfDayEdge);
                        setCorrEndDate(end);
                        const d = calculateWorkingDays(
                          corrStartDate,
                          end,
                          corrLeaveType,
                          holidays,
                          corrHalfDayEdge,
                          isWeekendHolidayLeaveEligible(corrApplicant)
                        );
                        setCorrWorkingDays(d);
                        const md = splitMonthsAndDays(d);
                        setCorrMonths(md.months);
                        setCorrDays(md.days);
                      }}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input disabled:opacity-60"
                    />
                    {!isSingleDayCorr && corrEndDate && (
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                        {corrHalfDayEdge === 'END_MORNING'
                          ? `Leave ends: ${corrEndDate} Morning Half (reports afternoon)`
                          : `Leave ends: ${corrEndDate} (return date excluded)`}
                      </p>
                    )}
                  </div>
                  {supportsHalfDayEdge(corrLeaveType) && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        {t(lang, 'halfDayEdgeLabel')}
                      </label>
                      <select
                        value={corrHalfDayEdge}
                        onChange={(e) => {
                          const edge = e.target.value as HalfDayEdge;
                          setCorrHalfDayEdge(edge);
                          const nextRet =
                            edge !== 'END_MORNING' && corrStartDate && corrReturnDate <= corrStartDate
                              ? addCalendarDays(corrStartDate, 1)
                              : corrReturnDate;
                          if (nextRet !== corrReturnDate) setCorrReturnDate(nextRet);
                          const nextEnd = getLastLeaveDateBeforeReturn(corrStartDate, nextRet, corrLeaveType, edge);
                          setCorrEndDate(nextEnd);
                          const d = calculateWorkingDays(
                            corrStartDate,
                            nextEnd,
                            corrLeaveType,
                            holidays,
                            edge,
                            isWeekendHolidayLeaveEligible(corrApplicant)
                          );
                          setCorrWorkingDays(d);
                          const md = splitMonthsAndDays(d);
                          setCorrMonths(md.months);
                          setCorrDays(md.days);
                        }}
                        className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                      >
                        <option value="NONE">{t(lang, 'halfDayEdgeNone')}</option>
                        <option value="START_AFTERNOON">{t(lang, 'halfDayEdgeStartAfternoon')}</option>
                        <option value="END_MORNING">{t(lang, 'halfDayEdgeEndMorning')}</option>
                      </select>
                    </div>
                  )}
                </div>

                {corrLeaveType === 'LAPSED' && (
                  <div className="p-3 rounded-xl bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/30 space-y-2.5">
                    <div className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                      Past 5 Years Vacation Leave Balances ({correctModal.employeeName})
                    </div>
                    {corrApplicant && rules && (
                      <div className="overflow-x-auto border border-amber-200/70 dark:border-amber-500/20 rounded-lg">
                        <table className="w-full text-left text-[11px] font-mono">
                          <thead className="bg-amber-100/70 dark:bg-amber-900/40 text-amber-950 dark:text-amber-100">
                            <tr>
                              <th className="py-1 px-2">Year</th>
                              <th className="py-1 px-2 text-right">Alloc</th>
                              <th className="py-1 px-2 text-right">Used</th>
                              <th className="py-1 px-2 text-right">Remaining</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-amber-200/50 dark:divide-amber-500/20 text-slate-800 dark:text-slate-200">
                            {pastYears.map((yr) => {
                              const pb =
                                corrApplicant.pastBalances?.[String(yr)] ||
                                getDefaultPastYearBalance(yr, corrApplicant.appointmentType, rules);
                              const rem = Math.max(0, pb.vacationAllocated - pb.vacationUsed);
                              return (
                                <tr key={yr}>
                                  <td className="py-1 px-2 font-semibold">{yr}</td>
                                  <td className="py-1 px-2 text-right">{pb.vacationAllocated}</td>
                                  <td className="py-1 px-2 text-right">{pb.vacationUsed}</td>
                                  <td className="py-1 px-2 text-right font-bold text-emerald-700 dark:text-emerald-300">
                                    {rem}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Deduct From Past Year (ඉකුත් වර්ෂය)
                      </label>
                      <select
                        value={corrLapsedYear}
                        onChange={(e) => setCorrLapsedYear(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg glass-input"
                      >
                        <option value="">Current Year Vacation (Default)</option>
                        {pastYears.map((yr) => {
                          const pb =
                            corrApplicant && rules
                              ? corrApplicant.pastBalances?.[String(yr)] ||
                                getDefaultPastYearBalance(yr, corrApplicant.appointmentType, rules)
                              : null;
                          const rem = pb ? Math.max(0, pb.vacationAllocated - pb.vacationUsed) : null;
                          return (
                            <option key={yr} value={String(yr)}>
                              {yr} Vacation Balance{rem !== null ? ` (${rem} days remaining)` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                )}

                {corrLeaveType === 'MEDICAL' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Medical Certificate / Doctor Ref No. (Optional)
                    </label>
                    <input
                      type="text"
                      value={corrMedicalCertRef}
                      onChange={(e) => setCorrMedicalCertRef(e.target.value)}
                      placeholder="e.g. MC-2026-0412"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Updated Reason
                  </label>
                  <input
                    type="text"
                    required
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {correctModal.status === 'APPROVED'
                      ? 'Mandatory Correction Audit Reason'
                      : 'Edit Remark (Optional)'}
                  </label>
                  <input
                    type="text"
                    required={correctModal.status === 'APPROVED'}
                    minLength={correctModal.status === 'APPROVED' ? 4 : undefined}
                    value={corrNote}
                    onChange={(e) => setCorrNote(e.target.value)}
                    placeholder="e.g. Adjusted return-to-service date or leave category"
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                  <button
                    type="button"
                    onClick={() => setCorrectModal(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-indigo-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg"
                  >
                    {actionBusy
                      ? 'Saving...'
                      : correctModal.status === 'APPROVED'
                        ? 'Save Correction & Update Balance'
                        : 'Save Leave Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {reviewModal && (() => {
        const revApplicant = allUsers.find((u) => u.id === reviewModal.request.userId);
        const pastYears = getPastYearsList();
        const showLapsedSelector =
          reviewModal.action === 'APPROVE' && reviewModal.request.leaveType === 'LAPSED';
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print overflow-y-auto">
            <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-md overflow-hidden my-8">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {reviewModal.action === 'APPROVE'
                    ? 'Confirm Leave Approval'
                    : reviewModal.action === 'RECOMMEND'
                      ? 'Recommend to Divisional Secretary'
                      : 'Reject Leave Application'}
                </h3>
                <button
                  type="button"
                  onClick={() => setReviewModal(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
                <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 rounded-xl p-3 space-y-1.5">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {reviewModal.request.employeeName} · {reviewModal.request.refNumber}
                  </p>
                  <p className="font-mono tabular-nums">
                    {getLeaveTypeLabel(reviewModal.request.leaveType, lang)}: {reviewModal.request.startDate} →{' '}
                    {reviewModal.request.endDate} ({reviewModal.request.workingDays} days)
                  </p>
                  {reviewModal.request.returnToServiceDate && (
                    <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-cyan-300">
                      {t(lang, 'returnToServiceDate')}: {reviewModal.request.returnToServiceDate}
                    </p>
                  )}
                  {(reviewModal.request.hasDutyLetter ||
                    reviewModal.request.dutyLetterName ||
                    reviewModal.request.dutyLetterDataUrl) && (
                    <div>
                      <button
                        type="button"
                        onClick={() => openLetterModal(reviewModal.request, 'duty')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-cyan-300 hover:underline"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>
                          {t(lang, 'viewDutyLetter')}: {reviewModal.request.dutyLetterName || 'Official Duty Letter'}
                        </span>
                      </button>
                    </div>
                  )}
                  {(reviewModal.request.hasMedicalLetter ||
                    reviewModal.request.medicalLetterName ||
                    reviewModal.request.medicalLetterDataUrl) && (
                    <div>
                      <button
                        type="button"
                        onClick={() => openLetterModal(reviewModal.request, 'medical')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>
                          {t(lang, 'viewMedicalLetter')}: {reviewModal.request.medicalLetterName || 'Doctor Letter'}
                        </span>
                      </button>
                    </div>
                  )}
                  {renderWorkflowTracker(reviewModal.request)}
                </div>

                {showLapsedSelector && (
                  <div className="p-3 rounded-xl bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/30 space-y-2.5">
                    <div className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                      ඉකුත් නිවාඩු (Lapsed Leave) — Past-Year Vacation Balances
                    </div>
                    {revApplicant && rules && (
                      <div className="overflow-x-auto border border-amber-200/70 dark:border-amber-500/20 rounded-lg">
                        <table className="w-full text-left text-[11px] font-mono">
                          <thead className="bg-amber-100/70 dark:bg-amber-900/40 text-amber-950 dark:text-amber-100">
                            <tr>
                              <th className="py-1 px-2">Year</th>
                              <th className="py-1 px-2 text-right">Alloc</th>
                              <th className="py-1 px-2 text-right">Used</th>
                              <th className="py-1 px-2 text-right">Rem</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-amber-200/50 dark:divide-amber-500/20 text-slate-800 dark:text-slate-200">
                            {pastYears.map((yr) => {
                              const pb =
                                revApplicant.pastBalances?.[String(yr)] ||
                                getDefaultPastYearBalance(yr, revApplicant.appointmentType, rules);
                              const rem = Math.max(0, pb.vacationAllocated - pb.vacationUsed);
                              return (
                                <tr key={yr}>
                                  <td className="py-1 px-2 font-semibold">{yr}</td>
                                  <td className="py-1 px-2 text-right">{pb.vacationAllocated}</td>
                                  <td className="py-1 px-2 text-right">{pb.vacationUsed}</td>
                                  <td className="py-1 px-2 text-right font-bold text-emerald-700 dark:text-emerald-300">
                                    {rem}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        Deduct From Past Year Vacation Balance
                      </label>
                      <select
                        required
                        value={reviewLapsedYear}
                        onChange={(e) => setReviewLapsedYear(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono rounded-lg glass-input"
                      >
                        <option value="">Current Year Vacation (Fallback)</option>
                        {pastYears.map((yr) => {
                          const pb =
                            revApplicant && rules
                              ? revApplicant.pastBalances?.[String(yr)] ||
                                getDefaultPastYearBalance(yr, revApplicant.appointmentType, rules)
                              : null;
                          const rem = pb ? Math.max(0, pb.vacationAllocated - pb.vacationUsed) : null;
                          return (
                            <option key={yr} value={String(yr)}>
                              {yr} Vacation{rem !== null ? ` (${rem} days remaining)` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {reviewModal.action === 'REJECT' ? 'Rejection Reason (Mandatory)' : 'Official Remarks (Optional)'}
                  </label>
                  <textarea
                    rows={3}
                    required={reviewModal.action === 'REJECT'}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Enter official remark or circular note..."
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewModal(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200/70 dark:border-white/15 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className={`px-4 py-2 text-xs font-semibold text-white rounded-lg border border-white/25 transition-all ${
                      reviewModal.action === 'REJECT'
                        ? 'bg-red-700 hover:bg-red-800'
                        : 'bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110'
                    }`}
                  >
                    {actionBusy ? 'Processing...' : `Confirm ${reviewModal.action}`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {editOfficersModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print overflow-y-auto">
          <div className="bg-white/92 dark:bg-slate-900/92 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t(lang, 'editOfficersTitle')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {editOfficersModal.refNumber} · {getLeaveTypeLabel(editLeaveType, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditOfficersModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditedOfficers} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 rounded-xl p-3">
                {t(lang, 'editOfficersSub')}
              </p>

              {editOfficersError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200">
                  {editOfficersError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {lang === 'si' ? 'නිවාඩු වර්ගය' : lang === 'ta' ? 'விடுமுறை வகை' : 'Leave Category'}
                  </label>
                  <select
                    value={editLeaveType}
                    onChange={(e) => {
                      const nextT = e.target.value as LeaveType;
                      setEditLeaveType(nextT);
                      if (!supportsHalfDayEdge(nextT)) setEditHalfDayEdge('NONE');
                      if (nextT !== 'HALF_DAY' && nextT !== 'SHORT_LEAVE' && editStartDate && editReturnDate <= editStartDate) {
                        setEditReturnDate(addCalendarDays(editStartDate, 1));
                      }
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  >
                    {LEAVE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {lang === 'si' ? opt.labelSi : lang === 'ta' ? opt.labelTa : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                {(editLeaveType === 'FOREIGN' || editLeaveType === 'LOCAL') && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Deduct From / Charge To (ශේෂය අඩු කළ යුතු කාණ්ඩය)
                    </label>
                    <select
                      value={editBalanceImpact}
                      onChange={(e) => setEditBalanceImpact(e.target.value as 'VACATION' | 'NO_PAY')}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    >
                      <option value="VACATION">Vacation Leave Balance (විවේක නිවාඩු ශේෂයෙන්)</option>
                      <option value="NO_PAY">No-Pay Leave (වැටුප් රහිත ලෙස)</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {editIsSingleDaySlot ? 'Date (දිනය)' : 'From Date (ආරම්භක දිනය)'}
                  </label>
                  <input
                    type="date"
                    required
                    value={editStartDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setEditStartDate(nextStart);
                      if (nextStart) {
                        if (editEffectiveHalfDayEdge === 'END_MORNING' && editReturnDate < nextStart) {
                          setEditReturnDate(nextStart);
                        } else if (editEffectiveHalfDayEdge !== 'END_MORNING' && editReturnDate <= nextStart) {
                          setEditReturnDate(addCalendarDays(nextStart, 1));
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                  />
                </div>

                {editIsSingleDaySlot ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Session (වේලාව)
                    </label>
                    <select
                      value={editSession}
                      onChange={(e) => setEditSession(e.target.value as HalfDaySession)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    >
                      <option value="MORNING">
                        {editLeaveType === 'SHORT_LEAVE' ? 'Morning (8:30 AM – 10:00 AM)' : 'Morning Half (පෙරවරු)'}
                      </option>
                      <option value="AFTERNOON">
                        {editLeaveType === 'SHORT_LEAVE' ? 'Afternoon (2:00 PM – 3:30 PM)' : 'Afternoon Half (පස්වරු)'}
                      </option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {t(lang, 'returnToServiceDate')}
                    </label>
                    <input
                      type="date"
                      required
                      min={
                        editStartDate
                          ? editEffectiveHalfDayEdge === 'END_MORNING'
                            ? editStartDate
                            : addCalendarDays(editStartDate, 1)
                          : undefined
                      }
                      value={editReturnDate}
                      onChange={(e) => setEditReturnDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                    />
                    {editStartDate && editEffectiveEnd && (
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                        {editEffectiveHalfDayEdge === 'END_MORNING'
                          ? `Leave ends: ${editEffectiveEnd} Morning Half (reports afternoon)`
                          : `Leave ends: ${editEffectiveEnd} (return date excluded)`}
                      </p>
                    )}
                  </div>
                )}

                {editSupportsHalfDayEdge && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {t(lang, 'halfDayEdgeLabel')}
                    </label>
                    <select
                      value={editHalfDayEdge}
                      onChange={(e) => {
                        const nextEdge = e.target.value as HalfDayEdge;
                        setEditHalfDayEdge(nextEdge);
                        if (nextEdge !== 'END_MORNING' && editStartDate && editReturnDate <= editStartDate) {
                          setEditReturnDate(addCalendarDays(editStartDate, 1));
                        }
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    >
                      <option value="NONE">{t(lang, 'halfDayEdgeNone')}</option>
                      <option value="START_AFTERNOON">{t(lang, 'halfDayEdgeStartAfternoon')}</option>
                      <option value="END_MORNING">{t(lang, 'halfDayEdgeEndMorning')}</option>
                    </select>
                  </div>
                )}

                {editLeaveType === 'DUTY' && (
                  <div className="sm:col-span-2 p-3.5 rounded-xl bg-sky-50/75 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-400/30 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-sky-950 dark:text-cyan-200 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>{t(lang, 'dutyLetterLabel')}</span>
                      </label>
                      <span className="text-[11px] text-sky-800/80 dark:text-cyan-300/80">
                        {t(lang, 'dutyLetterUploadHint')}
                      </span>
                    </div>
                    {(editDutyLetterDataUrl || (editHasExistingDutyLetter && !editDutyLetterCleared)) ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-sky-200/80 dark:border-sky-500/30">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-sky-700 dark:text-cyan-300 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                              {editDutyLetterName || 'Official Duty Letter'}
                            </p>
                            {editDutyLetterSize !== undefined && (
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {formatFileSize(editDutyLetterSize)}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {editHasExistingDutyLetter && !editDutyLetterDataUrl && editOfficersModal && (
                            <button
                              type="button"
                              onClick={() => openLetterModal(editOfficersModal, 'duty')}
                              className="px-2.5 py-1 text-[11px] font-medium text-sky-800 dark:text-cyan-200 bg-sky-100/80 dark:bg-sky-900/50 hover:bg-sky-200/80 rounded-md"
                            >
                              {t(lang, 'viewDutyLetter')}
                            </button>
                          )}
                          <label className="px-2.5 py-1 text-[11px] font-medium text-sky-800 dark:text-cyan-200 bg-sky-100/80 dark:bg-sky-900/50 hover:bg-sky-200/80 rounded-md cursor-pointer">
                            Replace
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/png,image/webp"
                              onChange={handleEditDutyLetterChange}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setEditDutyLetterDataUrl('');
                              setEditDutyLetterName('');
                              setEditDutyLetterSize(undefined);
                              setEditDutyLetterCleared(true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 rounded-md"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t(lang, 'removeDutyLetter')}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-sky-300 dark:border-cyan-400/40 bg-white/65 dark:bg-slate-900/50 hover:bg-white/90 dark:hover:bg-slate-900/75 text-xs font-medium text-sky-900 dark:text-cyan-200 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>{editDutyLetterBusy ? 'Processing letter...' : 'Attach Duty Letter (PDF, JPG, PNG, WebP)'}</span>
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          disabled={editDutyLetterBusy}
                          onChange={handleEditDutyLetterChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                )}

                {editLeaveType === 'MEDICAL' && (
                  <div className="sm:col-span-2 p-3.5 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-400/30 space-y-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                        Medical Certificate / Doctor Ref No. (Optional if Doctor Letter attached)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. MC-2026-0412"
                        value={editMedicalCertRef}
                        onChange={(e) => setEditMedicalCertRef(e.target.value)}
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
                    {(editMedLetterDataUrl || (editHasExistingMedLetter && !editMedLetterCleared)) ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-emerald-200/80 dark:border-emerald-500/30">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                              {editMedLetterName || 'Doctor Letter / MC'}
                            </p>
                            {editMedLetterSize !== undefined && (
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {formatFileSize(editMedLetterSize)}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {editHasExistingMedLetter && !editMedLetterDataUrl && editOfficersModal && (
                            <button
                              type="button"
                              onClick={() => openLetterModal(editOfficersModal, 'medical')}
                              className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-900/50 hover:bg-emerald-200/80 rounded-md"
                            >
                              {t(lang, 'viewMedicalLetter')}
                            </button>
                          )}
                          <label className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-900/50 hover:bg-emerald-200/80 rounded-md cursor-pointer">
                            Replace
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/png,image/webp"
                              onChange={handleEditMedLetterChange}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setEditMedLetterDataUrl('');
                              setEditMedLetterName('');
                              setEditMedLetterSize(undefined);
                              setEditMedLetterCleared(true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 rounded-md"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t(lang, 'removeDutyLetter')}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-emerald-300 dark:border-emerald-400/40 bg-white/65 dark:bg-slate-900/50 hover:bg-white/90 dark:hover:bg-slate-900/75 text-xs font-medium text-emerald-900 dark:text-emerald-200 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>{editMedLetterBusy ? 'Processing letter...' : 'Attach Doctor Letter / Medical Certificate (PDF, JPG, PNG, WebP)'}</span>
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          disabled={editMedLetterBusy}
                          onChange={handleEditMedLetterChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Reason for Leave (හේතුව)
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={3}
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>
              </div>

              {editPendingValidation && (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-1.5 backdrop-blur-md ${
                    editPendingValidation.valid
                      ? 'bg-emerald-50/85 dark:bg-emerald-950/45 border-emerald-200/80 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-200'
                      : 'bg-red-50/85 dark:bg-red-950/45 border-red-200/80 dark:border-red-500/35 text-red-900 dark:text-red-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span>
                      Calculated Working Days:{' '}
                      <span className="font-mono">{editPendingValidation.workingDays}</span>
                      {editEffectiveHalfDayEdge === 'START_AFTERNOON' && ' (Starts Afternoon · -0.5d)'}
                      {editEffectiveHalfDayEdge === 'END_MORNING' && ' (Reports Afternoon on Return Date · -0.5d)'}
                    </span>
                    <span className="font-mono text-[11px]">
                      {editPendingValidation.requiresSuperAdmin
                        ? 'DS / Super Admin Approval Required'
                        : 'Standard Leave Officer Workflow'}
                    </span>
                  </div>
                  {editPendingValidation.errors.map((err, i) => (
                    <div key={i} className="text-red-700 dark:text-red-300 font-medium">
                      • {err}
                    </div>
                  ))}
                  {editPendingValidation.warnings.map((w, i) => (
                    <div key={i} className="text-amber-800 dark:text-amber-300">
                      • {w}
                    </div>
                  ))}
                </div>
              )}

              <OfficerAutocomplete
                label={`${t(lang, 'coveringOfficer')} (වැඩබලන නිලධාරි)`}
                optionalNote="Optional / සිටී නම් පමණක්"
                placeholder="Type Acting officer's Name, NIC, or Staff ID..."
                options={coveringOptions}
                selectedId={editCovOfficerId}
                onSelect={setEditCovOfficerId}
                lang={lang}
              />

              <OfficerAutocomplete
                label="Recommending Officer (නිර්දේශ කරන නිලධාරි)"
                optionalNote="Name / NIC / Staff ID"
                placeholder="Search Recommending Officer..."
                options={prioritizedReviewers}
                selectedId={editRecOfficerId}
                onSelect={setEditRecOfficerId}
                lang={lang}
              />

              <OfficerAutocomplete
                label="Approving Officer (අනුමත කරන නිලධාරි)"
                optionalNote={pickLang(lang, 'Required · Name / NIC / Staff ID', 'අනිවාර්යයි · නම / NIC / Staff ID', 'கட்டாயம் · பெயர் / NIC / Staff ID')}
                placeholder="Search Approving Officer..."
                options={prioritizedReviewers}
                selectedId={editAppOfficerId === 'DS_SANCTION' ? '' : editAppOfficerId}
                onSelect={setEditAppOfficerId}
                required
                lang={lang}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => setEditOfficersModal(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editOfficersBusy || Boolean(editPendingValidation && !editPendingValidation.valid)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg disabled:opacity-50"
                >
                  {editOfficersBusy ? t(lang, 'savingBtn') : t(lang, 'saveOfficersBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {letterModal && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 no-print overflow-y-auto">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl rounded-2xl w-full max-w-3xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-sky-700 dark:text-cyan-300 shrink-0" />
                  <span className="truncate">
                    {letterModal.kind === 'medical' ? t(lang, 'medicalLetterModalTitle') : t(lang, 'dutyLetterModalTitle')}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {letterModal.request.refNumber} · {letterModal.request.employeeName} · {letterModal.fileName}
                  {letterModal.size !== undefined ? ` (${formatFileSize(letterModal.size)})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeLetterModal}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {letterModal.loading ? (
                <div className="py-16 text-center text-sm text-slate-600 dark:text-slate-300">
                  {letterModal.kind === 'medical' ? t(lang, 'medicalLetterLoading') : t(lang, 'dutyLetterLoading')}
                </div>
              ) : letterModal.error ? (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200">
                  {letterModal.error}
                </div>
              ) : letterModal.mimeType === 'application/pdf' ? (
                <iframe
                  title={letterModal.fileName}
                  src={letterModal.objectUrl || letterModal.dataUrl}
                  className="w-full h-[65vh] rounded-xl border border-slate-200/80 dark:border-white/15 bg-white"
                />
              ) : (
                <div className="flex justify-center bg-slate-100/85 dark:bg-slate-950/60 rounded-xl p-3 max-h-[65vh] overflow-auto border border-slate-200/70 dark:border-white/10">
                  <img
                    src={letterModal.objectUrl || letterModal.dataUrl}
                    alt={letterModal.fileName}
                    className="max-w-full max-h-[60vh] object-contain rounded-lg"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-white/12">
                {!letterModal.loading && letterModal.driveFileUrl && (
                  <a
                    href={letterModal.driveFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-900 dark:text-cyan-200 bg-sky-50 dark:bg-cyan-950/60 hover:bg-sky-100 dark:hover:bg-cyan-900/60 border border-sky-200 dark:border-cyan-500/40 rounded-lg"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Google Drive</span>
                  </a>
                )}
                {!letterModal.loading && !letterModal.error && (letterModal.objectUrl || letterModal.dataUrl) && (
                  <a
                    href={letterModal.objectUrl || letterModal.dataUrl}
                    download={letterModal.fileName || (letterModal.kind === 'medical' ? 'doctor-letter' : 'duty-letter')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {letterModal.kind === 'medical' ? t(lang, 'downloadMedicalLetter') : t(lang, 'downloadDutyLetter')}
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={closeLetterModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
