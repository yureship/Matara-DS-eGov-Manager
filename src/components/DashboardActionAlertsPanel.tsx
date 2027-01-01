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
  Package,
  Send,
  Truck,
  UserCheck,
  Users,
  Wrench,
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
import {
  getBranchLabel,
  getInventoryCategoryLabel,
  getInventoryStatusLabel,
  getMaintenancePriorityLabel,
  getMaintenanceStatusLabel,
} from '../utils/officeOpsCatalog';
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
  onOpenInventory?: () => void;
  onOpenMaintenance?: () => void;
}

type PostModeKey =
  | 'Post (With Envelope)'
  | 'Post (Without Envelope)'
  | 'Post'
  | 'Registered Post'
  | 'Email'
  | 'Fax'
  | 'By Hand'
  | 'Courier';
type AlertViewScope = 'all_staff' | 'by_branch' | 'my_alerts';
type AlertModuleFilter = 'ALL' | 'leave' | 'post' | 'inventory' | 'maintenance';

const POST_MODES: PostModeKey[] = [
  'Registered Post',
  'Post (With Envelope)',
  'Post (Without Envelope)',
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
  'Post (With Envelope)': {
    si: 'තැපැල් (කවර සහිත)',
    en: 'Post (With Envelope)',
    ta: 'தபால் (உறையுடன்)',
    badgeCls:
      'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700',
  },
  'Post (Without Envelope)': {
    si: 'තැපැල් (කවර රහිත)',
    en: 'Post (Without Envelope)',
    ta: 'தபால் (உறையின்றி)',
    badgeCls:
      'bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-950/70 dark:text-cyan-200 dark:border-cyan-700',
  },
  Post: {
    si: 'සාමාන්‍ය තැපැල්',
    en: 'Post',
    ta: 'தபால்',
    badgeCls:
      'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700',
  },
  Email: {
    si: 'විද්‍යුත් තැපැල්',
    en: 'Email',
    ta: 'மின்னஞ்சல்',
    badgeCls:
      'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700',
  },
  Fax: {
    si: 'ෆැක්ස්',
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
    si: 'කුරියර්',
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
  if (low.includes('without envelope') || low.includes('කවර රහිත')) return 'Post (Without Envelope)';
  if (low.includes('with envelope') || low.includes('කවර සහිත')) return 'Post (With Envelope)';
  if (low.includes('email') || low.includes('mail')) return 'Email';
  if (low.includes('fax')) return 'Fax';
  if (low.includes('hand')) return 'By Hand';
  if (low.includes('courier') || low.includes('speed')) return 'Courier';
  return 'Post';
}

function getPostStatusValue(r: GovernancePlanRecord): string {
  const raw = (r.fields?.mailStatus || r.fields?.officerActionStatus || '').trim();
  if (
    raw === 'Pending Receipt' ||
    raw === 'Assigned' ||
    raw === 'Action Taken' ||
    raw === 'Processed' ||
    raw === 'For Signature' ||
    raw === 'Returned to AO'
  ) {
    return raw;
  }
  if (r.status === 'final' || r.status === 'approved') return 'Processed';
  if (r.fields?.returnedToAo === 'true') return 'Returned to AO';
  if (r.fields?.routedOfficerUid || r.fields?.routedBranch) return 'Assigned';
  return 'Pending Receipt';
}

function localizePostStatus(st: string, lang: AppLanguage): string {
  if (st === 'Pending Receipt') return t(lang, 'ලැබීමට නියමිත', 'Pending Receipt', 'நிலுவையில்');
  if (st === 'Assigned') return t(lang, 'පවරා ඇත', 'Assigned', 'ஒதுக்கப்பட்டது');
  if (st === 'For Signature') return t(lang, 'අත්සන සඳහා', 'For Signature', 'கையொப்பத்திற்கு');
  if (st === 'Returned to AO') return t(lang, 'AO වෙත ආපසු එවූ', 'Returned to AO', 'AO க்கு திருப்பப்பட்டது');
  if (st === 'Action Taken') return t(lang, 'ක්‍රියාමාර්ග ගත්', 'Action Taken', 'நடவடிக்கை எடுக்கப்பட்டது');
  if (st === 'Processed') return t(lang, 'සැකසූ', 'Processed', 'செயல்படுத்தப்பட்டது');
  return st;
}

function localizePostPriority(p: string, lang: AppLanguage): string {
  if (p === 'Top Urgent') return t(lang, 'අති හදිසි', 'Top Urgent', 'மிக அவசரம்');
  if (p === 'Urgent') return t(lang, 'හදිසි', 'Urgent', 'அவசரம்');
  if (p === 'Confidential') return t(lang, 'රහස්‍ය', 'Confidential', 'ரகசியம்');
  return t(lang, 'සාමාන්‍ය', 'Normal', 'சாதாரண');
}

function isUnactionedPost(r: GovernancePlanRecord): boolean {
  const st = getPostStatusValue(r);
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
  returnedToAo?: boolean;
  returnedFromBranch?: string;
  returnedReason?: string;
  returnedByName?: string;
}

interface InventoryAlertRow {
  id: string;
  title: string;
  category: string;
  itemStatus: string;
  divisionName: string;
  custodianName: string;
  submittedByUid: string;
  transferToBranch?: string;
}

interface MaintenanceAlertRow {
  id: string;
  title: string;
  category: string;
  maintenanceStatus: string;
  priority: string;
  divisionName: string;
  assignedOfficerUid: string;
  assignedOfficerName: string;
  submittedByUid: string;
  reportedDate: string;
  estimatedCost: string;
}

interface GroupBucket {
  key: string;
  label: string;
  subLabel?: string;
  leaves: DashboardLeaveAlertItem[];
  posts: PostAlertRow[];
  inventoryAlerts: InventoryAlertRow[];
  maintenanceAlerts: MaintenanceAlertRow[];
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
    inventoryAlerts: [],
    maintenanceAlerts: [],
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
  onOpenInventory,
  onOpenMaintenance,
}) => {
  const isExecutiveView =
    isExecutiveOversight ||
    isSuperAdmin ||
    isSystemAdmin ||
    currentOfficerRole === 'divisional_secretary' ||
    currentOfficerRole === 'assistant_ds' ||
    currentOfficerRole === 'administrative_officer' ||
    currentOfficerRole === 'district_secretary' ||
    currentOfficerRole === 'district_admin' ||
    currentOfficerRole === 'system_admin' ||
    currentOfficerRole === 'super_admin';

  const isDivisionHeadView =
    !isExecutiveView &&
    (currentOfficerRole === 'section_head' ||
      currentOfficerRole === 'branch_staff_officer');

  const isAccountsBranchOfficer = useMemo(() => {
    if (assignedBranches.includes('B03')) return true;
    const d = (currentOfficerDivision || '').toLowerCase();
    return d.includes('account') || d.includes('ගිණුම්') || d.includes('கணக்கு');
  }, [assignedBranches, currentOfficerDivision]);

  const defaultScope: AlertViewScope = isExecutiveView
    ? 'all_staff'
    : isDivisionHeadView
      ? 'by_branch'
      : 'my_alerts';

  const [viewScope, setViewScope] = useState<AlertViewScope>(defaultScope);
  const effectiveViewScope: AlertViewScope = isExecutiveView
    ? viewScope
    : isDivisionHeadView
      ? viewScope === 'all_staff'
        ? 'by_branch'
        : viewScope
      : 'my_alerts';
  const [moduleFilter, setModuleFilter] = useState<AlertModuleFilter>('ALL');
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
          title: r.titleOrItem || t(lang, '(විෂයයක් නැත)', '(No subject)', '(தலைப்பு இல்லை)'),
          mode: normalizePostMode(r.fields?.deliveryMode),
          priority: r.fields?.priority || 'Normal',
          status: getPostStatusValue(r),
          divisionName,
          routedBranch,
          officerUid,
          officerName:
            r.fields?.routedOfficerName ||
            staff?.displayName ||
            t(lang, 'පවරා නැත', 'Unassigned', 'ஒதுக்கப்படவில்லை'),
          officerDesignation:
            staff?.designation || t(lang, 'අංශ නිලධාරී', 'Division Officer', 'பிரிவு அதிகாரி'),
          receivedDate: r.fields?.receivedDate || r.fields?.letterDate || '',
          callUpDate: r.fields?.callUpDate || '',
          submittedByUid: r.submittedByUid || '',
          returnedToAo:
            r.fields?.returnedToAo === 'true' || getPostStatusValue(r) === 'Returned to AO',
          returnedFromBranch: r.fields?.returnedFromBranch || '',
          returnedReason: r.fields?.returnedReason || '',
          returnedByName: r.fields?.returnedByName || '',
        };
      })
      .sort((a, b) => {
        const ua = isUrgentPriority(a.priority) ? 0 : 1;
        const ub = isUrgentPriority(b.priority) ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return (b.receivedDate || '').localeCompare(a.receivedDate || '');
      });
  }, [governancePlans, staffByUid, lang]);

  const activeInventoryAlerts: InventoryAlertRow[] = useMemo(() => {
    return governancePlans
      .filter((r) => {
        if (r.moduleId !== 'inventory') return false;
        const st = (r.fields?.itemStatus || r.subCategory || '').trim();
        return st === 'Pending Verif.' || st === 'Pending Transfer' || st === 'Damaged';
      })
      .map((r) => ({
        id: r.id,
        title: r.titleOrItem,
        category: r.fields?.category || '',
        itemStatus: (r.fields?.itemStatus || r.subCategory || 'Pending Verif.').trim(),
        divisionName: normalizeDivisionName(r.divisionName),
        custodianName:
          r.fields?.custodianName ||
          r.submittedByName ||
          t(lang, 'නිලධාරී', 'Officer', 'அதிகாரி'),
        submittedByUid: r.submittedByUid || '',
        transferToBranch: r.fields?.transferToBranch,
      }));
  }, [governancePlans, lang]);

  const activeMaintenanceAlerts: MaintenanceAlertRow[] = useMemo(() => {
    return governancePlans
      .filter((r) => {
        if (r.moduleId !== 'maintenance') return false;
        const st = (r.fields?.maintenanceStatus || '').trim();
        return st !== 'Completed' && st !== 'Payment Approved';
      })
      .map((r) => ({
        id: r.id,
        title: r.titleOrItem,
        category: r.fields?.category || r.subCategory || '',
        maintenanceStatus: (r.fields?.maintenanceStatus || 'Pending').trim(),
        priority: (r.fields?.priority || 'Normal').trim(),
        divisionName: normalizeDivisionName(r.divisionName),
        assignedOfficerUid: r.fields?.assignedOfficerUid || '',
        assignedOfficerName:
          r.fields?.assignedOfficerName ||
          r.submittedByName ||
          t(lang, 'අංශ ප්‍රධානී', 'Branch Head', 'பிரிவுத் தலைவர்'),
        submittedByUid: r.submittedByUid || '',
        reportedDate: r.fields?.reportedDate || '',
        estimatedCost: r.fields?.paymentAmount || r.fields?.estimatedCost || '',
      }));
  }, [governancePlans, lang]);

  // All alerts (for All Staff view) OR Branch-filtered OR Personal view
  const scopedData = useMemo(() => {
    const matchesMyDivision = (divName: string, branchCode: string, officerUid: string) => {
      if (branchCode && assignedBranches.includes(branchCode as BranchId)) return true;
      if (branchDivisionNames.some((n) => matchDivision(divName, n))) return true;
      if (officerUid) {
        const st = staffByUid.get(officerUid);
        if (
          st?.staffDivision &&
          branchDivisionNames.some((n) => matchDivision(st.staffDivision || '', n))
        ) {
          return true;
        }
        if (st?.assignedBranches?.some((b) => assignedBranches.includes(b))) return true;
      }
      return false;
    };

    if (effectiveViewScope === 'all_staff' && isExecutiveView) {
      return {
        leaves: leaveAlerts,
        posts: unactionedPosts,
        inventoryAlerts: activeInventoryAlerts,
        maintenanceAlerts: activeMaintenanceAlerts,
      };
    }

    if (effectiveViewScope === 'by_branch' && (isExecutiveView || isDivisionHeadView)) {
      if (isExecutiveView) {
        return {
          leaves: leaveAlerts,
          posts: unactionedPosts,
          inventoryAlerts: activeInventoryAlerts,
          maintenanceAlerts: activeMaintenanceAlerts,
        };
      }
      return {
        leaves: leaveAlerts.filter((l) => matchesMyDivision(l.division, '', l.userId)),
        posts: unactionedPosts.filter((p) =>
          matchesMyDivision(p.divisionName, p.routedBranch, p.officerUid)
        ),
        inventoryAlerts: activeInventoryAlerts.filter((i) =>
          matchesMyDivision(i.divisionName, '', i.submittedByUid)
        ),
        maintenanceAlerts: activeMaintenanceAlerts.filter(
          (m) =>
            matchesMyDivision(m.divisionName, '', m.assignedOfficerUid || m.submittedByUid) ||
            (isAccountsBranchOfficer &&
              (m.maintenanceStatus.toLowerCase().includes('payment') ||
                m.maintenanceStatus.toLowerCase().includes('estimate')))
        ),
      };
    }

    // Personal actionable alerts ('my_alerts') — strictly scoped for normal officers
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
      inventoryAlerts: activeInventoryAlerts.filter(
        (i) => i.submittedByUid === currentUserUid
      ),
      maintenanceAlerts: activeMaintenanceAlerts.filter(
        (m) =>
          m.assignedOfficerUid === currentUserUid ||
          m.submittedByUid === currentUserUid ||
          (isAccountsBranchOfficer &&
            (m.maintenanceStatus.toLowerCase().includes('payment') ||
              m.maintenanceStatus.toLowerCase().includes('estimate')))
      ),
    };
  }, [
    effectiveViewScope,
    isExecutiveView,
    isDivisionHeadView,
    isAccountsBranchOfficer,
    leaveAlerts,
    unactionedPosts,
    activeInventoryAlerts,
    activeMaintenanceAlerts,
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

  // Grouping by Branch/Division -> Officer
  const groupedBuckets: GroupBucket[] = useMemo(() => {
    const map = new Map<string, GroupBucket>();

    const ensureBucket = (key: string, label: string, subLabel?: string): GroupBucket => {
      let b = map.get(key);
      if (!b) {
        b = createBucket(key, label, subLabel);
        b.officerBuckets = new Map<string, GroupBucket>();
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

    if (moduleFilter === 'ALL' || moduleFilter === 'leave') {
      for (const l of scopedData.leaves) {
        const divRaw = normalizeDivisionName(l.division);
        const divBucket = ensureBucket(divRaw, getBranchLabel(divRaw, lang));
        divBucket.leaves.push(l);
        const ob = ensureOfficerBucket(
          divBucket,
          l.userId || l.employeeName,
          l.employeeName,
          l.designation
        );
        if (ob) ob.leaves.push(l);
      }
    }

    if (moduleFilter === 'ALL' || moduleFilter === 'post') {
      for (const p of visiblePosts) {
        const divRaw = normalizeDivisionName(p.divisionName);
        const divBucket = ensureBucket(divRaw, getBranchLabel(divRaw, lang));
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
    }

    if (moduleFilter === 'ALL' || moduleFilter === 'inventory') {
      for (const inv of scopedData.inventoryAlerts) {
        const divRaw = normalizeDivisionName(inv.divisionName);
        const divBucket = ensureBucket(divRaw, getBranchLabel(divRaw, lang));
        divBucket.inventoryAlerts.push(inv);
        const ob = ensureOfficerBucket(
          divBucket,
          inv.submittedByUid || inv.custodianName,
          inv.custodianName,
          getInventoryCategoryLabel(inv.category, lang)
        );
        if (ob) ob.inventoryAlerts.push(inv);
      }
    }

    if (moduleFilter === 'ALL' || moduleFilter === 'maintenance') {
      for (const m of scopedData.maintenanceAlerts) {
        const divRaw = normalizeDivisionName(m.divisionName);
        const divBucket = ensureBucket(divRaw, getBranchLabel(divRaw, lang));
        divBucket.maintenanceAlerts.push(m);
        const ob = ensureOfficerBucket(
          divBucket,
          m.assignedOfficerUid || m.assignedOfficerName,
          m.assignedOfficerName,
          getInventoryCategoryLabel(m.category, lang)
        );
        if (ob) ob.maintenanceAlerts.push(m);
      }
    }

    const totalInBucket = (b: GroupBucket) =>
      b.leaves.length + b.posts.length + b.inventoryAlerts.length + b.maintenanceAlerts.length;

    return Array.from(map.values()).sort((a, b) => totalInBucket(b) - totalInBucket(a));
  }, [scopedData, visiblePosts, moduleFilter, lang]);

  const totalAlerts =
    scopedData.leaves.length +
    scopedData.posts.length +
    scopedData.inventoryAlerts.length +
    scopedData.maintenanceAlerts.length;

  const getLeaveActionRoleLabel = (l: DashboardLeaveAlertItem): string => {
    if (l.recordKind === 'field_duty') {
      if (l.approveOfficerId === currentUserUid && l.status === 'PENDING') {
        return t(lang, 'ක්ෂේත්‍ර රාජකාරි අනුමැතිය', 'Field Duty Approval', 'களக்கடமை ஒப்புதல்');
      }
      if (l.userId === currentUserUid) {
        return t(lang, 'ඔබගේ පොරොත්තු ක්ෂේත්‍ර රාජකාරිය', 'Your Pending Field Duty', 'உங்கள் நிலுவை களக்கடமை');
      }
      return t(lang, 'ක්ෂේත්‍ර රාජකාරි පොරොත්තු', 'Field Duty Pending', 'களக்கடமை நிலுவை');
    }
    if (l.coveringOfficerId === currentUserUid && !l.coveringDone) {
      return t(lang, 'ආවරණ අනුමැතිය', 'Covering Approval', 'பதிலி ஒப்புதல்');
    }
    if (l.recommendOfficerId === currentUserUid && l.status === 'PENDING') {
      return t(lang, 'නිර්දේශය අපේක්ෂිතයි', 'Pending Recommend', 'பரிந்துரை');
    }
    if (l.approveOfficerId === currentUserUid) {
      return t(lang, 'අනුමැතිය අපේක්ෂිතයි', 'Pending Approval', 'ஒப்புதல்');
    }
    if (l.userId === currentUserUid) {
      return t(lang, 'ඔබගේ ඉල්ලීම', 'Your Pending Leave', 'உங்கள் விடுமுறை');
    }
    return l.status;
  };

  // Immediate priority personal & AO banners
  const myFieldDutyToApprove = useMemo(
    () =>
      leaveAlerts.filter(
        (l) =>
          l.recordKind === 'field_duty' &&
          l.status === 'PENDING' &&
          l.approveOfficerId === currentUserUid
      ),
    [leaveAlerts, currentUserUid]
  );

  const myOwnPendingFieldDuties = useMemo(
    () =>
      leaveAlerts.filter(
        (l) =>
          l.recordKind === 'field_duty' &&
          l.status === 'PENDING' &&
          l.userId === currentUserUid
      ),
    [leaveAlerts, currentUserUid]
  );

  const aoReturnedMailAlerts = useMemo(
    () =>
      isExecutiveView ? unactionedPosts.filter((p) => Boolean(p.returnedToAo)) : [],
    [isExecutiveView, unactionedPosts]
  );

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
              {effectiveViewScope === 'by_branch'
                ? t(
                    lang,
                    isDivisionHeadView
                      ? 'මගේ අංශයේ ඇඟවීම් — අංශ ප්‍රධානී දසුන'
                      : 'සියලුම ඇඟවීම් — අංශ සහ අංශ ප්‍රධානී මට්ටමින්',
                    isDivisionHeadView
                      ? 'My Branch Alerts — Section Head View'
                      : 'All Alerts — Branch & Section Head View',
                    isDivisionHeadView
                      ? 'எனது பிரிவு எச்சரிக்கைகள்'
                      : 'அனைத்து எச்சரிக்கைகள் — பிரிவு & தலைவர் பார்வை'
                  )
                : effectiveViewScope === 'all_staff'
                  ? t(
                      lang,
                      'සියලුම කාර්ය මණ්ඩල ක්‍රියාකාරී ඇඟවීම් (All Staff)',
                      'All Staff Action Alerts Overview',
                      'அனைத்து பணியாளர் எச்சரிக்கைகள்'
                    )
                  : t(
                      lang,
                      'ඔබ විසින් ක්‍රියාමාර්ග ගත යුතු ඇඟවීම්',
                      'Your Pending Action Alerts',
                      'உங்கள் நிலுவை எச்சரிக்கைகள்'
                    )}
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular">
              {t(
                lang,
                `නිවාඩු ${scopedData.leaves.length} · තැපැල් ${scopedData.posts.length}${urgentPostCount > 0 ? ` (හදිසි: ${urgentPostCount})` : ''} · ඉන්වෙන්ටරි ${scopedData.inventoryAlerts.length} · නඩත්තු ${scopedData.maintenanceAlerts.length}`,
                `Leave ${scopedData.leaves.length} · Post ${scopedData.posts.length}${urgentPostCount > 0 ? ` (${urgentPostCount} urgent)` : ''} · Inventory ${scopedData.inventoryAlerts.length} · Maintenance ${scopedData.maintenanceAlerts.length}`,
                `விடுமுறை ${scopedData.leaves.length} · தபால் ${scopedData.posts.length} · சரக்கு ${scopedData.inventoryAlerts.length} · பராமரிப்பு ${scopedData.maintenanceAlerts.length}`
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenLeave}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer transition-colors"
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold cursor-pointer transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>
              {t(lang, `තැපැල් (${scopedData.posts.length})`, `Post (${scopedData.posts.length})`, `தபால் (${scopedData.posts.length})`)}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
          {onOpenInventory && (
            <button
              type="button"
              onClick={onOpenInventory}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <Package className="w-3.5 h-3.5" />
              <span>
                {t(lang, `ඉන්වෙන්ටරි (${scopedData.inventoryAlerts.length})`, `Inventory (${scopedData.inventoryAlerts.length})`, `சரக்கு (${scopedData.inventoryAlerts.length})`)}
              </span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          {onOpenMaintenance && (
            <button
              type="button"
              onClick={onOpenMaintenance}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>
                {t(lang, `නඩත්තු (${scopedData.maintenanceAlerts.length})`, `Maint. (${scopedData.maintenanceAlerts.length})`, `பராமரிப்பு (${scopedData.maintenanceAlerts.length})`)}
              </span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* View Scope Switcher + Module Filter Bar (Scoped strictly by User Role) */}
      <div className="px-5 py-2.5 bg-slate-50/90 dark:bg-slate-950/50 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
          {isExecutiveView && (
            <button
              type="button"
              onClick={() => setViewScope('all_staff')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                effectiveViewScope === 'all_staff'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t(lang, 'සියලුම කාර්ය මණ්ඩලය', 'All Staff Alerts', 'அனைத்துப் பணியாளர்கள்')}</span>
            </button>
          )}
          {(isExecutiveView || isDivisionHeadView) && (
            <button
              type="button"
              onClick={() => setViewScope('by_branch')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                effectiveViewScope === 'by_branch'
                  ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>
                {isDivisionHeadView
                  ? t(lang, 'මගේ අංශය (අංශ ප්‍රධානී)', 'My Branch (Section Head)', 'எனது பிரிவு')
                  : t(lang, 'අංශ අනුව (By Branch)', 'By Branch', 'பிரிவு வாரியாக')}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setViewScope('my_alerts')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
              effectiveViewScope === 'my_alerts'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{t(lang, 'මගේ ක්‍රියාමාර්ග', 'My Actions', 'எனது பணிகள்')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'ALL' as AlertModuleFilter, label: t(lang, 'සියල්ල', 'All', 'அனைத்தும்') },
              { id: 'leave' as AlertModuleFilter, label: t(lang, 'නිවාඩු', 'Leave', 'விடுமுறை') },
              { id: 'post' as AlertModuleFilter, label: t(lang, 'තැපැල්', 'Post/Mail', 'தபால்') },
              { id: 'inventory' as AlertModuleFilter, label: t(lang, 'ඉන්වෙන්ටරි', 'Inventory', 'சரக்கு') },
              { id: 'maintenance' as AlertModuleFilter, label: t(lang, 'නඩත්තු', 'Maintenance', 'பராமரிப்பு') },
            ] as const
          ).map((mf) => (
            <button
              key={mf.id}
              type="button"
              onClick={() => setModuleFilter(mf.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                moduleFilter === mf.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              {mf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Post Mode Filter Chips */}
      {scopedData.posts.length > 0 && (moduleFilter === 'ALL' || moduleFilter === 'post') && (
        <div className="px-5 py-2 bg-slate-50/70 dark:bg-slate-950/30 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
            <Truck className="w-3.5 h-3.5" />
            {t(lang, 'තැපැල් ක්‍රමය:', 'Post Mode:', 'தபால் முறை:')}
          </span>
          <button
            type="button"
            onClick={() => setSelectedPostMode('ALL')}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
              selectedPostMode === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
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
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                  active
                    ? 'ring-2 ring-purple-500 ring-offset-1 dark:ring-offset-slate-900 ' + meta.badgeCls
                    : meta.badgeCls
                }`}
              >
                {meta[lang]} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Immediate Action Priority Alerts: Field Duty Approval / Own Pending Field Duty / Returned Mail to AO */}
      {(myFieldDutyToApprove.length > 0 ||
        myOwnPendingFieldDuties.length > 0 ||
        aoReturnedMailAlerts.length > 0) && (
        <div className="px-4 py-3 bg-gradient-to-r from-indigo-50/90 via-amber-50/70 to-rose-50/80 dark:from-indigo-950/50 dark:via-slate-900 dark:to-rose-950/40 border-b border-amber-200/80 dark:border-slate-700 grid grid-cols-1 lg:grid-cols-3 gap-2.5">
          {myFieldDutyToApprove.length > 0 && (
            <button
              type="button"
              onClick={onOpenLeave}
              className="text-left rounded-xl border-2 border-indigo-400 dark:border-indigo-500 bg-white dark:bg-slate-900 p-3 shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-indigo-900 dark:text-indigo-200">
                  {t(
                    lang,
                    'ක්ෂේත්‍ර රාජකාරි අනුමැති ඉල්ලීම් (Field Duty Approve)',
                    'Field Duty Approvals Awaiting You',
                    'களக்கடமை ஒப்புதல் கோரிக்கைகள்'
                  )}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold font-mono-tabular">
                  {myFieldDutyToApprove.length}
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                {myFieldDutyToApprove.slice(0, 3).map((fd) => (
                  <p key={fd.id} className="text-[11px] text-slate-700 dark:text-slate-200 truncate">
                    • <strong>{fd.employeeName}</strong> · {fd.startDate}
                    {fd.outTime ? ` (${fd.outTime})` : ''}
                    {fd.location ? ` · ${fd.location}` : ''}
                  </p>
                ))}
              </div>
            </button>
          )}

          {myOwnPendingFieldDuties.length > 0 && (
            <button
              type="button"
              onClick={onOpenLeave}
              className="text-left rounded-xl border-2 border-amber-400 dark:border-amber-500 bg-white dark:bg-slate-900 p-3 shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-amber-950 dark:text-amber-200">
                  {t(
                    lang,
                    'ඔබගේ පොරොත්තු ක්ෂේත්‍ර රාජකාරි (Pending Field Duty)',
                    'Your Pending Field Duty Requests',
                    'உங்கள் நிலுவை களக்கடமைகள்'
                  )}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold font-mono-tabular">
                  {myOwnPendingFieldDuties.length}
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                {myOwnPendingFieldDuties.slice(0, 3).map((fd) => (
                  <p key={fd.id} className="text-[11px] text-slate-700 dark:text-slate-200 truncate">
                    • {fd.startDate} · {fd.location || fd.refNumber}
                    {fd.purpose ? ` (${fd.purpose})` : ''}
                  </p>
                ))}
              </div>
            </button>
          )}

          {aoReturnedMailAlerts.length > 0 && (
            <button
              type="button"
              onClick={onOpenPostMail}
              className="text-left rounded-xl border-2 border-rose-400 dark:border-rose-500 bg-white dark:bg-slate-900 p-3 shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-rose-900 dark:text-rose-200">
                  {t(
                    lang,
                    'අංශ වලින් AO වෙත ආපසු එවූ ලිපි (Returned Mail)',
                    'Letters Returned by Branches to AO',
                    'AO க்கு திருப்பப்பட்ட கடிதங்கள்'
                  )}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono-tabular">
                  {aoReturnedMailAlerts.length}
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                {aoReturnedMailAlerts.slice(0, 3).map((pm) => (
                  <p key={pm.id} className="text-[11px] text-slate-700 dark:text-slate-200 truncate">
                    • <strong>{pm.inwardNo}</strong> · {pm.title}
                    {pm.returnedReason ? ` (${pm.returnedReason})` : ''}
                  </p>
                ))}
              </div>
            </button>
          )}
        </div>
      )}

      {/* Body */}
      <div className="p-4 space-y-3">
        {totalAlerts === 0 ? (
          <div className="py-4 text-center text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
            {t(
              lang,
              'දැනට ක්‍රියාමාර්ග ගත යුතු නිවාඩු, තැපැල්, ඉන්වෙන්ටරි හෝ නඩත්තු ඇඟවීම් කිසිවක් නොමැත.',
              'All caught up — no pending alerts across Leave, Post, Inventory, or Maintenance right now.',
              'தற்போது நிலுவையில் எச்சரிக்கைகள் எதுவுமில்லை.'
            )}
          </div>
        ) : effectiveViewScope === 'my_alerts' ? (
          /* My Actions Card Grid */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(moduleFilter === 'ALL' || moduleFilter === 'leave') && (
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
                  <p className="text-[11px] text-slate-500">
                    {t(lang, 'නිවාඩු ඇඟවීම් නොමැත.', 'No pending leave alerts.', 'விடுமுறை எச்சரிக்கை இல்லை.')}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {scopedData.leaves.slice(0, 12).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={onOpenLeave}
                        className="w-full text-left p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-800/60 hover:border-emerald-400 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {l.recordKind === 'field_duty' && (
                              <span className="mr-1.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200 text-[9px] font-bold">
                                {t(lang, 'ක්ෂේත්‍ර රාජකාරි', 'Field Duty', 'களக்கடமை')}
                              </span>
                            )}
                            {l.employeeName}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200 shrink-0">
                            {getLeaveActionRoleLabel(l)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {l.recordKind === 'field_duty'
                            ? `${l.startDate}${l.outTime ? ` · Out ${l.outTime}` : ''}${l.location ? ` · ${l.location}` : ''}`
                            : `${l.leaveType} · ${l.startDate}${l.endDate && l.endDate !== l.startDate ? ` → ${l.endDate}` : ''} (${l.workingDays}d)`}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(moduleFilter === 'ALL' || moduleFilter === 'post') && (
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
                  <p className="text-[11px] text-slate-500">
                    {t(lang, 'ලිපි ඇඟවීම් නොමැත.', 'No unactioned mail.', 'கடிதங்கள் இல்லை.')}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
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
                            <span>{localizePostStatus(p.status, lang)}</span>
                            {isUrgentPriority(p.priority) && (
                              <span className="font-bold text-rose-700 dark:text-rose-300">
                                · {localizePostPriority(p.priority, lang)}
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
            )}

            {(moduleFilter === 'ALL' || moduleFilter === 'maintenance') &&
              scopedData.maintenanceAlerts.length > 0 && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                      <Wrench className="w-4 h-4" />
                      {t(lang, 'නඩත්තු හා ගෙවීම් ඇඟවීම්', 'Maintenance & Payment Alerts', 'பராமரிப்பு எச்சரிக்கை')}
                    </h3>
                    <span className="text-xs font-mono-tabular font-bold text-indigo-800 dark:text-indigo-300">
                      {scopedData.maintenanceAlerts.length}
                    </span>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {scopedData.maintenanceAlerts.slice(0, 10).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={onOpenMaintenance}
                        className="w-full text-left p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-800/60 cursor-pointer"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{m.title}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {getInventoryCategoryLabel(m.category, lang)} ·{' '}
                          {getMaintenanceStatusLabel(m.maintenanceStatus, lang)}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>
        ) : (
          /* All Staff & By Branch (Grouped by Branch/Division -> Officer across ALL 4 Modules) */
          <div className="space-y-2.5">
            {groupedBuckets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-3">
                {t(lang, 'තෝරාගත් පෙරහනට ගැලපෙන ඇඟවීම් නොමැත.', 'No alerts match this filter.', 'பொருந்தும் எச்சரிக்கை இல்லை.')}
              </p>
            ) : (
              groupedBuckets.map((bucket) => {
                const isOpen = expandedKey === bucket.key;
                const officersList = bucket.officerBuckets
                  ? Array.from(bucket.officerBuckets.values()).sort(
                      (a, b) =>
                        b.leaves.length +
                        b.posts.length +
                        b.inventoryAlerts.length +
                        b.maintenanceAlerts.length -
                        (a.leaves.length +
                          a.posts.length +
                          a.inventoryAlerts.length +
                          a.maintenanceAlerts.length)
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
                        <Building2 className="w-4 h-4 text-purple-700 dark:text-cyan-300 shrink-0" />
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {bucket.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                        {bucket.leaves.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                            {t(lang, `නිවාඩු ${bucket.leaves.length}`, `Leave ${bucket.leaves.length}`, `விடுமுறை ${bucket.leaves.length}`)}
                          </span>
                        )}
                        {bucket.posts.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                            {t(lang, `තැපැල් ${bucket.posts.length}`, `Post ${bucket.posts.length}`, `தபால் ${bucket.posts.length}`)}
                          </span>
                        )}
                        {bucket.inventoryAlerts.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                            {t(lang, `ඉන්වෙන්ටරි ${bucket.inventoryAlerts.length}`, `Inv ${bucket.inventoryAlerts.length}`, `சரக்கு ${bucket.inventoryAlerts.length}`)}
                          </span>
                        )}
                        {bucket.maintenanceAlerts.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                            {t(lang, `නඩත්තු ${bucket.maintenanceAlerts.length}`, `Maint ${bucket.maintenanceAlerts.length}`, `பராமரிப்பு ${bucket.maintenanceAlerts.length}`)}
                          </span>
                        )}
                        {bucket.urgentPosts > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                            {t(lang, `හදිසි ${bucket.urgentPosts}`, `Urgent ${bucket.urgentPosts}`, `அவசரம் ${bucket.urgentPosts}`)}
                          </span>
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-3 pt-1 border-t border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/70 space-y-2">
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
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                                  {ob.leaves.length > 0 && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                                      {t(lang, `නිවාඩු ${ob.leaves.length}`, `Leave ${ob.leaves.length}`, `விடுமுறை ${ob.leaves.length}`)}
                                    </span>
                                  )}
                                  {ob.posts.length > 0 && (
                                    <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                                      {t(lang, `තැපැල් ${ob.posts.length}`, `Post ${ob.posts.length}`, `தபால் ${ob.posts.length}`)}
                                    </span>
                                  )}
                                  {ob.inventoryAlerts.length > 0 && (
                                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                      {t(lang, `ඉන්වෙන්ටරි ${ob.inventoryAlerts.length}`, `Inv ${ob.inventoryAlerts.length}`, `சரக்கு ${ob.inventoryAlerts.length}`)}
                                    </span>
                                  )}
                                  {ob.maintenanceAlerts.length > 0 && (
                                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                                      {t(lang, `නඩත්තු ${ob.maintenanceAlerts.length}`, `Maint ${ob.maintenanceAlerts.length}`, `பராமரிப்பு ${ob.maintenanceAlerts.length}`)}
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
                                        {l.leaveType} · {l.startDate} ({l.workingDays}d) · {getLeaveActionRoleLabel(l)}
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
                                        {p.inwardNo} · {p.title} ({localizePostStatus(p.status, lang)})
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
                                  {ob.inventoryAlerts.map((inv) => (
                                    <div
                                      key={inv.id}
                                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1 px-2 rounded bg-amber-50/60 dark:bg-amber-950/30"
                                    >
                                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                        {inv.title} · {getInventoryCategoryLabel(inv.category, lang)} ({getInventoryStatusLabel(inv.itemStatus, lang)})
                                      </span>
                                      {onOpenInventory && (
                                        <button
                                          type="button"
                                          onClick={onOpenInventory}
                                          className="text-[10px] font-bold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                                        >
                                          {t(lang, 'විවෘත කරන්න', 'Open', 'திற')}
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  {ob.maintenanceAlerts.map((m) => (
                                    <div
                                      key={m.id}
                                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1 px-2 rounded bg-indigo-50/60 dark:bg-indigo-950/30"
                                    >
                                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                        {m.title} · {getInventoryCategoryLabel(m.category, lang)} ·{' '}
                                        {getMaintenancePriorityLabel(m.priority, lang)} ({getMaintenanceStatusLabel(m.maintenanceStatus, lang)})
                                      </span>
                                      {onOpenMaintenance && (
                                        <button
                                          type="button"
                                          onClick={onOpenMaintenance}
                                          className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                                        >
                                          {t(lang, 'විවෘත කරන්න', 'Open', 'திற')}
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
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
