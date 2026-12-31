import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Mail,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
  AlertTriangle,
  Eye,
  Lock,
} from 'lucide-react';
import type { AppLanguage, StaffMember } from '../types';
import type { ResolvedIdentity } from '../services/firestoreService';
import {
  createEmptyRow,
  DEFAULT_ACTION_PLAN_HEADER_2027,
  getColumnLabel,
  getColumnsForStream,
  getGroupLabel,
  PLAN_STREAM_IDS,
  PLAN_STREAM_META,
  PRODUCTIVITY_STRATEGIC_TEMPLATE_2026_2030,
  type PlanningStreamConfig,
  type PlanStreamId,
  type PlanWorkflowStatus,
  type QuarterScope,
  type StructuredPlanColumnDef,
  type StructuredPlanSheet,
} from '../data/structuredPlanTemplates';
import {
  approvePlanSheet,
  createDefaultPlanningConfig,
  deletePlanSheet,
  listPlanSheets,
  loadPlanningStreamConfig,
  markSheetsDispatchedToDistrict,
  returnPlanSheetForEdit,
  savePlanSheet,
  savePlanningStreamConfig,
} from '../services/structuredPlanningService';
import {
  buildConsolidatedPlansWordBlob,
  exportConsolidatedPlansWordDoc,
  parsePlanPdfToRows,
} from '../utils/structuredPlanExports';
import { extractPdfTextLines } from '../utils/pdfAutofill';
import { SaveToMyDriveButton } from './SaveToMyDriveButton';

interface StructuredPlanningWorkspaceProps {
  initialStream: PlanStreamId;
  lockStream?: boolean;
  officeId: string;
  districtId: string;
  officeName: string;
  currentUserUid: string;
  currentOfficerName: string;
  currentOfficerDesignation: string;
  currentOfficerNic?: string;
  currentOfficerDivision?: string;
  identity: ResolvedIdentity;
  staffMembers: StaffMember[];
  lang: AppLanguage;
  onSwitchToLegacyView?: () => void;
  legacyViewLabel?: string;
  onOpenStream?: (stream: PlanStreamId) => void;
}

type WorkspaceTab = 'editor' | 'review' | 'officers';

const STATUS_BADGES: Record<
  PlanWorkflowStatus,
  { si: string; en: string; ta: string; cls: string }
> = {
  draft: {
    si: 'කෙටුම්පත',
    en: 'Draft',
    ta: 'வரைவு',
    cls: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  submitted: {
    si: 'සංවර්ධන අංශයට යොමු කළා',
    en: 'Submitted',
    ta: 'சமர்ப்பிக்கப்பட்டது',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  returned: {
    si: 'සංශෝධනය සඳහා හරවා එව්වා',
    en: 'Returned for Edit',
    ta: 'திருத்தத்திற்காக திருப்பப்பட்டது',
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  approved: {
    si: 'අනුමත කළා',
    en: 'Approved',
    ta: 'அங்கீகரிக்கப்பட்டது',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  dispatched_to_district: {
    si: 'දිස්ත්‍රික් ලේකම් කාර්යාලයට යැව්වා',
    en: 'Sent to DS Office',
    ta: 'மாவட்ட செயலகத்திற்கு அனுப்பப்பட்டது',
    cls: 'bg-purple-50 text-purple-700 border-purple-200',
  },
};

function labelText(si: string, en: string, ta: string, lang: AppLanguage): string {
  if (lang === 'en') return en;
  if (lang === 'ta') return ta;
  return si;
}

function makeFreshDraft(params: {
  stream: PlanStreamId;
  officeId: string;
  districtId: string;
  planYear: string;
  divisionName: string;
  ownerUid: string;
  ownerName: string;
  ownerDesignation: string;
  ownerNic?: string;
}): StructuredPlanSheet {
  const defaultHeader =
    params.stream === 'action_plan'
      ? DEFAULT_ACTION_PLAN_HEADER_2027
      : {
          thrustArea: '',
          goal: '',
          objective: '',
          strategies: '',
          outputText: '',
          outcomeText: '',
        };
  const meta = PLAN_STREAM_META[params.stream];
  return {
    id: '',
    officeId: params.officeId,
    districtId: params.districtId,
    stream: params.stream,
    planYear: params.planYear,
    planPeriodLabel: params.stream === 'strategic_plan' ? '2026–2030' : params.planYear,
    quarterScope: 'ANNUAL',
    divisionName: params.divisionName || 'සංවර්ධන අංශය',
    subjectName: '',
    sheetTitle: `${meta.titleSi} — ${params.planYear}`,
    thrustArea: defaultHeader.thrustArea,
    goal: defaultHeader.goal,
    objective: defaultHeader.objective,
    strategies: defaultHeader.strategies,
    outputText: defaultHeader.outputText,
    outcomeText: defaultHeader.outcomeText,
    preparedByName: params.ownerName,
    preparedByDesignation: params.ownerDesignation,
    preparedDate: new Date().toISOString().slice(0, 10),
    rows: [createEmptyRow(params.stream, 0)],
    status: 'draft',
    ownerUid: params.ownerUid,
    ownerName: params.ownerName,
    ownerDesignation: params.ownerDesignation,
    ownerNic: params.ownerNic || '',
    returnMessage: '',
  };
}

function groupHeaderCells(cols: StructuredPlanColumnDef[]) {
  const hasGroups = cols.some((c) => Boolean(c.groupSi));
  if (!hasGroups) return { hasGroups: false, topCells: [], subCols: [] as StructuredPlanColumnDef[] };

  const topCells: Array<{
    type: 'single' | 'group';
    col?: StructuredPlanColumnDef;
    groupSi?: string;
    groupEn?: string;
    groupTa?: string;
    colSpan: number;
    rowSpan: number;
    key: string;
  }> = [];
  const subCols: StructuredPlanColumnDef[] = [];

  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    if (!col.groupSi) {
      topCells.push({
        type: 'single',
        col,
        colSpan: 1,
        rowSpan: 2,
        key: col.key,
      });
    } else {
      const grp = col.groupSi;
      let span = 1;
      while (i + span < cols.length && cols[i + span].groupSi === grp) span++;
      topCells.push({
        type: 'group',
        groupSi: col.groupSi,
        groupEn: col.groupEn,
        groupTa: col.groupTa,
        colSpan: span,
        rowSpan: 1,
        key: `grp_${grp}_${i}`,
      });
      for (let j = i; j < i + span; j++) subCols.push(cols[j]);
      i += span - 1;
    }
  }
  return { hasGroups: true, topCells, subCols };
}

export const StructuredPlanningWorkspace: React.FC<StructuredPlanningWorkspaceProps> = ({
  initialStream,
  lockStream = false,
  officeId,
  districtId,
  officeName,
  currentUserUid,
  currentOfficerName,
  currentOfficerDesignation,
  currentOfficerNic,
  currentOfficerDivision,
  identity,
  staffMembers,
  lang,
  onSwitchToLegacyView,
  legacyViewLabel,
  onOpenStream,
}) => {
  const [stream, setStream] = useState<PlanStreamId>(initialStream);
  const [planYear, setPlanYear] = useState<string>(
    initialStream === 'action_plan' ? '2027' : '2026'
  );
  const [tab, setTab] = useState<WorkspaceTab>('editor');
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [importingPdf, setImportingPdf] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const [sheets, setSheets] = useState<StructuredPlanSheet[]>([]);
  const [config, setConfig] = useState<PlanningStreamConfig>(() =>
    createDefaultPlanningConfig(officeId, districtId)
  );
  const [draft, setDraft] = useState<StructuredPlanSheet>(() =>
    makeFreshDraft({
      stream: initialStream,
      officeId,
      districtId,
      planYear: initialStream === 'action_plan' ? '2027' : '2026',
      divisionName: currentOfficerDivision || 'සංවර්ධන අංශය',
      ownerUid: currentUserUid,
      ownerName: currentOfficerName,
      ownerDesignation: currentOfficerDesignation,
      ownerNic: currentOfficerNic,
    })
  );

  const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([]);
  const [reviewFilterStatus, setReviewFilterStatus] = useState<string>('all');
  const [reviewSearch, setReviewSearch] = useState<string>('');
  const [inspectSheet, setInspectSheet] = useState<StructuredPlanSheet | null>(null);
  const [returnModalSheet, setReturnModalSheet] = useState<StructuredPlanSheet | null>(null);
  const [returnReasonText, setReturnReasonText] = useState<string>('');
  const [printPreviewSheets, setPrintPreviewSheets] = useState<StructuredPlanSheet[] | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState<boolean>(false);
  const [emailRecipient, setEmailRecipient] = useState<string>('');
  const [emailSubject, setEmailSubject] = useState<string>('');
  const [emailBody, setEmailBody] = useState<string>('');
  const [officerSearch, setOfficerSearch] = useState<string>('');
  const [configSaving, setConfigSaving] = useState<boolean>(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStream(initialStream);
    setPlanYear(initialStream === 'action_plan' ? '2027' : '2026');
  }, [initialStream]);

  const isAdminOrExec = useMemo(() => {
    const role = identity.effectiveRole || '';
    return [
      'super_admin',
      'system_admin',
      'district_admin',
      'district_secretary',
      'divisional_secretary',
      'assistant_ds',
      'administrative_officer',
    ].includes(role);
  }, [identity.effectiveRole]);

  const isDevSectionHead = useMemo(() => {
    if (identity.effectiveRole !== 'section_head') return false;
    const div = String(currentOfficerDivision || '').toLowerCase();
    return div.includes('සංවර්ධන') || div.includes('develop') || div.includes('plan');
  }, [identity.effectiveRole, currentOfficerDivision]);

  const isStreamSubjectOfficer = useMemo(() => {
    const assigned = config.officers[stream] || [];
    return assigned.some((o) => o.uid === currentUserUid);
  }, [config.officers, stream, currentUserUid]);

  const canReviewStream = isAdminOrExec || isDevSectionHead || isStreamSubjectOfficer;

  const actor = useMemo(
    () => ({
      uid: currentUserUid,
      name: currentOfficerName,
      designation: currentOfficerDesignation,
      nic: currentOfficerNic,
    }),
    [currentUserUid, currentOfficerName, currentOfficerDesignation, currentOfficerNic]
  );

  const showToast = useCallback((type: 'ok' | 'err' | 'info', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  }, []);

  const loadData = useCallback(async () => {
    if (!officeId) return;
    setLoading(true);
    try {
      const [allSheets, cfg] = await Promise.all([
        listPlanSheets(officeId, stream),
        loadPlanningStreamConfig(officeId, districtId),
      ]);
      setSheets(allSheets);
      setConfig(cfg);
      setEmailRecipient(cfg.districtEmail || '');

      const mySheet = allSheets.find(
        (s) => s.ownerUid === currentUserUid && s.planYear === planYear
      );
      if (mySheet) {
        setDraft({
          ...mySheet,
          rows: mySheet.rows?.length ? mySheet.rows : [createEmptyRow(stream, 0)],
        });
      } else {
        setDraft(
          makeFreshDraft({
            stream,
            officeId,
            districtId,
            planYear,
            divisionName: currentOfficerDivision || 'සංවර්ධන අංශය',
            ownerUid: currentUserUid,
            ownerName: currentOfficerName,
            ownerDesignation: currentOfficerDesignation,
            ownerNic: currentOfficerNic,
          })
        );
      }
      setSelectedReviewIds([]);
    } catch {
      showToast('err', labelText('දත්ත පූරණය අසාර්ථක විය.', 'Failed to load plan sheets.', 'தரவுகளை ஏற்ற முடியவில்லை.', lang));
    } finally {
      setLoading(false);
    }
  }, [
    officeId,
    districtId,
    stream,
    planYear,
    currentUserUid,
    currentOfficerDivision,
    currentOfficerName,
    currentOfficerDesignation,
    currentOfficerNic,
    lang,
    showToast,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const cols = useMemo(() => getColumnsForStream(stream), [stream]);
  const groupedHeaders = useMemo(() => groupHeaderCells(cols), [cols]);
  const meta = PLAN_STREAM_META[stream];

  const mySheets = useMemo(
    () => sheets.filter((s) => s.ownerUid === currentUserUid),
    [sheets, currentUserUid]
  );

  const isLockedForEditing =
    !isAdminOrExec &&
    (draft.status === 'submitted' ||
      draft.status === 'approved' ||
      draft.status === 'dispatched_to_district');

  const handleFieldChange = (field: keyof StructuredPlanSheet, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleCellChange = (rowIdx: number, key: string, value: string) => {
    setDraft((prev) => {
      const nextRows = prev.rows.map((r, i) => (i === rowIdx ? { ...r, [key]: value } : r));
      return { ...prev, rows: nextRows };
    });
  };

  const handleAddRow = () => {
    if (draft.rows.length >= 150) {
      showToast('info', labelText('උපරිම පේළි 150 කි.', 'Maximum 150 rows per sheet.', 'அதிகபட்சம் 150 வரிசைகள்.', lang));
      return;
    }
    setDraft((prev) => ({
      ...prev,
      rows: [...prev.rows, createEmptyRow(stream, prev.rows.length)],
    }));
  };

  const handleDuplicateRow = (rowIdx: number) => {
    if (draft.rows.length >= 150) return;
    setDraft((prev) => {
      const copy = { ...prev.rows[rowIdx], code: String(prev.rows.length + 1).padStart(2, '0') };
      const next = [...prev.rows];
      next.splice(rowIdx + 1, 0, copy);
      return { ...prev, rows: next };
    });
  };

  const handleRemoveRow = (rowIdx: number) => {
    setDraft((prev) => {
      if (prev.rows.length <= 1) return { ...prev, rows: [createEmptyRow(stream, 0)] };
      return { ...prev, rows: prev.rows.filter((_, i) => i !== rowIdx) };
    });
  };

  const handleLoadProductivitySample = () => {
    const t = PRODUCTIVITY_STRATEGIC_TEMPLATE_2026_2030;
    setDraft((prev) => ({
      ...prev,
      sheetTitle: t.sheetTitle,
      planYear: t.planYear,
      planPeriodLabel: t.planPeriodLabel,
      subjectName: t.subjectName,
      thrustArea: t.thrustArea,
      goal: t.goal,
      objective: t.objective,
      strategies: t.strategies,
      outputText: t.outputText,
      outcomeText: t.outcomeText,
      rows: t.rows.map((r) => ({ ...r })),
    }));
    showToast(
      'ok',
      labelText(
        'ඵලදායිතා සංවර්ධන නිලධාරී ආදර්ශ සැලැස්ම (2026–2030) පූරණය විය. අවශ්‍ය පරිදි වෙනස් කර සුරකින්න.',
        'Loaded Productivity Officer 2026–2030 sample template. Adapt and save.',
        'உற்பத்தித்திறன் மாதிரி திட்டம் (2026–2030) ஏற்றப்பட்டது.',
        lang
      )
    );
  };

  const handlePullFromMyActionPlan = async () => {
    try {
      const actionSheets = await listPlanSheets(officeId, 'action_plan');
      const mine =
        actionSheets.find((s) => s.ownerUid === currentUserUid && s.planYear === planYear) ||
        actionSheets.find((s) => s.ownerUid === currentUserUid);
      if (!mine || !mine.rows?.length) {
        showToast(
          'info',
          labelText(
            'ඔබගේ සුරැකි ක්‍රියාකාරී සැලැස්මක් හමු නොවීය.',
            'No saved Action Plan found for your account.',
            'உங்கள் செயல் திட்டம் கிடைக்கவில்லை.',
            lang
          )
        );
        return;
      }
      const mapped = mine.rows.map((r, i) => ({
        code: r.code || String(i + 1).padStart(2, '0'),
        unit: r.unit || '',
        activity: r.activity || '',
        kpi: r.kpi || '',
        prevYearActual: r.targetPrevYear || '',
        annualTarget: r.targetCurrentYear || '',
        q1Target: r.q1 || '',
        q1Progress: '',
        q2Target: r.q2 || '',
        q2Progress: '',
        q3Target: r.q3 || '',
        q3Progress: '',
        q4Target: r.q4 || '',
        q4Progress: '',
        overallTarget: r.targetCurrentYear || '',
        overallProgress: '',
      }));
      setDraft((prev) => ({
        ...prev,
        subjectName: prev.subjectName || mine.subjectName,
        divisionName: prev.divisionName || mine.divisionName,
        rows: mapped,
      }));
      showToast(
        'ok',
        labelText(
          `ක්‍රියාකාරී සැලැස්මෙන් පේළි ${mapped.length} ක් ස්වයංක්‍රීයව ලබා ගන්නා ලදී.`,
          `Pulled ${mapped.length} rows from your Action Plan.`,
          `செயல் திட்டத்திலிருந்து ${mapped.length} வரிசைகள் எடுக்கப்பட்டன.`,
          lang
        )
      );
    } catch {
      showToast('err', labelText('ක්‍රියාකාරී සැලැස්ම ලබා ගත නොහැකි විය.', 'Could not pull Action Plan rows.', 'செயல் திட்டத்தை எடுக்க முடியவில்லை.', lang));
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingPdf(true);
    try {
      const { lines } = await extractPdfTextLines(file, 15);
      const parsed = parsePlanPdfToRows(stream, lines);
      if (!parsed.rows.length && !parsed.thrustArea && !parsed.goal && !parsed.objective) {
        showToast(
          'info',
          labelText(
            'PDF ගොනුවෙන් වගු දත්ත කියවිය නොහැකි විය. කරුණාකර පේළි අතින් ඇතුළත් කරන්න (ස්කෑන් කළ රූප PDF නම් OCR භාවිත කරන්න).',
            'No selectable text rows found in PDF (scanned image PDFs need OCR).',
            'PDF இலிருந்து உரை வரிசைகள் கிடைக்கவில்லை.',
            lang
          )
        );
        return;
      }
      setDraft((prev) => ({
        ...prev,
        thrustArea: parsed.thrustArea || prev.thrustArea,
        goal: parsed.goal || prev.goal,
        objective: parsed.objective || prev.objective,
        strategies: parsed.strategies || prev.strategies,
        outputText: parsed.outputText || prev.outputText,
        outcomeText: parsed.outcomeText || prev.outcomeText,
        rows: parsed.rows.length ? parsed.rows : prev.rows,
      }));
      showToast(
        'ok',
        labelText(
          `PDF ගොනුවෙන් පේළි ${parsed.rows.length} ක් සහ ශීර්ෂ තොරතුරු පුරවන ලදී. පරීක්ෂා කර සුරකින්න.`,
          `Auto-filled ${parsed.rows.length} rows from PDF. Please verify before saving.`,
          `PDF இலிருந்து ${parsed.rows.length} வரிசைகள் நிரப்பப்பட்டன.`,
          lang
        )
      );
    } catch {
      showToast('err', labelText('PDF කියවීම අසාර්ථක විය.', 'PDF parsing failed.', 'PDF வாசிப்பு தோல்வியடைந்தது.', lang));
    } finally {
      setImportingPdf(false);
    }
  };

  const handleSave = async (targetStatus: 'draft' | 'submitted') => {
    const nonEmptyRows = draft.rows.filter((r) =>
      Object.entries(r).some(([k, v]) => k !== 'code' && String(v || '').trim() !== '')
    );
    if (targetStatus === 'submitted' && nonEmptyRows.length === 0) {
      showToast(
        'info',
        labelText(
          'යොමු කිරීමට පෙර අවම වශයෙන් එක් ක්‍රියාකාරකම් පේළියක් ඇතුළත් කරන්න.',
          'Please enter at least one row before submitting.',
          'சமர்ப்பிக்கும் முன் குறைந்தது ஒரு வரிசையை உள்ளிடவும்.',
          lang
        )
      );
      return;
    }

    setSaving(true);
    try {
      const savedId = await savePlanSheet(
        {
          id: draft.id || undefined,
          officeId,
          districtId,
          stream,
          planYear: draft.planYear || planYear,
          planPeriodLabel: draft.planPeriodLabel || draft.planYear || planYear,
          quarterScope: draft.quarterScope || 'ANNUAL',
          divisionName: draft.divisionName || currentOfficerDivision || 'සංවර්ධන අංශය',
          subjectName: draft.subjectName || draft.thrustArea || '',
          sheetTitle:
            draft.sheetTitle || `${meta.titleSi} — ${draft.subjectName || draft.planYear}`,
          thrustArea: draft.thrustArea,
          goal: draft.goal,
          objective: draft.objective,
          strategies: draft.strategies,
          outputText: draft.outputText,
          outcomeText: draft.outcomeText,
          preparedByName: draft.preparedByName || currentOfficerName,
          preparedByDesignation: draft.preparedByDesignation || currentOfficerDesignation,
          preparedDate: draft.preparedDate || new Date().toISOString().slice(0, 10),
          rows: nonEmptyRows.length ? nonEmptyRows : draft.rows,
          status: targetStatus,
        },
        actor,
        draft.id
          ? {
              ownerUid: draft.ownerUid,
              ownerName: draft.ownerName,
              ownerDesignation: draft.ownerDesignation,
              ownerNic: draft.ownerNic,
            }
          : undefined
      );

      setDraft((prev) => ({
        ...prev,
        id: savedId,
        status: targetStatus,
        returnMessage: targetStatus === 'submitted' ? '' : prev.returnMessage,
      }));
      await loadData();
      showToast(
        'ok',
        targetStatus === 'submitted'
          ? labelText(
              'සංවර්ධන අංශයේ අදාළ විෂය නිලධාරියා වෙත සාර්ථකව යොමු කරන ලදී.',
              'Submitted successfully to the designated Development Branch officer.',
              'அபிவிருத்திப் பிரிவு அதிகாரிக்கு வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது.',
              lang
            )
          : labelText('කෙටුම්පත සුරකින ලදී.', 'Draft saved.', 'வரைவு சேமிக்கப்பட்டது.', lang)
      );
    } catch {
      showToast('err', labelText('සුරැකීම අසාර්ථක විය.', 'Save failed.', 'சேமிப்பு தோல்வியடைந்தது.', lang));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCurrentDraft = async () => {
    if (!draft.id) return;
    try {
      await deletePlanSheet(draft.id);
      showToast('ok', labelText('කෙටුම්පත මකා දමන ලදී.', 'Draft deleted.', 'வரைவு நீக்கப்பட்டது.', lang));
      await loadData();
    } catch {
      showToast('err', labelText('මකා දැමීම අසාර්ථක විය.', 'Delete failed.', 'நீக்க முடியவில்லை.', lang));
    }
  };

  const filteredReviewSheets = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    return sheets.filter((s) => {
      if (reviewFilterStatus !== 'all' && s.status !== reviewFilterStatus) return false;
      if (!q) return true;
      return (
        s.ownerName.toLowerCase().includes(q) ||
        s.divisionName.toLowerCase().includes(q) ||
        s.subjectName.toLowerCase().includes(q) ||
        s.sheetTitle.toLowerCase().includes(q) ||
        s.planYear.includes(q)
      );
    });
  }, [sheets, reviewFilterStatus, reviewSearch]);

  const toggleReviewSelection = (id: string) => {
    setSelectedReviewIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedSheetsForConsolidation = useMemo(() => {
    if (selectedReviewIds.length > 0) {
      return sheets.filter((s) => selectedReviewIds.includes(s.id));
    }
    return filteredReviewSheets.filter(
      (s) => s.status === 'approved' || s.status === 'dispatched_to_district'
    );
  }, [selectedReviewIds, sheets, filteredReviewSheets]);

  const handleApprove = async (sheet: StructuredPlanSheet) => {
    try {
      await approvePlanSheet(sheet.id, actor);
      showToast('ok', labelText('සැලැස්ම අනුමත කරන ලදී.', 'Plan approved.', 'திட்டம் அங்கீகரிக்கப்பட்டது.', lang));
      await loadData();
    } catch {
      showToast('err', labelText('අනුමත කිරීම අසාර්ථක විය.', 'Approval failed.', 'அங்கீகாரம் தோல்வி.', lang));
    }
  };

  const handleConfirmReturn = async () => {
    if (!returnModalSheet) return;
    if (!returnReasonText.trim()) {
      showToast(
        'info',
        labelText(
          'කරුණාකර නිවැරදි කළ යුතු දේ පැහැදිලිව සඳහන් කරන්න.',
          'Please enter a return message explaining required edits.',
          'திருத்த விவரங்களை உள்ளிடவும்.',
          lang
        )
      );
      return;
    }
    try {
      await returnPlanSheetForEdit(returnModalSheet.id, returnReasonText.trim(), actor);
      setReturnModalSheet(null);
      setReturnReasonText('');
      showToast(
        'ok',
        labelText(
          'පණිවිඩය සමඟ නැවත සංස්කරණය සඳහා නිලධාරියාට හරවා යවන ලදී.',
          'Returned to the officer with your message for editing.',
          'திருத்தத்திற்காக அதிகாரிக்கு திருப்பி அனுப்பப்பட்டது.',
          lang
        )
      );
      await loadData();
    } catch {
      showToast('err', labelText('හරවා යැවීම අසාර්ථක විය.', 'Failed to return sheet.', 'திருப்ப முடியவில்லை.', lang));
    }
  };

  const openEmailModal = () => {
    const targetSheets = selectedSheetsForConsolidation;
    if (!targetSheets.length) {
      showToast(
        'info',
        labelText(
          'ඒකාබද්ධ කර යැවීමට අනුමත කළ සැලසුම් තෝරන්න (හෝ අවම වශයෙන් එක් සැලැස්මක් select කරන්න).',
          'Select at least one plan (or approve plans first) to consolidate and email.',
          'அனுப்ப குறைந்தது ஒரு திட்டத்தைத் தேர்ந்தெடுக்கவும்.',
          lang
        )
      );
      return;
    }
    const listText = targetSheets
      .map((s, i) => `${i + 1}. ${s.divisionName} — ${s.subjectName || s.sheetTitle} (${s.ownerName})`)
      .join('\n');
    setEmailRecipient((prev) => prev || config.districtEmail || '');
    setEmailSubject(`${officeName} — ${meta.titleSi} (${planYear}) — ඒකාබද්ධ වාර්තාව`);
    setEmailBody(
      `ගරු දිස්ත්‍රික් ලේකම්තුමා වෙත,\n\n${officeName} මගින් සකස් කරන ලද ${planYear} වර්ෂයට අදාළ ඒකාබද්ධ ${meta.titleSi} ගොනුව මේ සමඟ අමුණා එවමි.\n\nඇතුළත් සැලසුම් (${targetSheets.length}):\n${listText}\n\nමෙයට විශ්වාසී,\n${currentOfficerName}\n${currentOfficerDesignation}\nසංවර්ධන අංශය`
    );
    setEmailModalOpen(true);
  };

  const handleDownloadAndLaunchEmail = async (markDispatched: boolean) => {
    const targetSheets = selectedSheetsForConsolidation;
    if (!targetSheets.length) return;
    if (markDispatched && !emailRecipient.trim()) {
      showToast(
        'info',
        labelText(
          'කරුණාකර දිස්ත්‍රික් ලේකම් කාර්යාලයේ ඊමේල් ලිපිනය ඇතුළත් කරන්න.',
          'Please enter the District Secretariat email address.',
          'மாவட்ட செயலக மின்னஞ்சல் முகவரியை உள்ளிடவும்.',
          lang
        )
      );
      return;
    }

    const fileName = exportConsolidatedPlansWordDoc(
      stream,
      targetSheets,
      officeName,
      planYear,
      draft.quarterScope || 'ANNUAL'
    );

    if (markDispatched) {
      try {
        await markSheetsDispatchedToDistrict(
          targetSheets.map((s) => s.id),
          emailRecipient.trim(),
          actor
        );
        await loadData();
      } catch {
        showToast('err', labelText('තත්ත්වය යාවත්කාලීන කළ නොහැකි විය.', 'Could not record dispatch status.', 'நிலையைப் புதுப்பிக்க முடியவில்லை.', lang));
      }
    }

    const mailtoHref = `mailto:${encodeURIComponent(emailRecipient.trim())}?subject=${encodeURIComponent(
      emailSubject
    )}&body=${encodeURIComponent(emailBody)}`;
    const link = document.createElement('a');
    link.href = mailtoHref;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(
      'ok',
      labelText(
        `ඒකාබද්ධ ගොනුව (${fileName}) බාගත විය. විවෘත වන ඊමේල් පණිවිඩයට එම ගොනුව අමුණා යවන්න.`,
        `Downloaded ${fileName}. Attach it to your opened email client and send.`,
        `${fileName} பதிவிறக்கப்பட்டது. அதை மின்னஞ்சலில் இணைத்து அனுப்பவும்.`,
        lang
      )
    );
    setEmailModalOpen(false);
  };

  const handleToggleOfficerForStream = (targetStream: PlanStreamId, staff: StaffMember) => {
    setConfig((prev) => {
      const current = prev.officers[targetStream] || [];
      const exists = current.some((o) => o.uid === staff.uid);
      const nextList = exists
        ? current.filter((o) => o.uid !== staff.uid)
        : [
            ...current,
            {
              uid: staff.uid,
              name: staff.displayName,
              designation: staff.designation || staff.role,
              nic: staff.nic || '',
              branch: staff.staffDivision || '',
            },
          ];
      return {
        ...prev,
        officers: {
          ...prev.officers,
          [targetStream]: nextList,
        },
      };
    });
  };

  const handleSaveConfig = async () => {
    setConfigSaving(true);
    try {
      await savePlanningStreamConfig(config, currentUserUid);
      showToast(
        'ok',
        labelText(
          'විෂය නිලධාරීන්ගේ නම් කිරීම් සහ දිස්ත්‍රික් ලේකම් කාර්යාල ඊමේල් ලිපිනය සුරකින ලදී.',
          'Saved Subject Officer appointments and District Secretariat email.',
          'அதிகாரி நியமனங்களும் மின்னஞ்சலும் சேமிக்கப்பட்டன.',
          lang
        )
      );
    } catch {
      showToast('err', labelText('සැකසුම් සුරැකීම අසාර්ථක විය.', 'Failed to save officer configuration.', 'சேமிக்க முடியவில்லை.', lang));
    } finally {
      setConfigSaving(false);
    }
  };

  const filteredStaffForAssignment = useMemo(() => {
    const q = officerSearch.trim().toLowerCase();
    return staffMembers
      .filter((s) => s.status === 'active')
      .filter((s) => {
        if (!q) return true;
        return (
          s.displayName.toLowerCase().includes(q) ||
          (s.nic || '').toLowerCase().includes(q) ||
          (s.staffDivision || '').toLowerCase().includes(q) ||
          (s.designation || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [staffMembers, officerSearch]);

  const statusCounts = useMemo(() => {
    return {
      total: sheets.length,
      submitted: sheets.filter((s) => s.status === 'submitted').length,
      returned: sheets.filter((s) => s.status === 'returned').length,
      approved: sheets.filter((s) => s.status === 'approved').length,
      dispatched: sheets.filter((s) => s.status === 'dispatched_to_district').length,
    };
  }, [sheets]);

  const assignedOfficersForCurrentStream = config.officers[stream] || [];

  const renderBadge = (status: PlanWorkflowStatus) => {
    const b = STATUS_BADGES[status] || STATUS_BADGES.draft;
    return (
      <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded ${b.cls}`}>
        {labelText(b.si, b.en, b.ta, lang)}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Banner / Stream Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
              {labelText(meta.titleSi, meta.titleEn, meta.titleTa, lang)}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {labelText(meta.subtitleSi, meta.subtitleEn, meta.subtitleTa, lang)}
            </p>
            {assignedOfficersForCurrentStream.length > 0 && (
              <p className="text-[11px] text-indigo-700 mt-1">
                {labelText('නම් කළ සංවර්ධන අංශ විෂය නිලධාරීන්: ', 'Designated Dev. Branch Officers: ', 'நியமிக்கப்பட்ட அதிகாரிகள்: ', lang)}
                <span className="font-semibold">
                  {assignedOfficersForCurrentStream.map((o) => o.name).join(', ')}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!lockStream &&
              PLAN_STREAM_IDS.map((sid) => {
                const sm = PLAN_STREAM_META[sid];
                const active = stream === sid;
                return (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => {
                      setStream(sid);
                      if (onOpenStream) onOpenStream(sid);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {labelText(sm.titleSi, sm.titleEn, sm.titleTa, lang)}
                  </button>
                );
              })}

            {onSwitchToLegacyView && (
              <button
                type="button"
                onClick={onSwitchToLegacyView}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                {legacyViewLabel ||
                  labelText('පැරණි ලේඛන බලන්න', 'Legacy Records', 'பழைய பதிவுகள்', lang)}
              </button>
            )}
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab('editor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                tab === 'editor'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {labelText('මගේ සැලැස්ම / සකස් කිරීම', 'My Sheet / Editor', 'எனது திட்டம்', lang)}
            </button>

            <button
              type="button"
              onClick={() => setTab('review')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                tab === 'review'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              {labelText(
                `සංවර්ධන අංශ සමාලෝචනය හා ඒකාබද්ධ කිරීම (${statusCounts.total})`,
                `Dev. Branch Review & Consolidate (${statusCounts.total})`,
                `மதிப்பாய்வு மற்றும் ஒருங்கிணைப்பு (${statusCounts.total})`,
                lang
              )}
            </button>

            {isAdminOrExec && (
              <button
                type="button"
                onClick={() => setTab('officers')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  tab === 'officers'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {labelText('විෂය නිලධාරීන් නම් කිරීම', 'Nominate Subject Officers', 'அதிகாரிகள் நியமனம்', lang)}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-600">
              {labelText('වර්ෂය:', 'Year:', 'ஆண்டு:', lang)}
            </label>
            <select
              value={planYear}
              onChange={(e) => setPlanYear(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white"
            >
              {['2025', '2026', '2027', '2028', '2029', '2030'].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : banner.type === 'err'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: EDITOR */}
      {tab === 'editor' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
          {/* Returned Message Banner */}
          {draft.status === 'returned' && draft.returnMessage && (
            <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <div className="font-bold">
                  {labelText(
                    'සංවර්ධන අංශය විසින් සංශෝධනය සඳහා හරවා එවන ලදී:',
                    'Returned by Development Branch for revision:',
                    'திருத்தத்திற்காக திருப்பி அனுப்பப்பட்டது:',
                    lang
                  )}
                </div>
                <p className="mt-1 whitespace-pre-wrap">{draft.returnMessage}</p>
                {draft.reviewedByName && (
                  <p className="mt-1 text-[11px] text-amber-800">
                    — {draft.reviewedByName} ({draft.reviewedAt?.slice(0, 10)})
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Locked notice */}
          {isLockedForEditing && (
            <div className="p-3 rounded-lg border border-blue-200 bg-blue-50 text-blue-900 flex items-center gap-2 text-xs">
              <Lock className="w-4 h-4 shrink-0" />
              {labelText(
                'මෙම සැලැස්ම සංවර්ධන අංශය වෙත යොමු කර ඇති බැවින් දැනට සංස්කරණය අගුලු දමා ඇත. සංශෝධනයක් අවශ්‍ය නම් අදාළ විෂය නිලධාරියාට එය හරවා එවීමට දැනුම් දෙන්න.',
                'This sheet is locked after submission. Request the designated officer to return it if edits are needed.',
                'இந்தப் படிவம் சமர்ப்பிக்கப்பட்ட பிறகு பூட்டப்பட்டுள்ளது.',
                lang
              )}
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              {renderBadge(draft.status)}
              {mySheets.length > 0 && (
                <select
                  value={draft.id}
                  onChange={(e) => {
                    const found = mySheets.find((s) => s.id === e.target.value);
                    if (found) setDraft({ ...found });
                    else {
                      setDraft(
                        makeFreshDraft({
                          stream,
                          officeId,
                          districtId,
                          planYear,
                          divisionName: currentOfficerDivision || 'සංවර්ධන අංශය',
                          ownerUid: currentUserUid,
                          ownerName: currentOfficerName,
                          ownerDesignation: currentOfficerDesignation,
                          ownerNic: currentOfficerNic,
                        })
                      );
                    }
                  }}
                  className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                >
                  <option value="">
                    {labelText('+ නව සැලැස්මක් ආරම්භ කරන්න', '+ Start New Sheet', '+ புதிய படிவம்', lang)}
                  </option>
                  {mySheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.planYear} — {s.subjectName || s.sheetTitle} ({s.rows.length} rows)
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={handlePdfUpload}
              />
              {!isLockedForEditing && (
                <>
                  <button
                    type="button"
                    disabled={importingPdf}
                    onClick={() => pdfInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {importingPdf
                      ? labelText('PDF කියවමින්...', 'Reading PDF...', 'வாசிக்கிறது...', lang)
                      : labelText('PDF Autofill', 'PDF Autofill', 'PDF நிரப்பு', lang)}
                  </button>

                  {stream === 'strategic_plan' && (
                    <button
                      type="button"
                      onClick={handleLoadProductivitySample}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {labelText(
                        'ඵලදායිතා ආදර්ශය (2026–2030) පූරණය',
                        'Load Productivity Sample',
                        'மாதிரி திட்டம்',
                        lang
                      )}
                    </button>
                  )}

                  {stream === 'progress_report' && (
                    <button
                      type="button"
                      onClick={handlePullFromMyActionPlan}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {labelText(
                        'ක්‍රියාකාරී සැලැස්මෙන් ලබා ගන්න',
                        'Pull from Action Plan',
                        'செயல் திட்டத்திலிருந்து எடு',
                        lang
                      )}
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() =>
                  exportConsolidatedPlansWordDoc(
                    stream,
                    [draft],
                    officeName,
                    draft.planYear || planYear,
                    draft.quarterScope || 'ANNUAL'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Word (.doc)
              </button>

              <button
                type="button"
                onClick={() => setPrintPreviewSheets([draft])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" />
                {labelText('Print / PDF', 'Print / PDF', 'அச்சு / PDF', lang)}
              </button>

              <SaveToMyDriveButton
                logicalKey={`plan_${stream}_${draft.id || `${draft.planYear}_${draft.subjectName || 'draft'}`}`}
                title={`${meta.titleSi} (${draft.planYear || planYear}) — ${draft.subjectName || draft.sheetTitle}`}
                category="plans"
                lang={lang}
                getFile={() =>
                  buildConsolidatedPlansWordBlob(
                    stream,
                    [draft],
                    officeName,
                    draft.planYear || planYear,
                    draft.quarterScope || 'ANNUAL'
                  )
                }
              />
            </div>
          </div>

          {/* Header Metadata Block */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {labelText('අංශය (Branch / Division)', 'Division', 'பிரிவு', lang)}
              </label>
              <input
                type="text"
                disabled={isLockedForEditing}
                value={draft.divisionName}
                onChange={(e) => handleFieldChange('divisionName', e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {labelText('විෂය / ක්ෂේත්‍රය', 'Subject / Area', 'துறை', lang)}
              </label>
              <input
                type="text"
                disabled={isLockedForEditing}
                value={draft.subjectName}
                onChange={(e) => handleFieldChange('subjectName', e.target.value)}
                placeholder={labelText('උදා: ඵලදායිතා ප්‍රවර්ධනය', 'e.g. Productivity Promotion', '', lang)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {stream === 'strategic_plan'
                  ? labelText('කාල පරිච්ඡේදය', 'Period', 'காலப்பகுதி', lang)
                  : labelText('සැලසුම් වර්ෂය', 'Plan Year', 'ஆண்டு', lang)}
              </label>
              {stream === 'strategic_plan' ? (
                <input
                  type="text"
                  disabled={isLockedForEditing}
                  value={draft.planPeriodLabel}
                  onChange={(e) => handleFieldChange('planPeriodLabel', e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                />
              ) : (
                <input
                  type="text"
                  disabled={isLockedForEditing}
                  value={draft.planYear}
                  onChange={(e) => handleFieldChange('planYear', e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                />
              )}
            </div>
            {stream === 'progress_report' ? (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {labelText('කාර්තුව / වාර්ෂික', 'Period Scope', 'காலாண்டு', lang)}
                </label>
                <select
                  disabled={isLockedForEditing}
                  value={draft.quarterScope}
                  onChange={(e) => handleFieldChange('quarterScope', e.target.value as QuarterScope)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                >
                  <option value="ANNUAL">{labelText('වාර්ෂික ප්‍රගතිය', 'Annual Progress', 'ஆண்டு', lang)}</option>
                  <option value="Q1">1 කාර්තුව (Q1)</option>
                  <option value="Q2">2 කාර්තුව (Q2)</option>
                  <option value="Q3">3 කාර්තුව (Q3)</option>
                  <option value="Q4">4 කාර්තුව (Q4)</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {labelText('සැලැස්මේ ශීර්ෂය', 'Sheet Title', 'தலைப்பு', lang)}
                </label>
                <input
                  type="text"
                  disabled={isLockedForEditing}
                  value={draft.sheetTitle}
                  onChange={(e) => handleFieldChange('sheetTitle', e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                />
              </div>
            )}
          </div>

          {/* Thrust Area / Goal / Objective / Strategies / Output / Outcome (exact PDF blocks) */}
          {(stream === 'action_plan' || stream === 'strategic_plan') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="space-y-2.5 p-3 rounded-lg border border-slate-200 bg-amber-50/40">
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">Thrust Area :</label>
                  <input
                    type="text"
                    disabled={isLockedForEditing}
                    value={draft.thrustArea}
                    onChange={(e) => handleFieldChange('thrustArea', e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">Goal :</label>
                  <textarea
                    rows={2}
                    disabled={isLockedForEditing}
                    value={draft.goal}
                    onChange={(e) => handleFieldChange('goal', e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">Objective :</label>
                  <textarea
                    rows={4}
                    disabled={isLockedForEditing}
                    value={draft.objective}
                    onChange={(e) => handleFieldChange('objective', e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                  />
                </div>
                {stream === 'strategic_plan' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      උපායමාර්ගය (Strategies) :
                    </label>
                    <textarea
                      rows={4}
                      disabled={isLockedForEditing}
                      value={draft.strategies}
                      onChange={(e) => handleFieldChange('strategies', e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                    />
                  </div>
                )}
              </div>

              {stream === 'strategic_plan' ? (
                <div className="space-y-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">Output :</label>
                    <textarea
                      rows={7}
                      disabled={isLockedForEditing}
                      value={draft.outputText}
                      onChange={(e) => handleFieldChange('outputText', e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">Outcome :</label>
                    <textarea
                      rows={7}
                      disabled={isLockedForEditing}
                      value={draft.outcomeText}
                      onChange={(e) => handleFieldChange('outcomeText', e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-800">
                      {labelText('තීරු 19 නිල ක්‍රියාකාරී සැලැස්ම ආකෘතිය', '19-Column Action Plan Format', '19-நெடுவரிசை செயல் திட்டம்', lang)}
                    </div>
                    <p>
                      {labelText(
                        'පහත වගුවට ඔබට අවශ්‍ය තරම් පේළි (Rows) "+ පේළියක් එක් කරන්න" බොත්තම මගින් එක් කළ හැකිය. සකස් කර අවසන් වූ පසු "සංවර්ධන අංශයට යොමු කරන්න" බොත්තම ක්ලික් කරන්න.',
                        'Add as many rows as needed below. When ready, click "Submit to Development Branch".',
                        'தேவையான அளவு வரிசைகளைச் சேர்த்து சமர்ப்பிக்கவும்.',
                        lang
                      )}
                    </p>
                  </div>
                  <div className="mt-3 text-[11px] text-slate-500">
                    {labelText(`දැනට ඇති පේළි ගණන: ${draft.rows.length} / 150`, `Current rows: ${draft.rows.length} / 150`, `வரிசைகள்: ${draft.rows.length} / 150`, lang)}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Multi-row Exact Format Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                {labelText(`වගුව (${draft.rows.length} පේළි)`, `Table (${draft.rows.length} rows)`, `அட்டவணை (${draft.rows.length})`, lang)}
              </span>
              {!isLockedForEditing && (
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {labelText('පේළියක් එක් කරන්න', 'Add Row', 'வரிசை சேர்', lang)}
                </button>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-300 rounded-lg">
              <table className="min-w-max w-full border-collapse text-xs">
                <thead>
                  {!groupedHeaders.hasGroups ? (
                    <tr className="bg-slate-100">
                      {cols.map((col) => (
                        <th
                          key={col.key}
                          className={`border border-slate-300 px-2 py-2 font-semibold text-slate-800 text-center align-middle ${col.widthClass || 'w-32'}`}
                        >
                          {getColumnLabel(col, lang)}
                        </th>
                      ))}
                      {!isLockedForEditing && (
                        <th className="border border-slate-300 px-2 py-2 font-semibold text-slate-700 w-16 text-center">
                          #
                        </th>
                      )}
                    </tr>
                  ) : (
                    <>
                      <tr className="bg-slate-200">
                        {groupedHeaders.topCells.map((tc) => (
                          <th
                            key={tc.key}
                            colSpan={tc.colSpan}
                            rowSpan={tc.rowSpan}
                            className={`border border-slate-300 px-2 py-1.5 font-semibold text-slate-800 text-center align-middle ${
                              tc.type === 'single' && tc.col?.key === 'sdg' && stream === 'strategic_plan'
                                ? 'bg-yellow-300'
                                : tc.type === 'group'
                                ? 'bg-slate-200'
                                : 'bg-slate-100'
                            } ${tc.type === 'single' ? tc.col?.widthClass || 'w-32' : ''}`}
                          >
                            {tc.type === 'single' && tc.col
                              ? getColumnLabel(tc.col, lang)
                              : labelText(tc.groupSi || '', tc.groupEn || '', tc.groupTa || '', lang)}
                          </th>
                        ))}
                        {!isLockedForEditing && (
                          <th
                            rowSpan={2}
                            className="border border-slate-300 px-2 py-1.5 font-semibold text-slate-700 w-16 text-center bg-slate-100"
                          >
                            #
                          </th>
                        )}
                      </tr>
                      <tr className="bg-slate-50">
                        {groupedHeaders.subCols.map((sc) => (
                          <th
                            key={sc.key}
                            className={`border border-slate-300 px-2 py-1.5 font-semibold text-slate-700 text-center align-middle ${sc.widthClass || 'w-20'}`}
                          >
                            {getColumnLabel(sc, lang)}
                          </th>
                        ))}
                      </tr>
                    </>
                  )}
                </thead>
                <tbody>
                  {draft.rows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-slate-50/80">
                      {cols.map((col) => {
                        const isYellowSdg = stream === 'strategic_plan' && col.key === 'sdg';
                        const cellCls = `w-full bg-transparent text-xs px-1.5 py-1 focus:outline-none focus:bg-indigo-50/60 ${
                          col.align === 'center'
                            ? 'text-center'
                            : col.align === 'right'
                            ? 'text-right'
                            : 'text-left'
                        }`;
                        return (
                          <td
                            key={col.key}
                            className={`border border-slate-300 p-0 align-top ${col.widthClass || 'w-32'} ${
                              isYellowSdg ? 'bg-yellow-100' : ''
                            }`}
                          >
                            {col.multiline ? (
                              <textarea
                                rows={2}
                                disabled={isLockedForEditing}
                                value={row[col.key] || ''}
                                onChange={(e) => handleCellChange(rowIdx, col.key, e.target.value)}
                                className={`${cellCls} resize-y min-h-[42px]`}
                              />
                            ) : (
                              <input
                                type="text"
                                disabled={isLockedForEditing}
                                value={row[col.key] || ''}
                                onChange={(e) => handleCellChange(rowIdx, col.key, e.target.value)}
                                className={`${cellCls} min-h-[38px]`}
                              />
                            )}
                          </td>
                        );
                      })}
                      {!isLockedForEditing && (
                        <td className="border border-slate-300 px-1 py-1 text-center align-middle">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              title={labelText('පිටපත් කරන්න', 'Duplicate row', 'நகலெடு', lang)}
                              onClick={() => handleDuplicateRow(rowIdx)}
                              className="p-1 text-slate-500 hover:text-indigo-600 rounded hover:bg-indigo-50"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title={labelText('මකන්න', 'Delete row', 'நீக்கு', lang)}
                              onClick={() => handleRemoveRow(rowIdx)}
                              className="p-1 text-slate-500 hover:text-rose-600 rounded hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!isLockedForEditing && (
              <button
                type="button"
                onClick={handleAddRow}
                className="w-full py-2 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:border-indigo-400 hover:text-indigo-700 flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {labelText('තවත් පේළියක් එක් කරන්න', 'Add Another Row', 'மற்றொரு வரிசை சேர்', lang)}
              </button>
            )}
          </div>

          {/* Signatory Footer */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {stream === 'progress_report'
                  ? labelText('විෂය නිලධාරී නම', 'Subject Officer Name', 'அதிகாரி பெயர்', lang)
                  : labelText('සකස් කළේ — නම', 'Prepared By — Name', 'தயாரித்தவர் பெயர்', lang)}
              </label>
              <input
                type="text"
                disabled={isLockedForEditing}
                value={draft.preparedByName}
                onChange={(e) => handleFieldChange('preparedByName', e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {labelText('තනතුර', 'Designation', 'பதவி', lang)}
              </label>
              <input
                type="text"
                disabled={isLockedForEditing}
                value={draft.preparedByDesignation}
                onChange={(e) => handleFieldChange('preparedByDesignation', e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {labelText('දිනය', 'Date', 'தேதி', lang)}
              </label>
              <input
                type="date"
                disabled={isLockedForEditing}
                value={draft.preparedDate}
                onChange={(e) => handleFieldChange('preparedDate', e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Save / Submit Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
            <div>
              {draft.id && !isLockedForEditing && (
                <button
                  type="button"
                  onClick={handleDeleteCurrentDraft}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-700 border border-rose-200 bg-rose-50 hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {labelText('කෙටුම්පත මකන්න', 'Delete Draft', 'வரைவை நீக்கு', lang)}
                </button>
              )}
            </div>

            {!isLockedForEditing && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('draft')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {labelText('කෙටුම්පත සුරකින්න', 'Save Draft', 'வரைவு சேமி', lang)}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('submitted')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  {labelText(
                    'සංවර්ධන අංශයට යොමු කරන්න',
                    'Submit to Development Branch',
                    'அபிவிருத்திப் பிரிவுக்கு சமர்ப்பி',
                    lang
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DEVELOPMENT BRANCH REVIEW & CONSOLIDATION */}
      {tab === 'review' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              { lbl: labelText('මුළු', 'Total', 'மொத்தம்', lang), val: statusCounts.total, cls: 'bg-slate-50 border-slate-200 text-slate-800' },
              { lbl: labelText('යොමු කළ', 'Submitted', 'சமர்ப்பிப்பு', lang), val: statusCounts.submitted, cls: 'bg-blue-50 border-blue-200 text-blue-800' },
              { lbl: labelText('හරවා යැවූ', 'Returned', 'திருப்பியவை', lang), val: statusCounts.returned, cls: 'bg-amber-50 border-amber-200 text-amber-800' },
              { lbl: labelText('අනුමත', 'Approved', 'அங்கீகாரம்', lang), val: statusCounts.approved, cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
              { lbl: labelText('දි.ලේ.කා.ට යැවූ', 'Dispatched', 'அனுப்பியவை', lang), val: statusCounts.dispatched, cls: 'bg-purple-50 border-purple-200 text-purple-800' },
            ].map((k) => (
              <div key={k.lbl} className={`border rounded-lg px-3 py-2 ${k.cls}`}>
                <div className="text-[11px] font-medium opacity-80">{k.lbl}</div>
                <div className="text-xl font-bold">{k.val}</div>
              </div>
            ))}
          </div>

          {/* Consolidation & Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                placeholder={labelText('නිලධාරියා, අංශය හෝ විෂය සොයන්න...', 'Search officer, branch, subject...', 'தேடுக...', lang)}
                className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 w-60"
              />
              <select
                value={reviewFilterStatus}
                onChange={(e) => setReviewFilterStatus(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
              >
                <option value="all">{labelText('සියලු තත්ත්ව', 'All Statuses', 'அனைத்தும்', lang)}</option>
                <option value="submitted">{labelText('යොමු කළ', 'Submitted', 'சமர்ப்பிப்பு', lang)}</option>
                <option value="approved">{labelText('අනුමත', 'Approved', 'அங்கீகாரம்', lang)}</option>
                <option value="returned">{labelText('හරවා යැවූ', 'Returned', 'திருப்பியவை', lang)}</option>
                <option value="dispatched_to_district">{labelText('දි.ලේ.කා.ට යැවූ', 'Dispatched', 'அனுப்பியவை', lang)}</option>
                <option value="draft">{labelText('කෙටුම්පත', 'Draft', 'வரைவு', lang)}</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setSelectedReviewIds(
                    filteredReviewSheets
                      .filter((s) => s.status === 'approved' || s.status === 'submitted' || s.status === 'dispatched_to_district')
                      .map((s) => s.id)
                  )
                }
                className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100"
              >
                {labelText('සියල්ල තෝරන්න', 'Select All', 'அனைத்தையும் தேர்ந்தெடு', lang)}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const targets = selectedSheetsForConsolidation;
                  if (!targets.length) {
                    showToast('info', labelText('බාගැනීමට සැලසුම් තෝරන්න.', 'Select plans to export.', 'தேர்ந்தெடுக்கவும்.', lang));
                    return;
                  }
                  const fname = exportConsolidatedPlansWordDoc(
                    stream,
                    targets,
                    officeName,
                    planYear,
                    draft.quarterScope || 'ANNUAL'
                  );
                  showToast('ok', `${fname} ${labelText('බාගත විය.', 'downloaded.', 'பதிவிறக்கப்பட்டது.', lang)}`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-white hover:bg-slate-900"
              >
                <Download className="w-3.5 h-3.5" />
                {labelText(
                  `එක් Word ගොනුවක් බාගන්න (${selectedSheetsForConsolidation.length})`,
                  `Consolidated Word (${selectedSheetsForConsolidation.length})`,
                  `ஒருங்கிணைந்த Word (${selectedSheetsForConsolidation.length})`,
                  lang
                )}
              </button>

              <SaveToMyDriveButton
                logicalKey={`consolidated_${stream}_${planYear}_${draft.quarterScope || 'ANNUAL'}`}
                title={`${meta.titleSi} — Consolidated (${planYear})`}
                category="plans"
                lang={lang}
                disabled={selectedSheetsForConsolidation.length === 0}
                getFile={() =>
                  buildConsolidatedPlansWordBlob(
                    stream,
                    selectedSheetsForConsolidation,
                    officeName,
                    planYear,
                    draft.quarterScope || 'ANNUAL'
                  )
                }
              />

              <button
                type="button"
                onClick={() => {
                  const targets = selectedSheetsForConsolidation;
                  if (!targets.length) {
                    showToast('info', labelText('මුද්‍රණයට සැලසුම් තෝරන්න.', 'Select plans to print.', 'தேர்ந்தெடுக்கவும்.', lang));
                    return;
                  }
                  setPrintPreviewSheets(targets);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" />
                {labelText('එක් PDF / Print', 'Consolidated PDF / Print', 'ஒருங்கிணைந்த PDF', lang)}
              </button>

              {canReviewStream && (
                <button
                  type="button"
                  onClick={openEmailModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {labelText(
                    'දිස්ත්‍රික් ලේකම් කාර්යාලයට Email කරන්න',
                    'Email to District Secretariat',
                    'மாவட்ட செயலகத்திற்கு Email',
                    lang
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Submissions Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border-b border-slate-200 px-3 py-2 w-10 text-center">✓</th>
                  <th className="border-b border-slate-200 px-3 py-2 text-left">
                    {labelText('නිලධාරියා / අංශය', 'Officer / Division', 'அதிகாரி / பிரிவு', lang)}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-left">
                    {labelText('විෂය / සැලැස්ම', 'Subject / Sheet', 'துறை / தலைப்பு', lang)}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-center w-20">
                    {labelText('වර්ෂය', 'Year', 'ஆண்டு', lang)}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-center w-16">
                    {labelText('පේළි', 'Rows', 'வரிசை', lang)}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-center w-44">
                    {labelText('තත්ත්වය', 'Status', 'நிலை', lang)}
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-right w-56">
                    {labelText('ක්‍රියාමාර්ග', 'Actions', 'செயல்கள்', lang)}
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      {labelText('පූරණය වෙමින්...', 'Loading...', 'ஏற்றுகிறது...', lang)}
                    </td>
                  </tr>
                ) : filteredReviewSheets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      {labelText(
                        'තවමත් ඉදිරිපත් කරන ලද සැලසුම් නොමැත.',
                        'No plans found yet.',
                        'திட்டங்கள் இல்லை.',
                        lang
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredReviewSheets.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 border-b border-slate-100">
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={selectedReviewIds.includes(s.id)}
                          onChange={() => toggleReviewSelection(s.id)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-900">{s.ownerName}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.divisionName} · {s.ownerDesignation}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-800">
                          {s.subjectName || s.sheetTitle}
                        </div>
                        {s.returnMessage && s.status === 'returned' && (
                          <div className="text-[11px] text-amber-700 mt-0.5 line-clamp-2">
                            {labelText('සටහන: ', 'Note: ', 'குறிப்பு: ', lang)}
                            {s.returnMessage}
                          </div>
                        )}
                        {s.dispatchedAt && (
                          <div className="text-[11px] text-purple-700 mt-0.5">
                            {labelText('යැව්වේ: ', 'Sent: ', 'அனுப்பியது: ', lang)}
                            {s.dispatchedToEmail} ({s.dispatchedAt.slice(0, 10)})
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">{s.planYear}</td>
                      <td className="px-3 py-2 text-center font-semibold">{(s.rows || []).length}</td>
                      <td className="px-3 py-2 text-center">{renderBadge(s.status)}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectSheet(s)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="w-3 h-3" />
                            {labelText('බලන්න', 'View', 'பார்', lang)}
                          </button>

                          {canReviewStream && s.status !== 'draft' && (
                            <>
                              {s.status !== 'approved' && s.status !== 'dispatched_to_district' && (
                                <button
                                  type="button"
                                  onClick={() => void handleApprove(s)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  {labelText('අනුමත', 'Approve', 'அங்கீகரி', lang)}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setReturnModalSheet(s);
                                  setReturnReasonText('');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500 text-white hover:bg-amber-600"
                              >
                                <RotateCcw className="w-3 h-3" />
                                {labelText('හරවා යවන්න', 'Return', 'திருப்பு', lang)}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: NOMINATE SUBJECT OFFICERS (ADMINS & EXECUTIVES) */}
      {tab === 'officers' && isAdminOrExec && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex-1 max-w-md">
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                {labelText(
                  'දිස්ත්‍රික් ලේකම් කාර්යාලයේ නිල ඊමේල් ලිපිනය',
                  'District Secretariat Official Email',
                  'மாவட்ட செயலக மின்னஞ்சல் முகவரி',
                  lang
                )}
              </label>
              <input
                type="email"
                value={config.districtEmail}
                onChange={(e) => setConfig((prev) => ({ ...prev, districtEmail: e.target.value }))}
                placeholder="example@district.gov.lk"
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={officerSearch}
                onChange={(e) => setOfficerSearch(e.target.value)}
                placeholder={labelText('නිලධාරී නම / NIC / අංශය සොයන්න...', 'Search staff by name / NIC...', 'தேடுக...', lang)}
                className="text-xs border border-slate-300 rounded-lg px-3 py-2 w-60"
              />
              <button
                type="button"
                disabled={configSaving}
                onClick={() => void handleSaveConfig()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {labelText('සැකසුම් සුරකින්න', 'Save Assignments', 'சேமி', lang)}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {PLAN_STREAM_IDS.map((sid) => {
              const sm = PLAN_STREAM_META[sid];
              const appointed = config.officers[sid] || [];
              return (
                <div key={sid} className="border border-slate-200 rounded-lg p-3 space-y-2.5 bg-slate-50/50">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      {labelText(sm.titleSi, sm.titleEn, sm.titleTa, lang)}
                    </h3>
                    <span className="text-[11px] font-medium text-indigo-700">
                      {appointed.length} {labelText('නම් කර ඇත', 'assigned', 'நியமனம்', lang)}
                    </span>
                  </div>

                  {appointed.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {appointed.map((o) => (
                        <span
                          key={o.uid}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-800 border border-indigo-200"
                        >
                          {o.name}
                          <button
                            type="button"
                            onClick={() =>
                              setConfig((prev) => ({
                                ...prev,
                                officers: {
                                  ...prev.officers,
                                  [sid]: prev.officers[sid].filter((x) => x.uid !== o.uid),
                                },
                              }))
                            }
                            className="hover:text-rose-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                    {filteredStaffForAssignment.map((st) => {
                      const isChecked = appointed.some((o) => o.uid === st.uid);
                      return (
                        <button
                          key={st.uid}
                          type="button"
                          onClick={() => handleToggleOfficerForStream(sid, st)}
                          className={`w-full text-left px-2.5 py-1.5 text-xs flex items-center justify-between hover:bg-slate-50 ${
                            isChecked ? 'bg-indigo-50/70' : ''
                          }`}
                        >
                          <div>
                            <div className="font-medium text-slate-900">{st.displayName}</div>
                            <div className="text-[10px] text-slate-500">
                              {st.designation || st.role} · {st.staffDivision || '—'}
                              {st.nic ? ` · ${st.nic}` : ''}
                            </div>
                          </div>
                          {isChecked ? (
                            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                          ) : (
                            <UserPlus className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* RETURN FOR EDIT MODAL */}
      {returnModalSheet && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {labelText(
                  'සංශෝධනය සඳහා හරවා යැවීමේ පණිවිඩය',
                  'Return for Edit — Message',
                  'திருத்தத்திற்காக திருப்பு — செய்தி',
                  lang
                )}
              </h3>
              <button type="button" onClick={() => setReturnModalSheet(null)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {returnModalSheet.ownerName} — {returnModalSheet.subjectName || returnModalSheet.sheetTitle}
            </p>
            <textarea
              rows={4}
              value={returnReasonText}
              onChange={(e) => setReturnReasonText(e.target.value)}
              placeholder={labelText(
                'නිවැරදි කළ යුතු තීරු, ඉලක්ක හෝ විස්තර පැහැදිලිව සඳහන් කරන්න...',
                'Clearly describe what needs to be corrected...',
                'திருத்த வேண்டிய விவரங்களை எழுதவும்...',
                lang
              )}
              className="w-full text-xs border border-slate-300 rounded-lg p-2.5"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnModalSheet(null)}
                className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 text-slate-700"
              >
                {labelText('අවලංගු කරන්න', 'Cancel', 'ரத்து', lang)}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReturn()}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700"
              >
                {labelText('පණිවිඩය සමඟ හරවා යවන්න', 'Send Back for Edit', 'திருப்பி அனுப்பு', lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT SHEET MODAL */}
      {inspectSheet && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {inspectSheet.subjectName || inspectSheet.sheetTitle}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {inspectSheet.ownerName} · {inspectSheet.divisionName} · {inspectSheet.planYear}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportConsolidatedPlansWordDoc(
                      inspectSheet.stream,
                      [inspectSheet],
                      officeName,
                      inspectSheet.planYear,
                      inspectSheet.quarterScope || 'ANNUAL'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-slate-300 hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> Word
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewSheets([inspectSheet])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-slate-300 hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" /> Print / PDF
                </button>
                <button type="button" onClick={() => setInspectSheet(null)}>
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto space-y-3 text-xs">
              {(inspectSheet.thrustArea || inspectSheet.goal || inspectSheet.objective) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="space-y-1.5 whitespace-pre-wrap">
                    {inspectSheet.thrustArea && <div><b>Thrust Area:</b> {inspectSheet.thrustArea}</div>}
                    {inspectSheet.goal && <div><b>Goal:</b> {inspectSheet.goal}</div>}
                    {inspectSheet.objective && <div><b>Objective:</b> {inspectSheet.objective}</div>}
                    {inspectSheet.strategies && <div><b>උපායමාර්ගය:</b> {inspectSheet.strategies}</div>}
                  </div>
                  {(inspectSheet.outputText || inspectSheet.outcomeText) && (
                    <div className="space-y-1.5 whitespace-pre-wrap">
                      {inspectSheet.outputText && <div><b>Output:</b> {inspectSheet.outputText}</div>}
                      {inspectSheet.outcomeText && <div><b>Outcome:</b> {inspectSheet.outcomeText}</div>}
                    </div>
                  )}
                </div>
              )}

              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="min-w-max w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100">
                      {getColumnsForStream(inspectSheet.stream).map((c) => (
                        <th key={c.key} className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                          {getGroupLabel(c, lang) ? `${getGroupLabel(c, lang)} — ` : ''}
                          {getColumnLabel(c, lang)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(inspectSheet.rows || []).map((r, idx) => (
                      <tr key={idx}>
                        {getColumnsForStream(inspectSheet.stream).map((c) => (
                          <td
                            key={c.key}
                            className={`border border-slate-300 px-2 py-1.5 align-top whitespace-pre-wrap ${
                              inspectSheet.stream === 'strategic_plan' && c.key === 'sdg' ? 'bg-yellow-100' : ''
                            }`}
                          >
                            {r[c.key] || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EMAIL TO DISTRICT SECRETARIAT MODAL */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Mail className="w-4 h-4 text-purple-600" />
                {labelText(
                  'ඒකාබද්ධ ගොනුව දිස්ත්‍රික් ලේකම් කාර්යාලයට Email කිරීම',
                  'Email Consolidated File to District Secretariat',
                  'மாவட்ட செயலகத்திற்கு ஒருங்கிணைந்த கோப்பு',
                  lang
                )}
              </h3>
              <button type="button" onClick={() => setEmailModalOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 border border-purple-200 text-[11px] text-purple-900">
              {labelText(
                `සැලසුම් ${selectedSheetsForConsolidation.length} ක් එක් Word (.doc) ගොනුවකට ඒකාබද්ධ වී බාගත වනු ඇත. විවෘත වන ඊමේල් පණිවිඩයට එම බාගත වූ ගොනුව අමුණා යවන්න.`,
                `${selectedSheetsForConsolidation.length} plans will merge into one Word (.doc) file and download. Attach it to your email client that opens.`,
                `${selectedSheetsForConsolidation.length} திட்டங்கள் ஒரே Word கோப்பாக பதிவிறக்கப்படும்.`,
                lang
              )}
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {labelText('දිස්ත්‍රික් ලේකම් කාර්යාල ඊමේල් ලිපිනය', 'Recipient Email', 'மின்னஞ்சல் முகவரி', lang)}
              </label>
              <input
                type="email"
                value={emailRecipient}
                onChange={(e) => setEmailRecipient(e.target.value)}
                placeholder="gasecrematara@gmail.com"
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {labelText('විෂය (Subject)', 'Subject', 'தலைப்பு', lang)}
              </label>
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {labelText('පණිවිඩය (Message)', 'Message Body', 'செய்தி', lang)}
              </label>
              <textarea
                rows={6}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 text-slate-700"
              >
                {labelText('අවලංගු කරන්න', 'Cancel', 'ரத்து', lang)}
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadAndLaunchEmail(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700"
              >
                <FileText className="w-3.5 h-3.5" />
                {labelText(
                  'ගොනුව බාගෙන Email විවෘත කර යවන්න',
                  'Download File & Open Email',
                  'பதிவிறக்கி மின்னஞ்சலைத் திற',
                  lang
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IN-PAGE PRINT / SAVE AS PDF MODAL (No window.open!) */}
      {printPreviewSheets && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-xl max-w-[96vw] w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl print:max-h-none print:shadow-none print:rounded-none">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between print:hidden">
              <span className="text-xs font-bold text-slate-800">
                {labelText(
                  `මුද්‍රණ / PDF පෙරදසුන (${printPreviewSheets.length} සැලසුම්)`,
                  `Print / Save as PDF Preview (${printPreviewSheets.length} sheet(s))`,
                  `அச்சு / PDF முன்னோட்டம்`,
                  lang
                )}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {labelText('Print / Save PDF', 'Print / Save PDF', 'அச்சிடு / PDF சேமி', lang)}
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewSheets(null)}
                  className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-auto space-y-8 print:overflow-visible print:p-2">
              {printPreviewSheets.length > 1 && (
                <div className="text-center border-b-2 border-slate-900 pb-4">
                  <div className="text-sm font-bold">{officeName}</div>
                  <h1 className="text-lg font-bold mt-1">
                    {meta.titleSi} — ඒකාබද්ධ ලේඛනය ({planYear})
                  </h1>
                  <p className="text-xs text-slate-600 mt-1">
                    ඇතුළත් සැලසුම් ගණන: {printPreviewSheets.length}
                  </p>
                </div>
              )}

              {printPreviewSheets.map((ps, sIdx) => {
                const pCols = getColumnsForStream(ps.stream);
                const pGrp = groupHeaderCells(pCols);
                return (
                  <div
                    key={ps.id || sIdx}
                    className={sIdx > 0 ? 'pt-6 border-t-2 border-dashed border-slate-300 print:border-0 print:break-before-page' : ''}
                  >
                    <div className="text-center mb-3">
                      <div className="text-sm font-bold text-slate-900">
                        {ps.stream === 'strategic_plan'
                          ? `ක්‍රියාත්මක සැලැස්ම ${ps.planPeriodLabel || ps.planYear}`
                          : ps.stream === 'action_plan'
                          ? `ක්‍රියාකාරී සැලැස්ම - ${ps.planYear}`
                          : ps.stream === 'progress_report'
                          ? `ක්‍රියාකාරී සැලැස්ම - ${ps.planYear} (${ps.quarterScope === 'ANNUAL' ? 'වාර්ෂික' : ps.quarterScope} ප්‍රගතිය)`
                          : `මානව සම්පත් සැලැස්ම - ${ps.planYear}`}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {ps.divisionName} · {ps.subjectName} · {ps.ownerName}
                      </div>
                    </div>

                    {(ps.thrustArea || ps.goal || ps.objective || ps.outputText) && (
                      <div className="grid grid-cols-2 gap-2 border border-slate-800 p-2 mb-2 text-[10px] whitespace-pre-wrap">
                        <div>
                          <div><b>Thrust Area :</b> {ps.thrustArea}</div>
                          <div className="mt-1"><b>Goal :</b> {ps.goal}</div>
                          <div className="mt-1"><b>Objective :</b> {ps.objective}</div>
                          {ps.strategies && <div className="mt-1"><b>උපායමාර්ගය :</b> {ps.strategies}</div>}
                        </div>
                        {(ps.outputText || ps.outcomeText) && (
                          <div className="border-l border-slate-400 pl-2">
                            <div><b>Output :</b> {ps.outputText}</div>
                            <div className="mt-1"><b>Outcome :</b> {ps.outcomeText}</div>
                          </div>
                        )}
                      </div>
                    )}

                    <table className="w-full border-collapse text-[9px]">
                      <thead>
                        {!pGrp.hasGroups ? (
                          <tr className="bg-slate-100">
                            {pCols.map((c) => (
                              <th key={c.key} className="border border-slate-800 px-1 py-1 text-center">
                                {c.labelSi}
                              </th>
                            ))}
                          </tr>
                        ) : (
                          <>
                            <tr className="bg-slate-100">
                              {pGrp.topCells.map((tc) => (
                                <th
                                  key={tc.key}
                                  colSpan={tc.colSpan}
                                  rowSpan={tc.rowSpan}
                                  className={`border border-slate-800 px-1 py-1 text-center ${
                                    tc.type === 'single' && tc.col?.key === 'sdg' && ps.stream === 'strategic_plan'
                                      ? 'bg-yellow-300'
                                      : ''
                                  }`}
                                >
                                  {tc.type === 'single' && tc.col ? tc.col.labelSi : tc.groupSi}
                                </th>
                              ))}
                            </tr>
                            <tr className="bg-slate-50">
                              {pGrp.subCols.map((sc) => (
                                <th key={sc.key} className="border border-slate-800 px-1 py-1 text-center">
                                  {sc.labelSi}
                                </th>
                              ))}
                            </tr>
                          </>
                        )}
                      </thead>
                      <tbody>
                        {(ps.rows || []).map((r, rIdx) => (
                          <tr key={rIdx}>
                            {pCols.map((c) => (
                              <td
                                key={c.key}
                                className={`border border-slate-800 px-1 py-1 align-top whitespace-pre-wrap ${
                                  ps.stream === 'strategic_plan' && c.key === 'sdg' ? 'bg-yellow-100' : ''
                                } ${c.align === 'center' ? 'text-center' : c.align === 'right' ? 'text-right' : ''}`}
                              >
                                {r[c.key] || ''}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="mt-5 flex justify-between text-[10px]">
                      <div>
                        <b>සකස් කළේ</b><br />
                        නම : {ps.preparedByName || ps.ownerName}<br />
                        තනතුර : {ps.preparedByDesignation || ps.ownerDesignation}<br />
                        අත්සන : ......................................
                      </div>
                      <div className="self-end">දිනය : {ps.preparedDate}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
