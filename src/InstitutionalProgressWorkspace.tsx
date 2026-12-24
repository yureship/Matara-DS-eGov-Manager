import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Download,
  Filter,
  FolderKanban,
  Layers,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  AdminReportChapter,
  AppLanguage,
  GovernanceModuleId,
  GovernancePlanRecord,
  OfficerProgress,
  ProgressStatus,
  ReportingPeriodScope,
  SectionSchema,
  StaffMember,
} from '../types';
import { OfficerProgressInput } from '../services/firestoreService';
import {
  computeProgressPeriodMetrics,
  deriveQuarterFromTextOrMonth,
  REPORTING_PERIOD_OPTIONS,
} from '../utils/autoFillAndAiHelpers';
import { exportRowsToExcelXlsx } from '../utils/exportAndExcelUtils';
import { getSectionById } from '../utils/sriLankaUtils';
import { APP_STRINGS, t } from '../utils/i18n';
import { SriLankaEmblem } from './SriLankaEmblem';
import { ConfirmDialog } from './ConfirmDialog';

interface InstitutionalProgressWorkspaceProps {
  currentUserUid: string;
  currentOfficerName: string;
  currentOfficerDesignation: string;
  currentOfficerRole: string;
  isExecutiveOversight: boolean;
  staffMembers: StaffMember[];
  governancePlans: GovernancePlanRecord[];
  adminReportChapters: AdminReportChapter[];
  officerProgress: OfficerProgress[];
  sectionSchemas: Record<string, SectionSchema>;
  lang: AppLanguage;
  onOpenGovernanceView?: (view: any) => void;
  onCreateProgress: (input: OfficerProgressInput) => Promise<void>;
  onUpdateProgressStatus: (
    id: string,
    status: ProgressStatus,
    completedCount: number,
    targetCount: number
  ) => Promise<void>;
  onDeleteProgress: (item: OfficerProgress) => Promise<void>;
}

const PLAN_YEAR_OPTIONS = ['2026', '2025', '2024', '2027'];

const DS_DIVISIONS = [
  '01. ආයතන අංශය (Establishments)',
  '02. ගිණුම් අංශය (Accounts & Finance)',
  '03. ලියාපදිංචි අංශය (Registrar of Persons)',
  '04. සැලසුම් අංශය (Planning Division)',
  '05. සමෘද්ධි අංශය (Samurdhi Division)',
  '06. ඉඩම් අංශය (Land Division)',
  '07. සංවර්ධන අංශය (Development Division)',
  '08. විෂය අංශ 18 (General Subjects)',
  '09. සමාජ සේවා අංශය (Social Services)',
];

const PROGRESS_STATUS_LABELS: Record<
  ProgressStatus,
  { si: string; en: string; ta: string; cls: string }
> = {
  not_started: {
    si: 'ආරම්භ කර නැත',
    en: 'Not Started',
    ta: 'தொடங்கவில்லை',
    cls: 'text-slate-600 dark:text-slate-300',
  },
  in_progress: {
    si: 'ක්‍රියාත්මක වෙමින්',
    en: 'In Progress',
    ta: 'செயற்பாட்டில்',
    cls: 'text-sky-700 dark:text-sky-300 font-semibold',
  },
  completed: {
    si: 'සම්පූර්ණයි',
    en: 'Completed',
    ta: 'நிறைவு',
    cls: 'text-emerald-700 dark:text-emerald-300 font-bold',
  },
  delayed: {
    si: 'ප්‍රමාද වී ඇත',
    en: 'Delayed',
    ta: 'தாமதம்',
    cls: 'text-rose-700 dark:text-rose-300 font-semibold',
  },
};

export const InstitutionalProgressWorkspace: React.FC<InstitutionalProgressWorkspaceProps> = ({
  currentUserUid,
  currentOfficerName,
  currentOfficerDesignation,
  currentOfficerRole,
  isExecutiveOversight,
  staffMembers,
  governancePlans,
  adminReportChapters,
  officerProgress,
  sectionSchemas,
  lang,
  onOpenGovernanceView,
  onCreateProgress,
  onUpdateProgressStatus,
  onDeleteProgress,
}) => {
  const [selectedYear, setSelectedYear] = useState<string>('2026');
  const [selectedDivision, setSelectedDivision] = useState<string>('ALL');
  const [selectedPeriodScope, setSelectedPeriodScope] = useState<'ALL' | ReportingPeriodScope>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showPrintView, setShowPrintView] = useState<boolean>(false);
  const [showLogModal, setShowLogModal] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<OfficerProgress | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // New Progress Form State
  const [formTask, setFormTask] = useState('');
  const [formSection, setFormSection] = useState('04');
  const [formSubSection, setFormSubSection] = useState('main');
  const [formYear, setFormYear] = useState('2026');
  const [formMonth, setFormMonth] = useState('03');
  const [formPeriodType, setFormPeriodType] = useState<'annual' | 'quarterly'>('quarterly');
  const [formPeriodQuarter, setFormPeriodQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q1');
  const [formTargetCount, setFormTargetCount] = useState('10');
  const [formCompletedCount, setFormCompletedCount] = useState('0');
  const [formStatus, setFormStatus] = useState<ProgressStatus>('in_progress');
  const [formRemarks, setFormRemarks] = useState('');

  // Year filtered plans and logs
  const yearPlans = useMemo(() => {
    return governancePlans.filter((p) => {
      if (selectedYear !== 'ALL' && p.planYear !== selectedYear) return false;
      if (selectedDivision !== 'ALL' && !p.divisionName.toLowerCase().includes(selectedDivision.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [governancePlans, selectedYear, selectedDivision]);

  // Period Buckets computed from both officer logs and plans
  const periodMetrics = useMemo(() => {
    return computeProgressPeriodMetrics(officerProgress, yearPlans, selectedYear);
  }, [officerProgress, yearPlans, selectedYear]);

  // Overall logs filtered
  const filteredLogs = useMemo(() => {
    return officerProgress.filter((item) => {
      if (selectedYear !== 'ALL' && item.periodYear !== selectedYear) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;

      // Period Scope filter
      if (selectedPeriodScope !== 'ALL') {
        if (selectedPeriodScope === 'ANNUAL') {
          if (item.periodType !== 'annual') return false;
        } else {
          const itemQ = deriveQuarterFromTextOrMonth(item.periodMonth, item.periodQuarter);
          if (itemQ !== selectedPeriodScope) return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${item.taskTitle} ${item.officerName} ${item.officerDesignation} ${item.remarks || ''} ${item.sectionId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [officerProgress, selectedYear, statusFilter, selectedPeriodScope, searchQuery]);

  // Cross-Plan Summaries
  const planStats = useMemo(() => {
    const hr = yearPlans.filter((p) => p.moduleId.startsWith('hr_plan_'));
    const strat = yearPlans.filter((p) => p.moduleId === 'strategic_plan');
    const act = yearPlans.filter((p) => p.moduleId === 'action_plan');
    const activity = yearPlans.filter((p) => p.moduleId === 'activity_plan');
    const proc = yearPlans.filter((p) => p.moduleId === 'procurement_plan');
    const adminChapters = adminReportChapters.filter(
      (c) => selectedYear === 'ALL' || c.reportYear === selectedYear
    );
    const adminCompiled = adminChapters.filter(
      (c) => c.status === 'submitted' || c.status === 'compiled' || c.status === 'final'
    );

    const calcAvgProgress = (list: GovernancePlanRecord[]) => {
      if (list.length === 0) return 0;
      let sum = 0;
      let count = 0;
      for (const item of list) {
        const raw = item.fields?.progressPct || item.fields?.completionPct || item.fields?.progress;
        if (raw) {
          const num = Number(String(raw).replace('%', ''));
          if (Number.isFinite(num)) {
            sum += Math.min(100, Math.max(0, num));
            count++;
          }
        }
      }
      return count > 0 ? Math.round(sum / count) : 0;
    };

    return {
      hrCount: hr.length,
      hrProgress: calcAvgProgress(hr),
      stratCount: strat.length,
      stratProgress: calcAvgProgress(strat),
      actCount: act.length,
      actProgress: calcAvgProgress(act),
      activityCount: activity.length,
      activityProgress: calcAvgProgress(activity),
      procCount: proc.length,
      procProgress: calcAvgProgress(proc),
      adminTotal: adminChapters.length,
      adminCompiled: adminCompiled.length,
    };
  }, [yearPlans, adminReportChapters, selectedYear]);

  // Handle Export Excel
  const handleExportExcel = () => {
    exportRowsToExcelXlsx({
      filename: `Matara_DS_Institutional_Progress_${selectedYear}_${selectedPeriodScope}`,
      sheetName: 'Progress',
      headers: [
        'No',
        'Officer',
        'Designation',
        'Section',
        'Year',
        'Month',
        'PeriodType',
        'Quarter',
        'Task',
        'TargetCount',
        'CompletedCount',
        'ProgressPercent',
        'Status',
        'Remarks',
      ],
      rows: filteredLogs.map((item, idx) => [
        idx + 1,
        item.officerName,
        item.officerDesignation,
        item.sectionId,
        item.periodYear,
        item.periodMonth,
        item.periodType || 'monthly',
        item.periodQuarter || deriveQuarterFromTextOrMonth(item.periodMonth),
        item.taskTitle,
        item.targetCount,
        item.completedCount,
        `${item.progressPercent}%`,
        item.status,
        item.remarks || '',
      ]),
    });
  };

  // Submit New Progress Log
  const handleCreateProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const task = formTask.trim();
    if (!task) return;
    setBusy(true);
    try {
      const target = Math.max(1, Number(formTargetCount) || 1);
      const completed = Math.max(0, Number(formCompletedCount) || 0);
      const pct = Math.min(100, Math.round((completed / target) * 100));

      await onCreateProgress({
        sectionId: formSection,
        subSectionId: formSubSection,
        periodYear: formYear,
        periodMonth: formMonth,
        periodType: formPeriodType,
        periodQuarter: formPeriodQuarter,
        taskTitle: task,
        targetCount: target,
        completedCount: completed,
        status: formStatus,
        remarks: formRemarks.trim(),
        recordDate: new Date().toISOString().slice(0, 10),
      });

      setShowLogModal(false);
      setFormTask('');
      setFormRemarks('');
      setToast({
        type: 'ok',
        text: t(lang, 'ප්‍රගති සටහන සාර්ථකව ඇතුළත් කරන ලදී.', 'Progress entry saved successfully.', 'முன்னேற்றப் பதிவு சேமிக்கப்பட்டது.'),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save progress.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={showPrintView ? 'no-print space-y-6' : 'space-y-6'}>
        {/* Workspace Header Card */}
        <div className="rounded-2xl p-5 border border-purple-300/40 dark:border-purple-800/40 bg-gradient-to-br from-purple-500/10 via-indigo-500/5 to-emerald-500/10 dark:from-purple-950/40 dark:via-indigo-950/20 dark:to-emerald-950/30 shadow-sm space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-purple-900/80 dark:text-purple-200">
                <TrendingUp className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>{APP_STRINGS.nav.institutionalPlansGroup[lang]}</span>
              </div>
              <h2 className="text-lg sm:text-2xl font-extrabold text-slate-950 dark:text-white">
                {t(
                  lang,
                  'වාර්ෂික හා කාර්තු ප්‍රගති සමාලෝචනය',
                  'Annual & Quarterly Progress Monitoring',
                  'வருடாந்திர & காலாண்டு முன்னேற்றக் கண்காணிப்பு'
                )}
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-300 max-w-3xl">
                {t(
                  lang,
                  'මානව සම්පත්, උපායමාර්ගික, වාර්ෂික ක්‍රියාකාරී, ක්‍රියාකාරකම් හා ප්‍රසම්පාදන සැලසුම් වල කාර්තු (Q1, Q2, Q3, Q4) හා වාර්ෂික කාර්යසාධන ප්‍රගතිය වෙනම සමාලෝචනය කිරීම.',
                  'Monitoring physical and financial progress across all institutional plans (HR, Strategic, Action, Activity, Procurement) with separate Annual and Q1-Q4 quarterly breakdowns.',
                  'அனைத்து நிறுவனத் திட்டங்களின் முன்னேற்றக் கண்காணிப்பு.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPrintView(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white hover:bg-white cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t(lang, 'PDF මුද්‍රණය (A4)', 'Print / PDF', 'அச்சிடு / PDF')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-white cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLogModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'නව ප්‍රගති සටහනක් (Log Progress)', 'Log Progress Entry', 'புதிய பதிவு')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Separate Annual vs Quarterly Progress Filter Strip (Image 2 - Dedicated to Progress) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
            <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px] text-purple-900 dark:text-purple-300">
              <Calendar className="w-3.5 h-3.5" />
              {t(lang, 'කාලසීමාව අනුව පෙරීම (Period Filter)', 'Filter by Period Scope', 'கால வடிப்பான்')}
            </span>
            <span className="text-[11px] text-slate-500 font-normal">
              {t(lang, 'කාර්තුවක් තේරීමෙන් අදාළ ප්‍රගති සටහන් පමණක් පෙන්වයි', 'Click a period card to filter logs', 'வடிகட்ட கிளிக் செய்க')}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedPeriodScope('ALL')}
              className={`rounded-2xl p-3.5 border text-left transition-all cursor-pointer shadow-xs ${
                selectedPeriodScope === 'ALL'
                  ? 'bg-purple-800 text-white border-purple-800 ring-2 ring-purple-400'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white hover:border-purple-400'
              }`}
            >
              <p className="text-[10px] font-bold uppercase opacity-80">
                {t(lang, 'සියලුම කාලසීමා', 'All Periods', 'அனைத்தும்')}
              </p>
              <p className="text-xl font-extrabold font-mono-tabular mt-1">{filteredLogs.length}</p>
              <p className="text-[10px] mt-0.5 opacity-75">{t(lang, 'ප්‍රගති සටහන්', 'Progress Logs', 'பதிவுகள்')}</p>
            </button>

            {REPORTING_PERIOD_OPTIONS.map((opt) => {
              const bucket = periodMetrics[opt.id];
              const active = selectedPeriodScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedPeriodScope(opt.id)}
                  className={`rounded-2xl p-3.5 border text-left transition-all cursor-pointer shadow-xs ${
                    active
                      ? 'bg-purple-700 text-white border-purple-700 ring-2 ring-purple-300'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white hover:border-purple-400'
                  }`}
                >
                  <p className="text-[10px] font-bold truncate">
                    {opt[lang]}
                  </p>
                  <div className="flex items-baseline justify-between gap-1 mt-1">
                    <span className="text-xl font-extrabold font-mono-tabular">
                      {bucket.avgPercent}%
                    </span>
                    <span className={`text-[10px] font-mono-tabular font-bold ${active ? 'text-white/90' : 'text-purple-700 dark:text-purple-300'}`}>
                      {bucket.completedSum}/{bucket.targetSum}
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${active ? 'bg-white' : 'bg-purple-600 dark:bg-purple-400'}`}
                      style={{ width: `${Math.min(100, bucket.avgPercent)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cross-Plan Execution Overview Strip */}
        <div className="space-y-2">
          <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px] font-bold text-slate-700 dark:text-slate-300">
            <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            {t(lang, 'ආයතනික සැලසුම් 05 හි කාර්ය සාධන සාරාංශය (Plans Execution Status)', 'Institutional Plans Status', 'திட்டங்களின் முன்னேற்ற நிலை')}
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              {
                id: 'hr_plan',
                title: APP_STRINGS.nav.hrPlan[lang],
                icon: ClipboardCheck,
                count: planStats.hrCount,
                pct: planStats.hrProgress,
                note: t(lang, 'කාඩර් හා හිඟ පුරප්පාඩු', 'Cadre & Gaps', 'பணியாளர் நிலை'),
              },
              {
                id: 'strategic_plan',
                title: APP_STRINGS.nav.strategicPlan[lang],
                icon: Compass,
                count: planStats.stratCount,
                pct: planStats.stratProgress,
                note: t(lang, 'පස් අවුරුදු KPI ඉලක්ක', '5-Yr KPIs', 'இலக்குகள்'),
              },
              {
                id: 'action_plan',
                title: APP_STRINGS.nav.actionPlan[lang],
                icon: FolderKanban,
                count: planStats.actCount,
                pct: planStats.actProgress,
                note: t(lang, 'වාර්ෂික ක්‍රියාකාරකම්', 'Annual Actions', 'செயல்கள்'),
              },
              {
                id: 'activity_plan',
                title: APP_STRINGS.nav.activityPlan[lang],
                icon: ClipboardList,
                count: planStats.activityCount,
                pct: planStats.activityProgress,
                note: t(lang, 'ක්ෂේත්‍ර වැඩසටහන්', 'Field Schedule', 'களப்பணிகள்'),
              },
              {
                id: 'procurement_plan',
                title: APP_STRINGS.nav.procurementPlan[lang],
                icon: ShoppingCart,
                count: planStats.procCount,
                pct: planStats.procProgress,
                note: t(lang, 'භාණ්ඩ හා සේවා මිලදී ගැනීම්', 'Goods & Works', 'கொள்முதல்'),
              },
              {
                id: 'admin_report',
                title: APP_STRINGS.nav.adminReport[lang],
                icon: BookOpen,
                count: `${planStats.adminCompiled}/16`,
                pct: Math.round((planStats.adminCompiled / 16) * 100),
                note: t(lang, 'පරිච්ඡේද 16 සම්පාදනය', '16 Chapters Compiled', 'அறிக்கை'),
              },
            ].map((p) => {
              const IconComp = p.icon;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      <IconComp className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{p.title}</span>
                    </div>
                    {typeof p.count === 'number' ? (
                      <span className="text-[11px] font-mono-tabular px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {p.count}
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono-tabular px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 font-bold">
                        {p.count}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-[10px] text-slate-500 truncate">{p.note}</span>
                      <span className="font-bold font-mono-tabular text-purple-700 dark:text-purple-300">
                        {p.pct}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-purple-600 to-indigo-600 rounded-full"
                        style={{ width: `${Math.min(100, p.pct)}%` }}
                      />
                    </div>
                  </div>

                  {onOpenGovernanceView && (
                    <button
                      type="button"
                      onClick={() => onOpenGovernanceView(p.id)}
                      className="inline-flex items-center justify-between w-full pt-1.5 text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:text-purple-900 dark:hover:text-purple-100 cursor-pointer border-t border-slate-100 dark:border-slate-800"
                    >
                      <span>{t(lang, 'සැලැස්ම බලන්න', 'Open Plan', 'திற')}</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <select
              aria-label="Year Filter"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white font-mono-tabular"
            >
              <option value="ALL">{t(lang, 'සියලු වර්ෂ', 'All Years', 'அனைத்து ஆண்டுகள்')}</option>
              {PLAN_YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              aria-label="Division Filter"
              value={selectedDivision}
              onChange={(e) => setSelectedDivision(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white max-w-[230px]"
            >
              <option value="ALL">{t(lang, 'සියලුම අංශ', 'All Divisions', 'அனைத்து பிரிவுகள்')}</option>
              {DS_DIVISIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Status Filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="ALL">{t(lang, 'සියලු තත්ත්ව (Status)', 'All Statuses', 'அனைத்து நிலைகளும்')}</option>
              <option value="in_progress">{t(lang, 'ක්‍රියාත්මක වෙමින්', 'In Progress', 'செயற்பாட்டில்')}</option>
              <option value="completed">{t(lang, 'සම්පූර්ණයි', 'Completed', 'நிறைவு')}</option>
              <option value="delayed">{t(lang, 'ප්‍රමාද වී ඇත', 'Delayed', 'தாமதம்')}</option>
              <option value="not_started">{t(lang, 'ආරම්භ කර නැත', 'Not Started', 'தொடங்கவில்லை')}</option>
            </select>

            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, 'නිලධාරී, කාර්යය, අංශය සොයන්න...', 'Search officer, task, section...', 'தேடு...')}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Toast */}
        {toast && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
              toast.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/75 border border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
                : 'bg-rose-50 dark:bg-rose-950/75 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Officer Progress Logs Table */}
        <div className="glass-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {t(lang, 'නිලධාරී කාර්ය සාධන හා ප්‍රගති සටහන් ලේඛනය', 'Officer Performance & Progress Logs', 'முன்னேற்றப் பதிவுகள்')}
              </h3>
              <p className="text-[11px] text-slate-500">
                {t(
                  lang,
                  `තෝරාගත් පෙරීම අනුව සටහන් ${filteredLogs.length}ක් හමුවිය.`,
                  `Found ${filteredLogs.length} entries for current period.`,
                  `${filteredLogs.length} பதிவுகள்.`
                )}
              </p>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <Award className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  lang,
                  'මෙම කාලසීමාව සඳහා ප්‍රගති සටහන් ඇතුළත් කර නොමැත. ඉහත "+ නව ප්‍රගති සටහනක්" බොත්තමෙන් කාර්ය සාධනය එක් කරන්න.',
                  'No progress logs found for this period. Click "+ Log Progress Entry" above to add.',
                  'முன்னேற்றப் பதிவுகள் எதுவும் இல்லை.'
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-3 font-semibold">{t(lang, 'නිලධාරියා', 'Officer', 'உத்தியோகத்தர்')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t(lang, 'අංශය / කාලසීමාව', 'Section / Period', 'பிரிவு / காலம்')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t(lang, 'කාර්යය හා සටහන', 'Task & Remarks', 'பணி')}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{t(lang, 'ඉලක්කය හා ප්‍රගතිය', 'Target & Progress', 'முன்னேற்றம்')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{t(lang, 'ක්‍රියාකාරකම්', 'Actions', 'செயல்கள்')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLogs.map((item) => {
                    const isMine = item.officerUid === currentUserUid;
                    const canEditItem = isMine || isExecutiveOversight;
                    const secObj = getSectionById(item.sectionId, sectionSchemas);
                    const stInfo = PROGRESS_STATUS_LABELS[item.status] || PROGRESS_STATUS_LABELS.in_progress;
                    const derivedQ = deriveQuarterFromTextOrMonth(item.periodMonth, item.periodQuarter);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-900 dark:text-white">{item.officerName}</p>
                          <p className="text-[11px] text-slate-500 truncate max-w-xs">{item.officerDesignation}</p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {secObj.id}. {lang === 'si' ? secObj.shortSi : lang === 'ta' ? secObj.shortTa : secObj.shortEn}
                          </p>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <span className="text-[11px] font-mono-tabular text-slate-500">
                              {item.periodYear}-{item.periodMonth}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 text-[10px] font-bold font-mono-tabular">
                              {item.periodType === 'annual' ? 'ANNUAL' : derivedQ}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          <p className="font-semibold text-slate-900 dark:text-white">{item.taskTitle}</p>
                          {item.remarks && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                              {item.remarks}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular">
                          <span className="font-extrabold text-sm text-purple-700 dark:text-purple-300">
                            {item.progressPercent}%
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {item.completedCount} / {item.targetCount}
                          </span>
                          <div className="w-24 bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-1 ml-auto overflow-hidden">
                            <div
                              className="h-full bg-purple-600 rounded-full"
                              style={{ width: `${Math.min(100, item.progressPercent)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${stInfo.cls}`}>
                            {stInfo[lang]}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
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
                                  className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
                                  title={t(lang, 'සම්පූර්ණ ලෙස ලකුණු කරන්න', 'Mark Completed', 'நிறைவு')}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(item)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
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
      </div>

      {/* Log Progress Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm no-print">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-lg p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-purple-600" />
                  <span>{t(lang, 'නව ප්‍රගති සටහනක් එක් කරන්න', 'Log Progress Entry', 'புதிய பதிவு')}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  {currentOfficerName} · {currentOfficerDesignation}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLogModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProgressSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'කාර්යයේ නම / වැඩසටහන *', 'Task / Program Title *', 'பணிப் பெயர் *')}
                </label>
                <input
                  type="text"
                  required
                  value={formTask}
                  onChange={(e) => setFormTask(e.target.value)}
                  placeholder={t(
                    lang,
                    'උදා: 1 වන කාර්තුවේ ක්ෂේත්‍ර චාරිකා 10ක් සම්පූර්ණ කිරීම',
                    'e.g. Complete 10 field visits in Q1',
                    'எ.கா: களப் பணி'
                  )}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'අංශය (Section) *', 'Section *', 'பிரிவு *')}
                  </label>
                  <select
                    value={formSection}
                    onChange={(e) => setFormSection(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="01">01. ආයතන අංශය</option>
                    <option value="02">02. ගිණුම් අංශය</option>
                    <option value="03">03. රෙජිස්ට්‍රාර් අංශය</option>
                    <option value="04">04. සැලසුම් අංශය</option>
                    <option value="05">05. සමෘද්ධි අංශය</option>
                    <option value="06">06. ඉඩම් අංශය</option>
                    <option value="07">07. සංවර්ධන අංශය</option>
                    <option value="08">08. පොදු විෂයයන්</option>
                    <option value="09">09. සමාජ සේවා අංශය</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'වර්ෂය (Year)', 'Year', 'ஆண்டு')}
                  </label>
                  <select
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono-tabular"
                  >
                    {PLAN_YEAR_OPTIONS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'කාල සීමා වර්ගය', 'Period Type', 'வகை')}
                  </label>
                  <select
                    value={formPeriodType}
                    onChange={(e) => setFormPeriodType(e.target.value as 'annual' | 'quarterly')}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="quarterly">{t(lang, 'කාර්තුමය (Quarterly)', 'Quarterly', 'காலாண்டு')}</option>
                    <option value="annual">{t(lang, 'වාර්ෂික (Annual)', 'Annual', 'வருடாந்திர')}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {formPeriodType === 'annual' ? t(lang, 'කාලසීමාව', 'Period', 'காலம்') : t(lang, 'කාර්තුව (Quarter)', 'Quarter', 'காலாண்டு')}
                  </label>
                  {formPeriodType === 'annual' ? (
                    <input
                      type="text"
                      disabled
                      value="වාර්ෂික (ANNUAL)"
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 text-xs text-slate-500 font-semibold"
                    />
                  ) : (
                    <select
                      value={formPeriodQuarter}
                      onChange={(e) => setFormPeriodQuarter(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4')}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-bold text-purple-700 dark:text-purple-300"
                    >
                      <option value="Q1">Q1 (1 වන කාර්තුව: ජන-මාර්)</option>
                      <option value="Q2">Q2 (2 වන කාර්තුව: අප්‍රේ-ජූනි)</option>
                      <option value="Q3">Q3 (3 වන කාර්තුව: ජූලි-සැප්)</option>
                      <option value="Q4">Q4 (4 වන කාර්තුව: ඔක්-දෙසැ)</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'ඉලක්කය (Target) *', 'Target *', 'இலக்கு *')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formTargetCount}
                    onChange={(e) => setFormTargetCount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-tabular font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'සම්පූර්ණ කළ (Done)', 'Completed', 'நிறைவு')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formCompletedCount}
                    onChange={(e) => setFormCompletedCount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-tabular font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as ProgressStatus)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="delayed">Delayed</option>
                    <option value="not_started">Not Started</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'විස්තර / සටහන්', 'Remarks / Details', 'குறிப்புகள்')}
                </label>
                <textarea
                  rows={2}
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  placeholder={t(lang, 'ප්‍රගතිය හෝ අවහිරතා පිළිබඳ සටහන්...', 'Progress details...', 'விவரங்கள்...')}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {busy ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'ප්‍රගතිය සුරකින්න', 'Save Progress', 'சேமி')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <ConfirmDialog
          open={Boolean(confirmDelete)}
          lang={lang}
          title={t(lang, 'ප්‍රගති සටහන මකන්නද?', 'Delete Progress Entry?', 'பதிவை நீக்கவா?')}
          description={t(
            lang,
            `"${confirmDelete.taskTitle}" (${confirmDelete.periodYear} ${confirmDelete.periodQuarter || confirmDelete.periodMonth}) ප්‍රගති සටහන ස්ථිරවම මැකීමට අවශ්‍ය බව තහවුරු කරන්න.`,
            `Confirm permanent deletion of "${confirmDelete.taskTitle}".`,
            `பதிவை நிரந்தரமாக நீக்க உறுதிப்படுத்தவும்.`
          )}
          confirmLabel={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
          cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
          variant="danger"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            const target = confirmDelete;
            setConfirmDelete(null);
            await onDeleteProgress(target);
            setToast({
              type: 'ok',
              text: t(lang, 'ප්‍රගති සටහන ඉවත් කරන ලදී.', 'Progress entry removed.', 'பதிவு நீக்கப்பட்டது.'),
            });
          }}
        />
      )}

      {/* Printable Report View (A4) */}
      {showPrintView && (
        <section className="print-report-sheet p-6 sm:p-10 space-y-6 bg-white text-black min-h-screen">
          <div className="flex items-center justify-between no-print pb-4 border-b">
            <span className="text-sm font-bold text-slate-700">
              {t(lang, 'මුද්‍රණ පූර්ව දර්ශනය (A4)', 'Print Preview (A4)', 'அச்சு முன்னோட்டம்')}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-purple-700 text-white font-bold text-xs"
              >
                {t(lang, 'මුද්‍රණය කරන්න (Print)', 'Print', 'அச்சிடு')}
              </button>
              <button
                type="button"
                onClick={() => setShowPrintView(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-xs"
              >
                {t(lang, 'වසන්න', 'Close', 'மூடு')}
              </button>
            </div>
          </div>

          <div className="text-center space-y-1 border-b-2 border-black pb-4">
            <SriLankaEmblem className="w-12 h-12 mx-auto" />
            <h1 className="text-base font-extrabold tracking-wide uppercase">
              මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය
            </h1>
            <h2 className="text-sm font-bold">
              ආයතනික සැලසුම් වාර්ෂික හා කාර්තු ප්‍රගති සමාලෝචන වාර්තාව — {selectedYear} ({selectedPeriodScope})
            </h2>
            <p className="text-[11px] text-slate-600">
              වාර්තාව මුද්‍රණය කළ දිනය: {new Date().toISOString().slice(0, 10)}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-bold text-xs uppercase underline">1. සැලසුම් ක්‍රියාත්මක වීමේ සමස්ත ප්‍රගතිය</h3>
            <div className="grid grid-cols-3 gap-3 text-xs border p-3 rounded">
              <div>
                <p className="font-bold">මානව සම්පත් (HR Plan):</p>
                <p>{planStats.hrProgress}% (අංශ වාර්තා {planStats.hrCount})</p>
              </div>
              <div>
                <p className="font-bold">උපායමාර්ගික (Strategic):</p>
                <p>{planStats.stratProgress}% (KPIs {planStats.stratCount})</p>
              </div>
              <div>
                <p className="font-bold">වාර්ෂික ක්‍රියාකාරී (Action Plan):</p>
                <p>{planStats.actProgress}% (ක්‍රියාකාරකම් {planStats.actCount})</p>
              </div>
              <div>
                <p className="font-bold">ක්‍රියාකාරකම් සැලැස්ම (Activity):</p>
                <p>{planStats.activityProgress}% (වැඩසටහන් {planStats.activityCount})</p>
              </div>
              <div>
                <p className="font-bold">ප්‍රසම්පාදන (Procurement):</p>
                <p>{planStats.procProgress}% (මිලදී ගැනීම් {planStats.procCount})</p>
              </div>
              <div>
                <p className="font-bold">පාලන වාර්තාව (Admin Report):</p>
                <p>{planStats.adminCompiled}/16 පරිච්ඡේද</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-bold text-xs uppercase underline">2. නිලධාරී ප්‍රගති සටහන් විස්තරය</h3>
            <table className="w-full text-left border-collapse text-[11px] border border-black">
              <thead>
                <tr className="bg-slate-100 border-b border-black">
                  <th className="p-2 border-r border-black">අංකය</th>
                  <th className="p-2 border-r border-black">නිලධාරියා</th>
                  <th className="p-2 border-r border-black">අංශය / කාලය</th>
                  <th className="p-2 border-r border-black">කාර්යය හා සටහන</th>
                  <th className="p-2 border-r border-black text-right">ඉලක්කය</th>
                  <th className="p-2 border-r border-black text-right">සම්පූර්ණ</th>
                  <th className="p-2 border-r border-black text-right">%</th>
                  <th className="p-2">තත්ත්වය</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((item, idx) => (
                  <tr key={item.id} className="border-b border-black">
                    <td className="p-2 border-r border-black">{idx + 1}</td>
                    <td className="p-2 border-r border-black font-semibold">{item.officerName}</td>
                    <td className="p-2 border-r border-black">
                      {item.sectionId} ({item.periodType === 'annual' ? 'ANNUAL' : item.periodQuarter || item.periodMonth})
                    </td>
                    <td className="p-2 border-r border-black">{item.taskTitle}</td>
                    <td className="p-2 border-r border-black text-right">{item.targetCount}</td>
                    <td className="p-2 border-r border-black text-right">{item.completedCount}</td>
                    <td className="p-2 border-r border-black text-right font-bold">{item.progressPercent}%</td>
                    <td className="p-2 font-semibold">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-16 grid grid-cols-3 gap-6 text-xs text-center">
            <div>
              <p className="border-t border-black pt-1 font-semibold">සකස් කළ විෂය නිලධාරී</p>
            </div>
            <div>
              <p className="border-t border-black pt-1 font-semibold">අංශ ප්‍රධානී / සහකාර අධ්‍යක්ෂ</p>
            </div>
            <div>
              <p className="border-t border-black pt-1 font-semibold">ප්‍රාදේශීය ලේකම්</p>
            </div>
          </div>
        </section>
      )}
    </>
  );
};
