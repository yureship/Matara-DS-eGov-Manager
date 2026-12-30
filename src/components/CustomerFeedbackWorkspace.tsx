import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  Moon,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Star,
  Sun,
  Tablet,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  CustomerFeedbackRecord,
  CustomerFeedbackSource,
  PublicBranchOfficerEntry,
  SectionSchema,
  StaffMember,
} from '../types';
import {
  CANONICAL_BRANCHES_10,
  type CanonicalBranchKey,
  getCanonicalBranchByKey,
  getCanonicalBranchLabel,
} from '../utils/canonicalBranches';
import { getFeedbackTasksForBranch } from '../data/branchFeedbackTasks';
import {
  batchImportCustomerFeedback,
  deleteCustomerFeedback,
  listCustomerFeedback,
  listPublicBranchOfficers,
  submitCustomerFeedback,
  syncPublicBranchOfficersFromStaff,
  type SubmitCustomerFeedbackInput,
} from '../services/customerFeedbackService';
import { DEFAULT_DISTRICT_ID, DEFAULT_OFFICE_ID } from '../services/digitalGovernanceService';
import { SriLankaEmblem } from './SriLankaEmblem';

const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

const QUALITY_SCALE = [
  { value: 5, emoji: '🤩', si: 'ඉතා හොඳයි', en: 'Excellent', ta: 'மிக நன்று', activeCls: 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/30 dark:bg-indigo-950/60 dark:border-indigo-400', textCls: 'text-indigo-700 dark:text-indigo-300' },
  { value: 4, emoji: '😊', si: 'හොඳයි', en: 'Good', ta: 'நன்று', activeCls: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/30 dark:bg-emerald-950/60 dark:border-emerald-400', textCls: 'text-emerald-700 dark:text-emerald-300' },
  { value: 3, emoji: '😐', si: 'සාමාන්‍යයි', en: 'Average', ta: 'சராசரி', activeCls: 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/30 dark:bg-amber-950/60 dark:border-amber-400', textCls: 'text-amber-700 dark:text-amber-300' },
  { value: 2, emoji: '🙁', si: 'අඩුයි', en: 'Poor', ta: 'குறைவு', activeCls: 'border-orange-500 bg-orange-50 ring-2 ring-orange-500/30 dark:bg-orange-950/60 dark:border-orange-400', textCls: 'text-orange-700 dark:text-orange-300' },
  { value: 1, emoji: '😠', si: 'ඉතා අඩුයි', en: 'Very Poor', ta: 'மிகக் குறைவு', activeCls: 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/30 dark:bg-rose-950/60 dark:border-rose-400', textCls: 'text-rose-700 dark:text-rose-300' },
];

const BEHAVIOR_SCALE = [
  { value: 5, emoji: '🥰', si: 'ඉතා හොඳයි', en: 'Excellent', ta: 'மிக நன்று', activeCls: 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/30 dark:bg-indigo-950/60 dark:border-indigo-400', textCls: 'text-indigo-700 dark:text-indigo-300' },
  { value: 4, emoji: '😃', si: 'හොඳයි', en: 'Good', ta: 'நன்று', activeCls: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/30 dark:bg-emerald-950/60 dark:border-emerald-400', textCls: 'text-emerald-700 dark:text-emerald-300' },
  { value: 3, emoji: '🙂', si: 'සාමාන්‍යයි', en: 'Average', ta: 'சராசரி', activeCls: 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/30 dark:bg-amber-950/60 dark:border-amber-400', textCls: 'text-amber-700 dark:text-amber-300' },
  { value: 2, emoji: '😕', si: 'අඩුයි', en: 'Poor', ta: 'குறைவு', activeCls: 'border-orange-500 bg-orange-50 ring-2 ring-orange-500/30 dark:bg-orange-950/60 dark:border-orange-400', textCls: 'text-orange-700 dark:text-orange-300' },
  { value: 1, emoji: '😞', si: 'ඉතා අඩුයි', en: 'Very Poor', ta: 'மிகக் குறைவு', activeCls: 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/30 dark:bg-rose-950/60 dark:border-rose-400', textCls: 'text-rose-700 dark:text-rose-300' },
];

const SOURCE_LABELS: Record<CustomerFeedbackSource, { si: string; en: string; ta: string; cls: string }> = {
  public_portal: { si: 'වෙබ් පෝටලය', en: 'Web Portal', ta: 'இணைய தளம்', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200' },
  tablet_kiosk: { si: 'ටැබ්ලට් කියොස්ක්', en: 'Tablet Kiosk', ta: 'டேப்லெட் கியோஸ்க்', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200' },
  excel_import: { si: 'Excel ආනයන', en: 'Excel Import', ta: 'Excel இறக்குமதி', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200' },
};

const OTHER_TASK_VALUE = '__OTHER__';

export interface CustomerFeedbackWorkspaceProps {
  mode: 'public' | 'kiosk' | 'staff';
  lang: AppLanguage;
  onChangeLang?: (lang: AppLanguage) => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  officeId?: string;
  districtId?: string;
  officeName?: string;
  sectionSchemas?: Record<string, SectionSchema>;
  staffMembers?: StaffMember[];
  canDelete?: boolean;
  onExitKiosk?: () => void;
}

export const CustomerFeedbackWorkspace: React.FC<CustomerFeedbackWorkspaceProps> = ({
  mode,
  lang,
  onChangeLang,
  darkMode,
  onToggleDarkMode,
  officeId = DEFAULT_OFFICE_ID,
  districtId = DEFAULT_DISTRICT_ID,
  officeName = 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
  sectionSchemas,
  staffMembers = [],
  canDelete = false,
  onExitKiosk,
}) => {
  const isFormView = mode === 'public' || mode === 'kiosk';
  const [kioskView, setKioskView] = useState<'form' | 'qr'>('form');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [kioskModalOpen, setKioskModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const kioskRootRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Public/Kiosk form state
  const [officers, setOfficers] = useState<PublicBranchOfficerEntry[]>([]);
  const [branchId, setBranchId] = useState<string>('');
  const [visitCountStr, setVisitCountStr] = useState<string>('');
  const [selectedTask, setSelectedTask] = useState<string>('');
  const [customTaskText, setCustomTaskText] = useState<string>('');
  const [selectedOfficerUid, setSelectedOfficerUid] = useState<string>('');
  const [serviceQualityRating, setServiceQualityRating] = useState<number>(0);
  const [staffBehaviorRating, setStaffBehaviorRating] = useState<number>(0);
  const [citizenName, setCitizenName] = useState<string>('');
  const [citizenPhone, setCitizenPhone] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [resetCountdown, setResetCountdown] = useState<number>(0);

  // Staff dashboard state
  const [records, setRecords] = useState<CustomerFeedbackRecord[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [syncingOfficers, setSyncingOfficers] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [staffNotice, setStaffNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [filterMonth, setFilterMonth] = useState<string>('');
  const [filterSource, setFilterSource] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const kioskUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?view=citizen&tab=feedback&kiosk=1';
    return `${window.location.origin}/?view=citizen&tab=feedback&kiosk=1`;
  }, []);

  const publicFeedbackUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?view=citizen&tab=feedback';
    return `${window.location.origin}/?view=citizen&tab=feedback`;
  }, []);

  const loadOfficers = useCallback(async () => {
    const list = await listPublicBranchOfficers(officeId);
    setOfficers(list);
  }, [officeId]);

  const loadStaffRecords = useCallback(async () => {
    if (isFormView) return;
    setLoadingStaff(true);
    try {
      const [rows, offList] = await Promise.all([
        listCustomerFeedback(officeId, 500),
        listPublicBranchOfficers(officeId),
      ]);
      setRecords(rows);
      setOfficers(offList);
    } catch (err) {
      setStaffNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load feedback records.',
      });
    } finally {
      setLoadingStaff(false);
    }
  }, [isFormView, officeId]);

  useEffect(() => {
    if (isFormView) {
      void loadOfficers();
    } else {
      void loadStaffRecords();
    }
  }, [isFormView, loadOfficers, loadStaffRecords]);

  // Auto-reset timer in kiosk mode after successful submission
  useEffect(() => {
    if (!submittedOk || mode !== 'kiosk') return;
    setResetCountdown(6);
    const id = window.setInterval(() => {
      setResetCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setSubmittedOk(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [submittedOk, mode]);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await (kioskRootRef.current || document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if blocked by browser
    }
  };

  const resetForm = () => {
    setBranchId('');
    setVisitCountStr('');
    setSelectedTask('');
    setCustomTaskText('');
    setSelectedOfficerUid('');
    setServiceQualityRating(0);
    setStaffBehaviorRating(0);
    setCitizenName('');
    setCitizenPhone('');
    setComment('');
    setFormError(null);
  };

  const branchTasks = useMemo(() => {
    if (!branchId) return [];
    const branchDef = getCanonicalBranchByKey(branchId);
    if (!branchDef) return [];
    return getFeedbackTasksForBranch(branchDef.key, lang, sectionSchemas);
  }, [branchId, lang, sectionSchemas]);

  const branchOfficers = useMemo(() => {
    if (!branchId) return [];
    return officers.filter((o) => o.branchId === branchId);
  }, [branchId, officers]);

  const handleBranchChange = (nextBranch: string) => {
    setBranchId(nextBranch);
    setSelectedTask('');
    setCustomTaskText('');
    setSelectedOfficerUid('');
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const branchDef = getCanonicalBranchByKey(branchId);
    if (!branchDef) {
      setFormError(tr(lang, 'කරුණාකර ඔබ සේවාව ලබාගත් අංශය තෝරන්න.', 'Please select the branch you visited.', 'தயவுசெய்து பிரிவைத் தேர்ந்தெடுக்கவும்.'));
      return;
    }

    const visitCount = Number(visitCountStr);
    if (!Number.isFinite(visitCount) || visitCount < 1) {
      setFormError(tr(lang, 'කරුණාකර පැමිණි වාර ගණන තෝරන්න.', 'Please select your visit count.', 'வருகை எண்ணிக்கையைத் தேர்ந்தெடுக்கவும்.'));
      return;
    }

    const resolvedTask =
      selectedTask === OTHER_TASK_VALUE ? customTaskText.trim() : selectedTask.trim();
    if (!resolvedTask) {
      setFormError(tr(lang, 'කරුණාකර පැමිණි කාර්යය තෝරන්න හෝ සඳහන් කරන්න.', 'Please select or enter the service task.', 'வந்த சேவையைத் தேர்ந்தெடுக்கவும்.'));
      return;
    }

    if (serviceQualityRating < 1 || serviceQualityRating > 5) {
      setFormError(tr(lang, 'කරුණාකර සේවා ගුණාත්මකභාවය ඇගයීමක් (1–5) තෝරන්න.', 'Please rate the service quality (1–5).', 'சேவைத் தரத்தை மதிப்பிடவும் (1–5).'));
      return;
    }

    if (staffBehaviorRating < 1 || staffBehaviorRating > 5) {
      setFormError(tr(lang, 'කරුණාකර කාර්ය මණ්ඩලයේ හැසිරීම ඇගයීමක් (1–5) තෝරන්න.', 'Please rate staff behavior (1–5).', 'பணியாளர் நடத்தையை மதிப்பிடவும் (1–5).'));
      return;
    }

    if (!citizenName.trim()) {
      setFormError(tr(lang, 'කරුණාකර ඔබගේ නම ඇතුළත් කරන්න.', 'Please enter your name.', 'தங்கள் பெயரை உள்ளிடவும்.'));
      return;
    }

    const cleanPhone = citizenPhone.replace(/[^\d+]/g, '');
    if (cleanPhone.length < 9 || cleanPhone.length > 15) {
      setFormError(tr(lang, 'කරුණාකර වලංගු දුරකථන අංකයක් ඇතුළත් කරන්න.', 'Please enter a valid phone number.', 'சரியான தொலைபேசி எண்ணை உள்ளிடவும்.'));
      return;
    }

    const pickedOfficer = branchOfficers.find((o) => o.uid === selectedOfficerUid);

    setSubmitting(true);
    try {
      await submitCustomerFeedback({
        officeId,
        districtId,
        branchId: branchDef.key,
        branchLabel: getCanonicalBranchLabel(branchDef, 'si'),
        officerUid: pickedOfficer?.uid,
        officerName: pickedOfficer?.name,
        officerDesignation: pickedOfficer?.designation,
        visitCount,
        taskTitle: resolvedTask,
        serviceQualityRating,
        staffBehaviorRating,
        citizenName: citizenName.trim(),
        citizenPhone: citizenPhone.trim(),
        comment: comment.trim() || undefined,
        source: mode === 'kiosk' ? 'tablet_kiosk' : 'public_portal',
      });
      resetForm();
      setSubmittedOk(true);
    } catch {
      setFormError(
        tr(
          lang,
          'ප්‍රතිවාරය යැවීමට නොහැකි විය. අන්තර්ජාල සම්බන්ධතාවය පරීක්ෂා කර නැවත උත්සාහ කරන්න.',
          'Could not submit feedback. Please check your connection and try again.',
          'கருத்தை அனுப்ப முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSyncPublicOfficers = async () => {
    if (!staffMembers.length) {
      setStaffNotice({
        type: 'err',
        text: tr(lang, 'සමමුහුර්ත කිරීමට ක්‍රියාකාරී නිලධාරීන් හමු නොවීය.', 'No active staff members loaded to sync.', 'பணியாளர்கள் இல்லை.'),
      });
      return;
    }
    setSyncingOfficers(true);
    setStaffNotice(null);
    try {
      const res = await syncPublicBranchOfficersFromStaff(officeId, districtId, staffMembers);
      await loadOfficers();
      setStaffNotice({
        type: 'ok',
        text: tr(
          lang,
          `ප්‍රසිද්ධ නිලධාරී ලැයිස්තුව යාවත්කාලීන කරන ලදී (${res.synced} දෙනෙකු සමමුහුර්ත විය, ${res.removed} ඉවත් කරන ලදී).`,
          `Public branch officer directory synced (${res.synced} active officers, ${res.removed} removed).`,
          `பொது அதிகாரிகள் பட்டியல் புதுப்பிக்கப்பட்டது (${res.synced} பேர்).`
        ),
      });
    } catch (err) {
      setStaffNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to sync officer directory.',
      });
    } finally {
      setSyncingOfficers(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredRecords.map((r, i) => ({
      '#': i + 1,
      Date: r.createdDate,
      BranchCode: r.branchId,
      Branch: r.branchLabel,
      Task: r.taskTitle,
      Officer: r.officerName || '',
      Designation: r.officerDesignation || '',
      VisitCount: r.visitCount,
      ServiceQualityRating: r.serviceQualityRating,
      StaffBehaviorRating: r.staffBehaviorRating,
      CitizenName: r.citizenName,
      CitizenPhone: r.citizenPhone,
      Comment: r.comment || '',
      Source: r.source,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'CustomerFeedback');
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Customer_Feedback_${officeId}_${stamp}.xlsx`);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingExcel(true);
    setStaffNotice(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      const mapped: SubmitCustomerFeedbackInput[] = [];
      for (const r of rawRows) {
        const pick = (...keys: string[]) => {
          for (const k of keys) {
            const matchKey = Object.keys(r).find(
              (rk) => rk.trim().toLowerCase() === k.toLowerCase()
            );
            if (matchKey !== undefined && String(r[matchKey]).trim() !== '') {
              return String(r[matchKey]).trim();
            }
          }
          return '';
        };

        const rawBranch = pick('BranchCode', 'Branch', 'Section', 'අංශය', 'ශාඛාව');
        const matchedBranch =
          getCanonicalBranchByKey(rawBranch) ||
          CANONICAL_BRANCHES_10.find(
            (b) =>
              b.labelSi.includes(rawBranch) ||
              b.labelEn.toLowerCase().includes(rawBranch.toLowerCase()) ||
              b.shortSi === rawBranch ||
              b.shortEn.toLowerCase() === rawBranch.toLowerCase()
          ) ||
          CANONICAL_BRANCHES_10[0];

        const taskTitle = pick('Task', 'Service', 'Purpose', 'පැමිණි කාර්යය', 'කාර්යය');
        const name = pick('CitizenName', 'Name', 'සේවාලාභියාගේ නම', 'නම');
        const phone = pick('CitizenPhone', 'Phone', 'Telephone', 'දුරකථන අංකය', 'දුරකථන');
        if (!taskTitle || !name) continue;

        const sq = Number(pick('ServiceQualityRating', 'QualityRating', 'ServiceQuality', 'සේවා ගුණාත්මකභාවය')) || 5;
        const sb = Number(pick('StaffBehaviorRating', 'BehaviorRating', 'StaffBehavior', 'හැසිරීම')) || 5;
        const vc = Number(pick('VisitCount', 'Visits', 'වාර ගණන')) || 1;
        const dtRaw = pick('Date', 'CreatedDate', 'දිනය');
        const createdDate = /^\d{4}-\d{2}-\d{2}$/.test(dtRaw) ? dtRaw : undefined;

        mapped.push({
          officeId,
          districtId,
          branchId: matchedBranch.key,
          branchLabel: matchedBranch.labelSi,
          officerName: pick('Officer', 'OfficerName', 'නිලධාරියා') || undefined,
          officerDesignation: pick('Designation', 'තනතුර') || undefined,
          visitCount: Math.max(1, Math.min(100, Math.round(vc))),
          taskTitle,
          serviceQualityRating: Math.max(1, Math.min(5, Math.round(sq))),
          staffBehaviorRating: Math.max(1, Math.min(5, Math.round(sb))),
          citizenName: name,
          citizenPhone: phone || '0000000000',
          comment: pick('Comment', 'Comments', 'Suggestions', 'අදහස්') || undefined,
          source: 'excel_import',
          createdDate,
        });
      }

      if (!mapped.length) {
        setStaffNotice({
          type: 'err',
          text: tr(
            lang,
            'ගොනුවේ වලංගු ප්‍රතිවාර පේළි හමු නොවීය (Branch, Task, CitizenName අවශ්‍යයි).',
            'No valid rows found. Include columns: Branch, Task, ServiceQualityRating, StaffBehaviorRating, CitizenName, CitizenPhone.',
            'சரியான தரவு வரிசைகள் இல்லை.'
          ),
        });
        return;
      }

      const count = await batchImportCustomerFeedback(mapped, officeId, districtId);
      setStaffNotice({
        type: 'ok',
        text: tr(
          lang,
          `Excel ප්‍රතිවාර ${count}ක් සාර්ථකව ආනයනය කරන ලදී.`,
          `Successfully imported ${count} feedback records from Excel.`,
          `${count} கருத்துகள் வெற்றிகரமாக இறக்குமதி செய்யப்பட்டன.`
        ),
      });
      await loadStaffRecords();
    } catch (err) {
      setStaffNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Excel import failed.',
      });
    } finally {
      setImportingExcel(false);
    }
  };

  // Filtered staff records & analytics
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (filterBranch !== 'all' && r.branchId !== filterBranch) return false;
      if (filterMonth && r.month !== filterMonth) return false;
      if (filterSource !== 'all' && r.source !== filterSource) return false;
      if (!q) return true;
      return (
        r.taskTitle.toLowerCase().includes(q) ||
        r.citizenName.toLowerCase().includes(q) ||
        r.citizenPhone.toLowerCase().includes(q) ||
        (r.officerName || '').toLowerCase().includes(q) ||
        (r.comment || '').toLowerCase().includes(q) ||
        r.branchLabel.toLowerCase().includes(q)
      );
    });
  }, [records, filterBranch, filterMonth, filterSource, searchQuery]);

  const stats = useMemo(() => {
    const total = filteredRecords.length;
    if (!total) {
      return { total: 0, avgQuality: 0, avgBehavior: 0, avgVisits: 0, kiosk: 0, web: 0, excel: 0 };
    }
    const sumQ = filteredRecords.reduce((acc, r) => acc + r.serviceQualityRating, 0);
    const sumB = filteredRecords.reduce((acc, r) => acc + r.staffBehaviorRating, 0);
    const sumV = filteredRecords.reduce((acc, r) => acc + r.visitCount, 0);
    return {
      total,
      avgQuality: sumQ / total,
      avgBehavior: sumB / total,
      avgVisits: sumV / total,
      kiosk: filteredRecords.filter((r) => r.source === 'tablet_kiosk').length,
      web: filteredRecords.filter((r) => r.source === 'public_portal').length,
      excel: filteredRecords.filter((r) => r.source === 'excel_import').length,
    };
  }, [filteredRecords]);

  const branchBreakdown = useMemo(() => {
    return CANONICAL_BRANCHES_10.map((b) => {
      const items = filteredRecords.filter((r) => r.branchId === b.key);
      const count = items.length;
      const avgQ = count ? items.reduce((s, x) => s + x.serviceQualityRating, 0) / count : 0;
      const avgB = count ? items.reduce((s, x) => s + x.staffBehaviorRating, 0) / count : 0;
      return { branch: b, count, avgQ, avgB };
    });
  }, [filteredRecords]);

  const officerSummary = useMemo(() => {
    const map = new Map<
      string,
      { name: string; designation: string; branchLabel: string; count: number; sumQ: number; sumB: number }
    >();
    for (const r of filteredRecords) {
      if (!r.officerName) continue;
      const key = `${r.officerUid || r.officerName}_${r.branchId}`;
      const existing = map.get(key) || {
        name: r.officerName,
        designation: r.officerDesignation || '',
        branchLabel: r.branchLabel,
        count: 0,
        sumQ: 0,
        sumB: 0,
      };
      existing.count += 1;
      existing.sumQ += r.serviceQualityRating;
      existing.sumB += r.staffBehaviorRating;
      map.set(key, existing);
    }
    return Array.from(map.values())
      .map((x) => ({
        ...x,
        avgQ: x.sumQ / x.count,
        avgB: x.sumB / x.count,
      }))
      .sort((a, b) => b.count - a.count || b.avgQ - a.avgQ);
  }, [filteredRecords]);

  const renderFeedbackFormBody = (compactKiosk: boolean) => {
    if (submittedOk) {
      return (
        <div className="glass-surface rounded-3xl p-8 sm:p-10 text-center space-y-5 max-w-xl mx-auto shadow-xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {tr(lang, 'ඔබගේ ප්‍රතිවාරයට බෙහෙවින් ස්තුතියි!', 'Thank You for Your Feedback!', 'தங்கள் கருத்திற்கு மிக்க நன்றி!')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {tr(
                lang,
                'ඔබගේ අවංක අදහස් අපගේ රාජ්‍ය සේවාව තවදුරටත් වැඩිදියුණු කිරීමට මහත් ශක්තියකි.',
                'Your honest evaluation helps us continuously improve public service quality at our Secretariat.',
                'தங்கள் நேர்மையான கருத்து எமது சேவைத் தரத்தை மேலும் மேம்படுத்த உதவும்.'
              )}
            </p>
            {compactKiosk && resetCountdown > 0 && (
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                {tr(
                  lang,
                  `තත්පර ${resetCountdown}කින් නව පෝරමය ස්වයංක්‍රීයව විවෘත වේ...`,
                  `New form resets automatically in ${resetCountdown}s...`,
                  `${resetCountdown} வினாடிகளில் புதிய படிவம் திறக்கும்...`
                )}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSubmittedOk(false)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 text-sm font-bold shadow-md cursor-pointer"
          >
            {tr(lang, 'තවත් ප්‍රතිවාරයක් යොමු කරන්න', 'Submit Another Feedback', 'மற்றொரு கருத்தை அனுப்பு')}
          </button>
        </div>
      );
    }

    if (kioskView === 'qr' && compactKiosk) {
      return (
        <div className="glass-surface rounded-3xl p-8 text-center space-y-5 max-w-md mx-auto shadow-xl">
          <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
            {tr(lang, 'QR කේතය ස්කෑන් කර ඇගයීමක් ලබා දෙන්න', 'Scan QR Code to Submit Feedback', 'கருத்து தெரிவிக்க QR ஐ ஸ்கேன் செய்க')}
          </h3>
          <div className="inline-flex rounded-3xl bg-white p-5 shadow-lg border border-slate-200">
            <QRCodeSVG value={publicFeedbackUrl} size={220} level="M" includeMargin />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 break-all">{publicFeedbackUrl}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyUrl(publicFeedbackUrl)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedUrl ? tr(lang, 'පිටපත් විය!', 'Copied!', 'நகலெடுக்கப்பட்டது!') : tr(lang, 'ලින්ක් පිටපත් කරන්න', 'Copy Link', 'இணைப்பை நகலெடு')}
            </button>
            <button
              type="button"
              onClick={() => setKioskView('form')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              {tr(lang, 'පෝරමයට යන්න', 'Back to Form', 'படிவத்திற்குச் செல்')}
            </button>
          </div>
        </div>
      );
    }

    return (
      <form
        onSubmit={handleSubmitFeedback}
        className="space-y-6 rounded-3xl border border-white/70 bg-white/85 dark:bg-slate-900/80 dark:border-slate-800 p-5 sm:p-8 shadow-xl backdrop-blur-md"
      >
        {formError && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            {formError}
          </div>
        )}

        {/* Section 01 */}
        <section className="space-y-4">
          <div className="border-b border-slate-200/80 dark:border-slate-800 pb-2">
            <h3 className="text-sm sm:text-base font-extrabold text-indigo-700 dark:text-indigo-300">
              {tr(lang, '01. සේවාව ලබාගත් අංශය සහ කාර්යය', '01. Branch & Service Task', '01. சேவை பெற்ற பிரிவு மற்றும் பணி')}
            </h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                {tr(lang, 'ඔබ සේවාව ලබාගත් අංශය (ශාඛාව) *', 'Branch You Visited *', 'சேவை பெற்ற பிரிவு *')}
              </span>
              <select
                required
                value={branchId}
                onChange={(e) => handleBranchChange(e.target.value)}
                className={`w-full rounded-xl border-2 border-sky-300/80 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-sky-800 dark:bg-slate-950 dark:text-white ${
                  compactKiosk ? 'py-3.5 text-base' : 'py-2.5'
                }`}
              >
                <option value="">
                  {tr(lang, '-- අංශය තෝරන්න --', '-- Select Branch --', '-- பிரிவைத் தேர்ந்தெடு --')}
                </option>
                {CANONICAL_BRANCHES_10.map((b) => (
                  <option key={b.key} value={b.key}>
                    {getCanonicalBranchLabel(b, lang)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                {tr(lang, 'මෙම කාර්යය සඳහා පැමිණි වාර ගණන *', 'Number of Visits for This Task *', 'இந்தப் பணிக்கான வருகை எண்ணிக்கை *')}
              </span>
              <select
                required
                value={visitCountStr}
                onChange={(e) => setVisitCountStr(e.target.value)}
                className={`w-full rounded-xl border-2 border-teal-300/80 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-teal-800 dark:bg-slate-950 dark:text-white ${
                  compactKiosk ? 'py-3.5 text-base' : 'py-2.5'
                }`}
              >
                <option value="">
                  {tr(lang, '-- වාර ගණන තෝරන්න --', '-- Select Visit Count --', '-- வருகை எண்ணிக்கை --')}
                </option>
                <option value="1">{tr(lang, '1 වන වාරය (පළමු පැමිණීම)', '1st Visit', '1வது வருகை')}</option>
                <option value="2">{tr(lang, '2 වන වාරය', '2nd Visit', '2வது வருகை')}</option>
                <option value="3">{tr(lang, '3 වන වාරය', '3rd Visit', '3வது வருகை')}</option>
                <option value="4">{tr(lang, '4 වන වාරය', '4th Visit', '4வது வருகை')}</option>
                <option value="5">{tr(lang, '5 වන වාරය හෝ ඊට වැඩි', '5+ Visits', '5+ வருகைகள்')}</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
              {tr(lang, 'පැමිණි කාර්යය *', 'Service / Task Purpose *', 'வந்த பணி / சேவை *')}
            </span>
            <select
              required
              disabled={!branchId}
              value={selectedTask}
              onChange={(e) => setSelectedTask(e.target.value)}
              className={`w-full rounded-xl border-2 border-violet-300/80 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-violet-500 focus:outline-none disabled:opacity-60 dark:border-violet-800 dark:bg-slate-950 dark:text-white ${
                compactKiosk ? 'py-3.5 text-base' : 'py-2.5'
              }`}
            >
              <option value="">
                {branchId
                  ? tr(lang, '-- කාර්යය තෝරන්න --', '-- Select Task --', '-- சேவையைத் தேர்ந்தெடு --')
                  : tr(lang, '-- පළමුව අංශය තෝරන්න --', '-- Select Branch First --', '-- முதலில் பிரிவைத் தேர்ந்தெடு --')}
              </option>
              {branchTasks.map((tItem) => (
                <option key={tItem.id} value={tItem.label}>
                  {tItem.label}
                </option>
              ))}
              {branchId && (
                <option value={OTHER_TASK_VALUE}>
                  {tr(lang, 'වෙනත් කාර්යයක් (සඳහන් කරන්න)', 'Other Service / Task (Specify)', 'வேறு சேவை (குறிப்பிடவும்)')}
                </option>
              )}
            </select>
          </label>

          {selectedTask === OTHER_TASK_VALUE && (
            <input
              type="text"
              required
              value={customTaskText}
              onChange={(e) => setCustomTaskText(e.target.value)}
              placeholder={tr(lang, 'ලබාගත් සේවාව කෙටියෙන් සටහන් කරන්න...', 'Briefly describe the service...', 'சேவையைச் சுருக்கமாக உள்ளிடவும்...')}
              className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white ${
                compactKiosk ? 'py-3.5 text-base' : 'py-2.5'
              }`}
            />
          )}

          {branchId && branchOfficers.length > 0 && (
            <label className="block space-y-1.5">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                {tr(lang, 'සේවාව ලබා දුන් නිලධාරියා (විකල්පයි)', 'Officer Who Assisted You (Optional)', 'உதவிய அதிகாரி (விருப்பமானது)')}
              </span>
              <select
                value={selectedOfficerUid}
                onChange={(e) => setSelectedOfficerUid(e.target.value)}
                className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white ${
                  compactKiosk ? 'py-3.5 text-base' : 'py-2.5'
                }`}
              >
                <option value="">
                  {tr(lang, '-- නිශ්චිත නැත / පොදු අංශය --', '-- Not Sure / General Branch --', '-- நிச்சயமில்லை / பொதுப் பிரிவு --')}
                </option>
                {branchOfficers.map((off) => (
                  <option key={off.uid} value={off.uid}>
                    {off.name} ({off.designation})
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>

        {/* Section 02 */}
        <section className="space-y-4">
          <div className="border-b border-slate-200/80 dark:border-slate-800 pb-2">
            <h3 className="text-sm sm:text-base font-extrabold text-purple-700 dark:text-purple-300">
              {tr(lang, '02. සේවා ගුණාත්මකභාවය සහ කාර්ය මණ්ඩල ඇගයීම', '02. Service Quality & Staff Evaluation', '02. சேவைத் தரம் மற்றும் பணியாளர் மதிப்பீடு')}
            </h3>
          </div>

          <div className="space-y-2">
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
              {tr(lang, 'සේවා ගුණාත්මකභාවය කෙසේද? *', 'How was the service quality? *', 'சேவையின் தரம் எவ்வாறு இருந்தது? *')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {QUALITY_SCALE.map((opt) => {
                const selected = serviceQualityRating === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setServiceQualityRating(opt.value)}
                    className={`rounded-2xl border p-3 sm:p-3.5 text-left transition-all cursor-pointer ${
                      selected
                        ? opt.activeCls
                        : 'border-slate-200/90 bg-white/90 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={compactKiosk ? 'text-3xl leading-none' : 'text-2xl leading-none'} role="img" aria-label={opt.en}>
                        {opt.emoji}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {opt.value} / 5
                      </span>
                    </div>
                    <p className={`mt-2 text-xs sm:text-sm font-extrabold ${opt.textCls}`}>
                      {tr(lang, opt.si, opt.en, opt.ta)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
              {tr(lang, 'කාර්ය මණ්ඩලයේ හැසිරීම සහ සහයෝගය කෙසේද? *', 'How was staff behavior & support? *', 'பணியாளர்களின் நடத்தை மற்றும் ஒத்துழைப்பு? *')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {BEHAVIOR_SCALE.map((opt) => {
                const selected = staffBehaviorRating === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStaffBehaviorRating(opt.value)}
                    className={`rounded-2xl border p-3 sm:p-3.5 text-left transition-all cursor-pointer ${
                      selected
                        ? opt.activeCls
                        : 'border-slate-200/90 bg-white/90 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={compactKiosk ? 'text-3xl leading-none' : 'text-2xl leading-none'} role="img" aria-label={opt.en}>
                        {opt.emoji}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {opt.value} / 5
                      </span>
                    </div>
                    <p className={`mt-2 text-xs sm:text-sm font-extrabold ${opt.textCls}`}>
                      {tr(lang, opt.si, opt.en, opt.ta)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 03 */}
        <section className="space-y-4">
          <div className="border-b border-slate-200/80 dark:border-slate-800 pb-2">
            <h3 className="text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300">
              {tr(lang, '03. සේවාලාභියාගේ තොරතුරු සහ යෝජනා', '03. Your Details & Suggestions', '03. தங்கள் விவரங்கள் மற்றும் ஆலோசனைகள்')}
            </h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                {tr(lang, 'සේවාලාභියාගේ නම *', 'Your Name *', 'தங்கள் பெயர் *')}
              </span>
              <input
                type="text"
                required
                maxLength={150}
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                placeholder={tr(lang, 'ඔබගේ නම ඇතුළත් කරන්න', 'Enter your name', 'தங்கள் பெயர்')}
                className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white ${
                  compactKiosk ? 'py-3.5 text-base' : 'py-2.5'
                }`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                {tr(lang, 'දුරකථන අංකය *', 'Phone Number *', 'தொலைபேசி எண் *')}
              </span>
              <input
                type="tel"
                required
                maxLength={40}
                value={citizenPhone}
                onChange={(e) => setCitizenPhone(e.target.value)}
                placeholder="07X XXX XXXX"
                className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white ${
                  compactKiosk ? 'py-3.5 text-base' : 'py-2.5'
                }`}
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
              {tr(lang, 'ඔබගේ අදහස් හා යෝජනා (ඇත්නම්)', 'Comments & Suggestions (Optional)', 'தங்கள் கருத்து மற்றும் ஆலோசனைகள் (விருப்பமானது)')}
            </span>
            <textarea
              rows={compactKiosk ? 3 : 3}
              maxLength={600}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={tr(
                lang,
                'සේවාව තවදුරටත් වැඩිදියුණු කිරීම සඳහා ඔබගේ අදහස් ලියන්න...',
                'Share how we can improve our service...',
                'எமது சேவையை மேம்படுத்த தங்கள் கருத்துகளை எழுதவும்...'
              )}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            * {tr(lang, 'ලකුණු කර ඇති ක්ෂේත්‍ර අනිවාර්ය වේ.', 'Fields marked with * are required.', 'குறியிடப்பட்ட புலங்கள் கட்டாயமானவை.')}
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 px-7 py-3 text-sm font-extrabold text-white shadow-lg transition-all disabled:opacity-60 cursor-pointer"
          >
            <Send className="h-4 w-4 shrink-0" />
            <span>
              {submitting
                ? tr(lang, 'යොමු කරමින්...', 'Submitting...', 'அனுப்புகிறது...')
                : tr(lang, 'ප්‍රතිවාරය යොමු කරන්න', 'Submit Feedback', 'கருத்தைச் சமர்ப்பி')}
            </span>
          </button>
        </div>
      </form>
    );
  };

  // --- TABLET KIOSK FULLSCREEN VIEW ---
  if (mode === 'kiosk') {
    return (
      <div
        ref={kioskRootRef}
        className="min-h-screen app-aura-bg text-slate-900 dark:text-slate-100 flex flex-col"
      >
        <header className="sticky top-0 z-40 border-b border-indigo-200/60 bg-white/90 backdrop-blur-lg dark:border-slate-800 dark:bg-slate-950/90 px-4 py-3">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SriLankaEmblem className="h-10 w-10 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-sm sm:text-base font-extrabold leading-tight">
                  {officeName}
                </p>
                <p className="truncate text-xs font-semibold text-indigo-700 dark:text-indigo-300 leading-tight mt-0.5">
                  {tr(lang, 'පාරිභෝගික තෘප්තිමත්භාවය ඇගයීම', 'Customer Satisfaction Feedback', 'வாடிக்கையாளர் திருப்தி மதிப்பீடு')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setKioskView('form')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    kioskView === 'form'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>{tr(lang, 'ප්‍රතිවාර පෝරමය', 'Feedback Form', 'படிவம்')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setKioskView('qr')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    kioskView === 'qr'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>{tr(lang, 'QR කේතය', 'QR Code', 'QR குறியீடு')}</span>
                </button>
              </div>

              {onChangeLang && (
                <div className="inline-flex rounded-full border border-indigo-200 bg-white p-0.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-900">
                  {(['si', 'en', 'ta'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onChangeLang(code)}
                      className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                        lang === code ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {code === 'si' ? 'සිං' : code === 'en' ? 'EN' : 'த'}
                    </button>
                  ))}
                </div>
              )}

              {onToggleDarkMode && (
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label="Toggle theme"
                  className="rounded-full border border-slate-200 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label="Toggle fullscreen"
                className="rounded-full border border-slate-200 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>

              {onExitKiosk && (
                <button
                  type="button"
                  onClick={onExitKiosk}
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                >
                  {tr(lang, 'ඉවත් වන්න', 'Exit', 'வெளியேறு')}
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8 space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-indigo-700 dark:text-indigo-300 leading-snug">
              {tr(lang, 'පාරිභෝගික තෘප්තිමත්භාවය ඇගයීමේ පෝරමය', 'Customer Satisfaction Feedback Form', 'வாடிக்கையாளர் திருப்தி மதிப்பீட்டுப் படிவம்')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              {tr(
                lang,
                'ඔබ අද දින ලබාගත් සේවාව පිළිබඳ අවංක අදහස් පහතින් සටහන් කරන්න. කිසිදු පිවිසුමකින් තොරව ඍජුවම ප්‍රතිවාර යොමු කළ හැක.',
                'Share your honest feedback about the service you received today. No login is required.',
                'இன்று நீங்கள் பெற்ற சேவை பற்றிய நேர்மையான கருத்தைப் பதிவிடவும். உள்நுழைவு தேவையில்லை.'
              )}
            </p>
          </div>
          {renderFeedbackFormBody(true)}
        </main>
      </div>
    );
  }

  // --- EMBEDDED PUBLIC PORTAL TAB VIEW ---
  if (mode === 'public') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-indigo-700 dark:text-indigo-300 leading-snug">
              {tr(lang, 'පාරිභෝගික තෘප්තිමත්භාවය ඇගයීමේ පෝරමය', 'Customer Satisfaction Feedback Form', 'வாடிக்கையாளர் திருப்தி மதிப்பீட்டுப் படிவம்')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              {tr(
                lang,
                'ඔබ අද දින ලබාගත් සේවාව පිළිබඳ අවංක අදහස් පහතින් සටහන් කරන්න. කිසිදු පිවිසුමකින් තොරව ඍජුවම ප්‍රතිවාර යොමු කළ හැක.',
                'Share your honest feedback about the service you received today. No login is required.',
                'இன்று நீங்கள் பெற்ற சேவை பற்றிய நேர்மையான கருத்தைப் பதிவிடவும்.'
              )}
            </p>
          </div>
          <a
            href={kioskUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
          >
            <Tablet className="h-4 w-4" />
            <span>{tr(lang, 'ටැබ්ලට් කියොස්ක් මාදිලිය', 'Tablet Kiosk Mode', 'டேப்லெட் கியோஸ்க்')}</span>
          </a>
        </div>
        {renderFeedbackFormBody(false)}
      </div>
    );
  }

  // --- STAFF ANALYTICS & REGISTER DASHBOARD ---
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Star className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            {tr(lang, 'පාරිභෝගික තෘප්තිමත්භාවය සහ ප්‍රතිවාර', 'Customer Feedback & Satisfaction Analytics', 'வாடிக்கையாளர் கருத்து மற்றும் பகுப்பாய்வு')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr(
              lang,
              'අංශ 10 සඳහා ලැබුණු මහජන ඇගයීම්, ටැබ්ලට් කියොස්ක් QR ප්‍රතිවාර සහ නිලධාරී ප්‍රගති විශ්ලේෂණය.',
              'Track citizen satisfaction across all 10 branches, launch tablet kiosk mode, sync public officers, and import/export Excel reports.',
              '10 பிரிவுகளிலும் மக்கள் கருத்துகளையும் டேப்லெட் கியோஸ்க் அறிக்கைகளையும் நிர்வகிக்கவும்.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setKioskModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow cursor-pointer"
          >
            <Tablet className="h-4 w-4" />
            <span>{tr(lang, 'ටැබ්ලට් කියොස්ක්', 'Tablet Kiosk', 'கியோஸ்க்')}</span>
          </button>

          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-indigo-700 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            <span>QR</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSyncPublicOfficers()}
            disabled={syncingOfficers}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs sm:text-sm font-bold text-emerald-800 disabled:opacity-60 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 cursor-pointer"
          >
            <Users className={`h-4 w-4 ${syncingOfficers ? 'animate-pulse' : ''}`} />
            <span>{tr(lang, 'නිලධාරී ලැයිස්තුව Sync', 'Sync Officers', 'அதிகாரிகள் Sync')}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => void handleImportExcel(e)}
          />
          <button
            type="button"
            disabled={importingExcel}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{importingExcel ? '...' : tr(lang, 'Excel ආනයන', 'Import', 'இறக்குமதி')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!filteredRecords.length}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void loadStaffRecords()}
            disabled={loadingStaff}
            aria-label="Refresh"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loadingStaff ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {staffNotice && (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold ${
            staffNotice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100'
          }`}
        >
          <span>{staffNotice.text}</span>
          <button type="button" onClick={() => setStaffNotice(null)} aria-label="Dismiss" className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {tr(lang, 'මුළු ප්‍රතිවාර', 'Total Responses', 'மொத்த கருத்துகள்')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{stats.total}</p>
        </div>
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {tr(lang, 'සේවා ගුණාත්මකභාවය', 'Avg Service Quality', 'சேவைத் தரம்')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-700 dark:text-indigo-300">
            {stats.total ? `${stats.avgQuality.toFixed(2)} / 5` : '—'}
          </p>
        </div>
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {tr(lang, 'කාර්ය මණ්ඩල හැසිරීම', 'Avg Staff Behavior', 'பணியாளர் நடத்தை')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
            {stats.total ? `${stats.avgBehavior.toFixed(2)} / 5` : '—'}
          </p>
        </div>
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {tr(lang, 'සාමාන්‍ය පැමිණි වාර', 'Avg Visits', 'சராசரி வருகை')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700 dark:text-amber-300">
            {stats.total ? stats.avgVisits.toFixed(1) : '—'}
          </p>
        </div>
        <div className="glass-card-subtle rounded-2xl p-4 col-span-2 md:col-span-1">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {tr(lang, 'මූලාශ්‍ර', 'Sources', 'மூலம்')}
          </p>
          <p className="mt-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 space-x-2">
            <span>Kiosk: {stats.kiosk}</span>
            <span>Web: {stats.web}</span>
            <span>XLS: {stats.excel}</span>
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-surface rounded-3xl p-4 flex flex-wrap items-center gap-3 no-print">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(lang, 'කාර්යය / නිලධාරියා / නම / දුරකථන සොයන්න...', 'Search task, officer, citizen, phone...', 'தேடுக...')}
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <select
          value={filterBranch}
          onChange={(e) => setFilterBranch(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="all">{tr(lang, 'සියලුම අංශ (10)', 'All 10 Branches', 'அனைத்துப் பிரிவுகள் (10)')}</option>
          {CANONICAL_BRANCHES_10.map((b) => (
            <option key={b.key} value={b.key}>
              {getCanonicalBranchLabel(b, lang)}
            </option>
          ))}
        </select>

        <input
          type="month"
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />

        <select
          value={filterSource}
          onChange={(e) => setFilterSource(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="all">{tr(lang, 'සියලු මූලාශ්‍ර', 'All Sources', 'அனைத்து மூலங்கள்')}</option>
          <option value="tablet_kiosk">Tablet Kiosk</option>
          <option value="public_portal">Web Portal</option>
          <option value="excel_import">Excel Import</option>
        </select>
      </div>

      {/* Analytics Grid: Branch breakdown & Officer summary */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 glass-surface rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {tr(lang, 'අංශ 10 අනුව සේවා තෘප්තිමත්භාවය', 'Satisfaction by Branch (10 Canonical Branches)', 'பிரிவு வாரியான திருப்தி')}
          </h2>
          <div className="space-y-2.5">
            {branchBreakdown.map((item) => {
              const pct = item.count ? Math.round((item.avgQ / 5) * 100) : 0;
              return (
                <div key={item.branch.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {getCanonicalBranchLabel(item.branch, lang)}
                    </span>
                    <span className="font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {item.count > 0
                        ? `${item.count} · Q: ${item.avgQ.toFixed(1)} · B: ${item.avgB.toFixed(1)}`
                        : '0'}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 glass-surface rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {tr(lang, 'නිලධාරී ඇගයීම් සාරාංශය', 'Officer Evaluation Summary', 'அதிகாரி மதிப்பீட்டுச் சுருக்கம்')}
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {officers.length} {tr(lang, 'ප්‍රසිද්ධ නිලධාරීන්', 'synced', 'இணைக்கப்பட்டது')}
            </span>
          </div>
          {officerSummary.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {tr(
                lang,
                'නිලධාරීන් තෝරා එවූ ප්‍රතිවාර තවමත් නොමැත. "නිලධාරී ලැයිස්තුව Sync" බොත්තම ඔබන්න.',
                'No officer-tagged feedbacks yet. Click "Sync Officers" so citizens can pick their officer.',
                'அதிகாரி சார்ந்த கருத்துகள் இன்னும் இல்லை.'
              )}
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {officerSummary.map((off, idx) => (
                <div key={`${off.name}-${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{off.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{off.branchLabel}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-extrabold text-indigo-700 dark:text-indigo-300">
                      ★ {off.avgQ.toFixed(1)} / {off.avgB.toFixed(1)}
                    </p>
                    <p className="text-[10px] text-slate-500">{off.count} resp.</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Feedback Table */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="py-2.5 pr-3">{tr(lang, 'දිනය', 'Date', 'தேதி')}</th>
              <th className="py-2.5 pr-3">{tr(lang, 'අංශය / කාර්යය', 'Branch / Task', 'பிரிவு / பணி')}</th>
              <th className="py-2.5 pr-3">{tr(lang, 'නිලධාරියා', 'Officer', 'அதிகாரி')}</th>
              <th className="py-2.5 pr-3">{tr(lang, 'වාර', 'Visits', 'வருகை')}</th>
              <th className="py-2.5 pr-3">{tr(lang, 'ඇගයීම (Q / B)', 'Ratings (Q / B)', 'மதிப்பீடு')}</th>
              <th className="py-2.5 pr-3">{tr(lang, 'සේවාලාභියා / අදහස්', 'Citizen / Comment', 'பெயர் / கருத்து')}</th>
              <th className="py-2.5 pr-3">{tr(lang, 'මූලාශ්‍රය', 'Source', 'மூலம்')}</th>
              {canDelete && <th className="py-2.5 text-right no-print">{tr(lang, 'ඉවත්', 'Del', 'நீக்கு')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRecords.map((r) => {
              const src = SOURCE_LABELS[r.source] || SOURCE_LABELS.public_portal;
              return (
                <tr key={r.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-3 whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-300">
                    {r.createdDate}
                  </td>
                  <td className="py-3 pr-3 min-w-[200px]">
                    <p className="font-bold text-slate-900 dark:text-white">{r.taskTitle}</p>
                    <p className="text-[11px] text-slate-500">{r.branchLabel}</p>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs">
                    {r.officerName ? (
                      <>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{r.officerName}</p>
                        {r.officerDesignation && <p className="text-[10px] text-slate-500">{r.officerDesignation}</p>}
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-3 text-center font-bold">{r.visitCount}</td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs font-extrabold">
                    <span className="text-indigo-700 dark:text-indigo-300">Q: {r.serviceQualityRating}/5</span>
                    <span className="mx-1 text-slate-300">|</span>
                    <span className="text-emerald-700 dark:text-emerald-300">B: {r.staffBehaviorRating}/5</span>
                  </td>
                  <td className="py-3 pr-3 min-w-[180px]">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {r.citizenName} <span className="font-mono text-[11px] font-normal text-slate-500">({r.citizenPhone})</span>
                    </p>
                    {r.comment && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{r.comment}</p>}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${src.cls}`}>
                      {tr(lang, src.si, src.en, src.ta)}
                    </span>
                  </td>
                  {canDelete && (
                    <td className="py-3 text-right no-print">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCustomerFeedback(r.id);
                          setRecords((prev) => prev.filter((x) => x.id !== r.id));
                        }}
                        aria-label="Delete feedback"
                        className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {filteredRecords.length === 0 && (
              <tr>
                <td colSpan={canDelete ? 8 : 7} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {tr(lang, 'තවමත් පාරිභෝගික ප්‍රතිවාර හමු නොවීය.', 'No feedback submissions found.', 'கருத்துகள் எதுவும் இல்லை.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Staff-launched Kiosk Modal */}
      {kioskModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 overflow-y-auto">
          <CustomerFeedbackWorkspace
            mode="kiosk"
            lang={lang}
            onChangeLang={onChangeLang}
            darkMode={darkMode}
            onToggleDarkMode={onToggleDarkMode}
            officeId={officeId}
            districtId={districtId}
            officeName={officeName}
            sectionSchemas={sectionSchemas}
            onExitKiosk={() => {
              setKioskModalOpen(false);
              void loadStaffRecords();
            }}
          />
        </div>
      )}

      {/* Shareable Kiosk QR Modal */}
      {qrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 text-center">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {tr(lang, 'ප්‍රතිවාර QR කේතය / ටැබ්ලට් ලින්ක්', 'Feedback QR & Tablet Kiosk Link', 'கருத்து QR & கியோஸ்க் இணைப்பு')}
              </h3>
              <button type="button" onClick={() => setQrModalOpen(false)} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="inline-flex rounded-2xl bg-white p-4 shadow border border-slate-200">
              <QRCodeSVG value={publicFeedbackUrl} size={196} level="M" includeMargin />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 break-all">{publicFeedbackUrl}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl(kioskUrl)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedUrl ? tr(lang, 'පිටපත් විය!', 'Copied!', 'நகலெடுக்கப்பட்டது!') : tr(lang, 'Kiosk Link පිටපත් කරන්න', 'Copy Kiosk Link', 'கியோஸ்க் இணைப்பு')}
              </button>
              <a
                href={kioskUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {tr(lang, 'නව ටැබ් එකකින් අරින්න', 'Open Kiosk Tab', 'புதிய தாவலில் திற')}
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
