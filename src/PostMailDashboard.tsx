import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowLeftRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderOpen,
  Hash,
  Inbox,
  Info,
  Mail,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UserCheck,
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
import { User } from 'firebase/auth';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from '../utils/sriLankaUtils';
import { exportRowsToExcelXlsx, exportRowsToWordDoc } from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';

type PostTab =
  | 'inward'
  | 'inward_internal'
  | 'outward'
  | 'signature'
  | 'files'
  | 'inward_reports'
  | 'outward_reports'
  | 'search';

type DeliveryMode = 'Post' | 'Email' | 'Fax' | 'Registered Post' | 'By Hand' | 'Courier';
type LetterPriority = 'Normal' | 'Urgent' | 'Top Urgent' | 'Confidential';
type LetterType = 'Official' | 'Public / Citizen' | 'Circular' | 'RTI Request' | 'Memo' | 'Audit / Legal';
type MailStatusLabel = 'Pending Receipt' | 'Assigned' | 'Action Taken' | 'Processed' | 'For Signature';

interface PostMailDashboardProps {
  records: GovernancePlanRecord[];
  staffMembers: StaffMember[];
  identity: ResolvedIdentity;
  user: User;
  currentOfficerName: string;
  currentRoleLabel: string;
  officeConfig: OfficeBrandingConfig;
  lang: AppLanguage;
  onRefresh: () => Promise<void>;
}

const DELIVERY_MODES: { value: DeliveryMode; label: string }[] = [
  { value: 'Post', label: '📮 Post' },
  { value: 'Email', label: '✉️ Email' },
  { value: 'Fax', label: '📠 Fax' },
  { value: 'Registered Post', label: '📬 Registered Post' },
  { value: 'By Hand', label: '✋ By Hand' },
  { value: 'Courier', label: '🚚 Courier' },
];

const LETTER_TYPES: LetterType[] = [
  'Official',
  'Public / Citizen',
  'Circular',
  'RTI Request',
  'Memo',
  'Audit / Legal',
];

const PRIORITIES: LetterPriority[] = ['Normal', 'Urgent', 'Top Urgent', 'Confidential'];

function getMailDirection(r: GovernancePlanRecord): 'inward' | 'inward_internal' | 'outward' {
  const dir = (r.fields?.direction || r.subCategory || '').toLowerCase();
  if (dir === 'outward') return 'outward';
  if (dir === 'inward_internal' || dir === 'internal') return 'inward_internal';
  return 'inward';
}

function getMailStatus(r: GovernancePlanRecord): MailStatusLabel {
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

function priorityBadgeClass(p: string): string {
  if (p === 'Top Urgent') return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700';
  if (p === 'Urgent') return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700';
  if (p === 'Confidential') return 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/70 dark:text-purple-200 dark:border-purple-700';
  return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
}

function statusBadgeClass(st: MailStatusLabel): string {
  if (st === 'Processed') return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700';
  if (st === 'Action Taken') return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700';
  if (st === 'Assigned') return 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/70 dark:text-blue-200 dark:border-blue-700';
  if (st === 'For Signature') return 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700';
  return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700';
}

export const PostMailDashboard: React.FC<PostMailDashboardProps> = ({
  records,
  staffMembers,
  identity,
  user,
  currentOfficerName,
  currentRoleLabel,
  officeConfig,
  lang,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<PostTab>('inward');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showBfModal, setShowBfModal] = useState(false);

  // Filter draft & applied state
  const [draftSearch, setDraftSearch] = useState('');
  const [draftStatus, setDraftStatus] = useState('all');
  const [draftType, setDraftType] = useState('all');
  const [draftPriority, setDraftPriority] = useState('all');
  const [draftMode, setDraftMode] = useState('all');
  const [draftDateFrom, setDraftDateFrom] = useState('');
  const [draftDateTo, setDraftDateTo] = useState('');
  const [perPage, setPerPage] = useState(25);

  const [applied, setApplied] = useState({
    search: '',
    status: 'all',
    type: 'all',
    priority: 'all',
    mode: 'all',
    dateFrom: '',
    dateTo: '',
  });

  // Create / Edit Letter Modal
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [editingLetter, setEditingLetter] = useState<GovernancePlanRecord | null>(null);
  const [direction, setDirection] = useState<'inward' | 'inward_internal' | 'outward'>('inward');
  const [inwardNo, setInwardNo] = useState('');
  const [letterType, setLetterType] = useState<LetterType>('Official');
  const [priority, setPriority] = useState<LetterPriority>('Normal');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Post');
  const [senderOrRecipient, setSenderOrRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [letterDate, setLetterDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fileNo, setFileNo] = useState('');
  const [routedBranch, setRoutedBranch] = useState<string>('B01');
  const [routedOfficerUid, setRoutedOfficerUid] = useState<string>('');
  const [callUpDate, setCallUpDate] = useState('');
  const [slaDays, setSlaDays] = useState('7');
  const [mailStatus, setMailStatus] = useState<MailStatusLabel>('Assigned');
  const [remarks, setRemarks] = useState('');

  // Routed Officer Inspect & Action Modal (compatible with canActOnRoutedMail in firestore.rules)
  const [inspectTarget, setInspectTarget] = useState<GovernancePlanRecord | null>(null);
  const [actionStatus, setActionStatus] = useState<'Action Taken' | 'Processed' | 'For Signature'>('Action Taken');
  const [actionNote, setActionNote] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<GovernancePlanRecord | null>(null);

  const canEnterMail =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    identity.isExecutiveOversight ||
    Boolean(identity.staffProfile?.canEnterPostMail) ||
    Boolean(identity.staffProfile?.canManageOfficeOps);

  const canSeeAllMail =
    canEnterMail ||
    identity.staffProfile?.role === 'section_head' ||
    identity.staffProfile?.role === 'branch_staff_officer';

  const postRecords = useMemo(
    () => records.filter((r) => r.moduleId === 'post_mail'),
    [records]
  );

  // Scoped records based on role & branch routing
  const accessibleRecords = useMemo(() => {
    if (canSeeAllMail) return postRecords;
    const myBranches = identity.assignedBranches || [];
    const hasSocial = (identity.assignedSections || []).length > 0;
    return postRecords.filter((r) => {
      if (r.submittedByUid === user.uid) return true;
      if (r.fields?.routedOfficerUid === user.uid) return true;
      const rb = r.fields?.routedBranch || '';
      if (rb && myBranches.includes(rb as never)) return true;
      if (rb === 'SOCIAL' && hasSocial) return true;
      return false;
    });
  }, [postRecords, canSeeAllMail, identity, user.uid]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const kpis = useMemo(() => {
    let today = 0;
    let pendingReceipt = 0;
    let assignedAction = 0;
    let processed = 0;
    let dueBf = 0;
    for (const r of accessibleRecords) {
      const recDate = r.fields?.receivedDate || '';
      if (recDate === todayIso) today++;
      const st = getMailStatus(r);
      if (st === 'Pending Receipt') pendingReceipt++;
      else if (st === 'Assigned' || st === 'For Signature') assignedAction++;
      else if (st === 'Processed' || st === 'Action Taken') processed++;
      const bf = r.fields?.callUpDate || '';
      if (bf && bf <= todayIso && st !== 'Processed') dueBf++;
    }
    return { today, pendingReceipt, assignedAction, processed, dueBf };
  }, [accessibleRecords, todayIso]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (applied.search) c++;
    if (applied.status !== 'all') c++;
    if (applied.type !== 'all') c++;
    if (applied.priority !== 'all') c++;
    if (applied.mode !== 'all') c++;
    if (applied.dateFrom) c++;
    if (applied.dateTo) c++;
    return c;
  }, [applied]);

  const filteredRecords = useMemo(() => {
    const q = applied.search.trim().toLowerCase();
    return accessibleRecords.filter((r) => {
      const dir = getMailDirection(r);
      if (activeTab === 'inward' && dir !== 'inward') return false;
      if (activeTab === 'inward_internal' && dir !== 'inward_internal') return false;
      if (activeTab === 'outward' && dir !== 'outward') return false;
      if (activeTab === 'signature' && getMailStatus(r) !== 'For Signature') return false;
      if (activeTab === 'files' && !(r.fields?.fileNo || '').trim()) return false;

      const st = getMailStatus(r);
      if (applied.status !== 'all' && st !== applied.status) return false;
      if (applied.type !== 'all' && (r.fields?.letterType || '') !== applied.type) return false;
      if (applied.priority !== 'all' && (r.fields?.priority || '') !== applied.priority) return false;
      if (applied.mode !== 'all' && (r.fields?.deliveryMode || '') !== applied.mode) return false;
      const d = r.fields?.receivedDate || r.fields?.letterDate || '';
      if (applied.dateFrom && d && d < applied.dateFrom) return false;
      if (applied.dateTo && d && d > applied.dateTo) return false;
      if (!q) return true;
      return (
        (r.titleOrItem || '').toLowerCase().includes(q) ||
        (r.fields?.inwardNo || '').toLowerCase().includes(q) ||
        (r.fields?.senderOrRecipient || '').toLowerCase().includes(q) ||
        (r.fields?.fileNo || '').toLowerCase().includes(q) ||
        (r.fields?.routedOfficerName || '').toLowerCase().includes(q) ||
        (r.divisionName || '').toLowerCase().includes(q)
      );
    });
  }, [accessibleRecords, activeTab, applied]);

  const bfItems = useMemo(() => {
    return accessibleRecords
      .filter((r) => Boolean(r.fields?.callUpDate) && getMailStatus(r) !== 'Processed')
      .sort((a, b) => (a.fields?.callUpDate || '').localeCompare(b.fields?.callUpDate || ''));
  }, [accessibleRecords]);

  const reportByBranch = useMemo(() => {
    const dirTarget = activeTab === 'outward_reports' ? 'outward' : 'inward';
    const map = new Map<string, { total: number; pending: number; actioned: number }>();
    for (const r of accessibleRecords) {
      const dir = getMailDirection(r);
      if (dirTarget === 'outward' ? dir !== 'outward' : dir === 'outward') continue;
      const key = r.divisionName || 'Unassigned';
      const entry = map.get(key) || { total: 0, pending: 0, actioned: 0 };
      entry.total++;
      const st = getMailStatus(r);
      if (st === 'Processed' || st === 'Action Taken') entry.actioned++;
      else entry.pending++;
      map.set(key, entry);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [accessibleRecords, activeTab]);

  const branchOfficers = useMemo(() => {
    return staffMembers.filter((m) => {
      if (m.status !== 'active') return false;
      if (routedBranch === 'SOCIAL') {
        return (m.assignedSections || []).length > 0 || (m.staffDivision || '').toLowerCase().includes('social');
      }
      return (m.assignedBranches || []).includes(routedBranch as never);
    });
  }, [staffMembers, routedBranch]);

  const applyFilters = () => {
    setApplied({
      search: draftSearch,
      status: draftStatus,
      type: draftType,
      priority: draftPriority,
      mode: draftMode,
      dateFrom: draftDateFrom,
      dateTo: draftDateTo,
    });
  };

  const resetFilters = () => {
    setDraftSearch('');
    setDraftStatus('all');
    setDraftType('all');
    setDraftPriority('all');
    setDraftMode('all');
    setDraftDateFrom('');
    setDraftDateTo('');
    setApplied({
      search: '',
      status: 'all',
      type: 'all',
      priority: 'all',
      mode: 'all',
      dateFrom: '',
      dateTo: '',
    });
  };

  const openCreateLetter = (defaultDir?: 'inward' | 'inward_internal' | 'outward') => {
    const dir =
      defaultDir ||
      (activeTab === 'outward'
        ? 'outward'
        : activeTab === 'inward_internal'
        ? 'inward_internal'
        : 'inward');
    setEditingLetter(null);
    setDirection(dir);
    const prefix = dir === 'outward' ? 'OUT' : dir === 'inward_internal' ? 'INT' : 'INW';
    const yr = new Date().getFullYear();
    setInwardNo(`${officeConfig.officeCode}/${prefix}/${yr}/${String(postRecords.length + 1).padStart(4, '0')}`);
    setLetterType('Official');
    setPriority('Normal');
    setDeliveryMode('Post');
    setSenderOrRecipient('');
    setSubject('');
    setLetterDate(todayIso);
    setReceivedDate(todayIso);
    setFileNo('');
    setRoutedBranch('B01');
    setRoutedOfficerUid('');
    setCallUpDate('');
    setSlaDays('7');
    setMailStatus('Assigned');
    setRemarks('');
    setShowLetterModal(true);
  };

  const openEditLetter = (rec: GovernancePlanRecord) => {
    setEditingLetter(rec);
    setDirection(getMailDirection(rec));
    setInwardNo(rec.fields?.inwardNo || '');
    setLetterType((rec.fields?.letterType as LetterType) || 'Official');
    setPriority((rec.fields?.priority as LetterPriority) || 'Normal');
    setDeliveryMode((rec.fields?.deliveryMode as DeliveryMode) || 'Post');
    setSenderOrRecipient(rec.fields?.senderOrRecipient || '');
    setSubject(rec.titleOrItem || '');
    setLetterDate(rec.fields?.letterDate || todayIso);
    setReceivedDate(rec.fields?.receivedDate || todayIso);
    setFileNo(rec.fields?.fileNo || '');
    setRoutedBranch(rec.fields?.routedBranch || 'B01');
    setRoutedOfficerUid(rec.fields?.routedOfficerUid || '');
    setCallUpDate(rec.fields?.callUpDate || '');
    setSlaDays(rec.fields?.slaDays || '7');
    setMailStatus(getMailStatus(rec));
    setRemarks(rec.fields?.remarks || '');
    setShowLetterModal(true);
  };

  const handleSaveLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    setBusy(true);
    setToast(null);
    try {
      const targetBranchDef = DS_BRANCH_AND_SOCIAL_OPTIONS.find((b) => b.key === routedBranch);
      const targetOfficer = staffMembers.find((m) => m.uid === routedOfficerUid);
      const govStatus: GovernancePlanStatus =
        mailStatus === 'Processed'
          ? 'final'
          : mailStatus === 'Action Taken'
          ? 'approved'
          : mailStatus === 'Assigned' || mailStatus === 'For Signature'
          ? 'submitted'
          : 'draft';

      const fields: Record<string, string> = {
        ...(editingLetter?.fields || {}),
        direction,
        inwardNo: inwardNo.trim(),
        letterType,
        priority,
        deliveryMode,
        senderOrRecipient: senderOrRecipient.trim(),
        letterDate,
        receivedDate,
        receivedByName: editingLetter?.fields?.receivedByName || currentOfficerName,
        fileNo: fileNo.trim(),
        routedBranch,
        routedOfficerUid,
        routedOfficerName: targetOfficer?.displayName || '',
        callUpDate,
        slaDays: slaDays.trim() || '7',
        mailStatus,
        remarks: remarks.trim(),
      };
      const divName = targetBranchDef?.divisionName || 'පාලන අංශය (Administration Division)';
      const yr = (receivedDate || todayIso).slice(0, 4);

      if (editingLetter) {
        await updateGovernancePlan(
          editingLetter.id,
          {
            subCategory: direction,
            planYear: yr,
            divisionName: divName,
            titleOrItem: subject.trim(),
            fields,
            status: govStatus,
          },
          user
        );
        setToast({
          type: 'ok',
          text: t(lang, 'ලිපියේ තොරතුරු යාවත්කාලීන කරන ලදී.', 'Letter entry updated.', 'கடிதம் புதுப்பிக்கப்பட்டது.'),
        });
      } else {
        await createGovernancePlan(
          {
            moduleId: 'post_mail',
            subCategory: direction,
            planYear: yr,
            divisionName: divName,
            titleOrItem: subject.trim(),
            fields,
            status: govStatus,
          },
          user,
          currentOfficerName,
          currentRoleLabel
        );
        setToast({
          type: 'ok',
          text: t(
            lang,
            'ලිපිය ලියාපදිංචි කර අදාළ අංශය/නිලධාරියා වෙත යොමු කරන ලදී.',
            'Letter registered & routed successfully.',
            'கடிதம் பதிவு செய்யப்பட்டு அனுப்பப்பட்டது.'
          ),
        });
      }
      setShowLetterModal(false);
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save letter.',
      });
    } finally {
      setBusy(false);
    }
  };

  // Strictly only updates 'fields' & 'status' so firestore.rules canActOnRoutedMail passes!
  const handleRecordOfficerAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectTarget) return;
    setBusy(true);
    setToast(null);
    try {
      const govStatus: GovernancePlanStatus =
        actionStatus === 'Processed' ? 'final' : actionStatus === 'Action Taken' ? 'approved' : 'submitted';
      await updateGovernancePlan(
        inspectTarget.id,
        {
          fields: {
            ...(inspectTarget.fields || {}),
            mailStatus: actionStatus,
            officerActionStatus: actionStatus,
            officerActionNote: actionNote.trim(),
            officerActionBy: currentOfficerName,
            officerActionDate: todayIso,
          },
          status: govStatus,
        },
        user
      );
      setInspectTarget(null);
      setActionNote('');
      setToast({
        type: 'ok',
        text: t(lang, 'ඔබගේ ක්‍රියාමාර්ගය සාර්ථකව සටහන් කරන ලදී.', 'Action recorded on routed letter.', 'நடவடிக்கை பதிவு செய்யப்பட்டது.'),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not record action.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    exportRowsToExcelXlsx({
      filename: `Post_Mail_Register_${officeConfig.officeCode.replace(/\W+/g, '_')}_${todayIso}.xlsx`,
      sheetName: 'PostRegister',
      headers: [
        'Inward/Outward No',
        'Direction',
        'Type',
        'Priority',
        'Delivery Mode',
        'From / To',
        'Subject',
        'Letter Date',
        'Received Date',
        'Received By',
        'Branch',
        'File No',
        'Status',
        'Assigned Officer',
        'Call-Up (BF)',
        'Action Note',
      ],
      rows: filteredRecords.map((r) => [
        r.fields?.inwardNo || '',
        getMailDirection(r),
        r.fields?.letterType || '',
        r.fields?.priority || '',
        r.fields?.deliveryMode || '',
        r.fields?.senderOrRecipient || '',
        r.titleOrItem || '',
        r.fields?.letterDate || '',
        r.fields?.receivedDate || '',
        r.fields?.receivedByName || r.submittedByName || '',
        r.divisionName || '',
        r.fields?.fileNo || '',
        getMailStatus(r),
        r.fields?.routedOfficerName || '',
        r.fields?.callUpDate || '',
        r.fields?.officerActionNote || '',
      ]),
    });
  };

  const handleExportWord = () => {
    exportRowsToWordDoc({
      filename: `Post_Mail_Register_${todayIso}.doc`,
      officeTitle: lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn,
      sectionTitle: `Documents Inward / Outward Register (Code: ${officeConfig.officeCode})`,
      subtitle: `Date: ${todayIso} · Records: ${filteredRecords.length}`,
      headers: ['No.', 'Type/Priority', 'From / Subject', 'Date', 'Branch / File', 'Status / Assigned'],
      rows: filteredRecords.map((r) => [
        r.fields?.inwardNo || '-',
        `${r.fields?.letterType || ''} (${r.fields?.priority || ''})`,
        `${r.fields?.senderOrRecipient || ''} — ${r.titleOrItem || ''}`,
        r.fields?.receivedDate || r.fields?.letterDate || '',
        `${r.divisionName || ''} / ${r.fields?.fileNo || '-'}`,
        `${getMailStatus(r)} (${r.fields?.routedOfficerName || 'Branch'})`,
      ]),
    });
  };

  const topTabs: { key: PostTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'inward', label: t(lang, 'ලැබෙන තැපැල්', 'Inward', 'உள்வருகை'), icon: Inbox },
    { key: 'inward_internal', label: t(lang, 'අභ්‍යන්තර', 'Inward Internal', 'உள்'), icon: ArrowLeftRight },
    { key: 'outward', label: t(lang, 'යවන තැපැල්', 'Outward', 'வெளி'), icon: Send },
    { key: 'signature', label: t(lang, 'අත්සන් සඳහා', 'Signature', 'கையொப்பம்'), icon: PenTool },
    { key: 'files', label: t(lang, 'ලිපිගොනු', 'Files', 'கோப்புகள்'), icon: FolderOpen },
    { key: 'inward_reports', label: t(lang, 'ලැබීම් වාර්තා', 'Inward Reports', 'உள் அறிக்கை'), icon: Search },
    { key: 'outward_reports', label: t(lang, 'යැවීම් වාර්තා', 'Outward Reports', 'வெளி அறிக்கை'), icon: Search },
    { key: 'search', label: t(lang, 'සෙවුම', 'Search', 'தேடல்'), icon: Search },
  ];

  const officerBranch = identity.staffProfile?.staffDivision || officeConfig.officeNameEn;
  const pageTitle =
    activeTab === 'outward'
      ? t(lang, 'ලේඛන පිටතට යැවීමේ ලේඛනය', 'Documents Outward Register', 'வெளிச்செல்லும் கடித பதிவேடு')
      : activeTab === 'inward_internal'
      ? t(lang, 'අභ්‍යන්තර ලිපි ලේඛනය', 'Internal Correspondence Register', 'உள் கடித பதிவேடு')
      : activeTab === 'signature'
      ? t(lang, 'අත්සන් සඳහා යොමු කළ ලිපි', 'Pending Signature Queue', 'கையொப்பத்திற்கு நிலுவை')
      : activeTab === 'files'
      ? t(lang, 'ලිපිගොනු අනුව ලේඛනය', 'Correspondence Files Index', 'கோப்புப் பட்டியல்')
      : t(lang, 'ලේඛන ලැබීමේ ලේඛනය', 'Documents Inward Register', 'உள்வரும் ஆவணப் பதிவேடு');

  return (
    <div className="space-y-4">
      {/* Top Horizontal Icon Tab Bar */}
      <nav className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm px-4 py-3 flex items-center gap-2 overflow-x-auto">
        {topTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className="flex flex-col items-center justify-center gap-1.5 min-w-[78px] px-2 py-1.5 rounded-xl cursor-pointer shrink-0 group"
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-blue-50 dark:group-hover:bg-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  active
                    ? 'text-blue-700 dark:text-blue-300'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Breadcrumb & Role/Office Code Pills */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
          <span className="w-6 h-6 rounded-lg bg-blue-600 text-white inline-flex items-center justify-center text-[11px] font-bold">
            P
          </span>
          <span>{officeConfig.appTitle.split(' ')[0]}</span>
          <span className="text-slate-400">›</span>
          <span className="text-slate-500 dark:text-slate-400 font-medium">{pageTitle}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px]">
            <UserCheck className="w-3 h-3" />
            {currentRoleLabel}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-[11px] max-w-[200px] truncate">
            <Building2 className="w-3 h-3 shrink-0" />
            <span className="truncate">{officerBranch}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono-tabular font-semibold text-[11px]">
            <Hash className="w-3 h-3" />
            Code: {officeConfig.officeCode}
          </span>
        </div>
      </div>

      {/* Header + Call-Up (BF) & SLA + New Entry */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-xl font-display font-extrabold text-slate-950 dark:text-white">
              {pageTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(
                lang,
                'ලැබෙන/යවන සියලු ලිපි, අංශ යොමු කිරීම් සහ නිලධාරී ක්‍රියාමාර්ග කළමනාකරණය කරන්න.',
                'Manage all incoming correspondence, branch routing & officer assignments',
                'அனைத்து கடிதங்கள் மற்றும் ஒதுக்கீடுகளை நிர்வகிக்கவும்'
              )}
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBfModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border-2 border-amber-400 dark:border-amber-600 text-amber-950 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 cursor-pointer"
          >
            <AlarmClock className="w-4 h-4 text-amber-600" />
            <span>Call-Up (BF) &amp; SLA</span>
            {kpis.dueBf > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono-tabular">
                {kpis.dueBf}
              </span>
            )}
          </button>

          {canEnterMail && (
            <button
              type="button"
              onClick={() => openCreateLetter()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'නව ලිපියක් ඇතුළත් කරන්න', 'New Letter', 'புதிய கடிதம்')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Clean KPI Cards (matching screenshot) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex items-center gap-3.5 shadow-sm">
          <span className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </span>
          <div>
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-slate-950 dark:text-white leading-none">
              {kpis.today}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mt-1">
              {t(lang, 'අද ලැබුණු ලිපි', "Today's Letters", 'இன்றைய கடிதங்கள்')}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex items-center gap-3.5 shadow-sm">
          <span className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Inbox className="w-5 h-5" />
          </span>
          <div>
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-slate-950 dark:text-white leading-none">
              {kpis.pendingReceipt}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mt-1">
              {t(lang, 'භාරගැනීමට', 'Pending Receipt', 'பெறப்படாதவை')}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex items-center gap-3.5 shadow-sm">
          <span className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/70 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </span>
          <div>
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-slate-950 dark:text-white leading-none">
              {kpis.assignedAction}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mt-1">
              {t(lang, 'පවරා ඇති / ක්‍රියාමාර්ග', 'Assigned / Action', 'ஒதுக்கப்பட்டவை')}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex items-center gap-3.5 shadow-sm">
          <span className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </span>
          <div>
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-slate-950 dark:text-white leading-none">
              {kpis.processed}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mt-1">
              {t(lang, 'අවසන් කළ', 'Processed', 'முடிக்கப்பட்டவை')}
            </p>
          </div>
        </div>
      </div>

      {/* Role Info Strip */}
      <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-4 py-2.5 flex items-center gap-2 text-xs text-indigo-900 dark:text-indigo-200">
        <Info className="w-4 h-4 text-indigo-600 shrink-0" />
        <span>
          <strong>{canEnterMail ? 'Subject Officer / Admin' : 'Staff Member'}</strong> —{' '}
          {canEnterMail
            ? t(
                lang,
                'සියලු ලිපි ඇතුළත් කර අදාළ අංශයට සහ නිලධාරියාට යොමු කළ හැක.',
                'Register incoming/outward letters and route them directly to branches and officers.',
                'கடிதங்களைப் பதிவு செய்து பிரிவுகளுக்கு அனுப்பவும்.'
              )
            : t(
                lang,
                'ඔබට හෝ ඔබගේ අංශයට යොමු කළ ලිපි පරීක්ෂා කර ක්‍රියාමාර්ග සටහන් කරන්න.',
                'View and record action taken on letters assigned to you or your branch.',
                'உங்களுக்கு ஒதுக்கப்பட்ட கடிதங்களைப் பார்த்து நடவடிக்கை எடுக்கவும்.'
              )}
        </span>
      </div>

      {toast && (
        <div
          className={`no-print rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Reports Views */}
      {(activeTab === 'inward_reports' || activeTab === 'outward_reports') ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {activeTab === 'outward_reports' ? 'Outward Letters Summary by Branch' : 'Inward Letters Summary by Branch'}
            </h3>
            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </button>
              <button
                type="button"
                onClick={handleExportWord}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> Word
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-4 font-bold">Branch / Division</th>
                  <th className="py-3 px-4 font-bold text-right">Total</th>
                  <th className="py-3 px-4 font-bold text-right">Actioned / Processed</th>
                  <th className="py-3 px-4 font-bold text-right">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportByBranch.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">No correspondence records yet.</td>
                  </tr>
                ) : (
                  reportByBranch.map(([div, row]) => (
                    <tr key={div}>
                      <td className="py-2.5 px-4 font-semibold">{div}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-bold">{row.total}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-emerald-700 dark:text-emerald-300">{row.actioned}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-amber-700 dark:text-amber-300">{row.pending}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Main Register Card with Full Filter Toolbar */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <span>{pageTitle}</span>
            </h3>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 no-print">
              <button type="button" onClick={handleExportExcel} className="hover:text-emerald-700 font-semibold cursor-pointer">
                Excel
              </button>
              <span>·</span>
              <button type="button" onClick={handleExportWord} className="hover:text-blue-700 font-semibold cursor-pointer">
                Word
              </button>
              <span>·</span>
              <button type="button" onClick={() => window.print()} className="hover:text-slate-900 font-semibold cursor-pointer">
                Print
              </button>
              <span>·</span>
              <span className="font-mono-tabular">{new Date().toLocaleDateString()}</span>
            </div>
          </div>

          {/* Filter Toolbar (matching screenshot including Delivery Mode dropdown) */}
          <div className="no-print px-5 py-4 border-b border-slate-200 dark:border-slate-700 space-y-3 bg-slate-50/40 dark:bg-slate-800/30">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-2.5 items-end">
              <div className="lg:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyFilters();
                  }}
                  placeholder="Search letters..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Status</label>
                <select
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="all">All Status</option>
                  <option value="Pending Receipt">Pending Receipt</option>
                  <option value="Assigned">Assigned</option>
                  <option value="For Signature">For Signature</option>
                  <option value="Action Taken">Action Taken</option>
                  <option value="Processed">Processed</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Type</label>
                <select
                  value={draftType}
                  onChange={(e) => setDraftType(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="all">All Types</option>
                  {LETTER_TYPES.map((lt) => (
                    <option key={lt} value={lt}>{lt}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Priority</label>
                <select
                  value={draftPriority}
                  onChange={(e) => setDraftPriority(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="all">All Priority</option>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Mode</label>
                <select
                  value={draftMode}
                  onChange={(e) => setDraftMode(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-blue-400 dark:border-blue-600 bg-white dark:bg-slate-950 text-xs font-medium"
                >
                  <option value="all">All</option>
                  {DELIVERY_MODES.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Date From</label>
                <input
                  type="date"
                  value={draftDateFrom}
                  onChange={(e) => setDraftDateFrom(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Date To</label>
                <input
                  type="date"
                  value={draftDateTo}
                  onChange={(e) => setDraftDateTo(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500">
                {activeFiltersCount === 0
                  ? 'No active filters'
                  : `${activeFiltersCount} active filter(s) · ${filteredRecords.length} match(es)`}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>Per page:</span>
                  <select
                    value={perPage}
                    onChange={(e) => setPerPage(Number(e.target.value) || 25)}
                    className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={applyFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Apply Filters</span>
                </button>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>

          {/* Register Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 font-bold">{activeTab === 'outward' ? 'Outward No.' : 'Inward No.'}</th>
                  <th className="py-3 px-4 font-bold">Type / Priority</th>
                  <th className="py-3 px-4 font-bold">{activeTab === 'outward' ? 'To / Subject' : 'From / Subject'}</th>
                  <th className="py-3 px-4 font-bold">Dates / Received By</th>
                  <th className="py-3 px-4 font-bold">Branch / File</th>
                  <th className="py-3 px-4 font-bold">Status / Assigned To</th>
                  <th className="py-3 px-4 font-bold text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <Mail className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                      <p className="text-xs font-medium">
                        {t(lang, 'ලිපි වාර්තා හමු නොවීය.', 'No letters match the current view.', 'கடிதங்கள் எதுவும் இல்லை.')}
                      </p>
                      {canEnterMail && (
                        <button
                          type="button"
                          onClick={() => openCreateLetter()}
                          className="mt-2 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          + {t(lang, 'පළමු ලිපිය ඇතුළත් කරන්න', 'Register first letter', 'முதல் கடிதத்தைப் பதிவு செய்')}
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.slice(0, perPage).map((rec) => {
                    const st = getMailStatus(rec);
                    const prio = rec.fields?.priority || 'Normal';
                    const isRoutedToMe =
                      rec.fields?.routedOfficerUid === user.uid ||
                      (rec.fields?.routedBranch &&
                        (identity.assignedBranches || []).includes(rec.fields.routedBranch as never)) ||
                      (rec.fields?.routedBranch === 'SOCIAL' && (identity.assignedSections || []).length > 0);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 align-top">
                        <td className="py-3 px-4 font-mono-tabular font-bold text-blue-700 dark:text-blue-300 whitespace-nowrap">
                          <div>{rec.fields?.inwardNo || rec.id.slice(-6)}</div>
                          {rec.fields?.deliveryMode && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              {rec.fields.deliveryMode}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{rec.fields?.letterType || 'Official'}</div>
                          <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${priorityBadgeClass(prio)}`}>
                            {prio}
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className="font-bold text-slate-950 dark:text-white">{rec.titleOrItem}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{rec.fields?.senderOrRecipient || '-'}</div>
                          {rec.fields?.officerActionNote && (
                            <div className="mt-1 px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[11px] text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                              Action: {rec.fields.officerActionNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                          <div>Rec: {rec.fields?.receivedDate || '-'}</div>
                          <div>Ltr: {rec.fields?.letterDate || '-'}</div>
                          <div className="font-sans text-slate-500 mt-0.5">{rec.fields?.receivedByName || rec.submittedByName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{rec.divisionName}</div>
                          {rec.fields?.fileNo && (
                            <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">File: {rec.fields.fileNo}</div>
                          )}
                          {rec.fields?.callUpDate && (
                            <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                              BF: {rec.fields.callUpDate}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusBadgeClass(st)}`}>
                            {st}
                          </span>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {rec.fields?.routedOfficerName || t(lang, 'අංශයට යොමු කර ඇත', 'Branch Queue', 'பிரிவு வரிசை')}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            {(isRoutedToMe || canEnterMail) && (
                              <button
                                type="button"
                                title="Inspect & Record Action"
                                onClick={() => {
                                  setInspectTarget(rec);
                                  setActionStatus(st === 'Processed' ? 'Processed' : 'Action Taken');
                                  setActionNote(rec.fields?.officerActionNote || '');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 text-[11px] font-bold hover:bg-indigo-100 cursor-pointer"
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                <span>{t(lang, 'ක්‍රියා', 'Action', 'செயல்')}</span>
                              </button>
                            )}
                            {canEnterMail && (
                              <>
                                <button
                                  type="button"
                                  title="Edit"
                                  onClick={() => openEditLetter(rec)}
                                  className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete"
                                  onClick={() => setDeleteTarget(rec)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New / Edit Letter Modal */}
      {showLetterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveLetter}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {editingLetter ? 'Edit Correspondence Entry' : 'Register & Route New Letter'}
              </h3>
              <button type="button" onClick={() => setShowLetterModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Register</label>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'inward' | 'inward_internal' | 'outward')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="inward">Inward (External)</option>
                  <option value="inward_internal">Inward Internal</option>
                  <option value="outward">Outward</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Inward / Outward No.</label>
                <input
                  type="text"
                  required
                  value={inwardNo}
                  onChange={(e) => setInwardNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Delivery Mode</label>
                <select
                  value={deliveryMode}
                  onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {DELIVERY_MODES.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Letter Type</label>
                <select
                  value={letterType}
                  onChange={(e) => setLetterType(e.target.value as LetterType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {LETTER_TYPES.map((lt) => <option key={lt} value={lt}>{lt}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as LetterPriority)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select
                  value={mailStatus}
                  onChange={(e) => setMailStatus(e.target.value as MailStatusLabel)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="Pending Receipt">Pending Receipt</option>
                  <option value="Assigned">Assigned</option>
                  <option value="For Signature">For Signature</option>
                  <option value="Action Taken">Action Taken</option>
                  <option value="Processed">Processed</option>
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  {direction === 'outward' ? 'Recipient / Institution' : 'Sender / Institution'}
                </label>
                <input
                  type="text"
                  value={senderOrRecipient}
                  onChange={(e) => setSenderOrRecipient(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">File Reference No.</label>
                <input
                  type="text"
                  value={fileNo}
                  onChange={(e) => setFileNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Letter Date</label>
                <input
                  type="date"
                  value={letterDate}
                  onChange={(e) => setLetterDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Received / Dispatched Date</label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Call-Up (BF) Date</label>
                <input
                  type="date"
                  value={callUpDate}
                  onChange={(e) => setCallUpDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Route to Branch</label>
                <select
                  value={routedBranch}
                  onChange={(e) => {
                    setRoutedBranch(e.target.value);
                    setRoutedOfficerUid('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.key}>{b.divisionName}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Route to Specific Officer (Optional)</label>
                <select
                  value={routedOfficerUid}
                  onChange={(e) => setRoutedOfficerUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">-- Whole Branch Queue --</option>
                  {branchOfficers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.designation || m.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold mb-1">Remarks / Instructions</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setShowLetterModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Saving...' : editingLetter ? 'Update Entry' : 'Register & Route'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Routed Officer Action Modal */}
      {inspectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <form
            onSubmit={handleRecordOfficerAction}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {t(lang, 'ලිපිය පරීක්ෂා කර ක්‍රියාමාර්ග සටහන් කරන්න', 'Inspect & Record Action', 'கடித நடவடிக்கை பதிவு')}
              </h3>
              <button type="button" onClick={() => setInspectTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs space-y-1">
              <p className="font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                {inspectTarget.fields?.inwardNo} · {inspectTarget.fields?.deliveryMode || 'Post'}
              </p>
              <p className="font-bold text-slate-950 dark:text-white">{inspectTarget.titleOrItem}</p>
              <p className="text-slate-600 dark:text-slate-300">
                From: {inspectTarget.fields?.senderOrRecipient || '-'} · Branch: {inspectTarget.divisionName}
              </p>
              {inspectTarget.fields?.remarks && (
                <p className="text-slate-500 italic">Note: {inspectTarget.fields.remarks}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Action Status</label>
              <select
                value={actionStatus}
                onChange={(e) => setActionStatus(e.target.value as 'Action Taken' | 'Processed' | 'For Signature')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="Action Taken">Action Taken (ක්‍රියාමාර්ග ගන්නා ලදී)</option>
                <option value="For Signature">For Signature (අත්සන් සඳහා)</option>
                <option value="Processed">Processed / Completed (අවසන්)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Officer Action Minute / Note *</label>
              <textarea
                rows={3}
                required
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Write reply reference, file update, or instructions carried out..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInspectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Action'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Call-Up (BF) & SLA Modal */}
      {showBfModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <AlarmClock className="w-5 h-5 text-amber-600" />
                <span>Call-Up (BF) &amp; SLA Queue ({bfItems.length})</span>
              </h3>
              <button type="button" onClick={() => setShowBfModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {bfItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No pending Call-Up (BF) letters right now.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {bfItems.map((item) => {
                  const overdue = (item.fields?.callUpDate || '') <= todayIso;
                  return (
                    <div key={item.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{item.titleOrItem}</p>
                        <p className="text-[11px] text-slate-500 font-mono-tabular">
                          {item.fields?.inwardNo} · {item.divisionName}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-mono-tabular font-bold shrink-0 ${
                          overdue
                            ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200'
                            : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200'
                        }`}
                      >
                        BF: {item.fields?.callUpDate}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        lang={lang}
        title={t(lang, 'ලිපිය ඉවත් කරන්නද?', 'Delete Letter Entry?', 'கடிதத்தை நீக்கவா?')}
        description={`${deleteTarget?.fields?.inwardNo || ''} — ${deleteTarget?.titleOrItem || ''}`}
        confirmLabel={t(lang, 'ඉවත් කරන්න', 'Delete', 'நீக்கு')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
        variant="danger"
        loading={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          try {
            await deleteGovernancePlan(deleteTarget.id);
            setDeleteTarget(null);
            await onRefresh();
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
};
