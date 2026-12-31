import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  Columns3,
  Edit3,
  FileText,
  ImagePlus,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  Type,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AdminReportAssignedOfficer,
  AdminReportBlock,
  AdminReportChapter,
  AdminReportImageItem,
  AdminReportStatus,
  AppLanguage,
  Beneficiary,
  GovernancePlanRecord,
  OfficerProgress,
  SectionFieldDefinition,
  StaffMember,
  SubjectRecord,
  VoluntaryOrg,
  WelfareActivity,
} from '../types';
import { ResolvedIdentity } from '../services/firestoreService';
import { ADMIN_REPORT_SECTIONS } from '../data/adminReport2025Baseline';
import { DS_DIVISIONS } from '../utils/sriLankaUtils';
import { getFeedbackTasksForBranch } from '../data/branchFeedbackTasks';
import { buildAdminReportAutoFill } from '../utils/autoFillAndAiHelpers';
import {
  exportAdminReportBookWordDoc,
  parseUploadedExcelOrWordFile,
} from '../utils/exportAndExcelUtils';
import { extractPdfTextLines } from '../utils/pdfAutofill';
import { t } from '../utils/i18n';
import { SriLankaEmblem } from './SriLankaEmblem';
import { ConfirmDialog } from './ConfirmDialog';
import { DigitalQrApprovalStamp } from './DigitalQrApprovalStamp';
import { StaffUpdatePayload } from './BranchAccessManager';
import { ModuleAccessModal } from './ModuleAccessModal';
import { SaveToMyDriveButton } from './SaveToMyDriveButton';
import { buildWordDocBlobFromHtml } from '../services/userDriveService';

export interface SaveAdminReportChapterInput {
  reportYear: string;
  chapterNo: string;
  chapterTitle: string;
  divisionName: string;
  narrativeText: string;
  columns: SectionFieldDefinition[];
  rows: Array<Record<string, string>>;
  blocks?: AdminReportBlock[];
  images?: AdminReportImageItem[];
  status: AdminReportStatus;
  assignedUid?: string;
  assignedName?: string;
  assignedUids?: string[];
  assignedOfficers?: AdminReportAssignedOfficer[];
  submittedByUid?: string;
  submittedByName?: string;
  returnReason?: string;
  qrVerifyCode?: string;
  dsApprovedByUid?: string;
  dsApprovedByName?: string;
  dsApprovedByDesignation?: string;
  dsApprovedAt?: string;
  finalApprovedBy?: string;
}

interface AdminReportWorkspaceProps {
  chapters: AdminReportChapter[];
  staffMembers: StaffMember[];
  identity: ResolvedIdentity;
  currentUserUid: string;
  lang: AppLanguage;
  officeName?: string;
  onSendChapterToDistrict?: (chapter: AdminReportChapter) => Promise<void>;
  beneficiaries?: Beneficiary[];
  welfareActivities?: WelfareActivity[];
  voluntaryOrgs?: VoluntaryOrg[];
  subjectRecords?: SubjectRecord[];
  governancePlans?: GovernancePlanRecord[];
  officerProgress?: OfficerProgress[];
  onSaveChapter: (input: SaveAdminReportChapterInput) => Promise<string>;
  onDeleteChapter?: (id: string) => Promise<void>;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload & { adminReportChapters?: string[] }) => Promise<void>;
}

const REPORT_YEARS = ['2025', '2026', '2027', '2028'];

const REPORT_STATUS_META: Record<
  AdminReportStatus,
  { si: string; en: string; ta: string; badge: string }
> = {
  draft: {
    si: 'කෙටුම්පත',
    en: 'Draft',
    ta: 'வரைவு',
    badge: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
  },
  submitted: {
    si: 'ඉදිරිපත් කළ (අගුළු දමා ඇත)',
    en: 'Submitted (Locked)',
    ta: 'சமர்ப்பிக்கப்பட்டது',
    badge: 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-900/60 dark:text-sky-100 dark:border-sky-600',
  },
  returned: {
    si: 'සංශෝධනය සඳහා ආපසු',
    en: 'Returned for Revision',
    ta: 'திருத்தத்திற்காக திருப்பப்பட்டது',
    badge: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-900/60 dark:text-rose-100 dark:border-rose-600',
  },
  compiled: {
    si: 'සම්පාදිත',
    en: 'Compiled',
    ta: 'தொகுக்கப்பட்டது',
    badge: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/60 dark:text-amber-100 dark:border-amber-600',
  },
  final: {
    si: 'DS/ADS අනුමත (QR)',
    en: 'Final Approved (QR)',
    ta: 'இறுதி அனுமதி (QR)',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/60 dark:text-emerald-100 dark:border-emerald-600',
  },
};

const CHAPTER_CARD_GRADIENTS = [
  'from-emerald-100 to-teal-50 border-emerald-300 dark:from-emerald-950/85 dark:to-teal-900/65 dark:border-emerald-700',
  'from-sky-100 to-cyan-50 border-sky-300 dark:from-sky-950/85 dark:to-cyan-900/65 dark:border-sky-700',
  'from-amber-100 to-yellow-50 border-amber-300 dark:from-amber-950/85 dark:to-yellow-900/65 dark:border-amber-700',
  'from-violet-100 to-purple-50 border-violet-300 dark:from-violet-950/85 dark:to-purple-900/65 dark:border-violet-700',
  'from-rose-100 to-pink-50 border-rose-300 dark:from-rose-950/85 dark:to-pink-900/65 dark:border-rose-700',
  'from-indigo-100 to-blue-50 border-indigo-300 dark:from-indigo-950/85 dark:to-blue-900/65 dark:border-indigo-700',
];

function slugColKey(label: string, idx: number): string {
  const ascii = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (ascii || `col_${idx + 1}`).slice(0, 64);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

async function compressReportImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.72;
        let out = canvas.toDataURL('image/jpeg', quality);
        while (out.length > 95000 && quality > 0.35) {
          quality -= 0.1;
          out = canvas.toDataURL('image/jpeg', quality);
        }
        if (out.length > 110000) {
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = Math.max(1, Math.round(w * 0.65));
          smallCanvas.height = Math.max(1, Math.round(h * 0.65));
          smallCanvas.getContext('2d')?.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
          out = smallCanvas.toDataURL('image/jpeg', 0.55);
        }
        resolve(out);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function parsePdfLinesToRows(
  lines: string[],
  existingCols: SectionFieldDefinition[]
): { rows: Array<Record<string, string>>; narrative: string } {
  const cols = existingCols.length > 0
    ? existingCols
    : [
        { key: 'col_1', label: 'විස්තරය', fieldType: 'text' as const },
        { key: 'col_2', label: 'අගය', fieldType: 'text' as const },
      ];
  const parsedRows: Array<Record<string, string>> = [];
  const narrativeLines: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.length < 2) continue;
    const parts = line.includes('\t')
      ? line.split('\t')
      : line.includes('|')
        ? line.split('|')
        : line.split(/\s{2,}/);
    const cleaned = parts.map((p) => p.trim()).filter(Boolean);
    if (cleaned.length >= 2 && cleaned.length <= 12) {
      const obj: Record<string, string> = {};
      cols.forEach((c, idx) => {
        obj[c.key] = (cleaned[idx] || '').slice(0, 900);
      });
      if (cleaned.length > cols.length) {
        const lastKey = cols[cols.length - 1].key;
        obj[lastKey] = `${obj[lastKey]} ${cleaned.slice(cols.length).join(' ')}`.trim().slice(0, 900);
      }
      parsedRows.push(obj);
    } else {
      narrativeLines.push(line);
    }
  }

  return {
    rows: parsedRows.slice(0, 120),
    narrative: narrativeLines.join('\n').slice(0, 10000),
  };
}

function staffMatchesDivisionLabel(staff: StaffMember, divisionLabel: string): boolean {
  const target = (divisionLabel || '').trim().toLowerCase();
  if (!target || target.includes('සියලුම') || target.includes('all branches')) return true;
  const staffDiv = (staff.staffDivision || '').trim().toLowerCase();
  const branches = Array.isArray(staff.assignedBranches) ? staff.assignedBranches : [];
  if (staffDiv && (staffDiv === target || staffDiv.includes(target) || target.includes(staffDiv))) return true;
  const baseSinhala = target.split('(')[0].replace(/අංශය/g, '').trim();
  if (baseSinhala.length >= 3 && staffDiv.includes(baseSinhala)) return true;
  if (target.includes('ආයතන') || target.includes('establish')) return branches.includes('B01') || staffDiv.includes('ආයතන');
  if (target.includes('පාලන') || target.includes('admin')) return branches.includes('B02') || staffDiv.includes('පාලන');
  if (target.includes('ගිණුම්') || target.includes('account')) return branches.includes('B03') || staffDiv.includes('ගිණුම්');
  if (target.includes('රෙජිස්ට්‍රාර්') || target.includes('regist')) return branches.includes('B04') || staffDiv.includes('රෙජිස්ට්‍රාර්');
  if (target.includes('සමෘද්ධි') || target.includes('samurdhi')) return branches.includes('B05') || staffDiv.includes('සමෘද්ධි');
  if (target.includes('ඉඩම්') || target.includes('land')) return branches.includes('B06') || staffDiv.includes('ඉඩම්');
  if (target.includes('සංවර්ධන') || target.includes('සැලසුම්') || target.includes('develop') || target.includes('plan')) {
    return branches.includes('B07') || staffDiv.includes('සංවර්ධන') || staffDiv.includes('සැලසුම්');
  }
  if (target.includes('ග්‍රාම') || target.includes('grama') || target.includes('gn')) return branches.includes('B08') || staffDiv.includes('ග්‍රාම');
  if (target.includes('සමාජ') || target.includes('social') || target.includes('වැඩිහිටි') || target.includes('ළමා') || target.includes('කාන්තා')) {
    return branches.includes('B09') || staffDiv.includes('සමාජ') || staffDiv.includes('social');
  }
  return false;
}

export const AdminReportWorkspace: React.FC<AdminReportWorkspaceProps> = ({
  chapters,
  staffMembers,
  identity,
  currentUserUid,
  lang,
  officeName,
  onSendChapterToDistrict,
  beneficiaries = [],
  welfareActivities = [],
  voluntaryOrgs = [],
  subjectRecords = [],
  governancePlans = [],
  officerProgress = [],
  onSaveChapter,
  onDeleteChapter,
  onUpdateStaff,
}) => {
  const [selectedYear, setSelectedYear] = useState<string>('2025');
  const [viewMode, setViewMode] = useState<'editor' | 'book'>('editor');
  const [activeChapNo, setActiveChapNo] = useState<string>('01');
  const [sectionSearch, setSectionSearch] = useState('');
  const [showAccessModal, setShowAccessModal] = useState(false);

  const canManageAccess = Boolean((identity.isSystemAdmin || identity.isSuperAdmin) && onUpdateStaff);
  const canCompileFull =
    identity.isExecutiveOversight ||
    identity.isSystemAdmin ||
    identity.isSuperAdmin ||
    Boolean(identity.staffProfile?.canCompileAdminReport);

  const canDsApproveBook =
    identity.isSuperAdmin ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'assistant_ds' ||
    (identity.staffProfile?.designation || '').toLowerCase().includes('divisional secretary') ||
    (identity.staffProfile?.designation || '').includes('ප්‍රාදේශීය ලේකම්');

  const isAssignedToChapter = (chapNo: string, docObj?: AdminReportChapter): boolean => {
    const assigned = identity.staffProfile?.adminReportChapters || [];
    if (assigned.includes(chapNo)) return true;
    if (docObj?.assignedUids?.includes(currentUserUid)) return true;
    if (docObj?.assignedUid === currentUserUid) return true;
    return false;
  };

  const isLockedForOfficer = (docObj?: AdminReportChapter): boolean => {
    if (canCompileFull) return false;
    const st = docObj?.status || 'draft';
    return st === 'submitted' || st === 'compiled' || st === 'final';
  };

  const canEditChapter = (chapNo: string, docObj?: AdminReportChapter): boolean => {
    if (canCompileFull) return true;
    if (isLockedForOfficer(docObj)) return false;
    return isAssignedToChapter(chapNo, docObj);
  };

  // Resolve active year chapters (saved doc OR 2025 baseline definition)
  const resolvedChapters = useMemo(() => {
    const savedByNo = new Map<string, AdminReportChapter>();
    chapters
      .filter((c) => c.reportYear === selectedYear)
      .forEach((c) => savedByNo.set(c.chapterNo, c));

    return ADMIN_REPORT_SECTIONS.map((def) => {
      const saved = savedByNo.get(def.chapterNo);
      if (saved) return { def, doc: saved, isSaved: true };
      const fallback: AdminReportChapter = {
        id: `rep_${selectedYear}_${def.chapterNo}`,
        reportYear: selectedYear,
        chapterNo: def.chapterNo,
        chapterTitle: lang === 'en' ? def.titleEn : lang === 'ta' ? def.titleTa : def.titleSi,
        divisionName: def.divisionName,
        narrativeText: def.starterNarrativeSi,
        columns: def.defaultColumns,
        rows: def.starterRows,
        blocks: def.starterBlocks || [],
        images: def.starterImages || [],
        status: 'draft',
        updatedByUid: '',
        updatedByName: '-',
        updatedByDesignation: '-',
      };
      return { def, doc: fallback, isSaved: false };
    });
  }, [chapters, selectedYear, lang]);

  const totalSections = resolvedChapters.length;
  const completedCount = useMemo(
    () =>
      resolvedChapters.filter(
        (c) => c.isSaved && (c.doc.status === 'submitted' || c.doc.status === 'compiled' || c.doc.status === 'final')
      ).length,
    [resolvedChapters]
  );

  const bookApproval = useMemo(() => {
    const approved = resolvedChapters.find((c) => c.doc.qrVerifyCode && c.doc.dsApprovedByName);
    if (!approved) return null;
    return {
      qrVerifyCode: approved.doc.qrVerifyCode || '',
      approvedByName: approved.doc.dsApprovedByName || '',
      approvedByDesignation: approved.doc.dsApprovedByDesignation || '',
      approvedAt: approved.doc.dsApprovedAt || '',
    };
  }, [resolvedChapters]);

  const filteredChapters = useMemo(() => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return resolvedChapters;
    return resolvedChapters.filter(
      ({ def, doc }) =>
        def.chapterNo.toLowerCase().includes(q) ||
        def.titleSi.toLowerCase().includes(q) ||
        def.titleEn.toLowerCase().includes(q) ||
        (def.groupLabelSi || '').toLowerCase().includes(q) ||
        (doc.divisionName || '').toLowerCase().includes(q)
    );
  }, [resolvedChapters, sectionSearch]);

  const currentResolved = useMemo(
    () => resolvedChapters.find((c) => c.def.chapterNo === activeChapNo) || resolvedChapters[0],
    [resolvedChapters, activeChapNo]
  );

  // Editable draft states
  const [draftTitle, setDraftTitle] = useState(currentResolved.doc.chapterTitle);
  const [draftDivision, setDraftDivision] = useState(currentResolved.doc.divisionName);
  const [draftNarrative, setDraftNarrative] = useState(currentResolved.doc.narrativeText);
  const [draftColumns, setDraftColumns] = useState<SectionFieldDefinition[]>(currentResolved.doc.columns);
  const [draftRows, setDraftRows] = useState<Array<Record<string, string>>>(currentResolved.doc.rows);
  const [draftBlocks, setDraftBlocks] = useState<AdminReportBlock[]>(currentResolved.doc.blocks || []);
  const [draftImages, setDraftImages] = useState<AdminReportImageItem[]>(currentResolved.doc.images || []);
  const [draftStatus, setDraftStatus] = useState<AdminReportStatus>(currentResolved.doc.status);
  const [draftAssignedOfficers, setDraftAssignedOfficers] = useState<AdminReportAssignedOfficer[]>([]);
  const [pickOfficerUid, setPickOfficerUid] = useState('');
  const [pickSubPart, setPickSubPart] = useState('');
  const [officerSearchQuery, setOfficerSearchQuery] = useState('');
  const [showAllDivisionOfficers, setShowAllDivisionOfficers] = useState(false);

  // Add image controls
  const [newImgTopic, setNewImgTopic] = useState('');
  const [newImgCaption, setNewImgCaption] = useState('');
  const [newImgUrl, setNewImgUrl] = useState('');

  // Return-to-officer modal state
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReasonDraft, setReturnReasonDraft] = useState('');

  // UI state
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showColsPanel, setShowColsPanel] = useState(false);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColType, setNewColType] = useState<'text' | 'number' | 'date'>('text');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(false);
  const [confirmClearTable, setConfirmClearTable] = useState(false);

  React.useEffect(() => {
    setDraftTitle(currentResolved.doc.chapterTitle);
    setDraftDivision(currentResolved.doc.divisionName);
    setDraftNarrative(currentResolved.doc.narrativeText);
    setDraftColumns(
      currentResolved.doc.columns?.length
        ? currentResolved.doc.columns
        : currentResolved.def.defaultColumns
    );
    setDraftRows(currentResolved.doc.rows || []);
    setDraftBlocks(currentResolved.doc.blocks || currentResolved.def.starterBlocks || []);
    setDraftImages(currentResolved.doc.images || currentResolved.def.starterImages || []);
    setDraftStatus(currentResolved.doc.status || 'draft');
    if (currentResolved.doc.assignedOfficers?.length) {
      setDraftAssignedOfficers(currentResolved.doc.assignedOfficers);
    } else if (currentResolved.doc.assignedUid) {
      setDraftAssignedOfficers([
        { uid: currentResolved.doc.assignedUid, name: currentResolved.doc.assignedName || 'Officer' },
      ]);
    } else {
      setDraftAssignedOfficers([]);
    }
    setPickOfficerUid('');
    setPickSubPart('');
    setNewImgTopic('');
    setNewImgCaption('');
    setNewImgUrl('');
    setToast(null);
  }, [currentResolved]);

  const divisionDropdownOptions = useMemo(() => {
    const set = new Set<string>();
    DS_DIVISIONS.forEach((d) => set.add(d));
    ADMIN_REPORT_SECTIONS.forEach((c) => {
      if (c.divisionName?.trim()) set.add(c.divisionName.trim());
    });
    staffMembers.forEach((s) => {
      if (s.staffDivision?.trim()) set.add(s.staffDivision.trim());
    });
    if (draftDivision?.trim()) set.add(draftDivision.trim());
    return Array.from(set);
  }, [staffMembers, draftDivision]);

  const eligibleOfficersForChapter = useMemo(() => {
    return staffMembers.filter((s) => {
      if (s.status !== 'active') return false;
      if (!showAllDivisionOfficers && !staffMatchesDivisionLabel(s, draftDivision)) return false;
      if (officerSearchQuery.trim()) {
        const q = officerSearchQuery.trim().toLowerCase();
        return (
          (s.nic || '').toLowerCase().includes(q) ||
          (s.displayName || '').toLowerCase().includes(q) ||
          (s.designation || '').toLowerCase().includes(q) ||
          (s.staffDivision || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [staffMembers, draftDivision, showAllDivisionOfficers, officerSearchQuery]);

  const allowEditActive = canEditChapter(activeChapNo, currentResolved.doc);
  const lockedForCurrentOfficer = isLockedForOfficer(currentResolved.doc);

  // Estimate page numbers for auto-updating Table of Contents
  const tocWithPages = useMemo(() => {
    let pageCursor = 3; // Cover (1) + TOC (2)
    return resolvedChapters.map((item) => {
      const startPage = pageCursor;
      const rowPages = Math.max(0, Math.ceil((item.doc.rows?.length || 0) / 24));
      const blkPages = Math.max(0, Math.ceil((item.doc.blocks?.length || 0) / 2));
      const imgPages = (item.doc.images?.length || 0) > 0 ? 1 : 0;
      const span = Math.max(1, rowPages + blkPages + imgPages);
      pageCursor += span;
      return { ...item, startPage };
    });
  }, [resolvedChapters]);

  const groupedImages = useMemo(() => {
    const map = new Map<string, AdminReportImageItem[]>();
    draftImages.forEach((im) => {
      const topic = (im.topic || 'රූප / සිතියම්').trim();
      const arr = map.get(topic) || [];
      arr.push(im);
      map.set(topic, arr);
    });
    return Array.from(map.entries());
  }, [draftImages]);

  const handleAddAssignedOfficer = () => {
    if (!pickOfficerUid) return;
    const staff = staffMembers.find((s) => s.uid === pickOfficerUid);
    if (!staff) return;
    const subPartClean = pickSubPart.trim();
    setDraftAssignedOfficers((prev) => {
      const filtered = prev.filter((o) => !(o.uid === staff.uid && (o.subPart || '') === subPartClean));
      return [...filtered, { uid: staff.uid, name: staff.displayName, subPart: subPartClean }].slice(0, 20);
    });
    setPickOfficerUid('');
    setPickSubPart('');
  };

  const handleAutoFillChapter = () => {
    if (!allowEditActive) return;
    const result = buildAdminReportAutoFill(activeChapNo, selectedYear, {
      staffMembers,
      beneficiaries,
      welfareActivities,
      voluntaryOrgs,
      subjectRecords,
      governancePlans,
      officerProgress,
    });
    setDraftNarrative(result.narrativeText.slice(0, 12000));
    if (result.rows.length > 0) setDraftRows(result.rows.slice(0, 120));
    setToast({
      type: 'ok',
      text: t(
        lang,
        `පද්ධති දත්ත වලින් පේළි ${result.sourceCount}ක් සහ සාරාංශය පුරවන ලදී.`,
        `Auto-filled ${result.sourceCount} row(s) from live system data.`,
        `கணினி தரவுகளிலிருந்து ${result.sourceCount} வரிகள் நிரப்பப்பட்டன.`
      ),
    });
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !allowEditActive) return;
    setBusy(true);
    setToast(null);
    try {
      const extracted = await extractPdfTextLines(file, 30);
      const parsed = parsePdfLinesToRows(extracted.lines, draftColumns);
      if (parsed.narrative) {
        setDraftNarrative((prev) => {
          const merged = prev.trim() ? `${prev.trim()}\n\n${parsed.narrative}` : parsed.narrative;
          return merged.slice(0, 12000);
        });
      }
      if (parsed.rows.length > 0) {
        setDraftRows((prev) => [...prev, ...parsed.rows].slice(0, 120));
      }
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${file.name} (${extracted.pageCount} පිටු) වෙතින් වගු පේළි ${parsed.rows.length}ක් සහ පෙළ ලබා ගන්නා ලදී. අවශ්‍ය පරිදි Edit කර සුරකින්න.`,
          `Extracted ${parsed.rows.length} table rows & narrative text from ${file.name} (${extracted.pageCount} pages). Review and Save.`,
          `${file.name} இலிருந்து ${parsed.rows.length} வரிகள் பெறப்பட்டன.`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse PDF file.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleWordOrExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !allowEditActive) return;
    setBusy(true);
    setToast(null);
    try {
      const parsed = await parseUploadedExcelOrWordFile(file);
      if (parsed.narrativeText && parsed.narrativeText.trim().length > 10) {
        setDraftNarrative((prev) => {
          const combined = prev.trim()
            ? `${prev.trim()}\n\n${parsed.narrativeText!.trim()}`
            : parsed.narrativeText!.trim();
          return combined.slice(0, 12000);
        });
      }
      if (parsed.rows.length > 0) {
        const mappedCols = parsed.columns.slice(0, 40);
        const mappedRows = parsed.rows.slice(0, 120).map((raw) => {
          const obj: Record<string, string> = {};
          mappedCols.forEach((col) => {
            obj[col.key] = String(raw[col.label] ?? '').slice(0, 900);
          });
          return obj;
        });
        if (mappedCols.length > 0) setDraftColumns(mappedCols);
        setDraftRows(mappedRows);
      }
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${file.name} ගොනුවෙන් පේළි ${Math.min(parsed.rows.length, 120)}ක් ලබා ගන්නා ලදී.`,
          `Loaded ${Math.min(parsed.rows.length, 120)} rows from ${file.name}.`,
          `${file.name} இலிருந்து தரவு ஏற்றப்பட்டது.`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse Word/Excel file.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !allowEditActive) return;
    setBusy(true);
    try {
      const dataUrl = await compressReportImageToDataUrl(file);
      const item: AdminReportImageItem = {
        id: makeId('img'),
        url: dataUrl,
        topic: (newImgTopic.trim() || draftTitle || 'රූප / සිතියම්').slice(0, 160),
        caption: (newImgCaption.trim() || file.name).slice(0, 240),
      };
      setDraftImages((prev) => [...prev, item].slice(0, 20));
      setNewImgCaption('');
      setToast({
        type: 'ok',
        text: t(lang, 'රූපය එක් කරන ලදී. වෙනස්කම් සුරකින්න.', 'Image added. Click Save to persist.', 'படம் சேர்க்கப்பட்டது.'),
      });
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to process image.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddImageUrl = () => {
    const url = newImgUrl.trim();
    if (!url || !allowEditActive) return;
    const item: AdminReportImageItem = {
      id: makeId('img'),
      url,
      topic: (newImgTopic.trim() || draftTitle || 'රූප / සිතියම්').slice(0, 160),
      caption: newImgCaption.trim().slice(0, 240),
    };
    setDraftImages((prev) => [...prev, item].slice(0, 20));
    setNewImgUrl('');
    setNewImgCaption('');
  };

  const handleAddBlock = (kind: AdminReportBlock['kind']) => {
    const blk: AdminReportBlock =
      kind === 'text'
        ? { id: makeId('blk'), kind: 'text', heading: 'අමතර විස්තරය', text: '' }
        : kind === 'table'
          ? {
              id: makeId('blk'),
              kind: 'table',
              heading: 'අමතර වගුව',
              columns: [
                { key: 'col_1', label: 'විස්තරය', fieldType: 'text' },
                { key: 'col_2', label: 'අගය', fieldType: 'text' },
              ],
              rows: [{ col_1: '', col_2: '' }],
            }
          : {
              id: makeId('blk'),
              kind: 'image_group',
              heading: 'රූප සමූහය',
              topic: draftTitle || 'වැඩසටහන් ඡායාරූප',
              images: [],
            };
    setDraftBlocks((prev) => [...prev, blk].slice(0, 30));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    setDraftBlocks((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleBlockImageUpload = async (blkIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !allowEditActive) return;
    setBusy(true);
    try {
      const dataUrl = await compressReportImageToDataUrl(file);
      setDraftBlocks((prev) =>
        prev.map((b, i) =>
          i === blkIdx
            ? {
                ...b,
                images: [
                  ...(b.images || []),
                  { id: makeId('bimg'), url: dataUrl, topic: b.topic || b.heading || '', caption: file.name },
                ].slice(0, 12),
              }
            : b
        )
      );
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCurrent = async (overrideStatus?: AdminReportStatus, customReturnReason?: string) => {
    if (!allowEditActive && !canCompileFull) return;
    setBusy(true);
    setToast(null);
    try {
      let targetStatus = overrideStatus || draftStatus;
      if (!canCompileFull && (targetStatus === 'compiled' || targetStatus === 'final' || targetStatus === 'returned')) {
        targetStatus = 'submitted';
      }
      const assignedUids = Array.from(new Set(draftAssignedOfficers.map((o) => o.uid)));
      const primaryOfficer = draftAssignedOfficers[0];

      await onSaveChapter({
        reportYear: selectedYear.slice(0, 8),
        chapterNo: activeChapNo.slice(0, 8),
        chapterTitle: (draftTitle.trim() || currentResolved.def.titleSi).slice(0, 180),
        divisionName: (draftDivision.trim() || currentResolved.def.divisionName).slice(0, 120),
        narrativeText: (draftNarrative || '').slice(0, 12000),
        columns: draftColumns.slice(0, 40),
        rows: draftRows.slice(0, 120),
        blocks: draftBlocks.slice(0, 30),
        images: draftImages.slice(0, 20),
        status: targetStatus,
        assignedUid: primaryOfficer?.uid || '',
        assignedName:
          draftAssignedOfficers.length > 0
            ? draftAssignedOfficers.map((o) => (o.subPart ? `${o.name} (${o.subPart})` : o.name)).join(', ').slice(0, 150)
            : '',
        assignedUids,
        assignedOfficers: draftAssignedOfficers,
        submittedByUid:
          targetStatus === 'submitted' ? currentUserUid : currentResolved.doc.submittedByUid || '',
        submittedByName:
          targetStatus === 'submitted'
            ? identity.staffProfile?.displayName || 'Officer'
            : currentResolved.doc.submittedByName || '',
        returnReason:
          targetStatus === 'returned'
            ? (customReturnReason || '').slice(0, 500)
            : targetStatus === 'submitted' || targetStatus === 'final'
              ? ''
              : currentResolved.doc.returnReason || '',
        qrVerifyCode: currentResolved.doc.qrVerifyCode || '',
        dsApprovedByUid: currentResolved.doc.dsApprovedByUid || '',
        dsApprovedByName: currentResolved.doc.dsApprovedByName || '',
        dsApprovedByDesignation: currentResolved.doc.dsApprovedByDesignation || '',
        dsApprovedAt: currentResolved.doc.dsApprovedAt || '',
        finalApprovedBy:
          targetStatus === 'final'
            ? identity.staffProfile?.displayName || 'Authorized Compiler'
            : currentResolved.doc.finalApprovedBy || '',
      });

      if (onUpdateStaff) {
        for (const uid of assignedUids) {
          const st = staffMembers.find((m) => m.uid === uid);
          if (st && !(st.adminReportChapters || []).includes(activeChapNo)) {
            await onUpdateStaff(uid, {
              adminReportChapters: Array.from(new Set([...(st.adminReportChapters || []), activeChapNo])).slice(0, 50),
            }).catch(() => {});
          }
        }
      }

      setDraftStatus(targetStatus);
      setToast({
        type: 'ok',
        text:
          targetStatus === 'submitted'
            ? t(
                lang,
                `කොටස ${activeChapNo} ඉදිරිපත් කර අගුළු දමන ලදී. Admin ආපසු යවන තුරු නැවත සංස්කරණය කළ නොහැක.`,
                `Section ${activeChapNo} submitted & locked. Only the Admin Report Officer can edit or return it.`,
                `பிரிவு ${activeChapNo} சமர்ப்பிக்கப்பட்டு பூட்டப்பட்டது.`
              )
            : targetStatus === 'returned'
              ? t(
                  lang,
                  `කොටස ${activeChapNo} නිලධාරියාට සංශෝධනය සඳහා ආපසු යවන ලදී.`,
                  `Section ${activeChapNo} returned to officer for revision.`,
                  `பிரிவு ${activeChapNo} திருத்தத்திற்காக திருப்பி அனுப்பப்பட்டது.`
                )
              : t(
                  lang,
                  `කොටස ${activeChapNo} (${selectedYear}) සුරකින ලදී.`,
                  `Section ${activeChapNo} (${selectedYear}) saved successfully.`,
                  `பிரிவு ${activeChapNo} (${selectedYear}) சேமிக்கப்பட்டது.`
                ),
      });
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save section.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDsQrApproveBook = async () => {
    if (!canDsApproveBook) return;
    setBusy(true);
    setToast(null);
    const verifyCode = `ARBOOK-${selectedYear}-${(identity.officeId || 'MATARA').slice(0, 8)}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
    const approvedAt = new Date().toISOString();
    const approverName = identity.staffProfile?.displayName || 'Divisional Secretary';
    const approverDesig = identity.staffProfile?.designation || 'Divisional Secretary';
    try {
      for (const item of resolvedChapters) {
        await onSaveChapter({
          reportYear: selectedYear.slice(0, 8),
          chapterNo: item.def.chapterNo,
          chapterTitle: item.doc.chapterTitle.slice(0, 180),
          divisionName: item.doc.divisionName.slice(0, 120),
          narrativeText: (item.doc.narrativeText || '').slice(0, 12000),
          columns: (item.doc.columns || item.def.defaultColumns).slice(0, 40),
          rows: (item.doc.rows || []).slice(0, 120),
          blocks: item.doc.blocks || item.def.starterBlocks || [],
          images: item.doc.images || item.def.starterImages || [],
          status: 'final',
          assignedUid: item.doc.assignedUid || '',
          assignedName: item.doc.assignedName || '',
          assignedUids: item.doc.assignedUids || [],
          assignedOfficers: item.doc.assignedOfficers || [],
          submittedByUid: item.doc.submittedByUid || '',
          submittedByName: item.doc.submittedByName || '',
          returnReason: '',
          qrVerifyCode: verifyCode,
          dsApprovedByUid: currentUserUid,
          dsApprovedByName: approverName,
          dsApprovedByDesignation: approverDesig,
          dsApprovedAt: approvedAt,
          finalApprovedBy: approverName,
        });
      }
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${selectedYear} සම්පූර්ණ පාලන වාර්තා ග්‍රන්ථය (කොටස් ${totalSections}) QR අත්සනින් අනුමත කරන ලදී! (${verifyCode})`,
          `Finalized & QR-approved all ${totalSections} sections for ${selectedYear}! (${verifyCode})`,
          `${selectedYear} முழு அறிக்கை QR கையொப்பத்துடன் அனுமதிக்கப்பட்டது! (${verifyCode})`
        ),
      });
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to approve book.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportBookWord = () => {
    exportAdminReportBookWordDoc({
      filename: `MATARA_DS_Admin_Report_${selectedYear}.doc`,
      reportYear: selectedYear,
      officeTitle: officeName || 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
      chapters: resolvedChapters.map((r) => r.doc),
      compiledBy: identity.staffProfile?.displayName || 'Authorized Compiler',
      dsApproval: bookApproval || undefined,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Mode Controls (No purple Q1-Q4 progress strip) */}
      <div className="glass-royal rounded-2xl p-5 text-white space-y-4 no-print">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200/90">
              MATARA DS e-GOV MANAGER · {totalSections} SECTIONS BOOK
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold">
              {t(
                lang,
                `වාර්ෂික පාලන වාර්තාව — කොටස් ${totalSections} සම්පාදනය හා අවසන් ග්‍රන්ථය`,
                `Annual Administration Report — ${totalSections}-Section Compiler & Book`,
                `வருடாந்த நிருவாக அறிக்கை — ${totalSections} பிரிவுகள்`
              )}
            </h2>
            <p className="text-xs text-emerald-100/85 max-w-3xl">
              {t(
                lang,
                '2025 පාලන වාර්තාවේ දත්ත, වගු සහ සිතියම් මූලික ආකෘතිය ලෙස ඇතුළත් කර ඇත. ඉදිරිපත් කළ කොටස් අගුළු වැටෙන අතර ප්‍රාදේශීය ලේකම් / සහකාර ප්‍රාදේශීය ලේකම් QR අනුමැතියෙන් අවසන් ග්‍රන්ථය නිකුත් කෙරේ.',
                'Pre-loaded with 2025 report baseline data, tables & maps. Submitted sections lock automatically until returned by the Report Admin; final book is QR-approved by DS / ADS.',
                '2025 அறிக்கை தரவு மற்றும் வரைபடங்கள் இணைக்கப்பட்டுள்ளன. இறுதி நூல் QR மூலம் அனுமதிக்கப்படும்.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Report Year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white text-emerald-950 text-xs font-extrabold font-mono-tabular"
            >
              {REPORT_YEARS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>

            <div className="inline-flex rounded-xl bg-emerald-950/50 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('editor')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'editor' ? 'bg-white text-emerald-950 font-bold' : 'text-emerald-100 hover:text-white'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t(lang, 'කොටස් සංස්කරණය', 'Section Editor', 'பிரிவு திருத்தி')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('book')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'book' ? 'bg-white text-emerald-950 font-bold' : 'text-emerald-100 hover:text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t(lang, 'සම්පූර්ණ වාර්තා ග්‍රන්ථය & PDF', 'Full Book & PDF', 'முழு நூல் & PDF')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Clean Compilation Status & Actions */}
        <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 flex-1 min-w-[220px]">
            <span className="font-semibold text-emerald-100">
              {t(lang, `${selectedYear} ප්‍රගතිය:`, `${selectedYear} Progress:`, `${selectedYear} முன்னேற்றம்:`)}
            </span>
            <div className="flex-1 max-w-xs h-2.5 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full bg-emerald-300 rounded-full transition-all"
                style={{ width: `${Math.round((completedCount / Math.max(1, totalSections)) * 100)}%` }}
              />
            </div>
            <span className="font-mono-tabular font-extrabold text-white">
              {completedCount} / {totalSections}
            </span>
            {bookApproval && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-400 text-emerald-950 text-[10px] font-extrabold">
                QR Approved
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageAccess && (
              <button
                type="button"
                onClick={() => setShowAccessModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t(lang, 'කොටස් ප්‍රවේශය', 'Section Access', 'அணுகல்')}</span>
              </button>
            )}
            {canCompileFull && (
              <>
                <button
                  type="button"
                  onClick={handleExportBookWord}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 text-blue-950 font-semibold hover:bg-white cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Word ග්‍රන්ථය (.doc)', 'Export Word (.doc)', 'Word நூல்')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('book');
                    setTimeout(() => window.print(), 180);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-emerald-950 font-bold hover:bg-amber-300 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Print / PDF', 'Print / PDF', 'அச்சிடு / PDF')}</span>
                </button>
                <SaveToMyDriveButton
                  logicalKey={`admin_report_${selectedYear}`}
                  title={`Annual Administration Report — ${selectedYear}`}
                  category="reports"
                  lang={lang}
                  getFile={() => {
                    const esc = (s: unknown) =>
                      String(s ?? '')
                        .replace(/&/g, '&amp;')
                        .replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;')
                        .replace(/\n/g, '<br/>');
                    const chaptersHtml = resolvedChapters
                      .map((r) => {
                        const c = r.doc;
                        return `<div style="page-break-before:always;margin-top:14px;">
                          <h2 style="font-size:14px;border-bottom:1px solid #334155;padding-bottom:3px;">${esc(c.chapterNo)}. ${esc(c.chapterTitle || '')}</h2>
                          <div style="font-size:10.5px;line-height:1.55;">${esc(c.narrativeText || '')}</div>
                        </div>`;
                      })
                      .join('');
                    const title = `${officeName || 'Divisional Secretariat'} — Annual Administration Report ${selectedYear}`;
                    return {
                      blob: buildWordDocBlobFromHtml(
                        title,
                        `<h1 style="text-align:center;">${esc(title)}</h1>${chaptersHtml}`,
                        'portrait'
                      ),
                      fileName: `Admin_Report_${selectedYear}.doc`,
                      mimeType: 'application/msword',
                    };
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 no-print ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/75 border border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/75 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {viewMode === 'editor' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          {/* Left 47 Section Navigation */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={sectionSearch}
                onChange={(e) => setSectionSearch(e.target.value)}
                placeholder={t(
                  lang,
                  `කොටස් ${totalSections} න් සොයන්න...`,
                  `Search ${totalSections} sections...`,
                  `தேடு (${totalSections})...`
                )}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
              />
            </div>

            <div className="space-y-1.5 max-h-[78vh] overflow-y-auto pr-1">
              {filteredChapters.map(({ def, doc: chDoc, isSaved }, idx) => {
                const active = def.chapterNo === activeChapNo;
                const canEditThis = canEditChapter(def.chapterNo, chDoc);
                const stMeta = REPORT_STATUS_META[chDoc.status] || REPORT_STATUS_META.draft;
                const grad = CHAPTER_CARD_GRADIENTS[idx % CHAPTER_CARD_GRADIENTS.length];
                const prevGroup = idx > 0 ? filteredChapters[idx - 1].def.groupLabelSi : null;
                const showGroupHeader = def.groupLabelSi && def.groupLabelSi !== prevGroup;
                return (
                  <React.Fragment key={def.chapterNo}>
                    {showGroupHeader && (
                      <div className="px-2 pt-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                        {def.groupLabelSi}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveChapNo(def.chapterNo)}
                      className={`w-full text-left rounded-xl p-3 border transition-all bg-gradient-to-br cursor-pointer ${grad} ${
                        active ? 'ring-2 ring-emerald-900 dark:ring-emerald-400 shadow-md' : 'opacity-90 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-emerald-950 dark:text-emerald-50 leading-snug">
                          <span className="font-mono-tabular mr-1.5 opacity-75">{def.chapterNo}.</span>
                          {lang === 'en' ? def.titleEn : lang === 'ta' ? def.titleTa : def.titleSi}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold shrink-0 ${stMeta.badge}`}>
                          {isSaved ? stMeta[lang] : t(lang, '2025 මූලික', '2025 Base', '2025')}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-emerald-900/75 dark:text-emerald-200/80">
                        <span className="truncate">{chDoc.divisionName}</span>
                        <span className="font-mono-tabular shrink-0 ml-2">
                          {chDoc.rows?.length || 0}r · {(chDoc.images?.length || 0)}i {canEditThis ? '· ✎' : ''}
                        </span>
                      </div>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Right Active Section Editor */}
          <div className="lg:col-span-8 glass-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <div>
                <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {t(lang, `කොටස ${activeChapNo} / ${totalSections} · ${selectedYear}`, `Section ${activeChapNo} / ${totalSections} · ${selectedYear}`, `பிரிவு ${activeChapNo} / ${totalSections} · ${selectedYear}`)}
                  {currentResolved.def.groupLabelSi ? ` · ${currentResolved.def.groupLabelSi}` : ''}
                </p>
                <h3 className="text-base font-extrabold text-emerald-950 dark:text-emerald-50">{draftTitle}</h3>
              </div>

              {allowEditActive && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAutoFillChapter}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Auto-Fill', 'Auto-Fill', 'நிரப்பு')}</span>
                  </button>
                  <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t(lang, 'PDF Upload', 'PDF Autofill', 'PDF பதிவேற்று')}</span>
                    <input type="file" accept=".pdf,application/pdf" className="hidden" onChange={handlePdfUpload} />
                  </label>
                  <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Word/Excel</span>
                    <input
                      type="file"
                      accept=".docx,.doc,.xlsx,.xls,.csv"
                      className="hidden"
                      onChange={handleWordOrExcelUpload}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowColsPanel((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-emerald-950/80 border border-emerald-900/15 text-[11px] font-semibold cursor-pointer"
                  >
                    <Columns3 className="w-3.5 h-3.5" />
                    <span>{t(lang, 'තීරු', 'Columns', 'நெடுவரிசை')}</span>
                  </button>
                </div>
              )}
            </div>

            {lockedForCurrentOfficer && (
              <div className="rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-700 px-4 py-2.5 text-xs font-semibold text-sky-900 dark:text-sky-100 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    lang,
                    'මෙම කොටස දැනටමත් ඉදිරිපත් කර අගුළු දමා ඇත. සංස්කරණය අවශ්‍ය නම් Admin වාර්තා නිලධාරියා විසින් ආපසු යවන (Return) තුරු රැඳී සිටින්න.',
                    'This section has been submitted and is locked. Only the Admin Report Officer can edit or return it for revision.',
                    'இந்தப் பிரிவு சமர்ப்பிக்கப்பட்டு பூட்டப்பட்டுள்ளது.'
                  )}
                </span>
              </div>
            )}

            {currentResolved.doc.status === 'returned' && currentResolved.doc.returnReason && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 px-4 py-2.5 text-xs text-rose-900 dark:text-rose-100 space-y-0.5">
                <p className="font-bold">
                  {t(lang, 'සංශෝධනය සඳහා ආපසු යවන ලදී — හේතුව:', 'Returned for Revision — Reason:', 'திருத்தத்திற்காக திருப்பப்பட்டது:')}
                </p>
                <p>{currentResolved.doc.returnReason}</p>
              </div>
            )}

            {/* Metadata Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'මාතෘකාව', 'Section Title', 'தலைப்பு')}
                </label>
                <input
                  type="text"
                  maxLength={180}
                  disabled={!allowEditActive}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'අදාළ අංශය', 'Division', 'பிரிவு')}
                </label>
                <select
                  disabled={!allowEditActive}
                  value={draftDivision}
                  onChange={(e) => {
                    setDraftDivision(e.target.value);
                    setPickOfficerUid('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 font-semibold"
                >
                  {divisionDropdownOptions.map((divOpt) => (
                    <option key={divOpt} value={divOpt}>{divOpt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                </label>
                <select
                  disabled={!allowEditActive}
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as AdminReportStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 font-semibold"
                >
                  <option value="draft">{REPORT_STATUS_META.draft[lang]}</option>
                  <option value="submitted">{REPORT_STATUS_META.submitted[lang]}</option>
                  {canCompileFull && (
                    <>
                      <option value="returned">{REPORT_STATUS_META.returned[lang]}</option>
                      <option value="compiled">{REPORT_STATUS_META.compiled[lang]}</option>
                      <option value="final">{REPORT_STATUS_META.final[lang]}</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            {/* Officer Assignment (compact) */}
            {canCompileFull && (
              <div className="rounded-xl bg-purple-50/70 dark:bg-purple-950/35 border border-purple-300/70 dark:border-purple-700/60 p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-purple-950 dark:text-purple-100 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300" />
                    <span>{t(lang, `භාර නිලධාරීන් (${draftAssignedOfficers.length})`, `Assigned Officers (${draftAssignedOfficers.length})`, `நியமிக்கப்பட்ட அதிகாரிகள் (${draftAssignedOfficers.length})`)}</span>
                  </p>
                  <label className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAllDivisionOfficers}
                      onChange={(e) => setShowAllDivisionOfficers(e.target.checked)}
                      className="rounded accent-purple-700"
                    />
                    <span>{t(lang, 'සියලු අංශ', 'All Divisions', 'அனைத்து')}</span>
                  </label>
                </div>

                {draftAssignedOfficers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {draftAssignedOfficers.map((off, idx) => (
                      <span
                        key={`${off.uid}-${off.subPart || ''}-${idx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-[11px] font-semibold"
                      >
                        <span>{off.name}</span>
                        {off.subPart && <span className="text-[10px] text-purple-700 dark:text-purple-300">({off.subPart})</span>}
                        <button
                          type="button"
                          onClick={() => setDraftAssignedOfficers((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={officerSearchQuery}
                    onChange={(e) => setOfficerSearchQuery(e.target.value)}
                    placeholder={t(lang, 'නම/NIC සොයන්න...', 'Search name/NIC...', 'தேடு...')}
                    className="w-36 px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <select
                    value={pickOfficerUid}
                    onChange={(e) => setPickOfficerUid(e.target.value)}
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">{t(lang, 'නිලධාරියා තෝරන්න...', 'Select Officer...', 'தேர்ந்தெடு...')}</option>
                    {eligibleOfficersForChapter.map((s) => (
                      <option key={s.uid} value={s.uid}>
                        {s.displayName} ({s.designation})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={pickSubPart}
                    onChange={(e) => setPickSubPart(e.target.value)}
                    list="social-27-subjects-list"
                    placeholder={t(lang, 'උප කොටස (විකල්ප)', 'Sub-part (opt)', 'துணைப்பகுதி')}
                    className="w-40 px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <datalist id="social-27-subjects-list">
                    {getFeedbackTasksForBranch('SOCIAL', lang).map((sub) => (
                      <option key={sub.id} value={sub.label} />
                    ))}
                  </datalist>
                  <button
                    type="button"
                    disabled={!pickOfficerUid}
                    onClick={handleAddAssignedOfficer}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            )}

            {/* Narrative Editor */}
            <div>
              <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                {t(lang, 'විස්තරාත්මක වාර්තාව / පෙළ (Narrative Text)', 'Section Narrative / Text', 'விளக்க உரை')}
              </label>
              <textarea
                rows={4}
                maxLength={12000}
                disabled={!allowEditActive}
                value={draftNarrative}
                onChange={(e) => setDraftNarrative(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs leading-relaxed"
              />
            </div>

            {/* Inline Column Manager */}
            {showColsPanel && allowEditActive && (
              <div className="rounded-xl bg-emerald-950/5 dark:bg-emerald-900/35 border border-emerald-900/15 p-3 space-y-2">
                <p className="text-xs font-bold">{t(lang, 'වගු තීරු සංස්කරණය', 'Manage Table Columns', 'நெடுவரிசைகள்')}</p>
                <div className="flex flex-wrap gap-2">
                  {draftColumns.map((c, idx) => (
                    <div key={`${c.key}_${idx}`} className="flex items-center gap-1 bg-white dark:bg-emerald-950 border border-emerald-900/15 rounded-lg px-2 py-1">
                      <input
                        type="text"
                        value={c.label}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDraftColumns((prev) => prev.map((col, i) => (i === idx ? { ...col, label: v } : col)));
                        }}
                        className="w-32 text-xs bg-transparent outline-none"
                      />
                      <button
                        type="button"
                        disabled={draftColumns.length <= 1}
                        onClick={() => setDraftColumns((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 disabled:opacity-30 cursor-pointer"
                        title="Delete column"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newColLabel}
                    onChange={(e) => setNewColLabel(e.target.value)}
                    placeholder={t(lang, 'නව තීරුව...', 'New column...', 'புதிய நெடுவரிசை...')}
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950 text-xs"
                  />
                  <select
                    value={newColType}
                    onChange={(e) => setNewColType(e.target.value as 'text' | 'number' | 'date')}
                    className="px-2 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950 text-xs"
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="date">Date</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newColLabel.trim() || draftColumns.length >= 40) return;
                      const key = slugColKey(newColLabel, draftColumns.length);
                      const finalKey = draftColumns.some((c) => c.key === key) ? `${key}_${draftColumns.length}` : key;
                      setDraftColumns((prev) => [
                        ...prev,
                        { key: finalKey, label: newColLabel.trim(), fieldType: newColType, isCustom: true },
                      ]);
                      setNewColLabel('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    + Add Col
                  </button>
                </div>
              </div>
            )}

            {/* Inline Editable Main Table */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-950 dark:text-emerald-50">
                  {t(lang, `ප්‍රධාන වගුව (${draftRows.length}/120 පේළි · ${draftColumns.length} තීරු)`, `Main Table (${draftRows.length}/120 rows · ${draftColumns.length} cols)`, `முதன்மை அட்டவணை (${draftRows.length})`)}
                </span>
                {allowEditActive && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (draftRows.length >= 120) return;
                        const blank: Record<string, string> = {};
                        draftColumns.forEach((c) => { blank[c.key] = ''; });
                        setDraftRows((prev) => [...prev, blank]);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-900 dark:bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{t(lang, 'පේළියක්', 'Add Row', 'வரிசை')}</span>
                    </button>
                    {draftRows.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setConfirmClearTable(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-700 dark:text-rose-200 text-[11px] font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{t(lang, 'වගුව මකන්න', 'Delete Table', 'அட்டவணை நீக்கு')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-emerald-900/12 dark:border-emerald-400/15 max-h-80">
                {draftRows.length === 0 ? (
                  <p className="p-5 text-center text-xs text-emerald-900/65 dark:text-emerald-200/70">
                    {t(lang, 'වගු පේළි නොමැත. "+ පේළියක්" හෝ PDF/Word/Excel Upload භාවිතා කරන්න.', 'No table rows.', 'அட்டவணை தரவு இல்லை.')}
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-emerald-900 text-white">
                        <th className="py-1.5 px-2 w-8">#</th>
                        {draftColumns.map((col, cIdx) => (
                          <th key={col.key} className="py-1.5 px-2 font-bold min-w-[110px]">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate">{col.label}</span>
                              {allowEditActive && draftColumns.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setDraftColumns((prev) => prev.filter((_, i) => i !== cIdx))}
                                  className="text-rose-200 hover:text-white cursor-pointer"
                                  title="Delete column"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                        {allowEditActive && <th className="py-1.5 px-1.5 w-9" />}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-900/8">
                      {draftRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-900/20">
                          <td className="py-1 px-2 font-mono-tabular text-slate-500">{rIdx + 1}</td>
                          {draftColumns.map((col) => {
                            const val = row[col.key] ?? row[col.label] ?? '';
                            return (
                              <td key={col.key} className="p-0.5">
                                {allowEditActive ? (
                                  <input
                                    type="text"
                                    value={val}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setDraftRows((prev) =>
                                        prev.map((r, i) => (i === rIdx ? { ...r, [col.key]: v } : r))
                                      );
                                    }}
                                    className="w-full px-1.5 py-1 rounded border border-transparent focus:border-emerald-500 focus:bg-white dark:focus:bg-emerald-950 bg-transparent text-[11px] outline-none"
                                  />
                                ) : (
                                  <span className="block px-1.5 py-1">{val}</span>
                                )}
                              </td>
                            );
                          })}
                          {allowEditActive && (
                            <td className="px-1 text-center">
                              <button
                                type="button"
                                onClick={() => setDraftRows((prev) => prev.filter((_, i) => i !== rIdx))}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                title="Delete row"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Dynamic Blocks (Text / Table / Image Group) with Reordering */}
            <div className="space-y-2.5 pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-950 dark:text-emerald-50">
                  {t(lang, `අමතර කොටස් / Blocks (${draftBlocks.length})`, `Extra Layout Blocks (${draftBlocks.length})`, `கூடுதல் தொகுதிகள் (${draftBlocks.length})`)}
                </span>
                {allowEditActive && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAddBlock('text')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                    >
                      <Type className="w-3 h-3" /> + Text
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock('table')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                    >
                      <Table2 className="w-3 h-3" /> + Table
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock('image_group')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                    >
                      <ImagePlus className="w-3 h-3" /> + Images
                    </button>
                  </div>
                )}
              </div>

              {draftBlocks.map((blk, bIdx) => (
                <div key={blk.id} className="rounded-xl border border-emerald-900/15 bg-white/70 dark:bg-emerald-950/40 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      disabled={!allowEditActive}
                      value={blk.heading || ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraftBlocks((prev) => prev.map((b, i) => (i === bIdx ? { ...b, heading: v } : b)));
                      }}
                      placeholder="Block heading..."
                      className="flex-1 min-w-[160px] font-bold bg-transparent border-b border-emerald-900/15 outline-none text-xs"
                    />
                    {allowEditActive && (
                      <div className="flex items-center gap-1">
                        <button type="button" disabled={bIdx === 0} onClick={() => moveBlock(bIdx, -1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer" title="Move Up">
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" disabled={bIdx === draftBlocks.length - 1} onClick={() => moveBlock(bIdx, 1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer" title="Move Down">
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setDraftBlocks((prev) => prev.filter((_, i) => i !== bIdx))} className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer" title="Delete Block">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {blk.kind === 'text' && (
                    <textarea
                      rows={3}
                      disabled={!allowEditActive}
                      value={blk.text || ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraftBlocks((prev) => prev.map((b, i) => (i === bIdx ? { ...b, text: v } : b)));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950/80 text-xs"
                    />
                  )}

                  {blk.kind === 'table' && (
                    <div className="space-y-1.5">
                      {allowEditActive && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const cols = blk.columns || [];
                              const blank: Record<string, string> = {};
                              cols.forEach((c) => { blank[c.key] = ''; });
                              setDraftBlocks((prev) => prev.map((b, i) => (i === bIdx ? { ...b, rows: [...(b.rows || []), blank].slice(0, 120) } : b)));
                            }}
                            className="px-2 py-1 rounded bg-emerald-800 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            + Row
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const cols = blk.columns || [];
                              const key = `col_${cols.length + 1}`;
                              setDraftBlocks((prev) =>
                                prev.map((b, i) =>
                                  i === bIdx
                                    ? { ...b, columns: [...cols, { key, label: `Col ${cols.length + 1}`, fieldType: 'text' }] }
                                    : b
                                )
                              );
                            }}
                            className="px-2 py-1 rounded bg-sky-700 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            + Col
                          </button>
                        </div>
                      )}
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-200 dark:bg-slate-800">
                              {(blk.columns || []).map((c, ci) => (
                                <th key={c.key} className="border border-slate-300 dark:border-slate-700 px-1.5 py-1">
                                  <input
                                    type="text"
                                    disabled={!allowEditActive}
                                    value={c.label}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setDraftBlocks((prev) =>
                                        prev.map((b, i) =>
                                          i === bIdx
                                            ? { ...b, columns: (b.columns || []).map((cc, x) => (x === ci ? { ...cc, label: v } : cc)) }
                                            : b
                                        )
                                      );
                                    }}
                                    className="w-full bg-transparent font-bold outline-none"
                                  />
                                </th>
                              ))}
                              {allowEditActive && <th className="w-7" />}
                            </tr>
                          </thead>
                          <tbody>
                            {(blk.rows || []).map((r, ri) => (
                              <tr key={ri}>
                                {(blk.columns || []).map((c) => (
                                  <td key={c.key} className="border border-slate-300 dark:border-slate-700 p-0.5">
                                    <input
                                      type="text"
                                      disabled={!allowEditActive}
                                      value={r[c.key] || ''}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setDraftBlocks((prev) =>
                                          prev.map((b, i) =>
                                            i === bIdx
                                              ? {
                                                  ...b,
                                                  rows: (b.rows || []).map((rr, x) => (x === ri ? { ...rr, [c.key]: v } : rr)),
                                                }
                                              : b
                                          )
                                        );
                                      }}
                                      className="w-full px-1 py-0.5 bg-transparent outline-none"
                                    />
                                  </td>
                                ))}
                                {allowEditActive && (
                                  <td className="text-center border border-slate-300 dark:border-slate-700">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftBlocks((prev) =>
                                          prev.map((b, i) =>
                                            i === bIdx ? { ...b, rows: (b.rows || []).filter((_, x) => x !== ri) } : b
                                          )
                                        )
                                      }
                                      className="text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {blk.kind === 'image_group' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          disabled={!allowEditActive}
                          value={blk.topic || ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            setDraftBlocks((prev) => prev.map((b, i) => (i === bIdx ? { ...b, topic: v } : b)));
                          }}
                          placeholder={t(lang, 'රූප මාතෘකාව (Topic)...', 'Image group topic...', 'தலைப்பு...')}
                          className="flex-1 px-2.5 py-1 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950/80 text-xs"
                        />
                        {allowEditActive && (
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-800 text-white text-[11px] font-semibold">
                            <ImagePlus className="w-3 h-3" /> Upload
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleBlockImageUpload(bIdx, e)} />
                          </label>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {(blk.images || []).map((im, ii) => (
                          <div key={im.id} className="relative rounded-lg border border-slate-200 overflow-hidden bg-slate-50 dark:bg-slate-900 p-1">
                            <img src={im.url} alt={im.caption || ''} className="w-full h-28 object-contain" />
                            {allowEditActive && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftBlocks((prev) =>
                                    prev.map((b, i) =>
                                      i === bIdx ? { ...b, images: (b.images || []).filter((_, x) => x !== ii) } : b
                                    )
                                  )
                                }
                                className="absolute top-1 right-1 p-1 rounded-full bg-rose-600 text-white cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Topic-Grouped Images & Maps */}
            <div className="space-y-3 pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15">
              <h4 className="text-xs font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                <span>{t(lang, `රූප, සිතියම් සහ ඡායාරූප (${draftImages.length}/20)`, `Images & Maps by Topic (${draftImages.length}/20)`, `படங்கள் & வரைபடங்கள் (${draftImages.length}/20)`)}</span>
              </h4>

              {allowEditActive && (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                  <input
                    type="text"
                    value={newImgTopic}
                    onChange={(e) => setNewImgTopic(e.target.value)}
                    placeholder={t(lang, 'මාතෘකාව (Topic)*', 'Topic heading*', 'தலைப்பு*')}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950/80"
                  />
                  <input
                    type="text"
                    value={newImgCaption}
                    onChange={(e) => setNewImgCaption(e.target.value)}
                    placeholder={t(lang, 'විස්තරය (Caption)', 'Caption', 'விளக்கம்')}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950/80"
                  />
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={newImgUrl}
                      onChange={(e) => setNewImgUrl(e.target.value)}
                      placeholder="Image URL..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950/80"
                    />
                    <button
                      type="button"
                      disabled={!newImgUrl.trim()}
                      onClick={handleAddImageUrl}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-semibold">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{t(lang, 'රූපයක් Upload', 'Upload Image', 'பதிவேற்று')}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleAddImageFile} />
                  </label>
                </div>
              )}

              {groupedImages.length > 0 && (
                <div className="space-y-3">
                  {groupedImages.map(([topic, items]) => (
                    <div key={topic} className="rounded-xl border border-emerald-900/12 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2">
                      <p className="text-[11px] font-extrabold text-emerald-900 dark:text-emerald-300">{topic}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {items.map((im) => (
                          <div key={im.id} className="relative rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 space-y-1">
                            <img src={im.url} alt={im.caption || topic} className="w-full max-h-56 object-contain rounded" />
                            <p className="text-[10px] text-center text-slate-600 dark:text-slate-300">{im.caption}</p>
                            {allowEditActive && (
                              <button
                                type="button"
                                onClick={() => setDraftImages((prev) => prev.filter((x) => x.id !== im.id))}
                                className="absolute top-2 right-2 p-1 rounded-full bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                                title="Delete image"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-emerald-900/10 dark:border-emerald-400/15">
              <div className="flex flex-wrap gap-2">
                {canCompileFull && currentResolved.isSaved && onDeleteChapter && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteDoc(true)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/60 border border-rose-300/60 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t(lang, '2025 මුල් තත්ත්වයට', 'Reset to Baseline', 'மீட்டமை')}</span>
                  </button>
                )}
                {canCompileFull && (draftStatus === 'submitted' || draftStatus === 'compiled') && (
                  <button
                    type="button"
                    onClick={() => {
                      setReturnReasonDraft('');
                      setShowReturnModal(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-400 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t(lang, 'සංශෝධනයට ආපසු යවන්න', 'Return to Officer', 'திருப்பி அனுப்பு')}</span>
                  </button>
                )}
              </div>

              {allowEditActive && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSaveCurrent('draft')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-emerald-950/80 border border-emerald-900/15 hover:bg-emerald-50 cursor-pointer"
                  >
                    {t(lang, 'කෙටුම්පත සුරකින්න', 'Save Draft', 'வரைவு')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSaveCurrent(canCompileFull ? draftStatus : 'submitted')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {canCompileFull
                        ? t(lang, 'සුරකින්න / යාවත්කාලීන', 'Save Section', 'சேமி')
                        : t(lang, 'ඉදිරිපත් කර අගුළු දමන්න', 'Submit & Lock', 'சமர்ப்பி & பூட்டு')}
                    </span>
                  </button>
                  {canCompileFull && currentResolved.isSaved && onSendChapterToDistrict && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSendChapterToDistrict(currentResolved.doc)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t(lang, 'දිස්ත්‍රික්කයට', 'To District', 'மாவட்டத்திற்கு')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Smart Complete Annual Administration Report Book View (Printable A4) */
        <div className="space-y-6">
          <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
            <p className="text-xs font-bold text-emerald-950 dark:text-emerald-50">
              {t(
                lang,
                `${selectedYear} සම්පූර්ණ වාර්ෂික පාලන වාර්තා ග්‍රන්ථය (කොටස් ${totalSections})`,
                `Complete ${selectedYear} Annual Administration Report (${totalSections} Sections)`,
                `${selectedYear} முழு அறிக்கை (${totalSections} பிரிவுகள்)`
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {canDsApproveBook && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDsQrApproveBook}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {t(
                      lang,
                      'DS/ADS QR අනුමැතිය ලබා දෙන්න',
                      'Approve Book with DS/ADS QR',
                      'DS/ADS QR அனுமதி'
                    )}
                  </span>
                </button>
              )}
              {canCompileFull && (
                <>
                  <button
                    type="button"
                    onClick={handleExportBookWord}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Word (.doc)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Print / Save A4 PDF', 'Print / Save A4 PDF', 'அச்சிடு / PDF')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-2xl p-8 sm:p-10 shadow-xl border border-emerald-900/15 print:shadow-none print:border-none print:p-2 space-y-10 max-w-[210mm] mx-auto">
            {/* Smart Executive Cover Page */}
            <div className="text-center border-4 border-double border-emerald-900 rounded-2xl p-10 bg-gradient-to-b from-emerald-50 via-white to-amber-50/40 space-y-4 break-after-page">
              <SriLankaEmblem className="w-24 h-24 mx-auto" />
              <p className="text-xs font-bold tracking-[0.22em] uppercase text-emerald-900">
                ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය
              </p>
              <div className="h-0.5 w-32 bg-amber-500 mx-auto" />
              <h1 className="text-2xl sm:text-3xl font-extrabold text-emerald-950">
                {officeName || 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය'}
              </h1>
              <p className="text-xl sm:text-2xl font-extrabold text-emerald-800 pt-2">
                වාර්ෂික පාලන වාර්තාව — {selectedYear}
              </p>
              <p className="text-xs font-semibold text-slate-600">
                Annual Administration Report · Matara Kadawathsathara Divisional Secretariat
              </p>
              <div className="inline-flex flex-wrap justify-center gap-3 pt-4 text-[11px] font-bold">
                <span className="px-3 py-1 rounded-lg bg-emerald-900 text-white">{totalSections} Sections</span>
                <span className="px-3 py-1 rounded-lg bg-emerald-100 text-emerald-950 border border-emerald-300">
                  {completedCount}/{totalSections} Submitted
                </span>
                <span className="px-3 py-1 rounded-lg bg-amber-100 text-amber-950 border border-amber-300">
                  {bookApproval ? 'DS/ADS QR Approved' : 'Draft / Compilation Edition'}
                </span>
              </div>
              {bookApproval && (
                <div className="pt-4 text-[11px] text-emerald-900">
                  <p className="font-bold">{bookApproval.approvedByName} — {bookApproval.approvedByDesignation}</p>
                  <p className="font-mono-tabular text-[10px]">QR Code: {bookApproval.qrVerifyCode} · {bookApproval.approvedAt.slice(0, 10)}</p>
                </div>
              )}
            </div>

            {/* Auto-Updating Table of Contents */}
            <div className="space-y-3 border-b-2 border-emerald-900 pb-8 break-after-page">
              <div className="flex items-baseline justify-between border-b border-emerald-900/30 pb-2">
                <h2 className="text-lg font-extrabold text-emerald-950">
                  පටුන (Table of Contents — {totalSections} Sections)
                </h2>
                <span className="text-[10px] font-mono-tabular text-slate-500">Auto-updated</span>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {tocWithPages.map(({ def, doc: chDoc, startPage }, idx) => {
                  const prevGroup = idx > 0 ? tocWithPages[idx - 1].def.groupLabelSi : null;
                  return (
                    <React.Fragment key={def.chapterNo}>
                      {def.groupLabelSi && def.groupLabelSi !== prevGroup && (
                        <p className="pt-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50/60 px-2">
                          {def.groupLabelSi}
                        </p>
                      )}
                      <a
                        href={`#report-sec-${def.chapterNo}`}
                        className="flex items-center justify-between gap-2 py-1.5 px-2 hover:bg-slate-50"
                      >
                        <span className="font-semibold truncate">
                          <span className="font-mono-tabular mr-2 text-emerald-800">{def.chapterNo}.</span>
                          {chDoc.chapterTitle}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
                          {chDoc.rows?.length || 0}r {(chDoc.images?.length || 0) > 0 ? `· ${chDoc.images?.length}i` : ''} &nbsp;·&nbsp; <strong>p.{startPage}</strong>
                        </span>
                      </a>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* All 47 Sections */}
            <div className="space-y-10">
              {resolvedChapters.map(({ doc: chDoc }) => {
                const cols = chDoc.columns || [];
                const imgMap = new Map<string, AdminReportImageItem[]>();
                (chDoc.images || []).forEach((im) => {
                  const k = (im.topic || 'රූප / සිතියම්').trim();
                  const arr = imgMap.get(k) || [];
                  arr.push(im);
                  imgMap.set(k, arr);
                });
                return (
                  <section id={`report-sec-${chDoc.chapterNo}`} key={chDoc.chapterNo} className="space-y-3 break-inside-avoid-page">
                    <div className="border-b-2 border-emerald-800 pb-1.5 flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-emerald-950">
                        {chDoc.chapterNo}. {chDoc.chapterTitle}
                      </h3>
                      <span className="text-[10px] text-slate-600 shrink-0">{chDoc.divisionName}</span>
                    </div>

                    {chDoc.narrativeText && (
                      <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap bg-slate-50 p-3 rounded-lg border-l-4 border-emerald-700">
                        {chDoc.narrativeText}
                      </p>
                    )}

                    {cols.length > 0 && chDoc.rows && chDoc.rows.length > 0 && (
                      <table className="w-full border-collapse text-[10px]">
                        <thead>
                          <tr className="bg-emerald-900 text-white">
                            {cols.map((c) => (
                              <th key={c.key} className="border border-emerald-950 px-2 py-1 text-left">{c.label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {chDoc.rows.map((r, rIdx) => (
                            <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50' : ''}>
                              {cols.map((c) => (
                                <td key={c.key} className="border border-slate-300 px-2 py-1 align-top">
                                  {r[c.key] ?? r[c.label] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {(chDoc.blocks || []).map((blk) => (
                      <div key={blk.id} className="space-y-2 pt-1">
                        {blk.heading && <h4 className="text-xs font-bold text-emerald-900">{blk.heading}</h4>}
                        {blk.kind === 'text' && blk.text && (
                          <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap bg-slate-50 p-3 rounded-lg">{blk.text}</p>
                        )}
                        {blk.kind === 'table' && (blk.columns?.length || 0) > 0 && (
                          <table className="w-full border-collapse text-[10px]">
                            <thead>
                              <tr className="bg-emerald-800 text-white">
                                {(blk.columns || []).map((c) => (
                                  <th key={c.key} className="border border-emerald-950 px-2 py-1 text-left">{c.label}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {(blk.rows || []).map((r, ri) => (
                                <tr key={ri}>
                                  {(blk.columns || []).map((c) => (
                                    <td key={c.key} className="border border-slate-300 px-2 py-1">{r[c.key] || ''}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                        {blk.kind === 'image_group' && (
                          <div className="space-y-2">
                            {blk.topic && <p className="text-[11px] font-bold text-emerald-800">{blk.topic}</p>}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {(blk.images || []).map((im) => (
                                <figure key={im.id} className="border border-slate-200 rounded-lg p-2 text-center">
                                  <img src={im.url} alt={im.caption || ''} className="max-h-72 mx-auto object-contain" />
                                  {im.caption && <figcaption className="text-[10px] text-slate-600 mt-1">{im.caption}</figcaption>}
                                </figure>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    {Array.from(imgMap.entries()).map(([topic, items]) => (
                      <div key={topic} className="space-y-2 pt-2">
                        <h4 className="text-[11px] font-bold text-emerald-900">{topic}</h4>
                        <div className="grid grid-cols-1 gap-3">
                          {items.map((im) => (
                            <figure key={im.id} className="border border-slate-200 rounded-lg p-2 text-center break-inside-avoid">
                              <img src={im.url} alt={im.caption || topic} className="max-h-[420px] mx-auto object-contain" />
                              {im.caption && <figcaption className="text-[10px] text-slate-600 mt-1">{im.caption}</figcaption>}
                            </figure>
                          ))}
                        </div>
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>

            {/* Final Book DS / ADS QR Approval Stamp */}
            <div className="pt-6 border-t-2 border-emerald-900">
              <DigitalQrApprovalStamp
                verifyCode={bookApproval?.qrVerifyCode || `ARBOOK-${selectedYear}-${(identity.officeId || 'MATARA').slice(0, 8)}`}
                officeName={officeName || 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය'}
                officeId={identity.officeId}
                districtId={identity.districtId}
                docType="admin_report"
                docRef={`ANNUAL-REPORT/${selectedYear}`}
                docTitle={`Annual Administration Report ${selectedYear} (${totalSections} Sections)`}
                subjectName={officeName || 'Matara Divisional Secretariat'}
                approvedByName={bookApproval?.approvedByName || identity.staffProfile?.displayName || 'Divisional Secretary'}
                approvedByDesignation={bookApproval?.approvedByDesignation || identity.staffProfile?.designation || 'Divisional Secretariat'}
                summaryNote={
                  bookApproval
                    ? `QR-Approved Final Book (${totalSections} sections) on ${bookApproval.approvedAt.slice(0, 10)}`
                    : `Compilation Preview (${completedCount}/${totalSections} submitted — pending DS/ADS QR approval)`
                }
                lang={lang}
                compact
              />
            </div>
          </div>
        </div>
      )}

      {/* Return to Officer Reason Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 bg-emerald-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="glass-surface max-w-md w-full rounded-2xl p-5 space-y-3 shadow-2xl">
            <h4 className="font-bold text-sm text-emerald-950 dark:text-emerald-50">
              {t(lang, 'සංශෝධනය සඳහා නිලධාරියාට ආපසු යවන්න', 'Return Section for Revision', 'திருத்தத்திற்காக திருப்பு')}
            </h4>
            <textarea
              rows={3}
              maxLength={500}
              value={returnReasonDraft}
              onChange={(e) => setReturnReasonDraft(e.target.value)}
              placeholder={t(lang, 'ආපසු යවන හේතුව සඳහන් කරන්න...', 'Enter reason for revision...', 'காரணம்...')}
              className="w-full px-3 py-2 rounded-xl border border-emerald-900/20 bg-white dark:bg-emerald-950 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowReturnModal(false)} className="px-3.5 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 cursor-pointer">
                {t(lang, 'අවලංගු', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setShowReturnModal(false);
                  await handleSaveCurrent('returned', returnReasonDraft.trim() || 'කරුණාකර දත්ත පරීක්ෂා කර නැවත ඉදිරිපත් කරන්න.');
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
              >
                {t(lang, 'ආපසු යවන්න', 'Return Section', 'திருப்பு')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClearTable}
        lang={lang}
        title={t(lang, 'මෙම කොටසේ සම්පූර්ණ වගුව මකන්නද?', 'Delete Entire Table?', 'அட்டவணையை நீக்கவா?')}
        description={t(lang, 'වගුවේ සියලු පේළි ඉවත් කරනු ඇත. සුරැකීමෙන් පසු මෙය ස්ථිර වේ.', 'All rows will be cleared from this table.', 'அனைத்து வரிகளும் நீக்கப்படும்.')}
        confirmLabel={t(lang, 'වගුව මකන්න', 'Delete Table', 'நீக்கு')}
        cancelLabel={t(lang, 'අවලංගු', 'Cancel', 'ரத்து')}
        variant="danger"
        onCancel={() => setConfirmClearTable(false)}
        onConfirm={() => {
          setDraftRows([]);
          setConfirmClearTable(false);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteDoc}
        lang={lang}
        title={t(lang, 'මෙම කොටස 2025 මුල් ආකෘතියට යළි සකසන්නද?', 'Reset Section to 2025 Baseline?', 'மீட்டமைக்கவா?')}
        description={`${selectedYear} — ${currentResolved.doc.chapterTitle}`}
        confirmLabel={t(lang, 'යළි සකසන්න', 'Reset', 'மீட்டமை')}
        cancelLabel={t(lang, 'අවලංගු', 'Cancel', 'ரத்து')}
        variant="danger"
        loading={busy}
        onCancel={() => setConfirmDeleteDoc(false)}
        onConfirm={async () => {
          if (!onDeleteChapter) return;
          setBusy(true);
          try {
            await onDeleteChapter(currentResolved.doc.id);
            setConfirmDeleteDoc(false);
          } finally {
            setBusy(false);
          }
        }}
      />

      {canManageAccess && onUpdateStaff && (
        <ModuleAccessModal
          open={showAccessModal}
          onClose={() => setShowAccessModal(false)}
          scope="admin_report"
          moduleTitle={t(
            lang,
            `වාර්ෂික පාලන වාර්තාව (කොටස් 01–${totalSections})`,
            `Annual Administration Report (Sections 01–${totalSections})`,
            'வருடாந்த நிருவாக அறிக்கை'
          )}
          staffMembers={staffMembers}
          lang={lang}
          onUpdateStaff={onUpdateStaff}
        />
      )}
    </div>
  );
};
