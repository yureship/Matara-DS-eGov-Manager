import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlarmClock,
  ArrowLeftRight,
  ArrowRight,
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
  Scale,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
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
  isFirestoreTempScanUrl,
  loadFirestoreTempScanDataUrl,
  loadPostScanStorageConfig,
  PostScanStorageConfig,
  readFileAsNormalizedPayload,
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
import { ModuleAccessModal } from './ModuleAccessModal';
import { StaffUpdatePayload } from './BranchAccessManager';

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

type DeliveryMode =
  | 'Post (With Envelope)'
  | 'Post (Without Envelope)'
  | 'Registered Post'
  | 'Email'
  | 'Fax'
  | 'By Hand'
  | 'Courier'
  | 'Post';
type LetterPriority = 'Normal' | 'Urgent' | 'Top Urgent' | 'Confidential';
type LetterType = 'Official' | 'Public / Citizen' | 'Circular' | 'RTI Request' | 'Memo' | 'Audit / Legal';
type MailStatusLabel =
  | 'Pending Receipt'
  | 'Assigned'
  | 'Action Taken'
  | 'Processed'
  | 'For Signature'
  | 'Returned to AO';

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
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
}

const DELIVERY_MODES: { value: DeliveryMode; si: string; en: string; ta: string }[] = [
  { value: 'Post (With Envelope)', si: '📮 තැපැල් (කවර සහිත)', en: '📮 Post (With Envelope)', ta: '📮 தபால் (உறையுடன்)' },
  { value: 'Post (Without Envelope)', si: '📄 තැපැල් (කවර රහිත)', en: '📄 Post (Without Envelope)', ta: '📄 தபால் (உறையின்றி)' },
  { value: 'Registered Post', si: '📬 ලියාපදිංචි තැපැල්', en: '📬 Registered Post', ta: '📬 பதிவுத் தபால்' },
  { value: 'Post', si: '✉️ තැපැල් (සාමාන්‍ය / පැරණි)', en: '✉️ Post (General)', ta: '✉️ தபால் (பொது)' },
  { value: 'Email', si: '📧 විද්‍යුත් තැපෑල (Email)', en: '📧 Email', ta: '📧 மின்னஞ்சல்' },
  { value: 'Fax', si: '📠 ෆැක්ස් (Fax)', en: '📠 Fax', ta: '📠 தொலைநகல்' },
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
  { value: 'Returned to AO', si: 'AO වෙත ආපසු යවන ලදී', en: 'Returned to AO', ta: 'AO க்கு திருப்பப்பட்டது' },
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
  if (r.fields?.returnedToAo === 'true') return 'Returned to AO';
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
  if (st === 'Returned to AO') return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700';
  if (st === 'Assigned') return 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/70 dark:text-blue-200 dark:border-blue-700';
  if (st === 'For Signature') return 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700';
  return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700';
}

function getEffectiveBranchKey(r: GovernancePlanRecord): string {
  const rb = (r.fields?.routedBranch || '').trim();
  if (rb) return rb;
  const div = (r.divisionName || '').trim();
  if (!div) return '';
  const opt = DS_BRANCH_AND_SOCIAL_OPTIONS.find(
    (b) => b.divisionName === div || div.includes(b.key)
  );
  return opt?.key || '';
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
  onUpdateStaff,
}) => {
  const [activeTab, setActiveTab] = useState<PostTab>('inward');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showBfModal, setShowBfModal] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);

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
  const [dispatchAddress, setDispatchAddress] = useState('');
  const [weightGrams, setWeightGrams] = useState('');
  const [postageFeeRs, setPostageFeeRs] = useState('');
  const [regPostNo, setRegPostNo] = useState('');

  // Outward Branch Filter & Post Officer Acceptance
  const [outwardBranchFilter, setOutwardBranchFilter] = useState<string>('all');
  const [acceptOutwardTarget, setAcceptOutwardTarget] = useState<GovernancePlanRecord | null>(null);
  const [acceptMode, setAcceptMode] = useState<DeliveryMode>('Post (With Envelope)');
  const [acceptWeight, setAcceptWeight] = useState('');
  const [acceptFee, setAcceptFee] = useState('');
  const [acceptRegNo, setAcceptRegNo] = useState('');

  // Branch Head Forward-to-Officer & AO Re-route / Return-to-AO Modals
  const [forwardTarget, setForwardTarget] = useState<GovernancePlanRecord | null>(null);
  const [forwardMode, setForwardMode] = useState<'branch_forward' | 'ao_reroute'>('branch_forward');
  const [forwardBranchKey, setForwardBranchKey] = useState<string>('B01');
  const [forwardOfficerUid, setForwardOfficerUid] = useState<string>('');
  const [forwardNote, setForwardNote] = useState<string>('');

  const [returnAoTarget, setReturnAoTarget] = useState<GovernancePlanRecord | null>(null);
  const [returnAoReason, setReturnAoReason] = useState<string>('');

  // Printable Post Office Summary & Registered Post Register Modals
  const [showDailyPostSummaryModal, setShowDailyPostSummaryModal] = useState(false);
  const [summaryPrintDate, setSummaryPrintDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summaryIncludePendingAccept, setSummaryIncludePendingAccept] = useState(true);
  const [rateWithEnvelope, setRateWithEnvelope] = useState('50');
  const [rateWithoutEnvelope, setRateWithoutEnvelope] = useState('50');
  const [overrideRegTotalRs, setOverrideRegTotalRs] = useState('');

  const [showRegPostTableModal, setShowRegPostTableModal] = useState(false);
  const [regPrintDate, setRegPrintDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [regShowAllDates, setRegShowAllDates] = useState(false);
  const [regEdits, setRegEdits] = useState<Record<string, { weight: string; fee: string; regNo: string }>>({});

  // Scan OCR & Built-in Firebase Firestore Storage State (auto-deleted when letter is Processed)
  const scanFileInputRef = useRef<HTMLInputElement | null>(null);
  const scanCameraInputRef = useRef<HTMLInputElement | null>(null);
  const [storageConfig, setStorageConfig] = useState<PostScanStorageConfig>({
    provider: 'firestore_temp',
    endpointUrl: '',
    cloudinaryCloudName: '',
    cloudinaryUploadPreset: '',
    driveFolderHint: 'Matara_DS_Post_Mail_Scans',
  });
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

  const isExecOrAdmin =
    identity.isSuperAdmin || identity.isSystemAdmin || identity.isExecutiveOversight;

  const isAoOrExec =
    isExecOrAdmin ||
    identity.effectiveRole === 'administrative_officer' ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'assistant_ds';

  const isBranchHead =
    identity.effectiveRole === 'section_head' ||
    identity.effectiveRole === 'branch_staff_officer';

  const canEnterMail =
    isExecOrAdmin ||
    Boolean(identity.staffProfile?.canEnterPostMail) ||
    Boolean(identity.staffProfile?.canManageOfficeOps);

  const canManagePostAccess = Boolean(
    onUpdateStaff &&
      (identity.isSuperAdmin || identity.isSystemAdmin || identity.isExecutiveOversight)
  );

  const canSeeAllMail = canEnterMail || isAoOrExec;

  const canSignAsAo =
    isAoOrExec || isBranchHead;

  const isRecordInMyBranch = (rec: GovernancePlanRecord): boolean => {
    const myBranches = identity.assignedBranches || [];
    const hasSocial = (identity.assignedSections || []).length > 0;
    const effKey = getEffectiveBranchKey(rec);
    if (effKey) {
      if (myBranches.includes(effKey as never)) return true;
      if (effKey === 'SOCIAL' && hasSocial) return true;
    }
    if (
      identity.staffProfile?.staffDivision &&
      rec.divisionName &&
      rec.divisionName.trim() === identity.staffProfile.staffDivision.trim()
    ) {
      return true;
    }
    return false;
  };

  const postRecords = useMemo(
    () => records.filter((r) => r.moduleId === 'post_mail'),
    [records]
  );

  // Strict scoped records:
  // - Post Officer / AO / DS / Admin sees all mail.
  // - Branch Head sees all mail in their own branch (branch queue + routed to branch officers + branch outward).
  // - Regular Officer sees ONLY inward letters routed directly to them (NOT branch queue, NOT other officers) + outward mail from them/their branch.
  const accessibleRecords = useMemo(() => {
    if (canSeeAllMail) return postRecords;
    return postRecords.filter((r) => {
      const dir = getMailDirection(r);
      if (isBranchHead) {
        return (
          r.submittedByUid === user.uid ||
          r.fields?.routedOfficerUid === user.uid ||
          isRecordInMyBranch(r)
        );
      }
      if (dir === 'outward') {
        return (
          r.submittedByUid === user.uid ||
          r.fields?.routedOfficerUid === user.uid ||
          isRecordInMyBranch(r)
        );
      }
      return r.fields?.routedOfficerUid === user.uid || r.submittedByUid === user.uid;
    });
  }, [postRecords, canSeeAllMail, isBranchHead, identity, user.uid]);

  const returnedToAoCount = useMemo(
    () => accessibleRecords.filter((r) => r.fields?.returnedToAo === 'true').length,
    [accessibleRecords]
  );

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
      if (st === 'Pending Receipt' || st === 'Returned to AO') pendingReceipt++;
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
    if (activeTab === 'outward' && outwardBranchFilter !== 'all') c++;
    return c;
  }, [applied, activeTab, outwardBranchFilter]);

  const outwardBranchGroups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; total: number; pendingAccept: number }>();
    for (const r of accessibleRecords) {
      if (getMailDirection(r) !== 'outward') continue;
      const key = getEffectiveBranchKey(r) || r.divisionName || 'UNASSIGNED';
      const cur = map.get(key) || {
        key,
        label: r.divisionName || key,
        total: 0,
        pendingAccept: 0,
      };
      cur.total++;
      if (r.fields?.dispatchAcceptStatus !== 'accepted' && getMailStatus(r) !== 'Processed') {
        cur.pendingAccept++;
      }
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.pendingAccept - a.pendingAccept || b.total - a.total);
  }, [accessibleRecords]);

  const filteredRecords = useMemo(() => {
    const q = applied.search.trim().toLowerCase();
    return accessibleRecords.filter((r) => {
      const dir = getMailDirection(r);
      if (activeTab === 'inward' && dir !== 'inward') return false;
      if (activeTab === 'inward_internal' && dir !== 'inward_internal') return false;
      if (activeTab === 'outward' && dir !== 'outward') return false;
      if (activeTab === 'signature' && getMailStatus(r) !== 'For Signature') return false;
      if (activeTab === 'files' && !(r.fields?.fileNo || '').trim()) return false;

      if (activeTab === 'outward' && outwardBranchFilter !== 'all') {
        const effKey = getEffectiveBranchKey(r) || r.divisionName || 'UNASSIGNED';
        if (effKey !== outwardBranchFilter) return false;
      }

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
        (r.fields?.dispatchAddress || '').toLowerCase().includes(q) ||
        (r.fields?.regPostNo || '').toLowerCase().includes(q) ||
        (r.fields?.fileNo || '').toLowerCase().includes(q) ||
        (r.fields?.routedOfficerName || '').toLowerCase().includes(q) ||
        (r.divisionName || '').toLowerCase().includes(q)
      );
    });
  }, [accessibleRecords, activeTab, applied, outwardBranchFilter]);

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

  const getBranchOfficersForKey = (branchKey: string) =>
    staffMembers.filter((m) => {
      if (m.status !== 'active') return false;
      if (branchKey === 'SOCIAL') {
        return (m.assignedSections || []).length > 0 || (m.staffDivision || '').toLowerCase().includes('social');
      }
      return (m.assignedBranches || []).includes(branchKey as never);
    });

  const branchOfficers = useMemo(
    () => getBranchOfficersForKey(routedBranch),
    [staffMembers, routedBranch]
  );

  const forwardBranchOfficers = useMemo(
    () => getBranchOfficersForKey(forwardBranchKey),
    [staffMembers, forwardBranchKey]
  );

  // Daily Post Office Summary Rows
  const dailySummaryData = useMemo(() => {
    const outwardForDay = postRecords.filter((r) => {
      if (getMailDirection(r) !== 'outward') return false;
      const d = (r.fields?.receivedDate || r.fields?.letterDate || '').slice(0, 10);
      if (summaryPrintDate && d !== summaryPrintDate) return false;
      if (!summaryIncludePendingAccept && r.fields?.dispatchAcceptStatus !== 'accepted') return false;
      return true;
    });
    let countWithEnv = 0;
    let countWithoutEnv = 0;
    let countRegistered = 0;
    let feeWithEnvExisting = 0;
    let feeWithoutEnvExisting = 0;
    let feeRegExisting = 0;

    for (const r of outwardForDay) {
      const m = r.fields?.deliveryMode || '';
      const fee = Number(r.fields?.postageFeeRs || 0) || 0;
      if (m === 'Registered Post') {
        countRegistered++;
        feeRegExisting += fee;
      } else if (m === 'Post (Without Envelope)') {
        countWithoutEnv++;
        feeWithoutEnvExisting += fee;
      } else if (m === 'Post (With Envelope)' || m === 'Post') {
        countWithEnv++;
        feeWithEnvExisting += fee;
      }
    }
    const unitWith = Number(rateWithEnvelope) || 0;
    const unitWithout = Number(rateWithoutEnvelope) || 0;
    const totalWithRs = countWithEnv * unitWith > 0 ? countWithEnv * unitWith : feeWithEnvExisting;
    const totalWithoutRs = countWithoutEnv * unitWithout > 0 ? countWithoutEnv * unitWithout : feeWithoutEnvExisting;
    const totalRegRs =
      overrideRegTotalRs.trim() !== '' ? Number(overrideRegTotalRs) || 0 : feeRegExisting;
    const grandCount = countWithEnv + countWithoutEnv + countRegistered;
    const grandTotalRs = totalWithRs + totalWithoutRs + totalRegRs;
    return {
      totalRecords: outwardForDay.length,
      countWithEnv,
      countWithoutEnv,
      countRegistered,
      totalWithRs,
      totalWithoutRs,
      totalRegRs,
      grandCount,
      grandTotalRs,
    };
  }, [
    postRecords,
    summaryPrintDate,
    summaryIncludePendingAccept,
    rateWithEnvelope,
    rateWithoutEnvelope,
    overrideRegTotalRs,
  ]);

  const registeredOutwardRows = useMemo(() => {
    return postRecords
      .filter((r) => {
        if (getMailDirection(r) !== 'outward') return false;
        if (r.fields?.deliveryMode !== 'Registered Post') return false;
        if (!regShowAllDates && regPrintDate) {
          const d = (r.fields?.receivedDate || r.fields?.letterDate || '').slice(0, 10);
          if (d !== regPrintDate) return false;
        }
        return true;
      })
      .sort((a, b) => (a.fields?.inwardNo || '').localeCompare(b.fields?.inwardNo || ''));
  }, [postRecords, regPrintDate, regShowAllDates]);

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
    setOutwardBranchFilter('all');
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
    const dir = !canEnterMail
      ? 'outward'
      : defaultDir ||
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
    setDeliveryMode(dir === 'outward' ? 'Post (With Envelope)' : 'Post (With Envelope)');
    setSenderOrRecipient('');
    setDispatchAddress('');
    setWeightGrams('');
    setPostageFeeRs('');
    setRegPostNo('');
    setSubject('');
    setLetterDate(todayIso);
    setReceivedDate(todayIso);
    setFileNo('');
    const myPrimaryBranch =
      (identity.assignedBranches && identity.assignedBranches[0]) ||
      ((identity.assignedSections || []).length > 0 ? 'SOCIAL' : 'B01');
    setRoutedBranch(dir === 'outward' ? myPrimaryBranch : 'B01');
    setRoutedOfficerUid('');
    setCallUpDate('');
    setSlaDays('7');
    setMailStatus(dir === 'outward' && !canEnterMail ? 'Pending Receipt' : 'Assigned');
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
    setDeliveryMode((rec.fields?.deliveryMode as DeliveryMode) || 'Post (With Envelope)');
    setSenderOrRecipient(rec.fields?.senderOrRecipient || '');
    setDispatchAddress(rec.fields?.dispatchAddress || '');
    setWeightGrams(rec.fields?.weightGrams || '');
    setPostageFeeRs(rec.fields?.postageFeeRs || '');
    setRegPostNo(rec.fields?.regPostNo || '');
    setSubject(rec.titleOrItem || '');
    setLetterDate(rec.fields?.letterDate || todayIso);
    setReceivedDate(rec.fields?.receivedDate || todayIso);
    setFileNo(rec.fields?.fileNo || '');
    setRoutedBranch(getEffectiveBranchKey(rec) || 'B01');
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

      // Upload immediately to built-in Firebase Firestore (post_scan_blobs) — auto-deleted on Processed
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
          type: 'ok',
          text: ocrApplied
            ? t(
                lang,
                'AI මගින් පෝරමය ස්වයංක්‍රීයව පුරවා Firebase Firestore හි සුරකින ලදී (ලිපිය අවසන් කළ පසු ස්වයංක්‍රීයව ඉවත් වේ). පරීක්ෂා කර Save කරන්න.',
                'Form auto-filled by AI and scan saved in Firebase Firestore (auto-deleted when Processed). Review and Save.',
                'AI மூலம் படிவம் நிரப்பப்பட்டு Firebase Firestore இல் சேமிக்கப்பட்டது.'
              )
            : t(
                lang,
                `Scan ගොනුව Firebase Firestore හි සාර්ථකව සුරකින ලදී!${ocrNote ? ` (${ocrNote})` : ''}`,
                `Scan saved successfully in Firebase Firestore!${ocrNote ? ` (${ocrNote})` : ''}`,
                'ஆவணம் Firebase Firestore இல் வெற்றிகரமாக சேமிக்கப்பட்டது!'
              ),
        });
      } catch (upErr) {
        setScanBanner({
          type: 'err',
          text: t(
            lang,
            `${ocrApplied ? 'AI දත්ත පුරවන ලදී, නමුත් ' : ''}Firebase වෙත සුරැකීමේ දෝෂයක්: ${upErr instanceof Error ? upErr.message : 'Upload failed'}`,
            `${ocrApplied ? 'AI fields filled, but ' : ''}Firebase save error: ${upErr instanceof Error ? upErr.message : 'Upload failed'}`,
            'Firebase இல் சேமிப்பதில் பிழை.'
          ),
        });
      } finally {
        setScanUploadBusy(false);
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
        text:
          err instanceof Error
            ? err.message
            : t(lang, 'Firebase වෙත සුරැකීම අසාර්ථක විය.', 'Firebase upload failed.', 'Firebase பதிவேற்றம் தோல்வியடைந்தது.'),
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
        returnedToAo: mailStatus === 'Returned to AO' ? 'true' : 'false',
        ...(direction === 'outward'
          ? {
              dispatchAddress: (dispatchAddress || senderOrRecipient).trim(),
              weightGrams: weightGrams.trim(),
              postageFeeRs: postageFeeRs.trim(),
              regPostNo: regPostNo.trim(),
              dispatchAcceptStatus:
                editingLetter?.fields?.dispatchAcceptStatus ||
                (canEnterMail ? 'accepted' : 'pending_post_accept'),
              acceptedByName:
                editingLetter?.fields?.acceptedByName ||
                (canEnterMail ? currentOfficerName : ''),
            }
          : {}),
        scanFileUrl: cleanScanUrl,
        scanPreviewUrl: shouldAutoDeleteTemp ? '' : (scanPreviewUrl.trim() || cleanScanUrl),
        scanDownloadUrl: shouldAutoDeleteTemp ? '' : (scanDownloadUrl.trim() || cleanScanUrl),
        scanFileId: shouldAutoDeleteTemp ? '' : scanFileId.trim(),
        scanFileName: scanFileName.trim(),
        scanMimeType: scanMimeType.trim(),
        scanStorageProvider: shouldAutoDeleteTemp
          ? 'Auto-Deleted (Completed)'
          : cleanScanUrl
            ? isFirestoreTempScanUrl(cleanScanUrl)
              ? 'Firebase Firestore (Auto-Delete)'
              : scanStorageProvider.trim() || 'Attached Link'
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
          text:
            direction === 'outward' && !canEnterMail
              ? t(
                  lang,
                  'යවන ලිපිය Post Officer වෙත සාර්ථකව යොමු කරන ලදී.',
                  'Outward letter submitted to Post Officer for acceptance.',
                  'வெளிச்செல்லும் கடிதம் தபால் அதிகாரிக்கு அனுப்பப்பட்டது.'
                )
              : t(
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
    if (!actionNote.trim()) {
      setToast({
        type: 'err',
        text: t(
          lang,
          'ක්‍රියා කිරීමේදී අදාළ ක්‍රියාමාර්ගය අනිවාර්යයෙන් සටහන් කළ යුතුය.',
          'Action note / steps taken is mandatory before saving.',
          'நடவடிக்கைக் குறிப்பு கட்டாயம்.'
        ),
      });
      return;
    }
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
            returnedToAo: 'false',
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

  // Branch Head forward to officer OR AO re-route returned letter to new branch/officer
  const handleSubmitForwardOrReroute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forwardTarget) return;
    if (forwardMode === 'branch_forward' && !forwardOfficerUid) {
      setToast({
        type: 'err',
        text: t(lang, 'කරුණාකර අංශයේ නිලධාරියෙකු තෝරන්න.', 'Please select a branch officer.', 'அதிகாரியைத் தேர்ந்தெடுக்கவும்.'),
      });
      return;
    }
    setBusy(true);
    setToast(null);
    try {
      const targetBranchDef = DS_BRANCH_AND_SOCIAL_OPTIONS.find((b) => b.key === forwardBranchKey);
      const targetOfficer = staffMembers.find((m) => m.uid === forwardOfficerUid);
      const divName = targetBranchDef?.divisionName || forwardTarget.divisionName || 'පාලන අංශය (Administration Division)';
      await updateGovernancePlan(
        forwardTarget.id,
        {
          divisionName: divName,
          status: 'submitted',
          fields: {
            ...(forwardTarget.fields || {}),
            routedBranch: forwardBranchKey,
            routedOfficerUid: forwardOfficerUid || '',
            routedOfficerName: targetOfficer?.displayName || '',
            mailStatus: 'Assigned',
            returnedToAo: 'false',
            forwardedByName: currentOfficerName,
            forwardedAt: todayIso,
            ...(forwardNote.trim()
              ? {
                  remarks: `${forwardTarget.fields?.remarks ? forwardTarget.fields.remarks + ' | ' : ''}[${
                    forwardMode === 'ao_reroute' ? 'AO Re-route' : 'Branch Head'
                  } - ${currentOfficerName}]: ${forwardNote.trim()}`,
                }
              : {}),
          },
        },
        user
      );
      setForwardTarget(null);
      setForwardOfficerUid('');
      setForwardNote('');
      setToast({
        type: 'ok',
        text:
          forwardMode === 'ao_reroute'
            ? t(lang, 'ලිපිය නැවත අදාළ අංශය වෙත යොමු කරන ලදී.', 'Returned letter re-routed to selected branch.', 'கடிதம் புதிய பிரிவுக்கு அனுப்பப்பட்டது.')
            : t(lang, 'ලිපිය අංශයේ නිලධාරියා වෙත යොමු කරන ලදී.', 'Letter assigned to branch officer.', 'அதிகாரிக்கு ஒதுக்கப்பட்டது.'),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to route letter.',
      });
    } finally {
      setBusy(false);
    }
  };

  // Branch Head Return Irrelevant Letter to AO
  const handleSubmitReturnToAo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnAoTarget) return;
    if (!returnAoReason.trim()) {
      setToast({
        type: 'err',
        text: t(lang, 'AO වෙත ආපසු යැවීමට හේතුව සටහන් කරන්න.', 'Please enter reason for returning to AO.', 'காரணத்தை உள்ளிடவும்.'),
      });
      return;
    }
    setBusy(true);
    setToast(null);
    try {
      await updateGovernancePlan(
        returnAoTarget.id,
        {
          status: 'submitted',
          fields: {
            ...(returnAoTarget.fields || {}),
            returnedToAo: 'true',
            returnedFromBranch: returnAoTarget.divisionName || '',
            returnedReason: returnAoReason.trim(),
            returnedByName: currentOfficerName,
            returnedAt: new Date().toISOString().slice(0, 10),
            mailStatus: 'Returned to AO',
            routedOfficerUid: '',
            routedOfficerName: '',
          },
        },
        user
      );
      setReturnAoTarget(null);
      setReturnAoReason('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          'ලිපිය නැවත AO වෙත යවන ලදී. AO Dashboard හි දැනුම්දීම දිස්වේ.',
          'Letter returned to AO. An alert will appear on the AO Dashboard.',
          'AO க்கு திருப்பி அனுப்பப்பட்டது.'
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to return letter to AO.',
      });
    } finally {
      setBusy(false);
    }
  };

  // Post Officer Accepts Branch Outward Mail
  const handleConfirmAcceptOutward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptOutwardTarget) return;
    setBusy(true);
    setToast(null);
    try {
      await updateGovernancePlan(
        acceptOutwardTarget.id,
        {
          status: 'submitted',
          fields: {
            ...(acceptOutwardTarget.fields || {}),
            deliveryMode: acceptMode,
            weightGrams: acceptWeight.trim(),
            postageFeeRs: acceptFee.trim(),
            regPostNo: acceptRegNo.trim(),
            dispatchAcceptStatus: 'accepted',
            acceptedByName: currentOfficerName,
            acceptedAt: new Date().toISOString().slice(0, 10),
            mailStatus: 'Assigned',
          },
        },
        user
      );
      setAcceptOutwardTarget(null);
      setToast({
        type: 'ok',
        text: t(lang, 'යවන ලිපිය Post Officer විසින් භාරගන්නා ලදී.', 'Outward mail accepted by Post Officer.', 'தபால் அதிகாரி பெற்றுக்கொண்டார்.'),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Accept failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRegWeights = async () => {
    const dirtyIds = Object.keys(regEdits);
    if (dirtyIds.length === 0) return;
    setBusy(true);
    try {
      for (const id of dirtyIds) {
        const rec = postRecords.find((r) => r.id === id);
        if (!rec) continue;
        const edit = regEdits[id];
        await updateGovernancePlan(
          id,
          {
            fields: {
              ...(rec.fields || {}),
              weightGrams: edit.weight.trim(),
              postageFeeRs: edit.fee.trim(),
              regPostNo: edit.regNo.trim(),
            },
          },
          user
        );
      }
      setRegEdits({});
      setToast({
        type: 'ok',
        text: t(lang, 'ලියාපදිංචි තැපැල් බර හා ගාස්තු සුරකින ලදී.', 'Registered post weights & fees saved.', 'எடை மற்றும் கட்டணம் சேமிக்கப்பட்டது.'),
      });
      await onRefresh();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed saving weights.',
      });
    } finally {
      setBusy(false);
    }
  };

  const triggerPortalPrint = () => {
    document.body.classList.add('printing-podu190');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-podu190');
      }, 300);
    }, 80);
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
          {canManagePostAccess && (
            <button
              type="button"
              onClick={() => setShowAccessModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t(lang, 'ප්‍රවේශ පාලනය', 'Post Access Control', 'தபால் அணுகல்')}</span>
            </button>
          )}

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

          {canEnterMail ? (
            <button
              type="button"
              onClick={() => openCreateLetter()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'නව ලිපියක් ඇතුළත් කරන්න', 'New Letter / Scan', 'புதிய கடிதம் / ஸ்கேன்')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCreateLetter('outward')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{t(lang, 'යවන ලිපියක් Post Officer වෙත යොමු කරන්න', 'Submit Outward Letter to Post', 'வெளிச்செல்லும் கடிதம் அனுப்பு')}</span>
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

      {/* Role Info Strip & AO Returned Mail Quick Banner */}
      <div className="rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900 dark:text-indigo-200">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>
            <strong>
              {canEnterMail
                ? t(lang, 'විෂය නිලධාරී / පරිපාලක', 'Post / Subject Officer / Admin', 'தபால் உத்தியோகத்தர் / நிர்வாகி')
                : isBranchHead
                ? t(lang, 'අංශ ප්‍රධානී', 'Branch Head', 'பிரிவுத் தலைவர்')
                : t(lang, 'කාර්ය මණ්ඩල නිලධාරී', 'Staff Officer', 'பணியாளர்')}
            </strong>{' '}
            —{' '}
            {canEnterMail
              ? t(
                  lang,
                  'සියලු ලිපි ඇතුළත් කර අංශයට/නිලධාරියාට යොමු කළ හැකි අතර, අංශ වලින් එවන යවන තැපැල් භාරගෙන Post Office ලේඛන මුද්‍රණය කළ හැක.',
                  'Register mail, accept branch outward dispatch, and print Post Office fee & registered tables.',
                  'கடிதங்களைப் பதிவு செய்து, வெளித்தபால் ஏற்று அஞ்சல் அட்டவணைகளை அச்சிடலாம்.'
                )
              : isBranchHead
              ? t(
                  lang,
                  'ඔබගේ අංශයට යොමු කළ ලිපි බලා නිලධාරීන්ට පවරන්න, ක්‍රියාමාර්ග ගන්න, හෝ අදාළ නොවන ලිපි නැවත AO වෙත යවන්න.',
                  'Review mail in your branch, forward to officers, take branch action, or return irrelevant mail to AO.',
                  'உங்கள் பிரிவுக் கடிதங்களை அதிகாரிகளுக்குப் பகிர்ந்து நடவடிக்கை எடுங்கள் அல்லது AO க்கு திருப்புங்கள்.'
                )
              : t(
                  lang,
                  'ඔබට සෘජුව යොමු කළ ලැබෙන ලිපි වලට ක්‍රියාමාර්ග සටහන් කරන්න හෝ යවන ලිපි Post Officer වෙත යොමු කරන්න.',
                  'Record action on letters assigned directly to you, or submit Outward letters to the Post Officer.',
                  'உங்களுக்கு ஒதுக்கப்பட்ட கடிதங்களில் நடவடிக்கை பதிவு செய்யுங்கள் அல்லது வெளித்தபால் அனுப்புங்கள்.'
                )}
          </span>
        </div>
        {isAoOrExec && returnedToAoCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setActiveTab('inward');
              setDraftStatus('Returned to AO');
              setApplied((p) => ({ ...p, status: 'Returned to AO' }));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shadow-sm cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>
              {t(
                lang,
                `AO වෙත ආපසු ලැබුණු ලිපි (${returnedToAoCount})`,
                `Returned to AO (${returnedToAoCount})`,
                `AO க்கு திரும்பியவை (${returnedToAoCount})`
              )}
            </span>
          </button>
        )}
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
            <div className="no-print flex flex-wrap items-center gap-2">
              {activeTab === 'outward_reports' && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDailyPostSummaryModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'දෛනික තැපැල් ගාස්තු සාරාංශය (Print)', 'Daily Post Office Fees Print', 'தினசரி தபால் கட்டண அட்டவணை')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRegPostTableModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>{t(lang, 'ලියාපදිංචි තැපැල් ලේඛනය (Weight & Print)', 'Registered Post Table (Weight & Print)', 'பதிவுத் தபால் எடை & அச்சு')}</span>
                  </button>
                </>
              )}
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
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 no-print">
              {activeTab === 'outward' && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDailyPostSummaryModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'දෛනික තැපැල් ගාස්තු සාරාංශය (Print)', 'Daily Post Office Fees Print', 'தினசரி தபால் கட்டண அட்டவணை')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRegPostTableModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>{t(lang, 'ලියාපදිංචි තැපැල් ලේඛනය (Weight & Print)', 'Registered Post Table (Weight & Print)', 'பதிவுத் தபால் எடை & அச்சு')}</span>
                  </button>
                </>
              )}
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

          {/* Outward Branch Grouping Filter Strip for Post Officer / Branch Heads */}
          {activeTab === 'outward' && outwardBranchGroups.length > 0 && (
            <div className="no-print px-5 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-indigo-50/50 dark:bg-indigo-950/25 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mr-1">
                {t(lang, 'අංශ මට්ටමින්:', 'By Branch:', 'பிரிவு வாரியாக:')}
              </span>
              <button
                type="button"
                onClick={() => setOutwardBranchFilter('all')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border ${
                  outwardBranchFilter === 'all'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                }`}
              >
                {t(lang, 'සියලු අංශ', 'All Branches', 'அனைத்து பிரிவுகளும்')}
              </button>
              {outwardBranchGroups.map((bg) => (
                <button
                  key={bg.key}
                  type="button"
                  onClick={() => setOutwardBranchFilter(bg.key)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer border ${
                    outwardBranchFilter === bg.key
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-indigo-50'
                  }`}
                >
                  <span>{getBranchLabel(bg.label, lang)}</span>
                  <span className="font-mono-tabular opacity-80">({bg.total})</span>
                  {bg.pendingAccept > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                      {bg.pendingAccept} {t(lang, 'නව', 'new', 'புதிய')}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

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
                    const dir = getMailDirection(rec);
                    const st = getMailStatus(rec);
                    const prio = rec.fields?.priority || 'Normal';
                    const inMyBranch = isRecordInMyBranch(rec);
                    const isReturnedToAo = rec.fields?.returnedToAo === 'true';
                    const hasSpecificOfficer = Boolean(rec.fields?.routedOfficerUid);
                    const isAssignedToMe = rec.fields?.routedOfficerUid === user.uid;

                    // Strict Action permissions:
                    // - Returned to AO: only AO / Exec acts or re-routes.
                    // - Inward assigned to officer: ONLY that assigned officer acts.
                    // - Inward branch queue (!routedOfficerUid): ONLY that branch's Branch Head acts (or AO if unassigned).
                    // - Outward: Post Officer, Branch Head, or assigned officer.
                    const canRecordAction =
                      dir === 'outward'
                        ? canEnterMail || isAssignedToMe || (isBranchHead && inMyBranch)
                        : isReturnedToAo
                        ? isAoOrExec
                        : hasSpecificOfficer
                        ? isAssignedToMe
                        : (isBranchHead && inMyBranch) || (isAoOrExec && !getEffectiveBranchKey(rec));

                    const canBranchForward =
                      dir !== 'outward' &&
                      !isReturnedToAo &&
                      st !== 'Processed' &&
                      ((isBranchHead && inMyBranch) || isAoOrExec);

                    const canBranchReturnAo =
                      dir !== 'outward' &&
                      !isReturnedToAo &&
                      st !== 'Processed' &&
                      isBranchHead &&
                      inMyBranch;

                    const canAoReroute = dir !== 'outward' && isReturnedToAo && isAoOrExec;

                    const canPostOfficerAccept =
                      dir === 'outward' &&
                      canEnterMail &&
                      rec.fields?.dispatchAcceptStatus !== 'accepted' &&
                      st !== 'Processed';

                    return (
                      <tr
                        key={rec.id}
                        className={`align-top ${
                          isReturnedToAo
                            ? 'bg-rose-50/45 dark:bg-rose-950/20 hover:bg-rose-50/80'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/35'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono-tabular font-bold text-blue-700 dark:text-blue-300 whitespace-nowrap">
                          <div>{rec.fields?.inwardNo || rec.id.slice(-6)}</div>
                          {rec.fields?.deliveryMode && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              {getDeliveryModeLabel(rec.fields.deliveryMode, lang)}
                            </span>
                          )}
                          {dir === 'outward' && rec.fields?.regPostNo && (
                            <div className="text-[10px] text-purple-700 dark:text-purple-300 mt-0.5">
                              Reg: {rec.fields.regPostNo}
                            </div>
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
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {rec.fields?.senderOrRecipient || '-'}
                            {dir === 'outward' && rec.fields?.dispatchAddress && rec.fields.dispatchAddress !== rec.fields?.senderOrRecipient && (
                              <span className="block text-[10px] text-slate-500">
                                📮 {rec.fields.dispatchAddress}
                              </span>
                            )}
                          </div>
                          {dir === 'outward' && (rec.fields?.weightGrams || rec.fields?.postageFeeRs) && (
                            <div className="text-[10px] font-mono-tabular text-slate-600 dark:text-slate-300 mt-0.5">
                              {rec.fields?.weightGrams ? `${rec.fields.weightGrams}g` : ''}{' '}
                              {rec.fields?.postageFeeRs ? `· Rs. ${rec.fields.postageFeeRs}` : ''}
                            </div>
                          )}
                          {isReturnedToAo && (
                            <div className="mt-1 px-2 py-1 rounded bg-rose-100/90 dark:bg-rose-950/60 text-[11px] text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-700 font-semibold">
                              ↩ {t(lang, 'AO වෙත ආපසු:', 'Returned to AO:', 'AO க்கு திரும்பியது:')}{' '}
                              {rec.fields?.returnedReason || '-'} ({rec.fields?.returnedByName || ''})
                            </div>
                          )}
                          {rec.fields?.officerActionNote && (
                            <div className="mt-1 px-2 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[11px] text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                              {t(lang, 'ක්‍රියාමාර්ගය:', 'Action:', 'நடவடிக்கை:')} {rec.fields.officerActionNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
                          <div>{t(lang, 'ලැබුණු/යැවූ:', 'Date:', 'தேதி:')} {rec.fields?.receivedDate || '-'}</div>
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
                            {rec.fields?.routedOfficerName || t(lang, 'අංශ ප්‍රධානී පෝලිම', 'Branch Head Queue', 'பிரிவுத் தலைவர்')}
                          </div>
                          {dir === 'outward' && (
                            <div>
                              {rec.fields?.dispatchAcceptStatus === 'accepted' ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold">
                                  ✓ {t(lang, 'Post භාරගත්තා', 'Post Accepted', 'ஏற்கப்பட்டது')}
                                </span>
                              ) : (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                                  ⏳ {t(lang, 'Post භාරගැනීමට', 'Pending Post Accept', 'தபால் ஏற்பு நிலுவை')}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1">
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
                            {canPostOfficerAccept && (
                              <button
                                type="button"
                                title={t(lang, 'Post Officer විසින් භාරගන්න', 'Accept Outward Letter', 'தபால் அதிகாரி ஏற்பு')}
                                onClick={() => {
                                  setAcceptOutwardTarget(rec);
                                  setAcceptMode((rec.fields?.deliveryMode as DeliveryMode) || 'Post (With Envelope)');
                                  setAcceptWeight(rec.fields?.weightGrams || '');
                                  setAcceptFee(rec.fields?.postageFeeRs || '');
                                  setAcceptRegNo(rec.fields?.regPostNo || '');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{t(lang, 'භාරගන්න (Accept)', 'Accept', 'ஏற்கவும்')}</span>
                              </button>
                            )}
                            {canBranchForward && (
                              <button
                                type="button"
                                title={t(lang, 'අංශයේ නිලධාරියෙකුට යොමු කරන්න', 'Assign / Forward to Branch Officer', 'அதிகாரிக்கு அனுப்பு')}
                                onClick={() => {
                                  const bKey = getEffectiveBranchKey(rec) || 'B01';
                                  setForwardTarget(rec);
                                  setForwardMode('branch_forward');
                                  setForwardBranchKey(bKey);
                                  setForwardOfficerUid(rec.fields?.routedOfficerUid || '');
                                  setForwardNote('');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/70 border border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200 text-[11px] font-bold hover:bg-sky-100 cursor-pointer"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                                <span>{t(lang, 'නිලධාරීට යොමු කරන්න', 'Assign Officer', 'அதிகாரிக்கு அனுப்பு')}</span>
                              </button>
                            )}
                            {canBranchReturnAo && (
                              <button
                                type="button"
                                title={t(lang, 'තමන්ට අදාළ නොවන ලිපි නැවත AO වෙත යවන්න', 'Return Irrelevant Letter to AO', 'AO க்கு திருப்பி அனுப்பு')}
                                onClick={() => {
                                  setReturnAoTarget(rec);
                                  setReturnAoReason('');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-[11px] font-bold hover:bg-rose-100 cursor-pointer"
                              >
                                <Undo2 className="w-3.5 h-3.5" />
                                <span>{t(lang, 'AO වෙත ආපසු', 'Return to AO', 'AO திருப்பு')}</span>
                              </button>
                            )}
                            {canAoReroute && (
                              <button
                                type="button"
                                title={t(lang, 'වෙනත් අංශයකට නැවත යොමු කරන්න', 'Re-route Returned Letter to Branch', 'வேறு பிரிவுக்கு அனுப்பு')}
                                onClick={() => {
                                  const bKey = getEffectiveBranchKey(rec) || 'B01';
                                  setForwardTarget(rec);
                                  setForwardMode('ao_reroute');
                                  setForwardBranchKey(bKey);
                                  setForwardOfficerUid('');
                                  setForwardNote('');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                                <span>{t(lang, 'අංශයට යොමු කරන්න', 'Re-route Branch', 'பிரிவுக்கு அனுப்பு')}</span>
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
                            {canRecordAction && (
                              <button
                                type="button"
                                title={t(lang, 'පරීක්ෂා කර ක්‍රියාමාර්ග සටහන් කරන්න', 'Inspect & Record Mandatory Action', 'பார்வையிட்டு நடவடிக்கை பதிவு செய்')}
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
                            {(canEnterMail || (dir === 'outward' && rec.submittedByUid === user.uid && rec.fields?.dispatchAcceptStatus !== 'accepted')) && (
                              <>
                                <button
                                  type="button"
                                  title={t(lang, 'සංස්කරණය', 'Edit', 'திருத்து')}
                                  onClick={() => openEditLetter(rec)}
                                  className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                {canEnterMail && (
                                  <button
                                    type="button"
                                    title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
                                    onClick={() => setDeleteTarget(rec)}
                                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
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

            {/* AI Letter Scan & Built-in Firebase Firestore Storage Strip */}
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/35 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-700 dark:text-indigo-300 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-indigo-950 dark:text-indigo-100">
                      {t(
                        lang,
                        'ලැබෙන / යවන ලිපිය Scan කර Firebase හි සුරකින්න',
                        'Scan Inward / Outward Letter — Saved Directly in Firebase',
                        'கடிதத்தை ஸ்கேன் செய்து Firebase இல் சேமிக்கவும்'
                      )}
                    </p>
                    <p className="text-[11px] text-indigo-900/75 dark:text-indigo-200/75">
                      {t(
                        lang,
                        'JPG, PNG, WEBP හෝ PDF (~550 KB අඩු) තෝරන්න. ගොනු Firebase Firestore හි සෘජුව සුරැකී, ලිපිය අවසන් (Processed) කළ පසු ස්වයංක්‍රීයව ඉවත් වේ.',
                        'Supports JPG, PNG, WEBP (auto-compressed) or PDF (<~550 KB). Stored directly in Firebase Firestore & auto-deleted when Processed.',
                        'JPG, PNG, WEBP அல்லது PDF (<~550 KB) ஆதரவு. Firebase Firestore இல் சேமிக்கப்பட்டு முடிந்ததும் தானாக நீக்கப்படும்.'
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
                  {pendingScanLocal && !scanFileUrl && (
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
                  {isFirestoreTempScanUrl(scanFileUrl) ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100/90 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {t(
                          lang,
                          'Firebase Firestore හි සුරකින ලදී (ස්වයංක්‍රීයව ඉවත් වේ)',
                          'Saved in Firebase Firestore (Auto-Delete on Complete)',
                          'Firebase Firestore இல் சேமிக்கப்பட்டது'
                        )}
                      </span>
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={scanFileUrl}
                      onChange={(e) => {
                        setScanFileUrl(e.target.value);
                        setScanPreviewUrl(e.target.value);
                        setScanDownloadUrl(e.target.value);
                      }}
                      placeholder={t(
                        lang,
                        'විකල්ප සබැඳිය (Firebase සුරැකීම ස්වයංක්‍රීයයි — අවශ්‍ය නම් පමණක් URL එකක් අලවන්න)',
                        'Optional link (Firebase upload is automatic — paste a URL only if needed)',
                        'விருப்ப இணைப்பு (Firebase பதிவேற்றம் தானியங்கியானது)'
                      )}
                      className="w-full px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-950 text-[11px] font-mono-tabular"
                    />
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 text-[11px]">
                  {(() => {
                    const previewHref =
                      pendingScanLocal?.previewObjectUrl ||
                      (!isFirestoreTempScanUrl(scanFileUrl) ? scanFileUrl : '');
                    if (previewHref) {
                      return (
                        <a
                          href={previewHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>{scanFileName ? scanFileName.slice(0, 18) : t(lang, 'ලිපිය බලන්න', 'Preview Scan', 'பார்')}</span>
                        </a>
                      );
                    }
                    if (isFirestoreTempScanUrl(scanFileUrl) && editingLetter) {
                      return (
                        <button
                          type="button"
                          onClick={() => setViewScanTarget(editingLetter)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>{scanFileName ? scanFileName.slice(0, 18) : t(lang, 'ලිපිය බලන්න', 'Preview Scan', 'பார்')}</span>
                        </button>
                      );
                    }
                    return null;
                  })()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t(lang, 'ලේඛනය', 'Register', 'பதிவேடு')}</label>
                <select
                  value={direction}
                  disabled={!canEnterMail && !editingLetter}
                  onChange={(e) => setDirection(e.target.value as 'inward' | 'inward_internal' | 'outward')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs disabled:opacity-70"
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
                <label className="block text-xs font-semibold mb-1">
                  {direction === 'outward'
                    ? t(lang, 'යවන මාධ්‍යය', 'Outward Delivery Mode', 'அனுப்பும் முறை')
                    : t(lang, 'ලැබුණු මාධ්‍යය', 'Delivery Mode', 'வந்த முறை')}
                </label>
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

              {direction === 'outward' && (
                <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/25 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1 text-purple-900 dark:text-purple-200">
                      {t(lang, 'යවන ලිපිනය (Dispatch Postal Address)', 'Dispatch Postal Address', 'அஞ்சல் முகவரி')}
                    </label>
                    <input
                      type="text"
                      value={dispatchAddress}
                      onChange={(e) => setDispatchAddress(e.target.value)}
                      placeholder={t(lang, 'ලබන්නාගේ සම්පූර්ණ ලිපිනය...', 'Full recipient mailing address...', 'முகவரி...')}
                      className="w-full px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-purple-900 dark:text-purple-200">
                      {t(lang, 'බර (Weight - g)', 'Weight (g)', 'எடை (g)')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={weightGrams}
                      onChange={(e) => setWeightGrams(e.target.value)}
                      placeholder="e.g. 45"
                      className="w-full px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-purple-900 dark:text-purple-200">
                      {t(lang, 'ගාස්තුව (Fee - Rs.)', 'Postage Fee (Rs.)', 'கட்டணம் (Rs.)')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={postageFeeRs}
                      onChange={(e) => setPostageFeeRs(e.target.value)}
                      placeholder="e.g. 110"
                      className="w-full px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                    />
                  </div>
                  {deliveryMode === 'Registered Post' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1 text-purple-900 dark:text-purple-200">
                        {t(lang, 'ලියාපදිංචි තැපැල් අංකය (Reg. Post No.)', 'Registered Post No.', 'பதிவுத் தபால் எண்')}
                      </label>
                      <input
                        type="text"
                        value={regPostNo}
                        onChange={(e) => setRegPostNo(e.target.value)}
                        placeholder="e.g. R-00412"
                        className="w-full px-3 py-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                      />
                    </div>
                  )}
                </div>
              )}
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
                  {viewScanTarget.fields?.scanStorageProvider || 'Firebase Firestore'}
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
            if (isFirestoreTempScanUrl(deleteTarget.fields?.scanFileUrl)) {
              await deleteFirestoreTempScan(
                deleteTarget.fields?.scanFileId || deleteTarget.fields?.scanFileUrl
              );
            }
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

      {onUpdateStaff && (
        <ModuleAccessModal
          open={showAccessModal}
          onClose={() => setShowAccessModal(false)}
          scope="post_mail"
          moduleTitle={t(
            lang,
            'තැපැල් සහ ලිපි කළමනාකරණ පද්ධතිය (Post & Mail Control)',
            'Post & Mail Management Access Control',
            'தபால் & கடித மேலாண்மை அணுகல் கட்டுப்பாடு'
          )}
          staffMembers={staffMembers}
          lang={lang}
          onUpdateStaff={onUpdateStaff}
        />
      )}

      {/* Branch Head Forward to Officer OR AO Re-Route Returned Mail Modal */}
      {forwardTarget &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
            <form
              onSubmit={handleSubmitForwardOrReroute}
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
                <h3 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <ArrowRight className="w-5 h-5 text-sky-600" />
                  <span>
                    {forwardMode === 'ao_reroute'
                      ? t(lang, 'AO මගින් වෙනත් අංශයකට යොමු කරන්න', 'AO Re-route to Branch / Officer', 'AO மறு-அனுப்புதல்')
                      : t(lang, 'අංශයේ නිලධාරියෙකුට යොමු කරන්න', 'Assign Letter to Branch Officer', 'பிரிவு அதிகாரிக்கு ஒதுக்கு')}
                  </span>
                </h3>
                <button type="button" onClick={() => setForwardTarget(null)} className="cursor-pointer">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs space-y-1">
                <p className="font-mono-tabular font-bold text-blue-700 dark:text-blue-300">
                  {forwardTarget.fields?.inwardNo}
                </p>
                <p className="font-bold text-slate-950 dark:text-white">{forwardTarget.titleOrItem}</p>
                {forwardTarget.fields?.returnedReason && (
                  <p className="text-rose-700 dark:text-rose-300 font-semibold">
                    {t(lang, 'ආපසු එවූ හේතුව:', 'Return reason:', 'காரணம்:')} {forwardTarget.fields.returnedReason}
                  </p>
                )}
              </div>

              {forwardMode === 'ao_reroute' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {t(lang, 'අදාළ අංශය තෝරන්න *', 'Target Branch *', 'இலக்குப் பிரிவு *')}
                  </label>
                  <select
                    value={forwardBranchKey}
                    onChange={(e) => {
                      setForwardBranchKey(e.target.value);
                      setForwardOfficerUid('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                      <option key={b.key} value={b.key}>{getBranchLabel(b.divisionName, lang)}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {forwardMode === 'ao_reroute'
                    ? t(lang, 'නිශ්චිත නිලධාරියෙකු (විකල්ප)', 'Specific Officer (Optional)', 'குறிப்பிட்ட அதிகாரி')
                    : t(lang, 'අංශයේ නිලධාරියා තෝරන්න *', 'Select Branch Officer *', 'பிரிவு அதிகாரியைத் தேர்ந்தெடுக்கவும் *')}
                </label>
                <select
                  value={forwardOfficerUid}
                  required={forwardMode === 'branch_forward'}
                  onChange={(e) => setForwardOfficerUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">
                    {forwardMode === 'ao_reroute'
                      ? t(lang, '-- අංශ ප්‍රධානියා වෙත --', '-- To Branch Head Queue --', '-- பிரிவுத் தலைவருக்கு --')
                      : t(lang, '-- නිලධාරියා තෝරන්න --', '-- Select Officer --', '-- தேர்ந்தெடுக்கவும் --')}
                  </option>
                  {forwardBranchOfficers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.designation || m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'උපදෙස් / සටහන', 'Routing Note / Instruction', 'அறிவுறுத்தல்')}
                </label>
                <textarea
                  rows={2}
                  value={forwardNote}
                  onChange={(e) => setForwardNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  placeholder={t(lang, 'අවශ්‍ය උපදෙස් සටහන් කරන්න...', 'Instruction note...', 'குறிப்பு...')}
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForwardTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                >
                  {busy ? t(lang, 'යොමු කරමින්...', 'Routing...', 'அனுப்புகிறது...') : t(lang, 'යොමු කරන්න', 'Confirm Route', 'அனுப்பு')}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Branch Head Return Irrelevant Mail to AO Modal */}
      {returnAoTarget &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
            <form
              onSubmit={handleSubmitReturnToAo}
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-rose-300 dark:border-rose-700 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
                <h3 className="text-base font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
                  <Undo2 className="w-5 h-5" />
                  <span>{t(lang, 'අදාළ නොවන ලිපිය AO වෙත ආපසු යවන්න', 'Return Irrelevant Letter to AO', 'AO க்கு திருப்பி அனுப்பு')}</span>
                </h3>
                <button type="button" onClick={() => setReturnAoTarget(null)} className="cursor-pointer">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="rounded-xl bg-rose-50/60 dark:bg-rose-950/30 p-3 text-xs space-y-1">
                <p className="font-mono-tabular font-bold text-rose-700 dark:text-rose-300">{returnAoTarget.fields?.inwardNo}</p>
                <p className="font-bold text-slate-950 dark:text-white">{returnAoTarget.titleOrItem}</p>
                <p className="text-slate-600 dark:text-slate-300">{getBranchLabel(returnAoTarget.divisionName, lang)}</p>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {t(lang, 'ආපසු යැවීමට හේතුව (AO හට දැනුම්දීම) *', 'Reason for returning to AO *', 'திருப்புவதற்கான காரணம் *')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={returnAoReason}
                  onChange={(e) => setReturnAoReason(e.target.value)}
                  placeholder={t(
                    lang,
                    'උදා: මෙම විෂය අප අංශයට අදාළ නොවේ — පාලන / ඉඩම් අංශයට යොමු කළ යුතුය.',
                    'e.g. Does not belong to this branch; please re-route to Lands/Admin branch.',
                    'உதாரணம்: இக்கடிதம் எமது பிரிவுக்குரியதல்ல...'
                  )}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturnAoTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  {busy ? t(lang, 'යවමින්...', 'Returning...', 'அனுப்புகிறது...') : t(lang, 'AO වෙත යවන්න', 'Return to AO', 'AO க்கு அனுப்பு')}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Post Officer Accept Outward Mail Modal */}
      {acceptOutwardTarget &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
            <form
              onSubmit={handleConfirmAcceptOutward}
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-700 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
                <h3 className="text-base font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{t(lang, 'යවන ලිපිය Post Officer භාරගැනීම', 'Post Officer Accept Outward Mail', 'தபால் அதிகாரி ஏற்பு')}</span>
                </h3>
                <button type="button" onClick={() => setAcceptOutwardTarget(null)} className="cursor-pointer">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs space-y-1">
                <p className="font-mono-tabular font-bold text-emerald-800 dark:text-emerald-200">
                  {acceptOutwardTarget.fields?.inwardNo} · {getBranchLabel(acceptOutwardTarget.divisionName, lang)}
                </p>
                <p className="font-bold text-slate-950 dark:text-white">{acceptOutwardTarget.titleOrItem}</p>
                <p className="text-slate-600 dark:text-slate-300">
                  {acceptOutwardTarget.fields?.dispatchAddress || acceptOutwardTarget.fields?.senderOrRecipient || '-'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold mb-1">{t(lang, 'තැපැල් මාධ්‍යය', 'Postal Category', 'அனுப்பும் முறை')}</label>
                  <select
                    value={acceptMode}
                    onChange={(e) => setAcceptMode(e.target.value as DeliveryMode)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    {DELIVERY_MODES.map((m) => (
                      <option key={m.value} value={m.value}>{m[lang] || m.en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t(lang, 'බර (Weight - g)', 'Weight (g)', 'எடை (g)')}</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={acceptWeight}
                    onChange={(e) => setAcceptWeight(e.target.value)}
                    placeholder="e.g. 45"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t(lang, 'ගාස්තුව (Fee - Rs.)', 'Postage Fee (Rs.)', 'கட்டணம் (Rs.)')}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={acceptFee}
                    onChange={(e) => setAcceptFee(e.target.value)}
                    placeholder="e.g. 110"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                  />
                </div>
                {acceptMode === 'Registered Post' && (
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold mb-1">{t(lang, 'ලියාපදිංචි අංකය (Reg. No.)', 'Registered Post No.', 'பதிவு எண்')}</label>
                    <input
                      type="text"
                      value={acceptRegNo}
                      onChange={(e) => setAcceptRegNo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAcceptOutwardTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  {busy ? t(lang, 'භාරගනිමින්...', 'Accepting...', 'ஏற்கிறது...') : t(lang, 'තැපැල් භාරගන්න (Accept)', 'Confirm Accept', 'ஏற்று உறுதிப்படுத்து')}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Printable Table 1: Daily Outward Post Office Count & Charged Fees Summary */}
      {showDailyPostSummaryModal &&
        createPortal(
          <div className="podu-print-portal fixed inset-0 z-[100] bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
            <div className="w-full max-w-3xl bg-white text-slate-950 rounded-2xl shadow-2xl p-6 space-y-4 my-auto print:shadow-none print:rounded-none print:max-w-none print:p-4">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Printer className="w-5 h-5 text-emerald-700" />
                  <span>{t(lang, 'දෛනික තැපැල් ගාස්තු සාරාංශය (Post Office Signature)', 'Daily Outward Post Summary & Fees', 'தினசரி தபால் கட்டண அட்டவணை')}</span>
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={summaryPrintDate}
                    onChange={(e) => setSummaryPrintDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-tabular"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={summaryIncludePendingAccept}
                      onChange={(e) => setSummaryIncludePendingAccept(e.target.checked)}
                    />
                    <span>{t(lang, 'සියලු යවන ලිපි ඇතුළත්', 'Include Pending Accept', 'அனைத்தையும் சேர்')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={triggerPortalPrint}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'මුද්‍රණය කරන්න', 'Print Table', 'அச்சிடு')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDailyPostSummaryModal(false)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="text-center space-y-1 border-b border-slate-300 pb-3">
                <h2 className="text-base font-extrabold uppercase">
                  {lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn}
                </h2>
                <p className="text-sm font-bold">
                  {t(
                    lang,
                    'දෛනික පිටතට යවන තැපැල් සංඛ්‍යා හා තැපැල් ගාස්තු ප්‍රකාශය (තැපැල් කාර්යාලයේ අත්සන සඳහා)',
                    'Daily Outward Post Dispatch Count & Stamp Fee Summary (For Post Office Endorsement)',
                    'தினசரி வெளித்தபால் எண்ணிக்கை & கட்டண அறிக்கை'
                  )}
                </p>
                <p className="text-xs font-mono-tabular">
                  {t(lang, 'දිනය:', 'Date:', 'தேதி:')} <strong>{summaryPrintDate}</strong> · {t(lang, 'කේතය:', 'Office Code:', 'குறியீடு:')} {officeConfig.officeCode}
                </p>
              </div>

              <table className="w-full border-collapse border border-slate-800 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-800 py-2 px-3 text-center w-12">අංකය / No</th>
                    <th className="border border-slate-800 py-2 px-3 text-left">තැපැල් වර්ගය / Category</th>
                    <th className="border border-slate-800 py-2 px-3 text-right">ලිපි සංඛ්‍යාව / Count</th>
                    <th className="border border-slate-800 py-2 px-3 text-right">ඒකක ගාස්තුව (රු.) / Rate (Rs.)</th>
                    <th className="border border-slate-800 py-2 px-3 text-right">අයකළ මුළු මුදල (රු.) / Charged (Rs.)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-800 py-2.5 px-3 text-center font-mono-tabular">01</td>
                    <td className="border border-slate-800 py-2.5 px-3 font-bold">තැපැල් (කවර සහිත) / Post (With Envelope)</td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular font-bold">{dailySummaryData.countWithEnv}</td>
                    <td className="border border-slate-800 py-2 px-3 text-right font-mono-tabular">
                      <span className="print:hidden">
                        <input
                          type="number"
                          min="0"
                          value={rateWithEnvelope}
                          onChange={(e) => setRateWithEnvelope(e.target.value)}
                          className="w-20 px-1.5 py-0.5 border border-slate-300 rounded text-right font-mono-tabular"
                        />
                      </span>
                      <span className="hidden print:inline">{Number(rateWithEnvelope || 0).toFixed(2)}</span>
                    </td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular font-bold">
                      {dailySummaryData.totalWithRs.toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 py-2.5 px-3 text-center font-mono-tabular">02</td>
                    <td className="border border-slate-800 py-2.5 px-3 font-bold">තැපැල් (කවර රහිත) / Post (Without Envelope)</td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular font-bold">{dailySummaryData.countWithoutEnv}</td>
                    <td className="border border-slate-800 py-2 px-3 text-right font-mono-tabular">
                      <span className="print:hidden">
                        <input
                          type="number"
                          min="0"
                          value={rateWithoutEnvelope}
                          onChange={(e) => setRateWithoutEnvelope(e.target.value)}
                          className="w-20 px-1.5 py-0.5 border border-slate-300 rounded text-right font-mono-tabular"
                        />
                      </span>
                      <span className="hidden print:inline">{Number(rateWithoutEnvelope || 0).toFixed(2)}</span>
                    </td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular font-bold">
                      {dailySummaryData.totalWithoutRs.toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-800 py-2.5 px-3 text-center font-mono-tabular">03</td>
                    <td className="border border-slate-800 py-2.5 px-3 font-bold">ලියාපදිංචි තැපැල් / Registered Post</td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular font-bold">{dailySummaryData.countRegistered}</td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular text-slate-600">බර අනුව / By Weight</td>
                    <td className="border border-slate-800 py-2 px-3 text-right font-mono-tabular font-bold">
                      <span className="print:hidden">
                        <input
                          type="number"
                          min="0"
                          placeholder={dailySummaryData.totalRegRs.toFixed(2)}
                          value={overrideRegTotalRs}
                          onChange={(e) => setOverrideRegTotalRs(e.target.value)}
                          className="w-24 px-1.5 py-0.5 border border-slate-300 rounded text-right font-mono-tabular"
                        />
                      </span>
                      <span className="hidden print:inline">{dailySummaryData.totalRegRs.toFixed(2)}</span>
                    </td>
                  </tr>
                  <tr className="bg-slate-100 font-extrabold">
                    <td className="border border-slate-800 py-2.5 px-3 text-center" colSpan={2}>
                      මුළු එකතුව / GRAND TOTAL
                    </td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular">{dailySummaryData.grandCount}</td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right">-</td>
                    <td className="border border-slate-800 py-2.5 px-3 text-right font-mono-tabular">
                      Rs. {dailySummaryData.grandTotalRs.toFixed(2)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="grid grid-cols-3 gap-6 pt-10 text-xs text-center">
                <div>
                  <div className="border-t border-slate-700 pt-1.5 font-semibold">
                    සකස් කළේ / Prepared By (Post Officer)
                    <div className="text-[11px] font-normal text-slate-600 mt-0.5">{currentOfficerName}</div>
                  </div>
                </div>
                <div>
                  <div className="border-t border-slate-700 pt-1.5 font-semibold">
                    පරිපාලන නිලධාරී / Administrative Officer
                  </div>
                </div>
                <div>
                  <div className="border-t border-slate-700 pt-1.5 font-semibold">
                    තැපැල් කාර්යාල නිලධාරී අත්සන සහ මුද්‍රාව
                    <div className="text-[11px] font-normal text-slate-600 mt-0.5">Post Office Receiving Officer Signature & Stamp</div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Printable Table 2: Registered Post Register with Weight (g) for Post Office Signature */}
      {showRegPostTableModal &&
        createPortal(
          <div className="podu-print-portal fixed inset-0 z-[100] bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
            <div className="w-full max-w-5xl bg-white text-slate-950 rounded-2xl shadow-2xl p-6 space-y-4 my-auto print:shadow-none print:rounded-none print:max-w-none print:p-4">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Scale className="w-5 h-5 text-purple-700" />
                  <span>{t(lang, 'ලියාපදිංචි තැපැල් ලේඛනය — බර (Weight) සහ තැපැල් කාර්යාල අත්සන', 'Registered Post Dispatch Table — Weights & Post Office Sign', 'பதிவுத் தபால் எடை அட்டவணை')}</span>
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={regPrintDate}
                    disabled={regShowAllDates}
                    onChange={(e) => setRegPrintDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-tabular disabled:opacity-50"
                  />
                  <label className="inline-flex items-center gap-1 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={regShowAllDates}
                      onChange={(e) => setRegShowAllDates(e.target.checked)}
                    />
                    <span>{t(lang, 'සියලු දින', 'All Dates', 'அனைத்து தேதிகளும்')}</span>
                  </label>
                  {Object.keys(regEdits).length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveRegWeights()}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {t(lang, 'බර / ගාස්තු සුරකින්න', 'Save Weights & Fees', 'எடை சேமி')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={triggerPortalPrint}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-purple-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'මුද්‍රණය කරන්න', 'Print Register', 'அச்சிடு')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRegPostTableModal(false)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="text-center space-y-1 border-b border-slate-300 pb-3">
                <h2 className="text-base font-extrabold uppercase">
                  {lang === 'si' ? officeConfig.officeNameSi : officeConfig.officeNameEn}
                </h2>
                <p className="text-sm font-bold">
                  {t(
                    lang,
                    'ලියාපදිංචි තැපැල් ලිපි යැවීමේ ලේඛනය (තැපැල් කාර්යාලයේ භාරගැනීම සහ අත්සන සඳහා)',
                    'Registered Post Dispatch List (For Post Office Endorsement & Signature)',
                    'பதிவுத் தபால் அனுப்புகைப் பட்டியல்'
                  )}
                </p>
                <p className="text-xs font-mono-tabular">
                  {regShowAllDates ? t(lang, 'සියලු දින', 'All Dates', 'அனைத்து தேதிகளும்') : `${t(lang, 'දිනය:', 'Date:', 'தேதி:')} ${regPrintDate}`} ·{' '}
                  {t(lang, 'මුළු ලිපි:', 'Total Items:', 'மொத்தம்:')} {registeredOutwardRows.length}
                </p>
              </div>

              <table className="w-full border-collapse border border-slate-800 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-800 py-2 px-2 text-center w-12">අනු අංකය<br />S.No</th>
                    <th className="border border-slate-800 py-2 px-2 text-left">ගොනු අංකය / යැවීම් අංකය<br />File No. / Ref</th>
                    <th className="border border-slate-800 py-2 px-2 text-left">යවන ලිපිනය<br />Recipient Address</th>
                    <th className="border border-slate-800 py-2 px-2 text-right w-24">බර (g)<br />Weight (g)</th>
                    <th className="border border-slate-800 py-2 px-2 text-right w-24">ගාස්තුව (රු.)<br />Fee (Rs.)</th>
                    <th className="border border-slate-800 py-2 px-2 text-left w-28">ලියාපදිංචි අංකය<br />Reg. Post No.</th>
                    <th className="border border-slate-800 py-2 px-2 text-center w-28">තැපැල් කාර්යාල අත්සන<br />Post Office Ack.</th>
                  </tr>
                </thead>
                <tbody>
                  {registeredOutwardRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="border border-slate-800 py-8 text-center text-slate-500">
                        {t(lang, 'තෝරාගත් දිනයට ලියාපදිංචි තැපැල් ලිපි නොමැත.', 'No Registered Post outward letters for this date.', 'பதிவுத் தபால் இல்லை.')}
                      </td>
                    </tr>
                  ) : (
                    registeredOutwardRows.map((rec, idx) => {
                      const edit = regEdits[rec.id];
                      const wVal = edit ? edit.weight : (rec.fields?.weightGrams || '');
                      const fVal = edit ? edit.fee : (rec.fields?.postageFeeRs || '');
                      const rVal = edit ? edit.regNo : (rec.fields?.regPostNo || '');
                      return (
                        <tr key={rec.id}>
                          <td className="border border-slate-800 py-2 px-2 text-center font-mono-tabular font-bold">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-800 py-2 px-2 font-mono-tabular">
                            <div className="font-bold">{rec.fields?.fileNo || '-'}</div>
                            <div className="text-[10px] text-slate-600">{rec.fields?.inwardNo || ''}</div>
                          </td>
                          <td className="border border-slate-800 py-2 px-2">
                            <div className="font-semibold">{rec.fields?.dispatchAddress || rec.fields?.senderOrRecipient || '-'}</div>
                            <div className="text-[10px] text-slate-600">{rec.titleOrItem}</div>
                          </td>
                          <td className="border border-slate-800 py-1.5 px-2 text-right font-mono-tabular">
                            <span className="print:hidden">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={wVal}
                                onChange={(e) =>
                                  setRegEdits((prev) => ({
                                    ...prev,
                                    [rec.id]: {
                                      weight: e.target.value,
                                      fee: prev[rec.id]?.fee ?? (rec.fields?.postageFeeRs || ''),
                                      regNo: prev[rec.id]?.regNo ?? (rec.fields?.regPostNo || ''),
                                    },
                                  }))
                                }
                                placeholder="g"
                                className="w-16 px-1.5 py-0.5 border border-slate-300 rounded text-right font-mono-tabular"
                              />
                            </span>
                            <span className="hidden print:inline font-bold">{wVal ? `${wVal} g` : '-'}</span>
                          </td>
                          <td className="border border-slate-800 py-1.5 px-2 text-right font-mono-tabular">
                            <span className="print:hidden">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={fVal}
                                onChange={(e) =>
                                  setRegEdits((prev) => ({
                                    ...prev,
                                    [rec.id]: {
                                      weight: prev[rec.id]?.weight ?? (rec.fields?.weightGrams || ''),
                                      fee: e.target.value,
                                      regNo: prev[rec.id]?.regNo ?? (rec.fields?.regPostNo || ''),
                                    },
                                  }))
                                }
                                placeholder="Rs."
                                className="w-20 px-1.5 py-0.5 border border-slate-300 rounded text-right font-mono-tabular"
                              />
                            </span>
                            <span className="hidden print:inline font-bold">{fVal ? Number(fVal).toFixed(2) : '-'}</span>
                          </td>
                          <td className="border border-slate-800 py-1.5 px-2 font-mono-tabular">
                            <span className="print:hidden">
                              <input
                                type="text"
                                value={rVal}
                                onChange={(e) =>
                                  setRegEdits((prev) => ({
                                    ...prev,
                                    [rec.id]: {
                                      weight: prev[rec.id]?.weight ?? (rec.fields?.weightGrams || ''),
                                      fee: prev[rec.id]?.fee ?? (rec.fields?.postageFeeRs || ''),
                                      regNo: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="R-..."
                                className="w-24 px-1.5 py-0.5 border border-slate-300 rounded font-mono-tabular"
                              />
                            </span>
                            <span className="hidden print:inline">{rVal || ''}</span>
                          </td>
                          <td className="border border-slate-800 py-2 px-2"></td>
                        </tr>
                      );
                    })
                  )}
                  {registeredOutwardRows.length > 0 && (
                    <tr className="bg-slate-100 font-extrabold">
                      <td className="border border-slate-800 py-2 px-2 text-center" colSpan={3}>
                        මුළු එකතුව / TOTAL ({registeredOutwardRows.length})
                      </td>
                      <td className="border border-slate-800 py-2 px-2 text-right font-mono-tabular">
                        {registeredOutwardRows.reduce((s, r) => {
                          const v = regEdits[r.id]?.weight ?? r.fields?.weightGrams ?? '0';
                          return s + (Number(v) || 0);
                        }, 0)}{' '}
                        g
                      </td>
                      <td className="border border-slate-800 py-2 px-2 text-right font-mono-tabular">
                        Rs.{' '}
                        {registeredOutwardRows
                          .reduce((s, r) => {
                            const v = regEdits[r.id]?.fee ?? r.fields?.postageFeeRs ?? '0';
                            return s + (Number(v) || 0);
                          }, 0)
                          .toFixed(2)}
                      </td>
                      <td className="border border-slate-800 py-2 px-2" colSpan={2}></td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="grid grid-cols-3 gap-6 pt-10 text-xs text-center">
                <div>
                  <div className="border-t border-slate-700 pt-1.5 font-semibold">
                    භාරදුන් නිලධාරී / Dispatching Post Officer
                    <div className="text-[11px] font-normal text-slate-600 mt-0.5">{currentOfficerName}</div>
                  </div>
                </div>
                <div>
                  <div className="border-t border-slate-700 pt-1.5 font-semibold">
                    පරීක්ෂා කළේ / Checked By (AO)
                  </div>
                </div>
                <div>
                  <div className="border-t border-slate-700 pt-1.5 font-semibold">
                    තැපැල් කාර්යාලයේ භාරගත් නිලධාරී අත්සන සහ මුද්‍රාව
                    <div className="text-[11px] font-normal text-slate-600 mt-0.5">Post Office Receiving Officer Signature & Official Stamp</div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
