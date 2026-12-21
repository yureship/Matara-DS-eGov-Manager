import {
  Beneficiary,
  GovernanceModuleId,
  GovernancePlanRecord,
  OfficerProgress,
  ReportingPeriodScope,
  SectionFieldDefinition,
  StaffMember,
  SubjectRecord,
  VoluntaryOrg,
  WelfareActivity,
} from '../types';
import { GovernancePlanInput } from '../services/firestoreService';
import { ADMIN_REPORT_CHAPTERS_16, GOVERNANCE_MODULE_TEMPLATES } from './dsGovernanceTemplates';

export const REPORTING_PERIOD_OPTIONS: Array<{
  id: ReportingPeriodScope;
  si: string;
  en: string;
  ta: string;
}> = [
  { id: 'ANNUAL', si: 'වාර්ෂික (Annual)', en: 'Annual', ta: 'வருடாந்தம்' },
  { id: 'Q1', si: '1 වන කාර්තුව (Q1: ජන-මාර්)', en: 'Q1 (Jan-Mar)', ta: 'காலாண்டு 1 (Q1)' },
  { id: 'Q2', si: '2 වන කාර්තුව (Q2: අප්‍රේ-ජූනි)', en: 'Q2 (Apr-Jun)', ta: 'காலாண்டு 2 (Q2)' },
  { id: 'Q3', si: '3 වන කාර්තුව (Q3: ජූලි-සැප්)', en: 'Q3 (Jul-Sep)', ta: 'காலாண்டு 3 (Q3)' },
  { id: 'Q4', si: '4 වන කාර්තුව (Q4: ඔක්-දෙසැ)', en: 'Q4 (Oct-Dec)', ta: 'காலாண்டு 4 (Q4)' },
];

export interface CascadeStageInfo {
  stageNo: number;
  moduleId: GovernanceModuleId;
  relatedModuleIds: GovernanceModuleId[];
  si: string;
  en: string;
  ta: string;
  feedsIntoSi: string;
}

export const PLANNING_CASCADE_STAGES: CascadeStageInfo[] = [
  {
    stageNo: 1,
    moduleId: 'hr_plan_cadre',
    relatedModuleIds: ['hr_plan_cadre', 'hr_plan_3d_gap', 'hr_plan_priority', 'resource_profile'],
    si: '1. මානව සම්පත් (+ සම්පත් පැතිකඩ)',
    en: '1. HR Plan (+ Resource Profile)',
    ta: '1. மனிதவளத் திட்டம்',
    feedsIntoSi: 'කාර්ය මණ්ඩල පුරප්පාඩු, කුසලතා පරතර හා කොට්ඨාස සම්පත් පැතිකඩ අනුව උපාය මාර්ග සැකසේ.',
  },
  {
    stageNo: 2,
    moduleId: 'strategic_plan',
    relatedModuleIds: ['strategic_plan'],
    si: '2. උපාය මාර්ගික සැලැස්ම (වසර 5)',
    en: '2. 5-Year Strategic Plan',
    ta: '2. 5 வருட மூலோபாயத் திட்டம்',
    feedsIntoSi: 'උපාය මාර්ගික අරමුණු හා KPI අනුව වාර්ෂික ක්‍රියාකාරී සැලැස්ම ජනනය වේ.',
  },
  {
    stageNo: 3,
    moduleId: 'action_plan',
    relatedModuleIds: ['action_plan'],
    si: '3. වාර්ෂික ක්‍රියාකාරී සැලැස්ම',
    en: '3. Annual Action Plan',
    ta: '3. வருடாந்த செயற்றிட்டம்',
    feedsIntoSi: 'වාර්ෂික වැඩසටහන් හා Q1-Q4 ඉලක්ක අනුව ක්‍රියාකාරකම් සැලැස්ම සැකසේ.',
  },
  {
    stageNo: 4,
    moduleId: 'activity_plan',
    relatedModuleIds: ['activity_plan'],
    si: '4. ක්‍රියාකාරකම් සැලැස්ම',
    en: '4. Activity Plan',
    ta: '4. செயற்பாட்டுத் திட்டம்',
    feedsIntoSi: 'ක්ෂේත්‍ර හා මාසික ක්‍රියාකාරකම් සඳහා අවශ්‍ය භාණ්ඩ හා සේවා ප්‍රසම්පාදන සැලැස්මට යොමු වේ.',
  },
  {
    stageNo: 5,
    moduleId: 'procurement_plan',
    relatedModuleIds: ['procurement_plan'],
    si: '5. ප්‍රසම්පාදන සැලැස්ම',
    en: '5. Procurement Plan',
    ta: '5. கொள்முதல் திட்டம்',
    feedsIntoSi: 'අවසන් අදියර: භාණ්ඩ, සේවා හා ඉදිකිරීම් ප්‍රසම්පාදන අයිතම (NCB / Shopping / Direct).',
  },
];

export function isAiPlanningModule(moduleId: GovernanceModuleId): boolean {
  return (
    moduleId === 'hr_plan_cadre' ||
    moduleId === 'hr_plan_3d_gap' ||
    moduleId === 'hr_plan_priority' ||
    moduleId === 'strategic_plan' ||
    moduleId === 'action_plan' ||
    moduleId === 'activity_plan' ||
    moduleId === 'procurement_plan'
  );
}

export function getUpstreamModuleIds(moduleId: GovernanceModuleId): GovernanceModuleId[] {
  switch (moduleId) {
    case 'hr_plan_cadre':
      return ['resource_profile'];
    case 'hr_plan_3d_gap':
      return ['hr_plan_cadre', 'resource_profile'];
    case 'hr_plan_priority':
      return ['hr_plan_3d_gap', 'hr_plan_cadre'];
    case 'strategic_plan':
      return ['hr_plan_priority', 'hr_plan_3d_gap', 'hr_plan_cadre', 'resource_profile'];
    case 'action_plan':
      return ['strategic_plan', 'hr_plan_priority', 'hr_plan_cadre'];
    case 'activity_plan':
      return ['action_plan', 'strategic_plan'];
    case 'procurement_plan':
      return ['activity_plan', 'action_plan', 'strategic_plan'];
    default:
      return [];
  }
}

export function deriveQuarterFromTextOrMonth(
  textOrMonth?: string,
  explicitQuarter?: ReportingPeriodScope
): ReportingPeriodScope {
  if (explicitQuarter) return explicitQuarter;
  const raw = String(textOrMonth || '').trim().toUpperCase();
  if (!raw) return 'ANNUAL';
  if (raw.includes('Q1') || raw === '01' || raw === '02' || raw === '03' || raw.includes('ජන') || raw.includes('පෙබ') || raw.includes('මාර්')) {
    return 'Q1';
  }
  if (raw.includes('Q2') || raw === '04' || raw === '05' || raw === '06' || raw.includes('අප්‍රේ') || raw.includes('මැයි') || raw.includes('ජූනි')) {
    return 'Q2';
  }
  if (raw.includes('Q3') || raw === '07' || raw === '08' || raw === '09' || raw.includes('ජූලි') || raw.includes('අගෝ') || raw.includes('සැප්')) {
    return 'Q3';
  }
  if (raw.includes('Q4') || raw === '10' || raw === '11' || raw === '12' || raw.includes('ඔක්') || raw.includes('නොවැ') || raw.includes('දෙසැ')) {
    return 'Q4';
  }
  return 'ANNUAL';
}

export interface PeriodBucketMetrics {
  scope: ReportingPeriodScope;
  logsCount: number;
  targetSum: number;
  completedSum: number;
  avgPercent: number;
  planItemsCount: number;
}

export function computeProgressPeriodMetrics(
  officerProgress: OfficerProgress[],
  governancePlans: GovernancePlanRecord[],
  yearFilter: string
): Record<ReportingPeriodScope, PeriodBucketMetrics> {
  const scopes: ReportingPeriodScope[] = ['ANNUAL', 'Q1', 'Q2', 'Q3', 'Q4'];
  const result = {} as Record<ReportingPeriodScope, PeriodBucketMetrics>;

  const yearLogs = yearFilter
    ? officerProgress.filter((p) => (p.periodYear || '').startsWith(yearFilter.slice(0, 4)))
    : officerProgress;
  const yearPlans = yearFilter
    ? governancePlans.filter((p) => (p.planYear || '').includes(yearFilter.slice(0, 4)))
    : governancePlans;

  for (const sc of scopes) {
    if (sc === 'ANNUAL') {
      const targetSum = yearLogs.reduce((s, p) => s + (Number(p.targetCount) || 0), 0);
      const completedSum = yearLogs.reduce((s, p) => s + (Number(p.completedCount) || 0), 0);
      const avgPercent =
        yearLogs.length > 0
          ? Math.round(yearLogs.reduce((s, p) => s + (Number(p.progressPercent) || 0), 0) / yearLogs.length)
          : 0;
      result.ANNUAL = {
        scope: 'ANNUAL',
        logsCount: yearLogs.length,
        targetSum,
        completedSum,
        avgPercent,
        planItemsCount: yearPlans.length,
      };
    } else {
      const qLogs = yearLogs.filter(
        (p) => deriveQuarterFromTextOrMonth(p.periodMonth, p.periodQuarter) === sc
      );
      const targetSum = qLogs.reduce((s, p) => s + (Number(p.targetCount) || 0), 0);
      const completedSum = qLogs.reduce((s, p) => s + (Number(p.completedCount) || 0), 0);
      const avgPercent =
        qLogs.length > 0
          ? Math.round(qLogs.reduce((s, p) => s + (Number(p.progressPercent) || 0), 0) / qLogs.length)
          : 0;
      const qPlans = yearPlans.filter((p) => {
        if (p.periodScope === sc) return true;
        const timeline = p.fields?.timeline || p.fields?.monthPeriod || p.fields?.bidDate || '';
        return deriveQuarterFromTextOrMonth(timeline, p.periodScope) === sc;
      });
      result[sc] = {
        scope: sc,
        logsCount: qLogs.length,
        targetSum,
        completedSum,
        avgPercent,
        planItemsCount: qPlans.length,
      };
    }
  }

  return result;
}

export function buildUpstreamContext(
  targetModuleId: GovernanceModuleId,
  governancePlans: GovernancePlanRecord[],
  divisionName: string,
  planYear: string,
  staffMembers: StaffMember[]
): { summaryText: string; matchedUpstreamRecords: GovernancePlanRecord[] } {
  const upstreamIds = getUpstreamModuleIds(targetModuleId);
  const yearPrefix = (planYear || '').slice(0, 4);
  const divLower = (divisionName || '').toLowerCase();

  const matchingRecords = governancePlans
    .filter((rec) => upstreamIds.includes(rec.moduleId))
    .filter((rec) => !yearPrefix || (rec.planYear || '').includes(yearPrefix) || rec.moduleId === 'strategic_plan' || rec.moduleId === 'resource_profile')
    .sort((a, b) => {
      const aDivMatch = (a.divisionName || '').toLowerCase().includes(divLower.slice(0, 6)) ? 0 : 1;
      const bDivMatch = (b.divisionName || '').toLowerCase().includes(divLower.slice(0, 6)) ? 0 : 1;
      return aDivMatch - bDivMatch;
    })
    .slice(0, 35);

  const lines: string[] = [];

  // Live Division Cadre summary from Firebase Staff Roster
  const activeDivStaff = staffMembers.filter(
    (s) =>
      s.status === 'active' &&
      (!divLower ||
        (s.staffDivision || '').toLowerCase().includes(divLower.slice(0, 6)) ||
        (s.designation || '').toLowerCase().includes(divLower.slice(0, 6)))
  );
  if (activeDivStaff.length > 0) {
    const byDesig = new Map<string, number>();
    for (const s of activeDivStaff) {
      const d = s.designation || 'Officer';
      byDesig.set(d, (byDesig.get(d) || 0) + 1);
    }
    const desigStr = Array.from(byDesig.entries())
      .slice(0, 8)
      .map(([d, c]) => `${d}: ${c}`)
      .join(', ');
    lines.push(`[Live Division Staff Count (${activeDivStaff.length} active officers)]: ${desigStr}`);
  }

  for (const modId of upstreamIds) {
    const subset = matchingRecords.filter((r) => r.moduleId === modId).slice(0, 8);
    if (subset.length === 0) continue;
    const modLabel = GOVERNANCE_MODULE_TEMPLATES[modId]?.labelEn || modId;
    lines.push(`\n### Upstream: ${modLabel}`);
    for (const rec of subset) {
      const kv = Object.entries(rec.fields || {})
        .filter(([, v]) => v && String(v).trim())
        .slice(0, 5)
        .map(([k, v]) => `${k}=${v}`)
        .join(' | ');
      lines.push(
        `- [${rec.id}] ${rec.titleOrItem} (${rec.divisionName}${rec.periodScope ? `, ${rec.periodScope}` : ''}): ${kv}`
      );
    }
  }

  return {
    summaryText: lines.join('\n').slice(0, 5800),
    matchedUpstreamRecords: matchingRecords,
  };
}

export interface AiGeneratedPlanResponse {
  summarySi: string;
  drafts: GovernancePlanInput[];
}

export async function requestAiGeneratedPlan(params: {
  moduleId: GovernanceModuleId;
  moduleTitle: string;
  planYear: string;
  periodScope: ReportingPeriodScope;
  divisionName: string;
  officerName: string;
  officerDesignation: string;
  promptDetails: string;
  rowCount: number;
  columns: SectionFieldDefinition[];
  upstreamSummary?: string;
  linkedSourceId?: string;
  linkedSourceTitle?: string;
}): Promise<AiGeneratedPlanResponse> {
  const res = await fetch('/api/ai/generate-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      moduleId: params.moduleId,
      moduleTitle: params.moduleTitle,
      planYear: params.planYear,
      periodScope: params.periodScope,
      divisionName: params.divisionName,
      officerName: params.officerName,
      officerDesignation: params.officerDesignation,
      promptDetails: params.promptDetails,
      rowCount: params.rowCount,
      columns: params.columns.map((c) => ({
        key: c.key,
        label: c.label,
        fieldType: c.fieldType,
      })),
      upstreamSummary: params.upstreamSummary || '',
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    summarySi?: string;
    rows?: Array<{
      titleOrItem: string;
      subCategory?: string;
      periodScope?: ReportingPeriodScope;
      fields: Record<string, string>;
    }>;
  };

  if (!res.ok) {
    if (res.status === 405 || res.status === 404) {
      throw new Error(
        data.error ||
          `AI සේවාව සක්‍රීය කිරීමට GitHub ගබඩාවට "functions/" ෆෝල්ඩරය එක් කර Cloudflare Pages හි GEMINI_API_KEY සකසන්න (HTTP ${res.status}).`
      );
    }
    throw new Error(data.error || `AI request failed with status ${res.status}`);
  }

  const drafts: GovernancePlanInput[] = (data.rows || []).map((r) => ({
    moduleId: params.moduleId,
    subCategory: r.subCategory || '',
    planYear: params.planYear,
    periodScope: r.periodScope || params.periodScope,
    linkedSourceId: params.linkedSourceId || '',
    linkedSourceTitle: params.linkedSourceTitle || '',
    divisionName: params.divisionName,
    titleOrItem: r.titleOrItem || 'AI Draft',
    fields: r.fields || {},
    status: 'draft',
  }));

  return {
    summarySi: data.summarySi || '',
    drafts,
  };
}

export interface AutoFillChapterResult {
  narrativeText: string;
  rows: Array<Record<string, string>>;
  sourceCount: number;
}

export function buildAdminReportAutoFill(
  chapterNo: string,
  reportYear: string,
  data: {
    staffMembers: StaffMember[];
    beneficiaries: Beneficiary[];
    welfareActivities: WelfareActivity[];
    voluntaryOrgs: VoluntaryOrg[];
    subjectRecords: SubjectRecord[];
    governancePlans: GovernancePlanRecord[];
    officerProgress: OfficerProgress[];
  }
): AutoFillChapterResult {
  const def = ADMIN_REPORT_CHAPTERS_16.find((c) => c.chapterNo === chapterNo);
  const yearShort = (reportYear || '').slice(0, 4);

  const yearRecords = data.subjectRecords.filter(
    (r) => !yearShort || (r.recordYear || '').startsWith(yearShort) || (r.recordDate || '').startsWith(yearShort)
  );
  const periodSummary = computeProgressPeriodMetrics(data.officerProgress, data.governancePlans, yearShort);
  const quarterlyLine = `${reportYear} කාර්තු ප්‍රගතිය — Q1: ${periodSummary.Q1.avgPercent}% (${periodSummary.Q1.logsCount} වාර්තා) | Q2: ${periodSummary.Q2.avgPercent}% (${periodSummary.Q2.logsCount}) | Q3: ${periodSummary.Q3.avgPercent}% (${periodSummary.Q3.logsCount}) | Q4: ${periodSummary.Q4.avgPercent}% (${periodSummary.Q4.logsCount}) | වාර්ෂික සමස්ත: ${periodSummary.ANNUAL.avgPercent}% (${periodSummary.ANNUAL.completedSum}/${periodSummary.ANNUAL.targetSum}).`;

  const activeStaff = data.staffMembers.filter((s) => s.status === 'active');

  if (chapterNo === '01') {
    const actionRows = data.governancePlans.filter((p) => p.moduleId === 'action_plan' && (!yearShort || p.planYear.includes(yearShort)));
    const rows = [
      {
        sectionPart: 'ප්‍රාදේශීය ලේකම්තුමාගේ පණිවිඩය',
        signatory: 'ප්‍රාදේශීය ලේකම් — මාතර කඩවත්සතර',
        summaryNote: `${reportYear} වර්ෂයේ ක්‍රියාකාරී සැලසුම් අයිතම ${actionRows.length}ක් සහ විෂය වාර්තා ${yearRecords.length}ක් ඉටු කරන ලදී.`,
      },
      {
        sectionPart: 'පෙරවදන හා කාර්තු ප්‍රගතිය',
        signatory: 'සම්බන්ධීකාරක / අංශ ප්‍රධානී',
        summaryNote: quarterlyLine,
      },
    ];
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\n${quarterlyLine}\nමුළු කාර්ය මණ්ඩලය: ${activeStaff.length} · ලියාපදිංචි ප්‍රතිලාභීන්: ${data.beneficiaries.length} · විෂය දත්ත වාර්තා: ${yearRecords.length}.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '02') {
    const resRows = data.governancePlans.filter((p) => p.moduleId === 'resource_profile');
    const rows =
      resRows.length > 0
        ? resRows.slice(0, 60).map((r, idx) => ({
            no: r.fields?.codeOrNo || String(idx + 1).padStart(2, '0'),
            indicator: r.fields?.metricOrGn || r.titleOrItem,
            figure: [r.fields?.valuePrimary, r.fields?.valueSecondary, r.fields?.valueTotal].filter(Boolean).join(' · '),
          }))
        : def?.starterRows || [];
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\nසම්පත් පැතිකඩ පද්ධතියෙන් ස්වයංක්‍රීයව ලබාගත් පොදු තොරතුරු ${rows.length} කි.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '03') {
    const officeStaff = activeStaff.filter(
      (s) =>
        !(s.designation || '').includes('ග්‍රාම') &&
        !(s.designation || '').toLowerCase().includes('grama')
    );
    const rows = officeStaff.slice(0, 100).map((s, idx) => ({
      seq: String(idx + 1),
      name: s.displayName,
      designation: s.designation || '-',
      category: s.staffDivision || s.role,
    }));
    return {
      narrativeText: `මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ සක්‍රීය කාර්යාල කාර්ය මණ්ඩලය ${rows.length} දෙනෙකුගේ සේවා තොරතුරු Firebase කාර්ය මණ්ඩල ලේඛනයෙන් ස්වයංක්‍රීයව ඇතුළත් කරන ලදී.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '04') {
    const fieldStaff = activeStaff.filter(
      (s) =>
        (s.designation || '').includes('ග්‍රාම') ||
        (s.designation || '').toLowerCase().includes('grama') ||
        (s.assignedBranches || []).includes('B07') ||
        (s.designation || '').includes('සංවර්ධන')
    );
    const rows = fieldStaff.slice(0, 100).map((s, idx) => ({
      seq: String(idx + 1),
      officerName: s.displayName,
      gnOrRole: `${s.designation || 'ක්ෂේත්‍ර නිලධාරී'}${s.customOfficerSubjects?.length ? ` (${s.customOfficerSubjects.slice(0, 2).join(', ')})` : ''}`,
      contact: s.nic || s.email || '-',
    }));
    return {
      narrativeText: `වසම් 66 හා ක්ෂේත්‍ර නිලධාරීන් ${rows.length} දෙනෙකුගේ තොරතුරු ස්වයංක්‍රීයව ලබා ගන්නා ලදී.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '05') {
    const devRecs = yearRecords.filter((r) => r.sectionId === 'B07' || r.sectionId === 'B08');
    const actionRecs = data.governancePlans.filter(
      (p) => (p.moduleId === 'action_plan' || p.moduleId === 'activity_plan') && (!yearShort || p.planYear.includes(yearShort))
    );
    const rows = [
      ...devRecs.slice(0, 60).map((r, i) => ({
        seq: String(i + 1),
        gnOrArea: r.gnDivision || r.referenceNo || 'සංවර්ධන අංශය',
        projectName: r.titleOrName,
        approvedAmount: String(r.numericValue || 0),
        expenditure: String(r.dynamicFields?.expenditure || r.numericValue || 0),
      })),
      ...actionRecs.slice(0, 40).map((p, i) => ({
        seq: `AP-${i + 1}`,
        gnOrArea: p.divisionName,
        projectName: `${p.titleOrItem} (${p.periodScope || 'ANNUAL'})`,
        approvedAmount: String(p.fields?.budgetLkr || p.fields?.costLkr || 0),
        expenditure: String(p.fields?.progressPct ? `${p.fields.progressPct}%` : p.fields?.outcome || '-'),
      })),
    ].slice(0, 100);
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\n${quarterlyLine}`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '07' || chapterNo === '08' || chapterNo === '09') {
    const benCount = data.beneficiaries.length;
    const welfareTotal = data.welfareActivities.length;
    const matchingWelfare = data.welfareActivities.slice(0, 60);
    const rows =
      chapterNo === '07'
        ? matchingWelfare.map((w) => ({
            monthOrItem: `${w.dateIssued || ''} · ${w.serviceTitle}`,
            familiesCount: '1',
            paidAmount: String(w.numericAmount || 0),
            categoryNote: `${w.serviceCategory} (${w.beneficiaryName})`,
          }))
        : chapterNo === '08'
        ? data.beneficiaries
            .filter((b) => b.beneficiaryGroup === 'disabled')
            .slice(0, 60)
            .map((b, idx) => ({
              month: b.gnDivision || String(idx + 1),
              disabledCount: '1',
              disabledPaid: b.disabilityStatus || '-',
              kidneyCount: '0',
              kidneyPaid: '0',
            }))
        : data.beneficiaries
            .filter((b) => b.beneficiaryGroup === 'elderly')
            .slice(0, 60)
            .map((b) => ({
              program: `${b.gnDivision} — ${b.name}`,
              beneficiaries: '1',
              totalAmount: '0',
              notes: b.rehabPlan || b.fileNo || '-',
            }));

    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\nලියාපදිංචි ප්‍රතිලාභීන්: ${benCount} | සුබසාධන ආධාර ක්‍රියාකාරකම්: ${welfareTotal} | ස්වේච්ඡා සංවිධාන: ${data.voluntaryOrgs.length}.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '10' || chapterNo === '11' || chapterNo === '12') {
    const targetSections =
      chapterNo === '10'
        ? ['04', '05', '12', '13', '16']
        : chapterNo === '11'
        ? ['07', '08', '09', '10', '11']
        : ['01', '02', '03', '06', '14', '15'];
    const secRecs = yearRecords.filter((r) => targetSections.includes(r.sectionId));
    const rows: Array<Record<string, string>> = secRecs.slice(0, 80).map((r): Record<string, string> =>
      chapterNo === '10'
        ? {
            unitName: `අංශය ${r.sectionId} · ${r.subSectionId}`,
            programsCount: '1',
            beneficiariesCount: String(r.dynamicFields?.beneficiaries || 1),
            allocation: String(r.numericValue || 0),
          }
        : chapterNo === '11'
        ? {
            subjectArea: `අංශය ${r.sectionId}`,
            programTitle: r.titleOrName,
            countMetric: '1',
            fundingLkr: String(r.numericValue || 0),
          }
        : {
            sector: `අංශය ${r.sectionId}`,
            program: `${r.titleOrName} (${r.gnDivision || '-'})`,
            beneficiariesOrCases: '1',
            fundAmount: String(r.numericValue || 0),
          }
    );
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\nවිෂය අංශ දත්ත පද්ධතියෙන් වාර්තා ${rows.length}ක් ස්වයංක්‍රීයව ලබාගන්නා ලදී.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '13') {
    const adminRecs = yearRecords.filter((r) => r.sectionId === 'B01' || r.sectionId === 'B03');
    const rows = adminRecs.slice(0, 80).map((r) => ({
      serviceCategory: r.sectionId === 'B03' ? 'රෙජිස්ට්‍රාර් අංශය' : 'පාලන අංශය',
      periodOrItem: `${r.recordDate} · ${r.titleOrName}`,
      issuedCount: '1',
      revenueLkr: String(r.numericValue || 0),
    }));
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\nපාලන හා රෙජිස්ට්‍රාර් අංශයෙන් වාර්තා ${rows.length}ක් ලබාගන්නා ලදී.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '14') {
    const samRecs = yearRecords.filter((r) => r.sectionId === 'B05');
    const ngos = data.voluntaryOrgs;
    const rows = [
      ...samRecs.slice(0, 60).map((r) => ({
        gnOrSociety: r.gnDivision || r.titleOrName,
        severelyPoorOrProject: r.titleOrName,
        poorCount: '1',
        totalFamiliesOrCost: String(r.numericValue || 0),
      })),
      ...ngos.slice(0, 30).map((o) => ({
        gnOrSociety: `${o.orgName} (${o.gnDivision})`,
        severelyPoorOrProject: `ලි.අං. ${o.regNo}`,
        poorCount: o.auditReportStatus || o.status || 'active',
        totalFamiliesOrCost: o.progressReportStatus || '0',
      })),
    ].slice(0, 90);
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\nසමෘද්ධි වාර්තා ${samRecs.length}ක් හා ස්වේච්ඡා සංවිධාන ${ngos.length}ක් ඇතුළත් කරන ලදී.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '15') {
    const landRecs = yearRecords.filter((r) => r.sectionId === 'B06');
    const rows = landRecs.slice(0, 90).map((r) => ({
      landService: `${r.subSectionId} — ${r.titleOrName}`,
      countQty: '1',
      revenueCollected: String(r.numericValue || 0),
    }));
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\nඉඩම් අංශයේ වාර්තා ${rows.length}ක් ස්වයංක්‍රීයව ලබාගන්නා ලදී.`,
      rows,
      sourceCount: rows.length,
    };
  }

  if (chapterNo === '16') {
    const accRecs = yearRecords.filter((r) => r.sectionId === 'B02');
    const procRecs = data.governancePlans.filter((p) => p.moduleId === 'procurement_plan');
    const rows = [
      ...accRecs.slice(0, 50).map((r) => ({
        headCode: r.referenceNo || r.titleOrName,
        allocation: String(r.dynamicFields?.allocation || r.numericValue || 0),
        netExpenditure: String(r.numericValue || 0),
        balance: String(r.dynamicFields?.balance || 0),
      })),
      ...procRecs.slice(0, 30).map((p) => ({
        headCode: `ප්‍රසම්පාදන · ${p.titleOrItem}`,
        allocation: String(p.fields?.estimatedCost || 0),
        netExpenditure: '0',
        balance: String(p.fields?.estimatedCost || 0),
      })),
    ].slice(0, 80);
    return {
      narrativeText: `${def?.starterNarrativeSi || ''}\n\nගිණුම් හා ප්‍රසම්පාදන සැලසුම් වාර්තා ${rows.length}ක් ඇතුළත් කරන ලදී.`,
      rows,
      sourceCount: rows.length,
    };
  }

  // Chapter 06 or fallback
  const samRecs = yearRecords.filter((r) => r.sectionId === 'B05' || r.sectionId === 'B04');
  const rows = samRecs.slice(0, 80).map((r, i) => ({
    seq: String(i + 1),
    programOrOfficer: r.titleOrName,
    stationOrQty: r.gnDivision || r.subSectionId,
    amountLkr: String(r.numericValue || 0),
  }));
  return {
    narrativeText: `${def?.starterNarrativeSi || ''}\n\n${quarterlyLine}`,
    rows,
    sourceCount: rows.length,
  };
}
