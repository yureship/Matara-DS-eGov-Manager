import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderPlus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Upload,
  UserCircle2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  Beneficiary,
  BranchId,
  DynamicFieldType,
  OfficerProgress,
  SectionFieldDefinition,
  SectionSchema,
  StaffMember,
  SubjectRecord,
  SubjectRecordStatus,
  SubSectionId,
  WorkspaceSectionId,
} from '../types';
import { getSchemaDocId, SubjectRecordInput } from '../services/firestoreService';
import {
  CombinedSubSectionItem,
  getCombinedSubSections,
  getSectionById,
  getSectionLabel,
  getSubSectionById,
  getSubSectionLabel,
  isBranchId,
  isCommunityEmpowermentOfficer,
  MATARA_GN_DIVISIONS,
  MONTH_OPTIONS,
  STAFF_ROLE_LABELS,
  SUBSECTION_CARD_PALETTE,
} from '../utils/sriLankaUtils';
import {
  exportRowsToExcelXlsx,
  exportRowsToWordDoc,
  ParsedExcelSheet,
  ParsedExcelWorkbook,
  parseUploadedExcelWorkbook,
} from '../utils/exportAndExcelUtils';
import { APP_STRINGS, t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { SriLankaEmblem } from './SriLankaEmblem';
import { BranchAccessManager, ProvisionOfficerPayload, StaffUpdatePayload } from './BranchAccessManager';
import { OfficerWorkspaceDetailModal } from './OfficerWorkspaceDetailModal';

export interface SaveSchemaMeta {
  subSectionTitle?: string;
  sourceFileName?: string;
  isCustomSubSection?: boolean;
}

interface SubjectSectionWorkspaceProps {
  sectionId: WorkspaceSectionId;
  initialSubSectionId?: SubSectionId;
  assignedSubSections: SubSectionId[];
  isExecutiveOversight: boolean;
  isNormalOfficer?: boolean;
  canManageBranchAccess?: boolean;
  canManageFullAccess?: boolean;
  schemas: Record<string, SectionSchema>;
  records: SubjectRecord[];
  beneficiaries?: Beneficiary[];
  officerProgress?: OfficerProgress[];
  staffMembers: StaffMember[];
  availableGnDivisions: string[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  lang: AppLanguage;
  currentUserUid: string;
  currentUserName: string;
  onSaveSchema: (
    sectionId: WorkspaceSectionId,
    subSectionId: SubSectionId,
    columns: SectionFieldDefinition[],
    meta?: SaveSchemaMeta
  ) => Promise<void>;
  onDeleteSubSection?: (schemaDocId: string) => Promise<void>;
  onCreateRecord: (input: SubjectRecordInput) => Promise<void>;
  onBatchImportRecords: (rows: SubjectRecordInput[], sourceLabel: string) => Promise<number>;
  onUpdateRecord: (id: string, input: Partial<SubjectRecordInput>) => Promise<void>;
  onDeleteRecord: (rec: SubjectRecord) => Promise<void>;
  onOpenLegacyLink?: (target: 'registry' | 'welfare' | 'orgs' | 'sheets') => void;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
  onProvisionOfficer?: (
    params: ProvisionOfficerPayload,
    options?: { skipReload?: boolean }
  ) => Promise<void>;
  onRefreshStaff?: () => Promise<void>;
}

interface SheetColumnMapping {
  ref: string;
  title: string;
  nic: string;
  gn: string;
  date: string;
  val: string;
  remarks: string;
}

const STANDARD_KEYS = new Set([
  'referenceNo',
  'titleOrName',
  'nicOrRegNo',
  'gnDivision',
  'recordDate',
  'numericValue',
  'remarks',
]);

const RECORD_STATUS_META: Record<
  SubjectRecordStatus,
  { si: string; en: string; ta: string; cls: string }
> = {
  pending: {
    si: 'අපේක්ෂිත (Pending)',
    en: 'Pending',
    ta: 'நிலுவையில்',
    cls: 'text-amber-700 dark:text-amber-300 font-semibold',
  },
  in_progress: {
    si: 'ක්‍රියාත්මකයි (In Progress)',
    en: 'In Progress',
    ta: 'செயற்பாட்டில்',
    cls: 'text-sky-700 dark:text-sky-300 font-semibold',
  },
  approved: {
    si: 'අනුමතයි (Approved)',
    en: 'Approved',
    ta: 'அங்கீகரிக்கப்பட்டது',
    cls: 'text-emerald-700 dark:text-emerald-300 font-semibold',
  },
  completed: {
    si: 'සම්පූර්ණයි (Completed)',
    en: 'Completed',
    ta: 'நிறைவு',
    cls: 'text-emerald-950 dark:text-emerald-100 font-bold',
  },
  rejected: {
    si: 'ප්‍රතික්ෂේපිත (Rejected)',
    en: 'Rejected',
    ta: 'நிராகரிக்கப்பட்டது',
    cls: 'text-rose-700 dark:text-rose-300 font-semibold',
  },
};

function guessAnchorColumn(headers: string[], patterns: string[]): string {
  for (const h of headers) {
    const lower = h.toLowerCase();
    if (patterns.some((p) => lower.includes(p.toLowerCase()))) {
      return h;
    }
  }
  return '';
}

function buildDefaultSheetMapping(sheet: ParsedExcelSheet): SheetColumnMapping {
  return {
    ref: guessAnchorColumn(sheet.headers, ['ref', 'serial', 'no', 'අංක', 'ලේඛන', 'අනු']),
    title:
      guessAnchorColumn(sheet.headers, ['name', 'title', 'entity', 'නම', 'ආයතන', 'විෂය', 'විහාර', 'කලා']) ||
      sheet.headers[0] ||
      '',
    nic: guessAnchorColumn(sheet.headers, ['nic', 'reg', 'id', 'ජා.හැ', 'ලි.අං']),
    gn: guessAnchorColumn(sheet.headers, ['gn', 'wasam', 'division', 'වසම']),
    date: guessAnchorColumn(sheet.headers, ['date', 'දිනය', 'திகதி']),
    val: guessAnchorColumn(sheet.headers, ['amount', 'value', 'qty', 'count', 'මුදල', 'අගය', 'ප්‍රමාණ', 'rs']),
    remarks: guessAnchorColumn(sheet.headers, ['remark', 'note', 'detail', 'සටහන', 'විස්තර']),
  };
}

function normalizeDateString(raw: string): string {
  const txt = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(txt)) return txt;
  const parsed = new Date(txt);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function parseNumericAmount(raw: string): number {
  const cleaned = String(raw || '')
    .replace(/[,Rs.LKRරු\s]/gi, '')
    .trim();
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function stripFileExtension(name: string): string {
  return name.replace(/\.(xlsx|xls|csv)$/i, '').trim() || 'Excel Data';
}

export const SubjectSectionWorkspace: React.FC<SubjectSectionWorkspaceProps> = ({
  sectionId,
  initialSubSectionId,
  assignedSubSections,
  isExecutiveOversight,
  isNormalOfficer = false,
  canManageBranchAccess = false,
  canManageFullAccess = true,
  schemas,
  records,
  beneficiaries: _beneficiaries = [],
  officerProgress = [],
  staffMembers,
  availableGnDivisions,
  canCreate,
  canEdit,
  canDelete,
  canExport,
  lang,
  currentUserUid,
  currentUserName,
  onSaveSchema,
  onDeleteSubSection,
  onCreateRecord,
  onBatchImportRecords,
  onUpdateRecord,
  onDeleteRecord,
  onOpenLegacyLink,
  onUpdateStaff,
  onProvisionOfficer,
  onRefreshStaff,
}) => {
  const sectionDef = useMemo(() => getSectionById(sectionId, schemas), [sectionId, schemas]);
  const [showBranchAccess, setShowBranchAccess] = useState(false);
  const [empowermentSearch, setEmpowermentSearch] = useState('');
  const [selectedDetailOfficer, setSelectedDetailOfficer] = useState<StaffMember | null>(null);
  useEffect(() => {
    setShowBranchAccess(false);
    setEmpowermentSearch('');
    setSelectedDetailOfficer(null);
  }, [sectionId]);
  const showBranchAccessButton = Boolean(
    isBranchId(sectionId) && canManageBranchAccess && onUpdateStaff
  );

  const combinedSubSections: CombinedSubSectionItem[] = useMemo(
    () => getCombinedSubSections(sectionId, schemas, lang),
    [sectionId, schemas, lang]
  );

  // Build visible sub-sections: built-in filtered by assignment (if restricted) + always show Excel/custom sub-sections
  const visibleSubSections: CombinedSubSectionItem[] = useMemo(() => {
    const builtInAll = combinedSubSections.filter((s) => !s.isCustomSubSection);
    const customSubs = combinedSubSections.filter((s) => s.isCustomSubSection);

    let allowedBuiltIn = builtInAll;
    if (!isExecutiveOversight && builtInAll.length > 0) {
      const assignedForSec = builtInAll.filter((sub) => assignedSubSections.includes(sub.id));
      allowedBuiltIn = assignedForSec.length > 0 ? assignedForSec : builtInAll;
    }

    const merged = [...allowedBuiltIn, ...customSubs];
    // For sections 01-10 that normally have no built-in sub-sections, when custom sub-sections exist
    // add a 'main' card so officers can still view/switch to general records.
    if (builtInAll.length === 0 && customSubs.length > 0) {
      return [
        {
          id: 'main',
          label: t(lang, 'ප්‍රධාන / පොදු කොටස', 'General / Main Section', 'பிரதான பிரிவு'),
          isCustomSubSection: false,
        },
        ...customSubs,
      ];
    }
    return merged;
  }, [combinedSubSections, isExecutiveOversight, assignedSubSections, lang]);

  const [activeSubSectionId, setActiveSubSectionId] = useState<SubSectionId>(() => {
    if (initialSubSectionId && visibleSubSections.some((s) => s.id === initialSubSectionId)) {
      return initialSubSectionId;
    }
    return visibleSubSections[0]?.id || 'main';
  });

  useEffect(() => {
    if (initialSubSectionId && visibleSubSections.some((s) => s.id === initialSubSectionId)) {
      setActiveSubSectionId(initialSubSectionId);
    } else if (visibleSubSections.length > 0) {
      setActiveSubSectionId((prev) =>
        visibleSubSections.some((s) => s.id === prev) ? prev : visibleSubSections[0].id
      );
    } else {
      setActiveSubSectionId('main');
    }
  }, [sectionId, initialSubSectionId, visibleSubSections]);

  const activeBuiltInSubDef = useMemo(
    () =>
      activeSubSectionId === 'main'
        ? null
        : getSubSectionById(sectionId, activeSubSectionId),
    [sectionId, activeSubSectionId]
  );

  const activeSubItem = useMemo(
    () => visibleSubSections.find((s) => s.id === activeSubSectionId) || null,
    [visibleSubSections, activeSubSectionId]
  );

  // Assigned officers for this section / sub-section
  const sectionOfficers = useMemo(() => {
    return staffMembers.filter((st) => {
      if (st.status !== 'active') return false;
      if (
        st.role === 'divisional_secretary' ||
        st.role === 'assistant_ds' ||
        st.role === 'system_admin'
      ) {
        return false;
      }
      const hasSection = isBranchId(sectionId)
        ? Array.isArray(st.assignedBranches) && st.assignedBranches.includes(sectionId)
        : Array.isArray(st.assignedSections) && st.assignedSections.includes(sectionId);
      const hasSub =
        activeSubSectionId !== 'main' &&
        Array.isArray(st.assignedSubSections) &&
        st.assignedSubSections.includes(activeSubSectionId);
      return hasSection || hasSub;
    });
  }, [staffMembers, sectionId, activeSubSectionId]);

  // Active Schema (Excel columns + Custom Fields)
  const schemaDocId = getSchemaDocId(sectionId, activeSubSectionId);
  const savedSchema = schemas[schemaDocId];

  const activeColumns: SectionFieldDefinition[] = useMemo(() => {
    if (savedSchema?.columns && savedSchema.columns.length > 0) {
      return savedSchema.columns;
    }
    if (activeBuiltInSubDef?.defaultColumns && activeBuiltInSubDef.defaultColumns.length > 0) {
      return activeBuiltInSubDef.defaultColumns;
    }
    return sectionDef.defaultColumns;
  }, [savedSchema, activeBuiltInSubDef, sectionDef]);

  const activeMetaForSave = (): SaveSchemaMeta | undefined => {
    if (savedSchema?.isCustomSubSection || activeSubItem?.isCustomSubSection) {
      return {
        subSectionTitle: savedSchema?.subSectionTitle || activeSubItem?.label || activeSubSectionId,
        sourceFileName: savedSchema?.sourceFileName || activeSubItem?.sourceFileName,
        isCustomSubSection: true,
      };
    }
    return undefined;
  };

  const SUBJECT_MARKER = '__SUBJECT__';
  const SUB_PARENT_PREFIX = '__SUB__:';

  const subjectsList = useMemo(
    () =>
      visibleSubSections.filter(
        (s) => s.id.startsWith('subj_') || s.sourceFileName === SUBJECT_MARKER
      ),
    [visibleSubSections]
  );

  // Workspace mode & feedback
  const [showExcelPanel, setShowExcelPanel] = useState(false);
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showAddFieldBox, setShowAddFieldBox] = useState(false);
  const [showNewSubModal, setShowNewSubModal] = useState(false);
  const [newSubMode, setNewSubMode] = useState<'subject' | 'subsection'>('subsection');
  const [newSubParentId, setNewSubParentId] = useState<string>('');
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubColumnsDraft, setNewSubColumnsDraft] = useState<SectionFieldDefinition[]>(
    () => sectionDef.defaultColumns.map((c) => ({ ...c }))
  );
  const [newSubAssignedUids, setNewSubAssignedUids] = useState<string[]>([]);
  const [newSubOfficerSearch, setNewSubOfficerSearch] = useState('');
  const [draftFieldLabel, setDraftFieldLabel] = useState('');
  const [draftFieldType, setDraftFieldType] = useState<DynamicFieldType>('text');
  const [deleteSubTarget, setDeleteSubTarget] = useState<CombinedSubSectionItem | null>(null);

  // Inline Multi-Officer Assigner for current active Subject / Sub-Section
  const [showSubOfficerAssigner, setShowSubOfficerAssigner] = useState(false);
  const [subOfficerSearch, setSubOfficerSearch] = useState('');
  const [subAssignedUidsDraft, setSubAssignedUidsDraft] = useState<string[]>([]);

  const [editingRecord, setEditingRecord] = useState<SubjectRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SubjectRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeAssignableStaff = useMemo(() => {
    return staffMembers
      .filter(
        (s) =>
          s.status === 'active' &&
          s.role !== 'divisional_secretary' &&
          s.role !== 'assistant_ds' &&
          s.role !== 'system_admin'
      )
      .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  }, [staffMembers]);

  useEffect(() => {
    if (!showSubOfficerAssigner) return;
    const currentlyAssigned = activeAssignableStaff
      .filter((st) => {
        if (activeSubSectionId !== 'main') {
          return Array.isArray(st.assignedSubSections) && st.assignedSubSections.includes(activeSubSectionId);
        }
        return isBranchId(sectionId)
          ? Array.isArray(st.assignedBranches) && st.assignedBranches.includes(sectionId)
          : Array.isArray(st.assignedSections) && st.assignedSections.includes(sectionId);
      })
      .map((st) => st.uid);
    setSubAssignedUidsDraft(currentlyAssigned);
  }, [showSubOfficerAssigner, activeSubSectionId, sectionId, activeAssignableStaff]);

  // Add / Edit Column Builder state
  const [extraLabel, setExtraLabel] = useState('');
  const [extraType, setExtraType] = useState<DynamicFieldType>('text');
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null);
  const [editFieldLabel, setEditFieldLabel] = useState('');
  const [editFieldType, setEditFieldType] = useState<DynamicFieldType>('text');

  // Multi-Sheet Excel Upload & Preview state
  const [parsedWorkbook, setParsedWorkbook] = useState<ParsedExcelWorkbook | null>(null);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [sheetSubTitles, setSheetSubTitles] = useState<Record<number, string>>({});
  const [sheetMappings, setSheetMappings] = useState<Record<number, SheetColumnMapping>>({});
  const [createSubSectionsFromExcel, setCreateSubSectionsFromExcel] = useState(true);
  const [applySchemaOnSubmit, setApplySchemaOnSubmit] = useState(true);

  // Record Form state
  const [formRef, setFormRef] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formNic, setFormNic] = useState('');
  const [formGn, setFormGn] = useState('');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formValue, setFormValue] = useState('0');
  const [formStatus, setFormStatus] = useState<SubjectRecordStatus>('approved');
  const [formRemarks, setFormRemarks] = useState('');
  const [formDynamic, setFormDynamic] = useState<Record<string, string>>({});

  // Universal Filter state (Keyword/Anything, Year, Month, Value Min/Max, Status)
  const [searchQuery, setSearchQuery] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SubjectRecordStatus>('all');
  const [minValFilter, setMinValFilter] = useState('');
  const [maxValFilter, setMaxValFilter] = useState('');

  // Scoped records for this section + sub-section
  const scopedRecords = useMemo(() => {
    return records.filter((r) => {
      if (r.sectionId !== sectionId) return false;
      if (activeSubSectionId === 'main') {
        // When on 'main' tab for sections 01-10, exclude custom sub-section records so each custom Excel sub-section stays clean
        const customIds = new Set(
          combinedSubSections.filter((s) => s.isCustomSubSection).map((s) => s.id)
        );
        return !customIds.has(r.subSectionId);
      }
      return r.subSectionId === activeSubSectionId;
    });
  }, [records, sectionId, activeSubSectionId, combinedSubSections]);

  const availableYears = useMemo(() => {
    const set = new Set<string>([String(new Date().getFullYear())]);
    for (const r of scopedRecords) {
      if (r.recordYear) set.add(r.recordYear);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [scopedRecords]);

  const gnOptions = useMemo(() => {
    return Array.from(new Set([...availableGnDivisions, ...MATARA_GN_DIVISIONS].filter(Boolean)));
  }, [availableGnDivisions]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minN = minValFilter.trim() !== '' ? Number(minValFilter) : null;
    const maxN = maxValFilter.trim() !== '' ? Number(maxValFilter) : null;

    return scopedRecords.filter((r) => {
      if (yearFilter !== 'all' && r.recordYear !== yearFilter) return false;
      if (monthFilter !== 'all' && r.recordMonth !== monthFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (minN !== null && !Number.isNaN(minN) && (r.numericValue || 0) < minN) return false;
      if (maxN !== null && !Number.isNaN(maxN) && (r.numericValue || 0) > maxN) return false;

      if (!q) return true;
      const baseMatch =
        (r.referenceNo || '').toLowerCase().includes(q) ||
        (r.titleOrName || '').toLowerCase().includes(q) ||
        (r.nicOrRegNo || '').toLowerCase().includes(q) ||
        (r.gnDivision || '').toLowerCase().includes(q) ||
        (r.remarks || '').toLowerCase().includes(q) ||
        (r.recordDate || '').toLowerCase().includes(q) ||
        (r.submittedByName || '').toLowerCase().includes(q) ||
        String(r.numericValue ?? '').toLowerCase().includes(q) ||
        (r.status || '').toLowerCase().includes(q);
      if (baseMatch) return true;

      if (r.dynamicFields) {
        return Object.entries(r.dynamicFields).some(
          ([k, v]) =>
            k.toLowerCase().includes(q) || String(v ?? '').toLowerCase().includes(q)
        );
      }
      return false;
    });
  }, [scopedRecords, searchQuery, yearFilter, monthFilter, statusFilter, minValFilter, maxValFilter]);

  const totalFilteredValue = useMemo(
    () => filteredRecords.reduce((acc, r) => acc + (Number(r.numericValue) || 0), 0),
    [filteredRecords]
  );

  // Columns for custom dynamic fields
  const extraSchemaColumns = useMemo(
    () => activeColumns.filter((c) => !STANDARD_KEYS.has(c.key)),
    [activeColumns]
  );

  // --- Multi-Sheet Excel Handlers ---
  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      const wb = await parseUploadedExcelWorkbook(file);
      const titles: Record<number, string> = {};
      const mappings: Record<number, SheetColumnMapping> = {};
      const baseFileName = stripFileExtension(wb.fileName);

      wb.sheets.forEach((sh, idx) => {
        const isGenericSheetName = /^sheet\s*\d*$/i.test(sh.sheetName.trim());
        titles[idx] =
          wb.sheets.length === 1 && isGenericSheetName
            ? baseFileName
            : wb.sheets.length === 1
            ? `${baseFileName} — ${sh.sheetName}`
            : sh.sheetName;
        mappings[idx] = buildDefaultSheetMapping(sh);
      });

      setParsedWorkbook(wb);
      setSelectedSheetIdx(0);
      setSheetSubTitles(titles);
      setSheetMappings(mappings);
      setCreateSubSectionsFromExcel(true);
      setShowExcelPanel(true);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to read Excel workbook.',
      });
    } finally {
      setBusy(false);
    }
  };

  const activePreviewSheet: ParsedExcelSheet | null = useMemo(() => {
    if (!parsedWorkbook) return null;
    return parsedWorkbook.sheets[selectedSheetIdx] || parsedWorkbook.sheets[0] || null;
  }, [parsedWorkbook, selectedSheetIdx]);

  const activePreviewMapping: SheetColumnMapping | null = useMemo(() => {
    if (!activePreviewSheet) return null;
    return sheetMappings[selectedSheetIdx] || buildDefaultSheetMapping(activePreviewSheet);
  }, [activePreviewSheet, sheetMappings, selectedSheetIdx]);

  const updateActiveSheetMapping = (patch: Partial<SheetColumnMapping>) => {
    if (!activePreviewSheet) return;
    setSheetMappings((prev) => ({
      ...prev,
      [selectedSheetIdx]: {
        ...(prev[selectedSheetIdx] || buildDefaultSheetMapping(activePreviewSheet)),
        ...patch,
      },
    }));
  };

  const buildColumnsFromExcel = (
    excelCols: SectionFieldDefinition[],
    preserveExistingCustom: boolean
  ): SectionFieldDefinition[] => {
    const merged = [...excelCols];
    if (preserveExistingCustom) {
      const existingCustom = activeColumns.filter((c) => c.isCustom);
      for (const c of existingCustom) {
        if (!merged.some((m) => m.label.toLowerCase() === c.label.toLowerCase())) {
          merged.push(c);
        }
      }
    }
    return merged.slice(0, 40);
  };

  const mapExcelSheetRows = (
    sheet: ParsedExcelSheet,
    targetSubId: SubSectionId,
    mapping: SheetColumnMapping
  ): SubjectRecordInput[] => {
    return sheet.rows.map((row, idx) => {
      const dynamicFields: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) {
        dynamicFields[k] = String(v ?? '');
      }
      const refVal = (mapping.ref && row[mapping.ref]) || `XLS-${idx + 1}`;
      const titleVal =
        (mapping.title && row[mapping.title]) ||
        Object.values(row).find((x) => x.trim() !== '') ||
        `Record ${idx + 1}`;
      const nicVal = (mapping.nic && row[mapping.nic]) || '';
      const gnVal = (mapping.gn && row[mapping.gn]) || '';
      const dateVal =
        mapping.date && row[mapping.date]
          ? normalizeDateString(row[mapping.date])
          : new Date().toISOString().slice(0, 10);
      const numVal =
        mapping.val && row[mapping.val] ? parseNumericAmount(row[mapping.val]) : 0;
      const remVal = (mapping.remarks && row[mapping.remarks]) || '';

      return {
        sectionId,
        subSectionId: targetSubId,
        referenceNo: refVal,
        titleOrName: titleVal,
        nicOrRegNo: nicVal,
        gnDivision: gnVal,
        recordDate: dateVal,
        numericValue: numVal,
        status: 'approved',
        remarks: remVal,
        dynamicFields,
      };
    });
  };

  const handleApplyExcelSchemaOnly = async () => {
    if (!parsedWorkbook) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (createSubSectionsFromExcel) {
        const batchTs = Date.now().toString(36);
        let firstNewId: SubSectionId | null = null;
        for (let idx = 0; idx < parsedWorkbook.sheets.length; idx++) {
          const sh = parsedWorkbook.sheets[idx];
          const newSubId = `xls_${batchTs}_${idx}`;
          if (!firstNewId) firstNewId = newSubId;
          const title = (sheetSubTitles[idx] || sh.sheetName || `Sheet ${idx + 1}`).trim();
          await onSaveSchema(sectionId, newSubId, sh.columns.slice(0, 40), {
            subSectionTitle: title,
            sourceFileName: parsedWorkbook.fileName,
            isCustomSubSection: true,
          });
        }
        if (firstNewId) setActiveSubSectionId(firstNewId);
        setParsedWorkbook(null);
        setShowExcelPanel(false);
        setFeedback({
          type: 'ok',
          text: t(
            lang,
            `Excel ගොනුව අනුව නව උප කොටස් ${parsedWorkbook.sheets.length} ක් සහ එහි ක්ෂේත්‍ර සාර්ථකව සාදන ලදී!`,
            `Created ${parsedWorkbook.sheets.length} new custom sub-section(s) with Excel fields!`,
            `Excel கோப்பின் அடிப்படையில் ${parsedWorkbook.sheets.length} புதிய துணைப் பிரிவுகள் உருவாக்கப்பட்டன!`
          ),
        });
      } else if (activePreviewSheet) {
        const nextCols = buildColumnsFromExcel(activePreviewSheet.columns, true);
        await onSaveSchema(sectionId, activeSubSectionId, nextCols, activeMetaForSave());
        setFeedback({
          type: 'ok',
          text: t(
            lang,
            `Excel තීරු ${nextCols.length} ක් මෙම උප කොටසේ දත්ත ක්ෂේත්‍ර ලෙස සුරකින ලදී.`,
            `Saved ${nextCols.length} Excel columns as this sub-section's form fields.`,
            `${nextCols.length} Excel நெடுவரிசைகள் படிவப் புலங்களாகச் சேமிக்கப்பட்டன.`
          ),
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save Excel schema.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExcelImport = async () => {
    if (!parsedWorkbook) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (createSubSectionsFromExcel) {
        const batchTs = Date.now().toString(36);
        let firstNewId: SubSectionId | null = null;
        let totalImported = 0;

        for (let idx = 0; idx < parsedWorkbook.sheets.length; idx++) {
          const sh = parsedWorkbook.sheets[idx];
          const newSubId = `xls_${batchTs}_${idx}`;
          if (!firstNewId) firstNewId = newSubId;
          const title = (sheetSubTitles[idx] || sh.sheetName || `Sheet ${idx + 1}`).trim();
          const mapping = sheetMappings[idx] || buildDefaultSheetMapping(sh);

          await onSaveSchema(sectionId, newSubId, sh.columns.slice(0, 40), {
            subSectionTitle: title,
            sourceFileName: parsedWorkbook.fileName,
            isCustomSubSection: true,
          });

          if (sh.rows.length > 0) {
            const rowsToInsert = mapExcelSheetRows(sh, newSubId, mapping);
            const cnt = await onBatchImportRecords(
              rowsToInsert,
              `${parsedWorkbook.fileName} -> ${title}`
            );
            totalImported += cnt;
          }
        }

        if (firstNewId) setActiveSubSectionId(firstNewId);
        setParsedWorkbook(null);
        setShowExcelPanel(false);
        setFeedback({
          type: 'ok',
          text: t(
            lang,
            `නව උප කොටස් ${parsedWorkbook.sheets.length} ක් සාදා Excel වාර්තා ${totalImported} ක් සාර්ථකව Submit කරන ලදී!`,
            `Created ${parsedWorkbook.sheets.length} new sub-section(s) and submitted ${totalImported} Excel rows!`,
            `${parsedWorkbook.sheets.length} புதிய துணைப் பிரிவுகள் மற்றும் ${totalImported} பதிவுகள் சமர்ப்பிக்கப்பட்டன!`
          ),
        });
      } else if (activePreviewSheet) {
        if (applySchemaOnSubmit) {
          const nextCols = buildColumnsFromExcel(activePreviewSheet.columns, true);
          await onSaveSchema(sectionId, activeSubSectionId, nextCols, activeMetaForSave());
        }
        const mapping = activePreviewMapping || buildDefaultSheetMapping(activePreviewSheet);
        const mappedRows = mapExcelSheetRows(activePreviewSheet, activeSubSectionId, mapping);
        const count = await onBatchImportRecords(
          mappedRows,
          `${parsedWorkbook.fileName} (${sectionId}/${activeSubSectionId})`
        );
        setParsedWorkbook(null);
        setShowExcelPanel(false);
        setFeedback({
          type: 'ok',
          text: t(
            lang,
            `Excel ගොනුවෙන් වාර්තා ${count} ක් සාර්ථකව පද්ධතියට Submit කරන ලදී!`,
            `Successfully submitted ${count} records from Excel into this sub-section!`,
            `Excel இலிருந்து ${count} பதிவுகள் வெற்றிகரமாக சமர்ப்பிக்கப்பட்டன!`
          ),
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Excel submission failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  // --- Manual Custom Subject & Sub-Section Creation (with Custom Fields Builder + 1+ Officer Picker) ---
  const openNewCreator = (mode: 'subject' | 'subsection', presetParentId = '') => {
    setNewSubMode(mode);
    setNewSubParentId(presetParentId);
    setNewSubTitle('');
    setNewSubColumnsDraft(sectionDef.defaultColumns.map((c) => ({ ...c })));
    setNewSubAssignedUids([]);
    setNewSubOfficerSearch('');
    setDraftFieldLabel('');
    setDraftFieldType('text');
    setShowNewSubModal(true);
  };

  const handleAddDraftField = () => {
    const clean = draftFieldLabel.trim();
    if (!clean) return;
    if (newSubColumnsDraft.some((c) => c.label.toLowerCase() === clean.toLowerCase())) {
      setFeedback({
        type: 'err',
        text: t(lang, 'මෙම ක්ෂේත්‍ර නාමය දැනටමත් ලැයිස්තුවේ පවතී.', 'This field name already exists in the draft.', 'இந்தப் புலம் ஏற்கனவே உள்ளது.'),
      });
      return;
    }
    setNewSubColumnsDraft((prev) => [
      ...prev,
      {
        key: `custom_${Date.now()}_${prev.length}`,
        label: clean,
        fieldType: draftFieldType,
        isCustom: true,
      },
    ]);
    setDraftFieldLabel('');
    setDraftFieldType('text');
  };

  const handleCreateCustomSubSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newSubTitle.trim();
    if (!cleanTitle) return;
    const validCols = newSubColumnsDraft
      .map((c, idx) => ({
        key: c.key || `custom_${Date.now()}_${idx}`,
        label: c.label.trim(),
        fieldType: c.fieldType,
        isCustom: Boolean(c.isCustom),
      }))
      .filter((c) => c.label !== '');
    const finalCols = validCols.length > 0 ? validCols : sectionDef.defaultColumns;

    setBusy(true);
    setFeedback(null);
    try {
      const ts = Date.now().toString(36);
      const newSubId = newSubMode === 'subject' ? `subj_${ts}` : `sub_${ts}`;
      const sourceMeta =
        newSubMode === 'subject'
          ? SUBJECT_MARKER
          : newSubParentId
          ? `${SUB_PARENT_PREFIX}${newSubParentId}`
          : undefined;
      await onSaveSchema(sectionId, newSubId, finalCols.slice(0, 40), {
        subSectionTitle: cleanTitle,
        sourceFileName: sourceMeta,
        isCustomSubSection: true,
      });

      let assignedCount = 0;
      if (newSubAssignedUids.length > 0 && canManageFullAccess && onUpdateStaff) {
        for (const uid of newSubAssignedUids) {
          const targetStaff = staffMembers.find((s) => s.uid === uid);
          if (!targetStaff) continue;
          const nextSubs = Array.from(
            new Set([...(targetStaff.assignedSubSections || []), newSubId])
          ).slice(0, 80);
          const payload: StaffUpdatePayload = { assignedSubSections: nextSubs };
          if (isBranchId(sectionId)) {
            payload.assignedBranches = Array.from(
              new Set([...(targetStaff.assignedBranches || []), sectionId])
            ).slice(0, 1);
          } else {
            payload.assignedSections = Array.from(
              new Set([...(targetStaff.assignedSections || []), sectionId])
            ).slice(0, 40);
          }
          await onUpdateStaff(uid, payload);
          assignedCount += 1;
        }
      }

      setActiveSubSectionId(newSubId);
      setNewSubTitle('');
      setNewSubAssignedUids([]);
      setShowNewSubModal(false);
      setFeedback({
        type: 'ok',
        text:
          newSubMode === 'subject'
            ? t(
                lang,
                `"${cleanTitle}" නව විෂය (ක්ෂේත්‍ර ${finalCols.length}ක්${assignedCount > 0 ? ` · නිලධාරීන් ${assignedCount}ක්` : ''}) සාර්ථකව සාදන ලදී.`,
                `Created new Subject "${cleanTitle}" with ${finalCols.length} fields${assignedCount > 0 ? ` & ${assignedCount} officer(s)` : ''}.`,
                `"${cleanTitle}" புதிய விடயம் உருவாக்கப்பட்டது.`
              )
            : t(
                lang,
                `"${cleanTitle}" නව උප කොටස (ක්ෂේත්‍ර ${finalCols.length}ක්${assignedCount > 0 ? ` · නිලධාරීන් ${assignedCount}ක්` : ''}) සාර්ථකව සාදන ලදී.`,
                `Created new sub-section "${cleanTitle}" with ${finalCols.length} fields${assignedCount > 0 ? ` & ${assignedCount} officer(s)` : ''}.`,
                `"${cleanTitle}" புதிய துணைப் பிரிவு உருவாக்கப்பட்டது.`
              ),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create item.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSubOfficerAssignments = async () => {
    if (!canManageFullAccess || !onUpdateStaff) return;
    setBusy(true);
    setFeedback(null);
    try {
      const targetSet = new Set(subAssignedUidsDraft);
      let changedCount = 0;

      for (const st of activeAssignableStaff) {
        if (activeSubSectionId !== 'main') {
          const prevSubs = st.assignedSubSections || [];
          const hasNow = prevSubs.includes(activeSubSectionId);
          const shouldHave = targetSet.has(st.uid);
          if (hasNow !== shouldHave) {
            const nextSubs = shouldHave
              ? Array.from(new Set([...prevSubs, activeSubSectionId])).slice(0, 80)
              : prevSubs.filter((x) => x !== activeSubSectionId);
            await onUpdateStaff(st.uid, { assignedSubSections: nextSubs });
            changedCount += 1;
          }
        } else if (isBranchId(sectionId)) {
          const prevBranches = st.assignedBranches || [];
          const hasNow = prevBranches.includes(sectionId);
          const shouldHave = targetSet.has(st.uid);
          if (hasNow !== shouldHave) {
            const nextBranches = shouldHave ? [sectionId] : prevBranches.filter((x) => x !== sectionId);
            await onUpdateStaff(st.uid, { assignedBranches: nextBranches });
            changedCount += 1;
          }
        } else {
          const prevSecs = st.assignedSections || [];
          const hasNow = prevSecs.includes(sectionId);
          const shouldHave = targetSet.has(st.uid);
          if (hasNow !== shouldHave) {
            const nextSecs = shouldHave
              ? Array.from(new Set([...prevSecs, sectionId])).slice(0, 40)
              : prevSecs.filter((x) => x !== sectionId);
            await onUpdateStaff(st.uid, { assignedSections: nextSecs });
            changedCount += 1;
          }
        }
      }

      setShowSubOfficerAssigner(false);
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          changedCount > 0
            ? `නිලධාරී පැවරුම් (${targetSet.size} දෙනෙකු) සාර්ථකව යාවත්කාලීන කරන ලදී.`
            : 'නිලධාරී පැවරුම් වල වෙනසක් සිදු නොවීය.',
          changedCount > 0
            ? `Updated officer assignments (${targetSet.size} assigned).`
            : 'No changes to officer assignments.',
          'உத்தியோகத்தர் ஒதுக்கீடுகள் புதுப்பிக்கப்பட்டன.'
        ),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update officer assignments.',
      });
    } finally {
      setBusy(false);
    }
  };

  // --- Full Field Management (Add, Edit, Remove ANY Field, Reset Defaults) ---
  const handleAddExtraField = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = extraLabel.trim();
    if (!cleanLabel) return;
    if (activeColumns.some((c) => c.label.toLowerCase() === cleanLabel.toLowerCase())) {
      setFeedback({
        type: 'err',
        text: t(lang, 'මෙම ක්ෂේත්‍ර නාමය දැනටමත් පවතී.', 'This field already exists.', 'இந்தப் புலம் ஏற்கனவே உள்ளது.'),
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const nextCols: SectionFieldDefinition[] = [
        ...activeColumns,
        {
          key: `custom_${Date.now()}`,
          label: cleanLabel,
          fieldType: extraType,
          isCustom: true,
        },
      ];
      await onSaveSchema(sectionId, activeSubSectionId, nextCols, activeMetaForSave());
      setExtraLabel('');
      setExtraType('text');
      setShowAddFieldBox(false);
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `"${cleanLabel}" නව අමතර ක්ෂේත්‍රය සාර්ථකව එක් කරන ලදී.`,
          `Added extra field "${cleanLabel}" to this form.`,
          `"${cleanLabel}" கூடுதல் புலம் சேர்க்கப்பட்டது.`
        ),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to add extra field.',
      });
    } finally {
      setBusy(false);
    }
  };

  const startEditingField = (col: SectionFieldDefinition) => {
    setEditingFieldKey(col.key);
    setEditFieldLabel(col.label);
    setEditFieldType(col.fieldType);
    setShowAddFieldBox(false);
  };

  const handleSaveEditedField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFieldKey) return;
    const cleanLabel = editFieldLabel.trim();
    if (!cleanLabel) return;
    setBusy(true);
    setFeedback(null);
    try {
      const nextCols = activeColumns.map((col) =>
        col.key === editingFieldKey
          ? { ...col, label: cleanLabel, fieldType: editFieldType }
          : col
      );
      await onSaveSchema(sectionId, activeSubSectionId, nextCols, activeMetaForSave());
      setEditingFieldKey(null);
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `"${cleanLabel}" ක්ෂේත්‍රය සාර්ථකව යාවත්කාලීන කරන ලදී.`,
          `Updated field to "${cleanLabel}".`,
          `"${cleanLabel}" புலம் புதுப்பிக்கப்பட்டது.`
        ),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update field.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveField = async (colKey: string) => {
    if (activeColumns.length <= 1) {
      setFeedback({
        type: 'err',
        text: t(lang, 'අවම වශයෙන් එක් ක්ෂේත්‍රයක්වත් පැවතිය යුතුය.', 'At least one field must remain.', 'குறைந்தது ஒரு புலம் இருக்க வேண்டும்.'),
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const removed = activeColumns.find((c) => c.key === colKey);
      const nextCols = activeColumns.filter((c) => c.key !== colKey);
      await onSaveSchema(sectionId, activeSubSectionId, nextCols, activeMetaForSave());
      if (editingFieldKey === colKey) setEditingFieldKey(null);
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `"${removed?.label || ''}" ක්ෂේත්‍රය පෝරමයෙන් ඉවත් කරන ලදී.`,
          `Removed field "${removed?.label || ''}".`,
          `புலம் நீக்கப்பட்டது.`
        ),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove field.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetDefaultFields = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const defaults = activeBuiltInSubDef?.defaultColumns || sectionDef.defaultColumns;
      await onSaveSchema(sectionId, activeSubSectionId, defaults, activeMetaForSave());
      setEditingFieldKey(null);
      setFeedback({
        type: 'ok',
        text: t(lang, 'පෙරනිමි දත්ත ක්ෂේත්‍ර නැවත සකසන ලදී.', 'Restored default form fields.', 'இயல்புநிலை புலங்கள் மீட்டமைக்கப்பட்டன.'),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset fields.',
      });
    } finally {
      setBusy(false);
    }
  };

  // --- Record CRUD Handlers ---
  const openNewEntryModal = (presetTitle = '') => {
    setEditingRecord(null);
    setFormRef(`${sectionId}-${String(scopedRecords.length + 1).padStart(3, '0')}`);
    setFormTitle(presetTitle);
    setFormNic('');
    setFormGn(gnOptions[0] || '');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormValue('0');
    setFormStatus('approved');
    setFormRemarks('');
    const initDyn: Record<string, string> = {};
    for (const col of extraSchemaColumns) {
      initDyn[col.label] = '';
    }
    setFormDynamic(initDyn);
    setShowEntryModal(true);
  };

  const openEditEntryModal = (rec: SubjectRecord) => {
    setEditingRecord(rec);
    setFormRef(rec.referenceNo || '');
    setFormTitle(rec.titleOrName || '');
    setFormNic(rec.nicOrRegNo || '');
    setFormGn(rec.gnDivision || '');
    setFormDate(rec.recordDate || new Date().toISOString().slice(0, 10));
    setFormValue(String(rec.numericValue ?? 0));
    setFormStatus(rec.status || 'approved');
    setFormRemarks(rec.remarks || '');
    setFormDynamic({ ...(rec.dynamicFields || {}) });
    setShowEntryModal(true);
  };

  const handleSubmitRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstDynValue = Object.values(formDynamic).find((v) => String(v || '').trim() !== '') || '';
    const resolvedTitle = formTitle.trim() || firstDynValue || formRef.trim() || `${sectionId} Record`;
    if (!resolvedTitle) return;

    setBusy(true);
    setFeedback(null);
    try {
      const payload: SubjectRecordInput = {
        sectionId,
        subSectionId: activeSubSectionId,
        referenceNo: formRef.trim() || `${sectionId}-${Date.now().toString().slice(-4)}`,
        titleOrName: resolvedTitle,
        nicOrRegNo: formNic.trim(),
        gnDivision: formGn.trim(),
        recordDate: formDate || new Date().toISOString().slice(0, 10),
        numericValue: Math.max(0, Number(formValue) || 0),
        status: formStatus,
        remarks: formRemarks.trim(),
        dynamicFields: formDynamic,
      };
      if (editingRecord) {
        await onUpdateRecord(editingRecord.id, payload);
      } else {
        await onCreateRecord(payload);
      }
      setShowEntryModal(false);
      setFeedback({
        type: 'ok',
        text: editingRecord
          ? t(lang, 'වාර්තාව යාවත්කාලීන කරන ලදී.', 'Record updated.', 'பதிவு புதுப்பிக்கப்பட்டது.')
          : t(lang, 'නව වාර්තාව සාර්ථකව Submit කරන ලදී.', 'Record submitted successfully.', 'புதிய பதிவு சமர்ப்பிக்கப்பட்டது.'),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Save failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  // --- Helper to get cell value for any column in activeColumns ---
  const getCellDisplayValue = (rec: SubjectRecord, col: SectionFieldDefinition): string => {
    switch (col.key) {
      case 'referenceNo':
        return rec.referenceNo || '—';
      case 'titleOrName':
        return rec.titleOrName || '—';
      case 'nicOrRegNo':
        return rec.nicOrRegNo || '—';
      case 'gnDivision':
        return rec.gnDivision || '—';
      case 'recordDate':
        return rec.recordDate || '—';
      case 'numericValue':
        return Number(rec.numericValue || 0).toLocaleString();
      case 'remarks':
        return rec.remarks || '—';
      default:
        return rec.dynamicFields?.[col.label] || rec.dynamicFields?.[col.key] || '—';
    }
  };

  const getCellExportValue = (rec: SubjectRecord, col: SectionFieldDefinition): string | number => {
    switch (col.key) {
      case 'referenceNo':
        return rec.referenceNo || '';
      case 'titleOrName':
        return rec.titleOrName || '';
      case 'nicOrRegNo':
        return rec.nicOrRegNo || '';
      case 'gnDivision':
        return rec.gnDivision || '';
      case 'recordDate':
        return rec.recordDate || '';
      case 'numericValue':
        return Number(rec.numericValue || 0);
      case 'remarks':
        return rec.remarks || '';
      default:
        return rec.dynamicFields?.[col.label] || rec.dynamicFields?.[col.key] || '';
    }
  };

  // Build tabular export rows driven cleanly by activeColumns
  const exportHeaders = useMemo(() => {
    return [
      ...activeColumns.map((c) => c.label),
      t(lang, 'තත්ත්වය', 'Status', 'நிலை'),
      t(lang, 'ඇතුළත් කළ නිලධාරී', 'Submitted By', 'சமர்ப்பித்தவர்'),
    ];
  }, [lang, activeColumns]);

  const exportRows = useMemo(() => {
    return filteredRecords.map((r) => [
      ...activeColumns.map((col) => getCellExportValue(r, col)),
      RECORD_STATUS_META[r.status]?.[lang] || r.status,
      r.submittedByName || '',
    ]);
  }, [filteredRecords, activeColumns, lang]);

  const activeSectionTitle = getSectionLabel(sectionDef, lang);
  const activeSubTitle = activeBuiltInSubDef
    ? getSubSectionLabel(activeBuiltInSubDef, lang)
    : activeSubItem && activeSubItem.id !== 'main'
    ? activeSubItem.label
    : '';

  const handleExportExcel = () => {
    exportRowsToExcelXlsx({
      filename: `Matara_SS_Sec${sectionId}_${activeSubSectionId}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: `Sec ${sectionId} ${activeSubSectionId}`,
      headers: exportHeaders,
      rows: exportRows,
    });
  };

  const handleExportWord = () => {
    exportRowsToWordDoc({
      filename: `Matara_SS_Sec${sectionId}_${activeSubSectionId}_${new Date().toISOString().slice(0, 10)}.doc`,
      officeTitle: APP_STRINGS.officeFull[lang],
      sectionTitle: activeSubTitle ? `${activeSectionTitle} — ${activeSubTitle}` : activeSectionTitle,
      subtitle: `${t(lang, 'වාර්තාව සකස් කළේ', 'Prepared by', 'தயாரித்தவர்')}: ${currentUserName}`,
      headers: exportHeaders,
      rows: exportRows,
    });
  };

  return (
    <div className="space-y-5">
      {/* Formal Government Print-Only Header */}
      <div className="print-only border-b-2 border-emerald-950 pb-4 mb-4">
        <div className="flex items-center gap-4">
          <SriLankaEmblem className="w-14 h-14" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
              {APP_STRINGS.republic[lang]}
            </p>
            <h1 className="text-lg font-bold text-black">{APP_STRINGS.officeFull[lang]}</h1>
            <p className="text-sm font-semibold text-emerald-950">
              {activeSectionTitle} {activeSubTitle ? `— ${activeSubTitle}` : ''}
            </p>
            <p className="text-xs text-slate-700 mt-0.5">
              {t(lang, 'මුද්‍රිත දිනය', 'Printed Date', 'அச்சிடப்பட்ட திகதி')}: {new Date().toISOString().slice(0, 10)} ·{' '}
              {t(lang, 'නිලධාරී', 'Officer', 'உத்தியோகத்தர்')}: {currentUserName} ·{' '}
              {t(lang, 'වාර්තා ගණන', 'Records', 'பதிவுகள்')}: {filteredRecords.length}
            </p>
          </div>
        </div>
      </div>

      {/* Main Section Banner + Actions */}
      <section className={`rounded-2xl p-5 border shadow-sm ${sectionDef.pastelBg} ${sectionDef.pastelBorder} no-print`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-900/75 dark:text-emerald-300">
              {t(lang, 'විෂය අංශ වැඩබිම', 'Subject Division Workspace', 'விடயப் பிரிவு பணியகம்')} · {sectionDef.id}
            </p>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-emerald-950 dark:text-emerald-50 mt-0.5">
              {activeSectionTitle}
            </h2>
            {activeSubTitle && (
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200 mt-1 flex flex-wrap items-center gap-2">
                <span>{activeSubTitle}</span>
                {activeSubItem?.sourceFileName && (
                  <span className="text-[11px] px-2 py-0.5 rounded-md bg-white/80 dark:bg-emerald-950/70 border border-emerald-900/15 font-medium">
                    Excel: {activeSubItem.sourceFileName}
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenLegacyLink && (sectionId === '14' || sectionId === '15') && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenLegacyLink('registry')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-emerald-950/80 border border-teal-300 dark:border-teal-600 text-xs font-semibold text-teal-900 dark:text-teal-100 hover:bg-teal-50 transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t(lang, 'ප්‍රතිලාභී ලේඛනය (66 GN)', 'Beneficiaries (66 GN)', 'பயனாளிகள் (66 GN)')}</span>
                </button>
                {sectionId === '14' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenLegacyLink('welfare')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-600 text-xs font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{t(lang, 'ආධාර සහ උපකරණ', 'Welfare Aid & Equipment', 'நலன்புரி & உபகரணங்கள்')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLegacyLink('orgs')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-purple-950/80 border border-purple-300 dark:border-purple-600 text-xs font-semibold text-purple-900 dark:text-purple-200 hover:bg-purple-50 transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{t(lang, 'ස්වේච්ඡා සංවිධාන (14c)', 'Voluntary Orgs (14c)', 'தொண்டு அமைப்புகள் (14c)')}</span>
                    </button>
                  </>
                )}
              </>
            )}

            {canCreate && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    showNewSubModal && newSubMode === 'subject'
                      ? setShowNewSubModal(false)
                      : openNewCreator('subject')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t(lang, '+ නව විෂයක් එක් කරන්න', '+ Add Subject', '+ புதிய விடயம்')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    showNewSubModal && newSubMode === 'subsection'
                      ? setShowNewSubModal(false)
                      : openNewCreator(
                          'subsection',
                          activeSubItem?.id.startsWith('subj_') ? activeSubItem.id : ''
                        )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-semibold transition-colors shadow-sm cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>{t(lang, '+ නව උප කොටසක්', '+ New Sub-Section', '+ புதிய துணைப்பிரிவு')}</span>
                </button>
              </div>
            )}

            {canCreate && (
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition-colors shadow-sm">
                <Upload className="w-3.5 h-3.5" />
                <span>{t(lang, 'Excel Book Upload', 'Upload Excel (.xlsx)', 'Excel பதிவேற்றம்')}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileSelected}
                  className="hidden"
                />
              </label>
            )}

            {showBranchAccessButton && (
              <button
                type="button"
                onClick={() => setShowBranchAccess((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  showBranchAccess
                    ? 'bg-purple-800 text-white'
                    : 'bg-purple-700 hover:bg-purple-800 text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {t(
                    lang,
                    'නිලධාරීන්, Excel Bulk Upload & අංශ ප්‍රධානී',
                    'Staff, Bulk Upload & Heads',
                    'உத்தியோகத்தர் & அணுகல்'
                  )}
                </span>
              </button>
            )}

            {canCreate && (
              <button
                type="button"
                onClick={() => openNewEntryModal('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 hover:bg-emerald-800 dark:hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'නව දත්තයක් එක් කරන්න', 'Add Record', 'புதிய பதிவு')}</span>
              </button>
            )}
          </div>
        </div>

        {showBranchAccessButton && showBranchAccess && onUpdateStaff && (
          <div className="mt-4 pt-4 border-t border-slate-900/10 dark:border-white/10">
            <BranchAccessManager
              mode="branch"
              branchId={sectionId as BranchId}
              branchLabel={activeSectionTitle}
              staffMembers={staffMembers}
              lang={lang}
              canManageFullAccess={canManageFullAccess}
              onUpdateStaff={onUpdateStaff}
              onProvisionOfficer={onProvisionOfficer}
              onRefreshStaff={onRefreshStaff}
            />
          </div>
        )}

        {/* Manual New Subject / Sub-Section Creator with Custom Fields + 1+ Officer Assignment */}
        {showNewSubModal && canCreate && (
          <form
            onSubmit={handleCreateCustomSubSection}
            className={`mt-4 p-4 sm:p-5 rounded-2xl bg-white/95 dark:bg-emerald-950/90 border-2 shadow-lg space-y-4 ${
              newSubMode === 'subject'
                ? 'border-teal-500 dark:border-teal-600'
                : 'border-violet-400 dark:border-violet-600'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-200 dark:border-violet-800 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <FolderPlus className={`w-4 h-4 ${newSubMode === 'subject' ? 'text-teal-600' : 'text-violet-700 dark:text-violet-300'}`} />
                  <span>
                    {newSubMode === 'subject'
                      ? t(
                          lang,
                          'මෙම අංශයට නව විෂයක් (Subject) එක් කරන්න',
                          'Add New Subject to This Division',
                          'இப்பிரிவில் புதிய விடயத்தைச் சேர்க்கவும்'
                        )
                      : t(
                          lang,
                          'අවශ්‍ය ක්ෂේත්‍ර සහ නිලධාරීන් සහිතව නව උප කොටසක් සාදන්න',
                          'Create New Sub-Section with Custom Fields & Officers',
                          'புதிய துணைப் பிரிவு & உத்தியோகத்தர்களை உருவாக்குக'
                        )}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {newSubMode === 'subject'
                    ? t(
                        lang,
                        'විෂයේ නම ඇතුළත් කර, දත්ත ක්ෂේත්‍ර සකසා අදාළ නිලධාරීන් (1 හෝ කිහිපයක්) පවරන්න. පසුව මෙම විෂය යටතේ උප කොටස් එක් කළ හැක.',
                        'Enter the Subject title, customize columns, and assign 1 or multiple officers. You can add Sub-Sections inside it anytime.',
                        'விடயப் பெயரை உள்ளிட்டு உத்தியோகத்தர்களை நியமிக்கவும்.'
                      )
                    : t(
                        lang,
                        'උප කොටසේ නම සහ අදාළ විෂය තෝරා ක්ෂේත්‍ර හා නිලධාරීන් (1 හෝ කිහිපයක්) එක් කර සාදන්න.',
                        'Enter a title, optionally link it under a Subject, and assign officers before creating.',
                        'பெயரை உள்ளிட்டு புலங்கள் மற்றும் உத்தியோகத்தர்களை அமைக்கவும்.'
                      )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewSubModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={newSubMode === 'subject' ? 'sm:col-span-2' : ''}>
                <label className="block text-[11px] font-bold text-slate-900 dark:text-slate-100 mb-1">
                  {newSubMode === 'subject'
                    ? t(lang, 'නව විෂයේ නම * (Subject Title)', 'New Subject Title *', 'புதிய விடயப் பெயர் *')
                    : t(lang, 'නව උප කොටසේ නම * (Sub-Section Title)', 'New Sub-Section Title *', 'புதிய துணைப் பிரிவின் பெயர் *')}
                </label>
                <input
                  type="text"
                  required
                  value={newSubTitle}
                  onChange={(e) => setNewSubTitle(e.target.value)}
                  placeholder={
                    newSubMode === 'subject'
                      ? t(lang, 'උදා: ඉඩම් ආරවුල් විසඳුම් / රාජ්‍ය සේවක විනය කටයුතු', 'e.g., Land Disputes / Disciplinary Inquiries', 'எ.கா: காணிப் பிரச்சினைகள்')
                      : t(lang, 'උදා: 2026 විශේෂ ව්‍යාපෘති ලේඛනය / ප්‍රතිලාභී නාමලේඛනය', 'e.g., 2026 Special Grants Register', 'எ.கா: சிறப்புத் திட்டப் பதிவேடு')
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-violet-300 dark:border-violet-600 text-xs font-semibold"
                />
              </div>

              {newSubMode === 'subsection' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-900 dark:text-slate-100 mb-1">
                    {t(lang, 'අයත් වන විෂය (Parent Subject · විකල්පයි)', 'Under Subject (Optional)', 'சார்ந்த விடயம் (விருப்பமானால்)')}
                  </label>
                  <select
                    value={newSubParentId}
                    onChange={(e) => setNewSubParentId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950 border border-violet-300 dark:border-violet-600 text-xs font-semibold"
                  >
                    <option value="">
                      -- {t(lang, 'සෘජු කොටසක් (General Sub-Section)', 'Direct / General Sub-Section', 'நேரடி துணைப்பிரிவு')} --
                    </option>
                    {subjectsList.map((subj) => (
                      <option key={subj.id} value={subj.id}>
                        {subj.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Assign 1 or Multiple Officers during Subject / Sub-Section Creation */}
            {canManageFullAccess && onUpdateStaff && (
              <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-700/70 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                    {t(
                      lang,
                      `මෙම ${newSubMode === 'subject' ? 'විෂයට' : 'උප කොටසට'} නිලධාරීන් පවරන්න (1 හෝ කිහිපයක් · තෝරාගත්: ${newSubAssignedUids.length})`,
                      `Assign 1 or Multiple Officers (Selected: ${newSubAssignedUids.length})`,
                      `உத்தியோகத்தர்களை நியமிக்கவும் (${newSubAssignedUids.length})`
                    )}
                  </span>
                  {newSubAssignedUids.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setNewSubAssignedUids([])}
                      className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline"
                    >
                      {t(lang, 'සියල්ල ඉවත් කරන්න', 'Clear All', 'அனைத்தையும் நீக்கு')}
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={newSubOfficerSearch}
                    onChange={(e) => setNewSubOfficerSearch(e.target.value)}
                    placeholder={t(
                      lang,
                      'නිලධාරියාගේ නම, NIC අංකය හෝ තනතුර සොයන්න...',
                      'Search officer by Name, NIC, or Designation...',
                      'பெயர் அல்லது NIC மூலம் தேடுங்கள்...'
                    )}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {activeAssignableStaff
                    .filter((st) => {
                      const q = newSubOfficerSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        (st.displayName || '').toLowerCase().includes(q) ||
                        (st.nic || '').toLowerCase().includes(q) ||
                        (st.designation || '').toLowerCase().includes(q) ||
                        (st.staffDivision || '').toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 45)
                    .map((st) => {
                      const checked = newSubAssignedUids.includes(st.uid);
                      return (
                        <label
                          key={st.uid}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                            checked
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-white dark:bg-slate-900/70 border-emerald-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setNewSubAssignedUids((prev) =>
                                prev.includes(st.uid)
                                  ? prev.filter((id) => id !== st.uid)
                                  : [...prev, st.uid]
                              )
                            }
                            className="mt-0.5 rounded accent-emerald-800"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="font-bold block truncate">{st.displayName}</span>
                            <span className={`block text-[10px] truncate ${checked ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                              {st.designation}
                              {st.nic ? ` · ${st.nic}` : ''}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Quick Template Switchers */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-emerald-950 dark:text-emerald-100">
                {t(
                  lang,
                  `දත්ත ක්ෂේත්‍ර (${newSubColumnsDraft.length})`,
                  `Form Fields (${newSubColumnsDraft.length})`,
                  `படிவப் புலங்கள் (${newSubColumnsDraft.length})`
                )}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewSubColumnsDraft(sectionDef.defaultColumns.map((c) => ({ ...c })))}
                  className="px-2.5 py-1 rounded-lg bg-violet-100 dark:bg-violet-900/60 text-violet-900 dark:text-violet-100 text-[11px] font-semibold hover:bg-violet-200"
                >
                  {t(lang, 'සම්මත ක්ෂේත්‍ර 7', 'Standard 7 Fields', 'நிலையான 7 புலங்கள்')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNewSubColumnsDraft([
                      { key: 'referenceNo', label: 'අනු අංකය (Ref No)', fieldType: 'text' },
                      { key: 'titleOrName', label: 'නම / විෂය (Name/Subject)', fieldType: 'text' },
                    ])
                  }
                  className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-950 dark:text-amber-100 text-[11px] font-semibold hover:bg-amber-200"
                >
                  {t(lang, 'අවම ක්ෂේත්‍ර (අලුතින් සකසන්න)', 'Start Minimal (Custom)', 'சுயமாக உருவாக்கு')}
                </button>
              </div>
            </div>

            {/* Editable Fields Draft List */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {newSubColumnsDraft.map((col, idx) => (
                <div
                  key={col.key}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-xl bg-violet-50/75 dark:bg-violet-950/45 border border-violet-200 dark:border-violet-800/70"
                >
                  <span className="font-mono-tabular text-[11px] font-bold text-violet-800 dark:text-violet-300 w-5 text-center shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    required
                    value={col.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSubColumnsDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                      );
                    }}
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-emerald-950/90 border border-violet-200 dark:border-violet-700 text-xs"
                  />
                  <select
                    value={col.fieldType}
                    onChange={(e) => {
                      const tp = e.target.value as DynamicFieldType;
                      setNewSubColumnsDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, fieldType: tp } : item))
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-emerald-950/90 border border-violet-200 dark:border-violet-700 text-xs"
                  >
                    <option value="text">{t(lang, 'පෙළ (Text)', 'Text', 'உரை')}</option>
                    <option value="number">{t(lang, 'සංඛ්‍යා/මුදල (Number)', 'Number', 'எண்')}</option>
                    <option value="date">{t(lang, 'දිනය (Date)', 'Date', 'திகதி')}</option>
                  </select>
                  {newSubColumnsDraft.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setNewSubColumnsDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      title={t(lang, 'ක්ෂේත්‍රය ඉවත් කරන්න', 'Remove field', 'நீக்கு')}
                      className="p-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Quick Add Field Row Inside Creator */}
            <div className="flex flex-wrap items-end gap-2 p-2.5 rounded-xl bg-amber-50/85 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[10px] font-bold text-amber-950 dark:text-amber-200 mb-1">
                  {t(lang, '+ අලුත් ක්ෂේත්‍රයක් එක් කරන්න', '+ Add Custom Field Name', '+ புதிய புலம்')}
                </label>
                <input
                  type="text"
                  value={draftFieldLabel}
                  onChange={(e) => setDraftFieldLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftField();
                    }
                  }}
                  placeholder={t(lang, 'උදා: දුරකථන අංකය / ලිපිනය / වවුචර් අංකය', 'e.g., Phone No / Address / Voucher No', 'எ.கா: தொலைபேசி எண்')}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-emerald-950/90 border border-amber-300 dark:border-amber-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-amber-950 dark:text-amber-200 mb-1">
                  {t(lang, 'වර්ගය', 'Type', 'வகை')}
                </label>
                <select
                  value={draftFieldType}
                  onChange={(e) => setDraftFieldType(e.target.value as DynamicFieldType)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-emerald-950/90 border border-amber-300 dark:border-amber-700 text-xs"
                >
                  <option value="text">{t(lang, 'පෙළ (Text)', 'Text', 'உரை')}</option>
                  <option value="number">{t(lang, 'සංඛ්‍යා/මුදල (Number)', 'Number', 'எண்')}</option>
                  <option value="date">{t(lang, 'දිනය (Date)', 'Date', 'திகதி')}</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddDraftField}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'ක්ෂේත්‍රය එක් කරන්න', 'Add Field', 'சேர்க்க')}</span>
              </button>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNewSubModal(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold"
              >
                {APP_STRINGS.actions.cancel[lang]}
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-white text-xs font-semibold shadow-sm disabled:opacity-60 ${
                  newSubMode === 'subject'
                    ? 'bg-teal-700 hover:bg-teal-800'
                    : 'bg-violet-700 hover:bg-violet-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busy
                    ? t(lang, 'සාදමින්...', 'Creating...', 'உருவாக்குகிறது...')
                    : newSubMode === 'subject'
                    ? t(lang, 'නව විෂය සාදන්න', 'Create Subject', 'விடயத்தை உருவாக்கு')
                    : t(lang, 'නව උප කොටස සහ ක්ෂේත්‍ර සාදන්න', 'Create Sub-Section & Save Fields', 'துணைப் பிரிவை உருவாக்கு')}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Subjects & Sub-Sections Individual Colored Cards */}
        {visibleSubSections.length > 0 && (
          <div className="mt-4 pt-4 border-t border-emerald-900/12 dark:border-emerald-400/15">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-900/75 dark:text-emerald-300/80 mb-2.5">
              {t(lang, 'විෂය හා අනු කොටස් (Subjects & Sub-Sections)', 'Subjects & Sub-Sections', 'விடயங்கள் & துணைப் பிரிவுகள்')} ({visibleSubSections.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {visibleSubSections.map((sub, idx) => {
                const isSelected = activeSubSectionId === sub.id;
                const isSubjectItem =
                  sub.id.startsWith('subj_') || sub.sourceFileName === SUBJECT_MARKER;
                const parentId = sub.sourceFileName?.startsWith(SUB_PARENT_PREFIX)
                  ? sub.sourceFileName.slice(SUB_PARENT_PREFIX.length)
                  : '';
                const parentSubject = parentId
                  ? visibleSubSections.find((s) => s.id === parentId)
                  : null;
                const assignedCountForCard = staffMembers.filter(
                  (st) =>
                    st.status === 'active' &&
                    Array.isArray(st.assignedSubSections) &&
                    st.assignedSubSections.includes(sub.id)
                ).length;

                const palette = SUBSECTION_CARD_PALETTE[idx % SUBSECTION_CARD_PALETTE.length];
                const customIds = new Set(
                  combinedSubSections.filter((s) => s.isCustomSubSection).map((s) => s.id)
                );
                const count = records.filter((r) => {
                  if (r.sectionId !== sectionId) return false;
                  if (sub.id === 'main') return !customIds.has(r.subSectionId);
                  return r.subSectionId === sub.id;
                }).length;

                const canDeleteThisSub =
                  sub.isCustomSubSection &&
                  onDeleteSubSection &&
                  sub.schemaDocId &&
                  (isExecutiveOversight || canDelete || sub.createdByUid === currentUserUid);

                return (
                  <div
                    key={sub.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-all ${
                      isSelected
                        ? `${palette.activeBg} shadow-sm font-semibold`
                        : `${palette.bg} ${palette.border} text-emerald-950 dark:text-emerald-50 hover:shadow-sm`
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSubSectionId(sub.id);
                        setParsedWorkbook(null);
                        setShowExcelPanel(false);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      {isSubjectItem && (
                        <span
                          className={`inline-block text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded mb-0.5 ${
                            isSelected
                              ? 'bg-white/25 text-white'
                              : 'bg-teal-700 text-white'
                          }`}
                        >
                          {t(lang, 'විෂය (Subject)', 'Subject', 'விடயம்')}
                        </span>
                      )}
                      {parentSubject && (
                        <span
                          className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded mb-0.5 ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-violet-200 dark:bg-violet-900/70 text-violet-900 dark:text-violet-100'
                          }`}
                        >
                          {parentSubject.label} ↳
                        </span>
                      )}
                      <span className="line-clamp-2 leading-snug block">{sub.label}</span>
                      {(sub.isCustomSubSection || assignedCountForCard > 0) && (
                        <span
                          className={`text-[10px] mt-0.5 inline-flex flex-wrap items-center gap-1.5 ${
                            isSelected ? 'text-white/85' : 'text-emerald-900/65 dark:text-emerald-200/75'
                          }`}
                        >
                          {sub.sourceFileName &&
                          sub.sourceFileName !== SUBJECT_MARKER &&
                          !sub.sourceFileName.startsWith(SUB_PARENT_PREFIX) ? (
                            <span>Excel: {sub.sourceFileName}</span>
                          ) : isSubjectItem ? (
                            <span>{t(lang, 'විෂය කාඩ්පත', 'Custom Subject', 'விடயம்')}</span>
                          ) : sub.isCustomSubSection ? (
                            <span>{t(lang, 'නව උප කොටස (Custom)', 'Custom Sub-Section', 'தனிப்பயன் பிரிவு')}</span>
                          ) : null}
                          {assignedCountForCard > 0 && (
                            <span className="font-bold">
                              · 👤 {assignedCountForCard}
                            </span>
                          )}
                        </span>
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {isSubjectItem && canCreate && (
                        <button
                          type="button"
                          onClick={() => openNewCreator('subsection', sub.id)}
                          title={t(lang, 'මෙම විෂය තුළ නව උප කොටසක් එක් කරන්න', 'Add Sub-Section inside this Subject', 'துணைப்பிரிவு சேர்க்க')}
                          className={`p-1 rounded-lg transition-colors ${
                            isSelected
                              ? 'hover:bg-white/20 text-white'
                              : 'hover:bg-teal-600/15 text-teal-800 dark:text-teal-200'
                          }`}
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span
                        className={`font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded ${
                          isSelected
                            ? 'bg-white/25 text-white'
                            : 'bg-white/85 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100'
                        }`}
                      >
                        {count}
                      </span>
                      {canDeleteThisSub && (
                        <button
                          type="button"
                          onClick={() => setDeleteSubTarget(sub)}
                          title={t(lang, 'ඉවත් කරන්න', 'Remove item', 'நீக்கு')}
                          className={`p-1 rounded-lg transition-colors ${
                            isSelected
                              ? 'hover:bg-white/20 text-white/90'
                              : 'hover:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Sub-Item Presets */}
        {activeBuiltInSubDef?.subItemsSi && activeBuiltInSubDef.subItemsSi.length > 0 && canCreate && (
          <div className="mt-3 pt-3 border-t border-emerald-900/10 dark:border-emerald-400/15 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-emerald-900/75 dark:text-emerald-200 mr-1">
              {t(lang, 'ඉක්මන් උප-විෂය එක් කිරීම්:', 'Quick Presets:', 'விரைவு பதிவுகள்:')}
            </span>
            {activeBuiltInSubDef.subItemsSi.map((itemLabel) => (
              <button
                key={itemLabel}
                type="button"
                onClick={() => openNewEntryModal(itemLabel)}
                className="px-2.5 py-1 rounded-lg bg-white/90 dark:bg-emerald-950/75 border border-emerald-900/15 dark:border-emerald-400/20 text-[11px] font-semibold text-emerald-950 dark:text-emerald-100 hover:bg-emerald-100 dark:hover:bg-emerald-800/60 transition-colors"
              >
                + {itemLabel}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Assigned Officers Roster — Highlight Section Heads & Staff Officers + Multi-Officer Assignment */}
      {(sectionOfficers.length > 0 || sectionId === 'B07' || (canManageFullAccess && onUpdateStaff)) && (() => {
        const sectionHeads = sectionOfficers.filter((o) => o.role === 'section_head');
        const staffOfficers = sectionOfficers.filter((o) => o.role === 'branch_staff_officer');
        const regularOfficers = sectionOfficers.filter(
          (o) => o.role !== 'section_head' && o.role !== 'branch_staff_officer'
        );
        const empowermentOfficers =
          sectionId === 'B07'
            ? regularOfficers.filter((o) => isCommunityEmpowermentOfficer(o))
            : [];
        const otherRegularOfficers =
          sectionId === 'B07'
            ? regularOfficers.filter((o) => !isCommunityEmpowermentOfficer(o))
            : regularOfficers;

        const empowermentCards = empowermentOfficers.map((off) => {
          const logs = officerProgress.filter((p) => p.officerUid === off.uid);
          const avgPct =
            logs.length > 0
              ? Math.round(logs.reduce((acc, l) => acc + (l.progressPercent || 0), 0) / logs.length)
              : 0;
          const totalTarget = logs.reduce((acc, l) => acc + (l.targetCount || 0), 0);
          const totalDone = logs.reduce((acc, l) => acc + (l.completedCount || 0), 0);
          const submittedCount = records.filter((r) => r.submittedByUid === off.uid).length;
          const latestLog = logs[0] || null;
          return {
            officer: off,
            logsCount: logs.length,
            avgPct,
            totalTarget,
            totalDone,
            submittedCount,
            latestLog,
          };
        });

        const empowermentAvgPct =
          empowermentCards.length > 0
            ? Math.round(
                empowermentCards.reduce((acc, c) => acc + c.avgPct, 0) / empowermentCards.length
              )
            : 0;
        const empowermentTotalDone = empowermentCards.reduce((acc, c) => acc + c.totalDone, 0);
        const empowermentTotalTarget = empowermentCards.reduce((acc, c) => acc + c.totalTarget, 0);
        const empowermentTotalEntries = empowermentCards.reduce(
          (acc, c) => acc + c.submittedCount,
          0
        );
        const empowermentTotalLogs = empowermentCards.reduce((acc, c) => acc + c.logsCount, 0);
        const empQuery = empowermentSearch.trim().toLowerCase();
        const filteredEmpowermentCards = empQuery
          ? empowermentCards.filter(
              (c) =>
                (c.officer.displayName || '').toLowerCase().includes(empQuery) ||
                (c.officer.nic || '').toLowerCase().includes(empQuery) ||
                (c.officer.designation || '').toLowerCase().includes(empQuery)
            )
          : empowermentCards;

        return (
          <div className="space-y-4 no-print">
            {(sectionOfficers.length > 0 || (canManageFullAccess && onUpdateStaff)) && (
              <section className="glass-surface rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-900/65 dark:text-emerald-300/80">
                    {t(
                      lang,
                      'මෙම විෂයට / උප කොටසට පත් කළ නිලධාරීන්',
                      'Assigned Subject & Sub-Section Officers',
                      'இப்பிரிவிற்கு நியமிக்கப்பட்ட உத்தியோகத்தர்கள்'
                    )}{' '}
                    ({sectionOfficers.length})
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    {sectionHeads.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-600">
                        <Crown className="w-3 h-3" />
                        {t(lang, `අංශ ප්‍රධානීන් (${sectionHeads.length})`, `Section Heads (${sectionHeads.length})`, `பிரிவுத் தலைவர் (${sectionHeads.length})`)}
                      </span>
                    )}
                    {staffOfficers.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-900 dark:text-indigo-100 border border-indigo-300 dark:border-indigo-600">
                        <ShieldCheck className="w-3 h-3" />
                        {t(lang, `මාණ්ඩලික නිලධාරීන් (${staffOfficers.length})`, `Staff Officers (${staffOfficers.length})`, `பதவிநிலை உத்தியோகத்தர் (${staffOfficers.length})`)}
                      </span>
                    )}
                    {canManageFullAccess && onUpdateStaff && (
                      <button
                        type="button"
                        onClick={() => setShowSubOfficerAssigner((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>
                          {activeSubSectionId !== 'main'
                            ? t(lang, 'මෙම කොටසට නිලධාරීන් පවරන්න (1+)', 'Assign Officers to This Item (1+)', 'உத்தியோகத்தர்களை நியமி')
                            : t(lang, 'අංශයට නිලධාරීන් පවරන්න (1+)', 'Assign Officers (1+)', 'உத்தியோகத்தர்களை நியமி')}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {showSubOfficerAssigner && canManageFullAccess && onUpdateStaff && (
                  <div className="p-3.5 rounded-xl bg-teal-50/90 dark:bg-teal-950/50 border border-teal-300 dark:border-teal-700 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-teal-950 dark:text-teal-100">
                        {activeSubSectionId !== 'main'
                          ? `"${activeSubTitle || activeSubSectionId}" — ${t(lang, 'නිලධාරීන් 1 හෝ කිහිපයක් තෝරන්න', 'Select 1 or Multiple Officers', 'உத்தியோகத்தர்களைத் தேர்ந்தெடுக்கவும்')}`
                          : `${activeSectionTitle} — ${t(lang, 'නිලධාරීන් 1 හෝ කිහිපයක් තෝරන්න', 'Select 1 or Multiple Officers', 'உத்தியோகத்தர்களைத் தேர்ந்தெடுக்கவும்')}`}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-teal-800 dark:text-teal-200">
                          {subAssignedUidsDraft.length} selected
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSubOfficerAssigner(false)}
                          className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={subOfficerSearch}
                        onChange={(e) => setSubOfficerSearch(e.target.value)}
                        placeholder={t(
                          lang,
                          'නම, NIC අංකය හෝ තනතුර කොටසක් ටයිප් කර නිලධාරීන් සොයන්න...',
                          'Search officer by Name, NIC, or Designation...',
                          'பெயர் அல்லது NIC தேடுங்கள்...'
                        )}
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pr-1">
                      {activeAssignableStaff
                        .filter((st) => {
                          const q = subOfficerSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            (st.displayName || '').toLowerCase().includes(q) ||
                            (st.nic || '').toLowerCase().includes(q) ||
                            (st.designation || '').toLowerCase().includes(q) ||
                            (st.staffDivision || '').toLowerCase().includes(q)
                          );
                        })
                        .slice(0, 60)
                        .map((st) => {
                          const checked = subAssignedUidsDraft.includes(st.uid);
                          return (
                            <label
                              key={st.uid}
                              className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-teal-700 text-white border-teal-800'
                                  : 'bg-white dark:bg-slate-900 border-teal-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-teal-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSubAssignedUidsDraft((prev) =>
                                    prev.includes(st.uid)
                                      ? prev.filter((id) => id !== st.uid)
                                      : [...prev, st.uid]
                                  )
                                }
                                className="mt-0.5 rounded accent-teal-900"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="font-bold block truncate">{st.displayName}</span>
                                <span className={`block text-[10px] truncate ${checked ? 'text-teal-100' : 'text-slate-500 dark:text-slate-400'}`}>
                                  {st.designation}
                                  {st.nic ? ` · ${st.nic}` : ''}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSubOfficerAssigner(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"
                      >
                        {APP_STRINGS.actions.cancel[lang]}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSaveSubOfficerAssignments}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-sm disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t(lang, 'නිලධාරීන් සුරකින්න', 'Save Officer Assignments', 'சேமி')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {(sectionHeads.length > 0 || staffOfficers.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {sectionHeads.map((off) => (
                      <button
                        type="button"
                        key={off.uid}
                        onClick={() => setSelectedDetailOfficer(off)}
                        className="w-full text-left select-none touch-manipulation active:scale-[0.98] rounded-xl p-3.5 bg-gradient-to-br from-amber-50 to-orange-50/90 dark:from-amber-950/65 dark:to-orange-950/50 border-2 border-amber-400 dark:border-amber-500 shadow-sm flex items-center gap-3 cursor-pointer hover:border-amber-600 hover:shadow-md transition-all"
                      >
                        {off.photoURL ? (
                          <img
                            src={off.photoURL}
                            alt={off.displayName}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover border-2 border-amber-400 shrink-0 pointer-events-none"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-amber-200/80 dark:bg-amber-800/70 flex items-center justify-center text-amber-900 dark:text-amber-100 shrink-0 pointer-events-none">
                            <Crown className="w-6 h-6" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 pointer-events-none">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-extrabold mb-1">
                            <Crown className="w-2.5 h-2.5" />
                            {t(lang, 'අංශ ප්‍රධානී', 'Section Head', 'பிரிவுத் தலைவர்')}
                          </span>
                          <p className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight truncate">
                            {off.displayName}
                          </p>
                          <p className="text-[11px] font-medium text-amber-950/80 dark:text-amber-200/85 leading-tight mt-0.5 truncate">
                            {off.designation || STAFF_ROLE_LABELS[off.role]?.[lang]}
                          </p>
                          <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300 mt-1">
                            {t(lang, 'විෂය හා වාර්තා බලන්න →', 'View subjects & records →', 'விவரம் பார்க்க →')}
                          </p>
                        </div>
                      </button>
                    ))}

                    {staffOfficers.map((off) => (
                      <button
                        type="button"
                        key={off.uid}
                        onClick={() => setSelectedDetailOfficer(off)}
                        className="w-full text-left select-none touch-manipulation active:scale-[0.98] rounded-xl p-3.5 bg-gradient-to-br from-indigo-50 to-sky-50/90 dark:from-indigo-950/65 dark:to-sky-950/50 border-2 border-indigo-400 dark:border-indigo-500 shadow-sm flex items-center gap-3 cursor-pointer hover:border-indigo-600 hover:shadow-md transition-all"
                      >
                        {off.photoURL ? (
                          <img
                            src={off.photoURL}
                            alt={off.displayName}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover border-2 border-indigo-400 shrink-0 pointer-events-none"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-indigo-200/80 dark:bg-indigo-800/70 flex items-center justify-center text-indigo-900 dark:text-indigo-100 shrink-0 pointer-events-none">
                            <ShieldCheck className="w-6 h-6" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 pointer-events-none">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-extrabold mb-1">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            {t(lang, 'මාණ්ඩලික නිලධාරී', 'Staff Officer', 'பதவிநிலை உத்தியோகத்தர்')}
                          </span>
                          <p className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight truncate">
                            {off.displayName}
                          </p>
                          <p className="text-[11px] font-medium text-indigo-950/80 dark:text-indigo-200/85 leading-tight mt-0.5 truncate">
                            {off.designation || STAFF_ROLE_LABELS[off.role]?.[lang]}
                          </p>
                          <p className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 mt-1">
                            {t(lang, 'විෂය හා වාර්තා බලන්න →', 'View subjects & records →', 'விவரம் பார்க்க →')}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {otherRegularOfficers.length > 0 && (
                  <div className="space-y-2">
                    {(sectionHeads.length > 0 || staffOfficers.length > 0 || empowermentOfficers.length > 0) && (
                      <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {t(
                          lang,
                          `අංශ නිලධාරීන් (${otherRegularOfficers.length})`,
                          `Branch / Subject Officers (${otherRegularOfficers.length})`,
                          `உத்தியோகத்தர்கள் (${otherRegularOfficers.length})`
                        )}
                      </p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                      {otherRegularOfficers.map((off) => (
                        <button
                          type="button"
                          key={off.uid}
                          onClick={() => setSelectedDetailOfficer(off)}
                          className="w-full select-none touch-manipulation active:scale-[0.97] rounded-xl p-3 bg-white/85 dark:bg-emerald-950/55 border border-emerald-900/15 dark:border-emerald-400/20 flex flex-col items-center text-center cursor-pointer hover:border-emerald-500 hover:shadow-md transition-all"
                        >
                          {off.photoURL ? (
                            <img
                              src={off.photoURL}
                              alt={off.displayName}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-xl object-cover border border-emerald-900/15 dark:border-emerald-400/25 mb-2 pointer-events-none"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-emerald-900/10 dark:bg-emerald-800/50 flex items-center justify-center text-emerald-800 dark:text-emerald-200 mb-2 pointer-events-none">
                              <UserCircle2 className="w-7 h-7" />
                            </div>
                          )}
                          <p className="text-xs font-bold text-emerald-950 dark:text-emerald-50 leading-tight line-clamp-2 pointer-events-none">
                            {off.displayName}
                          </p>
                          <p className="text-[10px] text-emerald-900/75 dark:text-emerald-200/80 leading-tight mt-0.5 line-clamp-1 pointer-events-none">
                            {off.designation || STAFF_ROLE_LABELS[off.role]?.[lang]}
                          </p>
                          <span className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 pointer-events-none">
                            {t(lang, 'විස්තර →', 'Open →', 'திற →')}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Dedicated Community Empowerment Officers Card inside Development Branch (B07) */}
            {sectionId === 'B07' && (
              <section className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-teal-50/95 via-emerald-50/90 to-cyan-50/95 dark:from-teal-950/60 dark:via-emerald-950/55 dark:to-cyan-950/60 border-2 border-teal-400/80 dark:border-teal-600/70 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-teal-950 dark:text-teal-50 flex flex-wrap items-center gap-2">
                        <span>
                          {t(
                            lang,
                            'ප්‍රජා සවිබලගැන්වීමේ නිලධාරීන්',
                            'Community Empowerment Officers',
                            'சமூக வலுவூட்டல் உத்தியோகத்தர்கள்'
                          )}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-teal-600 text-white">
                          {empowermentOfficers.length}
                        </span>
                      </h3>
                      <p className="text-[11px] text-teal-900/75 dark:text-teal-200/80">
                        {t(
                          lang,
                          'සංවර්ධන අංශයේ ප්‍රජා සවිබලගැන්වීමේ නිලධාරීන් සහ ඔවුන්ගේ වෙනම ප්‍රගති වාර්තා.',
                          'Dedicated roster & individual performance progress for Community Empowerment Officers.',
                          'சமூக வலுவூட்டல் உத்தியோகத்தர்களின் தனிப்பட்ட முன்னேற்றம்.'
                        )}
                      </p>
                    </div>
                  </div>

                  {empowermentOfficers.length > 0 && (
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-teal-600 dark:text-teal-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={empowermentSearch}
                        onChange={(e) => setEmpowermentSearch(e.target.value)}
                        placeholder={t(
                          lang,
                          'නිලධාරියා / NIC සොයන්න...',
                          'Search officer or NIC...',
                          'தேடுக...'
                        )}
                        className="glass-input w-full pl-8 pr-3 py-1.5 rounded-xl text-xs"
                      />
                    </div>
                  )}
                </div>

                {/* Group Progress KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-white/85 dark:bg-slate-900/75 border border-teal-200 dark:border-teal-700/60 p-3">
                    <p className="text-[11px] font-semibold text-teal-900/70 dark:text-teal-200/75">
                      {t(lang, 'නිලධාරීන් ගණන', 'Total Officers', 'மொத்த உத்தியோகத்தர்')}
                    </p>
                    <p className="text-xl font-extrabold font-mono-tabular text-teal-950 dark:text-teal-50 mt-0.5">
                      {empowermentOfficers.length}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/85 dark:bg-slate-900/75 border border-teal-200 dark:border-teal-700/60 p-3">
                    <p className="text-[11px] font-semibold text-teal-900/70 dark:text-teal-200/75 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      {t(lang, 'සාමාන්‍ය ප්‍රගතිය', 'Avg Progress', 'சராசரி முன்னேற்றம்')}
                    </p>
                    <p className="text-xl font-extrabold font-mono-tabular text-teal-700 dark:text-teal-300 mt-0.5">
                      {empowermentAvgPct}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/85 dark:bg-slate-900/75 border border-teal-200 dark:border-teal-700/60 p-3">
                    <p className="text-[11px] font-semibold text-teal-900/70 dark:text-teal-200/75">
                      {t(lang, 'සම්පූර්ණ / ඉලක්ක', 'Done / Target', 'முடிந்தது / இலக்கு')}
                    </p>
                    <p className="text-xl font-extrabold font-mono-tabular text-teal-950 dark:text-teal-50 mt-0.5">
                      {empowermentTotalDone}/{empowermentTotalTarget}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/85 dark:bg-slate-900/75 border border-teal-200 dark:border-teal-700/60 p-3">
                    <p className="text-[11px] font-semibold text-teal-900/70 dark:text-teal-200/75">
                      {t(lang, 'දත්ත සහ ප්‍රගති වාර්තා', 'Entries & Logs', 'பதிவுகள் & அறிக்கைகள்')}
                    </p>
                    <p className="text-xl font-extrabold font-mono-tabular text-teal-950 dark:text-teal-50 mt-0.5">
                      {empowermentTotalEntries} <span className="text-xs font-semibold text-teal-700/75 dark:text-teal-300/75">({empowermentTotalLogs} logs)</span>
                    </p>
                  </div>
                </div>

                {empowermentCards.length === 0 ? (
                  <div className="rounded-xl bg-white/75 dark:bg-slate-900/60 border border-dashed border-teal-300 dark:border-teal-700 p-4 text-center text-xs text-teal-900/75 dark:text-teal-200/80">
                    {t(
                      lang,
                      'තවම ප්‍රජා සවිබලගැන්වීමේ නිලධාරීන් මෙම අංශයට එක් වී නොමැත. "ප්‍රජා සවිබලගැන්වීමේ නිලධාරි" තනතුර සහිත නිලධාරීන් Upload කළ විගස ස්වයංක්‍රීයව මෙම කාඩ්පතට එක් වී ඔවුන්ගේ ප්‍රගතිය වෙනම පෙන්වයි.',
                      'No Community Empowerment Officers added yet. Officers with Community Empowerment designations automatically appear here with separate progress tracking.',
                      'சமூக வலுவூட்டல் உத்தியோகத்தர்கள் சேர்க்கப்பட்டதும் இங்கே தனித்தனியாக முன்னேற்றத்துடன் காண்பிக்கப்படும்.'
                    )}
                  </div>
                ) : filteredEmpowermentCards.length === 0 ? (
                  <p className="text-xs text-center text-teal-900/70 dark:text-teal-200/75 py-3">
                    {t(lang, 'සෙවුමට ගැලපෙන නිලධාරීන් නොමැත.', 'No matching officers found.', 'உத்தியோகத்தர்கள் இல்லை.')}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredEmpowermentCards.map(
                      ({ officer: off, logsCount, avgPct, totalTarget, totalDone, submittedCount, latestLog }) => (
                        <button
                          type="button"
                          key={off.uid}
                          onClick={() => setSelectedDetailOfficer(off)}
                          className="w-full text-left select-none touch-manipulation active:scale-[0.98] rounded-xl p-3.5 bg-white/95 dark:bg-slate-900/85 border border-teal-300/80 dark:border-teal-700/70 shadow-sm space-y-2.5 cursor-pointer hover:border-teal-600 hover:shadow-md transition-all"
                        >
                          <div className="flex items-center gap-3 pointer-events-none">
                            {off.photoURL ? (
                              <img
                                src={off.photoURL}
                                alt={off.displayName}
                                referrerPolicy="no-referrer"
                                className="w-11 h-11 rounded-xl object-cover border border-teal-400 shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-xl bg-teal-100 dark:bg-teal-900/70 flex items-center justify-center text-teal-800 dark:text-teal-200 shrink-0">
                                <UserCircle2 className="w-6 h-6" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold text-slate-950 dark:text-white truncate">
                                {off.displayName}
                              </p>
                              <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300 truncate">
                                {off.designation}
                              </p>
                              {off.nic && (
                                <p className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
                                  NIC: {off.nic}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1 pointer-events-none">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {t(lang, 'ප්‍රගතිය', 'Progress', 'முன்னேற்றம்')}
                              </span>
                              <span className="font-mono-tabular font-extrabold text-teal-700 dark:text-teal-300">
                                {avgPct}%
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-teal-950/10 dark:bg-teal-400/15 overflow-hidden">
                              <div
                                className="h-full bg-teal-600 dark:bg-teal-400 rounded-full transition-all"
                                style={{ width: `${avgPct}%` }}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-teal-900/10 dark:border-teal-400/15 text-[11px] pointer-events-none">
                            <div>
                              <span className="text-slate-500 dark:text-slate-400 block">
                                {t(lang, 'දත්ත', 'Entries', 'பதிவுகள்')}
                              </span>
                              <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                                {submittedCount}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 dark:text-slate-400 block">
                                {t(lang, 'ඉලක්ක/කළ', 'Done/Target', 'முடிந்தது')}
                              </span>
                              <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                                {totalDone}/{totalTarget}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 dark:text-slate-400 block">
                                {t(lang, 'වාර්තා', 'Logs', 'அறிக்கை')}
                              </span>
                              <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                                {logsCount}
                              </span>
                            </div>
                          </div>

                          {latestLog && (
                            <p className="text-[10px] text-teal-900/80 dark:text-teal-200/85 truncate pointer-events-none">
                              {t(lang, 'මෑත කාර්යය:', 'Latest:', 'சமீபத்தியது:')} {latestLog.taskTitle} ({latestLog.progressPercent}%)
                            </p>
                          )}
                          <p className="text-[10px] font-bold text-teal-700 dark:text-teal-300 pointer-events-none">
                            {t(lang, 'විෂය හා වාර්තා බලන්න →', 'View subjects & records →', 'விவரம் பார்க்க →')}
                          </p>
                        </button>
                      )
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        );
      })()}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 no-print ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-100 border border-emerald-200 dark:border-emerald-700'
              : 'bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-700'
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Multi-Sheet Excel Workbook Upload & Auto Sub-Section Creation Panel */}
      {showExcelPanel && parsedWorkbook && activePreviewSheet && (
        <section className="glass-surface rounded-2xl p-5 border-2 border-sky-500/45 dark:border-sky-400/35 space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-sky-700 dark:text-sky-300" />
                <span>
                  {t(
                    lang,
                    'Excel Workbook පෙරදසුන හා නව උප කොටස් සෑදීම',
                    'Excel Workbook Preview & Auto Sub-Section Builder',
                    'Excel முன்னோட்டம் & துணைப் பிரிவு உருவாக்கம்'
                  )}
                  : {parsedWorkbook.fileName}
                </span>
              </h3>
              <p className="text-xs text-emerald-900/75 dark:text-emerald-200/80 mt-0.5">
                {t(
                  lang,
                  `Sheets ${parsedWorkbook.sheets.length} ක් හඳුනා ගන්නා ලදී (මුළු පේළි ${parsedWorkbook.sheets.reduce((s, sh) => s + sh.rows.length, 0)}).`,
                  `Detected ${parsedWorkbook.sheets.length} sheet(s) with ${parsedWorkbook.sheets.reduce((s, sh) => s + sh.rows.length, 0)} total rows.`,
                  `${parsedWorkbook.sheets.length} தாள்கள் கண்டறியப்பட்டன.`
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowExcelPanel(false);
                setParsedWorkbook(null);
              }}
              className="p-1.5 rounded-lg hover:bg-emerald-900/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Destination Mode Switch: Create New Sub-Sections per Sheet vs Current Sub-Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label
              className={`cursor-pointer rounded-xl p-3 border flex items-start gap-2.5 transition-colors ${
                createSubSectionsFromExcel
                  ? 'bg-sky-50/90 dark:bg-sky-950/65 border-sky-400 dark:border-sky-600'
                  : 'bg-white/60 dark:bg-emerald-950/40 border-emerald-900/12 dark:border-emerald-400/20'
              }`}
            >
              <input
                type="radio"
                name="excelSubMode"
                checked={createSubSectionsFromExcel}
                onChange={() => setCreateSubSectionsFromExcel(true)}
                className="mt-0.5 accent-sky-700"
              />
              <div>
                <p className="font-bold text-emerald-950 dark:text-emerald-50">
                  {t(
                    lang,
                    `Excel Workbook / Sheets අනුව නව උප කොටස් (${parsedWorkbook.sheets.length}) සාදන්න`,
                    `Create ${parsedWorkbook.sheets.length} New Sub-Section(s) from this Excel Book`,
                    `இந்த Excel கோப்பிலிருந்து புதிய துணைப் பிரிவுகள் உருவாக்குக`
                  )}
                </p>
                <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/75 mt-0.5">
                  {t(
                    lang,
                    'සෑම Excel Sheet එකක් සඳහාම අදාළ තීරු (Fields) සහිත වෙනම නව උප කොටසක් ස්වයංක්‍රීයව සෑදේ.',
                    'Automatically builds a dedicated Sub-Section Card with matching form fields for each sheet.',
                    'ஒவ்வொரு தாளுக்கும் தனி துணைப் பிரிவு உருவாக்கப்படும்.'
                  )}
                </p>
              </div>
            </label>

            <label
              className={`cursor-pointer rounded-xl p-3 border flex items-start gap-2.5 transition-colors ${
                !createSubSectionsFromExcel
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/65 border-emerald-400 dark:border-emerald-600'
                  : 'bg-white/60 dark:bg-emerald-950/40 border-emerald-900/12 dark:border-emerald-400/20'
              }`}
            >
              <input
                type="radio"
                name="excelSubMode"
                checked={!createSubSectionsFromExcel}
                onChange={() => setCreateSubSectionsFromExcel(false)}
                className="mt-0.5 accent-emerald-700"
              />
              <div>
                <p className="font-bold text-emerald-950 dark:text-emerald-50">
                  {t(
                    lang,
                    `දැනට විවෘත කර ඇති උප කොටසට ඇතුළත් කරන්න (${activeSubTitle || sectionDef.shortSi})`,
                    `Import into Currently Open Sub-Section (${activeSubTitle || sectionDef.shortEn})`,
                    `தற்போதைய துணைப் பிரிவில் சேர்க்கவும்`
                  )}
                </p>
                <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/75 mt-0.5">
                  {t(
                    lang,
                    'නව උප කොටසක් නොසාදා, තෝරාගත් Sheet හි දත්ත වත්මන් උප කොටසට එක් කරයි.',
                    'Appends rows from the selected sheet directly into the current sub-section.',
                    'தற்போதைய பிரிவில் தரவுகளைச் சேர்க்கும்.'
                  )}
                </p>
              </div>
            </label>
          </div>

          {/* Sheet Selector Tabs + Editable Sub-Section Title per Sheet */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {parsedWorkbook.sheets.map((sh, idx) => (
                <button
                  key={`${sh.sheetName}-${idx}`}
                  type="button"
                  onClick={() => setSelectedSheetIdx(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    selectedSheetIdx === idx
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white/80 dark:bg-emerald-950/60 border-emerald-900/15 dark:border-emerald-400/20 text-emerald-950 dark:text-emerald-100'
                  }`}
                >
                  {sh.sheetName} ({sh.rows.length})
                </button>
              ))}
            </div>

            {createSubSectionsFromExcel && (
              <div className="flex flex-wrap items-center gap-2 bg-sky-50/70 dark:bg-sky-950/40 p-2.5 rounded-xl border border-sky-300/60 dark:border-sky-700/50">
                <label className="text-[11px] font-bold text-sky-950 dark:text-sky-100 shrink-0">
                  {t(
                    lang,
                    `මෙම Sheet සඳහා සෑදෙන උප කොටසේ නම:`,
                    `New Sub-Section Title for "${activePreviewSheet.sheetName}":`,
                    `புதிய துணைப் பிரிவு பெயர்:`
                  )}
                </label>
                <input
                  type="text"
                  value={sheetSubTitles[selectedSheetIdx] ?? activePreviewSheet.sheetName}
                  onChange={(e) =>
                    setSheetSubTitles((prev) => ({
                      ...prev,
                      [selectedSheetIdx]: e.target.value,
                    }))
                  }
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white dark:bg-emerald-950/90 border border-sky-300 dark:border-sky-700 text-xs font-semibold"
                />
              </div>
            )}
          </div>

          {/* Anchor Mappings for Selected Preview Sheet */}
          {activePreviewMapping && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              {[
                { label: t(lang, 'නම/විෂය තීරුව *', 'Title/Name Col *', 'பெயர் நெடுவரிசை *'), val: activePreviewMapping.title, key: 'title' as const },
                { label: t(lang, 'යොමු අංකය', 'Ref No Col', 'குறிப்பு எண்'), val: activePreviewMapping.ref, key: 'ref' as const },
                { label: t(lang, 'ජා.හැ./ලි.අංකය', 'NIC/Reg Col', 'தே.அ.அ/பதிவு'), val: activePreviewMapping.nic, key: 'nic' as const },
                { label: t(lang, 'වසම (GN)', 'GN Div Col', 'பிரிவு'), val: activePreviewMapping.gn, key: 'gn' as const },
                { label: t(lang, 'දිනය', 'Date Col', 'திகதி'), val: activePreviewMapping.date, key: 'date' as const },
                { label: t(lang, 'මුදල/අගය', 'Value/Amt Col', 'மதிப்பு'), val: activePreviewMapping.val, key: 'val' as const },
                { label: t(lang, 'සටහන්', 'Remarks Col', 'குறிப்பு'), val: activePreviewMapping.remarks, key: 'remarks' as const },
              ].map((m) => (
                <div key={m.key}>
                  <label className="block text-[10px] font-bold text-emerald-900/70 dark:text-emerald-200 mb-1">
                    {m.label}
                  </label>
                  <select
                    value={m.val}
                    onChange={(e) => updateActiveSheetMapping({ [m.key]: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs"
                  >
                    <option value="">— Auto —</option>
                    {activePreviewSheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          {/* Data Rows Preview */}
          <div className="overflow-x-auto max-h-56 rounded-xl border border-emerald-900/12 dark:border-emerald-400/20">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-emerald-950/8 dark:bg-emerald-900/50 text-emerald-950 dark:text-emerald-100 font-semibold">
                  <th className="py-2 px-2.5">#</th>
                  {activePreviewSheet.headers.map((h) => (
                    <th key={h} className="py-2 px-2.5 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/10 dark:divide-emerald-400/15">
                {activePreviewSheet.rows.slice(0, 8).map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-1.5 px-2.5 font-mono-tabular text-emerald-900/60 dark:text-emerald-300">
                      {idx + 1}
                    </td>
                    {activePreviewSheet.headers.map((h) => (
                      <td key={h} className="py-1.5 px-2.5 max-w-[180px] truncate">
                        {row[h] || '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {!createSubSectionsFromExcel ? (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-emerald-950 dark:text-emerald-100">
                <input
                  type="checkbox"
                  checked={applySchemaOnSubmit}
                  onChange={(e) => setApplySchemaOnSubmit(e.target.checked)}
                  className="accent-emerald-700"
                />
                <span>
                  {t(
                    lang,
                    'මෙම Excel තීරු ආකෘතිය (Fields) දත්ත ඇතුළත් කිරීමේ පෝරමය ලෙස සුරකින්න',
                    'Save these Excel columns as the sub-section data-entry form fields',
                    'இந்த Excel நெடுவரிசைகளை படிவப் புலங்களாகச் சேமிக்கவும்'
                  )}
                </span>
              </label>
            ) : (
              <span className="text-[11px] font-semibold text-sky-900 dark:text-sky-200">
                {t(
                  lang,
                  'සෑම Sheet එකකම තීරු අනුව නව පෝරමයන් ස්වයංක්‍රීයව සකස් වේ.',
                  'Form fields will be auto-configured per uploaded sheet.',
                  'ஒவ்வொரு தாளுக்கும் படிவப் புலங்கள் தானாகவே அமைக்கப்படும்.'
                )}
              </span>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleApplyExcelSchemaOnly}
                className="px-3.5 py-2 rounded-xl border border-emerald-900/20 dark:border-emerald-400/25 text-xs font-semibold text-emerald-950 dark:text-emerald-100 hover:bg-white dark:hover:bg-emerald-900/50"
              >
                {createSubSectionsFromExcel
                  ? t(lang, 'උප කොටස් හා Fields පමණක් සාදන්න', 'Create Sub-Section(s) & Form Only', 'துணைப் பிரிவை மட்டும் உருவாக்கு')
                  : t(lang, 'Form Fields පමණක් සකසන්න', 'Apply Form Columns Only', 'படிவ புலங்களை மட்டும் சேமி')}
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  (createSubSectionsFromExcel
                    ? parsedWorkbook.sheets.every((s) => s.rows.length === 0)
                    : activePreviewSheet.rows.length === 0)
                }
                onClick={handleSubmitExcelImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busy
                    ? t(lang, 'ඇතුළත් කරමින්...', 'Submitting...', 'சமர்ப்பிக்கிறது...')
                    : createSubSectionsFromExcel
                    ? t(
                        lang,
                        `උප කොටස් ${parsedWorkbook.sheets.length} සාදා පේළි Submit කරන්න`,
                        `Create Sub-Section(s) & Submit Rows`,
                        `துணைப் பிரிவு & பதிவுகளை சமர்ப்பிக்கவும்`
                      )
                    : t(
                        lang,
                        `පේළි ${activePreviewSheet.rows.length} Submit කරන්න`,
                        `Submit ${activePreviewSheet.rows.length} Rows`,
                        `${activePreviewSheet.rows.length} வரிசைகளை சமர்ப்பிக்கவும்`
                      )}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Active Form Columns Builder: Add + Edit + Remove ANY Unwanted Field + Reset Defaults */}
      <section className="glass-surface rounded-2xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-emerald-950 dark:text-emerald-50 mb-2">
              {t(
                lang,
                'සක්‍රීය දත්ත ක්ෂේත්‍ර (Form Fields — අලුතින් එක් කරන්න, සංස්කරණය කරන්න හෝ අනවශ්‍ය ක්ෂේත්‍ර ඉවත් කරන්න):',
                'Active Form Fields (Add, Edit, or Remove Any Unwanted Field):',
                'செயலில் உள்ள படிவப் புலங்கள் (சேர்க்க / திருத்த / நீக்க):'
              )}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {activeColumns.map((col) => {
                const isBeingEdited = editingFieldKey === col.key;
                return (
                  <span
                    key={col.key}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                      isBeingEdited
                        ? 'bg-sky-100 dark:bg-sky-900/70 border-sky-500 text-sky-950 dark:text-sky-50 font-bold'
                        : col.isCustom
                        ? 'bg-amber-50 dark:bg-amber-950/55 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 font-semibold'
                        : 'bg-white/85 dark:bg-emerald-950/65 border-emerald-900/15 dark:border-emerald-400/20 text-emerald-950 dark:text-emerald-100'
                    }`}
                  >
                    <span>{col.label}</span>
                    <span className="text-[9px] opacity-65 uppercase">({col.fieldType})</span>
                    {(canCreate || canEdit) && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditingField(col)}
                          title={t(lang, 'ක්ෂේත්‍රය සංස්කරණය කරන්න', 'Edit field', 'திருத்த')}
                          className="p-0.5 rounded hover:bg-sky-500/15 text-sky-700 dark:text-sky-300 ml-0.5"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        {activeColumns.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveField(col.key)}
                            title={t(lang, 'අනවශ්‍ය ක්ෂේත්‍රය ඉවත් කරන්න', 'Remove field', 'நீக்கு')}
                            className="p-0.5 rounded hover:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          {(canCreate || canEdit) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={handleResetDefaultFields}
                title={t(lang, 'පෙරනිමි ක්ෂේත්‍ර නැවත ලබාගන්න', 'Restore default columns', 'இயல்புநிலை')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-900/15 dark:border-emerald-400/25 bg-white/80 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100 text-xs font-semibold hover:bg-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'පෙරනිමි ක්ෂේත්‍ර', 'Reset Defaults', 'மீட்டமை')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingFieldKey(null);
                  setShowAddFieldBox((v) => !v);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, '+ අමතර ක්ෂේත්‍රයක් එක් කරන්න', '+ Add Extra Field', '+ கூடுதல் புலம் சேர்க்க')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Inline Edit Field Box */}
        {editingFieldKey && (
          <form
            onSubmit={handleSaveEditedField}
            className="pt-3 border-t border-sky-300/60 dark:border-sky-700/50 flex flex-wrap items-end gap-2.5 bg-sky-50/60 dark:bg-sky-950/35 p-3 rounded-xl"
          >
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-bold text-sky-950 dark:text-sky-100 mb-1">
                {t(lang, 'ක්ෂේත්‍රයේ නම සංස්කරණය කරන්න (Edit Field Label)', 'Edit Field Label', 'புலத்தின் பெயரைத் திருத்தவும்')}
              </label>
              <input
                type="text"
                required
                value={editFieldLabel}
                onChange={(e) => setEditFieldLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-sky-400 dark:border-sky-600 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-sky-950 dark:text-sky-100 mb-1">
                {t(lang, 'දත්ත වර්ගය', 'Field Type', 'வகை')}
              </label>
              <select
                value={editFieldType}
                onChange={(e) => setEditFieldType(e.target.value as DynamicFieldType)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-sky-400 dark:border-sky-600 text-xs"
              >
                <option value="text">{t(lang, 'වචන / පෙළ (Text)', 'Text', 'உரை')}</option>
                <option value="number">{t(lang, 'සංඛ්‍යා / මුදල (Number)', 'Number / Amount', 'எண் / தொகை')}</option>
                <option value="date">{t(lang, 'දිනය (Date)', 'Date', 'திகதி')}</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setEditingFieldKey(null)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold"
            >
              {APP_STRINGS.actions.cancel[lang]}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t(lang, 'වෙනස්කම සුරකින්න', 'Update Field', 'புதுப்பிக்கவும்')}</span>
            </button>
          </form>
        )}

        {/* Inline Add Extra Field Box */}
        {showAddFieldBox && (
          <form
            onSubmit={handleAddExtraField}
            className="pt-3 border-t border-emerald-900/10 dark:border-emerald-400/15 flex flex-wrap items-end gap-2.5"
          >
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-bold text-emerald-900/75 dark:text-emerald-200 mb-1">
                {t(lang, 'නව අමතර ක්ෂේත්‍රයේ නම (Extra Field Name)', 'Extra Field Label', 'புதிய புலத்தின் பெயர்')}
              </label>
              <input
                type="text"
                required
                value={extraLabel}
                onChange={(e) => setExtraLabel(e.target.value)}
                placeholder={t(lang, 'උදා: වවුචර් අංකය / සමිතිය / ලිපිනය', 'e.g. Voucher No / Organization / Type', 'எ.கா: வவுச்சர் எண்')}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-emerald-900/75 dark:text-emerald-200 mb-1">
                {t(lang, 'දත්ත වර්ගය', 'Field Type', 'வகை')}
              </label>
              <select
                value={extraType}
                onChange={(e) => setExtraType(e.target.value as DynamicFieldType)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs"
              >
                <option value="text">{t(lang, 'වචන / පෙළ (Text)', 'Text', 'உரை')}</option>
                <option value="number">{t(lang, 'සංඛ්‍යා / මුදල (Number)', 'Number / Amount', 'எண் / தொகை')}</option>
                <option value="date">{t(lang, 'දිනය (Date)', 'Date', 'திகதி')}</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800"
            >
              {t(lang, 'ක්ෂේත්‍රය සුරකින්න', 'Save Field', 'சேமி')}
            </button>
          </form>
        )}
      </section>

      {/* Universal Filter Bar (Keyword/Anything, Year, Month, Value Range, Status) + Exports */}
      <section className="glass-surface rounded-2xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-950 dark:text-emerald-50">
            <Filter className="w-4 h-4 text-emerald-800 dark:text-emerald-300" />
            <span>
              {t(
                lang,
                'සියලුම තොරතුරු පෙරහන් කරන්න (වචන, වර්ෂය, මාසය, අගය හෝ ඕනෑම තොරතුරක්)',
                'Universal Filter (Keywords, Year, Month, Value Range, or Any Field)',
                'அனைத்து தகவல்களையும் வடிகட்டுக (சொல், ஆண்டு, மாதம், மதிப்பு)'
              )}
            </span>
          </div>

          {canExport && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t(lang, 'PDF මුද්‍රණය', 'PDF Print', 'PDF அச்சு')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportWord}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{t(lang, 'Word බාගත', 'Word (.doc)', 'Word பதிவிறக்கம்')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{t(lang, 'Excel බාගත', 'Excel (.xlsx)', 'Excel பதிவிறக்கம்')}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-emerald-900/45 dark:text-emerald-200/50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                lang,
                'ඕනෑම වචනයක්, නමක්, NIC, වසමක් හෝ Excel අගයක් සොයන්න...',
                'Search keyword, name, NIC, GN, or any custom field...',
                'எந்தவொரு சொல், பெயர், தே.அ.அ தேடுக...'
              )}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs"
            />
          </div>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs"
          >
            <option value="all">{t(lang, 'සියලු වර්ෂ (Year)', 'All Years', 'அனைத்து ஆண்டுகள்')}</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs"
          >
            <option value="all">{t(lang, 'සියලු මාස (Month)', 'All Months', 'அனைத்து மாதங்கள்')}</option>
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {lang === 'si' ? m.si : lang === 'ta' ? m.ta : m.en}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SubjectRecordStatus)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs"
          >
            <option value="all">{t(lang, 'සියලු තත්ත්වයන්', 'All Statuses', 'அனைத்து நிலைகள்')}</option>
            {(Object.keys(RECORD_STATUS_META) as SubjectRecordStatus[]).map((st) => (
              <option key={st} value={st}>
                {RECORD_STATUS_META[st][lang]}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min="0"
              value={minValFilter}
              onChange={(e) => setMinValFilter(e.target.value)}
              placeholder={t(lang, 'අවම අගය', 'Min', 'குறைந்த')}
              className="w-1/2 px-2.5 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-mono-tabular"
            />
            <input
              type="number"
              min="0"
              value={maxValFilter}
              onChange={(e) => setMaxValFilter(e.target.value)}
              placeholder={t(lang, 'උපරිම', 'Max', 'அதிக')}
              className="w-1/2 px-2.5 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-mono-tabular"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900/80 dark:text-emerald-200/85 pt-1">
          <div className="flex items-center gap-4">
            <span>
              {t(lang, 'පෙරහන් කළ වාර්තා', 'Filtered Records', 'வடிகட்டிய பதிவுகள்')}:{' '}
              <strong className="font-mono-tabular text-emerald-950 dark:text-white">
                {filteredRecords.length} / {scopedRecords.length}
              </strong>
            </span>
            <span>
              {t(lang, 'මුළු අගය / මුදල', 'Total Value', 'மொத்த மதிப்பு')}:{' '}
              <strong className="font-mono-tabular text-emerald-950 dark:text-white">
                {totalFilteredValue.toLocaleString()}
              </strong>
            </span>
          </div>
          {(searchQuery || yearFilter !== 'all' || monthFilter !== 'all' || statusFilter !== 'all' || minValFilter || maxValFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setYearFilter('all');
                setMonthFilter('all');
                setStatusFilter('all');
                setMinValFilter('');
                setMaxValFilter('');
              }}
              className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 underline"
            >
              {t(lang, 'පෙරහන් ඉවත් කරන්න', 'Clear Filters', 'வடிப்பான்களை நீக்கு')}
            </button>
          )}
        </div>
      </section>

      {/* Records Data Table (Dynamic Columns Driven by activeColumns) */}
      <section className="glass-surface rounded-2xl p-4 sm:p-5 overflow-x-auto">
        {filteredRecords.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
              {t(
                lang,
                'මෙම අංශය සඳහා තවමත් දත්ත ඇතුළත් කර නොමැත (හෝ පෙරහනට නොගැලපේ).',
                'No records match the current filters for this sub-section yet.',
                'இந்தப் பிரிவுக்கு இன்னும் பதிவுகள் இல்லை.'
              )}
            </p>
            <p className="text-xs text-emerald-900/65 dark:text-emerald-200/70">
              {t(
                lang,
                'ඉහත "Excel Book Upload" හෝ "නව දත්තයක් එක් කරන්න" බොත්තම භාවිතයෙන් දත්ත Submit කරන්න.',
                'Use "Upload Excel (.xlsx)" or "Add Record" above to populate and submit records.',
                'மேலே உள்ள Excel பதிவேற்றம் அல்லது புதிய பதிவு பொத்தானைப் பயன்படுத்தவும்.'
              )}
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-emerald-900/15 dark:border-emerald-400/20 text-emerald-900/75 dark:text-emerald-200/80">
                {activeColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`py-2.5 px-2.5 whitespace-nowrap ${
                      col.fieldType === 'number' || col.key === 'numericValue' ? 'text-right' : ''
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="py-2.5 px-2.5 whitespace-nowrap">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">{t(lang, 'නිලධාරී', 'Officer', 'உத்தியோகத்தர்')}</th>
                <th className="py-2.5 pl-2.5 text-right no-print">{t(lang, 'ක්‍රියා', 'Actions', 'செயல்கள்')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-900/10 dark:divide-emerald-400/15">
              {filteredRecords.map((rec) => {
                const stMeta = RECORD_STATUS_META[rec.status] || RECORD_STATUS_META.pending;
                return (
                  <tr
                    key={rec.id}
                    className="hover:bg-emerald-950/[0.025] dark:hover:bg-emerald-400/[0.04]"
                  >
                    {activeColumns.map((col) => {
                      const val = getCellDisplayValue(rec, col);
                      const isNumeric = col.fieldType === 'number' || col.key === 'numericValue';
                      return (
                        <td
                          key={col.key}
                          className={`py-2.5 px-2.5 ${
                            isNumeric
                              ? 'text-right font-mono-tabular font-semibold whitespace-nowrap'
                              : col.key === 'recordDate' || col.key === 'referenceNo' || col.key === 'nicOrRegNo'
                              ? 'font-mono-tabular whitespace-nowrap'
                              : 'max-w-[200px] truncate'
                          } ${col.key === 'titleOrName' ? 'font-semibold text-emerald-950 dark:text-emerald-50' : ''}`}
                          title={val}
                        >
                          {val}
                        </td>
                      );
                    })}
                    <td className={`py-2.5 px-2.5 whitespace-nowrap ${stMeta.cls}`}>
                      {stMeta[lang]}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap text-emerald-900/75 dark:text-emerald-200/80">
                      {rec.submittedByName}
                    </td>
                    <td className="py-2.5 pl-2.5 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        {canEdit && (!isNormalOfficer || rec.submittedByUid === currentUserUid) && (
                          <button
                            type="button"
                            onClick={() => openEditEntryModal(rec)}
                            className="p-1.5 rounded-lg text-emerald-800 dark:text-emerald-300 hover:bg-emerald-900/10"
                            title="Edit"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (!isNormalOfficer || rec.submittedByUid === currentUserUid) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="p-1.5 rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-500/10"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Print Footer Signatures */}
        <div className="print-only mt-12 pt-6 border-t border-slate-300 grid grid-cols-3 gap-8 text-xs text-center text-black">
          <div>
            <p className="border-t border-black pt-1 mt-8 font-semibold">
              {t(lang, 'සකස් කළ විෂය / ලේඛන නිලධාරී', 'Prepared by Subject / Records Officer', 'தயாரித்த உத்தியோகத்தர்')}
            </p>
          </div>
          <div>
            <p className="border-t border-black pt-1 mt-8 font-semibold">
              {t(lang, 'අංශ ප්‍රධානි නිර්දේශය', 'Recommended by Section Head', 'பிரிவுத் தலைவர் பரிந்துரை')}
            </p>
          </div>
          <div>
            <p className="border-t border-black pt-1 mt-8 font-semibold">
              {t(lang, 'ප්‍රාදේශීය ලේකම් / සහකාර ප්‍රා. ලේකම්', 'Divisional Secretary / Asst. DS', 'பிரதேச செயலாளர்')}
            </p>
          </div>
        </div>
      </section>

      {/* Add / Edit Record Modal (Fully Driven by activeColumns) */}
      {showEntryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/60 backdrop-blur-sm no-print">
          <div className="glass-surface rounded-3xl w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <div>
                <h3 className="font-display font-bold text-lg text-emerald-950 dark:text-emerald-50">
                  {editingRecord
                    ? t(lang, 'වාර්තාව සංස්කරණය කරන්න', 'Edit Record', 'பதிவைத் திருத்தவும்')
                    : t(lang, 'නව දත්තයක් ඇතුළත් කරන්න', 'Submit New Record', 'புதிய பதிவைச் சமர்ப்பிக்கவும்')}
                </h3>
                <p className="text-xs text-emerald-900/70 dark:text-emerald-200/80">
                  {activeSectionTitle} {activeSubTitle ? `· ${activeSubTitle}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEntryModal(false)}
                className="p-1.5 rounded-lg hover:bg-emerald-900/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRecord} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeColumns.map((col) => {
                  if (col.key === 'referenceNo') {
                    return (
                      <div key={col.key}>
                        <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                          {col.label}
                        </label>
                        <input
                          type="text"
                          value={formRef}
                          onChange={(e) => setFormRef(e.target.value)}
                          required
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                        />
                      </div>
                    );
                  }
                  if (col.key === 'recordDate') {
                    return (
                      <div key={col.key}>
                        <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                          {col.label} *
                        </label>
                        <input
                          type="date"
                          required
                          value={formDate}
                          onChange={(e) => setFormDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                        />
                      </div>
                    );
                  }
                  if (col.key === 'titleOrName') {
                    return (
                      <div key={col.key} className="sm:col-span-2">
                        <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                          {col.label} *
                        </label>
                        <input
                          type="text"
                          required
                          value={formTitle}
                          onChange={(e) => setFormTitle(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                        />
                      </div>
                    );
                  }
                  if (col.key === 'nicOrRegNo') {
                    return (
                      <div key={col.key}>
                        <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                          {col.label}
                        </label>
                        <input
                          type="text"
                          value={formNic}
                          onChange={(e) => setFormNic(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                        />
                      </div>
                    );
                  }
                  if (col.key === 'gnDivision') {
                    return (
                      <div key={col.key}>
                        <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                          {col.label}
                        </label>
                        <input
                          type="text"
                          list={`gn-list-${sectionId}`}
                          value={formGn}
                          onChange={(e) => setFormGn(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                        />
                        <datalist id={`gn-list-${sectionId}`}>
                          {gnOptions.map((g) => (
                            <option key={g} value={g} />
                          ))}
                        </datalist>
                      </div>
                    );
                  }
                  if (col.key === 'numericValue') {
                    return (
                      <div key={col.key}>
                        <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                          {col.label}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={formValue}
                          onChange={(e) => setFormValue(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25 font-mono-tabular"
                        />
                      </div>
                    );
                  }
                  if (col.key === 'remarks') {
                    return (
                      <div key={col.key} className="sm:col-span-2">
                        <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                          {col.label}
                        </label>
                        <textarea
                          rows={2}
                          value={formRemarks}
                          onChange={(e) => setFormRemarks(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                        />
                      </div>
                    );
                  }

                  // Dynamic / Excel / Custom Field
                  return (
                    <div key={col.key}>
                      <label className="block font-semibold text-emerald-950 dark:text-emerald-100 mb-1">
                        {col.label}
                      </label>
                      <input
                        type={col.fieldType === 'number' ? 'number' : col.fieldType === 'date' ? 'date' : 'text'}
                        value={formDynamic[col.label] ?? formDynamic[col.key] ?? ''}
                        onChange={(e) =>
                          setFormDynamic((prev) => ({
                            ...prev,
                            [col.label]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                      />
                    </div>
                  );
                })}

                <div>
                  <label className="block font-bold text-emerald-950 dark:text-emerald-100 mb-1">
                    {t(lang, 'තත්ත්වය (Status)', 'Status', 'நிலை')}
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as SubjectRecordStatus)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/90 border border-emerald-900/15 dark:border-emerald-400/25"
                  >
                    {(Object.keys(RECORD_STATUS_META) as SubjectRecordStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {RECORD_STATUS_META[st][lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="px-4 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/25 font-semibold"
                >
                  {APP_STRINGS.actions.cancel[lang]}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 text-white font-semibold hover:bg-emerald-800 disabled:opacity-60"
                >
                  {busy
                    ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                    : t(lang, 'දත්ත Submit කරන්න', 'Submit Record', 'சமர்ப்பிக்கவும்')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          lang={lang}
          title={t(lang, 'වාර්තාව මකන්නද?', 'Delete Record?', 'பதிவை நீக்கவா?')}
          description={t(
            lang,
            `"${deleteTarget.titleOrName}" (${deleteTarget.referenceNo}) ස්ථිරවම මැකීමට අවශ්‍ය බව තහවුරු කරන්න.`,
            `Confirm permanent deletion of "${deleteTarget.titleOrName}" (${deleteTarget.referenceNo}).`,
            `"${deleteTarget.titleOrName}" பதிவை நிரந்தரமாக நீக்க உறுதிப்படுத்தவும்.`
          )}
          confirmLabel={APP_STRINGS.actions.delete[lang]}
          cancelLabel={APP_STRINGS.actions.cancel[lang]}
          variant="danger"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={async () => {
            const target = deleteTarget;
            setDeleteTarget(null);
            await onDeleteRecord(target);
          }}
        />
      )}

      {selectedDetailOfficer && (
        <OfficerWorkspaceDetailModal
          officer={selectedDetailOfficer}
          sectionId={sectionId}
          sectionLabel={activeSectionTitle}
          records={records}
          officerProgress={officerProgress}
          lang={lang}
          onClose={() => setSelectedDetailOfficer(null)}
        />
      )}

      {deleteSubTarget && onDeleteSubSection && deleteSubTarget.schemaDocId && (
        <ConfirmDialog
          open={Boolean(deleteSubTarget)}
          lang={lang}
          title={t(lang, 'උප කොටස ඉවත් කරන්නද?', 'Remove Custom Sub-Section?', 'துணைப் பிரிவை நீக்கவா?')}
          description={t(
            lang,
            `"${deleteSubTarget.label}" උප කොටස ඉවත් කිරීමට තහවුරු කරන්න.`,
            `Confirm removing the custom sub-section "${deleteSubTarget.label}".`,
            `"${deleteSubTarget.label}" துணைப் பிரிவை நீக்க உறுதிப்படுத்தவும்.`
          )}
          confirmLabel={APP_STRINGS.actions.delete[lang]}
          cancelLabel={APP_STRINGS.actions.cancel[lang]}
          variant="danger"
          onCancel={() => setDeleteSubTarget(null)}
          onConfirm={async () => {
            const docId = deleteSubTarget.schemaDocId!;
            setDeleteSubTarget(null);
            await onDeleteSubSection(docId);
            setActiveSubSectionId(visibleSubSections.find((s) => s.id !== deleteSubTarget.id)?.id || 'main');
          }}
        />
      )}
    </div>
  );
};
