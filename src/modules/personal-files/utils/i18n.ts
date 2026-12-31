import { RoleType, StaffColumnKey, TrilingualLang } from '../types/staff';

export interface UiStrings {
  appTitle: string;
  liveGoogleSheets: string;
  sandboxPreview: string;
  nav: {
    my_profile: string;
    registry: string;
    hr_alerts: string;
    tsv_sync: string;
    role_admin: string;
    deploy_ideas: string;
    super_vault: string;
  };
  common: {
    password: string;
    changePassword: string;
    exit: string;
    signOut: string;
    refresh: string;
    cancel: string;
    close: string;
    save: string;
    add: string;
    edit: string;
    delete: string;
    search: string;
    all: string;
    clearFilters: string;
    loading: string;
    openMenu: string;
    workspace: string;
    noData: string;
    lightMode: string;
    darkMode: string;
    themeToggle: string;
  };
  noProfileFoundTitle: string;
  noProfileFoundDesc: string;
  superVault: {
    title: string;
    desc: string;
    totalFiles: string;
    backendMode: string;
    visibilityShield: string;
    hiddenValue: string;
  };
  dashboard: {
    titleAll: string;
    titleScoped: string;
    subtitleAll: (roleLabel: string) => string;
    subtitleScoped: (scopeText: string) => string;
    showCharts: string;
    hideCharts: string;
    kpiTotalOfficers: string;
    kpiScopedOfficers: string;
    kpiDesignations: string;
    kpiBranches: string;
    kpiPermanent: string;
    kpiBranchRecorded: (assigned: number, total: number) => string;
    byDesignationTitle: string;
    byDesignationSub: (shown: number, total: number) => string;
    byBranchTitle: string;
    byBranchSub: (namedCount: number, unassignedCount: number) => string;
    top8: string;
    top12: string;
    showAll: string;
    showUnassigned: string;
    namedOnly: string;
    unassignedLabel: string;
    unspecifiedDesig: string;
    officersUnit: string;
    clickToFilterHint: string;
    activeFilterPrefix: string;
    clearChartFilter: string;
    noBranchDataHint: string;
    noChartData: string;
    openInRegistry: string;
  };
  registry: {
    title: string;
    subtitleScope: string;
    subtitleCount: (shown: number, total: number) => string;
    printRegister: string;
    addNewOfficer: string;
    searchPlaceholder: string;
    allDesignations: (count: number) => string;
    allDivisions: (count: number) => string;
    colStaffFile: string;
    colOfficerName: string;
    colDesigDivision: string;
    colNic: string;
    colPhoneStatus: string;
    colActions: string;
    emptyFilterTitle: string;
    emptyListTitle: string;
    emptyFilterDesc: (total: number) => string;
    emptyListDesc: string;
    viewFileTooltip: string;
    editRecordTooltip: string;
    copyRowTooltip: string;
    callTooltip: string;
    whatsappTooltip: string;
  };
  dossier: {
    backToRegistry: string;
    call: string;
    whatsapp: string;
    copySheetRow: string;
    copiedRow: string;
    editFile: string;
    printPersonalFile: string;
    nextIncrement: string;
    retirementAge60: string;
    wopNumber: string;
    qrVerify: string;
    appointmentNo: string;
    phoneWhatsapp: string;
    ebExams: string;
    address: string;
    remarks: string;
    milestonesHeading: string;
    milestoneLabels: {
      dob: string;
      firstApp: string;
      joinedOffice: string;
      probation: string;
      confirmation: string;
      grade3App: string;
      grade3Eb: string;
      secondLang: string;
      grade2App: string;
      grade2Eb: string;
      grade1App: string;
      grade1Eb: string;
      supraApp: string;
      lastInc: string;
    };
    sec1Title: string;
    sec1Empty: string;
    sec1Cols: [string, string, string, string, string, string];
    sec2Title: string;
    sec2Empty: string;
    sec2Cols: [string, string, string, string, string];
    sec3Title: string;
    sec3Empty: string;
    sec3Cols: [string, string, string, string, string];
    sec4Title: string;
    sec4Empty: string;
    sec4Cols: [string, string, string, string, string, string];
    sec5Title: string;
    sec6Title: string;
    attachDriveLink: string;
    docTitle: string;
    docCategory: string;
    docUrl: string;
    saveLink: string;
    noDocs: string;
    openDrive: string;
    docDeleteSubjectOnlyHint: string;
    subjectOfficerTitle: string;
    subjectOfficerDesc: string;
    loadingSubjectOfficers: string;
    noSubjectOfficerAssigned: string;
    noPhoneRecorded: string;
    signPrepared: string;
    signChecked: string;
    signHead: string;
  };
  editor: {
    addTitle: string;
    editTitle: (name: string) => string;
    subtitle: string;
    tabs: {
      basic: string;
      service: string;
      trilingual: string;
      career: string;
      family: string;
      extra: string;
    };
    saveButton: string;
    savingButton: string;
    selectAssignedDesig: string;
    addPost: string;
    addQualification: string;
    addWorkplace: string;
    addFamilyMember: string;
    familyHint: string;
    secPosts: string;
    secEdu: string;
    secWorkplaces: string;
    secFamily: string;
    notDependent: string;
    dependent: string;
    secondLangPassDateOption: string;
    secondLangNotApplicable: string;
    secondLangExemptHint: string;
  };
  roles: {
    title: string;
    subtitle: string;
    matrixTitle: (shown: number, total: number) => string;
    searchPlaceholder: string;
    allRolesFilter: string;
    superAdminActive: string;
    loadingUsers: string;
    noUsersMatch: string;
    colOfficerNic: string;
    colDesignation: string;
    colAssignedRoles: string;
    colSubjectScope: string;
    colActions: string;
    noDesigAssigned: string;
    editRolesBtn: string;
    resetPassBtn: string;
    resetPassTooltip: string;
    modalTitle: (name: string, nic: string) => string;
    modalSubtitle: string;
    roleCards: Record<RoleType, { title: string; desc: string }>;
    assignDesigsLabel: string;
    allDesigsOption: string;
    customDesigPlaceholder: string;
    saveRoleBtn: string;
    savingRoleBtn: string;
    transferTitle: string;
    transferDesc: string;
    transferSearchPlaceholder: string;
    selectSuccessor: string;
    initiateTransferBtn: string;
    confirmHandoverTitle: (nic: string, willDemote: boolean) => string;
    confirmHandoverBtn: string;
    commonPassTitle: string;
    commonPassDesc: string;
    commonPassPlaceholder: string;
    updateCommonPassBtn: string;
    auditTitle: (count: number) => string;
    noAuditLogs: string;
    auditCols: [string, string, string, string];
  };
  hrAlerts: {
    title: string;
    subtitle: string;
    overdue: string;
    dueSoon: string;
    copyDigest: string;
    copiedDigest: string;
    tabs: {
      ALL: string;
      increment: string;
      retirement: string;
      probation: string;
      second_language: string;
    };
    triggerHint: string;
    noAlertsTitle: string;
    noAlertsDesc: string;
    cols: [string, string, string, string, string];
    openFileBtn: string;
  };
  tsvSync: {
    title: string;
    subtitle: (modeLabel: string, count: number) => string;
    copyAllNoHeader: string;
    copied: string;
    downloadTsv: string;
    pasteBoxTitle: string;
    pasteBoxHint: (cols: number) => string;
    pastePlaceholder: string;
    openRegistryBtn: string;
    detectedRows: (count: number) => string;
    matchedByHeaders: string;
    matchedByPosition: string;
    syncBtn: (count: number) => string;
    syncingBtn: string;
    schemaTitle: string;
  };
  changePass: {
    forcedTitle: string;
    normalTitle: string;
    forcedBanner: string;
    currentPassLabel: string;
    newPassLabel: string;
    confirmPassLabel: string;
    saveBtn: string;
    savingBtn: string;
  };
  deploy: {
    title: string;
    subtitle: string;
    connectionTitle: string;
    activeMode: string;
    saveConnectBtn: string;
    guideTitle: string;
    copyCodeBtn: string;
    copiedCodeBtn: string;
    ideasTitle: string;
  };
}

const SI: UiStrings = {
  appTitle: 'මාතර ප්‍රා.ලේ. · PFMS',
  liveGoogleSheets: 'සජීවී Google Sheets',
  sandboxPreview: 'පෙරදසුන් ප්‍රකාරය (Sandbox)',
  nav: {
    my_profile: 'මගේ පුද්ගලික ලිපිගොනුව',
    registry: 'නිලධාරී ලේඛනය',
    hr_alerts: 'මානව සම්පත් ඇඟවීම්',
    tsv_sync: 'Sheets දත්ත හුවමාරුව',
    role_admin: 'භූමිකා සහ ස්ථාන මාරු',
    deploy_ideas: 'පද්ධති සහ Cloud සැකසුම',
    super_vault: 'සුපිරි පරිපාලක පාලනය',
  },
  common: {
    password: 'මුරපදය',
    changePassword: 'මුරපදය වෙනස් කරන්න',
    exit: 'පිටවන්න',
    signOut: 'පද්ධතියෙන් පිටවන්න',
    refresh: 'යාවත්කාලීන කරන්න',
    cancel: 'අවලංගු කරන්න',
    close: 'වසන්න',
    save: 'සුරකින්න',
    add: 'එක් කරන්න',
    edit: 'සංස්කරණය',
    delete: 'මකන්න',
    search: 'සොයන්න',
    all: 'සියල්ල',
    clearFilters: 'පෙරහන් ඉවත් කරන්න',
    loading: 'පූරණය වෙමින් පවතී...',
    openMenu: 'මෙනුව විවෘත කරන්න',
    workspace: 'වැඩබිම',
    noData: 'දත්ත නොමැත',
    lightMode: 'ආලෝක ප්‍රකාරය',
    darkMode: 'අඳුරු ප්‍රකාරය',
    themeToggle: 'තේමාව මාරු කරන්න',
  },
  noProfileFoundTitle: 'පුද්ගලික ලිපිගොනු වාර්තාවක් හමු නොවීය',
  noProfileFoundDesc:
    'ඔබේ පිවිසුම් ගිණුම සක්‍රීයයි. නමුත් staff Registar ටැබයේ ඔබේ NIC අංකයට ගැලපෙන නිලධාරී පේළියක් තවම ඇතුළත් කර නොමැත.',
  superVault: {
    title: 'සැඟවුණු Super Admin පාලන පුවරුව',
    desc: 'මෙම Super Admin ගිණුම System Admin ඇතුළු අනෙකුත් සියලුම නිලධාරීන්ගෙන් සහ Audit ලොග් වලින් සම්පූර්ණයෙන්ම සඟවා ඇත. සමස්ත වාර්තා පරීක්ෂාව සහ System Admin ස්ථාන මාරු අධීක්ෂණය මෙමගින් සිදු කළ හැක.',
    totalFiles: 'මුළු නිලධාරී ලිපිගොනු',
    backendMode: 'දත්ත ගබඩා ක්‍රමය',
    visibilityShield: 'ආරක්ෂණ ආවරණය',
    hiddenValue: 'SysAdmin ට නොපෙනේ',
  },
  dashboard: {
    titleAll: 'මුළු නිලධාරී සංඛ්‍යාලේඛන පුවරුව',
    titleScoped: 'අංශ / විෂය නිලධාරී සංඛ්‍යාලේඛන පුවරුව',
    subtitleAll: (roleLabel) => `${roleLabel} · මාතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ සමස්ත නිලධාරී තොරතුරු`,
    subtitleScoped: (scopeText) => `ඔබට අදාළ අංශය / විෂය පථය: ${scopeText}`,
    showCharts: 'ප්‍රස්තාර පෙන්වන්න',
    hideCharts: 'ප්‍රස්තාර හකුළන්න',
    kpiTotalOfficers: 'මුළු නිලධාරී සංඛ්‍යාව',
    kpiScopedOfficers: 'ඔබට අදාළ නිලධාරීන්',
    kpiDesignations: 'තනතුරු වර්ග ගණන',
    kpiBranches: 'සක්‍රීය අංශ (Branches)',
    kpiPermanent: 'ස්ථිර සේවා නිලධාරීන්',
    kpiBranchRecorded: (assigned, total) => `${total} න් ${assigned} කට අංශය සටහන් කර ඇත`,
    byDesignationTitle: 'තනතුර අනුව නිලධාරී සංඛ්‍යාව',
    byDesignationSub: (shown, total) => `තනතුරු ${total} කින් ${shown} ක් පෙන්වයි`,
    byBranchTitle: 'අංශය (Branch) අනුව නිලධාරී සංඛ්‍යාව',
    byBranchSub: (namedCount, unassignedCount) => `නම් කළ අංශ ${namedCount} · අංශය සටහන් නොකළ ${unassignedCount}`,
    top8: 'ප්‍රධාන 8',
    top12: 'ප්‍රධාන 12',
    showAll: 'සියල්ල',
    showUnassigned: 'සටහන් නොකළ අයද පෙන්වන්න',
    namedOnly: 'නම් කළ අංශ පමණක්',
    unassignedLabel: 'අංශය සඳහන් නොකළ',
    unspecifiedDesig: 'තනතුර සඳහන් නොකළ',
    officersUnit: 'දෙනෙකි',
    clickToFilterHint: 'ලේඛනය පෙරහන් කිරීමට තීරුව මත ක්ලික් කරන්න',
    activeFilterPrefix: 'තෝරාගත් පෙරහන:',
    clearChartFilter: 'පෙරහන ඉවත් කරන්න',
    noBranchDataHint: 'තෝරාගත් නිලධාරීන් සඳහා අංශ නාම (Division) තවම සටහන් කර නොමැත.',
    noChartData: 'ප්‍රස්තාර ගත කිරීමට නිලධාරී දත්ත නොමැත.',
    openInRegistry: 'ලේඛනයේ බලන්න',
  },
  registry: {
    title: 'නිලධාරී පුද්ගලික ලිපිගොනු ලේඛනය',
    subtitleScope: 'ඔබට අදාළ අංශය / විෂය පථය:',
    subtitleCount: (shown, total) => `නිලධාරී ලිපිගොනු ${total} කින් ${shown} ක් පෙන්වයි`,
    printRegister: 'ලේඛනය මුද්‍රණය',
    addNewOfficer: 'නව නිලධාරියෙකු එක් කරන්න',
    searchPlaceholder: 'නම, NIC අංකය, Staff ID, ලිපිගොනු අංකය හෝ තනතුර අනුව සොයන්න...',
    allDesignations: (count) => `සියලු තනතුරු (${count})`,
    allDivisions: (count) => `සියලු අංශ (${count})`,
    colStaffFile: 'Staff ID / ලිපිගොනු අංකය',
    colOfficerName: 'නිලධාරියාගේ නම',
    colDesigDivision: 'තනතුර සහ අංශය',
    colNic: 'NIC අංකය',
    colPhoneStatus: 'දුරකථන / තත්ත්වය',
    colActions: 'ක්‍රියා',
    emptyFilterTitle: 'ඔබේ සෙවුමට ගැලපෙන ලිපිගොනු හමු නොවීය.',
    emptyListTitle: 'නිලධාරී ලේඛනයේ තවමත් වාර්තා නොමැත.',
    emptyFilterDesc: (total) => `මුළු වාර්තා ${total} ක් පෙරහන් (filters) මගින් සැඟවී ඇත.`,
    emptyListDesc: 'Google Sheet හි "staff Registar" ටැබයේ දත්ත තිබේදැයි පරීක්ෂා කරන්න හෝ Sheets Copy-Paste මගින් ඇතුළත් කරන්න.',
    viewFileTooltip: 'සම්පූර්ණ ලිපිගොනුව බලන්න',
    editRecordTooltip: 'තොරතුරු සංස්කරණය කරන්න',
    copyRowTooltip: 'Google Sheet පේළියක් ලෙස Copy කරන්න',
    callTooltip: 'දුරකථන ඇමතුමක් ගන්න',
    whatsappTooltip: 'WhatsApp පණිවිඩයක් යවන්න',
  },
  dossier: {
    backToRegistry: 'ලේඛනයට ආපසු',
    call: 'ඇමතුමක්',
    whatsapp: 'WhatsApp',
    copySheetRow: 'Sheet පේළිය Copy',
    copiedRow: 'Copy විය',
    editFile: 'ලිපිගොනුව සංස්කරණය',
    printPersonalFile: 'ලිපිගොනුව මුද්‍රණය',
    nextIncrement: 'මීළඟ වැටුප් වර්ධක දිනය',
    retirementAge60: 'විශ්‍රාම දිනය (වයස 60)',
    wopNumber: 'වැන්දඹු හා අනත්දරු අංකය',
    qrVerify: 'QR සත්‍යාපනය',
    appointmentNo: 'පත්වීම් අංකය',
    phoneWhatsapp: 'දුරකථන / WhatsApp අංක',
    ebExams: 'සමත් වූ කඩඉම් විභාග',
    address: 'පදිංචි ලිපිනය',
    remarks: 'විශේෂ සටහන්',
    milestonesHeading: 'සේවා කාලසටහන සහ ශ්‍රේණි ප්‍රගතිය',
    milestoneLabels: {
      dob: 'උපන් දිනය',
      firstApp: 'පළමු පත්වීම් දිනය',
      joinedOffice: 'කාර්යාලයට එක්වූ දිනය',
      probation: 'පරිවාස කාලසීමාව',
      confirmation: 'තනතුර ස්ථිර කළ දිනය',
      grade3App: 'III ශ්‍රේණියේ පත්වීම් දිනය',
      grade3Eb: 'III ශ්‍රේණියේ EB සමත් දිනය',
      secondLang: 'දෙවන භාෂාව සමත් දිනය',
      grade2App: 'II ශ්‍රේණියේ පත්වීම් දිනය',
      grade2Eb: 'II ශ්‍රේණියේ EB සමත් දිනය',
      grade1App: 'I ශ්‍රේණියේ පත්වීම් දිනය',
      grade1Eb: 'I ශ්‍රේණියේ EB සමත් දිනය',
      supraApp: 'අධි ශ්‍රේණියේ පත්වීම් දිනය',
      lastInc: 'අවසන් වැටුප් වර්ධක දිනය',
    },
    sec1Title: '01. පෙර රාජ්‍ය සේවා තනතුරු',
    sec1Empty: 'පෙර රාජ්‍ය සේවා තනතුරු ඇතුළත් කර නොමැත.',
    sec1Cols: ['තනතුර', 'දෙපාර්තමේන්තුව / ආයතනය', 'ශ්‍රේණිය', 'සිට', 'දක්වා', 'සටහන්'],
    sec2Title: '02. අධ්‍යාපනික සුදුසුකම්',
    sec2Empty: 'අධ්‍යාපනික සුදුසුකම් ඇතුළත් කර නොමැත.',
    sec2Cols: ['සුදුසුකම / උපාධිය', 'ආයතනය', 'විෂය ධාරාව', 'වර්ෂය', 'ශ්‍රේණිය / ප්‍රතිඵලය'],
    sec3Title: '03. පෙර සේවා ස්ථාන',
    sec3Empty: 'පෙර සේවා ස්ථාන ඇතුළත් කර නොමැත.',
    sec3Cols: ['සේවා ස්ථානය', 'තනතුර', 'සිට', 'දක්වා', 'කාලසීමාව'],
    sec4Title: '04. පවුලේ තොරතුරු',
    sec4Empty: 'පවුලේ තොරතුරු ඇතුළත් කර නොමැත.',
    sec4Cols: ['නම', 'ඥාතිත්වය', 'NIC / උපන් දිනය', 'රැකියාව', 'දුරකථන අංකය', 'යැපෙන්නෙක්ද'],
    sec5Title: '05. ස්කෑන් කළ ලිපිගොනු (Google Drive සබැඳි)',
    sec6Title: '06. අමතර Google Sheet තොරතුරු',
    attachDriveLink: 'Drive සබැඳියක් එක් කරන්න',
    docTitle: 'ලේඛනයේ නම',
    docCategory: 'වර්ගය',
    docUrl: 'Google Drive සබැඳිය (URL)',
    saveLink: 'සබැඳිය සුරකින්න',
    noDocs: 'ස්කෑන් කළ Google Drive ලේඛන තවම සම්බන්ධ කර නොමැත.',
    openDrive: 'Drive විවෘත කරන්න',
    docDeleteSubjectOnlyHint: 'ඔබට Google Drive ලේඛන සබැඳි එක් කළ හැකිය. එක් කළ ලේඛන මකා දැමීමට හැක්කේ අදාළ විෂය නිලධාරියාට පමණි.',
    subjectOfficerTitle: 'ඔබේ විෂය නිලධාරී සම්බන්ධතා',
    subjectOfficerDesc: 'ලිපිගොනු සංශෝධන හෝ විමසීම් සඳහා අදාළ විෂය නිලධාරියාට සෘජුවම අමතන්න හෝ WhatsApp පණිවිඩයක් යවන්න.',
    loadingSubjectOfficers: 'විෂය නිලධාරී තොරතුරු පූරණය වෙමින් පවතී...',
    noSubjectOfficerAssigned: 'ඔබේ තනතුර සඳහා විෂය නිලධාරියෙකු තවමත් පවරා නොමැත.',
    noPhoneRecorded: 'දුරකථන අංකය සටහන් කර නොමැත',
    signPrepared: 'සකස් කළේ (විෂය නිලධාරී)',
    signChecked: 'පරීක්ෂා කළේ (පරිපාලන නිලධාරී)',
    signHead: 'ප්‍රාදේශීය ලේකම් — මාතර',
  },
  editor: {
    addTitle: 'නව නිලධාරියෙකු ඇතුළත් කරන්න',
    editTitle: (name) => `පුද්ගලික ලිපිගොනුව සංස්කරණය · ${name}`,
    subtitle: 'Google Sheet හි "staff Registar" ටැබයේ තීරු 45 සමඟම සෘජුවම සමමුහුර්ත වේ',
    tabs: {
      basic: '01. අනන්‍යතාව සහ සම්බන්ධතා',
      service: '02. සේවා සහ ශ්‍රේණි',
      trilingual: '03. දෙමළ සහ ඉංග්‍රීසි',
      career: '04. සේවා ඉතිහාසය හා අධ්‍යාපනය',
      family: '05. පවුලේ තොරතුරු',
      extra: '06. අමතර තීරු',
    },
    saveButton: 'පුද්ගලික ලිපිගොනුව සුරකින්න',
    savingButton: 'Google Sheet වෙත සුරැකෙමින් පවතී...',
    selectAssignedDesig: 'ඔබට වෙන් කළ තනතුර තෝරන්න',
    addPost: 'තනතුරක් එක් කරන්න',
    addQualification: 'සුදුසුකමක් එක් කරන්න',
    addWorkplace: 'සේවා ස්ථානයක් එක් කරන්න',
    addFamilyMember: 'පවුලේ සාමාජිකයෙකු එක් කරන්න',
    familyHint: 'කලත්‍රයා, දරුවන් හෝ යැපෙන්නන් ඇතුළත් කිරීමට "පවුලේ සාමාජිකයෙකු එක් කරන්න" ක්ලික් කරන්න.',
    secPosts: 'පෙර රාජ්‍ය සේවා තනතුරු',
    secEdu: 'අධ්‍යාපනික සුදුසුකම්',
    secWorkplaces: 'පෙර සේවා ස්ථාන',
    secFamily: 'පවුලේ තොරතුරු',
    notDependent: 'යැපෙන්නෙකු නොවේ',
    dependent: 'යැපෙන්නෙකි',
    secondLangPassDateOption: 'සමත් දිනය / පොරොත්තු',
    secondLangNotApplicable: 'අදාළ නොවේ',
    secondLangExemptHint: 'දෙවන භාෂාව අදාළ නොවන බැවින් HR ඇඟවීම් ඉවත් වේ.',
  },
  roles: {
    title: 'භූමිකා සහ පරිපාලන පාලනය',
    subtitle:
      'විෂය නිලධාරීන්ට අදාළ තනතුරු වෙන් කිරීම, පරිපාලන නිලධාරීන් පත් කිරීම, නිලධාරියෙකුට භූමිකා කිහිපයක් ලබාදීම සහ ස්ථාන මාරු වීමේදී System Admin බලය පැවරීම.',
    matrixTitle: (shown, total) => `නිලධාරී ප්‍රවේශ සහ භූමිකා වගුව (${shown} / ${total})`,
    searchPlaceholder: 'නිලධාරියාගේ නම, NIC අංකය, Staff ID හෝ තනතුර අනුව සොයන්න...',
    allRolesFilter: 'සියලුම භූමිකා',
    superAdminActive: 'Super Admin පාලනය සක්‍රීයයි',
    loadingUsers: 'නිලධාරී ගිණුම් පූරණය වෙමින් පවතී...',
    noUsersMatch: 'ඔබේ සෙවුමට ගැලපෙන නිලධාරීන් හමු නොවීය.',
    colOfficerNic: 'නිලධාරියා සහ NIC අංකය',
    colDesignation: 'තනතුර',
    colAssignedRoles: 'පවරා ඇති භූමිකා',
    colSubjectScope: 'විෂය නිලධාරී තනතුරු පරාසය',
    colActions: 'ක්‍රියා',
    noDesigAssigned: 'තනතුරක් වෙන් කර නැත',
    editRolesBtn: 'භූමිකා සකසන්න',
    resetPassBtn: 'මුරපදය යළි සකසන්න',
    resetPassTooltip: 'ආයතනයේ පොදු මුරපදයට (Common Password) යළි සකසන්න',
    modalTitle: (name, nic) => `භූමිකා පැවරීම · ${name} (${nic})`,
    modalSubtitle: 'එක් නිලධාරියෙකුට භූමිකා කිහිපයක් ලබා දිය හැක. විෂය නිලධාරීන්ට පාලනය කළ හැක්කේ පහත තෝරන තනතුරු පමණි.',
    roleCards: {
      OFFICER: {
        title: 'කාර්යාල නිලධාරී',
        desc: 'තමන්ගේ පුද්ගලික ලිපිගොනුව බැලීම සහ මුද්‍රණය (සැමවිටම සක්‍රීයයි)',
      },
      SECTION_HEAD: {
        title: 'අංශ ප්‍රධානී (Section Head)',
        desc: 'තමන්ට වෙන් කළ අංශයේ නිලධාරීන්ගේ ලිපිගොනු අධීක්ෂණය හා කළමනාකරණය',
      },
      SUBJECT_OFFICER: {
        title: 'විෂය නිලධාරී (Subject Officer)',
        desc: 'තමන්ට වෙන් කළ තනතුරුවල නිලධාරීන්ගේ දත්ත පමණක් කළමනාකරණය',
      },
      ADMIN_VIEWER: {
        title: 'පරිපාලන නිලධාරී',
        desc: 'සියලුම නිලධාරීන්ගේ ලිපිගොනු බැලීම සහ මුද්‍රණය කිරීමේ බලය',
      },
      SYSTEM_ADMIN: {
        title: 'පද්ධති පරිපාලක (System Admin)',
        desc: 'සම්පූර්ණ පරිපාලන, භූමිකා පැවරීම් සහ පොදු මුරපද පාලනය',
      },
      SUPER_ADMIN: {
        title: 'Super Admin',
        desc: 'සැඟවුණු ඉහළම පරිපාලන ගිණුම',
      },
    },
    assignDesigsLabel: 'මෙම විෂය නිලධාරියාට වෙන් කළ තනතුරු තෝරන්න:',
    allDesigsOption: 'සියලුම තනතුරු (*)',
    customDesigPlaceholder: 'වෙනත් තනතුරක් අතින් එක් කරන්න...',
    saveRoleBtn: 'භූමිකා සුරකින්න',
    savingRoleBtn: 'සුරැකෙමින් පවතී...',
    transferTitle: 'System Admin ස්ථාන මාරු භාරදීම',
    transferDesc:
      'වත්මන් System Admin ස්ථාන මාරු වී යන විට නව නිලධාරියා පහතින් තෝරා බලය පවරන්න. එවිට ඔබේ ගිණුම ස්වයංක්‍රීයව සාමාන්‍ය කාර්යාල නිලධාරී (Officer) ගිණුමක් බවට පත් වේ.',
    transferSearchPlaceholder: 'අනුප්‍රාප්තික නිලධාරියා නම හෝ NIC අංකයෙන් සොයන්න...',
    selectSuccessor: 'අනුප්‍රාප්තික නිලධාරියා තෝරන්න...',
    initiateTransferBtn: 'System Admin භාරදීම අරඹන්න',
    confirmHandoverTitle: (nic, willDemote) =>
      `${nic} වෙත System Admin බලය පැවරීම තහවුරු කරනවාද? ${willDemote ? 'ඔබේ ගිණුම වහාම සාමාන්‍ය නිලධාරියෙකු බවට පත් වී පද්ධතියෙන් පිටවනු ඇත.' : ''}`,
    confirmHandoverBtn: 'භාරදීම තහවුරු කරන්න',
    commonPassTitle: 'කාර්යාලයේ පොදු ආරම්භක මුරපදය (Common Password)',
    commonPassDesc:
      'නව නිලධාරීන් සහ මුරපදය Reset කළ නිලධාරීන් මෙම පොදු මුරපදයෙන් ඇතුළු වී වහාම තමන්ගේම මුරපදයක් සකසා ගත යුතුය.',
    commonPassPlaceholder: 'නව පොදු මුරපදය ඇතුළත් කරන්න (අවම අකුරු 4)',
    updateCommonPassBtn: 'පොදු මුරපදය යාවත්කාලීන කරන්න',
    auditTitle: (count) => `මෑත පරිපාලන ක්‍රියාකාරකම් වාර්තාව (${count})`,
    noAuditLogs: 'තවමත් පරිපාලන සටහන් වාර්තා වී නොමැත.',
    auditCols: ['දිනය සහ වේලාව', 'ක්‍රියා කළ නිලධාරියා', 'ක්‍රියාව', 'විස්තරය'],
  },
  hrAlerts: {
    title: 'ස්මාර්ට් මානව සම්පත් ඇඟවීම්',
    subtitle: 'වාර්ෂික වැටුප් වර්ධක, වයස අවුරුදු 60 විශ්‍රාම දින, පරිවාස කාලසීමා සහ දෙවන භාෂා අවශ්‍යතා ස්වයංක්‍රීයව නිරීක්ෂණය කෙරේ.',
    overdue: 'කල් ඉකුත් වූ',
    dueSoon: 'ළඟදීම යෙදෙන',
    copyDigest: 'WhatsApp / Email සාරාංශය Copy කරන්න',
    copiedDigest: 'සාරාංශය Copy විය',
    tabs: {
      ALL: 'සියලු ඇඟවීම්',
      increment: 'වැටුප් වර්ධක',
      retirement: 'විශ්‍රාම දින',
      probation: 'පරිවාස කාලය',
      second_language: 'දෙවන භාෂාව',
    },
    triggerHint: 'සතිපතා ස්වයංක්‍රීය Email සේවාව Code.gs → sendWeeklyHrDigest() හි සූදානම් කර ඇත',
    noAlertsTitle: 'මෙම අංශය යටතේ පොරොත්තු HR ඇඟවීම් නොමැත.',
    noAlertsDesc: 'ඔබේ විෂය පථය තුළ සියලුම වැටුප් වර්ධක සහ පරිවාස දිනයන් යාවත්කාලීනයි.',
    cols: ['තත්ත්වය සහ කාරණය', 'නිලධාරියා', 'නියමිත දිනය', 'විස්තරය', 'ක්‍රියාව'],
    openFileBtn: 'ලිපිගොනුව විවෘත කරන්න',
  },
  tsvSync: {
    title: 'Google Sheets Copy-Paste දත්ත හුවමාරුව',
    subtitle: (modeLabel, count) =>
      `${modeLabel} · දැනට පූරණය වූ වාර්තා: ${count}. ඔබේ "staff Registar" ටැබයේ පේළි ව්‍යුහය වෙනස් නොකර කෙලින්ම Copy කර පහතින් Paste කරන්න.`,
    copyAllNoHeader: 'සියලු පේළි Copy කරන්න (Header රහිත)',
    copied: 'Copy විය',
    downloadTsv: 'TSV උපස්ථ ගොනුව බාගන්න',
    pasteBoxTitle: 'Google Sheets වෙතින් පේළි Paste කරන්න (Ctrl+V / Cmd+V)',
    pasteBoxHint: (cols) => `නිවැරදි තීරු ${cols} සහ අමතර අනුපිටපත් තීරු සඳහා සහාය දක්වයි`,
    pastePlaceholder: 'ඔබේ Google Sheet හි "staff Registar" ටැබයෙන් පේළි select කර Copy (Ctrl+C) කර මෙහි Paste කරන්න...',
    openRegistryBtn: 'නිලධාරී ලේඛනයේ බලන්න →',
    detectedRows: (count) => `නිලධාරී පේළි ${count} ක් හඳුනාගැනිණි`,
    matchedByHeaders: 'තීරු ශීර්ෂ නාම (Headers) අනුව ගලපන ලදී',
    matchedByPosition: 'තීරු 45 පිළිවෙළ අනුව ගලපන ලදී',
    syncBtn: (count) => `වාර්තා ${count} ක් Sync කරන්න`,
    syncingBtn: 'ඇතුළත් වෙමින් පවතී...',
    schemaTitle: 'මෙම පද්ධතිය මගින් ආරක්ෂා කෙරෙන තීරු 45 පිළිවෙළ',
  },
  changePass: {
    forcedTitle: 'පළමු පිවිසුම: නව මුරපදය සකසන්න',
    normalTitle: 'මුරපදය වෙනස් කරන්න',
    forcedBanner: 'ඔබ ආයතනයේ පොදු මුරපදයෙන් පිවිස ඇත. ආරක්ෂාව සඳහා ඔබේ පෞද්ගලික මුරපදයක් සකසා ඉදිරියට යන්න.',
    currentPassLabel: 'වත්මන් / පොදු මුරපදය',
    newPassLabel: 'නව පෞද්ගලික මුරපදය (අවම අකුරු 6)',
    confirmPassLabel: 'නව මුරපදය තහවුරු කරන්න',
    saveBtn: 'නව මුරපදය සුරකින්න',
    savingBtn: 'යාවත්කාලීන වෙමින් පවතී...',
  },
  deploy: {
    title: 'Cloudflare සහ Google Apps Script සැකසුම',
    subtitle: 'Node server එකක් නොමැතිව Cloudflare මත සෘජුවම Google Sheet හා සම්බන්ධ වන ආකාරය.',
    connectionTitle: 'සජීවී Google Apps Script Web App සම්බන්ධතාව',
    activeMode: 'වත්මන් ප්‍රකාරය:',
    saveConnectBtn: 'සුරැක සම්බන්ධ කරන්න',
    guideTitle: 'පියවරෙන් පියවර Deploy කිරීමේ මාර්ගෝපදේශය',
    copyCodeBtn: 'Code.gs Copy කරන්න',
    copiedCodeBtn: 'Code.gs Copy විය',
    ideasTitle: 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලයට ගැලපෙන නව යුගයේ අදහස්',
  },
};

const TA: UiStrings = {
  appTitle: 'மாத்தறை பி.செ. · PFMS',
  liveGoogleSheets: 'நேரடி Google Sheets',
  sandboxPreview: 'மாதிரி முன்னோட்டம்',
  nav: {
    my_profile: 'எனது தனிப்பட்ட கோப்பு',
    registry: 'உத்தியோகத்தர் பதிவேடு',
    hr_alerts: 'HR நினைவூட்டல்கள்',
    tsv_sync: 'Sheets Copy-Paste',
    role_admin: 'பங்குகள் & இடமாற்றம்',
    deploy_ideas: 'GAS & Cloud அமைப்பு',
    super_vault: 'Super Admin கட்டுப்பாடு',
  },
  common: {
    password: 'கடவுச்சொல்',
    changePassword: 'கடவுச்சொல்லை மாற்று',
    exit: 'வெளியேறு',
    signOut: 'வெளியேறு',
    refresh: 'புதுப்பி',
    cancel: 'ரத்து செய்',
    close: 'மூடு',
    save: 'சேமி',
    add: 'சேர்',
    edit: 'திருத்து',
    delete: 'நீக்கு',
    search: 'தேடு',
    all: 'அனைத்தும்',
    clearFilters: 'வடிகட்டிகளை நீக்கு',
    loading: 'ஏற்றப்படுகிறது...',
    openMenu: 'பட்டியலைத் திற',
    workspace: 'பணியிடம்',
    noData: 'தரவு இல்லை',
    lightMode: 'ஒளி பயன்முறை',
    darkMode: 'இருள் பயன்முறை',
    themeToggle: 'தீம் மாற்று',
  },
  noProfileFoundTitle: 'தனிப்பட்ட கோப்பு கிடைக்கவில்லை',
  noProfileFoundDesc:
    'உங்கள் கணக்கு செயலில் உள்ளது, ஆனால் staff Registar தாளில் உங்கள் NIC இலக்கத்திற்குப் பொருத்தமான பதிவு இல்லை.',
  superVault: {
    title: 'மறைக்கப்பட்ட Super Admin கட்டுப்பாட்டுப் பலகம்',
    desc: 'இந்த Super Admin கணக்கு System Admin மற்றும் கணக்காய்வு பதிவுகளிலிருந்து முழுமையாக மறைக்கப்பட்டுள்ளது.',
    totalFiles: 'மொத்த கோப்புகள்',
    backendMode: 'தரவுத்தள முறை',
    visibilityShield: 'பாதுகாப்பு கவசம்',
    hiddenValue: 'SysAdmin-க்குத் தெரியாது',
  },
  dashboard: {
    titleAll: 'மொத்த உத்தியோகத்தர் புள்ளிவிவரப் பலகம்',
    titleScoped: 'பிரிவு / விடய உத்தியோகத்தர் புள்ளிவிவரப் பலகம்',
    subtitleAll: (roleLabel) => `${roleLabel} · மாத்தறை பிரதேச செயலகத்தின் அனைத்து உத்தியோகத்தர்களின் விபரம்`,
    subtitleScoped: (scopeText) => `ஒதுக்கப்பட்ட பிரிவு / வரம்பு: ${scopeText}`,
    showCharts: 'வரைபடங்களைக் காட்டு',
    hideCharts: 'வரைபடங்களை மறை',
    kpiTotalOfficers: 'மொத்த உத்தியோகத்தர்கள்',
    kpiScopedOfficers: 'உங்கள் வரம்பிலுள்ளோர்',
    kpiDesignations: 'பதவி வகைகள்',
    kpiBranches: 'செயலில் உள்ள பிரிவுகள்',
    kpiPermanent: 'நிரந்தர உத்தியோகத்தர்கள்',
    kpiBranchRecorded: (assigned, total) => `${total} பேரில் ${assigned} பேருக்கு பிரிவு பதியப்பட்டுள்ளது`,
    byDesignationTitle: 'பதவி வாரியான உத்தியோகத்தர் எண்ணிக்கை',
    byDesignationSub: (shown, total) => `${total} பதவிகளில் ${shown} காட்டப்படுகின்றன`,
    byBranchTitle: 'பிரிவு (Branch) வாரியான உத்தியோகத்தர் எண்ணிக்கை',
    byBranchSub: (namedCount, unassignedCount) => `பிரிவுகள்: ${namedCount} · பதியப்படாதவை: ${unassignedCount}`,
    top8: 'முதல் 8',
    top12: 'முதல் 12',
    showAll: 'அனைத்தும்',
    showUnassigned: 'பதியப்படாதவர்களையும் காட்டு',
    namedOnly: 'பிரிவு உள்ளவை மட்டும்',
    unassignedLabel: 'பிரிவு குறிப்பிடப்படாதவை',
    unspecifiedDesig: 'பதவி குறிப்பிடப்படாதவை',
    officersUnit: 'பேர்',
    clickToFilterHint: 'கீழே வடிகட்ட நெடுவரிசையைக் கிளிக் செய்க',
    activeFilterPrefix: 'செயலில் உள்ள வடிகட்டி:',
    clearChartFilter: 'வடிகட்டியை நீக்கு',
    noBranchDataHint: 'உத்தியோகத்தர்களுக்கு பிரிவுகள் இன்னும் பதிவு செய்யப்படவில்லை.',
    noChartData: 'காட்டுவதற்கு தரவு இல்லை.',
    openInRegistry: 'பதிவேட்டில் திற',
  },
  registry: {
    title: 'உத்தியோகத்தர் தனிப்பட்ட கோப்பு பதிவேடு',
    subtitleScope: 'ஒதுக்கப்பட்ட பிரிவு / வரம்பு:',
    subtitleCount: (shown, total) => `${total} கோப்புகளில் ${shown} காட்டப்படுகின்றன`,
    printRegister: 'பதிவேட்டை அச்சிடு',
    addNewOfficer: 'புதிய உத்தியோகத்தரை சேர்',
    searchPlaceholder: 'பெயர், NIC, Staff ID, கோப்பு இலக்கம் அல்லது பதவி மூலம் தேடு...',
    allDesignations: (count) => `அனைத்து பதவிகள் (${count})`,
    allDivisions: (count) => `அனைத்து பிரிவுகள் (${count})`,
    colStaffFile: 'Staff ID / கோப்பு இல.',
    colOfficerName: 'உத்தியோகத்தர் பெயர்',
    colDesigDivision: 'பதவி & பிரிவு',
    colNic: 'NIC இலக்கம்',
    colPhoneStatus: 'தொலைபேசி / நிலை',
    colActions: 'செயல்கள்',
    emptyFilterTitle: 'உங்கள் தேடலுக்குப் பொருந்தும் கோப்புகள் இல்லை.',
    emptyListTitle: 'பதிவேட்டில் இன்னும் கோப்புகள் இல்லை.',
    emptyFilterDesc: (total) => `${total} பதிவுகள் வடிகட்டிகளால் மறைக்கப்பட்டுள்ளன.`,
    emptyListDesc: 'Google Sheet "staff Registar" தாளில் தரவு உள்ளதா என சரிபார்க்கவும்.',
    viewFileTooltip: 'முழு கோப்பைப் பார்',
    editRecordTooltip: 'தகவலைத் திருத்து',
    copyRowTooltip: 'Google Sheet வரிசையாக நகலெடு',
    callTooltip: 'தொலைபேசி அழைப்பு',
    whatsappTooltip: 'WhatsApp செய்தி அனுப்பு',
  },
  dossier: {
    backToRegistry: 'பதிவேட்டிற்குத் திரும்பு',
    call: 'அழை',
    whatsapp: 'WhatsApp',
    copySheetRow: 'வரிசை நகலெடு',
    copiedRow: 'நகலெடுக்கப்பட்டது',
    editFile: 'கோப்பைத் திருத்து',
    printPersonalFile: 'கோப்பை அச்சிடு',
    nextIncrement: 'அடுத்த சம்பள உயர்வு',
    retirementAge60: 'ஓய்வு திகதி (வயது 60)',
    wopNumber: 'W&OP இலக்கம்',
    qrVerify: 'QR சரிபார்ப்பு',
    appointmentNo: 'நியமன இலக்கம்',
    phoneWhatsapp: 'தொலைபேசி / WhatsApp',
    ebExams: 'தேர்ச்சி பெற்ற EB பரீட்சைகள்',
    address: 'முகவரி',
    remarks: 'குறிப்புகள்',
    milestonesHeading: 'சேவை மைல்கற்கள் & தர உயர்வு',
    milestoneLabels: {
      dob: 'பிறந்த திகதி',
      firstApp: 'முதல் நியமன திகதி',
      joinedOffice: 'அலுவலகத்தில் சேர்ந்த திகதி',
      probation: 'தகுதிகாண் காலம்',
      confirmation: 'பதவி உறுதிப்படுத்தல்',
      grade3App: 'தரம் III நியமனம்',
      grade3Eb: 'தரம் III EB தேர்ச்சி',
      secondLang: 'இரண்டாம் மொழித் தேர்ச்சி',
      grade2App: 'தரம் II நியமனம்',
      grade2Eb: 'தரம் II EB தேர்ச்சி',
      grade1App: 'தரம் I நியமனம்',
      grade1Eb: 'தரம் I EB தேர்ச்சி',
      supraApp: 'அதிவிசேட தரம் நியமனம்',
      lastInc: 'கடைசி சம்பள உயர்வு',
    },
    sec1Title: '01. முந்தைய அரச சேவை பதவிகள்',
    sec1Empty: 'முந்தைய பதவிகள் பதிவு செய்யப்படவில்லை.',
    sec1Cols: ['பதவி', 'திணைக்களம் / அலுவலகம்', 'தரம்', 'தொடக்கம்', 'முடிவு', 'குறிப்புகள்'],
    sec2Title: '02. கல்வித் தகைமைகள்',
    sec2Empty: 'கல்வித் தகைமைகள் பதிவு செய்யப்படவில்லை.',
    sec2Cols: ['தகைமை / பட்டம்', 'நிறுவனம்', 'துறை', 'ஆண்டு', 'தரம் / பெறுபேறு'],
    sec3Title: '03. முந்தைய பணியிடங்கள்',
    sec3Empty: 'முந்தைய பணியிடங்கள் பதிவு செய்யப்படவில்லை.',
    sec3Cols: ['பணியிடம்', 'பதவி', 'தொடக்கம்', 'முடிவு', 'காலம்'],
    sec4Title: '04. குடும்பத் தகவல்கள்',
    sec4Empty: 'குடும்பத் தகவல்கள் பதிவு செய்யப்படவில்லை.',
    sec4Cols: ['பெயர்', 'உறவு', 'NIC / பிறந்த திகதி', 'தொழில்', 'தொடர்பு இலக்கம்', 'சார்ந்தவர்'],
    sec5Title: '05. ஸ்கேன் செய்யப்பட்ட ஆவணங்கள் (Google Drive)',
    sec6Title: '06. மேலதிக Google Sheet தகவல்கள்',
    attachDriveLink: 'Drive இணைப்பைச் சேர்',
    docTitle: 'ஆவணப் பெயர்',
    docCategory: 'வகை',
    docUrl: 'Google Drive இணைப்பு',
    saveLink: 'இணைப்பை சேமி',
    noDocs: 'Google Drive ஆவணங்கள் இன்னும் இணைக்கப்படவில்லை.',
    openDrive: 'Drive திற',
    docDeleteSubjectOnlyHint: 'நீங்கள் Google Drive ஆவண இணைப்புகளைச் சேர்க்கலாம். இணைக்கப்பட்ட ஆவணங்களை விடய உத்தியோகத்தரால் மட்டுமே நீக்க முடியும்.',
    subjectOfficerTitle: 'உங்கள் விடய உத்தியோகத்தர் தொடர்பு',
    subjectOfficerDesc: 'தனிப்பட்ட கோப்பு விபரங்கள் குறித்து உங்கள் விடய உத்தியோகத்தரை நேரடியாக அழைக்கவும் அல்லது WhatsApp செய்தி அனுப்பவும்.',
    loadingSubjectOfficers: 'விடய உத்தியோகத்தர் விபரங்கள் ஏற்றப்படுகின்றன...',
    noSubjectOfficerAssigned: 'உங்கள் பதவிக்கு இன்னும் விடய உத்தியோகத்தர் ஒதுக்கப்படவில்லை.',
    noPhoneRecorded: 'தொலைபேசி இலக்கம் பதியப்படவில்லை',
    signPrepared: 'தயாரித்தது (விடய உத்தியோகத்தர்)',
    signChecked: 'சரிபார்த்தது (நிருவாக உத்தியோகத்தர்)',
    signHead: 'பிரதேச செயலாளர் — மாத்தறை',
  },
  editor: {
    addTitle: 'புதிய உத்தியோகத்தரைச் சேர்',
    editTitle: (name) => `தனிப்பட்ட கோப்பைத் திருத்து · ${name}`,
    subtitle: 'Google Sheet "staff Registar" தாளின் 45 நிரல்களுடன் நேரடியாக இணைகிறது',
    tabs: {
      basic: '01. அடையாளம் & தொடர்பு',
      service: '02. சேவை & தரங்கள்',
      trilingual: '03. தமிழ் & ஆங்கிலம்',
      career: '04. சேவை வரலாறு & கல்வி',
      family: '05. குடும்பத் தகவல்',
      extra: '06. மேலதிக நிரல்கள்',
    },
    saveButton: 'தனிப்பட்ட கோப்பை சேமி',
    savingButton: 'சேமிக்கப்படுகிறது...',
    selectAssignedDesig: 'ஒதுக்கப்பட்ட பதவியைத் தேர்ந்தெடு',
    addPost: 'பதவி சேர்',
    addQualification: 'தகைமை சேர்',
    addWorkplace: 'பணியிடம் சேர்',
    addFamilyMember: 'குடும்ப உறுப்பினர் சேர்',
    familyHint: 'குடும்ப விபரங்களைச் சேர்க்க மேலுள்ள பொத்தானை அழுத்தவும்.',
    secPosts: 'முந்தைய அரச சேவை பதவிகள்',
    secEdu: 'கல்வித் தகைமைகள்',
    secWorkplaces: 'முந்தைய பணியிடங்கள்',
    secFamily: 'குடும்பத் தகவல்கள்',
    notDependent: 'சார்ந்தவர் அல்ல',
    dependent: 'சார்ந்தவர்',
    secondLangPassDateOption: 'தேர்ச்சித் திகதி / நிலுவையில்',
    secondLangNotApplicable: 'பொருந்தாது',
    secondLangExemptHint: 'இரண்டாம் மொழி பொருந்தாததால் HR எச்சரிக்கை காட்டப்படாது.',
  },
  roles: {
    title: 'பங்குகள் & நிருவாகக் கட்டுப்பாடு',
    subtitle: 'விடய உத்தியோகத்தர்கள், நிருவாக உத்தியோகத்தர்கள் மற்றும் System Admin இடமாற்றங்களை நிர்வகிக்கவும்.',
    matrixTitle: (shown, total) => `உத்தியோகத்தர் அணுகல் & பங்குகள் (${shown} / ${total})`,
    searchPlaceholder: 'பெயர், NIC இலக்கம், Staff ID அல்லது பதவி மூலம் தேடு...',
    allRolesFilter: 'அனைத்து பங்குகள்',
    superAdminActive: 'Super Admin பார்வை செயலில்',
    loadingUsers: 'கணக்குகள் ஏற்றப்படுகின்றன...',
    noUsersMatch: 'பொருத்தமான உத்தியோகத்தர்கள் இல்லை.',
    colOfficerNic: 'உத்தியோகத்தர் & NIC',
    colDesignation: 'பதவி',
    colAssignedRoles: 'ஒதுக்கப்பட்ட பங்குகள்',
    colSubjectScope: 'விடய உத்தியோகத்தர் வரம்பு',
    colActions: 'செயல்கள்',
    noDesigAssigned: 'பதவி ஒதுக்கப்படவில்லை',
    editRolesBtn: 'பங்குகளைத் திருத்து',
    resetPassBtn: 'கடவுச்சொல் மீட்டமை',
    resetPassTooltip: 'பொதுக் கடவுச்சொல்லுக்கு மீட்டமை',
    modalTitle: (name, nic) => `பங்குகளை வழங்கு · ${name} (${nic})`,
    modalSubtitle: 'ஒன்றுக்கு மேற்பட்ட பங்குகளைத் தேர்ந்தெடுக்கலாம்.',
    roleCards: {
      OFFICER: {
        title: 'அலுவலக உத்தியோகத்தர்',
        desc: 'சொந்த தனிப்பட்ட கோப்பைப் பார்த்தல் & அச்சிடுதல்',
      },
      SECTION_HEAD: {
        title: 'பிரிவுத் தலைவர் (Section Head)',
        desc: 'ஒதுக்கப்பட்ட பிரிவின் உத்தியோகத்தர் கோப்புகளை மேற்பார்வையிடுதல்',
      },
      SUBJECT_OFFICER: {
        title: 'விடய உத்தியோகத்தர் (Subject Officer)',
        desc: 'ஒதுக்கப்பட்ட பதவிகளின் கோப்புகளை மட்டும் நிர்வகித்தல்',
      },
      ADMIN_VIEWER: {
        title: 'நிருவாக உத்தியோகத்தர்',
        desc: 'அனைத்து உத்தியோகத்தர் கோப்புகளையும் பார்த்தல் & அச்சிடுதல்',
      },
      SYSTEM_ADMIN: {
        title: 'கணினி நிருவாகி (System Admin)',
        desc: 'முழு நிருவாகம் மற்றும் பங்கு மேலாண்மை',
      },
      SUPER_ADMIN: {
        title: 'Super Admin',
        desc: 'மறைக்கப்பட்ட உயர்மட்ட கணக்கு',
      },
    },
    assignDesigsLabel: 'இந்த விடய உத்தியோகத்தருக்கு ஒதுக்கும் பதவிகள்:',
    allDesigsOption: 'அனைத்து பதவிகள் (*)',
    customDesigPlaceholder: 'வேறு பதவியைச் சேர்...',
    saveRoleBtn: 'பங்குகளை சேமி',
    savingRoleBtn: 'சேமிக்கப்படுகிறது...',
    transferTitle: 'System Admin இடமாற்ற ஒப்படைப்பு',
    transferDesc: 'தற்போதைய System Admin இடமாற்றம் செல்லும்போது புதிய உத்தியோகத்தரைத் தேர்ந்தெடுக்கவும்.',
    transferSearchPlaceholder: 'பெயர் அல்லது NIC மூலம் தேடு...',
    selectSuccessor: 'அடுத்த அதிகாரியைத் தேர்ந்தெடுக்கவும்...',
    initiateTransferBtn: 'இடமாற்றத்தைத் தொடங்கு',
    confirmHandoverTitle: (nic, willDemote) =>
      `${nic}-க்கு System Admin பொறுப்பை வழங்குவதை உறுதிப்படுத்துகிறீர்களா? ${willDemote ? 'உங்கள் கணக்கு சாதாரண உத்தியோகத்தராக மாற்றப்பட்டு வெளியேறும்.' : ''}`,
    confirmHandoverBtn: 'ஒப்படைப்பை உறுதிப்படுத்து',
    commonPassTitle: 'அலுவலக பொதுக் கடவுச்சொல் (Common Password)',
    commonPassDesc: 'புதிய உத்தியோகத்தர்கள் முதன்முறையாக நுழைய இந்தப் பொதுக் கடவுச்சொல்லைப் பயன்படுத்துவர்.',
    commonPassPlaceholder: 'புதிய பொதுக் கடவுச்சொல் (குறைந்தது 4 எழுத்துகள்)',
    updateCommonPassBtn: 'பொதுக் கடவுச்சொல்லைப் புதுப்பி',
    auditTitle: (count) => `சமீபத்திய நிருவாகப் பதிவுகள் (${count})`,
    noAuditLogs: 'நிருவாகப் பதிவுகள் எதுவும் இல்லை.',
    auditCols: ['நேரம்', 'செயல்பட்டவர்', 'செயல்', 'விபரம்'],
  },
  hrAlerts: {
    title: 'ஸ்மார்ட் HR நினைவூட்டல்கள்',
    subtitle: 'சம்பள உயர்வு, வயது 60 ஓய்வு, தகுதிகாண் காலம் மற்றும் இரண்டாம் மொழி கண்காணிப்பு.',
    overdue: 'காலாவதியானவை',
    dueSoon: 'விரைவில்',
    copyDigest: 'WhatsApp / Email சுருக்கம் நகலெடு',
    copiedDigest: 'நகலெடுக்கப்பட்டது',
    tabs: {
      ALL: 'அனைத்து அறிவிப்புகள்',
      increment: 'சம்பள உயர்வு',
      retirement: 'ஓய்வு',
      probation: 'தகுதிகாண் காலம்',
      second_language: 'இரண்டாம் மொழி',
    },
    triggerHint: 'வாராந்த தானியங்கி மின்னஞ்சல் Code.gs → sendWeeklyHrDigest() இல் உள்ளது',
    noAlertsTitle: 'இந்தப் பிரிவில் நிலுவையிலுள்ள அறிவிப்புகள் இல்லை.',
    noAlertsDesc: 'உங்கள் வரம்பிலுள்ள அனைத்து திகதிகளும் புதுப்பித்த நிலையில் உள்ளன.',
    cols: ['நிலை & விபரம்', 'உத்தியோகத்தர்', 'திகதி', 'விளக்கம்', 'செயல்'],
    openFileBtn: 'கோப்பைத் திற',
  },
  tsvSync: {
    title: 'Google Sheets Copy-Paste தரவுப் பரிமாற்றம்',
    subtitle: (modeLabel, count) =>
      `${modeLabel} · ஏற்றப்பட்ட பதிவுகள்: ${count}. உங்கள் "staff Registar" தாளிலிருந்து நேரடியாக நகலெடுத்துக் கீழே ஒட்டவும்.`,
    copyAllNoHeader: 'அனைத்து வரிகளையும் நகலெடு',
    copied: 'நகலெடுக்கப்பட்டது',
    downloadTsv: 'TSV காப்புப் பிரதி பதிவிறக்கு',
    pasteBoxTitle: 'Google Sheets-இலிருந்து வரிகளை ஒட்டவும் (Ctrl+V)',
    pasteBoxHint: (cols) => `${cols} நிரல்களையும் ஆதரிக்கிறது`,
    pastePlaceholder: '"staff Registar" தாளிலிருந்து வரிகளை Copy செய்து இங்கே Paste செய்யவும்...',
    openRegistryBtn: 'பதிவேட்டில் பார் →',
    detectedRows: (count) => `${count} உத்தியோகத்தர் வரிகள் கண்டறியப்பட்டன`,
    matchedByHeaders: 'தலைப்புப் பெயர்கள் மூலம் பொருத்தப்பட்டது',
    matchedByPosition: '45-நிரல் வரிசை மூலம் பொருத்தப்பட்டது',
    syncBtn: (count) => `${count} பதிவுகளை Sync செய்`,
    syncingBtn: 'ஏற்றப்படுகிறது...',
    schemaTitle: 'பாதுகாக்கப்படும் 45-நிரல் கட்டமைப்பு',
  },
  changePass: {
    forcedTitle: 'முதல் உள்நுழைவு: புதிய கடவுச்சொல் அமைக்கவும்',
    normalTitle: 'கடவுச்சொல்லை மாற்று',
    forcedBanner: 'நீங்கள் பொதுக் கடவுச்சொல் மூலம் நுழைந்துள்ளீர்கள். தனிப்பட்ட கடவுச்சொல்லை அமைக்கவும்.',
    currentPassLabel: 'தற்போதைய / பொதுக் கடவுச்சொல்',
    newPassLabel: 'புதிய கடவுச்சொல் (குறைந்தது 6 எழுத்துகள்)',
    confirmPassLabel: 'புதிய கடவுச்சொல்லை உறுதிப்படுத்து',
    saveBtn: 'புதிய கடவுச்சொல்லை சேமி',
    savingBtn: 'புதுப்பிக்கப்படுகிறது...',
  },
  deploy: {
    title: 'Cloudflare & Google Apps Script அமைப்பு',
    subtitle: 'Node சேவையகம் இன்றி Cloudflare மற்றும் Google Sheets-ஐ இணைக்கும் முறை.',
    connectionTitle: 'நேரடி Google Apps Script Web App இணைப்பு',
    activeMode: 'தற்போதைய முறை:',
    saveConnectBtn: 'சேமி & இணை',
    guideTitle: 'படிப்படியான Deployment வழிகாட்டி',
    copyCodeBtn: 'Code.gs நகலெடு',
    copiedCodeBtn: 'நகலெடுக்கப்பட்டது',
    ideasTitle: 'நவீனமயமாக்கல் யோசனைகள்',
  },
};

const EN: UiStrings = {
  appTitle: 'Matara DS · PFMS',
  liveGoogleSheets: 'Google Sheets Live',
  sandboxPreview: 'Sandbox Preview',
  nav: {
    my_profile: 'My Personal File',
    registry: 'Staff Registry',
    hr_alerts: 'Smart HR Alerts',
    tsv_sync: 'Sheets Copy-Paste',
    role_admin: 'Roles & Transfer',
    deploy_ideas: 'GAS & Cloud Setup',
    super_vault: 'Super Admin Console',
  },
  common: {
    password: 'Password',
    changePassword: 'Change Password',
    exit: 'Exit',
    signOut: 'Sign Out',
    refresh: 'Refresh',
    cancel: 'Cancel',
    close: 'Close',
    save: 'Save',
    add: 'Add',
    edit: 'Edit',
    delete: 'Delete',
    search: 'Search',
    all: 'All',
    clearFilters: 'Clear All Filters',
    loading: 'Loading...',
    openMenu: 'Open navigation',
    workspace: 'Workspace',
    noData: 'No data',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    themeToggle: 'Switch Theme',
  },
  noProfileFoundTitle: 'Personal File Record Not Found',
  noProfileFoundDesc:
    'Your login account is active, but no matching row was found in the staff Registar tab for your NIC number yet.',
  superVault: {
    title: 'Hidden Super Admin Governance Console',
    desc: 'This Super Admin account is completely hidden from System Admins, Administrative Officers, and audit queries.',
    totalFiles: 'Total Staff Files',
    backendMode: 'Backend Mode',
    visibilityShield: 'Visibility Shield',
    hiddenValue: 'Hidden from SysAdmin',
  },
  dashboard: {
    titleAll: 'All Office Staff Analytics Dashboard',
    titleScoped: 'Branch / Subject Officer Analytics',
    subtitleAll: (roleLabel) => `${roleLabel} · Complete Matara Divisional Secretariat staff overview`,
    subtitleScoped: (scopeText) => `Assigned Branch / Scope: ${scopeText}`,
    showCharts: 'Show Charts',
    hideCharts: 'Hide Charts',
    kpiTotalOfficers: 'Total Officers',
    kpiScopedOfficers: 'Officers in Scope',
    kpiDesignations: 'Unique Designations',
    kpiBranches: 'Active Branches',
    kpiPermanent: 'Permanent Staff',
    kpiBranchRecorded: (assigned, total) => `${assigned} of ${total} assigned to a branch`,
    byDesignationTitle: 'Officers by Designation',
    byDesignationSub: (shown, total) => `Showing ${shown} of ${total} designations`,
    byBranchTitle: 'Officers by Branch / Division',
    byBranchSub: (namedCount, unassignedCount) => `${namedCount} named branches · ${unassignedCount} unassigned`,
    top8: 'Top 8',
    top12: 'Top 12',
    showAll: 'All',
    showUnassigned: 'Include Unassigned',
    namedOnly: 'Named Branches',
    unassignedLabel: 'Unassigned Branch',
    unspecifiedDesig: 'Unspecified Designation',
    officersUnit: 'officers',
    clickToFilterHint: 'Click any column bar to filter the list below',
    activeFilterPrefix: 'Active filter:',
    clearChartFilter: 'Clear filter',
    noBranchDataHint: 'No branch / division values are recorded yet for these officers.',
    noChartData: 'No officer records available to chart.',
    openInRegistry: 'Open in Registry',
  },
  registry: {
    title: 'Staff Personal File Registry',
    subtitleScope: 'Assigned Branch / Scope:',
    subtitleCount: (shown, total) => `Showing ${shown} of ${total} officer personal files`,
    printRegister: 'Print Register',
    addNewOfficer: 'Add New Officer',
    searchPlaceholder: 'Search by Name, NIC, Staff ID, File No, or Designation...',
    allDesignations: (count) => `All Designations (${count})`,
    allDivisions: (count) => `All Divisions (${count})`,
    colStaffFile: 'Staff ID / File No',
    colOfficerName: 'Officer Name',
    colDesigDivision: 'Designation & Division',
    colNic: 'NIC Number',
    colPhoneStatus: 'Phone / Status',
    colActions: 'Actions',
    emptyFilterTitle: 'No personal files match your current search or filters.',
    emptyListTitle: 'No personal files found in Staff Registry yet.',
    emptyFilterDesc: (total) => `There are ${total} loaded records hidden by filters.`,
    emptyListDesc: 'Make sure your Google Sheet has a "staff Registar" tab with data rows or import via Sheets Copy-Paste.',
    viewFileTooltip: 'View Full Personal File',
    editRecordTooltip: 'Edit Record',
    copyRowTooltip: 'Copy as Google Sheet Row (TSV)',
    callTooltip: 'Call Officer',
    whatsappTooltip: 'Send WhatsApp Message',
  },
  dossier: {
    backToRegistry: 'Back to Registry',
    call: 'Call',
    whatsapp: 'WhatsApp',
    copySheetRow: 'Copy Sheet Row',
    copiedRow: 'Copied Row',
    editFile: 'Edit File',
    printPersonalFile: 'Print Personal File',
    nextIncrement: 'Next Increment Due',
    retirementAge60: 'Retirement (Age 60)',
    wopNumber: 'W&OP Number',
    qrVerify: 'QR Verify',
    appointmentNo: 'Appointment Number',
    phoneWhatsapp: 'Phone / WhatsApp',
    ebExams: 'Efficiency Bar Exams',
    address: 'Residential Address',
    remarks: 'Remarks',
    milestonesHeading: 'Service Milestones & Grade Progression',
    milestoneLabels: {
      dob: 'Date of Birth',
      firstApp: 'First Appointment',
      joinedOffice: 'Joined Matara DS',
      probation: 'Probation Period',
      confirmation: 'Post Confirmation',
      grade3App: 'Grade III Appointment',
      grade3Eb: 'Grade III EB Pass',
      secondLang: 'Second Language',
      grade2App: 'Grade II Appointment',
      grade2Eb: 'Grade II EB Pass',
      grade1App: 'Grade I Appointment',
      grade1Eb: 'Grade I EB Pass',
      supraApp: 'Supra Grade Appointment',
      lastInc: 'Last Increment',
    },
    sec1Title: '01. Previous Public Service Posts',
    sec1Empty: 'No previous public service posts recorded.',
    sec1Cols: ['Post / Designation', 'Department / Office', 'Grade', 'From', 'To', 'Remarks'],
    sec2Title: '02. Educational Qualifications',
    sec2Empty: 'No educational qualifications recorded.',
    sec2Cols: ['Qualification / Degree', 'Institution', 'Stream / Subject', 'Year', 'Grade / Result'],
    sec3Title: '03. Previous Workplaces',
    sec3Empty: 'No previous workplaces recorded.',
    sec3Cols: ['Workplace / Station', 'Designation', 'From', 'To', 'Duration'],
    sec4Title: '04. Family Information',
    sec4Empty: 'No family members recorded.',
    sec4Cols: ['Name', 'Relationship', 'NIC / DOB', 'Occupation', 'Contact', 'Dependent'],
    sec5Title: '05. Scanned Personal File Documents (Google Drive Vault)',
    sec6Title: '06. Additional Google Sheet Fields',
    attachDriveLink: 'Attach Drive Link',
    docTitle: 'Document Title',
    docCategory: 'Category',
    docUrl: 'Google Drive URL',
    saveLink: 'Save Link',
    noDocs: 'No scanned Google Drive links attached yet.',
    openDrive: 'Open Drive',
    docDeleteSubjectOnlyHint: 'You can attach Google Drive document links to your file. Only your assigned Subject Officer can remove attached links.',
    subjectOfficerTitle: 'Your Assigned Subject Officer',
    subjectOfficerDesc: 'Contact your Subject Officer directly by phone or WhatsApp regarding personal file updates.',
    loadingSubjectOfficers: 'Loading Subject Officer contact details...',
    noSubjectOfficerAssigned: 'No Subject Officer is currently assigned to your designation.',
    noPhoneRecorded: 'No phone number recorded',
    signPrepared: 'Prepared by (Subject Officer)',
    signChecked: 'Checked by (Administrative Officer)',
    signHead: 'Divisional Secretary — Matara',
  },
  editor: {
    addTitle: 'Add Staff Record',
    editTitle: (name) => `Edit Personal File · ${name}`,
    subtitle: 'Syncs directly with all 45 columns of the Google Sheet staff Registar tab',
    tabs: {
      basic: '01. Identity & Contact',
      service: '02. Service & Grades',
      trilingual: '03. Tamil & English',
      career: '04. Career & Education',
      family: '05. Family Info',
      extra: '06. Extra Sheet Columns',
    },
    saveButton: 'Save Personal File',
    savingButton: 'Saving to Sheet...',
    selectAssignedDesig: 'Select assigned designation',
    addPost: 'Add Post',
    addQualification: 'Add Qualification',
    addWorkplace: 'Add Workplace',
    addFamilyMember: 'Add Family Member',
    familyHint: 'Click "Add Family Member" to record spouse, children, or dependents.',
    secPosts: 'Previous Public Service Posts',
    secEdu: 'Educational Qualifications',
    secWorkplaces: 'Previous Workplaces',
    secFamily: 'Family Information',
    notDependent: 'Not Dependent',
    dependent: 'Dependent',
    secondLangPassDateOption: 'Pass Date / Pending',
    secondLangNotApplicable: 'Not Applicable',
    secondLangExemptHint: 'Second Language HR alerts are disabled for this officer.',
  },
  roles: {
    title: 'Role Assignment & Admin Handover',
    subtitle:
      'Appoint Subject Officers with designation scope, assign Administrative Viewers, manage multiple roles per officer, or hand over System Admin rights on transfer.',
    matrixTitle: (shown, total) => `Officer Access & Multi-Role Matrix (${shown} / ${total})`,
    searchPlaceholder: 'Search officers by Name, NIC, Staff ID, or Designation...',
    allRolesFilter: 'All Roles',
    superAdminActive: 'Super Admin View Active',
    loadingUsers: 'Loading officer accounts...',
    noUsersMatch: 'No officers match your search.',
    colOfficerNic: 'Officer & NIC',
    colDesignation: 'Designation',
    colAssignedRoles: 'Assigned Roles (Multi-Role)',
    colSubjectScope: 'Subject Officer Scope',
    colActions: 'Actions',
    noDesigAssigned: 'No designation assigned',
    editRolesBtn: 'Edit Roles',
    resetPassBtn: 'Reset Pass',
    resetPassTooltip: 'Reset password back to office Common Password',
    modalTitle: (name, nic) => `Assign Multiple Roles · ${name} (${nic})`,
    modalSubtitle: 'Select one or more roles. Subject Officers only manage staff in the designations checked below.',
    roleCards: {
      OFFICER: {
        title: 'Office Officer',
        desc: 'View & print own Personal File (Always enabled)',
      },
      SECTION_HEAD: {
        title: 'Section Head',
        desc: 'Supervise and manage staff files within assigned branches/divisions',
      },
      SUBJECT_OFFICER: {
        title: 'Subject Officer',
        desc: 'Manage & update files only for assigned designations',
      },
      ADMIN_VIEWER: {
        title: 'Administrative Officer',
        desc: 'View & print all office personal files & registers',
      },
      SYSTEM_ADMIN: {
        title: 'System Admin',
        desc: 'Full role assignment, transfer & system governance',
      },
      SUPER_ADMIN: {
        title: 'Super Admin',
        desc: 'Hidden top-level governance account',
      },
    },
    assignDesigsLabel: 'Assign Designations for this Subject Officer:',
    allDesigsOption: 'All Designations (*)',
    customDesigPlaceholder: 'Add custom designation...',
    saveRoleBtn: 'Save Role Assignment',
    savingRoleBtn: 'Saving...',
    transferTitle: 'System Admin Transfer',
    transferDesc:
      'When the current System Admin transfers to another office, appoint the incoming officer below. The incoming officer becomes System Admin, and the outgoing System Admin automatically becomes a normal Officer user.',
    transferSearchPlaceholder: 'Filter successor officer by name or NIC...',
    selectSuccessor: 'Select successor officer...',
    initiateTransferBtn: 'Initiate System Admin Transfer',
    confirmHandoverTitle: (nic, willDemote) =>
      `Confirm handover to ${nic}? ${willDemote ? 'Your account will immediately downgrade to a Normal Officer and sign out.' : ''}`,
    confirmHandoverBtn: 'Confirm Handover',
    commonPassTitle: 'Office Common Password',
    commonPassDesc:
      'New officers and password-reset accounts sign in with this Common Password and are required to set a personal password immediately.',
    commonPassPlaceholder: 'Enter new office Common Password (min 4 chars)',
    updateCommonPassBtn: 'Update Common Password',
    auditTitle: (count) => `Recent Administrative Audit Trail (${count})`,
    noAuditLogs: 'No audit entries recorded yet.',
    auditCols: ['Timestamp', 'Actor', 'Action', 'Details'],
  },
  hrAlerts: {
    title: 'Smart HR Milestone Radar',
    subtitle: 'Automatic tracking of annual increments, statutory age-60 retirements, probation confirmations, and second-language compliance.',
    overdue: 'Overdue',
    dueSoon: 'Due Soon',
    copyDigest: 'Copy WhatsApp / Email Digest',
    copiedDigest: 'Copied Digest',
    tabs: {
      ALL: 'All Alerts',
      increment: 'Increments',
      retirement: 'Retirements',
      probation: 'Probation',
      second_language: '2nd Language',
    },
    triggerHint: 'Auto-Email Weekly Trigger ready in Code.gs → sendWeeklyHrDigest()',
    noAlertsTitle: 'No pending HR milestone alerts in this category.',
    noAlertsDesc: 'All increment, probation, and compliance dates within your scope are up to date.',
    cols: ['Status & Milestone', 'Officer', 'Due Date', 'Details', 'Action'],
    openFileBtn: 'Open File',
  },
  tsvSync: {
    title: 'Google Sheets Copy-Paste Bridge',
    subtitle: (modeLabel, count) =>
      `${modeLabel} · Currently loaded: ${count} records. Copy rows from staff Registar (45 columns) and paste below.`,
    copyAllNoHeader: 'Copy All Rows (No Header)',
    copied: 'Copied',
    downloadTsv: 'Download TSV Backup',
    pasteBoxTitle: 'Paste Rows from Google Sheets (Ctrl+V / Cmd+V)',
    pasteBoxHint: (cols) => `Supports ${cols} exact headers + duplicate trailing columns`,
    pastePlaceholder: "Select rows in your Google Sheet 'staff Registar' tab (with or without row 1 headers), press Ctrl+C, and paste here...",
    openRegistryBtn: 'Open Staff Registry →',
    detectedRows: (count) => `${count} officer rows detected`,
    matchedByHeaders: 'Matched by column header names',
    matchedByPosition: 'Matched by 45-column sheet position',
    syncBtn: (count) => `Sync ${count} Records`,
    syncingBtn: 'Importing...',
    schemaTitle: 'Exact 45-Column Schema Order Preserved by This Bridge',
  },
  changePass: {
    forcedTitle: 'First Login: Set New Password',
    normalTitle: 'Update Password',
    forcedBanner: 'You signed in with the office Common Password. Set your personal password to continue.',
    currentPassLabel: 'Current / Common Password',
    newPassLabel: 'New Personal Password (min 6 chars)',
    confirmPassLabel: 'Confirm New Password',
    saveBtn: 'Save New Password',
    savingBtn: 'Updating...',
  },
  deploy: {
    title: 'Cloudflare & Google Apps Script Setup',
    subtitle: 'Zero-Node serverless architecture connecting Cloudflare directly to your Google Sheet & Apps Script.',
    connectionTitle: 'Live Google Apps Script Web App Connection',
    activeMode: 'Active Mode:',
    saveConnectBtn: 'Save & Connect',
    guideTitle: 'Step-by-Step Deployment Guide',
    copyCodeBtn: 'Copy Code.gs',
    copiedCodeBtn: 'Copied Code.gs',
    ideasTitle: 'Smart Modernization Ideas',
  },
};

export const UI_STRINGS: Record<TrilingualLang, UiStrings> = {
  si: SI,
  ta: TA,
  en: EN,
};

export function getUi(lang: TrilingualLang): UiStrings {
  return UI_STRINGS[lang] || SI;
}

const FIELD_LABELS_SI: Partial<Record<StaffColumnKey, string>> = {
  STAFF_ID: 'සේවක අංකය (STAFF_ID)',
  DESIGNATION: 'තනතුර *',
  NIC_NO: 'ජාතික හැඳුනුම්පත් අංකය (පිවිසුම් නාමය) *',
  FULL_NAME: 'සම්පූර්ණ නම (සිංහල)',
  PERSONAL_FILE_NO: 'පුද්ගලික ලිපිගොනු අංකය',
  DATE_OF_BIRTH: 'උපන් දිනය',
  DIVISION: 'අංශය (සිංහල)',
  EMPLOYMENT_STATUS: 'සේවා තත්ත්වය',
  PHONE_NO: 'දුරකථන අංකය',
  WHATSAPP_NO: 'WhatsApp අංකය',
  ADDRESS: 'ලිපිනය (සිංහල)',
  REMARKS: 'විශේෂ සටහන් (සිංහල)',
  APPOINTMENT_NO: 'පත්වීම් අංකය',
  APPOINTMENT_DATE: 'පත්වීම් දිනය',
  OFFICE_JOIN_DATE: 'කාර්යාලයට එක්වූ දිනය',
  LAST_INCREMENT_DATE: 'අවසන් වැටුප් වර්ධක දිනය',
  PROBATION_FROM: 'පරිවාස කාලය (සිට)',
  PROBATION_TO: 'පරිවාස කාලය (දක්වා)',
  POST_CONFIRMATION_DATE: 'තනතුර ස්ථිර කළ දිනය',
  SECOND_LANGUAGE_DATE: 'දෙවන භාෂාව සමත් දිනය',
  'සමත් වූ කඩඉම් විභාගය': 'සමත් වූ කඩඉම් විභාගය',
  'වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය': 'වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය',
  GRADE_III_APPOINTMENT_DATE: 'III ශ්‍රේණියේ පත්වීම් දිනය',
  GRADE_III_EB_PASS_DATE: 'III ශ්‍රේණියේ EB සමත් දිනය',
  GRADE_II_APPOINTMENT_DATE: 'II ශ්‍රේණියේ පත්වීම් දිනය',
  GRADE_II_EB_PASS_DATE: 'II ශ්‍රේණියේ EB සමත් දිනය',
  GRADE_I_APPOINTMENT_DATE: 'I ශ්‍රේණියේ පත්වීම් දිනය',
  GRADE_I_EB_PASS_DATE: 'I ශ්‍රේණියේ EB සමත් දිනය',
  SUPRA_GRADE_APPOINTMENT_DATE: 'අධි ශ්‍රේණියේ පත්වීම් දිනය',
  FULL_NAME_ENGLISH: 'සම්පූර්ණ නම (ඉංග්‍රීසි)',
  FULL_NAME_TAMIL: 'සම්පූර්ණ නම (දෙමළ)',
  ADDRESS_ENGLISH: 'ලිපිනය (ඉංග්‍රීසි)',
  ADDRESS_TAMIL: 'ලිපිනය (දෙමළ)',
  DIVISION_ENGLISH: 'අංශය (ඉංග්‍රීසි)',
  DIVISION_TAMIL: 'අංශය (දෙමළ)',
  EMPLOYMENT_STATUS_ENGLISH: 'සේවා තත්ත්වය (ඉංග්‍රීසි)',
  EMPLOYMENT_STATUS_TAMIL: 'සේවා තත්ත්වය (දෙමළ)',
  EXAM_ENGLISH: 'කඩඉම් විභාගය (ඉංග්‍රීසි)',
  EXAM_TAMIL: 'කඩඉම් විභාගය (දෙමළ)',
  REMARKS_ENGLISH: 'විශේෂ සටහන් (ඉංග්‍රීසි)',
  REMARKS_TAMIL: 'විශේෂ සටහන් (දෙමළ)',
};

export function getFieldLabel(key: StaffColumnKey, lang: TrilingualLang, fallback: string): string {
  if (lang === 'si') {
    return FIELD_LABELS_SI[key] || fallback;
  }
  return fallback;
}
