import type { AppLanguage, BranchId, SectionId } from '../types';

export type CanonicalBranchKey = BranchId | 'SOCIAL';

export interface CanonicalBranchDef {
  key: CanonicalBranchKey;
  code: string;
  labelSi: string;
  labelEn: string;
  labelTa: string;
  shortSi: string;
  shortEn: string;
  shortTa: string;
  leaveLabel: string;
  pfmsLabel: string;
  keywords: string[];
}

export const UNASSIGNED_CANONICAL_BRANCH_LABEL = 'නොපවරන ලද / වෙනත් අංශ (Unassigned)';

export const CANONICAL_BRANCHES_10: CanonicalBranchDef[] = [
  {
    key: 'B01',
    code: '01',
    labelSi: '01. ආයතන අංශය',
    labelEn: '01. Establishments',
    labelTa: '01. தாபனப் பிரிவு',
    shortSi: 'ආයතන අංශය',
    shortEn: 'Establishments',
    shortTa: 'தாபனப் பிரிவு',
    leaveLabel: 'Establishments (ආයතන අංශය)',
    pfmsLabel: 'ආයතන අංශය (Establishments)',
    keywords: ['ආයතන', 'establish', 'தாபன'],
  },
  {
    key: 'B02',
    code: '02',
    labelSi: '02. පාලන අංශය',
    labelEn: '02. Administration',
    labelTa: '02. நிருவாகப் பிரிவு',
    shortSi: 'පාලන අංශය',
    shortEn: 'Administration',
    shortTa: 'நிருவாகப் பிரிவு',
    leaveLabel: 'Administration (පාලන අංශය)',
    pfmsLabel: 'පාලන අංශය (Administration)',
    keywords: ['පාලන', 'administration', 'admin', 'நிருவாக', 'நிர்வாக'],
  },
  {
    key: 'B03',
    code: '03',
    labelSi: '03. ගිණුම් අංශය',
    labelEn: '03. Accounts',
    labelTa: '03. கணக்குப் பிரிவு',
    shortSi: 'ගිණුම් අංශය',
    shortEn: 'Accounts',
    shortTa: 'கணக்குப் பிரிவு',
    leaveLabel: 'Accounts (ගිණුම් අංශය)',
    pfmsLabel: 'ගිණුම් අංශය (Accounts)',
    keywords: ['ගිණුම්', 'account', 'finance', 'මුදල්', 'கணக்கு'],
  },
  {
    key: 'B04',
    code: '04',
    labelSi: '04. රෙජිස්ට්‍රාර් අංශය',
    labelEn: '04. Registrar',
    labelTa: '04. பதிவாளர் பிரிவு',
    shortSi: 'රෙජිස්ට්‍රාර් අංශය',
    shortEn: 'Registrar',
    shortTa: 'பதிவாளர் பிரிவு',
    leaveLabel: 'Registrar (රෙජිස්ට්‍රාර් අංශය)',
    pfmsLabel: 'රෙජිස්ට්‍රාර් අංශය (Registrar)',
    keywords: ['රෙජිස්ට්‍රාර්', 'රෙජිස්ට', 'registrar', 'பதிவாளர்'],
  },
  {
    key: 'B05',
    code: '05',
    labelSi: '05. සමෘද්ධි අංශය',
    labelEn: '05. Samurdhi',
    labelTa: '05. சமுர்த்திப் பிரிவு',
    shortSi: 'සමෘද්ධි අංශය',
    shortEn: 'Samurdhi',
    shortTa: 'சமுர்த்திப் பிரிவு',
    leaveLabel: 'Samurdhi (සමෘද්ධි අංශය)',
    pfmsLabel: 'සමෘද්ධි අංශය (Samurdhi)',
    keywords: ['සමෘද්ධි', 'samurdhi', 'சமுர்த்தி'],
  },
  {
    key: 'B06',
    code: '06',
    labelSi: '06. ඉඩම් අංශය',
    labelEn: '06. Lands',
    labelTa: '06. காணிப் பிரிவு',
    shortSi: 'ඉඩම් අංශය',
    shortEn: 'Lands',
    shortTa: 'காணிப் பிரிவு',
    leaveLabel: 'Lands (ඉඩම් අංශය)',
    pfmsLabel: 'ඉඩම් අංශය (Lands)',
    keywords: ['ඉඩම්', 'land', 'காணி'],
  },
  {
    key: 'B07',
    code: '07',
    labelSi: '07. සංවර්ධන හා සැලසුම් අංශය',
    labelEn: '07. Development & Planning',
    labelTa: '07. அபிவிருத்தி மற்றும் திட்டமிடல் பிரிவு',
    shortSi: 'සංවර්ධන අංශය',
    shortEn: 'Development',
    shortTa: 'அபிவிருத்திப் பிரிவு',
    leaveLabel: 'Development (සංවර්ධන අංශය)',
    pfmsLabel: 'සංවර්ධන අංශය (Development)',
    keywords: ['සංවර්ධන', 'develop', 'planning', 'සැලසුම්', 'அபிவிருத்தி', 'திட்டமிடல்'],
  },
  {
    key: 'B08',
    code: '08',
    labelSi: '08. ග්‍රාම නිලධාරී අංශය',
    labelEn: '08. Grama Niladhari',
    labelTa: '08. கிராம உத்தியோகத்தர் பிரிவு',
    shortSi: 'ග්‍රාම නිලධාරී අංශය',
    shortEn: 'Grama Niladhari',
    shortTa: 'கிராம உத்தியோகத்தர்',
    leaveLabel: 'Grama Niladhari (ග්‍රාම නිලධාරී අංශය)',
    pfmsLabel: 'ග්‍රාම නිලධාරී අංශය (Grama Niladhari)',
    keywords: ['ග්‍රාම නිලධාර', 'grama niladhari', 'grama seva', 'nildhari', 'கிராம உத்தியோகத்தர்'],
  },
  {
    key: 'SOCIAL',
    code: '09',
    labelSi: '09. සමාජ සේවා අංශය',
    labelEn: '09. Social Services',
    labelTa: '09. சமூக சேவைப் பிரிவு',
    shortSi: 'සමාජ සේවා අංශය',
    shortEn: 'Social Services',
    shortTa: 'சமூக சேவைப் பிரிவு',
    leaveLabel: 'Social Services (සමාජ සේවා අංශය)',
    pfmsLabel: 'සමාජ සේවා අංශය (Social Services)',
    keywords: ['සමාජ සේවා', 'සමාජ', 'social service', 'social', 'சமூக'],
  },
  {
    key: 'B09',
    code: '10',
    labelSi: '10. විශ්‍රාම වැටුප් අංශය',
    labelEn: '10. Pensions',
    labelTa: '10. ஓய்வூதியப் பிரிவு',
    shortSi: 'විශ්‍රාම වැටුප් අංශය',
    shortEn: 'Pensions',
    shortTa: 'ஓய்வூதியம்',
    leaveLabel: 'Pensions (විශ්‍රාම වැටුප් අංශය)',
    pfmsLabel: 'විශ්‍රාම වැටුප් අංශය (Pensions)',
    keywords: ['විශ්‍රාම', 'වැටුප්', 'pension', 'w&op', 'ஓய்வூதிய'],
  },
];

export const CANONICAL_LEAVE_DIVISIONS: string[] = CANONICAL_BRANCHES_10.map((b) => b.leaveLabel);
export const CANONICAL_PFMS_DIVISIONS: string[] = CANONICAL_BRANCHES_10.map((b) => b.pfmsLabel);

const BY_KEY = new Map<string, CanonicalBranchDef>(CANONICAL_BRANCHES_10.map((b) => [b.key, b]));

const NON_CANONICAL_EXACT_OR_AMBIGUOUS = [
  /divisional secretariat/i,
  /all branches/i,
  /සියලුම අංශ/i,
  /^විධායක/i,
  /administration\s*&\s*establish/i,
  /vidatha|විදාතා/i,
  /disaster\s*management|ආපදා කළමනාකරණ/i,
  /^general$/i,
  /^office$/i,
  /^officer$/i,
  /unassigned|නොපවරන ලද/i,
];

export function getCanonicalBranchByKey(key: string): CanonicalBranchDef | undefined {
  return BY_KEY.get(String(key || '').trim().toUpperCase());
}

export function getCanonicalBranchLabel(branch: CanonicalBranchDef, lang: AppLanguage): string {
  if (lang === 'si') return branch.labelSi;
  if (lang === 'ta') return branch.labelTa;
  return branch.labelEn;
}

export function matchCanonicalBranchFromText(rawText: string): CanonicalBranchDef | null {
  const txt = String(rawText || '').trim();
  if (!txt) return null;

  // Check exact canonical labels first (fast path)
  const low = txt.toLowerCase();
  for (const b of CANONICAL_BRANCHES_10) {
    if (
      low === b.leaveLabel.toLowerCase() ||
      low === b.pfmsLabel.toLowerCase() ||
      low === b.labelSi.toLowerCase() ||
      low === b.labelEn.toLowerCase() ||
      low === b.shortSi.toLowerCase() ||
      low === b.shortEn.toLowerCase() ||
      low === b.key.toLowerCase()
    ) {
      return b;
    }
  }

  if (NON_CANONICAL_EXACT_OR_AMBIGUOUS.some((re) => re.test(txt))) {
    return null;
  }

  const hits = CANONICAL_BRANCHES_10.filter((b) =>
    b.keywords.some((kw) => low.includes(kw.toLowerCase()))
  );
  // Require strict unambiguous match to one of the 10 canonical branches
  if (hits.length === 1) return hits[0];
  return null;
}

export function isCanonicalLeaveDivision(division: string): boolean {
  const low = String(division || '').trim().toLowerCase();
  return CANONICAL_BRANCHES_10.some((b) => b.leaveLabel.toLowerCase() === low);
}

export function isCanonicalPfmsDivision(division: string): boolean {
  const low = String(division || '').trim().toLowerCase();
  return CANONICAL_BRANCHES_10.some((b) => b.pfmsLabel.toLowerCase() === low);
}

export function resolveCanonicalBranch(input: {
  division?: string;
  designation?: string;
  assignedBranches?: Array<BranchId | string>;
  assignedSections?: Array<SectionId | string>;
}): CanonicalBranchDef | null {
  const rawBranches = (input.assignedBranches || [])
    .map((b) => String(b || '').trim().toUpperCase())
    .filter((b): b is BranchId => Boolean(BY_KEY.get(b)));

  const rawSections = (input.assignedSections || [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);

  // Executive / All-branch officers (assigned all or multiple branches) stay unassigned to a single branch unless division names one clearly
  if (rawBranches.length === 1 && rawSections.length === 0) {
    return BY_KEY.get(rawBranches[0]) || null;
  }

  if (rawBranches.length === 0 && rawSections.length > 0) {
    return BY_KEY.get('SOCIAL') || null;
  }

  const fromDiv = matchCanonicalBranchFromText(input.division || '');
  if (fromDiv) return fromDiv;

  // Fallback for Grama Niladhari / Samurdhi field officers without division text
  const divLow = String(input.division || '').trim().toLowerCase();
  if (!divLow || /^officer$/i.test(divLow)) {
    const desLow = String(input.designation || '').toLowerCase();
    if (desLow.includes('grama niladhari') || desLow.includes('ග්‍රාම නිලධාරි')) {
      return BY_KEY.get('B08') || null;
    }
    if (desLow.includes('samurdhi') || desLow.includes('සමෘද්ධි')) {
      return BY_KEY.get('B05') || null;
    }
    if (desLow.includes('social service') || desLow.includes('සමාජ සේවා')) {
      return BY_KEY.get('SOCIAL') || null;
    }
  }

  return null;
}

export function buildBranchAssignmentFields(branchKey: CanonicalBranchKey): {
  branch: CanonicalBranchDef;
  assignedBranches: BranchId[];
  assignedSections: SectionId[];
  staffDivision: string;
  leaveDivision: string;
  pfmsDivision: string;
  pfmsDivisionEnglish: string;
} {
  const branch = BY_KEY.get(branchKey) || CANONICAL_BRANCHES_10[0];
  if (branch.key === 'SOCIAL') {
    return {
      branch,
      assignedBranches: [],
      assignedSections: ['14'] as SectionId[],
      staffDivision: branch.pfmsLabel,
      leaveDivision: branch.leaveLabel,
      pfmsDivision: branch.shortSi,
      pfmsDivisionEnglish: branch.shortEn,
    };
  }
  return {
    branch,
    assignedBranches: [branch.key as BranchId],
    assignedSections: [],
    staffDivision: branch.pfmsLabel,
    leaveDivision: branch.leaveLabel,
    pfmsDivision: branch.shortSi,
    pfmsDivisionEnglish: branch.shortEn,
  };
}
