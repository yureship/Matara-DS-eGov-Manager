export interface GuideStep {
  title: string;
  detail: string;
  note?: string;
}

export interface GuideSection {
  id: string;
  number: string;
  title: string;
  summary: string;
  steps: GuideStep[];
  checklist?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface UserGuideDocument {
  id: 'system_admin' | 'subject_officer';
  pdfFileName: string;
  pdfPath: string;
  roleTitleSi: string;
  roleTitleEn: string;
  docTitleSi: string;
  docSubtitleSi: string;
  audienceLine: string;
  quickSummary: string[];
  sections: GuideSection[];
}

export const SYSTEM_ADMIN_GUIDE: UserGuideDocument = {
  id: 'system_admin',
  pdfFileName: 'Matara_DS_PFMS_System_Admin_Guide.pdf',
  pdfPath: '/manuals/Matara_DS_PFMS_System_Admin_Guide.pdf',
  roleTitleSi: 'පද්ධති පරිපාලක (System Administrator)',
  roleTitleEn: 'System Administrator User Guide',
  docTitleSi: 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · පුද්ගලික ලිපිගොනු කළමනාකරණ පද්ධතිය (PFMS)',
  docSubtitleSi: 'පද්ධති පරිපාලක පරිශීලක අත්පොත (System Administrator User Guide)',
  audienceLine: 'පද්ධති පරිපාලකවරුන් සහ ආයතන අංශ පරිපාලන කළමනාකරණය සඳහා',
  quickSummary: [
    'සියලුම කාර්ය මණ්ඩල පුද්ගලික ලිපිගොනු (තීරු 45) පූර්ණ කළමනාකරණය සහ සෙවීම',
    'විෂය නිලධාරීන් (Subject Officers) පත් කිරීම හා තනතුරු විෂය පථයන් (Designation Scope) වෙන් කිරීම',
    'පරිපාලන නිලධාරීන් (Administrative Officers) පත් කිරීම හා බහු-භූමිකා (Multi-Role) පාලනය',
    'කාර්යාලයේ පොදු මුරපදය (Common Password) හා නිලධාරී මුරපද යළි සැකසීම (Reset Pass)',
    'ස්ථාන මාරු වීමේදී System Admin බලය නව නිලධාරියෙකුට භාරදීම (Admin Handover) සහ Audit Trail පරීක්ෂාව',
    'Google Sheets Copy-Paste සමමුහුර්තකරණය සහ Apps Script (Code.gs) සම්බන්ධතා කළමනාකරණය',
  ],
  sections: [
    {
      id: 'sys-overview',
      number: '01',
      title: 'පද්ධති හැඳින්වීම සහ භූමිකා බලතල ව්‍යුහය',
      summary:
        'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ පුද්ගලික ලිපිගොනු කළමනාකරණ පද්ධතිය Google Sheets ("staff Registar" ටැබය) සමඟ සජීවීව සම්බන්ධ වී ක්‍රියාත්මක වේ. පද්ධති පරිපාලක (System Admin) ලෙස ඔබට සියලු නිලධාරීන්ගේ තොරතුරු, භූමිකා සහ පොදු ආරක්ෂක සැකසුම් පාලනය කළ හැක.',
      table: {
        headers: ['භූමිකාව (Role)', 'ප්‍රධාන ප්‍රවේශ බලතල', 'ලිපිගොනු වෙනස් කිරීම'],
        rows: [
          [
            'පද්ධති පරිපාලක (System Admin)',
            'සියලුම නිලධාරීන්, භූමිකා පැවරීම, පොදු මුරපදය, TSV Sync, Admin Handover, Audit Log',
            'සියලු තනතුරු එක් කිරීම සහ සංස්කරණය',
          ],
          [
            'පරිපාලන නිලධාරී (Administrative Officer)',
            'සියලුම නිලධාරී නාමලේඛනය, Smart Column Charts සහ HR ඇඟවීම් නිරීක්ෂණය',
            'නැරඹීම සහ මුද්‍රණය පමණි (Read-Only)',
          ],
          [
            'විෂය නිලධාරී (Subject Officer)',
            'තමන්ට වෙන් කළ තනතුරු විෂය පථය (Designation Scope) තුළ කළමනාකරණය සහ Drive ලේඛන මැකීම',
            'වෙන් කළ තනතුරු පමණි',
          ],
          [
            'කාර්යාල නිලධාරී (Office Officer)',
            'තම පුද්ගලික ලිපිගොනුව නැරඹීම, මුද්‍රණය, තම Drive ලේඛන Link එක් කිරීම, HR ඇඟවීම්',
            'තම ගොනුවට Drive Link එක් කිරීම පමණි',
          ],
        ],
      },
      steps: [
        {
          title: 'බහු-භූමිකා (Multi-Role) පැවරීම',
          detail:
            'සෑම නිලධාරියෙකුටම මූලික "කාර්යාල නිලධාරී (Office Officer)" භූමිකාව හිමිවන අතර, ඔබට එකම නිලධාරියෙකුට Subject Officer සහ Administrative Officer වැනි භූමිකා කිහිපයක් එකවර ලබා දිය හැක.',
        },
        {
          title: 'භාෂා 3 සහ Theme ප්‍රකාරය',
          detail:
            'ඉහළ තීරුවේ ඇති "සිංහල · தமிழ் · English" බොත්තම් මගින් මුළු පද්ධතියම සහ පුද්ගලික ගොනු භාෂා 3න්ම මාරු කළ හැක. Light / Dark බොත්තම මගින් දිවා හා රාත්‍රී තේමාව මාරු වේ.',
        },
      ],
    },
    {
      id: 'sys-login',
      number: '02',
      title: 'පිවිසීම, මුරපද ආරක්ෂාව සහ පළමු සැකසුම',
      summary:
        'පද්ධතියට පිවිසීම සඳහා නිලධාරියාගේ ජාතික හැඳුනුම්පත් අංකය (NIC අංකය — උදා: 199012345678 හෝ 901234567V) සහ මුරපදය භාවිතා වේ.',
      steps: [
        {
          title: 'පළමු පිවිසීම (First-Time Login)',
          detail:
            'නව නිලධාරියෙකුට හෝ මුරපදය Reset කළ නිලධාරියෙකුට පළමුව පිවිසීමට කාර්යාලයේ පොදු මුරපදය (Common Password) භාවිතා කළ යුතුය.',
        },
        {
          title: 'අනිවාර්ය මුරපද වෙනස් කිරීම',
          detail:
            'පොදු මුරපදයෙන් පිවිසි වහාම නව පුද්ගලික මුරපදයක් (අවම අකුරු 6ක්) සැකසීමේ කවුළුව ස්වයංක්‍රීයව විවෘත වේ. ඉන්පසු එම පුද්ගලික මුරපදයෙන් පමණක් පිවිසිය හැක.',
        },
        {
          title: 'පුද්ගලික මුරපදය පසුව වෙනස් කිරීම',
          detail:
            'වම් පස පහළ ඇති "Password" බොත්තම ක්ලික් කර ඕනෑම අවස්ථාවක ඔබගේ මුරපදය යාවත්කාලීන කළ හැක.',
        },
      ],
    },
    {
      id: 'sys-analytics-registry',
      number: '03',
      title: 'Smart Analytics උපකරණ පුවරුව සහ කාර්ය මණ්ඩල නාමලේඛනය',
      summary:
        '"Staff Registry" ටැබය මගින් කාර්යාලයේ මුළු කාර්ය මණ්ඩල දත්ත විශ්ලේෂණය සහ එක් එක් නිලධාරියාගේ පුද්ගලික ලිපිගොනු කළමනාකරණය සිදු කෙරේ.',
      steps: [
        {
          title: 'Smart Column Charts භාවිතය',
          detail:
            'නාමලේඛනයේ ඉහළින් "තනතුරු අනුව කාර්ය මණ්ඩලය" සහ "අංශ/ශාඛා අනුව කාර්ය මණ්ඩලය" Smart Column Charts දිස්වේ. ඕනෑම තීරුවක් (Bar) මත ක්ලික් කළ විට පහළ වගුව එම තනතුරට හෝ අංශයට ස්වයංක්‍රීයව පෙරහන් වේ.',
        },
        {
          title: 'සෙවීම සහ පෙරහන් කිරීම',
          detail:
            'සෙවුම් කොටුවේ නම (සිංහල/දෙමළ/ඉංග්‍රීසි), NIC අංකය, Staff ID හෝ පුද්ගලික ලිපිගොනු අංකය ඇතුළත් කර ක්ෂණිකව නිලධාරියෙකු සොයා ගත හැක.',
        },
        {
          title: 'නව නිලධාරියෙකු එක් කිරීම (+ Add New Officer) සහ සංස්කරණය (Edit)',
          detail:
            'මූලික තොරතුරු, සේවා හා ශ්‍රේණි, දෙමළ/ඉංග්‍රීසි පරිවර්තන, සේවා ඉතිහාසය හා අධ්‍යාපනය, සහ පවුලේ තොරතුරු යන ටැබ් 5 හරහා තීරු 45ම සම්පූර්ණ කර "Save Personal File" ක්ලික් කරන්න.',
          note: 'සේවා හා ශ්‍රේණි ටැබයේ SECOND_LANGUAGE_DATE කොටසේ "සමත් දිනය / පොරොත්තු" හෝ "අදාළ නොවේ" ලෙස තෝරා දිය හැක.',
        },
        {
          title: 'නාමලේඛනය සහ පුද්ගලික ලිපිගොනු මුද්‍රණය',
          detail:
            '"Print Staff Register" මගින් සම්පූර්ණ වගුවම මුද්‍රණය කළ හැකි අතර, නිලධාරියෙකු මත ක්ලික් කර විවෘත වන Dossier පිටුවේ "Print / Save PDF" මගින් QR සත්‍යාපන කේතය සහිත A4 ලිපිගොනුව ලබා ගත හැක.',
        },
      ],
    },
    {
      id: 'sys-roles-handover',
      number: '04',
      title: 'භූමිකා පැවරීම, මුරපද යළි සැකසීම සහ Admin Handover',
      summary:
        '"Roles & Transfer" ටැබය පද්ධති පරිපාලකගේ ප්‍රධාන පාලන මධ්‍යස්ථානයයි.',
      steps: [
        {
          title: 'නිලධාරීන් සෙවීම සහ භූමිකා වෙනස් කිරීම (Edit Roles)',
          detail:
            'නිලධාරියාගේ නම, NIC, Staff ID හෝ තනතුර අනුව Search කර "Edit Roles" බොත්තම ඔබන්න. අවශ්‍ය භූමිකා Tick කර, "Subject Officer" තෝරා ඇත්නම් පහළින් ඔහුට අදාළ තනතුරු (උදා: ග්‍රාම නිලධාරි, සංවර්ධන නිලධාරි හෝ All Designations *) තෝරා Save කරන්න.',
        },
        {
          title: 'මුරපදය යළි සැකසීම (Reset Pass)',
          detail:
            'නිලධාරියෙකුට තම මුරපදය අමතක වූ විට වගුවේ ඔහුගේ පේළියේ ඇති "Reset Pass" බොත්තම ක්ලික් කරන්න. එවිට ඔහුගේ මුරපදය නැවත කාර්යාලයේ පොදු මුරපදයට සැකසෙන අතර ඊළඟ පිවිසීමේදී නව මුරපදයක් සැකසීමට විමසනු ඇත.',
        },
        {
          title: 'පොදු මුරපදය යාවත්කාලීන කිරීම (Update Office Common Password)',
          detail:
            '"Update Office Common Password" කොටසේ අවම අකුරු 4ක නව මුරපදයක් ඇතුළත් කර Update කරන්න. (මෙය ඉදිරියේදී Reset කරන හා නව ගිණුම් සඳහා බලපායි).',
        },
        {
          title: 'ස්ථාන මාරු වීමේදී System Admin බලය භාරදීම (Transfer System Admin Rights)',
          detail:
            'ඔබ වෙනත් කාර්යාලයකට ස්ථාන මාරු වන විට "Transfer System Admin Rights" කොටසින් අනුප්‍රාප්තික නිලධාරියා Search කර තෝරා "Initiate Admin Handover" සහ "Confirm Handover" ක්ලික් කරන්න. එවිට නව නිලධාරියා System Admin බවට පත්වන අතර ඔබගේ ගිණුම ස්වයංක්‍රීයව සාමාන්‍ය නිලධාරී ගිණුමක් බවට පත්වී පද්ධතියෙන් ඉවත් වේ.',
          note: 'වගුව පහළ ඇති "Security & Role Audit Trail" මගින් මෙතෙක් සිදු කළ සියලු භූමිකා වෙනස්කම් හා දත්ත ආනයන ඉතිහාසය නිරීක්ෂණය කළ හැක.',
        },
      ],
    },
    {
      id: 'sys-tsv-sync',
      number: '05',
      title: 'Google Sheets Copy-Paste සමමුහුර්තකරණය (TSV Bulk Sync)',
      summary:
        '"Sheets Copy-Paste" ටැබය භාවිතයෙන් Google Sheets හෝ Excel ගොනු වලින් පේළි සිය ගණනක් එකවර පද්ධතියට ඇතුළත් කිරීම හෝ යාවත්කාලීන කිරීම කළ හැක.',
      steps: [
        {
          title: 'දත්ත Copy කර Paste කිරීම',
          detail:
            'Google Sheet හි පේළි (හැකි නම් Row 1 Header පේළියත් සමඟ) Copy (Ctrl+C) කර "Paste Google Sheet Rows" කොටුවට Paste (Ctrl+V) කරන්න.',
        },
        {
          title: 'පෙරදසුන පරීක්ෂා කර Sync කිරීම',
          detail:
            'පද්ධතිය විසින් Header නාම අනුව හෝ තීරු 45 පිළිවෙළ අනුව දත්ත ස්වයංක්‍රීයව හඳුනාගෙන පහළ වගුවේ පෙරදසුන් කරයි. නිවැරදි නම් "Sync Records to Google Sheet" බොත්තම ඔබන්න.',
        },
        {
          title: 'දත්ත බාගත කිරීම (Export / Copy All)',
          detail:
            '"Copy All Rows (No Header)" මගින් Google Sheet වෙත කෙලින්ම Paste කිරීමට දත්ත පිටපත් කර ගත හැකි අතර "Download TSV" මගින් සම්පූර්ණ Backup ගොනුවක් බාගත කළ හැක.',
        },
      ],
    },
    {
      id: 'sys-alerts-gas',
      number: '06',
      title: 'HR ඇඟවීම්, Google Drive ලේඛන සහ GAS සැකසුම්',
      summary:
        'පද්ධතිය ස්වයංක්‍රීයව මානව සම්පත් දිනයන් ගණනය කරන අතර Apps Script හරහා Google Sheets සමඟ සම්බන්ධ වේ.',
      checklist: [
        'Smart HR Alerts: අවසන් වැටුප් වර්ධකයට මාස 12, වයස අවුරුදු 60 විශ්‍රාම දිනය, පරිවාස අවසන් දිනය, සහ දෙවන භාෂාව (වසර 5) ස්වයංක්‍රීයව පෙන්වයි.',
        'ග්‍රාම නිලධාරී නිදහස: ග්‍රාම නිලධාරී / පරිපාලන ග්‍රාම නිලධාරී තනතුරු සහ "අදාළ නොවේ" ලෙස සඳහන් නිලධාරීන් සඳහා දෙවන භාෂා ඇඟවීම් ඉවත් කර ඇත.',
        'GAS & Cloud Setup: නව Code.gs කේතය Google Sheet හි Extensions → Apps Script තුළ Paste කර Deploy → Manage deployments → Edit → New version → Deploy කිරීමෙන් නව විශේෂාංග සජීවී වේ.',
        'Google Drive ලේඛන මැකීම: සාමාන්‍ය නිලධාරීන්ට තම Drive සබැඳි එක් කළ හැකි නමුත්, ඒවා මැකීමේ අවසරය අදාළ විෂය නිලධාරියාට පමණක් සීමා කර ඇත.',
      ],
      steps: [
        {
          title: 'Data Validation දෝෂයක් ආවොත් කුමක් කළ යුතුද?',
          detail:
            'Google Sheet හි යම් Cell එකක "Reject input" Validation නීතියක් තිබුණහොත් Apps Script v2.6 මගින් එය ආරක්ෂිතව හසුරුවයි. අවශ්‍ය නම් Google Sheet හි Data → Data validation → "Show a warning" ලෙස සකසන්න.',
        },
      ],
    },
  ],
};

export const SUBJECT_OFFICER_GUIDE: UserGuideDocument = {
  id: 'subject_officer',
  pdfFileName: 'Matara_DS_PFMS_Subject_Officer_Guide.pdf',
  pdfPath: '/manuals/Matara_DS_PFMS_Subject_Officer_Guide.pdf',
  roleTitleSi: 'විෂය නිලධාරී (Subject Officer)',
  roleTitleEn: 'Subject Officer User Guide',
  docTitleSi: 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · පුද්ගලික ලිපිගොනු කළමනාකරණ පද්ධතිය (PFMS)',
  docSubtitleSi: 'විෂය නිලධාරී පරිශීලක අත්පොත (Subject Officer User Guide)',
  audienceLine: 'අදාළ තනතුරු විෂය භාර විෂය නිලධාරීන්ගේ දෛනික කටයුතු සඳහා',
  quickSummary: [
    'ඔබට පවරා ඇති තනතුරු විෂය පථය (Assigned Designations) තුළ පමණක් නිලධාරී ලිපිගොනු කළමනාකරණය',
    'Smart Column Charts මගින් ඔබේ විෂය පථයට අයත් නිලධාරීන් තනතුරු හා අංශ අනුව විශ්ලේෂණය',
    'නව නිලධාරීන් ඇතුළත් කිරීම, ටැබ් 5 තුළ තොරතුරු යාවත්කාලීන කිරීම සහ දෙවන භාෂාව "අදාළ නොවේ" තේරීම',
    'නිලධාරීන් එක් කරන Google Drive ලේඛන පරීක්ෂා කිරීම සහ අනවශ්‍ය සබැඳි මැකීම (Subject Officer-Only Delete)',
    'වගුවෙන්, HR ඇඟවීම් වලින් හෝ පුද්ගලික ලිපිගොනුවෙන් නිලධාරීන්ට කෙලින්ම Call සහ WhatsApp කිරීම',
    'Smart HR Alerts සතිපතා වාර්තා පිටපත් කිරීම සහ විෂය පථයට සීමා වූ Sheets Copy-Paste ආනයනය',
  ],
  sections: [
    {
      id: 'sub-scope',
      number: '01',
      title: 'විෂය නිලධාරී කාර්යභාරය සහ ප්‍රවේශ සීමාවන්',
      summary:
        'පද්ධති පරිපාලක (System Admin) විසින් ඔබට පවරා ඇති තනතුරු (උදා: සංවර්ධන නිලධාරි, ග්‍රාම නිලධාරි, කළමනාකරණ සේවා නිලධාරි) අනුව ඔබේ කාර්ය පථය පද්ධතිය විසින් ස්වයංක්‍රීයව පාලනය කෙරේ.',
      table: {
        headers: ['කාර්යය', 'ඔබට වෙන් කළ තනතුරු', 'වෙනත් තනතුරු'],
        rows: [
          ['පුද්ගලික ලිපිගොනු නැරඹීම හා මුද්‍රණය', 'සම්පූර්ණ අවසරය ඇත', 'නාමලේඛනයේ නැරඹීම පමණි'],
          ['නව නිලධාරීන් එක් කිරීම / Edit කිරීම', 'සම්පූර්ණ අවසරය ඇත', 'සීමා කර ඇත (අවසර නැත)'],
          ['Google Drive ලේඛන එක් කිරීම', 'සම්පූර්ණ අවසරය ඇත', 'තම පුද්ගලික ගොනුවට පමණි'],
          ['Google Drive ලේඛන මැකීම (Delete)', 'ඔබට පමණක් අවසර ඇත', 'අවසර නැත'],
          ['Sheets Copy-Paste (TSV Sync)', 'වෙන් කළ තනතුරු පමණක් Sync වේ', 'ස්වයංක්‍රීයව Skip වේ'],
        ],
      },
      steps: [
        {
          title: 'පිවිසීම සහ මුරපදය සැකසීම',
          detail:
            'ඔබගේ NIC අංකය සහ මුරපදය භාවිතයෙන් පද්ධතියට පිවිසෙන්න. පළමු පිවිසීමේදී පොදු මුරපදය වෙනස් කර ඔබගේම ආරක්ෂිත මුරපදයක් සකසා ගන්න.',
        },
        {
          title: 'භාෂාව සහ Light / Dark ප්‍රකාරය',
          detail:
            'ඉහළ තීරුවෙන් "සිංහල · தமிழ் · English" අතර මාරු විය හැකි අතර Light / Dark Mode මගින් තිරයේ ආලෝක තත්ත්වය වෙනස් කළ හැක.',
        },
      ],
    },
    {
      id: 'sub-dashboard-registry',
      number: '02',
      title: 'විෂය ක්ෂේත්‍ර Analytics පුවරුව සහ නාමලේඛනය',
      summary:
        '"Staff Registry" පිටුවේ ඉහළින් ඔබේ විෂය පථයට අදාළ නිලධාරී සංඛ්‍යාලේඛන Smart Column Charts මගින් පෙන්වයි.',
      steps: [
        {
          title: 'තනතුරු සහ අංශ ප්‍රස්තාර කියවීම',
          detail:
            'ඔබ භාර නිලධාරීන් තනතුර අනුව සහ කාර්යාල අංශය (Branch/Division) අනුව බෙදී ඇති ආකාරය Column Charts මගින් දැකිය හැක. ඕනෑම තීරුවක් මත ක්ලික් කිරීමෙන් එම කණ්ඩායම පමණක් වගුවේ පෙරහන් වේ.',
        },
        {
          title: 'නිලධාරීන් සෙවීම සහ මුද්‍රණය',
          detail:
            'Search කොටුවේ නම, NIC, Staff ID හෝ ලිපිගොනු අංකය ටයිප් කර නිලධාරියෙකු සොයා ගන්න. "Print Staff Register" මගින් වාර්තාව මුද්‍රණය කළ හැක.',
        },
      ],
    },
    {
      id: 'sub-edit-staff',
      number: '03',
      title: 'නිලධාරී දත්ත ඇතුළත් කිරීම සහ යාවත්කාලීන කිරීම',
      summary:
        'නව නිලධාරියෙකු ඇතුළත් කිරීමට "+ Add New Officer" බොත්තම හෝ දැනට සිටින නිලධාරියෙකුගේ තොරතුරු වෙනස් කිරීමට "Edit" බොත්තම භාවිතා කරන්න.',
      steps: [
        {
          title: '01. අනන්‍යතාව සහ සම්බන්ධතා (Basic Tab)',
          detail:
            'STAFF_ID, තනතුර (ඔබට වෙන් කළ තනතුරු ලැයිස්තුවෙන් තෝරන්න), NIC_NO, සිංහල සම්පූර්ණ නම, ලිපිගොනු අංකය, උපන් දිනය, අංශය, සේවා තත්ත්වය, දුරකථන/WhatsApp අංක සහ ලිපිනය ඇතුළත් කරන්න.',
        },
        {
          title: '02. සේවා සහ ශ්‍රේණි (Service & Grades Tab)',
          detail:
            'පත්වීම් දිනය, කාර්යාලයට එක්වූ දිනය, අවසන් වැටුප් වර්ධක දිනය, පරිවාස කාලය, ස්ථිර කළ දිනය, W&OP අංකය සහ ශ්‍රේණි/කඩඉම් විභාග දිනයන් සටහන් කරන්න.',
          note: 'දෙවන භාෂාව (SECOND_LANGUAGE_DATE) සඳහා සමත් දිනය ඇතුළත් කිරීමට හෝ එය අදාළ නොවන නිලධාරීන් සඳහා "අදාළ නොවේ" තේරීමට Dropdown මෙනුව භාවිතා කරන්න. එවිට HR ඇඟවීම් ඉවත් වේ.',
        },
        {
          title: '03. දෙමළ සහ ඉංග්‍රීසි පරිවර්තන',
          detail:
            'නම, ලිපිනය, අංශය, සේවා තත්ත්වය, කඩඉම් විභාගය සහ සටහන් යන ක්ෂේත්‍රයන්හි දෙමළ හා ඉංග්‍රීසි අගයන් ඇතුළත් කිරීමෙන් භාෂා 3න්ම නිල ලිපිගොනු මුද්‍රණය කළ හැක.',
        },
        {
          title: '04. සේවා ඉතිහාසය, අධ්‍යාපනය සහ 05. පවුලේ තොරතුරු',
          detail:
            'පෙර රාජ්‍ය සේවා තනතුරු, අධ්‍යාපනික සුදුසුකම්, පෙර සේවා ස්ථාන සහ පවුලේ සාමාජිකයන්/යැපෙන්නන් "+ Add" බොත්තම් මගින් පේළියෙන් පේළිය එක් කර "Save Personal File" ඔබන්න.',
        },
      ],
    },
    {
      id: 'sub-drive-docs',
      number: '04',
      title: 'Google Drive ලේඛන කළමනාකරණය සහ QR Dossier මුද්‍රණය',
      summary:
        'නිලධාරීන්ගේ පුද්ගලික ලිපිගොනු වලට අදාළ ස්කෑන් කළ සහතික හා ලිපි Google Drive Links ලෙස ගබඩා කෙරේ.',
      steps: [
        {
          title: 'නිලධාරීන් එක් කරන Drive Links පරීක්ෂාව සහ මැකීම',
          detail:
            'සාමාන්‍ය නිලධාරීන්ට තම පුද්ගලික ලිපිගොනුවේ "Google Drive Document Links" කොටස හරහා තම ලේඛන සබැඳි එක් කළ හැක. එම ලේඛන විවෘත කර සත්‍යාපනය කිරීමටත්, වැරදි හෝ අනවශ්‍ය සබැඳි Delete (Trash අයිකනය) කිරීමටත් බලය ඇත්තේ ඔබ වැනි අදාළ විෂය නිලධාරීන්ට පමණි.',
        },
        {
          title: 'විෂය නිලධාරියා ලෙස Drive Link එක් කිරීම',
          detail:
            'ඔබටත් ඕනෑම අදාළ නිලධාරියෙකුගේ Dossier පිටුවෙන් Document Title, Category (Appointment / EB / Birth / Degree / Transfer / Other) සහ Google Drive URL ඇතුළත් කර Link එක් කළ හැක.',
        },
        {
          title: 'QR කේතය සහිත පුද්ගලික ලිපිගොනුව මුද්‍රණය',
          detail:
            'Dossier පිටුවේ ඉහළ ඇති "Print / Save PDF" බොත්තම මගින් පරිපාලන අත්සන් තීරු සහ QR කේතය සහිත නිල A4 වාර්තාව ලබා ගත හැක.',
        },
      ],
    },
    {
      id: 'sub-contact-alerts',
      number: '05',
      title: 'සෘජු Call / WhatsApp සම්බන්ධතා සහ Smart HR Alerts',
      summary:
        'ඔබගේ විෂය පථයට අයත් නිලධාරීන් සමඟ ක්ෂණිකව සම්බන්ධ වීමට සහ නියමිත කාලසීමා මඟ නොහැර පාලනය කිරීමට මෙම පහසුකම් භාවිතා කරන්න.',
      steps: [
        {
          title: 'නිලධාරීන්ට Call සහ WhatsApp පණිවිඩ යැවීම',
          detail:
            'Staff Registry වගුවේ Actions තීරුවේ, Smart HR Alerts වගුවේ හෝ නිලධාරියාගේ Dossier පිටුවේ ඇති දුරකථන (Phone) සහ WhatsApp අයිකන මත ක්ලික් කිරීමෙන් කෙලින්ම ඇමතුම් ලබා ගැනීමට හෝ WhatsApp පණිවිඩ යැවීමට හැක.',
        },
        {
          title: 'Smart HR Alerts නිරීක්ෂණය සහ Weekly Digest',
          detail:
            '"Smart HR Alerts" ටැබයෙන් වැටුප් වර්ධක, විශ්‍රාම, පරිවාස සහ දෙවන භාෂා ඇඟවීම් වර්ග අනුව පෙරහන් කර බලන්න. "Copy Weekly Digest" බොත්තම මගින් සම්පූර්ණ ඇඟවීම් සාරාංශය Email හෝ WhatsApp හරහා යැවීමට පිටපත් කර ගත හැක.',
          note: 'ග්‍රාම නිලධාරීන් සඳහා දෙවන භාෂා ඇඟවීම් ස්වයංක්‍රීයව ඉවත් කර ඇත.',
        },
      ],
    },
    {
      id: 'sub-tsv-sync',
      number: '06',
      title: 'Google Sheets Copy-Paste සහ "My Personal File"',
      summary:
        'විෂය නිලධාරියෙකු ලෙස ඔබට තොග දත්ත ආනයනය කිරීමට මෙන්ම ඔබේම පුද්ගලික ලිපිගොනුව කළමනාකරණය කිරීමටද හැකිය.',
      checklist: [
        'Sheets Copy-Paste (Scoped Import): Google Sheet එකෙන් Copy කර Paste කරන විට ඔබේ විෂය පථයට (Assigned Designations) අයත් පේළි පමණක් Update/Import වේ. වෙනත් තනතුරු ස්වයංක්‍රීයව Skip වේ.',
        'My Personal File: වම් පස මෙනුවේ "My Personal File" ක්ලික් කිරීමෙන් ඔබගේම පුද්ගලික ලිපිගොනුව නැරඹීමට සහ ඔබේ විෂය නිලධාරියාගේ Call / WhatsApp තොරතුරු බැලීමට හැක.',
        'නිතර ඇතිවන ගැටලු: Edit හෝ Delete බොත්තම් නොපෙනේ නම්, අදාළ නිලධාරියාගේ තනතුර (DESIGNATION) ඔබේ Subject Officer Scope තුළ ඇත්දැයි System Admin හරහා තහවුරු කර ගන්න.',
      ],
      steps: [],
    },
  ],
};
