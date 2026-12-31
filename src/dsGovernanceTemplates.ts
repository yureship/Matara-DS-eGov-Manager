import {
  GovernanceModuleId,
  SectionFieldDefinition,
} from '../types';

export interface GovernanceModuleTemplate {
  moduleId: GovernanceModuleId;
  labelSi: string;
  labelEn: string;
  labelTa: string;
  subtitleSi: string;
  subtitleEn: string;
  cardGradient: string;
  cardBorder: string;
  subCategories?: { id: string; labelSi: string; labelEn: string }[];
  defaultColumns: SectionFieldDefinition[];
  starterRows: Array<{
    subCategory?: string;
    divisionName?: string;
    titleOrItem: string;
    fields: Record<string, string>;
  }>;
}

export const GOVERNANCE_MODULE_TEMPLATES: Record<GovernanceModuleId, GovernanceModuleTemplate> = {
  resource_profile: {
    moduleId: 'resource_profile',
    labelSi: 'සම්පත් පැතිකඩ (Sampath Pathikada)',
    labelEn: 'Divisional Resource Profile',
    labelTa: 'வள விவரக்குறிப்பு (Resource Profile)',
    subtitleSi: 'පොදු තොරතුරු 36, වසම් 66 ජනගහනය (ස්ත්‍රී/පුරුෂ/වයස්), ගම් නාමාවලිය හා වපසරිය වර්ෂය අනුව',
    subtitleEn: '36 General Division Metrics, 66-GN Population, Villages Directory & Area Sq.Km by Year',
    cardGradient: 'bg-gradient-to-br from-emerald-400/20 via-white/75 to-cyan-400/18 dark:from-emerald-500/18 dark:via-slate-900/60 dark:to-teal-600/18',
    cardBorder: 'border-emerald-300/80 dark:border-emerald-400/35',
    subCategories: [
      { id: 'general_36', labelSi: 'කොට්ඨාසයේ පොදු තොරතුරු (36)', labelEn: 'General Info (36 Metrics)' },
      { id: 'gn_population', labelSi: 'ග්‍රාම නිලධාරී වසම් ජනගහනය (66)', labelEn: '66-GN Population' },
      { id: 'gn_age_groups', labelSi: 'වයස් කාණ්ඩ අනුව ජනගහනය', labelEn: 'Population by Age Groups' },
      { id: 'gn_villages', labelSi: 'වසම් අනුව ගම් හා වපසරිය', labelEn: 'Villages & Area (Ha/Sq.Km)' },
    ],
    defaultColumns: [
      { key: 'codeOrNo', label: 'අංකය / කේතය (No / GN Code)', fieldType: 'text' },
      { key: 'metricOrGn', label: 'විස්තරය / ග්‍රා.නි. වසම (Metric / GN Division)', fieldType: 'text' },
      { key: 'valuePrimary', label: 'අගය / පිරිමි / ගම් ගණන (Value / Male)', fieldType: 'text' },
      { key: 'valueSecondary', label: 'ගැහැනු / විස්තරය (Female / Details)', fieldType: 'text' },
      { key: 'valueTotal', label: 'එකතුව / වපසරිය (Total / Area)', fieldType: 'text' },
      { key: 'remarks', label: 'සටහන් (Remarks)', fieldType: 'text' },
    ],
    starterRows: [
      { subCategory: 'general_36', titleOrItem: 'පළාත / දිස්ත්‍රික්කය', fields: { codeOrNo: '01-02', metricOrGn: 'දකුණු පළාත — මාතර දිස්ත්‍රික්කය', valuePrimary: 'මාතර කඩවත්සතර', valueSecondary: 'පළාත් පාලන ආයතන 02 (මහ නගර / ප්‍රා.සභා)', valueTotal: '66 GN', remarks: 'ප්‍රධාන පරිපාලන නගරය' } },
      { subCategory: 'general_36', titleOrItem: 'විශාලත්වය හා ග්‍රා.නි. වසම්', fields: { codeOrNo: '15-19', metricOrGn: 'මුළු භූමි ප්‍රමාණය හා වසම් බෙදීම', valuePrimary: 'ව.කි.මී. 53.9 (හෙක්. 5,390)', valueSecondary: 'මහ නගර සභා: 36 | ප්‍රා.සභා: 25 | දෙකටම: 05', valueTotal: '66 වසම්', remarks: 'ගම් 108 කින් සමන්විතයි' } },
      { subCategory: 'general_36', titleOrItem: 'මුළු ජනගහනය, පවුල් හා නිවාස', fields: { codeOrNo: '32', metricOrGn: 'ජනගහනය, පවුල් සංඛ්‍යාව හා නිවාස', valuePrimary: 'පිරිමි: 58,599', valueSecondary: 'ගැහැනු: 65,269 | පවුල්: 28,040', valueTotal: '123,868', remarks: 'පදිංචි නිවාස: 28,953 | ඡන්දදායකයින්: 90,265' } },
      { subCategory: 'general_36', titleOrItem: 'අධ්‍යාපන, සෞඛ්‍ය හා ආගමික ස්ථාන', fields: { codeOrNo: '22-33', metricOrGn: 'පාසල්, රෝහල් හා ආගමික සිද්ධස්ථාන', valuePrimary: 'පාසල් 45 (ජාතික 7, පළාත් 30, පිරිවෙන් 14)', valueSecondary: 'මහ රෝහල 1, පුද්ගලික 5, ආයුර්වේද 1', valueTotal: 'විහාර 87 | කෝවිල් 1 | පල්ලි 10', remarks: 'සමෘද්ධි කලාප 05 | බැංකු 15' } },
      { subCategory: 'gn_population', titleOrItem: 'Deeyagaha East (446A)', fields: { codeOrNo: '446A / 005', metricOrGn: 'Deeyagaha East (දීයගහ නැගෙනහිර)', valuePrimary: '529', valueSecondary: '541', valueTotal: '1070', remarks: 'වයස 0-14: 190 | 65+: 170' } },
      { subCategory: 'gn_population', titleOrItem: 'Hittetiya Meda (414B)', fields: { codeOrNo: '414B / 085', metricOrGn: 'Hittetiya Meda (හිත්තැටිය මැද)', valuePrimary: '1887', valueSecondary: '2229', valueTotal: '4116', remarks: 'වැඩිම ජනගහනය සහිත වසම් අතර' } },
      { subCategory: 'gn_population', titleOrItem: 'Thalpavila North (430A)', fields: { codeOrNo: '430A / 160', metricOrGn: 'Thalpavila North (තල්පාවිල උතුර)', valuePrimary: '1946', valueSecondary: '2201', valueTotal: '4147', remarks: 'වයස 0-14: 843 | 65+: 509' } },
      { subCategory: 'gn_villages', titleOrItem: 'කැකණදුර මැද / දීයගහ බටහිර', fields: { codeOrNo: '60-63', metricOrGn: 'කැකණදුර මැද / දීයගහ බටහිර', valuePrimary: 'හෙක්. 357.2 / 314.0', valueSecondary: 'කැකණදුර මධ්‍යම, දීයගහ නැගෙනහිර/බටහිර', valueTotal: 'මුළු කොට්ඨාසය: 5,390.0', remarks: 'පිටු 14-17 සම්පත් පැතිකඩ අනුව' } },
    ],
  },

  hr_plan_cadre: {
    moduleId: 'hr_plan_cadre',
    labelSi: 'ආකෘතිය 1: සේවක සංඛ්‍යාව (Cadre) සහ වැඩ ප්‍රමාණ විගණනය',
    labelEn: 'Template 1: Cadre & Workload Audit',
    labelTa: 'படிவம் 1: ஆளணி மற்றும் வேலைப்பளு ஆய்வு',
    subtitleSi: 'මානව සම්පත් සැලැස්ම PDF ආකෘතිය 1 අනුව අනුමත, දැනට සිටින, පුරප්පාඩු සහ විශ්‍රාම යන සංඛ්‍යා',
    subtitleEn: 'Approved vs Actual Cadre, Vacancies (+/-), 1-3 Yr Retirements & Workload Bottlenecks',
    cardGradient: 'bg-gradient-to-br from-indigo-400/20 via-white/75 to-sky-400/18 dark:from-indigo-500/18 dark:via-slate-900/60 dark:to-blue-600/18',
    cardBorder: 'border-indigo-300/80 dark:border-indigo-400/35',
    defaultColumns: [
      { key: 'staffCategory', label: 'තනතුරු කාණ්ඩය / රාජකාරි පෙළ', fieldType: 'text' },
      { key: 'approvedCount', label: 'අනුමත සංඛ්‍යාව (Approved)', fieldType: 'number' },
      { key: 'actualCount', label: 'දැනට සිටින සංඛ්‍යාව (Actual)', fieldType: 'number' },
      { key: 'vacancyOrSurplus', label: 'පුරප්පාඩු / අතිරික්ත (+/-)', fieldType: 'number' },
      { key: 'retiring3Years', label: 'වසර 1-3 තුළ විශ්‍රාම යන', fieldType: 'number' },
      { key: 'workloadDelayReasons', label: 'ප්‍රධාන වැඩ බර / සේවා ප්‍රමාද හේතු', fieldType: 'text' },
    ],
    starterRows: [
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '1. පාලන / කළමනාකරණ (සහකාර ප්‍රා. ලේ. / ප.නි.)', fields: { staffCategory: '1. පාලන / කළමනාකරණ (ADS / AO)', approvedCount: '2', actualCount: '1', vacancyOrSurplus: '-1', retiring3Years: '1', workloadDelayReasons: 'නීතිමය ඉඩම් ආරවුල් විභාග කිරීම සහ බලපත්‍ර අනුමත කිරීම එක් නිලධාරියෙකු මත පැටවීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '2. සංවර්ධන නිලධාරීන් (DO)', fields: { staffCategory: '2. සංවර්ධන නිලධාරීන් (DO - ඉඩම් / අත්පත්)', approvedCount: '6', actualCount: '5', vacancyOrSurplus: '-1', retiring3Years: '0', workloadDelayReasons: 'ඉඩම් ඔප්පු නිකුත් කිරීමේ හා සැකසීමේ මාසික ඉලක්ක සම්පූර්ණ කිරීම ප්‍රමාද වීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '3. කළමනාකරණ සේවා නිලධාරීන් (MA)', fields: { staffCategory: '3. කළමනාකරණ සේවා නිලධාරීන් (MA - ලේඛන/ගොනු)', approvedCount: '5', actualCount: '3', vacancyOrSurplus: '-2', retiring3Years: '2', workloadDelayReasons: 'පැරණි ඉඩම් ලේඛන (Ledgers) පවත්වාගෙන යාම, වාර්ෂික බදු අයකිරීම් යාවත්කාලීන කිරීම අඩාල වීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '4. ග්‍රාම නිලධාරීන් (GN)', fields: { staffCategory: '4. ග්‍රාම නිලධාරීන් (GN)', approvedCount: '42', actualCount: '37', vacancyOrSurplus: '-5', retiring3Years: '6', workloadDelayReasons: 'වසම් 5ක වැඩබැලීම (Acting) නිසා ඉඩම් ආරවුල් මූලික පරීක්ෂණ හා පදිංචි තහවුරු ප්‍රමාද වීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '5. තාක්ෂණික / ICT සහකාර', fields: { staffCategory: '5. තාක්ෂණික / ICT / මැනුම් සහකාර', approvedCount: '2', actualCount: '1', vacancyOrSurplus: '-1', retiring3Years: '0', workloadDelayReasons: 'රජයේ ඉඩම් ප්‍රතිසංස්කරණ සහ GIS/තොරතුරු පද්ධති යාවත්කාලීන කිරීමට සහාය නොමැති වීම.' } },
    ],
  },

  hr_plan_3d_gap: {
    moduleId: 'hr_plan_3d_gap',
    labelSi: 'ආකෘතිය 2: ත්‍රිමාන මානව සම්පත් පරතර විශ්ලේෂණය (3D HR Gap)',
    labelEn: 'Template 2: 3D HR Gap Analysis',
    labelTa: 'படிவம் 2: 3D மனிதவள இடைவெளி பகுப்பாய்வு',
    subtitleSi: 'සංඛ්‍යාත්මක පරතරය, කුසලතා/නිපුණතා පරතරය සහ තාක්ෂණික/ක්‍රියාවලි පරතරය (e-Office/GIS/SOPs)',
    subtitleEn: 'Cadre/Staff Gap, Skills & Knowledge Gap, and Tech & Process Gap per work area',
    cardGradient: 'bg-gradient-to-br from-violet-400/20 via-white/75 to-fuchsia-400/18 dark:from-violet-500/18 dark:via-slate-900/60 dark:to-purple-600/18',
    cardBorder: 'border-violet-300/80 dark:border-violet-400/35',
    defaultColumns: [
      { key: 'workArea', label: 'කාර්ය ක්ෂේත්‍රය / ප්‍රධාන සේවා කටයුතු', fieldType: 'text' },
      { key: 'cadreGap', label: 'සංඛ්‍යාත්මක පරතරය (Cadre / Staff Gap)', fieldType: 'text' },
      { key: 'skillsGap', label: 'කුසලතා හා නිපුණතා පරතරය (Skills Gap)', fieldType: 'text' },
      { key: 'techProcessGap', label: 'තාක්ෂණික හා ක්‍රියාවලි පරතරය (e-Office/Excel/GIS/SOPs)', fieldType: 'text' },
    ],
    starterRows: [
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '1. ජයභූමි / ස්වර්ණභූමි ඔප්පු නිකුත් කිරීම', fields: { workArea: '1. ජයභූමි / ස්වර්ණභූමි ඔප්පු සහ ඉඩම් බලපත්‍ර නිකුත් කිරීම', cadreGap: 'මැනුම් කටයුතු සම්බන්ධීකරණයට ජනපද නිලධාරී පුරප්පාඩු 01; ගොනු සැකසීමට MA 02.', skillsGap: 'නවක DO නිලධාරීන්ට LDO සහ පළමු හිමි පැවරුම් ප්‍රායෝගික දැනුම අඩු වීම.', techProcessGap: 'Manual Land Ledgers පමණක් පැවතීම; Tracking පද්ධතියක් නොමැති වීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '2. රජයේ ඉඩම් වාර්ෂික බදු අයකිරීම', fields: { workArea: '2. රජයේ ඉඩම් වාර්ෂික බදු (Annual Lease / Rent) අයකිරීම', cadreGap: 'බදු ලේඛන යාවත්කාලීන කිරීමට MA 01 හිඟය; GN පුරප්පාඩු නිසා බදු දැන්වීම් ප්‍රමාදය.', skillsGap: 'බදු තක්සේරු, සංශෝධන ගණනය සහ ගිණුම් වාර්තා පිළිබඳ මඳ බව.', techProcessGap: 'හිඟ බදු ලැයිස්තු ගණනයට Excel/Database නොමැති වීම; SMS රිමයින්ඩර් නොමැත.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '3. ඉඩම් ආරවුල් හා මායිම් විසඳීම', fields: { workArea: '3. ඉඩම් ආරවුල් සහ මායිම් ගැටලු විසඳීම', cadreGap: 'ALS තනතුරට 01 පුරප්පාඩු නිසා විභාග සතියට එක් දිනකට පමණක් සීමා වීම.', skillsGap: 'Mediation & Conflict Resolution සහ පරීක්ෂණ වාර්තා ලිවීමේ කුසලතා අඩු වීම.', techProcessGap: 'GIS / Google Earth තාක්ෂණයෙන් පරීක්ෂා නොකිරීම; e-Calendar කළමනාකරණය නොවීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '4. ඉඩම් අත්පත් කර ගැනීම (Land Acquisition)', fields: { workArea: '4. ඉඩම් අත්පත් කර ගැනීම හා සංවර්ධන ව්‍යාපෘති ඉඩම් නිදහස් කිරීම', cadreGap: 'විශේෂිත DO නිලධාරියෙකු නොමැති වීම.', skillsGap: 'Land Acquisition Act 2, 4, 5, 7, 38(a) වගන්ති පිළිබඳ දැනුම ජ්‍යෙෂ්ඨ නිලධාරියෙකුට පමණක් සීමා වීම (Knowledge Silo).', techProcessGap: 'එක් එක් පියවර සඳහා Standard SOP Checklists ඩිජිටල්කරණය වී නොමැත.' } },
    ],
  },

  hr_plan_priority: {
    moduleId: 'hr_plan_priority',
    labelSi: 'ආකෘතිය 3: පරතරයන් ප්‍රමුඛතාගත කිරීම සහ සාධාරණීකරණය',
    labelEn: 'Template 3: Priority & Justification',
    labelTa: 'படிவம் 3: முன்னுரிமை மற்றும் நியாயப்படுத்தல்',
    subtitleSi: 'හඳුනාගත් ප්‍රධාන HR පරතරය, වර්ගය, බලපෑම, ක්ෂණිකත්වය සහ අවසන් ප්‍රමුඛතාව (#1..#N)',
    subtitleEn: 'Identified HR Gap, Type, Impact, Urgency, Final Priority (#1-#N) & Justification',
    cardGradient: 'bg-gradient-to-br from-rose-400/20 via-white/75 to-orange-400/18 dark:from-rose-500/18 dark:via-slate-900/60 dark:to-rose-600/18',
    cardBorder: 'border-rose-300/80 dark:border-rose-400/35',
    defaultColumns: [
      { key: 'hrGap', label: 'හඳුනාගත් ප්‍රධාන HR පරතරය', fieldType: 'text' },
      { key: 'gapType', label: 'පරතර වර්ගය (සංඛ්‍යාත්මක/කුසලතා/තාක්ෂණික)', fieldType: 'text' },
      { key: 'serviceImpact', label: 'සේවා සැපයුමට ඇති බලපෑම', fieldType: 'text' },
      { key: 'urgency', label: 'ක්ෂණිකත්වය / හදිසිභාවය', fieldType: 'text' },
      { key: 'finalPriority', label: 'අවසන් ප්‍රමුඛතාව (#1, #2...)', fieldType: 'text' },
      { key: 'justification', label: 'ප්‍රමුඛතාව දීමට ප්‍රධාන හේතුව (Justification)', fieldType: 'text' },
    ],
    starterRows: [
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '#1 නවක DO හා MA නිලධාරීන්ට ඉඩම් නීති පුහුණුව', fields: { hrGap: '1. නවක DO හා MA නිලධාරීන්ට LDO / Land Acquisition Act හා පවරාදීමේ ක්‍රියාවලිය පිළිබඳ ප්‍රායෝගික පුහුණුව නොමැති වීම.', gapType: 'කුසලතා පරතරය (Skills & Knowledge Gap)', serviceImpact: 'ඉහළ (High)', urgency: 'ඉහළ (High)', finalPriority: 'ඉහළ (High) - #1', justification: 'පුරප්පාඩු පිරවීමට පිටතින් අනුයුක්ත අවශ්‍ය වුවද දැනට සිටින DO 5 දෙනා පුහුණු කිරීමෙන් ඉඩම් ඔප්පු ප්‍රමාදය 60%කින් අඩු කර ගත හැකි වීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '#2 ඉඩම් ලේඛන ඩිජිටල්කරණය (Excel / DB)', fields: { hrGap: '2. ඉඩම් ලේඛන (Ledgers), බදු ගෙවීම් සහ බලපත්‍ර ගොනු දත්ත පද්ධතියක් ගොඩනැගීම.', gapType: 'තාක්ෂණික / ක්‍රියාවලි පරතරය (Tech & Process Gap)', serviceImpact: 'ඉහළ (High)', urgency: 'ඉහළ (High)', finalPriority: 'ඉහළ (High) - #2', justification: 'අතිරේක මූල්‍ය ප්‍රතිපාදන නොමැතිවම කාර්යාලයේ ඇති Excel/Google Sheets භාවිතයෙන් වහා ක්‍රියාත්මක කළ හැකි වීම.' } },
      { divisionName: 'ඉඩම් අංශය (Land Division)', titleOrItem: '#3 ALS (01), MA (02) හා GN (05) පුරප්පාඩු', fields: { hrGap: '3. පුරප්පාඩු වී ඇති ALS (01), MA (02) සහ GN (05) තනතුරු සඳහා අනුයුක්ත / ස්ථානගත කිරීම්.', gapType: 'සංඛ්‍යාත්මක පරතරය (Numerical Gap)', serviceImpact: 'ඉහළ (High)', urgency: 'ඉහළ (High)', finalPriority: 'ඉහළ (High) - #3', justification: 'ප්‍රාදේශීය ලේකම් කාර්යාලයේ අභ්‍යන්තර මාණ්ඩලික සංචිතයෙන් අනුයුක්ත කිරීම අත්‍යවශ්‍ය වීම.' } },
    ],
  },

  action_plan: {
    moduleId: 'action_plan',
    labelSi: 'වාර්ෂික ක්‍රියාකාරී සැලැස්ම (Annual Action Plan)',
    labelEn: 'Annual Action Plan',
    labelTa: 'வருடாந்த செயற்றிட்டம்',
    subtitleSi: 'සියලුම නිලධාරීන් වර්ෂය අනුව ඉලක්ක, ප්‍රතිපාදන, ප්‍රතිලාභීන් හා කාර්තු ප්‍රගතිය යාවත්කාලීන කිරීම',
    subtitleEn: 'Year-wise divisional activities, budgets, quarterly targets & status',
    cardGradient: 'bg-gradient-to-br from-amber-400/20 via-white/75 to-orange-400/18 dark:from-amber-500/18 dark:via-slate-900/60 dark:to-amber-600/18',
    cardBorder: 'border-amber-300/80 dark:border-amber-400/35',
    defaultColumns: [
      { key: 'codeNo', label: 'අංකය (Code)', fieldType: 'text' },
      { key: 'activityName', label: 'ක්‍රියාකාරකම / වැඩසටහන (Activity)', fieldType: 'text' },
      { key: 'kpiTarget', label: 'වාර්ෂික ඉලක්කය (KPI Target)', fieldType: 'text' },
      { key: 'budgetLkr', label: 'ප්‍රතිපාදන රු. (Budget)', fieldType: 'number' },
      { key: 'timeline', label: 'කාලරාමුව (Q1-Q4)', fieldType: 'text' },
      { key: 'progressPct', label: 'ප්‍රගතිය % (Progress)', fieldType: 'number' },
      { key: 'remarks', label: 'සටහන් (Remarks)', fieldType: 'text' },
    ],
    starterRows: [
      { divisionName: 'සමාජ සේවා අංශය (Social Services Division)', titleOrItem: 'ආබාධිත හා වැඩිහිටි ආධාරක උපකරණ බෙදාදීම', fields: { codeNo: 'AP-01', activityName: 'ආබාධිත හා වැඩිහිටි ආධාරක උපකරණ බෙදාදීම', kpiTarget: 'ප්‍රතිලාභීන් 250', budgetLkr: '2500000', timeline: 'Q1 - Q4', progressPct: '65', remarks: 'මූලික අවශ්‍යතා හඳුනාගැනීම අවසන්' } },
      { divisionName: 'පාලන අංශය (Administration Division)', titleOrItem: 'රාජ්‍ය සේවා ඩිජිටල්කරණ පුහුණු වැඩමුළුව', fields: { codeNo: 'AP-02', activityName: 'නිලධාරීන් සඳහා ඩිජිටල් පරිපාලන පුහුණුව', kpiTarget: 'නිලධාරීන් 180', budgetLkr: '185000', timeline: 'Q2', progressPct: '80', remarks: 'MATARA DS e-GOV MANAGER පුහුණුව' } },
    ],
  },

  strategic_plan: {
    moduleId: 'strategic_plan',
    labelSi: 'ඉදිරි වසර 5 උපාය මාර්ගික සැලැස්ම (5-Year Strategic Plan)',
    labelEn: '5-Year Strategic Plan',
    labelTa: '5 வருட மூலோபாயத் திட்டம்',
    subtitleSi: 'සෑම නිලධාරියෙකුම ඉදිරි වසර 5 සඳහා උපාය මාර්ගික අරමුණු හා මූලික දර්ශක යාවත්කාලීන කිරීම',
    subtitleEn: '5-Year Vision, Strategic Goals, Year-1 to Year-5 Milestones & Responsible Officers',
    cardGradient: 'bg-gradient-to-br from-cyan-400/20 via-white/75 to-indigo-400/18 dark:from-cyan-500/18 dark:via-slate-900/60 dark:to-cyan-600/18',
    cardBorder: 'border-cyan-300/80 dark:border-cyan-400/35',
    defaultColumns: [
      { key: 'strategicGoal', label: 'උපාය මාර්ගික අරමුණ (Strategic Goal)', fieldType: 'text' },
      { key: 'strategy', label: 'උපාය මාර්ගය (Strategy)', fieldType: 'text' },
      { key: 'year1_2', label: 'වසර 1-2 ඉලක්කය', fieldType: 'text' },
      { key: 'year3_5', label: 'වසර 3-5 ඉලක්කය', fieldType: 'text' },
      { key: 'estimatedBudget', label: 'ඇස්තමේන්තු මුදල (LKR)', fieldType: 'number' },
      { key: 'kpiIndicator', label: 'සාර්ථකත්ව දර්ශකය (KPI)', fieldType: 'text' },
    ],
    starterRows: [
      { divisionName: 'පාලන අංශය (Administration Division)', titleOrItem: '100% ඩිජිටල් ලේඛන හා පුරවැසි සේවා පද්ධතිය', fields: { strategicGoal: 'සම්පූර්ණ ඩිජිටල් පරිපාලන පද්ධතියක් ස්ථාපිත කිරීම', strategy: 'MATARA DS e-GOV MANAGER හරහා සියලුම අංශ ජාලගත කිරීම', year1_2: 'අංශ 08, සමාජ සේවා හා GN වසම් 66 ඩිජිටල් දත්ත පද්ධතිය', year3_5: 'QR පුරවැසි ස්වයං සේවා හා කඩදාසි රහිත කාර්යාලය', estimatedBudget: '3500000', kpiIndicator: 'ලිපිගොනු ප්‍රමාදය 75% කින් අඩු කිරීම' } },
    ],
  },

  activity_plan: {
    moduleId: 'activity_plan',
    labelSi: 'ක්‍රියාකාරකම් සැලැස්ම (Activity Plan)',
    labelEn: 'Monthly / Quarterly Activity Plan',
    labelTa: 'செயற்பாட்டுத் திட்டம்',
    subtitleSi: 'නිලධාරීන්ගේ මාසික/කාර්තු ක්‍රියාකාරකම්, ස්ථාන, දින හා ප්‍රගතිය',
    subtitleEn: 'Granular officer activity schedule, venues, target beneficiaries & completion',
    cardGradient: 'bg-gradient-to-br from-lime-400/20 via-white/75 to-emerald-400/18 dark:from-lime-500/18 dark:via-slate-900/60 dark:to-emerald-600/18',
    cardBorder: 'border-lime-300/80 dark:border-lime-400/35',
    defaultColumns: [
      { key: 'monthPeriod', label: 'මාසය / දිනය (Month / Date)', fieldType: 'text' },
      { key: 'activityDetail', label: 'ක්‍රියාකාරකම (Activity)', fieldType: 'text' },
      { key: 'venueOrGn', label: 'ස්ථානය / වසම (Venue / GN)', fieldType: 'text' },
      { key: 'participants', label: 'සහභාගී පිරිස (Count)', fieldType: 'number' },
      { key: 'costLkr', label: 'වියදම රු. (Cost)', fieldType: 'number' },
      { key: 'outcome', label: 'ප්‍රතිඵලය / තත්ත්වය (Outcome)', fieldType: 'text' },
    ],
    starterRows: [
      { divisionName: 'සමාජ සේවා අංශය (Social Services Division)', titleOrItem: 'වැඩිහිටි සුබසාධන ජංගම සේවය', fields: { monthPeriod: 'මාර්තු / 2026', activityDetail: 'වැඩිහිටි හැඳුනුම්පත් හා අක්ෂි සායන ජංගම සේවය', venueOrGn: 'වල්ගම / පොල්හේන', participants: '145', costLkr: '45000', outcome: 'සම්පූර්ණයි' } },
    ],
  },

  procurement_plan: {
    moduleId: 'procurement_plan',
    labelSi: 'ප්‍රසම්පාදන සැලැස්ම (Procurement Plan)',
    labelEn: 'Annual Procurement Plan',
    labelTa: 'கொள்முதல் திட்டம்',
    subtitleSi: 'භාණ්ඩ, සේවා හා ඉදිකිරීම් ප්‍රසම්පාදන ක්‍රමවේද, ඇස්තමේන්තු හා කාලරාමු',
    subtitleEn: 'Goods, Works & Services procurement methods, estimates & bid timelines',
    cardGradient: 'bg-gradient-to-br from-orange-400/20 via-white/75 to-amber-400/18 dark:from-orange-500/18 dark:via-slate-900/60 dark:to-amber-600/18',
    cardBorder: 'border-orange-300/80 dark:border-orange-400/35',
    defaultColumns: [
      { key: 'itemCode', label: 'අයිතම කේතය (Item Code)', fieldType: 'text' },
      { key: 'procurementItem', label: 'ප්‍රසම්පාදන අයිතමය / සේවාව (Item / Service)', fieldType: 'text' },
      { key: 'method', label: 'ප්‍රසම්පාදන ක්‍රමය (NCB/Shopping/Direct)', fieldType: 'text' },
      { key: 'estimatedCost', label: 'ඇස්තමේන්තු මුදල රු. (Est. LKR)', fieldType: 'number' },
      { key: 'fundSource', label: 'අරමුදල් මූලාශ්‍රය (Fund Source)', fieldType: 'text' },
      { key: 'bidDate', label: 'ලංසු කැඳවීමේ දිනය', fieldType: 'date' },
      { key: 'procStatus', label: 'ප්‍රසම්පාදන තත්ත්වය', fieldType: 'text' },
    ],
    starterRows: [
      { divisionName: 'මානව සම්පත් හා ප්‍රසම්පාදන අංශය (HR & Procurement)', titleOrItem: 'කාර්යාල පරිගණක හා මුද්‍රණ යන්ත්‍ර මිලදී ගැනීම', fields: { itemCode: 'PR-2026-01', procurementItem: 'Desktop පරිගණක 05 හා Multifunction Printer 02', method: 'Shopping Method', estimatedCost: '1450000', fundSource: 'ප්‍රාග්ධන ප්‍රතිපාදන (Capital)', bidDate: '2026-04-15', procStatus: 'TEC ඇගයීම් මට්ටම' } },
    ],
  },

  post_mail: {
    moduleId: 'post_mail',
    labelSi: 'තැපැල් හා ලේඛන හුවමාරුව (Post & Mail Register)',
    labelEn: 'Post & Mail Dispatch Register',
    labelTa: 'தபால் பதிவுப் புத்தகம்',
    subtitleSi: 'ලැබෙන ලිපි (Inward) හා යවන ලිපි (Outward) ලියාපදිංචිය හා අංශ වෙත යොමු කිරීම',
    subtitleEn: 'Inward & Outward Official Mail, Registered Post, Tracking & Division Routing',
    cardGradient: 'bg-gradient-to-br from-sky-400/20 via-white/75 to-cyan-400/18 dark:from-sky-500/18 dark:via-slate-900/60 dark:to-cyan-600/18',
    cardBorder: 'border-sky-300/80 dark:border-sky-400/35',
    subCategories: [
      { id: 'inward', labelSi: 'ලැබෙන තැපැල් (Inward Mail)', labelEn: 'Inward Mail' },
      { id: 'outward', labelSi: 'යවන තැපැල් (Outward Mail)', labelEn: 'Outward Mail' },
      { id: 'registered', labelSi: 'ලියාපදිංචි තැපැල් (Registered)', labelEn: 'Registered Post' },
    ],
    defaultColumns: [
      { key: 'mailRegNo', label: 'තැපැල් ලියාපදිංචි අංකය', fieldType: 'text' },
      { key: 'mailDate', label: 'දිනය (Date)', fieldType: 'date' },
      { key: 'senderOrRecipient', label: 'එවන්නා / ලබන්නා (From / To)', fieldType: 'text' },
      { key: 'subjectMatter', label: 'ලිපියේ විෂය (Subject)', fieldType: 'text' },
      { key: 'routedBranch', label: 'යොමු කළ අංශය (Target Branch)', fieldType: 'text' },
      { key: 'routedOfficer', label: 'භාර දුන් නිලධාරියා (Target Officer)', fieldType: 'text' },
      { key: 'routedOfficerUid', label: 'නිලධාරී UID (Officer ID)', fieldType: 'text' },
      { key: 'actionStatus', label: 'ක්‍රියාමාර්ග තත්ත්වය (Action Status)', fieldType: 'text' },
      { key: 'officerActionNote', label: 'නිලධාරී ක්‍රියාමාර්ග සටහන (Action Taken)', fieldType: 'text' },
      { key: 'actionUpdatedBy', label: 'පරීක්ෂා කළ නිලධාරියා', fieldType: 'text' },
      { key: 'actionUpdatedDate', label: 'ක්‍රියා කළ දිනය', fieldType: 'date' },
    ],
    starterRows: [],
  },

  inventory: {
    moduleId: 'inventory',
    labelSi: 'ඉන්වෙන්ටරි හා වත්කම් ලේඛනය (Inventory & Assets)',
    labelEn: 'Office Inventory & Fixed Assets',
    labelTa: 'சரக்கு மற்றும் சொத்துப் பதிவு',
    subtitleSi: 'කාර්යාල උපකරණ, ගෘහ භාණ්ඩ, පරිගණක හා භාණ්ඩ සමීක්ෂණ වාර්තා',
    subtitleEn: 'Fixed Assets, IT Equipment, Furniture & Annual Board of Survey tracking',
    cardGradient: 'bg-gradient-to-br from-teal-400/20 via-white/75 to-sky-400/18 dark:from-teal-500/18 dark:via-slate-900/60 dark:to-emerald-600/18',
    cardBorder: 'border-teal-300/80 dark:border-teal-400/35',
    defaultColumns: [
      { key: 'inventoryCode', label: 'ඉන්වෙන්ටරි අංකය (Asset Code)', fieldType: 'text' },
      { key: 'assetName', label: 'භාණ්ඩයේ නම / ආකෘතිය', fieldType: 'text' },
      { key: 'quantity', label: 'ප්‍රමාණය (Qty)', fieldType: 'number' },
      { key: 'unitValueLkr', label: 'වටිනාකම රු. (Value)', fieldType: 'number' },
      { key: 'condition', label: 'තත්ත්වය (Good/Repair/Condemned)', fieldType: 'text' },
      { key: 'custodian', label: 'භාර නිලධාරී / ස්ථානය', fieldType: 'text' },
    ],
    starterRows: [],
  },

  maintenance: {
    moduleId: 'maintenance',
    labelSi: 'නඩත්තු හා අලුත්වැඩියා කළමනාකරණය (Maintenance)',
    labelEn: 'Facility, Vehicle & Equipment Maintenance',
    labelTa: 'பராமரிப்பு முகாமைத்துவம்',
    subtitleSi: 'ගොඩනැගිලි, නිල රථ, විදුලි ජනක යන්ත්‍ර හා පරිගණක නඩත්තු ඉල්ලීම් සහ ප්‍රගතිය',
    subtitleEn: 'Building, Vehicle, AC & ICT repair requests, vendor quotes & completion logs',
    cardGradient: 'bg-gradient-to-br from-fuchsia-400/20 via-white/75 to-rose-400/18 dark:from-fuchsia-500/18 dark:via-slate-900/60 dark:to-rose-600/18',
    cardBorder: 'border-fuchsia-300/80 dark:border-fuchsia-400/35',
    defaultColumns: [
      { key: 'ticketNo', label: 'නඩත්තු අංකය (Ticket No)', fieldType: 'text' },
      { key: 'assetOrLocation', label: 'උපකරණය / ස්ථානය / වාහනය', fieldType: 'text' },
      { key: 'issueDetail', label: 'දෝෂය / අවශ්‍ය අලුත්වැඩියාව', fieldType: 'text' },
      { key: 'reportedDate', label: 'වාර්තා කළ දිනය', fieldType: 'date' },
      { key: 'repairCost', label: 'ඇස්තමේන්තු / වියදම රු.', fieldType: 'number' },
      { key: 'repairStatus', label: 'තත්ත්වය (Pending/In Progress/Fixed)', fieldType: 'text' },
    ],
    starterRows: [],
  },
};

export {
  ADMIN_REPORT_SECTIONS,
  ADMIN_REPORT_SECTIONS as ADMIN_REPORT_CHAPTERS_16,
} from '../data/adminReport2025Baseline';
