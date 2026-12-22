import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  Mail,
  Send,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AppLanguage,
  BranchId,
  GovernancePlanRecord,
  SectionId,
  StaffMember,
} from '../types';
import type { DashboardLeaveAlertItem } from '../services/firestoreService';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';

interface DashboardActionAlertsPanelProps {
  currentUserUid: string;
  currentOfficerRole: string;
  currentOfficerDivision: string;
  isExecutiveOversight: boolean;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  assignedBranches: BranchId[];
  assignedSections: SectionId[];
  staffMembers: StaffMember[];
  governancePlans: GovernancePlanRecord[];
  leaveAlerts: DashboardLeaveAlertItem[];
  lang: AppLanguage;
  onOpenLeave: () => void;
  onOpenPostMail: () => void;
}

type PostModeKey = 'Post' | 'Registered Post' | 'Email' | 'Fax' | 'By Hand' | 'Courier';

const POST_MODES: PostModeKey[] = [
  'Registered Post',
  'Post',
  'Email',
  'Fax',
  'By Hand',
  'Courier',
];

const POST_MODE_META: Record<
  PostModeKey,
  { si: string; en: string; ta: string; badgeCls: string }
> = {
  'Registered Post': {
    si: 'ලියාපදිංචි තැපැල්',
    en: 'Registered Post',
    ta: 'பதிவுத் தபால்',
    badgeCls:
      'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  },
  Post: {
    si: 'සාමාන්‍ය තැපැල්',
    en: 'Post',
    ta: 'தபால்',
    badgeCls:
      'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700',
  },
  Email: {
    si: 'විද්‍යුත් තැපැල් (Email)',
    en: 'Email',
    ta: 'மின்னஞ்சல்',
    badgeCls:
      'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700',
  },
  Fax: {
    si: 'ෆැක්ස් (Fax)',
    en: 'Fax',
    ta: 'தொலைநகல்',
    badgeCls:
      'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
  },
  'By Hand': {
    si: 'අතින් භාරදුන්',
    en: 'By Hand',
    ta: 'கையால்',
    badgeCls:
      'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700',
  },
  Courier: {
    si: 'කුරියර් (Courier)',
    en: 'Courier',
    ta: 'கூரியர்',
    badgeCls:
      'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/70 dark:text-purple-200 dark:border-purple-700',
  },
};

function normalizePostMode(raw?: string): PostModeKey {
  const v = (raw || '').trim();
  if (POST_MODES.includes(v as PostModeKey)) return v as PostModeKey;
  const low = v.toLowerCase();
  if (low.includes('register')) return 'Registered Post';
  if (low.includes('email') || low.includes('mail')) return 'Email';
  if (low.includes('fax')) return 'Fax';
  if (low.includes('hand')) return 'By Hand';
  if (low.includes('courier') || low.includes('speed')) return 'Courier';
  return 'Post';
}

function getPostStatusLabel(r: GovernancePlanRecord): string {
  const raw = (r.fields?.mailStatus || r.fields?.officerActionStatus || '').trim();
  if (
    raw === 'Pending Receipt' ||
    raw === 'Assigned' ||
    raw === 'Action Taken' ||
    raw === 'Processed' ||
    raw === 'For Signature'
  ) {
    return raw;
  }
  if (r.status === 'final' || r.status === 'approved') return 'Processed';
  if (r.fields?.routedOfficerUid || r.fields?.routedBranch) return 'Assigned';
  return 'Pending Receipt';
}

function isUnactionedPost(r: GovernancePlanRecord): boolean {
  const st = getPostStatusLabel(r);
  return st !== 'Action Taken' && st !== 'Processed';
}

function isUrgentPriority(p?: string): boolean {
  return p === 'Top Urgent' || p === 'Urgent' || p === 'Confidential';
}

function normalizeDivisionName(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return 'General / Unassigned';
  return s;
}

function matchDivision(a: string, b: string): boolean {
  const left = a.toLowerCase().replace(/\s+/g, ' ').trim();
  const right = b.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
}

interface PostAlertRow {
  id: string;
  inwardNo: string;
  title: string;
  mode: PostModeKey;
  priority: string;
  status: string;
  divisionName: string;
  routedBranch: string;
  officerUid: string;
  officerName: string;
  officerDesignation: string;
  receivedDate: string;
  callUpDate: string;
  submittedByUid: string;
}

interface GroupBucket {
  key: string;
  label: string;
  subLabel?: string;
  leaves: DashboardLeaveAlertItem[];
  posts: PostAlertRow[];
  modeCounts: Partial<Record<PostModeKey, number>>;
  urgentPosts: number;
  officerBuckets?: Map<string, GroupBucket>;
}

function createBucket(key: string, label: string, subLabel?: string): GroupBucket {
  return {
    key,
    label,
    subLabel,
    leaves: [],
    posts: [],
    modeCounts: {},
    urgentPosts: 0,
  };
}

export const DashboardActionAlertsPanel: React.FC<DashboardActionAlertsPanelProps> = ({
  currentUserUid,
  currentOfficerRole,
  currentOfficerDivision,
  isExecutiveOversight,
  isSuperAdmin = false,
  isSystemAdmin = false,
  assignedBranches,
  staffMembers,
  governancePlans,
  leaveAlerts,
  lang,
  onOpenLeave,
  onOpenPostMail,
}) => {
  const [selectedPostMode, setSelectedPostMode] = useState<'ALL' | PostModeKey>('ALL');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [expandedOfficerKey, setExpandedOfficerKey] = useState<string | null>(null);

  const staffByUid = useMemo(() => {
    const map = new Map<string, StaffMember>();
    for (const m of staffMembers) {
      if (m.uid) map.set(m.uid, m);
    }
    return map;
  }, [staffMembers]);

  const branchDivisionNames = useMemo(() => {
    const names = new Set<string>();
    if (currentOfficerDivision) names.add(currentOfficerDivision);
    for (const br of assignedBranches) {
      const found = DS_BRANCH_AND_SOCIAL_OPTIONS.find((x) => x.key === br);
      if (found?.divisionName) names.add(found.divisionName);
    }
    return Array.from(names);
  }, [assignedBranches, currentOfficerDivision]);

  const isExecutiveView =
    isExecutiveOversight ||
    isSuperAdmin ||
    isSystemAdmin ||
    currentOfficerRole === 'divisional_secretary' ||
    currentOfficerRole === 'assistant_ds' ||
    currentOfficerRole === 'district_secretary' ||
    currentOfficerRole === 'district_admin' ||
    currentOfficerRole === 'system_admin' ||
    currentOfficerRole === 'super_admin';

  const isDivisionHeadView =
    !isExecutiveView &&
    (currentOfficerRole === 'section_head' ||
      currentOfficerRole === 'administrative_officer' ||
      currentOfficerRole === 'branch_staff_officer');

  const unactionedPosts: PostAlertRow[] = useMemo(() => {
    return governancePlans
      .filter((r) => r.moduleId === 'post_mail' && isUnactionedPost(r))
      .map((r) => {
        const officerUid = r.fields?.routedOfficerUid || '';
        const staff = officerUid ? staffByUid.get(officerUid) : undefined;
        const routedBranch = r.fields?.routedBranch || '';
        const branchDef = DS_BRANCH_AND_SOCIAL_OPTIONS.find((b) => b.key === routedBranch);
        const divisionName = normalizeDivisionName(
          r.divisionName || branchDef?.divisionName || staff?.staffDivision || 'General / Unassigned'
        );
        return {
          id: r.id,
          inwardNo: r.fields?.inwardNo || r.fields?.fileNo || r.id.slice(0, 8),
          title: r.titleOrItem || '(No subject)',
          mode: normalizePostMode(r.fields?.deliveryMode),
          priority: r.fields?.priority || 'Normal',
          status: getPostStatusLabel(r),
          divisionName,
          routedBranch,
          officerUid,
          officerName:
            r.fields?.routedOfficerName || staff?.displayName || t(lang, 'පවරා නැත', 'Unassigned', 'ஒதுக்கப்படவில்லை'),
          officerDesignation:
            staff?.designation || t(lang, 'අංශ නිලධාරී', 'Division Officer', 'பிரிவு அதிகாரி'),
          receivedDate: r.fields?.receivedDate || r.fields?.letterDate || '',
          callUpDate: r.fields?.callUpDate || '',
          submittedByUid: r.submittedByUid || '',
        };
      })
      .sort((a, b) => {
        const ua = isUrgentPriority(a.priority) ? 0 : 1;
        const ub = isUrgentPriority(b.priority) ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return (b.receivedDate || '').localeCompare(a.receivedDate || '');
      });
  }, [governancePlans, staffByUid, lang]);

  // Filter items according to user tier
  const scopedData = useMemo(() => {
    const matchesMyDivision = (divName: string, branchCode: string, officerUid: string) => {
      if (branchCode && assignedBranches.includes(branchCode as BranchId)) return true;
      if (branchDivisionNames.some((n) => matchDivision(divName, n))) return true;
      if (officerUid) {
        const st = staffByUid.get(officerUid);
        if (st?.staffDivision && branchDivisionNames.some((n) => matchDivision(st.staffDivision || '', n))) {
          return true;
        }
        if (st?.assignedBranches?.some((b) => assignedBranches.includes(b))) return true;
      }
      return false;
    };

    if (isExecutiveView) {
      return {
        leaves: leaveAlerts,
        posts: unactionedPosts,
      };
    }

    if (isDivisionHeadView) {
      return {
        leaves: leaveAlerts.filter((l) => matchesMyDivision(l.division, '', l.userId)),
        posts: unactionedPosts.filter((p) =>
          matchesMyDivision(p.divisionName, p.routedBranch, p.officerUid)
        ),
      };
    }

    // Normal user: personal actionable alerts only
    return {
      leaves: leaveAlerts.filter(
        (l) =>
          l.userId === currentUserUid ||
          (l.coveringOfficerId === currentUserUid && !l.coveringDone) ||
          l.recommendOfficerId === currentUserUid ||
          l.approveOfficerId === currentUserUid
      ),
      posts: unactionedPosts.filter(
        (p) =>
          p.officerUid === currentUserUid ||
          (!p.officerUid && p.submittedByUid === currentUserUid)
      ),
    };
  }, [
    isExecutiveView,
    isDivisionHeadView,
    leaveAlerts,
    unactionedPosts,
    assignedBranches,
    branchDivisionNames,
    staffByUid,
    currentUserUid,
  ]);

  const modeTotals = useMemo(() => {
    const counts: Partial<Record<PostModeKey, number>> = {};
    for (const p of scopedData.posts) {
      counts[p.mode] = (counts[p.mode] || 0) + 1;
    }
    return counts;
  }, [scopedData.posts]);

  const visiblePosts = useMemo(() => {
    if (selectedPostMode === 'ALL') return scopedData.posts;
    return scopedData.posts.filter((p) => p.mode === selectedPostMode);
  }, [scopedData.posts, selectedPostMode]);

  const urgentPostCount = useMemo(
    () => scopedData.posts.filter((p) => isUrgentPriority(p.priority)).length,
    [scopedData.posts]
  );

  // Grouping: Executive -> Division -> Officer; Division Head -> Designation
  const groupedBuckets: GroupBucket[] = useMemo(() => {
    const map = new Map<string, GroupBucket>();

    const ensureBucket = (key: string, label: string, subLabel?: string): GroupBucket => {
      let b = map.get(key);
      if (!b) {
        b = createBucket(key, label, subLabel);
        if (isExecutiveView) b.officerBuckets = new Map<string, GroupBucket>();
        map.set(key, b);
      }
      return b;
    };

    const ensureOfficerBucket = (
      divBucket: GroupBucket,
      offKey: string,
      offName: string,
      offDesig: string
    ): GroupBucket | null => {
      if (!divBucket.officerBuckets) return null;
      let ob = divBucket.officerBuckets.get(offKey);
      if (!ob) {
        ob = createBucket(offKey, offName, offDesig);
        divBucket.officerBuckets.set(offKey, ob);
      }
      return ob;
    };

    if (isExecutiveView) {
      for (const l of scopedData.leaves) {
        const divLabel = normalizeDivisionName(l.division);
        const divBucket = ensureBucket(divLabel, divLabel);
        divBucket.leaves.push(l);
        const ob = ensureOfficerBucket(
          divBucket,
          l.userId || l.employeeName,
          l.employeeName,
          l.designation
        );
        if (ob) ob.leaves.push(l);
      }
      for (const p of visiblePosts) {
        const divLabel = normalizeDivisionName(p.divisionName);
        const divBucket = ensureBucket(divLabel, divLabel);
        divBucket.posts.push(p);
        divBucket.modeCounts[p.mode] = (divBucket.modeCounts[p.mode] || 0) + 1;
        if (isUrgentPriority(p.priority)) divBucket.urgentPosts += 1;
        const ob = ensureOfficerBucket(
          divBucket,
          p.officerUid || p.officerName,
          p.officerName,
          p.officerDesignation
        );
        if (ob) {
          ob.posts.push(p);
          ob.modeCounts[p.mode] = (ob.modeCounts[p.mode] || 0) + 1;
          if (isUrgentPriority(p.priority)) ob.urgentPosts += 1;
        }
      }
    } else if (isDivisionHeadView) {
      for (const l of scopedData.leaves) {
        const desig = l.designation || 'Officer';
        const b = ensureBucket(desig, desig);
        b.leaves.push(l);
      }
      for (const p of visiblePosts) {
        const desig = p.officerDesignation || 'Officer';
        const b = ensureBucket(desig, desig);
        b.posts.push(p);
        b.modeCounts[p.mode] = (b.modeCounts[p.mode] || 0) + 1;
        if (isUrgentPriority(p.priority)) b.urgentPosts += 1;
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.leaves.length + b.posts.length - (a.leaves.length + a.posts.length)
    );
  }, [isExecutiveView, isDivisionHeadView, scopedData.leaves, visiblePosts]);

  const totalAlerts = scopedData.leaves.length + scopedData.posts.length;

  const getLeaveActionRoleLabel = (l: DashboardLeaveAlertItem): string => {
    if (l.coveringOfficerId === currentUserUid && !l.coveringDone) {
      return t(lang, 'ආවරණ අනුමැතිය (Covering)', 'Covering Approval', 'பதிலி ஒப்புதல்');
    }
    if (l.recommendOfficerId === currentUserUid && l.status === 'PENDING') {
      return t(lang, 'නිර්දේශය (Recommend)', 'Pending Recommend', 'பரிந்துரை');
    }
    if (l.approveOfficerId === currentUserUid) {
      return t(lang, 'අනුමැතිය (Approve)', 'Pending Approval', 'ஒப்புதல்');
    }
    if (l.userId === currentUserUid) {
      return t(lang, 'ඔබගේ ඉල්ලීම (Pending)', 'Your Pending Leave', 'உங்கள் விடுமுறை');
    }
    return l.status;
  };

  return (
    <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-white/95 dark:bg-slate-900/90 shadow-sm overflow-hidden">
      {/* Header Bar */}
      <div className="px-5 py-3.5 bg-gradient-to-r from-amber-50 via-rose-50/60 to-sky-50 dark:from-amber-950/45 dark:via-slate-900 dark:to-sky-950/45 border-b border-amber-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              totalAlerts > 0
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-emerald-500 text-white'
            }`}
          >
            {totalAlerts > 0 ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-950 dark:text-white truncate">
              {isExecutiveView
                ? t(
                    lang,
                    'ක්‍රියාමාර්ග ගත යුතු නිවාඩු සහ තැපැල් ඇඟවීම් (අංශ / නිලධාරී මට්ටමින්)',
                    'Pending Leave & Post Alerts (By Division & Officer)',
                    'நிலுவை விடுமுறை & தபால் எச்சரிக்கைகள் (பிரிவு / அதிகாரி)'
                  )
                : isDivisionHeadView
                  ? t(
                      lang,
                      'අංශයේ ක්‍රියාමාර්ග නොගත් නිවාඩු සහ තැපැල් ඇඟවීම් (තනතුරු අනුව)',
                      'Division Pending Leave & Post Alerts (By Designation)',
                      'பிரிவின் நிலுவை விடுமுறை & தபால் (பதவி வாரியாக)'
                    )
                  : t(
                      lang,
                      'ඔබ විසින් ක්‍රියාමාර්ග ගත යුතු නිවාඩු සහ තැපැල් ඇඟවීම්',
                      'Your Pending Leave & Post Action Alerts',
                      'உங்கள் நிலுவை விடுமுறை & தபால் எச்சரிக்கைகள்'
                    )}
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {t(
                lang,
                `නිවාඩු ${scopedData.leaves.length} · ක්‍රියාමාර්ග නොගත් තැපැල් ${scopedData.posts.length}${urgentPostCount > 0 ? ` (හදිසි: ${urgentPostCount})` : ''}`,
                `${scopedData.leaves.length} pending leaves · ${scopedData.posts.length} unactioned mail${urgentPostCount > 0 ? ` (${urgentPostCount} urgent)` : ''}`,
                `${scopedData.leaves.length} விடுமுறை · ${scopedData.posts.length} தபால்`
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenLeave}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>
              {t(lang, `නිවාඩු (${scopedData.leaves.length})`, `Leave (${scopedData.leaves.length})`, `விடுமுறை (${scopedData.leaves.length})`)}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onOpenPostMail}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>
              {t(lang, `තැපැල් (${scopedData.posts.length})`, `Post (${scopedData.posts.length})`, `தபால் (${scopedData.posts.length})`)}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Post Mode Filter Chips (for all roles) */}
      {scopedData.posts.length > 0 && (
        <div className="px-5 py-2.5 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
            <Truck className="w-3.5 h-3.5" />
            {t(lang, 'තැපැල් ක්‍රමය අනුව:', 'By Post Mode:', 'தபால் முறை:')}
          </span>
          <button
            type="button"
            onClick={() => setSelectedPostMode('ALL')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
              selectedPostMode === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            {t(lang, `සියල්ල (${scopedData.posts.length})`, `All (${scopedData.posts.length})`, `அனைத்தும் (${scopedData.posts.length})`)}
          </button>
          {POST_MODES.map((mode) => {
            const count = modeTotals[mode] || 0;
            if (count === 0) return null;
            const meta = POST_MODE_META[mode];
            const active = selectedPostMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setSelectedPostMode(active ? 'ALL' : mode)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-all ${
                  active
                    ? 'ring-2 ring-purple-500 ring-offset-1 dark:ring-offset-slate-900 ' + meta.badgeCls
                    : meta.badgeCls + ' opacity-90 hover:opacity-100'
                }`}
              >
                {meta[lang]} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className="p-4 space-y-3">
        {totalAlerts === 0 ? (
          <div className="py-4 text-center text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
            {t(
              lang,
              'දැනට ක්‍රියාමාර්ග ගත යුතු නිවාඩු හෝ තැපැල් ඇඟවීම් කිසිවක් නොමැත.',
              'All caught up — no pending leave or unactioned post items right now.',
              'நிலுவையில் உள்ள விடுமுறை அல்லது தபால் எச்சரிக்கைகள் எதுவுமில்லை.'
            )}
          </div>
        ) : !isExecutiveView && !isDivisionHeadView ? (
          /* Normal User View: Actionable Leaves + Actionable Posts by Mode */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" />
                  {t(lang, 'ක්‍රියාමාර්ග නොගත් නිවාඩු', 'Pending Leave Actions', 'நிலுவை விடுமுறை')}
                </h3>
                <span className="text-xs font-mono-tabular font-bold text-emerald-800 dark:text-emerald-300">
                  {scopedData.leaves.length}
                </span>
              </div>
              {scopedData.leaves.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(lang, 'නිවාඩු ඇඟවීම් නොමැත.', 'No pending leave alerts.', 'விடுமுறை எச்சரிக்கை இல்லை.')}
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {scopedData.leaves.slice(0, 12).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={onOpenLeave}
                      className="w-full text-left p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-800/60 hover:border-emerald-400 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {l.employeeName}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200 shrink-0">
                          {getLeaveActionRoleLabel(l)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {l.leaveType} · {l.startDate}
                        {l.endDate && l.endDate !== l.startDate ? ` → ${l.endDate}` : ''} ({l.workingDays}d)
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/40 dark:bg-sky-950/20 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-sky-950 dark:text-sky-200 flex items-center gap-1.5">
                  <Inbox className="w-4 h-4" />
                  {t(lang, 'ක්‍රියාමාර්ග නොගත් තැපැල් ලිපි', 'Unactioned Post / Mail', 'நடவடிக்கை எடுக்காத தபால்')}
                </h3>
                <span className="text-xs font-mono-tabular font-bold text-sky-800 dark:text-sky-300">
                  {visiblePosts.length}
                </span>
              </div>
              {visiblePosts.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(lang, 'තෝරාගත් ක්‍රමයට ලිපි නොමැත.', 'No unactioned mail in this mode.', 'கடிதங்கள் இல்லை.')}
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {visiblePosts.slice(0, 12).map((p) => {
                    const meta = POST_MODE_META[p.mode];
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={onOpenPostMail}
                        className="w-full text-left p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-sky-800/60 hover:border-sky-400 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {p.inwardNo} · {p.title}
                          </span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${meta.badgeCls}`}>
                            {meta[lang]}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-600 dark:text-slate-300 mt-1">
                          <span>{p.status}</span>
                          {isUrgentPriority(p.priority) && (
                            <span className="font-bold text-rose-700 dark:text-rose-300">
                              • {p.priority}
                            </span>
                          )}
                          {p.receivedDate && <span className="font-mono-tabular">{p.receivedDate}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Division Head (by Designation) & Executive All-Staff (by Division -> Officer) */
          <div className="space-y-2.5">
            {groupedBuckets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-3">
                {t(lang, 'තෝරාගත් තැපැල් ක්‍රමයට ඇඟවීම් නොමැත.', 'No alerts match this filter.', 'பொருந்தும் எச்சரிக்கை இல்லை.')}
              </p>
            ) : (
              groupedBuckets.map((bucket) => {
                const isOpen = expandedKey === bucket.key;
                const officersList = bucket.officerBuckets
                  ? Array.from(bucket.officerBuckets.values()).sort(
                      (a, b) =>
                        b.leaves.length + b.posts.length - (a.leaves.length + a.posts.length)
                    )
                  : [];
                return (
                  <div
                    key={bucket.key}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isOpen ? null : bucket.key)}
                      className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        {isExecutiveView ? (
                          <Building2 className="w-4 h-4 text-purple-700 dark:text-cyan-300 shrink-0" />
                        ) : (
                          <UserCheck className="w-4 h-4 text-purple-700 dark:text-cyan-300 shrink-0" />
                        )}
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {bucket.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {bucket.leaves.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 text-[10px] font-bold">
                            {t(lang, `නිවාඩු ${bucket.leaves.length}`, `Leave ${bucket.leaves.length}`, `விடுமுறை ${bucket.leaves.length}`)}
                          </span>
                        )}
                        {bucket.posts.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200 text-[10px] font-bold">
                            {t(lang, `තැපැල් ${bucket.posts.length}`, `Post ${bucket.posts.length}`, `தபால் ${bucket.posts.length}`)}
                          </span>
                        )}
                        {bucket.urgentPosts > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200 text-[10px] font-bold">
                            {t(lang, `හදිසි ${bucket.urgentPosts}`, `Urgent ${bucket.urgentPosts}`, `அவசரம் ${bucket.urgentPosts}`)}
                          </span>
                        )}
                        {POST_MODES.map((m) => {
                          const c = bucket.modeCounts[m] || 0;
                          if (!c) return null;
                          return (
                            <span
                              key={m}
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${POST_MODE_META[m].badgeCls}`}
                            >
                              {POST_MODE_META[m][lang]}: {c}
                            </span>
                          );
                        })}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-3 pt-1 border-t border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/70 space-y-2">
                        {isExecutiveView && officersList.length > 0 ? (
                          /* Executive Drill-Down: Officer level inside each Division */
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 pt-1">
                              <Users className="w-3.5 h-3.5" />
                              {t(
                                lang,
                                'අංශය තුළ නිලධාරී මට්ටමින්:',
                                'By Officer within Division:',
                                'பிரிவில் அதிகாரி வாரியாக:'
                              )}
                            </p>
                            {officersList.map((ob) => {
                              const oKey = `${bucket.key}::${ob.key}`;
                              const oOpen = expandedOfficerKey === oKey;
                              return (
                                <div
                                  key={oKey}
                                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setExpandedOfficerKey(oOpen ? null : oKey)}
                                    className="w-full px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800"
                                  >
                                    <div className="min-w-0">
                                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                                        {ob.label}
                                      </span>
                                      {ob.subLabel && (
                                        <span className="ml-2 text-[10px] text-slate-500 dark:text-slate-400">
                                          {ob.subLabel}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {ob.leaves.length > 0 && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                          {t(lang, `නිවාඩු ${ob.leaves.length}`, `Leave ${ob.leaves.length}`, `விடுமுறை ${ob.leaves.length}`)}
                                        </span>
                                      )}
                                      {ob.posts.length > 0 && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                                          {t(lang, `තැපැල් ${ob.posts.length}`, `Post ${ob.posts.length}`, `தபால் ${ob.posts.length}`)}
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                  {oOpen && (
                                    <div className="px-3 pb-2.5 pt-1.5 space-y-1.5 border-t border-slate-200/70 dark:border-slate-700/70 bg-white dark:bg-slate-900">
                                      {ob.leaves.map((l) => (
                                        <div
                                          key={l.id}
                                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1 px-2 rounded bg-emerald-50/60 dark:bg-emerald-950/30"
                                        >
                                          <span className="font-medium text-slate-800 dark:text-slate-200">
                                            🗓 {l.leaveType} · {l.startDate} ({l.workingDays}d) · {l.status}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={onOpenLeave}
                                            className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                                          >
                                            {t(lang, 'විවෘත කරන්න', 'Open', 'திற')}
                                          </button>
                                        </div>
                                      ))}
                                      {ob.posts.map((p) => (
                                        <div
                                          key={p.id}
                                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1 px-2 rounded bg-sky-50/60 dark:bg-sky-950/30"
                                        >
                                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                            <Send className="w-3 h-3 inline mr-1" />
                                            {p.inwardNo} · {p.title}
                                          </span>
                                          <div className="flex items-center gap-1.5 shrink-0">
                                            <span
                                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${POST_MODE_META[p.mode].badgeCls}`}
                                            >
                                              {POST_MODE_META[p.mode][lang]}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={onOpenPostMail}
                                              className="text-[10px] font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                                            >
                                              {t(lang, 'විවෘත කරන්න', 'Open', 'திற')}
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          /* Division Head expanded details by Designation */
                          <div className="space-y-1.5 pt-1">
                            {bucket.leaves.map((l) => (
                              <div
                                key={l.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1.5 px-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50"
                              >
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  🗓 <strong>{l.employeeName}</strong> · {l.leaveType} · {l.startDate} ({l.workingDays}d) · {l.status}
                                </span>
                                <button
                                  type="button"
                                  onClick={onOpenLeave}
                                  className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                                >
                                  {t(lang, 'විවෘත කරන්න', 'Open', 'திற')}
                                </button>
                              </div>
                            ))}
                            {bucket.posts.map((p) => (
                              <div
                                key={p.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1.5 px-2.5 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/60 dark:border-sky-800/50"
                              >
                                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                  <strong>{p.officerName}</strong> · {p.inwardNo} · {p.title} ({p.status})
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${POST_MODE_META[p.mode].badgeCls}`}
                                  >
                                    {POST_MODE_META[p.mode][lang]}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={onOpenPostMail}
                                    className="text-[10px] font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                                  >
                                    {t(lang, 'විවෘත කරන්න', 'Open', 'திற')}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
