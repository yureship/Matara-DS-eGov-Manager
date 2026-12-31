import type { AppLanguage, SectionSchema } from '../types';
import type { CanonicalBranchKey } from '../utils/canonicalBranches';
import { SERVICE_SECTIONS_16, getCustomSubjectSections } from '../utils/sriLankaUtils';

export interface BranchFeedbackTask {
  id: string;
  si: string;
  en: string;
  ta: string;
}

export const STATIC_BRANCH_FEEDBACK_TASKS: Record<CanonicalBranchKey, BranchFeedbackTask[]> = {
  // 01. ආයතන අංශය (Establishments)
  B01: [
    { id: 'b01_1', si: 'කාර්යාල පරිපාලනය', en: 'Office Administration', ta: 'அலுவலக நிர்வாகம்' },
    { id: 'b01_2', si: 'නිලධාරීන්ගේ පෞද්ගලික ලිපිගොනු පවත්වාගෙන යාම', en: 'Maintaining Officers Personal Files', ta: 'அதிகாரிகளின் தனிப்பட்ட கோப்புகளைப் பேணுதல்' },
    { id: 'b01_3', si: 'පැමිණීම හා නිවාඩු කළමනාකරණය', en: 'Attendance & Leave Management', ta: 'வருகை மற்றும் விடுமுறை மேலாண்மை' },
    { id: 'b01_4', si: 'ලිපි හා ලේඛන කළමනාකරණය', en: 'Letters & Records Management', ta: 'கடிதம் மற்றும் ஆவண மேலாண்மை' },
    { id: 'b01_5', si: 'රාජකාරි පැවරීම හා අධීක්ෂණය', en: 'Duty Assignment & Supervision', ta: 'கடமை ஒதுக்கீடு மற்றும் மேற்பார்வை' },
    { id: 'b01_6', si: 'පුහුණු අවශ්‍යතා හඳුනාගැනීම', en: 'Identifying Training Needs', ta: 'பயிற்சித் தேவைகளை அடையாளம் காணுதல்' },
    { id: 'b01_7', si: 'කාර්යාලීය විනය කටයුතු', en: 'Office Disciplinary Matters', ta: 'அலுவலக ஒழுக்காற்று நடவடிக்கைகள்' },
    { id: 'b01_8', si: 'තොරතුරු අයිතිය (RTI) සම්බන්ධ කටයුතු', en: 'Right to Information (RTI) Matters', ta: 'தகவல் அறியும் உரிமை (RTI) சேவைகள்' },
    { id: 'b01_9', si: 'අභ්‍යන්තර පාලන කටයුතු', en: 'Internal Control & Compliance', ta: 'உள் கட்டுப்பாட்டு நடவடிக்கைகள்' },
    { id: 'b01_10', si: 'වත්කම් කළමනාකරණය', en: 'Asset Management', ta: 'சொத்து மேலாண்மை' },
    { id: 'b01_11', si: 'පුහුණු, සම්මන්ත්‍රණ හා සුභසාධන කටයුතු', en: 'Training, Seminars & Welfare Activities', ta: 'பயிற்சி, கருத்தரங்கு மற்றும் நலன்புரி நடவடிக்கைகள்' },
    { id: 'b01_12', si: 'වාර්ෂික කාර්ය සාධන වාර්තා හා සේවා වාර්තා යාවත්කාලීන කිරීම', en: 'Annual Performance & Service Record Updates', ta: 'வருடாந்த செயற்திறன் மற்றும் சேவைப் பதிவேடு புதுப்பித்தல்' },
  ],
  // 02. පාලන අංශය (Administration)
  B02: [
    { id: 'b02_1', si: 'අස්වැසුම සම්බන්ධ කටයුතු', en: 'Aswesuma Welfare Matters', ta: 'அஸ்வெசும நலன்புரி சேவைகள்' },
    { id: 'b02_2', si: 'දැව / ගස් කැපීම හා ප්‍රවාහනය බලපත්‍ර නිකුත් කිරීම', en: 'Timber / Tree Felling & Transport Permits', ta: 'மரம் வெட்டுதல் மற்றும் போக்குவரத்து அனுமதிப்பத்திரம்' },
    { id: 'b02_3', si: 'පස් කැපීම හා ප්‍රවාහනය බලපත්‍ර නිකුත් කිරීම', en: 'Soil Excavation & Transport Permits', ta: 'மண் அகழ்வு மற்றும் போக்குவரத்து அனுமதிப்பத்திரம்' },
    { id: 'b02_4', si: 'සුරාබදු බලපත්‍ර නිකුත් කිරීම', en: 'Excise License Issuance', ta: 'மதுவரி அனுமதிப்பத்திரம் வழங்குதல்' },
    { id: 'b02_5', si: 'සතුන් ප්‍රවාහන ආදි බලපත්‍ර නිකුත් කිරීම', en: 'Animal Transport & Special Permits', ta: 'விலங்கு போக்குவரத்து மற்றும் பிற அனுமதிப்பத்திரங்கள்' },
    { id: 'b02_6', si: 'ආදායම් / වටිනාකම් / තක්සේරු සහතික ආදි සහතික නිකුත් කිරීම', en: 'Income / Valuation / Appraisal Certificates', ta: 'வருமானம் / மதிப்பீட்டுச் சான்றிதழ்கள் வழங்குதல்' },
    { id: 'b02_7', si: 'ව්‍යාපාර නාම ලියාපදිංචි කටයුතු', en: 'Business Name Registration', ta: 'வணிகப் பெயர் பதிவு நடவடிக்கைகள்' },
    { id: 'b02_8', si: 'ජාතික හැඳුනුම්පත් සකස් කිරීම', en: 'National Identity Card (NIC) Preparation', ta: 'தேசிய அடையாள அட்டை தயாரிப்பு' },
    { id: 'b02_9', si: 'විදාතා (VIDATHA) හා තාක්ෂණික නවෝත්පාදන සේවා', en: 'Vidatha & Technology Transfer Services', ta: 'விதாதா தொழில்நுட்ப சேவைகள்' },
  ],
  // 03. ගිණුම් අංශය (Accounts)
  B03: [
    { id: 'b03_1', si: 'වාහන ආදායම් බලපත්‍ර නිකුත් කිරීම සහ අලුත් කිරීම', en: 'Vehicle Revenue License Issue & Renewal', ta: 'வாகன வருமான அனுமதிப்பத்திரம் வழங்குதல் மற்றும் புதுப்பித்தல்' },
    { id: 'b03_2', si: 'රජයේ මුදල් කළමනාකරණය', en: 'Government Financial Management', ta: 'அரச நிதி மேலாண்மை' },
    { id: 'b03_3', si: 'වැටුප් හා දීමනා කටයුතු', en: 'Salaries & Allowances', ta: 'சம்பளம் மற்றும் கொடுப்பனவுகள்' },
    { id: 'b03_4', si: 'ගෙවීම් හා වවුචර්', en: 'Payments & Vouchers', ta: 'கொடுப்பனவுகள் மற்றும் வவுச்சர்கள்' },
    { id: 'b03_5', si: 'අයවැය කළමනාකරණය', en: 'Budget Management', ta: 'வரவு செலவுத் திட்ட மேலாண்மை' },
    { id: 'b03_6', si: 'ආදායම් හා වියදම් වාර්තා', en: 'Income & Expenditure Reports', ta: 'வருமான மற்றும் செலவு அறிக்கைகள்' },
    { id: 'b03_7', si: 'මූල්‍ය වාර්තාකරණය', en: 'Financial Reporting', ta: 'நிதி அறிக்கையிடல்' },
    { id: 'b03_8', si: 'විගණන කටයුතු සඳහා සහාය වීම', en: 'Audit Coordination & Support', ta: 'கணக்காய்வுப் பணிகளுக்கான ஒத்துழைப்பு' },
  ],
  // 04. රෙජිස්ට්‍රාර් අංශය (Registrar)
  B04: [
    { id: 'b04_1', si: 'උප්පැන්න ලියාපදිංචි කිරීම හා පිටපත් නිකුත් කිරීම', en: 'Birth Registration & Certified Copies', ta: 'பிறப்புப் பதிவு மற்றும் சான்றிதழ் நகல்கள்' },
    { id: 'b04_2', si: 'මරණ ලියාපදිංචි කිරීම හා පිටපත් නිකුත් කිරීම', en: 'Death Registration & Certified Copies', ta: 'இறப்புப் பதிவு மற்றும் சான்றிதழ் நகல்கள்' },
    { id: 'b04_3', si: 'විවාහ ලියාපදිංචි කිරීම හා පිටපත් නිකුත් කිරීම', en: 'Marriage Registration & Certified Copies', ta: 'திருமணப் பதிவு மற்றும் சான்றிதழ் நகல்கள்' },
    { id: 'b04_4', si: 'නම්, උපන් දින හා විස්තර සංශෝධන කටයුතු', en: 'Corrections & Amendments to Civil Certificates', ta: 'பெயர் மற்றும் பதிவுத் திருத்தங்கள்' },
    { id: 'b04_5', si: 'ප්‍රමාද වී උප්පැන්න හා මරණ ලියාපදිංචි කිරීම', en: 'Late Birth & Death Registration', ta: 'தாமதமான பிறப்பு மற்றும் இறப்புப் பதிவு' },
    { id: 'b04_6', si: 'රෙජිස්ට්‍රාර්වරුන් අධීක්ෂණය හා සම්බන්ධීකරණය', en: 'Supervision & Coordination of Registrars', ta: 'பதிவாளர்கள் மேற்பார்வை மற்றும் ஒருங்கிணைப்பு' },
  ],
  // 05. සමෘද්ධි අංශය (Samurdhi)
  B05: [
    { id: 'b05_1', si: 'සමෘද්ධි සහනාධාර ලබාදීම හා යාවත්කාලීන කිරීම', en: 'Samurdhi Allowance Provision & Updates', ta: 'சமுர்த்தி உதவி வழங்கல் மற்றும் புதுப்பித்தல்' },
    { id: 'b05_2', si: 'අස්වැසුම හා දිළිඳුකම පිටුදැකීමේ සුභසාධන කටයුතු', en: 'Aswesuma & Poverty Alleviation Welfare', ta: 'அஸ்வெசும மற்றும் வறுமை ஒழிப்பு நலன்புரி' },
    { id: 'b05_3', si: 'ජීවනෝපාය හා ස්වයං රැකියා සංවර්ධන ව්‍යාපෘති', en: 'Livelihood & Self-Employment Projects', ta: 'வாழ்வாதார மற்றும் சுயதொழில் திட்டங்கள்' },
    { id: 'b05_4', si: 'සමෘද්ධි බැංකු හා ක්ෂුද්‍ර මූල්‍ය ණය සේවා', en: 'Samurdhi Bank & Microfinance Loan Services', ta: 'சமுர்த்தி வங்கி மற்றும் நுண்நிதி கடன் சேவைகள்' },
    { id: 'b05_5', si: 'සමාජ ආරක්ෂණ අරමුදල් හා හදිසි ආධාර ගෙවීම්', en: 'Social Security Fund & Emergency Relief', ta: 'சமூகப் பாதுகாப்பு நிதி மற்றும் அவசர உதவி' },
    { id: 'b05_6', si: 'ප්‍රජා සංවර්ධන හා සමෘද්ධි සංගම් සම්බන්ධීකරණය', en: 'Community Empowerment & Society Coordination', ta: 'சமுதாய வலுவூட்டல் மற்றும் சங்க ஒருங்கிணைப்பு' },
  ],
  // 06. ඉඩම් අංශය (Lands)
  B06: [
    { id: 'b06_1', si: 'රජයේ ඉඩම් සම්බන්ධ කටයුතු', en: 'State Land Administration', ta: 'அரச காணி நிர்வாகம்' },
    { id: 'b06_2', si: 'ඉඩම් බලපත්‍ර හා දීමනාපත්‍ර', en: 'Land Permits & Grants (LDO / Jayabhoomi / Swarnabhoomi)', ta: 'காணி அனுமதிப்பத்திரம் மற்றும் மானியப் பத்திரங்கள்' },
    { id: 'b06_3', si: 'ඉඩම් පැවරීම් හා අනුප්‍රාප්ති කටයුතු', en: 'Land Transfers & Successions', ta: 'காணி கைமாற்றம் மற்றும் வாரிசுரிமை' },
    { id: 'b06_4', si: 'ඉඩම් අත්පත් කරගැනීම් හා වන්දි කටයුතු', en: 'Land Acquisitions & Compensation', ta: 'காணி சுவீகரிப்பு மற்றும் இழப்பீடு' },
    { id: 'b06_5', si: 'ඉඩම් සම්බන්ධ පැමිණිලි හා ආරවුල් විසඳීම', en: 'Land Complaints & Dispute Resolution', ta: 'காணி தொடர்பான முறைப்பாடுகள்' },
    { id: 'b06_6', si: 'ඉඩම් වාර්තා පවත්වාගෙන යාම', en: 'Maintaining Land Ledgers & Records', ta: 'காணிப் பதிவேடுகளைப் பேணுதல்' },
  ],
  // 07. සංවර්ධන හා සැලසුම් අංශය (Development & Planning)
  B07: [
    { id: 'b07_1', si: 'වාර්ෂික ක්‍රියාකාරී සැලසුම් සකස් කිරීම', en: 'Preparing Annual Action Plans', ta: 'வருடாந்த செயல் திட்டம் தயாரித்தல்' },
    { id: 'b07_2', si: 'සංවර්ධන ව්‍යාපෘති සැලසුම් කිරීම', en: 'Planning Development Projects', ta: 'அபிவிருத்தித் திட்டங்களைத் திட்டமிடல்' },
    { id: 'b07_3', si: 'ව්‍යාපෘති ප්‍රගතිය අධීක්ෂණය', en: 'Monitoring Project Progress', ta: 'திட்ட முன்னேற்றக் கண்காணிப்பு' },
    { id: 'b07_4', si: 'ප්‍රගති වාර්තා සකස් කිරීම', en: 'Preparing Progress Reports', ta: 'முன்னேற்ற அறிக்கை தயாரித்தல்' },
    { id: 'b07_5', si: 'සංවර්ධන දත්ත පවත්වාගෙන යාම', en: 'Maintaining Development Statistics & Data', ta: 'அபிவிருத்தித் தரவுகளைப் பேணுதல்' },
    { id: 'b07_6', si: 'ප්‍රජා අවශ්‍යතා හඳුනාගැනීම', en: 'Identifying Community Needs', ta: 'சமூகத் தேவைகளை அடையாளம் காணுதல்' },
  ],
  // 08. ග්‍රාම නිලධාරී අංශය (Grama Niladhari)
  B08: [
    { id: 'b08_1', si: 'පදිංචි හා චරිත සහතික නිකුත් කිරීම / නිර්දේශ කිරීම', en: 'Residence & Character Certificate Verification', ta: 'வசிப்பிடம் மற்றும் நன்னடத்தைச் சான்றிதழ்' },
    { id: 'b08_2', si: 'ජාතික හැඳුනුම්පත් අයදුම්පත් සත්‍යාපනය', en: 'NIC Application Verification', ta: 'தேசிய அடையாள அட்டை விண்ணப்ப உறுதிப்படுத்தல்' },
    { id: 'b08_3', si: 'ඡන්ද නාමලේඛන හා පවුල් තොරතුරු යාවත්කාලීන කිරීම', en: 'Electoral Register & Household Record Updates', ta: 'வாக்காளர் இடாப்பு மற்றும் குடும்பப் பதிவேடு' },
    { id: 'b08_4', si: 'ආදායම්, ඉඩම් හා දේපළ ක්ෂේත්‍ර පරීක්ෂණ වාර්තා', en: 'Income, Land & Property Field Reports', ta: 'வருமானம் மற்றும் காணி கள ஆய்வு அறிக்கைகள்' },
    { id: 'b08_5', si: 'ආපදා හා සුබසාධන සහන කටයුතු සම්බන්ධීකරණය', en: 'Disaster Relief & Welfare Field Coordination', ta: 'அனர்த்த நிவாரணம் மற்றும் நலன்புரி ஒருங்கிணைப்பு' },
    { id: 'b08_6', si: 'ග්‍රාම නිලධාරී පරිපාලන හා කාර්යාල සම්බන්ධීකරණ සේවා', en: 'Grama Niladhari Administrative Coordination', ta: 'கிராம உத்தியோகத்தர் நிர்வாக சேவைகள்' },
  ],
  // 09. සමාජ සේවා අංශය (Built dynamically below combining 18 built-in + 9 extra = 27 subjects)
  SOCIAL: [
    { id: 'soc_19', si: '19. ළමා හිමිකම් හා පරිවාස සේවා', en: '19. Child Rights & Probation Services', ta: '19. சிறுவர் உரிமை & நன்னடத்தை சேவை' },
    { id: 'soc_20', si: '20. වනිතා සංවර්ධන හා කාන්තා සුබසාධන', en: '20. Women Development & Welfare', ta: '20. மகளிர் அபிவிருத்தி மற்றும் நலன்புரி' },
    { id: 'soc_21', si: '21. වෙරළ සංරක්ෂණ හා පාරිසරික සේවා', en: '21. Coastal Conservation & Environmental Services', ta: '21. கடற்கரைப் பாதுகாப்பு & சுற்றுச்சூழல்' },
    { id: 'soc_22', si: '22. ග්‍රාමීය ආර්ථික සංවර්ධන හා ක්ෂුද්‍ර ව්‍යවසාය', en: '22. Rural Economic Development', ta: '22. கிராமிய பொருளாதார அபிவிருத்தி' },
    { id: 'soc_23', si: '23. ප්‍රාදේශීය ඒකාබද්ධතා හා සංඛ්‍යාලේඛන', en: '23. Regional Integration & Statistics', ta: '23. பிரதேச ஒருங்கிணைப்பு & புள்ளிவிவரம்' },
    { id: 'soc_24', si: '24. මහජනාධාර / වැඩිහිටි / ආබාධිත හා වකුගඩු ගෙවීම්', en: '24. Public Assistance, Elderly, Disability & Kidney Allowances', ta: '24. பொது உதவி, முதியோர், மாற்றுத்திறனாளி கொடுப்பனவு' },
    { id: 'soc_25', si: '25. සමාජ ආරක්ෂණ හා ප්‍රතිලාභී පුනරුත්ථාපන සේවා', en: '25. Social Security & Beneficiary Rehabilitation', ta: '25. சமூகப் பாதுகாப்பு & புனர்வாழ்வு சேவைகள்' },
    { id: 'soc_26', si: '26. ජාතික භාෂා හා ප්‍රජා සංහිඳියා සේවා', en: '26. National Integration & Official Languages', ta: '26. தேசிய ஒருமைப்பாடு மற்றும் அரச கரும மொழிகள்' },
    { id: 'soc_27', si: '27. අනෙකුත් සමාජ සුබසාධන හා සහන සේවා', en: '27. Other Social Welfare & Relief Services', ta: '27. பிற சமூக நலன்புரி சேவைகள்' },
  ],
  // 10. විශ්‍රාම වැටුප් අංශය (Pensions)
  B09: [
    { id: 'b09_1', si: 'විශ්‍රාම වැටුප් සකස් කිරීම', en: 'Preparation of Pensions', ta: 'ஓய்வூதியம் தயாரித்தல்' },
    { id: 'b09_2', si: 'වැන්දඹු හා අනත්දරු (W&OP) විශ්‍රාම වැටුප් කටයුතු', en: 'Widows & Orphans Pension (W&OP)', ta: 'விதவைகள் மற்றும் அனாதைகள் ஓய்வூதியம் (W&OP)' },
    { id: 'b09_3', si: 'විශ්‍රාම වැටුප් සංශෝධන සහ හිඟ වැටුප්', en: 'Pension Revisions & Arrears', ta: 'ஓய்வூதிய திருத்தம் மற்றும் நிலுவைத் தொகை' },
    { id: 'b09_4', si: 'වාර්ෂික ජීවිත සහතික (Life Certificates) ලබා ගැනීම', en: 'Annual Life Certificates', ta: 'வருடாந்த வாழ்வுச் சான்றிதழ்கள்' },
    { id: 'b09_5', si: 'බැංකු සහ පෞද්ගලික තොරතුරු වෙනස් කිරීම', en: 'Updating Bank & Personal Details', ta: 'வங்கி மற்றும் தனிப்பட்ட விவரங்களை மாற்றுதல்' },
    { id: 'b09_6', si: 'දුම්රිය බලපත්‍ර (Railway Warrants) නිකුත් කිරීම', en: 'Issuing Railway Warrants', ta: 'புகையிரத அனுமதிப்பத்திரம் வழங்குதல்' },
    { id: 'b09_7', si: 'ණය අඩුකිරීම් සහ අනෙකුත් දීමනා', en: 'Loan Deductions & Other Allowances', ta: 'கடன் கழிவுகள் மற்றும் பிற கொடுப்பனவுகள்' },
  ],
};

export function getFeedbackTasksForBranch(
  branchKey: CanonicalBranchKey,
  lang: AppLanguage,
  sectionSchemas?: Record<string, SectionSchema>
): Array<{ id: string; label: string }> {
  if (branchKey === 'SOCIAL') {
    const builtIn = SERVICE_SECTIONS_16.map((s) => ({
      id: `soc_sec_${s.id}`,
      label: lang === 'si' ? s.labelSi : lang === 'ta' ? s.labelTa : s.labelEn,
    }));
    const extra = STATIC_BRANCH_FEEDBACK_TASKS.SOCIAL.map((tItem) => ({
      id: tItem.id,
      label: lang === 'si' ? tItem.si : lang === 'ta' ? tItem.ta : tItem.en,
    }));
    const customSecs = getCustomSubjectSections(sectionSchemas).map((cs) => ({
      id: `soc_cust_${cs.id}`,
      label: lang === 'si' ? cs.labelSi : lang === 'ta' ? cs.labelTa : cs.labelEn,
    }));
    const seen = new Set<string>();
    const combined: Array<{ id: string; label: string }> = [];
    for (const item of [...builtIn, ...extra, ...customSecs]) {
      const k = item.label.trim().toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        combined.push(item);
      }
    }
    return combined;
  }

  const list = STATIC_BRANCH_FEEDBACK_TASKS[branchKey] || [];
  return list.map((item) => ({
    id: item.id,
    label: lang === 'si' ? item.si : lang === 'ta' ? item.ta : item.en,
  }));
}
