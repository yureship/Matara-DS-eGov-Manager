import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  ArrowLeftRight,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderOpen,
  HardDrive,
  Hash,
  Inbox,
  Info,
  Loader2,
  Mail,
  Megaphone,
  MessageSquare,
  PenTool,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  ScanLine,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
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
  generateStampVerifyCode,
  ResolvedIdentity,
  updateGovernancePlan,
} from '../services/firestoreService';
import {
  analyzeScannedLetterWithAi,
  deleteFirestoreTempScan,
  ExternalStorageProvider,
  isFirestoreTempScanUrl,
  loadFirestoreTempScanDataUrl,
  loadPostScanStorageConfig,
  PostScanStorageConfig,
  readFileAsNormalizedPayload,
  savePostScanStorageConfig,
  uploadScanToExternalStorage,
} from '../services/postScanService';
import { EPostItemRecord, markEPostConverted } from '../services/smartOpsService';
import { User } from 'firebase/auth';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from '../utils/sriLankaUtils';
import { getBranchLabel } from '../utils/officeOpsCatalog';
import { exportRowsToExcelXlsx, exportRowsToWordDoc } from '../utils/exportAndExcelUtils';
import { SaveToMyDriveButton } from './SaveToMyDriveButton';
import { buildKeyValueWordDocBlob, buildRowsWordDocBlob } from '../services/userDriveService';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { DigitalQrApprovalStamp } from './DigitalQrApprovalStamp';
import { EPostConnectPanel } from './EPostConnectPanel';

type PostTab =
  | 'inward'
  | 'inward_internal'
  | 'outward'
  | 'signature'
  | 'epost'
  | 'connect'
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

const DELIVERY_MODES: { value: DeliveryMode; si: string; en: string; ta: string }[] = [
  { value: 'Post', si: '📮 තැපැල් (Post)', en: '📮 Post', ta: '📮 தபால்' },
  { value: 'Email', si: '✉️ විද්‍යුත් තැපෑල (Email)', en: '✉️ Email', ta: '✉️ மின்னஞ்சல்' },
  { value: 'Fax', si: '📠 ෆැක්ස් (Fax)', en: '📠 Fax', ta: '📠 தொலைநகல்' },
  { value: 'Registered Post', si: '📬 ලියාපදිංචි තැපැල්', en: '📬 Registered Post', ta: '📬 பதிவுத் தபால்' },
  { value: 'By Hand', si: '✋ අතින් භාරදුන්', en: '✋ By Hand', ta: '✋ நேரில்' },
  { value: 'Courier', si: '🚚 කුරියර් (Courier)', en: '🚚 Courier', ta: '🚚 கூரியர்' },
];

const LETTER_TYPE_CATALOG: { value: LetterType; si: string; en: string; ta: string }[] = [
  { value: 'Official', si: 'රාජකාරි', en: 'Official', ta: 'அலுவலகம்' },
  { value: 'Public / Citizen', si: 'මහජන / පුරවැසි', en: 'Public / Citizen', ta: 'பொது / குடிமகன்' },
  { value: 'Circular', si: 'චක්‍රලේඛ', en: 'Circular', ta: 'சுற்றறிக்கை' },
  { value: 'RTI Request', si: 'තොරතුරු දැනගැනීමේ (RTI)', en: 'RTI Request', ta: 'தகவல் அறியும் உரிமை' },
  { value: 'Memo', si: 'සිහිකැඳවීම් (Memo)', en: 'Memo', ta: 'குறிப்பாணை' },
  { value: 'Audit / Legal', si: 'විගණන / නීති', en: 'Audit / Legal', ta: 'தணிக்கை / சட்டம்' },
];

const PRIORITY_CATALOG: { value: LetterPriority; si: string; en: string; ta: string }[] = [
  { value: 'Normal', si: 'සාමාන්‍ය', en: 'Normal', ta: 'சாதாரண' },
  { value: 'Urgent', si: 'හදිසි', en: 'Urgent', ta: 'அவசர' },
  { value: 'Top Urgent', si: 'අති හදිසි', en: 'Top Urgent', ta: 'மிக அவசர' },
  { value: 'Confidential', si: 'රහසිගත', en: 'Confidential', ta: 'ரகசியம்' },
];

const MAIL_STATUS_CATALOG: { value: MailStatusLabel; si: string; en: string; ta: string }[] = [
  { value: 'Pending Receipt', si: 'භාරගැනීමට පොරොත්තු', en: 'Pending Receipt', ta: 'பெற நிலுவை' },
  { value: 'Assigned', si: 'අංශයට / නිලධාරීට පවරා ඇත', en: 'Assigned', ta: 'ஒதுக்கப்பட்டது' },
  { value: 'For Signature', si: 'අත්සන් සඳහා', en: 'For Signature', ta: 'கையொப்பத்திற்கு' },
  { value: 'Action Taken', si: 'ක්‍රියාමාර්ග ගෙන ඇත', en: 'Action Taken', ta: 'நடவடிக்கை எடுக்கப்பட்டது' },
  { value: 'Processed', si: 'අවසන් කළා', en: 'Processed', ta: 'முடிக்கப்பட்டது' },
];

const LETTER_TYPES: LetterType[] = LETTER_TYPE_CATALOG.map((l) => l.value);
const PRIORITIES: LetterPriority[] = PRIORITY_CATALOG.map((p) => p.value);

function getDeliveryModeLabel(val: string, lang: AppLanguage): string {
  const m = DELIVERY_MODES.find((x) => x.value === val);
  return m ? m[lang] || m.en : val;
}

function getLetterTypeLabel(val: string, lang: AppLanguage): string {
  const item = LETTER_TYPE_CATALOG.find((x) => x.value === val);
  return item ? item[lang] || item.en : val;
}

function getPriorityLabel(val: string, lang: AppLanguage): string {
  const item = PRIORITY_CATALOG.find((x) => x.value === val);
  return item ? item[lang] || item.en : val;
}

function getMailStatusDisplayLabel(val: MailStatusLabel, lang: AppLanguage): string {
  const item = MAIL_STATUS_CATALOG.find((x) => x.value === val);
  return item ? item[lang] || item.en : val;
}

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

  // Scan OCR & External Unlimited Storage State (zero Firebase Storage / zero Firestore blobs)
  const scanFileInputRef = useRef<HTMLInputElement | null>(null);
  const scanCameraInputRef = useRef<HTMLInputElement | null>(null);
  const [storageConfig, setStorageConfig] = useState<PostScanStorageConfig>({
    provider: 'apps_script_drive',
    endpointUrl: '',
    cloudinaryCloudName: '',
    cloudinaryUploadPreset: '',
    driveFolderHint: 'Matara_DS_Post_Mail_Scans',
  });
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [savingStorageCfg, setSavingStorageCfg] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanUploadBusy, setScanUploadBusy] = useState(false);
  const [scanBanner, setScanBanner] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [pendingScanLocal, setPendingScanLocal] = useState<{
    base64: string;
    mimeType: string;
    fileName: string;
    previewObjectUrl: string;
  } | null>(null);
  const [scanFileUrl, setScanFileUrl] = useState('');
  const [scanPreviewUrl, setScanPreviewUrl] = useState('');
  const [scanDownloadUrl, setScanDownloadUrl] = useState('');
  const [scanFileId, setScanFileId] = useState('');
  const [scanFileName, setScanFileName] = useState('');
  const [scanMimeType, setScanMimeType] = useState('');
  const [scanStorageProvider, setScanStorageProvider] = useState('');

  // Scanned Document Viewer Modal (available to routed Branch Heads & Officers)
  const [viewScanTarget, setViewScanTarget] = useState<GovernancePlanRecord | null>(null);
  const [resolvedBlobUrl, setResolvedBlobUrl] = useState<string>('');
  const [loadingBlobPreview, setLoadingBlobPreview] = useState(false);

  // Routed Officer Inspect & Action Modal (compatible with canActOnRoutedMail in firestore.rules)
  const [inspectTarget, setInspectTarget] = useState<GovernancePlanRecord | null>(null);
  const [actionStatus, setActionStatus] = useState<'Action Taken' | 'Processed' | 'For Signature'>('Action Taken');
  const [actionNote, setActionNote] = useState('');
  const [aoSignTarget, setAoSignTarget] = useState<GovernancePlanRecord | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<GovernancePlanRecord | null>(null);

  useEffect(() => {
    void loadPostScanStorageConfig().then(setStorageConfig);
  }, []);

  useEffect(() => {
    const rawUrl = viewScanTarget?.fields?.scanFileUrl || '';
    if (!viewScanTarget || !isFirestoreTempScanUrl(rawUrl)) {
      setResolvedBlobUrl('');
      setLoadingBlobPreview(false);
      return;
    }
    let cancelled = false;
    setLoadingBlobPreview(true);
    void loadFirestoreTempScanDataUrl(rawUrl).then((dataUrl) => {
      if (!cancelled) {
        setResolvedBlobUrl(dataUrl || '');
        setLoadingBlobPreview(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [viewScanTarget]);

  const canEnterMail =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    identity.isExecutiveOversight ||
    Boolean(identity.staffProfile?.canEnterPostMail) ||
    Boolean(identity.staffProfile?.canManageOfficeOps);

  const canConfigureStorage =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    Boolean(identity.staffProfile?.canSyncSheets);

  const canSeeAllMail =
    canEnterMail ||
    identity.staffProfile?.role === 'section_head' ||
    identity.staffProfile?.role === 'branch_staff_officer';

  const canSignAsAo =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    identity.isExecutiveOversight ||
    identity.effectiveRole === 'administrative_officer' ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'assistant_ds' ||
    identity.effectiveRole === 'section_head';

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
    setPendingScanLocal(null);
    setScanBanner(null);
    setScanFileUrl('');
    setScanPreviewUrl('');
    setScanDownloadUrl('');
    setScanFileId('');
    setScanFileName('');
    setScanMimeType('');
    setScanStorageProvider('');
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
    setPendingScanLocal(null);
    setScanBanner(null);
    setScanFileUrl(rec.fields?.scanFileUrl || '');
    setScanPreviewUrl(rec.fields?.scanPreviewUrl || rec.fields?.scanFileUrl || '');
    setScanDownloadUrl(rec.fields?.scanDownloadUrl || rec.fields?.scanFileUrl || '');
    setScanFileId(rec.fields?.scanFileId || '');
    setScanFileName(rec.fields?.scanFileName || '');
    setScanMimeType(rec.fields?.scanMimeType || '');
    setScanStorageProvider(rec.fields?.scanStorageProvider || '');
    setShowLetterModal(true);
  };

  const isExternalStorageReady =
    storageConfig.provider === 'firestore_temp' ||
    (storageConfig.provider === 'cloudinary' &&
      Boolean(storageConfig.cloudinaryCloudName.trim() && storageConfig.cloudinaryUploadPreset.trim())) ||
    ((storageConfig.provider === 'apps_script_drive' || storageConfig.provider === 'cloudflare_r2') &&
      Boolean(storageConfig.endpointUrl.trim()));

  const handleScanFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    setScanBusy(true);
    setScanBanner(null);
    try {
      const payload = await readFileAsNormalizedPayload(file);
      setPendingScanLocal(payload);
      setScanFileName(payload.fileName);
      setScanMimeType(payload.mimeType);

      let ocrApplied = false;
      let ocrNote = '';
      try {
        const aiRes = await analyzeScannedLetterWithAi({
          fileBase64: payload.base64,
          mimeType: payload.mimeType,
          directionHint: direction,
          officeName: lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn,
        });
        if (!editingLetter) {
          setDirection(aiRes.detectedDirection);
        }
        if (aiRes.subject) setSubject(aiRes.subject);
        if (aiRes.senderOrRecipient) setSenderOrRecipient(aiRes.senderOrRecipient);
        if (aiRes.externalRefNo) setFileNo(aiRes.externalRefNo);
        if (aiRes.letterDate) setLetterDate(aiRes.letterDate);
        if (LETTER_TYPES.includes(aiRes.letterType)) setLetterType(aiRes.letterType);
        if (PRIORITIES.includes(aiRes.priority)) setPriority(aiRes.priority);
        if (DELIVERY_MODES.some((m) => m.value === aiRes.deliveryMode)) {
          setDeliveryMode(aiRes.deliveryMode);
        }
        if (DS_BRANCH_AND_SOCIAL_OPTIONS.some((b) => b.key === aiRes.recommendedBranchKey)) {
          setRoutedBranch(aiRes.recommendedBranchKey);
          setRoutedOfficerUid('');
        }
        if (aiRes.summaryRemarks) setRemarks(aiRes.summaryRemarks);
        ocrApplied = true;
      } catch (ocrErr) {
        ocrNote = ocrErr instanceof Error ? ocrErr.message : 'OCR skipped';
      }

      // Upload immediately to unlimited external storage if configured (Drive / R2 / Cloudinary)
      if (isExternalStorageReady) {
        setScanUploadBusy(true);
        try {
          const uploaded = await uploadScanToExternalStorage({
            config: storageConfig,
            fileBase64: payload.base64,
            mimeType: payload.mimeType,
            fileName: payload.fileName,
            inwardNo: inwardNo.trim() || 'MAIL',
            direction,
            officeId: identity.officeId,
            uploadedByUid: user.uid,
          });
          setScanFileUrl(uploaded.fileUrl);
          setScanPreviewUrl(uploaded.previewUrl);
          setScanDownloadUrl(uploaded.downloadUrl);
          setScanFileId(uploaded.fileId);
          setScanFileName(uploaded.fileName);
          setScanMimeType(uploaded.mimeType);
          setScanStorageProvider(uploaded.storageProvider);
          setScanBanner({
            type: ocrApplied ? 'ok' : 'warn',
            text: ocrApplied
              ? t(
                  lang,
                  `AI මගින් පෝරමය ස්වයංක්‍රීයව පුරවා "${uploaded.storageProvider}" හි සුරකින ලදී (Firebase storage භාවිතා නොවේ). අවශ්‍ය නම් සංස්කරණය කර Save කරන්න.`,
                  `Form auto-filled by AI and scan archived in ${uploaded.storageProvider} (0 bytes in Firebase). Review/edit and Save.`,
                  `AI மூலம் படிவம் நிரப்பப்பட்டு ${uploaded.storageProvider} இல் சேமிக்கப்பட்டது.`
                )
              : t(
                  lang,
                  `ලිපිය ${uploaded.storageProvider} හි සුරකින ලදී. (${ocrNote})`,
                  `Scan saved to ${uploaded.storageProvider}. (${ocrNote})`,
                  `ஆவணம் ${uploaded.storageProvider} இல் சேமிக்கப்பட்டது.`
                ),
          });
        } catch (upErr) {
          setScanBanner({
            type: 'warn',
            text: t(
              lang,
              `${ocrApplied ? 'AI දත්ත පුරවන ලදී, නමුත් ' : ''}බාහිර ගබඩාවට යැවීමේ දෝෂයක්: ${upErr instanceof Error ? upErr.message : 'Upload failed'}. පහතින් සබැඳියක් හෝ සැකසුම් පරීක්ෂා කරන්න.`,
              `${ocrApplied ? 'AI fields filled, but ' : ''}External upload error: ${upErr instanceof Error ? upErr.message : 'Upload failed'}. Check storage config or paste link below.`,
              'வெளி சேமிப்பகப் பதிவேற்றப் பிழை.'
            ),
          });
        } finally {
          setScanUploadBusy(false);
        }
      } else {
        setScanBanner({
          type: 'warn',
          text: ocrApplied
            ? t(
                lang,
                'AI මගින් පෝරමය ස්වයංක්‍රීයව පුරවන ලදී! අනෙකුත් අංශ/නිලධාරීන්ට මෙම ලිපිය බැලීමට "බාහිර ගබඩා සැකසුම් (Google Drive / R2 / Cloudinary)" සම්බන්ධ කරන්න හෝ පහතින් Drive URL ඇතුළත් කරන්න.',
                'AI auto-filled the form! Configure External Storage (Google Drive / Cloudflare R2 / Cloudinary) or paste a Drive link below so routed officers can view the scan anytime.',
                'AI படிவத்தை நிரப்பியது! வெளி சேமிப்பகத்தை (Drive/R2/Cloudinary) இணைக்கவும்.'
              )
            : ocrNote,
        });
      }
    } catch (err) {
      setScanBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not read scanned file.',
      });
    } finally {
      setScanBusy(false);
    }
  };

  const handleRetryExternalUpload = async () => {
    if (!pendingScanLocal) return;
    setScanUploadBusy(true);
    setScanBanner(null);
    try {
      const uploaded = await uploadScanToExternalStorage({
        config: storageConfig,
        fileBase64: pendingScanLocal.base64,
        mimeType: pendingScanLocal.mimeType,
        fileName: pendingScanLocal.fileName,
        inwardNo: inwardNo.trim() || 'MAIL',
        direction,
        officeId: identity.officeId,
        uploadedByUid: user.uid,
      });
      setScanFileUrl(uploaded.fileUrl);
      setScanPreviewUrl(uploaded.previewUrl);
      setScanDownloadUrl(uploaded.downloadUrl);
      setScanFileId(uploaded.fileId);
      setScanFileName(uploaded.fileName);
      setScanMimeType(uploaded.mimeType);
      setScanStorageProvider(uploaded.storageProvider);
      setScanBanner({
        type: 'ok',
        text: t(
          lang,
          `ලිපිය "${uploaded.storageProvider}" වෙත සාර්ථකව උඩුගත කරන ලදී.`,
          `Scan uploaded cleanly to ${uploaded.storageProvider}.`,
          `${uploaded.storageProvider} இல் வெற்றிகரமாக பதிவேற்றப்பட்டது.`
        ),
      });
    } catch (err) {
      setScanBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'External upload failed.',
      });
    } finally {
      setScanUploadBusy(false);
    }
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

      const shouldAutoDeleteTemp =
        mailStatus === 'Processed' && isFirestoreTempScanUrl(scanFileUrl.trim());
      if (shouldAutoDeleteTemp) {
        await deleteFirestoreTempScan(scanFileId.trim() || scanFileUrl.trim());
      }
      const cleanScanUrl = shouldAutoDeleteTemp ? '' : scanFileUrl.trim();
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
        scanFileUrl: cleanScanUrl,
        scanPreviewUrl: shouldAutoDeleteTemp ? '' : (scanPreviewUrl.trim() || cleanScanUrl),
        scanDownloadUrl: shouldAutoDeleteTemp ? '' : (scanDownloadUrl.trim() || cleanScanUrl),
        scanFileId: shouldAutoDeleteTemp ? '' : scanFileId.trim(),
        scanFileName: scanFileName.trim(),
        scanMimeType: scanMimeType.trim(),
        scanStorageProvider: shouldAutoDeleteTemp
          ? 'Auto-Deleted (Completed)'
          : cleanScanUrl
            ? scanStorageProvider.trim() || 'External Link'
            : '',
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
      const existingAoCode = inspectTarget.fields?.aoQrVerifyCode || '';
      const aoSignPatch: Record<string, string> =
        canSignAsAo && (actionStatus === 'Processed' || actionStatus === 'Action Taken')
          ? {
              aoQrVerifyCode: existingAoCode || generateStampVerifyCode('AO'),
              aoSignedByName: currentOfficerName,
              aoSignedAt: new Date().toISOString(),
            }
          : {};
      const existingScanUrl = inspectTarget.fields?.scanFileUrl || '';
      const autoDeleteOnDone =
        actionStatus === 'Processed' && isFirestoreTempScanUrl(existingScanUrl);
      if (autoDeleteOnDone) {
        await deleteFirestoreTempScan(inspectTarget.fields?.scanFileId || existingScanUrl);
      }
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
            ...(autoDeleteOnDone
              ? {
                  scanFileUrl: '',
                  scanPreviewUrl: '',
                  scanDownloadUrl: '',
                  scanFileId: '',
                  scanStorageProvider: 'Auto-Deleted (Completed)',
                }
              : {}),
            ...aoSignPatch,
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
    { key: 'signature', label: t(lang, 'AO අත්සන (QR)', 'AO Signature', 'AO கையொப்பம்'), icon: PenTool },
    { key: 'epost', label: t(lang, 'විද්‍යුත් තැපෑල (e-Post)', 'e-Post', 'e-Post'), icon: Megaphone },
    { key: 'connect', label: t(lang, 'සන්නිවේදන (Connect)', 'Connect Chat', 'Connect'), icon: MessageSquare },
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
      ? t(lang, 'AO පරීක්ෂාව සහ ඩිජිටල් QR අත්සන් පෝලිම', 'AO Review & Digital QR Signature Queue', 'AO கையொப்பத்திற்கு நிலுவை')
      : activeTab === 'epost'
      ? t(lang, 'විද්‍යුත් තැපෑල (e-Post) — චක්‍රලේඛ හා PDF හුවමාරු', 'Paperless e-Post (Circulars & PDFs)', 'காகிதமில்லா e-Post')
      : activeTab === 'connect'
      ? t(lang, 'කාර්යාල අභ්‍යන්තර Connect පණිවිඩ ජාලය', 'Connect — Office Messaging Channels', 'Connect — உள் செய்தி அமைப்பு')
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
            {t(lang, 'කේතය:', 'Code:', 'குறியீடு:')} {officeConfig.officeCode}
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
            onClick={() => setShowStorageModal(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
              isExternalStorageReady
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>{t(lang, 'බාහිර ගබඩා සැකසුම්', 'Scan Storage', 'வெளி சேமிப்பகம்')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBfModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border-2 border-amber-400 dark:border-amber-600 text-amber-950 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 cursor-pointer"
          >
            <AlarmClock className="w-4 h-4 text-amber-600" />
            <span>{t(lang, 'Call-Up (BF) සහ SLA පෝලිම', 'Call-Up (BF) & SLA', 'Call-Up (BF) & SLA')}</span>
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
              <span>{t(lang, 'නව ලිපියක් ඇතුළත් කරන්න', 'New Letter / Scan', 'புதிய கடிதம் / ஸ்கேன்')}</span>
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
          <strong>
            {canEnterMail
              ? t(lang, 'විෂය නිලධාරී / පරිපාලක', 'Subject Officer / Admin', 'விடய உத்தியோகத்தர் / நிர்வாகி')
              : t(lang, 'කාර්ය මණ්ඩල නිලධාරී', 'Staff Member', 'பணியாளர்')}
          </strong>{' '}
          —{' '}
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

      {/* e-Post & Connect Views */}
      {(activeTab === 'epost' || activeTab === 'connect') ? (
        <EPostConnectPanel
          mode={activeTab}
          user={user}
          identity={identity}
          staffMembers={staffMembers}
          currentOfficerName={currentOfficerName}
          currentRoleLabel={currentRoleLabel}
          officeName={lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn}
          lang={lang}
          onConvertToInward={async (item: EPostItemRecord) => {
            const yr = new Date().getFullYear();
            const nextInw = `${officeConfig.officeCode}/INW/${yr}/${String(postRecords.length + 1).padStart(4, '0')}`;
            const firstBranch = DS_BRANCH_AND_SOCIAL_OPTIONS.find(
              (b) => item.targetBranches.includes(b.key)
            ) || DS_BRANCH_AND_SOCIAL_OPTIONS[0];
            const letterId = await createGovernancePlan(
              {
                moduleId: 'post_mail',
                subCategory: 'inward',
                planYear: String(yr),
                divisionName: firstBranch.divisionName,
                titleOrItem: item.title,
                fields: {
                  direction: 'inward',
                  inwardNo: nextInw,
                  letterType: item.category === 'circular' ? 'Circular' : item.category === 'memo' ? 'Memo' : 'Official',
                  priority: 'Normal',
                  deliveryMode: 'Email',
                  senderOrRecipient: `${item.senderName} (${item.postNo})`,
                  letterDate: item.createdDate,
                  receivedDate: todayIso,
                  receivedByName: currentOfficerName,
                  fileNo: item.postNo,
                  routedBranch: firstBranch.key,
                  routedOfficerUid: '',
                  routedOfficerName: '',
                  callUpDate: '',
                  slaDays: '7',
                  mailStatus: 'Assigned',
                  remarks: `Converted from e-Post ${item.postNo}. ${item.body || ''}`.trim().slice(0, 500),
                  scanFileUrl: item.attachmentUrl || '',
                  scanPreviewUrl: item.attachmentUrl || '',
                  scanDownloadUrl: item.attachmentUrl || '',
                  scanFileName: item.attachmentName || '',
                  scanStorageProvider: item.attachmentUrl ? 'e-Post Attachment' : '',
                },
                status: 'submitted',
              },
              user,
              currentOfficerName,
              currentRoleLabel
            );
            await markEPostConverted(item, nextInw, letterId);
            await onRefresh();
            return { inwardNo: nextInw, letterId };
          }}
        />
      ) : (activeTab === 'inward_reports' || activeTab === 'outward_reports') ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {activeTab === 'outward_reports'
                ? t(lang, 'අංශ අනුව පිටතට යැවූ ලිපි සාරාංශය', 'Outward Letters Summary by Branch', 'பிரிவு வாரியான வெளிச்செல்லும் கடிதங்கள்')
                : t(lang, 'අංශ අනුව ලැබුණු ලිපි සාරාංශය', 'Inward Letters Summary by Branch', 'பிரிவு வாரியான உள்வரும் கடிதங்கள்')}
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
                <Printer className="w-3.5 h-3.5" /> {t(lang, 'මුද්‍රණය', 'Print', 'அச்சிடு')}
              </button>
              <SaveToMyDriveButton
                logicalKey={`post_mail_register_${activeTab}_${todayIso}`}
                title={`Post Mail Register — ${activeTab} (${todayIso})`}
                category="letters"
                lang={lang}
                getFile={() => ({
                  blob: buildRowsWordDocBlob(
                    `Documents Inward / Outward Register (${officeConfig.officeCode})`,
                    `Date: ${todayIso} · Records: ${filteredRecords.length}`,
                    ['No.', 'Type/Priority', 'From / Subject', 'Date', 'Branch / File', 'Status / Assigned'],
                    filteredRecords.map((r) => [
                      r.fields?.inwardNo || '-',
                      `${r.fields?.letterType || ''} (${r.fields?.priority || ''})`,
                      `${r.fields?.senderOrRecipient || ''} — ${r.titleOrItem || ''}`,
                      r.fields?.receivedDate || r.fields?.letterDate || '',
                      `${r.divisionName || ''} / ${r.fields?.fileNo || '-'}`,
                      `${getMailStatus(r)} (${r.fields?.routedOfficerName || 'Branch'})`,
                    ]),
                    'landscape'
                  ),
                  fileName: `Post_Mail_Register_${activeTab}_${todayIso}.doc`,
                  mimeType: 'application/msword',
                })}
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-4 font-bold">{t(lang, 'අංශය / කොට්ඨාසය', 'Branch / Division', 'பிரிவு')}</th>
                  <th className="py-3 px-4 font-bold text-right">{t(lang, 'මුළු', 'Total', 'மொத்தம்')}</th>
                  <th className="py-3 px-4 font-bold text-right">{t(lang, 'ක්‍රියාමාර්ග ගත් / අවසන්', 'Actioned / Processed', 'நடவடிக்கை / முடிவு')}</th>
                  <th className="py-3 px-4 font-bold text-right">{t(lang, 'පොරොත්තු', 'Pending', 'நிலுவை')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportByBranch.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      {t(lang, 'තවම ලිපි වාර්තා නොමැත.', 'No correspondence records yet.', 'கடிதப் பதிவுகள் இல்லை.')}
                    </td>
                  </tr>
                ) : (
                  reportByBranch.map(([div, row]) => (
                    <tr key={div}>
                      <td className="py-2.5 px-4 font-semibold">{getBranchLabel(div, lang)}</td>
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
                {t(lang, 'මුද්‍රණය', 'Print', 'அச்சிடு')}
              </button>
              <span>·</span>
              <span className="font-mono-tabular">{new Date().toLocaleDateString()}</span>
            </div>
          </div>

          {/* Filter Toolbar (3 Languages) */}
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
                  placeholder={t(lang, 'ලිපි සොයන්න (අංකය, විෂය, යවන්නා)...', 'Search letters...', 'கடிதங்களைத் தேடுக...')}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                  {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                </label>
                <select
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="all">{t(lang, 'සියලු තත්ත්ව', 'All Status', 'அனைத்து நிலை')}</option>
                  {MAIL_STATUS_CATALOG.map((st) => (
                    <option key={st.value} value={st.value}>{st[lang] || st.en}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                  {t(lang, 'ලිපි වර්ගය', 'Type', 'வகை')}
                </label>
                <select
                  value={draftType}
                  onChange={(e) => setDraftType(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="all">{t(lang, 'සියලු වර්ග', 'All Types', 'அனைத்து வகை')}</option>
                  {LETTER_TYPE_CATALOG.map((lt) => (
                    <option key={lt.value} value={lt.value}>{lt[lang] || lt.en}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                  {t(lang, 'ප්‍රමුඛතාවය', 'Priority', 'முன்னுரிமை')}
                </label>
                <select
                  value={draftPriority}
                  onChange={(e) => setDraftPriority(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="all">{t(lang, 'සියලු ප්‍රමුඛතා', 'All Priority', 'அனைத்து முன்னுரிமை')}</option>
                  {PRIORITY_CATALOG.map((p) => (
                    <option key={p.value} value={p.value}>{p[lang] || p.en}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                  {t(lang, 'මාධ්‍යය', 'Mode', 'முறை')}
                </label>
                <select
                  value={draftMode}
                  onChange={(e) => setDraftMode(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-blue-400 dark:border-blue-600 bg-white dark:bg-slate-950 text-xs font-medium"
                >
                  <option value="all">{t(lang, 'සියල්ල', 'All', 'அனைத்தும்')}</option>
                  {DELIVERY_MODES.map((m) => (
                    <option key={m.value} value={m.value}>{m[lang] || m.en}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                  {t(lang, 'ආරම්භක දිනය', 'Date From', 'தொடக்கத் தேதி')}
                </label>
                <input
                  type="date"
                  value={draftDateFrom}
                  onChange={(e) => setDraftDateFrom(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                  {t(lang, 'අවසන් දිනය', 'Date To', 'முடிவுத் தேதி')}
                </label>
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
                  ? t(lang, 'සක්‍රීය පෙරහන් නොමැත', 'No active filters', 'வடிகட்டிகள் இல்லை')
                  : t(
                      lang,
                      `සක්‍රීය පෙරහන් ${activeFiltersCount} · ගැළපීම් ${filteredRecords.length}`,
                      `${activeFiltersCount} active filter(s) · ${filteredRecords.length} match(es)`,
                      `வடிகட்டிகள் ${activeFiltersCount} · ${filteredRecords.length} பதிவுகள்`
                    )}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>{t(lang, 'පිටුවකට:', 'Per page:', 'பக்கத்திற்கு:')}</span>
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
                  <span>{t(lang, 'පෙරහන් යොදන්න', 'Apply Filters', 'வடிகட்டு')}</span>
                </button>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t(lang, 'නැවත සකසන්න', 'Reset', 'மீட்டமை')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Register Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 font-bold">
                    {activeTab === 'outward'
                      ? t(lang, 'යැවීමේ අංකය', 'Outward No.', 'வெளி எண்')
                      : t(lang, 'ලැබීමේ අංකය', 'Inward No.', 'உள் எண்')}
                  </th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'වර්ගය / ප්‍රමුඛතාවය', 'Type / Priority', 'வகை / முன்னுரிமை')}</th>
                  <th className="py-3 px-4 font-bold">
                    {activeTab === 'outward'
                      ? t(lang, 'ලබන්නා / විෂය', 'To / Subject', 'பெறுநர் / பொருள்')
                      : t(lang, 'එවන්නා / විෂය', 'From / Subject', 'அனுப்புநர் / பொருள்')}
                  </th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'දින / භාරගත් නිලධාරී', 'Dates / Received By', 'தேதி / பெற்றவர்')}</th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'අංශය / ලිපිගොනුව', 'Branch / File', 'பிரிவு / கோப்பு')}</th>
                  <th className="py-3 px-4 font-bold">{t(lang, 'තත්ත්වය / පැවරූ නිලධාරී', 'Status / Assigned To', 'நிலை / ஒதுக்கீடு')}</th>
                  <th className="py-3 px-4 font-bold text-right no-print">{t(lang, 'ක්‍රියා', 'Actions', 'செயல்கள்')}</th>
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
                              {getDeliveryModeLabel(rec.fields.deliveryMode, lang)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">
                            {getLetterTypeLabel(rec.fields?.letterType || 'Official', lang)}
                          </div>
                          <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${priorityBadgeClass(prio)}`}>
                            {getPriorityLabel(prio, lang)}
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className="font-bold text-slate-950 dark:text-white">{rec.titleOrItem}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{rec.fields?.senderOrRecipient || '-'}</div>
                          {rec.fields?.officerActionNote && (
                            <div className="mt-1 px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[11px] text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                              {t(lang, 'ක්‍රියාමාර්ගය:', 'Action:', 'நடவடிக்கை:')} {rec.fields.officerActionNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                          <div>{t(lang, 'ලැබුණු:', 'Rec:', 'பெற்றது:')} {rec.fields?.receivedDate || '-'}</div>
                          <div>{t(lang, 'ලිපි දිනය:', 'Ltr:', 'கடிதம்:')} {rec.fields?.letterDate || '-'}</div>
                          <div className="font-sans text-slate-500 mt-0.5">{rec.fields?.receivedByName || rec.submittedByName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{getBranchLabel(rec.divisionName, lang)}</div>
                          {rec.fields?.fileNo && (
                            <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                              {t(lang, 'ගොනුව:', 'File:', 'கோப்பு:')} {rec.fields.fileNo}
                            </div>
                          )}
                          {rec.fields?.callUpDate && (
                            <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                              BF: {rec.fields.callUpDate}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusBadgeClass(st)}`}>
                            {getMailStatusDisplayLabel(st, lang)}
                          </span>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {rec.fields?.routedOfficerName || t(lang, 'අංශයට යොමු කර ඇත', 'Branch Queue', 'பிரிவு வரிசை')}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            {rec.fields?.scanFileUrl && (
                              <button
                                type="button"
                                title={t(lang, 'Scan කළ ලිපිය බලන්න / බාගන්න', 'View / Download Scanned Letter', 'ஸ்கேன் கடிதம் பார்')}
                                onClick={() => setViewScanTarget(rec)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{t(lang, 'ලිපිය', 'Scan', 'ஆவணம்')}</span>
                              </button>
                            )}
                            {(canSignAsAo || Boolean(rec.fields?.aoQrVerifyCode)) && (
                              <button
                                type="button"
                                title={t(lang, 'AO ඩිජිටල් QR අත්සන', 'AO Digital Signature QR Seal', 'AO டிஜிட்டல் QR கையொப்பம்')}
                                onClick={() => setAoSignTarget(rec)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                  rec.fields?.aoQrVerifyCode
                                    ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200'
                                    : 'bg-purple-50 dark:bg-purple-950/70 border-purple-200 dark:border-purple-700 text-purple-800 dark:text-purple-200'
                                }`}
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>{rec.fields?.aoQrVerifyCode ? 'AO QR' : t(lang, 'AO අත්සන', 'AO Sign', 'AO')}</span>
                              </button>
                            )}
                            {(isRoutedToMe || canEnterMail) && (
                              <button
                                type="button"
                                title={t(lang, 'පරීක්ෂා කර ක්‍රියාමාර්ග සටහන් කරන්න', 'Inspect & Record Action', 'பார்வையிட்டு நடவடிக்கை பதிவு செய்')}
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
                            <SaveToMyDriveButton
                              logicalKey={`letter_${rec.id}`}
                              title={`${rec.fields?.inwardNo || rec.id} — ${rec.titleOrItem || 'Letter'}`}
                              category="letters"
                              lang={lang}
                              compact
                              getFile={() => ({
                                blob: buildKeyValueWordDocBlob(
                                  rec.titleOrItem || 'Official Letter Record',
                                  `${officeConfig.officeNameSi} · ${rec.fields?.inwardNo || ''}`,
                                  [
                                    ['Inward / Outward No', rec.fields?.inwardNo],
                                    ['Register', rec.subCategory],
                                    ['Type / Priority', `${rec.fields?.letterType || ''} (${rec.fields?.priority || ''})`],
                                    ['From / To', rec.fields?.senderOrRecipient],
                                    ['Subject', rec.titleOrItem],
                                    ['Letter Date', rec.fields?.letterDate],
                                    ['Received Date', rec.fields?.receivedDate],
                                    ['Branch / Division', rec.divisionName],
                                    ['File Ref No', rec.fields?.fileNo],
                                    ['Routed Officer', rec.fields?.routedOfficerName],
                                    ['Call-Up (BF) Date', rec.fields?.callUpDate],
                                    ['Status', getMailStatus(rec)],
                                    ['Remarks / Action Note', rec.fields?.officerActionNote || rec.fields?.remarks],
                                    ['Scan Link', rec.fields?.scanFileUrl || ''],
                                  ]
                                ),
                                fileName: `Letter_${(rec.fields?.inwardNo || rec.id).replace(/[^a-zA-Z0-9_-]+/g, '_')}.doc`,
                                mimeType: 'application/msword',
                              })}
                            />
                            {canEnterMail && (
                              <>
                                <button
                                  type="button"
                                  title={t(lang, 'සංස්කරණය', 'Edit', 'திருத்து')}
                                  onClick={() => openEditLetter(rec)}
                                  className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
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
            className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <ScanLine className="w-5 h-5 text-blue-600" />
                <span>
                  {editingLetter
                    ? t(lang, 'ලිපි සටහන සංස්කරණය කරන්න', 'Edit Correspondence Entry', 'கடிதப் பதிவைத் திருத்து')
                    : t(lang, 'නව ලිපියක් Scan / ලියාපදිංචි කර යොමු කරන්න', 'Scan, Auto-Fill & Register Letter', 'புதிய கடிதத்தை ஸ்கேன் செய்து பதிவு செய்')}
                </span>
              </h3>
              <button type="button" onClick={() => setShowLetterModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {/* AI Letter Scan & Unlimited External Storage Strip */}
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/35 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-700 dark:text-indigo-300 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-indigo-950 dark:text-indigo-100">
                      {t(
                        lang,
                        'ලැබෙන / යවන ලිපිය Scan කර AI මගින් පෝරමය ස්වයංක්‍රීයව පුරවන්න',
                        'Scan Inward / Outward Letter — AI Auto-Fill + External Archive',
                        'கடிதத்தை ஸ்கேன் செய்து AI மூலம் தானாக நிரப்பவும்'
                      )}
                    </p>
                    <p className="text-[11px] text-indigo-900/75 dark:text-indigo-200/75">
                      {t(
                        lang,
                        'JPG, PNG, WEBP හෝ PDF තෝරන්න. ගොනු Firebase Storage වල නොව Google Drive / Cloudflare R2 / Cloudinary හි සුරැකේ.',
                        'Supports JPG, PNG, WEBP, PDF. Files archive externally (Drive / Cloudflare R2 / Cloudinary) — zero Firebase storage limit.',
                        'JPG, PNG, PDF ஆதரவு. கோப்புகள் Firebase அல்லாமல் வெளி சேமிப்பகத்தில் சேமிக்கப்படும்.'
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={scanFileInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      void handleScanFileSelected(f);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={scanCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      void handleScanFileSelected(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={scanBusy || scanUploadBusy}
                    onClick={() => scanFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    {scanBusy || scanUploadBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {scanBusy
                        ? t(lang, 'Scan කරමින්...', 'Scanning...', 'ஸ்கேன் செய்கிறது...')
                        : t(lang, 'ලිපිය Scan / Upload', 'Scan / Upload File', 'ஸ்கேன் / பதிவேற்று')}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={scanBusy || scanUploadBusy}
                    onClick={() => scanCameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{t(lang, 'කැමරාව', 'Camera', 'கேமரா')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStorageModal(true)}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                    title={t(lang, 'බාහිර ගබඩා සැකසුම්', 'External Storage Settings', 'வெளி சேமிப்பக அமைப்பு')}
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {scanBanner && (
                <div
                  className={`rounded-xl px-3 py-2 text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2 ${
                    scanBanner.type === 'ok'
                      ? 'bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-100 border border-emerald-300 dark:border-emerald-700'
                      : scanBanner.type === 'warn'
                        ? 'bg-amber-100/90 dark:bg-amber-950/70 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-700'
                        : 'bg-rose-100/90 dark:bg-rose-950/70 text-rose-900 dark:text-rose-100 border border-rose-300 dark:border-rose-700'
                  }`}
                >
                  <span className="flex-1">{scanBanner.text}</span>
                  {pendingScanLocal && !scanFileUrl && isExternalStorageReady && (
                    <button
                      type="button"
                      disabled={scanUploadBusy}
                      onClick={() => void handleRetryExternalUpload()}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {t(lang, 'නැවත Upload කරන්න', 'Retry Upload', 'மீண்டும் பதிவேற்று')}
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <div className="sm:col-span-2">
                  <input
                    type="url"
                    value={scanFileUrl}
                    onChange={(e) => {
                      setScanFileUrl(e.target.value);
                      setScanPreviewUrl(e.target.value);
                      setScanDownloadUrl(e.target.value);
                    }}
                    placeholder={t(
                      lang,
                      'බාහිර ගබඩා URL (ස්වයංක්‍රීයව ලැබේ, නැතිනම් Google Drive / OneDrive සබැඳියක් අලවන්න)',
                      'External scan link (auto-filled after upload, or paste Google Drive / R2 URL)',
                      'வெளி சேமிப்பக இணைப்பு (தானாக நிரம்பும் அல்லது Drive இணைப்பை ஒட்டவும்)'
                    )}
                    className="w-full px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-950 text-[11px] font-mono-tabular"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 text-[11px]">
                  {(scanFileUrl || pendingScanLocal?.previewObjectUrl) && (
                    <a
                      href={scanFileUrl || pendingScanLocal?.previewObjectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>{scanFileName ? scanFileName.slice(0, 18) : t(lang, 'ලිපිය බලන්න', 'Preview Scan', 'பார்')}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'ලේඛනය', 'Register', 'பதிவேடு')}</label>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'inward' | 'inward_internal' | 'outward')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="inward">{t(lang, 'ලැබෙන තැපැල් (බාහිර)', 'Inward (External)', 'உள்வருகை (வெளி)')}</option>
                  <option value="inward_internal">{t(lang, 'අභ්‍යන්තර ලැබීම්', 'Inward Internal', 'உள் அலுவலகம்')}</option>
                  <option value="outward">{t(lang, 'පිටතට යැවීම්', 'Outward', 'வெளிச்செல்லல்')}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ලැබීම් / යැවීම් අංකය', 'Inward / Outward No.', 'உள் / வெளி எண்')}
                </label>
                <input
                  type="text"
                  required
                  value={inwardNo}
                  onChange={(e) => setInwardNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'ලැබුණු මාධ්‍යය', 'Delivery Mode', 'வந்த முறை')}</label>
                <select
                  value={deliveryMode}
                  onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {DELIVERY_MODES.map((m) => (
                    <option key={m.value} value={m.value}>{m[lang] || m.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'ලිපි වර්ගය', 'Letter Type', 'கடித வகை')}</label>
                <select
                  value={letterType}
                  onChange={(e) => setLetterType(e.target.value as LetterType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {LETTER_TYPE_CATALOG.map((lt) => (
                    <option key={lt.value} value={lt.value}>{lt[lang] || lt.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'ප්‍රමුඛතාවය', 'Priority', 'முன்னுரிமை')}</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as LetterPriority)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {PRIORITY_CATALOG.map((p) => (
                    <option key={p.value} value={p.value}>{p[lang] || p.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</label>
                <select
                  value={mailStatus}
                  onChange={(e) => setMailStatus(e.target.value as MailStatusLabel)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {MAIL_STATUS_CATALOG.map((st) => (
                    <option key={st.value} value={st.value}>{st[lang] || st.en}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold mb-1">{t(lang, 'විෂය *', 'Subject *', 'பொருள் *')}</label>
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
                  {direction === 'outward'
                    ? t(lang, 'ලබන්නා / ආයතනය', 'Recipient / Institution', 'பெறுநர் / நிறுவனம்')
                    : t(lang, 'එවන්නා / ආයතනය', 'Sender / Institution', 'அனுப்புநர் / நிறுவனம்')}
                </label>
                <input
                  type="text"
                  value={senderOrRecipient}
                  onChange={(e) => setSenderOrRecipient(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'ලිපිගොනු අංකය', 'File Reference No.', 'கோப்பு எண்')}</label>
                <input
                  type="text"
                  value={fileNo}
                  onChange={(e) => setFileNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'ලිපි දිනය', 'Letter Date', 'கடிதத் தேதி')}</label>
                <input
                  type="date"
                  value={letterDate}
                  onChange={(e) => setLetterDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ලැබුණු / යැවූ දිනය', 'Received / Dispatched Date', 'பெற்ற / அனுப்பிய தேதி')}
                </label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'සිහිකැඳවීම් (BF) දිනය', 'Call-Up (BF) Date', 'நினைவூட்டல் (BF) தேதி')}</label>
                <input
                  type="date"
                  value={callUpDate}
                  onChange={(e) => setCallUpDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'අංශයට යොමු කරන්න', 'Route to Branch', 'பிரிவுக்கு அனுப்பு')}</label>
                <select
                  value={routedBranch}
                  onChange={(e) => {
                    setRoutedBranch(e.target.value);
                    setRoutedOfficerUid('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.key}>{getBranchLabel(b.divisionName, lang)}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'නිශ්චිත නිලධාරියෙකුට යොමු කරන්න (විකල්ප)', 'Route to Specific Officer (Optional)', 'குறிப்பிட்ட அதிகாரிக்கு (விருப்பம்)')}
                </label>
                <select
                  value={routedOfficerUid}
                  onChange={(e) => setRoutedOfficerUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">{t(lang, '-- සම්පූර්ණ අංශ පෝලිමට --', '-- Whole Branch Queue --', '-- முழுப் பிரிவு வரிசை --')}</option>
                  {branchOfficers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.designation || m.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold mb-1">{t(lang, 'සටහන් / උපදෙස්', 'Remarks / Instructions', 'குறிப்புகள் / அறிவுறுத்தல்கள்')}</label>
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
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {busy
                  ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                  : editingLetter
                  ? t(lang, 'යාවත්කාලීන කරන්න', 'Update Entry', 'புதுப்பி')
                  : t(lang, 'ලියාපදිංචි කර යොමු කරන්න', 'Register & Route', 'பதிவு செய்து அனுப்பு')}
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
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                  {inspectTarget.fields?.inwardNo} · {getDeliveryModeLabel(inspectTarget.fields?.deliveryMode || 'Post', lang)}
                </p>
                {inspectTarget.fields?.scanFileUrl && (
                  <button
                    type="button"
                    onClick={() => setViewScanTarget(inspectTarget)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Scan කළ ලිපිය බලන්න', 'View Scanned Letter', 'ஸ்கேன் கடிதம் பார்')}</span>
                  </button>
                )}
              </div>
              <p className="font-bold text-slate-950 dark:text-white">{inspectTarget.titleOrItem}</p>
              <p className="text-slate-600 dark:text-slate-300">
                {t(lang, 'එවන්නා / ලබන්නා:', 'From / To:', 'அனுப்புநர் / பெறுநர்:')} {inspectTarget.fields?.senderOrRecipient || '-'} · {t(lang, 'අංශය:', 'Branch:', 'பிரிவு:')} {getBranchLabel(inspectTarget.divisionName, lang)}
              </p>
              {inspectTarget.fields?.remarks && (
                <p className="text-slate-500 italic">{t(lang, 'සටහන:', 'Note:', 'குறிப்பு:')} {inspectTarget.fields.remarks}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t(lang, 'ක්‍රියාමාර්ග තත්ත්වය', 'Action Status', 'நடவடிக்கை நிலை')}</label>
              <select
                value={actionStatus}
                onChange={(e) => setActionStatus(e.target.value as 'Action Taken' | 'Processed' | 'For Signature')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="Action Taken">{t(lang, 'ක්‍රියාමාර්ග ගන්නා ලදී (Action Taken)', 'Action Taken', 'நடவடிக்கை எடுக்கப்பட்டது')}</option>
                <option value="For Signature">{t(lang, 'අත්සන් සඳහා (For Signature)', 'For Signature', 'கையொப்பத்திற்கு')}</option>
                <option value="Processed">{t(lang, 'අවසන් කරන ලදී (Processed)', 'Processed / Completed', 'முடிக்கப்பட்டது')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">{t(lang, 'නිලධාරී ක්‍රියාමාර්ග සටහන *', 'Officer Action Minute / Note *', 'அதிகாரி நடவடிக்கை குறிப்பு *')}</label>
              <textarea
                rows={3}
                required
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder={t(
                  lang,
                  'පිළිතුරු ලිපි අංකය, ලිපිගොනු සටහන හෝ ගත් පියවර සටහන් කරන්න...',
                  'Write reply reference, file update, or instructions carried out...',
                  'பதில் குறிப்பு அல்லது எடுக்கப்பட்ட நடவடிக்கையை எழுதவும்...'
                )}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInspectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                {busy ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'ක්‍රියාමාර්ගය සුරකින්න', 'Save Action', 'நடவடிக்கையை சேமி')}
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
                <span>
                  {t(
                    lang,
                    `Call-Up (BF) සහ SLA පෝලිම (${bfItems.length})`,
                    `Call-Up (BF) & SLA Queue (${bfItems.length})`,
                    `Call-Up (BF) & SLA வரிசை (${bfItems.length})`
                  )}
                </span>
              </h3>
              <button type="button" onClick={() => setShowBfModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {bfItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                {t(
                  lang,
                  'දැනට පොරොත්තු Call-Up (BF) ලිපි කිසිවක් නොමැත.',
                  'No pending Call-Up (BF) letters right now.',
                  'தற்போது நிலுவையில் உள்ள Call-Up (BF) கடிதங்கள் இல்லை.'
                )}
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
                          {item.fields?.inwardNo} · {getBranchLabel(item.divisionName, lang)}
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

      {/* Scanned Letter Preview Modal (Accessible by Routed Branch Heads & Officers) */}
      {viewScanTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-950 dark:text-white truncate">
                  {viewScanTarget.titleOrItem}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono-tabular">
                  {viewScanTarget.fields?.inwardNo} · {getBranchLabel(viewScanTarget.divisionName, lang)} ·{' '}
                  {viewScanTarget.fields?.scanStorageProvider || 'External Storage'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {viewScanTarget.fields?.scanFileUrl && (
                  <a
                    href={
                      isFirestoreTempScanUrl(viewScanTarget.fields.scanFileUrl)
                        ? resolvedBlobUrl || '#'
                        : viewScanTarget.fields.scanFileUrl
                    }
                    download={
                      isFirestoreTempScanUrl(viewScanTarget.fields.scanFileUrl)
                        ? viewScanTarget.fields.scanFileName || 'scanned_letter'
                        : undefined
                    }
                    target={isFirestoreTempScanUrl(viewScanTarget.fields.scanFileUrl) ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      {isFirestoreTempScanUrl(viewScanTarget.fields.scanFileUrl)
                        ? t(lang, 'බාගන්න', 'Download', 'பதிவிறக்கு')
                        : t(lang, 'නව පිටුවක විවෘත කරන්න', 'Open External File', 'வெளி இணைப்பில் திற')}
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setViewScanTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
            </div>
            {isFirestoreTempScanUrl(viewScanTarget.fields?.scanFileUrl) && (
              <div className="px-5 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                {t(
                  lang,
                  'මෙම ලිපිය තාවකාලිකව Firebase Firestore හි ගබඩා කර ඇත. ක්‍රියාමාර්ගය "Processed" (අවසන්) කළ පසු මෙය ස්වයංක්‍රීයව ඉවත් වේ.',
                  'Temporarily stored in Firebase Firestore — will be automatically deleted once the letter is marked Processed.',
                  'Firestore இல் தற்காலிகமாக சேமிக்கப்பட்டுள்ளது — முடிந்ததும் தானாக நீக்கப்படும்.'
                )}
              </div>
            )}
            <div className="flex-1 bg-slate-100 dark:bg-slate-950 p-4 overflow-auto flex items-center justify-center min-h-[420px]">
              {loadingBlobPreview ? (
                <div className="text-sm font-semibold text-slate-500">
                  {t(lang, 'ගොනුව පූරණය වෙමින්...', 'Loading scanned document...', 'ஏற்றுகிறது...')}
                </div>
              ) : (() => {
                const effectiveSrc = isFirestoreTempScanUrl(viewScanTarget.fields?.scanFileUrl)
                  ? resolvedBlobUrl
                  : viewScanTarget.fields?.scanPreviewUrl || viewScanTarget.fields?.scanFileUrl || '';
                if (!effectiveSrc) {
                  return (
                    <div className="text-sm text-slate-500">
                      {t(lang, 'මෙම ගොනුව දැනටමත් ස්වයංක්‍රීයව ඉවත් කර ඇත හෝ හමු නොවීය.', 'Scan file has been auto-deleted or is unavailable.', 'ஆவணம் நீக்கப்பட்டுள்ளது.')}
                    </div>
                  );
                }
                return (viewScanTarget.fields?.scanMimeType || '').startsWith('image/') &&
                  !effectiveSrc.includes('drive.google.com') ? (
                  <img
                    src={effectiveSrc}
                    alt={viewScanTarget.titleOrItem}
                    className="max-w-full max-h-[72vh] rounded-xl shadow-md object-contain"
                  />
                ) : (
                  <iframe
                    src={effectiveSrc}
                    title={viewScanTarget.titleOrItem}
                    className="w-full h-[72vh] rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
                  />
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* External Unlimited Storage Settings Modal */}
      {showStorageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 my-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-emerald-600" />
                <span>
                  {t(
                    lang,
                    'Scan ලිපි ගබඩා සැකසුම් (Firestore Auto-Delete / Google Drive)',
                    'Scan Letter Storage Settings (Firestore / Google Drive)',
                    'ஸ்கேன் சேமிப்பக அமைப்பு'
                  )}
                </span>
              </h3>
              <button type="button" onClick={() => setShowStorageModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-[11px] text-emerald-900 dark:text-emerald-200">
              {t(
                lang,
                'ඔබට තාවකාලිකව Firebase Firestore තුළ ගබඩා කර (ලිපිය "Processed" ලෙස අවසන් කළ වහාම ස්වයංක්‍රීයව ඉවත් වේ), නැතහොත් දීර්ඝ කාලීනව Google Drive, Cloudflare R2 හෝ Cloudinary තුළ සුරැකිය හැක.',
                'Store scans temporarily in Firebase Firestore (automatically deleted once the letter is marked Processed), or archive permanently in your office Google Drive, Cloudflare R2, or Cloudinary.',
                'கடிதம் முடிந்ததும் தானாக நீக்கப்படும் வகையில் Firestore இல், அல்லது நிரந்தரமாக Google Drive / Cloudflare R2 / Cloudinary இல் சேமிக்கவும்.'
              )}
            </div>

            <div>
              <label className="block font-bold mb-1">
                {t(lang, 'ගබඩා ක්‍රමය (Storage Provider)', 'Storage Provider', 'சேமிப்பக முறை')}
              </label>
              <select
                value={storageConfig.provider}
                onChange={(e) =>
                  setStorageConfig((prev) => ({
                    ...prev,
                    provider: e.target.value as ExternalStorageProvider,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                <option value="firestore_temp">
                  {t(lang, 'Firebase Firestore (තාවකාලික — අවසන් වූ පසු Auto-Delete)', 'Firebase Firestore (Temporary — Auto-Delete on Complete)', 'Firebase Firestore (தானியங்கி நீக்கம்)')}
                </option>
                <option value="apps_script_drive">
                  {t(lang, 'Google Drive — කාර්යාල Apps Script (15GB / Workspace Archive)', 'Google Drive via Apps Script (DriveApp Archive)', 'Google Drive (Apps Script)')}
                </option>
                <option value="cloudflare_r2">
                  {t(lang, 'Cloudflare R2 Object Storage — Cloudflare Worker', 'Cloudflare R2 via Worker Proxy', 'Cloudflare R2 Worker')}
                </option>
                <option value="cloudinary">
                  {t(lang, 'Cloudinary CDN — Free 25GB Unsigned Preset', 'Cloudinary Unsigned Upload (25GB Free)', 'Cloudinary CDN')}
                </option>
              </select>
            </div>

            {(storageConfig.provider === 'apps_script_drive' || storageConfig.provider === 'cloudflare_r2') && (
              <div>
                <label className="block font-bold mb-1">
                  {storageConfig.provider === 'cloudflare_r2'
                    ? t(lang, 'Cloudflare Worker URL (SCAN_BUCKET සක්‍රීය කළ)', 'Cloudflare Worker URL (with R2 SCAN_BUCKET)', 'Cloudflare Worker URL')
                    : t(lang, 'Google Apps Script Web App URL (Code.gs uploadPostScan)', 'Google Apps Script Web App URL', 'Apps Script Web App URL')}
                </label>
                <input
                  type="url"
                  value={storageConfig.endpointUrl}
                  onChange={(e) => setStorageConfig((prev) => ({ ...prev, endpointUrl: e.target.value }))}
                  placeholder={
                    storageConfig.provider === 'cloudflare_r2'
                      ? 'https://matara-ds-proxy.your-subdomain.workers.dev'
                      : 'https://script.google.com/macros/s/.../exec'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </div>
            )}

            {storageConfig.provider === 'cloudinary' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Cloud Name</label>
                  <input
                    type="text"
                    value={storageConfig.cloudinaryCloudName}
                    onChange={(e) =>
                      setStorageConfig((prev) => ({ ...prev, cloudinaryCloudName: e.target.value }))
                    }
                    placeholder="e.g. matara-ds-scans"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Unsigned Upload Preset</label>
                  <input
                    type="text"
                    value={storageConfig.cloudinaryUploadPreset}
                    onChange={(e) =>
                      setStorageConfig((prev) => ({ ...prev, cloudinaryUploadPreset: e.target.value }))
                    }
                    placeholder="e.g. ds_post_scans"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setShowStorageModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {t(lang, 'වසන්න', 'Close', 'மூடு')}
              </button>
              <button
                type="button"
                disabled={savingStorageCfg}
                onClick={async () => {
                  setSavingStorageCfg(true);
                  try {
                    const res = await savePostScanStorageConfig(
                      storageConfig,
                      user,
                      canConfigureStorage
                    );
                    setShowStorageModal(false);
                    setToast({
                      type: 'ok',
                      text: res.savedToFirestore
                        ? t(
                            lang,
                            'බාහිර ගබඩා සැකසුම සියලු නිලධාරීන් සඳහා සුරකින ලදී.',
                            'External scan storage settings saved office-wide.',
                            'வெளி சேமிப்பக அமைப்பு சேமிக்கப்பட்டது.'
                          )
                        : t(
                            lang,
                            'මෙම බ්‍රව්සරය සඳහා බාහිර ගබඩා සැකසුම සුරකින ලදී (සියලු දෙනා සඳහා System Admin මගින් සුරකින්න).',
                            'Saved locally. Sign in as Admin / Sheet Sync officer to publish office-wide.',
                            'உள்ளூரில் சேமிக்கப்பட்டது.'
                          ),
                    });
                  } catch (err) {
                    setToast({
                      type: 'err',
                      text: err instanceof Error ? err.message : 'Failed to save storage config.',
                    });
                  } finally {
                    setSavingStorageCfg(false);
                  }
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {savingStorageCfg
                  ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                  : t(lang, 'සැකසුම් සුරකින්න', 'Save Config', 'அமைப்பை சேமி')}
              </button>
            </div>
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

      {/* AO Digital Signature & QR Verification Seal Modal */}
      {aoSignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-600" />
                <div>
                  <h3 className="text-sm font-extrabold text-slate-950 dark:text-white">
                    {t(
                      lang,
                      'AO පරීක්ෂා කිරීම සහ ඩිජිටල් QR අත්සන් මුද්‍රාව',
                      'AO Verification & Digital QR Signature Seal',
                      'AO சரிபார்ப்பு & டிஜிட்டல் QR கையொப்பம்'
                    )}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500">
                    {aoSignTarget.fields?.inwardNo} · {aoSignTarget.titleOrItem}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setAoSignTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {!aoSignTarget.fields?.aoQrVerifyCode && canSignAsAo && (
              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-teal-900 dark:text-teal-200 font-semibold">
                  {t(
                    lang,
                    'මෙම ලිපිය AO / ප්‍රධානී ඩිජිටල් අත්සන යොදා අනුමත කරන්න:',
                    'Apply AO / Executive digital QR signature & mark letter approved:',
                    'AO டிஜிட்டல் QR கையொப்பத்தை இடவும்:'
                  )}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const code = generateStampVerifyCode('AO');
                    const signedAt = new Date().toISOString();
                    setBusy(true);
                    try {
                      await updateGovernancePlan(
                        aoSignTarget.id,
                        {
                          fields: {
                            ...(aoSignTarget.fields || {}),
                            mailStatus: 'Action Taken',
                            officerActionStatus: 'Action Taken',
                            officerActionNote:
                              aoSignTarget.fields?.officerActionNote ||
                              'Verified & Digitally Signed by AO',
                            officerActionBy: currentOfficerName,
                            officerActionDate: todayIso,
                            aoQrVerifyCode: code,
                            aoSignedByName: currentOfficerName,
                            aoSignedAt: signedAt,
                          },
                          status: 'approved',
                        },
                        user
                      );
                      setAoSignTarget({
                        ...aoSignTarget,
                        fields: {
                          ...(aoSignTarget.fields || {}),
                          aoQrVerifyCode: code,
                          aoSignedByName: currentOfficerName,
                          aoSignedAt: signedAt,
                        },
                        status: 'approved',
                      });
                      await onRefresh();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold cursor-pointer"
                >
                  {busy
                    ? t(lang, 'සකසමින්...', 'Signing...', 'செயல்படுத்துகிறது...')
                    : t(lang, 'AO ඩිජිටල් අත්සන යොදන්න', 'Sign as AO / Head', 'AO கையொப்பம் இடு')}
                </button>
              </div>
            )}

            <DigitalQrApprovalStamp
              verifyCode={
                aoSignTarget.fields?.aoQrVerifyCode ||
                `LTR-${(aoSignTarget.fields?.inwardNo || aoSignTarget.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`
              }
              officeId={identity.officeId}
              districtId={identity.districtId}
              officeName={lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn}
              docType="letter_ao"
              docRef={aoSignTarget.fields?.inwardNo || aoSignTarget.id}
              docTitle={aoSignTarget.titleOrItem}
              subjectName={aoSignTarget.fields?.senderOrRecipient || aoSignTarget.divisionName}
              approvedByName={
                aoSignTarget.fields?.aoSignedByName ||
                aoSignTarget.fields?.officerActionBy ||
                currentOfficerName
              }
              approvedByDesignation="Administrative Officer / Authorized Signatory"
              approvedAtIso={aoSignTarget.fields?.aoSignedAt || new Date().toISOString()}
              summaryNote={`${getBranchLabel(aoSignTarget.divisionName, lang)} · ${aoSignTarget.fields?.officerActionNote || 'AO Verified'}`}
              lang={lang}
            />
          </div>
        </div>
      )}
    </div>
  );
};
