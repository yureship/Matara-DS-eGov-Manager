import { AppLanguage } from '../types';

export function t(lang: AppLanguage, si: string, en: string, ta: string): string {
  if (lang === 'si') return si;
  if (lang === 'ta') return ta;
  return en;
}

export const APP_STRINGS = {
  brandMain: 'MATARA DS e-GOV MANAGER',
  brandSubtitle: {
    si: 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ ඒකාබද්ධ ඩිජිටල් පාලන හා ආයතනික කළමනාකරණ පද්ධතිය',
    en: 'Digital Governance & Institutional Management System',
    ta: 'மாத்தறை கடவத் சதர பிரதேச செயலகம் — ஒருங்கிணைந்த டிஜிட்டல் ஆளுகை மற்றும் நிறுவன முகாமைத்துவ முறைமை',
  },
  brandShort: {
    si: 'MATARA DS e-GOV',
    en: 'MATARA DS e-GOV MANAGER',
    ta: 'MATARA DS e-GOV',
  },
  officeFull: {
    si: 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය — MATARA DS e-GOV MANAGER',
    en: 'Matara Kadawathsathara Divisional Secretariat — MATARA DS e-GOV MANAGER',
    ta: 'மாத்தறை கடவத் சதர பிரதேச செயலகம் — MATARA DS e-GOV MANAGER',
  },
  dsShort: {
    si: 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
    en: 'Matara Kadawathsathara Divisional Secretariat',
    ta: 'மாத்தறை கடவத் சதர பிரதேச செயலகம்',
  },
  republic: {
    si: 'ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය',
    en: 'Democratic Socialist Republic of Sri Lanka',
    ta: 'இலங்கை ஜனநாயக சோசலிசக் குடியரசு',
  },
  nav: {
    dashboard: {
      si: 'ප්‍රධාන පාලන පුවරුව (Main Dashboard)',
      en: 'Main Dashboard',
      ta: 'பிரதான கட்டுப்பாட்டுப் பலகை',
    },
    coreBranchesGroup: {
      si: 'ප්‍රධාන කාර්යාල අංශ',
      en: 'Core DS Branches',
      ta: 'பிரதான பிரிவுகள்',
    },
    socialServicesGroup: {
      si: 'සමාජ සේවා අංශය (Social Services)',
      en: 'Social Services Division',
      ta: 'சமூக சேவைப் பிரிவு',
    },
    institutionalPlansGroup: {
      si: 'ආයතනික සැලසුම් හා වාර්තා',
      en: 'Institutional Governance Plans',
      ta: 'நிறுவனத் திட்டங்கள்',
    },
    officeOpsGroup: {
      si: 'කාර්යාලීය මෙහෙයුම් (Office Ops)',
      en: 'Office Operations',
      ta: 'அலுவலக செயற்பாடுகள்',
    },
    adminToolsGroup: {
      si: 'පරිපාලන මෙවලම්',
      en: 'Administration Tools',
      ta: 'நிர்வாகக் கருவிகள்',
    },
    resourceProfile: { si: 'සම්පත් පැතිකඩ', en: 'Resource Profile', ta: 'வள விவரக்குறிப்பு' },
    adminReport: { si: 'වාර්ෂික පාලන වාර්තාව', en: 'Annual Admin Report', ta: 'வருடாந்த நிருவாக அறிக்கை' },
    hrPlan: { si: 'මානව සම්පත් සැලැස්ම (HR)', en: 'Division HR Plan', ta: 'மனிதவளத் திட்டம்' },
    actionPlan: { si: 'වාර්ෂික ක්‍රියාකාරී සැලැස්ම', en: 'Annual Action Plan', ta: 'வருடாந்த செயல் திட்டம்' },
    strategicPlan: { si: 'වසර 5 උපාය මාර්ගික සැලැස්ම', en: '5-Year Strategic Plan', ta: '5-ஆண்டு மூலோபாய திட்டம்' },
    activityPlan: { si: 'ක්‍රියාකාරකම් සැලැස්ම', en: 'Activity Plan', ta: 'செயற்பாட்டுத் திட்டம்' },
    procurementPlan: { si: 'ප්‍රසම්පාදන සැලැස්ම', en: 'Procurement Plan', ta: 'கொள்முதல் திட்டம்' },
    postMail: { si: 'තැපැල් හා ලේඛන (Post)', en: 'Post & Mail', ta: 'தபால் பதிவு' },
    inventory: {
      si: 'ගබඩා සහ ඉන්වෙන්ටරි (Stores & Inventory)',
      en: 'Stores & Inventory',
      ta: 'களஞ்சியம் & சரக்குப் பதிவேடு',
    },
    maintenance: { si: 'නඩත්තු කටයුතු', en: 'Maintenance', ta: 'பராமரிப்பு' },
    hallReservation: { si: 'ශාලා වෙන්කිරීම', en: 'Hall Reservation', ta: 'மண்டப முன்பதிவு' },
    monthlyDiary: { si: 'මාසික වැඩසටහන සහ දිනපොත (Diary)', en: 'Monthly Program & Diary', ta: 'மாதாந்த திட்டம் & நாட்குறிப்பு' },
    dutyTracking: { si: 'රාජකාරි පැවරීම සහ පසු විපරම', en: 'My Duties & Tracking', ta: 'கடமை ஒப்படைப்பு' },
    leaveManagement: { si: 'නිවාඩු කළමනාකරණය (Leave)', en: 'Leave Management', ta: 'விடுமுறை முகாமைத்துவம்' },
    personalFiles: { si: 'පුද්ගලික ලිපිගොනු (Personal File)', en: 'Personal Files', ta: 'தனிப்பட்ட கோப்புகள்' },
    registry: { si: 'ප්‍රතිලාභී ලේඛනය (66 GN)', en: 'Beneficiaries (66 GN)', ta: 'பயனாளிகள்' },
    welfare: { si: 'ආධාර සහ උපකරණ', en: 'Welfare Aid', ta: 'நலன்புரி' },
    orgs: { si: 'ස්වේච්ඡා සංවිධාන (14c)', en: 'NGOs (14c)', ta: 'தொண்டு அமைப்புகள்' },
    sheets: { si: 'Google Sheets', en: 'Google Sheets', ta: 'Google Sheets' },
    access: { si: 'නිලධාරී ප්‍රවේශ පාලනය', en: 'Staff & Access Control', ta: 'அணுகல் கட்டுப்பாடு' },
    customerFeedback: { si: 'පාරිභෝගික තෘප්තිමත්භාවය (Feedback)', en: 'Customer Feedback', ta: 'வாடிக்கையாளர் கருத்து' },
  },
  actions: {
    signOut: { si: 'ඉවත් වන්න', en: 'Sign Out', ta: 'வெளியேறு' },
    refresh: { si: 'යාවත්කාලීන', en: 'Refresh', ta: 'புதுப்பி' },
    save: { si: 'සුරකින්න', en: 'Save', ta: 'சேமி' },
    cancel: { si: 'අවලංගු කරන්න', en: 'Cancel', ta: 'ரத்து செய்' },
    delete: { si: 'මකන්න', en: 'Delete', ta: 'நீக்கு' },
    lightMode: { si: 'දිවා තේමාව', en: 'Light', ta: 'பகல்' },
    darkMode: { si: 'රාත්‍රී තේමාව', en: 'Dark', ta: 'இரவு' },
    mySecurity: { si: 'මුරපදය / පැතිකඩ', en: 'Password / Profile', ta: 'கடவுச்சொல் / சுயவிவரம்' },
  },
} as const;
