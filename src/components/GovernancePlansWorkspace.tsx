import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Columns3,
  Download,
  Edit3,
  Eraser,
  FileSpreadsheet,
  FileText,
  Layers,
  Link2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  GovernanceModuleId,
  GovernancePlanRecord,
  GovernancePlanStatus,
  OfficerProgress,
  ReportingPeriodScope,
  SectionFieldDefinition,
  SectionSchema,
  StaffMember,
  SubSectionId,
} from '../types';
import { GovernancePlanInput, ResolvedIdentity } from '../services/firestoreService';
import { GOVERNANCE_MODULE_TEMPLATES } from '../utils/dsGovernanceTemplates';
import {
  exportRowsToExcelXlsx,
  exportRowsToWordDoc,
  ParsedDocumentResult,
  parseUploadedExcelOrWordFile,
} from '../utils/exportAndExcelUtils';
import { DS_BRANCH_AND_SOCIAL_OPTIONS, DS_DIVISIONS, isExecutiveRole } from '../utils/sriLankaUtils';
import {
  buildUpstreamContext,
  computeProgressPeriodMetrics,
  deriveQuarterFromTextOrMonth,
  isAiPlanningModule,
  PLANNING_CASCADE_STAGES,
  REPORTING_PERIOD_OPTIONS,
  requestAiGeneratedPlan,
} from '../utils/autoFillAndAiHelpers';
import { t } from '../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { SriLankaEmblem } from './SriLankaEmblem';
import { StaffUpdatePayload } from './BranchAccessManager';
import { ModuleAccessModal, ModuleAccessScope } from './ModuleAccessModal';

interface GovernancePlansWorkspaceProps {
  moduleId: GovernanceModuleId;
  records: GovernancePlanRecord[];
  sectionSchemas: Record<string, SectionSchema>;
  staffMembers?: StaffMember[];
  officerProgress?: OfficerProgress[];
  identity: ResolvedIdentity;
  currentUserUid: string;
  lang: AppLanguage;
  onSwitchModule: (nextModuleId: GovernanceModuleId) => void;
  onSaveColumns: (moduleId: GovernanceModuleId, columns: SectionFieldDefinition[]) => Promise<void>;
  onCreate: (input: GovernancePlanInput) => Promise<void>;
  onBatchCreate: (rows: GovernancePlanInput[], sourceLabel: string) => Promise<number>;
  onUpdate: (id: string, input: Partial<GovernancePlanInput>) => Promise<void>;
  onDelete: (record: GovernancePlanRecord) => Promise<void>;
  onBatchDelete: (ids: string[]) => Promise<number>;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
}

const PLAN_YEAR_OPTIONS = ['2024', '2025', '2026', '2027', '2025-2029'];

const HR_TABS: GovernanceModuleId[] = ['hr_plan_cadre', 'hr_plan_3d_gap', 'hr_plan_priority'];

const STATUS_META: Record<
  GovernancePlanStatus,
  { si: string; en: string; ta: string; badgeCls: string }
> = {
  draft: {
    si: 'කෙටුම්පත',
    en: 'Draft',
    ta: 'வரைவு',
    badgeCls: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600',
  },
  submitted: {
    si: 'ඉදිරිපත් කළ',
    en: 'Submitted',
    ta: 'சமர்ப்பிக்கப்பட்டது',
    badgeCls: 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100 border-sky-300 dark:border-sky-600',
  },
  approved: {
    si: 'අනුමත',
    en: 'Approved',
    ta: 'அங்கீகரிக்கப்பட்டது',
    badgeCls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100 border-emerald-300 dark:border-emerald-600',
  },
  final: {
    si: 'අවසන් ප්‍රකාශිත',
    en: 'Final',
    ta: 'இறுதி',
    badgeCls: 'bg-violet-100 text-violet-900 dark:bg-violet-900/60 dark:text-violet-100 border-violet-300 dark:border-violet-600',
  },
};

type MailActionStatus = 'dispatched' | 'under_review' | 'action_taken' | 'completed';

const MAIL_ACTION_META: Record<
  MailActionStatus,
  { si: string; en: string; ta: string; badgeCls: string }
> = {
  dispatched: {
    si: 'යොමු කරන ලදී',
    en: 'Dispatched',
    ta: 'அனுப்பப்பட்டது',
    badgeCls: 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100 border-sky-300 dark:border-sky-700',
  },
  under_review: {
    si: 'පරීක්ෂා කරමින්',
    en: 'Under Review',
    ta: 'பரிசீலனையில்',
    badgeCls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100 border-amber-300 dark:border-amber-700',
  },
  action_taken: {
    si: 'ක්‍රියාමාර්ග ගන්නා ලදී',
    en: 'Action Taken',
    ta: 'நடவடிக்கை எடுக்கப்பட்டது',
    badgeCls: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/60 dark:text-indigo-100 border-indigo-300 dark:border-indigo-700',
  },
  completed: {
    si: 'සම්පූර්ණයි',
    en: 'Completed',
    ta: 'முடிவடைந்தது',
    badgeCls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100 border-emerald-300 dark:border-emerald-700',
  },
};

function sanitizeTitle(raw: string): string {
  const clean = (raw || '').trim();
  return (clean || 'Untitled Entry').slice(0, 200);
}

function sanitizeFieldKey(raw: string, idx: number): string {
  const ascii = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (ascii || `field_${idx + 1}`).slice(0, 64);
}

export const GovernancePlansWorkspace: React.FC<GovernancePlansWorkspaceProps> = ({
  moduleId,
  records,
  sectionSchemas,
  staffMembers,
  officerProgress = [],
  identity,
  currentUserUid,
  lang,
  onSwitchModule,
  onSaveColumns,
  onCreate,
  onBatchCreate,
  onUpdate,
  onDelete,
  onBatchDelete,
  onUpdateStaff,
}) => {
  const template = GOVERNANCE_MODULE_TEMPLATES[moduleId];
  const schemaKey = `schema_GOV_${moduleId as unknown as SubSectionId}`;
  const customSchema = sectionSchemas[schemaKey];
  const canManageAccess = Boolean(
    (identity.isSystemAdmin || identity.isSuperAdmin) && staffMembers && onUpdateStaff
  );
  const accessScope: ModuleAccessScope =
    moduleId === 'resource_profile'
      ? 'resource_profile'
      : moduleId.startsWith('hr_plan_')
      ? 'hr_plan'
      : moduleId === 'post_mail' || moduleId === 'inventory' || moduleId === 'maintenance'
      ? 'office_ops'
      : 'planning_general';

  const activeColumns = useMemo<SectionFieldDefinition[]>(() => {
    if (customSchema && Array.isArray(customSchema.columns) && customSchema.columns.length > 0) {
      return customSchema.columns.slice(0, 40);
    }
    return template.defaultColumns.slice(0, 40);
  }, [customSchema, template]);

  const isPostMail = moduleId === 'post_mail';
  const isHrPlan = moduleId.startsWith('hr_plan_');
  const isAiEligible = isAiPlanningModule(moduleId);
  const showCascadeAndQuarters = isAiEligible || moduleId === 'resource_profile';

  const visibleColumns = useMemo(
    () => (isPostMail ? activeColumns.filter((c) => c.key !== 'routedOfficerUid') : activeColumns),
    [activeColumns, isPostMail]
  );

  const defaultYear = moduleId === 'strategic_plan' ? '2025-2029' : '2026';
  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);
  const [selectedPeriodScope, setSelectedPeriodScope] = useState<'ALL' | ReportingPeriodScope>('ALL');
  const [selectedDivision, setSelectedDivision] = useState<string>('ALL');
  const [selectedSubCat, setSelectedSubCat] = useState<string>(
    template.subCategories?.[0]?.id || 'ALL'
  );
  const [mailFilter, setMailFilter] = useState<'all' | 'routed_to_me' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Keep subCategory aligned when moduleId changes
  React.useEffect(() => {
    setSelectedSubCat(template.subCategories?.[0]?.id || 'ALL');
    setSelectedYear(moduleId === 'strategic_plan' ? '2025-2029' : '2026');
    setSelectedPeriodScope('ALL');
    setMailFilter('all');
    setSearchQuery('');
    setToast(null);
  }, [moduleId, template.subCategories]);

  // Strict Permission Logic matching firestore.rules
  const canModifyModule = useMemo(() => {
    if (identity.isExecutiveOversight) return true;
    if (moduleId === 'resource_profile') {
      return Boolean(identity.staffProfile?.canEditResourceProfile);
    }
    if (moduleId.startsWith('hr_plan_')) {
      const hrBranches = Array.isArray(identity.staffProfile?.hrPlanBranches)
        ? identity.staffProfile.hrPlanBranches
        : [];
      return (
        identity.effectiveRole === 'section_head' ||
        identity.effectiveRole === 'branch_staff_officer' ||
        Boolean(identity.staffProfile?.canEditHrPlan) ||
        hrBranches.length > 0
      );
    }
    if (moduleId === 'post_mail') {
      return (
        Boolean(identity.staffProfile?.canEnterPostMail) ||
        Boolean(identity.staffProfile?.canManageOfficeOps) ||
        identity.effectiveRole === 'section_head' ||
        identity.effectiveRole === 'branch_staff_officer' ||
        identity.effectiveRole === 'records_officer'
      );
    }
    if (moduleId === 'inventory' || moduleId === 'maintenance') {
      return (
        Boolean(identity.staffProfile?.canManageOfficeOps) ||
        identity.effectiveRole === 'section_head' ||
        identity.effectiveRole === 'branch_staff_officer' ||
        identity.effectiveRole === 'records_officer'
      );
    }
    // action_plan, strategic_plan, activity_plan, procurement_plan -> all active officers can contribute
    return identity.isActive;
  }, [identity, moduleId]);

  const myHrNominatedBranches = useMemo(() => {
    if (identity.isExecutiveOversight) return DS_BRANCH_AND_SOCIAL_OPTIONS;
    const keys = Array.isArray(identity.staffProfile?.hrPlanBranches)
      ? identity.staffProfile.hrPlanBranches
      : [];
    if (keys.length === 0) return [];
    return DS_BRANCH_AND_SOCIAL_OPTIONS.filter((o) => keys.includes(o.key));
  }, [identity]);

  const isRoutedToCurrentUser = (rec: GovernancePlanRecord): boolean => {
    if (!isPostMail) return false;
    const targetUid = rec.fields?.routedOfficerUid || '';
    const targetBranch = rec.fields?.routedBranch || '';
    if (targetUid && targetUid === currentUserUid) return true;
    const myBranches = Array.isArray(identity.assignedBranches) ? identity.assignedBranches : [];
    if (targetBranch && (myBranches as string[]).includes(targetBranch)) return true;
    if (targetBranch === 'SOCIAL' && Array.isArray(identity.assignedSections) && identity.assignedSections.length > 0) {
      return true;
    }
    return false;
  };

  const canActOnMail = (rec: GovernancePlanRecord): boolean => {
    if (!isPostMail) return false;
    return identity.isExecutiveOversight || canModifyModule || isRoutedToCurrentUser(rec);
  };

  const canDeleteRecord = (rec: GovernancePlanRecord): boolean => {
    if (identity.isExecutiveOversight) return true;
    if (moduleId === 'resource_profile') {
      return Boolean(identity.staffProfile?.canEditResourceProfile);
    }
    if (moduleId.startsWith('hr_plan_')) {
      const hrBranches = Array.isArray(identity.staffProfile?.hrPlanBranches)
        ? identity.staffProfile.hrPlanBranches
        : [];
      return (
        identity.effectiveRole === 'section_head' ||
        identity.effectiveRole === 'branch_staff_officer' ||
        Boolean(identity.staffProfile?.canEditHrPlan) ||
        hrBranches.length > 0
      );
    }
    if (moduleId === 'post_mail' || moduleId === 'inventory' || moduleId === 'maintenance') {
      return (
        Boolean(identity.staffProfile?.canManageOfficeOps) ||
        Boolean(identity.staffProfile?.canEnterPostMail) ||
        rec.submittedByUid === currentUserUid
      );
    }
    return (
      Boolean(identity.staffProfile?.canDeleteBeneficiary) ||
      rec.submittedByUid === currentUserUid
    );
  };

  const canEditRecord = (rec: GovernancePlanRecord): boolean => {
    if (identity.isExecutiveOversight) return true;
    if (!canModifyModule) return false;
    if (
      moduleId === 'action_plan' ||
      moduleId === 'strategic_plan' ||
      moduleId === 'activity_plan' ||
      moduleId === 'procurement_plan'
    ) {
      return (
        Boolean(identity.staffProfile?.canEditBeneficiary) ||
        rec.submittedByUid === currentUserUid ||
        identity.effectiveRole === 'section_head' ||
        identity.effectiveRole === 'branch_staff_officer'
      );
    }
    return true;
  };

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Add / Edit Row Modal
  const [showRowModal, setShowRowModal] = useState(false);
  const [editingRow, setEditingRow] = useState<GovernancePlanRecord | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formYear, setFormYear] = useState(defaultYear);
  const [formPeriodScope, setFormPeriodScope] = useState<ReportingPeriodScope>('ANNUAL');
  const [formLinkedSourceId, setFormLinkedSourceId] = useState('');
  const [formLinkedSourceTitle, setFormLinkedSourceTitle] = useState('');
  const [formDivision, setFormDivision] = useState(
    identity.staffProfile?.staffDivision || DS_DIVISIONS[0]
  );
  const [formSubCat, setFormSubCat] = useState('');
  const [formStatus, setFormStatus] = useState<GovernancePlanStatus>('submitted');
  const [formFields, setFormFields] = useState<Record<string, string>>({});

  // AI Plan Auto-Generation Modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiDivision, setAiDivision] = useState(
    identity.staffProfile?.staffDivision || DS_DIVISIONS[0]
  );
  const [aiYear, setAiYear] = useState(defaultYear);
  const [aiPeriodScope, setAiPeriodScope] = useState<ReportingPeriodScope>('ANNUAL');
  const [aiPromptDetails, setAiPromptDetails] = useState('');
  const [aiRowCount, setAiRowCount] = useState<number>(5);
  const [aiUseUpstream, setAiUseUpstream] = useState<boolean>(true);
  const [aiLinkedSourceId, setAiLinkedSourceId] = useState<string>('');
  const [aiGenerating, setAiGenerating] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSummarySi, setAiSummarySi] = useState<string>('');
  const [aiDrafts, setAiDrafts] = useState<Array<GovernancePlanInput & { _selected: boolean }>>([]);

  // Custom Column Builder Modal / Panel
  const [showColsModal, setShowColsModal] = useState(false);
  const [draftCols, setDraftCols] = useState<SectionFieldDefinition[]>([]);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColType, setNewColType] = useState<'text' | 'number' | 'date'>('text');

  // Upload Excel / Word Modal
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [parsedDoc, setParsedDoc] = useState<ParsedDocumentResult | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadMode, setUploadMode] = useState<'append' | 'replace'>('append');
  const [adoptUploadedCols, setAdoptUploadedCols] = useState(false);
  const [uploadDivision, setUploadDivision] = useState(
    identity.staffProfile?.staffDivision || DS_DIVISIONS[0]
  );

  // Confirm dialogs, Access modal, Mail Action modal & Print View
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<GovernancePlanRecord | null>(null);
  const [confirmClearScope, setConfirmClearScope] = useState(false);
  const [showPrintView, setShowPrintView] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [actionModalRow, setActionModalRow] = useState<GovernancePlanRecord | null>(null);
  const [actionStatusDraft, setActionStatusDraft] = useState<MailActionStatus>('under_review');
  const [actionNoteDraft, setActionNoteDraft] = useState('');

  const moduleRecords = useMemo(
    () => records.filter((r) => r.moduleId === moduleId),
    [records, moduleId]
  );

  const periodMetrics = useMemo(
    () =>
      computeProgressPeriodMetrics(
        officerProgress,
        moduleRecords,
        selectedYear === 'ALL' ? '' : selectedYear
      ),
    [officerProgress, moduleRecords, selectedYear]
  );

  const stageCounts = useMemo(() => {
    const map: Record<number, number> = {};
    PLANNING_CASCADE_STAGES.forEach((st) => {
      map[st.stageNo] = records.filter((r) => st.relatedModuleIds.includes(r.moduleId)).length;
    });
    return map;
  }, [records]);

  const rowModalUpstream = useMemo(
    () => buildUpstreamContext(moduleId, records, formDivision, formYear, staffMembers || []),
    [moduleId, records, formDivision, formYear, staffMembers]
  );

  const aiModalUpstream = useMemo(
    () => buildUpstreamContext(moduleId, records, aiDivision, aiYear, staffMembers || []),
    [moduleId, records, aiDivision, aiYear, staffMembers]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return moduleRecords.filter((rec) => {
      if (selectedYear !== 'ALL' && rec.planYear !== selectedYear) return false;
      if (selectedPeriodScope !== 'ALL') {
        const effectiveScope = deriveQuarterFromTextOrMonth(
          rec.fields?.timeline || rec.fields?.monthPeriod || rec.fields?.bidDate || '',
          rec.periodScope
        );
        if (effectiveScope !== selectedPeriodScope) return false;
      }
      if (selectedDivision !== 'ALL' && rec.divisionName !== selectedDivision) return false;
      if (
        template.subCategories &&
        selectedSubCat !== 'ALL' &&
        (rec.subCategory || '') !== selectedSubCat
      ) {
        return false;
      }
      if (isPostMail && mailFilter === 'routed_to_me' && !isRoutedToCurrentUser(rec)) {
        return false;
      }
      if (isPostMail && mailFilter === 'pending' && (rec.fields?.actionStatus || 'dispatched') === 'completed') {
        return false;
      }
      if (q) {
        const hay = [
          rec.titleOrItem,
          rec.divisionName,
          rec.submittedByName,
          rec.linkedSourceTitle || '',
          rec.periodScope || '',
          ...Object.values(rec.fields || {}),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleRecords, selectedYear, selectedPeriodScope, selectedDivision, selectedSubCat, template.subCategories, isPostMail, mailFilter, searchQuery, currentUserUid, identity]);

  const routedBranchOfficers = useMemo(() => {
    if (!isPostMail || !staffMembers) return [];
    const targetBranch = formFields.routedBranch || '';
    return staffMembers
      .filter((m) => m.status === 'active')
      .filter((m) => {
        if (!targetBranch) return true;
        if (targetBranch === 'SOCIAL') {
          return (
            !isExecutiveRole(m.role) &&
            (!m.assignedBranches || m.assignedBranches.length === 0) &&
            ((Array.isArray(m.assignedSections) && m.assignedSections.length > 0) ||
              (m.staffDivision || '').toLowerCase().includes('social') ||
              (m.staffDivision || '').includes('සමාජ'))
          );
        }
        return Array.isArray(m.assignedBranches) && (m.assignedBranches as string[]).includes(targetBranch);
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [isPostMail, staffMembers, formFields.routedBranch]);

  const mailCounts = useMemo(() => {
    if (!isPostMail) return { all: 0, mine: 0, pending: 0 };
    return {
      all: moduleRecords.length,
      mine: moduleRecords.filter((r) => isRoutedToCurrentUser(r)).length,
      pending: moduleRecords.filter((r) => (r.fields?.actionStatus || 'dispatched') !== 'completed').length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPostMail, moduleRecords, currentUserUid, identity]);

  const handleOpenMailAction = (rec: GovernancePlanRecord) => {
    const rawSt = (rec.fields?.actionStatus || 'dispatched') as MailActionStatus;
    setActionModalRow(rec);
    setActionStatusDraft(
      rawSt === 'completed' || rawSt === 'action_taken' || rawSt === 'under_review'
        ? rawSt
        : 'under_review'
    );
    setActionNoteDraft(rec.fields?.officerActionNote || '');
  };

  const handleSubmitMailAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModalRow) return;
    setBusy(true);
    setToast(null);
    try {
      const updatedFields: Record<string, string> = {
        ...(actionModalRow.fields || {}),
        actionStatus: actionStatusDraft,
        officerActionNote: actionNoteDraft.trim().slice(0, 1000),
        actionUpdatedBy: (identity.staffProfile?.displayName || identity.staffProfile?.email || 'Officer').slice(0, 120),
        actionUpdatedDate: new Date().toISOString().slice(0, 10),
      };
      // Strictly send only ['fields', 'status'] (+ updatedByUid/updatedAt in service) to satisfy canActOnRoutedMail
      await onUpdate(actionModalRow.id, {
        fields: updatedFields,
        status: actionStatusDraft === 'completed' ? 'approved' : 'submitted',
      });
      setActionModalRow(null);
      setToast({
        type: 'ok',
        text: t(lang, 'ලිපියේ ක්‍රියාමාර්ගය යාවත්කාලීන කරන ලදී.', 'Mail action updated.', 'தபால் நடவடிக்கை புதுப்பிக்கப்பட்டது.'),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update mail action.',
      });
    } finally {
      setBusy(false);
    }
  };

  const deletableInScope = useMemo(
    () => filteredRecords.filter((r) => canDeleteRecord(r)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredRecords, identity, currentUserUid, moduleId]
  );

  const openAddModal = () => {
    setEditingRow(null);
    setFormTitle('');
    setFormYear(selectedYear === 'ALL' ? defaultYear : selectedYear);
    setFormPeriodScope(selectedPeriodScope === 'ALL' ? 'ANNUAL' : selectedPeriodScope);
    setFormLinkedSourceId('');
    setFormLinkedSourceTitle('');
    setFormDivision(
      selectedDivision !== 'ALL'
        ? selectedDivision
        : isHrPlan && myHrNominatedBranches.length > 0
        ? myHrNominatedBranches[0].divisionName
        : identity.staffProfile?.staffDivision || DS_DIVISIONS[0]
    );
    setFormSubCat(
      template.subCategories
        ? selectedSubCat !== 'ALL'
          ? selectedSubCat
          : template.subCategories[0]?.id || ''
        : ''
    );
    setFormStatus('submitted');
    const emptyMap: Record<string, string> = {};
    activeColumns.forEach((c) => {
      emptyMap[c.key] = '';
    });
    if (isPostMail) {
      emptyMap.actionStatus = 'dispatched';
      emptyMap.mailDate = new Date().toISOString().slice(0, 10);
    }
    setFormFields(emptyMap);
    setShowRowModal(true);
  };

  const openEditModal = (rec: GovernancePlanRecord) => {
    setEditingRow(rec);
    setFormTitle(rec.titleOrItem);
    setFormYear(rec.planYear || defaultYear);
    setFormPeriodScope(rec.periodScope || 'ANNUAL');
    setFormLinkedSourceId(rec.linkedSourceId || '');
    setFormLinkedSourceTitle(rec.linkedSourceTitle || '');
    setFormDivision(rec.divisionName || DS_DIVISIONS[0]);
    setFormSubCat(rec.subCategory || '');
    setFormStatus(rec.status || 'submitted');
    const populated: Record<string, string> = {};
    activeColumns.forEach((c) => {
      populated[c.key] = rec.fields?.[c.key] ?? rec.fields?.[c.label] ?? '';
    });
    Object.entries(rec.fields || {}).forEach(([k, v]) => {
      if (!(k in populated)) populated[k] = v;
    });
    setFormFields(populated);
    setShowRowModal(true);
  };

  const handleApplyUpstreamAutoFill = (sourceId: string) => {
    setFormLinkedSourceId(sourceId);
    const src = rowModalUpstream.matchedUpstreamRecords.find((r) => r.id === sourceId);
    if (!src) {
      setFormLinkedSourceTitle('');
      return;
    }
    setFormLinkedSourceTitle(src.titleOrItem.slice(0, 200));
    if (src.divisionName) setFormDivision(src.divisionName);
    if (src.periodScope) setFormPeriodScope(src.periodScope);
    if (!formTitle.trim()) {
      setFormTitle(src.titleOrItem.slice(0, 200));
    }
    setFormFields((prev) => {
      const next = { ...prev };
      const f = src.fields || {};
      activeColumns.forEach((col, idx) => {
        if (next[col.key] && next[col.key].trim() !== '') return;
        if (f[col.key]) {
          next[col.key] = f[col.key];
          return;
        }
        if (idx === 0) {
          next[col.key] = src.titleOrItem;
        } else if (col.key.toLowerCase().includes('goal') || col.key.toLowerCase().includes('pillar')) {
          next[col.key] = f.strategicGoal || f.pillar || f.gapSummary || src.titleOrItem;
        } else if (col.key.toLowerCase().includes('program') || col.key.toLowerCase().includes('activity')) {
          next[col.key] = f.activityName || f.program || src.titleOrItem;
        } else if (col.key.toLowerCase().includes('budget') || col.key.toLowerCase().includes('cost')) {
          next[col.key] = f.budget || f.estCost || f.allocatedBudget || '';
        } else if (col.key.toLowerCase().includes('timeline') || col.key.toLowerCase().includes('period')) {
          next[col.key] = f.timeline || f.monthPeriod || (src.periodScope ? `${src.planYear} ${src.periodScope}` : '');
        }
      });
      return next;
    });
  };

  const openAiGeneratorModal = () => {
    setAiDivision(
      selectedDivision !== 'ALL'
        ? selectedDivision
        : isHrPlan && myHrNominatedBranches.length > 0
        ? myHrNominatedBranches[0].divisionName
        : identity.staffProfile?.staffDivision || DS_DIVISIONS[0]
    );
    setAiYear(selectedYear === 'ALL' ? defaultYear : selectedYear);
    setAiPeriodScope(selectedPeriodScope === 'ALL' ? 'ANNUAL' : selectedPeriodScope);
    setAiPromptDetails('');
    setAiRowCount(5);
    setAiUseUpstream(true);
    setAiLinkedSourceId('');
    setAiError(null);
    setAiSummarySi('');
    setAiDrafts([]);
    setShowAiModal(true);
  };

  const handleGenerateAiPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiGenerating(true);
    setAiError(null);
    try {
      const selectedParent = aiModalUpstream.matchedUpstreamRecords.find((r) => r.id === aiLinkedSourceId);
      const upstreamText = aiUseUpstream
        ? [
            selectedParent
              ? `[Primary Selected Upstream Plan]: ${selectedParent.titleOrItem} (${selectedParent.divisionName}) — ${Object.entries(selectedParent.fields || {})
                  .map(([k, v]) => `${k}=${v}`)
                  .join(' | ')}`
              : '',
            aiModalUpstream.summaryText,
          ]
            .filter(Boolean)
            .join('\n')
        : '';

      const resp = await requestAiGeneratedPlan({
        moduleId,
        moduleTitle: lang === 'si' ? template.labelSi : template.labelEn,
        planYear: aiYear,
        periodScope: aiPeriodScope,
        divisionName: aiDivision,
        officerName: identity.staffProfile?.displayName || 'Officer',
        officerDesignation: identity.staffProfile?.designation || identity.effectiveRole,
        promptDetails: aiPromptDetails.trim(),
        rowCount: Math.min(10, Math.max(1, aiRowCount)),
        columns: activeColumns,
        upstreamSummary: upstreamText,
        linkedSourceId: selectedParent?.id || '',
        linkedSourceTitle: selectedParent?.titleOrItem || '',
      });

      setAiSummarySi(resp.summarySi);
      setAiDrafts(
        resp.drafts.map((d) => ({
          ...d,
          subCategory:
            d.subCategory ||
            (template.subCategories
              ? selectedSubCat !== 'ALL'
                ? selectedSubCat
                : template.subCategories[0]?.id || ''
              : ''),
          _selected: true,
        }))
      );
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : t(lang, 'AI සැලැස්ම ජනනය කිරීමේ දෝෂයකි.', 'AI plan generation failed.', 'AI திட்ட உருவாக்கம் தோல்வியுற்றது.')
      );
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSaveSelectedAiDrafts = async () => {
    const selected = aiDrafts.filter((d) => d._selected);
    if (selected.length === 0) return;
    setBusy(true);
    setAiError(null);
    try {
      const payload: GovernancePlanInput[] = selected.map(({ _selected: _, ...item }) => {
        const cleanFields: Record<string, string> = {};
        Object.entries(item.fields || {})
          .slice(0, 40)
          .forEach(([k, v]) => {
            cleanFields[k] = String(v ?? '').slice(0, 1000);
          });
        return {
          ...item,
          subCategory: item.subCategory ? item.subCategory.slice(0, 48) : '',
          planYear: (item.planYear || aiYear).slice(0, 16),
          periodScope: item.periodScope || aiPeriodScope,
          linkedSourceId: item.linkedSourceId ? item.linkedSourceId.slice(0, 100) : '',
          linkedSourceTitle: item.linkedSourceTitle ? item.linkedSourceTitle.slice(0, 200) : '',
          divisionName: (item.divisionName || aiDivision).slice(0, 120),
          titleOrItem: sanitizeTitle(item.titleOrItem),
          fields: cleanFields,
          status: 'draft',
        };
      });
      const count = await onBatchCreate(payload, `AI Generated ${template.labelEn}`);
      setShowAiModal(false);
      setToast({
        type: 'ok',
        text: t(
          lang,
          `AI මගින් සැකසූ පේළි ${count} ක් සාර්ථකව සුරකින ලදී.`,
          `Saved ${count} AI-generated plan rows.`,
          `${count} AI வரிகள் சேமிக்கப்பட்டன.`
        ),
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to save AI drafts.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSingleAiDraftToEditor = (draft: GovernancePlanInput) => {
    setEditingRow(null);
    setFormTitle(draft.titleOrItem);
    setFormYear(draft.planYear || aiYear);
    setFormPeriodScope(draft.periodScope || aiPeriodScope);
    setFormLinkedSourceId(draft.linkedSourceId || '');
    setFormLinkedSourceTitle(draft.linkedSourceTitle || '');
    setFormDivision(draft.divisionName || aiDivision);
    setFormSubCat(draft.subCategory || '');
    setFormStatus('draft');
    const populated: Record<string, string> = {};
    activeColumns.forEach((c) => {
      populated[c.key] = draft.fields?.[c.key] ?? draft.fields?.[c.label] ?? '';
    });
    setFormFields(populated);
    setShowAiModal(false);
    setShowRowModal(true);
  };

  const handleSaveRow = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setToast(null);
    try {
      const firstColKey = activeColumns[0]?.key;
      const derivedTitle =
        formTitle.trim() ||
        (firstColKey ? formFields[firstColKey] : '') ||
        Object.values(formFields).find((v) => v.trim()) ||
        'Entry';

      const cleanFields: Record<string, string> = {};
      Object.entries(formFields)
        .slice(0, 40)
        .forEach(([k, v]) => {
          cleanFields[k] = String(v ?? '').slice(0, 1000);
        });

      const payload: GovernancePlanInput = {
        moduleId,
        subCategory: formSubCat ? formSubCat.slice(0, 48) : '',
        planYear: (formYear || defaultYear).slice(0, 16),
        periodScope: formPeriodScope,
        linkedSourceId: formLinkedSourceId ? formLinkedSourceId.slice(0, 100) : '',
        linkedSourceTitle: formLinkedSourceTitle ? formLinkedSourceTitle.slice(0, 200) : '',
        divisionName: (formDivision || DS_DIVISIONS[0]).slice(0, 120),
        titleOrItem: sanitizeTitle(derivedTitle),
        fields: cleanFields,
        status: formStatus,
      };

      if (editingRow) {
        await onUpdate(editingRow.id, payload);
        setToast({
          type: 'ok',
          text: t(lang, 'වාර්තාව යාවත්කාලීන කරන ලදී.', 'Record updated successfully.', 'பதிவு புதுப்பிக்கப்பட்டது.'),
        });
      } else {
        await onCreate(payload);
        setToast({
          type: 'ok',
          text: t(lang, 'නව දත්ත පේළිය එක් කරන ලදී.', 'New row added successfully.', 'புதிய வரிசை சேர்க்கப்பட்டது.'),
        });
      }
      setShowRowModal(false);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save entry.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLoadStarterRows = async () => {
    if (template.starterRows.length === 0) return;
    setBusy(true);
    setToast(null);
    try {
      const yearToUse = selectedYear === 'ALL' ? defaultYear : selectedYear;
      const divToUse =
        selectedDivision !== 'ALL'
          ? selectedDivision
          : identity.staffProfile?.staffDivision || DS_DIVISIONS[0];

      const relevant = template.subCategories
        ? template.starterRows.filter(
            (r) => selectedSubCat === 'ALL' || r.subCategory === selectedSubCat
          )
        : template.starterRows;
      const listToCreate = relevant.length > 0 ? relevant : template.starterRows;

      const batchPayload: GovernancePlanInput[] = listToCreate.map((row) => ({
        moduleId,
        subCategory: (row.subCategory || (selectedSubCat !== 'ALL' ? selectedSubCat : '')).slice(0, 48),
        planYear: yearToUse.slice(0, 16),
        divisionName: (row.divisionName || divToUse).slice(0, 120),
        titleOrItem: sanitizeTitle(row.titleOrItem),
        fields: row.fields,
        status: 'submitted',
      }));

      const count = await onBatchCreate(batchPayload, `${template.labelEn} Starter Rows`);
      setToast({
        type: 'ok',
        text: t(
          lang,
          `ආකෘති දත්ත පේළි ${count} ක් පූරණය කරන ලදී.`,
          `Loaded ${count} starter rows for editing.`,
          `${count} மாதிரி பதிவுகள் ஏற்றப்பட்டன.`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load starter rows.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openColumnsModal = () => {
    setDraftCols(activeColumns.map((c) => ({ ...c })));
    setNewColLabel('');
    setNewColType('text');
    setShowColsModal(true);
  };

  const handleAddDraftCol = () => {
    const label = newColLabel.trim();
    if (!label || draftCols.length >= 40) return;
    const key = sanitizeFieldKey(label, draftCols.length);
    setDraftCols((prev) => [...prev, { key, label, fieldType: newColType, isCustom: true }]);
    setNewColLabel('');
  };

  const handleSaveDraftCols = async () => {
    if (draftCols.length === 0) return;
    setBusy(true);
    try {
      await onSaveColumns(moduleId, draftCols.slice(0, 40));
      setShowColsModal(false);
      setToast({
        type: 'ok',
        text: t(lang, 'තීරු (Columns) සැකැස්ම සුරකින ලදී.', 'Table columns saved.', 'நெடுவரிசைகள் சேமிக்கப்பட்டன.'),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save columns.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setToast(null);
    try {
      const parsed = await parseUploadedExcelOrWordFile(file);
      setParsedDoc(parsed);
      setUploadFileName(file.name);
      setAdoptUploadedCols(parsed.columns.length > 0 && parsed.sourceKind === 'excel');
      setShowUploadModal(true);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to read uploaded Excel/Word file.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmUpload = async () => {
    if (!parsedDoc || parsedDoc.rows.length === 0) return;
    setBusy(true);
    setToast(null);
    try {
      let colsToUse = activeColumns;
      if (adoptUploadedCols && parsedDoc.columns.length > 0) {
        colsToUse = parsedDoc.columns.slice(0, 40);
        await onSaveColumns(moduleId, colsToUse);
      }

      if (uploadMode === 'replace' && deletableInScope.length > 0) {
        await onBatchDelete(deletableInScope.map((r) => r.id));
      }

      const yearToUse = selectedYear === 'ALL' ? defaultYear : selectedYear;
      const subCatToUse = template.subCategories
        ? selectedSubCat !== 'ALL'
          ? selectedSubCat
          : template.subCategories[0]?.id || ''
        : '';

      const mappedRows: GovernancePlanInput[] = parsedDoc.rows.map((rawObj, idx) => {
        const fields: Record<string, string> = {};
        if (adoptUploadedCols) {
          colsToUse.forEach((col) => {
            fields[col.key] = String(rawObj[col.label] ?? rawObj[col.key] ?? '').slice(0, 1000);
          });
        } else {
          // Positional + label matching onto existing template columns
          const rawValues = Object.values(rawObj);
          colsToUse.forEach((col, cIdx) => {
            const direct =
              rawObj[col.label] ??
              rawObj[col.key] ??
              (cIdx < rawValues.length ? rawValues[cIdx] : '');
            fields[col.key] = String(direct ?? '').slice(0, 1000);
          });
        }
        const firstVal =
          Object.values(fields).find((v) => v.trim() !== '') ||
          Object.values(rawObj).find((v) => String(v || '').trim() !== '') ||
          `Row ${idx + 1}`;
        return {
          moduleId,
          subCategory: subCatToUse.slice(0, 48),
          planYear: yearToUse.slice(0, 16),
          divisionName: uploadDivision.slice(0, 120),
          titleOrItem: sanitizeTitle(firstVal),
          fields,
          status: 'submitted',
        };
      });

      const importedCount = await onBatchCreate(mappedRows, uploadFileName || 'Uploaded Document');
      setShowUploadModal(false);
      setParsedDoc(null);
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${uploadFileName} වෙතින් දත්ත පේළි ${importedCount} ක් සාර්ථකව ඇතුළත් කරන ලදී.`,
          `Imported ${importedCount} rows from ${uploadFileName}.`,
          `${uploadFileName} இலிருந்து ${importedCount} பதிவுகள் இறக்குமதி செய்யப்பட்டன.`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Upload import failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportExcel = () => {
    const headers = [
      t(lang, 'වර්ෂය', 'Year', 'ஆண்டு'),
      t(lang, 'අංශය', 'Division', 'பிரிவு'),
      ...activeColumns.map((c) => c.label),
      t(lang, 'තත්ත්වය', 'Status', 'நிலை'),
      t(lang, 'යාවත්කාලීන කළේ', 'Updated By', 'புதுப்பித்தவர்'),
    ];
    const rows = filteredRecords.map((rec) => [
      rec.planYear,
      rec.divisionName,
      ...activeColumns.map((c) => rec.fields?.[c.key] ?? rec.fields?.[c.label] ?? ''),
      STATUS_META[rec.status]?.[lang] || rec.status,
      rec.submittedByName,
    ]);
    exportRowsToExcelXlsx({
      filename: `MATARA_DS_${moduleId}_${selectedYear}.xlsx`,
      sheetName: template.labelEn.slice(0, 28),
      headers,
      rows,
    });
  };

  const handleExportWord = () => {
    const headers = [
      t(lang, 'වර්ෂය', 'Year', 'ஆண்டு'),
      t(lang, 'අංශය', 'Division', 'பிரிவு'),
      ...activeColumns.map((c) => c.label),
      t(lang, 'තත්ත්වය', 'Status', 'நிலை'),
    ];
    const rows = filteredRecords.map((rec) => [
      rec.planYear,
      rec.divisionName,
      ...activeColumns.map((c) => rec.fields?.[c.key] ?? rec.fields?.[c.label] ?? ''),
      STATUS_META[rec.status]?.[lang] || rec.status,
    ]);
    exportRowsToWordDoc({
      filename: `MATARA_DS_${moduleId}_${selectedYear}.doc`,
      officeTitle: 'MATARA DS e-GOV MANAGER — මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
      sectionTitle: lang === 'si' ? template.labelSi : lang === 'ta' ? template.labelTa : template.labelEn,
      subtitle: `${t(lang, 'වර්ෂය', 'Year', 'ஆண்டு')}: ${selectedYear} | ${selectedDivision}`,
      headers,
      rows,
    });
  };

  return (
    <>
      <div className={showPrintView ? 'no-print space-y-5' : 'space-y-5'}>
        {/* Header Card */}
        <div className={`rounded-2xl p-5 border shadow-sm space-y-4 ${template.cardGradient} ${template.cardBorder}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-900/75 dark:text-emerald-200/80">
                <Layers className="w-3.5 h-3.5" />
                <span>MATARA DS e-GOV MANAGER</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-emerald-950 dark:text-emerald-50">
                {lang === 'si' ? template.labelSi : lang === 'ta' ? template.labelTa : template.labelEn}
              </h2>
              <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80 max-w-3xl">
                {lang === 'si' ? template.subtitleSi : template.subtitleEn}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManageAccess && (
                <button
                  type="button"
                  onClick={() => setShowAccessModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-xs font-semibold text-white cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t(lang, 'නිලධාරී ප්‍රවේශය', 'Officer Access', 'அதிகாரி அணுகல்')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPrintView(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/80 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-semibold text-emerald-950 dark:text-emerald-50 hover:bg-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t(lang, 'PDF මුද්‍රණය (A4)', 'Print / PDF', 'அச்சிடு / PDF')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportWord}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/80 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-semibold text-blue-900 dark:text-blue-200 hover:bg-white cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Word (.doc)</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 dark:bg-emerald-950/80 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-semibold text-emerald-900 dark:text-emerald-100 hover:bg-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel (.xlsx)</span>
              </button>
            </div>
          </div>

          {/* 5-Stage Planning Cascade Stepper (HR -> Strategic -> Action -> Activity -> Procurement) */}
          {showCascadeAndQuarters && (
            <div className="pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-950/80 dark:text-emerald-200/85">
                  {t(
                    lang,
                    'සැලසුම් අනුපිළිවෙළ (Validated Planning Cascade): HR → උපාය මාර්ගික → ක්‍රියාකාරී → ක්‍රියාකාරකම් → ප්‍රසම්පාදන',
                    'Planning Cascade Flow: HR / Resource → 5-Yr Strategic → Annual Action → Activity → Procurement',
                    'திட்டமிடல் வரிசை'
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {PLANNING_CASCADE_STAGES.map((stage, sIdx) => {
                  const isActiveStage = stage.relatedModuleIds.includes(moduleId);
                  return (
                    <React.Fragment key={stage.stageNo}>
                      <button
                        type="button"
                        onClick={() => onSwitchModule(stage.moduleId)}
                        title={stage.feedsIntoSi}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                          isActiveStage
                            ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                            : 'bg-white/85 dark:bg-emerald-950/75 text-emerald-950 dark:text-emerald-100 border-emerald-900/15 hover:bg-white'
                        }`}
                      >
                        <span>{lang === 'si' ? stage.si : lang === 'ta' ? stage.ta : stage.en}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md font-mono-tabular text-[10px] ${
                            isActiveStage
                              ? 'bg-white/25 text-white'
                              : 'bg-emerald-900/10 dark:bg-emerald-800 text-emerald-950 dark:text-emerald-100'
                          }`}
                        >
                          {stageCounts[stage.stageNo] ?? 0}
                        </span>
                      </button>
                      {sIdx < PLANNING_CASCADE_STAGES.length - 1 && (
                        <ArrowRight className="w-3.5 h-3.5 text-emerald-900/45 dark:text-emerald-300/50 hidden sm:inline" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3-Template Tabs when inside HR Plan */}
          {moduleId.startsWith('hr_plan_') && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15">
              {HR_TABS.map((hrId) => {
                const tpl = GOVERNANCE_MODULE_TEMPLATES[hrId];
                const active = hrId === moduleId;
                return (
                  <button
                    key={hrId}
                    type="button"
                    onClick={() => onSwitchModule(hrId)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                      active
                        ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900 shadow-sm'
                        : 'bg-white/80 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100 border-emerald-900/15 hover:bg-white'
                    }`}
                  >
                    {lang === 'si' ? tpl.labelSi : lang === 'ta' ? tpl.labelTa : tpl.labelEn}
                  </button>
                );
              })}
            </div>
          )}

          {/* Sub-Categories (e.g. Resource Profile 4 parts or Post Mail Inward/Outward) */}
          {template.subCategories && template.subCategories.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15">
              <button
                type="button"
                onClick={() => setSelectedSubCat('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  selectedSubCat === 'ALL'
                    ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900'
                    : 'bg-white/80 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 border-emerald-900/15'
                }`}
              >
                {t(lang, 'සියලු කොටස්', 'All Parts', 'அனைத்தும்')} ({moduleRecords.length})
              </button>
              {template.subCategories.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubCat(sub.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    selectedSubCat === sub.id
                      ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900'
                      : 'bg-white/80 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 border-emerald-900/15'
                  }`}
                >
                  {lang === 'si' ? sub.labelSi : sub.labelEn}
                </button>
              ))}
            </div>
          )}

          {/* Post / Mail Routing Filter Tabs */}
          {isPostMail && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-sky-900/10 dark:border-sky-400/15">
              {(
                [
                  { id: 'all', label: `${t(lang, 'සියලුම ලිපි', 'All Mail', 'அனைத்தும்')} (${mailCounts.all})` },
                  { id: 'routed_to_me', label: `${t(lang, 'මට / මගේ අංශයට යොමු කළ', 'Routed to My Branch / Me', 'எனக்கு / என் பிரிவிற்கு')} (${mailCounts.mine})` },
                  { id: 'pending', label: `${t(lang, 'ක්‍රියාමාර්ග අවශ්‍ය', 'Pending Action', 'நிலுவையில்')} (${mailCounts.pending})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMailFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    mailFilter === tab.id
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white/90 dark:bg-slate-900 text-sky-950 dark:text-sky-100 border-sky-300 dark:border-sky-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Nominated HR Branches indicator for non-executives */}
          {isHrPlan && !identity.isExecutiveOversight && myHrNominatedBranches.length > 0 && (
            <div className="pt-2 border-t border-emerald-900/10 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-emerald-950 dark:text-emerald-100">
                {t(lang, 'ඔබ නම් කළ HR අංශ:', 'Your Nominated HR Branch(es):', 'HR பிரிவுகள்:')}
              </span>
              {myHrNominatedBranches.map((opt) => (
                <span
                  key={opt.key}
                  className="px-2 py-0.5 rounded-md bg-purple-700 text-white font-semibold"
                >
                  {lang === 'si' ? opt.labelSi : opt.labelEn}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Separate Annual vs Quarterly Progress Strip */}
        {showCascadeAndQuarters && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedPeriodScope('ALL')}
              className={`rounded-xl p-3 border text-left transition-all cursor-pointer ${
                selectedPeriodScope === 'ALL'
                  ? 'bg-emerald-900 dark:bg-emerald-600 text-white border-emerald-900'
                  : 'glass-surface border-emerald-900/15 text-emerald-950 dark:text-emerald-50 hover:border-purple-500'
              }`}
            >
              <p className="text-[10px] font-bold uppercase opacity-80">
                {t(lang, 'සියලුම කාලසීමා', 'All Periods', 'அனைத்தும்')}
              </p>
              <p className="text-lg font-extrabold font-mono-tabular mt-0.5">{moduleRecords.length}</p>
            </button>
            {REPORTING_PERIOD_OPTIONS.map((opt) => {
              const bucket = periodMetrics[opt.id];
              const active = selectedPeriodScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedPeriodScope(opt.id)}
                  className={`rounded-xl p-3 border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                      : 'glass-surface border-emerald-900/15 text-emerald-950 dark:text-emerald-50 hover:border-purple-500'
                  }`}
                >
                  <p className="text-[10px] font-bold truncate">
                    {opt[lang]}
                  </p>
                  <div className="flex items-baseline justify-between gap-2 mt-0.5">
                    <span className="text-lg font-extrabold font-mono-tabular">
                      {bucket.planItemsCount}
                    </span>
                    <span className={`text-[10px] font-mono-tabular font-bold ${active ? 'text-white/90' : 'text-emerald-700 dark:text-emerald-300'}`}>
                      {bucket.avgPercent}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Toast Notice */}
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

        {/* Filter & Action Toolbar */}
        <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <select
              aria-label="Year Filter"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs font-bold text-emerald-950 dark:text-emerald-50 font-mono-tabular"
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
              className="px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs font-semibold text-emerald-950 dark:text-emerald-50 max-w-[230px]"
            >
              <option value="ALL">{t(lang, 'සියලුම අංශ', 'All Divisions', 'அனைத்து பிரிவுகள்')}</option>
              {DS_DIVISIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-emerald-800/60 dark:text-emerald-300/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, 'සොයන්න...', 'Search rows...', 'தேடு...')}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs text-emerald-950 dark:text-emerald-50"
              />
            </div>
          </div>

          {canModifyModule ? (
            <div className="flex flex-wrap items-center gap-2">
              {isAiEligible && (
                <button
                  type="button"
                  onClick={openAiGeneratorModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-700 to-purple-700 hover:from-violet-800 hover:to-purple-800 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{t(lang, 'AI මගින් සාදන්න', 'AI Auto-Generate', 'AI உருவாக்கு')}</span>
                </button>
              )}

              {filteredRecords.length === 0 && template.starterRows.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLoadStarterRows}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t(lang, 'ආකෘති දත්ත පූරණය', 'Load Starter Rows', 'மாதிரி தரவு ஏற்று')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'නව පේළියක් එක් කරන්න', 'Add Row', 'புதிய வரிசை')}</span>
              </button>

              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm">
                <Upload className="w-3.5 h-3.5" />
                <span>{t(lang, 'Excel / Word Upload', 'Upload Excel / Word', 'Excel / Word பதிவேற்று')}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.docx,.doc"
                  className="hidden"
                  onChange={handleFileSelected}
                />
              </label>

              <button
                type="button"
                onClick={openColumnsModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-emerald-950/80 border border-emerald-900/15 dark:border-emerald-400/25 text-xs font-semibold text-emerald-950 dark:text-emerald-100 hover:bg-emerald-50"
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>{t(lang, 'තීරු සකසන්න', 'Customize Fields', 'புலங்கள்')}</span>
              </button>

              {deletableInScope.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearScope(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-xs font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-100"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>{t(lang, 'පැරණි දත්ත මකා අලුත් කරන්න', 'Clear Old Scope', 'பழையதை அழி')}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300/70 dark:border-amber-700/70 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
              {t(
                lang,
                'නැරඹීමට සහ PDF මුද්‍රණයට ප්‍රවේශය ඇත (සංස්කරණය සඳහා බලයලත් නිලධාරීන්ට පමණි)',
                'View & Print PDF Access Only (Editing restricted to authorized officers)',
                'பார்வை & PDF அச்சு அணுகல் மட்டும்'
              )}
            </div>
          )}
        </div>

        {/* Data Table */}
        <div className="glass-surface rounded-2xl overflow-hidden">
          {filteredRecords.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileSpreadsheet className="w-10 h-10 text-emerald-700/45 dark:text-emerald-300/45 mx-auto" />
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-50">
                {t(
                  lang,
                  `${selectedYear} වර්ෂය සඳහා දත්ත තවමත් ඇතුළත් කර නොමැත.`,
                  `No entries recorded for ${selectedYear} yet.`,
                  `${selectedYear} ஆம் ஆண்டுக்கு இதுவரை பதிவுகள் இல்லை.`
                )}
              </p>
              <p className="text-xs text-emerald-900/70 dark:text-emerald-200/75 max-w-lg mx-auto">
                {canModifyModule
                  ? t(
                      lang,
                      'ඉහත "නව පේළියක් එක් කරන්න", "Excel / Word Upload" හෝ "ආකෘති දත්ත පූරණය" බොත්තම් භාවිතා කර දත්ත ඇතුළත් කරන්න.',
                      'Use "Add Row", "Upload Excel / Word", or "Load Starter Rows" above to populate data.',
                      'மேலுள்ள பொத்தான்களைப் பயன்படுத்தி தரவை உள்ளிடவும்.'
                    )
                  : t(
                      lang,
                      'බලයලත් නිලධාරියෙකු විසින් දත්ත ඇතුළත් කළ පසු මෙහි දිස්වේ.',
                      'Records will appear here once updated by the assigned officer.',
                      'அதிகாரியால் புதுப்பிக்கப்பட்டதும் இங்கே தோன்றும்.'
                    )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-emerald-950/5 dark:bg-emerald-900/35 border-b border-emerald-900/12 dark:border-emerald-400/15 text-emerald-950 dark:text-emerald-100">
                    <th className="py-3 px-3 font-bold w-10">#</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">
                      {t(lang, 'වර්ෂය / අංශය', 'Year / Division', 'ஆண்டு / பிரிவு')}
                    </th>
                    {visibleColumns.map((col) => (
                      <th key={col.key} className="py-3 px-3 font-bold min-w-[130px]">
                        {col.label}
                      </th>
                    ))}
                    <th className="py-3 px-3 font-bold whitespace-nowrap">
                      {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                    </th>
                    <th className="py-3 px-3 font-bold text-right whitespace-nowrap">
                      {t(lang, 'ක්‍රියා', 'Actions', 'செயல்கள்')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-900/8 dark:divide-emerald-400/10">
                  {filteredRecords.map((rec, idx) => {
                    const st = STATUS_META[rec.status] || STATUS_META.submitted;
                    const allowEdit = canEditRecord(rec);
                    const allowDel = canDeleteRecord(rec);
                    const allowAction = canActOnMail(rec);
                    const routedHighlight = isPostMail && isRoutedToCurrentUser(rec);
                    return (
                      <tr
                        key={rec.id}
                        className={
                          routedHighlight
                            ? 'bg-sky-50/70 dark:bg-sky-950/35 hover:bg-sky-100/70 dark:hover:bg-sky-900/35'
                            : 'hover:bg-emerald-50/45 dark:hover:bg-emerald-900/20'
                        }
                      >
                        <td className="py-2.5 px-3 font-mono-tabular text-emerald-900/60 dark:text-emerald-300/60">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="inline-block font-mono-tabular font-bold text-emerald-900 dark:text-emerald-200">
                              {rec.planYear}
                            </span>
                            {rec.periodScope && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 font-mono-tabular text-[10px] font-bold">
                                {rec.periodScope}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/75 max-w-[170px] truncate">
                            {rec.divisionName}
                          </p>
                          <p className="text-[10px] text-emerald-900/55 dark:text-emerald-300/55 truncate">
                            {rec.submittedByName}
                          </p>
                          {rec.linkedSourceTitle && (
                            <p className="text-[10px] text-violet-700 dark:text-violet-300 truncate max-w-[170px]" title={rec.linkedSourceTitle}>
                              ↳ {rec.linkedSourceTitle}
                            </p>
                          )}
                        </td>
                        {visibleColumns.map((col) => {
                          const rawVal = rec.fields?.[col.key] ?? rec.fields?.[col.label] ?? '';
                          if (isPostMail && col.key === 'routedBranch' && rawVal) {
                            const bOpt = DS_BRANCH_AND_SOCIAL_OPTIONS.find((o) => o.key === rawVal);
                            return (
                              <td key={col.key} className="py-2.5 px-3 align-top whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 text-[11px] font-bold">
                                  {bOpt ? (lang === 'si' ? bOpt.labelSi : bOpt.labelEn) : rawVal}
                                </span>
                              </td>
                            );
                          }
                          if (isPostMail && col.key === 'actionStatus') {
                            const mKey = (rawVal || 'dispatched') as MailActionStatus;
                            const mMeta = MAIL_ACTION_META[mKey];
                            return (
                              <td key={col.key} className="py-2.5 px-3 align-top whitespace-nowrap">
                                {mMeta ? (
                                  <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${mMeta.badgeCls}`}>
                                    {mMeta[lang]}
                                  </span>
                                ) : (
                                  rawVal || '—'
                                )}
                              </td>
                            );
                          }
                          return (
                            <td
                              key={col.key}
                              className={`py-2.5 px-3 align-top text-emerald-950 dark:text-emerald-50 whitespace-pre-wrap max-w-[260px] ${
                                col.fieldType === 'number' ? 'font-mono-tabular font-semibold' : ''
                              }`}
                            >
                              {rawVal || '—'}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 align-top">
                          <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${st.badgeCls}`}>
                            {st[lang]}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {allowAction && (
                              <button
                                type="button"
                                onClick={() => handleOpenMailAction(rec)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[10px] font-bold cursor-pointer"
                                title={t(lang, 'පරීක්ෂා කර ක්‍රියාමාර්ගය සටහන් කරන්න', 'Inspect & Update Action', 'நடவடிக்கை')}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{t(lang, 'ක්‍රියාමාර්ග', 'Action', 'நடவடிக்கை')}</span>
                              </button>
                            )}
                            {allowEdit && (
                              <button
                                type="button"
                                onClick={() => openEditModal(rec)}
                                className="p-1.5 rounded-lg text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                                title={t(lang, 'සංස්කරණය', 'Edit', 'திருத்து')}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {allowDel && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRow(rec)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                                title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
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
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Row Modal */}
      {showRowModal && (
        <div className="fixed inset-0 z-50 bg-emerald-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleSaveRow}
            className="glass-surface max-w-2xl w-full rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <h3 className="font-bold text-base text-emerald-950 dark:text-emerald-50">
                {editingRow
                  ? t(lang, 'වැඩසටහන් / සැලසුම් පේළිය සංස්කරණය', 'Edit Record Row', 'பதிவைத் திருத்து')
                  : t(lang, 'නව දත්ත පේළියක් ඇතුළත් කරන්න', 'Add New Row', 'புதிய வரிசை சேர்க்க')}
              </h3>
              <button type="button" onClick={() => setShowRowModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Upstream Auto-Fill Picker (HR -> Strategic -> Action -> Activity -> Procurement) */}
            {isAiEligible && rowModalUpstream.matchedUpstreamRecords.length > 0 && (
              <div className="rounded-xl bg-violet-50/80 dark:bg-violet-950/40 border border-violet-300/70 dark:border-violet-700/70 p-3 space-y-1.5">
                <label className="block text-[11px] font-bold text-violet-950 dark:text-violet-100 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>
                    {t(
                      lang,
                      'පෙර අදියරේ සැලැස්මකින් Auto-Fill කර සම්බන්ධ කරන්න (විකල්පයි / සංස්කරණය කළ හැක)',
                      'Auto-Fill & Link from Upstream Stage Plan (Optional)',
                      'முந்தைய திட்டத்திலிருந்து நிரப்புக'
                    )}
                  </span>
                </label>
                <select
                  value={formLinkedSourceId}
                  onChange={(e) => handleApplyUpstreamAutoFill(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">
                    {t(lang, '-- වෙනම අලුතින් ඇතුළත් කරන්න (Manual Entry) --', '-- Create Independently (Manual) --', '-- தனித்தனியாக உருவாக்கு --')}
                  </option>
                  {rowModalUpstream.matchedUpstreamRecords.map((up) => (
                    <option key={up.id} value={up.id}>
                      [{GOVERNANCE_MODULE_TEMPLATES[up.moduleId]?.labelEn || up.moduleId}] {up.titleOrItem} ({up.divisionName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                  {t(lang, 'වර්ෂය (Year)', 'Plan Year', 'ஆண்டு')}
                </label>
                <input
                  type="text"
                  required
                  value={formYear}
                  onChange={(e) => setFormYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                  {t(lang, 'කාලසීමාව (වාර්ෂික / කාර්තු)', 'Period Scope', 'கால அளவு')}
                </label>
                <select
                  value={formPeriodScope}
                  onChange={(e) => setFormPeriodScope(e.target.value as ReportingPeriodScope)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs font-semibold"
                >
                  {REPORTING_PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                  {t(lang, 'අංශය (Division)', 'Division', 'பிரிவு')}
                </label>
                <select
                  value={formDivision}
                  onChange={(e) => setFormDivision(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
                >
                  {DS_DIVISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {template.subCategories && template.subCategories.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                    {t(lang, 'උප කොටස', 'Sub-Category', 'துணைப் பிரிவு')}
                  </label>
                  <select
                    value={formSubCat}
                    onChange={(e) => setFormSubCat(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
                  >
                    {template.subCategories.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {lang === 'si' ? sub.labelSi : sub.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                  {t(lang, 'තත්ත්වය (Status)', 'Status', 'நிலை')}
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as GovernancePlanStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
                >
                  {Object.entries(STATUS_META).map(([k, meta]) => (
                    <option key={k} value={k}>
                      {meta[lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                {t(lang, 'ප්‍රධාන මාතෘකාව / අයිතමය', 'Title / Summary Item (optional)', 'தலைப்பு')}
              </label>
              <input
                type="text"
                maxLength={200}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={t(lang, 'හිස්ව තැබුවහොත් පළමු තීරුවෙන් ස්වයංක්‍රීයව ගැනේ', 'Auto-filled from first field if blank', 'முதல் புலத்திலிருந்து பெறப்படும்')}
                className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-emerald-900/10 dark:border-emerald-400/15">
              {activeColumns.map((col) => {
                if (isPostMail && col.key === 'routedOfficerUid') return null;

                if (isPostMail && col.key === 'routedBranch') {
                  return (
                    <div key={col.key}>
                      <label className="block text-[11px] font-bold text-sky-900 dark:text-sky-200 mb-1 flex items-center gap-1">
                        <Send className="w-3 h-3" />
                        <span>{col.label}</span>
                      </label>
                      <select
                        value={formFields.routedBranch || ''}
                        onChange={(e) => {
                          const nextBr = e.target.value;
                          const matchedOpt = DS_BRANCH_AND_SOCIAL_OPTIONS.find((o) => o.key === nextBr);
                          if (matchedOpt) setFormDivision(matchedOpt.divisionName);
                          setFormFields((prev) => ({
                            ...prev,
                            routedBranch: nextBr,
                            routedOfficerUid: '',
                            routedOfficer: '',
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-sky-400 dark:border-sky-600 bg-white dark:bg-slate-950 text-xs font-semibold"
                      >
                        <option value="">{t(lang, '-- අංශය තෝරන්න --', '-- Select Target Branch --', '-- பிரிவைத் தேர்ந்தெடு --')}</option>
                        {DS_BRANCH_AND_SOCIAL_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {lang === 'si' ? opt.labelSi : opt.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (isPostMail && col.key === 'routedOfficer') {
                  return (
                    <div key={col.key}>
                      <label className="block text-[11px] font-bold text-sky-900 dark:text-sky-200 mb-1">
                        {col.label}
                      </label>
                      <select
                        value={formFields.routedOfficerUid || ''}
                        onChange={(e) => {
                          const uid = e.target.value;
                          const off = staffMembers?.find((m) => m.uid === uid);
                          setFormFields((prev) => ({
                            ...prev,
                            routedOfficerUid: uid,
                            routedOfficer: off ? `${off.displayName} (${off.designation})` : '',
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-sky-400 dark:border-sky-600 bg-white dark:bg-slate-950 text-xs"
                      >
                        <option value="">
                          {t(lang, '-- අංශයේ සියලු නිලධාරීන් වෙත --', '-- Whole Branch (Optional Specific Officer) --', '-- முழு பிரிவு --')}
                        </option>
                        {routedBranchOfficers.map((off) => (
                          <option key={off.uid} value={off.uid}>
                            {off.displayName} ({off.designation})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (isPostMail && col.key === 'actionStatus') {
                  return (
                    <div key={col.key}>
                      <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                        {col.label}
                      </label>
                      <select
                        value={formFields.actionStatus || 'dispatched'}
                        onChange={(e) =>
                          setFormFields((prev) => ({ ...prev, actionStatus: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs font-semibold"
                      >
                        {Object.entries(MAIL_ACTION_META).map(([k, meta]) => (
                          <option key={k} value={k}>
                            {meta[lang]}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                return (
                  <div key={col.key} className={col.fieldType === 'text' && col.label.length > 26 ? 'sm:col-span-2' : ''}>
                    <label className="block text-[11px] font-semibold text-emerald-900/80 dark:text-emerald-200 mb-1">
                      {col.label}
                    </label>
                    {col.fieldType === 'text' ? (
                      <textarea
                        rows={2}
                        value={formFields[col.key] || ''}
                        onChange={(e) =>
                          setFormFields((prev) => ({ ...prev, [col.key]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
                      />
                    ) : (
                      <input
                        type={col.fieldType}
                        value={formFields[col.key] || ''}
                        onChange={(e) =>
                          setFormFields((prev) => ({ ...prev, [col.key]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs font-mono-tabular"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRowModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900/5 dark:bg-emerald-900/40"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t(lang, 'සුරකින්න', 'Save Entry', 'சேமி')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customize Columns Modal */}
      {showColsModal && (
        <div className="fixed inset-0 z-50 bg-emerald-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="glass-surface max-w-xl w-full rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <h3 className="font-bold text-base text-emerald-950 dark:text-emerald-50">
                {t(lang, 'ආකෘති තීරු සංස්කරණය (Add / Rename / Remove Fields)', 'Customize Table Fields', 'நெடுவரிசைகளைத் தனிப்பயனாக்கு')}
              </h3>
              <button type="button" onClick={() => setShowColsModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {draftCols.map((col, idx) => (
                <div key={`${col.key}_${idx}`} className="flex items-center gap-2">
                  <span className="text-[11px] font-mono-tabular w-6 text-emerald-900/60 dark:text-emerald-300/60">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={col.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftCols((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, label: val } : c))
                      );
                    }}
                    className="flex-1 px-3 py-1.5 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
                  />
                  <select
                    value={col.fieldType}
                    onChange={(e) => {
                      const ft = e.target.value as 'text' | 'number' | 'date';
                      setDraftCols((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, fieldType: ft } : c))
                      );
                    }}
                    className="px-2 py-1.5 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="date">Date</option>
                  </select>
                  <button
                    type="button"
                    disabled={draftCols.length <= 1}
                    onClick={() => setDraftCols((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-35"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-emerald-900/10 dark:border-emerald-400/15">
              <input
                type="text"
                value={newColLabel}
                onChange={(e) => setNewColLabel(e.target.value)}
                placeholder={t(lang, 'නව තීරුවේ නම...', 'New field label...', 'புதிய புலப் பெயர்...')}
                className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
              />
              <select
                value={newColType}
                onChange={(e) => setNewColType(e.target.value as 'text' | 'number' | 'date')}
                className="px-2.5 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 text-xs"
              >
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
              </select>
              <button
                type="button"
                onClick={handleAddDraftCol}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'එක් කරන්න', 'Add', 'சேர்')}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDraftCols(template.defaultColumns.map((c) => ({ ...c })))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-300/60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'මුල් ආකෘතියට යළි සකසන්න', 'Reset Default', 'இயல்புநிலை')}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowColsModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900/5 dark:bg-emerald-900/40"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveDraftCols}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800"
                >
                  {t(lang, 'සුරකින්න', 'Save Columns', 'சேமி')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Excel / Word Upload Modal */}
      {showUploadModal && parsedDoc && (
        <div className="fixed inset-0 z-50 bg-emerald-950/55 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="glass-surface max-w-3xl w-full rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <div>
                <h3 className="font-bold text-base text-emerald-950 dark:text-emerald-50">
                  {t(lang, 'Excel / Word දත්ත පරීක්ෂා කර ඇතුළත් කරන්න', 'Review & Import Uploaded Document', 'பதிவேற்றிய கோப்பை இறக்குமதி செய்க')}
                </h3>
                <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/75">
                  {uploadFileName} · {parsedDoc.sourceKind.toUpperCase()} · {parsedDoc.rows.length}{' '}
                  {t(lang, 'පේළි හමුවිය', 'rows detected', 'வரிகள்')}
                </p>
              </div>
              <button type="button" onClick={() => setShowUploadModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  {t(lang, 'අදාළ අංශය (Division)', 'Target Division', 'பிரிவு')}
                </label>
                <select
                  value={uploadDivision}
                  onChange={(e) => setUploadDivision(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85"
                >
                  {DS_DIVISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  {t(lang, 'ඇතුළත් කිරීමේ ක්‍රමය (Import Mode)', 'Import Mode', 'இறக்குமதி முறை')}
                </label>
                <select
                  value={uploadMode}
                  onChange={(e) => setUploadMode(e.target.value as 'append' | 'replace')}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 font-semibold"
                >
                  <option value="append">
                    {t(lang, 'පවතින දත්තවලට එක් කරන්න (Append)', 'Append to Existing Data', 'தற்போதுள்ளவற்றுடன் சேர்')}
                  </option>
                  <option value="replace">
                    {t(
                      lang,
                      `පැරණි දත්ත (${deletableInScope.length}) මකා අලුතින් දමන්න (Replace Fresh)`,
                      `Clear Old (${deletableInScope.length}) & Replace Fresh`,
                      `பழையதை (${deletableInScope.length}) நீக்கி புதிதாக சேர்`
                    )}
                  </option>
                </select>
              </div>
            </div>

            {parsedDoc.columns.length > 0 && (
              <label className="flex items-center gap-2 text-xs font-semibold text-emerald-950 dark:text-emerald-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adoptUploadedCols}
                  onChange={(e) => setAdoptUploadedCols(e.target.checked)}
                />
                <span>
                  {t(
                    lang,
                    `ගොනුවේ ඇති තීරු (${parsedDoc.headers.length}) මෙම වගුවේ තීරු ලෙස භාවිතා කරන්න`,
                    `Adopt uploaded headers (${parsedDoc.headers.length}) as this table's columns`,
                    `பதிவேற்றிய நெடுவரிசைகளைப் (${parsedDoc.headers.length}) பயன்படுத்து`
                  )}
                </span>
              </label>
            )}

            {/* Preview First 5 Rows */}
            <div className="overflow-x-auto rounded-xl border border-emerald-900/12 dark:border-emerald-400/15 max-h-56">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-emerald-900/5 dark:bg-emerald-900/40 border-b border-emerald-900/10">
                    {parsedDoc.headers.slice(0, 8).map((h, i) => (
                      <th key={i} className="py-2 px-2.5 font-bold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-900/8">
                  {parsedDoc.rows.slice(0, 5).map((r, rIdx) => (
                    <tr key={rIdx}>
                      {parsedDoc.headers.slice(0, 8).map((h, cIdx) => (
                        <td key={cIdx} className="py-1.5 px-2.5 max-w-[180px] truncate">
                          {r[h] || ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900/5 dark:bg-emerald-900/40"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmUpload}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-900 dark:bg-emerald-600 text-white hover:bg-emerald-800"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? t(lang, 'ඇතුළත් කරමින්...', 'Importing...', 'இறக்குமதி செய்கிறது...')
                    : t(lang, `පේළි ${parsedDoc.rows.length} ඇතුළත් කරන්න`, `Import ${parsedDoc.rows.length} Rows`, `${parsedDoc.rows.length} வரிகளைச் சேர்`)}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 PDF Print Overlay */}
      {showPrintView && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm overflow-y-auto p-4 sm:p-8 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible">
          <div className="max-w-[210mm] mx-auto mb-4 flex items-center justify-between gap-3 bg-white rounded-xl p-3 shadow-lg no-print">
            <span className="text-xs font-bold text-emerald-950">
              {t(lang, 'A4 මුද්‍රණ පෙරදසුන — Save as PDF හෝ Print තෝරන්න', 'A4 Print Preview — Choose Save as PDF or Printer', 'A4 அச்சு முன்னோட்டம்')}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800"
              >
                <Printer className="w-4 h-4" />
                <span>{t(lang, 'Print / Save PDF', 'Print / Save PDF', 'அச்சிடு / PDF')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintView(false)}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200"
              >
                {t(lang, 'වසන්න', 'Close', 'மூடு')}
              </button>
            </div>
          </div>

          <div className="max-w-[210mm] mx-auto bg-white text-slate-900 p-8 shadow-xl rounded-xl print:shadow-none print:rounded-none print:p-2 space-y-5">
            <div className="flex items-center gap-4 border-b-2 border-emerald-900 pb-4">
              <SriLankaEmblem className="w-14 h-14 shrink-0" />
              <div className="flex-1">
                <p className="text-[11px] font-bold tracking-wider uppercase text-emerald-900">
                  MATARA DS e-GOV MANAGER · ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය
                </p>
                <h1 className="text-lg font-extrabold text-emerald-950">
                  මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය
                </h1>
                <p className="text-sm font-bold text-slate-800">
                  {lang === 'si' ? template.labelSi : template.labelEn}
                </p>
                <p className="text-[11px] text-slate-600">
                  {t(lang, 'වර්ෂය', 'Year', 'ஆண்டு')}: {selectedYear} ·{' '}
                  {t(lang, 'අංශය', 'Division', 'பிரிவு')}: {selectedDivision} ·{' '}
                  {t(lang, 'මුළු වාර්තා', 'Total Rows', 'மொத்த பதிவுகள்')}: {filteredRecords.length}
                </p>
              </div>
            </div>

            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-emerald-900 text-white">
                  <th className="border border-emerald-950 px-2 py-1.5 text-left">#</th>
                  <th className="border border-emerald-950 px-2 py-1.5 text-left">
                    {t(lang, 'වර්ෂය / අංශය', 'Year / Division', 'ஆண்டு / பிரிவு')}
                  </th>
                  {visibleColumns.map((c) => (
                    <th key={c.key} className="border border-emerald-950 px-2 py-1.5 text-left">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((rec, i) => (
                  <tr key={rec.id} className={i % 2 === 1 ? 'bg-slate-50' : ''}>
                    <td className="border border-slate-300 px-2 py-1.5 align-top">{i + 1}</td>
                    <td className="border border-slate-300 px-2 py-1.5 align-top">
                      <strong>{rec.planYear}</strong>
                      <br />
                      {rec.divisionName}
                    </td>
                    {visibleColumns.map((c) => (
                      <td key={c.key} className="border border-slate-300 px-2 py-1.5 align-top whitespace-pre-wrap">
                        {rec.fields?.[c.key] ?? rec.fields?.[c.label] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pt-4 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-600">
              <span>MATARA DS e-GOV MANAGER — Digital Governance & Institutional Management System</span>
              <span>Printed: {new Date().toISOString().slice(0, 10)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Delete Single Row Confirm */}
      <ConfirmDialog
        open={Boolean(confirmDeleteRow)}
        lang={lang}
        title={t(lang, 'මෙම පේළිය මකන්නද?', 'Delete this entry?', 'இந்த பதிவை நீக்கவா?')}
        description={confirmDeleteRow?.titleOrItem || ''}
        confirmLabel={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
        variant="danger"
        loading={busy}
        onCancel={() => setConfirmDeleteRow(null)}
        onConfirm={async () => {
          if (!confirmDeleteRow) return;
          setBusy(true);
          try {
            await onDelete(confirmDeleteRow);
            setConfirmDeleteRow(null);
            setToast({
              type: 'ok',
              text: t(lang, 'දත්ත පේළිය මකා දමන ලදී.', 'Record deleted.', 'பதிவு நீக்கப்பட்டது.'),
            });
          } finally {
            setBusy(false);
          }
        }}
      />

      {/* Clear Old Scope Confirm */}
      <ConfirmDialog
        open={confirmClearScope}
        lang={lang}
        title={t(lang, 'පැරණි දත්ත මකා දමන්නද?', 'Clear Filtered Old Data?', 'பழைய தரவை அழிக்கவா?')}
        description={t(
          lang,
          `ඔබට මැකීමට අවසර ඇති පේළි ${deletableInScope.length} ක් (${selectedYear}) ස්ථිරවම ඉවත් වේ. ඉන්පසු අලුතින් දත්ත හෝ Excel ගොනු එක් කළ හැක.`,
          `${deletableInScope.length} permitted rows in the current filter (${selectedYear}) will be permanently removed so you can enter fresh data.`,
          `தற்போதைய வடிகட்டலில் உள்ள ${deletableInScope.length} பதிவுகள் நீக்கப்படும்.`
        )}
        confirmLabel={t(lang, 'මකා දමන්න', 'Clear Rows', 'அழி')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
        variant="danger"
        loading={busy}
        onCancel={() => setConfirmClearScope(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            const count = await onBatchDelete(deletableInScope.map((r) => r.id));
            setConfirmClearScope(false);
            setToast({
              type: 'ok',
              text: t(
                lang,
                `පේළි ${count} ක් ඉවත් කරන ලදී. දැන් අලුත් දත්ත ඇතුළත් කළ හැක.`,
                `Cleared ${count} rows. You may now enter or upload fresh data.`,
                `${count} பதிவுகள் நீக்கப்பட்டன.`
              ),
            });
          } finally {
            setBusy(false);
          }
        }}
      />

      {/* Routed Mail Officer Inspection & Action Modal */}
      {actionModalRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={handleSubmitMailAction}
            className="bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950 dark:text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-sky-700 dark:text-sky-300" />
                  <span>{t(lang, 'ලිපිය පරීක්ෂා කර ක්‍රියාමාර්ගය සටහන් කරන්න', 'Inspect Letter & Record Action', 'நடவடிக்கையைப் பதிவு செய்')}</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {actionModalRow.fields?.mailRegNo || ''} · {actionModalRow.fields?.subjectMatter || actionModalRow.titleOrItem}
                </p>
              </div>
              <button type="button" onClick={() => setActionModalRow(null)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-3 text-[11px] space-y-1 text-slate-800 dark:text-slate-200">
              <p><strong>{t(lang, 'එවන්නා / ලබන්නා:', 'From / To:', 'அனுப்புநர்:')}</strong> {actionModalRow.fields?.senderOrRecipient || '—'}</p>
              <p><strong>{t(lang, 'දිනය:', 'Date:', 'திகதி:')}</strong> {actionModalRow.fields?.mailDate || '—'}</p>
              <p><strong>{t(lang, 'යොමු කළ අංශය:', 'Routed Branch:', 'பிரிவு:')}</strong> {DS_BRANCH_AND_SOCIAL_OPTIONS.find((o) => o.key === actionModalRow.fields?.routedBranch)?.labelSi || actionModalRow.fields?.routedBranch || '—'}</p>
              {actionModalRow.fields?.routedOfficer && (
                <p><strong>{t(lang, 'නම් කළ නිලධාරී:', 'Officer:', 'அதிகாரி:')}</strong> {actionModalRow.fields.routedOfficer}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t(lang, 'ක්‍රියාමාර්ග තත්ත්වය (Action Status)', 'Action Status', 'நிலை')}
              </label>
              <select
                value={actionStatusDraft}
                onChange={(e) => setActionStatusDraft(e.target.value as MailActionStatus)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold"
              >
                {Object.entries(MAIL_ACTION_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta[lang]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t(lang, 'ගත් ක්‍රියාමාර්ගය / සටහන (Officer Action Note)', 'Officer Action / Remarks', 'நடவடிக்கைக் குறிப்பு')}
              </label>
              <textarea
                rows={4}
                required
                maxLength={1000}
                value={actionNoteDraft}
                onChange={(e) => setActionNoteDraft(e.target.value)}
                placeholder={t(
                  lang,
                  'ලිපිය පරීක්ෂා කර ගත් ක්‍රියාමාර්ගය හෝ පිළිතුරු සටහන මෙහි ඇතුළත් කරන්න...',
                  'Enter inspection findings, actions taken, or reply reference...',
                  'எடுத்த நடவடிக்கையை உள்ளிடவும்...'
                )}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActionModalRow(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t(lang, 'ක්‍රියාමාර්ගය සුරකින්න', 'Save Action', 'சேமி')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AI Plan Auto-Generator Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="glass-surface max-w-4xl w-full rounded-2xl p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-900/10 dark:border-emerald-400/15 pb-3">
              <div>
                <h3 className="font-bold text-base text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                  <Wand2 className="w-5 h-5 text-violet-700 dark:text-violet-300" />
                  <span>
                    {t(lang, 'AI සැලසුම් ස්වයංක්‍රීය සම්පාදනය', 'AI Plan Auto-Generator & Cascade Assistant', 'AI திட்ட உருவாக்கி')}
                  </span>
                </h3>
                <p className="text-[11px] text-emerald-900/75 dark:text-emerald-200/75 mt-0.5">
                  {lang === 'si' ? template.labelSi : template.labelEn} ·{' '}
                  {t(
                    lang,
                    'ඔබගේ තනතුර, අංශයේ තොරතුරු හෝ පෙර අදියරේ සැලසුම් අනුව සැලසුම් ජනනය කර සංස්කරණය කරන්න.',
                    'Generate draft entries from your designation, division details, or upstream cascade plans — edit or delete freely before saving.',
                    'உங்கள் பதவி மற்றும் பிரிவு விவரங்களின் அடிப்படையில் AI திட்டத்தை உருவாக்குங்கள்.'
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setShowAiModal(false)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            {aiError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/75 border border-rose-300 dark:border-rose-700 px-4 py-3 text-xs text-rose-900 dark:text-rose-200 font-medium">
                {aiError}
              </div>
            )}

            <form onSubmit={handleGenerateAiPlan} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold mb-1">
                    {t(lang, 'අංශය (Division)', 'Division', 'பிரிவு')}
                  </label>
                  <select
                    value={aiDivision}
                    onChange={(e) => setAiDivision(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85"
                  >
                    {DS_DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    {t(lang, 'වර්ෂය (Year)', 'Year', 'ஆண்டு')}
                  </label>
                  <input
                    type="text"
                    required
                    value={aiYear}
                    onChange={(e) => setAiYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    {t(lang, 'කාලසීමාව (Annual / Q1-Q4)', 'Period Scope', 'கால அளவு')}
                  </label>
                  <select
                    value={aiPeriodScope}
                    onChange={(e) => setAiPeriodScope(e.target.value as ReportingPeriodScope)}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 font-semibold"
                  >
                    {REPORTING_PERIOD_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt[lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {aiModalUpstream.matchedUpstreamRecords.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-violet-50/75 dark:bg-violet-950/35 border border-violet-300/60 dark:border-violet-700/60 p-3">
                  <div>
                    <label className="block text-[11px] font-bold text-violet-950 dark:text-violet-100 mb-1">
                      {t(lang, 'පෙර අදියරේ සැලැස්මක් පදනම් කර ගන්න (විකල්පයි)', 'Focus on Specific Upstream Item (Optional)', 'முந்தைய திட்டம்')}
                    </label>
                    <select
                      value={aiLinkedSourceId}
                      onChange={(e) => setAiLinkedSourceId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-950 text-xs"
                    >
                      <option value="">
                        {t(lang, '-- සියලු පෙර අදියර දත්ත භාවිතා කරන්න --', '-- Use All Matching Upstream Records --', '-- அனைத்தும் --')}
                      </option>
                      {aiModalUpstream.matchedUpstreamRecords.map((up) => (
                        <option key={up.id} value={up.id}>
                          [{GOVERNANCE_MODULE_TEMPLATES[up.moduleId]?.labelEn || up.moduleId}] {up.titleOrItem}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-violet-950 dark:text-violet-100 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={aiUseUpstream}
                        onChange={(e) => setAiUseUpstream(e.target.checked)}
                      />
                      <span>
                        {t(
                          lang,
                          `පෙර අදියර දත්ත (${aiModalUpstream.matchedUpstreamRecords.length}) සහ සක්‍රිය කාර්ය මණ්ඩල දත්ත AI වෙත ලබා දෙන්න`,
                          `Feed upstream cascade data (${aiModalUpstream.matchedUpstreamRecords.length} items) & live staff roster`,
                          `முந்தைய தரவு (${aiModalUpstream.matchedUpstreamRecords.length}) பயன்படுத்து`
                        )}
                      </span>
                    </label>
                    <p className="text-[11px] text-violet-900/75 dark:text-violet-200/80">
                      {t(lang, 'ඔබගේ තනතුර:', 'Your Designation:', 'பதவி:')} <strong>{identity.staffProfile?.designation || identity.effectiveRole}</strong>
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold mb-1">
                    {t(
                      lang,
                      'අවශ්‍ය විස්තර, ඉලක්ක හෝ විශේෂ උපදෙස් (හිස්ව තැබුවහොත් තනතුර හා පෙර සැලසුම් අනුව සාදයි)',
                      'Specific Details, Priorities, or Instructions (leave blank to auto-derive from role & upstream plans)',
                      'விவரங்கள் அல்லது வழிமுறைகள்'
                    )}
                  </label>
                  <textarea
                    rows={2}
                    value={aiPromptDetails}
                    onChange={(e) => setAiPromptDetails(e.target.value)}
                    placeholder={t(
                      lang,
                      'උදා: ක්ෂේත්‍ර නිලධාරීන්ගේ පුහුණු අවශ්‍යතා, 2026 සුබසාධන වැඩසටහන්, කාර්යාල පරිගණක උපකරණ ප්‍රසම්පාදනය...',
                      'e.g., Field officer training gaps, 2026 elderly welfare clinics, office IT equipment procurement...',
                      'உங்கள் தேவைகளை உள்ளிடவும்...'
                    )}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    {t(lang, 'පේළි ගණන (Rows)', 'Rows (1–10)', 'வரிகள்')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={aiRowCount}
                    onChange={(e) => setAiRowCount(Math.min(10, Math.max(1, Number(e.target.value) || 5)))}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-900/15 dark:border-emerald-400/20 bg-white dark:bg-emerald-950/85 font-mono-tabular"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={aiGenerating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-700 to-purple-700 hover:from-violet-800 hover:to-purple-800 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {aiGenerating
                      ? t(lang, 'AI සැලැස්ම සකසමින් පවතී...', 'Generating with AI...', 'உருவாக்கப்படுகிறது...')
                      : t(lang, 'AI කෙටුම්පත ජනනය කරන්න', 'Generate Draft Rows', 'AI வரைவு உருவாக்கு')}
                  </span>
                </button>
              </div>
            </form>

            {/* Editable AI Drafts Preview */}
            {aiDrafts.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-emerald-900/15 dark:border-emerald-400/20">
                {aiSummarySi && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-3.5 py-2.5 text-xs text-emerald-950 dark:text-emerald-100">
                    <strong>{t(lang, 'AI සාරාංශය:', 'AI Summary:', 'சுருக்கம்:')}</strong> {aiSummarySi}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-emerald-950 dark:text-emerald-50">
                    {t(
                      lang,
                      `AI ජනනය කළ පේළි (${aiDrafts.filter((d) => d._selected).length}/${aiDrafts.length}) — සුරැකීමට පෙර ඕනෑම අගයක් සංස්කරණය හෝ මකා දැමිය හැක`,
                      `Review Generated Rows (${aiDrafts.filter((d) => d._selected).length}/${aiDrafts.length}) — Edit or remove before saving`,
                      'சேமிக்கும் முன் திருத்தவும் அல்லது நீக்கவும்'
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={busy || aiDrafts.every((d) => !d._selected)}
                    onClick={handleSaveSelectedAiDrafts}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 dark:bg-emerald-600 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {busy
                        ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                        : t(
                            lang,
                            `තෝරාගත් පේළි (${aiDrafts.filter((d) => d._selected).length}) සුරකින්න`,
                            `Save Selected (${aiDrafts.filter((d) => d._selected).length})`,
                            'தேர்ந்தெடுத்தவற்றை சேமி'
                          )}
                    </span>
                  </button>
                </div>

                <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-1">
                  {aiDrafts.map((draft, dIdx) => (
                    <div
                      key={dIdx}
                      className={`rounded-xl border p-3.5 space-y-2.5 ${
                        draft._selected
                          ? 'bg-white/95 dark:bg-slate-900/90 border-violet-300 dark:border-violet-700'
                          : 'bg-slate-100/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer flex-1 min-w-[200px]">
                          <input
                            type="checkbox"
                            checked={draft._selected}
                            onChange={(e) =>
                              setAiDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === dIdx ? { ...item, _selected: e.target.checked } : item
                                )
                              )
                            }
                          />
                          <input
                            type="text"
                            value={draft.titleOrItem}
                            onChange={(e) =>
                              setAiDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === dIdx ? { ...item, titleOrItem: e.target.value } : item
                                )
                              )
                            }
                            className="flex-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold"
                          />
                        </label>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={draft.periodScope || aiPeriodScope}
                            onChange={(e) =>
                              setAiDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === dIdx
                                    ? { ...item, periodScope: e.target.value as ReportingPeriodScope }
                                    : item
                                )
                              )
                            }
                            className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold"
                          >
                            {REPORTING_PERIOD_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.id}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleLoadSingleAiDraftToEditor(draft)}
                            className="px-2 py-1 rounded-lg bg-sky-100 dark:bg-sky-900/60 text-sky-900 dark:text-sky-100 text-[11px] font-bold cursor-pointer"
                            title={t(lang, 'තනි පේළි පෝරමයට ගන්න', 'Open in Row Editor', 'திருத்து')}
                          >
                            {t(lang, 'පෝරමයට', 'Edit Row', 'திருத்து')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAiDrafts((prev) => prev.filter((_, i) => i !== dIdx))}
                            className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            title={t(lang, 'ඉවත් කරන්න', 'Remove draft', 'நீக்கு')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {activeColumns.slice(0, 9).map((col) => (
                          <div key={col.key}>
                            <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5 truncate">
                              {col.label}
                            </label>
                            <input
                              type={col.fieldType === 'number' ? 'number' : col.fieldType === 'date' ? 'date' : 'text'}
                              value={draft.fields?.[col.key] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAiDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === dIdx
                                      ? { ...item, fields: { ...(item.fields || {}), [col.key]: val } }
                                      : item
                                  )
                                );
                              }}
                              className="w-full px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {canManageAccess && staffMembers && onUpdateStaff && (
        <ModuleAccessModal
          open={showAccessModal}
          onClose={() => setShowAccessModal(false)}
          scope={accessScope}
          moduleTitle={lang === 'si' ? template.labelSi : lang === 'ta' ? template.labelTa : template.labelEn}
          staffMembers={staffMembers}
          lang={lang}
          onUpdateStaff={onUpdateStaff}
        />
      )}
    </>
  );
};
