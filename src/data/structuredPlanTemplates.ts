import type { AppLanguage } from '../types';

export type PlanStreamId = 'action_plan' | 'strategic_plan' | 'hr_plan' | 'progress_report';

export type PlanWorkflowStatus =
  | 'draft'
  | 'submitted'
  | 'returned'
  | 'approved'
  | 'dispatched_to_district';

export type QuarterScope = 'ANNUAL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface StructuredPlanColumnDef {
  key: string;
  labelSi: string;
  labelEn: string;
  labelTa: string;
  groupSi?: string;
  groupEn?: string;
  groupTa?: string;
  widthClass?: string;
  multiline?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface ActionPlanRow extends Record<string, string> {
  code: string;
  unit: string;
  objective: string;
  strategy: string;
  activity: string;
  kpi: string;
  targetPrevYear: string;
  targetCurrentYear: string;
  q1: string;
  q2: string;
  q3: string;
  q4: string;
  output: string;
  outcome: string;
  responsibleOfficer: string;
  supervisingOfficer: string;
  supportOfficer: string;
  costRevenue: string;
  sdg: string;
}

export interface StrategicPlanRow extends Record<string, string> {
  code: string;
  unit: string;
  activity: string;
  kpi: string;
  prevYearActual: string;
  annualTarget: string;
  q1: string;
  q2: string;
  q3: string;
  q4: string;
  responsibleOfficer: string;
  supervisingOfficer: string;
  sdg: string;
}

export interface ProgressReportRow extends Record<string, string> {
  code: string;
  unit: string;
  activity: string;
  kpi: string;
  prevYearActual: string;
  annualTarget: string;
  q1Target: string;
  q1Progress: string;
  q2Target: string;
  q2Progress: string;
  q3Target: string;
  q3Progress: string;
  q4Target: string;
  q4Progress: string;
  overallTarget: string;
  overallProgress: string;
}

export interface HrPlanSheetRow extends Record<string, string> {
  code: string;
  unit: string;
  designation: string;
  approvedCadre: string;
  existingStaff: string;
  vacancyGap: string;
  skillsGap: string;
  techGap: string;
  priority: string;
  proposedAction: string;
  justification: string;
  estimatedCost: string;
}

export type AnyStructuredPlanRow =
  | ActionPlanRow
  | StrategicPlanRow
  | ProgressReportRow
  | HrPlanSheetRow;

export interface StructuredPlanSheet {
  id: string;
  officeId: string;
  districtId: string;
  stream: PlanStreamId;
  planYear: string;
  planPeriodLabel: string;
  quarterScope: QuarterScope;
  divisionName: string;
  subjectName: string;
  sheetTitle: string;
  thrustArea: string;
  goal: string;
  objective: string;
  strategies: string;
  outputText: string;
  outcomeText: string;
  preparedByName: string;
  preparedByDesignation: string;
  preparedDate: string;
  rows: Record<string, string>[];
  status: PlanWorkflowStatus;
  ownerUid: string;
  ownerName: string;
  ownerDesignation: string;
  ownerNic?: string;
  returnMessage?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  submittedAt?: string;
  dispatchedToEmail?: string;
  dispatchedAt?: string;
  updatedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlanningStreamOfficerRef {
  uid: string;
  name: string;
  designation: string;
  nic?: string;
  branch?: string;
}

export interface PlanningStreamConfig {
  officeId: string;
  districtId: string;
  districtEmail: string;
  officers: Record<PlanStreamId, PlanningStreamOfficerRef[]>;
  updatedByUid?: string;
  updatedAt?: unknown;
}

export const PLAN_STREAM_IDS: PlanStreamId[] = [
  'action_plan',
  'strategic_plan',
  'hr_plan',
  'progress_report',
];

export const PLAN_STREAM_META: Record<
  PlanStreamId,
  {
    titleSi: string;
    titleEn: string;
    titleTa: string;
    subtitleSi: string;
    subtitleEn: string;
    subtitleTa: string;
    filePrefix: string;
  }
> = {
  action_plan: {
    titleSi: 'ක්‍රියාකාරී සැලැස්ම',
    titleEn: 'Action Plan',
    titleTa: 'செயல் திட்டம்',
    subtitleSi: 'තීරු 19 කින් යුත් නිල ක්‍රියාකාරී සැලැස්ම ආකෘතිය (2027)',
    subtitleEn: 'Official 19-column Action Plan format',
    subtitleTa: 'அதிகாரப்பூர்வ 19-நெடுவரிசை செயல் திட்டம்',
    filePrefix: 'Action_Plan',
  },
  strategic_plan: {
    titleSi: 'උපායමාර්ගික සැලැස්ම',
    titleEn: 'Strategic Plan',
    titleTa: 'மூலோபாய திட்டம்',
    subtitleSi: 'ක්‍රියාත්මක සැලැස්ම 2026–2030 (ඵලදායිතා ආදර්ශ ආකෘතිය සහිතයි)',
    subtitleEn: 'Operational / Strategic Plan 2026–2030 (with Productivity sample)',
    subtitleTa: 'மூலோபாய செயல் திட்டம் 2026–2030',
    filePrefix: 'Strategic_Plan',
  },
  hr_plan: {
    titleSi: 'මානව සම්පත් සැලැස්ම',
    titleEn: 'HR Plan',
    titleTa: 'மனித வளத் திட்டம்',
    subtitleSi: 'අනුමත කාර්ය මණ්ඩලය, පුරප්පාඩු, කුසලතා හිඩැස සහ ප්‍රමුඛතා සැලැස්ම',
    subtitleEn: 'Cadre, vacancies, skills & technology gaps, and priority actions',
    subtitleTa: 'பணியிடங்கள், திறன் இடைவெளி மற்றும் முன்னுரிமை திட்டம்',
    filePrefix: 'HR_Plan',
  },
  progress_report: {
    titleSi: 'වාර්ෂික හා කාර්තු ප්‍රගතිය',
    titleEn: 'Annual & Quarterly Progress',
    titleTa: 'ஆண்டு மற்றும் காலாண்டு முன்னேற்றம்',
    subtitleSi: 'ක්‍රියාකාරී සැලැස්ම – කාර්තු හා වාර්ෂික ප්‍රගතිය ලබා ගැනීමේ ආකෘතිය',
    subtitleEn: 'Action Plan quarterly & annual target vs. progress tracking sheet',
    subtitleTa: 'செயல் திட்ட காலாண்டு மற்றும் ஆண்டு முன்னேற்ற அறிக்கை',
    filePrefix: 'Progress_Report',
  },
};

export const ACTION_PLAN_COLUMNS_19: StructuredPlanColumnDef[] = [
  { key: 'code', labelSi: 'සංකේතය', labelEn: 'Code', labelTa: 'குறியீடு', widthClass: 'w-20', align: 'center' },
  { key: 'unit', labelSi: 'ඒකකය / අංශය', labelEn: 'Unit / Division', labelTa: 'பிரிவு', widthClass: 'w-32', multiline: true },
  { key: 'objective', labelSi: 'අරමුණ', labelEn: 'Objective', labelTa: 'நோக்கம்', widthClass: 'w-44', multiline: true },
  { key: 'strategy', labelSi: 'උපාය මාර්ගය', labelEn: 'Strategy', labelTa: 'மூலோபாயம்', widthClass: 'w-44', multiline: true },
  { key: 'activity', labelSi: 'ක්‍රියාකාරකම්', labelEn: 'Activities', labelTa: 'செயல்பாடுகள்', widthClass: 'w-52', multiline: true },
  { key: 'kpi', labelSi: 'කාර්ය සාධන මිනුම් දර්ශකය (KPI)', labelEn: 'KPI', labelTa: 'KPI', widthClass: 'w-48', multiline: true },
  { key: 'targetPrevYear', labelSi: 'වාර්ෂික ඉලක්කය 2026', labelEn: 'Annual Target 2026', labelTa: '2026 இலக்கு', widthClass: 'w-24', align: 'center' },
  { key: 'targetCurrentYear', labelSi: 'වාර්ෂික ඉලක්කය 2027', labelEn: 'Annual Target 2027', labelTa: '2027 இலக்கு', widthClass: 'w-24', align: 'center' },
  { key: 'q1', labelSi: '1 කාර්තුව', labelEn: 'Q1', labelTa: 'கா.1', groupSi: 'කාල රාමුව අනුව කාර්තු ඉලක්කය', groupEn: 'Quarterly Target by Timeline', groupTa: 'காலாண்டு இலக்கு', widthClass: 'w-20', align: 'center' },
  { key: 'q2', labelSi: '2 කාර්තුව', labelEn: 'Q2', labelTa: 'கா.2', groupSi: 'කාල රාමුව අනුව කාර්තු ඉලක්කය', groupEn: 'Quarterly Target by Timeline', groupTa: 'காலாண்டு இலக்கு', widthClass: 'w-20', align: 'center' },
  { key: 'q3', labelSi: '3 කාර්තුව', labelEn: 'Q3', labelTa: 'கா.3', groupSi: 'කාල රාමුව අනුව කාර්තු ඉලක්කය', groupEn: 'Quarterly Target by Timeline', groupTa: 'காலாண்டு இலக்கு', widthClass: 'w-20', align: 'center' },
  { key: 'q4', labelSi: '4 කාර්තුව', labelEn: 'Q4', labelTa: 'கா.4', groupSi: 'කාල රාමුව අනුව කාර්තු ඉලක්කය', groupEn: 'Quarterly Target by Timeline', groupTa: 'காலாண்டு இலக்கு', widthClass: 'w-20', align: 'center' },
  { key: 'output', labelSi: 'out put ප්‍රතිදානය', labelEn: 'Output', labelTa: 'வெளியீடு', widthClass: 'w-44', multiline: true },
  { key: 'outcome', labelSi: 'out come ප්‍රතිඵල', labelEn: 'Outcome', labelTa: 'விளைவு', widthClass: 'w-44', multiline: true },
  { key: 'responsibleOfficer', labelSi: 'වගකීම් දරන නිලධාරියා', labelEn: 'Responsible Officer', labelTa: 'பொறுப்பு அதிகாரி', widthClass: 'w-36', multiline: true },
  { key: 'supervisingOfficer', labelSi: 'අධීක්ෂණ නිලධාරියා', labelEn: 'Supervising Officer', labelTa: 'மேற்பார்வை அதிகாரி', widthClass: 'w-36', multiline: true },
  { key: 'supportOfficer', labelSi: 'සහය නිලධාරියා', labelEn: 'Support Officer', labelTa: 'துணை அதிகாரி', widthClass: 'w-36', multiline: true },
  { key: 'costRevenue', labelSi: 'පිරිවැය / ආදායම', labelEn: 'Cost / Revenue', labelTa: 'செலவு / வருவாய்', widthClass: 'w-32', align: 'right' },
  { key: 'sdg', labelSi: 'තිරසර සංවර්ධන ඉලක්ක', labelEn: 'SDG', labelTa: 'SDG', widthClass: 'w-28', align: 'center' },
];

export const STRATEGIC_PLAN_COLUMNS_13: StructuredPlanColumnDef[] = [
  { key: 'code', labelSi: 'සංකේතය', labelEn: 'Code', labelTa: 'குறியீடு', widthClass: 'w-20', align: 'center' },
  { key: 'unit', labelSi: 'ඒකකය / අංශය', labelEn: 'Unit / Division', labelTa: 'பிரிவு', widthClass: 'w-32', multiline: true },
  { key: 'activity', labelSi: 'ක්‍රියාකාරකම්', labelEn: 'Activities', labelTa: 'செயல்பாடுகள்', widthClass: 'w-56', multiline: true },
  { key: 'kpi', labelSi: 'මිනුම් දර්ශකය (KPI)', labelEn: 'KPI', labelTa: 'KPI', widthClass: 'w-56', multiline: true },
  { key: 'prevYearActual', labelSi: '2025 වර්ෂයේ තත්‍ය අගය', labelEn: 'Prev Year Actual', labelTa: 'கடந்த ஆண்டு அளவு', widthClass: 'w-24', align: 'center' },
  { key: 'annualTarget', labelSi: 'වාර්ෂික ඉලක්කය 2026', labelEn: 'Annual Target', labelTa: 'ஆண்டு இலக்கு', widthClass: 'w-24', align: 'center' },
  { key: 'q1', labelSi: 'කාර්තුව 1', labelEn: 'Q1', labelTa: 'கா.1', groupSi: 'වාර්ෂික ඉලක්කය ( කාල රාමුව )', groupEn: 'Annual Target (Timeline)', groupTa: 'ஆண்டு இலக்கு (காலம்)', widthClass: 'w-20', align: 'center' },
  { key: 'q2', labelSi: 'කාර්තුව 2', labelEn: 'Q2', labelTa: 'கா.2', groupSi: 'වාර්ෂික ඉලක්කය ( කාල රාමුව )', groupEn: 'Annual Target (Timeline)', groupTa: 'ஆண்டு இலக்கு (காலம்)', widthClass: 'w-20', align: 'center' },
  { key: 'q3', labelSi: 'කාර්තුව 3', labelEn: 'Q3', labelTa: 'கா.3', groupSi: 'වාර්ෂික ඉලක්කය ( කාල රාමුව )', groupEn: 'Annual Target (Timeline)', groupTa: 'ஆண்டு இலக்கு (காலம்)', widthClass: 'w-20', align: 'center' },
  { key: 'q4', labelSi: 'කාර්තුව 4', labelEn: 'Q4', labelTa: 'கா.4', groupSi: 'වාර්ෂික ඉලක්කය ( කාල රාමුව )', groupEn: 'Annual Target (Timeline)', groupTa: 'ஆண்டு இலக்கு (காலம்)', widthClass: 'w-20', align: 'center' },
  { key: 'responsibleOfficer', labelSi: 'වගකීම් දරන නිලධාරියා', labelEn: 'Responsible Officer', labelTa: 'பொறுப்பு அதிகாரி', widthClass: 'w-40', multiline: true },
  { key: 'supervisingOfficer', labelSi: 'අධීක්ෂණ නිලධාරියා', labelEn: 'Supervising Officer', labelTa: 'மேற்பார்வை அதிகாரி', widthClass: 'w-32', multiline: true },
  { key: 'sdg', labelSi: 'තිරසාර සංවර්ධන ඉලක්ක (SDG) සඳහා යොමුව', labelEn: 'SDG Reference', labelTa: 'SDG குறிப்பு', widthClass: 'w-28', align: 'center', multiline: true },
];

export const PROGRESS_REPORT_COLUMNS_16: StructuredPlanColumnDef[] = [
  { key: 'code', labelSi: 'සංකේතය', labelEn: 'Code', labelTa: 'குறியீடு', widthClass: 'w-20', align: 'center' },
  { key: 'unit', labelSi: 'ඒකකය / අංශය', labelEn: 'Unit / Division', labelTa: 'பிரிவு', widthClass: 'w-32', multiline: true },
  { key: 'activity', labelSi: 'ක්‍රියාකාරකම්', labelEn: 'Activities', labelTa: 'செயல்பாடுகள்', widthClass: 'w-56', multiline: true },
  { key: 'kpi', labelSi: 'මිනුම් දර්ශකය', labelEn: 'KPI', labelTa: 'KPI', widthClass: 'w-48', multiline: true },
  { key: 'prevYearActual', labelSi: 'පසුගිය වසරේ තත්‍ය අගය', labelEn: 'Prev Year Actual', labelTa: 'கடந்த ஆண்டு', widthClass: 'w-24', align: 'center' },
  { key: 'annualTarget', labelSi: 'වාර්ෂික ඉලක්කය', labelEn: 'Annual Target', labelTa: 'ஆண்டு இலக்கு', widthClass: 'w-24', align: 'center' },
  { key: 'q1Target', labelSi: 'ඉලක්කය', labelEn: 'Target', labelTa: 'இலக்கு', groupSi: '1 කාර්තුව', groupEn: 'Q1', groupTa: 'காலாண்டு 1', widthClass: 'w-20', align: 'center' },
  { key: 'q1Progress', labelSi: 'ප්‍රගතිය', labelEn: 'Progress', labelTa: 'முன்னேற்றம்', groupSi: '1 කාර්තුව', groupEn: 'Q1', groupTa: 'காலாண்டு 1', widthClass: 'w-20', align: 'center' },
  { key: 'q2Target', labelSi: 'ඉලක්කය', labelEn: 'Target', labelTa: 'இலக்கு', groupSi: '2 කාර්තුව', groupEn: 'Q2', groupTa: 'காலாண்டு 2', widthClass: 'w-20', align: 'center' },
  { key: 'q2Progress', labelSi: 'ප්‍රගතිය', labelEn: 'Progress', labelTa: 'முன்னேற்றம்', groupSi: '2 කාර්තුව', groupEn: 'Q2', groupTa: 'காலாண்டு 2', widthClass: 'w-20', align: 'center' },
  { key: 'q3Target', labelSi: 'ඉලක්කය', labelEn: 'Target', labelTa: 'இலக்கு', groupSi: '3 කාර්තුව', groupEn: 'Q3', groupTa: 'காலாண்டு 3', widthClass: 'w-20', align: 'center' },
  { key: 'q3Progress', labelSi: 'ප්‍රගතිය', labelEn: 'Progress', labelTa: 'முன்னேற்றம்', groupSi: '3 කාර්තුව', groupEn: 'Q3', groupTa: 'காலாண்டு 3', widthClass: 'w-20', align: 'center' },
  { key: 'q4Target', labelSi: 'ඉලක්කය', labelEn: 'Target', labelTa: 'இலக்கு', groupSi: '4 කාර්තුව', groupEn: 'Q4', groupTa: 'காலாண்டு 4', widthClass: 'w-20', align: 'center' },
  { key: 'q4Progress', labelSi: 'ප්‍රගතිය', labelEn: 'Progress', labelTa: 'முன்னேற்றம்', groupSi: '4 කාර්තුව', groupEn: 'Q4', groupTa: 'காலாண்டு 4', widthClass: 'w-20', align: 'center' },
  { key: 'overallTarget', labelSi: 'වර්ෂයේ සමස්ත ඉලක්කය', labelEn: 'Overall Year Target', labelTa: 'மொத்த இலக்கு', widthClass: 'w-24', align: 'center' },
  { key: 'overallProgress', labelSi: 'වර්ෂයේ සමස්ත ප්‍රගතිය', labelEn: 'Overall Year Progress', labelTa: 'மொத்த முன்னேற்றம்', widthClass: 'w-24', align: 'center' },
];

export const HR_PLAN_COLUMNS: StructuredPlanColumnDef[] = [
  { key: 'code', labelSi: 'අංකය', labelEn: 'Code', labelTa: 'குறியீடு', widthClass: 'w-16', align: 'center' },
  { key: 'unit', labelSi: 'අංශය / ඒකකය', labelEn: 'Branch / Unit', labelTa: 'பிரிவு', widthClass: 'w-36', multiline: true },
  { key: 'designation', labelSi: 'තනතුර / සේවාව', labelEn: 'Designation / Service', labelTa: 'பதவி', widthClass: 'w-44', multiline: true },
  { key: 'approvedCadre', labelSi: 'අනුමත සංඛ්‍යාව', labelEn: 'Approved Cadre', labelTa: 'அனுமதிக்கப்பட்டது', widthClass: 'w-24', align: 'center' },
  { key: 'existingStaff', labelSi: 'සිටින සංඛ්‍යාව', labelEn: 'Existing Staff', labelTa: 'தற்போதுள்ளோர்', widthClass: 'w-24', align: 'center' },
  { key: 'vacancyGap', labelSi: 'හිඟය / අතිරික්තය', labelEn: 'Gap / Surplus', labelTa: 'இடைவெளி', widthClass: 'w-24', align: 'center' },
  { key: 'skillsGap', labelSi: 'කුසලතා හිඩැස', labelEn: 'Skills Gap', labelTa: 'திறன் இடைவெளி', widthClass: 'w-40', multiline: true },
  { key: 'techGap', labelSi: 'තාක්ෂණික / පුහුණු අවශ්‍යතාව', labelEn: 'Tech / Training Gap', labelTa: 'தொழில்நுட்ப தேவை', widthClass: 'w-40', multiline: true },
  { key: 'priority', labelSi: 'ප්‍රමුඛතාව', labelEn: 'Priority', labelTa: 'முன்னுரிமை', widthClass: 'w-24', align: 'center' },
  { key: 'proposedAction', labelSi: 'යෝජිත ක්‍රියාමාර්ගය', labelEn: 'Proposed Action', labelTa: 'பரிந்துரை', widthClass: 'w-48', multiline: true },
  { key: 'justification', labelSi: 'සාධාරණීකරණය', labelEn: 'Justification', labelTa: 'காரணம்', widthClass: 'w-44', multiline: true },
  { key: 'estimatedCost', labelSi: 'ඇස්තමේන්තු පිරිවැය (රු.)', labelEn: 'Est. Cost (LKR)', labelTa: 'செலவு (ரூ.)', widthClass: 'w-28', align: 'right' },
];

export function getColumnsForStream(stream: PlanStreamId): StructuredPlanColumnDef[] {
  switch (stream) {
    case 'action_plan':
      return ACTION_PLAN_COLUMNS_19;
    case 'strategic_plan':
      return STRATEGIC_PLAN_COLUMNS_13;
    case 'progress_report':
      return PROGRESS_REPORT_COLUMNS_16;
    case 'hr_plan':
      return HR_PLAN_COLUMNS;
  }
}

export function createEmptyRow(stream: PlanStreamId, index = 0): Record<string, string> {
  const cols = getColumnsForStream(stream);
  const row: Record<string, string> = {};
  for (const col of cols) {
    row[col.key] = col.key === 'code' ? String(index + 1).padStart(2, '0') : '';
  }
  return row;
}

export function getColumnLabel(col: StructuredPlanColumnDef, lang: AppLanguage): string {
  if (lang === 'en') return col.labelEn;
  if (lang === 'ta') return col.labelTa;
  return col.labelSi;
}

export function getGroupLabel(col: StructuredPlanColumnDef, lang: AppLanguage): string {
  if (lang === 'en') return col.groupEn || '';
  if (lang === 'ta') return col.groupTa || '';
  return col.groupSi || '';
}

export const DEFAULT_ACTION_PLAN_HEADER_2027 = {
  thrustArea: '',
  goal: '',
  objective: [
    'Objective 13: රටේ ජාතික දැක්මට අදාළ ඉලක්ක සපුරා ගැනීමට කටයුතු කිරීම',
    'තිරසර සංවර්ධන ඉලක්ක ළඟාකර ගැනීම',
    'ඉහත සඳහන් කළ සෑම ක්ෂේත්‍රයක් සඳහාම ඵලදායිතා විෂය හඳුන්වා දීම',
    'ඵලදායිතා විෂය ක්‍රියාත්මක කිරීම තුළින් ඉහත අංශයන්හි ගුණාත්මකභාවය වැඩි කිරීම තුළින් රටේ සංවර්ධනයට දායක වීම',
  ].join('\n'),
  strategies: '',
  outputText: '',
  outcomeText: '',
};

/**
 * Exact 2026–2030 sample template from the Productivity Officer's uploaded PDF
 * (ඵලදායිතා ප්‍රවර්ධනය — ක්‍රියාත්මක සැලැස්ම 2030-2026).
 * Other officers can load this starter template in one click and adapt it to their subject.
 */
export const PRODUCTIVITY_STRATEGIC_TEMPLATE_2026_2030 = {
  sheetTitle: 'ක්‍රියාත්මක සැලැස්ම 2026–2030 — ඵලදායිතා ප්‍රවර්ධනය (ආදර්ශය)',
  planYear: '2026',
  planPeriodLabel: '2026–2030',
  subjectName: 'ඵලදායිතා ප්‍රවර්ධනය',
  thrustArea: 'ඵලදායිතා ප්‍රවර්ධනය',
  goal: 'මාතර දිස්ත්‍රික්කයේ අධ්‍යාපන, රාජ්‍ය, නිෂ්පාදන හා සේවා හා ප්‍රජා අංශයන් ඵලදායිතාවයෙන් සවිබල ගැන්වීම',
  objective: [
    'රටේ ජාතික දැක්මට අදාළ ඉලක්ක සපුරා ගැනීමට කටයුතු කිරීම',
    'තිරසර සංවර්ධන ඉලක්ක ළඟාකර ගැනීම',
    'ඉහත සඳහන් කළ සෑම ක්ෂේත්‍රයක් සඳහාම ඵලදායිතා විෂය හඳුන්වා දීම',
    'ඵලදායිතා විෂය ක්‍රියාත්මක කිරීම තුළින් ඉහත අංශයන්හි ගුණාත්මකභාවය වැඩි කිරීම තුළින් රටේ සංවර්ධනයට දායක වීම',
  ].join('\n'),
  strategies: [
    '01. මානව සම්පත ඵලදායිතා පුහුණුවෙන් සවිබල ගැන්වීම',
    '02. ජාතික ඉලක්ක ළඟා කර ගැනීම සඳහා රාජ්‍ය යාන්ත්‍රණය හා දේශපාලන යාන්ත්‍රණය එක් කිරීම',
    '03. පවතින සීමිත සම්පත් කාර්යක්ෂමව උපයෝජනය කිරීම',
  ].join('\n'),
  outputText: [
    '01. ප්‍රා.ලේ.කොට්ඨාස 16හිම පවුල් 50 බැගින් තෝරාගෙන ප්‍රජා ඵලදායිතා ව්‍යාපෘතිය ක්‍රියාත්මක කිරීම',
    '02. කර්මාන්ත 1000ක් සංවර්ධනය කිරීමේ ව්‍යාපෘතිය යටතේ දිස්ත්‍රික්කයේ ව්‍යවසායක ආයතන 30ක ඵලදායිතා වැඩසටහන් ක්‍රියාත්මක කිරීම',
    '03. අධ්‍යාපන, රාජ්‍ය හා සේවා අංශයන්හි ඵලදායිතා වැඩසටහන් ක්‍රියාත්මක කිරීම හා ජාතික ඵලදායිතා සම්මාන තරගය සඳහා අයදුම් කරවීම මගින් ඇගයීම ලබා දීම',
    '04. ආදර්ශ මුල් ළමාවිය සංවර්ධන මධ්‍යස්ථාන 01 සඳහා ඵලදායිතා විෂය හඳුන්වා දීම',
    '05. AI තාක්ෂණය සඳහා අධ්‍යාපනය ලබන සිසුන් යොමු කිරීම සඳහා ProYouth ව්‍යාපෘතිය ක්‍රියාත්මක කිරීම',
    '06. ප්‍රා.ලේ.කො 16ම ප්‍රාදේශීය පරිපාලන දර්ශකයෙහි ඉලක්ක ළඟාකර ගැනීම සඳහා යොමු කිරීම',
    '07. 5S සහතිකකරණය සඳහා ආයතන යොමු කර වීම',
  ].join('\n'),
  outcomeText: [
    '01. ප්‍රජාව තුළ ආර්ථික, සාමාජීය හා අධ්‍යාත්මික සංවර්ධනයක් ඇති කර වීම',
    '02. කර්මාන්ත ආයතන වල නිෂ්පාදනය හා ගුණාත්මකභාවය වැඩිකිරීම, සේවක ගැටළු අවම වීම, නාස්තිය අඩු වීම තුළින් ආයතන තුළ ඵලදායිතාව ඉහළ නැංවීම',
    '03. අධ්‍යාපන අංශය තුළ දරුවන් සඳහා ඵලදායිතා විෂය පිළිබඳ අවබෝධය ඇති කරවීම',
    '04. රාජ්‍ය අංශය තුළ කාර්යක්ෂමතාව වැඩි කිරීම හා මහජන පැමිණිලි අඩු කිරීම',
    '05. රාජ්‍ය අංශයේ නාස්තිය අඩු කරවීම',
    '06. AI තාක්ෂණය අධ්‍යාපන හා සංවර්ධන කටයුතු සඳහා යොදා ගැනීම',
    '07. ආයතන පරිසරය තුළ සුපසන් පරිසරයක් ගොඩනැගීම',
  ].join('\n'),
  rows: [
    {
      code: '01',
      unit: 'ඵලදායිතා',
      activity: 'දැය නංවන සපිරිගමක් ප්‍රජා ඵලදායිතා ව්‍යාපෘතිය',
      kpi: 'ආර්ථික,සාමාජීය හා අධ්‍යාත්මික සංවර්ධනය ඇති කරන ලද ප්‍රජා ගම්මාන සංඛ්‍යාව',
      prevYearActual: '16',
      annualTarget: '16',
      q1: '16',
      q2: '16',
      q3: '16',
      q4: '16',
      responsibleOfficer: 'ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'දි.ලේ / ප්‍රා.ලේ',
      sdg: '1, 2',
    },
    {
      code: '02',
      unit: 'ඵලදායිතා',
      activity: 'තරුණ ව්‍යවසායකයින් 1000ක් නගා සිටුවීමේ ජාතික වැඩසටහන යටතේ මාතර දිස්ත්‍රික්කයේ ව්‍යවසායකයින් 30ක් සංවර්ධනය කිරීම',
      kpi: 'ඵලදායිතාවයෙන් සවිබල ගන්වන ලද ව්‍යවසාය ආයතන සංඛ්‍යාව',
      prevYearActual: '30',
      annualTarget: '30',
      q1: '30',
      q2: '30',
      q3: '30',
      q4: '30',
      responsibleOfficer: 'ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'අ.දි.ලේ',
      sdg: '8, 9.3, 9.4',
    },
    {
      code: '03',
      unit: 'ඵලදායිතා',
      activity: 'ජාතික ඵලදායිතා සම්මාන තරගය සඳහා ආයතන ඉදිරිපත් කිරීම',
      kpi: 'ජාතික ඵලදායිතා සම්මාන තරගය අයදුම් කරන ආයතන සංඛ්‍යාව',
      prevYearActual: '-',
      annualTarget: '165',
      q1: '184',
      q2: '',
      q3: '',
      q4: '',
      responsibleOfficer: 'ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'ස.ප්‍රා.ලේ / ප්‍රා.ලේ',
      sdg: '09, 4.1, 16, 17',
    },
    {
      code: '04',
      unit: 'ඵලදායිතා',
      activity: 'Citizen Mirror දත්ත පද්ධතිය සඳහා තොරතුරු ඇතුළත් කිරීම',
      kpi: 'පූර්ණ වශයෙන් දත්ත ඇතුළත් කරන ආයතන / ප්‍රා.ලේ කාර්යාල සංඛ්‍යාව',
      prevYearActual: '16',
      annualTarget: '16',
      q1: '',
      q2: '',
      q3: '',
      q4: '',
      responsibleOfficer: 'ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'ප්‍රා.ලේ / අ.දි.ලේ',
      sdg: '16, 17, 09',
    },
    {
      code: '05',
      unit: 'ඵලදායිතා',
      activity: 'ProYouth තරගාවලිය සඳහා සිසුන් අයදුම් කරවීම',
      kpi: 'අයදුම් කළ සිසුන් සංඛ්‍යාව',
      prevYearActual: '3',
      annualTarget: '16',
      q1: '5',
      q2: '',
      q3: '',
      q4: '',
      responsibleOfficer: 'ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'ප්‍රා.ලේ / අ.දි.ලේ',
      sdg: '4.b',
    },
    {
      code: '06',
      unit: 'ඵලදායිතා',
      activity: 'මූලික සහතිකපත්‍ර පාඨමාලාවන් පැවැත්වීම (වෘත්තීය පුහුණු හා උසස් අධ්‍යාපන ආයතන සඳහා)',
      kpi: 'පවත්වන ලද පාඨමාලා සංඛ්‍යාව',
      prevYearActual: '2',
      annualTarget: '2',
      q1: '',
      q2: '',
      q3: '',
      q4: '',
      responsibleOfficer: 'දිස්ත්‍රික් ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'අ.දි.ලේ',
      sdg: '4.4, 4.5',
    },
    {
      code: '07',
      unit: 'ඵලදායිතා',
      activity: 'පෙරපාසල් ඵලදායිතා වැඩසටහන',
      kpi: 'සම්බන්ධ කර ගනු ලබන පෙරපාසල් සංඛ්‍යාව',
      prevYearActual: '-',
      annualTarget: '16',
      q1: '',
      q2: '',
      q3: '',
      q4: '',
      responsibleOfficer: 'ඵලදායිතා සංවර්ධන නිලධාරි / දිස්ත්‍රික් ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'ප්‍රා.ලේ / අ.දි.ලේ',
      sdg: '4.2',
    },
    {
      code: '08',
      unit: 'ඵලදායිතා',
      activity: '5S සහතිකකරණය සඳහා ආයතන යොමු කිරීම',
      kpi: 'අයදුම් කරනු ලබන ආයතන සංඛ්‍යාව',
      prevYearActual: '-',
      annualTarget: '16',
      q1: '',
      q2: '',
      q3: '',
      q4: '',
      responsibleOfficer: 'ඵලදායිතා සංවර්ධන නිලධාරි / දිස්ත්‍රික් ඵලදායිතා සංවර්ධන නිලධාරි',
      supervisingOfficer: 'ප්‍රා.ලේ / අ.දි.ලේ',
      sdg: '4.1, 16',
    },
  ] as StrategicPlanRow[],
};
