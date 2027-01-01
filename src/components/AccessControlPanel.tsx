import React, { useState } from 'react';
import {
  BookOpen,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Filter,
  KeyRound,
  Mail,
  Pencil,
  Save,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  AuditLogEntry,
  BranchId,
  OfficeBrandingConfig,
  OfficeDirectoryEntry,
  SectionId,
  SectionSchema,
  StaffMember,
  StaffRole,
  StaffStatus,
  SubSectionId,
  SuperAdminRecord,
} from '../types';
import {
  ALL_BRANCH_IDS,
  ALL_SECTION_IDS,
  ALL_SUBSECTION_IDS,
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  COMMON_DEFAULT_TEMP_PASSWORD,
  DS_BRANCH_AND_SOCIAL_OPTIONS,
  DS_BRANCHES_8,
  DS_DIVISIONS,
  getCombinedSubjectSections,
  isExecutiveRole,
  isSyntheticNicEmail,
  nicToAuthEmail,
  normalizeNic,
  STAFF_ROLE_LABELS,
} from '../utils/sriLankaUtils';
import {
  DS_PDF_STAFF_ROSTER,
  mapDivisionStringToBranchesAndSections,
  PdfStaffSeedEntry,
} from '../utils/dsStaffDirectoryData';
import { ADMIN_REPORT_CHAPTERS_16 } from '../utils/dsGovernanceTemplates';
import {
  compressProfileImageToDataUrl,
  exportRowsToExcelXlsx,
  parseUploadedExcelFile,
} from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { OfficeOnboardingPanel } from './OfficeOnboardingPanel';
import { OfficerAccessEditModal } from './OfficerAccessEditModal';

interface AccessControlPanelProps {
  currentUserUid: string;
  isSuperAdmin: boolean;
  staffMembers: StaffMember[];
  superAdmins: SuperAdminRecord[];
  auditLogs: AuditLogEntry[];
  schemas?: Record<string, SectionSchema>;
  lang: AppLanguage;
  onUpdateStaff: (
    uid: string,
    updates: Partial<
      Pick<
        StaffMember,
        | 'displayName'
        | 'designation'
        | 'staffDivision'
        | 'email'
        | 'nic'
        | 'photoURL'
        | 'role'
        | 'officeId'
        | 'districtId'
        | 'assignedBranches'
        | 'assignedSections'
        | 'assignedSubSections'
        | 'customOfficerSubjects'
        | 'adminReportChapters'
        | 'hrPlanBranches'
        | 'maintenanceCategories'
        | 'status'
        | 'canCreateBeneficiary'
        | 'canEditBeneficiary'
        | 'canDeleteBeneficiary'
        | 'canManageWelfare'
        | 'canSyncSheets'
        | 'canExportData'
        | 'canEditResourceProfile'
        | 'canCompileAdminReport'
        | 'canEditHrPlan'
        | 'canManageOfficeOps'
        | 'canEnterPostMail'
        | 'canHandleMaintenancePayments'
        | 'canApproveMaintenancePayments'
        | 'canManageTraining'
      >
    >
  ) => Promise<void>;
  onProvisionOfficer: (params: {
    nic: string;
    email: string;
    tempPassword: string;
    displayName: string;
    designation: string;
    staffDivision?: string;
    officeId?: string;
    districtId?: string;
    photoURL?: string;
    role: StaffRole;
    assignedBranches?: BranchId[];
    assignedSections: SectionId[];
    assignedSubSections: SubSectionId[];
    customOfficerSubjects?: string[];
    adminReportChapters?: string[];
    hrPlanBranches?: string[];
    maintenanceCategories?: string[];
    canEditResourceProfile?: boolean;
    canCompileAdminReport?: boolean;
    canEditHrPlan?: boolean;
    canManageOfficeOps?: boolean;
    canEnterPostMail?: boolean;
    canHandleMaintenancePayments?: boolean;
    canApproveMaintenancePayments?: boolean;
  }) => Promise<void>;
  onSendPasswordReset: (staff: StaffMember) => Promise<void>;
  onSwitchToNicLogin?: (
    officerSnapshot: StaffMember,
    tempPassword: string,
    targetNic: string
  ) => Promise<void>;
  onDeleteStaff: (staff: StaffMember) => Promise<void>;
  onClearAllStaff?: () => Promise<number>;
  onHandoverSystemAdmin?: (targetStaff: StaffMember) => Promise<void>;
  onAddSuperAdmin: (uid: string, email: string, displayName: string) => Promise<void>;
  onCreatePasswordSuperAdmin?: (username: string, password: string, displayName: string) => Promise<void>;
  onRemoveSuperAdmin: (record: SuperAdminRecord) => Promise<void>;
  officeConfig?: OfficeBrandingConfig;
  onSaveOfficeConfig?: (cfg: Omit<OfficeBrandingConfig, 'updatedByUid' | 'updatedAt'>) => Promise<void>;
  officeDirectory?: OfficeDirectoryEntry[];
  onRefreshOffices?: () => Promise<void>;
  onExportFullJsonBackup?: () => void;
  onExportFullExcelBackup?: () => void;
}

const ASSIGNABLE_ROLES: StaffRole[] = [
  'subject_officer',
  'records_officer',
  'branch_staff_officer',
  'section_head',
  'administrative_officer',
  'assistant_ds',
  'divisional_secretary',
  'district_admin',
  'district_secretary',
  'system_admin',
];

interface ParsedBulkStaffRow {
  nic: string;
  email: string;
  tempPassword: string;
  displayName: string;
  designation: string;
  staffDivision: string;
  role: StaffRole;
  assignedBranches: BranchId[];
  assignedSections: SectionId[];
  assignedSubSections: SubSectionId[];
  customOfficerSubjects: string[];
}

export const AccessControlPanel: React.FC<AccessControlPanelProps> = ({
  currentUserUid,
  isSuperAdmin,
  staffMembers,
  superAdmins,
  auditLogs,
  schemas,
  lang,
  onUpdateStaff,
  onProvisionOfficer,
  onSendPasswordReset,
  onSwitchToNicLogin,
  onDeleteStaff,
  onClearAllStaff,
  onHandoverSystemAdmin,
  onAddSuperAdmin,
  onCreatePasswordSuperAdmin,
  onRemoveSuperAdmin,
  officeConfig,
  onSaveOfficeConfig,
  officeDirectory = [],
  onRefreshOffices,
  onExportFullJsonBackup,
  onExportFullExcelBackup,
}) => {
  const allSubjectSections = React.useMemo(
    () => getCombinedSubjectSections(schemas),
    [schemas]
  );
  const [subTab, setSubTab] = useState<'officers' | 'executives' | 'heads' | 'logs' | 'office' | 'super'>('officers');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Office branding / white-label setup draft
  const [officeAppTitle, setOfficeAppTitle] = useState(officeConfig?.appTitle || 'MATARA DS e-GOV MANAGER');
  const [officeNameSi, setOfficeNameSi] = useState(officeConfig?.officeNameSi || 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය');
  const [officeNameEn, setOfficeNameEn] = useState(officeConfig?.officeNameEn || 'Matara Kadawathsathara Divisional Secretariat');
  const [officeNameTa, setOfficeNameTa] = useState(officeConfig?.officeNameTa || 'மாத்தறை கடவத் சதர பிரதேச செயலகம்');
  const [officeDistrict, setOfficeDistrict] = useState(officeConfig?.districtName || 'Matara');
  const [officeProvince, setOfficeProvince] = useState(officeConfig?.provinceName || 'Southern Province');
  const [officeCode, setOfficeCode] = useState(officeConfig?.officeCode || '18/6');
  const [officeDefaultPw, setOfficeDefaultPw] = useState(officeConfig?.defaultTempPassword || COMMON_DEFAULT_TEMP_PASSWORD);
  const [officeLogoUrl, setOfficeLogoUrl] = useState(officeConfig?.logoUrl || '');
  const [officeGnCount, setOfficeGnCount] = useState(String(officeConfig?.defaultGnCount || 66));
  const [savingOffice, setSavingOffice] = useState(false);

  React.useEffect(() => {
    if (!officeConfig) return;
    setOfficeAppTitle(officeConfig.appTitle || 'MATARA DS e-GOV MANAGER');
    setOfficeNameSi(officeConfig.officeNameSi || '');
    setOfficeNameEn(officeConfig.officeNameEn || '');
    setOfficeNameTa(officeConfig.officeNameTa || '');
    setOfficeDistrict(officeConfig.districtName || '');
    setOfficeProvince(officeConfig.provinceName || '');
    setOfficeCode(officeConfig.officeCode || '18/6');
    setOfficeDefaultPw(officeConfig.defaultTempPassword || COMMON_DEFAULT_TEMP_PASSWORD);
    setOfficeLogoUrl(officeConfig.logoUrl || '');
    setOfficeGnCount(String(officeConfig.defaultGnCount || 66));
  }, [officeConfig]);

  // Executive ("All Staff") quick-add form
  const [execNic, setExecNic] = useState('');
  const [execEmail, setExecEmail] = useState('');
  const [execName, setExecName] = useState('');
  const [execRole, setExecRole] = useState<'divisional_secretary' | 'assistant_ds' | 'administrative_officer'>('divisional_secretary');
  const [execPassword, setExecPassword] = useState(COMMON_DEFAULT_TEMP_PASSWORD);
  const [creatingExec, setCreatingExec] = useState(false);

  // Section Head nomination search per branch
  const [headSearchByBranch, setHeadSearchByBranch] = useState<Record<string, string>>({});

  // Edit officer profile (Name, Designation, Division, NIC, Email, Photo)
  const [editingProfileUid, setEditingProfileUid] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editDivision, setEditDivision] = useState<string>(DS_DIVISIONS[0]);
  const [editNic, setEditNic] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [modalEditOfficer, setModalEditOfficer] = useState<StaffMember | null>(null);

  // Expand sections & Admin Report chapters matrix per officer
  const [expandedStaffSections, setExpandedStaffSections] = useState<Record<string, SectionId | null>>({});
  const [expandedChaptersUid, setExpandedChaptersUid] = useState<Record<string, boolean>>({});

  // Provision new officer account
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newLoginMethod, setNewLoginMethod] = useState<'nic' | 'email'>('nic');
  const [newNic, setNewNic] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState(COMMON_DEFAULT_TEMP_PASSWORD);
  const [newName, setNewName] = useState('');
  const [newDesignation, setNewDesignation] = useState('විෂය නිලධාරී (Subject Officer)');
  const [newDivision, setNewDivision] = useState<string>(DS_DIVISIONS[0]);
  const [newPhoto, setNewPhoto] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('subject_officer');
  const [newBranches, setNewBranches] = useState<BranchId[]>(['B01']);
  const [newSections, setNewSections] = useState<SectionId[]>([]);
  const [newSubSections, setNewSubSections] = useState<SubSectionId[]>([]);
  const [newCustomSubjects, setNewCustomSubjects] = useState<string[]>([]);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [creating, setCreating] = useState(false);

  // Per-officer custom subject input draft
  const [subjectDraftByUid, setSubjectDraftByUid] = useState<Record<string, string>>({});

  // Bulk Staff Excel / CSV Importer + Official PDF Roster Seeder state
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkParsedRows, setBulkParsedRows] = useState<ParsedBulkStaffRow[]>([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkPreferNic, setBulkPreferNic] = useState(true);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const [bulkSummary, setBulkSummary] = useState<{ created: number; skipped: string[] } | null>(null);
  const [showPdfRoster, setShowPdfRoster] = useState(false);
  const [pdfTempPassword, setPdfTempPassword] = useState('Matara@2026');
  const [pdfBranchFilter, setPdfBranchFilter] = useState<string>('all');
  const [pdfSearchQuery, setPdfSearchQuery] = useState('');
  const [pdfSelectedNics, setPdfSelectedNics] = useState<Set<string>>(() => new Set());

  // Officer search & branch filter
  const [officerSearch, setOfficerSearch] = useState('');
  const [officerBranchFilter, setOfficerBranchFilter] = useState<string>('all');
  const [showSsMatrixByUid, setShowSsMatrixByUid] = useState<Record<string, boolean>>({});

  // Audit Log division filter & search
  const [logDivisionFilter, setLogDivisionFilter] = useState<string>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');

  // Hidden Super Admin addition
  const [saUid, setSaUid] = useState('');
  const [saEmail, setSaEmail] = useState('');
  const [saName, setSaName] = useState('');
  const [addingSa, setAddingSa] = useState(false);

  // Username + Password Super Admin creation (e.g., Super_Admin)
  const [saUsername, setSaUsername] = useState('Super_Admin');
  const [saPassword, setSaPassword] = useState('');
  const [saShowPassword, setSaShowPassword] = useState(false);
  const [saPasswordName, setSaPasswordName] = useState('Super Admin');
  const [creatingPasswordSa, setCreatingPasswordSa] = useState(false);
  const [saVaultMsg, setSaVaultMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'warning' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const superAdminUidSet = React.useMemo(
    () => new Set(superAdmins.map((sa) => sa.uid)),
    [superAdmins]
  );

  // Completely hide Super Admin accounts and actions from System Admin
  const visibleStaffMembers = React.useMemo(() => {
    if (isSuperAdmin) return staffMembers;
    return staffMembers.filter((m) => {
      const emailLower = (m.email || '').toLowerCase();
      if (emailLower === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) return false;
      if (superAdminUidSet.has(m.uid)) return false;
      if ((m.role as string) === 'super_admin') return false;
      return true;
    });
  }, [isSuperAdmin, staffMembers, superAdminUidSet]);

  const visibleAuditLogs = React.useMemo(() => {
    if (isSuperAdmin) return auditLogs;
    return auditLogs.filter((l) => {
      if (l.actorTier === 'super_admin' || l.actorRole === 'super_admin') return false;
      if ((l.actorEmail || '').toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) return false;
      if (superAdminUidSet.has(l.actorUid)) return false;
      return true;
    });
  }, [isSuperAdmin, auditLogs, superAdminUidSet]);

  const staffLookupMap = React.useMemo(() => {
    const byUid = new Map<string, StaffMember>();
    const byEmail = new Map<string, StaffMember>();
    staffMembers.forEach((m) => {
      byUid.set(m.uid, m);
      if (m.email) byEmail.set(m.email.toLowerCase(), m);
    });
    return { byUid, byEmail };
  }, [staffMembers]);

  const resolveLogDivision = React.useCallback(
    (log: AuditLogEntry): string => {
      const execFallback = 'විධායක / පද්ධති පරිපාලන (Executive & Admin)';
      const otherFallback = 'වෙනත් / පොදු (General Office)';
      const actor =
        staffLookupMap.byUid.get(log.actorUid) ||
        staffLookupMap.byEmail.get((log.actorEmail || '').toLowerCase());

      const matchKnownDivision = (raw: string): string | null => {
        const lower = raw.toLowerCase().trim();
        if (!lower) return null;
        const directDiv = DS_DIVISIONS.find((d) => d.toLowerCase() === lower);
        if (directDiv) return directDiv;
        for (const d of DS_DIVISIONS) {
          const siPart = d.split('(')[0].trim().toLowerCase();
          const enPart = (d.match(/\(([^)]+)\)/)?.[1] || '').toLowerCase();
          if ((siPart && lower.includes(siPart)) || (enPart && lower.includes(enPart))) {
            return d;
          }
        }
        const branchHit = DS_BRANCHES_8.find(
          (b) =>
            lower.includes(b.id.toLowerCase()) ||
            lower.includes(b.shortEn.toLowerCase()) ||
            lower.includes(b.shortSi.toLowerCase())
        );
        if (branchHit) {
          const divMatch = DS_DIVISIONS.find((d) =>
            d.toLowerCase().includes(branchHit.shortEn.split(' ')[0].toLowerCase())
          );
          return divMatch || `${branchHit.shortSi} (${branchHit.shortEn})`;
        }
        if (lower.includes('social') || lower.includes('සමාජ')) {
          return DS_DIVISIONS.find((d) => d.toLowerCase().includes('social')) || 'සමාජ සේවා අංශය (Social Services)';
        }
        return null;
      };

      // 1. Check bracket tag inside details if present (e.g., [ඉඩම් අංශය])
      const bracketMatch = (log.details || '').match(/^\[([^\]]+)\]/);
      if (bracketMatch?.[1]) {
        const matched = matchKnownDivision(bracketMatch[1]);
        if (matched) return matched;
        if (!bracketMatch[1].toLowerCase().startsWith('branch ')) {
          return bracketMatch[1];
        }
      }

      // 2. Actor's assigned staffDivision / branch (non-executives)
      const isActorExec =
        isExecutiveRole(log.actorRole) ||
        log.actorRole === 'system_admin' ||
        log.actorRole === 'super_admin';

      if (actor && !isActorExec) {
        if (actor.staffDivision) {
          return matchKnownDivision(actor.staffDivision) || actor.staffDivision;
        }
        if (Array.isArray(actor.assignedBranches) && actor.assignedBranches.length > 0) {
          const b = DS_BRANCHES_8.find((br) => br.id === actor.assignedBranches?.[0]);
          if (b) {
            return matchKnownDivision(b.shortEn) || `${b.shortSi} (${b.shortEn})`;
          }
        }
        if (Array.isArray(actor.assignedSections) && actor.assignedSections.length > 0) {
          return DS_DIVISIONS.find((d) => d.toLowerCase().includes('social')) || 'සමාජ සේවා අංශය (Social Services)';
        }
      }

      // 3. Try matching division keywords from details or targetId
      const fromContent = matchKnownDivision(`${log.details || ''} ${log.targetId || ''}`);
      if (fromContent) return fromContent;

      if (actor?.staffDivision && !isActorExec) return actor.staffDivision;
      if (isActorExec) return execFallback;
      return otherFallback;
    },
    [staffLookupMap]
  );

  const enrichedAuditLogs = React.useMemo(() => {
    return visibleAuditLogs.map((log) => ({
      ...log,
      resolvedDivision: resolveLogDivision(log),
    }));
  }, [visibleAuditLogs, resolveLogDivision]);

  const auditDivisionSummary = React.useMemo(() => {
    const counts = new Map<string, { count: number; actors: Set<string>; latestSec: number }>();
    enrichedAuditLogs.forEach((log) => {
      const div = log.resolvedDivision;
      const cur = counts.get(div) || { count: 0, actors: new Set<string>(), latestSec: 0 };
      cur.count += 1;
      if (log.actorName) cur.actors.add(log.actorName);
      const sec = (log.createdAt as { seconds?: number })?.seconds ?? 0;
      if (sec > cur.latestSec) cur.latestSec = sec;
      counts.set(div, cur);
    });
    return Array.from(counts.entries())
      .map(([division, meta]) => ({
        division,
        count: meta.count,
        actorCount: meta.actors.size,
        latestSec: meta.latestSec,
      }))
      .sort((a, b) => b.count - a.count);
  }, [enrichedAuditLogs]);

  const filteredAuditLogs = React.useMemo(() => {
    const q = logSearchQuery.trim().toLowerCase();
    return enrichedAuditLogs.filter((log) => {
      if (logDivisionFilter !== 'all' && log.resolvedDivision !== logDivisionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (log.actorName || '').toLowerCase().includes(q) ||
        (log.actorRole || '').toLowerCase().includes(q) ||
        (log.action || '').toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q) ||
        (log.targetId || '').toLowerCase().includes(q) ||
        log.resolvedDivision.toLowerCase().includes(q)
      );
    });
  }, [enrichedAuditLogs, logDivisionFilter, logSearchQuery]);

  const sortedStaff = [...visibleStaffMembers].sort((a, b) => {
    const order: Record<StaffStatus, number> = { pending: 0, active: 1, suspended: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return a.displayName.localeCompare(b.displayName);
  });

  const filteredStaff = sortedStaff.filter((s) => {
    if (officerBranchFilter !== 'all') {
      const brs = Array.isArray(s.assignedBranches) ? s.assignedBranches : [];
      if (officerBranchFilter === 'social_services') {
        const hasSs = (Array.isArray(s.assignedSections) && s.assignedSections.length > 0) ||
          (s.staffDivision || '').toLowerCase().includes('social');
        if (!hasSs) return false;
      } else if (!brs.includes(officerBranchFilter as BranchId)) {
        return false;
      }
    }
    const q = officerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.displayName || '').toLowerCase().includes(q) ||
      (s.nic || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q) ||
      (s.designation || '').toLowerCase().includes(q) ||
      (s.staffDivision || '').toLowerCase().includes(q)
    );
  });

  const handlePhotoFileUpload = async (file: File, setter: (url: string) => void) => {
    try {
      const compressed = await compressProfileImageToDataUrl(file);
      setter(compressed);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to process image.',
      });
    }
  };

  const handleTogglePerm = async (
    staff: StaffMember,
    field:
      | 'canCreateBeneficiary'
      | 'canEditBeneficiary'
      | 'canDeleteBeneficiary'
      | 'canManageWelfare'
      | 'canSyncSheets'
      | 'canExportData'
      | 'canEditResourceProfile'
      | 'canCompileAdminReport'
      | 'canEditHrPlan'
      | 'canEnterPostMail'
      | 'canManageOfficeOps'
      | 'canHandleMaintenancePayments'
      | 'canApproveMaintenancePayments'
  ) => {
    setBusyId(staff.uid);
    try {
      await onUpdateStaff(staff.uid, { [field]: !staff[field] });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleReportChapter = async (staff: StaffMember, chapterNo: string) => {
    setBusyId(staff.uid);
    try {
      const current = Array.isArray(staff.adminReportChapters) ? staff.adminReportChapters : [];
      const exists = current.includes(chapterNo);
      const next = exists
        ? current.filter((c) => c !== chapterNo)
        : [...current, chapterNo].sort();
      await onUpdateStaff(staff.uid, { adminReportChapters: next });
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (staff: StaffMember, role: StaffRole) => {
    // System Admin handover rule: non-Super-Admin promoting another officer to system_admin
    // automatically demotes themselves back to normal user (subject_officer).
    if (!isSuperAdmin && role === 'system_admin' && staff.uid !== currentUserUid && onHandoverSystemAdmin) {
      setConfirmState({
        title: t(
          lang,
          'System Admin භූමිකාව පැවරීම (Handover)',
          'Hand Over System Admin Role?',
          'கணினி நிர்வாகி பதவியை மாற்றவா?'
        ),
        message: t(
          lang,
          `${staff.displayName} නව System Admin ලෙස පත් කළ විට, ඔබගේ ගිණුම ස්වයංක්‍රීයව සාමාන්‍ය නිලධාරියෙකු (Normal User / Subject Officer) බවට පත් වේ. ඉදිරියට යන්නද?`,
          `Promoting ${staff.displayName} to System Admin will automatically deactivate your System Admin privileges and convert your account to a normal Subject Officer. Continue?`,
          `${staff.displayName} ஐ கணினி நிர்வாகியாக நியமிக்கும்போது உங்கள் கணக்கு சாதாரண உத்தியோகத்தராக மாற்றப்படும்.`
        ),
        confirmLabel: t(lang, 'ඔව්, පවරන්න', 'Confirm Handover', 'உறுதி செய்'),
        variant: 'warning',
        onConfirm: async () => {
          setBusyId(staff.uid);
          try {
            await onHandoverSystemAdmin(staff);
          } finally {
            setBusyId(null);
          }
        },
      });
      return;
    }

    setBusyId(staff.uid);
    try {
      const isExec = isExecutiveRole(role);
      const isOfficerEditor =
        role === 'subject_officer' || role === 'records_officer' || role === 'section_head';

      await onUpdateStaff(staff.uid, {
        role,
        ...(isExec
          ? {
              assignedBranches: ALL_BRANCH_IDS,
              assignedSections: ALL_SECTION_IDS,
              assignedSubSections: ALL_SUBSECTION_IDS,
              canExportData: true,
              canEditResourceProfile: true,
              canCompileAdminReport: true,
              canEditHrPlan: true,
              canManageOfficeOps: true,
            }
          : isOfficerEditor
          ? {
              canCreateBeneficiary: true,
              canEditBeneficiary: true,
              canDeleteBeneficiary: true,
              canManageWelfare: true,
              canExportData: true,
            }
          : {}),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (staff: StaffMember, status: StaffStatus) => {
    setBusyId(staff.uid);
    try {
      const updates: Parameters<AccessControlPanelProps['onUpdateStaff']>[1] = { status };
      if (status === 'active' && !staff.canExportData) {
        updates.canExportData = true;
        if (
          staff.role === 'subject_officer' ||
          staff.role === 'records_officer' ||
          staff.role === 'section_head'
        ) {
          updates.canCreateBeneficiary = true;
          updates.canEditBeneficiary = true;
          updates.canDeleteBeneficiary = true;
          updates.canManageWelfare = true;
        }
      }
      await onUpdateStaff(staff.uid, updates);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSection = async (staff: StaffMember, sectionId: SectionId) => {
    setBusyId(staff.uid);
    try {
      const secDef = allSubjectSections.find((s) => s.id === sectionId);
      const current = Array.isArray(staff.assignedSections) ? staff.assignedSections : [];
      const currentSubs = Array.isArray(staff.assignedSubSections) ? staff.assignedSubSections : [];
      const exists = current.includes(sectionId);
      const nextSections = exists ? current.filter((s) => s !== sectionId) : [...current, sectionId];

      // Also sync sub-sections belonging to this section
      const secSubIds = secDef ? secDef.subSections.map((sub) => sub.id) : [];
      const nextSubs = exists
        ? currentSubs.filter((subId) => !secSubIds.includes(subId))
        : Array.from(new Set([...currentSubs, ...secSubIds]));

      await onUpdateStaff(staff.uid, {
        assignedBranches: [],
        assignedSections: nextSections,
        assignedSubSections: nextSubs,
        staffDivision: 'සමාජ සේවා අංශය (Social Services Division)',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBranch = async (staff: StaffMember, branchId: BranchId) => {
    setBusyId(staff.uid);
    try {
      // Strict single-branch exclusivity: selecting a branch replaces previous branch and clears Social Services
      const current = Array.isArray(staff.assignedBranches) ? staff.assignedBranches : [];
      const brDef = DS_BRANCHES_8.find((b) => b.id === branchId);
      const isAlreadyOnlyThis = current.length === 1 && current[0] === branchId;
      await onUpdateStaff(staff.uid, {
        assignedBranches: isAlreadyOnlyThis ? [] : [branchId],
        assignedSections: [],
        assignedSubSections: [],
        ...(brDef && !isAlreadyOnlyThis ? { staffDivision: `${brDef.shortSi} (${brDef.shortEn})` } : {}),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCustomSubject = async (staff: StaffMember) => {
    const raw = (subjectDraftByUid[staff.uid] || '').trim();
    if (!raw) return;
    setBusyId(staff.uid);
    try {
      const current = Array.isArray(staff.customOfficerSubjects) ? staff.customOfficerSubjects : [];
      if (current.includes(raw)) {
        setSubjectDraftByUid((prev) => ({ ...prev, [staff.uid]: '' }));
        return;
      }
      await onUpdateStaff(staff.uid, {
        customOfficerSubjects: [...current, raw].slice(0, 25),
      });
      setSubjectDraftByUid((prev) => ({ ...prev, [staff.uid]: '' }));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveCustomSubject = async (staff: StaffMember, subject: string) => {
    setBusyId(staff.uid);
    try {
      const current = Array.isArray(staff.customOfficerSubjects) ? staff.customOfficerSubjects : [];
      await onUpdateStaff(staff.uid, {
        customOfficerSubjects: current.filter((s) => s !== subject),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSubSection = async (
    staff: StaffMember,
    parentSectionId: SectionId,
    subSectionId: SubSectionId
  ) => {
    setBusyId(staff.uid);
    try {
      const currentSubs = Array.isArray(staff.assignedSubSections) ? staff.assignedSubSections : [];
      const currentSecs = Array.isArray(staff.assignedSections) ? staff.assignedSections : [];
      const exists = currentSubs.includes(subSectionId);
      const nextSubs = exists
        ? currentSubs.filter((id) => id !== subSectionId)
        : [...currentSubs, subSectionId];

      const secDef = allSubjectSections.find((s) => s.id === parentSectionId);
      const siblingIds = secDef ? secDef.subSections.map((s) => s.id) : [];
      const hasAnySibling = siblingIds.some((id) => nextSubs.includes(id));

      let nextSecs = currentSecs;
      if (hasAnySibling && !currentSecs.includes(parentSectionId)) {
        nextSecs = [...currentSecs, parentSectionId];
      } else if (!hasAnySibling && siblingIds.length > 0) {
        nextSecs = currentSecs.filter((id) => id !== parentSectionId);
      }

      await onUpdateStaff(staff.uid, {
        assignedSections: nextSecs,
        assignedSubSections: nextSubs,
      });
    } finally {
      setBusyId(null);
    }
  };

  const startEditProfile = (staff: StaffMember) => {
    setEditingProfileUid(staff.uid);
    setEditName(staff.displayName || '');
    setEditDesignation(staff.designation || '');
    setEditDivision(staff.staffDivision || DS_DIVISIONS[0]);
    setEditNic(staff.nic || '');
    setEditEmail(staff.email || '');
    setEditPhoto(staff.photoURL || '');
  };

  const saveEditProfile = async (staff: StaffMember) => {
    const uid = staff.uid;
    setBusyId(uid);
    try {
      const trimmedEmail = editEmail.trim().toLowerCase();
      await onUpdateStaff(uid, {
        displayName: editName.trim() || staff.displayName || 'Officer',
        designation: editDesignation.trim() || staff.designation || 'Subject Officer',
        staffDivision: editDivision.trim() || DS_DIVISIONS[0],
        nic: normalizeNic(editNic),
        ...(trimmedEmail.length >= 3 && trimmedEmail !== (staff.email || '').toLowerCase()
          ? { email: trimmedEmail }
          : {}),
        photoURL: editPhoto.trim(),
      });
      setEditingProfileUid(null);
      setToast({
        type: 'ok',
        text: t(lang, 'නිලධාරී පැතිකඩ තොරතුරු යාවත්කාලීන කරන ලදී.', 'Officer profile updated.', 'உத்தியோகத்தர் விவரம் புதுப்பிக்கப்பட்டது.'),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleProvisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNic = newNic.trim();
    const cleanEmail = newEmail.trim();
    if (
      (newLoginMethod === 'nic' && !cleanNic) ||
      (newLoginMethod === 'email' && !cleanEmail) ||
      !newPassword ||
      !newName.trim()
    ) {
      setToast({
        type: 'err',
        text:
          newLoginMethod === 'nic'
            ? t(
                lang,
                'NIC අංකය, නම සහ මුරපදය ඇතුළත් කරන්න.',
                'Please provide NIC Number, Full Name, and Password.',
                'NIC எண், பெயர் மற்றும் கடவுச்சொல்லை உள்ளிடவும்.'
              )
            : t(
                lang,
                'Email ලිපිනය, නම සහ මුරපදය ඇතුළත් කරන්න.',
                'Please provide Email Address, Full Name, and Password.',
                'மின்னஞ்சல், பெயர் மற்றும் கடவுச்சொல்லை உள்ளிடவும்.'
              ),
      });
      return;
    }
    setCreating(true);
    setToast(null);
    try {
      const execFlag = isExecutiveRole(newRole);
      const authEmailArg = newLoginMethod === 'nic' ? '' : cleanEmail;
      await onProvisionOfficer({
        nic: cleanNic,
        email: authEmailArg,
        tempPassword: newPassword,
        displayName: newName.trim(),
        designation: newDesignation.trim() || STAFF_ROLE_LABELS[newRole].si,
        staffDivision: newDivision,
        photoURL: newPhoto.trim(),
        role: newRole,
        assignedBranches: execFlag ? ALL_BRANCH_IDS : newBranches.slice(0, 1),
        assignedSections: execFlag ? ALL_SECTION_IDS : newBranches.length > 0 ? [] : newSections,
        assignedSubSections: execFlag ? ALL_SUBSECTION_IDS : newBranches.length > 0 ? [] : newSubSections,
        customOfficerSubjects: newCustomSubjects,
        canEditResourceProfile: execFlag,
        canCompileAdminReport: execFlag,
        canEditHrPlan: execFlag || newRole === 'section_head' || newRole === 'branch_staff_officer',
        canManageOfficeOps: execFlag,
      });
      setNewNic('');
      setNewEmail('');
      setNewPassword(COMMON_DEFAULT_TEMP_PASSWORD);
      setNewName('');
      setNewPhoto('');
      setNewCustomSubjects([]);
      setNewSubjectInput('');
      setShowCreateForm(false);
      setToast({
        type: 'ok',
        text:
          newLoginMethod === 'nic'
            ? t(
                lang,
                `නව නිලධාරී ගිණුම සාදන ලදී! දැන් "NIC / පරිශීලක" tab එකෙන් NIC (${normalizeNic(cleanNic)}) සහ මුරපදය යොදා පිවිසිය හැක.`,
                `Officer account provisioned! Sign in via the "NIC / User" tab using NIC (${normalizeNic(cleanNic)}) & Password.`,
                `உத்தியோகத்தர் கணக்கு உருவாக்கப்பட்டது! NIC (${normalizeNic(cleanNic)}) மூலம் உள்நுழையலாம்.`
              )
            : t(
                lang,
                `නව නිලධාරී ගිණුම සාදන ලදී! මෙම නිලධාරියාට "Email" tab එකෙන් (${cleanEmail}) සහ මුරපදය යොදා පිවිසිය හැක.`,
                `Officer account provisioned! Sign in via the "Email" tab using (${cleanEmail}) & Password.`,
                `கணக்கு உருவாக்கப்பட்டது! Email (${cleanEmail}) தாவல் மூலம் உள்நுழையலாம்.`
              ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create officer account.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadBulkSample = () => {
    exportRowsToExcelXlsx({
      filename: 'Matara_DS_Staff_Bulk_Import_Template.xlsx',
      sheetName: 'Officers',
      headers: ['NIC', 'Email', 'TempPassword', 'DisplayName', 'Designation', 'Division', 'Role', 'Sections'],
      rows: [
        [
          '199012345678',
          '',
          'Matara@2026',
          'කේ. ඒ. නිමල් පෙරේරා',
          'සමාජ සේවා නිලධාරී',
          'සමාජ සේවා අංශය (Social Services Division)',
          'subject_officer',
          '14,15',
        ],
        [
          '198523456789',
          'officer@example.gov.lk',
          'Matara@2026',
          'එස්. එම්. කුමාරි සිල්වා',
          'පරිපාලන නිලධාරී (AO)',
          'පාලන අංශය (Administration Division)',
          'administrative_officer',
          '',
        ],
      ],
    });
  };

  const normalizeBulkRole = (raw: string): StaffRole => {
    const low = raw.trim().toLowerCase();
    if (low === 'system_admin' || low.includes('system admin')) return 'system_admin';
    if (low === 'divisional_secretary' || low.includes('divisional secretary') || low.includes('ප්‍රාදේශීය ලේකම්')) {
      return 'divisional_secretary';
    }
    if (low === 'assistant_ds' || low.includes('assistant ds') || low.includes('සහකාර ප්‍රාදේශීය')) {
      return 'assistant_ds';
    }
    if (low === 'administrative_officer' || low.includes('administrative officer') || low === 'ao' || low.includes('පරිපාලන නිලධාරී')) {
      return 'administrative_officer';
    }
    if (low === 'section_head' || low.includes('section head') || low.includes('අංශ ප්‍රධාන')) return 'section_head';
    if (
      low === 'branch_staff_officer' ||
      low.includes('staff officer') ||
      low.includes('මාණ්ඩලික') ||
      low.includes('accountant') ||
      low.includes('deputy') ||
      low.includes('assistant director')
    ) {
      return 'branch_staff_officer';
    }
    if (low === 'records_officer' || low.includes('records') || low.includes('ලේඛන')) return 'records_officer';
    return 'subject_officer';
  };

  const handleBulkExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBulkSummary(null);
    setToast(null);
    try {
      const parsed = await parseUploadedExcelFile(file);
      const getVal = (row: Record<string, string>, keys: string[]): string => {
        for (const [k, v] of Object.entries(row)) {
          const nk = k.toLowerCase().trim();
          if (keys.some((pattern) => nk.includes(pattern))) {
            return String(v || '').trim();
          }
        }
        return '';
      };

      const mapped: ParsedBulkStaffRow[] = parsed.rows
        .map((r) => {
          const nic = getVal(r, ['nic', 'ජා.හැ', 'identity']);
          const email = getVal(r, ['email', 'mail', 'ඊමේල්']);
          const tempPassword = getVal(r, ['password', 'pass', 'මුරපද']) || 'Matara@2026';
          const displayName = getVal(r, ['name', 'නම', 'officer']);
          const designation = getVal(r, ['designation', 'තනතුර', 'post']) || 'විෂය නිලධාරී';
          const divisionRaw = getVal(r, ['division', 'branch', 'අංශය']) || DS_DIVISIONS[0];
          const mappedDiv = mapDivisionStringToBranchesAndSections(divisionRaw, designation);
          const matchedDiv =
            DS_DIVISIONS.find((d) => d.toLowerCase().includes(divisionRaw.toLowerCase())) ||
            mappedDiv.staffDivision ||
            divisionRaw;
          const role = normalizeBulkRole(getVal(r, ['role', 'කාර්යභාර'])) || mappedDiv.role;
          const secsRaw = getVal(r, ['section', 'විෂය', 'අංක']);
          const secParts: SectionId[] = secsRaw
            .split(/[,;\s]+/)
            .map((s) => s.trim().padStart(2, '0'))
            .filter((s): s is SectionId => (ALL_SECTION_IDS as readonly string[]).includes(s));

          return {
            nic,
            email,
            tempPassword,
            displayName,
            designation,
            staffDivision: matchedDiv,
            role,
            assignedBranches: mappedDiv.branches,
            assignedSections: secParts.length > 0 ? secParts : mappedDiv.sections,
            assignedSubSections: mappedDiv.subSections,
            customOfficerSubjects: mappedDiv.defaultSubjects,
          };
        })
        .filter((row) => row.displayName && (row.nic || row.email));

      setBulkParsedRows(mapped);
      setBulkFileName(file.name);
      if (mapped.length === 0) {
        setToast({
          type: 'err',
          text: t(
            lang,
            'ගොනුවේ වලංගු නිලධාරී පේළි හමු නොවීය (NIC/Email සහ Name අත්‍යවශ්‍යයි).',
            'No valid officer rows found (NIC or Email and DisplayName are required).',
            'செல்லுபடியாகும் உத்தியோகத்தர் வரிசைகள் இல்லை.'
          ),
        });
      }
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse staff Excel file.',
      });
    }
  };

  const handleRunBulkProvisioning = async () => {
    if (bulkParsedRows.length === 0) return;
    setBulkImporting(true);
    setBulkProgress({ done: 0, total: bulkParsedRows.length });
    let created = 0;
    const skipped: string[] = [];

    for (let i = 0; i < bulkParsedRows.length; i++) {
      const row = bulkParsedRows[i];
      if (!row.tempPassword || row.tempPassword.length < 6) {
        skipped.push(`${row.displayName}: Password < 6 chars`);
        setBulkProgress({ done: i + 1, total: bulkParsedRows.length });
        continue;
      }
      try {
        const execFlag = isExecutiveRole(row.role);
        await onProvisionOfficer({
          nic: row.nic,
          email: bulkPreferNic && row.nic.trim() ? '' : row.email,
          tempPassword: row.tempPassword,
          displayName: row.displayName,
          designation: row.designation,
          staffDivision: row.staffDivision,
          role: row.role,
          assignedBranches: execFlag ? ALL_BRANCH_IDS : row.assignedBranches.slice(0, 1),
          assignedSections: execFlag ? ALL_SECTION_IDS : row.assignedBranches.length > 0 ? [] : row.assignedSections,
          assignedSubSections: execFlag ? ALL_SUBSECTION_IDS : row.assignedBranches.length > 0 ? [] : row.assignedSubSections,
          customOfficerSubjects: row.customOfficerSubjects,
          canEditResourceProfile: execFlag,
          canCompileAdminReport: execFlag,
          canEditHrPlan: execFlag || row.role === 'section_head' || row.role === 'branch_staff_officer',
          canManageOfficeOps: execFlag,
        });
        created++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Provision failed';
        skipped.push(`${row.displayName} (${row.nic || row.email}): ${msg}`);
      }
      setBulkProgress({ done: i + 1, total: bulkParsedRows.length });
    }

    setBulkImporting(false);
    setBulkSummary({ created, skipped });
    if (created > 0) {
      setBulkParsedRows([]);
      setBulkFileName('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          `නිලධාරී ගිණුම් ${created}ක් සාර්ථකව සාදන ලදී.${skipped.length > 0 ? ` (${skipped.length} මඟහරින ලදී)` : ''}`,
          `Created ${created} staff accounts.${skipped.length > 0 ? ` (${skipped.length} skipped)` : ''}`,
          `${created} கணக்குகள் உருவாக்கப்பட்டன.`
        ),
      });
    }
  };

  const existingNicSet = new Set(
    staffMembers.map((m) => normalizeNic(m.nic || '')).filter(Boolean)
  );

  const filteredPdfRoster = DS_PDF_STAFF_ROSTER.filter((entry) => {
    if (pdfBranchFilter === 'social') {
      if (entry.sections.length === 0) return false;
    } else if (pdfBranchFilter !== 'all') {
      if (!entry.branches.includes(pdfBranchFilter as BranchId)) return false;
    }
    const q = pdfSearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.fullName.toLowerCase().includes(q) ||
      entry.designation.toLowerCase().includes(q) ||
      entry.division.toLowerCase().includes(q) ||
      entry.nic.toLowerCase().includes(q)
    );
  });

  const handleTogglePdfNic = (entry: PdfStaffSeedEntry) => {
    if (!entry.nic || entry.needsNic) return;
    const norm = normalizeNic(entry.nic);
    if (existingNicSet.has(norm)) return;
    setPdfSelectedNics((prev) => {
      const next = new Set(prev);
      if (next.has(norm)) next.delete(norm);
      else next.add(norm);
      return next;
    });
  };

  const handleSelectAllFilteredPdf = () => {
    const selectable = filteredPdfRoster
      .filter((e) => e.nic && !e.needsNic && !existingNicSet.has(normalizeNic(e.nic)))
      .map((e) => normalizeNic(e.nic));
    setPdfSelectedNics(new Set(selectable));
  };

  const handleProvisionSelectedPdfRoster = async () => {
    if (!pdfTempPassword || pdfTempPassword.length < 6) {
      setToast({
        type: 'err',
        text: t(
          lang,
          'තාවකාලික මුරපදය අවම වශයෙන් අක්ෂර 6ක් විය යුතුය.',
          'Temporary password must be at least 6 characters.',
          'கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்.'
        ),
      });
      return;
    }
    const toCreate = DS_PDF_STAFF_ROSTER.filter(
      (e) => e.nic && !e.needsNic && pdfSelectedNics.has(normalizeNic(e.nic)) && !existingNicSet.has(normalizeNic(e.nic))
    );
    if (toCreate.length === 0) return;

    setBulkImporting(true);
    setBulkSummary(null);
    setBulkProgress({ done: 0, total: toCreate.length });
    let created = 0;
    const skipped: string[] = [];

    for (let i = 0; i < toCreate.length; i++) {
      const entry = toCreate[i];
      try {
        const execFlag = isExecutiveRole(entry.role);
        await onProvisionOfficer({
          nic: entry.nic,
          email: '',
          tempPassword: pdfTempPassword,
          displayName: entry.fullName,
          designation: entry.designation,
          staffDivision: entry.staffDivision,
          role: entry.role,
          assignedBranches: execFlag ? ALL_BRANCH_IDS : entry.branches,
          assignedSections: execFlag ? ALL_SECTION_IDS : entry.sections,
          assignedSubSections: execFlag ? ALL_SUBSECTION_IDS : (entry.subSections || []),
          customOfficerSubjects: entry.defaultSubjects || [],
          canEditResourceProfile: execFlag,
          canCompileAdminReport: execFlag,
          canEditHrPlan: execFlag || entry.role === 'section_head',
          canManageOfficeOps: execFlag,
        });
        created++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Provision failed';
        skipped.push(`${entry.fullName} (${entry.nic}): ${msg}`);
      }
      setBulkProgress({ done: i + 1, total: toCreate.length });
    }

    setBulkImporting(false);
    setPdfSelectedNics(new Set());
    setBulkSummary({ created, skipped });
    setToast({
      type: created > 0 ? 'ok' : 'err',
      text: t(
        lang,
        `PDF නාම ලේඛනයෙන් ගිණුම් ${created}ක් සාදන ලදී.${skipped.length > 0 ? ` (${skipped.length} මඟහරින ලදී)` : ''}`,
        `Provisioned ${created} officers from PDF roster.${skipped.length > 0 ? ` (${skipped.length} skipped)` : ''}`,
        `PDF பட்டியலிலிருந்து ${created} கணக்குகள் உருவாக்கப்பட்டன.`
      ),
    });
  };

  const handleAddSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saUid.trim() || !saEmail.trim()) return;
    setAddingSa(true);
    setSaVaultMsg(null);
    try {
      await onAddSuperAdmin(saUid.trim(), saEmail.trim(), saName.trim() || saEmail.trim());
      setSaVaultMsg({
        type: 'ok',
        text: t(
          lang,
          `${saEmail.trim()} Super Admin ලෙස එක් කරන ලදී.`,
          `Added ${saEmail.trim()} as Super Admin.`,
          `${saEmail.trim()} சூப்பர் நிர்வாகியாக சேர்க்கப்பட்டது.`
        ),
      });
      setSaUid('');
      setSaEmail('');
      setSaName('');
    } catch (err) {
      setSaVaultMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to add Super Admin.',
      });
    } finally {
      setAddingSa(false);
    }
  };

  const handleCreatePasswordSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreatePasswordSuperAdmin) return;
    const cleanUser = saUsername.trim();
    if (!cleanUser || saPassword.length < 6) {
      setSaVaultMsg({
        type: 'err',
        text: t(
          lang,
          'කරුණාකර Username එකක් සහ අවම අක්ෂර 6ක මුරපදයක් ඇතුළත් කරන්න.',
          'Please enter a Username and a password with at least 6 characters.',
          'பயனர் பெயர் மற்றும் குறைந்தது 6 எழுத்துக்கள் கொண்ட கடவுச்சொல்லை உள்ளிடவும்.'
        ),
      });
      return;
    }
    setCreatingPasswordSa(true);
    setSaVaultMsg(null);
    try {
      await onCreatePasswordSuperAdmin(cleanUser, saPassword, saPasswordName.trim() || 'Super Admin');
      setSaVaultMsg({
        type: 'ok',
        text: t(
          lang,
          `සාර්ථකයි! Login පිටුවේ "NIC / පරිශීලක" වෙත ගොස් Username: "${cleanUser}" සහ ඔබ ලබා දුන් මුරපදය ඇතුළත් කර Super Admin ලෙස පිවිසිය හැක.`,
          `Created! You can now sign in from the Login page under "NIC / Username" using Username "${cleanUser}" and your password.`,
          `உருவாக்கப்பட்டது! உள்நுழைவுப் பக்கத்தில் "${cleanUser}" மற்றும் கடவுச்சொல் மூலம் உள்நுழையலாம்.`
        ),
      });
      setSaPassword('');
    } catch (err) {
      setSaVaultMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create Super Admin account.',
      });
    } finally {
      setCreatingPasswordSa(false);
    }
  };

  const toggleNewFormSection = (secId: SectionId) => {
    const secDef = allSubjectSections.find((s) => s.id === secId);
    const subIds = secDef ? secDef.subSections.map((s) => s.id) : [];
    const hasSec = newSections.includes(secId);
    if (hasSec) {
      setNewSections((prev) => prev.filter((s) => s !== secId));
      setNewSubSections((prev) => prev.filter((sub) => !subIds.includes(sub)));
    } else {
      setNewSections((prev) => [...prev, secId]);
      setNewSubSections((prev) => Array.from(new Set([...prev, ...subIds])));
    }
  };

  const toggleNewFormSubSection = (parentId: SectionId, subId: SubSectionId) => {
    const exists = newSubSections.includes(subId);
    const nextSubs = exists ? newSubSections.filter((s) => s !== subId) : [...newSubSections, subId];
    setNewSubSections(nextSubs);

    const secDef = allSubjectSections.find((s) => s.id === parentId);
    const siblings = secDef ? secDef.subSections.map((s) => s.id) : [];
    const hasSibling = siblings.some((id) => nextSubs.includes(id));
    if (hasSibling && !newSections.includes(parentId)) {
      setNewSections((prev) => [...prev, parentId]);
    } else if (!hasSibling) {
      setNewSections((prev) => prev.filter((id) => id !== parentId));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-tabs */}
      <div className="glass-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-900 dark:bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t(
                lang,
                `පරිපාලන සහ අංශ ${DS_BRANCHES_8.length} / විෂය කොටස් ${allSubjectSections.length} ප්‍රවේශ පාලනය (NIC / Role / Subjects)`,
                `System Admin Access Control — ${DS_BRANCHES_8.length} Branches & ${allSubjectSections.length} Social Services Sections`,
                `கணினி நிர்வாகி அணுகல் கட்டுப்பாடு (${DS_BRANCHES_8.length} பிரிவுகள் & ${allSubjectSections.length} சமூக சேவை)`
              )}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                `PDF නාම ලේඛනයෙන් හෝ Excel මගින් නිලධාරීන් එක් කර, අංශ ${DS_BRANCHES_8.length}, විෂය කොටස් ${allSubjectSections.length} සහ නිලධාරී විෂයයන් පවරන්න.`,
                `Provision officers via PDF Roster, Excel, or NIC & Password, and assign Core DS Branches, ${allSubjectSections.length} Social Services Sections, and custom subjects.`,
                `NIC கணக்குகள், ${DS_BRANCHES_8.length} பிரதான பிரிவுகள் மற்றும் ${allSubjectSections.length} சமூக சேவைப் பிரிவுகளை நிர்வகிக்கவும்.`
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('officers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'officers'
                ? 'bg-emerald-900 dark:bg-emerald-600 text-white'
                : 'bg-white/75 dark:bg-emerald-950/75 text-emerald-900 dark:text-emerald-100 border border-emerald-900/10'
            }`}
          >
            {t(lang, 'නිලධාරීන්', 'Staff Roster', 'உத்தியோகத்தர்கள்')} ({visibleStaffMembers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('executives')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'executives'
                ? 'bg-indigo-700 text-white'
                : 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>{t(lang, 'සියලුම අංශ (All Staff)', 'All Staff (Executives)', 'அனைத்துப் பிரிவுகள்')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('heads')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'heads'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-700'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{t(lang, 'අංශ ප්‍රධානීන්', 'Section Heads', 'பிரிவுத் தலைவர்கள்')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'logs'
                ? 'bg-emerald-900 dark:bg-emerald-600 text-white'
                : 'bg-white/75 dark:bg-emerald-950/75 text-emerald-900 dark:text-emerald-100 border border-emerald-900/10'
            }`}
          >
            {t(lang, 'විගණන සටහන්', 'Audit Trail', 'தணிக்கை பதிவுகள்')} ({visibleAuditLogs.length})
          </button>
          {onSaveOfficeConfig && (
            <button
              type="button"
              onClick={() => setSubTab('office')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === 'office'
                  ? 'bg-sky-700 text-white'
                  : 'bg-sky-50 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border border-sky-200 dark:border-sky-700'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t(lang, 'ආයතනික සැකසුම්', 'Office Setup', 'நிறுவன அமைப்பு')}</span>
            </button>
          )}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('super')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === 'super'
                  ? 'bg-amber-700 text-white'
                  : 'bg-amber-50 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-700'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Super Admin Vault</span>
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-700 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {subTab === 'officers' && (
        <div className="space-y-4">
          {/* Provision Officer & Bulk Excel Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-emerald-900/75 dark:text-emerald-200/75">
              {t(
                lang,
                'එක් අංශයකට හෝ පාලන වාර්තා පරිච්ඡේදයකට නිලධාරීන් කිහිපදෙනෙකු වුවද පත් කළ හැක.',
                'Assign Subject Officers, AOs, and multiple compilers across 16 sections & 16 admin report chapters.',
                'ஒவ்வொரு பிரிவுக்கும் பல உத்தியோகத்தர்களை நியமிக்கலாம்.'
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {onClearAllStaff && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      title: t(
                        lang,
                        'සියලුම නිලධාරී තොරතුරු ඉවත් කරන්නද?',
                        'Clear All Non-Admin Staff Profiles?',
                        'அனைத்து உத்தியோகத்தர் விவரங்களையும் நீக்கவா?'
                      ),
                      message: t(
                        lang,
                        'ඔබගේ ගිණුම සහ Super Admin ගිණුම් හැර අනෙකුත් සියලුම නිලධාරී තොරතුරු Firestore දත්ත ගබඩාවෙන් ඉවත් කෙරේ. ඉන්පසු අලුතින් Excel Bulk Upload මගින් නිලධාරීන් පිරිසිදුව ඇතුළත් කළ හැක. (පවතින Auth Login ගිණුම් මකන්නේ නැත — නව/වෙනත් NIC ඇති විට කෙළින්ම සාදනු ලැබේ.)',
                        'This deletes all non-admin staff records from Firestore (keeping your login and Super Admins safe) so you can cleanly bulk-upload fresh staff per branch.',
                        'தங்களின் கணக்கைத் தவிர மற்ற உத்தியோகத்தர் பதிவுகள் நீக்கப்படும்.'
                      ),
                      confirmLabel: t(lang, 'ඔව්, සියල්ල ඉවත් කරන්න', 'Yes, Clear All Staff', 'ஆம், நீக்கு'),
                      variant: 'danger',
                      onConfirm: async () => {
                        const count = await onClearAllStaff();
                        setToast({
                          type: 'ok',
                          text: t(
                            lang,
                            `නිලධාරී තොරතුරු ${count}ක් ඉවත් කරන ලදී. දැන් අලුතින් Excel Bulk Upload කළ හැක.`,
                            `Cleared ${count} staff records. You can now bulk upload fresh staff rosters.`,
                            `${count} பதிவுகள் நீக்கப்பட்டன.`
                          ),
                        });
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t(lang, 'සියලු නිලධාරීන් ඉවත් කරන්න', 'Clear All Staff', 'அனைத்தையும் நீக்கு')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowBulkImport((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-emerald-950/75 border border-emerald-900/20 dark:border-emerald-400/25 text-emerald-950 dark:text-emerald-100 text-xs font-semibold hover:bg-emerald-50 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                <span>
                  {t(
                    lang,
                    'Excel මගින් නිලධාරීන් එක් කරන්න (Bulk)',
                    'Bulk Staff Import (Excel/CSV)',
                    'Excel மூலம் உத்தியோகத்தர்களைச் சேர்'
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {t(
                    lang,
                    'නව නිලධාරී ගිණුමක් සාදන්න (NIC / Password)',
                    'Create Officer Login (NIC & Password)',
                    'புதிய உத்தியோகத்தர் கணக்கு (NIC)'
                  )}
                </span>
              </button>
            </div>
          </div>

          {showBulkImport && (
            <div className="glass-surface rounded-2xl p-5 space-y-4 border border-sky-300/60 dark:border-sky-700/60">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-sky-700 dark:text-sky-300" />
                    <span>
                      {t(
                        lang,
                        'සමූහ නිලධාරී ගිණුම් නිර්මාණය (Excel / CSV Bulk Staff Importer)',
                        'Bulk Staff Account Provisioning (.xlsx / .csv)',
                        'மொத்த உத்தியோகத்தர் கணக்கு பதிவேற்றம்'
                      )}
                    </span>
                  </h3>
                  <p className="text-[11px] text-emerald-900/75 dark:text-emerald-200/80 mt-0.5">
                    {t(
                      lang,
                      'NIC හෝ Email, TempPassword (අවම අක්ෂර 6), DisplayName, Designation, Division සහ Role තීරු සහිත Excel/CSV ගොනුවක් Upload කරන්න.',
                      'Upload an Excel/CSV with NIC or Email, TempPassword (min 6 chars), DisplayName, Designation, Division, Role & Sections columns.',
                      'NIC/Email, கடவுச்சொல், பெயர், பதவி மற்றும் பிரிவுகளுடன் Excel/CSV பதிவேற்றவும்.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkImport(false)}
                  className="text-emerald-900/60 dark:text-emerald-200/70 hover:text-emerald-950"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadBulkSample}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/80 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-semibold text-emerald-900 dark:text-emerald-100 hover:bg-emerald-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t(lang, 'නියැදි Excel ආකෘතිය බාගන්න (.xlsx)', 'Download Sample .xlsx', 'மாதிரி .xlsx பதிவிறக்கு')}</span>
                </button>

                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Excel / CSV ගොනුව තෝරන්න', 'Select Staff Excel / CSV', 'Excel / CSV தேர்ந்தெடு')}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleBulkExcelUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setShowPdfRoster((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>
                    {t(
                      lang,
                      `PDF නිලධාරී ලේඛනය (${DS_PDF_STAFF_ROSTER.length})`,
                      `Load Official DS PDF Roster (${DS_PDF_STAFF_ROSTER.length})`,
                      `PDF பட்டியல் (${DS_PDF_STAFF_ROSTER.length})`
                    )}
                  </span>
                </button>

                {bulkParsedRows.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-950 dark:text-emerald-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bulkPreferNic}
                        onChange={(e) => setBulkPreferNic(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-emerald-700"
                      />
                      <span>
                        {t(
                          lang,
                          'NIC ඇති විට NIC + මුරපද පිවිසුම සක්‍රීය කරන්න',
                          'Prefer NIC + Password login when NIC is present',
                          'NIC உள்ளபோது NIC உள்நுழைவை முன்னுரிமைப்படுத்து'
                        )}
                      </span>
                    </label>
                    <button
                      type="button"
                      disabled={bulkImporting}
                      onClick={handleRunBulkProvisioning}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>
                        {bulkImporting
                          ? `${bulkProgress.done} / ${bulkProgress.total}...`
                          : t(
                              lang,
                              `නිලධාරීන් ${bulkParsedRows.length} ක් ගිණුම්ගත කරන්න`,
                              `Provision ${bulkParsedRows.length} Officers`,
                              `${bulkParsedRows.length} கணக்குகளை உருவாக்கு`
                            )}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {showPdfRoster && (
                <div className="rounded-xl bg-white/80 dark:bg-slate-900/65 border border-violet-300/60 dark:border-violet-400/30 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={pdfBranchFilter}
                        onChange={(e) => setPdfBranchFilter(e.target.value)}
                        className="glass-input px-2.5 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        <option value="all">{t(lang, 'සියලුම අංශ', 'All Branches & Divisions', 'அனைத்து பிரிவுகளும்')}</option>
                        {DS_BRANCHES_8.map((b) => (
                          <option key={b.id} value={b.id}>
                            {lang === 'si' ? b.labelSi : b.labelEn}
                          </option>
                        ))}
                        <option value="social">{t(lang, 'සමාජ සේවා අංශය (16)', 'Social Services (16)', 'சமூக சேவை (16)')}</option>
                      </select>

                      <input
                        type="text"
                        value={pdfSearchQuery}
                        onChange={(e) => setPdfSearchQuery(e.target.value)}
                        placeholder={t(lang, 'නම / NIC / තනතුර සොයන්න...', 'Search name / NIC / role...', 'தேடுக...')}
                        className="glass-input px-3 py-1.5 rounded-lg text-xs min-w-[190px]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={pdfTempPassword}
                        onChange={(e) => setPdfTempPassword(e.target.value)}
                        placeholder="Default Password (min 6)"
                        className="glass-input px-2.5 py-1.5 rounded-lg text-xs font-mono-tabular w-36"
                        title={t(lang, 'තාවකාලික මුරපදය', 'Temporary Password', 'தற்காலிக கடவுச்சொல்')}
                      />
                      <button
                        type="button"
                        onClick={handleSelectAllFilteredPdf}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        {t(lang, 'පෙරහන් කළ සියල්ල තෝරන්න', 'Select Filtered', 'வடிகட்டியவற்றைத் தேர்')}
                      </button>
                      <button
                        type="button"
                        disabled={bulkImporting || pdfSelectedNics.size === 0}
                        onClick={handleProvisionSelectedPdfRoster}
                        className="glass-cta px-3.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {bulkImporting
                          ? `${bulkProgress.done} / ${bulkProgress.total}...`
                          : t(
                              lang,
                              `තෝරාගත් ${pdfSelectedNics.size} ගිණුම්ගත කරන්න`,
                              `Provision Selected (${pdfSelectedNics.size})`,
                              `தேர்ந்தெடுத்த ${pdfSelectedNics.size} உருவாக்கு`
                            )}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-700/60 text-xs">
                    {filteredPdfRoster.map((entry, idx) => {
                      const normNic = entry.nic ? normalizeNic(entry.nic) : '';
                      const alreadyExists = normNic ? existingNicSet.has(normNic) : false;
                      const missingNic = !entry.nic || Boolean(entry.needsNic);
                      const checked = normNic ? pdfSelectedNics.has(normNic) : false;
                      return (
                        <label
                          key={`${entry.nic || entry.fullName}-${idx}`}
                          className={`py-2 px-2 flex flex-wrap items-center justify-between gap-2 ${
                            missingNic || alreadyExists ? 'opacity-60' : 'cursor-pointer hover:bg-cyan-500/5'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              disabled={missingNic || alreadyExists}
                              checked={checked}
                              onChange={() => handleTogglePdfNic(entry)}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {entry.fullName}
                              </p>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                {entry.designation} · {entry.staffDivision}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono-tabular">
                            {missingNic ? (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                {t(lang, 'NIC අවශ්‍යයි', 'Missing NIC', 'NIC இல்லை')}
                              </span>
                            ) : alreadyExists ? (
                              <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                                {t(lang, 'දැනටමත් ඇත', 'Exists', 'உள்ளது')}
                              </span>
                            ) : (
                              <span className="text-slate-700 dark:text-slate-200">{entry.nic}</span>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {bulkFileName && bulkParsedRows.length > 0 && (
                <div className="rounded-xl bg-white/80 dark:bg-emerald-950/60 border border-emerald-900/10 p-3 text-xs space-y-1.5">
                  <p className="font-bold text-emerald-950 dark:text-emerald-50">
                    {bulkFileName} — {bulkParsedRows.length} {t(lang, 'නිලධාරීන් හඳුනාගන්නා ලදී', 'officers parsed', 'பெயர்கள் கண்டறியப்பட்டன')}
                  </p>
                  <div className="max-h-36 overflow-y-auto divide-y divide-emerald-900/8 text-[11px]">
                    {bulkParsedRows.slice(0, 15).map((r, idx) => (
                      <div key={idx} className="py-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-emerald-950 dark:text-emerald-100">
                          {r.displayName} ({r.nic || r.email})
                        </span>
                        <span className="text-emerald-900/70 dark:text-emerald-200/75">
                          {r.designation} · {r.staffDivision} · {STAFF_ROLE_LABELS[r.role]?.[lang] || r.role}
                        </span>
                      </div>
                    ))}
                    {bulkParsedRows.length > 15 && (
                      <p className="pt-1 text-emerald-900/65 dark:text-emerald-200/65">
                        +{bulkParsedRows.length - 15} more rows...
                      </p>
                    )}
                  </div>
                </div>
              )}

              {bulkSummary && (
                <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700 p-3 text-xs space-y-1">
                  <p className="font-bold text-emerald-900 dark:text-emerald-100">
                    {t(lang, 'සාර්ථකව සැකසූ ගිණුම්:', 'Provisioned:', 'உருவாக்கப்பட்டவை:')} {bulkSummary.created}
                  </p>
                  {bulkSummary.skipped.length > 0 && (
                    <div className="text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5 max-h-28 overflow-y-auto">
                      <p className="font-semibold">{t(lang, 'මඟහරින ලද පේළි:', 'Skipped / Errors:', 'தவிர்க்கப்பட்டவை:')}</p>
                      {bulkSummary.skipped.map((errLine, idx) => (
                        <p key={idx}>• {errLine}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {showCreateForm && (
            <form onSubmit={handleProvisionSubmit} className="glass-surface rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-50">
                  {t(
                    lang,
                    'නව නිලධාරී / පරිපාලන ගිණුම (NIC + මුරපද පිවිසුම)',
                    'Provision Officer Account (NIC + Password Login)',
                    'புதிய உத்தியோகத்தர் கணக்கு உருவாக்கம்'
                  )}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="text-emerald-900/60 dark:text-emerald-200/70 hover:text-emerald-950"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {newLoginMethod === 'nic'
                      ? t(lang, 'ජා.හැ.අංකය (NIC - Login ID) *', 'NIC Number (Login ID) *', 'தேசிய அடையாள அட்டை எண் *')
                      : t(lang, 'ජා.හැ.අංකය (NIC - විකල්ප)', 'NIC Number (Optional)', 'NIC எண் (விருப்பத்தேர்வு)')}
                  </label>
                  <input
                    type="text"
                    required={newLoginMethod === 'nic'}
                    value={newNic}
                    onChange={(e) => setNewNic(e.target.value)}
                    placeholder="199512345678 / 951234567V"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'මුරපදය (අවම අක්ෂර 6) *', 'Password (min 6 chars) *', 'கடவுச்சொல் *')}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Temp@1234"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'සම්පූර්ණ නම *', 'Full Name *', 'முழுப் பெயர் *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="කේ. ඒ. නිමල් පෙරේරා"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'තනතුර (Designation)', 'Designation', 'பதவி')}
                  </label>
                  <input
                    type="text"
                    value={newDesignation}
                    onChange={(e) => setNewDesignation(e.target.value)}
                    placeholder="සමාජ සේවා විෂය නිලධාරී"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'කාර්යාල අංශය (Division)', 'Office Division / Branch', 'அலுவலகப் பிரிவு')}
                  </label>
                  <select
                    value={newDivision}
                    onChange={(e) => setNewDivision(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50"
                  >
                    {DS_DIVISIONS.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'පද්ධති කාර්යභාරය (Role)', 'System Role', 'பங்கு')}
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as StaffRole)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50"
                  >
                    {ASSIGNABLE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {STAFF_ROLE_LABELS[r][lang]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-3 space-y-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-900/15 dark:border-emerald-400/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-950 dark:text-emerald-100">
                      {t(lang, 'පිවිසුම් ක්‍රමය (Login Method):', 'Login Method:', 'உள்நுழைவு முறை:')}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setNewLoginMethod('nic')}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          newLoginMethod === 'nic'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {t(lang, 'NIC + මුරපදය (නිර්දේශිතයි)', 'NIC + Password (Recommended)', 'NIC + கடவுச்சொல்')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewLoginMethod('email')}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          newLoginMethod === 'email'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {t(lang, 'Email + මුරපදය', 'Email + Password', 'மின்னஞ்சல் + கடவுச்சொல்')}
                      </button>
                    </div>
                  </div>

                  {newLoginMethod === 'nic' ? (
                    <p className="text-[11px] text-emerald-900/80 dark:text-emerald-200/80">
                      {t(
                        lang,
                        'නිලධාරියා ඉහත NIC අංකය සහ මුරපදය යොදා "NIC / පරිශීලක" tab එකෙන් සෘජුවම පිවිසෙනු ඇත.',
                        'Officer will sign in directly on the "NIC / User" tab using the NIC Number and Password above.',
                        'அதிகாரி மேலுள்ள NIC மற்றும் கடவுச்சொல் மூலம் உள்நுழைவார்.'
                      )}
                    </p>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                        {t(lang, 'පිවිසුම් Email ලිපිනය *', 'Login Email Address *', 'உள்நுழைவு மின்னஞ்சல் *')}
                      </label>
                      <input
                        type="email"
                        required={newLoginMethod === 'email'}
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        placeholder="officer@gmail.com"
                        className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Profile Photo Upload */}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                {newPhoto ? (
                  <img
                    src={newPhoto}
                    alt="Preview"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-2xl object-cover border border-emerald-900/20"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-emerald-900/10 dark:bg-emerald-800/40 flex items-center justify-center text-emerald-800 dark:text-emerald-200">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-emerald-900/50 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-semibold cursor-pointer hover:bg-emerald-50">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t(lang, 'ඡායාරූපය තෝරන්න', 'Upload Photo', 'படம் பதிவேற்றவும்')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePhotoFileUpload(f, setNewPhoto);
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={newPhoto}
                    onChange={(e) => setNewPhoto(e.target.value)}
                    placeholder={t(lang, 'හෝ ඡායාරූප URL (https://...)', 'Or paste photo URL', 'அல்லது பட URL')}
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs text-emerald-950 dark:text-emerald-50"
                  />
                </div>
              </div>

              {/* Core DS Branch (01–08), Social Services Section (01–16) & Custom Subject Assignment */}
              {!isExecutiveRole(newRole) && (
                  <div className="space-y-3 pt-2">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100">
                        {t(
                          lang,
                          'ප්‍රධාන කාර්යාල අංශ (01–08 Core DS Branches):',
                          'Select Assigned Core DS Branches (01–08):',
                          'பிரதான செயலகப் பிரிவுகள் (01–08):'
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {DS_BRANCHES_8.filter((br) => br.id !== 'B09').map((br) => {
                          const brId = br.id as BranchId;
                          const on = newBranches.includes(brId);
                          return (
                            <button
                              key={br.id}
                              type="button"
                              onClick={() => {
                                setNewBranches(on ? [] : [brId]);
                                if (!on) {
                                  setNewSections([]);
                                  setNewSubSections([]);
                                  setNewDivision(`${br.shortSi} (${br.shortEn})`);
                                }
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                on
                                  ? 'bg-purple-700 text-white border-purple-700'
                                  : 'bg-white dark:bg-slate-900/60 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {lang === 'si' ? br.labelSi : lang === 'ta' ? br.labelTa : br.labelEn}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setNewBranches([]);
                            setNewSections(['14']);
                            setNewDivision('සමාජ සේවා අංශය (Social Services Division)');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            newBranches.length === 0 && newSections.length > 0
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white dark:bg-slate-900/60 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {t(lang, '09. සමාජ සේවා අංශය', '09. Social Services', '09. சமூக சேவை')}
                        </button>
                        {DS_BRANCHES_8.filter((br) => br.id === 'B09').map((br) => {
                          const brId = br.id as BranchId;
                          const on = newBranches.includes(brId);
                          return (
                            <button
                              key={br.id}
                              type="button"
                              onClick={() => {
                                setNewBranches(on ? [] : [brId]);
                                if (!on) {
                                  setNewSections([]);
                                  setNewSubSections([]);
                                  setNewDivision(`${br.shortSi} (${br.shortEn})`);
                                }
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                on
                                  ? 'bg-purple-700 text-white border-purple-700'
                                  : 'bg-white dark:bg-slate-900/60 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {lang === 'si' ? br.labelSi : lang === 'ta' ? br.labelTa : br.labelEn}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {t(
                          lang,
                          'එක් නිලධාරියෙකුට එක් අංශයක් පමණක් පවරනු ලැබේ (Strict Single-Branch).',
                          'Each officer belongs exclusively to one branch.',
                          'ஒரு உத்தியோகத்தர் ஒரு பிரிவுக்கு மட்டுமே.'
                        )}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100">
                        {t(lang, 'විශේෂ නිලධාරී විෂයයන් (Custom Subjects)', 'Custom Assigned Subjects', 'விசேட விடயங்கள்')}
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newSubjectInput}
                          onChange={(e) => setNewSubjectInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const val = newSubjectInput.trim();
                              if (val && !newCustomSubjects.includes(val)) {
                                setNewCustomSubjects((prev) => [...prev, val]);
                              }
                              setNewSubjectInput('');
                            }
                          }}
                          placeholder={t(lang, 'උදා: විදාතා, හැඳුනුම්පත්, විශ්‍රාම වැටුප්...', 'e.g., Vidatha, Pensions, NIC...', 'விடயம்')}
                          className="glass-input flex-1 px-3 py-1.5 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = newSubjectInput.trim();
                            if (val && !newCustomSubjects.includes(val)) {
                              setNewCustomSubjects((prev) => [...prev, val]);
                            }
                            setNewSubjectInput('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {t(lang, 'එක් කරන්න', 'Add', 'சேர்')}
                        </button>
                      </div>
                      {newCustomSubjects.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {newCustomSubjects.map((s) => (
                            <span
                              key={s}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-900 dark:text-cyan-200 border border-cyan-400/35 text-[11px] font-semibold"
                            >
                              <span>{s}</span>
                              <button
                                type="button"
                                onClick={() => setNewCustomSubjects((prev) => prev.filter((x) => x !== s))}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {(newBranches.length === 0 ||
                      newSections.length > 0 ||
                      newDivision.toLowerCase().includes('social') ||
                      newDivision.includes('සමාජ')) && (
                      <>
                        <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100">
                          {t(
                            lang,
                            `සමාජ සේවා විෂය කොටස් (${allSubjectSections.length}) සහ උප කොටස් තෝරන්න:`,
                            `Select Assigned Social Services Sections (01–${allSubjectSections.length}) & Sub-Sections:`,
                            `ஒதுக்கப்பட்ட பிரிவுகள் மற்றும் துணைப் பிரிவுகளைத் தேர்ந்தெடுக்கவும்:`
                          )}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                      {allSubjectSections.map((sec) => {
                        const secId = sec.id as SectionId;
                        const checked = newSections.includes(secId);
                        return (
                          <div
                            key={sec.id}
                            className={`rounded-xl p-2.5 border text-xs ${
                              checked
                                ? 'bg-emerald-50/90 dark:bg-emerald-900/40 border-emerald-400/50'
                                : 'bg-white/60 dark:bg-emerald-950/40 border-emerald-900/10'
                            }`}
                          >
                            <label className="flex items-center gap-2 font-bold text-emerald-950 dark:text-emerald-50 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleNewFormSection(secId)}
                                className="rounded text-emerald-700"
                              />
                              <span>{lang === 'si' ? sec.labelSi : lang === 'ta' ? sec.labelTa : sec.labelEn}</span>
                            </label>
                            {sec.subSections.length > 0 && (
                              <div className="pl-5 pt-1.5 flex flex-wrap gap-1">
                                {sec.subSections.map((sub) => {
                                  const subOn = newSubSections.includes(sub.id);
                                  return (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      onClick={() => toggleNewFormSubSection(secId, sub.id)}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                                        subOn
                                          ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900'
                                          : 'bg-white dark:bg-emerald-950 text-emerald-900/75 dark:text-emerald-200/80 border-emerald-900/15'
                                      }`}
                                      title={sub.labelSi}
                                    >
                                      {sub.id}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                      </>
                    )}
                  </div>
                )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900/5 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-100"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800 transition-colors"
                >
                  {creating
                    ? t(lang, 'සාදමින්...', 'Creating...', 'உருவாக்குகிறது...')
                    : t(lang, 'ගිණුම සාදා අනුමත කරන්න', 'Create & Activate Officer', 'உருவாக்கி செயற்படுத்துக')}
                </button>
              </div>
            </form>
          )}

          {/* Search & Branch Filter Toolbar */}
          <div className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={officerSearch}
                onChange={(e) => setOfficerSearch(e.target.value)}
                placeholder={t(
                  lang,
                  'නිලධාරී නම, NIC අංකය, තනතුර හෝ අංශය අනුව සොයන්න...',
                  'Search officer by NIC, Name, Designation or Branch...',
                  'NIC, பெயர், பதவி அல்லது பிரிவு மூலம் தேடுக...'
                )}
                className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
              />
            </div>
            <select
              value={officerBranchFilter}
              onChange={(e) => setOfficerBranchFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs font-semibold sm:w-56"
            >
              <option value="all">{t(lang, 'සියලුම අංශ', 'All Branches', 'அனைத்து பிரிவுகளும்')} ({sortedStaff.length})</option>
              {DS_BRANCHES_8.map((br) => (
                <option key={br.id} value={br.id}>
                  {br.codeNumber} — {lang === 'si' ? br.shortSi : lang === 'ta' ? br.shortTa : br.shortEn}
                </option>
              ))}
              <option value="social_services">{t(lang, 'සමාජ සේවා අංශය', 'Social Services Unit', 'சமூக சேவைப் பிரிவு')}</option>
            </select>
            <span className="text-[11px] font-bold font-mono-tabular text-slate-600 dark:text-slate-300 shrink-0">
              {filteredStaff.length} / {sortedStaff.length}
            </span>
          </div>

          {filteredStaff.length === 0 && (
            <div className="glass-surface rounded-2xl p-8 text-center text-xs text-slate-600 dark:text-slate-300">
              {t(lang, 'සෙවීමට ගැලපෙන නිලධාරීන් හමු නොවීය.', 'No officers match your search.', 'பொருந்தும் உத்தியோகத்தர்கள் இல்லை.')}
            </div>
          )}

          {/* Staff Cards */}
          {filteredStaff.map((staff) => {
            const isSelf = staff.uid === currentUserUid;
            const isBusy = busyId === staff.uid;
            const isExec = isExecutiveRole(staff.role);
            const assignedBrs = Array.isArray(staff.assignedBranches) ? staff.assignedBranches : [];
            const assignedSecs = Array.isArray(staff.assignedSections) ? staff.assignedSections : [];
            const assignedSubs = Array.isArray(staff.assignedSubSections) ? staff.assignedSubSections : [];
            const customSubjects = Array.isArray(staff.customOfficerSubjects) ? staff.customOfficerSubjects : [];
            const assignedChapters = Array.isArray(staff.adminReportChapters) ? staff.adminReportChapters : [];
            const isEditingProf = editingProfileUid === staff.uid;
            const expandedSec = expandedStaffSections[staff.uid] || null;
            const showChapters = Boolean(expandedChaptersUid[staff.uid]);
            const canResetViaEmail = staff.email && !isSyntheticNicEmail(staff.email);

            return (
              <div key={staff.uid} className="glass-surface rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  {/* Profile Picture ABOVE Name & Designation */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0">
                    <div className="flex flex-col items-start gap-2">
                      {staff.photoURL ? (
                        <img
                          src={staff.photoURL}
                          alt={staff.displayName}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-800/25 dark:border-emerald-400/30 shadow-sm shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl bg-emerald-900/10 dark:bg-emerald-800/50 text-emerald-800 dark:text-emerald-200 flex items-center justify-center shrink-0">
                          <UserCheck className="w-7 h-7" />
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-emerald-950 dark:text-emerald-50">
                            {staff.displayName}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              staff.status === 'active'
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : staff.status === 'pending'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            · {staff.status.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-emerald-900/80 dark:text-emerald-200/80">
                          {staff.designation} · {STAFF_ROLE_LABELS[staff.role]?.[lang] || staff.role}
                        </p>
                        {staff.staffDivision && (
                          <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1 mt-0.5">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span>{staff.staffDivision}</span>
                          </p>
                        )}
                        <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/65 font-mono-tabular">
                          {staff.nic ? `NIC: ${staff.nic} · ` : ''}
                          {isSyntheticNicEmail(staff.email) ? (
                            (() => {
                              const cleanStaffNic = normalizeNic(staff.nic || '');
                              const activeAuthId = (staff.email || '').split('@')[0].toUpperCase();
                              const hasMismatch = Boolean(
                                cleanStaffNic &&
                                  nicToAuthEmail(cleanStaffNic) !== (staff.email || '').toLowerCase()
                              );
                              return hasMismatch ? (
                                <span className="font-sans font-bold text-rose-700 dark:text-rose-300">
                                  {t(
                                    lang,
                                    `පිවිසුම් ID නොගැලපේ (${activeAuthId} ≠ ${cleanStaffNic}) — "සම්පූර්ණ" තුළින් නිවැරදි කරන්න`,
                                    `Login ID Mismatch (${activeAuthId} ≠ ${cleanStaffNic}) — Fix in Full Edit`,
                                    `உள்நுழைவு ID பொருந்தவில்லை (${activeAuthId} ≠ ${cleanStaffNic})`
                                  )}
                                </span>
                              ) : (
                                'NIC Password Account'
                              );
                            })()
                          ) : (
                            <>
                              {staff.email}{' '}
                              <span className="font-sans font-semibold text-amber-700 dark:text-amber-300">
                                ({t(lang, 'Google / Email පිවිසුම — NIC tab නොවේ', 'Google/Email login — not NIC tab', 'Google/Email உள்நுழைவு')})
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Role, Status & Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (isEditingProf ? setEditingProfileUid(null) : startEditProfile(staff))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/70 border border-purple-300 dark:border-purple-700 text-xs font-bold text-purple-900 dark:text-purple-100 hover:bg-purple-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{t(lang, 'පැතිකඩ සංස්කරණය', 'Edit Profile', 'சுயவிவரம் திருத்து')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setModalEditOfficer(staff)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-emerald-950/80 border border-emerald-900/15 dark:border-emerald-400/20 text-xs font-semibold text-emerald-900 dark:text-emerald-100 hover:bg-emerald-50 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>{t(lang, 'සම්පූර්ණ', 'Full Edit', 'முழு திருத்தம்')}</span>
                    </button>

                    {canResetViaEmail && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(staff.uid);
                          try {
                            await onSendPasswordReset(staff);
                            setToast({
                              type: 'ok',
                              text: t(
                                lang,
                                `${staff.email} වෙත මුරපද Reset සබැඳිය යවන ලදී.`,
                                `Password reset link sent to ${staff.email}.`,
                                `${staff.email} க்கு கடவுச்சொல் மீட்டமைப்பு இணைப்பு அனுப்பப்பட்டது.`
                              ),
                            });
                          } catch (err) {
                            setToast({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Failed to send reset link.',
                            });
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-emerald-950/80 border border-emerald-900/15 dark:border-emerald-400/20 text-xs font-semibold text-emerald-900 dark:text-emerald-100 hover:bg-emerald-50"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{t(lang, 'Reset PW', 'Reset PW', 'Reset PW')}</span>
                      </button>
                    )}

                    <select
                      aria-label="Role"
                      disabled={isBusy || isSelf}
                      value={staff.role === 'officer' ? 'subject_officer' : staff.role}
                      onChange={(e) => handleRoleChange(staff, e.target.value as StaffRole)}
                      className="px-2.5 py-1.5 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {STAFF_ROLE_LABELS[r][lang]}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Status"
                      disabled={isBusy || isSelf}
                      value={staff.status}
                      onChange={(e) => handleStatusChange(staff, e.target.value as StaffStatus)}
                      className="px-2.5 py-1.5 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
                    >
                      <option value="pending">Pending</option>
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>

                    {!isSelf && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmState({
                            title: t(lang, 'නිලධාරී ඉවත් කරන්නද?', 'Remove Officer Account?', 'உத்தியோகத்தரை நீக்கவா?'),
                            message: `${staff.displayName} (${staff.nic || staff.email})`,
                            onConfirm: () => onDeleteStaff(staff),
                          })
                        }
                        className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                        title={t(lang, 'ඉවත් කරන්න', 'Remove', 'நீக்கு')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Edit Name / Designation / Division / NIC / Email / Photo */}
                {isEditingProf && (
                  <div className="rounded-xl bg-white/90 dark:bg-emerald-950/70 border border-purple-300 dark:border-purple-700 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-emerald-900/80 dark:text-emerald-200 mb-1">
                          {t(lang, 'නිලධාරියාගේ නම *', 'Full Name *', 'பெயர் *')}
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/20 dark:border-emerald-400/25 bg-white dark:bg-emerald-950 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-emerald-900/80 dark:text-emerald-200 mb-1">
                          {t(lang, 'ජා.හැ.අංකය (NIC)', 'NIC Number', 'NIC எண்')}
                        </label>
                        <input
                          type="text"
                          value={editNic}
                          onChange={(e) => setEditNic(e.target.value)}
                          placeholder="199012345678 / 901234567V"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/20 dark:border-emerald-400/25 bg-white dark:bg-emerald-950 text-xs text-emerald-950 dark:text-emerald-50 font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-emerald-900/80 dark:text-emerald-200 mb-1">
                          {t(lang, 'තනතුර (Designation) *', 'Designation *', 'பதவி *')}
                        </label>
                        <input
                          type="text"
                          value={editDesignation}
                          onChange={(e) => setEditDesignation(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/20 dark:border-emerald-400/25 bg-white dark:bg-emerald-950 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-emerald-900/80 dark:text-emerald-200 mb-1">
                          {t(lang, 'කාර්යාල අංශය (Division)', 'Staff Division', 'பிரிவு')}
                        </label>
                        <input
                          type="text"
                          list={`inline-divisions-${staff.uid}`}
                          value={editDivision}
                          onChange={(e) => setEditDivision(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/20 dark:border-emerald-400/25 bg-white dark:bg-emerald-950 text-xs text-emerald-950 dark:text-emerald-50"
                        />
                        <datalist id={`inline-divisions-${staff.uid}`}>
                          {DS_DIVISIONS.map((d) => (
                            <option key={d} value={d} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-emerald-900/80 dark:text-emerald-200 mb-1">
                          {t(lang, 'විද්‍යුත් තැපෑල (Email)', 'Email Address', 'மின்னஞ்சல்')}
                        </label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/20 dark:border-emerald-400/25 bg-white dark:bg-emerald-950 text-xs text-emerald-950 dark:text-emerald-50"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-emerald-900/80 dark:text-emerald-200 mb-1">
                          {t(lang, 'ඡායාරූපය / URL', 'Photo Upload / URL', 'படம் / URL')}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900/10 dark:bg-emerald-800/50 text-emerald-950 dark:text-emerald-100 text-[11px] font-semibold cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{t(lang, 'Photo', 'Photo', 'படம்')}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handlePhotoFileUpload(f, setEditPhoto);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <input
                            type="text"
                            value={editPhoto}
                            onChange={(e) => setEditPhoto(e.target.value)}
                            placeholder="https://..."
                            className="w-full min-w-0 px-2 py-1.5 rounded-lg border border-emerald-900/20 dark:border-emerald-400/25 bg-white dark:bg-emerald-950 text-[11px] text-emerald-950 dark:text-emerald-50"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingProfileUid(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => saveEditProfile(staff)}
                        className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t(lang, 'වෙනස්කම් සුරකින්න', 'Save Profile', 'சேமி')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 8 Core DS Branches + Custom Subjects + 16 Social Services Sections Assignment */}
                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-2.5">
                  <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100">
                    {isExec
                      ? t(
                          lang,
                          'විධායක අධීක්ෂණය: සියලුම අංශ 08 සහ සමාජ සේවා කොටස් 16 සඳහා ප්‍රවේශය ඇත',
                          'Executive Oversight: Access granted to all 8 Core DS Branches & 16 Social Services Sections',
                          'அனைத்து 8 பிரிவுகள் மற்றும் 16 சமூக சேவைப் பிரிவுகளுக்கும் முழு அணுகல் உள்ளது'
                        )
                      : t(
                          lang,
                          `පැවරූ අංශ (${assignedBrs.length}/8), සමාජ සේවා කොටස් (${assignedSecs.length}/16) සහ උප කොටස් (${assignedSubs.length}):`,
                          `Assigned Branches (${assignedBrs.length}/8), Sections (${assignedSecs.length}/16) & Sub-Sections (${assignedSubs.length}):`,
                          `ஒதுக்கப்பட்ட பிரிவுகள் (${assignedBrs.length}/8, ${assignedSecs.length}/16):`
                        )}
                  </p>

                  {!isExec && (
                    <div className="flex flex-wrap gap-1.5">
                      {DS_BRANCHES_8.map((br) => {
                        const brId = br.id as BranchId;
                        const active = assignedBrs.includes(brId);
                        return (
                          <button
                            key={br.id}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleBranch(staff, brId)}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-purple-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {lang === 'si' ? br.labelSi : lang === 'ta' ? br.labelTa : br.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Per-officer Custom Subjects */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {customSubjects.map((subj) => (
                        <span
                          key={subj}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/15 dark:bg-cyan-400/15 border border-cyan-400/35 text-[11px] font-semibold text-cyan-950 dark:text-cyan-200"
                        >
                          <span>{subj}</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveCustomSubject(staff, subj)}
                            className="hover:text-rose-600 cursor-pointer"
                            title={t(lang, 'ඉවත් කරන්න', 'Remove', 'நீக்கு')}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={subjectDraftByUid[staff.uid] || ''}
                        onChange={(e) =>
                          setSubjectDraftByUid((prev) => ({ ...prev, [staff.uid]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomSubject(staff);
                          }
                        }}
                        placeholder={t(lang, '+ විෂයයක් එක් කර Enter', '+ Add subject & Enter', '+ விடயம் சேர்')}
                        className="glass-input px-2.5 py-1 rounded-lg text-[11px] w-48"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !(subjectDraftByUid[staff.uid] || '').trim()}
                        onClick={() => handleAddCustomSubject(staff)}
                        className="px-2.5 py-1 rounded-lg bg-cyan-600 text-white text-[11px] font-semibold disabled:opacity-45 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {!isExec && (() => {
                    const isSsAssigned = assignedSecs.length > 0 || ((staff.staffDivision || '').toLowerCase().includes('social') && assignedBrs.length === 0);
                    const showSs = Boolean(showSsMatrixByUid[staff.uid]) || isSsAssigned;
                    const visibleMatrixSections = showSsMatrixByUid[staff.uid]
                      ? allSubjectSections
                      : assignedSecs.length > 0 && assignedBrs.length > 0
                      ? allSubjectSections.filter((sec) => assignedSecs.includes(sec.id as SectionId))
                      : allSubjectSections;
                    return (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {assignedSecs.length > 0
                            ? t(lang, `පැවරූ විෂය කොටස් (${assignedSecs.length})`, `Assigned Social Services Subjects (${assignedSecs.length})`, `ஒதுக்கப்பட்ட விடயங்கள் (${assignedSecs.length})`)
                            : t(lang, 'සමාජ සේවා විෂය කොටස් (අවශ්‍ය නම් පමණක්)', 'Social Services Subjects (optional)', 'சமூக சேவை விடயங்கள்')}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setShowSsMatrixByUid((prev) => ({
                              ...prev,
                              [staff.uid]: !prev[staff.uid],
                            }))
                          }
                          className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                        >
                          {showSsMatrixByUid[staff.uid]
                            ? t(lang, 'සඟවන්න', 'Show Assigned Only', 'சுருக்கு')
                            : showSs
                            ? t(lang, `සියලුම ${allSubjectSections.length} පෙන්වන්න / සංස්කරණය`, `Manage All ${allSubjectSections.length} Subjects`, `அனைத்து ${allSubjectSections.length} காட்டு`)
                            : t(lang, '+ සමාජ සේවා විෂය පවරන්න', '+ Assign Social Services Subjects', '+ சமூக சேவை சேர்')}
                        </button>
                      </div>

                      {showSs && (
                        <>
                          <div className="flex flex-wrap gap-1.5">
                            {visibleMatrixSections.map((sec) => {
                              const secId = sec.id as SectionId;
                              const active = assignedSecs.includes(secId);
                              const isExp = expandedSec === secId;
                              return (
                                <div key={sec.id} className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleToggleSection(staff, secId)}
                                    className={`px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                      active
                                        ? 'bg-emerald-700 text-white'
                                        : 'bg-white dark:bg-emerald-950/60 text-emerald-900/80 dark:text-emerald-200/80 hover:bg-emerald-50'
                                    }`}
                                  >
                                    {sec.id}. {lang === 'si' ? sec.shortSi : lang === 'ta' ? sec.shortTa : sec.shortEn}
                                  </button>
                                  {sec.subSections.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedStaffSections((prev) => ({
                                          ...prev,
                                          [staff.uid]: isExp ? null : secId,
                                        }))
                                      }
                                      className="px-1.5 py-1 bg-slate-100 dark:bg-emerald-900/40 text-slate-800 dark:text-emerald-100 hover:bg-slate-200"
                                      title={t(lang, 'උප කොටස් තෝරන්න', 'Select Sub-Sections', 'துணைப் பிரிவுகள்')}
                                    >
                                      {isExp ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {expandedSec && (() => {
                            const secObj = allSubjectSections.find((s) => s.id === expandedSec);
                            if (!secObj || secObj.subSections.length === 0) return null;
                            const secObjId = secObj.id as SectionId;
                            return (
                              <div className="rounded-xl bg-white dark:bg-emerald-950/55 border border-slate-200 dark:border-emerald-400/20 p-3 space-y-2">
                                <p className="text-[11px] font-bold text-slate-900 dark:text-emerald-100">
                                  {lang === 'si' ? secObj.labelSi : lang === 'ta' ? secObj.labelTa : secObj.labelEn} —{' '}
                                  {t(lang, 'උප කොටස් ප්‍රවේශය', 'Sub-Section Access', 'துணைப் பிரிவு அணுகல்')}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {secObj.subSections.map((sub) => {
                                    const on = assignedSubs.includes(sub.id);
                                    return (
                                      <button
                                        key={sub.id}
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleToggleSubSection(staff, secObjId, sub.id)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors text-left ${
                                          on
                                            ? 'bg-emerald-700 text-white border-emerald-700'
                                            : 'bg-white dark:bg-emerald-950 text-slate-800 dark:text-emerald-200 border-slate-300'
                                        }`}
                                      >
                                        {lang === 'si' ? sub.labelSi : lang === 'ta' ? sub.labelTa : sub.labelEn}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </>
                      )}
                    </div>
                    );
                  })()}
                </div>

                {/* Granular Action Permissions */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15 text-xs">
                  {(
                    [
                      ['canCreateBeneficiary', t(lang, 'දත්ත ඇතුළත්', 'Create', 'உருவாக்க')],
                      ['canEditBeneficiary', t(lang, 'දත්ත සංස්කරණ', 'Edit', 'திருத்த')],
                      ['canDeleteBeneficiary', t(lang, 'දත්ත මැකීම', 'Delete', 'நீக்க')],
                      ['canManageWelfare', t(lang, 'Excel / වැඩසටහන්', 'Excel & Submit', 'Excel சமர்ப்பி')],
                      ['canSyncSheets', t(lang, 'Google Sheets', 'Sheets Sync', 'Sheets')],
                      ['canExportData', t(lang, 'PDF/Word/Excel', 'Export Data', 'ஏற்றுமதி')],
                    ] as const
                  ).map(([field, label]) => {
                    const checked = isExec ? true : Boolean(staff[field]);
                    return (
                      <button
                        key={field}
                        type="button"
                        disabled={isBusy || isExec}
                        onClick={() => handleTogglePerm(staff, field)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${
                          checked
                            ? 'bg-emerald-50 dark:bg-emerald-900/50 border-emerald-300 dark:border-emerald-600 text-emerald-950 dark:text-emerald-50 font-semibold'
                            : 'bg-white/60 dark:bg-emerald-950/40 border-emerald-900/10 dark:border-emerald-400/15 text-emerald-900/60 dark:text-emerald-200/60'
                        }`}
                      >
                        <span className="truncate">{label}</span>
                        {checked ? <Check className="w-3.5 h-3.5 shrink-0" /> : <X className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Institutional Governance & Admin Report Permissions + Chapter Assignment */}
                <div className="pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-emerald-900/80 dark:text-emerald-200">
                      {t(
                        lang,
                        'ආයතනික පාලන, පාලන වාර්තා සහ කාර්යාල මෙහෙයුම් ප්‍රවේශය:',
                        'Institutional Governance, Admin Report & Office Ops Access:',
                        'நிறுவன ஆளுகை & நிர்வாக அறிக்கை அணுகல்:'
                      )}
                    </p>
                    {!isExec && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedChaptersUid((prev) => ({
                            ...prev,
                            [staff.uid]: !prev[staff.uid],
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>
                          {t(
                            lang,
                            `පාලන වාර්තා පරිච්ඡේද (${assignedChapters.length}/16)`,
                            `Admin Report Chapters (${assignedChapters.length}/16)`,
                            `அறிக்கை அத்தியாயங்கள் (${assignedChapters.length}/16)`
                          )}
                        </span>
                        {showChapters ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                    {(
                      [
                        [
                          'canEditResourceProfile',
                          t(lang, 'සම්පත් පැතිකඩ Update', 'Edit Resource Profile', 'வள விவரக்குறிப்பு'),
                        ],
                        [
                          'canCompileAdminReport',
                          t(lang, 'මුළු පාලන වාර්තාව සම්පාදනය', 'Chief Report Compiler', 'முழு அறிக்கை தொகுப்பாளர்'),
                        ],
                        [
                          'canEditHrPlan',
                          t(lang, 'මානව සම්පත් සැලැස්ම (HR)', 'Edit Division HR Plan', 'மனிதவளத் திட்டம்'),
                        ],
                        [
                          'canEnterPostMail',
                          t(lang, 'තැපැල් ඇතුළත් කිරීම (Post Entry)', 'Post Mail Entry Officer', 'தபால் பதிவு அதிகாரி'),
                        ],
                        [
                          'canManageOfficeOps',
                          t(lang, 'තැපැල්/ඉන්වෙන්ටරි/නඩත්තු', 'Post/Inventory/Maint.', 'தபால்/சரக்கு/பராமரிப்பு'),
                        ],
                        [
                          'canHandleMaintenancePayments',
                          t(lang, 'නඩත්තු ගෙවීම් (Accounts)', 'Maint. Payment Officer', 'பராமரிப்பு கொடுப்பனவு'),
                        ],
                        [
                          'canApproveMaintenancePayments',
                          t(lang, 'ගණකාධිකාරී ගෙවීම් අනුමැතිය', 'Accountant Approval', 'கணக்காளர் அனுமதி'),
                        ],
                      ] as const
                    ).map(([field, label]) => {
                      const checked = isExec ? true : Boolean(staff[field]);
                      return (
                        <button
                          key={field}
                          type="button"
                          disabled={isBusy || isExec}
                          onClick={() => handleTogglePerm(staff, field)}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${
                            checked
                              ? 'bg-amber-50 dark:bg-amber-900/40 border-amber-300 dark:border-amber-600 text-amber-950 dark:text-amber-50 font-semibold'
                              : 'bg-white/60 dark:bg-emerald-950/40 border-emerald-900/10 dark:border-emerald-400/15 text-emerald-900/60 dark:text-emerald-200/60'
                          }`}
                        >
                          <span className="truncate">{label}</span>
                          {checked ? <Check className="w-3.5 h-3.5 shrink-0" /> : <X className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {!isExec && showChapters && (
                    <div className="rounded-xl bg-amber-50/60 dark:bg-amber-950/35 border border-amber-300/50 dark:border-amber-700/50 p-3 space-y-2">
                      <p className="text-[11px] font-bold text-amber-950 dark:text-amber-100">
                        {t(
                          lang,
                          'මෙම නිලධාරියාට Update කළ හැකි වාර්ෂික පාලන වාර්තා පරිච්ඡේද (01–16) තෝරන්න:',
                          'Assign Annual Administration Report Chapters (01–16) this officer can edit:',
                          'இந்த உத்தியோகத்தர் திருத்தக்கூடிய அறிக்கை அத்தியாயங்கள் (01–16):'
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {ADMIN_REPORT_CHAPTERS_16.map((ch) => {
                          const active = assignedChapters.includes(ch.chapterNo);
                          return (
                            <button
                              key={ch.chapterNo}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleReportChapter(staff, ch.chapterNo)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors text-left ${
                                active
                                  ? 'bg-amber-700 dark:bg-amber-600 text-white border-amber-800'
                                  : 'bg-white dark:bg-emerald-950/75 text-emerald-900/80 dark:text-emerald-200 border-emerald-900/15'
                              }`}
                              title={lang === 'si' ? ch.titleSi : ch.titleEn}
                            >
                              {ch.chapterNo}. {lang === 'si' ? ch.titleSi : ch.titleEn}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'logs' && (
        <div className="space-y-4">
          {/* Division Summary Cards */}
          <div className="glass-surface rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                  <span>
                    {t(
                      lang,
                      'අංශ මට්ටමින් පරිශීලක ක්‍රියාකාරකම් සාරාංශය (Division-Level Activity Log)',
                      'Division-Level User Activity Summary',
                      'பிரிவு வாரியான பயனர் செயல்பாடுகள்'
                    )}
                  </span>
                </h3>
                <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/70">
                  {t(
                    lang,
                    'අදාළ අංශය මත ක්ලික් කිරීමෙන් එම අංශයේ නිලධාරීන් සිදුකළ ක්‍රියාකාරකම් පමණක් පෙරා බැලිය හැක.',
                    'Click any division card or use the filter below to inspect activities performed by officers of that division.',
                    'அந்தப் பிரிவின் செயல்பாடுகளை வடிகட்ட பிரிவு அட்டையைக் கிளிக் செய்யவும்.'
                  )}
                </p>
              </div>
              {logDivisionFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setLogDivisionFilter('all')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                >
                  <X className="w-3 h-3" />
                  <span>{t(lang, 'සියලු අංශ පෙන්වන්න', 'Show All Divisions', 'அனைத்தையும் காட்டு')}</span>
                </button>
              )}
            </div>

            {auditDivisionSummary.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {auditDivisionSummary.map((item) => {
                  const selected = logDivisionFilter === item.division;
                  return (
                    <button
                      key={item.division}
                      type="button"
                      onClick={() =>
                        setLogDivisionFilter(selected ? 'all' : item.division)
                      }
                      className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                        selected
                          ? 'bg-emerald-900 dark:bg-emerald-700 border-emerald-900 text-white shadow-sm'
                          : 'bg-white/80 dark:bg-emerald-950/60 border-emerald-900/12 dark:border-emerald-400/15 hover:border-emerald-600/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[11px] font-bold leading-snug line-clamp-2 ${
                            selected ? 'text-white' : 'text-emerald-950 dark:text-emerald-50'
                          }`}
                        >
                          {item.division}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-mono-tabular font-extrabold shrink-0 ${
                            selected
                              ? 'bg-white/20 text-white'
                              : 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-100'
                          }`}
                        >
                          {item.count}
                        </span>
                      </div>
                      <p
                        className={`text-[10px] mt-1.5 ${
                          selected
                            ? 'text-emerald-100'
                            : 'text-emerald-900/60 dark:text-emerald-200/65'
                        }`}
                      >
                        {t(
                          lang,
                          `නිලධාරීන් ${item.actorCount} දෙනෙකුගේ ක්‍රියාකාරකම්`,
                          `${item.actorCount} active officer(s)`,
                          `${item.actorCount} அதிகாரிகள்`
                        )}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-emerald-900/60 dark:text-emerald-200/65">
                {t(lang, 'ක්‍රියාකාරකම් වාර්තා තවමත් නොමැත.', 'No audit activity logs recorded yet.', 'பதிவுகள் எதுவுமில்லை.')}
              </p>
            )}

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15">
              <div className="flex items-center gap-1.5 min-w-[220px] flex-1 sm:flex-none">
                <Filter className="w-3.5 h-3.5 text-emerald-800/70 dark:text-emerald-300/70 shrink-0" />
                <select
                  aria-label="Filter Audit Logs by Division"
                  value={logDivisionFilter}
                  onChange={(e) => setLogDivisionFilter(e.target.value)}
                  className="w-full sm:w-64 px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs font-semibold text-emerald-950 dark:text-emerald-50"
                >
                  <option value="all">
                    {t(lang, `සියලුම අංශ (${enrichedAuditLogs.length})`, `All Divisions (${enrichedAuditLogs.length})`, 'அனைத்து பிரிவுகள்')}
                  </option>
                  {auditDivisionSummary.map((item) => (
                    <option key={item.division} value={item.division}>
                      {item.division} ({item.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-emerald-800/60 dark:text-emerald-300/60 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearchQuery}
                  onChange={(e) => setLogSearchQuery(e.target.value)}
                  placeholder={t(
                    lang,
                    'නිලධාරියා, ක්‍රියාව, විස්තර හෝ අංශය අනුව සොයන්න...',
                    'Search by officer, action, details, or division...',
                    'தேடு...'
                  )}
                  className="w-full pl-8 pr-8 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs text-emerald-950 dark:text-emerald-50"
                />
                {logSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setLogSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <span className="text-[11px] font-bold text-emerald-900/75 dark:text-emerald-200/75 ml-auto font-mono-tabular">
                {filteredAuditLogs.length} / {enrichedAuditLogs.length}
              </span>
            </div>
          </div>

          {/* Audit Table */}
          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-emerald-900/10 dark:border-emerald-400/15 text-emerald-900/70 dark:text-emerald-200/75 bg-emerald-950/5 dark:bg-emerald-900/30">
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">{t(lang, 'දිනය / වේලාව', 'Date / Time', 'திகதி / நேரம்')}</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">{t(lang, 'අංශය (Division)', 'Division', 'பிரிவு')}</th>
                    <th className="py-3 px-4 font-semibold">{t(lang, 'නිලධාරියා', 'Officer', 'உத்தியோகத்தர்')}</th>
                    <th className="py-3 px-4 font-semibold">{t(lang, 'ක්‍රියාව', 'Action', 'செயல்')}</th>
                    <th className="py-3 px-4 font-semibold">{t(lang, 'විස්තරය', 'Details', 'விவரம்')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-900/8 dark:divide-emerald-400/10">
                  {filteredAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-emerald-900/60 dark:text-emerald-200/60">
                        {t(lang, 'තෝරාගත් අංශය සඳහා ක්‍රියාකාරකම් හමු නොවීය.', 'No activity logs match the selected filter.', 'பதிவுகள் இல்லை.')}
                      </td>
                    </tr>
                  ) : (
                    filteredAuditLogs.map((log) => {
                      const tsSeconds = (log.createdAt as { seconds?: number })?.seconds;
                      const formattedTime = tsSeconds
                        ? new Date(tsSeconds * 1000).toLocaleString('en-CA', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          })
                        : '—';
                      return (
                        <tr key={log.id} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-900/25">
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono-tabular text-[11px] text-emerald-900/75 dark:text-emerald-200/75">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 opacity-60" />
                              {formattedTime}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 text-[10px] font-bold">
                              {log.resolvedDivision}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-emerald-950 dark:text-emerald-50">{log.actorName}</div>
                            <div className="text-[11px] text-emerald-900/60 dark:text-emerald-200/65">{log.actorRole}</div>
                          </td>
                          <td className="py-2.5 px-4 font-mono-tabular font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="py-2.5 px-4 text-emerald-900/80 dark:text-emerald-200/85 max-w-md">{log.details}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'office' && onSaveOfficeConfig && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingOffice(true);
            setToast(null);
            try {
              await onSaveOfficeConfig({
                appTitle: officeAppTitle.trim() || 'MATARA DS e-GOV MANAGER',
                officeNameSi: officeNameSi.trim(),
                officeNameEn: officeNameEn.trim(),
                officeNameTa: officeNameTa.trim(),
                districtName: officeDistrict.trim(),
                provinceName: officeProvince.trim(),
                officeCode: officeCode.trim() || '18/6',
                defaultTempPassword: officeDefaultPw.trim() || COMMON_DEFAULT_TEMP_PASSWORD,
                logoUrl: officeLogoUrl.trim(),
                defaultGnCount: Math.max(1, Math.min(500, Number(officeGnCount) || 66)),
              });
              setToast({
                type: 'ok',
                text: t(
                  lang,
                  'ආයතනික සැකසුම් සාර්ථකව සුරකින ලදී! වෙනත් ප්‍රාදේශීය හෝ දිස්ත්‍රික් ලේකම් කාර්යාලයකට පහසුවෙන් හැඩගැස්විය හැක.',
                  'Office branding & setup saved! Ready to adapt for any DS or District Secretariat.',
                  'நிறுவன அமைப்புகள் சேமிக்கப்பட்டன!'
                ),
              });
            } catch (err) {
              setToast({
                type: 'err',
                text: err instanceof Error ? err.message : 'Failed to save office setup.',
              });
            } finally {
              setSavingOffice(false);
            }
          }}
          className="glass-surface rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-sky-600" />
                <span>
                  {t(
                    lang,
                    'බහු-කාර්යාල / ආයතනික සැකසුම් (Multi-Office Setup)',
                    'Multi-Office White-Label Configuration',
                    'பல அலுவலக நிறுவன அமைப்புகள்'
                  )}
                </span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {t(
                  lang,
                  'මෙම පද්ධතිය වෙනත් ප්‍රාදේශීය හෝ දිස්ත්‍රික් ලේකම් කාර්යාලයකට ස්ථාපනය කරන විට, කාර්යාලයේ නම, කේතය (Office Code), දිස්ත්‍රික්කය, වසම් ගණන, ලාංඡනය සහ පොදු මුරපදය මෙතැනින් වෙනස් කරගත හැක.',
                  'Customize the application title, Secretariat names (SI/EN/TA), district, office code, GN count, emblem URL, and default password when deploying to another DS or District Secretariat.',
                  'மற்ற பிரதேச அல்லது மாவட்ட செயலகத்திற்காக இவ்விவரங்களை மாற்றலாம்.'
                )}
              </p>
            </div>
            {officeLogoUrl && (
              <img
                src={officeLogoUrl}
                alt="Office Emblem"
                className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1"
              />
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'පද්ධතියේ නම (App Title)', 'Application Title', 'செயலி பெயர்')}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={officeAppTitle}
                onChange={(e) => setOfficeAppTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'කාර්යාල කේතය (Office Code)', 'Office / Division Code', 'அலுவலகக் குறியீடு')}
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={officeCode}
                onChange={(e) => setOfficeCode(e.target.value)}
                placeholder="e.g. 18/6"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'ග්‍රාම නිලධාරී වසම් ගණන', 'GN Divisions Count', 'கிராம அலுவலர் பிரிவுகள்')}
              </label>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={officeGnCount}
                onChange={(e) => setOfficeGnCount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular"
              />
            </div>
            <div className="md:col-span-2 lg:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'කාර්යාලයේ නම (සිංහල)', 'Office Name (Sinhala)', 'அலுவலகப் பெயர் (சிங்களம்)')}
              </label>
              <input
                type="text"
                maxLength={200}
                value={officeNameSi}
                onChange={(e) => setOfficeNameSi(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'කාර්යාලයේ නම (English)', 'Office Name (English)', 'அலுவலகப் பெயர் (ஆங்கிலம்)')}
              </label>
              <input
                type="text"
                maxLength={200}
                value={officeNameEn}
                onChange={(e) => setOfficeNameEn(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'කාර්යාලයේ නම (தமிழ்)', 'Office Name (Tamil)', 'அலுவலகப் பெயர் (தமிழ்)')}
              </label>
              <input
                type="text"
                maxLength={200}
                value={officeNameTa}
                onChange={(e) => setOfficeNameTa(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'දිස්ත්‍රික්කය (District)', 'District', 'மாவட்டம்')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={officeDistrict}
                onChange={(e) => setOfficeDistrict(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'පළාත (Province)', 'Province', 'மாகாணம்')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={officeProvince}
                onChange={(e) => setOfficeProvince(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'පොදු මුල් මුරපදය (Default Password)', 'Default Temp Password', 'இயல்புநிலை கடவுச்சொல்')}
              </label>
              <input
                type="text"
                minLength={6}
                maxLength={64}
                required
                value={officeDefaultPw}
                onChange={(e) => setOfficeDefaultPw(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-tabular"
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t(lang, 'ලාංඡන URL (Logo / Emblem URL)', 'Emblem / Logo URL', 'இலச்சினை URL')}
              </label>
              <input
                type="text"
                maxLength={50000}
                value={officeLogoUrl}
                onChange={(e) => setOfficeLogoUrl(e.target.value)}
                placeholder="/assets/aistudio/sri-lanka-government-logo-png_seeklogo-213849_e63665be.png or https://..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingOffice}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{savingOffice ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'සැකසුම් සුරකින්න', 'Save Office Setup', 'அமைப்பைச் சேமி')}</span>
            </button>
          </div>
        </form>
      )}

      {subTab === 'office' && onRefreshOffices && onExportFullJsonBackup && onExportFullExcelBackup && (
        <OfficeOnboardingPanel
          officeDirectory={officeDirectory}
          lang={lang}
          onRefreshOffices={onRefreshOffices}
          onExportFullJsonBackup={onExportFullJsonBackup}
          onExportFullExcelBackup={onExportFullExcelBackup}
        />
      )}

      {subTab === 'super' && isSuperAdmin && (
        <div className="space-y-4">
          <div className="glass-surface rounded-2xl p-5 space-y-2 border border-amber-300/60 dark:border-amber-700/60">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-sm">
              <ShieldAlert className="w-4 h-4" />
              <span>
                {t(
                  lang,
                  'Hidden Super Admin Vault (රහස්‍ය Super Admin ගිණුම් කළමනාකරණය)',
                  'Hidden Super Admin Vault',
                  'மறைக்கப்பட்ட சூப்பர் நிர்வாகி பெட்டகம்'
                )}
              </span>
            </div>
            <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed">
              {t(
                lang,
                `මෙම කොටස මගින් පද්ධතියේ සාමාන්‍ය නිලධාරී ලැයිස්තුවට නොපෙනෙන අමතර Super Admin ගිණුම් සාදාගත හැක (${BOOTSTRAP_SUPER_ADMIN_EMAIL} සහ ඔබ එක් කරන ගිණුම්). Google ගිණුමකින් හෝ පහත පරිදි Username (උදා: Super_Admin) සහ Password එකකින් පිවිසෙන ගිණුමක් ලෙස එක් කළ හැක.`,
                `Bootstrap Super Admin (${BOOTSTRAP_SUPER_ADMIN_EMAIL}) and additional Super Admins remain hidden from standard staff. You can create a Username + Password Super Admin (e.g. Super_Admin) or link an existing Google Firebase UID below.`,
                `கூடுதல் சூப்பர் நிர்வாகிகளை சாதாரண ஊழியர்களுக்குத் தெரியாமல் இங்கே சேர்க்கலாம்.`
              )}
            </p>
          </div>

          {saVaultMsg && (
            <div
              className={`rounded-2xl px-4 py-3 text-xs border leading-relaxed ${
                saVaultMsg.type === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-950 dark:text-emerald-100'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-950 dark:text-rose-100'
              }`}
            >
              {saVaultMsg.text}
            </div>
          )}

          {onCreatePasswordSuperAdmin && (
            <form
              onSubmit={handleCreatePasswordSuperAdminSubmit}
              className="glass-surface rounded-2xl p-5 space-y-3 border border-emerald-500/25"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-950 dark:text-emerald-100">
                <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                <span>
                  {t(
                    lang,
                    'Username සහ Password මගින් Super Admin ගිණුමක් සාදන්න (NIC / පරිශීලක පිවිසුම සඳහා)',
                    'Create Username & Password Super Admin (Sign in via NIC / Username tab)',
                    'பயனர் பெயர் மற்றும் கடவுச்சொல் மூலம் சூப்பர் நிர்வாகி உருவாக்கவும்'
                  )}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'පරිශීලක නාමය (Username)', 'Username', 'பயனர் பெயர்')}
                  </label>
                  <input
                    type="text"
                    required
                    value={saUsername}
                    onChange={(e) => setSaUsername(e.target.value)}
                    placeholder="Super_Admin"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'මුරපදය (Password)', 'Password (min 6 chars)', 'கடவுச்சொல்')}
                  </label>
                  <div className="relative">
                    <input
                      type={saShowPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={saPassword}
                      onChange={(e) => setSaPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full pl-3 pr-9 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setSaShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-300"
                      aria-label="Toggle password visibility"
                    >
                      {saShowPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'පෙන්වන නම (Display Name)', 'Display Name', 'பெயர்')}
                  </label>
                  <input
                    type="text"
                    value={saPasswordName}
                    onChange={(e) => setSaPasswordName(e.target.value)}
                    placeholder="Super Admin"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingPasswordSa}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {creatingPasswordSa
                      ? t(lang, 'සාදමින්...', 'Creating...', 'உருவாக்குகிறது...')
                      : t(lang, 'Super Admin සාදන්න', 'Create Super Admin', 'உருவாக்குக')}
                  </span>
                </button>
              </div>
            </form>
          )}

          <form onSubmit={handleAddSuperAdminSubmit} className="glass-surface rounded-2xl p-5 space-y-3">
            <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
              {t(
                lang,
                'හෝ Google ගිණුමක් Super Admin ලෙස සම්බන්ධ කරන්න (Firebase UID + Google Email)',
                'Or link an existing Google account (Firebase UID + Google Email)',
                'அல்லது Google கணக்கை இணைக்கவும்'
              )}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">Firebase UID</label>
                <input
                  type="text"
                  required
                  value={saUid}
                  onChange={(e) => setSaUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">Google Email</label>
                <input
                  type="email"
                  required
                  value={saEmail}
                  onChange={(e) => setSaEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">Display Name</label>
                <input
                  type="text"
                  value={saName}
                  onChange={(e) => setSaName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={addingSa}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Super Admin</span>
              </button>
            </div>
          </form>

          <div className="glass-surface rounded-2xl divide-y divide-emerald-900/10 dark:divide-emerald-400/15">
            {superAdmins.map((sa) => (
              <div key={sa.uid} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                  <div>
                    <p className="font-bold text-emerald-950 dark:text-emerald-50">{sa.displayName}</p>
                    <p className="text-emerald-900/70 dark:text-emerald-200/75">
                      {sa.email} · {sa.uid}
                    </p>
                  </div>
                </div>
                {sa.uid !== currentUserUid && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        title: 'Remove Super Admin?',
                        message: `${sa.displayName} (${sa.email})`,
                        onConfirm: () => onRemoveSuperAdmin(sa),
                      })
                    }
                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dedicated All Staff / Executive Oversight Tab */}
      {subTab === 'executives' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-indigo-950 dark:text-indigo-100 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />
                <span>
                  {t(
                    lang,
                    'සියලුම අංශ / විධායක නිලධාරීන් (All Staff Executives)',
                    'All Staff — Executive Oversight (DS / Asst. DS / AO)',
                    'அனைத்துப் பிரிவுகள் — நிறைவேற்று அதிகாரிகள்'
                  )}
                </span>
              </h3>
              <p className="text-xs text-indigo-900/75 dark:text-indigo-200/80 mt-1">
                {t(
                  lang,
                  'ප්‍රාදේශීය ලේකම්, සහකාර ප්‍රාදේශීය ලේකම් සහ පරිපාලන නිලධාරී මෙතැනින් එක් කරන්න. ඔවුන්ට සියලුම අංශ 09 සහ වාර්තා දැකගත හැක.',
                  'Add Divisional Secretary, Assistant DS, and Administrative Officer here for office-wide oversight across all 9 branches.',
                  'பிரதேச செயலாளர், உதவி பிரதேச செயலாளர், நிருவாக உத்தியோகத்தர்.'
                )}
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if ((!execNic.trim() && !execEmail.trim()) || !execName.trim() || !execPassword) return;
                setCreatingExec(true);
                setToast(null);
                try {
                  await onProvisionOfficer({
                    nic: execNic.trim(),
                    email: execEmail.trim(),
                    tempPassword: execPassword,
                    displayName: execName.trim(),
                    designation: STAFF_ROLE_LABELS[execRole].si,
                    staffDivision: 'විධායක / සියලුම අංශ (All Branches)',
                    role: execRole,
                    assignedBranches: ALL_BRANCH_IDS,
                    assignedSections: ALL_SECTION_IDS,
                    assignedSubSections: ALL_SUBSECTION_IDS,
                    canEditResourceProfile: true,
                    canCompileAdminReport: true,
                    canEditHrPlan: true,
                    canManageOfficeOps: true,
                    canEnterPostMail: true,
                  });
                  setExecNic('');
                  setExecEmail('');
                  setExecName('');
                  setExecPassword(COMMON_DEFAULT_TEMP_PASSWORD);
                  setToast({
                    type: 'ok',
                    text: t(lang, 'විධායක නිලධාරී ගිණුම සාදන ලදී.', 'Executive account created.', 'கணக்கு உருவாக்கப்பட்டது.'),
                  });
                } catch (err) {
                  setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create executive.' });
                } finally {
                  setCreatingExec(false);
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-indigo-950 dark:text-indigo-200">
                  {t(lang, 'තනතුර (Role)', 'Role', 'பதவி')}
                </label>
                <select
                  value={execRole}
                  onChange={(e) =>
                    setExecRole(
                      e.target.value as 'divisional_secretary' | 'assistant_ds' | 'administrative_officer'
                    )
                  }
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                >
                  <option value="divisional_secretary">{STAFF_ROLE_LABELS.divisional_secretary[lang]}</option>
                  <option value="assistant_ds">{STAFF_ROLE_LABELS.assistant_ds[lang]}</option>
                  <option value="administrative_officer">{STAFF_ROLE_LABELS.administrative_officer[lang]}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-indigo-950 dark:text-indigo-200">
                  {t(lang, 'සම්පූර්ණ නම *', 'Full Name *', 'முழுப் பெயர் *')}
                </label>
                <input
                  type="text"
                  required
                  value={execName}
                  onChange={(e) => setExecName(e.target.value)}
                  placeholder="ඒ. එම්. එස්. අත්තනායක"
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-indigo-950 dark:text-indigo-200">
                  {t(lang, 'NIC අංකය *', 'NIC Number *', 'NIC எண் *')}
                </label>
                <input
                  type="text"
                  required
                  value={execNic}
                  onChange={(e) => setExecNic(e.target.value)}
                  placeholder="197709720510"
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-indigo-950 dark:text-indigo-200">
                  {t(lang, 'පොදු මුරපදය (Temp Password)', 'Common Password', 'கடவுச்சொல்')}
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={execPassword}
                  onChange={(e) => setExecPassword(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono-tabular"
                />
              </div>
              <button
                type="submit"
                disabled={creatingExec}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold hover:bg-indigo-800 cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                <span>{t(lang, 'All Staff එක් කරන්න', 'Add Executive', 'சேர்')}</span>
              </button>
            </form>
          </div>

          <div className="glass-surface rounded-2xl p-5 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              {t(lang, 'දැනට පත් කර ඇති විධායක නිලධාරීන් (All Staff)', 'Current Executive Officers', 'தற்போதைய நிறைவேற்று அதிகாரிகள்')}
            </h4>
            {(() => {
              const execs = visibleStaffMembers.filter((m) =>
                ['divisional_secretary', 'assistant_ds', 'administrative_officer'].includes(m.role)
              );
              if (execs.length === 0) {
                return (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {t(lang, 'තවම විධායක නිලධාරීන් එක් කර නොමැත.', 'No executive officers added yet.', 'இன்னும் அதிகாரிகள் இல்லை.')}
                  </p>
                );
              }
              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {execs.map((m) => (
                    <div
                      key={m.uid}
                      className="rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-900 dark:text-indigo-100 text-[10px] font-bold">
                          {STAFF_ROLE_LABELS[m.role]?.[lang]}
                        </span>
                        <button
                          type="button"
                          onClick={() => setModalEditOfficer(m)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700 text-[10px] font-bold hover:bg-indigo-100 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{t(lang, 'සංස්කරණය', 'Edit', 'திருத்து')}</span>
                        </button>
                      </div>
                      <p className="text-sm font-bold text-slate-950 dark:text-white">{m.displayName}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {m.designation} {m.nic ? `· NIC: ${m.nic}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Dedicated Section Heads Nomination Tab */}
      {subTab === 'heads' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/35 p-4">
            <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-600" />
              <span>
                {t(
                  lang,
                  'අංශ ප්‍රධානීන් සහ මාණ්ඩලික නිලධාරීන් නම් කිරීම (Branch-wise)',
                  'Nominate Section Heads & Branch Staff Officers',
                  'பிரிவுத் தலைவர்கள் & பதவி நிலை அதிகாரிகள் நியமனம்'
                )}
              </span>
            </h3>
            <p className="text-xs text-amber-900/80 dark:text-amber-200/80 mt-1">
              {t(
                lang,
                'එක් එක් අංශයේ අංශ ප්‍රධානීන් හා මාණ්ඩලික නිලධාරීන් වෙන වෙනම මෙතැනින් නම් කරන්න. (එක් නිලධාරියෙකුට එක් අංශයක් පමණි.)',
                'Assign Section Heads and Staff Grade Officers per branch. Assigning moves the officer exclusively to that branch.',
                'ஒவ்வொரு பிரிவுக்கும் தலைவர்களை நியமிக்கவும்.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {DS_BRANCH_AND_SOCIAL_OPTIONS.map((br) => {
              const isSocial = br.key === 'SOCIAL';
              const brOfficers = visibleStaffMembers.filter((st) => {
                if (isExecutiveRole(st.role)) return false;
                if (isSocial) {
                  return (
                    (!st.assignedBranches || st.assignedBranches.length === 0) &&
                    ((st.assignedSections && st.assignedSections.length > 0) ||
                      (st.staffDivision || '').toLowerCase().includes('social') ||
                      (st.staffDivision || '').includes('සමාජ'))
                  );
                }
                return Array.isArray(st.assignedBranches) && st.assignedBranches.includes(br.key as BranchId);
              });
              const heads = brOfficers.filter((o) => o.role === 'section_head');
              const staffGrade = brOfficers.filter((o) => o.role === 'branch_staff_officer');
              const q = (headSearchByBranch[br.key] || '').trim().toLowerCase();
              const candidates = visibleStaffMembers
                .filter((o) => !isExecutiveRole(o.role))
                .filter(
                  (o) =>
                    !q ||
                    o.displayName.toLowerCase().includes(q) ||
                    (o.nic || '').toLowerCase().includes(q) ||
                    (o.designation || '').toLowerCase().includes(q)
                )
                .slice(0, 6);

              return (
                <div
                  key={br.key}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                    <h4 className="text-xs font-extrabold text-slate-950 dark:text-white">
                      {lang === 'si' ? br.labelSi : br.labelEn}
                    </h4>
                    <span className="text-[10px] font-bold text-slate-500">
                      {brOfficers.length} {t(lang, 'නිලධාරීන්', 'officers', 'அதிகாரிகள்')}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {heads.length === 0 ? (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        {t(lang, 'අංශ ප්‍රධානියෙකු නම් කර නොමැත.', 'No Section Head nominated.', 'தலைவர் இல்லை.')}
                      </p>
                    ) : (
                      heads.map((h) => (
                        <div
                          key={h.uid}
                          className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-amber-950 dark:text-amber-100">👑 {h.displayName}</span>
                            <span className="text-amber-800/80 dark:text-amber-200/80 ml-1.5">{h.designation}</span>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === h.uid}
                            onClick={async () => {
                              setBusyId(h.uid);
                              try {
                                await onUpdateStaff(h.uid, { role: 'subject_officer' });
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="text-[10px] font-bold text-rose-700 dark:text-rose-300 hover:underline shrink-0 cursor-pointer"
                          >
                            {t(lang, 'ඉවත් කරන්න', 'Remove', 'நீக்கு')}
                          </button>
                        </div>
                      ))
                    )}

                    {staffGrade.map((sg) => (
                      <div
                        key={sg.uid}
                        className="flex items-center justify-between gap-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-700 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-indigo-950 dark:text-indigo-100">{sg.displayName}</span>
                          <span className="text-indigo-700 dark:text-indigo-300 ml-1.5">
                            ({t(lang, 'මාණ්ඩලික', 'Staff Grade', 'பதவி நிலை')})
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === sg.uid}
                          onClick={async () => {
                            setBusyId(sg.uid);
                            try {
                              await onUpdateStaff(sg.uid, { role: 'subject_officer' });
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="text-[10px] font-bold text-rose-700 dark:text-rose-300 hover:underline shrink-0 cursor-pointer"
                        >
                          {t(lang, 'ඉවත් කරන්න', 'Remove', 'நீக்கு')}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <input
                      type="text"
                      value={headSearchByBranch[br.key] || ''}
                      onChange={(e) =>
                        setHeadSearchByBranch((prev) => ({ ...prev, [br.key]: e.target.value }))
                      }
                      placeholder={t(lang, 'නිලධාරියාගේ නම හෝ NIC සොයා පත් කරන්න...', 'Search officer name or NIC to nominate...', 'தேடுக...')}
                      className="glass-input w-full px-2.5 py-1.5 rounded-lg text-[11px]"
                    />
                    {q && (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {candidates.map((cand) => (
                          <div
                            key={cand.uid}
                            className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/70 rounded-lg px-2 py-1"
                          >
                            <span className="truncate font-semibold text-slate-900 dark:text-white">
                              {cand.displayName} ({cand.nic || cand.designation})
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === cand.uid}
                                onClick={async () => {
                                  setBusyId(cand.uid);
                                  try {
                                    await onUpdateStaff(cand.uid, {
                                      role: 'section_head',
                                      canEditHrPlan: true,
                                      staffDivision: br.divisionName,
                                      assignedBranches: isSocial ? [] : [br.key as BranchId],
                                      assignedSections: isSocial
                                        ? cand.assignedSections?.length
                                          ? cand.assignedSections
                                          : ['14']
                                        : [],
                                      assignedSubSections: isSocial ? cand.assignedSubSections || [] : [],
                                    });
                                    setHeadSearchByBranch((prev) => ({ ...prev, [br.key]: '' }));
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="px-2 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px] cursor-pointer"
                              >
                                {t(lang, 'ප්‍රධානී', 'Head', 'தலைவர்')}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === cand.uid}
                                onClick={async () => {
                                  setBusyId(cand.uid);
                                  try {
                                    await onUpdateStaff(cand.uid, {
                                      role: 'branch_staff_officer',
                                      canEditHrPlan: true,
                                      staffDivision: br.divisionName,
                                      assignedBranches: isSocial ? [] : [br.key as BranchId],
                                      assignedSections: isSocial
                                        ? cand.assignedSections?.length
                                          ? cand.assignedSections
                                          : ['14']
                                        : [],
                                      assignedSubSections: isSocial ? cand.assignedSubSections || [] : [],
                                    });
                                    setHeadSearchByBranch((prev) => ({ ...prev, [br.key]: '' }));
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="px-2 py-0.5 rounded bg-indigo-700 text-white font-bold text-[10px] cursor-pointer"
                              >
                                {t(lang, 'මාණ්ඩලික', 'Staff', 'பதவி நிலை')}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modalEditOfficer && (
        <OfficerAccessEditModal
          officer={modalEditOfficer}
          currentUserUid={currentUserUid}
          schemas={schemas}
          lang={lang}
          onClose={() => setModalEditOfficer(null)}
          onSendPasswordReset={onSendPasswordReset}
          onSwitchToNicLogin={
            onSwitchToNicLogin
              ? async (officerSnapshot, tempPassword, targetNic) => {
                  await onSwitchToNicLogin(officerSnapshot, tempPassword, targetNic);
                  setModalEditOfficer(null);
                  setToast({
                    type: 'ok',
                    text: t(
                      lang,
                      `${officerSnapshot.displayName} සඳහා NIC (${targetNic}) + මුරපද පිවිසුම සක්‍රීය කරන ලදී.`,
                      `Enabled NIC (${targetNic}) + Password login for ${officerSnapshot.displayName}.`,
                      `${officerSnapshot.displayName} க்கு NIC உள்நுழைவு இயக்கப்பட்டது.`
                    ),
                  });
                }
              : undefined
          }
          onSave={async (uid, updates) => {
            await onUpdateStaff(uid, updates);
            setModalEditOfficer(null);
            setToast({
              type: 'ok',
              text: t(lang, 'නිලධාරී පැතිකඩ සහ ප්‍රවේශ සාර්ථකව යාවත්කාලීන කරන ලදී.', 'Officer profile & access updated.', 'உத்தியோகத்தர் விவரம் புதுப்பிக்கப்பட்டது.'),
            });
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        lang={lang}
        title={confirmState?.title || ''}
        description={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || t(lang, 'ඉවත් කරන්න', 'Remove', 'நீக்கு')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
        variant={confirmState?.variant === 'warning' ? 'primary' : 'danger'}
        loading={deleting}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setDeleting(true);
          try {
            await confirmState.onConfirm();
            setConfirmState(null);
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
};
