import {
  AppLanguage,
  BranchId,
  DivisionProgramModule,
  GenderOption,
  SectionFieldDefinition,
  SectionId,
  StaffMember,
  StaffRole,
  SubSectionId,
  VoluntaryOrgScope,
  WelfareCategory,
  WorkspaceSectionId,
} from '../types';

export const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'yureship@gmail.com';
export const SUPER_ADMIN_DISPLAY_NAME = 'Super Admin';
export const DEFAULT_SHEET_OWNER_EMAIL = 'matarasocialservice@gmail.com';
export const STATE_EMBLEM_URL = '/assets/aistudio/sri-lanka-government-logo-png_seeklogo-213849_e63665be.png';

export function normalizeNic(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function nicToAuthEmail(nic: string): string {
  const clean = normalizeNic(nic).toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${clean}@nic.matarass.lk`;
}

export function isSyntheticNicEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith('@nic.matarass.lk'));
}

export function getAlternateNicCandidates(raw: string): string[] {
  const clean = normalizeNic(raw);
  const oldMatch = clean.match(/^(\d{2})(\d{3})(\d{4})[VX]$/);
  if (oldMatch) {
    return [`19${oldMatch[1]}${oldMatch[2]}0${oldMatch[3]}`];
  }
  const newMatch = clean.match(/^19(\d{2})(\d{3})0(\d{4})$/);
  if (newMatch) {
    return [`${newMatch[1]}${newMatch[2]}${newMatch[3]}V`, `${newMatch[1]}${newMatch[2]}${newMatch[3]}X`];
  }
  return [];
}

export function isCommunityEmpowermentOfficer(
  staff: Pick<StaffMember, 'designation' | 'staffDivision' | 'customOfficerSubjects'>
): boolean {
  const hay = [
    staff.designation || '',
    staff.staffDivision || '',
    ...(Array.isArray(staff.customOfficerSubjects) ? staff.customOfficerSubjects : []),
  ]
    .join(' ')
    .toLowerCase();
  const compact = hay.replace(/\s+/g, '');
  if (compact.includes('විශෝධන') || compact.includes('correction')) return false;
  return (
    compact.includes('සවිබල') ||
    compact.includes('empower') ||
    compact.includes('savibala') ||
    compact.includes('sabala')
  );
}

export interface SubSectionDefinition {
  id: SubSectionId;
  code: string;
  labelSi: string;
  labelEn: string;
  labelTa: string;
  subItemsSi?: string[];
  defaultColumns?: SectionFieldDefinition[];
}

export interface ServiceSectionDefinition {
  id: WorkspaceSectionId;
  codeNumber?: string;
  labelSi: string;
  labelEn: string;
  labelTa: string;
  shortSi: string;
  shortEn: string;
  shortTa: string;
  subSections: SubSectionDefinition[];
  legacyLink?: 'registry' | 'orgs' | 'welfare';
  defaultColumns: SectionFieldDefinition[];
  pastelBg: string;
  pastelBorder: string;
}

export const STANDARD_SUBJECT_COLUMNS: SectionFieldDefinition[] = [
  { key: 'referenceNo', label: 'යොමු / අනු අංකය (Ref No)', fieldType: 'text' },
  { key: 'titleOrName', label: 'නම / ආයතනය / විෂය (Name/Entity)', fieldType: 'text' },
  { key: 'nicOrRegNo', label: 'ජා.හැ.අංකය / ලි.අංකය (NIC/Reg)', fieldType: 'text' },
  { key: 'gnDivision', label: 'ග්‍රාම නිලධාරී වසම (GN Division)', fieldType: 'text' },
  { key: 'recordDate', label: 'දිනය (Date)', fieldType: 'date' },
  { key: 'numericValue', label: 'මුදල / අගය (Amount/Value)', fieldType: 'number' },
  { key: 'remarks', label: 'විස්තර / සටහන් (Remarks)', fieldType: 'text' },
];

export const DS_BRANCHES_8: ServiceSectionDefinition[] = [
  {
    id: 'B01',
    codeNumber: '01',
    labelSi: '01. ආයතන අංශය',
    labelEn: '01. Establishments',
    labelTa: '01. தாபனப் பிரிவு',
    shortSi: 'ආයතන අංශය',
    shortEn: 'Establishments',
    shortTa: 'தாபனம்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-cyan-100/90 dark:bg-cyan-950/75',
    pastelBorder: 'border-cyan-300 dark:border-cyan-700',
  },
  {
    id: 'B02',
    codeNumber: '02',
    labelSi: '02. පාලන අංශය',
    labelEn: '02. Administration',
    labelTa: '02. நிருவாகப் பிரிவு',
    shortSi: 'පාලන අංශය',
    shortEn: 'Administration',
    shortTa: 'நிருவாகம்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-purple-100/90 dark:bg-purple-950/75',
    pastelBorder: 'border-purple-300 dark:border-purple-700',
  },
  {
    id: 'B03',
    codeNumber: '03',
    labelSi: '03. ගිණුම් අංශය',
    labelEn: '03. Accounts',
    labelTa: '03. கணக்குப் பிரிவு',
    shortSi: 'ගිණුම් අංශය',
    shortEn: 'Accounts',
    shortTa: 'கணக்கு',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-emerald-100/90 dark:bg-emerald-950/75',
    pastelBorder: 'border-emerald-300 dark:border-emerald-700',
  },
  {
    id: 'B04',
    codeNumber: '04',
    labelSi: '04. රෙජිස්ට්‍රාර් අංශය',
    labelEn: '04. Registrar',
    labelTa: '04. பதிவாளர் பிரிவு',
    shortSi: 'රෙජිස්ට්‍රාර් අංශය',
    shortEn: 'Registrar',
    shortTa: 'பதிவாளர்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-rose-100/90 dark:bg-rose-950/75',
    pastelBorder: 'border-rose-300 dark:border-rose-700',
  },
  {
    id: 'B05',
    codeNumber: '05',
    labelSi: '05. සමෘද්ධි අංශය',
    labelEn: '05. Samurdhi',
    labelTa: '05. சமுர்த்திப் பிரிவு',
    shortSi: 'සමෘද්ධි අංශය',
    shortEn: 'Samurdhi',
    shortTa: 'சமுர்த்தி',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-amber-100/90 dark:bg-amber-950/75',
    pastelBorder: 'border-amber-300 dark:border-amber-700',
  },
  {
    id: 'B06',
    codeNumber: '06',
    labelSi: '06. ඉඩම් අංශය',
    labelEn: '06. Lands',
    labelTa: '06. காணிப் பிரிவு',
    shortSi: 'ඉඩම් අංශය',
    shortEn: 'Lands',
    shortTa: 'காணி',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-teal-100/90 dark:bg-teal-950/75',
    pastelBorder: 'border-teal-300 dark:border-teal-700',
  },
  {
    id: 'B07',
    codeNumber: '07',
    labelSi: '07. සංවර්ධන අංශය',
    labelEn: '07. Development',
    labelTa: '07. அபிவிருத்திப் பிரிவு',
    shortSi: 'සංවර්ධන අංශය',
    shortEn: 'Development',
    shortTa: 'அபிவிருத்தி',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-indigo-100/90 dark:bg-indigo-950/75',
    pastelBorder: 'border-indigo-300 dark:border-indigo-700',
  },
  {
    id: 'B08',
    codeNumber: '08',
    labelSi: '08. ග්‍රාම නිලධාරී අංශය',
    labelEn: '08. Grama Niladhari',
    labelTa: '08. கிராம உத்தியோகத்தர் பிரிவு',
    shortSi: 'ග්‍රාම නිලධාරී අංශය',
    shortEn: 'Grama Niladhari',
    shortTa: 'கிராம உத்தியோகத்தர்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-fuchsia-100/90 dark:bg-fuchsia-950/75',
    pastelBorder: 'border-fuchsia-300 dark:border-fuchsia-700',
  },
  {
    id: 'B09',
    codeNumber: '10',
    labelSi: '10. විශ්‍රාම වැටුප් අංශය',
    labelEn: '10. Pensions',
    labelTa: '10. ஓய்வூதியப் பிரிவு',
    shortSi: 'විශ්‍රාම වැටුප් අංශය',
    shortEn: 'Pensions',
    shortTa: 'ஓய்வூதியம்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-orange-100/90 dark:bg-orange-950/75',
    pastelBorder: 'border-orange-300 dark:border-orange-700',
  },
];

export const ALL_BRANCH_IDS: BranchId[] = DS_BRANCHES_8.map((b) => b.id as BranchId);

export function isBranchId(id: string): id is BranchId {
  return ALL_BRANCH_IDS.includes(id as BranchId);
}

export const SERVICE_SECTIONS_16: ServiceSectionDefinition[] = [
  {
    id: '01',
    labelSi: '01. පරිසර',
    labelEn: '01. Environment (Parisara)',
    labelTa: '01. சுற்றுச்சூழல்',
    shortSi: 'පරිසර',
    shortEn: 'Environment',
    shortTa: 'சுற்றுச்சூழல்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-emerald-100/90 dark:bg-emerald-950/70',
    pastelBorder: 'border-emerald-300 dark:border-emerald-700',
  },
  {
    id: '02',
    labelSi: '02. ඵලදායිතා',
    labelEn: '02. Productivity (Paladayitha)',
    labelTa: '02. உற்பத்தித்திறன்',
    shortSi: 'ඵලදායිතා',
    shortEn: 'Productivity',
    shortTa: 'உற்பத்தித்திறன்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-sky-100/90 dark:bg-sky-950/70',
    pastelBorder: 'border-sky-300 dark:border-sky-700',
  },
  {
    id: '03',
    labelSi: '03. දේශීය වෛද්‍ය',
    labelEn: '03. Indigenous Medicine',
    labelTa: '03. சுதேச மருத்துவம்',
    shortSi: 'දේශීය වෛද්‍ය',
    shortEn: 'Indigenous Med',
    shortTa: 'சுதேச மருத்துவம்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-lime-100/90 dark:bg-lime-950/70',
    pastelBorder: 'border-lime-300 dark:border-lime-700',
  },
  {
    id: '04',
    labelSi: '04. මත්ද්‍රව්‍ය නිවාරණ, ප්‍රතිකාර හා පුනරුත්ථාපන',
    labelEn: '04. Drug Prevention, Treatment & Rehab',
    labelTa: '04. போதைப்பொருள் தடுப்பு மற்றும் புனர்வாழ்வு',
    shortSi: 'මත්ද්‍රව්‍ය නිවාරණ',
    shortEn: 'Drug Prevention',
    shortTa: 'போதைப்பொருள் தடுப்பு',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-amber-100/90 dark:bg-amber-950/70',
    pastelBorder: 'border-amber-300 dark:border-amber-700',
  },
  {
    id: '05',
    labelSi: '05. සමථ මණ්ඩල',
    labelEn: '05. Mediation Boards (Samatha Mandala)',
    labelTa: '05. இணக்க சபை',
    shortSi: 'සමථ මණ්ඩල',
    shortEn: 'Mediation Board',
    shortTa: 'இணக்க சபை',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-indigo-100/90 dark:bg-indigo-950/70',
    pastelBorder: 'border-indigo-300 dark:border-indigo-700',
  },
  {
    id: '06',
    labelSi: '06. ක්‍රීඩා',
    labelEn: '06. Sports (Krida)',
    labelTa: '06. விளையாட்டு',
    shortSi: 'ක්‍රීඩා',
    shortEn: 'Sports',
    shortTa: 'விளையாட்டு',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-cyan-100/90 dark:bg-cyan-950/70',
    pastelBorder: 'border-cyan-300 dark:border-cyan-700',
  },
  {
    id: '07',
    labelSi: '07. විදේශ රැකියා',
    labelEn: '07. Foreign Employment',
    labelTa: '07. வெளிநாட்டு வேலைவாய்ப்பு',
    shortSi: 'විදේශ රැකියා',
    shortEn: 'Foreign Emp',
    shortTa: 'வெளிநாட்டு வேலை',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-orange-100/90 dark:bg-orange-950/70',
    pastelBorder: 'border-orange-300 dark:border-orange-700',
  },
  {
    id: '08',
    labelSi: '08. නිපුණතා සංවර්ධන',
    labelEn: '08. Skills Development',
    labelTa: '08. திறன் அபிவிருத்தி',
    shortSi: 'නිපුණතා සංවර්ධන',
    shortEn: 'Skills Dev',
    shortTa: 'திறன் அபிவிருத்தி',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-violet-100/90 dark:bg-violet-950/70',
    pastelBorder: 'border-violet-300 dark:border-violet-700',
  },
  {
    id: '09',
    labelSi: '09. මනෝ උපදේශන',
    labelEn: '09. Psychological Counselling',
    labelTa: '09. உளவியல் ஆலோசனை',
    shortSi: 'මනෝ උපදේශන',
    shortEn: 'Counselling',
    shortTa: 'உளவியல் ஆலோசனை',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-rose-100/90 dark:bg-rose-950/70',
    pastelBorder: 'border-rose-300 dark:border-rose-700',
  },
  {
    id: '10',
    labelSi: '10. තරුණ සේවා',
    labelEn: '10. Youth Services',
    labelTa: '10. இளைஞர் சேவை',
    shortSi: 'තරුණ සේවා',
    shortEn: 'Youth Services',
    shortTa: 'இளைஞர் சேவை',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-fuchsia-100/90 dark:bg-fuchsia-950/70',
    pastelBorder: 'border-fuchsia-300 dark:border-fuchsia-700',
  },
  {
    id: '11',
    labelSi: '11. බෞද්ධ කටයුතු',
    labelEn: '11. Buddhist Affairs',
    labelTa: '11. பௌத்த மத விவகாரங்கள்',
    shortSi: 'බෞද්ධ කටයුතු',
    shortEn: 'Buddhist Affairs',
    shortTa: 'பௌத்த விவகாரம்',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-yellow-100/90 dark:bg-yellow-950/70',
    pastelBorder: 'border-yellow-300 dark:border-yellow-700',
    subSections: [
      { id: '11a', code: 'a', labelSi: 'a. විහාරස්ථාන ලියාපදිංචිය', labelEn: 'a. Viharasthana Registration', labelTa: 'a. விகாரை பதிவு' },
      { id: '11b', code: 'b', labelSi: 'b. දහම් පාසල් ලියාපදිංචිය', labelEn: 'b. Daham Pasal Registration', labelTa: 'b. அறநெறிப் பாடசாலை பதிவு' },
      { id: '11c', code: 'c', labelSi: 'c. විහාරස්ථාන දායක සභා ලියාපදිංචිය', labelEn: 'c. Viharasthana Dayaka Sabha Registration', labelTa: 'c. தாயக சபை பதிவு' },
      { id: '11d', code: 'd', labelSi: 'd. දහම් පාසල් ගුරු දීමනා ලබා දීම', labelEn: 'd. Daham Pasal Teacher Allowance Issuance', labelTa: 'd. ஆசிரியர் கொடுப்பனவு' },
      { id: '11e', code: 'e', labelSi: 'e. වාර්ෂිකව දහම් පාසල් ගුරු සිසු තොරතුරු යාවත්කාලීන කිරීම', labelEn: 'e. Annual Daham Pasal Teacher & Student Info Update', labelTa: 'e. வருடாந்த ஆசிரியர் மாணவர் தகவல்' },
      { id: '11f', code: 'f', labelSi: 'f. දහම් පාසල් ප්‍රාදේශීය/දිස්ත්‍රික්/සමස්ත ලංකා සිසු නිපුණතා පැවැත්වීම හා සම්බන්ධීකරණය', labelEn: 'f. Daham Pasal Divisional/District/National Skills Competitions', labelTa: 'f. மாணவர் திறன் போட்டிகள்' },
      { id: '11g', code: 'g', labelSi: 'g. දහම් පාසල් 1-5 ශ්‍රේණි හා 6-10 ශ්‍රේණි විභාග පැවැත්වීම', labelEn: 'g. Daham Pasal Grades 1-5 & 6-10 Examinations', labelTa: 'g. தரம் 1-5 மற்றும் 6-10 பரீட்சைகள்' },
      { id: '11h', code: 'h', labelSi: 'h. දහම් පාසල් ගුරු හැඳුනුම්පත් නිකුත් කිරීම', labelEn: 'h. Daham Pasal Teacher ID Card Issuance', labelTa: 'h. ஆசிரியர் அடையாள அட்டை' },
      { id: '11i', code: 'i', labelSi: 'i. දහම් පාසල් ගුරුවරුන්ගේ රක්ෂණ කටයුතු සඳහා නිර්දේශ ලබා දීම', labelEn: 'i. Teacher Insurance Recommendations', labelTa: 'i. ஆசிரியர் காப்புறுதி பரிந்துரை' },
      { id: '11j', code: 'j', labelSi: 'j. විහාරස්ථාන හා දහම් පාසල් සංවර්ධන කටයුතු සම්බන්ධීකරණය', labelEn: 'j. Temple & Daham Pasal Development Coordination', labelTa: 'j. விகாரை அபிவிருத்தி ஒருங்கிணைப்பு' },
      { id: '11k', code: 'k', labelSi: 'k. විහාරස්ථාන සතු ඉඩම් බදු දීමට අදාළ නිර්දේශ නිකුත් කිරීම', labelEn: 'k. Temple Land Lease Recommendations', labelTa: 'k. விகாரை காணி குத்தகை பரிந்துரை' },
      { id: '11l', code: 'l', labelSi: 'l. ශ්‍රී රෝහණ පාර්ශවයේ උපසම්පදා සම්බන්ධීකරණ කටයුතු', labelEn: 'l. Sri Rohana Chapter Upasampada Coordination', labelTa: 'l. ஸ்ரீ ரோஹண உபசம்பதா ஒருங்கிணைப்பு' },
      { id: '11m', code: 'm', labelSi: 'm. ශාසනාරක්ෂක බල මණ්ඩල තොරතුරු', labelEn: 'm. Shasanarakshaka Bala Mandala Details', labelTa: 'm. சாசனாரக்சக சபை தகவல்கள்' },
    ],
  },
  {
    id: '12',
    labelSi: '12. ආපදා අංශය',
    labelEn: '12. Disaster Management Division',
    labelTa: '12. அனர்த்த முகாமைத்துவப் பிரிவு',
    shortSi: 'ආපදා අංශය',
    shortEn: 'Disaster Mgmt',
    shortTa: 'அனர்த்த பிரிவு',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-red-100/90 dark:bg-red-950/70',
    pastelBorder: 'border-red-300 dark:border-red-700',
    subSections: [
      { id: '12a', code: 'a', labelSi: 'a. ආපදාවට ලක්වන ජනතාවට සහන සැලසීමට පූර්ව සැලසුම් සකස් කිරීම', labelEn: 'a. Pre-Disaster Relief Planning', labelTa: 'a. அனர்த்த முன் திட்டமிடல்' },
      {
        id: '12b',
        code: 'b',
        labelSi: 'b. ආපදාවට ලක් වූ ජනතාවට කඩිනම් සහන සැලසීම (පිසූ ආහාර / වියළි සලාක / සුරක්ෂිත මධ්‍යස්ථාන)',
        labelEn: 'b. Rapid Relief (Cooked Meals / Dry Rations / Safety Centres)',
        labelTa: 'b. துரித நிவாரணம் (சமைத்த உணவு / உலர் உணவு / பாதுகாப்பு மையம்)',
        subItemsSi: ['i. පිසූ ආහාර', 'ii. වියළි සලාක', 'iii. සුරක්ෂිත මධ්‍යස්ථාන ගත කිරීම'],
      },
      { id: '12c', code: 'c', labelSi: 'c. හානි වූ දේපළ සඳහා වන්දි ලබා දීම', labelEn: 'c. Property Damage Compensation', labelTa: 'c. சொத்து சேத இழப்பீடு' },
      { id: '12d', code: 'd', labelSi: 'd. අවදානම් සහගත ස්ථානවල පදිංචිකරුවන් සුරක්ෂිත ස්ථානවල නැවත පදිංචි කිරීම', labelEn: 'd. Resettlement from High-Risk Locations', labelTa: 'd. ஆபத்தான இடங்களில் இருந்து மீள்குடியேற்றம்' },
    ],
  },
  {
    id: '13',
    labelSi: '13. සංස්කෘතික අංශය',
    labelEn: '13. Cultural Affairs Division',
    labelTa: '13. கலாசாரப் பிரிவு',
    shortSi: 'සංස්කෘතික අංශය',
    shortEn: 'Cultural Affairs',
    shortTa: 'கலாசார பிரிவு',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-pink-100/90 dark:bg-pink-950/70',
    pastelBorder: 'border-pink-300 dark:border-pink-700',
    subSections: [
      { id: '13a', code: 'a', labelSi: 'a. කලායතන ලියාපදිංචිය', labelEn: 'a. Kalayathana Registration', labelTa: 'a. கலாயதன பதிவு' },
      { id: '13b', code: 'b', labelSi: 'b. කලායතන ලියාපදිංචි හා ක්‍රියාකාරී ලෙස වර්ග කිරීම', labelEn: 'b. Classification (Registered & Active)', labelTa: 'b. பதிவு மற்றும் செயற்படும் வகைப்படுத்தல்' },
      { id: '13c', code: 'c', labelSi: 'c. කලායතන සඳහා ආධාර ලබා දීම', labelEn: 'c. Financial Grants for Kalayathanas', labelTa: 'c. கலாயதன உதவி வழங்குதல்' },
      { id: '13d', code: 'd', labelSi: 'd. කලාකරු සුවදම් හා අංගහීන කලාකරුවන්ට ආධාර ලබා දීම', labelEn: 'd. Kalakaru Suwadam & Disabled Artist Assistance', labelTa: 'd. கலைஞர் சுவதம் மற்றும் மாற்றுத்திறன் கலைஞர் உதவி' },
      { id: '13e', code: 'e', labelSi: 'e. ලියාපදිංචි කලාකරු නාම ලේඛනය (කලා ක්ෂේත්‍රය අනුව)', labelEn: 'e. Registered Artist Directory (by Art Field)', labelTa: 'e. பதிவு செய்யப்பட்ட கலைஞர் பட்டியல்' },
    ],
  },
  {
    id: '14',
    labelSi: '14. සමාජ සේවා නිලධාරී',
    labelEn: '14. Social Services Officer',
    labelTa: '14. சமூக சேவை உத்தியோகத்தர்',
    shortSi: 'සමාජ සේවා නිලධාරී',
    shortEn: 'Social Services',
    shortTa: 'சமூக சேவை',
    legacyLink: 'registry',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-teal-100/90 dark:bg-teal-950/70',
    pastelBorder: 'border-teal-300 dark:border-teal-700',
    subSections: [
      { id: '14a', code: 'a', labelSi: 'a. ආබාධිත දීමනා', labelEn: 'a. Disability Allowances', labelTa: 'a. மாற்றுத்திறன் கொடுப்பனவு' },
      { id: '14b', code: 'b', labelSi: 'b. වකුගඩු දීමනා', labelEn: 'b. Kidney Patient Allowances', labelTa: 'b. சிறுநீரக நோயாளர் கொடுப்பனவு' },
      { id: '14c', code: 'c', labelSi: 'c. ස්වේච්ඡා සංවිධාන', labelEn: 'c. Voluntary Organizations (NGOs)', labelTa: 'c. தன்னார்வ தொண்டு அமைப்புகள்' },
      {
        id: '14d',
        code: 'd',
        labelSi: 'd. ආබාධිත නිවාසාධාර, අධ්‍යාපනාධාර, වෛද්‍යාධාර, ස්වයං රැකියාධාර, කොමඩ් වැසිකිලි, පුනරුත්ථාපන, රැකියාගත කිරීම් හා වෘත්තීය පුහුණු, මලල ක්‍රීඩා, ඍජු ආධාර, ආබාධිත උපකරණ හා රැකවරණ මධ්‍යස්ථාන',
        labelEn: 'd. Comprehensive Disability Aid, Rehab, Sports & Assistive Devices',
        labelTa: 'd. முழுமையான மாற்றுத்திறன் உதவிகள் மற்றும் உபகரணங்கள்',
        subItemsSi: [
          'අක්ෂි කාච',
          'ශ්‍රවණ උපකරණ',
          'රෝද පුටු',
          'ඇවිදින රාමු',
          'වැලමිටිකරු',
          'කෘත්‍රිම පාද',
          'කෘත්‍රිම අත්',
          'ඇස් කණ්ණාඩි',
          'ට්‍රයිසිකල්',
          'කිහිලිකරු',
          'වෙනත් උපකරණ',
        ],
      },
      { id: '14e', code: 'e', labelSi: 'e. මහජනාධාර හා රෝගාබාධ', labelEn: 'e. Public Assistance & Chronic Illnesses', labelTa: 'e. பொது உதவி மற்றும் நோய்கள்' },
      { id: '14f', code: 'f', labelSi: 'f. නිවාස ආධාර, වැසිකිළි ආධාර', labelEn: 'f. Housing Aid & Sanitary Toilet Aid', labelTa: 'f. வீட்டு உதவி, கழிப்பறை உதவி' },
      { id: '14g', code: 'g', labelSi: 'g. ස්වයං රැකියා ආධාර', labelEn: 'g. Self-Employment Assistance', labelTa: 'g. சுயதொழில் உதவி' },
      { id: '14h', code: 'h', labelSi: 'h. වැඩිහිටි නිවාසවලට ඇතුළත් කිරීම', labelEn: 'h. Elderly Home Admissions', labelTa: 'h. முதியோர் இல்ல அனுமதி' },
      { id: '14i', code: 'i', labelSi: 'i. විශේෂ නිවාසවලට ඇතුළත් කිරීම', labelEn: 'i. Special Care Home Admissions', labelTa: 'i. விசேட இல்ல அனுமதி' },
      { id: '14j', code: 'j', labelSi: 'j. විශේෂ හැඳුනුම්පත නිකුත් කිරීම', labelEn: 'j. Special Identity Card Issuance', labelTa: 'j. விசேட அடையாள அட்டை' },
    ],
  },
  {
    id: '15',
    labelSi: '15. වැඩිහිටි නිලධාරී',
    labelEn: '15. Elderly Services Officer',
    labelTa: '15. முதியோர் நலன் உத்தியோகத்தர்',
    shortSi: 'වැඩිහිටි නිලධාරී',
    shortEn: 'Elderly Officer',
    shortTa: 'முதியோர் நலன்',
    legacyLink: 'registry',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-blue-100/90 dark:bg-blue-950/70',
    pastelBorder: 'border-blue-300 dark:border-blue-700',
    subSections: [
      { id: '15a', code: 'a', labelSi: 'a. වැඩිහිටි දීමනා ගෙවීම්', labelEn: 'a. Elderly Allowance Payments', labelTa: 'a. முதியோர் கொடுப்பனவு' },
      { id: '15b', code: 'b', labelSi: 'b. සියවස් පූර්ණ දීමනා ගෙවීම්', labelEn: 'b. Centenarian (100+ Years) Allowance Payments', labelTa: 'b. நூற்றாண்டு நிறைவு கொடுப்பனவு' },
    ],
  },
  {
    id: '16',
    labelSi: '16. ප්‍රජා විශෝධන නිලධාරීන්',
    labelEn: '16. Community Corrections Officers',
    labelTa: '16. சமுதாய சீர்திருத்த உத்தியோகத்தர்',
    shortSi: 'ප්‍රජා විශෝධන',
    shortEn: 'Community Corr.',
    shortTa: 'சமுதாய சீர்திருத்தம்',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-purple-100/90 dark:bg-purple-950/70',
    pastelBorder: 'border-purple-300 dark:border-purple-700',
    subSections: [
      { id: '16a', code: 'a', labelSi: 'a. ප්‍රජා විශෝධක ආඥාලාභීන්ගේ තොරතුරු', labelEn: 'a. Community Corrections Order Recipients Info', labelTa: 'a. சமுதாய சீர்திருத்த ஆணை பெறுநர் தகவல்' },
      { id: '16b', code: 'b', labelSi: 'b. ප්‍රජා විශෝධක ආඥාලාභීන්ගේ පසු විපරම් නාම ලේඛනය', labelEn: 'b. Follow-up Directory of Order Recipients', labelTa: 'b. பின்தொடர்தல் பெயர்ப்பட்டியல்' },
    ],
  },
  {
    id: '17',
    labelSi: '17. නිවාස සංවර්ධන නිලධාරී',
    labelEn: '17. Housing Development Officer',
    labelTa: '17. வீட்டுவசதி அபிவிருத்தி உத்தியோகத்தர்',
    shortSi: 'නිවාස සංවර්ධන',
    shortEn: 'Housing Dev.',
    shortTa: 'வீட்டுவசதி',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-emerald-100/90 dark:bg-emerald-950/70',
    pastelBorder: 'border-emerald-300 dark:border-emerald-700',
    subSections: [
      { id: '17a', code: 'a', labelSi: 'a. නිවාස ආධාර හා ඉදිකිරීම් ව්‍යාපෘති', labelEn: 'a. Housing Aid & Construction Projects', labelTa: 'a. வீட்டு உதவி மற்றும் கட்டுமான திட்டங்கள்' },
      { id: '17b', code: 'b', labelSi: 'b. නිවාස ණය හා ප්‍රදාන ලේඛනය', labelEn: 'b. Housing Loans & Grants Register', labelTa: 'b. வீட்டுக் கடன் மற்றும் மானிய பதிவேடு' },
      { id: '17c', code: 'c', labelSi: 'c. ක්ෂේත්‍ර පරීක්ෂණ හා ප්‍රතිලාභී ප්‍රගතිය', labelEn: 'c. Field Inspections & Beneficiary Progress', labelTa: 'c. கள ஆய்வு மற்றும் பயனாளிகள் முன்னேற்றம்' },
    ],
  },
  {
    id: '18',
    labelSi: '18. කුඩා ව්‍යාපාර අංශය',
    labelEn: '18. Small Business Division',
    labelTa: '18. சிறு தொழில் பிரிவு',
    shortSi: 'කුඩා ව්‍යාපාර',
    shortEn: 'Small Business',
    shortTa: 'சிறு தொழில்',
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-amber-100/90 dark:bg-amber-950/70',
    pastelBorder: 'border-amber-300 dark:border-amber-700',
    subSections: [
      { id: '18a', code: 'a', labelSi: 'a. කුඩා ව්‍යාපාර ලියාපදිංචිය', labelEn: 'a. Small Business Registration', labelTa: 'a. சிறு தொழில் பதிவு' },
      { id: '18b', code: 'b', labelSi: 'b. ස්වයං රැකියා හා ක්ෂුද්‍ර ණය ආධාර', labelEn: 'b. Self-Employment & Micro Credit Support', labelTa: 'b. சுயதொழில் மற்றும் நுண்கடன் உதவி' },
      { id: '18c', code: 'c', labelSi: 'c. ව්‍යවසායක පුහුණු හා ප්‍රගතිය', labelEn: 'c. Entrepreneur Training & Progress', labelTa: 'c. தொழில்முனைவோர் பயிற்சி மற்றும் முன்னேற்றம்' },
    ],
  },
  {
    id: '19',
    labelSi: '19. ළමා හිමිකම් හා පරිවාස සේවා',
    labelEn: '19. Child Rights & Probation Services',
    labelTa: '19. சிறுவர் உரிமை & நன்னடத்தை சேவை',
    shortSi: 'ළමා හිමිකම් හා පරිවාස',
    shortEn: 'Child Rights & Probation',
    shortTa: 'சிறுவர் உரிமை',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-pink-100/90 dark:bg-pink-950/70',
    pastelBorder: 'border-pink-300 dark:border-pink-700',
  },
  {
    id: '20',
    labelSi: '20. වනිතා සංවර්ධන හා කාන්තා සුබසාධන',
    labelEn: '20. Women Development & Welfare',
    labelTa: '20. மகளிர் அபிவிருத்தி மற்றும் நலன்புரி',
    shortSi: 'වනිතා සංවර්ධන',
    shortEn: 'Women Development',
    shortTa: 'மகளிர் அபிவிருத்தி',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-fuchsia-100/90 dark:bg-fuchsia-950/70',
    pastelBorder: 'border-fuchsia-300 dark:border-fuchsia-700',
  },
  {
    id: '21',
    labelSi: '21. වෙරළ සංරක්ෂණ හා පාරිසරික සේවා',
    labelEn: '21. Coastal Conservation & Environmental Services',
    labelTa: '21. கடற்கரைப் பாதுகாப்பு & சுற்றுச்சூழல்',
    shortSi: 'වෙරළ සංරක්ෂණ',
    shortEn: 'Coastal Conservation',
    shortTa: 'கடற்கரைப் பாதுகாப்பு',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-cyan-100/90 dark:bg-cyan-950/70',
    pastelBorder: 'border-cyan-300 dark:border-cyan-700',
  },
  {
    id: '22',
    labelSi: '22. ග්‍රාමීය ආර්ථික සංවර්ධන හා ක්ෂුද්‍ර ව්‍යවසාය',
    labelEn: '22. Rural Economic Development',
    labelTa: '22. கிராமிய பொருளாதார அபிவிருத்தி',
    shortSi: 'ග්‍රාමීය ආර්ථික සංවර්ධන',
    shortEn: 'Rural Economic Dev.',
    shortTa: 'கிராமிய பொருளாதாரம்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-lime-100/90 dark:bg-lime-950/70',
    pastelBorder: 'border-lime-300 dark:border-lime-700',
  },
  {
    id: '23',
    labelSi: '23. ප්‍රාදේශීය ඒකාබද්ධතා හා සංඛ්‍යාලේඛන',
    labelEn: '23. Regional Integration & Statistics',
    labelTa: '23. பிரதேச ஒருங்கிணைப்பு & புள்ளிவிவரம்',
    shortSi: 'ඒකාබද්ධතා හා සංඛ්‍යාලේඛන',
    shortEn: 'Integration & Stats',
    shortTa: 'ஒருங்கிணைப்பு & புள்ளிவிவரம்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-indigo-100/90 dark:bg-indigo-950/70',
    pastelBorder: 'border-indigo-300 dark:border-indigo-700',
  },
  {
    id: '24',
    labelSi: '24. මහජනාධාර / වැඩිහිටි / ආබාධිත හා වකුගඩු ගෙවීම්',
    labelEn: '24. Public Assistance, Elderly, Disability & Kidney Allowances',
    labelTa: '24. பொது உதவி, முதியோர், மாற்றுத்திறனாளி கொடுப்பனவு',
    shortSi: 'මහජනාධාර හා දීමනා',
    shortEn: 'Public Assistance',
    shortTa: 'பொது உதவி',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-orange-100/90 dark:bg-orange-950/70',
    pastelBorder: 'border-orange-300 dark:border-orange-700',
  },
  {
    id: '25',
    labelSi: '25. සමාජ ආරක්ෂණ හා ප්‍රතිලාභී පුනරුත්ථාපන සේවා',
    labelEn: '25. Social Security & Beneficiary Rehabilitation',
    labelTa: '25. சமூகப் பாதுகாப்பு & புனர்வாழ்வு சேவைகள்',
    shortSi: 'සමාජ ආරක්ෂණ',
    shortEn: 'Social Security',
    shortTa: 'சமூகப் பாதுகாப்பு',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-teal-100/90 dark:bg-teal-950/70',
    pastelBorder: 'border-teal-300 dark:border-teal-700',
  },
  {
    id: '26',
    labelSi: '26. ජාතික භාෂා හා ප්‍රජා සංහිඳියා සේවා',
    labelEn: '26. National Integration & Official Languages',
    labelTa: '26. தேசிய ஒருமைப்பாடு மற்றும் அரச கரும மொழிகள்',
    shortSi: 'ජාතික භාෂා හා සංහිඳියා',
    shortEn: 'Official Languages',
    shortTa: 'அரச கரும மொழிகள்',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-violet-100/90 dark:bg-violet-950/70',
    pastelBorder: 'border-violet-300 dark:border-violet-700',
  },
  {
    id: '27',
    labelSi: '27. අනෙකුත් සමාජ සුබසාධන හා සහන සේවා',
    labelEn: '27. Other Social Welfare & Relief Services',
    labelTa: '27. பிற சமூக நலன்புரி சேவைகள்',
    shortSi: 'වෙනත් සමාජ සුබසාධන',
    shortEn: 'Other Social Welfare',
    shortTa: 'பிற நலன்புரி',
    subSections: [],
    defaultColumns: STANDARD_SUBJECT_COLUMNS,
    pastelBg: 'bg-rose-100/90 dark:bg-rose-950/70',
    pastelBorder: 'border-rose-300 dark:border-rose-700',
  },
];

export const ALL_SECTION_IDS: SectionId[] = SERVICE_SECTIONS_16.map((s) => s.id as SectionId);
export const ALL_WORKSPACE_SECTION_IDS: WorkspaceSectionId[] = [
  ...ALL_BRANCH_IDS,
  ...ALL_SECTION_IDS,
];
export const ALL_WORKSPACES_COMBINED: ServiceSectionDefinition[] = [
  ...DS_BRANCHES_8,
  ...SERVICE_SECTIONS_16,
];
export const SERVICE_SECTIONS_12 = SERVICE_SECTIONS_16;

export const ALL_SUBSECTION_IDS: SubSectionId[] = SERVICE_SECTIONS_16.flatMap((s) =>
  s.subSections.map((sub) => sub.id)
);

export const SOCIAL_SERVICES_META_SECTION_ID = 'SS_META';

export interface DynamicServiceSectionDefinition extends ServiceSectionDefinition {
  isCustomSection?: boolean;
  schemaDocId?: string;
  createdByUid?: string;
}

const CUSTOM_SECTION_PASTELS: { bg: string; border: string }[] = [
  { bg: 'bg-cyan-100/90 dark:bg-cyan-950/70', border: 'border-cyan-300 dark:border-cyan-700' },
  { bg: 'bg-indigo-100/90 dark:bg-indigo-950/70', border: 'border-indigo-300 dark:border-indigo-700' },
  { bg: 'bg-rose-100/90 dark:bg-rose-950/70', border: 'border-rose-300 dark:border-rose-700' },
  { bg: 'bg-lime-100/90 dark:bg-lime-950/70', border: 'border-lime-300 dark:border-lime-700' },
  { bg: 'bg-orange-100/90 dark:bg-orange-950/70', border: 'border-orange-300 dark:border-orange-700' },
  { bg: 'bg-fuchsia-100/90 dark:bg-fuchsia-950/70', border: 'border-fuchsia-300 dark:border-fuchsia-700' },
];

type MinimalSectionSchemaMap = Record<
  string,
  {
    id: string;
    sectionId: WorkspaceSectionId;
    subSectionId: SubSectionId;
    subSectionTitle?: string;
    sourceFileName?: string;
    isCustomSubSection?: boolean;
    createdByUid?: string;
    columns?: ServiceSectionDefinition['defaultColumns'];
  }
>;

function parseCustomSectionLabels(
  id: string,
  titleSiRaw?: string,
  encodedMeta?: string
): { labelSi: string; labelEn: string; labelTa: string; shortSi: string; shortEn: string; shortTa: string } {
  const cleanSi = (titleSiRaw || id).trim();
  let en = cleanSi;
  let ta = cleanSi;
  if (encodedMeta) {
    try {
      const parsed = JSON.parse(encodedMeta) as { en?: string; ta?: string };
      if (parsed && typeof parsed === 'object') {
        if (parsed.en && parsed.en.trim()) en = parsed.en.trim();
        if (parsed.ta && parsed.ta.trim()) ta = parsed.ta.trim();
      }
    } catch {
      if (encodedMeta.trim()) en = encodedMeta.trim();
    }
  }
  const hasPrefix = /^\d+\.\s*/.test(cleanSi);
  const fullSi = hasPrefix ? cleanSi : `${id}. ${cleanSi}`;
  const fullEn = /^\d+\.\s*/.test(en) ? en : `${id}. ${en}`;
  const fullTa = /^\d+\.\s*/.test(ta) ? ta : `${id}. ${ta}`;
  return {
    labelSi: fullSi,
    labelEn: fullEn,
    labelTa: fullTa,
    shortSi: cleanSi.replace(/^\d+\.\s*/, ''),
    shortEn: en.replace(/^\d+\.\s*/, ''),
    shortTa: ta.replace(/^\d+\.\s*/, ''),
  };
}

export function getCustomSubjectSections(
  schemas?: MinimalSectionSchemaMap
): DynamicServiceSectionDefinition[] {
  if (!schemas) return [];
  const metaDocs = Object.values(schemas)
    .filter(
      (sc) =>
        sc.sectionId === SOCIAL_SERVICES_META_SECTION_ID &&
        sc.subSectionId &&
        sc.subSectionId !== 'main'
    )
    .sort((a, b) => a.subSectionId.localeCompare(b.subSectionId, undefined, { numeric: true }));

  return metaDocs.map((sc, idx) => {
    const palette = CUSTOM_SECTION_PASTELS[idx % CUSTOM_SECTION_PASTELS.length];
    const labels = parseCustomSectionLabels(sc.subSectionId, sc.subSectionTitle, sc.sourceFileName);
    return {
      id: sc.subSectionId as SectionId,
      labelSi: labels.labelSi,
      labelEn: labels.labelEn,
      labelTa: labels.labelTa,
      shortSi: labels.shortSi,
      shortEn: labels.shortEn,
      shortTa: labels.shortTa,
      defaultColumns:
        Array.isArray(sc.columns) && sc.columns.length > 0
          ? sc.columns
          : STANDARD_SUBJECT_COLUMNS,
      pastelBg: palette.bg,
      pastelBorder: palette.border,
      subSections: [],
      isCustomSection: true,
      schemaDocId: sc.id,
      createdByUid: sc.createdByUid,
    };
  });
}

export function getCombinedSubjectSections(
  schemas?: MinimalSectionSchemaMap
): DynamicServiceSectionDefinition[] {
  const customList = getCustomSubjectSections(schemas);
  const customById = new Map<string, DynamicServiceSectionDefinition>();
  customList.forEach((c) => {
    customById.set(c.id, c);
  });

  const mergedBuiltIn = SERVICE_SECTIONS_16.map((builtIn) => {
    const customOverride = customById.get(builtIn.id);
    if (!customOverride) return builtIn;
    customById.delete(builtIn.id);
    return {
      ...builtIn,
      ...customOverride,
      subSections: builtIn.subSections,
    };
  });

  return [...mergedBuiltIn, ...Array.from(customById.values())];
}

export function getNextCustomSectionId(schemas?: MinimalSectionSchemaMap): string {
  const existingNums = getCombinedSubjectSections(schemas)
    .map((s) => Number(s.id))
    .filter((n) => Number.isFinite(n) && n >= 1);
  const maxNum = existingNums.length > 0 ? Math.max(...existingNums, 27) : 27;
  return String(maxNum + 1).padStart(2, '0');
}

export function getSectionById(
  sectionId: WorkspaceSectionId,
  schemas?: MinimalSectionSchemaMap
): DynamicServiceSectionDefinition {
  const branchMatch = DS_BRANCHES_8.find((b) => b.id === sectionId);
  if (branchMatch) return branchMatch;
  const combinedMatch = getCombinedSubjectSections(schemas).find((s) => s.id === sectionId);
  if (combinedMatch) return combinedMatch;
  const direct = ALL_WORKSPACES_COMBINED.find((s) => s.id === sectionId);
  if (direct) return direct;
  return DS_BRANCHES_8[0];
}

export function getSubSectionById(
  sectionId: WorkspaceSectionId,
  subSectionId: SubSectionId,
  schemas?: MinimalSectionSchemaMap
): SubSectionDefinition | null {
  const sec = getSectionById(sectionId, schemas);
  return sec.subSections.find((sub) => sub.id === subSectionId) || null;
}

export const SUBSECTION_CARD_PALETTE: { bg: string; border: string; activeBg: string }[] = [
  {
    bg: 'bg-cyan-100/90 dark:bg-cyan-950/70',
    border: 'border-cyan-300 dark:border-cyan-700',
    activeBg: 'bg-cyan-600 text-white border-cyan-700',
  },
  {
    bg: 'bg-emerald-100/90 dark:bg-emerald-950/70',
    border: 'border-emerald-300 dark:border-emerald-700',
    activeBg: 'bg-emerald-600 text-white border-emerald-700',
  },
  {
    bg: 'bg-amber-100/90 dark:bg-amber-950/70',
    border: 'border-amber-300 dark:border-amber-700',
    activeBg: 'bg-amber-600 text-white border-amber-700',
  },
  {
    bg: 'bg-purple-100/90 dark:bg-purple-950/70',
    border: 'border-purple-300 dark:border-purple-700',
    activeBg: 'bg-purple-700 text-white border-purple-800',
  },
  {
    bg: 'bg-rose-100/90 dark:bg-rose-950/70',
    border: 'border-rose-300 dark:border-rose-700',
    activeBg: 'bg-rose-600 text-white border-rose-700',
  },
  {
    bg: 'bg-teal-100/90 dark:bg-teal-950/70',
    border: 'border-teal-300 dark:border-teal-700',
    activeBg: 'bg-teal-600 text-white border-teal-700',
  },
  {
    bg: 'bg-orange-100/90 dark:bg-orange-950/70',
    border: 'border-orange-300 dark:border-orange-700',
    activeBg: 'bg-orange-600 text-white border-orange-700',
  },
  {
    bg: 'bg-fuchsia-100/90 dark:bg-fuchsia-950/70',
    border: 'border-fuchsia-300 dark:border-fuchsia-700',
    activeBg: 'bg-fuchsia-700 text-white border-fuchsia-800',
  },
];

export const KPI_CARD_PALETTES = [
  'bg-cyan-100 dark:bg-cyan-950/80 border border-cyan-300 dark:border-cyan-700',
  'bg-purple-100 dark:bg-purple-950/80 border border-purple-300 dark:border-purple-700',
  'bg-rose-100 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-700',
  'bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700',
];

export function getSectionLabel(
  sec: ServiceSectionDefinition,
  lang: AppLanguage
): string {
  return lang === 'si' ? sec.labelSi : lang === 'ta' ? sec.labelTa : sec.labelEn;
}

export function getSubSectionLabel(
  sub: SubSectionDefinition,
  lang: AppLanguage
): string {
  return lang === 'si' ? sub.labelSi : lang === 'ta' ? sub.labelTa : sub.labelEn;
}

export interface CombinedSubSectionItem {
  id: SubSectionId;
  label: string;
  isCustomSubSection: boolean;
  sourceFileName?: string;
  subItemsSi?: string[];
  schemaDocId?: string;
  createdByUid?: string;
}

export function getCombinedSubSections(
  sectionId: WorkspaceSectionId,
  schemas: Record<string, { id: string; sectionId: WorkspaceSectionId; subSectionId: SubSectionId; subSectionTitle?: string; sourceFileName?: string; isCustomSubSection?: boolean; createdByUid?: string }>,
  lang: AppLanguage
): CombinedSubSectionItem[] {
  const sec = getSectionById(sectionId, schemas);
  const builtInIds = new Set(sec.subSections.map((s) => s.id));
  const result: CombinedSubSectionItem[] = sec.subSections.map((sub) => ({
    id: sub.id,
    label: getSubSectionLabel(sub, lang),
    isCustomSubSection: false,
    subItemsSi: sub.subItemsSi,
  }));

  const customList = Object.values(schemas)
    .filter(
      (sc) =>
        sc.sectionId === sectionId &&
        sc.subSectionId &&
        sc.subSectionId !== 'main' &&
        !builtInIds.has(sc.subSectionId)
    )
    .sort((a, b) => (a.subSectionTitle || a.subSectionId).localeCompare(b.subSectionTitle || b.subSectionId));

  for (const sc of customList) {
    result.push({
      id: sc.subSectionId,
      label: sc.subSectionTitle || sc.subSectionId,
      isCustomSubSection: true,
      sourceFileName: sc.sourceFileName,
      schemaDocId: sc.id,
      createdByUid: sc.createdByUid,
    });
  }

  return result;
}

export const STAFF_ROLE_LABELS: Record<
  StaffRole | 'super_admin',
  { si: string; en: string; ta: string }
> = {
  subject_officer: {
    si: 'විෂය නිලධාරී (Subject Officer)',
    en: 'Subject Officer',
    ta: 'விடய உத்தியோகத்தர் (Subject Officer)',
  },
  records_officer: {
    si: 'ලේඛන කටයුතු භාර නිලධාරී (Records Officer)',
    en: 'Clerical / Records Officer',
    ta: 'ஆவணப் பொறுப்பு உத்தியோகத்தர் (Records Officer)',
  },
  officer: {
    si: 'විෂය නිලධාරී (Officer)',
    en: 'Subject Officer',
    ta: 'விடய உத்தியோகத்தர்',
  },
  section_head: {
    si: 'අංශ ප්‍රධානි (Section Head)',
    en: 'Section Head',
    ta: 'பிரிவுத் தலைவர் (Section Head)',
  },
  branch_staff_officer: {
    si: 'මාණ්ඩලික නිලධාරී (Staff Grade Officer)',
    en: 'Branch Staff Officer',
    ta: 'பதவி நிலை உத்தியோகத்தர் (Staff Officer)',
  },
  administrative_officer: {
    si: 'පරිපාලන නිලධාරී (Administrative Officer)',
    en: 'Administrative Officer (AO)',
    ta: 'நிருவாக உத்தியோகத்தர் (Administrative Officer)',
  },
  divisional_secretary: {
    si: 'ප්‍රාදේශීය ලේකම් (Divisional Secretary)',
    en: 'Divisional Secretary',
    ta: 'பிரதேச செயலாளர் (Divisional Secretary)',
  },
  assistant_ds: {
    si: 'සහකාර ප්‍රාදේශීය ලේකම් (Asst. DS)',
    en: 'Assistant Divisional Secretary',
    ta: 'உதவிப் பிரதேச செயலாளர் (Asst. DS)',
  },
  district_secretary: {
    si: 'දිස්ත්‍රික් ලේකම් / දිසාපති (District Secretary / GA)',
    en: 'District Secretary / Government Agent',
    ta: 'மாவட்ட செயலாளர் / அரசாங்க அதிபர்',
  },
  district_admin: {
    si: 'දිස්ත්‍රික් පද්ධති පරිපාලක (District Admin)',
    en: 'District System Administrator',
    ta: 'மாவட்ட கணினி நிர்வாகி',
  },
  system_admin: {
    si: 'පද්ධති පරිපාලක (System Admin)',
    en: 'System Administrator',
    ta: 'கணினி நிர்வாகி (System Admin)',
  },
  super_admin: {
    si: 'ප්‍රධාන පරිපාලක (Super Admin)',
    en: 'Super Administrator',
    ta: 'பிரதான நிர்வாகி (Super Admin)',
  },
};

export const COMMON_DEFAULT_TEMP_PASSWORD = 'Matara@2026';

export const DS_BRANCH_AND_SOCIAL_OPTIONS: Array<{
  key: string;
  labelSi: string;
  labelEn: string;
  divisionName: string;
}> = [
  ...DS_BRANCHES_8.filter((b) => b.id !== 'B09').map((b) => ({
    key: b.id,
    labelSi: b.labelSi,
    labelEn: b.labelEn,
    divisionName: `${b.shortSi} (${b.shortEn})`,
  })),
  {
    key: 'SOCIAL',
    labelSi: '09. සමාජ සේවා අංශය',
    labelEn: '09. Social Services',
    divisionName: 'සමාජ සේවා අංශය (Social Services Division)',
  },
  ...DS_BRANCHES_8.filter((b) => b.id === 'B09').map((b) => ({
    key: b.id,
    labelSi: b.labelSi,
    labelEn: b.labelEn,
    divisionName: `${b.shortSi} (${b.shortEn})`,
  })),
];

export const DS_DIVISIONS: string[] = [
  'ආයතන අංශය (Establishments)',
  'පාලන අංශය (Administration)',
  'ගිණුම් අංශය (Accounts)',
  'රෙජිස්ට්‍රාර් අංශය (Registrar)',
  'සමෘද්ධි අංශය (Samurdhi)',
  'ඉඩම් අංශය (Lands)',
  'සංවර්ධන අංශය (Development)',
  'ග්‍රාම නිලධාරී අංශය (Grama Niladhari)',
  'සමාජ සේවා අංශය (Social Services Division)',
  'විශ්‍රාම වැටුප් අංශය (Pensions)',
  'විධායක / සියලුම අංශ (All Branches)',
];

export function isExecutiveRole(role: string | undefined | null): boolean {
  return (
    role === 'divisional_secretary' ||
    role === 'assistant_ds' ||
    role === 'administrative_officer' ||
    role === 'district_secretary' ||
    role === 'district_admin' ||
    role === 'system_admin' ||
    role === 'super_admin'
  );
}

export function isDistrictOversightRole(role: string | undefined | null): boolean {
  return role === 'district_secretary' || role === 'district_admin' || role === 'super_admin';
}

export const MONTH_OPTIONS = [
  { value: '01', si: 'ජනවාරි (01)', en: 'January (01)', ta: 'ஜனவரி (01)' },
  { value: '02', si: 'පෙබරවාරි (02)', en: 'February (02)', ta: 'பெப்ரவரி (02)' },
  { value: '03', si: 'මාර්තු (03)', en: 'March (03)', ta: 'மார்ச் (03)' },
  { value: '04', si: 'අප්‍රේල් (04)', en: 'April (04)', ta: 'ஏப்ரல் (04)' },
  { value: '05', si: 'මැයි (05)', en: 'May (05)', ta: 'மே (05)' },
  { value: '06', si: 'ජූනි (06)', en: 'June (06)', ta: 'ஜூன் (06)' },
  { value: '07', si: 'ජූලි (07)', en: 'July (07)', ta: 'ஜூலை (07)' },
  { value: '08', si: 'අගෝස්තු (08)', en: 'August (08)', ta: 'ஆகஸ்ட் (08)' },
  { value: '09', si: 'සැප්තැම්බර් (09)', en: 'September (09)', ta: 'செப்டம்பர் (09)' },
  { value: '10', si: 'ඔක්තෝබර් (10)', en: 'October (10)', ta: 'அக்டோபர் (10)' },
  { value: '11', si: 'නොවැම්බර් (11)', en: 'November (11)', ta: 'நவம்பர் (11)' },
  { value: '12', si: 'දෙසැම්බර් (12)', en: 'December (12)', ta: 'டிசம்பர் (12)' },
];

export const DISABILITY_CATEGORIES = [
  { si: 'ශාරීරික ආබාධිත (Physical)', en: 'Physical Disability' },
  { si: 'දෘශ්‍ය ආබාධිත (Visual)', en: 'Visual Impairment' },
  { si: 'ශ්‍රවණ ආබාධිත (Hearing)', en: 'Hearing Impairment' },
  { si: 'බුද්ධිමය / මානසික ආබාධිත (Intellectual)', en: 'Intellectual / Cognitive' },
  { si: 'කථන ආබාධිත (Speech)', en: 'Speech Impairment' },
  { si: 'බහු ආබාධිත (Multiple)', en: 'Multiple Disabilities' },
  { si: 'වැඩිහිටි 70+ (Elderly)', en: 'Elderly Citizen (70+)' },
  { si: 'වැඩිහිටි හා ආබාධිත (Elderly + Disabled)', en: 'Elderly & Disabled' },
];

export const MATARA_GN_DIVISIONS = [
  'Matara Fort (කොටුව)',
  'Uyanwatta (උයන්වත්ත)',
  'Kotuwegoda (කොටුවේගොඩ)',
  'Kadawidiya (කඩවීදිය)',
  'Nupe (නූපේ)',
  'Pamburana (පඹුරණ)',
  'Walgama (වල්ගම)',
  'Polhena (පොල්හේන)',
  'Madiha (මඩිහ)',
  'Thotamuna (තොටමුණ)',
  'Weligampitiya (වැලිගම්පිටිය)',
  'Meddawaththa (මැද්දවත්ත)',
  'Browns Hill (බ්‍රවුන්ස් හිල්)',
  'Weliweriya (වැලිවේරිය)',
  'Pallimulla (පල්ලිමුල්ල)',
  'Hiththatiya East (හිත්තැටිය නැගෙනහිර)',
  'Hiththatiya West (හිත්තැටිය බටහිර)',
  'Hiththatiya Central (හිත්තැටිය මධ්‍යම)',
  'Navimana North (නාවිමන උතුර)',
  'Navimana South (නාවිමන දකුණ)',
  'Wewahamanduwa (වැවහමන්දූව)',
  'Godagama (ගොඩගම)',
  'Thudawa (තුඩාව)',
  'Nadugala (නාදුගල)',
  'Batewela (බටේවෙල)',
  'Kanaththagoda (කනත්තගොඩ)',
  'Matara Central (මාතර මධ්‍යම)',
  'Weragampita (වේරගම්පිට)',
  'Kekanadura (කැකණදුර)',
  'Kapugama (කපුගම)',
  'Other Matara DS GN',
];

export const VOLUNTARY_ORG_SCOPES: Record<
  VoluntaryOrgScope,
  { si: string; en: string; ta: string; authoritySi: string; authorityEn: string; authorityTa: string }
> = {
  ds: {
    si: 'ප්‍රාදේශීය ලේකම් කොට්ඨාස මට්ටම',
    en: 'Divisional Secretariat Level',
    ta: 'பிரதேச செயலக மட்டம்',
    authoritySi: 'ප්‍රාදේශීය ලේකම් කොට්ඨාස මට්ටම',
    authorityEn: 'Divisional Secretariat Level',
    authorityTa: 'பிரதேச செயலக மட்டம்',
  },
  district: {
    si: 'දිස්ත්‍රික් ලේකම් කොට්ඨාස මට්ටම',
    en: 'District Secretariat Level',
    ta: 'மாவட்ட செயலக மட்டம்',
    authoritySi: 'දිස්ත්‍රික් ලේකම් කොට්ඨාස මට්ටම',
    authorityEn: 'District Secretariat Level',
    authorityTa: 'மாவட்ட செயலக மட்டம்',
  },
  national: {
    si: 'ජාතික මට්ටම (National)',
    en: 'National Level',
    ta: 'தேசிய மட்டம்',
    authoritySi: 'ජාතික මට්ටම (National)',
    authorityEn: 'National Level',
    authorityTa: 'தேசிய மட்டம்',
  },
  foreign: {
    si: 'විදේශීය සංවිධාන (Foreign)',
    en: 'Foreign Organization',
    ta: 'வெளிநாட்டு அமைப்பு',
    authoritySi: 'විදේශීය සංවිධාන (Foreign)',
    authorityEn: 'Foreign Organization',
    authorityTa: 'வெளிநாட்டு அமைப்பு',
  },
};

export interface ProgramCatalogItem {
  module: DivisionProgramModule;
  sectionId: SectionId;
  titleSi: string;
  titleEn: string;
  titleTa: string;
  labelSi: string;
  labelEn: string;
  labelTa: string;
  sectionSi: string;
  subtitleSi: string;
  subtitleEn: string;
  subtitleTa: string;
  defaultAmount: string;
  detailPlaceholderSi: string;
  detailPlaceholderEn: string;
  presets: string[];
  pastelBg: string;
  pastelBorder: string;
}

export const DIVISION_PROGRAM_CATALOG: Record<DivisionProgramModule, ProgramCatalogItem> = {
  nutrition: {
    module: 'nutrition',
    sectionId: '14',
    titleSi: 'පෝෂණ දීමනාව (රු. 45,000)',
    titleEn: 'Nutrition Allowance (Rs. 45,000)',
    titleTa: 'ஊட்டச்சத்து கொடுப்பனவு (ரூ. 45,000)',
    labelSi: 'පෝෂණ දීමනාව (රු. 45,000)',
    labelEn: 'Nutrition Allowance (Rs. 45,000)',
    labelTa: 'ஊட்டச்சத்து கொடுப்பனவு (ரூ. 45,000)',
    sectionSi: 'පෝෂණ දීමනා',
    subtitleSi: 'ගර්භණී / පෝෂණ අවශ්‍යතා සහිත මව්වරුන් සඳහා දීමනාව',
    subtitleEn: 'Maternal nutrition support package',
    subtitleTa: 'கர்ப்பிணித் தாய்மார் ஊட்டச்சத்து உதவி',
    defaultAmount: 'Rs. 45,000',
    detailPlaceholderSi: 'සායන ලේඛන අංකය / කාලසීමාව',
    detailPlaceholderEn: 'Clinic Reg No / Trimester',
    presets: ['ගර්භණී මව්වරුන්ගේ පෝෂණ දීමනාව (රු. 45,000)', 'පෝෂණ අවශ්‍යතා සහිත පවුල් ආධාර'],
    pastelBg: 'bg-emerald-50/90 dark:bg-emerald-950/50',
    pastelBorder: 'border-emerald-200 dark:border-emerald-800/70',
  },
  preschool: {
    module: 'preschool',
    sectionId: '14',
    titleSi: 'පෙර පාසල් සංවර්ධන කටයුතු',
    titleEn: 'Preschool Development',
    titleTa: 'முன்பள்ளி அபிவிருத்தி',
    labelSi: 'පෙර පාසල් සංවර්ධන කටයුතු',
    labelEn: 'Preschool Development',
    labelTa: 'முன்பள்ளி அபிவிருத்தி',
    sectionSi: 'පෙර පාසල් අංශය',
    subtitleSi: 'මුල් ළමාවිය සංවර්ධන මධ්‍යස්ථාන ලියාපදිංචිය හා අධීක්ෂණය',
    subtitleEn: 'ECCD center registration & quality supervision',
    subtitleTa: 'முன்பள்ளி பதிவு மற்றும் மேற்பார்வை',
    defaultAmount: 'Active',
    detailPlaceholderSi: 'පෙර පාසලේ නම හා ළමුන් ගණන',
    detailPlaceholderEn: 'Preschool Name & Children Count',
    presets: ['පෙර පාසල් ලියාපදිංචිය', 'පෙර පාසල් තත්ත්ව පරීක්ෂාව'],
    pastelBg: 'bg-teal-50/90 dark:bg-teal-950/50',
    pastelBorder: 'border-teal-200 dark:border-teal-800/70',
  },
  preschool_breakfast: {
    module: 'preschool_breakfast',
    sectionId: '14',
    titleSi: 'පෙර පාසල් උදෑසන ආහාර (රු. 2,200)',
    titleEn: 'Preschool Breakfast (Rs. 2,200)',
    titleTa: 'முன்பள்ளி காலை உணவு (ரூ. 2,200)',
    labelSi: 'පෙර පාසල් උදෑසන ආහාර (රු. 2,200)',
    labelEn: 'Preschool Breakfast (Rs. 2,200)',
    labelTa: 'முன்பள்ளி காலை உணவு (ரூ. 2,200)',
    sectionSi: 'පෙර පාසල් ආහාර',
    subtitleSi: 'මුල් ළමාවිය දරුවන් සඳහා පෝෂණීය උදෑසන ආහාර වැඩසටහන',
    subtitleEn: 'Daily nutritional breakfast subsidy per child',
    subtitleTa: 'தினசரி காலை உணவு மானியம்',
    defaultAmount: 'Rs. 2,200',
    detailPlaceholderSi: 'පෙර පාසල හා දරුවන් සංඛ්‍යාව',
    detailPlaceholderEn: 'Center & Child Count',
    presets: ['පෙර පාසල් උදෑසන ආහාර මාසික ගෙවීම'],
    pastelBg: 'bg-lime-50/90 dark:bg-lime-950/45',
    pastelBorder: 'border-lime-200 dark:border-lime-800/60',
  },
  guru_abhimani: {
    module: 'guru_abhimani',
    sectionId: '14',
    titleSi: 'ගුරු අභිමානි වැඩසටහන (රු. 6,000)',
    titleEn: 'Guru Abhimani (Rs. 6,000)',
    titleTa: 'குரு அபிமானி (ரூ. 6,000)',
    labelSi: 'ගුරු අභිමානි වැඩසටහන (රු. 6,000)',
    labelEn: 'Guru Abhimani (Rs. 6,000)',
    labelTa: 'குரு அபிமானி (ரூ. 6,000)',
    sectionSi: 'ගුරු අභිමානි',
    subtitleSi: 'පෙර පාසල් ගුරු භවතුන් සඳහා දිරි දීමනාව',
    subtitleEn: 'Monthly allowance for ECCD teachers',
    subtitleTa: 'முன்பள்ளி ஆசிரியர் கொடுப்பனவு',
    defaultAmount: 'Rs. 6,000',
    detailPlaceholderSi: 'පෙර පාසලේ නම හා සේවා කාලය',
    detailPlaceholderEn: 'Preschool Name & Service Years',
    presets: ['ගුරු අභිමානි මාසික දීමනාව (රු. 6,000)'],
    pastelBg: 'bg-amber-50/90 dark:bg-amber-950/45',
    pastelBorder: 'border-amber-200 dark:border-amber-800/60',
  },
  women_dev: {
    module: 'women_dev',
    sectionId: '14',
    titleSi: 'කාන්තා සංවර්ධන වැඩසටහන්',
    titleEn: "Women's Development",
    titleTa: 'மகளிர் அபிவிருத்தி',
    labelSi: 'කාන්තා සංවර්ධන වැඩසටහන්',
    labelEn: "Women's Development",
    labelTa: 'மகளிர் அபிவிருத்தி',
    sectionSi: 'කාන්තා සංවර්ධන',
    subtitleSi: 'කාන්තා සමිති, ස්වයං රැකියා හා සවිබලගැන්වීම',
    subtitleEn: 'Women societies & livelihood support',
    subtitleTa: 'மகளிர் சங்கம் மற்றும் சுயதொழில்',
    defaultAmount: 'Verified',
    detailPlaceholderSi: 'වැඩසටහන / සමිතියේ නම',
    detailPlaceholderEn: 'Program / Society Name',
    presets: ['කාන්තා සමිති සවිබලගැන්වීම', 'කාන්තා ස්වයං රැකියා ආධාර'],
    pastelBg: 'bg-pink-50/85 dark:bg-pink-950/40',
    pastelBorder: 'border-pink-200 dark:border-pink-800/60',
  },
  child_protection: {
    module: 'child_protection',
    sectionId: '14',
    titleSi: 'ළමා අයිතිවාසිකම් හා ආරක්ෂණය',
    titleEn: 'Child Rights & Protection',
    titleTa: 'சிறுவர் உரிமைகள் பாதுகாப்பு',
    labelSi: 'ළමා අයිතිවාසිකම් හා ආරක්ෂණය',
    labelEn: 'Child Rights & Protection',
    labelTa: 'சிறுவர் உரிமைகள் பாதுகாப்பு',
    sectionSi: 'ළමා ආරක්ෂණය',
    subtitleSi: 'අධ්‍යාපනික, සෞඛ්‍ය සහ ළමා ආරක්ෂණ මැදිහත්වීම්',
    subtitleEn: 'Child protection & school attendance support',
    subtitleTa: 'சிறுவர் பாதுகாப்பு மற்றும் கல்வி',
    defaultAmount: 'Protected',
    detailPlaceholderSi: 'පාසල / සුබසාධන අවශ්‍යතාවය',
    detailPlaceholderEn: 'School / Intervention Details',
    presets: ['ළමා ආරක්ෂණ මැදිහත්වීම', 'පාසල් අධ්‍යාපන සහන'],
    pastelBg: 'bg-sky-50/90 dark:bg-sky-950/45',
    pastelBorder: 'border-sky-200 dark:border-sky-800/60',
  },
  medical_destitute: {
    module: 'medical_destitute',
    sectionId: '14',
    titleSi: 'රෝගී හා අසරණ පවුල් සුබසාධනය',
    titleEn: 'Illness & Destitute Relief',
    titleTa: 'நோயாளர் மற்றும் வறிய குடும்ப நலன்',
    labelSi: 'රෝගී හා අසරණ පවුල් සුබසාධනය',
    labelEn: 'Illness & Destitute Relief',
    labelTa: 'நோயாளர் மற்றும் வறிய குடும்ப நலன்',
    sectionSi: 'සමාජ සුබසාධන',
    subtitleSi: 'දිගුකාලීන රෝගීන් හා අසරණ පවුල් සඳහා සහන යොමු කිරීම්',
    subtitleEn: 'Chronic illness & destitute family relief',
    subtitleTa: 'நோயாளர் மருத்துவ மற்றும் நிவாரண உதவி',
    defaultAmount: 'Approved',
    detailPlaceholderSi: 'රෝගී තත්ත්වය / රෝහල් නිර්දේශය',
    detailPlaceholderEn: 'Medical Condition / Hospital Referral',
    presets: ['මහජනාධාර / රෝගාබාධ සහන', 'රෝහල් ප්‍රතිකාර යොමු කිරීම'],
    pastelBg: 'bg-rose-50/85 dark:bg-rose-950/40',
    pastelBorder: 'border-rose-200 dark:border-rose-800/60',
  },
  vocational_livelihood: {
    module: 'vocational_livelihood',
    sectionId: '08',
    titleSi: 'වෘත්තීය පුහුණු හා ජීවනෝපාය',
    titleEn: 'Vocational & Livelihood',
    titleTa: 'தொழிற்பயிற்சி மற்றும் வாழ்வாதாரம்',
    labelSi: 'වෘත්තීය පුහුණු හා ජීවනෝපාය',
    labelEn: 'Vocational & Livelihood',
    labelTa: 'தொழிற்பயிற்சி மற்றும் வாழ்வாதாரம்',
    sectionSi: 'නිපුණතා සංවර්ධන',
    subtitleSi: 'ආබාධිත තරුණ තරුණියන් රැකියා හා වෘත්තීය පුහුණුවට යොමු කිරීම',
    subtitleEn: 'Vocational courses & employment placement',
    subtitleTa: 'தொழிற்பயிற்சி மற்றும் வேலைவாய்ப்பு',
    defaultAmount: 'Placed',
    detailPlaceholderSi: 'පාඨමාලාව / ආයතනය',
    detailPlaceholderEn: 'Course / Training Center',
    presets: ['වෘත්තීය පුහුණු පාඨමාලා යොමුව', 'ස්වයං රැකියා ජීවනෝපාය ආධාර'],
    pastelBg: 'bg-violet-50/85 dark:bg-violet-950/45',
    pastelBorder: 'border-violet-200 dark:border-violet-800/60',
  },
  field_inspection: {
    module: 'field_inspection',
    sectionId: '16',
    titleSi: 'ක්ෂේත්‍ර පරීක්ෂණ හා වාර්තාකරණය',
    titleEn: 'Field Inspections & Reporting',
    titleTa: 'கள ஆய்வுகள் மற்றும் அறிக்கை',
    labelSi: 'ක්ෂේත්‍ර පරීක්ෂණ හා වාර්තාකරණය',
    labelEn: 'Field Inspections & Reporting',
    labelTa: 'கள ஆய்வுகள் மற்றும் அறிக்கை',
    sectionSi: 'ප්‍රජා විශෝධන / ක්ෂේත්‍ර',
    subtitleSi: 'නිවාස පරීක්ෂණ, පසු විපරම් සහ සමාජ සුබසාධන වාර්තා',
    subtitleEn: 'Home visits & follow-up verification reports',
    subtitleTa: 'வீட்டு ஆய்வுகள் மற்றும் பின்தொடர்தல்',
    defaultAmount: 'Visited',
    detailPlaceholderSi: 'ක්ෂේත්‍ර පරීක්ෂණ වාර්තා සාරාංශය',
    detailPlaceholderEn: 'Inspection Summary',
    presets: ['ක්ෂේත්‍ර පරීක්ෂණ වාර්තාව', 'පසු විපරම් පරීක්ෂණය'],
    pastelBg: 'bg-slate-50/95 dark:bg-slate-900/65',
    pastelBorder: 'border-slate-200 dark:border-slate-700/70',
  },
};

export function getSectionByProgramModule(mod: DivisionProgramModule): SectionId {
  return DIVISION_PROGRAM_CATALOG[mod]?.sectionId || '14';
}

export const SOCIAL_SERVICE_CATALOG: Record<
  WelfareCategory,
  { labelSi: string; labelEn: string; labelTa: string; items: string[] }
> = {
  allowance: {
    labelSi: 'මාසික හා විශේෂ දීමනා',
    labelEn: 'Monthly & Special Allowances',
    labelTa: 'மாதாந்த மற்றும் விசேட கொடுப்பனவுகள்',
    items: [
      'ආබාධිත දීමනාව (රු. 7,500)',
      'වකුගඩු රෝගී දීමනාව (රු. 7,500)',
      'වැඩිහිටි දීමනාව (රු. 3,000)',
      'සියවස් පූර්ණ දීමනාව (රු. 5,000)',
    ],
  },
  equipment: {
    labelSi: 'ආබාධිත ආධාරක උපකරණ',
    labelEn: 'Assistive Devices & Equipment',
    labelTa: 'உதவி உபகரணங்கள்',
    items: [
      'රෝද පුටු (Wheelchair)',
      'ශ්‍රවණ උපකරණ (Hearing Aid)',
      'අක්ෂි කාච / ඇස් කණ්ණාඩි',
      'ඇවිදින රාමු / වැලමිටිකරු / කිහිලිකරු',
      'කෘත්‍රිම පාද / කෘත්‍රිම අත් / ට්‍රයිසිකල්',
    ],
  },
  housing_aid: {
    labelSi: 'නිවාස හා වැසිකිළි ආධාර',
    labelEn: 'Housing & Sanitary Aid',
    labelTa: 'வீடு மற்றும் கழிப்பறை உதவி',
    items: ['ආබාධිත නිවාස ආධාර', 'කොමඩ් වැසිකිළි ආධාර'],
  },
  rehabilitation: {
    labelSi: 'පුනරුත්ථාපන, අධ්‍යාපන හා ස්වයං රැකියා',
    labelEn: 'Rehab, Education & Self-Employment',
    labelTa: 'புனர்வாழ்வு மற்றும் சுயதொழில்',
    items: [
      'ස්වයං රැකියා ආධාර (Self-Employment)',
      'අධ්‍යාපනාධාර / වෛද්‍යාධාර / මලල ක්‍රීඩා',
      'විශේෂ හැඳුනුම්පත නිකුත් කිරීම',
    ],
  },
};

export function parseSriLankanNic(nicRaw: string): {
  valid: boolean;
  dob: string;
  gender: GenderOption;
  age: number | null;
} {
  const clean = nicRaw.trim().toUpperCase().replace(/[^0-9VX]/g, '');
  let year = 0;
  let dayOfYear = 0;

  if (/^\d{9}[VX]$/.test(clean)) {
    year = 1900 + parseInt(clean.slice(0, 2), 10);
    dayOfYear = parseInt(clean.slice(2, 5), 10);
  } else if (/^\d{12}$/.test(clean)) {
    year = parseInt(clean.slice(0, 4), 10);
    dayOfYear = parseInt(clean.slice(4, 7), 10);
  } else {
    return { valid: false, dob: '', gender: 'Male', age: null };
  }

  let gender: GenderOption = 'Male';
  if (dayOfYear > 500) {
    gender = 'Female';
    dayOfYear -= 500;
  }

  if (dayOfYear < 1 || dayOfYear > 366) {
    return { valid: false, dob: '', gender: 'Male', age: null };
  }

  const monthLengths = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let month = 1;
  let day = dayOfYear;
  for (let i = 0; i < monthLengths.length; i++) {
    if (day <= monthLengths[i]) {
      month = i + 1;
      break;
    }
    day -= monthLengths[i];
  }

  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const dob = `${year}-${mm}-${dd}`;
  return { valid: true, dob, gender, age: calculateAgeFromDob(dob) };
}

export function calculateAgeFromDob(dob: string): number | null {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const m = today.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < parsed.getDate())) {
    age--;
  }
  return age >= 0 && age <= 125 ? age : null;
}

export function generateQrCodeId(serialNo?: string, gn?: string): string {
  const gnCode = (gn || 'MTR').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'MTR';
  const ser = (serialNo || '01').replace(/[^0-9A-Za-z]/g, '').slice(0, 6);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `MTR-SS-${gnCode}-${ser}-${rand}`;
}

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
