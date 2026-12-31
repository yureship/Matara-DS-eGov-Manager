import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Columns3,
  Edit3,
  FileText,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AdminReportAssignedOfficer,
  AdminReportChapter,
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
import { ADMIN_REPORT_CHAPTERS_16 } from '../utils/dsGovernanceTemplates';
import { DS_DIVISIONS } from '../utils/sriLankaUtils';
import { getFeedbackTasksForBranch } from '../data/branchFeedbackTasks';
import {
  buildAdminReportAutoFill,
  computeProgressPeriodMetrics,
} from '../utils/autoFillAndAiHelpers';
import {
  exportAdminReportBookWordDoc,
  parseUploadedExcelOrWordFile,
} from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';
import { SriLankaEmblem } from './SriLankaEmblem';
import { ConfirmDialog } from './ConfirmDialog';
import { DigitalQrApprovalStamp } from './DigitalQrApprovalStamp';
import { StaffUpdatePayload } from './BranchAccessManager';
import { ModuleAccessModal } from './ModuleAccessModal';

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
  onSaveChapter: (input: {
    reportYear: string;
    chapterNo: string;
    chapterTitle: string;
    divisionName: string;
    narrativeText: string;
    columns: SectionFieldDefinition[];
    rows: Array<Record<string, string>>;
    status: AdminReportStatus;
    assignedUid?: string;
    assignedName?: string;
    assignedUids?: string[];
    assignedOfficers?: AdminReportAssignedOfficer[];
    finalApprovedBy?: string;
  }) => Promise<string>;
  onDeleteChapter?: (id: string) => Promise<void>;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload & { adminReportChapters?: string[] }) => Promise<void>;
}

const REPORT_YEARS = ['2024', '2025', '2026', '2027'];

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
    si: 'ඉදිරිපත් කළ',
    en: 'Submitted',
    ta: 'சமர்ப்பிக்கப்பட்டது',
    badge: 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-900/60 dark:text-sky-100 dark:border-sky-600',
  },
  compiled: {
    si: 'සම්පාදිත',
    en: 'Compiled',
    ta: 'தொகுக்கப்பட்டது',
    badge: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/60 dark:text-amber-100 dark:border-amber-600',
  },
  final: {
    si: 'අවසන් ප්‍රකාශිත',
    en: 'Final Book',
    ta: 'இறுதி நூல்',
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

function staffMatchesDivisionLabel(staff: StaffMember, divisionLabel: string): boolean {
  const target = (divisionLabel || '').trim().toLowerCase();
  if (!target || target.includes('සියලුම') || target.includes('all branches')) {
    return true;
  }

  const staffDiv = (staff.staffDivision || '').trim().toLowerCase();
  const branches = Array.isArray(staff.assignedBranches) ? staff.assignedBranches : [];
  const sections = Array.isArray(staff.assignedSections) ? staff.assignedSections : [];

  if (staffDiv && (staffDiv === target || staffDiv.includes(target) || target.includes(staffDiv))) {
    return true;
  }

  const baseSinhala = target.split('(')[0].replace(/අංශය/g, '').trim();
  if (baseSinhala.length >= 3 && staffDiv.includes(baseSinhala)) {
    return true;
  }

  if (target.includes('ආයතන') || target.includes('establish')) {
    return branches.includes('B01') || staffDiv.includes('ආයතන') || staffDiv.includes('establish');
  }
  if (target.includes('පාලන') || target.includes('admin')) {
    return branches.includes('B02') || staffDiv.includes('පාලන') || staffDiv.includes('admin');
  }
  if (target.includes('ගිණුම්') || target.includes('account') || target.includes('මුදල්') || target.includes('ප්‍රසම්පාදන')) {
    return branches.includes('B03') || staffDiv.includes('ගිණුම්') || staffDiv.includes('account');
  }
  if (target.includes('රෙජිස්ට්‍රාර්') || target.includes('regist')) {
    return branches.includes('B04') || staffDiv.includes('රෙජිස්ට්‍රාර්') || staffDiv.includes('regist');
  }
  if (target.includes('සමෘද්ධි') || target.includes('samurdhi')) {
    return branches.includes('B05') || staffDiv.includes('සමෘද්ධි') || staffDiv.includes('samurdhi');
  }
  if (target.includes('ඉඩම්') || target.includes('land')) {
    return branches.includes('B06') || staffDiv.includes('ඉඩම්') || staffDiv.includes('land');
  }
  if (target.includes('සංවර්ධන') || target.includes('සැලසුම්') || target.includes('develop') || target.includes('plan')) {
    return (
      branches.includes('B07') ||
      staffDiv.includes('සංවර්ධන') ||
      staffDiv.includes('සැලසුම්') ||
      staffDiv.includes('develop') ||
      staffDiv.includes('plan')
    );
  }
  if (target.includes('ග්‍රාම') || target.includes('grama') || target.includes('gn')) {
    return branches.includes('B08') || staffDiv.includes('ග්‍රාම') || staffDiv.includes('grama');
  }
  if (
    target.includes('සමාජ') ||
    target.includes('social') ||
    target.includes('වැඩිහිටි') ||
    target.includes('නිවාස') ||
    target.includes('ළමා') ||
    target.includes('කාන්තා') ||
    target.includes('ව්‍යාපාර') ||
    target.includes('සංස්කෘතික')
  ) {
    return (
      staffDiv.includes('සමාජ') ||
      staffDiv.includes('social') ||
      (branches.length === 0 && sections.length > 0)
    );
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
  const [showAccessModal, setShowAccessModal] = useState(false);
  const canManageAccess = Boolean((identity.isSystemAdmin || identity.isSuperAdmin) && onUpdateStaff);

  const canCompileFull =
    identity.isExecutiveOversight || Boolean(identity.staffProfile?.canCompileAdminReport);

  const canEditChapter = (chapNo: string, docObj?: AdminReportChapter): boolean => {
    if (canCompileFull) return true;
    const assigned = identity.staffProfile?.adminReportChapters || [];
    if (assigned.includes(chapNo)) return true;
    if (docObj?.assignedUids?.includes(currentUserUid)) return true;
    if (docObj?.assignedUid === currentUserUid) return true;
    return false;
  };

  const periodMetrics = useMemo(
    () => computeProgressPeriodMetrics(officerProgress, governancePlans, selectedYear),
    [officerProgress, governancePlans, selectedYear]
  );

  // Resolve active year chapters (saved doc OR starter definition)
  const resolvedChapters = useMemo(() => {
    const savedByNo = new Map<string, AdminReportChapter>();
    chapters
      .filter((c) => c.reportYear === selectedYear)
      .forEach((c) => savedByNo.set(c.chapterNo, c));

    return ADMIN_REPORT_CHAPTERS_16.map((def) => {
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
        status: 'draft',
        updatedByUid: '',
        updatedByName: '-',
        updatedByDesignation: '-',
      };
      return { def, doc: fallback, isSaved: false };
    });
  }, [chapters, selectedYear, lang]);

  const completedCount = useMemo(
    () =>
      resolvedChapters.filter(
        (c) => c.isSaved && (c.doc.status === 'submitted' || c.doc.status === 'compiled' || c.doc.status === 'final')
      ).length,
    [resolvedChapters]
  );

  const currentResolved = useMemo(
    () => resolvedChapters.find((c) => c.def.chapterNo === activeChapNo) || resolvedChapters[0],
    [resolvedChapters, activeChapNo]
  );

  // Editable draft states synced when activeChapNo or year changes
  const [draftTitle, setDraftTitle] = useState(currentResolved.doc.chapterTitle);
  const [draftDivision, setDraftDivision] = useState(currentResolved.doc.divisionName);
  const [draftNarrative, setDraftNarrative] = useState(currentResolved.doc.narrativeText);
  const [draftColumns, setDraftColumns] = useState<SectionFieldDefinition[]>(currentResolved.doc.columns);
  const [draftRows, setDraftRows] = useState<Array<Record<string, string>>>(currentResolved.doc.rows);
  const [draftStatus, setDraftStatus] = useState<AdminReportStatus>(currentResolved.doc.status);
  const [draftAssignedOfficers, setDraftAssignedOfficers] = useState<AdminReportAssignedOfficer[]>(() => {
    if (currentResolved.doc.assignedOfficers?.length) return currentResolved.doc.assignedOfficers;
    if (currentResolved.doc.assignedUid) {
      return [{ uid: currentResolved.doc.assignedUid, name: currentResolved.doc.assignedName || 'Officer' }];
    }
    return [];
  });
  const [pickOfficerUid, setPickOfficerUid] = useState('');
  const [pickSubPart, setPickSubPart] = useState('');
  const [officerSearchQuery, setOfficerSearchQuery] = useState('');
  const [showAllDivisionOfficers, setShowAllDivisionOfficers] = useState(false);

  const divisionDropdownOptions = useMemo(() => {
    const set = new Set<string>();
    DS_DIVISIONS.forEach((d) => set.add(d));
    ADMIN_REPORT_CHAPTERS_16.forEach((c) => {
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
      if (!showAllDivisionOfficers && !staffMatchesDivisionLabel(s, draftDivision)) {
        return false;
      }
      if (officerSearchQuery.trim()) {
        const q = officerSearchQuery.trim().toLowerCase();
        const nicMatch = (s.nic || '').toLowerCase().includes(q);
        const nameMatch = (s.displayName || '').toLowerCase().includes(q);
        const desigMatch = (s.designation || '').toLowerCase().includes(q);
        const divMatch = (s.staffDivision || '').toLowerCase().includes(q);
        return nicMatch || nameMatch || desigMatch || divMatch;
      }
      return true;
    });
  }, [staffMembers, draftDivision, showAllDivisionOfficers, officerSearchQuery]);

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
    setToast(null);
  }, [currentResolved]);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showColsPanel, setShowColsPanel] = useState(false);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColType, setNewColType] = useState<'text' | 'number' | 'date'>('text');

  // Row edit/add state
  const [editingRowIdx, setEditingRowIdx] = useState<number | null>(null);
  const [rowForm, setRowForm] = useState<Record<string, string>>({});
  const [showRowModal, setShowRowModal] = useState(false);

  // Confirm reset chapter
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(false);

  const allowEditActive = canEditChapter(activeChapNo, currentResolved.doc);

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
    if (result.rows.length > 0) {
      setDraftRows(result.rows.slice(0, 120));
    }
    setToast({
      type: 'ok',
      text: t(
        lang,
        `පද්ධති දත්ත වලින් පේළි ${result.sourceCount}ක් සහ වාර්ෂික/කාර්තු සාරාංශය ස්වයංක්‍රීයව පුරවන ලදී. අවශ්‍ය පරිදි Edit/Delete කර සුරකින්න.`,
        `Auto-filled ${result.sourceCount} row(s) and Annual/Quarterly narrative from live app data. Edit/delete as needed and Save.`,
        `கணினி தரவுகளிலிருந்து ${result.sourceCount} வரிகள் நிரப்பப்பட்டன.`
      ),
    });
  };

  const handleSaveCurrent = async (overrideStatus?: AdminReportStatus) => {
    if (!allowEditActive) return;
    setBusy(true);
    setToast(null);
    try {
      let targetStatus = overrideStatus || draftStatus;
      if (!canCompileFull && (targetStatus === 'compiled' || targetStatus === 'final')) {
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
        status: targetStatus,
        assignedUid: primaryOfficer?.uid || '',
        assignedName:
          draftAssignedOfficers.length > 0
            ? draftAssignedOfficers.map((o) => (o.subPart ? `${o.name} (${o.subPart})` : o.name)).join(', ').slice(0, 150)
            : '',
        assignedUids,
        assignedOfficers: draftAssignedOfficers,
        finalApprovedBy:
          targetStatus === 'final'
            ? identity.staffProfile?.displayName || 'Authorized Compiler'
            : currentResolved.doc.finalApprovedBy || '',
      });

      // Keep staff/{uid}.adminReportChapters synced when admin saves assignments
      if (onUpdateStaff) {
        for (const uid of assignedUids) {
          const st = staffMembers.find((m) => m.uid === uid);
          if (st && !(st.adminReportChapters || []).includes(activeChapNo)) {
            await onUpdateStaff(uid, {
              adminReportChapters: Array.from(new Set([...(st.adminReportChapters || []), activeChapNo])).slice(0, 16),
            }).catch(() => {});
          }
        }
      }

      setDraftStatus(targetStatus);
      setToast({
        type: 'ok',
        text: t(
          lang,
          `පරිච්ඡේදය ${activeChapNo} (${selectedYear}) සුරකින ලදී.`,
          `Chapter ${activeChapNo} (${selectedYear}) saved successfully.`,
          `அத்தியாயம் ${activeChapNo} (${selectedYear}) சேமிக்கப்பட்டது.`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save chapter.',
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
        if (mappedCols.length > 0) {
          setDraftColumns(mappedCols);
        }
        setDraftRows(mappedRows);
      }
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${file.name} ගොනුවෙන් වාර්තා දත්ත (${Math.min(parsed.rows.length, 120)} පේළි) ලබා ගන්නා ලදී. "සුරකින්න" ක්ලික් කරන්න.`,
          `Loaded ${Math.min(parsed.rows.length, 120)} table rows and text from ${file.name}. Click Save to persist.`,
          `${file.name} இலிருந்து தரவு ஏற்றப்பட்டது. சேமிக்கவும்.`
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

  const handleFinalizeEntireBook = async () => {
    if (!canCompileFull) return;
    setBusy(true);
    setToast(null);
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
          status: 'final',
          assignedUid: item.doc.assignedUid || '',
          assignedName: item.doc.assignedName || '',
          assignedUids: item.doc.assignedUids || [],
          assignedOfficers: item.doc.assignedOfficers || [],
          finalApprovedBy: identity.staffProfile?.displayName || 'Authorized Compiler',
        });
      }
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${selectedYear} සම්පූර්ණ වාර්ෂික පාලන වාර්තා ග්‍රන්ථය (පරිච්ඡේද 16) අවසන් ලෙස ප්‍රකාශයට පත් කරන ලදී!`,
          `Finalized all 16 chapters for the ${selectedYear} Annual Administration Report!`,
          `${selectedYear} வருடாந்த நிருவாக அறிக்கை இறுதி செய்யப்பட்டது!`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to finalize book.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportBookWord = () => {
    exportAdminReportBookWordDoc({
      filename: `MATARA_DS_Admin_Report_${selectedYear}.doc`,
      reportYear: selectedYear,
      officeTitle: 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය — MATARA DS e-GOV MANAGER',
      chapters: resolvedChapters.map((r) => r.doc),
      compiledBy: identity.staffProfile?.displayName || 'Authorized Compiler',
    });
  };

  const openAddRow = () => {
    if (draftRows.length >= 120) {
      setToast({
        type: 'err',
        text: t(lang, 'පරිච්ඡේදයක උපරිම වගු පේළි 120 කි.', 'Max 120 rows per chapter table.', 'அதிகபட்சம் 120 வரிகள்.'),
      });
      return;
    }
    setEditingRowIdx(null);
    const blank: Record<string, string> = {};
    draftColumns.forEach((c) => {
      blank[c.key] = '';
    });
    setRowForm(blank);
    setShowRowModal(true);
  };

  const openEditRow = (idx: number) => {
    setEditingRowIdx(idx);
    setRowForm({ ...(draftRows[idx] || {}) });
    setShowRowModal(true);
  };

  const saveRowModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRowIdx === null) {
      setDraftRows((prev) => [...prev, rowForm].slice(0, 120));
    } else {
      setDraftRows((prev) => prev.map((r, i) => (i === editingRowIdx ? rowForm : r)));
    }
    setShowRowModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Mode Controls (hidden when printing the Complete Book) */}
      <div className="glass-royal rounded-2xl p-5 text-white space-y-4 no-print">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200/90">
              MATARA DS e-GOV MANAGER · 16 CHAPTERS BOOK
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold">
              {t(
                lang,
                'වාර්ෂික පාලන වාර්තාව — පරිච්ඡේද 16 සම්පාදනය හා අවසන් ග්‍රන්ථය',
                'Annual Administration Report — 16-Chapter Collaborative Compiler',
                'வருடாந்த நிருவாக அறிக்கை — 16 அத்தியாயங்கள்'
              )}
            </h2>
            <p className="text-xs text-emerald-100/85 max-w-3xl">
              {t(
                lang,
                'එක් එක් පරිච්ඡේදයට අදාළ නිලධාරීන් වර්ෂය අනුව තම කොටස් යාවත්කාලීන කරන අතර, ප්‍රධාන සම්පාදක නිලධාරියා විසින් සියලුම කොටස් සංස්කරණය කර අවසන් වාර්තාව (A4 PDF / Word) මුද්‍රණය කරයි.',
                'Assigned chapter officers update their division report yearly; the Chief Compiler reviews all 16 chapters and publishes the complete Final A4 PDF & Word book.',
                'ஒவ்வொரு பிரிவு அதிகாரியும் தங்கள் அத்தியாயத்தைப் புதுப்பித்து முழு அறிக்கையை வெளியிடலாம்.'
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
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl bg-emerald-950/50 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('editor')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  viewMode === 'editor' ? 'bg-white text-emerald-950 font-bold' : 'text-emerald-100 hover:text-white'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t(lang, 'පරිච්ඡේද සංස්කරණය', 'Chapter Editor', 'அத்தியாயத் திருத்தி')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('book')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  viewMode === 'book' ? 'bg-white text-emerald-950 font-bold' : 'text-emerald-100 hover:text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t(lang, 'සම්පූර්ණ වාර්තා ග්‍රන්ථය & PDF', 'Full Book & PDF', 'முழு நூல் & PDF')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Compilation Progress Bar */}
        <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 flex-1 min-w-[220px]">
            <span className="font-semibold text-emerald-100">
              {t(lang, `${selectedYear} සම්පූර්ණ ප්‍රගතිය:`, `${selectedYear} Compilation Progress:`, `${selectedYear} முன்னேற்றம்:`)}
            </span>
            <div className="flex-1 max-w-xs h-2.5 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full bg-emerald-300 rounded-full transition-all"
                style={{ width: `${Math.round((completedCount / 16) * 100)}%` }}
              />
            </div>
            <span className="font-mono-tabular font-extrabold text-white">
              {completedCount} / 16
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageAccess && (
              <button
                type="button"
                onClick={() => setShowAccessModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t(lang, 'පරිච්ඡේද ප්‍රවේශය', 'Chapter Access', 'அத்தியாய அணுகல்')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportBookWord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 text-blue-950 font-semibold hover:bg-white cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{t(lang, 'සම්පූර්ණ Word ග්‍රන්ථය', 'Export Word Book', 'Word நூல்')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('book');
                setTimeout(() => window.print(), 150);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-emerald-950 font-bold hover:bg-amber-300 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t(lang, 'අවසන් වාර්තාව Print / PDF', 'Print Full Book (PDF)', 'அச்சிடு / PDF')}</span>
            </button>
          </div>
        </div>
        {/* Annual vs Quarterly Progress Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-white/15 text-[11px]">
          {(['ANNUAL', 'Q1', 'Q2', 'Q3', 'Q4'] as const).map((sc) => {
            const m = periodMetrics[sc];
            return (
              <div
                key={sc}
                className="rounded-xl px-2.5 py-2 bg-white/12 border border-white/20 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-emerald-100 truncate">
                    {sc === 'ANNUAL' ? t(lang, 'වාර්ෂික ප්‍රගතිය', 'Annual', 'வருடாந்தம்') : `${sc} කාර්තුව`}
                  </p>
                  <p className="text-[10px] text-white/80 font-mono-tabular">
                    {m.logsCount} logs · {m.planItemsCount} plans
                  </p>
                </div>
                <span className="font-mono-tabular font-extrabold text-sm text-amber-300 shrink-0">
                  {m.avgPercent}%
                </span>
              </div>
            );
          })}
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
          <button type="button" onClick={() => setToast(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {viewMode === 'editor' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          {/* Left 16 Chapter Cards */}
          <div className="lg:col-span-4 space-y-2 max-h-[75vh] overflow-y-auto pr-1">
            {resolvedChapters.map(({ def, doc: chDoc, isSaved }, idx) => {
              const active = def.chapterNo === activeChapNo;
              const canEditThis = canEditChapter(def.chapterNo, chDoc);
              const stMeta = REPORT_STATUS_META[chDoc.status] || REPORT_STATUS_META.draft;
              const grad = CHAPTER_CARD_GRADIENTS[idx % CHAPTER_CARD_GRADIENTS.length];
              const assignedCnt = chDoc.assignedOfficers?.length || (chDoc.assignedUid ? 1 : 0);
              return (
                <button
                  key={def.chapterNo}
                  type="button"
                  onClick={() => setActiveChapNo(def.chapterNo)}
                  className={`w-full text-left rounded-2xl p-3.5 border transition-all bg-gradient-to-br ${grad} ${
                    active ? 'ring-2 ring-emerald-900 dark:ring-emerald-400 shadow-md' : 'opacity-90 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-extrabold text-emerald-950 dark:text-emerald-50 leading-snug">
                      {lang === 'en' ? def.titleEn : lang === 'ta' ? def.titleTa : def.titleSi}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${stMeta.badge}`}>
                      {isSaved ? stMeta[lang] : t(lang, 'ආකෘති', 'Template', 'மாதிரி')}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-emerald-900/75 dark:text-emerald-200/80">
                    <span className="truncate">{chDoc.divisionName}</span>
                    <span className="font-mono-tabular shrink-0 ml-2">
                      {assignedCnt > 0 ? `${assignedCnt} off · ` : ''}
                      {chDoc.rows?.length || 0} rows {canEditThis ? '· Edit' : ''}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Active Chapter Editor */}
          <div className="lg:col-span-8 glass-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <div>
                <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {t(lang, `පරිච්ඡේදය ${activeChapNo} · ${selectedYear}`, `Chapter ${activeChapNo} · ${selectedYear}`, `அத்தியாயம் ${activeChapNo} · ${selectedYear}`)}
                </p>
                <h3 className="text-base font-extrabold text-emerald-950 dark:text-emerald-50">
                  {draftTitle}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {allowEditActive && (
                  <>
                    <button
                      type="button"
                      onClick={handleAutoFillChapter}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{t(lang, 'පද්ධති දත්ත වලින් Auto-Fill', 'Auto-Fill App Data', 'தரவுகளை நிரப்பு')}</span>
                    </button>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t(lang, 'Word / Excel Upload', 'Upload Word / Excel', 'Word / Excel பதிவேற்று')}</span>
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-emerald-950/80 border border-emerald-900/15 text-xs font-semibold"
                    >
                      <Columns3 className="w-3.5 h-3.5" />
                      <span>{t(lang, 'වගු තීරු', 'Columns', 'நெடுவரிசை')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {!allowEditActive && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300/70 px-4 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                {t(
                  lang,
                  'මෙම පරිච්ඡේදය නැරඹීමට හා මුද්‍රණයට ඔබට ප්‍රවේශය ඇත. සංස්කරණය සඳහා මෙම පරිච්ඡේදයට පත් කළ නිලධාරියාට හෝ ප්‍රධාන වාර්තා සම්පාදකට පමණක් අවසර ඇත.',
                  'Read-only preview. Only officers assigned to this chapter or the Chief Report Compiler may save edits.',
                  'பார்வை மட்டும். ஒதுக்கப்பட்ட அதிகாரிகள் மட்டுமே திருத்த முடியும்.'
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'පරිච්ඡේද මාතෘකාව', 'Chapter Title', 'அத்தியாயத் தலைப்பு')}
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
                  {t(lang, 'අදාළ අංශය (Division)', 'Division', 'பிரிவு')}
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
                    <option key={divOpt} value={divOpt}>
                      {divOpt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {t(lang, 'වාර්තා තත්ත්වය', 'Chapter Status', 'அத்தியாய நிலை')}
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
                      <option value="compiled">{REPORT_STATUS_META.compiled[lang]}</option>
                      <option value="final">{REPORT_STATUS_META.final[lang]}</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            {/* Multi-Officer & Sub-Part Assignment Card */}
            <div className="rounded-xl bg-purple-50/70 dark:bg-purple-950/35 border border-purple-300/70 dark:border-purple-700/60 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-purple-950 dark:text-purple-100 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-purple-700 dark:text-purple-300" />
                  <span>
                    {t(
                      lang,
                      `මෙම පරිච්ඡේදයේ කොටස් භාර නිලධාරීන් (${draftAssignedOfficers.length})`,
                      `Assigned Officers & Sub-Parts for Chapter ${activeChapNo} (${draftAssignedOfficers.length})`,
                      `அத்தியாயத்திற்கு நியமிக்கப்பட்ட அதிகாரிகள் (${draftAssignedOfficers.length})`
                    )}
                  </span>
                </p>
              </div>

              {draftAssignedOfficers.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {draftAssignedOfficers.map((off, idx) => (
                    <span
                      key={`${off.uid}-${off.subPart || ''}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-[11px] font-semibold text-purple-950 dark:text-purple-100"
                    >
                      <span>{off.name}</span>
                      {off.subPart && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/70 text-purple-800 dark:text-purple-200 text-[10px]">
                          {off.subPart}
                        </span>
                      )}
                      {canCompileFull && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftAssignedOfficers((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-600 hover:text-rose-800 ml-0.5 cursor-pointer"
                          title="Remove"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-purple-900/70 dark:text-purple-200/75">
                  {t(
                    lang,
                    'මෙම පරිච්ඡේදය හෝ එහි උප කොටස් සඳහා නිලධාරීන් එක් කර නොමැත.',
                    'No officers assigned specifically to this chapter yet.',
                    'இன்னும் அதிகாரிகள் நியமிக்கப்படவில்லை.'
                  )}
                </p>
              )}

              {canCompileFull && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-purple-900 dark:text-purple-200">
                      {showAllDivisionOfficers
                        ? t(lang, `සියලුම අංශ නිලධාරීන් (${eligibleOfficersForChapter.length})`, `All Divisions (${eligibleOfficersForChapter.length})`, `அனைத்துப் பிரிவுகளும் (${eligibleOfficersForChapter.length})`)
                        : t(lang, `අංශය අනුව පෙරූ නිලධාරීන්: ${draftDivision} (${eligibleOfficersForChapter.length})`, `Filtered by Division: ${draftDivision} (${eligibleOfficersForChapter.length})`, `பிரிவு: ${draftDivision} (${eligibleOfficersForChapter.length})`)}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-purple-900 dark:text-purple-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showAllDivisionOfficers}
                        onChange={(e) => setShowAllDivisionOfficers(e.target.checked)}
                        className="rounded accent-purple-700"
                      />
                      <span>{t(lang, 'වෙනත් අංශද පෙන්වන්න', 'Include Other Divisions', 'பிற பிரிவுகளையும் காட்டு')}</span>
                    </label>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-purple-600 dark:text-purple-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={officerSearchQuery}
                      onChange={(e) => setOfficerSearchQuery(e.target.value)}
                      placeholder={t(
                        lang,
                        'නිලධාරීන් සෙවීම (නම, තනතුර හෝ NIC)...',
                        'Search officers by name, designation or NIC...',
                        'பெயர், பதவி அல்லது NIC மூலம் தேடுக...'
                      )}
                      className="w-full glass-input pl-8 pr-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pickOfficerUid}
                      onChange={(e) => setPickOfficerUid(e.target.value)}
                      className="flex-1 min-w-[170px] px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="">
                        {eligibleOfficersForChapter.length === 0
                          ? t(lang, 'මෙම අංශයේ නිලධාරීන් හමු නොවීය', 'No officers matched in this division', 'அதிகாரிகள் இல்லை')
                          : t(lang, 'නිලධාරියෙකු තෝරන්න...', 'Select Officer...', 'அதிகாரியைத் தேர்ந்தெடு...')}
                      </option>
                      {eligibleOfficersForChapter.map((s) => (
                        <option key={s.uid} value={s.uid}>
                          {s.displayName} ({s.designation} {s.nic ? `· NIC: ${s.nic}` : ''})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={pickSubPart}
                      onChange={(e) => setPickSubPart(e.target.value)}
                      list="social-27-subjects-list"
                      placeholder={t(
                        lang,
                        'උප කොටස / විෂය (සමාජ සේවා විෂයයන් 27 න් තෝරන්න)',
                        'Sub-part / Select from 27 Social Services subjects',
                        'துணைப்பகுதி / 27 சமூக சேவை விடயங்கள்'
                      )}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-white dark:bg-slate-900 text-xs"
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{t(lang, 'නිලධාරියා එක් කරන්න', 'Assign Officer', 'நியமி')}</span>
                    </button>
                  </div>
                  {(draftDivision.toLowerCase().includes('social') || draftDivision.includes('සමාජ')) && (
                    <div className="pt-1.5">
                      <p className="text-[11px] font-bold text-purple-900 dark:text-purple-200 mb-1.5">
                        {t(
                          lang,
                          'සමාජ සේවා විෂයයන් 27 (එක් විෂයයකට නිලධාරීන් කිහිප දෙනෙකු පැවරිය හැක):',
                          'Social Services 27 Subject Sections (Click a subject to assign multiple officers):',
                          'சமூக சேவை 27 விடயப் பிரிவுகள்:'
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                        {getFeedbackTasksForBranch('SOCIAL', lang).map((sub) => {
                          const assignedCount = draftAssignedOfficers.filter(
                            (o) => (o.subPart || '').trim() === sub.label.trim()
                          ).length;
                          const isSelected = pickSubPart.trim() === sub.label.trim();
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => setPickSubPart(sub.label)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-purple-700 text-white border-purple-700'
                                  : assignedCount > 0
                                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {sub.label}
                              {assignedCount > 0 ? ` (${assignedCount})` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Narrative Editor */}
            <div>
              <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                {t(lang, 'විස්තරාත්මක වාර්තාව / සාරාංශය (Narrative Text)', 'Chapter Narrative / Summary Text', 'அத்தியாய விளக்க உரை')}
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
              <div className="rounded-xl bg-emerald-950/5 dark:bg-emerald-900/35 border border-emerald-900/15 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-emerald-950 dark:text-emerald-50">
                  {t(lang, 'වගු තීරු සංස්කරණය', 'Customize Chapter Table Columns', 'அட்டவணை நெடுவரிசைகள்')}
                </p>
                <div className="space-y-1.5">
                  {draftColumns.map((c, idx) => (
                    <div key={`${c.key}_${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={c.label}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDraftColumns((prev) =>
                            prev.map((col, i) => (i === idx ? { ...col, label: v } : col))
                          );
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950 text-xs"
                      />
                      <button
                        type="button"
                        disabled={draftColumns.length <= 1}
                        onClick={() => setDraftColumns((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg disabled:opacity-35"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newColLabel}
                    onChange={(e) => setNewColLabel(e.target.value)}
                    placeholder={t(lang, 'නව තීරුව...', 'New column label...', 'புதிய நெடுவரிசை...')}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white dark:bg-emerald-950 text-xs"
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
                      setDraftColumns((prev) => [
                        ...prev,
                        {
                          key: slugColKey(newColLabel, prev.length),
                          label: newColLabel.trim(),
                          fieldType: newColType,
                          isCustom: true,
                        },
                      ]);
                      setNewColLabel('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5 inline" /> Add
                  </button>
                </div>
              </div>
            )}

            {/* Table Rows */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-950 dark:text-emerald-50">
                  {t(lang, `වගු දත්ත (${draftRows.length}/120)`, `Chapter Data Table (${draftRows.length}/120)`, `அட்டவணை தரவு (${draftRows.length}/120)`)}
                </span>
                {allowEditActive && (
                  <button
                    type="button"
                    onClick={openAddRow}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t(lang, 'පේළියක් එක් කරන්න', 'Add Table Row', 'வரிசை சேர்')}</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-emerald-900/12 dark:border-emerald-400/15 max-h-72">
                {draftRows.length === 0 ? (
                  <p className="p-6 text-center text-xs text-emerald-900/65 dark:text-emerald-200/70">
                    {t(lang, 'තවමත් වගු දත්ත නොමැත. "පේළියක් එක් කරන්න" හෝ "Word/Excel Upload" භාවිතා කරන්න.', 'No table rows yet.', 'அட்டவணை தரவு இல்லை.')}
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-emerald-950/5 dark:bg-emerald-900/35 border-b border-emerald-900/10">
                        <th className="py-2 px-2.5">#</th>
                        {draftColumns.map((col) => (
                          <th key={col.key} className="py-2 px-2.5 font-bold">
                            {col.label}
                          </th>
                        ))}
                        {allowEditActive && <th className="py-2 px-2.5 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-900/8">
                      {draftRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-900/20">
                          <td className="py-2 px-2.5 font-mono-tabular text-emerald-900/60">{rIdx + 1}</td>
                          {draftColumns.map((col) => (
                            <td key={col.key} className="py-2 px-2.5 max-w-[200px] truncate">
                              {row[col.key] ?? row[col.label] ?? ''}
                            </td>
                          ))}
                          {allowEditActive && (
                            <td className="py-2 px-2.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditRow(rIdx)}
                                className="p-1 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 rounded"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDraftRows((prev) => prev.filter((_, i) => i !== rIdx))}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded ml-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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

            {/* Footer Save Actions */}
            {allowEditActive && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-emerald-900/10 dark:border-emerald-400/15">
                {canCompileFull && currentResolved.isSaved && onDeleteChapter ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteDoc(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/60 border border-rose-300/60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t(lang, 'පරිච්ඡේදය මුල් තත්ත්වයට යළි සකසන්න', 'Reset Chapter', 'அத்தியாயத்தை மீட்டமை')}</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSaveCurrent('draft')}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-emerald-950/80 border border-emerald-900/15 text-emerald-950 dark:text-emerald-100 hover:bg-emerald-50"
                  >
                    {t(lang, 'කෙටුම්පත සුරකින්න', 'Save Draft', 'வரைவைச் சேமி')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleSaveCurrent(canCompileFull ? draftStatus : 'submitted')
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {canCompileFull
                        ? t(lang, 'පරිච්ඡේදය සුරකින්න / අනුමත කරන්න', 'Save & Update Chapter', 'சேமி & புதுப்பி')
                        : t(lang, 'වාර්තාව ඉදිරිපත් කරන්න (Submit)', 'Submit Chapter', 'அத்தியாயத்தைச் சமர்ப்பி')}
                    </span>
                  </button>
                  {canCompileFull && currentResolved.isSaved && onSendChapterToDistrict && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onSendChapterToDistrict(currentResolved.doc)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t(lang, 'දිස්ත්‍රික්කයට යවන්න', 'Send to District', 'மாவட்டத்திற்கு அனுப்பு')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {currentResolved.isSaved && (currentResolved.doc.status === 'compiled' || currentResolved.doc.status === 'final') && (
              <div className="pt-2">
                <DigitalQrApprovalStamp
                  verifyCode={`AR${selectedYear}-C${activeChapNo}`}
                  officeName={officeName || 'Matara Divisional Secretariat'}
                  officeId={identity.officeId}
                  districtId={identity.districtId}
                  docType="admin_report"
                  docRef={`AR/${selectedYear}/CH-${activeChapNo}`}
                  docTitle={`Admin Report Ch ${activeChapNo}: ${currentResolved.doc.chapterTitle}`}
                  subjectName={currentResolved.doc.divisionName}
                  approvedByName={currentResolved.doc.finalApprovedBy || identity.staffProfile?.displayName || 'Authorized Compiler'}
                  approvedByDesignation={identity.staffProfile?.designation || 'Divisional Secretariat'}
                  summaryNote={`${currentResolved.doc.rows?.length || 0} table rows · ${currentResolved.doc.status.toUpperCase()}`}
                  lang={lang}
                  compact
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Complete Annual Administration Report Book View (Printable A4) */
        <div className="space-y-6">
          <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
            <p className="text-xs font-bold text-emerald-950 dark:text-emerald-50">
              {t(
                lang,
                `${selectedYear} සම්පූර්ණ වාර්ෂික පාලන වාර්තාව — පරිච්ඡේද 16 පූර්ණ දසුන`,
                `Complete ${selectedYear} Annual Administration Report (All 16 Chapters)`,
                `${selectedYear} முழு வருடாந்த நிருவாக அறிக்கை`
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {canCompileFull && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleFinalizeEntireBook}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {t(
                      lang,
                      'සම්පූර්ණ වාර්තාව අවසන් ලෙස ප්‍රකාශයට පත් කරන්න (Finalize Book)',
                      'Finalize Complete Report Book',
                      'முழு அறிக்கையை இறுதி செய்'
                    )}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportBookWord}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Word (.doc)</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t(lang, 'Print / Save A4 PDF', 'Print / Save A4 PDF', 'அச்சிடு / PDF')}</span>
              </button>
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-2xl p-8 sm:p-10 shadow-xl border border-emerald-900/15 print:shadow-none print:border-none print:p-2 space-y-8 max-w-[210mm] mx-auto">
            {/* Cover Header */}
            <div className="text-center border-2 border-emerald-900 rounded-2xl p-8 bg-emerald-50/40 space-y-3">
              <SriLankaEmblem className="w-20 h-20 mx-auto" />
              <p className="text-xs font-bold tracking-widest uppercase text-emerald-900">
                ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය · MATARA DS e-GOV MANAGER
              </p>
              <h1 className="text-2xl font-extrabold text-emerald-950">
                මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය
              </h1>
              <p className="text-xl font-extrabold text-emerald-800">
                වාර්ෂික පාලන වාර්තාව — {selectedYear}
              </p>
              <p className="text-xs text-slate-600">
                Annual Administration Report · Matara Kadawathsathara Divisional Secretariat
              </p>
            </div>

            {/* Table of Contents */}
            <div className="space-y-2 border-b-2 border-emerald-900 pb-6">
              <h2 className="text-base font-extrabold text-emerald-950">
                පටුන (Table of Contents — 16 Chapters)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                {resolvedChapters.map(({ doc: chDoc }) => (
                  <div key={chDoc.chapterNo} className="flex items-center justify-between gap-2 py-1 border-b border-slate-200">
                    <span className="font-semibold truncate">{chDoc.chapterTitle}</span>
                    <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
                      {chDoc.rows?.length || 0} rows
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* All 16 Chapters */}
            <div className="space-y-8">
              {resolvedChapters.map(({ doc: chDoc }) => {
                const cols = chDoc.columns || [];
                return (
                  <section key={chDoc.chapterNo} className="space-y-3 break-inside-avoid-page">
                    <div className="border-b border-emerald-700 pb-1.5 flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-emerald-950">
                        {chDoc.chapterTitle}
                      </h3>
                      <span className="text-[10px] text-slate-600 shrink-0">
                        {chDoc.divisionName}
                      </span>
                    </div>

                    {chDoc.narrativeText && (
                      <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap bg-slate-50 p-3 rounded-lg border border-emerald-200">
                        {chDoc.narrativeText}
                      </p>
                    )}

                    {cols.length > 0 && chDoc.rows && chDoc.rows.length > 0 ? (
                      <table className="w-full border-collapse text-[10px]">
                        <thead>
                          <tr className="bg-emerald-900 text-white">
                            {cols.map((c) => (
                              <th key={c.key} className="border border-emerald-950 px-2 py-1.5 text-left">
                                {c.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {chDoc.rows.map((r, rIdx) => (
                            <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50' : ''}>
                              {cols.map((c) => (
                                <td key={c.key} className="border border-slate-300 px-2 py-1.5 align-top">
                                  {r[c.key] ?? r[c.label] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-[11px] italic text-slate-500">
                        {t(lang, 'වගු දත්ත ඇතුළත් කර නොමැත.', 'No table rows recorded.', 'அட்டவணை தரவு இல்லை.')}
                      </p>
                    )}
                  </section>
                );
              })}
            </div>

            <div className="pt-4">
              <DigitalQrApprovalStamp
                verifyCode={`ARBOOK-${selectedYear}-${(identity.officeId || 'MATARA').slice(0, 8)}`}
                officeName={officeName || 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය'}
                officeId={identity.officeId}
                districtId={identity.districtId}
                docType="admin_report"
                docRef={`ANNUAL-REPORT/${selectedYear}`}
                docTitle={`Annual Administration Report ${selectedYear} (16 Chapters)`}
                subjectName={officeName || 'Matara Divisional Secretariat'}
                approvedByName={identity.staffProfile?.displayName || 'Divisional Secretary'}
                approvedByDesignation={identity.staffProfile?.designation || 'Divisional Secretariat'}
                summaryNote={`Compiled ${resolvedChapters.length} chapters for ${selectedYear}`}
                lang={lang}
                compact
              />
            </div>
          </div>
        </div>
      )}

      {/* Table Row Add/Edit Modal */}
      {showRowModal && (
        <div className="fixed inset-0 z-50 bg-emerald-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={saveRowModal}
            className="glass-surface max-w-lg w-full rounded-2xl p-6 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-emerald-900/10 pb-2.5">
              <h4 className="font-bold text-sm text-emerald-950 dark:text-emerald-50">
                {editingRowIdx === null
                  ? t(lang, 'වගු පේළියක් එක් කරන්න', 'Add Table Row', 'வரிசை சேர்')
                  : t(lang, 'වගු පේළිය සංස්කරණය', 'Edit Table Row', 'வரிசையைத் திருத்து')}
              </h4>
              <button type="button" onClick={() => setShowRowModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {draftColumns.map((col) => (
              <div key={col.key}>
                <label className="block text-[11px] font-semibold mb-1 text-emerald-900/80 dark:text-emerald-200">
                  {col.label}
                </label>
                <input
                  type={col.fieldType === 'number' ? 'text' : col.fieldType}
                  value={rowForm[col.key] || ''}
                  onChange={(e) => setRowForm((prev) => ({ ...prev, [col.key]: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRowModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900/5"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white"
              >
                {t(lang, 'යොදන්න', 'Apply Row', 'பயன்படுத்து')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteDoc}
        lang={lang}
        title={t(lang, 'පරිච්ඡේදය මුල් ආකෘතියට යළි සකසන්නද?', 'Reset Saved Chapter?', 'அத்தியாயத்தை மீட்டமைக்கவா?')}
        description={`${selectedYear} — ${currentResolved.doc.chapterTitle}`}
        confirmLabel={t(lang, 'යළි සකසන්න', 'Reset', 'மீட்டமை')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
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
            'වාර්ෂික පාලන වාර්තාව (පරිච්ඡේද 01–16)',
            'Annual Administration Report (Chapters 01–16)',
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
