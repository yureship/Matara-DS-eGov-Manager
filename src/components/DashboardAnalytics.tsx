import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Download,
  FolderKanban,
  Inbox,
  Layers,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  Beneficiary,
  BranchId,
  GovernanceModuleId,
  GovernancePlanRecord,
  OfficerProgress,
  ProgressStatus,
  ReportingPeriodScope,
  SectionId,
  SectionSchema,
  StaffMember,
  SubjectRecord,
  SubSectionId,
  VoluntaryOrg,
  WelfareActivity,
  WorkspaceSectionId,
} from '../types';
import { DashboardLeaveAlertItem, OfficerProgressInput } from '../services/firestoreService';
import {
  DS_BRANCHES_8,
  getCombinedSubSections,
  getSectionById,
  getSectionLabel,
  isBranchId,
  isCommunityEmpowermentOfficer,
  KPI_CARD_PALETTES,
  MONTH_OPTIONS,
  SERVICE_SECTIONS_16,
  STAFF_ROLE_LABELS,
  SUBSECTION_CARD_PALETTE,
} from '../utils/sriLankaUtils';
import {
  computeProgressPeriodMetrics,
  deriveQuarterFromTextOrMonth,
  REPORTING_PERIOD_OPTIONS,
} from '../utils/autoFillAndAiHelpers';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { DashboardActionAlertsPanel } from './DashboardActionAlertsPanel';
import { DivisionMetricItem, DivisionProgressPieChart } from './DivisionProgressPieChart';
import { OfficerAccessEditModal } from './OfficerAccessEditModal';
import { StaffUpdatePayload } from './BranchAccessManager';

export type DashboardGovernanceView =
  | 'resource_profile'
  | 'admin_report'
  | 'hr_plan'
  | 'action_plan'
  | 'strategic_plan'
  | 'activity_plan'
  | 'procurement_plan'
  | 'post_mail'
  | 'inventory'
  | 'maintenance';

interface DashboardAnalyticsProps {
  currentUserUid: string;
  currentOfficerName: string;
  currentOfficerDesignation: string;
  currentOfficerPhoto: string;
  currentOfficerRole: string;
  currentOfficerDivision?: string;
  subjectRecords: SubjectRecord[];
  officerProgress: OfficerProgress[];
  beneficiaries: Beneficiary[];
  welfareActivities: WelfareActivity[];
  voluntaryOrgs: VoluntaryOrg[];
  staffMembers: StaffMember[];
  governancePlans?: GovernancePlanRecord[];
  leaveAlerts?: DashboardLeaveAlertItem[];
  schemas: Record<string, SectionSchema>;
  assignedBranches: BranchId[];
  assignedSections: SectionId[];
  assignedSubSections: SubSectionId[];
  customOfficerSubjects?: string[];
  isExecutiveOversight: boolean;
  isNormalOfficer?: boolean;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  lang: AppLanguage;
  governanceCounts?: Partial<Record<GovernanceModuleId, number>>;
  adminReportCompletedCount?: number;
  onOpenGovernanceView?: (view: DashboardGovernanceView) => void;
  onOpenLeave?: () => void;
  onOpenSection: (sectionId: WorkspaceSectionId, subSectionId?: SubSectionId) => void;
  onCreateProgress: (input: OfficerProgressInput) => Promise<void>;
  onUpdateProgressStatus: (id: string, status: ProgressStatus, completedCount: number, targetCount: number) => Promise<void>;
  onDeleteProgress: (item: OfficerProgress) => Promise<void>;
  onUpdateStaff?: (
    uid: string,
    updates: StaffUpdatePayload & { adminReportChapters?: string[] }
  ) => Promise<void>;
}

const PROGRESS_STATUS_LABELS: Record<ProgressStatus, { si: string; en: string; ta: string; cls: string }> = {
  not_started: { si: 'ආරම්භ කර නැත', en: 'Not Started', ta: 'தொடங்கவில்லை', cls: 'text-slate-600 dark:text-slate-300' },
  in_progress: { si: 'ක්‍රියාත්මක වෙමින්', en: 'In Progress', ta: 'செயற்பாட்டில்', cls: 'text-sky-700 dark:text-sky-300 font-semibold' },
  completed: { si: 'සම්පූර්ණයි', en: 'Completed', ta: 'நிறைவு', cls: 'text-emerald-700 dark:text-emerald-300 font-bold' },
  delayed: { si: 'ප්‍රමාද වී ඇත', en: 'Delayed', ta: 'தாமதம்', cls: 'text-rose-700 dark:text-rose-300 font-semibold' },
};

export const DashboardAnalytics: React.FC<DashboardAnalyticsProps> = ({
  currentUserUid,
  currentOfficerName,
  currentOfficerDesignation,
  currentOfficerPhoto,
  currentOfficerRole,
  currentOfficerDivision = '',
  subjectRecords,
  officerProgress,
  beneficiaries,
  welfareActivities,
  voluntaryOrgs,
  staffMembers,
  governancePlans = [],
  leaveAlerts = [],
  schemas,
  assignedBranches,
  assignedSections,
  assignedSubSections,
  customOfficerSubjects = [],
  isExecutiveOversight,
  isNormalOfficer = false,
  isSuperAdmin = false,
  isSystemAdmin = false,
  lang,
  governanceCounts = {},
  adminReportCompletedCount = 0,
  onOpenGovernanceView,
  onOpenLeave,
  onOpenSection,
  onCreateProgress,
  onUpdateProgressStatus,
  onDeleteProgress,
  onUpdateStaff,
}) => {
  const visibleBranches = useMemo(() => {
    if (isExecutiveOversight) return DS_BRANCHES_8;
    return DS_BRANCHES_8.filter((b) => assignedBranches.includes(b.id as BranchId));
  }, [isExecutiveOversight, assignedBranches]);

  const visibleSections = useMemo(() => {
    if (isExecutiveOversight) return SERVICE_SECTIONS_16;
    return SERVICE_SECTIONS_16.filter((s) => assignedSections.includes(s.id as SectionId));
  }, [isExecutiveOversight, assignedSections]);

  const visibleWorkspaces = useMemo(
    () => [...visibleBranches, ...visibleSections],
    [visibleBranches, visibleSections]
  );

  const [officerRoleFilter, setOfficerRoleFilter] = useState<'all' | 'subject' | 'records' | 'empowerment'>('all');
  const [sectionFilter, setSectionFilter] = useState<WorkspaceSectionId | 'all'>('all');
  const [progressPeriodFilter, setProgressPeriodFilter] = useState<'ALL' | ReportingPeriodScope>('ALL');
  const [selectedOfficerUid, setSelectedOfficerUid] = useState<string | null>(null);
  const [drilldownBranchId, setDrilldownBranchId] = useState<BranchId | null>(null);
  const [drilldownSearch, setDrilldownSearch] = useState('');
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [officerSearchQuery, setOfficerSearchQuery] = useState('');
  const [editingOfficer, setEditingOfficer] = useState<StaffMember | null>(null);

  const canManageStaff = Boolean(
    isSuperAdmin || isSystemAdmin || currentOfficerRole === 'super_admin'
  );

  // Progress entry form state
  const defaultSec: WorkspaceSectionId = visibleWorkspaces[0]?.id || 'B01';
  const [pSectionId, setPSectionId] = useState<WorkspaceSectionId>(defaultSec);
  const [pSubSectionId, setPSubSectionId] = useState<SubSectionId>('main');
  const [pYear, setPYear] = useState<string>(String(new Date().getFullYear()));
  const [pMonth, setPMonth] = useState<string>(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [pPeriodType, setPPeriodType] = useState<'annual' | 'quarterly' | 'monthly'>('quarterly');
  const [pPeriodQuarter, setPPeriodQuarter] = useState<ReportingPeriodScope>(() =>
    deriveQuarterFromTextOrMonth(String(new Date().getMonth() + 1).padStart(2, '0'))
  );
  const [pTaskTitle, setPTaskTitle] = useState('');
  const [pTarget, setPTarget] = useState<number>(10);
  const [pCompleted, setPCompleted] = useState<number>(0);
  const [pStatus, setPStatus] = useState<ProgressStatus>('in_progress');
  const [pRemarks, setPRemarks] = useState('');
  const [savingProg, setSavingProg] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<OfficerProgress | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Current officer's own progress stats
  const myProgressLogs = useMemo(
    () => officerProgress.filter((p) => p.officerUid === currentUserUid),
    [officerProgress, currentUserUid]
  );

  const myRecordsCount = useMemo(
    () => subjectRecords.filter((r) => r.submittedByUid === currentUserUid).length,
    [subjectRecords, currentUserUid]
  );

  const myAvgProgress = useMemo(() => {
    if (myProgressLogs.length === 0) return 0;
    const sum = myProgressLogs.reduce((acc, p) => acc + (p.progressPercent || 0), 0);
    return Math.round(sum / myProgressLogs.length);
  }, [myProgressLogs]);

  // Division Analytics Breakdown (9 Divisions: B01-B08 Core Branches + 09 Social Services)
  const divisionAnalytics: DivisionMetricItem[] = useMemo(() => {
    const divisionDefs: Array<{
      id: WorkspaceSectionId;
      code: string;
      label: string;
      labelEn: string;
      short: string;
      color: string;
      matchRecord: (r: SubjectRecord) => boolean;
      matchOfficer: (m: StaffMember) => boolean;
    }> = [
      {
        id: 'B01',
        code: 'B01',
        label: '01. ආයතන අංශය',
        labelEn: 'Administration Branch',
        short: 'ආයතන',
        color: '#3b82f6',
        matchRecord: (r) => r.sectionId === 'B01',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B01') || (m.staffDivision || '').includes('ආයතන'),
      },
      {
        id: 'B02',
        code: 'B02',
        label: '02. ගිණුම් අංශය',
        labelEn: 'Accounts Branch',
        short: 'ගිණුම්',
        color: '#10b981',
        matchRecord: (r) => r.sectionId === 'B02',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B02') || (m.staffDivision || '').includes('ගිණුම්'),
      },
      {
        id: 'B03',
        code: 'B03',
        label: '03. සැලසුම් අංශය',
        labelEn: 'Planning Branch',
        short: 'සැලසුම්',
        color: '#8b5cf6',
        matchRecord: (r) => r.sectionId === 'B03',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B03') || (m.staffDivision || '').includes('සැලසුම්'),
      },
      {
        id: 'B04',
        code: 'B04',
        label: '04. සමෘද්ධි අංශය',
        labelEn: 'Samurdhi Branch',
        short: 'සමෘද්ධි',
        color: '#f59e0b',
        matchRecord: (r) => r.sectionId === 'B04',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B04') || (m.staffDivision || '').includes('සමෘද්ධි'),
      },
      {
        id: 'B05',
        code: 'B05',
        label: '05. සංඛ්‍යාලේඛන අංශය',
        labelEn: 'Statistics Branch',
        short: 'සංඛ්‍යාලේඛන',
        color: '#06b6d4',
        matchRecord: (r) => r.sectionId === 'B05',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B05') || (m.staffDivision || '').includes('සංඛ්‍යා'),
      },
      {
        id: 'B06',
        code: 'B06',
        label: '06. ඉඩම් අංශය',
        labelEn: 'Land Branch',
        short: 'ඉඩම්',
        color: '#84cc16',
        matchRecord: (r) => r.sectionId === 'B06',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B06') || (m.staffDivision || '').includes('ඉඩම්'),
      },
      {
        id: 'B07',
        code: 'B07',
        label: '07. සංවර්ධන අංශය',
        labelEn: 'Development Branch',
        short: 'සංවර්ධන',
        color: '#ec4899',
        matchRecord: (r) => r.sectionId === 'B07',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B07') || (m.staffDivision || '').includes('සංවර්ධන'),
      },
      {
        id: 'B08',
        code: 'B08',
        label: '08. පරිපාලන අංශය',
        labelEn: 'General Admin & Subjects',
        short: 'පරිපාලන',
        color: '#6366f1',
        matchRecord: (r) => r.sectionId === 'B08',
        matchOfficer: (m) => (m.assignedBranches || []).includes('B08') || (m.staffDivision || '').includes('පරිපාලන'),
      },
      {
        id: '09',
        code: '09',
        label: '09. සමාජ සේවා අංශය',
        labelEn: 'Social Services Division',
        short: 'සමාජ සේවා',
        color: '#14b8a6',
        matchRecord: (r) => r.sectionId === '09' || SERVICE_SECTIONS_16.some((s) => s.id === r.sectionId),
        matchOfficer: (m) =>
          (m.assignedSections && m.assignedSections.length > 0) ||
          (m.staffDivision || '').includes('සමාජ') ||
          m.role === 'subject_officer',
      },
      {
        id: 'B09',
        code: 'B09',
        label: '10. විශ්‍රාම වැටුප් අංශය',
        labelEn: 'Pensions Branch (Staff Officer: Accountant)',
        short: 'විශ්‍රාම වැටුප්',
        color: '#f97316',
        matchRecord: (r) => r.sectionId === 'B09',
        matchOfficer: (m) =>
          (m.assignedBranches || []).includes('B09') ||
          (m.staffDivision || '').includes('විශ්‍රාම') ||
          (m.staffDivision || '').toLowerCase().includes('pension'),
      },
    ];

    const activeStaff = staffMembers.filter((m) => m.status === 'active');

    return divisionDefs.map((d) => {
      const recs = subjectRecords.filter(d.matchRecord);
      const officers = activeStaff.filter(d.matchOfficer);
      const officerUids = new Set(officers.map((o) => o.uid));
      const divLogs = officerProgress.filter(
        (p) =>
          officerUids.has(p.officerUid) ||
          (p.sectionId && d.matchRecord({ sectionId: p.sectionId } as SubjectRecord))
      );

      let progressPct = 0;
      if (divLogs.length > 0) {
        progressPct = Math.round(
          divLogs.reduce((acc, p) => acc + (p.progressPercent || 0), 0) / divLogs.length
        );
      } else if (recs.length > 0) {
        progressPct = Math.min(100, recs.length * 5);
      }

      return {
        id: d.id,
        code: d.code,
        label: d.label,
        labelEn: d.labelEn,
        short: d.short,
        recordsCount: recs.length,
        officersCount: officers.length,
        progress: progressPct,
        color: d.color,
      };
    });
  }, [subjectRecords, staffMembers, officerProgress]);

  // Overall Progress Status Distribution
  const progressStatusCounts = useMemo(() => {
    const counts = { completed: 0, in_progress: 0, delayed: 0, not_started: 0 };
    officerProgress.forEach((p) => {
      if (p.status === 'completed') counts.completed += 1;
      else if (p.status === 'in_progress') counts.in_progress += 1;
      else if (p.status === 'delayed') counts.delayed += 1;
      else counts.not_started += 1;
    });
    return counts;
  }, [officerProgress]);

  // Comparative Performance Matrix across Officers (Subject Officers vs Records Officers)
  const visibleOfficers = useMemo(() => {
    const active = staffMembers.filter((m) => m.status === 'active');
    const scoped = (isExecutiveOversight || canManageStaff)
      ? active
      : active.filter(
          (m) =>
            m.uid === currentUserUid ||
            (m.assignedBranches || []).some((b) => assignedBranches.includes(b)) ||
            (m.assignedSections || []).some((s) => assignedSections.includes(s))
        );

    return scoped
      .filter((m) => {
        if (!officerSearchQuery.trim()) return true;
        const q = officerSearchQuery.trim().toLowerCase();
        const nicMatch = (m.nic || '').toLowerCase().includes(q);
        const nameMatch = (m.displayName || '').toLowerCase().includes(q);
        const desigMatch = (m.designation || '').toLowerCase().includes(q);
        const divMatch = (m.staffDivision || '').toLowerCase().includes(q);
        const emailMatch = (m.email || '').toLowerCase().includes(q);
        const subjMatch = (m.customOfficerSubjects || []).some((s) => s.toLowerCase().includes(q));
        return nicMatch || nameMatch || desigMatch || divMatch || emailMatch || subjMatch;
      })
      .filter((m) => {
        if (officerRoleFilter === 'subject') {
          return m.role === 'subject_officer' || m.role === 'section_head' || m.role === 'officer';
        }
        if (officerRoleFilter === 'records') {
          return m.role === 'records_officer';
        }
        if (officerRoleFilter === 'empowerment') {
          return isCommunityEmpowermentOfficer(m);
        }
        return true;
      })
      .filter((m) => {
        if (sectionFilter === 'all') return true;
        if (isBranchId(sectionFilter)) {
          return (m.assignedBranches || []).includes(sectionFilter);
        }
        return (m.assignedSections || []).includes(sectionFilter);
      })
      .map((officer) => {
        const logs = officerProgress.filter((p) => p.officerUid === officer.uid);
        const avgPct =
          logs.length > 0
            ? Math.round(logs.reduce((acc, l) => acc + (l.progressPercent || 0), 0) / logs.length)
            : 0;
        const totalTarget = logs.reduce((acc, l) => acc + (l.targetCount || 0), 0);
        const totalDone = logs.reduce((acc, l) => acc + (l.completedCount || 0), 0);
        const submittedCount = subjectRecords.filter((r) => r.submittedByUid === officer.uid).length;
        const latestLog = logs[0] || null;
        return {
          officer,
          logsCount: logs.length,
          avgPct,
          totalTarget,
          totalDone,
          submittedCount,
          latestLog,
        };
      });
  }, [
    staffMembers,
    isExecutiveOversight,
    currentUserUid,
    assignedBranches,
    assignedSections,
    officerSearchQuery,
    officerRoleFilter,
    sectionFilter,
    officerProgress,
    subjectRecords,
  ]);

  const empowermentStats = useMemo(() => {
    const active = staffMembers.filter((m) => m.status === 'active');
    const scoped = isExecutiveOversight
      ? active
      : active.filter(
          (m) =>
            m.uid === currentUserUid ||
            (m.assignedBranches || []).some((b) => assignedBranches.includes(b)) ||
            (m.assignedSections || []).some((s) => assignedSections.includes(s))
        );
    const emps = scoped.filter((m) => isCommunityEmpowermentOfficer(m));
    if (emps.length === 0) {
      return { count: 0, avgPct: 0, totalDone: 0, totalTarget: 0, totalEntries: 0 };
    }
    const uidSet = new Set(emps.map((e) => e.uid));
    const empLogs = officerProgress.filter((p) => uidSet.has(p.officerUid));
    const totalDone = empLogs.reduce((acc, l) => acc + (l.completedCount || 0), 0);
    const totalTarget = empLogs.reduce((acc, l) => acc + (l.targetCount || 0), 0);
    const totalEntries = subjectRecords.filter((r) => uidSet.has(r.submittedByUid)).length;
    const perOfficerAvg = emps.map((o) => {
      const oLogs = empLogs.filter((l) => l.officerUid === o.uid);
      return oLogs.length > 0
        ? Math.round(oLogs.reduce((a, l) => a + (l.progressPercent || 0), 0) / oLogs.length)
        : 0;
    });
    const avgPct = Math.round(perOfficerAvg.reduce((a, v) => a + v, 0) / emps.length);
    return { count: emps.length, avgPct, totalDone, totalTarget, totalEntries };
  }, [
    staffMembers,
    isExecutiveOversight,
    currentUserUid,
    assignedBranches,
    assignedSections,
    officerProgress,
    subjectRecords,
  ]);

  const branchCardsData = useMemo(() => {
    return visibleBranches.map((br) => {
      const brId = br.id as BranchId;
      const recs = subjectRecords.filter((r) => r.sectionId === brId);
      const totalVal = recs.reduce((acc, r) => acc + (Number(r.numericValue) || 0), 0);
      const officers = staffMembers.filter(
        (m) => m.status === 'active' && (m.assignedBranches || []).includes(brId)
      );
      const brLogs = officerProgress.filter((p) => p.sectionId === brId);
      const completedRecs = recs.filter((r) => r.status === 'completed' || r.status === 'approved').length;
      const avgProgressPct =
        brLogs.length > 0
          ? Math.round(brLogs.reduce((acc, l) => acc + (l.progressPercent || 0), 0) / brLogs.length)
          : recs.length > 0
          ? Math.round((completedRecs / recs.length) * 100)
          : 0;
      const visibleSubs = getCombinedSubSections(brId, schemas, lang);
      return {
        br,
        records: recs,
        recordsCount: recs.length,
        totalVal,
        avgProgressPct,
        officers,
        visibleSubs,
      };
    });
  }, [visibleBranches, subjectRecords, officerProgress, staffMembers, schemas, lang]);

  const sectionCardsData = useMemo(() => {
    return visibleSections.map((sec) => {
      const secId = sec.id as SectionId;
      const recs = subjectRecords.filter((r) => r.sectionId === secId);
      const totalVal = recs.reduce((acc, r) => acc + (Number(r.numericValue) || 0), 0);
      const completedCount = recs.filter((r) => r.status === 'completed' || r.status === 'approved').length;
      const officers = staffMembers.filter(
        (m) => m.status === 'active' && (m.assignedSections || []).includes(secId)
      );
      const allSubsForSec = getCombinedSubSections(secId, schemas, lang);
      const visibleSubs = isExecutiveOversight
        ? allSubsForSec
        : allSubsForSec.filter(
            (sub) =>
              sub.isCustomSubSection ||
              assignedSubSections.length === 0 ||
              assignedSubSections.includes(sub.id) ||
              !sec.subSections.some((s) => assignedSubSections.includes(s.id))
          );

      return {
        sec,
        recordsCount: recs.length,
        totalVal,
        completedCount,
        officers,
        visibleSubs,
      };
    });
  }, [visibleSections, subjectRecords, staffMembers, schemas, lang, isExecutiveOversight, assignedSubSections]);

  const scopedProgressLogs = useMemo(() => {
    const base = isExecutiveOversight
      ? officerProgress
      : officerProgress.filter(
          (p) =>
            p.officerUid === currentUserUid ||
            (isBranchId(p.sectionId)
              ? assignedBranches.includes(p.sectionId)
              : assignedSections.includes(p.sectionId))
        );
    if (progressPeriodFilter === 'ALL') return base;
    if (progressPeriodFilter === 'ANNUAL') {
      return base.filter((p) => p.periodType === 'annual' || p.periodQuarter === 'ANNUAL');
    }
    return base.filter(
      (p) => deriveQuarterFromTextOrMonth(p.periodMonth, p.periodQuarter) === progressPeriodFilter
    );
  }, [officerProgress, isExecutiveOversight, currentUserUid, assignedBranches, assignedSections, progressPeriodFilter]);

  const progressPeriodBuckets = useMemo(() => {
    const base = isExecutiveOversight
      ? officerProgress
      : officerProgress.filter(
          (p) =>
            p.officerUid === currentUserUid ||
            (isBranchId(p.sectionId)
              ? assignedBranches.includes(p.sectionId)
              : assignedSections.includes(p.sectionId))
        );
    return computeProgressPeriodMetrics(base, [], String(new Date().getFullYear()));
  }, [officerProgress, isExecutiveOversight, currentUserUid, assignedBranches, assignedSections]);

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTaskTitle.trim()) return;
    setSavingProg(true);
    try {
      await onCreateProgress({
        sectionId: pSectionId,
        subSectionId: pSubSectionId || 'main',
        periodYear: pYear,
        periodMonth: pMonth,
        periodType: pPeriodType,
        periodQuarter: pPeriodType === 'annual' ? 'ANNUAL' : pPeriodQuarter,
        taskTitle: pTaskTitle.trim(),
        targetCount: Math.max(0, Number(pTarget) || 0),
        completedCount: Math.max(0, Number(pCompleted) || 0),
        status: pStatus,
        remarks: pRemarks.trim(),
        recordDate: new Date().toISOString().slice(0, 10),
      });
      setPTaskTitle('');
      setPRemarks('');
      setShowProgressModal(false);
    } finally {
      setSavingProg(false);
    }
  };

  const modalSubSections = useMemo(
    () => getCombinedSubSections(pSectionId, schemas, lang),
    [pSectionId, schemas, lang]
  );

  return (
    <div className="space-y-6">
      {/* Personal Officer Header Card + Quick Progress Trigger */}
      <div className="glass-surface rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Profile Picture ABOVE Name & Designation */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex flex-col items-start gap-2.5">
            {currentOfficerPhoto ? (
              <img
                src={currentOfficerPhoto}
                alt={currentOfficerName}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-700/30 dark:border-emerald-400/40 shadow-sm"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-emerald-900/10 dark:bg-emerald-800/45 text-emerald-800 dark:text-emerald-200 flex items-center justify-center">
                <UserCheck className="w-9 h-9" />
              </div>
            )}
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                {currentOfficerName}
              </h2>
              <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                {currentOfficerDesignation} ·{' '}
                {STAFF_ROLE_LABELS[currentOfficerRole as keyof typeof STAFF_ROLE_LABELS]?.[lang] || currentOfficerRole}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {isExecutiveOversight
                  ? t(
                      lang,
                      'ප්‍රධාන කාර්යාල අංශ 8, සමාජ සේවා විෂය කොටස් 16 සහ සියලු නිලධාරීන්ගේ කාර්ය සාධන අධීක්ෂණය',
                      'Executive Oversight across 8 Core Branches, 16 Social Services Sections & Officers',
                      '8 பிரதான பிரிவுகள், 16 சமூக சேவைப் பிரிவுகள் மற்றும் உத்தியோகத்தர் கண்காணிப்பு'
                    )
                  : t(
                      lang,
                      `ඔබට පවරා ඇති අංශ (${visibleBranches.length}) හා විෂය කොටස් (${visibleSections.length})`,
                      `Assigned Branches (${visibleBranches.length}) & Subject Sections (${visibleSections.length})`,
                      `ஒதுக்கப்பட்ட பிரிவுகள் (${visibleBranches.length + visibleSections.length})`
                    )}
              </p>
              {customOfficerSubjects.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {customOfficerSubjects.map((subj) => (
                    <span
                      key={subj}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-cyan-500/15 dark:bg-cyan-400/15 text-cyan-900 dark:text-cyan-200 border border-cyan-400/35"
                    >
                      {subj}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Personal KPIs + Enter My Progress Button */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-sky-100 dark:bg-sky-950 border border-sky-300 dark:border-sky-700 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-sky-900 dark:text-sky-200">
                {t(lang, 'මා ඇතුළත් කළ දත්ත', 'My Entries', 'என் பதிவுகள்')}
              </p>
              <p className="text-xl font-extrabold font-mono-tabular text-sky-950 dark:text-sky-50">
                {myRecordsCount}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-100 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-700 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                {t(lang, 'මාගේ ප්‍රගතිය', 'My Progress', 'என் முன்னேற்றம்')}
              </p>
              <p className="text-xl font-extrabold font-mono-tabular text-emerald-900 dark:text-emerald-300">
                {myAvgProgress}%
              </p>
            </div>
            <div className="rounded-xl bg-amber-100 dark:bg-amber-950 border border-amber-300 dark:border-amber-700 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                {t(lang, 'කාර්ය වාර්තා', 'Progress Logs', 'அறிக்கைகள்')}
              </p>
              <p className="text-xl font-extrabold font-mono-tabular text-amber-950 dark:text-amber-50">
                {myProgressLogs.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowProgressModal(true)}
            className="glass-cta inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {t(
                lang,
                'මගේ කාර්ය සාධනය / ප්‍රගතිය ඇතුළත් කරන්න',
                'Enter My Work Progress',
                'எனது முன்னேற்றத்தை உள்ளிடுக'
              )}
            </span>
          </button>

          <a
            href="/assets/aistudio/User_Guied_e0e9df70.pdf"
            download="MATARA_DS_eGov_User_Guide.pdf"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/90 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <Download className="w-4 h-4 text-purple-700 dark:text-cyan-300" />
            <span>
              {t(
                lang,
                'පරිශීලක මාර්ගෝපදේශය (PDF)',
                'User Guide (PDF)',
                'பயனர் வழிகாட்டி (PDF)'
              )}
            </span>
          </a>
        </div>
      </div>

      {/* Role-based Action Alerts: Leave + Post/Mail by Post Mode */}
      <DashboardActionAlertsPanel
        currentUserUid={currentUserUid}
        currentOfficerRole={currentOfficerRole}
        currentOfficerDivision={currentOfficerDivision}
        isExecutiveOversight={isExecutiveOversight}
        isSuperAdmin={isSuperAdmin}
        isSystemAdmin={isSystemAdmin}
        assignedBranches={assignedBranches}
        assignedSections={assignedSections}
        staffMembers={staffMembers}
        governancePlans={governancePlans}
        leaveAlerts={leaveAlerts}
        lang={lang}
        onOpenLeave={() => onOpenLeave?.()}
        onOpenPostMail={() => onOpenGovernanceView?.('post_mail')}
        onOpenInventory={() => onOpenGovernanceView?.('inventory')}
        onOpenMaintenance={() => onOpenGovernanceView?.('maintenance')}
      />

      {/* Executive Summary Metrics Strip (hidden for Super Admin) */}
      {currentOfficerRole !== 'super_admin' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`rounded-2xl p-4 space-y-1 ${KPI_CARD_PALETTES[0]}`}>
            <p className="text-xs font-semibold text-cyan-950/80 dark:text-cyan-200">
              {t(lang, 'අංශ හා විෂය වාර්තා (Records)', 'Branch & Subject Records', 'பிரிவுப் பதிவுகள்')}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
              {
                subjectRecords.filter(
                  (r) =>
                    isExecutiveOversight ||
                    (isBranchId(r.sectionId)
                      ? assignedBranches.includes(r.sectionId)
                      : assignedSections.includes(r.sectionId))
                ).length
              }
            </p>
          </div>
          <div className={`rounded-2xl p-4 space-y-1 ${KPI_CARD_PALETTES[1]}`}>
            <p className="text-xs font-semibold text-sky-950/80 dark:text-sky-200">
              {t(lang, '66-GN ප්‍රතිලාභී ලේඛනය', '66-GN Registry Citizens', '66-GN பயனாளிகள்')}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular text-sky-950 dark:text-sky-50">
              {beneficiaries.length}
            </p>
          </div>
          <div className={`rounded-2xl p-4 space-y-1 ${KPI_CARD_PALETTES[2]}`}>
            <p className="text-xs font-semibold text-amber-950/80 dark:text-amber-200">
              {t(lang, 'සමාජ සේවා ආධාර හා NGO', 'Welfare & NGOs', 'நலன் & தொண்டு அமைப்பு')}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular text-amber-950 dark:text-amber-50">
              {welfareActivities.length + voluntaryOrgs.length}
            </p>
          </div>
          <div className={`rounded-2xl p-4 space-y-1 ${KPI_CARD_PALETTES[3]}`}>
            <p className="text-xs font-semibold text-violet-950/80 dark:text-violet-200">
              {t(lang, 'සක්‍රිය නිලධාරීන්', 'Active Staff Officers', 'செயலில் உள்ள உத்தியோகத்தர்கள்')}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular text-violet-950 dark:text-violet-50">
              {visibleOfficers.length}
            </p>
          </div>
        </div>
      )}

      {/* Division Analytics Interactive Pie Chart & Compact Division Navigation Cards */}
      <DivisionProgressPieChart
        divisionAnalytics={divisionAnalytics}
        progressStatusCounts={progressStatusCounts}
        totalRecords={subjectRecords.length}
        lang={lang}
        onOpenSection={onOpenSection}
      />

      {/* Officer Performance & Progress Comparison (Subject Officer vs Clerical/Records Officer) */}
      <div className="glass-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
            <div>
              <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50">
                {t(
                  lang,
                  'නිලධාරී කාර්ය සාධනය සහ ප්‍රගතිය (විෂය නිලධාරී හා ලේඛන කටයුතු භාර නිලධාරී)',
                  'Officer Performance & Progress (Subject Officers & Clerical/Records Officers)',
                  'உத்தியோகத்தர் செயல்திறன் மற்றும் முன்னேற்றம்'
                )}
              </h3>
              <p className="text-xs text-emerald-900/70 dark:text-emerald-200/75">
                {isExecutiveOversight
                  ? t(
                      lang,
                      'සියලුම නිලධාරීන්ගේ කාර්ය සාධන ප්‍රතිශතය, ඉලක්ක හා ඇතුළත් කළ වාර්තා වෙන වෙනම නරඹන්න.',
                      'Compare Subject & Records Officer targets, completion rates, and submitted records.',
                      'அனைத்து உத்தியோகத்தர்களின் இலக்குகள் மற்றும் முன்னேற்றத்தை ஒப்பிடவும்.'
                    )
                  : t(
                      lang,
                      'ඔබගේ සහ ඔබේ අංශයේ නිලධාරීන්ගේ කාර්ය සාධන ප්‍රගතිය.',
                      'Performance progress for you and your section officers.',
                      'உங்கள் மற்றும் உங்கள் பிரிவு உத்தியோகத்தர்களின் செயல்திறன்.'
                    )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-xl bg-emerald-950/6 dark:bg-emerald-900/40 p-1 text-xs font-semibold">
              {(
                [
                  ['all', t(lang, 'සියලුම', 'All', 'அனைத்தும்')],
                  ['subject', t(lang, 'විෂය නිලධාරීන්', 'Subject Officers', 'விடய உத்தியோகத்தர்')],
                  ['records', t(lang, 'ලේඛන නිලධාරීන්', 'Records Officers', 'ஆவண உத்தியோகத்தர்')],
                  ['empowerment', t(lang, 'ප්‍රජා සවිබලගැන්වීම', 'Community Empowerment', 'சமூக வலுவூட்டல்')],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setOfficerRoleFilter(key)}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    officerRoleFilter === key
                      ? 'bg-emerald-900 dark:bg-emerald-600 text-white'
                      : 'text-emerald-900/75 dark:text-emerald-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value as WorkspaceSectionId | 'all')}
              className="glass-input px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-50"
            >
              <option value="all">{t(lang, 'සියලුම අංශ', 'All Branches & Sections', 'அனைத்து பிரிவுகளும்')}</option>
              {visibleBranches.length > 0 && (
                <optgroup label={t(lang, 'ප්‍රධාන කාර්යාල අංශ (01–08)', 'Core DS Branches', 'பிரதான பிரிவுகள்')}>
                  {visibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {getSectionLabel(b, lang)}
                    </option>
                  ))}
                </optgroup>
              )}
              {visibleSections.length > 0 && (
                <optgroup label={t(lang, 'සමාජ සේවා විෂය කොටස් (01–16)', 'Social Services Sections', 'சமூக சேவைப் பிரிவுகள்')}>
                  {visibleSections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {getSectionLabel(s, lang)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        {/* Officer Search Input (NIC, Name, Designation, Subjects) */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-800/60 dark:text-emerald-300/60 pointer-events-none" />
          <input
            type="text"
            value={officerSearchQuery}
            onChange={(e) => setOfficerSearchQuery(e.target.value)}
            placeholder={t(
              lang,
              'නිලධාරී NIC අංකය, නමේ කොටසක්, තනතුර හෝ විෂය අනුව සොයන්න (Search by NIC, Name, Designation or Subject)...',
              'Search officers by NIC, name, designation or subject...',
              'NIC, பெயர், பதவி அல்லது விடயம் மூலம் உத்தியோகத்தர்களைத் தேடுக...'
            )}
            className="w-full glass-input pl-10 pr-9 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          {officerSearchQuery && (
            <button
              type="button"
              onClick={() => setOfficerSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {empowermentStats.count > 0 && (
          <div className="rounded-2xl p-3.5 bg-gradient-to-r from-teal-50 via-emerald-50 to-cyan-50 dark:from-teal-950/60 dark:via-emerald-950/50 dark:to-cyan-950/60 border border-teal-300 dark:border-teal-700 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-teal-950 dark:text-teal-50">
                  {t(
                    lang,
                    `ප්‍රජා සවිබලගැන්වීමේ නිලධාරීන්ගේ වෙනම ප්‍රගතිය (${empowermentStats.count})`,
                    `Community Empowerment Officers Progress (${empowermentStats.count})`,
                    `சமூக வலுவூட்டல் உத்தியோகத்தர் முன்னேற்றம் (${empowermentStats.count})`
                  )}
                </p>
                <p className="text-[11px] text-teal-900/75 dark:text-teal-200/80">
                  {t(
                    lang,
                    `සාමාන්‍ය ප්‍රගතිය: ${empowermentStats.avgPct}% · සම්පූර්ණ/ඉලක්ක: ${empowermentStats.totalDone}/${empowermentStats.totalTarget} · දත්ත වාර්තා: ${empowermentStats.totalEntries}`,
                    `Avg Progress: ${empowermentStats.avgPct}% · Done/Target: ${empowermentStats.totalDone}/${empowermentStats.totalTarget} · Entries: ${empowermentStats.totalEntries}`,
                    `சராசரி: ${empowermentStats.avgPct}% · முடிந்தது: ${empowermentStats.totalDone}/${empowermentStats.totalTarget}`
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setOfficerRoleFilter((prev) => (prev === 'empowerment' ? 'all' : 'empowerment'))
              }
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                officerRoleFilter === 'empowerment'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-teal-900 dark:text-teal-100 border border-teal-300 dark:border-teal-700 hover:bg-teal-100/70'
              }`}
            >
              {officerRoleFilter === 'empowerment'
                ? t(lang, 'සියලුම පෙන්වන්න', 'Show All Officers', 'அனைத்தையும் காட்டு')
                : t(lang, 'වෙනම බලන්න', 'Filter Empowerment Officers', 'தனியாகப் பார்')}
            </button>
          </div>
        )}

        {visibleOfficers.length === 0 ? (
          <p className="text-xs text-emerald-900/65 dark:text-emerald-200/70 py-4 text-center">
            {t(lang, 'තෝරාගත් පෙරහනට අදාළ නිලධාරීන් නොමැත.', 'No officers match the current filter.', 'பொருந்தும் உத்தியோகத்தர்கள் இல்லை.')}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleOfficers.map(({ officer, logsCount, avgPct, totalTarget, totalDone, submittedCount, latestLog }, idx) => {
                const cardPalette = SUBSECTION_CARD_PALETTE[idx % SUBSECTION_CARD_PALETTE.length];
                const isSelectedOfficer = selectedOfficerUid === officer.uid;
                const canInspectOfficer = !isNormalOfficer || officer.uid === currentUserUid;
                return (
                <button
                  type="button"
                  key={officer.uid}
                  onClick={() => {
                    if (canManageStaff && onUpdateStaff) {
                      setEditingOfficer(officer);
                    } else if (canInspectOfficer) {
                      setSelectedOfficerUid((prev) => (prev === officer.uid ? null : officer.uid));
                    }
                  }}
                  className={`text-left rounded-2xl ${cardPalette.bg} border-2 ${
                    isSelectedOfficer ? 'border-purple-700 dark:border-cyan-400' : cardPalette.border
                  } p-4 space-y-3 transition-colors ${canManageStaff || canInspectOfficer ? 'cursor-pointer hover:border-purple-500' : 'cursor-default'}`}
                >
                  {/* Profile Picture ABOVE Name & Designation */}
                  <div className="flex flex-col items-start gap-2">
                    {officer.photoURL ? (
                      <img
                        src={officer.photoURL}
                        alt={officer.displayName}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-2xl object-cover border border-emerald-800/25 dark:border-emerald-400/30"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-white dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 flex items-center justify-center border border-emerald-900/15">
                        <UserCheck className="w-6 h-6" />
                      </div>
                    )}
                    <div className="w-full">
                      <p className="font-bold text-sm text-emerald-950 dark:text-emerald-50 truncate">
                        {officer.displayName}
                      </p>
                      <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 truncate">
                        {officer.designation} · {STAFF_ROLE_LABELS[officer.role]?.[lang] || officer.role}
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-900/80 dark:text-emerald-200/80">
                        {t(lang, 'සාමාන්‍ය ප්‍රගතිය', 'Average Progress', 'சராசரி முன்னேற்றம்')}
                      </span>
                      <span className="font-mono-tabular font-extrabold text-emerald-900 dark:text-emerald-300">
                        {avgPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-emerald-900/12 dark:bg-emerald-400/15 overflow-hidden">
                      <div
                        className="h-full bg-purple-700 dark:bg-cyan-400 rounded-full transition-all"
                        style={{ width: `${avgPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] border-t border-emerald-900/10 dark:border-emerald-400/15">
                    <div>
                      <span className="text-emerald-900/65 dark:text-emerald-200/65 block">
                        {t(lang, 'දත්ත වාර්තා', 'Entries', 'பதிவுகள்')}
                      </span>
                      <span className="font-mono-tabular font-bold text-emerald-950 dark:text-emerald-50">
                        {submittedCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-emerald-900/65 dark:text-emerald-200/65 block">
                        {t(lang, 'ඉලක්ක / කළ', 'Done/Target', 'முடிந்தது')}
                      </span>
                      <span className="font-mono-tabular font-bold text-emerald-950 dark:text-emerald-50">
                        {totalDone}/{totalTarget}
                      </span>
                    </div>
                    <div>
                      <span className="text-emerald-900/65 dark:text-emerald-200/65 block">
                        {t(lang, 'වාර්තා ගණන', 'Logs', 'அறிக்கை')}
                      </span>
                      <span className="font-mono-tabular font-bold text-emerald-950 dark:text-emerald-50">
                        {logsCount}
                      </span>
                    </div>
                  </div>

                  {latestLog && (
                    <p className="text-[11px] text-emerald-900/75 dark:text-emerald-200/80 truncate">
                      {t(lang, 'මෑත කාර්යය:', 'Latest:', 'சமீபத்தியது:')} {latestLog.taskTitle} ({latestLog.progressPercent}%)
                    </p>
                  )}

                  {canManageStaff && (
                    <div className="flex items-center justify-between pt-1 border-t border-emerald-900/10 dark:border-emerald-400/15">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[10px] font-bold shadow-xs transition-colors">
                        ✏️ {t(lang, 'පැතිකඩ / ප්‍රවේශ සංස්කරණය', 'Edit Profile & Access', 'சுயவிவரம்/அணுகல் திருத்தம்')}
                      </span>
                      {officer.nic && (
                        <span className="text-[10px] font-mono font-medium text-emerald-900/70 dark:text-emerald-300">
                          NIC: {officer.nic}
                        </span>
                      )}
                    </div>
                  )}

                  {!canManageStaff && canInspectOfficer && (
                    <p className="text-[10px] font-bold text-purple-700 dark:text-cyan-300">
                      {isSelectedOfficer
                        ? t(lang, 'විස්තර පෙන්වමින් පවතී ▲', 'Showing details ▲', 'விவரம் காட்டப்படுகிறது')
                        : t(lang, 'තොරතුරු බැලීමට ක්ලික් කරන්න ▼', 'Click to inspect officer records ▼', 'விவரம் பார்க்க அழுத்துக')}
                    </p>
                  )}
                </button>
                );
              })}
            </div>

            {selectedOfficerUid && (() => {
              const found = visibleOfficers.find((o) => o.officer.uid === selectedOfficerUid);
              if (!found) return null;
              const offRecs = subjectRecords.filter((r) => r.submittedByUid === selectedOfficerUid);
              return (
                <div className="rounded-2xl border-2 border-purple-400 dark:border-cyan-500/50 bg-purple-50 dark:bg-slate-900/80 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-950 dark:text-white">
                        {found.officer.displayName} — {t(lang, 'නිලධාරී වාර්තා සහ දත්ත', 'Officer Submitted Records', 'உத்தியோகத்தர் பதிவுகள்')} ({offRecs.length})
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {found.officer.designation} · {found.officer.staffDivision || ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOfficerUid(null)}
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {offRecs.length === 0 ? (
                    <p className="text-xs text-slate-600 dark:text-slate-300 py-3">
                      {t(lang, 'මෙම නිලධාරියා තවමත් දත්ත වාර්තා ඇතුළත් කර නොමැත.', 'No records submitted by this officer yet.', 'பதிவுகள் இல்லை.')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                            <th className="py-2 px-3">{t(lang, 'අංශය', 'Section', 'பிரிவு')}</th>
                            <th className="py-2 px-3">{t(lang, 'මාතෘකාව / නම', 'Title / Name', 'தலைப்பு')}</th>
                            <th className="py-2 px-3">{t(lang, 'දිනය', 'Date', 'திகதி')}</th>
                            <th className="py-2 px-3">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {offRecs.slice(0, 20).map((r) => (
                            <tr key={r.id}>
                              <td className="py-2 px-3 font-mono-tabular font-semibold">{r.sectionId}</td>
                              <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{r.titleOrName}</td>
                              <td className="py-2 px-3 font-mono-tabular text-slate-600 dark:text-slate-300">{r.recordDate}</td>
                              <td className="py-2 px-3 capitalize">{r.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Submitted Progress Entries Table (Annual vs Quarterly Separated) */}
      <div className="glass-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
            <div>
              <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50">
                {t(lang, 'වාර්ෂික සහ කාර්තුමය ප්‍රගති සටහන් (Annual & Quarterly)', 'Annual & Quarterly Progress Logs', 'வருடாந்த மற்றும் காலாண்டு முன்னேற்றம்')}
              </h3>
              <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/75">
                {t(lang, 'වාර්ෂික ප්‍රගතිය සහ Q1, Q2, Q3, Q4 කාර්තු ප්‍රගතිය වෙන වෙනම නිරීක්ෂණය කරන්න.', 'Compare Annual progress and Q1–Q4 quarterly breakdown separately.', 'வருடாந்த மற்றும் Q1-Q4 காலாண்டு முன்னேற்றத்தைப் பார்க்கவும்.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowProgressModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(lang, 'නව ප්‍රගතියක් එක් කරන්න', 'Add Progress Entry', 'புதிய பதிவு')}</span>
          </button>
        </div>

        {/* Separate Annual vs Q1-Q4 Summary & Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            type="button"
            onClick={() => setProgressPeriodFilter('ALL')}
            className={`rounded-xl p-3 border text-left transition-all cursor-pointer ${
              progressPeriodFilter === 'ALL'
                ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900'
                : 'bg-white/80 dark:bg-emerald-950/60 border-emerald-900/15 text-emerald-950 dark:text-emerald-50 hover:border-purple-500'
            }`}
          >
            <p className="text-[10px] font-bold uppercase opacity-80">
              {t(lang, 'සියලු කාලසීමා', 'All Logs', 'அனைத்தும்')}
            </p>
            <p className="text-lg font-extrabold font-mono-tabular mt-0.5">{progressPeriodBuckets.ANNUAL.logsCount}</p>
          </button>

          {REPORTING_PERIOD_OPTIONS.map((opt) => {
            const b = progressPeriodBuckets[opt.id];
            const active = progressPeriodFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setProgressPeriodFilter(opt.id)}
                className={`rounded-xl p-3 border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                    : 'bg-white/80 dark:bg-emerald-950/60 border-emerald-900/15 text-emerald-950 dark:text-emerald-50 hover:border-purple-500'
                }`}
              >
                <p className="text-[10px] font-bold truncate">{opt[lang]}</p>
                <div className="flex items-baseline justify-between gap-2 mt-0.5">
                  <span className="text-base font-extrabold font-mono-tabular">{b.avgPercent}%</span>
                  <span className={`text-[10px] font-mono-tabular ${active ? 'text-white/90' : 'text-emerald-800/75 dark:text-emerald-300/80'}`}>
                    {b.completedSum}/{b.targetSum}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {scopedProgressLogs.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <Award className="w-8 h-8 text-emerald-700/50 mx-auto" />
            <p className="text-xs text-emerald-900/70 dark:text-emerald-200/75">
              {t(
                lang,
                'තෝරාගත් කාලසීමාව සඳහා ප්‍රගති සටහන් ඇතුළත් කර නොමැත. ඉහත බොත්තමෙන් ඔබගේ කාර්ය සාධනය එක් කරන්න.',
                'No progress logs found for this period. Click "Add Progress Entry" to record your targets.',
                'இதுவரை முன்னேற்றப் பதிவுகள் இல்லை.'
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-emerald-900/10 dark:border-emerald-400/15 text-emerald-900/65 dark:text-emerald-200/70">
                  <th className="py-2.5 px-3 font-semibold">{t(lang, 'නිලධාරියා', 'Officer', 'உத்தியோகத்தர்')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t(lang, 'අංශය / කාලය', 'Section / Period', 'பிரிவு / காலம்')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t(lang, 'කාර්යය', 'Task', 'பணி')}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{t(lang, 'ප්‍රගතිය', 'Progress', 'முன்னேற்றம்')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{t(lang, 'ක්‍රියා', 'Actions', 'செயல்கள்')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/8 dark:divide-emerald-400/10">
                {scopedProgressLogs.slice(0, 40).map((item) => {
                  const isMine = item.officerUid === currentUserUid;
                  const canEditItem = isMine || isExecutiveOversight;
                  const secObj = getSectionById(item.sectionId, schemas);
                  const stInfo = PROGRESS_STATUS_LABELS[item.status] || PROGRESS_STATUS_LABELS.in_progress;
                  const derivedQ = deriveQuarterFromTextOrMonth(item.periodMonth, item.periodQuarter);

                  return (
                    <tr key={item.id} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-900/20">
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-emerald-950 dark:text-emerald-50">{item.officerName}</p>
                        <p className="text-[11px] text-emerald-900/65 dark:text-emerald-200/65">
                          {item.officerDesignation}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-emerald-950 dark:text-emerald-100">
                          {secObj.id}. {lang === 'si' ? secObj.shortSi : lang === 'ta' ? secObj.shortTa : secObj.shortEn}
                          {item.subSectionId && item.subSectionId !== 'main' ? ` (${item.subSectionId})` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span className="text-[11px] font-mono-tabular text-emerald-900/65 dark:text-emerald-200/65">
                            {item.periodYear}-{item.periodMonth}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 text-[10px] font-bold font-mono-tabular">
                            {item.periodType === 'annual' ? 'ANNUAL' : derivedQ}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <p className="font-semibold text-emerald-950 dark:text-emerald-50">{item.taskTitle}</p>
                        {item.remarks && (
                          <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/75 truncate">{item.remarks}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular">
                        <span className="font-bold text-emerald-800 dark:text-emerald-300">{item.progressPercent}%</span>
                        <span className="block text-[11px] text-emerald-900/65 dark:text-emerald-200/65">
                          {item.completedCount} / {item.targetCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={stInfo.cls}>{stInfo[lang]}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {canEditItem && (
                          <div className="inline-flex items-center gap-1">
                            {item.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateProgressStatus(
                                    item.id,
                                    'completed',
                                    Math.max(item.completedCount, item.targetCount),
                                    item.targetCount
                                  )
                                }
                                className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                                title={t(lang, 'සම්පූර්ණ ලෙස ලකුණු කරන්න', 'Mark Completed', 'நிறைவு செய்க')}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(item)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                              title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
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

      {/* Institutional Governance Plans & Office Operations Quick-Launch Cards */}
      {onOpenGovernanceView && (
        <div className="space-y-5">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t(
                lang,
                'ආයතනික පාලනය, සැලසුම් හා වාර්තා (MATARA DS e-GOV MANAGER)',
                'Institutional Governance, Planning & Reports (MATARA DS e-GOV MANAGER)',
                'நிறுவன ஆளுகை, திட்டங்கள் மற்றும் அறிக்கைகள்'
              )}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {(
                [
                  {
                    id: 'resource_profile',
                    Icon: Layers,
                    si: 'සම්පත් පැතිකඩ (Sampath Pathikada)',
                    en: 'Divisional Resource Profile',
                    ta: 'வள விவரக்குறிப்பு',
                    subSi: 'වසම් 66 ජනගහන, පොදු තොරතුරු 36, ගම් හා PDF මුද්‍රණය',
                    subEn: '66-GN Population, 36 Metrics & Printable PDF Book',
                    count: String(governanceCounts.resource_profile || 0),
                    grad: 'bg-cyan-100 dark:bg-cyan-950 border-cyan-300 dark:border-cyan-700',
                  },
                  {
                    id: 'admin_report',
                    Icon: BookOpen,
                    si: 'වාර්ෂික පාලන වාර්තාව (16 පරිච්ඡේද)',
                    en: 'Annual Administration Report (16 Ch.)',
                    ta: 'வருடாந்த நிருவாக அறிக்கை (16)',
                    subSi: 'ඒකාබද්ධ සම්පාදනය, Word / A4 PDF ග්‍රන්ථ මුද්‍රණය',
                    subEn: 'Collaborative Chapters, Word & A4 PDF Book Export',
                    count: `${adminReportCompletedCount}/16`,
                    grad: 'bg-amber-100 dark:bg-amber-950 border-amber-300 dark:border-amber-700',
                  },
                  {
                    id: 'hr_plan',
                    Icon: ClipboardCheck,
                    si: 'අංශ මානව සම්පත් සැලැස්ම (HR Plan)',
                    en: 'Division HR Plan (3 Templates)',
                    ta: 'மனிதவளத் திட்டம் (3 படிவங்கள்)',
                    subSi: 'සේවක සංඛ්‍යා Cadre, 3D පරතර විශ්ලේෂණය හා ප්‍රමුඛතා',
                    subEn: 'Cadre Audit, 3D HR Gap Analysis & Priority Matrix',
                    count: String(
                      (governanceCounts.hr_plan_cadre || 0) +
                        (governanceCounts.hr_plan_3d_gap || 0) +
                        (governanceCounts.hr_plan_priority || 0)
                    ),
                    grad: 'bg-purple-100 dark:bg-purple-950 border-purple-300 dark:border-purple-700',
                  },
                  {
                    id: 'action_plan',
                    Icon: FolderKanban,
                    si: 'වාර්ෂික ක්‍රියාකාරී සැලැස්ම',
                    en: 'Annual Action Plan',
                    ta: 'வருடாந்த செயல் திட்டம்',
                    subSi: 'සියලු නිලධාරීන්ගේ වාර්ෂික ඉලක්ක, KPI හා ප්‍රගතිය',
                    subEn: 'Annual targets, KPIs & Excel/Word import',
                    count: String(governanceCounts.action_plan || 0),
                    grad: 'bg-rose-100 dark:bg-rose-950 border-rose-300 dark:border-rose-700',
                  },
                  {
                    id: 'strategic_plan',
                    Icon: Compass,
                    si: 'ඉදිරි වසර 5 උපාය මාර්ගික සැලැස්ම',
                    en: '5-Year Strategic Plan',
                    ta: '5-ஆண்டு மூலோபாய திட்டம்',
                    subSi: 'දිගුකාලීන ඉදිරි දැක්ම, කුළුණු සහ වසර 5 ප්‍රතිඵල',
                    subEn: '5-Year strategic pillars, outputs & milestones',
                    count: String(governanceCounts.strategic_plan || 0),
                    grad: 'bg-sky-100 dark:bg-sky-950 border-sky-300 dark:border-sky-700',
                  },
                  {
                    id: 'activity_plan',
                    Icon: ClipboardList,
                    si: 'ක්‍රියාකාරකම් සැලැස්ම (Activity Plan)',
                    en: 'Activity Plan',
                    ta: 'செயற்பாட்டுத் திட்டம்',
                    subSi: 'වැඩසටහන් කාලසටහන්, ස්ථාන සහ පිරිවැය ඇස්තමේන්තු',
                    subEn: 'Scheduled workshops, field programs & cost tracking',
                    count: String(governanceCounts.activity_plan || 0),
                    grad: 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700',
                  },
                  {
                    id: 'procurement_plan',
                    Icon: ShoppingCart,
                    si: 'ප්‍රසම්පාදන සැලැස්ම (Procurement)',
                    en: 'Procurement Plan',
                    ta: 'கொள்முதல் திட்டம்',
                    subSi: 'භාණ්ඩ හා සේවා මිලදී ගැනීම්, ටෙන්ඩර් හා ප්‍රගතිය',
                    subEn: 'Goods, works & services tenders and budgets',
                    count: String(governanceCounts.procurement_plan || 0),
                    grad: 'bg-fuchsia-100 dark:bg-fuchsia-950 border-fuchsia-300 dark:border-fuchsia-700',
                  },
                ] as const
              ).map((card) => {
                const IconComp = card.Icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onOpenGovernanceView(card.id)}
                    className={`rounded-2xl p-4 border-2 text-left flex flex-col justify-between gap-2.5 transition-colors hover:border-purple-600 cursor-pointer ${card.grad}`}
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 flex items-center justify-center shrink-0">
                          <IconComp className="w-4 h-4 text-slate-900 dark:text-slate-100" />
                        </div>
                        <span className="font-bold text-xs sm:text-sm text-slate-950 dark:text-slate-50 leading-snug">
                          {t(lang, card.si, card.en, card.ta)}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-xs font-extrabold text-slate-950 dark:text-slate-100 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md shrink-0">
                        {card.count}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-800 dark:text-slate-200 line-clamp-2">
                      {lang === 'si' ? card.subSi : card.subEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-bold text-slate-950 dark:text-slate-50">
              {t(
                lang,
                'කාර්යාල මෙහෙයුම් හා පරිපාලන සේවා (Post · Inventory · Maintenance)',
                'Office Operations & Facility Management',
                'அலுவலக செயல்பாடுகள் மற்றும் பராமரிப்பு'
              )}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {(
                [
                  {
                    id: 'post_mail',
                    Icon: Inbox,
                    si: 'තැපැල් හා ලේඛන කළමනාකරණය (Post / Mail)',
                    en: 'Post & Mail Dispatch Registry',
                    ta: 'தபால் மற்றும் ஆவணப் பதிவேடு',
                    subSi: 'ලැබෙන සහ යවන ලිපි ලේඛන, ලියාපදිංචි තැපැල් හා පසු විපරම්',
                    subEn: 'Inward/Outward letters, registered post & routing',
                    count: String(governanceCounts.post_mail || 0),
                    grad: 'bg-indigo-100 dark:bg-indigo-950 border-indigo-300 dark:border-indigo-700',
                  },
                  {
                    id: 'inventory',
                    Icon: Package,
                    si: 'ඉන්වෙන්ටරි / බඩු බාහිරාදිය ලේඛනය',
                    en: 'Office Inventory & Assets Register',
                    ta: 'சரக்கு மற்றும் சொத்துப் பதிவேடு',
                    subSi: 'පරිගණක, ගෘහභාණ්ඩ, උපකරණ හා කාර්යාල වත්කම් නිරීක්ෂණය',
                    subEn: 'IT equipment, furniture, asset serials & stock status',
                    count: String(governanceCounts.inventory || 0),
                    grad: 'bg-teal-100 dark:bg-teal-950 border-teal-300 dark:border-teal-700',
                  },
                  {
                    id: 'maintenance',
                    Icon: Wrench,
                    si: 'නඩත්තු හා අලුත්වැඩියා කටයුතු',
                    en: 'Maintenance & Repair Log',
                    ta: 'பராமரிப்பு மற்றும் பழுதுபார்ப்பு',
                    subSi: 'වාහන, ගොඩනැගිලි, උපකරණ නඩත්තු ඉල්ලීම් හා වියදම්',
                    subEn: 'Vehicle, building & IT repairs, vendors and cost tracking',
                    count: String(governanceCounts.maintenance || 0),
                    grad: 'bg-orange-100 dark:bg-orange-950 border-orange-300 dark:border-orange-700',
                  },
                ] as const
              ).map((card) => {
                const IconComp = card.Icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onOpenGovernanceView(card.id)}
                    className={`rounded-2xl p-4 border-2 text-left flex flex-col justify-between gap-2.5 transition-colors hover:border-purple-600 cursor-pointer ${card.grad}`}
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 flex items-center justify-center shrink-0">
                          <IconComp className="w-4 h-4 text-slate-900 dark:text-slate-100" />
                        </div>
                        <span className="font-bold text-xs sm:text-sm text-slate-950 dark:text-slate-50 leading-snug">
                          {t(lang, card.si, card.en, card.ta)}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-xs font-extrabold text-slate-950 dark:text-slate-100 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md shrink-0">
                        {card.count}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-800 dark:text-slate-200 line-clamp-2">
                      {lang === 'si' ? card.subSi : card.subEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Core DS Branches 01–08 Overview Grid */}
      {branchCardsData.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {isExecutiveOversight
              ? t(
                  lang,
                  'ප්‍රධාන කාර්යාල අංශ 08 (Core DS Branches)',
                  'Core Divisional Secretariat Branches (01–08)',
                  'பிரதான செயலகப் பிரிவுகள் (01–08)'
                )
              : t(lang, 'ඔබට පවරා ඇති කාර්යාල අංශ', 'Your Assigned DS Branches', 'உங்களுக்கு ஒதுக்கப்பட்ட பிரிவுகள்')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {branchCardsData.map(({ br, recordsCount, totalVal, avgProgressPct, officers, visibleSubs }) => (
              <div
                key={br.id}
                className={`rounded-2xl p-4 border-2 ${br.pastelBg} ${br.pastelBorder} flex flex-col justify-between gap-3 transition-colors hover:border-purple-600`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDrilldownSearch('');
                        setDrilldownBranchId(br.id as BranchId);
                      }}
                      className="flex-1 min-w-0 text-left group cursor-pointer"
                    >
                      <span className="inline-block font-mono-tabular text-[10px] font-extrabold text-purple-900 dark:text-cyan-300 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md mb-1 border border-slate-200 dark:border-cyan-400/25">
                        {br.codeNumber || br.id}
                      </span>
                      <div className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-purple-800 dark:group-hover:text-cyan-300 transition-colors leading-snug">
                        <span>{lang === 'si' ? br.shortSi : lang === 'ta' ? br.shortTa : br.shortEn}</span>
                        <ArrowRight className="w-3.5 h-3.5 inline-block ml-1.5 -mt-0.5 align-middle opacity-75 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                      <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                        {lang === 'si' ? br.shortEn : br.shortSi}
                      </p>
                    </button>
                    <span className="font-mono-tabular text-xs font-extrabold text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md shrink-0 border border-slate-200 dark:border-white/15">
                      {recordsCount}
                    </span>
                  </div>

                  {/* Branch Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-800 dark:text-slate-200">
                      <span>{t(lang, 'අංශයේ ප්‍රගතිය', 'Branch Progress', 'பிரிவு முன்னேற்றம்')}</span>
                      <span className="font-mono-tabular">{avgProgressPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-purple-700 dark:bg-cyan-400 rounded-full"
                        style={{ width: `${avgProgressPct}%` }}
                      />
                    </div>
                  </div>

                  {totalVal > 0 && (
                    <p className="text-[11px] font-mono-tabular text-slate-700 dark:text-slate-200">
                      {t(lang, 'මුළු අගය:', 'Total:', 'மொத்தம்:')} Rs. {totalVal.toLocaleString()}
                    </p>
                  )}

                  {visibleSubs.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {visibleSubs.slice(0, 4).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => onOpenSection(br.id, sub.id)}
                          className="px-2 py-0.5 rounded-md border text-[10px] font-semibold max-w-[140px] truncate bg-white dark:bg-slate-900 border-slate-300 dark:border-cyan-400/25 text-slate-900 dark:text-slate-100 hover:bg-purple-50 dark:hover:bg-slate-800 cursor-pointer"
                          title={sub.label}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-2 text-[10px] text-slate-700 dark:text-slate-300">
                  <button
                    type="button"
                    onClick={() => {
                      setDrilldownSearch('');
                      setDrilldownBranchId(br.id as BranchId);
                    }}
                    className="font-bold text-purple-800 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    {officers.length} {t(lang, 'නිලධාරීන් · විස්තර', 'officers · details', 'உத்தியோகத்தர்')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSection(br.id)}
                    className="font-bold px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-purple-50 cursor-pointer"
                  >
                    {t(lang, 'විවෘත කරන්න', 'Open', 'திற')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assigned Main Subject Sections Overview Grid */}
      {sectionCardsData.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {isExecutiveOversight
              ? t(lang, `සමාජ සේවා අංශයේ ප්‍රධාන විෂය කොටස් (${sectionCardsData.length})`, `All ${sectionCardsData.length} Social Services Subject Sections`, `அனைத்து ${sectionCardsData.length} பிரிவுகளும்`)
              : t(lang, 'ඔබට අදාළ සමාජ සේවා විෂය කොටස්', 'Your Assigned Social Services Sections', 'உங்களுக்கு ஒதுக்கப்பட்ட பிரிவுகள்')}
          </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sectionCardsData.map(({ sec, recordsCount, totalVal, officers, visibleSubs }) => (
            <div
              key={sec.id}
              className={`rounded-2xl p-4 border-2 ${sec.pastelBg} ${sec.pastelBorder} flex flex-col justify-between gap-3 transition-colors hover:border-purple-600`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSection(sec.id)}
                    className="flex-1 min-w-0 text-left font-bold text-sm text-emerald-950 dark:text-emerald-50 hover:underline leading-snug group"
                  >
                    <span>{getSectionLabel(sec, lang)}</span>
                    <ArrowRight className="w-3.5 h-3.5 inline-block ml-1.5 -mt-0.5 align-middle opacity-75 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <span className="font-mono-tabular text-xs font-extrabold text-emerald-950 dark:text-emerald-100 bg-white/80 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md shrink-0">
                    {recordsCount}
                  </span>
                </div>

                {totalVal > 0 && (
                  <p className="text-[11px] font-mono-tabular text-emerald-900/80 dark:text-emerald-200/85">
                    {t(lang, 'මුළු අගය:', 'Total Value:', 'மொத்த மதிப்பு:')} Rs. {totalVal.toLocaleString()}
                  </p>
                )}

                {visibleSubs.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {visibleSubs.slice(0, 6).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onOpenSection(sec.id, sub.id)}
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold max-w-[140px] truncate transition-colors ${
                          sub.isCustomSubSection
                            ? 'bg-sky-100/90 dark:bg-sky-900/60 border-sky-300 dark:border-sky-600 text-sky-950 dark:text-sky-100 hover:bg-sky-200'
                            : 'bg-white/85 dark:bg-emerald-950/65 border-emerald-900/12 dark:border-emerald-400/20 text-emerald-950 dark:text-emerald-100 hover:bg-white'
                        }`}
                        title={sub.label}
                      >
                        {sub.isCustomSubSection ? sub.label : sub.id}
                      </button>
                    ))}
                    {visibleSubs.length > 6 && (
                      <button
                        type="button"
                        onClick={() => onOpenSection(sec.id)}
                        className="px-2 py-0.5 text-[10px] font-semibold text-emerald-900 dark:text-emerald-200"
                      >
                        +{visibleSubs.length - 6} {t(lang, 'තවත්', 'more', 'மேலும்')}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Assigned Officers Mini Strip (Photo above Name) */}
              {officers.length > 0 && (
                <div className="pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15 flex flex-wrap gap-3">
                  {officers.slice(0, 3).map((off) => (
                    <div key={off.uid} className="flex flex-col items-start gap-1 max-w-[120px]">
                      {off.photoURL ? (
                        <img
                          src={off.photoURL}
                          alt={off.displayName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg object-cover border border-emerald-900/15"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-emerald-900/10 dark:bg-emerald-800/50 flex items-center justify-center text-emerald-800 dark:text-emerald-200">
                          <UserCheck className="w-4 h-4" />
                        </div>
                      )}
                      <span className="text-[10px] font-bold text-emerald-950 dark:text-emerald-50 truncate w-full">
                        {off.displayName}
                      </span>
                      <span className="text-[9px] text-emerald-900/70 dark:text-emerald-200/70 truncate w-full">
                        {off.designation}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        </div>
      )}

      {/* Enter My Progress Modal */}
      {showProgressModal && (
        <div className="fixed inset-0 z-50 bg-emerald-950/45 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleSaveProgress}
            className="glass-surface max-w-lg w-full rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <h3 className="font-bold text-base text-emerald-950 dark:text-emerald-50">
                {t(
                  lang,
                  'නිලධාරී කාර්ය සාධනය සහ ප්‍රගතිය ඇතුළත් කරන්න',
                  'Log Officer Performance & Work Progress',
                  'உத்தியோகத்தர் முன்னேற்றத்தைப் பதிவு செய்க'
                )}
              </h3>
              <button type="button" onClick={() => setShowProgressModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'ප්‍රධාන විෂය කොටස', 'Subject Section', 'பிரிவு')}
                </label>
                <select
                  value={pSectionId}
                  onChange={(e) => {
                    const sec = e.target.value as WorkspaceSectionId;
                    setPSectionId(sec);
                    setPSubSectionId('main');
                  }}
                  className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                >
                  {visibleBranches.length > 0 && (
                    <optgroup label={t(lang, 'ප්‍රධාන කාර්යාල අංශ (01–08)', 'Core DS Branches', 'பிரதான பிரிவுகள்')}>
                      {visibleBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {getSectionLabel(b, lang)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {visibleSections.length > 0 && (
                    <optgroup label={t(lang, 'සමාජ සේවා විෂය කොටස් (01–16)', 'Social Services Sections', 'சமூக சேவைப் பிரிவுகள்')}>
                      {visibleSections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {getSectionLabel(s, lang)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {modalSubSections.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                    {t(lang, 'උප කොටස', 'Sub-Section', 'துணைப் பிரிவு')}
                  </label>
                  <select
                    value={pSubSectionId}
                    onChange={(e) => setPSubSectionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
                  >
                    <option value="main">{t(lang, 'පොදු / සියල්ල', 'General', 'பொதுவானது')}</option>
                    {modalSubSections.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'වර්ෂය (Year)', 'Year', 'ஆண்டு')}
                </label>
                <input
                  type="text"
                  required
                  value={pYear}
                  onChange={(e) => setPYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'මාසය (Month)', 'Month', 'மாதம்')}
                </label>
                <select
                  value={pMonth}
                  onChange={(e) => {
                    const m = e.target.value;
                    setPMonth(m);
                    setPPeriodQuarter(deriveQuarterFromTextOrMonth(m));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'ප්‍රගති වර්ගය (වාර්ෂික / කාර්තු)', 'Report Type', 'வகை')}
                </label>
                <select
                  value={pPeriodType}
                  onChange={(e) => {
                    const v = e.target.value as 'annual' | 'quarterly' | 'monthly';
                    setPPeriodType(v);
                    if (v === 'annual') setPPeriodQuarter('ANNUAL');
                    else if (pPeriodQuarter === 'ANNUAL') setPPeriodQuarter(deriveQuarterFromTextOrMonth(pMonth));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-semibold"
                >
                  <option value="quarterly">{t(lang, 'කාර්තුමය (Quarterly)', 'Quarterly', 'காலாண்டு')}</option>
                  <option value="annual">{t(lang, 'වාර්ෂික (Annual)', 'Annual', 'வருடாந்தம்')}</option>
                  <option value="monthly">{t(lang, 'මාසික (Monthly)', 'Monthly', 'மாதாந்தம்')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'කාර්තුව (Q1-Q4)', 'Quarter', 'காலாண்டு')}
                </label>
                <select
                  value={pPeriodQuarter}
                  disabled={pPeriodType === 'annual'}
                  onChange={(e) => setPPeriodQuarter(e.target.value as ReportingPeriodScope)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-semibold disabled:opacity-50"
                >
                  {REPORTING_PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt[lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                {t(lang, 'කාර්යයේ නම / ඉලක්කය *', 'Task / Deliverable Title *', 'பணி தலைப்பு *')}
              </label>
              <input
                type="text"
                required
                value={pTaskTitle}
                onChange={(e) => setPTaskTitle(e.target.value)}
                placeholder={t(lang, 'උදා: දහම් පාසල් ගුරු දීමනා වාර්තා සැකසීම', 'e.g., Monthly allowance file processing', 'பணி விவரம்')}
                className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'ඉලක්කය (Target)', 'Target Qty', 'இலக்கு')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={pTarget}
                  onChange={(e) => setPTarget(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'සම්පූර්ණ කළ (Done)', 'Completed', 'முடிந்தது')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={pCompleted}
                  onChange={(e) => setPCompleted(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                </label>
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value as ProgressStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
                >
                  {Object.entries(PROGRESS_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v[lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                {t(lang, 'සටහන් / විස්තර', 'Remarks', 'குறிப்புகள்')}
              </label>
              <textarea
                rows={2}
                value={pRemarks}
                onChange={(e) => setPRemarks(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/80 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowProgressModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900/5 dark:bg-emerald-900/40"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
              </button>
              <button
                type="submit"
                disabled={savingProg}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800"
              >
                {savingProg
                  ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                  : t(lang, 'ප්‍රගතිය සුරකින්න', 'Submit Progress', 'முன்னேற்றத்தைச் சேமிக்கவும்')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Branch Drill-Down Modal (Officers Progress + Searchable Branch Records) */}
      {drilldownBranchId && (() => {
        const entry = branchCardsData.find((b) => b.br.id === drilldownBranchId);
        if (!entry) return null;
        const q = drilldownSearch.trim().toLowerCase();
        const filteredBranchRecs = entry.records.filter(
          (r) =>
            !q ||
            (r.titleOrName || '').toLowerCase().includes(q) ||
            (r.referenceNo || '').toLowerCase().includes(q) ||
            (r.nicOrRegNo || '').toLowerCase().includes(q) ||
            (r.submittedByName || '').toLowerCase().includes(q)
        );
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4 no-print">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 max-w-4xl w-full rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <span className="inline-block font-mono-tabular text-[10px] font-extrabold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900 text-purple-900 dark:text-purple-100 mb-1">
                    {entry.br.codeNumber}
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-950 dark:text-white">
                    {lang === 'si' ? entry.br.shortSi : lang === 'ta' ? entry.br.shortTa : entry.br.shortEn}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {t(lang, 'අංශයේ ප්‍රගතිය', 'Branch Progress', 'முன்னேற்றம்')}: <strong>{entry.avgProgressPct}%</strong> ·{' '}
                    {entry.officers.length} {t(lang, 'නිලධාරීන්', 'officers', 'உத்தியோகத்தர்கள்')} ·{' '}
                    {entry.recordsCount} {t(lang, 'වාර්තා', 'records', 'பதிவுகள்')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = entry.br.id;
                      setDrilldownBranchId(null);
                      onOpenSection(targetId);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-purple-700 text-white text-xs font-bold hover:bg-purple-800 cursor-pointer"
                  >
                    {t(lang, 'සම්පූර්ණ අංශය විවෘත කරන්න', 'Open Full Branch Workspace', 'முழுப் பிரிவைத் திற')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrilldownBranchId(null)}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Branch Officers Progress Strip */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t(lang, 'අංශයේ නිලධාරීන්ගේ ප්‍රගතිය', 'Officers in this Branch', 'பிரிவு உத்தியோகத்தர்கள்')}
                </h4>
                {entry.officers.length === 0 ? (
                  <p className="text-xs text-slate-500">{t(lang, 'නිලධාරීන් තවම පවරා නොමැත.', 'No active officers assigned.', 'உத்தியோகத்தர்கள் இல்லை.')}</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {entry.officers.map((off) => {
                      const offLogs = officerProgress.filter((p) => p.officerUid === off.uid);
                      const offPct =
                        offLogs.length > 0
                          ? Math.round(offLogs.reduce((acc, l) => acc + (l.progressPercent || 0), 0) / offLogs.length)
                          : 0;
                      const offRecsCount = entry.records.filter((r) => r.submittedByUid === off.uid).length;
                      return (
                        <button
                          key={off.uid}
                          type="button"
                          onClick={() => setDrilldownSearch(off.displayName)}
                          className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-purple-600 cursor-pointer space-y-1.5"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{off.displayName}</p>
                          <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate">{off.designation}</p>
                          <div className="flex items-center justify-between text-[10px] font-bold">
                            <span className="text-purple-700 dark:text-cyan-300 font-mono-tabular">{offPct}%</span>
                            <span className="text-slate-600 dark:text-slate-300">{offRecsCount} {t(lang, 'වාර්තා', 'records', 'பதிவுகள்')}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Searchable Branch Records */}
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={drilldownSearch}
                    onChange={(e) => setDrilldownSearch(e.target.value)}
                    placeholder={t(
                      lang,
                      'වාර්තා, NIC, නිලධාරී නම හෝ යොමු අංකය සොයන්න...',
                      'Search branch records, NIC, officer name, or reference...',
                      'பதிவுகள், NIC அல்லது பெயர் தேடுக...'
                    )}
                    className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
                  />
                </div>

                {filteredBranchRecs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {t(lang, 'වාර්තා හමු නොවීය.', 'No matching branch records found.', 'பதிவுகள் இல்லை.')}
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          <th className="py-2 px-3">{t(lang, 'යොමු අංකය', 'Ref No', 'இல.')}</th>
                          <th className="py-2 px-3">{t(lang, 'මාතෘකාව / නම', 'Title / Name', 'தலைப்பு')}</th>
                          <th className="py-2 px-3">{t(lang, 'නිලධාරියා', 'Officer', 'உத்தியோகத்தர்')}</th>
                          <th className="py-2 px-3">{t(lang, 'දිනය', 'Date', 'திகதி')}</th>
                          <th className="py-2 px-3">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredBranchRecs.slice(0, 40).map((r) => (
                          <tr key={r.id}>
                            <td className="py-2 px-3 font-mono-tabular">{r.referenceNo || '—'}</td>
                            <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{r.titleOrName}</td>
                            <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{r.submittedByName}</td>
                            <td className="py-2 px-3 font-mono-tabular text-slate-600 dark:text-slate-300">{r.recordDate}</td>
                            <td className="py-2 px-3 capitalize">{r.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {editingOfficer && canManageStaff && onUpdateStaff && (
        <OfficerAccessEditModal
          officer={editingOfficer}
          currentUserUid={currentUserUid}
          lang={lang}
          onClose={() => setEditingOfficer(null)}
          onSave={async (uid, updates) => {
            await onUpdateStaff(uid, updates);
            setEditingOfficer(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        lang={lang}
        title={t(lang, 'ප්‍රගති සටහන මකන්නද?', 'Delete Progress Entry?', 'பதிவை நீக்கவா?')}
        description={confirmDelete ? `${confirmDelete.taskTitle} (${confirmDelete.officerName})` : ''}
        confirmLabel={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
        variant="danger"
        loading={deleting}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setDeleting(true);
          try {
            await onDeleteProgress(confirmDelete);
            setConfirmDelete(null);
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
};
