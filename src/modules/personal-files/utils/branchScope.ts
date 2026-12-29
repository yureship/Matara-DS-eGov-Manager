import type { StaffRecord } from '../types/staff';

interface BranchGroupDef {
  key: string;
  label: string;
  keywords: string[];
}

export const PFMS_BRANCH_GROUPS: BranchGroupDef[] = [
  {
    key: 'B01',
    label: 'ආයතන අංශය (Establishments)',
    keywords: ['ආයතන', 'establish', 'தாபன'],
  },
  {
    key: 'B02',
    label: 'පාලන අංශය (Administration)',
    keywords: ['පාලන', 'admin', 'நிருவாக', 'நிர்வாக'],
  },
  {
    key: 'B03',
    label: 'ගිණුම් අංශය (Accounts)',
    keywords: ['ගිණුම්', 'account', 'finance', 'මුදල්', 'கணக்கு'],
  },
  {
    key: 'B04',
    label: 'රෙජිස්ට්‍රාර් අංශය (Registrar)',
    keywords: ['රෙජිස්ට්‍රාර්', 'රෙජිස්ට', 'registrar', 'பதிவாளர்'],
  },
  {
    key: 'B05',
    label: 'සමෘද්ධි අංශය (Samurdhi)',
    keywords: ['සමෘද්ධි', 'samurdhi', 'சமுர்த்தி'],
  },
  {
    key: 'B06',
    label: 'ඉඩම් අංශය (Lands)',
    keywords: ['ඉඩම්', 'land', 'காணி'],
  },
  {
    key: 'B07',
    label: 'සංවර්ධන අංශය (Development)',
    keywords: ['සංවර්ධන', 'develop', 'planning', 'සැලසුම්', 'அபிவிருத்தி', 'திட்டமிடல்'],
  },
  {
    key: 'B08',
    label: 'ග්‍රාම නිලධාරී අංශය (Grama Niladhari)',
    keywords: ['ග්‍රාම නිලධාර', 'grama niladhari', 'grama seva', 'கிராம உத்தியோகத்தர்', 'கிராம'],
  },
  {
    key: 'SOCIAL',
    label: 'සමාජ සේවා අංශය (Social Services)',
    keywords: ['සමාජ සේවා', 'සමාජ', 'social service', 'social', 'welfare', 'සුබසාධන', 'சமூக'],
  },
  {
    key: 'B09',
    label: 'විශ්‍රාම වැටුප් අංශය (Pensions)',
    keywords: ['විශ්‍රාම', 'වැටුප්', 'pension', 'w&op', 'ஓய்வூதிய'],
  },
  {
    key: 'VIDATHA',
    label: 'විදාතා අංශය (Vidatha)',
    keywords: ['විදාතා', 'vidatha', 'விதாதா'],
  },
  {
    key: 'DISASTER',
    label: 'ආපදා කළමනාකරණ අංශය (Disaster Management)',
    keywords: ['ආපදා', 'disaster', 'அனர்த்த'],
  },
];

const BRANCH_GROUP_BY_KEY = new Map(PFMS_BRANCH_GROUPS.map((g) => [g.key, g]));

const GENERIC_DIVISION_PATTERNS = [
  /^divisional secretariat/i,
  /^විධායක/i,
  /all branches/i,
  /සියලුම අංශ/i,
  /^office$/i,
  /^officer$/i,
  /^general$/i,
];

function isGenericDivisionText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return GENERIC_DIVISION_PATTERNS.some((re) => re.test(trimmed));
}

function findMatchingGroupKeys(text: string): string[] {
  const low = String(text || '').trim().toLowerCase();
  if (!low || isGenericDivisionText(low)) return [];
  const hits: string[] = [];
  for (const g of PFMS_BRANCH_GROUPS) {
    if (g.keywords.some((kw) => low.includes(kw.toLowerCase()))) {
      hits.push(g.key);
    }
  }
  return hits;
}

export interface ResolvedBranchScope {
  scopeKeys: string[];
  scopeLabels: string[];
  customKeywords: string[];
  hasScope: boolean;
}

export function resolveBranchScope(input: {
  division?: string;
  designation?: string;
  assignedBranches?: string[];
  assignedSections?: string[];
}): ResolvedBranchScope {
  const keySet = new Set<string>();
  const labelSet = new Set<string>();
  const customSet = new Set<string>();

  for (const rawId of input.assignedBranches || []) {
    const id = String(rawId || '').trim().toUpperCase();
    if (!id) continue;
    const matched = BRANCH_GROUP_BY_KEY.get(id);
    if (matched) {
      keySet.add(matched.key);
      labelSet.add(matched.label);
    } else {
      for (const k of findMatchingGroupKeys(id)) {
        const g = BRANCH_GROUP_BY_KEY.get(k);
        if (g) {
          keySet.add(g.key);
          labelSet.add(g.label);
        }
      }
    }
  }

  // Non-executive users with assignedSections belong to the Social Services 16 sections.
  const validSections = (input.assignedSections || [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);
  if (validSections.length > 0 && keySet.size === 0) {
    const socialGroup = BRANCH_GROUP_BY_KEY.get('SOCIAL');
    if (socialGroup) {
      keySet.add(socialGroup.key);
      labelSet.add(socialGroup.label);
    }
  }

  const divText = String(input.division || '').trim();
  const desigText = String(input.designation || '').trim();

  if (keySet.size === 0 && divText && !isGenericDivisionText(divText)) {
    const divKeys = findMatchingGroupKeys(divText);
    if (divKeys.length > 0) {
      for (const k of divKeys) {
        const g = BRANCH_GROUP_BY_KEY.get(k);
        if (g) {
          keySet.add(g.key);
          labelSet.add(g.label);
        }
      }
    } else {
      customSet.add(divText.toLowerCase());
      labelSet.add(divText);
    }
  }

  // Secondary check on designation only if no branch/division scope resolved yet.
  if (keySet.size === 0 && customSet.size === 0 && desigText) {
    const desigKeys = findMatchingGroupKeys(desigText);
    for (const k of desigKeys) {
      const g = BRANCH_GROUP_BY_KEY.get(k);
      if (g) {
        keySet.add(g.key);
        labelSet.add(g.label);
      }
    }
  }

  const scopeKeys = Array.from(keySet);
  const scopeLabels = Array.from(labelSet);
  const customKeywords = Array.from(customSet);
  return {
    scopeKeys,
    scopeLabels,
    customKeywords,
    hasScope: scopeKeys.length > 0 || customKeywords.length > 0,
  };
}

function getRecordDivisionBlob(record: StaffRecord): string {
  return [
    record.DIVISION,
    record.DIVISION_ENGLISH,
    record.DIVISION_TAMIL,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function getRecordSearchBlob(record: StaffRecord): string {
  const divBlob = getRecordDivisionBlob(record);
  if (divBlob && !isGenericDivisionText(divBlob)) {
    return divBlob;
  }
  // Fall back to designation only when DIVISION is blank or generic.
  return [
    divBlob,
    record.DESIGNATION,
    record.DESIGNATION_ENGLISH,
    record.DESIGNATION_TAMIL,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function matchesBranchScope(record: StaffRecord, scope: ResolvedBranchScope): boolean {
  if (!scope.hasScope) return false;
  const blob = getRecordSearchBlob(record);
  if (!blob) return false;

  for (const key of scope.scopeKeys) {
    const group = BRANCH_GROUP_BY_KEY.get(key);
    if (!group) continue;
    if (group.keywords.some((kw) => blob.includes(kw.toLowerCase()))) {
      return true;
    }
  }

  for (const kw of scope.customKeywords) {
    if (kw && blob.includes(kw)) {
      return true;
    }
  }

  return false;
}

export function matchesAssignedScopeLabel(assignedLabels: string[], record: StaffRecord): boolean {
  const labels = (assignedLabels || []).map((l) => String(l || '').trim()).filter(Boolean);
  if (labels.length === 0) return false;
  if (labels.includes('*')) return true;

  const staffDesig = String(record.DESIGNATION || '').trim().toLowerCase();
  const blob = getRecordSearchBlob(record);

  for (const rawLabel of labels) {
    const lowLabel = rawLabel.toLowerCase();
    if (staffDesig && lowLabel === staffDesig) return true;

    const groupKeys = findMatchingGroupKeys(rawLabel);
    if (groupKeys.length > 0 && blob) {
      for (const k of groupKeys) {
        const g = BRANCH_GROUP_BY_KEY.get(k);
        if (g && g.keywords.some((kw) => blob.includes(kw.toLowerCase()))) {
          return true;
        }
      }
    } else if (blob && !isGenericDivisionText(rawLabel) && blob.includes(lowLabel)) {
      return true;
    }
  }

  return false;
}
