import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarRange,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Cpu,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  FolderOpen,
  Globe,
  GraduationCap,
  HardDrive,
  Headphones,
  HeartHandshake,
  IdCard,
  Inbox,
  KeyRound,
  Landmark,
  Layers,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Package,
  QrCode,
  RefreshCw,
  Shield,
  ShoppingCart,
  Star,
  Sun,
  TrendingUp,
  Upload,
  UserCircle2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  AdminReportChapter,
  AppLanguage,
  AppNotificationRecord,
  AuditLogEntry,
  Beneficiary,
  BranchId,
  DistrictSubmissionRecord,
  DistrictSubmissionType,
  ExternalAppsConfig,
  GovernanceModuleId,
  GovernancePlanRecord,
  InterOfficeTransferRecord,
  LeaveEscalationRecord,
  OfficeBrandingConfig,
  OfficeDirectoryEntry,
  OfficerProgress,
  ProgressStatus,
  SectionFieldDefinition,
  SectionId,
  SectionSchema,
  StaffMember,
  SubjectRecord,
  SubSectionId,
  SuperAdminRecord,
  SystemSetting,
  ThemeMode,
  VoluntaryOrg,
  WelfareActivity,
  WelfareCategory,
  WelfareStatus,
  WorkspaceSectionId,
} from './types';
import {
  auth,
  changeCurrentUserPassword,
  createStaffEmailAccount,
  reloadCurrentUser,
  sendResetPasswordEmail,
  sendVerificationToCurrentUser,
  setSheetsAccessToken,
  signInBasicGoogle,
  signInWithEmail,
  signInWithGoogleWorkspace,
  signInWithNic,
  signOutUser,
  subscribeQuotaExceeded,
  subscribeToAuth,
} from './services/firebase';
import {
  addSuperAdmin,
  batchCreateGovernancePlans,
  batchCreateSubjectRecords,
  batchDeleteGovernancePlans,
  batchDeleteStaffMembers,
  batchImportBeneficiaries,
  BeneficiaryInput,
  clearFirestoreReadTtlCache,
  createAppNotification,
  createBeneficiary,
  createDistrictSubmission,
  createDivisionProgram,
  createGovernancePlan,
  createOfficerProgress,
  createStaffProfileByAdmin,
  createSubjectRecord,
  createVoluntaryOrg,
  createWelfareActivity,
  deleteAdminReportChapter,
  deleteBeneficiary,
  deleteGovernancePlan,
  deleteOfficerProgress,
  deleteSectionSchema,
  deleteStaffMember,
  deleteSubjectRecord,
  deleteVoluntaryOrg,
  deleteWelfareActivity,
  DEFAULT_OFFICE_CONFIG,
  generateStampVerifyCode,
  getExternalAppsConfig,
  getOfficeConfig,
  getOfficeDirectoryEntry,
  GovernancePlanInput,
  handoverSystemAdminRole,
  issueQrVerification,
  listAdminReportChapters,
  listAllSheetSettings,
  listAppNotifications,
  listAuditLogs,
  listBeneficiaries,
  listDistrictSubmissions,
  listGovernancePlans,
  listInterOfficeTransfers,
  listLeaveEscalations,
  DashboardLeaveAlertItem,
  listOfficeDirectory,
  listOfficeFieldDutiesForAlerts,
  listOfficeLeaveRequestsForAlerts,
  listOfficerProgress,
  listSectionSchemas,
  listStaffMembers,
  listSubjectRecords,
  listSuperAdmins,
  listVoluntaryOrgs,
  listWelfareActivities,
  logAuditAction,
  markNotificationRead,
  OfficerProgressInput,
  removeSuperAdmin,
  ResolvedIdentity,
  resolveUserIdentity,
  saveAdminReportChapter,
  saveExternalAppsConfig,
  saveOfficeConfig,
  saveSectionSchema,
  saveSheetSetting,
  SubjectRecordInput,
  updateBeneficiary,
  updateGovernancePlan,
  updateOfficerProgress,
  updateOwnProfile,
  updateStaffMember,
  updateSubjectRecord,
  updateVoluntaryOrg,
  updateWelfareActivity,
  VoluntaryOrgInput,
  WelfareInput,
} from './services/firestoreService';
import {
  ALL_BRANCH_IDS,
  ALL_SECTION_IDS,
  ALL_SUBSECTION_IDS,
  DS_BRANCHES_8,
  getCombinedSubSections,
  getCombinedSubjectSections,
  getNextCustomSectionId,
  getSectionLabel,
  isBranchId,
  isExecutiveRole,
  isSyntheticNicEmail,
  MATARA_GN_DIVISIONS,
  normalizeNic,
  SOCIAL_SERVICES_META_SECTION_ID,
  STAFF_ROLE_LABELS,
  SUPER_ADMIN_DISPLAY_NAME,
} from './utils/sriLankaUtils';
import { compressProfileImageToDataUrl } from './utils/imageCompress';
import {
  downloadFullOfficeExcelBackup,
  downloadFullOfficeJsonBackup,
} from './utils/officeBackupExport';
import { APP_STRINGS, t } from './utils/i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SriLankaEmblem, StateEmblemWatermark } from './components/SriLankaEmblem';
import {
  PendingAccessScreen,
  SignedOutPortal,
  UnverifiedEmailScreen,
} from './components/SignedOutPortal';
import type { DashboardGovernanceView } from './components/DashboardAnalytics';
import { fetchLiveGoogleSheetLeaveAlerts, setAuthToken as clearLeaveAuthToken } from './modules/leave/lib/api';
import {
  ProvisionOfficerPayload,
  StaffUpdatePayload,
} from './components/BranchAccessManager';
import { AccessibilityToolbar } from './components/AccessibilityToolbar';
import { VoiceInputAssistant } from './components/VoiceInputAssistant';
import { BirthdayWishCard } from './components/BirthdayWishCard';
import { AnnualMeetingScheduleCard } from './components/AnnualMeetingScheduleCard';
import {
  buildBranchAssignmentFields,
  type CanonicalBranchKey,
} from './utils/canonicalBranches';

function lazyNamed<T extends Record<string, React.ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K
): React.LazyExoticComponent<T[K]> {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] };
  });
}

const DashboardAnalytics = lazyNamed(() => import('./components/DashboardAnalytics'), 'DashboardAnalytics');
const SubjectSectionWorkspace = lazyNamed(() => import('./components/SubjectSectionWorkspace'), 'SubjectSectionWorkspace');
const GovernancePlansWorkspace = lazyNamed(() => import('./components/GovernancePlansWorkspace'), 'GovernancePlansWorkspace');
const StructuredPlanningWorkspace = lazyNamed(() => import('./components/StructuredPlanningWorkspace'), 'StructuredPlanningWorkspace');
const AdminReportWorkspace = lazyNamed(() => import('./components/AdminReportWorkspace'), 'AdminReportWorkspace');
const BeneficiaryRegistry = lazyNamed(() => import('./components/BeneficiaryRegistry'), 'BeneficiaryRegistry');
const WelfareActivities = lazyNamed(() => import('./components/WelfareActivities'), 'WelfareActivities');
const VoluntaryOrgsPanel = lazyNamed(() => import('./components/VoluntaryOrgsPanel'), 'VoluntaryOrgsPanel');
const SheetsAndServerlessHub = lazyNamed(() => import('./components/SheetsAndServerlessHub'), 'SheetsAndServerlessHub');
const AccessControlPanel = lazyNamed(() => import('./components/AccessControlPanel'), 'AccessControlPanel');
const ConnectedAppsWorkspace = lazyNamed(() => import('./components/ConnectedAppsWorkspace'), 'ConnectedAppsWorkspace');
const SheetsToFirestoreMigrationPanel = lazyNamed(() => import('./components/SheetsToFirestoreMigrationPanel'), 'SheetsToFirestoreMigrationPanel');
const SocialServicesBranchView = lazyNamed(() => import('./components/SocialServicesBranchView'), 'SocialServicesBranchView');
const InventoryDashboard = lazyNamed(() => import('./components/InventoryDashboard'), 'InventoryDashboard');
const PostMailDashboard = lazyNamed(() => import('./components/PostMailDashboard'), 'PostMailDashboard');
const MaintenanceDashboard = lazyNamed(() => import('./components/MaintenanceDashboard'), 'MaintenanceDashboard');
const InstitutionalProgressWorkspace = lazyNamed(() => import('./components/InstitutionalProgressWorkspace'), 'InstitutionalProgressWorkspace');
const LeaveModuleWorkspace = lazyNamed(() => import('./modules/leave/LeaveModuleWorkspace'), 'LeaveModuleWorkspace');
const PersonalFilesModuleWorkspace = lazyNamed(() => import('./modules/personal-files/PersonalFilesModuleWorkspace'), 'PersonalFilesModuleWorkspace');
const OfficialFilesModuleWorkspace = lazyNamed(() => import('./modules/official-files/OfficialFilesModuleWorkspace'), 'OfficialFilesModuleWorkspace');
const DistrictConsolidationWorkspace = lazyNamed(() => import('./components/DistrictConsolidationWorkspace'), 'DistrictConsolidationWorkspace');
const QrVerifyPortalModal = lazyNamed(() => import('./components/DigitalQrApprovalStamp'), 'QrVerifyPortalModal');
const HelpChatbotWidget = lazyNamed(() => import('./components/HelpChatbotWidget'), 'HelpChatbotWidget');
const PublicCitizenPortal = lazyNamed(() => import('./components/PublicCitizenPortal'), 'PublicCitizenPortal');
const CustomerFeedbackWorkspace = lazyNamed(() => import('./components/CustomerFeedbackWorkspace'), 'CustomerFeedbackWorkspace');
const DynamicFormsWorkspace = lazyNamed(() => import('./components/DynamicFormsWorkspace'), 'DynamicFormsWorkspace');
const ItHelpdeskWorkspace = lazyNamed(() => import('./components/ItHelpdeskWorkspace'), 'ItHelpdeskWorkspace');
const MyGoogleDriveHub = lazyNamed(() => import('./components/MyGoogleDriveHub'), 'MyGoogleDriveHub');
const StaffTrainingWorkspace = lazyNamed(() => import('./components/StaffTrainingWorkspace'), 'StaffTrainingWorkspace');
const DigitalPaymentsHub = lazyNamed(() => import('./components/DigitalPaymentsHub'), 'DigitalPaymentsHub');
const DtuDashboardWorkspace = lazyNamed(() => import('./components/DtuDashboardWorkspace'), 'DtuDashboardWorkspace');
const HallReservationDashboard = lazyNamed(() => import('./components/HallReservationDashboard'), 'HallReservationDashboard');
const MonthlyDiaryWorkspace = lazyNamed(() => import('./components/MonthlyDiaryWorkspace'), 'MonthlyDiaryWorkspace');
const DutyTrackingWorkspace = lazyNamed(() => import('./components/DutyTrackingWorkspace'), 'DutyTrackingWorkspace');
const OfficerNameBoardAndIdCardModal = lazyNamed(() => import('./components/OfficerNameBoardAndIdCard'), 'OfficerNameBoardAndIdCardModal');
const PublicOfficerRatingPage = lazyNamed(() => import('./components/OfficerNameBoardAndIdCard'), 'PublicOfficerRatingPage');

const WorkspaceLoadingFallback: React.FC<{ label?: string }> = ({ label }) => (
  <div className="glass-surface rounded-2xl p-8 space-y-4">
    <div className="h-5 w-48 rounded-lg bg-slate-900/10 dark:bg-white/10 animate-pulse" />
    {label && <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</p>}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-24 rounded-2xl bg-slate-900/8 dark:bg-white/8 animate-pulse" />
      ))}
    </div>
  </div>
);

type ActiveView =
  | 'dashboard'
  | 'social_services'
  | DashboardGovernanceView
  | 'district_hub'
  | 'citizen_services'
  | 'customer_feedback'
  | 'digital_payments'
  | 'dtu_dashboard'
  | 'progress'
  | 'monthly_diary'
  | 'duty_tracking'
  | 'leave_management'
  | 'personal_files'
  | 'section'
  | 'registry'
  | 'welfare'
  | 'orgs'
  | 'sheets'
  | 'access'
  | 'official_files'
  | 'dynamic_forms'
  | 'it_helpdesk'
  | 'staff_training'
  | 'hall_reservation'
  | 'my_drive';

const LANG_STORAGE_KEY = 'matara_ss_lang';
const THEME_STORAGE_KEY = 'matara_ss_theme';

function getInitialLang(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'si' || saved === 'en' || saved === 'ta') return saved;
  } catch {
    // ignore
  }
  return 'si';
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function needsEmailVerificationGate(u: User): boolean {
  if (u.emailVerified) return false;
  if (isSyntheticNicEmail(u.email)) return false;
  if (u.providerData.some((p) => p.providerId === 'password')) return false;
  return true;
}

function validGasUrlOnly(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' || parsed.hostname === 'script.googleusercontent.com') &&
      parsed.pathname.startsWith('/macros/s/')
    ) {
      return `${parsed.origin}${parsed.pathname}`;
    }
  } catch {
    // Not a valid URL
  }
  return '';
}

function WorkspaceApp() {
  const [lang, setLang] = useState<AppLanguage>(getInitialLang);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [identity, setIdentity] = useState<ResolvedIdentity | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [showCitizenPortal, setShowCitizenPortal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return (
      sp.get('view') === 'citizen' ||
      sp.get('portal') === 'hall-reservation' ||
      sp.get('portal') === 'feedback' ||
      sp.get('tab') === 'hall_reservation' ||
      sp.get('tab') === 'feedback' ||
      sp.get('kiosk') === 'feedback' ||
      sp.get('kiosk') === '1' ||
      Boolean(sp.get('hallRef'))
    );
  });
  const [citizenPortalTab, setCitizenPortalTab] = useState<'apply' | 'track' | 'appointment' | 'iau' | 'hall_reservation' | 'feedback'>(() => {
    if (typeof window === 'undefined') return 'apply';
    const sp = new URLSearchParams(window.location.search);
    const tab = sp.get('tab');
    if (tab === 'iau' || tab === 'track' || tab === 'appointment' || tab === 'hall_reservation' || tab === 'feedback') return tab;
    if (sp.get('portal') === 'feedback' || sp.get('kiosk') === 'feedback' || sp.get('kiosk') === '1') return 'feedback';
    if (sp.get('portal') === 'hall-reservation' || sp.get('hallRef')) return 'hall_reservation';
    if (sp.get('ref')) return 'track';
    return 'apply';
  });
  const [publicFormRoute, setPublicFormRoute] = useState<{
    active: boolean;
    formId?: string;
    officeId?: string;
  }>(() => {
    if (typeof window === 'undefined') return { active: false };
    const sp = new URLSearchParams(window.location.search);
    const active = sp.get('portal') === 'form' || Boolean(sp.get('formId'));
    return {
      active,
      formId: (sp.get('formId') || '').trim() || undefined,
      officeId: (sp.get('office') || '').trim() || undefined,
    };
  });

  // Navigation state (Dynamic Sidebar + Standalone New-Tab Support for Leave / PFMS + ?verify= QR lookup + ?rate= Public Rating)
  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') {
      return { view: 'dashboard' as ActiveView, standalone: false, verifyCode: '', rateData: null as null | { nic: string; name: string; desig: string; office: string; district: string; officeLabel: string; uid?: string } };
    }
    try {
      const sp = new URLSearchParams(window.location.search);
      const v = sp.get('view');
      const verify = (sp.get('verify') || '').trim();
      const rateNic = (sp.get('rate') || '').trim();
      const rateData = rateNic
        ? {
            nic: rateNic,
            name: (sp.get('name') || 'Officer').trim(),
            desig: (sp.get('desig') || 'Officer').trim(),
            office: (sp.get('office') || 'MATARA_KS').trim(),
            district: (sp.get('district') || 'MATARA').trim(),
            officeLabel: (sp.get('officeLabel') || 'Divisional Secretariat').trim(),
            uid: (sp.get('uid') || '').trim() || undefined,
          }
        : null;
      if (v === 'leave_management' || v === 'personal_files') {
        return { view: v as ActiveView, standalone: true, verifyCode: verify, rateData };
      }
      return { view: 'dashboard' as ActiveView, standalone: false, verifyCode: verify, rateData };
    } catch {
      // Ignore URL parsing errors
    }
    return { view: 'dashboard' as ActiveView, standalone: false, verifyCode: '', rateData: null };
  }, []);
  const isStandaloneTab = initialRoute.standalone;
  const [activeView, setActiveView] = useState<ActiveView>(initialRoute.view);
  const [rateRouteData, setRateRouteData] = useState(initialRoute.rateData);
  const [externalAppsLoaded, setExternalAppsLoaded] = useState(false);
  const [hrPlanModule, setHrPlanModule] = useState<'hr_plan_cadre' | 'hr_plan_3d_gap' | 'hr_plan_priority'>('hr_plan_cadre');
  const [showLegacyPlanViews, setShowLegacyPlanViews] = useState<Record<string, boolean>>({});
  const [selectedSectionId, setSelectedSectionId] = useState<WorkspaceSectionId>('14');
  const [selectedSubSectionId, setSelectedSubSectionId] = useState<SubSectionId>('main');
  const [expandedSidebarSecs, setExpandedSidebarSecs] = useState<Record<string, boolean>>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [welfareFilterCategory, setWelfareFilterCategory] = useState<WelfareCategory | 'all'>('all');
  const [preselectedBenForWelfare, setPreselectedBenForWelfare] = useState<Beneficiary | null>(null);

  // Data Collections
  const [loadingData, setLoadingData] = useState(false);
  const [sectionSchemas, setSectionSchemas] = useState<Record<string, SectionSchema>>({});
  const [subjectRecords, setSubjectRecords] = useState<SubjectRecord[]>([]);
  const [officerProgress, setOfficerProgress] = useState<OfficerProgress[]>([]);
  const [governancePlans, setGovernancePlans] = useState<GovernancePlanRecord[]>([]);
  const [adminReportChapters, setAdminReportChapters] = useState<AdminReportChapter[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [welfareActivities, setWelfareActivities] = useState<WelfareActivity[]>([]);
  const [voluntaryOrgs, setVoluntaryOrgs] = useState<VoluntaryOrg[]>([]);
  const [allSheetSettings, setAllSheetSettings] = useState<Record<string, SystemSetting>>({});
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [superAdmins, setSuperAdmins] = useState<SuperAdminRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [officeDirectory, setOfficeDirectory] = useState<OfficeDirectoryEntry[]>([]);
  const [activeOfficeSelfEntry, setActiveOfficeSelfEntry] = useState<OfficeDirectoryEntry | null>(null);
  const [districtSubmissions, setDistrictSubmissions] = useState<DistrictSubmissionRecord[]>([]);
  const [leaveEscalations, setLeaveEscalations] = useState<LeaveEscalationRecord[]>([]);
  const [interOfficeTransfers, setInterOfficeTransfers] = useState<InterOfficeTransferRecord[]>([]);
  const loadedScopesRef = useRef<{
    uid: string;
    registry: boolean;
    chapters: boolean;
    district: boolean;
    access: boolean;
  }>({ uid: '', registry: false, chapters: false, district: false, access: false });
  const [appNotifications, setAppNotifications] = useState<AppNotificationRecord[]>([]);
  const [leaveAlertItems, setLeaveAlertItems] = useState<DashboardLeaveAlertItem[]>([]);
  const lastLeaveAlertsSyncRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });
  const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);
  const [qrVerifyOpen, setQrVerifyOpen] = useState(Boolean(initialRoute.verifyCode));
  const [qrVerifyInitialCode, setQrVerifyInitialCode] = useState(initialRoute.verifyCode);
  const [externalAppsConfig, setExternalAppsConfig] = useState<ExternalAppsConfig>({
    leaveAppUrl: '',
    leaveAppLabel: 'Leave Management System',
    personalFilesAppUrl: '',
    personalFilesAppLabel: 'Personal Files System',
    updatedByUid: '',
  });
  const [officeConfig, setOfficeConfig] = useState<OfficeBrandingConfig>(DEFAULT_OFFICE_CONFIG);

  // My Profile & Password modal + Name Board / QR ID Card state
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showNameBoardModal, setShowNameBoardModal] = useState(false);
  const [myNameInput, setMyNameInput] = useState('');
  const [myDesignationInput, setMyDesignationInput] = useState('');
  const [myPhotoInput, setMyPhotoInput] = useState('');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [quotaExceededAlert, setQuotaExceededAlert] = useState(false);
  const [exitNotice, setExitNotice] = useState('');
  const exitNoticeTimerRef = useRef<number | null>(null);
  const navHistoryRef = useRef<ActiveView[]>([]);
  const lastActiveViewRef = useRef<ActiveView>(initialRoute.view);
  const skipNextHistoryPushRef = useRef(false);
  const historyInitializedRef = useRef(false);
  const mobileBackStateRef = useRef({
    mobileMenuOpen,
    showProfileModal,
    showNotificationsDrawer,
    qrVerifyOpen,
    activeView,
    lang,
  });
  mobileBackStateRef.current = {
    mobileMenuOpen,
    showProfileModal,
    showNotificationsDrawer,
    qrVerifyOpen,
    activeView,
    lang,
  };

  useEffect(() => {
    if (isStandaloneTab || !user || !identity) {
      historyInitializedRef.current = false;
      navHistoryRef.current = [];
      return;
    }

    if (!historyInitializedRef.current) {
      historyInitializedRef.current = true;
      try {
        window.history.replaceState({ dsPortalRoot: true, view: mobileBackStateRef.current.activeView }, '');
        window.history.pushState({ dsPortalGuard: true, view: mobileBackStateRef.current.activeView }, '');
      } catch {
        // Ignore restricted history environments
      }
    }

    const showExitToast = () => {
      const curLang = mobileBackStateRef.current.lang;
      setExitNotice(
        t(
          curLang,
          'යෙදුමෙන් ඉවත් වීමට ඉහළ ඇති "ඉවත් වන්න" (Logout) බොත්තම භාවිතා කරන්න.',
          'Use the "Sign Out" button to exit the app.',
          'வெளியேற "வெளியேறு" பொத்தானை அழுத்தவும்.'
        )
      );
      if (exitNoticeTimerRef.current !== null) {
        window.clearTimeout(exitNoticeTimerRef.current);
      }
      exitNoticeTimerRef.current = window.setTimeout(() => {
        setExitNotice('');
        exitNoticeTimerRef.current = null;
      }, 3500);
    };

    const rePushGuard = (targetView: ActiveView) => {
      try {
        window.history.pushState({ dsPortalGuard: true, view: targetView }, '');
      } catch {
        // Ignore restricted history environments
      }
    };

    const handlePopState = () => {
      const st = mobileBackStateRef.current;
      if (st.mobileMenuOpen) {
        setMobileMenuOpen(false);
        rePushGuard(st.activeView);
        return;
      }
      if (st.showProfileModal) {
        setShowProfileModal(false);
        rePushGuard(st.activeView);
        return;
      }
      if (st.showNotificationsDrawer) {
        setShowNotificationsDrawer(false);
        rePushGuard(st.activeView);
        return;
      }
      if (st.qrVerifyOpen) {
        setQrVerifyOpen(false);
        rePushGuard(st.activeView);
        return;
      }
      if (st.activeView !== 'dashboard') {
        const prev = navHistoryRef.current.pop() || 'dashboard';
        skipNextHistoryPushRef.current = true;
        setActiveView(prev);
        rePushGuard(prev);
        return;
      }
      rePushGuard('dashboard');
      showExitToast();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitNoticeTimerRef.current !== null) {
        window.clearTimeout(exitNoticeTimerRef.current);
        exitNoticeTimerRef.current = null;
      }
    };
  }, [isStandaloneTab, user, identity]);

  useEffect(() => {
    if (isStandaloneTab || !user || !identity) return;
    if (skipNextHistoryPushRef.current) {
      skipNextHistoryPushRef.current = false;
      lastActiveViewRef.current = activeView;
      return;
    }
    const prev = lastActiveViewRef.current;
    if (prev !== activeView) {
      const stack = navHistoryRef.current;
      if (stack[stack.length - 1] !== prev) {
        stack.push(prev);
        if (stack.length > 25) {
          stack.shift();
        }
      }
      lastActiveViewRef.current = activeView;
    }
  }, [activeView, isStandaloneTab, user, identity]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    return subscribeQuotaExceeded(() => {
      setQuotaExceededAlert(true);
    });
  }, []);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const loadWorkspaceData = useCallback(
    async (resolved: ResolvedIdentity, options?: { forceFull?: boolean }) => {
      if (!resolved.isActive && !resolved.isSuperAdmin) return;
      const forceFull = Boolean(options?.forceFull);
      if (forceFull) {
        clearFirestoreReadTtlCache();
      }
      const activeUid = auth.currentUser?.uid || resolved.staffProfile?.uid || '';
      if (loadedScopesRef.current.uid !== activeUid || forceFull) {
        loadedScopesRef.current = {
          uid: activeUid,
          registry: false,
          chapters: false,
          district: false,
          access: false,
        };
      }

      setLoadingData(true);
      try {
        // Phase 1: Lightweight critical shell & identity metadata — renders UI right away
        const [extCfgRes, offCfgRes, selfOfficeEntry, settingsMap, schemas, staff, notifs] =
          await Promise.all([
            getExternalAppsConfig(resolved.officeId).catch(() => null),
            getOfficeConfig().catch(() => DEFAULT_OFFICE_CONFIG),
            getOfficeDirectoryEntry(resolved.officeId),
            listAllSheetSettings().catch(() => ({})),
            listSectionSchemas().catch(() => ({})),
            listStaffMembers().catch(() => []),
            listAppNotifications(resolved).catch(() => []),
          ]);

        if (extCfgRes) setExternalAppsConfig(extCfgRes);
        setOfficeConfig(offCfgRes);
        setActiveOfficeSelfEntry(selfOfficeEntry);
        setAllSheetSettings(settingsMap);
        setSectionSchemas(schemas);
        setStaffMembers(staff);
        setAppNotifications(notifs);
        setExternalAppsLoaded(true);

        const resolvedLeaveUrl = validGasUrlOnly(extCfgRes?.leaveAppUrl);
        const activeEmail = auth.currentUser?.email || resolved.staffProfile?.email || '';
        const alertScopeKey = `${activeUid}::${resolved.officeId}::${resolvedLeaveUrl}`;
        lastLeaveAlertsSyncRef.current = { key: alertScopeKey, ts: Date.now() };

        // Standalone Leave / PFMS tabs do not need other office registries
        if (isStandaloneTab && !forceFull) {
          return;
        }

        // Release initial shell immediately while Phase 2 syncs operational records in parallel
        setLoadingData(false);

        // Non-blocking leave + field duty alerts fetch
        Promise.all([
          fetchLiveGoogleSheetLeaveAlerts({
            officeId: resolved.officeId,
            scriptUrl: resolvedLeaveUrl,
            portalUid: activeUid,
            portalNic: resolved.staffProfile?.nic || '',
            portalEmail: activeEmail,
            isPortalSuperAdmin: resolved.isSuperAdmin || resolved.effectiveRole === 'super_admin',
            getFirebaseIdToken: () =>
              auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null),
          }).catch(() => ({ source: 'none' as const, items: [] as DashboardLeaveAlertItem[] })),
          listOfficeFieldDutiesForAlerts(resolved).catch(() => [] as DashboardLeaveAlertItem[]),
        ])
          .then(async ([sheetAlerts, fdAlerts]) => {
            if (activeUid && auth.currentUser?.uid !== activeUid) return;
            let baseItems: DashboardLeaveAlertItem[] = [];
            if (sheetAlerts.source === 'google_sheet') {
              baseItems = sheetAlerts.items;
            } else if (sheetAlerts.source === 'none') {
              baseItems = await listOfficeLeaveRequestsForAlerts(resolved).catch(() => []);
            }
            if (activeUid && auth.currentUser?.uid !== activeUid) return;
            const seen = new Set(baseItems.map((i) => i.id));
            const merged = [...baseItems, ...fdAlerts.filter((fd) => !seen.has(fd.id))];
            setLeaveAlertItems(merged);
          })
          .catch(() => {
            if (!activeUid || auth.currentUser?.uid === activeUid) {
              setLeaveAlertItems([]);
            }
          });

        // Phase 2: Role-scoped operational data (runs concurrently without blocking dashboard render)
        const secIds = resolved.assignedSections || [];
        const subIds = resolved.assignedSubSections || [];
        const hasRegistryOrOrgAccess =
          resolved.isExecutiveOversight ||
          secIds.includes('14') ||
          secIds.includes('15') ||
          secIds.includes('01') ||
          secIds.includes('02') ||
          secIds.includes('09') ||
          subIds.includes('14c');
        const hasReportAccess =
          resolved.isExecutiveOversight || Boolean(resolved.staffProfile?.canCompileAdminReport);

        const bgTasks: Promise<void>[] = [
          Promise.all([
            listSubjectRecords().catch(() => []),
            listOfficerProgress().catch(() => []),
            listGovernancePlans().catch(() => []),
          ]).then(([records, progress, govPlans]) => {
            if (activeUid && auth.currentUser?.uid !== activeUid) return;
            setSubjectRecords(records);
            setOfficerProgress(progress);
            setGovernancePlans(govPlans);
          }),
        ];

        if (hasRegistryOrOrgAccess || forceFull) {
          loadedScopesRef.current.registry = true;
          bgTasks.push(
            Promise.all([
              listBeneficiaries().catch(() => []),
              listWelfareActivities().catch(() => []),
              listVoluntaryOrgs().catch(() => []),
            ]).then(([bens, welfare, orgs]) => {
              if (activeUid && auth.currentUser?.uid !== activeUid) return;
              setBeneficiaries(bens);
              setWelfareActivities(welfare);
              setVoluntaryOrgs(orgs);
            })
          );
        }

        if (hasReportAccess || forceFull) {
          loadedScopesRef.current.chapters = true;
          bgTasks.push(
            listAdminReportChapters()
              .then((chapters) => {
                if (activeUid && auth.currentUser?.uid !== activeUid) return;
                setAdminReportChapters(chapters);
              })
              .catch(() => undefined)
          );
        }

        if (forceFull) {
          loadedScopesRef.current.district = true;
          bgTasks.push(
            Promise.all([
              listOfficeDirectory().catch(() => []),
              listDistrictSubmissions(resolved).catch(() => []),
              listLeaveEscalations(resolved).catch(() => []),
              listInterOfficeTransfers(resolved).catch(() => []),
            ]).then(([offDir, distSubs, leaveEscs, interTrfs]) => {
              if (activeUid && auth.currentUser?.uid !== activeUid) return;
              setOfficeDirectory(offDir);
              setDistrictSubmissions(distSubs);
              setLeaveEscalations(leaveEscs);
              setInterOfficeTransfers(interTrfs);
            })
          );
          if (resolved.isSystemAdmin || resolved.isSuperAdmin || resolved.isDistrictOversight) {
            loadedScopesRef.current.access = true;
            bgTasks.push(
              Promise.all([
                listAuditLogs(resolved.isSuperAdmin).catch(() => []),
                resolved.isSuperAdmin ? listSuperAdmins().catch(() => []) : Promise.resolve([]),
              ]).then(([logs, saList]) => {
                if (activeUid && auth.currentUser?.uid !== activeUid) return;
                setAuditLogs(logs);
                setSuperAdmins(saList);
              })
            );
          }
        }

        await Promise.all(bgTasks);
      } finally {
        setExternalAppsLoaded(true);
        setLoadingData(false);
      }
    },
    [isStandaloneTab]
  );

  // Lazy-load secondary collections only when an officer opens those heavy views
  useEffect(() => {
    if (!user || !identity || (!identity.isActive && !identity.isSuperAdmin)) return;
    const scope = loadedScopesRef.current;
    if (
      (activeView === 'registry' ||
        activeView === 'welfare' ||
        activeView === 'orgs' ||
        activeView === 'sheets' ||
        activeView === 'admin_report' ||
        activeView === 'access') &&
      !scope.registry
    ) {
      scope.registry = true;
      void Promise.all([
        listBeneficiaries().catch(() => []),
        listWelfareActivities().catch(() => []),
        listVoluntaryOrgs().catch(() => []),
      ]).then(([bens, welfare, orgs]) => {
        if (auth.currentUser?.uid !== user.uid) return;
        setBeneficiaries(bens);
        setWelfareActivities(welfare);
        setVoluntaryOrgs(orgs);
      });
    }
    if (
      (activeView === 'admin_report' ||
        activeView === 'progress' ||
        activeView === 'district_hub' ||
        activeView === 'access') &&
      !scope.chapters
    ) {
      scope.chapters = true;
      void listAdminReportChapters()
        .then((chapters) => {
          if (auth.currentUser?.uid === user.uid) setAdminReportChapters(chapters);
        })
        .catch(() => undefined);
    }
    if ((activeView === 'district_hub' || activeView === 'access') && !scope.district) {
      scope.district = true;
      void Promise.all([
        listOfficeDirectory().catch(() => []),
        listDistrictSubmissions(identity).catch(() => []),
        listLeaveEscalations(identity).catch(() => []),
        listInterOfficeTransfers(identity).catch(() => []),
      ]).then(([offDir, distSubs, leaveEscs, interTrfs]) => {
        if (auth.currentUser?.uid !== user.uid) return;
        setOfficeDirectory(offDir);
        setDistrictSubmissions(distSubs);
        setLeaveEscalations(leaveEscs);
        setInterOfficeTransfers(interTrfs);
      });
    }
    if (activeView === 'access' && !scope.access) {
      scope.access = true;
      if (identity.isSystemAdmin || identity.isSuperAdmin || identity.isDistrictOversight) {
        void Promise.all([
          listAuditLogs(identity.isSuperAdmin).catch(() => []),
          identity.isSuperAdmin ? listSuperAdmins().catch(() => []) : Promise.resolve([]),
        ]).then(([logs, saList]) => {
          if (auth.currentUser?.uid !== user.uid) return;
          setAuditLogs(logs);
          setSuperAdmins(saList);
        });
      }
    }
  }, [activeView, user, identity]);

  // Targeted single-collection refresh helpers (avoids re-downloading all 18 collections on every save)
  const refreshStaffOnly = useCallback(async () => {
    setStaffMembers(await listStaffMembers());
  }, []);
  const refreshSchemasOnly = useCallback(async () => {
    setSectionSchemas(await listSectionSchemas());
  }, []);
  const refreshSubjectRecordsOnly = useCallback(async () => {
    setSubjectRecords(await listSubjectRecords());
  }, []);
  const refreshOfficerProgressOnly = useCallback(async () => {
    setOfficerProgress(await listOfficerProgress());
  }, []);
  const refreshGovernancePlansOnly = useCallback(async () => {
    setGovernancePlans(await listGovernancePlans());
  }, []);
  const refreshBeneficiariesOnly = useCallback(async () => {
    setBeneficiaries(await listBeneficiaries());
  }, []);
  const refreshWelfareOnly = useCallback(async () => {
    setWelfareActivities(await listWelfareActivities());
  }, []);
  const refreshVoluntaryOrgsOnly = useCallback(async () => {
    setVoluntaryOrgs(await listVoluntaryOrgs());
  }, []);
  const refreshAdminChaptersOnly = useCallback(async () => {
    setAdminReportChapters(await listAdminReportChapters());
  }, []);
  const refreshSheetSettingsOnly = useCallback(async () => {
    setAllSheetSettings(await listAllSheetSettings());
  }, []);
  const refreshDistrictHubOnly = useCallback(async (id: ResolvedIdentity) => {
    const [offDir, distSubs, leaveEscs, interTrfs] = await Promise.all([
      listOfficeDirectory().catch(() => []),
      listDistrictSubmissions(id).catch(() => []),
      listLeaveEscalations(id).catch(() => []),
      listInterOfficeTransfers(id).catch(() => []),
    ]);
    setOfficeDirectory(offDir);
    setDistrictSubmissions(distSubs);
    setLeaveEscalations(leaveEscs);
    setInterOfficeTransfers(interTrfs);
  }, []);
  const refreshAccessControlOnly = useCallback(async (id: ResolvedIdentity) => {
    const [staff, logs, saList] = await Promise.all([
      listStaffMembers(),
      id.isSystemAdmin || id.isSuperAdmin || id.isDistrictOversight
        ? listAuditLogs(id.isSuperAdmin).catch(() => [])
        : Promise.resolve([]),
      id.isSuperAdmin ? listSuperAdmins().catch(() => []) : Promise.resolve([]),
    ]);
    setStaffMembers(staff);
    setAuditLogs(logs);
    setSuperAdmins(saList);
  }, []);

  const refreshIdentityAndData = useCallback(
    async (currentUser: User) => {
      if (needsEmailVerificationGate(currentUser)) {
        setIdentity(null);
        return;
      }
      const resolved = await resolveUserIdentity(currentUser);
      setIdentity(resolved);
      if (resolved.isActive || resolved.isSuperAdmin) {
        await loadWorkspaceData(resolved);
      }
    },
    [loadWorkspaceData]
  );

  useEffect(() => {
    if (activeView !== 'dashboard' || !identity || !user || !externalAppsLoaded) return;
    const resolvedLeaveUrl = validGasUrlOnly(externalAppsConfig.leaveAppUrl);
    const key = `${user.uid}::${identity.officeId}::${resolvedLeaveUrl}`;
    const now = Date.now();
    if (lastLeaveAlertsSyncRef.current.key === key && now - lastLeaveAlertsSyncRef.current.ts < 15000) {
      return;
    }
    lastLeaveAlertsSyncRef.current = { key, ts: now };
    let cancelled = false;
    if (!resolvedLeaveUrl) {
      Promise.all([
        listOfficeLeaveRequestsForAlerts(identity).catch(() => [] as DashboardLeaveAlertItem[]),
        listOfficeFieldDutiesForAlerts(identity).catch(() => [] as DashboardLeaveAlertItem[]),
      ])
        .then(([fsAlerts, fdAlerts]) => {
          if (cancelled || auth.currentUser?.uid !== user.uid) return;
          const seen = new Set(fsAlerts.map((i) => i.id));
          setLeaveAlertItems([...fsAlerts, ...fdAlerts.filter((fd) => !seen.has(fd.id))]);
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    Promise.all([
      fetchLiveGoogleSheetLeaveAlerts({
        officeId: identity.officeId,
        scriptUrl: resolvedLeaveUrl,
        portalUid: user.uid,
        portalNic: identity.staffProfile?.nic || '',
        portalEmail: user.email || identity.staffProfile?.email || '',
        isPortalSuperAdmin: identity.isSuperAdmin || identity.effectiveRole === 'super_admin',
        getFirebaseIdToken: () =>
          auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null),
      }).catch(() => ({ source: 'none' as const, items: [] as DashboardLeaveAlertItem[] })),
      listOfficeFieldDutiesForAlerts(identity).catch(() => [] as DashboardLeaveAlertItem[]),
    ])
      .then(([res, fdAlerts]) => {
        if (cancelled || auth.currentUser?.uid !== user.uid) return;
        const base = res.source === 'google_sheet' ? res.items : [];
        const seen = new Set(base.map((i) => i.id));
        setLeaveAlertItems([...base, ...fdAlerts.filter((fd) => !seen.has(fd.id))]);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeView, identity, user, externalAppsLoaded, externalAppsConfig.leaveAppUrl]);

  useEffect(() => {
    const unsubscribe = subscribeToAuth(async (firebaseUser, isSigningInNow) => {
      if (isSigningInNow) return;
      if (firebaseUser) {
        setUser(firebaseUser);
        if (needsEmailVerificationGate(firebaseUser)) {
          setIdentity(null);
          setIsCheckingAuth(false);
          return;
        }
        try {
          await refreshIdentityAndData(firebaseUser);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to verify staff profile.';
          setAuthNotice(
            msg.startsWith('{')
              ? t(
                  lang,
                  'දත්ත පද්ධති පරීක්ෂාව අසාර්ථක විය. කරුණාකර නැවත පිවිසෙන්න.',
                  'Database access verification failed. Please sign in again.',
                  'தரவுத்தள அணுகல் சரிபார்ப்பு தோல்வியடைந்தது.'
                )
              : msg
          );
          setUser(null);
        } finally {
          setIsCheckingAuth(false);
        }
      } else {
        setUser(null);
        setIdentity(null);
        setSectionSchemas({});
        setSubjectRecords([]);
        setOfficerProgress([]);
        setGovernancePlans([]);
        setAdminReportChapters([]);
        setBeneficiaries([]);
        setWelfareActivities([]);
        setVoluntaryOrgs([]);
        setAllSheetSettings({});
        setStaffMembers([]);
        setSuperAdmins([]);
        setAuditLogs([]);
        setOfficeDirectory([]);
        setActiveOfficeSelfEntry(null);
        setDistrictSubmissions([]);
        setLeaveEscalations([]);
        setInterOfficeTransfers([]);
        setAppNotifications([]);
        setShowNotificationsDrawer(false);
        loadedScopesRef.current = { uid: '', registry: false, chapters: false, district: false, access: false };
        setIsCheckingAuth(false);
      }
    });
    return unsubscribe;
  }, [refreshIdentityAndData, lang]);

  const primarySheetSetting = allSheetSettings['sheet_config'] || null;

  const governanceCounts = useMemo(() => {
    const counts: Partial<Record<GovernanceModuleId, number>> = {};
    for (const row of governancePlans) {
      counts[row.moduleId] = (counts[row.moduleId] || 0) + 1;
    }
    return counts;
  }, [governancePlans]);

  const adminReportCompletedCount = useMemo(() => {
    const activeYears = adminReportChapters.filter(
      (c) => c.status === 'submitted' || c.status === 'compiled' || c.status === 'final'
    );
    const uniqueCh = new Set(activeYears.map((c) => c.chapterNo));
    return uniqueCh.size;
  }, [adminReportChapters]);

  const activeOfficeEntry = useMemo(
    () => activeOfficeSelfEntry || officeDirectory.find((o) => o.id === identity?.officeId) || null,
    [activeOfficeSelfEntry, officeDirectory, identity?.officeId]
  );

  const availableGnDivisions = useMemo(() => {
    const set = new Set<string>();
    if (Array.isArray(activeOfficeEntry?.gnDivisions) && activeOfficeEntry.gnDivisions.length > 0) {
      for (const g of activeOfficeEntry.gnDivisions) {
        if (g && g.trim()) set.add(g.trim());
      }
    }
    if (set.size === 0 && Array.isArray(primarySheetSetting?.discoveredTabs)) {
      for (const tab of primarySheetSetting.discoveredTabs) {
        if (tab && tab.trim()) set.add(tab.trim());
      }
    }
    for (const b of beneficiaries) {
      if (b.gnDivision && b.gnDivision.trim()) set.add(b.gnDivision.trim());
    }
    if (set.size === 0) {
      for (const g of MATARA_GN_DIVISIONS) set.add(g);
    }
    return Array.from(set);
  }, [activeOfficeEntry, primarySheetSetting, beneficiaries]);

  // Dynamic Social Services Sections (01–18 + custom added cards)
  const allCombinedSubjectSections = useMemo(
    () => getCombinedSubjectSections(sectionSchemas),
    [sectionSchemas]
  );

  const getPortalFirebaseIdToken = useCallback(async () => {
    return user ? user.getIdToken() : null;
  }, [user]);

  const pfmsPortalUser = useMemo(() => {
    if (!user || !identity) return undefined;
    const displayName = identity.isSuperAdmin
      ? SUPER_ADMIN_DISPLAY_NAME
      : identity.staffProfile?.displayName || user.displayName || user.email || 'Officer';
    const designation = identity.isSuperAdmin
      ? SUPER_ADMIN_DISPLAY_NAME
      : identity.staffProfile?.designation || STAFF_ROLE_LABELS[identity.effectiveRole]?.en || 'Officer';
    return {
      uid: user.uid,
      email: user.email || '',
      nic: identity.staffProfile?.nic || '',
      displayName,
      designation,
      division: identity.staffProfile?.staffDivision || '',
      role: identity.effectiveRole,
      isSuperAdmin: identity.isSuperAdmin,
      isSystemAdmin: identity.isSystemAdmin,
      isExecutiveOversight: identity.isExecutiveOversight,
      assignedBranches: identity.assignedBranches,
      assignedSections: identity.assignedSections,
    };
  }, [user, identity]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const { user: signedUser, sheetsToken } = await signInBasicGoogle();
      if (sheetsToken) setSheetsAccessToken(sheetsToken);
      setUser(signedUser);
      await refreshIdentityAndData(signedUser);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setAuthNotice(
          t(
            lang,
            'Google පිවිසුම් කවුළුව සම්පූර්ණ කිරීමට පෙර වැසී ඇත (Popup Closed).',
            'Google sign-in popup was closed before finishing.',
            'Google உள்நுழைவு சாளரம் மூடப்பட்டது.'
          )
        );
      } else {
        setAuthNotice(msg || 'Sign-in cancelled or blocked.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleNicSignIn = async (nic: string, password: string) => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const { user: signedUser } = await signInWithNic(nic, password);
      setUser(signedUser);
      await refreshIdentityAndData(signedUser);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const { user: signedUser } = await signInWithEmail(email, password);
      setUser(signedUser);
      await refreshIdentityAndData(signedUser);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSendResetEmail = async (email: string) => {
    await sendResetPasswordEmail(email);
  };

  const handleReauthorizeSheets = async (preferredEmail?: string): Promise<string | null> => {
    const { sheetsToken } = await signInWithGoogleWorkspace(preferredEmail);
    if (sheetsToken) setSheetsAccessToken(sheetsToken);
    return sheetsToken;
  };

  const handleSignOut = async () => {
    clearLeaveAuthToken(null);
    lastLeaveAlertsSyncRef.current = { key: '', ts: 0 };
    setLeaveAlertItems([]);
    try {
      window.sessionStorage.removeItem('mds_leave_session_token');
      window.sessionStorage.removeItem('mds_leave_session_owner');
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const k = window.sessionStorage.key(i);
        if (k && (k.startsWith('mds_leave_session_') || k.startsWith('matara_pfms_session_v1'))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // Ignore storage access restrictions
    }
    await signOutUser();
    setActiveView('dashboard');
    setShowProfileModal(false);
    setMobileMenuOpen(false);
  };

  if (isCheckingAuth) {
    return (
      <div className="relative min-h-screen flex flex-col items-center justify-center gap-4 p-6 overflow-hidden">
        <div className="ds-ambient-orbs" aria-hidden="true">
          <div className="ds-orb ds-orb-1" />
          <div className="ds-orb ds-orb-2" />
          <div className="ds-orb ds-orb-3" />
          <div className="ds-orb ds-orb-4" />
          <div className="ds-ring ds-ring-1" />
          <div className="ds-ring ds-ring-2" />
        </div>
        <StateEmblemWatermark />
        <SriLankaEmblem className="relative z-10 w-16 h-16 animate-pulse" />
        <p className="relative z-10 text-sm font-semibold text-slate-900 dark:text-cyan-100 text-center">
          {APP_STRINGS.officeFull[lang]}...
        </p>
      </div>
    );
  }

  if (rateRouteData) {
    return (
      <Suspense fallback={<WorkspaceLoadingFallback />}>
        <PublicOfficerRatingPage
          officerNic={rateRouteData.nic}
          officerName={rateRouteData.name}
          officerDesignation={rateRouteData.desig}
          officeId={rateRouteData.office}
          districtId={rateRouteData.district}
          officeLabel={rateRouteData.officeLabel}
          officerUid={rateRouteData.uid}
          onBackToPortal={() => {
            setRateRouteData(null);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.delete('rate');
              url.searchParams.delete('name');
              url.searchParams.delete('desig');
              url.searchParams.delete('office');
              url.searchParams.delete('district');
              url.searchParams.delete('officeLabel');
              url.searchParams.delete('uid');
              window.history.replaceState({}, '', url.pathname + url.search);
            }
          }}
        />
      </Suspense>
    );
  }

  if (publicFormRoute.active) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-violet-50/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 text-slate-900 dark:text-slate-100">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85 no-print">
          <div className="mx-auto max-w-5xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <SriLankaEmblem className="w-9 h-9 shrink-0" />
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                  MATARA DS e-GOV MANAGER
                </p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t(lang, 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය · විශේෂිත පෝරම', 'Matara Kadawathsathara DS · Special Form', 'மாத்தறை கடவத் சதர பிரதேச செயலகம் · சிறப்பு படிவம்')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {(['si', 'en', 'ta'] as AppLanguage[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    lang === code
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {code === 'si' ? 'සිං' : code === 'ta' ? 'த' : 'EN'}
                </button>
              ))}
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPublicFormRoute({ active: false });
                  if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('portal');
                    url.searchParams.delete('formId');
                    url.searchParams.delete('office');
                    window.history.replaceState({}, '', url.pathname + url.search);
                  }
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                ← {user ? t(lang, 'ප්‍රධාන පුවරුවට', 'Main Dashboard', 'முகப்புப் பலகை') : t(lang, 'පිවිසුමට', 'Portal Home', 'முகப்பு')}
              </button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6">
          <Suspense fallback={<WorkspaceLoadingFallback />}>
            <DynamicFormsWorkspace
              mode="public"
              includeInternal={Boolean(user)}
              initialFormId={publicFormRoute.formId}
              officeId={publicFormRoute.officeId || identity?.officeId || undefined}
              districtId={identity?.districtId || undefined}
              currentUserUid={user?.uid}
              currentUserName={identity?.staffProfile?.displayName || user?.displayName || undefined}
              lang={lang}
            />
          </Suspense>
        </main>
        <PWAInstallButton lang={lang} variant="floating" />
        <OfflineIndicator lang={lang} />
        <VoiceInputAssistant lang={lang} />
      </div>
    );
  }

  if (!user) {

    if (showCitizenPortal) {
      return (
        <>
          <Suspense fallback={<WorkspaceLoadingFallback />}>
            <PublicCitizenPortal
              mode="public"
              initialPublicTab={citizenPortalTab}
              lang={lang}
              onChangeLang={setLang}
              darkMode={theme === 'dark'}
              onToggleDarkMode={toggleTheme}
              onBackToStaffLogin={() => {
                setShowCitizenPortal(false);
                if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('view');
                  url.searchParams.delete('tab');
                  url.searchParams.delete('ref');
                  url.searchParams.delete('portal');
                  url.searchParams.delete('hallRef');
                  url.searchParams.delete('kiosk');
                  window.history.replaceState({}, '', url.pathname + url.search);
                }
              }}
            />
          </Suspense>
          <PWAInstallButton lang={lang} variant="floating" />
          <OfflineIndicator lang={lang} />
          <VoiceInputAssistant lang={lang} />
          <Suspense fallback={null}>
            <HelpChatbotWidget
              lang={lang}
              mode="citizen"
              activeView={`citizen-${citizenPortalTab}`}
              roleLabel="Citizen"
              officeName="MATARA DS e-GOV MANAGER"
              onOpenCitizenPortal={(tab) => {
                setCitizenPortalTab(tab);
                if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  url.searchParams.set('view', 'citizen');
                  url.searchParams.set('tab', tab);
                  window.history.replaceState({}, '', url.pathname + url.search);
                }
              }}
            />
          </Suspense>
        </>
      );
    }

    return (
      <>
        <SignedOutPortal
          onSignIn={handleSignIn}
          onNicSignIn={handleNicSignIn}
          onEmailSignIn={handleEmailSignIn}
          onSendResetEmail={handleSendResetEmail}
          isSigningIn={isSigningIn}
          notice={authNotice}
          lang={lang}
          onSetLang={setLang}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenCitizenPortal={(tab = 'apply') => {
            setCitizenPortalTab(tab);
            setShowCitizenPortal(true);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.set('view', 'citizen');
              url.searchParams.set('tab', tab);
              window.history.replaceState({}, '', url.pathname + url.search);
            }
          }}
        />
        <PWAInstallButton lang={lang} variant="floating" />
        <OfflineIndicator lang={lang} />
        <VoiceInputAssistant lang={lang} />
        <Suspense fallback={null}>
          <HelpChatbotWidget
            lang={lang}
            mode="citizen"
            activeView="login"
            roleLabel="Citizen"
            officeName="MATARA DS e-GOV MANAGER"
            onOpenCitizenPortal={(tab) => {
              setCitizenPortalTab(tab);
              setShowCitizenPortal(true);
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.set('view', 'citizen');
                url.searchParams.set('tab', tab);
                window.history.replaceState({}, '', url.pathname + url.search);
              }
            }}
          />
        </Suspense>
      </>
    );
  }

  if (needsEmailVerificationGate(user)) {
    return (
      <UnverifiedEmailScreen
        email={user.email || ''}
        lang={lang}
        onResendVerification={sendVerificationToCurrentUser}
        onCheckVerified={async () => {
          const reloaded = await reloadCurrentUser();
          if (reloaded && reloaded.emailVerified) {
            setUser(reloaded);
            await refreshIdentityAndData(reloaded);
          } else {
            throw new Error(
              t(
                lang,
                'ඔබගේ Email තවමත් තහවුරු කර නැත.',
                'Email is not verified yet.',
                'மின்னஞ்சல் இன்னும் சரிபார்க்கப்படவில்லை.'
              )
            );
          }
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  if (!identity || (!identity.isActive && !identity.isSuperAdmin)) {
    return (
      <PendingAccessScreen
        staffProfile={identity?.staffProfile ?? null}
        lang={lang}
        onSignOut={handleSignOut}
        onRefresh={() => refreshIdentityAndData(user)}
        onSwitchAccount={handleSignIn}
        switchBusy={isSigningIn}
        switchNotice={authNotice}
      />
    );
  }

  const perms =
    identity.isSuperAdmin || identity.isSystemAdmin
      ? {
          canCreate: true,
          canEdit: true,
          canDelete: true,
          canManageWelfare: true,
          canSyncSheets: true,
          canExport: true,
        }
      : {
          canCreate: Boolean(identity.staffProfile?.canCreateBeneficiary),
          canEdit: Boolean(identity.staffProfile?.canEditBeneficiary),
          canDelete: Boolean(identity.staffProfile?.canDeleteBeneficiary),
          canManageWelfare: Boolean(identity.staffProfile?.canManageWelfare),
          canSyncSheets: Boolean(identity.staffProfile?.canSyncSheets),
          canExport: Boolean(identity.staffProfile?.canExportData),
        };

  const assignedBranches: BranchId[] = identity.assignedBranches;
  const assignedSections: SectionId[] = identity.assignedSections;
  const assignedSubSections: SubSectionId[] = identity.assignedSubSections;
  const customOfficerSubjects: string[] = identity.customOfficerSubjects || [];
  const isExecutiveOversight = identity.isExecutiveOversight;

  // Core DS Branches (01–08) scoped to this officer
  const sidebarBranches = isExecutiveOversight
    ? DS_BRANCHES_8
    : DS_BRANCHES_8.filter((b) => assignedBranches.includes(b.id as BranchId));

  // Dynamic Social Services Sections (01–18 + custom added cards) scoped strictly to this officer
  const sidebarSections = isExecutiveOversight
    ? allCombinedSubjectSections
    : allCombinedSubjectSections.filter(
        (s) =>
          assignedSections.includes(s.id as SectionId) ||
          s.subSections.some((sub) => assignedSubSections.includes(sub.id))
      );

  const canAccessRegistry =
    isExecutiveOversight ||
    assignedSections.includes('14') ||
    assignedSections.includes('15') ||
    assignedSections.includes('01') ||
    assignedSections.includes('02');
  const canAccessWelfare = canAccessRegistry;
  const canAccessOrgs =
    isExecutiveOversight ||
    assignedSections.includes('14') ||
    assignedSubSections.includes('14c') ||
    assignedSections.includes('09');
  const canAccessSocialServices =
    isExecutiveOversight ||
    assignedSections.length > 0 ||
    (identity.staffProfile?.staffDivision || '').toLowerCase().includes('social') ||
    (identity.staffProfile?.staffDivision || '').includes('සමාජ');
  const canAccessSheets = perms.canSyncSheets || isExecutiveOversight;
  const showAdminTab = identity.isSystemAdmin || identity.isSuperAdmin;
  const isExecOrAdminRole =
    showAdminTab ||
    isExecutiveOversight ||
    [
      'divisional_secretary',
      'assistant_ds',
      'administrative_officer',
      'district_secretary',
      'district_admin',
      'system_admin',
    ].includes(identity.effectiveRole || '');
  const isSectionHeadOrAbove =
    isExecOrAdminRole ||
    identity.effectiveRole === 'section_head' ||
    identity.effectiveRole === 'branch_staff_officer';
  const canAccessDtuDashboard =
    isExecOrAdminRole || Boolean(identity.staffProfile?.canManageOfficeOps);
  const canAccessCitizenServices =
    isSectionHeadOrAbove ||
    assignedBranches.includes('B01') ||
    assignedBranches.includes('B02');
  const canAccessCustomerFeedback =
    isSectionHeadOrAbove ||
    assignedBranches.includes('B01') ||
    assignedBranches.includes('B02');
  const canAccessDigitalPayments =
    isExecOrAdminRole ||
    assignedBranches.includes('B03') ||
    Boolean(identity.staffProfile?.canHandleMaintenancePayments) ||
    Boolean(identity.staffProfile?.canApproveMaintenancePayments);
  const canManageAllTrainings =
    isExecOrAdminRole || Boolean(identity.staffProfile?.canManageTraining);

  const handleUpdateStaff = async (
    uid: string,
    updates: StaffUpdatePayload & { adminReportChapters?: string[] }
  ) => {
    await updateStaffMember(uid, updates);
    if (uid === user?.uid) {
      setIdentity((prev) =>
        prev && prev.staffProfile
          ? { ...prev, staffProfile: { ...prev.staffProfile, ...updates } }
          : prev
      );
    }
    const profileFields = [
      updates.displayName ? `name=${updates.displayName}` : '',
      updates.nic !== undefined ? `nic=${updates.nic || '-'}` : '',
      updates.designation ? `designation=${updates.designation}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    await logAuditAction({
      user,
      identity,
      action: 'UPDATE_OFFICER_ACCESS',
      targetType: 'staff',
      targetId: uid,
      details: profileFields
        ? `Updated officer profile/access (${profileFields})`
        : `Updated officer permissions/sections`,
    });
    await refreshStaffOnly();
  };

  const handleAssignStaffBranch = async (userIdOrNic: string, branchKey: CanonicalBranchKey) => {
    const cleanKey = userIdOrNic.trim();
    if (!cleanKey) throw new Error('Officer identifier is missing.');
    const target = staffMembers.find(
      (m) =>
        m.uid === cleanKey ||
        (m.nic && m.nic.trim().toLowerCase() === cleanKey.toLowerCase())
    );
    if (!target) {
      throw new Error(`Officer record not found for "${cleanKey}".`);
    }
    const fields = buildBranchAssignmentFields(branchKey);
    await updateStaffMember(target.uid, {
      assignedBranches: fields.assignedBranches,
      assignedSections: fields.assignedSections,
      staffDivision: fields.staffDivision,
    });
    await logAuditAction({
      user,
      identity,
      action: 'ASSIGN_CANONICAL_BRANCH',
      targetType: 'staff',
      targetId: target.uid,
      details: `Assigned branch ${fields.branch.labelEn} (${branchKey})`,
    });
    await handleRefreshStaffOnly();
  };

  const handleRefreshStaffOnly = async () => {
    const staff = await listStaffMembers();
    setStaffMembers(staff);
  };

  const handleProvisionOfficer = async (
    params: ProvisionOfficerPayload,
    options?: { skipReload?: boolean }
  ) => {
    const created = await createStaffEmailAccount(
      params.email,
      params.tempPassword,
      params.displayName,
      params.nic
    );
    await createStaffProfileByAdmin({
      uid: created.uid,
      email: created.email,
      nic: params.nic,
      authType: created.authType,
      displayName: params.displayName,
      designation: params.designation,
      staffDivision: params.staffDivision,
      officeId: params.officeId || identity.officeId,
      districtId: params.districtId || identity.districtId,
      photoURL: params.photoURL,
      role: params.role,
      assignedBranches: params.assignedBranches,
      assignedSections: params.assignedSections,
      assignedSubSections: params.assignedSubSections,
      customOfficerSubjects: params.customOfficerSubjects,
      adminReportChapters: params.adminReportChapters,
      hrPlanBranches: params.hrPlanBranches,
      maintenanceCategories: params.maintenanceCategories,
      canEditResourceProfile: params.canEditResourceProfile,
      canCompileAdminReport: params.canCompileAdminReport,
      canEditHrPlan: params.canEditHrPlan,
      canManageOfficeOps: params.canManageOfficeOps,
      canEnterPostMail: params.canEnterPostMail,
      canHandleMaintenancePayments: params.canHandleMaintenancePayments,
      canApproveMaintenancePayments: params.canApproveMaintenancePayments,
    });
    const isExec = isExecutiveRole(params.role);
    const isEditor =
      isExec ||
      params.role === 'subject_officer' ||
      params.role === 'records_officer' ||
      params.role === 'section_head' ||
      params.role === 'branch_staff_officer' ||
      params.role === 'officer';
    const cleanBranches = Array.isArray(params.assignedBranches)
      ? params.assignedBranches.filter(Boolean).slice(0, 1)
      : [];
    const resolvedOfficeId = params.officeId || identity.officeId;
    const resolvedDistrictId = params.districtId || identity.districtId;
    const optimisticMember: StaffMember = {
      uid: created.uid,
      email: created.email,
      nic: params.nic ? normalizeNic(params.nic) : '',
      authType: created.authType,
      displayName: params.displayName,
      designation: params.designation || 'Subject Officer',
      staffDivision: params.staffDivision || 'ආයතන අංශය (Establishments)',
      officeId: resolvedOfficeId,
      districtId: resolvedDistrictId,
      photoURL: params.photoURL || '',
      role: params.role,
      assignedBranches: isExec ? ALL_BRANCH_IDS : cleanBranches,
      assignedSections: isExec ? ALL_SECTION_IDS : cleanBranches.length > 0 ? [] : params.assignedSections,
      assignedSubSections: isExec
        ? ALL_SUBSECTION_IDS
        : cleanBranches.length > 0
        ? []
        : params.assignedSubSections,
      customOfficerSubjects: params.customOfficerSubjects || [],
      adminReportChapters: isExec ? [] : params.adminReportChapters || [],
      hrPlanBranches: isExec ? [] : params.hrPlanBranches || [],
      maintenanceCategories: isExec ? [] : params.maintenanceCategories || [],
      status: 'active',
      canCreateBeneficiary: isEditor,
      canEditBeneficiary: isEditor,
      canDeleteBeneficiary: isEditor,
      canManageWelfare: isEditor,
      canSyncSheets:
        isExec || params.role === 'section_head' || params.role === 'branch_staff_officer',
      canExportData: true,
      canEditResourceProfile: Boolean(params.canEditResourceProfile ?? isExec),
      canCompileAdminReport: Boolean(params.canCompileAdminReport ?? isExec),
      canEditHrPlan: Boolean(
        params.canEditHrPlan ??
          (isExec || params.role === 'section_head' || params.role === 'branch_staff_officer')
      ),
      canManageOfficeOps: Boolean(params.canManageOfficeOps ?? isExec),
      canEnterPostMail: Boolean(params.canEnterPostMail ?? isExec),
      canHandleMaintenancePayments: Boolean(params.canHandleMaintenancePayments ?? isExec),
      canApproveMaintenancePayments: Boolean(params.canApproveMaintenancePayments ?? isExec),
    };
    setStaffMembers((prev) => {
      const rest = prev.filter((m) => m.uid !== created.uid);
      return [optimisticMember, ...rest];
    });
    await logAuditAction({
      user,
      identity,
      action: 'PROVISION_STAFF_ACCOUNT',
      targetType: 'staff',
      targetId: created.uid,
      details: `Provisioned officer ${params.nic || created.email} (${params.role})`,
    });
    if (!options?.skipReload) {
      await refreshStaffOnly();
    }
  };

  const handleSwitchOfficerToNicLogin = async (
    officerSnapshot: StaffMember,
    tempPassword: string,
    targetNic: string
  ) => {
    const cleanNic = normalizeNic(targetNic);
    if (!cleanNic) {
      throw new Error('Valid NIC number is required.');
    }
    const created = await createStaffEmailAccount(
      '',
      tempPassword,
      officerSnapshot.displayName,
      cleanNic
    );
    await createStaffProfileByAdmin({
      uid: created.uid,
      email: created.email,
      nic: cleanNic,
      authType: 'nic_password',
      displayName: officerSnapshot.displayName,
      designation: officerSnapshot.designation,
      staffDivision: officerSnapshot.staffDivision,
      officeId: officerSnapshot.officeId || identity.officeId,
      districtId: officerSnapshot.districtId || identity.districtId,
      officeType: officerSnapshot.officeType,
      parentDistrictOfficeId: officerSnapshot.parentDistrictOfficeId,
      photoURL: officerSnapshot.photoURL,
      role: officerSnapshot.role,
      assignedBranches: officerSnapshot.assignedBranches || [],
      assignedSections: officerSnapshot.assignedSections || [],
      assignedSubSections: officerSnapshot.assignedSubSections || [],
      customOfficerSubjects: officerSnapshot.customOfficerSubjects || [],
      adminReportChapters: officerSnapshot.adminReportChapters || [],
      hrPlanBranches: officerSnapshot.hrPlanBranches || [],
      maintenanceCategories: officerSnapshot.maintenanceCategories || [],
      canEditResourceProfile: officerSnapshot.canEditResourceProfile,
      canCompileAdminReport: officerSnapshot.canCompileAdminReport,
      canEditHrPlan: officerSnapshot.canEditHrPlan,
      canManageOfficeOps: officerSnapshot.canManageOfficeOps,
      canEnterPostMail: officerSnapshot.canEnterPostMail,
      canHandleMaintenancePayments: officerSnapshot.canHandleMaintenancePayments,
      canApproveMaintenancePayments: officerSnapshot.canApproveMaintenancePayments,
      canCreateBeneficiary: officerSnapshot.canCreateBeneficiary,
      canEditBeneficiary: officerSnapshot.canEditBeneficiary,
      canDeleteBeneficiary: officerSnapshot.canDeleteBeneficiary,
      canManageWelfare: officerSnapshot.canManageWelfare,
      canSyncSheets: officerSnapshot.canSyncSheets,
      canExportData: officerSnapshot.canExportData,
      canManageHalls: officerSnapshot.canManageHalls,
      canManageHallPayments: officerSnapshot.canManageHallPayments,
      canManageTraining: officerSnapshot.canManageTraining,
      status: 'active',
    });
    if (created.uid !== officerSnapshot.uid && officerSnapshot.uid !== user.uid) {
      const isSuperTarget = superAdmins.some((sa) => sa.uid === officerSnapshot.uid);
      if (!isSuperTarget) {
        await deleteStaffMember(officerSnapshot.uid);
      }
    }
    await logAuditAction({
      user,
      identity,
      action: 'SWITCH_TO_NIC_LOGIN',
      targetType: 'staff',
      targetId: created.uid,
      details: `Enabled NIC+Password login for ${officerSnapshot.displayName} (${cleanNic}) replacing ${officerSnapshot.email}`,
    });
    await refreshStaffOnly();
  };

  const currentAvatarUrl = identity.isSuperAdmin
    ? ''
    : identity.staffProfile?.photoURL || user.photoURL || '';
  const currentOfficerName = identity.isSuperAdmin
    ? SUPER_ADMIN_DISPLAY_NAME
    : identity.staffProfile?.displayName || user.displayName || user.email || 'Officer';
  const currentRoleLabel = identity.isSuperAdmin
    ? SUPER_ADMIN_DISPLAY_NAME
    : identity.staffProfile?.designation ||
      STAFF_ROLE_LABELS[identity.effectiveRole]?.[lang] ||
      'Officer';
  const localizedOfficeName =
    (lang === 'si'
      ? officeConfig.officeNameSi
      : lang === 'ta'
      ? officeConfig.officeNameTa
      : officeConfig.officeNameEn) || APP_STRINGS.officeFull[lang];
  const activeOfficeDisplayName = activeOfficeEntry
    ? lang === 'si'
      ? activeOfficeEntry.nameSi || activeOfficeEntry.nameEn
      : lang === 'ta'
      ? activeOfficeEntry.nameTa || activeOfficeEntry.nameEn
      : activeOfficeEntry.nameEn
    : localizedOfficeName;
  const unreadNotificationsCount = appNotifications.filter(
    (n) => !(n.readByUids || []).includes(user.uid)
  ).length;
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  const handleSubmitPayloadToDistrict = async (params: {
    submissionType: DistrictSubmissionType;
    referenceTitle: string;
    reportYear: string;
    periodScope: string;
    divisionName: string;
    payloadSummary: string;
    rowCount: number;
    payloadItems?: Array<Record<string, string>>;
  }) => {
    const verifyCode = generateStampVerifyCode('DST');
    const parentDistOfficeId =
      activeOfficeEntry?.parentDistrictOfficeId ||
      identity.staffProfile?.parentDistrictOfficeId ||
      `${identity.districtId}_DIST`;
    const subId = await createDistrictSubmission(
      {
        officeId: identity.officeId,
        officeName: activeOfficeDisplayName,
        districtId: identity.districtId,
        parentDistrictOfficeId: parentDistOfficeId,
        submissionType: params.submissionType,
        referenceTitle: params.referenceTitle,
        reportYear: params.reportYear,
        periodScope: params.periodScope,
        divisionName: params.divisionName,
        payloadSummary: params.payloadSummary,
        rowCount: params.rowCount,
        payloadItems: params.payloadItems,
        qrVerifyCode: verifyCode,
      },
      user,
      currentOfficerName,
      currentRoleLabel
    );
    await issueQrVerification(
      {
        verifyCode,
        officeId: identity.officeId,
        officeName: activeOfficeDisplayName,
        districtId: identity.districtId,
        docType: 'district_submission',
        docRef: params.referenceTitle,
        docTitle: params.referenceTitle,
        subjectName: `${params.divisionName} (${params.reportYear})`,
        approvedByDesignation: currentRoleLabel,
        summaryNote: `${params.rowCount} items submitted to District Secretariat`,
      },
      user,
      currentOfficerName
    );
    await createAppNotification(
      {
        targetOfficeId: parentDistOfficeId,
        targetDistrictId: identity.districtId,
        category: 'district_submission',
        titleSi: `${activeOfficeDisplayName} වෙතින් නව වාර්තාවක්`,
        titleEn: `New submission from ${activeOfficeDisplayName}`,
        messageSi: `${params.referenceTitle} (${params.reportYear}) දිස්ත්‍රික් ලේකම් කාර්යාලයට එවන ලදී.`,
        messageEn: `${params.referenceTitle} (${params.reportYear}) submitted to District Secretariat.`,
        linkView: 'district_hub',
        refId: subId,
      },
      user,
      currentOfficerName
    );
    await logAuditAction({
      user,
      identity,
      action: 'SUBMIT_TO_DISTRICT_SECRETARIAT',
      targetType: 'district_submissions',
      targetId: subId,
      details: `${params.referenceTitle} (${params.reportYear}) sent to ${parentDistOfficeId}`,
    });
    if (loadedScopesRef.current.district) {
      await refreshDistrictHubOnly(identity);
    }
  };

  const navigateToSection = (sectionId: WorkspaceSectionId, subSectionId?: SubSectionId) => {
    const allSubs = getCombinedSubSections(sectionId, sectionSchemas, lang);
    let targetSub: SubSectionId = subSectionId || 'main';
    if (!subSectionId && allSubs.length > 0) {
      const builtIn = allSubs.filter((s) => !s.isCustomSubSection);
      if (builtIn.length > 0) {
        const firstAllowed = isExecutiveOversight
          ? builtIn[0]
          : builtIn.find((sub) => assignedSubSections.includes(sub.id)) || builtIn[0];
        targetSub = firstAllowed?.id || 'main';
      } else {
        targetSub = allSubs[0]?.id || 'main';
      }
    }
    setSelectedSectionId(sectionId);
    setSelectedSubSectionId(targetSub);
    setActiveView('section');
    setExpandedSidebarSecs((prev) => ({ ...prev, [sectionId]: true }));
    setMobileMenuOpen(false);
  };

  const openProfileModal = () => {
    setMyNameInput(identity.staffProfile?.displayName || currentOfficerName);
    setMyDesignationInput(identity.staffProfile?.designation || currentRoleLabel);
    setMyPhotoInput(currentAvatarUrl);
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setProfileMsg(null);
    setShowProfileModal(true);
  };

  const handleMyPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressProfileImageToDataUrl(file);
      setMyPhotoInput(dataUrl);
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Image upload failed.',
      });
    }
  };

  const handleSaveMyPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity.staffProfile) {
      setProfileMsg({
        type: 'err',
        text: t(
          lang,
          'Bootstrap Super Admin ගිණුම සඳහා Google පැතිකඩ ඡායාරූපය භාවිතා වේ.',
          'Bootstrap super admin uses Google profile automatically.',
          'முதன்மை நிர்வாகி Google சுயவிவரத்தைப் பயன்படுத்துகிறது.'
        ),
      });
      return;
    }
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      await updateOwnProfile(user.uid, {
        displayName: myNameInput.trim() || identity.staffProfile.displayName,
        designation: myDesignationInput.trim() || identity.staffProfile.designation,
        photoURL: myPhotoInput,
      });
      await refreshIdentityAndData(user);
      setProfileMsg({
        type: 'ok',
        text: t(
          lang,
          'ඔබගේ පැතිකඩ තොරතුරු යාවත්කාලීන කරන ලදී.',
          'Your profile details have been updated.',
          'உங்கள் சுயவிவர விவரங்கள் புதுப்பிக்கப்பட்டன.'
        ),
      });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    } finally {
      setProfileBusy(false);
    }
  };

  const handleChangeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 6) {
      setProfileMsg({
        type: 'err',
        text: t(lang, 'නව මුරපදය අවම අක්ෂර 6ක් විය යුතුය.', 'Min 6 characters required.', 'குறைந்தது 6 எழுத்துகள்.'),
      });
      return;
    }
    if (newPw !== confirmPw) {
      setProfileMsg({
        type: 'err',
        text: t(lang, 'නව මුරපද දෙක නොගැලපේ.', 'Passwords do not match.', 'கடவுச்சொற்கள் பொருந்தவில்லை.'),
      });
      return;
    }
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      const outcome = await changeCurrentUserPassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setProfileMsg({
        type: 'ok',
        text:
          outcome === 'linked'
            ? t(lang, 'මුරපද පිවිසුම සම්බන්ධ කරන ලදී.', 'Password sign-in linked.', 'கடவுச்சொல் இணைக்கப்பட்டது.')
            : t(lang, 'මුරපදය වෙනස් කරන ලදී.', 'Password updated.', 'கடவுச்சொல் மாற்றப்பட்டது.'),
      });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Password update failed.',
      });
    } finally {
      setProfileBusy(false);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full text-white">
      {/* Brand Header */}
      <div className="p-4 border-b border-purple-500/50 dark:border-white/12 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveView('dashboard');
            setMobileMenuOpen(false);
          }}
          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
        >
          {officeConfig.logoUrl ? (
            <img
              src={officeConfig.logoUrl}
              alt={officeConfig.appTitle}
              className="w-10 h-10 object-contain shrink-0 drop-shadow-sm"
            />
          ) : (
            <SriLankaEmblem className="w-10 h-10 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="font-display font-extrabold text-[13px] text-white tracking-tight truncate">
              {officeConfig.appTitle || APP_STRINGS.brandMain}
            </p>
            <p className="text-[10px] font-medium text-purple-100 dark:text-cyan-200/80 truncate">
              {activeOfficeDisplayName}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-white/15 text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Officer Profile Card: Photo ABOVE Name & Designation */}
      <div className="p-3.5 border-b border-purple-500/50 dark:border-white/12">
        <button
          type="button"
          onClick={openProfileModal}
          className="w-full rounded-2xl p-3 bg-purple-800/80 dark:bg-slate-900/60 border border-purple-400/35 dark:border-white/15 hover:bg-purple-800 dark:hover:bg-white/12 transition-colors flex flex-col items-center text-center cursor-pointer"
        >
          {currentAvatarUrl ? (
            <img
              src={currentAvatarUrl}
              alt={currentOfficerName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border-2 border-white/80 dark:border-cyan-400/40 mb-2"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-purple-600/70 dark:bg-slate-800 border border-white/30 flex items-center justify-center text-white mb-2">
              <UserCircle2 className="w-9 h-9" />
            </div>
          )}
          <p className="text-xs font-bold text-white leading-snug line-clamp-1">
            {currentOfficerName}
          </p>
          <p className="text-[11px] font-medium text-purple-100 dark:text-slate-300 leading-snug line-clamp-1 mt-0.5">
            {currentRoleLabel}
          </p>
          <span className="mt-1.5 text-[10px] font-semibold text-purple-200 dark:text-cyan-300 inline-flex items-center gap-1">
            <Camera className="w-3 h-3" />
            <span>{t(lang, 'පැතිකඩ / මුරපදය', 'Update Profile / Password', 'சுயவிவரம் / கடவுச்சொல்')}</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowNameBoardModal(true);
            setMobileMenuOpen(false);
          }}
          className="mt-2 w-full rounded-xl px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/40 text-amber-100 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <IdCard className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {t(lang, 'නාම පුවරුව & ID (QR)', 'Name Board & QR ID Card', 'பெயர்ப்பலகை & ID (QR)')}
          </span>
        </button>

        {customOfficerSubjects.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1 px-0.5">
            {customOfficerSubjects.slice(0, 4).map((subj, idx) => (
              <span
                key={`${subj}-${idx}`}
                className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/15 text-white border border-white/25 truncate max-w-full"
              >
                {subj}
              </span>
            ))}
            {customOfficerSubjects.length > 4 && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white/15 text-purple-100">
                +{customOfficerSubjects.length - 4}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Navigation Tree */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1 text-xs">
        <button
          type="button"
          onClick={() => {
            setActiveView('dashboard');
            setMobileMenuOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl font-semibold transition-colors cursor-pointer ${
            activeView === 'dashboard'
              ? 'bg-white text-purple-900 font-bold dark:bg-purple-600 dark:text-white'
              : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" />
          <span className="truncate">{APP_STRINGS.nav.dashboard[lang]}</span>
        </button>

        {/* Core DS Branches (01–09 incl. Social Services) */}
        {(sidebarBranches.length > 0 || canAccessSocialServices) && (
          <>
            <div className="pt-3.5 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-purple-200 dark:text-cyan-300/80">
              {APP_STRINGS.nav.coreBranchesGroup[lang]} ({sidebarBranches.length + (canAccessSocialServices ? 1 : 0)})
            </div>

            {[
              ...sidebarBranches
                .filter((b) => b.id !== 'B09')
                .map((br) => ({ kind: 'branch' as const, br })),
              ...(canAccessSocialServices ? [{ kind: 'social' as const }] : []),
              ...sidebarBranches
                .filter((b) => b.id === 'B09')
                .map((br) => ({ kind: 'branch' as const, br })),
            ].map((entry) => {
              if (entry.kind === 'social') {
                return (
                  <button
                    key="social_services_09"
                    type="button"
                    onClick={() => {
                      setActiveView('social_services');
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 text-left px-2.5 py-2 rounded-xl font-semibold min-w-0 cursor-pointer transition-colors ${
                      activeView === 'social_services' ||
                      (activeView === 'section' && !isBranchId(selectedSectionId)) ||
                      activeView === 'registry' ||
                      activeView === 'welfare' ||
                      activeView === 'orgs'
                        ? 'bg-white text-purple-900 font-bold dark:bg-purple-600 dark:text-white'
                        : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <span
                      className={`font-mono-tabular text-[10px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 ${
                        activeView === 'social_services' ||
                        (activeView === 'section' && !isBranchId(selectedSectionId)) ||
                        activeView === 'registry' ||
                        activeView === 'welfare' ||
                        activeView === 'orgs'
                          ? 'bg-purple-100 text-purple-900 dark:bg-white/25 dark:text-white'
                          : 'bg-white/15 text-white border border-white/25 dark:bg-cyan-400/20 dark:text-cyan-200 dark:border-cyan-400/30'
                      }`}
                    >
                      09
                    </span>
                    <span className="truncate">
                      {t(lang, 'සමාජ සේවා අංශය', 'Social Services', 'சமூக சேவைகள்')}
                    </span>
                  </button>
                );
              }

              const { br } = entry;
              const isBrSelected = activeView === 'section' && selectedSectionId === br.id;
              const isBrExpanded = Boolean(expandedSidebarSecs[br.id] || isBrSelected);
              const customBrSubs = getCombinedSubSections(br.id, sectionSchemas, lang);
              const brLabel = lang === 'si' ? br.shortSi : lang === 'ta' ? br.shortTa : br.shortEn;

              return (
                <div key={br.id} className="space-y-0.5">
                  <div
                    className={`flex items-center rounded-xl transition-colors ${
                      isBrSelected
                        ? 'bg-white text-purple-900 font-bold dark:bg-purple-600 dark:text-white'
                        : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => navigateToSection(br.id)}
                      className="flex-1 flex items-center gap-2 text-left px-2.5 py-2 font-semibold min-w-0 cursor-pointer"
                    >
                      <span
                        className={`font-mono-tabular text-[10px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 ${
                          isBrSelected
                            ? 'bg-purple-100 text-purple-900 dark:bg-white/25 dark:text-white'
                            : 'bg-white/15 text-white border border-white/25 dark:bg-cyan-400/20 dark:text-cyan-200 dark:border-cyan-400/30'
                        }`}
                      >
                        {br.codeNumber || br.id}
                      </span>
                      <span className="truncate">{brLabel}</span>
                    </button>
                    {customBrSubs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSidebarSecs((prev) => ({ ...prev, [br.id]: !isBrExpanded }))
                        }
                        className="p-2 opacity-80 hover:opacity-100 cursor-pointer"
                        aria-label="Toggle branch sub-sections"
                      >
                        {isBrExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {customBrSubs.length > 0 && isBrExpanded && (
                    <div className="pl-4 pr-1 space-y-0.5 border-l border-purple-300/40 dark:border-cyan-400/25 ml-4">
                      {customBrSubs.map((sub) => {
                        const isSubActive =
                          activeView === 'section' &&
                          selectedSectionId === br.id &&
                          selectedSubSectionId === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => navigateToSection(br.id, sub.id)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] leading-snug transition-colors cursor-pointer ${
                              isSubActive
                                ? 'bg-white/25 text-white font-bold'
                                : 'text-purple-100 hover:bg-white/12 dark:text-slate-300 dark:hover:bg-white/10'
                            }`}
                          >
                            <span className="line-clamp-2">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {/* Governance, Resource Profile & Planning */}
        <div className="pt-3.5 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-purple-200 dark:text-cyan-300/80">
          {APP_STRINGS.nav.institutionalPlansGroup[lang]}
        </div>

        {(
          [
            { id: 'resource_profile', Icon: Layers, label: APP_STRINGS.nav.resourceProfile[lang] },
            { id: 'admin_report', Icon: BookOpen, label: `${APP_STRINGS.nav.adminReport[lang]} (${adminReportCompletedCount}/16)` },
            { id: 'hr_plan', Icon: ClipboardCheck, label: APP_STRINGS.nav.hrPlan[lang] },
            { id: 'action_plan', Icon: FolderKanban, label: APP_STRINGS.nav.actionPlan[lang] },
            { id: 'strategic_plan', Icon: Compass, label: APP_STRINGS.nav.strategicPlan[lang] },
            { id: 'activity_plan', Icon: ClipboardList, label: APP_STRINGS.nav.activityPlan[lang] },
            { id: 'procurement_plan', Icon: ShoppingCart, label: APP_STRINGS.nav.procurementPlan[lang] },
            {
              id: 'progress',
              Icon: TrendingUp,
              label: t(
                lang,
                'වාර්ෂික හා කාර්තු ප්‍රගතිය',
                'Annual & Quarterly Progress',
                'வருடாந்திர & காலாண்டு முன்னேற்றம்'
              ),
            },
            {
              id: 'district_hub',
              Icon: Landmark,
              label: t(
                lang,
                'දිස්ත්‍රික් හා කාර්යාල අතර මධ්‍යස්ථානය',
                'District & Inter-Office Hub',
                'மாவட்ட & அலுவலக மையம்'
              ),
            },
          ] as const
        ).map((item) => {
          const IconComp = item.Icon;
          const isAct = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                isAct
                  ? 'bg-white text-purple-900 font-bold dark:bg-purple-600 dark:text-white'
                  : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <IconComp className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {/* 2027 Digital Transformation Suite (DTU) — Role-Gated */}
        {(canAccessDtuDashboard ||
          canAccessCitizenServices ||
          canAccessCustomerFeedback ||
          canAccessDigitalPayments) && (
          <>
            <div className="pt-3.5 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-purple-200 dark:text-emerald-300/90">
              {t(lang, '2027 ඩිජිටල් පරිවර්තනය (DTU)', '2027 Digital Suite (DTU)', '2027 டிஜிட்டல் மாற்றம் (DTU)')}
            </div>
            {(
              [
                ...(canAccessDtuDashboard
                  ? [
                      {
                        id: 'dtu_dashboard' as const,
                        Icon: Cpu,
                        label: t(lang, 'DTU මෙහෙයුම් පුවරුව (2027)', 'DTU Command Dashboard', 'DTU பலகை'),
                      },
                    ]
                  : []),
                ...(canAccessCitizenServices
                  ? [
                      {
                        id: 'citizen_services' as const,
                        Icon: Globe,
                        label: t(lang, 'මහජන e-සේවා / හමුවීම්', 'Citizen e-Services & Queue', 'பொது e-சேவைகள்'),
                      },
                    ]
                  : []),
                ...(canAccessCustomerFeedback
                  ? [
                      {
                        id: 'customer_feedback' as const,
                        Icon: Star,
                        label: APP_STRINGS.nav.customerFeedback[lang],
                      },
                    ]
                  : []),
                ...(canAccessDigitalPayments
                  ? [
                      {
                        id: 'digital_payments' as const,
                        Icon: CreditCard,
                        label: t(lang, 'GovPay & LankaQR ගෙවීම්', 'GovPay & LankaQR Hub', 'GovPay & LankaQR'),
                      },
                    ]
                  : []),
              ]
            ).map((item) => {
              const IconComp = item.Icon;
              const isAct = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                    isAct
                      ? 'bg-white text-purple-900 font-bold dark:bg-emerald-600 dark:text-white'
                      : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  <IconComp className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </>
        )}

        {/* Office Operations (+ Leave Management & Personal Files) */}
        <div className="pt-3.5 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-purple-200 dark:text-cyan-300/80">
          {APP_STRINGS.nav.officeOpsGroup[lang]}
        </div>

        {(
          [
            { id: 'post_mail', Icon: Inbox, label: APP_STRINGS.nav.postMail[lang] },
            { id: 'monthly_diary', Icon: CalendarRange, label: APP_STRINGS.nav.monthlyDiary[lang] },
            { id: 'duty_tracking', Icon: ListChecks, label: APP_STRINGS.nav.dutyTracking[lang] },
            { id: 'inventory', Icon: Package, label: APP_STRINGS.nav.inventory[lang] },
            { id: 'maintenance', Icon: Wrench, label: APP_STRINGS.nav.maintenance[lang] },
            { id: 'hall_reservation', Icon: Building2, label: APP_STRINGS.nav.hallReservation[lang] },
            { id: 'official_files', Icon: FolderKanban, label: t(lang, 'ලිපිගොනු කළමනාකරණය (OFMS)', 'Official File Management (OFMS)', 'அதிகாரப்பூர்வ கோப்பு முகாமைத்துவம்') },
            { id: 'dynamic_forms', Icon: ClipboardList, label: t(lang, 'විශේෂිත පෝරම (Forms)', 'Dynamic Forms', 'தனிப்பயன் படிவங்கள்') },
            { id: 'it_helpdesk', Icon: Headphones, label: t(lang, 'IT සහාය සේවාව (Helpdesk)', 'IT Helpdesk', 'IT உதவி மையம்') },
            { id: 'staff_training', Icon: GraduationCap, label: t(lang, 'පුහුණු හා පැය ගණන (Training)', 'Staff Training & Hours', 'பயிற்சி & மணிநேரம்') },
            { id: 'leave_management', Icon: CalendarCheck, label: APP_STRINGS.nav.leaveManagement[lang] },
            { id: 'personal_files', Icon: FolderOpen, label: APP_STRINGS.nav.personalFiles[lang] },
            { id: 'my_drive', Icon: HardDrive, label: t(lang, 'මගේ Google Drive', 'My Google Drive', 'எனது Google Drive') },
          ] as const
        ).map((item) => {
          const IconComp = item.Icon;
          const isAct = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                isAct
                  ? 'bg-white text-purple-900 font-bold dark:bg-purple-600 dark:text-white'
                  : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <IconComp className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {/* System Settings & Officer Access Control */}
        {(canAccessSheets || showAdminTab) && (
          <>
            <div className="pt-3.5 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-purple-200 dark:text-cyan-300/80">
              {t(lang, 'පද්ධති කළමනාකරණය', 'System', 'அமைப்பு')}
            </div>

            {canAccessSheets && (
              <button
                type="button"
                onClick={() => {
                  setActiveView('sheets');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                  activeView === 'sheets'
                    ? 'bg-white text-purple-900 font-bold dark:bg-purple-600 dark:text-white'
                    : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">{APP_STRINGS.nav.sheets[lang]}</span>
              </button>
            )}

            {showAdminTab && (
              <button
                type="button"
                onClick={() => {
                  setActiveView('access');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                  activeView === 'access'
                    ? 'bg-white text-purple-900 font-bold dark:bg-purple-600 dark:text-white'
                    : 'text-purple-50 hover:bg-white/15 dark:text-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span className="truncate">{APP_STRINGS.nav.access[lang]}</span>
              </button>
            )}
          </>
        )}
      </nav>
      <PWAInstallButton lang={lang} variant="sidebar" />
    </div>
  );

  if (isStandaloneTab && (activeView === 'leave_management' || activeView === 'personal_files')) {
    return (
      <div className="relative min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950">
        <OfflineIndicator lang={lang} />
        <VoiceInputAssistant lang={lang} />
        <div className="no-print h-10 px-4 bg-purple-950 dark:bg-slate-900 border-b border-white/10 flex items-center justify-between text-xs text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href={typeof window !== 'undefined' ? window.location.pathname : '/'}
              className="inline-flex items-center gap-1.5 font-semibold text-purple-100 hover:text-white whitespace-nowrap"
            >
              ← {t(lang, 'ප්‍රධාන පද්ධතිය', 'Main Portal', 'பிரதான தளம்')}
            </a>
            <span className="text-white/30">|</span>
            <span className="truncate font-medium text-purple-200">
              {activeView === 'leave_management'
                ? APP_STRINGS.nav.leaveManagement[lang]
                : APP_STRINGS.nav.personalFiles[lang]}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[11px] text-purple-200/80 truncate max-w-[200px]">
              {currentOfficerName}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold"
            >
              <LogOut className="w-3 h-3" />
              <span className="hidden sm:inline">{APP_STRINGS.actions.signOut[lang]}</span>
            </button>
          </div>
        </div>
        <div className="flex-1 p-2 sm:p-4 max-w-[1600px] w-full mx-auto">
          {!externalAppsLoaded ? (
            <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">
              {activeView === 'leave_management'
                ? t(
                    lang,
                    'නිවාඩු කළමනාකරණ පද්ධතිය විවෘත වෙමින් පවතී...',
                    'Opening Leave Management System...',
                    'விடுமுறை முகாமைத்துவ அமைப்பு திறக்கிறது...'
                  )
                : t(
                    lang,
                    'පුද්ගලික ලිපිගොනු පද්ධතිය විවෘත වෙමින් පවතී...',
                    'Opening Personal Files System...',
                    'தனிப்பட்ட கோப்புகள் அமைப்பு திறக்கிறது...'
                  )}
            </div>
          ) : (
            <Suspense fallback={<WorkspaceLoadingFallback />}>
            <div className="space-y-4">
              {activeView === 'leave_management' ? (
                <LeaveModuleWorkspace
                  key={`leave-${pfmsPortalUser?.uid || user.uid}-${identity.officeId}-${validGasUrlOnly(externalAppsConfig.leaveAppUrl) ? 'gas' : 'fs'}`}
                  externalScriptUrl={validGasUrlOnly(externalAppsConfig.leaveAppUrl) || ''}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  officeName={activeOfficeDisplayName}
                  embedded={false}
                  mainLang={lang}
                  mainTheme={theme}
                  prefillIdentifier={identity.staffProfile?.nic || (isSyntheticNicEmail(user.email) ? '' : user.email || '')}
                  canConfigureUrls={showAdminTab}
                  getFirebaseIdToken={getPortalFirebaseIdToken}
                  portalUser={pfmsPortalUser}
                  portalStaffMembers={staffMembers}
                  onAssignStaffBranch={identity.isSuperAdmin ? handleAssignStaffBranch : undefined}
                  onSaveAppsScriptUrl={
                    showAdminTab
                      ? async (url) => {
                          const next = {
                            leaveAppUrl: url,
                            leaveAppLabel: externalAppsConfig.leaveAppLabel || 'Leave Management System',
                            personalFilesAppUrl: externalAppsConfig.personalFilesAppUrl || '',
                            personalFilesAppLabel:
                              externalAppsConfig.personalFilesAppLabel || 'Personal Files System',
                          };
                          await saveExternalAppsConfig(next, user, identity.officeId);
                          setExternalAppsConfig({ ...next, updatedByUid: user.uid });
                        }
                      : undefined
                  }
                />
              ) : (
                <PersonalFilesModuleWorkspace
                  key={`pfms-${pfmsPortalUser?.uid || user.uid}-${identity.officeId}-${validGasUrlOnly(externalAppsConfig.personalFilesAppUrl) ? 'gas' : 'fs'}`}
                  externalGasUrl={validGasUrlOnly(externalAppsConfig.personalFilesAppUrl) || ''}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  officeName={activeOfficeDisplayName}
                  embedded={false}
                  mainLang={lang}
                  mainTheme={theme}
                  prefillNic={identity.staffProfile?.nic || ''}
                  portalUser={pfmsPortalUser}
                  portalStaffMembers={staffMembers}
                  onAssignStaffBranch={identity.isSuperAdmin ? handleAssignStaffBranch : undefined}
                  getFirebaseIdToken={getPortalFirebaseIdToken}
                />
              )}
              {showAdminTab && (
                <details className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 no-print">
                  <summary className="text-xs font-bold text-purple-900 dark:text-purple-300 cursor-pointer select-none">
                    {t(
                      lang,
                      'පරිපාලක: Google Sheets → Firestore මාරු කිරීම / Firestore-Only සැකසුම්',
                      'Admin: Google Sheets → Firestore Migration / Firestore-Only Settings',
                      'நிர்வாகி: Google Sheets → Firestore மாற்றம் / அமைப்புகள்'
                    )}
                  </summary>
                  <div className="mt-4 space-y-4">
                    <SheetsToFirestoreMigrationPanel
                      mode={activeView}
                      config={externalAppsConfig}
                      officeId={identity.officeId}
                      districtId={identity.districtId}
                      officeName={activeOfficeDisplayName}
                      staffMembers={staffMembers}
                      lang={lang}
                      getFirebaseIdToken={getPortalFirebaseIdToken}
                      onSwitchToFirestoreOnly={async (target) => {
                        const next = {
                          leaveAppUrl:
                            target === 'leave_management' ? '' : externalAppsConfig.leaveAppUrl || '',
                          leaveAppLabel: externalAppsConfig.leaveAppLabel || 'Leave Management System',
                          personalFilesAppUrl:
                            target === 'personal_files' ? '' : externalAppsConfig.personalFilesAppUrl || '',
                          personalFilesAppLabel:
                            externalAppsConfig.personalFilesAppLabel || 'Personal Files System',
                        };
                        await saveExternalAppsConfig(next, user, identity.officeId);
                        setExternalAppsConfig({ ...next, updatedByUid: user.uid });
                        lastLeaveAlertsSyncRef.current = { key: '', ts: 0 };
                        await logAuditAction({
                          user,
                          identity,
                          action: 'SWITCH_TO_FIRESTORE_ONLY',
                          targetType: 'system_settings',
                          targetId:
                            identity.officeId === 'MATARA_KS'
                              ? 'external_apps'
                              : `external_apps_${identity.officeId}`,
                          details: `Switched ${target} to Firestore-Only mode (${identity.officeId})`,
                        });
                      }}
                    />
                    <ConnectedAppsWorkspace
                      mode={activeView}
                      config={externalAppsConfig}
                      canConfigure={showAdminTab}
                      staffMembers={staffMembers}
                      lang={lang}
                      onUpdateStaff={handleUpdateStaff}
                      onSaveConfig={async (next) => {
                        await saveExternalAppsConfig(next, user, identity.officeId);
                        setExternalAppsConfig({
                          ...next,
                          updatedByUid: user.uid,
                        });
                        lastLeaveAlertsSyncRef.current = { key: '', ts: 0 };
                        await logAuditAction({
                          user,
                          identity,
                          action: 'UPDATE_CONNECTED_APPS_CONFIG',
                          targetType: 'system_settings',
                          targetId:
                            identity.officeId === 'MATARA_KS'
                              ? 'external_apps'
                              : `external_apps_${identity.officeId}`,
                          details: `Updated Leave/Personal Files connected app URLs (${identity.officeId})`,
                        });
                      }}
                    />
                  </div>
                </details>
              )}
            </div>
            </Suspense>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex">
      {/* Ambient 3D floating orbs & glowing rings matching frosted-glass theme */}
      <div className="ds-ambient-orbs" aria-hidden="true">
        <div className="ds-orb ds-orb-1" />
        <div className="ds-orb ds-orb-2" />
        <div className="ds-orb ds-orb-3" />
        <div className="ds-orb ds-orb-4" />
        <div className="ds-ring ds-ring-1" />
        <div className="ds-ring ds-ring-2" />
      </div>
      <StateEmblemWatermark />

      {/* Desktop Personalized Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:shrink-0 sticky top-0 h-screen z-30 glass-sidebar no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full glass-sidebar shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-20 glass-surface border-x-0 border-t-0 border-b border-white/60 dark:border-white/14 no-print">
          <div className="px-2.5 sm:px-6 h-14 flex items-center justify-between gap-1.5 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden shrink-0 p-1.5 sm:p-2 rounded-xl glass-card-subtle text-slate-900 dark:text-slate-100"
                aria-label="Open menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="font-semibold text-xs sm:text-sm text-slate-950 dark:text-white truncate">
                {activeOfficeDisplayName}
              </span>
              {(officeDirectory.length > 0 || identity.isDistrictOversight || identity.officeId !== 'MATARA_KS') && (
                <span className="hidden md:inline-block font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/50 text-purple-900 dark:text-purple-200 border border-purple-200 dark:border-purple-700 whitespace-nowrap shrink-0">
                  {identity.officeId}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0 relative">
              <button
                type="button"
                onClick={() => {
                  setQrVerifyInitialCode('');
                  setQrVerifyOpen(true);
                }}
                className="inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg glass-card-subtle text-emerald-800 dark:text-emerald-200 text-xs font-semibold hover:bg-white/80 dark:hover:bg-white/15 whitespace-nowrap cursor-pointer shrink-0"
                title={t(lang, 'ඩිජිටල් QR සත්‍යාපනය', 'Verify Digital QR Stamp', 'QR சரிபார்ப்பு')}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{t(lang, 'QR සත්‍යාපනය', 'QR Verify', 'QR சரிபார்')}</span>
              </button>

              <AccessibilityToolbar lang={lang} compact />

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNotificationsDrawer((prev) => !prev)}
                  className="relative inline-flex items-center justify-center p-1.5 rounded-lg glass-card-subtle text-slate-900 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-white/15 cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                    </span>
                  )}
                </button>

                {showNotificationsDrawer && (
                  <div className="hidden sm:block absolute right-0 mt-2 w-96 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {t(lang, 'දැනුම්දීම් (Notifications)', 'Notifications', 'அறிவிப்புகள்')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowNotificationsDrawer(false)}
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {appNotifications.length === 0 ? (
                        <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                          {t(lang, 'නව දැනුම්දීම් නොමැත.', 'No notifications yet.', 'அறிவிப்புகள் இல்லை.')}
                        </div>
                      ) : (
                        appNotifications.slice(0, 12).map((ntf) => {
                          const isRead = (ntf.readByUids || []).includes(user.uid);
                          return (
                            <button
                              key={ntf.id}
                              type="button"
                              onClick={async () => {
                                if (!isRead) {
                                  setAppNotifications((prev) =>
                                    prev.map((x) =>
                                      x.id === ntf.id
                                        ? { ...x, isRead: true, readByUids: [...(x.readByUids || []), user.uid] }
                                        : x
                                    )
                                  );
                                  void markNotificationRead(ntf.id, user.uid);
                                }
                                if (ntf.linkView === 'district_hub') {
                                  setActiveView('district_hub');
                                }
                                setShowNotificationsDrawer(false);
                              }}
                              className={`w-full text-left px-4 py-3 text-xs transition-colors cursor-pointer ${
                                isRead
                                  ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                  : 'bg-purple-50/70 dark:bg-purple-950/30 hover:bg-purple-50 dark:hover:bg-purple-950/50'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-bold text-slate-900 dark:text-white leading-snug">
                                  {lang === 'si' ? ntf.titleSi || ntf.titleEn : ntf.titleEn || ntf.titleSi}
                                </p>
                                {!isRead && <span className="w-2 h-2 rounded-full bg-purple-600 shrink-0 mt-1" />}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                                {lang === 'si' ? ntf.messageSi || ntf.messageEn : ntf.messageEn || ntf.messageSi}
                              </p>
                              <p className="text-[10px] text-slate-400 mt-1">
                                {ntf.createdByName}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => loadWorkspaceData(identity, { forceFull: true })}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg glass-card-subtle text-slate-900 dark:text-slate-100 text-xs font-medium hover:bg-white/80 dark:hover:bg-white/15 shrink-0"
                aria-label={APP_STRINGS.actions.refresh[lang]}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{APP_STRINGS.actions.refresh[lang]}</span>
              </button>

              {/* 3-Language Switcher */}
              <div className="inline-flex rounded-lg glass-card-subtle p-0.5 shrink-0">
                {(
                  [
                    ['si', 'සිං'],
                    ['en', 'EN'],
                    ['ta', 'த'],
                  ] as [AppLanguage, string][]
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`px-1.5 sm:px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-semibold transition-all ${
                      lang === code
                        ? 'glass-cta text-white shadow-sm'
                        : 'text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                className="p-1.5 rounded-lg glass-card-subtle text-slate-900 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-white/15 shrink-0"
                aria-label="Toggle Light/Dark Theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-indigo-700" />}
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-xl glass-cta text-white text-xs font-semibold whitespace-nowrap shrink-0"
                aria-label={APP_STRINGS.actions.signOut[lang]}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{APP_STRINGS.actions.signOut[lang]}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Full-Width Notifications Sheet (prevents viewport clipping) */}
        {showNotificationsDrawer && (
          <div className="sm:hidden fixed inset-0 z-50 no-print">
            <div
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
              onClick={() => setShowNotificationsDrawer(false)}
            />
            <div className="fixed inset-x-3 top-16 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  {t(lang, 'දැනුම්දීම් (Notifications)', 'Notifications', 'அறிவிப்புகள்')}
                </span>
                <button
                  type="button"
                  onClick={() => setShowNotificationsDrawer(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {appNotifications.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t(lang, 'නව දැනුම්දීම් නොමැත.', 'No notifications yet.', 'அறிவிப்புகள் இல்லை.')}
                  </div>
                ) : (
                  appNotifications.slice(0, 12).map((ntf) => {
                    const isRead = (ntf.readByUids || []).includes(user.uid);
                    return (
                      <button
                        key={ntf.id}
                        type="button"
                        onClick={async () => {
                          if (!isRead) {
                            setAppNotifications((prev) =>
                              prev.map((x) =>
                                x.id === ntf.id
                                  ? { ...x, isRead: true, readByUids: [...(x.readByUids || []), user.uid] }
                                  : x
                              )
                            );
                            void markNotificationRead(ntf.id, user.uid);
                          }
                          if (ntf.linkView === 'district_hub') {
                            setActiveView('district_hub');
                          }
                          setShowNotificationsDrawer(false);
                        }}
                        className={`w-full text-left px-4 py-3 text-xs transition-colors cursor-pointer ${
                          isRead
                            ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            : 'bg-purple-50/70 dark:bg-purple-950/30 hover:bg-purple-50 dark:hover:bg-purple-950/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-slate-900 dark:text-white leading-snug">
                            {lang === 'si' ? ntf.titleSi || ntf.titleEn : ntf.titleEn || ntf.titleSi}
                          </p>
                          {!isRead && <span className="w-2 h-2 rounded-full bg-purple-600 shrink-0 mt-1" />}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                          {lang === 'si' ? ntf.messageSi || ntf.messageEn : ntf.messageEn || ntf.messageSi}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {ntf.createdByName}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Workspace Canvas */}
        <main id="main-content" className="flex-1 p-3 sm:p-6 max-w-7xl w-full mx-auto pb-12">
          {quotaExceededAlert && (
            <div
              role="alert"
              className="no-print mb-4 rounded-2xl border border-amber-400/70 bg-amber-50/95 dark:bg-amber-950/70 px-4 py-3 text-xs text-amber-950 dark:text-amber-100 shadow-sm flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <p className="font-bold">
                  {t(
                    lang,
                    'අද දින Firebase නොමිලේ දත්ත සීමාව (Daily Firestore Quota) අවසන් වී ඇත',
                    'Daily Firebase Firestore Free Quota Exceeded',
                    'இன்றைய Firebase இலவச தரவு வரம்பு முடிந்துவிட்டது'
                  )}
                </p>
                <p className="leading-relaxed opacity-90">
                  {t(
                    lang,
                    'දැනට Cache වී ඇති දත්ත බැලීමට හැකිය. නව දත්ත සුරැකීම සඳහා Firebase Blaze (Pay-as-you-go) Plan එක සක්‍රිය කරන්න, නැතහොත් හෙට දින (ශ්‍රී ලංකා වේලාවෙන් ප.ව. 1.30 ට පමණ) සීමාව ස්වයංක්‍රීයව Reset වන තෙක් රැඳී සිටින්න.',
                    'Cached records remain viewable offline. Enable the Firebase Blaze (Pay-as-you-go) plan for uninterrupted multi-officer writes, or wait for the automatic daily reset (midnight US Pacific Time / ~1:30 PM Sri Lanka Time).',
                    'சேமிக்கப்பட்ட தரவுகளைப் பார்க்கலாம். தடையற்ற சேவைக்கு Firebase Blaze திட்டத்தை இயக்கவும் அல்லது தினசரி மீட்டமைப்பு வரை (~1:30 PM) காத்திருக்கவும்.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuotaExceededAlert(false)}
                className="shrink-0 p-1 rounded-lg hover:bg-amber-200/60 dark:hover:bg-amber-900/60 cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {loadingData && subjectRecords.length === 0 && beneficiaries.length === 0 ? (
            <div className="glass-surface rounded-2xl p-8 space-y-4">
              <div className="h-6 w-56 rounded-lg bg-slate-900/10 dark:bg-white/10 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 rounded-2xl bg-slate-900/8 dark:bg-white/8 animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <Suspense fallback={<WorkspaceLoadingFallback />}>
              {activeView === 'dashboard' && (
                <div className="space-y-4">
                  <BirthdayWishCard
                    officeId={identity.officeId}
                    officeName={activeOfficeDisplayName}
                    userUid={user.uid}
                    userNic={identity.staffProfile?.nic}
                    userEmail={user.email || undefined}
                    officerName={currentOfficerName}
                    lang={lang}
                  />
                  <AnnualMeetingScheduleCard
                    officeId={identity.officeId}
                    districtId={identity.districtId}
                    userUid={user.uid}
                    canEdit={showAdminTab || isExecutiveOversight}
                    lang={lang}
                  />
                  <DashboardAnalytics
                  currentUserUid={user.uid}
                  currentOfficerName={currentOfficerName}
                  currentOfficerDesignation={currentRoleLabel}
                  currentOfficerPhoto={currentAvatarUrl}
                  currentOfficerRole={identity.effectiveRole}
                  currentOfficerDivision={identity.staffProfile?.staffDivision || ''}
                  subjectRecords={subjectRecords}
                  officerProgress={officerProgress}
                  beneficiaries={beneficiaries}
                  welfareActivities={welfareActivities}
                  voluntaryOrgs={voluntaryOrgs}
                  staffMembers={staffMembers}
                  governancePlans={governancePlans}
                  leaveAlerts={leaveAlertItems}
                  schemas={sectionSchemas}
                  assignedBranches={assignedBranches}
                  assignedSections={assignedSections}
                  assignedSubSections={assignedSubSections}
                  customOfficerSubjects={customOfficerSubjects}
                  isExecutiveOversight={isExecutiveOversight}
                  isNormalOfficer={
                    !isExecutiveOversight &&
                    identity.effectiveRole !== 'section_head'
                  }
                  isSuperAdmin={identity.isSuperAdmin}
                  isSystemAdmin={identity.isSystemAdmin}
                  onUpdateStaff={handleUpdateStaff}
                  lang={lang}
                  governanceCounts={governanceCounts}
                  adminReportCompletedCount={adminReportCompletedCount}
                  onOpenLeave={() => {
                    setActiveView('leave_management');
                    setMobileMenuOpen(false);
                  }}
                  onOpenGovernanceView={(view) => {
                    setActiveView(view);
                    setMobileMenuOpen(false);
                  }}
                  onOpenSection={(secId, subId) => navigateToSection(secId, subId)}
                  onCreateProgress={async (input: OfficerProgressInput) => {
                    const id = await createOfficerProgress(input, user, identity);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_OFFICER_PROGRESS',
                      targetType: 'officer_progress',
                      targetId: id,
                      details: `Logged progress for Section ${input.sectionId}: ${input.taskTitle} (${input.completedCount}/${input.targetCount})`,
                    });
                    await refreshOfficerProgressOnly();
                  }}
                  onUpdateProgressStatus={async (
                    id: string,
                    status: ProgressStatus,
                    completedCount: number,
                    targetCount: number
                  ) => {
                    await updateOfficerProgress(id, { status, completedCount, targetCount });
                    await refreshOfficerProgressOnly();
                  }}
                  onDeleteProgress={async (item: OfficerProgress) => {
                    await deleteOfficerProgress(item.id);
                    await refreshOfficerProgressOnly();
                  }}
                />
                </div>
              )}

              {activeView === 'social_services' && canAccessSocialServices && (
                <SocialServicesBranchView
                  assignedSections={assignedSections}
                  assignedSubSections={assignedSubSections}
                  isExecutiveOversight={isExecutiveOversight}
                  canManageAccess={showAdminTab || identity.effectiveRole === 'section_head'}
                  canManageFullAccess={showAdminTab}
                  schemas={sectionSchemas}
                  records={subjectRecords}
                  staffMembers={staffMembers}
                  lang={lang}
                  onOpenSection={(secId, subId) => navigateToSection(secId, subId)}
                  onUpdateStaff={handleUpdateStaff}
                  onProvisionOfficer={showAdminTab ? handleProvisionOfficer : undefined}
                  onRefreshStaff={handleRefreshStaffOnly}
                  onCreateCustomSection={async ({
                    titleSi,
                    titleEn,
                    titleTa,
                    columns,
                    assignedOfficerUids,
                  }) => {
                    const nextId = getNextCustomSectionId(sectionSchemas);
                    await saveSectionSchema({
                      sectionId: SOCIAL_SERVICES_META_SECTION_ID as WorkspaceSectionId,
                      subSectionId: nextId,
                      subSectionTitle: titleSi,
                      sourceFileName: JSON.stringify({ en: titleEn, ta: titleTa }),
                      isCustomSubSection: true,
                      createdByUid: user.uid,
                      columns,
                      user,
                      actorName: currentOfficerName,
                    });
                    if (assignedOfficerUids && assignedOfficerUids.length > 0 && showAdminTab) {
                      for (const uid of assignedOfficerUids) {
                        const target = staffMembers.find((m) => m.uid === uid);
                        if (!target) continue;
                        const nextSections = Array.from(
                          new Set([...(target.assignedSections || []), nextId as SectionId])
                        ).slice(0, 40);
                        await updateStaffMember(uid, { assignedSections: nextSections });
                      }
                    }
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_CUSTOM_SUBJECT_SECTION',
                      targetType: 'section_schemas',
                      targetId: `schema_${SOCIAL_SERVICES_META_SECTION_ID}_${nextId}`,
                      details: `Added custom Social Services section ${nextId}: ${titleSi}`,
                    });
                    await Promise.all([
                      refreshSchemasOnly(),
                      ...(assignedOfficerUids && assignedOfficerUids.length > 0 && showAdminTab
                        ? [refreshStaffOnly()]
                        : []),
                    ]);
                  }}
                  onDeleteCustomSection={async (schemaDocId: string) => {
                    await deleteSectionSchema(schemaDocId);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'DELETE_CUSTOM_SUBJECT_SECTION',
                      targetType: 'section_schemas',
                      targetId: schemaDocId,
                      details: `Deleted custom Social Services section schema ${schemaDocId}`,
                    });
                    await refreshSchemasOnly();
                  }}
                />
              )}

              {activeView === 'admin_report' && (
                <AdminReportWorkspace
                  chapters={adminReportChapters}
                  staffMembers={staffMembers}
                  identity={identity}
                  currentUserUid={user.uid}
                  lang={lang}
                  officeName={activeOfficeDisplayName}
                  beneficiaries={beneficiaries}
                  welfareActivities={welfareActivities}
                  voluntaryOrgs={voluntaryOrgs}
                  subjectRecords={subjectRecords}
                  governancePlans={governancePlans}
                  officerProgress={officerProgress}
                  onUpdateStaff={showAdminTab ? handleUpdateStaff : undefined}
                  onSendChapterToDistrict={async (chapter) => {
                    await handleSubmitPayloadToDistrict({
                      submissionType: 'admin_report',
                      referenceTitle: `Ch.${chapter.chapterNo}: ${chapter.chapterTitle}`,
                      reportYear: chapter.reportYear,
                      periodScope: 'ANNUAL',
                      divisionName: chapter.divisionName || 'All Divisions',
                      payloadSummary: chapter.narrativeText || `${chapter.rows?.length || 0} rows`,
                      rowCount: chapter.rows?.length || 0,
                      payloadItems: chapter.rows,
                    });
                  }}
                  onSaveChapter={async (input) => {
                    const id = await saveAdminReportChapter(
                      input,
                      user,
                      currentOfficerName,
                      currentRoleLabel
                    );
                    await logAuditAction({
                      user,
                      identity,
                      action: 'SAVE_ADMIN_REPORT_CHAPTER',
                      targetType: 'admin_report_chapters',
                      targetId: id,
                      details: `Updated Admin Report ${input.reportYear} Ch.${input.chapterNo} (${input.status})`,
                    });
                    await refreshAdminChaptersOnly();
                    return id;
                  }}
                  onDeleteChapter={async (id) => {
                    await deleteAdminReportChapter(id);
                    await refreshAdminChaptersOnly();
                  }}
                />
              )}

              {activeView === 'inventory' && (
                <InventoryDashboard
                  records={governancePlans}
                  staffMembers={staffMembers}
                  identity={identity}
                  user={user}
                  currentOfficerName={currentOfficerName}
                  currentRoleLabel={currentRoleLabel}
                  officeConfig={officeConfig}
                  lang={lang}
                  onRefresh={() => refreshGovernancePlansOnly()}
                  onOpenMaintenance={() => setActiveView('maintenance')}
                />
              )}

              {activeView === 'maintenance' && (
                <MaintenanceDashboard
                  records={governancePlans}
                  staffMembers={staffMembers}
                  identity={identity}
                  user={user}
                  currentOfficerName={currentOfficerName}
                  currentRoleLabel={currentRoleLabel}
                  officeConfig={officeConfig}
                  lang={lang}
                  onRefresh={() => refreshGovernancePlansOnly()}
                  onUpdateStaff={
                    showAdminTab || isExecutiveOversight || identity.effectiveRole === 'section_head'
                      ? handleUpdateStaff
                      : undefined
                  }
                  onOpenInventory={() => setActiveView('inventory')}
                />
              )}

              {activeView === 'hall_reservation' && (
                <HallReservationDashboard
                  lang={lang}
                  user={user}
                  identity={identity}
                  staffMembers={staffMembers}
                  currentOfficerName={currentOfficerName}
                  officeName={activeOfficeDisplayName}
                  onUpdateStaff={
                    showAdminTab || isExecutiveOversight ? handleUpdateStaff : undefined
                  }
                />
              )}

              {activeView === 'post_mail' && (
                <PostMailDashboard
                  records={governancePlans}
                  staffMembers={staffMembers}
                  identity={identity}
                  user={user}
                  currentOfficerName={currentOfficerName}
                  currentRoleLabel={currentRoleLabel}
                  officeConfig={officeConfig}
                  lang={lang}
                  onRefresh={() => refreshGovernancePlansOnly()}
                  onUpdateStaff={
                    showAdminTab || isExecutiveOversight ? handleUpdateStaff : undefined
                  }
                />
              )}

              {activeView === 'monthly_diary' && (
                <MonthlyDiaryWorkspace
                  user={user}
                  identity={identity}
                  staffMembers={staffMembers}
                  currentOfficerName={currentOfficerName}
                  currentRoleLabel={currentRoleLabel}
                  officeConfig={officeConfig}
                  lang={lang}
                />
              )}

              {activeView === 'duty_tracking' && (
                <DutyTrackingWorkspace
                  user={user}
                  identity={identity}
                  staffMembers={staffMembers}
                  currentOfficerName={currentOfficerName}
                  officeConfig={officeConfig}
                  lang={lang}
                />
              )}

              {activeView === 'official_files' && (
                <OfficialFilesModuleWorkspace
                  mainLang={lang}
                  mainTheme={theme}
                  currentUser={
                    user
                      ? {
                          fullName: user.displayName || 'Officer',
                          designation: currentRoleLabel,
                          division: identity?.staffProfile?.staffDivision || 'Divisional Secretariat - Matara',
                          nic: identity?.staffProfile?.nic,
                        }
                      : undefined
                  }
                  staffList={staffMembers}
                />
              )}

              {activeView === 'progress' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setShowLegacyPlanViews((prev) => ({ ...prev, progress: false }))
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        !showLegacyPlanViews.progress
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {t(
                        lang,
                        'වාර්ෂික / කාර්තු ප්‍රගති ආකෘතිය (තීරු 16)',
                        '16-Column Progress Sheet & Dev. Branch Workflow',
                        '16-நெடுவரிசை முன்னேற்ற படிவம்'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setShowLegacyPlanViews((prev) => ({ ...prev, progress: true }))
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        showLegacyPlanViews.progress
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {t(
                        lang,
                        'ප්‍රගති සාරාංශ පුවරුව (Legacy)',
                        'Progress Analytics Summary',
                        'முன்னேற்ற சுருக்கம்'
                      )}
                    </button>
                  </div>

                  {!showLegacyPlanViews.progress ? (
                    <StructuredPlanningWorkspace
                      initialStream="progress_report"
                      officeId={identity.officeId}
                      districtId={identity.districtId || 'MATARA'}
                      officeName={activeOfficeDisplayName}
                      currentUserUid={user.uid}
                      currentOfficerName={currentOfficerName}
                      currentOfficerDesignation={currentRoleLabel}
                      currentOfficerNic={identity.staffProfile?.nic}
                      currentOfficerDivision={identity.staffProfile?.staffDivision}
                      identity={identity}
                      staffMembers={staffMembers}
                      lang={lang}
                      onOpenStream={(s) => {
                        if (s === 'action_plan' || s === 'strategic_plan' || s === 'hr_plan') {
                          setActiveView(s);
                        }
                      }}
                    />
                  ) : (
                    <InstitutionalProgressWorkspace
                  currentUserUid={user.uid}
                  currentOfficerName={currentOfficerName}
                  currentOfficerDesignation={currentRoleLabel}
                  currentOfficerRole={identity.effectiveRole}
                  isExecutiveOversight={isExecutiveOversight}
                  staffMembers={staffMembers}
                  governancePlans={governancePlans}
                  adminReportChapters={adminReportChapters}
                  officerProgress={officerProgress}
                  sectionSchemas={sectionSchemas}
                  lang={lang}
                  onOpenGovernanceView={(view) => {
                    setActiveView(view);
                    setMobileMenuOpen(false);
                  }}
                  onCreateProgress={async (input: OfficerProgressInput) => {
                    const id = await createOfficerProgress(input, user, identity);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_OFFICER_PROGRESS',
                      targetType: 'officer_progress',
                      targetId: id,
                      details: `Logged progress for Section ${input.sectionId}: ${input.taskTitle} (${input.completedCount}/${input.targetCount})`,
                    });
                    await refreshOfficerProgressOnly();
                  }}
                  onUpdateProgressStatus={async (
                    id: string,
                    status: ProgressStatus,
                    completedCount: number,
                    targetCount: number
                  ) => {
                    await updateOfficerProgress(id, { status, completedCount, targetCount });
                    await refreshOfficerProgressOnly();
                  }}
                  onDeleteProgress={async (item: OfficerProgress) => {
                    await deleteOfficerProgress(item.id);
                    await refreshOfficerProgressOnly();
                  }}
                />
                  )}
                </div>
              )}

              {activeView === 'district_hub' && (
                <DistrictConsolidationWorkspace
                  identity={identity}
                  user={user}
                  lang={lang}
                  officeDirectory={officeDirectory}
                  districtSubmissions={districtSubmissions}
                  leaveEscalations={leaveEscalations}
                  interOfficeTransfers={interOfficeTransfers}
                  staffMembers={staffMembers}
                  adminReportChapters={adminReportChapters}
                  governancePlans={governancePlans}
                  currentOfficeName={activeOfficeDisplayName}
                  onRefresh={() => refreshDistrictHubOnly(identity)}
                  onUpdateStaff={showAdminTab ? handleUpdateStaff : undefined}
                />
              )}

              {activeView === 'citizen_services' && canAccessCitizenServices && (
                <PublicCitizenPortal
                  mode="staff"
                  lang={lang}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  officeName={activeOfficeDisplayName}
                  actorUid={user.uid}
                  actorName={currentOfficerName}
                  canDelete={
                    showAdminTab ||
                    [
                      'divisional_secretary',
                      'assistant_ds',
                      'administrative_officer',
                      'district_secretary',
                      'district_admin',
                      'system_admin',
                    ].includes(identity.effectiveRole || '')
                  }
                />
              )}

              {activeView === 'customer_feedback' && canAccessCustomerFeedback && (
                <CustomerFeedbackWorkspace
                  mode="staff"
                  lang={lang}
                  onChangeLang={setLang}
                  darkMode={theme === 'dark'}
                  onToggleDarkMode={toggleTheme}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  officeName={activeOfficeDisplayName}
                  sectionSchemas={sectionSchemas}
                  staffMembers={staffMembers}
                  canDelete={
                    showAdminTab ||
                    [
                      'divisional_secretary',
                      'assistant_ds',
                      'administrative_officer',
                      'district_secretary',
                      'district_admin',
                      'system_admin',
                    ].includes(identity.effectiveRole || '')
                  }
                />
              )}

              {activeView === 'dynamic_forms' && (
                <DynamicFormsWorkspace
                  mode="staff"
                  lang={lang}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  currentUserUid={user.uid}
                  currentUserName={user.displayName || user.email || 'Officer'}
                  canManage={
                    showAdminTab ||
                    [
                      'divisional_secretary',
                      'assistant_ds',
                      'administrative_officer',
                      'district_secretary',
                      'district_admin',
                      'system_admin',
                      'section_head',
                    ].includes(identity.effectiveRole || '')
                  }
                />
              )}

              {activeView === 'my_drive' && <MyGoogleDriveHub lang={lang} />}

              {activeView === 'it_helpdesk' && (
                <ItHelpdeskWorkspace
                  mode="staff"
                  lang={lang}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  currentUserUid={user.uid}
                  currentUserName={user.displayName || user.email || 'Officer'}
                  staffMembers={staffMembers}
                  canManage={
                    showAdminTab ||
                    [
                      'divisional_secretary',
                      'assistant_ds',
                      'administrative_officer',
                      'district_secretary',
                      'district_admin',
                      'system_admin',
                      'section_head',
                    ].includes(identity.effectiveRole || '')
                  }
                />
              )}

              {activeView === 'staff_training' && (
                <StaffTrainingWorkspace
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  officeName={activeOfficeDisplayName}
                  lang={lang}
                  currentUserUid={user.uid}
                  currentUserName={currentOfficerName}
                  currentUserNic={identity.staffProfile?.nic || ''}
                  currentUserBranchId={assignedBranches[0] || 'B01'}
                  staffMembers={staffMembers}
                  canManageAll={canManageAllTrainings}
                  onUpdateStaff={
                    showAdminTab || isExecutiveOversight ? handleUpdateStaff : undefined
                  }
                />
              )}

              {activeView === 'digital_payments' && canAccessDigitalPayments && (
                <DigitalPaymentsHub
                  lang={lang}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  officeName={activeOfficeDisplayName}
                  actorUid={user.uid}
                  actorName={currentOfficerName}
                  canDelete={
                    showAdminTab ||
                    [
                      'divisional_secretary',
                      'assistant_ds',
                      'administrative_officer',
                      'district_secretary',
                      'district_admin',
                      'system_admin',
                    ].includes(identity.effectiveRole || '')
                  }
                />
              )}

              {activeView === 'dtu_dashboard' && canAccessDtuDashboard && (
                <DtuDashboardWorkspace
                  lang={lang}
                  officeId={identity.officeId}
                  officeName={activeOfficeDisplayName}
                  staffMembers={staffMembers}
                  governancePlans={governancePlans}
                  onNavigate={(v) => setActiveView(v)}
                />
              )}

              {(activeView === 'action_plan' ||
                activeView === 'strategic_plan') &&
                !showLegacyPlanViews[activeView] && (
                  <StructuredPlanningWorkspace
                    initialStream={activeView}
                    officeId={identity.officeId}
                    districtId={identity.districtId || 'MATARA'}
                    officeName={activeOfficeDisplayName}
                    currentUserUid={user.uid}
                    currentOfficerName={currentOfficerName}
                    currentOfficerDesignation={currentRoleLabel}
                    currentOfficerNic={identity.staffProfile?.nic}
                    currentOfficerDivision={identity.staffProfile?.staffDivision}
                    identity={identity}
                    staffMembers={staffMembers}
                    lang={lang}
                    onSwitchToLegacyView={() =>
                      setShowLegacyPlanViews((prev) => ({ ...prev, [activeView]: true }))
                    }
                    onOpenStream={(s) => {
                      if (s === 'progress_report') setActiveView('progress');
                      else setActiveView(s);
                    }}
                  />
                )}

              {activeView === 'hr_plan' && (
                <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowLegacyPlanViews((prev) => ({ ...prev, hr_plan: false }))
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      !showLegacyPlanViews.hr_plan
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {t(
                      lang,
                      'HR සැලැස්ම — සංවර්ධන අංශයට යොමු කිරීම / ඒකාබද්ධ කිරීම',
                      'HR Plan Submission & Consolidation Workflow',
                      'HR திட்டம் — சமர்ப்பிப்பு & ஒருங்கிணைப்பு'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShowLegacyPlanViews((prev) => ({ ...prev, hr_plan: true }))
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      showLegacyPlanViews.hr_plan
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {t(
                      lang,
                      'HR ආකෘති පත්‍ර 1–3 (Cadre / 3D Gap / Priority)',
                      'HR Forms 1–3 (Legacy)',
                      'HR படிவங்கள் 1–3'
                    )}
                  </button>
                </div>
              )}

              {activeView === 'hr_plan' && !showLegacyPlanViews.hr_plan && (
                <StructuredPlanningWorkspace
                  initialStream="hr_plan"
                  officeId={identity.officeId}
                  districtId={identity.districtId || 'MATARA'}
                  officeName={activeOfficeDisplayName}
                  currentUserUid={user.uid}
                  currentOfficerName={currentOfficerName}
                  currentOfficerDesignation={currentRoleLabel}
                  currentOfficerNic={identity.staffProfile?.nic}
                  currentOfficerDivision={identity.staffProfile?.staffDivision}
                  identity={identity}
                  staffMembers={staffMembers}
                  lang={lang}
                  onOpenStream={(s) => {
                    if (s === 'progress_report') setActiveView('progress');
                    else setActiveView(s);
                  }}
                />
              )}

              {(activeView === 'resource_profile' ||
                (activeView === 'hr_plan' && showLegacyPlanViews.hr_plan) ||
                (activeView === 'action_plan' && showLegacyPlanViews.action_plan) ||
                (activeView === 'strategic_plan' && showLegacyPlanViews.strategic_plan) ||
                activeView === 'activity_plan' ||
                activeView === 'procurement_plan') && (
                <GovernancePlansWorkspace
                  moduleId={
                    activeView === 'hr_plan'
                      ? hrPlanModule
                      : (activeView as GovernanceModuleId)
                  }
                  records={governancePlans}
                  sectionSchemas={sectionSchemas}
                  staffMembers={staffMembers}
                  officerProgress={officerProgress}
                  identity={identity}
                  currentUserUid={user.uid}
                  lang={lang}
                  officeName={activeOfficeDisplayName}
                  onSubmitPlanToDistrict={async (params) => {
                    await handleSubmitPayloadToDistrict({
                      submissionType: 'governance_plan',
                      referenceTitle: `${params.moduleId.toUpperCase()} — ${params.division}`,
                      reportYear: params.year,
                      periodScope: 'ANNUAL',
                      divisionName: params.division,
                      payloadSummary: params.summary,
                      rowCount: params.rowCount,
                      payloadItems: params.items,
                    });
                  }}
                  onUpdateStaff={
                    showAdminTab || identity.effectiveRole === 'section_head'
                      ? handleUpdateStaff
                      : undefined
                  }
                  onSwitchModule={(nextMod) => {
                    if (
                      nextMod === 'hr_plan_cadre' ||
                      nextMod === 'hr_plan_3d_gap' ||
                      nextMod === 'hr_plan_priority'
                    ) {
                      setHrPlanModule(nextMod);
                      setActiveView('hr_plan');
                    } else if (
                      nextMod === 'resource_profile' ||
                      nextMod === 'strategic_plan' ||
                      nextMod === 'action_plan' ||
                      nextMod === 'activity_plan' ||
                      nextMod === 'procurement_plan' ||
                      nextMod === 'maintenance'
                    ) {
                      setActiveView(nextMod);
                    }
                  }}
                  onSaveColumns={async (modId, cols: SectionFieldDefinition[]) => {
                    await saveSectionSchema({
                      sectionId: 'GOV' as unknown as SectionId,
                      subSectionId: modId as unknown as SubSectionId,
                      columns: cols,
                      user,
                      actorName: currentOfficerName,
                    });
                    await refreshSchemasOnly();
                  }}
                  onCreate={async (input: GovernancePlanInput) => {
                    const id = await createGovernancePlan(
                      input,
                      user,
                      currentOfficerName,
                      currentRoleLabel
                    );
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_GOVERNANCE_PLAN',
                      targetType: 'governance_plans',
                      targetId: id,
                      details: `${input.moduleId} (${input.planYear}): ${input.titleOrItem}`,
                    });
                    await refreshGovernancePlansOnly();
                  }}
                  onBatchCreate={async (rows, sourceLabel) => {
                    const imported = await batchCreateGovernancePlans(
                      rows,
                      user,
                      currentOfficerName,
                      currentRoleLabel
                    );
                    await logAuditAction({
                      user,
                      identity,
                      action: 'BATCH_IMPORT_GOVERNANCE_PLAN',
                      targetType: 'governance_plans',
                      targetId: 'batch_import',
                      details: `Imported ${imported} governance rows from ${sourceLabel}`,
                    });
                    await refreshGovernancePlansOnly();
                    return imported;
                  }}
                  onUpdate={async (id, input) => {
                    await updateGovernancePlan(id, input, user);
                    await refreshGovernancePlansOnly();
                  }}
                  onDelete={async (record) => {
                    await deleteGovernancePlan(record.id);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'DELETE_GOVERNANCE_PLAN',
                      targetType: 'governance_plans',
                      targetId: record.id,
                      details: `Deleted ${record.moduleId} (${record.titleOrItem})`,
                    });
                    await refreshGovernancePlansOnly();
                  }}
                  onBatchDelete={async (ids) => {
                    const deleted = await batchDeleteGovernancePlans(ids);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CLEAR_GOVERNANCE_PLAN_SCOPE',
                      targetType: 'governance_plans',
                      targetId: 'batch_clear',
                      details: `Cleared ${deleted} old records from governance module`,
                    });
                    await refreshGovernancePlansOnly();
                    return deleted;
                  }}
                />
              )}

              {activeView === 'leave_management' && (
                <div className="space-y-4">
                  {!externalAppsLoaded ? (
                    <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">
                      {t(
                        lang,
                        'නිවාඩු කළමනාකරණ පද්ධතිය විවෘත වෙමින් පවතී...',
                        'Opening Leave Management System...',
                        'விடுமுறை முகாமைத்துவ அமைப்பு திறக்கிறது...'
                      )}
                    </div>
                  ) : (
                    <>
                      <LeaveModuleWorkspace
                        key={`leave-emb-${pfmsPortalUser?.uid || user.uid}-${identity.officeId}-${validGasUrlOnly(externalAppsConfig.leaveAppUrl) ? 'gas' : 'fs'}`}
                        externalScriptUrl={validGasUrlOnly(externalAppsConfig.leaveAppUrl) || ''}
                        officeId={identity.officeId}
                        districtId={identity.districtId}
                        officeName={activeOfficeDisplayName}
                        embedded={true}
                        mainLang={lang}
                        mainTheme={theme}
                        prefillIdentifier={identity.staffProfile?.nic || (isSyntheticNicEmail(user.email) ? '' : user.email || '')}
                        canConfigureUrls={showAdminTab}
                        getFirebaseIdToken={getPortalFirebaseIdToken}
                        portalUser={pfmsPortalUser}
                        portalStaffMembers={staffMembers}
                        onAssignStaffBranch={identity.isSuperAdmin ? handleAssignStaffBranch : undefined}
                        onSaveAppsScriptUrl={
                          showAdminTab
                            ? async (url) => {
                                const next = {
                                  leaveAppUrl: url,
                                  leaveAppLabel: externalAppsConfig.leaveAppLabel || 'Leave Management System',
                                  personalFilesAppUrl: externalAppsConfig.personalFilesAppUrl || '',
                                  personalFilesAppLabel:
                                    externalAppsConfig.personalFilesAppLabel || 'Personal Files System',
                                };
                                await saveExternalAppsConfig(next, user, identity.officeId);
                                setExternalAppsConfig({ ...next, updatedByUid: user.uid });
                              }
                            : undefined
                        }
                      />
                      {showAdminTab && (
                        <details className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 no-print">
                          <summary className="text-xs font-bold text-purple-900 dark:text-purple-300 cursor-pointer select-none">
                            {t(
                              lang,
                              'පරිපාලක: Google Sheets → Firestore මාරු කිරීම / Firestore-Only සැකසුම්',
                              'Admin: Google Sheets → Firestore Migration / Firestore-Only Settings',
                              'நிர்வாகி: Google Sheets → Firestore மாற்றம் / அமைப்புகள்'
                            )}
                          </summary>
                          <div className="mt-4 space-y-4">
                            <SheetsToFirestoreMigrationPanel
                              mode="leave_management"
                              config={externalAppsConfig}
                              officeId={identity.officeId}
                              districtId={identity.districtId}
                              officeName={activeOfficeDisplayName}
                              staffMembers={staffMembers}
                              lang={lang}
                              getFirebaseIdToken={getPortalFirebaseIdToken}
                              onSwitchToFirestoreOnly={async (target) => {
                                const next = {
                                  leaveAppUrl:
                                    target === 'leave_management' ? '' : externalAppsConfig.leaveAppUrl || '',
                                  leaveAppLabel: externalAppsConfig.leaveAppLabel || 'Leave Management System',
                                  personalFilesAppUrl:
                                    target === 'personal_files' ? '' : externalAppsConfig.personalFilesAppUrl || '',
                                  personalFilesAppLabel:
                                    externalAppsConfig.personalFilesAppLabel || 'Personal Files System',
                                };
                                await saveExternalAppsConfig(next, user, identity.officeId);
                                setExternalAppsConfig({ ...next, updatedByUid: user.uid });
                                lastLeaveAlertsSyncRef.current = { key: '', ts: 0 };
                                await logAuditAction({
                                  user,
                                  identity,
                                  action: 'SWITCH_TO_FIRESTORE_ONLY',
                                  targetType: 'system_settings',
                                  targetId:
                                    identity.officeId === 'MATARA_KS'
                                      ? 'external_apps'
                                      : `external_apps_${identity.officeId}`,
                                  details: `Switched ${target} to Firestore-Only mode (${identity.officeId})`,
                                });
                              }}
                            />
                            <ConnectedAppsWorkspace
                              mode="leave_management"
                              config={externalAppsConfig}
                              canConfigure={showAdminTab}
                              staffMembers={staffMembers}
                              lang={lang}
                              onUpdateStaff={handleUpdateStaff}
                              onSaveConfig={async (next) => {
                                await saveExternalAppsConfig(next, user, identity.officeId);
                                setExternalAppsConfig({
                                  ...next,
                                  updatedByUid: user.uid,
                                });
                                lastLeaveAlertsSyncRef.current = { key: '', ts: 0 };
                                await logAuditAction({
                                  user,
                                  identity,
                                  action: 'UPDATE_CONNECTED_APPS_CONFIG',
                                  targetType: 'system_settings',
                                  targetId:
                                    identity.officeId === 'MATARA_KS'
                                      ? 'external_apps'
                                      : `external_apps_${identity.officeId}`,
                                  details: `Updated Leave/Personal Files connected app URLs (${identity.officeId})`,
                                });
                              }}
                            />
                          </div>
                        </details>
                      )}
                    </>
                  )}
                </div>
              )}

              {activeView === 'personal_files' && (
                <div className="space-y-4">
                  {!externalAppsLoaded ? (
                    <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">
                      {t(
                        lang,
                        'පුද්ගලික ලිපිගොනු පද්ධතිය විවෘත වෙමින් පවතී...',
                        'Opening Personal Files System...',
                        'தனிப்பட்ட கோப்புகள் அமைப்பு திறக்கிறது...'
                      )}
                    </div>
                  ) : (
                    <>
                      <PersonalFilesModuleWorkspace
                        key={`pfms-emb-${pfmsPortalUser?.uid || user.uid}-${identity.officeId}-${validGasUrlOnly(externalAppsConfig.personalFilesAppUrl) ? 'gas' : 'fs'}`}
                        externalGasUrl={validGasUrlOnly(externalAppsConfig.personalFilesAppUrl) || ''}
                        officeId={identity.officeId}
                        districtId={identity.districtId}
                        officeName={activeOfficeDisplayName}
                        embedded={true}
                        mainLang={lang}
                        mainTheme={theme}
                        prefillNic={identity.staffProfile?.nic || ''}
                        portalUser={pfmsPortalUser}
                        portalStaffMembers={staffMembers}
                        onAssignStaffBranch={identity.isSuperAdmin ? handleAssignStaffBranch : undefined}
                        getFirebaseIdToken={getPortalFirebaseIdToken}
                      />
                      {showAdminTab && (
                        <details className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 no-print">
                          <summary className="text-xs font-bold text-purple-900 dark:text-purple-300 cursor-pointer select-none">
                            {t(
                              lang,
                              'පරිපාලක: Google Sheets → Firestore මාරු කිරීම / Firestore-Only සැකසුම්',
                              'Admin: Google Sheets → Firestore Migration / Firestore-Only Settings',
                              'நிர்வாகி: Google Sheets → Firestore மாற்றம் / அமைப்புகள்'
                            )}
                          </summary>
                          <div className="mt-4 space-y-4">
                            <SheetsToFirestoreMigrationPanel
                              mode="personal_files"
                              config={externalAppsConfig}
                              officeId={identity.officeId}
                              districtId={identity.districtId}
                              officeName={activeOfficeDisplayName}
                              staffMembers={staffMembers}
                              lang={lang}
                              getFirebaseIdToken={getPortalFirebaseIdToken}
                              onSwitchToFirestoreOnly={async (target) => {
                                const next = {
                                  leaveAppUrl:
                                    target === 'leave_management' ? '' : externalAppsConfig.leaveAppUrl || '',
                                  leaveAppLabel: externalAppsConfig.leaveAppLabel || 'Leave Management System',
                                  personalFilesAppUrl:
                                    target === 'personal_files' ? '' : externalAppsConfig.personalFilesAppUrl || '',
                                  personalFilesAppLabel:
                                    externalAppsConfig.personalFilesAppLabel || 'Personal Files System',
                                };
                                await saveExternalAppsConfig(next, user, identity.officeId);
                                setExternalAppsConfig({ ...next, updatedByUid: user.uid });
                                lastLeaveAlertsSyncRef.current = { key: '', ts: 0 };
                                await logAuditAction({
                                  user,
                                  identity,
                                  action: 'SWITCH_TO_FIRESTORE_ONLY',
                                  targetType: 'system_settings',
                                  targetId:
                                    identity.officeId === 'MATARA_KS'
                                      ? 'external_apps'
                                      : `external_apps_${identity.officeId}`,
                                  details: `Switched ${target} to Firestore-Only mode (${identity.officeId})`,
                                });
                              }}
                            />
                            <ConnectedAppsWorkspace
                              mode="personal_files"
                              config={externalAppsConfig}
                              canConfigure={showAdminTab}
                              staffMembers={staffMembers}
                              lang={lang}
                              onUpdateStaff={handleUpdateStaff}
                              onSaveConfig={async (next) => {
                                await saveExternalAppsConfig(next, user, identity.officeId);
                                setExternalAppsConfig({
                                  ...next,
                                  updatedByUid: user.uid,
                                });
                                lastLeaveAlertsSyncRef.current = { key: '', ts: 0 };
                                await logAuditAction({
                                  user,
                                  identity,
                                  action: 'UPDATE_CONNECTED_APPS_CONFIG',
                                  targetType: 'system_settings',
                                  targetId:
                                    identity.officeId === 'MATARA_KS'
                                      ? 'external_apps'
                                      : `external_apps_${identity.officeId}`,
                                  details: `Updated Leave/Personal Files connected app URLs (${identity.officeId})`,
                                });
                              }}
                            />
                          </div>
                        </details>
                      )}
                    </>
                  )}
                </div>
              )}

              {activeView === 'section' && (
                <SubjectSectionWorkspace
                  sectionId={selectedSectionId}
                  initialSubSectionId={selectedSubSectionId}
                  assignedSubSections={assignedSubSections}
                  isExecutiveOversight={isExecutiveOversight}
                  isNormalOfficer={
                    !isExecutiveOversight &&
                    identity.effectiveRole !== 'section_head'
                  }
                  canManageBranchAccess={showAdminTab || identity.effectiveRole === 'section_head'}
                  canManageFullAccess={showAdminTab}
                  schemas={sectionSchemas}
                  records={subjectRecords}
                  beneficiaries={beneficiaries}
                  officerProgress={officerProgress}
                  staffMembers={staffMembers}
                  availableGnDivisions={availableGnDivisions}
                  canCreate={perms.canCreate}
                  canEdit={perms.canEdit}
                  canDelete={perms.canDelete}
                  canExport={perms.canExport}
                  lang={lang}
                  currentUserUid={user.uid}
                  currentUserName={currentOfficerName}
                  onUpdateStaff={
                    showAdminTab || identity.effectiveRole === 'section_head'
                      ? handleUpdateStaff
                      : undefined
                  }
                  onProvisionOfficer={showAdminTab ? handleProvisionOfficer : undefined}
                  onRefreshStaff={
                    showAdminTab || identity.effectiveRole === 'section_head'
                      ? handleRefreshStaffOnly
                      : undefined
                  }
                  onSaveSchema={async (secId, subId, columns: SectionFieldDefinition[], meta) => {
                    await saveSectionSchema({
                      sectionId: secId,
                      subSectionId: subId,
                      subSectionTitle: meta?.subSectionTitle,
                      sourceFileName: meta?.sourceFileName,
                      isCustomSubSection: meta?.isCustomSubSection,
                      createdByUid: meta?.isCustomSubSection ? user.uid : undefined,
                      columns,
                      user,
                      actorName: currentOfficerName,
                    });
                    await refreshSchemasOnly();
                  }}
                  onDeleteSubSection={async (schemaDocId: string) => {
                    await deleteSectionSchema(schemaDocId);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'DELETE_CUSTOM_SUBSECTION',
                      targetType: 'section_schemas',
                      targetId: schemaDocId,
                      details: `Deleted custom sub-section schema ${schemaDocId}`,
                    });
                    await refreshSchemasOnly();
                  }}
                  onCreateRecord={async (input: SubjectRecordInput) => {
                    const id = await createSubjectRecord(
                      input,
                      user,
                      currentOfficerName,
                      currentRoleLabel
                    );
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_SUBJECT_RECORD',
                      targetType: 'subject_records',
                      targetId: id,
                      details: `Sec ${input.sectionId}/${input.subSectionId}: ${input.titleOrName} (${input.referenceNo})`,
                    });
                    await refreshSubjectRecordsOnly();
                  }}
                  onBatchImportRecords={async (rows, sourceLabel) => {
                    const imported = await batchCreateSubjectRecords(
                      rows,
                      user,
                      currentOfficerName,
                      currentRoleLabel
                    );
                    await logAuditAction({
                      user,
                      identity,
                      action: 'BATCH_IMPORT_EXCEL_RECORDS',
                      targetType: 'subject_records',
                      targetId: 'excel_batch',
                      details: `Imported ${imported} records from ${sourceLabel}`,
                    });
                    await refreshSubjectRecordsOnly();
                    return imported;
                  }}
                  onUpdateRecord={async (id, input) => {
                    await updateSubjectRecord(id, input, user);
                    await refreshSubjectRecordsOnly();
                  }}
                  onDeleteRecord={async (rec) => {
                    await deleteSubjectRecord(rec.id);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'DELETE_SUBJECT_RECORD',
                      targetType: 'subject_records',
                      targetId: rec.id,
                      details: `Deleted ${rec.titleOrName} (${rec.referenceNo})`,
                    });
                    await refreshSubjectRecordsOnly();
                  }}
                  onOpenLegacyLink={(target) => {
                    if (target === 'registry' && canAccessRegistry) setActiveView('registry');
                    if (target === 'welfare' && canAccessWelfare) {
                      setWelfareFilterCategory('all');
                      setActiveView('welfare');
                    }
                    if (target === 'orgs' && canAccessOrgs) setActiveView('orgs');
                    if (target === 'sheets' && canAccessSheets) setActiveView('sheets');
                  }}
                />
              )}

              {activeView === 'registry' && canAccessRegistry && (
                <BeneficiaryRegistry
                  beneficiaries={beneficiaries}
                  welfareActivities={welfareActivities}
                  availableGnDivisions={availableGnDivisions}
                  assignedSections={assignedSections}
                  isExecutiveOversight={isExecutiveOversight}
                  lang={lang}
                  canCreate={perms.canCreate}
                  canEdit={perms.canEdit}
                  canDelete={perms.canDelete}
                  canExport={perms.canExport}
                  onCreateBeneficiary={async (input: BeneficiaryInput) => {
                    const id = await createBeneficiary(input, user);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_BENEFICIARY',
                      targetType: 'beneficiaries',
                      targetId: id,
                      details: `Registered ${input.name} (${input.fileNo})`,
                    });
                    await refreshBeneficiariesOnly();
                  }}
                  onUpdateBeneficiary={async (id: string, input: BeneficiaryInput) => {
                    await updateBeneficiary(id, input, user);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'UPDATE_BENEFICIARY',
                      targetType: 'beneficiaries',
                      targetId: id,
                      details: `Updated ${input.name} (${input.fileNo})`,
                    });
                    await refreshBeneficiariesOnly();
                  }}
                  onDeleteBeneficiary={async (b: Beneficiary) => {
                    await deleteBeneficiary(b.id);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'DELETE_BENEFICIARY',
                      targetType: 'beneficiaries',
                      targetId: b.id,
                      details: `Deleted ${b.name} (${b.fileNo})`,
                    });
                    await refreshBeneficiariesOnly();
                  }}
                  onOpenWelfareForBeneficiary={(b: Beneficiary) => {
                    setPreselectedBenForWelfare(b);
                    setWelfareFilterCategory('all');
                    setActiveView('welfare');
                  }}
                />
              )}

              {activeView === 'welfare' && canAccessWelfare && (
                <WelfareActivities
                  beneficiaries={beneficiaries}
                  welfareActivities={welfareActivities}
                  lang={lang}
                  canManageWelfare={perms.canManageWelfare}
                  canDelete={perms.canDelete}
                  isSystemOrSuperAdmin={identity.isSystemAdmin || identity.isSuperAdmin}
                  canExport={perms.canExport}
                  initialCategory={welfareFilterCategory}
                  preselectedBeneficiary={preselectedBenForWelfare}
                  onClearPreselected={() => setPreselectedBenForWelfare(null)}
                  onCreateWelfare={async (input: WelfareInput) => {
                    const id = await createWelfareActivity(input, user);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_WELFARE',
                      targetType: 'welfare_activities',
                      targetId: id,
                      details: `${input.serviceTitle} (${input.amountOrQty}) for ${input.beneficiaryName}`,
                    });
                    await refreshWelfareOnly();
                  }}
                  onUpdateWelfareStatus={async (id: string, status: WelfareStatus) => {
                    await updateWelfareActivity(id, { status });
                    await refreshWelfareOnly();
                  }}
                  onDeleteWelfare={async (activity: WelfareActivity) => {
                    await deleteWelfareActivity(activity.id);
                    await refreshWelfareOnly();
                  }}
                />
              )}

              {activeView === 'orgs' && canAccessOrgs && (
                <VoluntaryOrgsPanel
                  orgs={voluntaryOrgs}
                  availableGnDivisions={availableGnDivisions}
                  lang={lang}
                  canManage={perms.canManageWelfare}
                  canEdit={perms.canEdit}
                  canDelete={perms.canDelete}
                  canExport={perms.canExport}
                  onCreate={async (input: VoluntaryOrgInput) => {
                    const id = await createVoluntaryOrg(input, user);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CREATE_VOLUNTARY_ORG',
                      targetType: 'voluntary_orgs',
                      targetId: id,
                      details: `Registered NGO ${input.orgName} (${input.regNo})`,
                    });
                    await refreshVoluntaryOrgsOnly();
                  }}
                  onUpdate={async (id, input) => {
                    await updateVoluntaryOrg(id, input);
                    await refreshVoluntaryOrgsOnly();
                  }}
                  onDelete={async (org) => {
                    await deleteVoluntaryOrg(org.id);
                    await refreshVoluntaryOrgsOnly();
                  }}
                />
              )}

              {activeView === 'sheets' && canAccessSheets && (
                <SheetsAndServerlessHub
                  beneficiaries={beneficiaries}
                  allSheetSettings={allSheetSettings}
                  assignedBranches={assignedBranches}
                  assignedSections={assignedSections}
                  isExecutiveOversight={isExecutiveOversight}
                  lang={lang}
                  canSyncSheets={perms.canSyncSheets}
                  onReauthorizeSheets={(preferredEmail) => handleReauthorizeSheets(preferredEmail)}
                  onSaveSetting={async (setting, docId) => {
                    await saveSheetSetting(setting, user, docId || 'sheet_config');
                    await refreshSheetSettingsOnly();
                  }}
                  onImportRows={async (rows, sourceLabel) => {
                    const result = await batchImportBeneficiaries(rows, user, beneficiaries);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'IMPORT_GOOGLE_SHEET',
                      targetType: 'beneficiaries',
                      targetId: 'batch_import',
                      details: `Imported ${result.imported} rows from ${sourceLabel}`,
                    });
                    await refreshBeneficiariesOnly();
                    return result;
                  }}
                  onImportSectionPrograms={async (rows) => {
                    let imported = 0;
                    for (const row of rows) {
                      await createDivisionProgram(row, user);
                      imported++;
                    }
                    await refreshSubjectRecordsOnly();
                    return { imported };
                  }}
                  onImportSectionOrgs={async (rows) => {
                    let imported = 0;
                    for (const row of rows) {
                      await createVoluntaryOrg(row, user);
                      imported++;
                    }
                    await refreshVoluntaryOrgsOnly();
                    return { imported };
                  }}
                />
              )}

              {activeView === 'access' && showAdminTab && (
                <AccessControlPanel
                  currentUserUid={user.uid}
                  isSuperAdmin={identity.isSuperAdmin}
                  staffMembers={staffMembers}
                  superAdmins={superAdmins}
                  auditLogs={auditLogs}
                  schemas={sectionSchemas}
                  lang={lang}
                  onUpdateStaff={handleUpdateStaff}
                  onProvisionOfficer={handleProvisionOfficer}
                  onSendPasswordReset={async (staff) => {
                    await sendResetPasswordEmail(staff.email);
                  }}
                  onSwitchToNicLogin={handleSwitchOfficerToNicLogin}
                  onDeleteStaff={async (staff) => {
                    await deleteStaffMember(staff.uid);
                    await refreshAccessControlOnly(identity);
                  }}
                  onClearAllStaff={async () => {
                    const superUids = new Set(superAdmins.map((sa) => sa.uid));
                    const deletableUids = staffMembers
                      .filter(
                        (m) =>
                          m.uid !== user.uid &&
                          !superUids.has(m.uid)
                      )
                      .map((m) => m.uid);
                    const deletedCount = await batchDeleteStaffMembers(deletableUids);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'CLEAR_ALL_STAFF',
                      targetType: 'staff',
                      targetId: 'batch_clear_staff',
                      details: `Cleared ${deletedCount} non-admin staff records for fresh bulk upload`,
                    });
                    await refreshAccessControlOnly(identity);
                    return deletedCount;
                  }}
                  onHandoverSystemAdmin={async (targetStaff) => {
                    await handoverSystemAdminRole(targetStaff.uid, user.uid);
                    await logAuditAction({
                      user,
                      identity,
                      action: 'HANDOVER_SYSTEM_ADMIN',
                      targetType: 'staff',
                      targetId: targetStaff.uid,
                      details: `Transferred System Admin role to ${targetStaff.displayName}; previous System Admin demoted to subject_officer`,
                    });
                    await refreshIdentityAndData(user);
                    setActiveView('dashboard');
                  }}
                  onAddSuperAdmin={async (uid, email, displayName) => {
                    await addSuperAdmin({ uid, email, displayName, addedByUid: user.uid });
                    await refreshAccessControlOnly(identity);
                  }}
                  onCreatePasswordSuperAdmin={async (username, password, displayName) => {
                    const { uid, email } = await createStaffEmailAccount(
                      '',
                      password,
                      displayName.trim() || username.trim() || 'Super Admin',
                      username.trim()
                    );
                    await addSuperAdmin({
                      uid,
                      email,
                      displayName: displayName.trim() || username.trim() || 'Super Admin',
                      addedByUid: user.uid,
                    });
                    await refreshAccessControlOnly(identity);
                  }}
                  onRemoveSuperAdmin={async (record) => {
                    await removeSuperAdmin(record.uid);
                    await refreshAccessControlOnly(identity);
                  }}
                  officeConfig={officeConfig}
                  officeDirectory={officeDirectory}
                  onRefreshOffices={async () => {
                    const fresh = await listOfficeDirectory();
                    setOfficeDirectory(fresh);
                  }}
                  onExportFullJsonBackup={() => {
                    downloadFullOfficeJsonBackup(
                      {
                        exportedAt: new Date().toISOString(),
                        officeId: identity.officeId,
                        districtId: identity.districtId,
                        officeConfig,
                        officeDirectory,
                        staffMembers,
                        subjectRecords,
                        governancePlans,
                        adminReportChapters,
                        officerProgress,
                        beneficiaries,
                        welfareActivities,
                        voluntaryOrgs,
                        districtSubmissions,
                        leaveEscalations,
                        interOfficeTransfers,
                      },
                      identity.officeId
                    );
                  }}
                  onExportFullExcelBackup={() => {
                    downloadFullOfficeExcelBackup(
                      [
                        { name: 'Staff', rows: staffMembers as unknown as Array<Record<string, unknown>> },
                        { name: 'Subject_Records', rows: subjectRecords as unknown as Array<Record<string, unknown>> },
                        { name: 'Governance_Plans', rows: governancePlans as unknown as Array<Record<string, unknown>> },
                        { name: 'Admin_Report_16', rows: adminReportChapters as unknown as Array<Record<string, unknown>> },
                        { name: 'Beneficiaries', rows: beneficiaries as unknown as Array<Record<string, unknown>> },
                        { name: 'Welfare_Activities', rows: welfareActivities as unknown as Array<Record<string, unknown>> },
                        { name: 'District_Submissions', rows: districtSubmissions as unknown as Array<Record<string, unknown>> },
                        { name: 'Leave_Escalations', rows: leaveEscalations as unknown as Array<Record<string, unknown>> },
                      ],
                      identity.officeId
                    );
                  }}
                  onSaveOfficeConfig={async (cfg) => {
                    await saveOfficeConfig(cfg, user);
                    setOfficeConfig({
                      ...cfg,
                      updatedByUid: user.uid,
                    });
                    await logAuditAction({
                      user,
                      identity,
                      action: 'UPDATE_OFFICE_CONFIG',
                      targetType: 'system_settings',
                      targetId: 'office_config',
                      details: `Updated office branding: ${cfg.appTitle} (${cfg.officeCode})`,
                    });
                  }}
                />
              )}
            </Suspense>
          )}
        </main>

        <footer className="px-4 sm:px-6 py-4 border-t border-white/50 dark:border-white/12 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800/75 dark:text-slate-300/75 no-print">
          <span>{activeOfficeDisplayName}</span>
          <span>{officeConfig.appTitle}</span>
        </footer>
      </div>

      {/* My Profile & Password Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="glass-surface max-w-lg w-full rounded-2xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/50 dark:border-white/12 pb-3">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-cyan-700 dark:text-cyan-300" />
                <h3 className="font-bold text-base text-slate-950 dark:text-white">
                  {t(lang, 'මගේ පැතිකඩ සහ මුරපද සැකසුම්', 'My Profile & Password Security', 'எனது சுயவிவரம் மற்றும் கடவுச்சொல்')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/50 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {profileMsg && (
              <div
                className={`rounded-xl px-4 py-2.5 text-xs ${
                  profileMsg.type === 'ok'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-300/70 text-emerald-900 dark:text-emerald-100'
                    : 'bg-rose-50/90 dark:bg-rose-950/60 border border-rose-300/70 text-rose-900 dark:text-rose-200'
                }`}
              >
                {profileMsg.text}
              </div>
            )}

            <form onSubmit={handleSaveMyPhoto} className="space-y-3">
              <div className="flex flex-col items-center text-center gap-2">
                {myPhotoInput ? (
                  <img
                    src={myPhotoInput}
                    alt="Avatar Preview"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-white/80 dark:border-cyan-400/40"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 flex items-center justify-center text-cyan-800 dark:text-cyan-200">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-slate-950 dark:text-white">
                    {currentOfficerName}
                  </p>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300">
                    {currentRoleLabel} {identity.staffProfile?.nic ? `· NIC: ${identity.staffProfile.nic}` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileModal(false);
                      setShowNameBoardModal(true);
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer shadow-sm"
                  >
                    <IdCard className="w-3.5 h-3.5" />
                    <span>{t(lang, 'නාම පුවරුව & ID (QR) මුද්‍රණය', 'Print Name Board & ID Card (QR)', 'பெயர்ப்பலகை & ID (QR) அச்சிடு')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t(lang, 'ඔබගේ නම (Display Name)', 'Display Name', 'பெயர்')}
                  </label>
                  <input
                    type="text"
                    value={myNameInput}
                    onChange={(e) => setMyNameInput(e.target.value)}
                    disabled={!identity.staffProfile}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t(lang, 'තනතුර (Designation)', 'Designation', 'பதவி')}
                  </label>
                  <input
                    type="text"
                    value={myDesignationInput}
                    onChange={(e) => setMyDesignationInput(e.target.value)}
                    disabled={!identity.staffProfile}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card-subtle text-xs font-semibold hover:bg-white/80 dark:hover:bg-white/15">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t(lang, 'ඡායාරූපයක් Upload කරන්න', 'Upload Image File', 'படம் பதிவேற்று')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleMyPhotoUpload}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={myPhotoInput}
                  onChange={(e) => setMyPhotoInput(e.target.value)}
                  placeholder="https://... or uploaded photo"
                  className="flex-1 min-w-[140px] px-3 py-2 rounded-xl glass-input text-xs"
                />
                <button
                  type="submit"
                  disabled={profileBusy}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{APP_STRINGS.actions.save[lang]}</span>
                </button>
              </div>
            </form>

            <form
              onSubmit={handleChangeMyPassword}
              className="space-y-3 pt-4 border-t border-white/50 dark:border-white/12"
            >
              <p className="text-xs font-bold text-slate-950 dark:text-white">
                {hasPasswordProvider
                  ? t(lang, 'මුරපදය වෙනස් කරන්න (Change Password)', 'Change Password', 'கடவுச்சொல்லை மாற்றவும்')
                  : t(lang, 'මුරපදයක් සකසන්න (Set Password)', 'Set Account Password', 'கடவுச்சொல் அமைக்கவும்')}
              </p>

              {hasPasswordProvider && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'වත්මන් මුරපදය', 'Current Password', 'தற்போதைய கடவுச்சொல்')}
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'නව මුරපදය (අවම අක්ෂර 6)', 'New Password', 'புதிய கடவுச்சொல்')}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'මුරපදය තහවුරු කරන්න', 'Confirm Password', 'உறுதி செய்க')}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold glass-card-subtle"
                >
                  {APP_STRINGS.actions.cancel[lang]}
                </button>
                <button
                  type="submit"
                  disabled={profileBusy}
                  className="px-4 py-2 rounded-xl text-xs font-semibold glass-cta text-white"
                >
                  {t(lang, 'මුරපදය යාවත්කාලීන කරන්න', 'Update Password', 'புதுப்பிக்கவும்')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <QrVerifyPortalModal
          open={qrVerifyOpen}
          onClose={() => setQrVerifyOpen(false)}
          initialCode={qrVerifyInitialCode}
          officeId={identity.officeId}
          lang={lang}
        />

        {showNameBoardModal && (
          <OfficerNameBoardAndIdCardModal
            lang={lang}
            onClose={() => setShowNameBoardModal(false)}
            profile={{
              uid: user.uid,
              nic: identity.staffProfile?.nic || user.uid.slice(0, 10),
              staffId: identity.staffProfile?.nic || user.uid.slice(0, 6).toUpperCase(),
              fullNameSi: currentOfficerName,
              fullNameEn: currentOfficerName,
              designationSi: currentRoleLabel,
              designationEn: STAFF_ROLE_LABELS[identity.effectiveRole]?.en || currentRoleLabel,
              division: identity.staffProfile?.staffDivision || activeOfficeDisplayName,
              photoUrl: currentAvatarUrl || '',
              officeId: identity.officeId || 'MATARA_KS',
              districtId: identity.districtId || 'MATARA',
              officeNameSi: officeConfig.officeNameSi || APP_STRINGS.dsShort.si,
              officeNameEn: officeConfig.officeNameEn || APP_STRINGS.dsShort.en,
              officeNameTa: officeConfig.officeNameTa || APP_STRINGS.dsShort.ta,
              email: user.email || '',
            }}
          />
        )}

        <HelpChatbotWidget
          lang={lang}
          activeView={activeView}
          roleLabel={
            identity.isSuperAdmin
              ? 'Super Admin'
              : STAFF_ROLE_LABELS[identity.effectiveRole]?.en || 'Officer'
          }
          officeName={activeOfficeDisplayName}
        />
      </Suspense>

      {exitNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 no-print max-w-[92vw] px-4 py-2.5 rounded-2xl bg-slate-900/95 text-white border border-purple-400/50 shadow-xl text-xs font-semibold text-center backdrop-blur-md"
        >
          {exitNotice}
        </div>
      )}
      <OfflineIndicator lang={lang} />
      <VoiceInputAssistant lang={lang} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
