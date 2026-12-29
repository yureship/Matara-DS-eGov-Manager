export const APPS_SCRIPT_MANIFEST = `{
  "timeZone": "Asia/Colombo",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/script.send_mail"
  ],
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE_ANONYMOUS"
  }
}`;

export const APPS_SCRIPT_CODE_GS = String.raw`/**
 * Matara Divisional Secretariat — Paperless Leave Management System
 * 100% Serverless Google Apps Script Backend + Year-by-Year Google Sheets DB (Code.gs)
 *
 * Works in TWO modes:
 * 1) 100% Serverless Mode (Cloudflare Pages / GitHub Pages / Static Host -> Apps Script Web App directly)
 *    - Uses salted PBKDF2-HMAC-SHA256 passwords & signed 8h HMAC-SHA256 session tokens.
 *    - No shared API secret is ever sent to or stored in the browser.
 * 2) Node Bridge Mode (server.ts -> Apps Script sync/load)
 *    - Authenticated via Script Properties API_SECRET.
 *
 * Year-by-Year Sheet Architecture:
 * - Master Sheets: Users, Circular_Rules, Org_Catalogs, Auth_Credentials
 * - Yearly Sheets (auto-created per year YYYY):
 *     Leave_Requests_YYYY, Holidays_YYYY, Audit_Logs_YYYY, User_Balances_YYYY
 *
 * Setup Instructions:
 * 1. Create a Google Sheet named "Matara_DS_Leave_Management_DB".
 * 2. Extensions -> Apps Script -> Replace Code.gs with this script.
 * 3. (Optional for Node Bridge mode only) Project Settings -> Script Properties -> API_SECRET.
 *    For 100% Serverless mode, SESSION_SECRET is auto-generated securely on first use.
 * 4. Select initializeSpreadsheet and click Run once.
 * 5. Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 */

var SHEET_NAMES = {
  USERS: 'Users',
  REQUESTS_PREFIX: 'Leave_Requests_',
  FIELD_DUTIES_PREFIX: 'Field_Duty_',
  GENERAL_177_PREFIX: 'General_177_',
  ATTENDANCE_PREFIX: 'Attendance_',
  MISSED_ACKS_PREFIX: 'Missed_Fingerprint_Acks_',
  LEGACY_MISSED_ACKS: 'Missed_Fingerprint_Acks',
  HOLIDAYS_PREFIX: 'Holidays_',
  AUDIT_PREFIX: 'Audit_Logs_',
  BALANCES_PREFIX: 'User_Balances_',
  LEGACY_REQUESTS: 'Leave_Requests',
  LEGACY_HOLIDAYS: 'Holidays',
  LEGACY_AUDIT: 'Audit_Logs',
  RULES: 'Circular_Rules',
  CATALOGS: 'Org_Catalogs',
  AUTH: 'Auth_Credentials',
  TRANSLATIONS: 'Translation_Cache',
  ATTACHMENTS: 'Leave_Attachments'
};

var ALLOWED_ROLES = {
  SUPER_ADMIN: true,
  SYSTEM_ADMIN: true,
  LEAVE_OFFICER: true,
  USER: true,
  SERVER_SYNC: true,
  SERVER_HYDRATE: true
};

var ADMIN_ROLES = {
  SUPER_ADMIN: true,
  SYSTEM_ADMIN: true,
  SERVER_HYDRATE: true
};

var VALID_USER_ROLES = ['SUPER_ADMIN', 'SYSTEM_ADMIN', 'LEAVE_OFFICER', 'USER'];
var VALID_APPOINTMENTS = ['PERMANENT', 'PROBATION', 'CONTRACT', 'PRIMARY_MINOR'];
var VALID_LEAVE_TYPES = [
  'CASUAL', 'VACATION', 'LAPSED', 'MEDICAL', 'HALF_PAY',
  'HALF_DAY', 'SHORT_LEAVE', 'DUTY', 'LIEU', 'LOCAL', 'FOREIGN', 'MATERNITY', 'PATERNITY', 'NO_PAY'
];

var DEFAULT_DIVISIONS_GS = [
  'Administration & Establishment',
  'Accounts & Finance',
  'Land & Title Registration',
  'Samurdhi & Development',
  'Planning & Statistics',
  'Social Services',
  'Registrar & NIC Unit',
  'Grama Niladhari Division',
  'ICT & Systems'
];

var DEFAULT_DESIGNATIONS_GS = [
  'Divisional Secretary',
  'Assistant Divisional Secretary',
  'Accountant',
  'Administrative Officer',
  'Management Service Officer',
  'Development Officer',
  'Grama Niladhari',
  'Administrative Grama Niladhari',
  'Community Empowerment Officer (Praja Savibala Ganvime Niladhari)',
  'Samurdhi Development Officer',
  'Samurdhi Development Officer (Office-Based)',
  'Samurdhi Manager',
  'Samurdhi Manager (Office-Based)',
  'Social Services Officer',
  'Planning Officer',
  'ICT Assistant',
  'Office Employee Service (KKS)',
  'Driver'
];

var DEFAULT_GN_DIVISIONS_GS = [
  'Matara Fort', 'Kotugoda', 'Uyanwatta', 'Nupe', 'Walgama', 'Weligampitiya',
  'Pamburana', 'Madiha', 'Polhena', 'Thotamuna', 'Kotuwegoda', 'Hiththatiya East',
  'Hiththatiya West', 'Welegoda', 'Issadeen Town', 'Pallimulla', 'Godagama',
  'Weragampita', 'Navimana North', 'Navimana South', 'Meddawatta', 'Tudawa'
];

var DEFAULT_RULES_GS = {
  casualEntitlementPermanent: 21,
  casualEntitlementProbationMonthly: 1,
  maxConsecutiveCasualDays: 6,
  vacationEntitlementPermanent: 24,
  vacationEntitlementMinor: 14,
  vacationCarryForwardMax: 48,
  medicalEntitlementFullPay: 21,
  mcRequiredAfterDays: 2,
  shortLeaveMaxPerMonth: 2,
  shortLeaveMinutes: 90,
  maternityLeaveDays: 84,
  paternityLeaveDays: 3,
  leaveOfficerApprovalCapDays: 5,
  prajaFingerprintDayOfWeek: 1,
  circularReference: 'Establishments Code Ch. XII & PA Circulars 03/2006, 17/2014'
};

var DEFAULT_HOLIDAYS_2026_GS = [
  { id: 'hol-2026-01-03', date: '2026-01-03', name: 'Duruthu Full Moon Poya Day', nameSi: 'දුරුතු පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-01-15', date: '2026-01-15', name: 'Tamil Thai Pongal Day', nameSi: 'තෛපොංගල් දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-02-01', date: '2026-02-01', name: 'Navam Full Moon Poya Day', nameSi: 'නවම් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-02-04', date: '2026-02-04', name: 'National Independence Day', nameSi: 'ජාතික නිදහස් දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-02-15', date: '2026-02-15', name: 'Mahasivarathri Day', nameSi: 'මහා ශිවරාත්‍රී දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-03-02', date: '2026-03-02', name: 'Medin Full Moon Poya Day', nameSi: 'මැදින් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-03-21', date: '2026-03-21', name: 'Id-Ul-Fitr (Ramazan Festival)', nameSi: 'ඊදුල් ෆිත්ර් (රාමසාන් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2026-04-01', date: '2026-04-01', name: 'Bak Full Moon Poya Day', nameSi: 'බක් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-04-03', date: '2026-04-03', name: 'Good Friday', nameSi: 'මහ සිකුරාදා දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-04-13', date: '2026-04-13', name: 'Day Prior to Sinhala & Tamil New Year', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු පෙර දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-04-14', date: '2026-04-14', name: 'Sinhala & Tamil New Year Day', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-05-01', date: '2026-05-01', name: 'May Day & Vesak Full Moon Poya Day', nameSi: 'මැයි දිනය හා වෙසක් පුර පෝය', category: 'POYA' },
  { id: 'hol-2026-05-02', date: '2026-05-02', name: 'Day Following Vesak Full Moon Poya Day', nameSi: 'වෙසක් පෝයට පසු දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-05-28', date: '2026-05-28', name: 'Id-Ul-Alha (Hadji Festival)', nameSi: 'ඊදුල් අල්හා (හජ් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2026-05-30', date: '2026-05-30', name: 'Adhi Poson Full Moon Poya Day', nameSi: 'අධි පොසොන් පුර පසළොස්වක පෝය', category: 'POYA' },
  { id: 'hol-2026-06-29', date: '2026-06-29', name: 'Poson Full Moon Poya Day', nameSi: 'පොසොන් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-07-29', date: '2026-07-29', name: 'Esala Full Moon Poya Day', nameSi: 'ඇසළ පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-08-26', date: '2026-08-26', name: 'Milad-Un-Nabi (Holy Prophet Birthday)', nameSi: 'නබි නායක තුමාගේ උපන් දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-08-27', date: '2026-08-27', name: 'Nikini Full Moon Poya Day', nameSi: 'නිකිණි පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-09-26', date: '2026-09-26', name: 'Binara Full Moon Poya Day', nameSi: 'බිනර පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-10-25', date: '2026-10-25', name: 'Vap Full Moon Poya Day', nameSi: 'වප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-11-08', date: '2026-11-08', name: 'Deepavali Festival Day', nameSi: 'දීපවාලි උත්සව දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-11-24', date: '2026-11-24', name: 'Il Full Moon Poya Day', nameSi: 'ඉල් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-12-23', date: '2026-12-23', name: 'Unduvap Full Moon Poya Day', nameSi: 'උඳුවප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-12-25', date: '2026-12-25', name: 'Christmas Day', nameSi: 'නත්තල් දිනය', category: 'PUBLIC' }
];

var DEFAULT_HOLIDAYS_2027_GS = [
  { id: 'hol-2027-01-15', date: '2027-01-15', name: 'Tamil Thai Pongal Day', nameSi: 'තෛපොංගල් දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-01-22', date: '2027-01-22', name: 'Duruthu Full Moon Poya Day', nameSi: 'දුරුතු පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-02-04', date: '2027-02-04', name: 'National Independence Day', nameSi: 'ජාතික නිදහස් දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-02-20', date: '2027-02-20', name: 'Navam Full Moon Poya Day', nameSi: 'නවම් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-03-06', date: '2027-03-06', name: 'Mahasivarathri Day', nameSi: 'මහා ශිවරාත්‍රී දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-03-10', date: '2027-03-10', name: 'Id-Ul-Fitr (Ramazan Festival)', nameSi: 'ඊදුල් ෆිත්ර් (රාමසාන් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2027-03-22', date: '2027-03-22', name: 'Medin Full Moon Poya Day', nameSi: 'මැදින් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-03-26', date: '2027-03-26', name: 'Good Friday', nameSi: 'මහ සිකුරාදා දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-04-13', date: '2027-04-13', name: 'Day Prior to Sinhala & Tamil New Year', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු පෙර දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-04-14', date: '2027-04-14', name: 'Sinhala & Tamil New Year Day', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-04-20', date: '2027-04-20', name: 'Bak Full Moon Poya Day', nameSi: 'බක් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-05-01', date: '2027-05-01', name: 'May Day', nameSi: 'මැයි දිනය (ජාත්‍යන්තර කම්කරු දිනය)', category: 'PUBLIC' },
  { id: 'hol-2027-05-17', date: '2027-05-17', name: 'Id-Ul-Alha (Hadji Festival)', nameSi: 'ඊදුල් අල්හා (හජ් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2027-05-19', date: '2027-05-19', name: 'Vesak Full Moon Poya Day', nameSi: 'වෙසක් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-05-20', date: '2027-05-20', name: 'Day Following Vesak Full Moon Poya Day', nameSi: 'වෙසක් පෝයට පසු දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-06-18', date: '2027-06-18', name: 'Poson Full Moon Poya Day', nameSi: 'පොසොන් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-07-18', date: '2027-07-18', name: 'Esala Full Moon Poya Day', nameSi: 'ඇසළ පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-08-15', date: '2027-08-15', name: 'Milad-Un-Nabi (Holy Prophet Birthday)', nameSi: 'නබි නායක තුමාගේ උපන් දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-08-16', date: '2027-08-16', name: 'Nikini Full Moon Poya Day', nameSi: 'නිකිණි පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-09-15', date: '2027-09-15', name: 'Binara Full Moon Poya Day', nameSi: 'බිනර පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-10-15', date: '2027-10-15', name: 'Vap Full Moon Poya Day', nameSi: 'වප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-10-28', date: '2027-10-28', name: 'Deepavali Festival Day', nameSi: 'දීපවාලි උත්සව දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-11-13', date: '2027-11-13', name: 'Il Full Moon Poya Day', nameSi: 'ඉල් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-12-13', date: '2027-12-13', name: 'Unduvap Full Moon Poya Day', nameSi: 'උඳුවප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-12-25', date: '2027-12-25', name: 'Christmas Day', nameSi: 'නත්තල් දිනය', category: 'PUBLIC' }
];

var DEFAULT_HOLIDAYS_ALL_GS = DEFAULT_HOLIDAYS_2026_GS.concat(DEFAULT_HOLIDAYS_2027_GS);

var HEADERS = {
  USERS: [
    'ID', 'EmployeeCode', 'FingerprintID', 'NIC', 'Username', 'Email', 'FullName', 'Designation',
    'Division', 'GNDivision', 'WorkStation', 'FingerprintPolicy', 'FingerprintRequiredDay',
    'AssignedDesignations', 'Phone', 'Address', 'AvatarUrl',
    'Role', 'IsClaimOfficer', 'IsAccountsBranchOfficer', 'IsFinancialOfficer', 'IsPayApproveOfficer', 'IsAccountant',
    'AppointmentType', 'AppointmentDate', 'Active', 'MustChangePassword',
    'CasualAllocated', 'CasualUsed', 'VacationAllocated', 'VacationCarriedForward',
    'VacationUsed', 'MedicalAllocated', 'MedicalUsed', 'DutyUsed', 'NoPayUsed',
    'SpecialUsed', 'SpecialNotesJSON', 'CreatedAt'
  ],
  USER_BALANCES: [
    'UserID', 'EmployeeCode', 'NIC', 'FullName', 'Year',
    'CasualAllocated', 'CasualUsed', 'VacationAllocated', 'VacationCarriedForward',
    'VacationUsed', 'MedicalAllocated', 'MedicalUsed', 'DutyUsed', 'NoPayUsed',
    'SpecialUsed', 'SpecialNote'
  ],
  REQUESTS: [
    'ID', 'RefNumber', 'UserID', 'EmployeeCode', 'EmployeeName', 'Designation', 'Division',
    'LeaveType', 'StartDate', 'EndDate', 'ReturnToServiceDate', 'WorkingDays', 'BalanceImpact', 'LapsedSourceYear',
    'DurationMonths', 'DurationDays', 'HalfDaySession', 'HalfDayEdge', 'ShortLeaveSlot',
    'Reason', 'AddressDuringLeave', 'ContactPhone',
    'CoveringOfficerId', 'CoveringOfficerName', 'CoveringStatus', 'CoveringAcceptedAt', 'CoveringAcceptedBy',
    'RecommendOfficerId', 'RecommendOfficerName', 'ApproveOfficerId', 'ApproveOfficerName',
    'MedicalCertRef', 'MedicalLetterName', 'MedicalLetterMime', 'MedicalLetterSize', 'HasMedicalLetter',
    'DutyLetterName', 'DutyLetterMime', 'DutyLetterSize', 'HasDutyLetter',
    'RequiresMc', 'RequiresSuperAdmin', 'Status',
    'RecommendedBy', 'RecommendedAt', 'RecommendationNote',
    'ReviewedBy', 'ReviewedAt', 'ReviewNote', 'IsManualEntry',
    'ReversedAt', 'ReverseReason', 'CorrectedAt', 'CorrectedBy', 'CorrectionNote',
    'VerificationCode', 'CreatedAt', 'UpdatedAt'
  ],
  HOLIDAYS: [
    'ID', 'Date', 'Name_EN', 'Name_SI', 'Category'
  ],
  RULES: [
    'RuleKey', 'RuleValue', 'CircularReference'
  ],
  CATALOGS: [
    'Category', 'Name'
  ],
  AUDIT: [
    'ID', 'Timestamp', 'ActorID', 'ActorName', 'ActorRole', 'Action', 'TargetID', 'Details'
  ],
  AUTH: [
    'UserID', 'PasswordHash', 'PasswordSalt', 'TokenVersion'
  ],
  TRANSLATIONS: [
    'Key', 'EN', 'SI', 'TA', 'UpdatedAt'
  ],
  ATTACHMENTS: [
    'RequestID', 'Year', 'FileName', 'MimeType', 'FileSize', 'DriveFileId', 'DriveFileUrl', 'ChunkIndex', 'TotalChunks', 'ChunkData', 'UpdatedAt'
  ],
  FIELD_DUTIES: [
    'ID', 'RefNumber', 'UserID', 'EmployeeCode', 'EmployeeName', 'Designation', 'Division',
    'DutyDate', 'OfficeArrivalTime', 'OutTime', 'InTime', 'ServiceEndTime', 'FieldHours', 'Purpose', 'Location',
    'ApproveOfficerId', 'ApproveOfficerName', 'Status', 'ApprovedBy', 'ApprovedAt', 'ApprovalNote',
    'EditedBy', 'EditedAt', 'EditNote', 'CheckedById', 'CheckedByName', 'CheckedAt', 'CheckNote',
    'CreatedAt', 'UpdatedAt'
  ],
  GENERAL_177: [
    'ID', 'RefNumber', 'FormType', 'ClaimKind', 'UserID', 'EmployeeCode', 'NIC', 'EmployeeName', 'Designation', 'Division',
    'ClaimMonth', 'Headquarters', 'SalaryScale', 'BasicSalary', 'CombinedAllowanceRate', 'OvertimeHourlyRate',
    'VehicleType', 'VehicleRegNo', 'MileageRate', 'VoteHead', 'ItemsJSON', 'OvertimeItemsJSON',
    'TotalDistanceKm', 'TotalFareAmount', 'TotalSubsistenceAmount', 'TotalLodgingAmount', 'TotalOtherExpenses',
    'TotalOvertimeHours', 'TotalOvertimeAmount', 'TotalClaimedAmount', 'OriginalTotalClaimedAmount',
    'DeclarationNote', 'Status', 'SubmittedAt',
    'CheckedById', 'CheckedByName', 'CheckedAt', 'CheckedNote',
    'PayRecommendedById', 'PayRecommendedByName', 'PayRecommendedAt', 'PayRecommendNote',
    'Gen177ApprovedById', 'Gen177ApprovedByName', 'Gen177ApprovedAt', 'Gen177ApproveNote',
    'PaymentPreparedById', 'PaymentPreparedByName', 'PaymentPreparedAt',
    'AccountsCheckById', 'AccountsCheckByName', 'AccountsCheckedAt', 'AccountsCheckNote',
    'VoucherNo', 'VoucherDate', 'VoucherAdjusted', 'AdjustmentSummary',
    'PassedAmount', 'DeductionsAmount', 'NetPayableAmount', 'AccountBranchNote',
    'PayApprovedById', 'PayApprovedByName', 'PayApprovedAt', 'PayApproveNote',
    'PaymentReadyNotifiedAt', 'PaymentReadyMessage', 'PaymentReadyAckAt',
    'ReturnedBy', 'ReturnedAt', 'ReturnReason', 'CreatedAt', 'UpdatedAt'
  ],
  ATTENDANCE: [
    'ID', 'UserID', 'EmployeeCode', 'FingerprintID', 'EmployeeName', 'Designation', 'Division',
    'Date', 'OfficeArrivalTime', 'OutTime', 'InTime', 'ServiceEndTime', 'PunchesJSON', 'Source',
    'ScheduledStartTime', 'ScheduledEndTime', 'LateMinutes', 'ExtraStayMinutes',
    'LateCoverStatus', 'LateCoverMinutes', 'LateCoverNote',
    'OvertimeHours', 'OvertimeHourlyRate', 'OvertimeAmount', 'OvertimePurpose', 'OvertimeStatus',
    'OvertimeApproveOfficerId', 'OvertimeApproveOfficerName', 'OvertimeApprovedBy', 'OvertimeApprovedAt', 'OvertimeApprovalNote',
    'MissedFingerprintFlag', 'MissedFingerprintType', 'MissedFingerprintNote', 'MissedAckAt', 'MissedAckBy',
    'UserEditedAt', 'UserEditedBy', 'FinalEditedBy', 'FinalEditedAt', 'FinalEditNote', 'IsFinalLocked',
    'CreatedAt', 'UpdatedAt'
  ],
  MISSED_ACKS: [
    'ID', 'UserID', 'Date', 'RecordID', 'Reason', 'AcknowledgedAt', 'AcknowledgedBy'
  ]
};

function getApiSecret_() {
  return PropertiesService.getScriptProperties().getProperty('API_SECRET') || '';
}

function getSessionSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SESSION_SECRET');
  if (!secret || secret.length < 32) {
    secret = randomHex_(32);
    props.setProperty('SESSION_SECRET', secret);
  }
  return secret;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function apiOk_(data, status) {
  return jsonResponse_({ ok: true, status: status || 200, data: data });
}

function apiErr_(status, message) {
  return jsonResponse_({ ok: false, status: status || 400, error: message });
}

function constantTimeEquals_(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] & 0xff).toString(16);
    if (b.length === 1) out += '0';
    out += b;
  }
  return out;
}

function randomHex_(bytesLen) {
  var seed = Utilities.getUuid() + '|' + Date.now() + '|' + Math.random();
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed, Utilities.Charset.UTF_8);
  var hex = bytesToHex_(raw);
  if (bytesLen && bytesLen > 32) {
    var raw2 = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, hex + '|' + Utilities.getUuid(), Utilities.Charset.UTF_8);
    hex += bytesToHex_(raw2);
  }
  return hex.slice(0, (bytesLen || 16) * 2);
}

function hashPasswordGs_(password, salt, iterations, useUtf8) {
  var iters = iterations || 2000;
  var current = password + ':' + salt;
  for (var i = 0; i < iters; i++) {
    current = bytesToHex_(
      useUtf8 === false
        ? Utilities.computeHmacSha256Signature(current, salt)
        : Utilities.computeHmacSha256Signature(current, salt, Utilities.Charset.UTF_8)
    );
  }
  return 'pbkdf2_sha256$' + iters + '$' + current;
}

function verifyPasswordGs_(password, storedHash, salt) {
  if (!storedHash || !salt) return false;
  if (storedHash.indexOf('pbkdf2_sha256$') === 0) {
    var parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    var iters = Number(parts[1]);
    if (!iters || iters < 100 || iters > 20000) return false;
    var computedUtf8 = hashPasswordGs_(password, salt, iters, true);
    if (constantTimeEquals_(computedUtf8, storedHash)) return true;
    var computedLegacy = hashPasswordGs_(password, salt, iters, false);
    return constantTimeEquals_(computedLegacy, storedHash);
  }
  return false;
}

function base64UrlEncode_(str) {
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(str).getBytes()).replace(/=+$/g, '');
}

function base64UrlDecode_(b64) {
  var bytes = Utilities.base64DecodeWebSafe(b64);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function signTokenGs_(user, tokenVersion) {
  var payload = {
    sub: user.id,
    ver: tokenVersion || 1,
    role: user.role,
    exp: Date.now() + 8 * 3600 * 1000
  };
  var bodyB64 = base64UrlEncode_(JSON.stringify(payload));
  var sigHex = bytesToHex_(Utilities.computeHmacSha256Signature(bodyB64, getSessionSecret_()));
  return bodyB64 + '.' + sigHex;
}

function verifyTokenGs_(token) {
  if (!token || typeof token !== 'string') return null;
  var dot = token.indexOf('.');
  if (dot <= 0) return null;
  var bodyB64 = token.slice(0, dot);
  var sigHex = token.slice(dot + 1);
  var expected = bytesToHex_(Utilities.computeHmacSha256Signature(bodyB64, getSessionSecret_()));
  if (!constantTimeEquals_(sigHex, expected)) return null;
  try {
    var payload = JSON.parse(base64UrlDecode_(bodyB64));
    if (!payload || !payload.sub || !payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function isRateLimitedGs_(key) {
  var cache = CacheService.getScriptCache();
  var cacheKey = 'rl_' + key.slice(0, 80);
  var raw = cache.get(cacheKey);
  var count = raw ? Number(raw) : 0;
  return count >= 12;
}

function recordFailedAttemptGs_(key) {
  var cache = CacheService.getScriptCache();
  var cacheKey = 'rl_' + key.slice(0, 80);
  var raw = cache.get(cacheKey);
  var count = raw ? Number(raw) : 0;
  cache.put(cacheKey, String(count + 1), 900);
}

function clearRateLimitGs_(key) {
  try {
    CacheService.getScriptCache().remove('rl_' + key.slice(0, 80));
  } catch (ignore) {}
}

function checkRateLimitGs_(key) {
  if (isRateLimitedGs_(key)) return false;
  recordFailedAttemptGs_(key);
  return true;
}

function cleanStrGs_(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen || 200);
}

function normalizeIdGs_(val, maxLen) {
  return cleanStrGs_(val, maxLen || 120).replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, '');
}

function addCalendarDaysGs_(isoDate, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return isoDate;
  var d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function clampCell_(val) {
  if (val === null || val === undefined) return '';
  var s = String(val);
  return s.length > 49000 ? s.slice(0, 49000) : s;
}

function extractYear_(str, fallbackYear) {
  var m = String(str || '').match(/^(\d{4})/);
  if (m) {
    var y = Number(m[1]);
    if (y >= 2000 && y <= 2100) return String(y);
  }
  return String(fallbackYear || new Date().getFullYear());
}

/**
 * Creates master tabs and current year's tabs cleanly.
 */
function initializeSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var currentYear = String(new Date().getFullYear());

  ensureSheet_(ss, SHEET_NAMES.USERS, HEADERS.USERS);
  ensureSheet_(ss, SHEET_NAMES.RULES, HEADERS.RULES);
  ensureSheet_(ss, SHEET_NAMES.CATALOGS, HEADERS.CATALOGS);
  ensureSheet_(ss, SHEET_NAMES.AUTH, HEADERS.AUTH);
  ensureSheet_(ss, SHEET_NAMES.TRANSLATIONS, HEADERS.TRANSLATIONS);
  ensureSheet_(ss, SHEET_NAMES.ATTACHMENTS, HEADERS.ATTACHMENTS);
  ensureSheet_(ss, SHEET_NAMES.MISSED_ACKS_PREFIX + currentYear, HEADERS.MISSED_ACKS);

  ensureSheet_(ss, SHEET_NAMES.REQUESTS_PREFIX + currentYear, HEADERS.REQUESTS);
  ensureSheet_(ss, SHEET_NAMES.FIELD_DUTIES_PREFIX + currentYear, HEADERS.FIELD_DUTIES);
  ensureSheet_(ss, SHEET_NAMES.GENERAL_177_PREFIX + currentYear, HEADERS.GENERAL_177);
  ensureSheet_(ss, SHEET_NAMES.ATTENDANCE_PREFIX + currentYear, HEADERS.ATTENDANCE);
  ensureSheet_(ss, SHEET_NAMES.HOLIDAYS_PREFIX + currentYear, HEADERS.HOLIDAYS);
  ensureSheet_(ss, SHEET_NAMES.AUDIT_PREFIX + currentYear, HEADERS.AUDIT);
  ensureSheet_(ss, SHEET_NAMES.BALANCES_PREFIX + currentYear, HEADERS.USER_BALANCES);

  try {
    CacheService.getScriptCache().put('schema_v2_ready_' + currentYear, '1', 1800);
  } catch (ignore) {}

  return { ok: true, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName() };
}

/**
 * One-time Authorization Helper (Run from Apps Script Editor toolbar to grant UrlFetchApp permission for SSO).
 * Does NOT modify or delete any Google Sheet data.
 */
function authorizeSsoExternalRequest() {
  var resp = UrlFetchApp.fetch('https://www.googleapis.com/generate_204', {
    method: 'get',
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  Logger.log('SUCCESS: External request (UrlFetchApp) authorized! HTTP ' + code);
  return { ok: true, httpStatus: code };
}

function ensureSchemaReady_(ss) {
  var currentYear = String(new Date().getFullYear());
  try {
    var cached = CacheService.getScriptCache().get('schema_v2_ready_' + currentYear);
    if (cached === '1' && ss.getSheetByName(SHEET_NAMES.USERS) && ss.getSheetByName(SHEET_NAMES.AUTH)) {
      return;
    }
  } catch (ignore) {}
  initializeSpreadsheet();
}

/**
 * Recovery Utility (Run directly from Apps Script Editor toolbar if Super Admin cannot sign in).
 * Repairs missing/incompatible Auth_Credentials, re-activates Super Admin, clears login lockout,
 * and prints the temporary password in the Execution Log.
 */
function resetSuperAdminPassword() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initializeSpreadsheet();
  var users = loadUsersFromSheets_(ss);
  var superUsers = users.filter(function (u) { return u.role === 'SUPER_ADMIN'; });
  if (superUsers.length === 0) {
    Logger.log('No SUPER_ADMIN row found in Users sheet. Open the web portal to run First-Run Setup.');
    return { ok: false, message: 'No SUPER_ADMIN found in Users sheet.' };
  }

  var props = PropertiesService.getScriptProperties();
  var customResetPw = cleanStrGs_(props.getProperty('SUPER_ADMIN_RESET_PW') || '', 80);
  var tempPw = (customResetPw && customResetPw.length >= 8) ? customResetPw : ('MdsAdmin#' + randomHex_(3));
  var authMap = loadAuthMapFromSheets_(ss);
  var repaired = [];

  superUsers.forEach(function (su) {
    var salt = randomHex_(16);
    var prevVer = (authMap[su.id] && authMap[su.id].tokenVersion) ? authMap[su.id].tokenVersion : 1;
    authMap[su.id] = {
      userId: su.id,
      passwordHash: hashPasswordGs_(tempPw, salt, 2000, true),
      passwordSalt: salt,
      tokenVersion: prevVer + 1
    };
    su.active = true;
    su.mustChangePassword = true;
    if (su.username) clearRateLimitGs_(normalizeIdGs_(su.username).toLowerCase());
    if (su.email) clearRateLimitGs_(normalizeIdGs_(su.email).toLowerCase());
    repaired.push({
      id: su.id,
      username: su.username || '',
      email: su.email || '',
      fullName: su.fullName || ''
    });
  });

  saveUsersAndYearlyBalances_(ss, users);
  saveAuthMapToSheets_(ss, authMap);
  if (customResetPw) {
    props.deleteProperty('SUPER_ADMIN_RESET_PW');
  }
  Logger.log('Super Admin login repaired! Accounts: ' + JSON.stringify(repaired) + ' | Temporary Password: ' + tempPw);
  return { ok: true, accounts: repaired, tempPassword: tempPw };
}

function migrateUnchangedPasswordsLeave2026IfNeeded_(ss, users, authMap) {
  try {
    if (CacheService.getScriptCache().get('common_pw_leave2026_done') === '1') return 0;
  } catch (ignore) {}
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('COMMON_PW_LEAVE2026_DONE') === '1') {
    try { CacheService.getScriptCache().put('common_pw_leave2026_done', '1', 21600); } catch (ignore) {}
    return 0;
  }
  var updatedCount = 0;
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (u.role !== 'SUPER_ADMIN' && u.mustChangePassword) {
      var salt = randomHex_(16);
      var prevVer = (authMap[u.id] && authMap[u.id].tokenVersion) ? authMap[u.id].tokenVersion : 1;
      authMap[u.id] = {
        userId: u.id,
        passwordHash: hashPasswordGs_('Leave@2026', salt, 2000, true),
        passwordSalt: salt,
        tokenVersion: prevVer + 1
      };
      u.mustChangePassword = true;
      updatedCount += 1;
    }
  }
  if (updatedCount > 0) {
    saveAuthMapToSheets_(ss, authMap);
  }
  try {
    props.setProperty('COMMON_PW_LEAVE2026_DONE', '1');
    CacheService.getScriptCache().put('common_pw_leave2026_done', '1', 21600);
  } catch (ignore) {}
  return updatedCount;
}

/**
 * Updates common temporary password to Leave@2026 for all non-Super-Admin officers
 * who still have MustChangePassword = TRUE (haven't changed their initial password yet).
 */
function resetUnchangedPasswordsToLeave2026() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initializeSpreadsheet();
  var users = loadUsersFromSheets_(ss);
  var authMap = loadAuthMapFromSheets_(ss);
  var updatedCount = 0;
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (u.role !== 'SUPER_ADMIN' && u.mustChangePassword) {
      var salt = randomHex_(16);
      var prevVer = (authMap[u.id] && authMap[u.id].tokenVersion) ? authMap[u.id].tokenVersion : 1;
      authMap[u.id] = {
        userId: u.id,
        passwordHash: hashPasswordGs_('Leave@2026', salt, 2000, true),
        passwordSalt: salt,
        tokenVersion: prevVer + 1
      };
      u.mustChangePassword = true;
      updatedCount += 1;
    }
  }
  if (updatedCount > 0) {
    saveAuthMapToSheets_(ss, authMap);
  }
  try {
    PropertiesService.getScriptProperties().setProperty('COMMON_PW_LEAVE2026_DONE', '1');
  } catch (ignore) {}
  Logger.log('Updated unchanged officer passwords to Leave@2026. Count: ' + updatedCount);
  return { ok: true, updatedCount: updatedCount };
}

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#1E3A5F')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
    return sheet;
  }

  var existingLastCol = Math.max(1, sheet.getLastColumn());
  var currentHeaders = sheet.getRange(1, 1, 1, existingLastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var existingSet = {};
  for (var i = 0; i < currentHeaders.length; i++) {
    if (currentHeaders[i]) existingSet[currentHeaders[i]] = true;
  }
  var missing = [];
  for (var j = 0; j < headers.length; j++) {
    if (!existingSet[headers[j]]) missing.push(headers[j]);
  }
  if (missing.length > 0) {
    var startCol = currentHeaders.length + 1;
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
    sheet.getRange(1, startCol, 1, missing.length)
      .setFontWeight('bold')
      .setBackground('#1E3A5F')
      .setFontColor('#FFFFFF');
  }
  return sheet;
}

function writeTableByHeaders_(sheet, expectedHeaders, rowObjects) {
  var lastCol = Math.max(expectedHeaders.length, sheet.getLastColumn());
  var sheetHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
  }
  if (!rowObjects || rowObjects.length === 0) return;

  var rows = rowObjects.map(function (obj) {
    return sheetHeaders.map(function (colName) {
      return colName && obj.hasOwnProperty(colName) ? clampCell_(obj[colName]) : '';
    });
  });
  for (var ci = 0; ci < sheetHeaders.length; ci++) {
    if (/(?:Date|Time|Month)$/.test(sheetHeaders[ci])) {
      sheet.getRange(2, ci + 1, rows.length, 1).setNumberFormat('@');
    }
  }
  sheet.getRange(2, 1, rows.length, sheetHeaders.length).setValues(rows);
}

function clearYearlySheetsNotInMap_(ss, prefix, activeYearsMap) {
  var regex = new RegExp('^' + prefix + '\\d{4}$');
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    var name = sh.getName();
    if (regex.test(name)) {
      var yr = name.slice(prefix.length);
      if (!activeYearsMap[yr] && sh.getLastRow() > 1) {
        sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(1, sh.getLastColumn())).clearContent();
      }
    }
  }
}

function readTableAsObjects_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var hasAny = false;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = row[c];
      if (val !== '' && val !== null && val !== undefined) hasAny = true;
      obj[key] = val;
    }
    if (hasAny) out.push(obj);
  }
  return out;
}

function readPrefixedAndLegacySheets_(ss, prefix, legacyName) {
  var allRows = [];
  var regex = new RegExp('^' + prefix + '\\d{4}$');
  var sheets = ss.getSheets();
  var yearSheets = [];
  for (var i = 0; i < sheets.length; i++) {
    if (regex.test(sheets[i].getName())) {
      yearSheets.push(sheets[i]);
    }
  }
  yearSheets.sort(function (a, b) {
    return b.getName().localeCompare(a.getName());
  });
  for (var j = 0; j < yearSheets.length; j++) {
    var yrRows = readTableAsObjects_(yearSheets[j]);
    for (var k = 0; k < yrRows.length; k++) {
      allRows.push(yrRows[k]);
    }
  }
  if (legacyName) {
    var legacySheet = ss.getSheetByName(legacyName);
    if (legacySheet) {
      var legRows = readTableAsObjects_(legacySheet);
      for (var m = 0; m < legRows.length; m++) {
        allRows.push(legRows[m]);
      }
    }
  }
  return allRows;
}

function toNum_(val, fallback) {
  if (val === '' || val === null || val === undefined) return (fallback !== undefined ? fallback : 0);
  var n = Number(val);
  return isNaN(n) ? (fallback !== undefined ? fallback : 0) : n;
}

function toBool_(val, fallback) {
  if (typeof val === 'boolean') return val;
  var s = String(val || '').trim().toUpperCase();
  if (s === 'TRUE' || s === 'YES' || s === '1') return true;
  if (s === 'FALSE' || s === 'NO' || s === '0') return false;
  return Boolean(fallback);
}

function toIsoDate_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Colombo', 'yyyy-MM-dd');
  }
  var s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (s && /GMT|UTC/i.test(s)) {
    var parsed = new Date(s);
    if (!isNaN(parsed.getTime())) return Utilities.formatDate(parsed, 'Asia/Colombo', 'yyyy-MM-dd');
  }
  return s;
}

function toIsoMonth_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Colombo', 'yyyy-MM');
  }
  var s = String(val || '').trim();
  if (/^\d{4}-\d{2}/.test(s)) return s.slice(0, 7);
  return s;
}

function toIsoTimestamp_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toISOString();
  }
  return String(val || '').trim();
}

/* ---------- State Serialization & Deserialization Helpers ---------- */

function mapUserToRow_(u) {
  var b = u.balance || {};
  return {
    ID: u.id || '',
    EmployeeCode: u.employeeCode || '',
    FingerprintID: u.fingerprintId || '',
    NIC: u.nic || '',
    Username: u.username || '',
    Email: u.email || '',
    FullName: u.fullName || '',
    Designation: u.designation || '',
    Division: u.division || '',
    GNDivision: u.gnDivision || '',
    WorkStation: u.workStation || '',
    FingerprintPolicy: u.fingerprintPolicy || '',
    FingerprintRequiredDay: u.fingerprintRequiredDay ? String(u.fingerprintRequiredDay) : '',
    AssignedDesignations: Array.isArray(u.assignedDesignations) ? JSON.stringify(u.assignedDesignations) : '',
    Phone: u.phone || '',
    Address: u.address || '',
    AvatarUrl: u.avatarUrl || '',
    Role: u.role || 'USER',
    IsClaimOfficer: u.isClaimOfficer ? 'TRUE' : 'FALSE',
    IsAccountsBranchOfficer: u.isAccountsBranchOfficer ? 'TRUE' : 'FALSE',
    IsFinancialOfficer: u.isFinancialOfficer ? 'TRUE' : 'FALSE',
    IsPayApproveOfficer: u.isPayApproveOfficer ? 'TRUE' : 'FALSE',
    IsAccountant: u.isAccountant ? 'TRUE' : 'FALSE',
    AppointmentType: u.appointmentType || 'PERMANENT',
    AppointmentDate: u.appointmentDate || '',
    Active: u.active !== false ? 'TRUE' : 'FALSE',
    MustChangePassword: u.mustChangePassword ? 'TRUE' : 'FALSE',
    CasualAllocated: toNum_(b.casualAllocated, 21),
    CasualUsed: toNum_(b.casualUsed, 0),
    VacationAllocated: toNum_(b.vacationAllocated, 24),
    VacationCarriedForward: toNum_(b.vacationCarriedForward, 0),
    VacationUsed: toNum_(b.vacationUsed, 0),
    MedicalAllocated: toNum_(b.medicalAllocated, 21),
    MedicalUsed: toNum_(b.medicalUsed, 0),
    DutyUsed: toNum_(b.dutyUsed, 0),
    NoPayUsed: toNum_(b.noPayUsed, 0),
    SpecialUsed: toNum_(b.specialUsed, 0),
    SpecialNotesJSON: u.specialNotes ? JSON.stringify(u.specialNotes) : '',
    CreatedAt: u.createdAt || ''
  };
}

function mapRequestToRow_(r) {
  return {
    ID: r.id || '',
    RefNumber: r.refNumber || '',
    UserID: r.userId || '',
    EmployeeCode: r.employeeCode || '',
    EmployeeName: r.employeeName || '',
    Designation: r.designation || '',
    Division: r.division || '',
    LeaveType: r.leaveType || '',
    StartDate: r.startDate || '',
    EndDate: r.endDate || '',
    ReturnToServiceDate: r.returnToServiceDate || '',
    WorkingDays: toNum_(r.workingDays, 0),
    BalanceImpact: r.balanceImpact || '',
    LapsedSourceYear: r.lapsedSourceYear || '',
    DurationMonths: r.durationMonths !== undefined && r.durationMonths !== '' ? toNum_(r.durationMonths, 0) : '',
    DurationDays: r.durationDays !== undefined && r.durationDays !== '' ? toNum_(r.durationDays, 0) : '',
    HalfDaySession: r.halfDaySession || '',
    HalfDayEdge: r.halfDayEdge || '',
    ShortLeaveSlot: r.shortLeaveSlot || '',
    Reason: r.reason || '',
    AddressDuringLeave: r.addressDuringLeave || '',
    ContactPhone: r.contactPhone || '',
    CoveringOfficerId: r.coveringOfficerId || '',
    CoveringOfficerName: r.coveringOfficerName || '',
    CoveringStatus: r.coveringStatus || '',
    CoveringAcceptedAt: r.coveringAcceptedAt || '',
    CoveringAcceptedBy: r.coveringAcceptedBy || '',
    RecommendOfficerId: r.recommendOfficerId || '',
    RecommendOfficerName: r.recommendOfficerName || '',
    ApproveOfficerId: r.approveOfficerId || '',
    ApproveOfficerName: r.approveOfficerName || '',
    MedicalCertRef: r.medicalCertRef || '',
    MedicalLetterName: r.medicalLetterName || '',
    MedicalLetterMime: r.medicalLetterMime || '',
    MedicalLetterSize: r.medicalLetterSize ? Number(r.medicalLetterSize) : '',
    HasMedicalLetter: (r.hasMedicalLetter || r.medicalLetterDataUrl) ? 'YES' : 'NO',
    DutyLetterName: r.dutyLetterName || '',
    DutyLetterMime: r.dutyLetterMime || '',
    DutyLetterSize: r.dutyLetterSize ? Number(r.dutyLetterSize) : '',
    HasDutyLetter: (r.hasDutyLetter || r.dutyLetterDataUrl) ? 'YES' : 'NO',
    RequiresMc: r.requiresMc ? 'YES' : 'NO',
    RequiresSuperAdmin: r.requiresSuperAdmin ? 'YES' : 'NO',
    Status: r.status || 'PENDING',
    RecommendedBy: r.recommendedBy || '',
    RecommendedAt: r.recommendedAt || '',
    RecommendationNote: r.recommendationNote || '',
    ReviewedBy: r.reviewedBy || '',
    ReviewedAt: r.reviewedAt || '',
    ReviewNote: r.reviewNote || '',
    IsManualEntry: r.isManualEntry ? 'YES' : 'NO',
    ReversedAt: r.reversedAt || '',
    ReverseReason: r.reverseReason || '',
    CorrectedAt: r.correctedAt || '',
    CorrectedBy: r.correctedBy || '',
    CorrectionNote: r.correctionNote || '',
    VerificationCode: r.verificationCode || '',
    CreatedAt: r.createdAt || '',
    UpdatedAt: r.updatedAt || ''
  };
}

function loadUsersFromSheets_(ss) {
  var currentYrStr = String(new Date().getFullYear());
  var rawYearlyBalances = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.BALANCES_PREFIX, '');
  var balNotesByUser = {};
  var currentYearBalByUser = {};
  var pastYearBalByUser = {};
  rawYearlyBalances.forEach(function (row) {
    var uid = String(row.UserID || '').trim();
    var yr = String(row.Year || '').trim();
    if (!uid || !yr) return;
    var note = String(row.SpecialNote || '').trim();
    if (note) {
      if (!balNotesByUser[uid]) balNotesByUser[uid] = {};
      balNotesByUser[uid][yr] = note;
    }
    if (yr === currentYrStr && row.CasualAllocated !== '' && row.CasualAllocated !== undefined) {
      currentYearBalByUser[uid] = row;
    } else if (/^\d{4}$/.test(yr) && Number(yr) < Number(currentYrStr) && (row.CasualUsed !== '' || row.VacationUsed !== '' || row.CasualAllocated !== '')) {
      if (!pastYearBalByUser[uid]) pastYearBalByUser[uid] = {};
      pastYearBalByUser[uid][yr] = {
        year: Number(yr),
        casualAllocated: toNum_(row.CasualAllocated, 21),
        casualUsed: toNum_(row.CasualUsed, 0),
        vacationAllocated: toNum_(row.VacationAllocated, 24),
        vacationUsed: toNum_(row.VacationUsed, 0)
      };
    }
  });

  var rawUsers = readTableAsObjects_(ss.getSheetByName(SHEET_NAMES.USERS));
  return rawUsers.map(function (row) {
    var uid = String(row.ID || '').trim();
    var assignedDesignations;
    if (row.AssignedDesignations) {
      try {
        var parsedDesig = JSON.parse(String(row.AssignedDesignations));
        if (Array.isArray(parsedDesig)) assignedDesignations = parsedDesig;
      } catch (ignore) {}
    }
    var specialNotes = {};
    if (row.SpecialNotesJSON) {
      try {
        var parsedNotes = JSON.parse(String(row.SpecialNotesJSON));
        if (parsedNotes && typeof parsedNotes === 'object') {
          Object.keys(parsedNotes).forEach(function (k) {
            if (parsedNotes[k]) specialNotes[k] = parsedNotes[k];
          });
        }
      } catch (ignore) {}
    }
    if (balNotesByUser[uid]) {
      Object.keys(balNotesByUser[uid]).forEach(function (yrKey) {
        specialNotes[yrKey] = balNotesByUser[uid][yrKey];
      });
    }
    var apptDate = toIsoDate_(row.AppointmentDate) || toIsoDate_(new Date());
    var balSrc = currentYearBalByUser[uid] || row;

    var parsedRole = String(row.Role || 'USER').trim().toUpperCase();
    var parsedUsername = String(row.Username || '').trim() || undefined;
    var parsedFullName = String(row.FullName || '').trim() || (parsedRole === 'SUPER_ADMIN' ? (parsedUsername || 'Divisional Secretary') : '');

    return {
      id: uid,
      employeeCode: String(row.EmployeeCode || '').trim(),
      fingerprintId: String(row.FingerprintID || '').trim() || undefined,
      nic: String(row.NIC || '').trim(),
      username: parsedUsername,
      email: String(row.Email || '').trim(),
      fullName: parsedFullName,
      designation: String(row.Designation || '').trim(),
      division: String(row.Division || '').trim(),
      gnDivision: String(row.GNDivision || '').trim() || undefined,
      workStation: normalizeWorkStationGs_(row.WorkStation),
      fingerprintPolicy: normalizeFpPolicyGs_(row.FingerprintPolicy),
      fingerprintRequiredDay: normalizeFpDayGs_(row.FingerprintRequiredDay),
      assignedDesignations: assignedDesignations,
      phone: String(row.Phone || '').trim() || undefined,
      address: String(row.Address || '').trim() || undefined,
      avatarUrl: String(row.AvatarUrl || '').trim() || undefined,
      role: parsedRole,
      isClaimOfficer: toBool_(row.IsClaimOfficer, false),
      isAccountsBranchOfficer: toBool_(row.IsAccountsBranchOfficer, false),
      isFinancialOfficer: toBool_(row.IsFinancialOfficer, false),
      isPayApproveOfficer: toBool_(row.IsPayApproveOfficer, false),
      isAccountant: toBool_(row.IsAccountant, false),
      appointmentType: String(row.AppointmentType || 'PERMANENT').trim().toUpperCase(),
      appointmentDate: apptDate,
      active: toBool_(row.Active, true),
      mustChangePassword: toBool_(row.MustChangePassword, false),
      balance: {
        year: new Date().getFullYear(),
        casualAllocated: toNum_(balSrc.CasualAllocated, 21),
        casualUsed: toNum_(balSrc.CasualUsed, 0),
        vacationAllocated: toNum_(balSrc.VacationAllocated, 24),
        vacationCarriedForward: toNum_(balSrc.VacationCarriedForward, 0),
        vacationUsed: toNum_(balSrc.VacationUsed, 0),
        medicalAllocated: toNum_(balSrc.MedicalAllocated, 21),
        medicalUsed: toNum_(balSrc.MedicalUsed, 0),
        dutyUsed: toNum_(balSrc.DutyUsed, 0),
        noPayUsed: toNum_(balSrc.NoPayUsed, 0),
        specialUsed: toNum_(balSrc.SpecialUsed, 0)
      },
      pastBalances: pastYearBalByUser[uid] || undefined,
      specialNotes: Object.keys(specialNotes).length > 0 ? specialNotes : undefined,
      createdAt: toIsoTimestamp_(row.CreatedAt) || new Date().toISOString()
    };
  }).filter(function (u) { return Boolean(u.id && (u.fullName || u.role === 'SUPER_ADMIN')); });
}

function saveUsersAndYearlyBalances_(ss, users) {
  var currentYear = String(new Date().getFullYear());
  writeTableByHeaders_(ensureSheet_(ss, SHEET_NAMES.USERS, HEADERS.USERS), HEADERS.USERS, users.map(mapUserToRow_));

  var balByYear = {};
  balByYear[currentYear] = [];
  users.forEach(function (u) {
    var b = u.balance || {};
    var balYear = String(b.year || currentYear);
    if (!balByYear[balYear]) balByYear[balYear] = [];
    var notesMap = (u.specialNotes && typeof u.specialNotes === 'object') ? u.specialNotes : {};
    var pastMap = (u.pastBalances && typeof u.pastBalances === 'object') ? u.pastBalances : {};
    var handledYears = {};
    handledYears[balYear] = true;

    balByYear[balYear].push({
      UserID: u.id || '',
      EmployeeCode: u.employeeCode || '',
      NIC: u.nic || '',
      FullName: u.fullName || '',
      Year: balYear,
      CasualAllocated: toNum_(b.casualAllocated, 21),
      CasualUsed: toNum_(b.casualUsed, 0),
      VacationAllocated: toNum_(b.vacationAllocated, 24),
      VacationCarriedForward: toNum_(b.vacationCarriedForward, 0),
      VacationUsed: toNum_(b.vacationUsed, 0),
      MedicalAllocated: toNum_(b.medicalAllocated, 21),
      MedicalUsed: toNum_(b.medicalUsed, 0),
      DutyUsed: toNum_(b.dutyUsed, 0),
      NoPayUsed: toNum_(b.noPayUsed, 0),
      SpecialUsed: toNum_(b.specialUsed, 0),
      SpecialNote: notesMap[balYear] || ''
    });

    Object.keys(pastMap).forEach(function (pYr) {
      if (/^\d{4}$/.test(pYr) && pYr !== balYear && pastMap[pYr]) {
        handledYears[pYr] = true;
        var pb = pastMap[pYr];
        if (!balByYear[pYr]) balByYear[pYr] = [];
        balByYear[pYr].push({
          UserID: u.id || '',
          EmployeeCode: u.employeeCode || '',
          NIC: u.nic || '',
          FullName: u.fullName || '',
          Year: pYr,
          CasualAllocated: toNum_(pb.casualAllocated, 21),
          CasualUsed: toNum_(pb.casualUsed, 0),
          VacationAllocated: toNum_(pb.vacationAllocated, 24),
          VacationCarriedForward: 0,
          VacationUsed: toNum_(pb.vacationUsed, 0),
          MedicalAllocated: '', MedicalUsed: '', DutyUsed: '', NoPayUsed: '', SpecialUsed: '',
          SpecialNote: notesMap[pYr] || ''
        });
      }
    });

    Object.keys(notesMap).forEach(function (noteYr) {
      if (/^\d{4}$/.test(noteYr) && !handledYears[noteYr] && notesMap[noteYr]) {
        if (!balByYear[noteYr]) balByYear[noteYr] = [];
        balByYear[noteYr].push({
          UserID: u.id || '',
          EmployeeCode: u.employeeCode || '',
          NIC: u.nic || '',
          FullName: u.fullName || '',
          Year: noteYr,
          CasualAllocated: '', CasualUsed: '', VacationAllocated: '',
          VacationCarriedForward: '', VacationUsed: '', MedicalAllocated: '',
          MedicalUsed: '', DutyUsed: '', NoPayUsed: '', SpecialUsed: '',
          SpecialNote: notesMap[noteYr]
        });
      }
    });
  });

  clearYearlySheetsNotInMap_(ss, SHEET_NAMES.BALANCES_PREFIX, balByYear);
  Object.keys(balByYear).forEach(function (yr) {
    var balSheet = ensureSheet_(ss, SHEET_NAMES.BALANCES_PREFIX + yr, HEADERS.USER_BALANCES);
    writeTableByHeaders_(balSheet, HEADERS.USER_BALANCES, balByYear[yr]);
  });
}

function loadAuthMapFromSheets_(ss) {
  var rawAuth = readTableAsObjects_(ss.getSheetByName(SHEET_NAMES.AUTH));
  var map = {};
  rawAuth.forEach(function (row) {
    var uid = String(row.UserID || '').trim();
    if (!uid) return;
    map[uid] = {
      userId: uid,
      passwordHash: String(row.PasswordHash || '').trim(),
      passwordSalt: String(row.PasswordSalt || '').trim(),
      tokenVersion: toNum_(row.TokenVersion, 1)
    };
  });
  return map;
}

function saveAuthMapToSheets_(ss, authMap) {
  var rows = Object.keys(authMap).map(function (uid) {
    var c = authMap[uid];
    return {
      UserID: c.userId || uid,
      PasswordHash: c.passwordHash || '',
      PasswordSalt: c.passwordSalt || '',
      TokenVersion: toNum_(c.tokenVersion, 1)
    };
  });
  writeTableByHeaders_(ensureSheet_(ss, SHEET_NAMES.AUTH, HEADERS.AUTH), HEADERS.AUTH, rows);
}

function loadRequestsFromSheets_(ss) {
  var rawRequests = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.REQUESTS_PREFIX, SHEET_NAMES.LEGACY_REQUESTS);
  var reqSeen = {};
  var requests = [];
  rawRequests.forEach(function (row) {
    var reqId = String(row.ID || '').trim();
    var refNum = String(row.RefNumber || '').trim();
    if (!reqId || !refNum || reqSeen[reqId]) return;
    reqSeen[reqId] = true;
    requests.push({
      id: reqId,
      refNumber: refNum,
      userId: String(row.UserID || '').trim(),
      employeeCode: String(row.EmployeeCode || '').trim(),
      employeeName: String(row.EmployeeName || '').trim(),
      designation: String(row.Designation || '').trim(),
      division: String(row.Division || '').trim(),
      leaveType: String(row.LeaveType || 'CASUAL').trim().toUpperCase(),
      startDate: toIsoDate_(row.StartDate),
      endDate: toIsoDate_(row.EndDate),
      returnToServiceDate: toIsoDate_(row.ReturnToServiceDate) || undefined,
      workingDays: toNum_(row.WorkingDays, 1),
      balanceImpact: (String(row.BalanceImpact || '').trim().toUpperCase() === 'NO_PAY' ? 'NO_PAY' : (String(row.BalanceImpact || '').trim().toUpperCase() === 'VACATION' ? 'VACATION' : undefined)),
      lapsedSourceYear: String(row.LapsedSourceYear || '').trim() || undefined,
      durationMonths: (row.DurationMonths !== '' && row.DurationMonths !== undefined && !isNaN(Number(row.DurationMonths))) ? Number(row.DurationMonths) : undefined,
      durationDays: (row.DurationDays !== '' && row.DurationDays !== undefined && !isNaN(Number(row.DurationDays))) ? Number(row.DurationDays) : undefined,
      halfDaySession: String(row.HalfDaySession || '').trim() || undefined,
      halfDayEdge: (function (v) { var u = String(v || '').trim().toUpperCase(); return (u === 'START_AFTERNOON' || u === 'END_MORNING') ? u : undefined; })(row.HalfDayEdge),
      shortLeaveSlot: String(row.ShortLeaveSlot || '').trim() || undefined,
      reason: String(row.Reason || '').trim(),
      addressDuringLeave: String(row.AddressDuringLeave || '').trim(),
      contactPhone: String(row.ContactPhone || '').trim(),
      coveringOfficerId: String(row.CoveringOfficerId || '').trim() || undefined,
      coveringOfficerName: String(row.CoveringOfficerName || row.CoveringOfficer || '').trim() || undefined,
      coveringStatus: String(row.CoveringStatus || '').trim().toUpperCase() || undefined,
      coveringAcceptedAt: toIsoTimestamp_(row.CoveringAcceptedAt) || undefined,
      coveringAcceptedBy: String(row.CoveringAcceptedBy || '').trim() || undefined,
      recommendOfficerId: String(row.RecommendOfficerId || '').trim() || undefined,
      recommendOfficerName: String(row.RecommendOfficerName || '').trim() || undefined,
      approveOfficerId: String(row.ApproveOfficerId || '').trim() || undefined,
      approveOfficerName: String(row.ApproveOfficerName || '').trim() || undefined,
      medicalCertRef: String(row.MedicalCertRef || '').trim() || undefined,
      medicalLetterName: String(row.MedicalLetterName || '').trim() || undefined,
      medicalLetterMime: String(row.MedicalLetterMime || '').trim() || undefined,
      medicalLetterSize: (row.MedicalLetterSize !== '' && row.MedicalLetterSize !== undefined) ? toNum_(row.MedicalLetterSize, 0) : undefined,
      hasMedicalLetter: toBool_(row.HasMedicalLetter, false),
      dutyLetterName: String(row.DutyLetterName || '').trim() || undefined,
      dutyLetterMime: String(row.DutyLetterMime || '').trim() || undefined,
      dutyLetterSize: (row.DutyLetterSize !== '' && row.DutyLetterSize !== undefined) ? toNum_(row.DutyLetterSize, 0) : undefined,
      hasDutyLetter: toBool_(row.HasDutyLetter, false),
      requiresMc: toBool_(row.RequiresMc, false),
      requiresSuperAdmin: toBool_(row.RequiresSuperAdmin, false),
      status: String(row.Status || 'PENDING').trim().toUpperCase(),
      recommendedBy: String(row.RecommendedBy || '').trim() || undefined,
      recommendedAt: toIsoTimestamp_(row.RecommendedAt) || undefined,
      recommendationNote: String(row.RecommendationNote || '').trim() || undefined,
      reviewedBy: String(row.ReviewedBy || '').trim() || undefined,
      reviewedAt: toIsoTimestamp_(row.ReviewedAt) || undefined,
      reviewNote: String(row.ReviewNote || '').trim() || undefined,
      isManualEntry: toBool_(row.IsManualEntry, false) || undefined,
      reversedAt: toIsoTimestamp_(row.ReversedAt) || undefined,
      reverseReason: String(row.ReverseReason || '').trim() || undefined,
      correctedAt: toIsoTimestamp_(row.CorrectedAt) || undefined,
      correctedBy: String(row.CorrectedBy || '').trim() || undefined,
      correctionNote: String(row.CorrectionNote || '').trim() || undefined,
      verificationCode: String(row.VerificationCode || '').trim(),
      createdAt: toIsoTimestamp_(row.CreatedAt) || new Date().toISOString(),
      updatedAt: toIsoTimestamp_(row.UpdatedAt) || new Date().toISOString()
    });
  });
  requests.sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
  return requests;
}

function saveRequestsForYears_(ss, requests, targetYearsMap) {
  var currentYear = String(new Date().getFullYear());
  var reqByYear = {};
  requests.forEach(function (r) {
    var yr = extractYear_(r.startDate || r.createdAt, currentYear);
    if (targetYearsMap && !targetYearsMap[yr]) return;
    if (!reqByYear[yr]) reqByYear[yr] = [];
    reqByYear[yr].push(mapRequestToRow_(r));
  });
  if (!targetYearsMap) {
    clearYearlySheetsNotInMap_(ss, SHEET_NAMES.REQUESTS_PREFIX, reqByYear);
  } else {
    Object.keys(targetYearsMap).forEach(function (yr) {
      if (!reqByYear[yr]) reqByYear[yr] = [];
    });
  }
  Object.keys(reqByYear).forEach(function (yr) {
    var reqSheet = ensureSheet_(ss, SHEET_NAMES.REQUESTS_PREFIX + yr, HEADERS.REQUESTS);
    writeTableByHeaders_(reqSheet, HEADERS.REQUESTS, reqByYear[yr]);
  });
}

function appendRequestRowToSheet_(ss, reqObj, yr) {
  var sheetName = SHEET_NAMES.REQUESTS_PREFIX + yr;
  var sheet = ensureSheet_(ss, sheetName, HEADERS.REQUESTS);
  var lastCol = Math.max(HEADERS.REQUESTS.length, sheet.getLastColumn());
  var sheetHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var rowObj = mapRequestToRow_(reqObj);
  var rowArr = sheetHeaders.map(function (colName) {
    return colName && rowObj.hasOwnProperty(colName) ? clampCell_(rowObj[colName]) : '';
  });
  var nextRow = sheet.getLastRow() + 1;
  for (var ci = 0; ci < sheetHeaders.length; ci++) {
    if (/(?:Date|Time|Month)$/.test(sheetHeaders[ci])) {
      sheet.getRange(nextRow, ci + 1, 1, 1).setNumberFormat('@');
    }
  }
  sheet.getRange(nextRow, 1, 1, sheetHeaders.length).setValues([rowArr]);
}

function mapFieldDutyToRow_(fd) {
  return {
    ID: fd.id || '',
    RefNumber: fd.refNumber || '',
    UserID: fd.userId || '',
    EmployeeCode: fd.employeeCode || '',
    EmployeeName: fd.employeeName || '',
    Designation: fd.designation || '',
    Division: fd.division || '',
    DutyDate: fd.dutyDate || '',
    OfficeArrivalTime: fd.officeArrivalTime || '',
    OutTime: fd.outTime || '',
    InTime: fd.inTime || '',
    ServiceEndTime: fd.serviceEndTime || '',
    FieldHours: toNum_(fd.fieldHours, 0),
    Purpose: fd.purpose || '',
    Location: fd.location || '',
    ApproveOfficerId: fd.approveOfficerId || '',
    ApproveOfficerName: fd.approveOfficerName || '',
    Status: fd.status || 'PENDING',
    ApprovedBy: fd.approvedBy || '',
    ApprovedAt: fd.approvedAt || '',
    ApprovalNote: fd.approvalNote || '',
    EditedBy: fd.editedBy || '',
    EditedAt: fd.editedAt || '',
    EditNote: fd.editNote || '',
    CheckedById: fd.checkedById || '',
    CheckedByName: fd.checkedByName || '',
    CheckedAt: fd.checkedAt || '',
    CheckNote: fd.checkNote || '',
    CreatedAt: fd.createdAt || '',
    UpdatedAt: fd.updatedAt || ''
  };
}

function loadFieldDutiesFromSheets_(ss) {
  var raw = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.FIELD_DUTIES_PREFIX, '');
  var seen = {};
  var list = [];
  raw.forEach(function (row) {
    var fid = String(row.ID || '').trim();
    if (!fid || seen[fid]) return;
    seen[fid] = true;
    list.push({
      id: fid,
      refNumber: String(row.RefNumber || '').trim(),
      userId: String(row.UserID || '').trim(),
      employeeCode: String(row.EmployeeCode || '').trim(),
      employeeName: String(row.EmployeeName || '').trim(),
      designation: String(row.Designation || '').trim(),
      division: String(row.Division || '').trim(),
      dutyDate: toIsoDate_(row.DutyDate),
      officeArrivalTime: cleanTimeStrGs_(row.OfficeArrivalTime),
      outTime: cleanTimeStrGs_(row.OutTime) || '',
      inTime: cleanTimeStrGs_(row.InTime) || '',
      serviceEndTime: cleanTimeStrGs_(row.ServiceEndTime) || '',
      fieldHours: toNum_(row.FieldHours, 0),
      purpose: String(row.Purpose || '').trim(),
      location: String(row.Location || '').trim(),
      approveOfficerId: String(row.ApproveOfficerId || '').trim(),
      approveOfficerName: String(row.ApproveOfficerName || '').trim(),
      status: String(row.Status || 'PENDING').trim().toUpperCase(),
      approvedBy: String(row.ApprovedBy || '').trim() || undefined,
      approvedAt: toIsoTimestamp_(row.ApprovedAt) || undefined,
      approvalNote: String(row.ApprovalNote || '').trim() || undefined,
      editedBy: String(row.EditedBy || '').trim() || undefined,
      editedAt: toIsoTimestamp_(row.EditedAt) || undefined,
      editNote: String(row.EditNote || '').trim() || undefined,
      checkedById: String(row.CheckedById || '').trim() || undefined,
      checkedByName: String(row.CheckedByName || '').trim() || undefined,
      checkedAt: toIsoTimestamp_(row.CheckedAt) || undefined,
      checkNote: String(row.CheckNote || '').trim() || undefined,
      createdAt: toIsoTimestamp_(row.CreatedAt) || new Date().toISOString(),
      updatedAt: toIsoTimestamp_(row.UpdatedAt) || new Date().toISOString()
    });
  });
  list.sort(function (a, b) {
    return b.dutyDate.localeCompare(a.dutyDate) || b.createdAt.localeCompare(a.createdAt);
  });
  return list;
}

function saveFieldDutiesForYears_(ss, entries, targetYearsMap) {
  var currentYear = String(new Date().getFullYear());
  var byYear = {};
  entries.forEach(function (fd) {
    var yr = extractYear_(fd.dutyDate || fd.createdAt, currentYear);
    if (targetYearsMap && !targetYearsMap[yr]) return;
    if (!byYear[yr]) byYear[yr] = [];
    byYear[yr].push(mapFieldDutyToRow_(fd));
  });
  if (!targetYearsMap) {
    clearYearlySheetsNotInMap_(ss, SHEET_NAMES.FIELD_DUTIES_PREFIX, byYear);
  } else {
    Object.keys(targetYearsMap).forEach(function (yr) {
      if (!byYear[yr]) byYear[yr] = [];
    });
  }
  Object.keys(byYear).forEach(function (yr) {
    var sh = ensureSheet_(ss, SHEET_NAMES.FIELD_DUTIES_PREFIX + yr, HEADERS.FIELD_DUTIES);
    writeTableByHeaders_(sh, HEADERS.FIELD_DUTIES, byYear[yr]);
  });
}

function parseJsonArrGs_(val) {
  if (!val) return [];
  try {
    var parsed = JSON.parse(String(val));
    return Array.isArray(parsed) ? parsed : [];
  } catch (ignore) {
    return [];
  }
}

function roundMoneyGs_(val) {
  var n = Number(val);
  if (isNaN(n) || !isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function clampHoursGs_(val) {
  var n = Number(val);
  if (isNaN(n) || !isFinite(n) || n < 0) return 0;
  return Math.min(24, Math.round(n * 100) / 100);
}

function cleanTimeStrGs_(val) {
  if (val === null || val === undefined || val === '') return undefined;
  if (val instanceof Date && !isNaN(val.getTime())) {
    var tz = 'Asia/Colombo';
    try { tz = Session.getScriptTimeZone() || 'Asia/Colombo'; } catch (ignore) {}
    return Utilities.formatDate(val, tz, 'HH:mm');
  }
  var raw = String(val).trim();
  if (!raw) return undefined;
  var noGmt = raw.replace(/GMT[+-]\d{4}/gi, '');
  var exact = noGmt.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (exact) {
    return ('0' + Number(exact[1])).slice(-2) + ':' + exact[2];
  }
  if (/1899|1900|GMT|UTC|^\d{4}-\d{2}-\d{2}T/i.test(raw)) {
    var emb = noGmt.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);
    if (emb) {
      return ('0' + Number(emb[1])).slice(-2) + ':' + emb[2];
    }
  }
  return undefined;
}

function resolveClaimFormTypeGs_(c) {
  if (c && c.formType === 'GEN_35A') return 'GEN_35A';
  if (c && c.formType === 'GEN_177') return 'GEN_177';
  return (c && c.claimKind === 'OVERTIME') ? 'GEN_35A' : 'GEN_177';
}

function mapGeneral177ToRow_(c) {
  return {
    ID: c.id || '',
    RefNumber: c.refNumber || '',
    FormType: resolveClaimFormTypeGs_(c),
    ClaimKind: c.claimKind || (resolveClaimFormTypeGs_(c) === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY'),
    UserID: c.userId || '',
    EmployeeCode: c.employeeCode || '',
    NIC: c.nic || '',
    EmployeeName: c.employeeName || '',
    Designation: c.designation || '',
    Division: c.division || '',
    ClaimMonth: c.claimMonth || '',
    Headquarters: c.headquarters || '',
    SalaryScale: c.salaryScale || '',
    BasicSalary: c.basicSalary !== undefined ? c.basicSalary : '',
    CombinedAllowanceRate: c.combinedAllowanceRate !== undefined ? c.combinedAllowanceRate : '',
    OvertimeHourlyRate: c.overtimeHourlyRate !== undefined ? c.overtimeHourlyRate : '',
    VehicleType: c.vehicleType || '',
    VehicleRegNo: c.vehicleRegNo || '',
    MileageRate: c.mileageRate !== undefined ? c.mileageRate : '',
    VoteHead: c.voteHead || '',
    ItemsJSON: JSON.stringify(c.items || []),
    OvertimeItemsJSON: JSON.stringify(c.overtimeItems || []),
    TotalDistanceKm: toNum_(c.totalDistanceKm, 0),
    TotalFareAmount: toNum_(c.totalFareAmount, 0),
    TotalSubsistenceAmount: toNum_(c.totalSubsistenceAmount, 0),
    TotalLodgingAmount: toNum_(c.totalLodgingAmount, 0),
    TotalOtherExpenses: toNum_(c.totalOtherExpenses, 0),
    TotalOvertimeHours: toNum_(c.totalOvertimeHours, 0),
    TotalOvertimeAmount: toNum_(c.totalOvertimeAmount, 0),
    TotalClaimedAmount: toNum_(c.totalClaimedAmount, 0),
    OriginalTotalClaimedAmount: c.originalTotalClaimedAmount !== undefined ? toNum_(c.originalTotalClaimedAmount, 0) : '',
    DeclarationNote: c.declarationNote || '',
    Status: c.status || 'DRAFT',
    SubmittedAt: c.submittedAt || '',
    CheckedById: c.checkedById || '',
    CheckedByName: c.checkedByName || '',
    CheckedAt: c.checkedAt || '',
    CheckedNote: c.checkedNote || '',
    PayRecommendedById: c.payRecommendedById || '',
    PayRecommendedByName: c.payRecommendedByName || '',
    PayRecommendedAt: c.payRecommendedAt || '',
    PayRecommendNote: c.payRecommendNote || '',
    Gen177ApprovedById: c.gen177ApprovedById || '',
    Gen177ApprovedByName: c.gen177ApprovedByName || '',
    Gen177ApprovedAt: c.gen177ApprovedAt || '',
    Gen177ApproveNote: c.gen177ApproveNote || '',
    PaymentPreparedById: c.paymentPreparedById || '',
    PaymentPreparedByName: c.paymentPreparedByName || '',
    PaymentPreparedAt: c.paymentPreparedAt || '',
    AccountsCheckById: c.accountsCheckById || '',
    AccountsCheckByName: c.accountsCheckByName || '',
    AccountsCheckedAt: c.accountsCheckedAt || '',
    AccountsCheckNote: c.accountsCheckNote || '',
    VoucherNo: c.voucherNo || '',
    VoucherDate: c.voucherDate || '',
    VoucherAdjusted: c.voucherAdjusted ? 'TRUE' : 'FALSE',
    AdjustmentSummary: c.adjustmentSummary || '',
    PassedAmount: c.passedAmount !== undefined ? c.passedAmount : '',
    DeductionsAmount: c.deductionsAmount !== undefined ? c.deductionsAmount : '',
    NetPayableAmount: c.netPayableAmount !== undefined ? c.netPayableAmount : '',
    AccountBranchNote: c.accountBranchNote || '',
    PayApprovedById: c.payApprovedById || '',
    PayApprovedByName: c.payApprovedByName || '',
    PayApprovedAt: c.payApprovedAt || '',
    PayApproveNote: c.payApproveNote || '',
    PaymentReadyNotifiedAt: c.paymentReadyNotifiedAt || '',
    PaymentReadyMessage: c.paymentReadyMessage || '',
    PaymentReadyAckAt: c.paymentReadyAckAt || '',
    ReturnedBy: c.returnedBy || '',
    ReturnedAt: c.returnedAt || '',
    ReturnReason: c.returnReason || '',
    CreatedAt: c.createdAt || '',
    UpdatedAt: c.updatedAt || ''
  };
}

function loadGeneral177FromSheets_(ss) {
  var raw = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.GENERAL_177_PREFIX, '');
  var seen = {};
  var list = [];
  raw.forEach(function (row) {
    var cid = String(row.ID || '').trim();
    if (!cid || seen[cid]) return;
    seen[cid] = true;
    var fType = String(row.FormType || '').trim();
    var cKind = String(row.ClaimKind || '').trim();
    var resolvedType = fType === 'GEN_35A' ? 'GEN_35A' : (fType === 'GEN_177' ? 'GEN_177' : (cKind === 'OVERTIME' ? 'GEN_35A' : 'GEN_177'));
    list.push({
      id: cid,
      refNumber: String(row.RefNumber || '').trim(),
      formType: resolvedType,
      claimKind: cKind || (resolvedType === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY'),
      userId: String(row.UserID || '').trim(),
      employeeCode: String(row.EmployeeCode || '').trim(),
      nic: String(row.NIC || '').trim(),
      employeeName: String(row.EmployeeName || '').trim(),
      designation: String(row.Designation || '').trim(),
      division: String(row.Division || '').trim(),
      claimMonth: toIsoMonth_(row.ClaimMonth),
      headquarters: String(row.Headquarters || '').trim(),
      salaryScale: String(row.SalaryScale || '').trim() || undefined,
      basicSalary: (row.BasicSalary !== '' && row.BasicSalary !== undefined) ? toNum_(row.BasicSalary, 0) : undefined,
      combinedAllowanceRate: (row.CombinedAllowanceRate !== '' && row.CombinedAllowanceRate !== undefined) ? toNum_(row.CombinedAllowanceRate, 0) : undefined,
      overtimeHourlyRate: (row.OvertimeHourlyRate !== '' && row.OvertimeHourlyRate !== undefined) ? toNum_(row.OvertimeHourlyRate, 0) : undefined,
      vehicleType: String(row.VehicleType || '').trim(),
      vehicleRegNo: String(row.VehicleRegNo || '').trim() || undefined,
      mileageRate: (row.MileageRate !== '' && row.MileageRate !== undefined) ? toNum_(row.MileageRate, 0) : undefined,
      voteHead: String(row.VoteHead || '').trim() || undefined,
      items: parseJsonArrGs_(row.ItemsJSON),
      overtimeItems: parseJsonArrGs_(row.OvertimeItemsJSON),
      totalDistanceKm: toNum_(row.TotalDistanceKm, 0),
      totalFareAmount: toNum_(row.TotalFareAmount, 0),
      totalSubsistenceAmount: toNum_(row.TotalSubsistenceAmount, 0),
      totalLodgingAmount: toNum_(row.TotalLodgingAmount, 0),
      totalOtherExpenses: toNum_(row.TotalOtherExpenses, 0),
      totalOvertimeHours: toNum_(row.TotalOvertimeHours, 0),
      totalOvertimeAmount: toNum_(row.TotalOvertimeAmount, 0),
      totalClaimedAmount: toNum_(row.TotalClaimedAmount, 0),
      originalTotalClaimedAmount: (row.OriginalTotalClaimedAmount !== '' && row.OriginalTotalClaimedAmount !== undefined) ? toNum_(row.OriginalTotalClaimedAmount, 0) : undefined,
      declarationNote: String(row.DeclarationNote || '').trim() || undefined,
      status: String(row.Status || 'DRAFT').trim().toUpperCase(),
      submittedAt: toIsoTimestamp_(row.SubmittedAt) || undefined,
      checkedById: String(row.CheckedById || '').trim() || undefined,
      checkedByName: String(row.CheckedByName || '').trim() || undefined,
      checkedAt: toIsoTimestamp_(row.CheckedAt) || undefined,
      checkedNote: String(row.CheckedNote || '').trim() || undefined,
      payRecommendedById: String(row.PayRecommendedById || '').trim() || undefined,
      payRecommendedByName: String(row.PayRecommendedByName || '').trim() || undefined,
      payRecommendedAt: toIsoTimestamp_(row.PayRecommendedAt) || undefined,
      payRecommendNote: String(row.PayRecommendNote || '').trim() || undefined,
      gen177ApprovedById: String(row.Gen177ApprovedById || '').trim() || undefined,
      gen177ApprovedByName: String(row.Gen177ApprovedByName || '').trim() || undefined,
      gen177ApprovedAt: toIsoTimestamp_(row.Gen177ApprovedAt) || undefined,
      gen177ApproveNote: String(row.Gen177ApproveNote || '').trim() || undefined,
      paymentPreparedById: String(row.PaymentPreparedById || '').trim() || undefined,
      paymentPreparedByName: String(row.PaymentPreparedByName || '').trim() || undefined,
      paymentPreparedAt: toIsoTimestamp_(row.PaymentPreparedAt) || undefined,
      accountsCheckById: String(row.AccountsCheckById || '').trim() || undefined,
      accountsCheckByName: String(row.AccountsCheckByName || '').trim() || undefined,
      accountsCheckedAt: toIsoTimestamp_(row.AccountsCheckedAt) || undefined,
      accountsCheckNote: String(row.AccountsCheckNote || '').trim() || undefined,
      voucherNo: String(row.VoucherNo || '').trim() || undefined,
      voucherDate: toIsoDate_(row.VoucherDate) || undefined,
      voucherAdjusted: toBool_(row.VoucherAdjusted, false) || undefined,
      adjustmentSummary: String(row.AdjustmentSummary || '').trim() || undefined,
      passedAmount: (row.PassedAmount !== '' && row.PassedAmount !== undefined) ? toNum_(row.PassedAmount, 0) : undefined,
      deductionsAmount: (row.DeductionsAmount !== '' && row.DeductionsAmount !== undefined) ? toNum_(row.DeductionsAmount, 0) : undefined,
      netPayableAmount: (row.NetPayableAmount !== '' && row.NetPayableAmount !== undefined) ? toNum_(row.NetPayableAmount, 0) : undefined,
      accountBranchNote: String(row.AccountBranchNote || '').trim() || undefined,
      payApprovedById: String(row.PayApprovedById || '').trim() || undefined,
      payApprovedByName: String(row.PayApprovedByName || '').trim() || undefined,
      payApprovedAt: toIsoTimestamp_(row.PayApprovedAt) || undefined,
      payApproveNote: String(row.PayApproveNote || '').trim() || undefined,
      paymentReadyNotifiedAt: toIsoTimestamp_(row.PaymentReadyNotifiedAt) || undefined,
      paymentReadyMessage: String(row.PaymentReadyMessage || '').trim() || undefined,
      paymentReadyAckAt: toIsoTimestamp_(row.PaymentReadyAckAt) || undefined,
      returnedBy: String(row.ReturnedBy || '').trim() || undefined,
      returnedAt: toIsoTimestamp_(row.ReturnedAt) || undefined,
      returnReason: String(row.ReturnReason || '').trim() || undefined,
      createdAt: toIsoTimestamp_(row.CreatedAt) || new Date().toISOString(),
      updatedAt: toIsoTimestamp_(row.UpdatedAt) || new Date().toISOString()
    });
  });
  list.sort(function (a, b) {
    return b.claimMonth.localeCompare(a.claimMonth) || b.createdAt.localeCompare(a.createdAt);
  });
  return list;
}

function saveGeneral177ForYears_(ss, claims, targetYearsMap) {
  var currentYear = String(new Date().getFullYear());
  var byYear = {};
  (claims || []).forEach(function (c) {
    var yr = extractYear_(c.claimMonth || c.createdAt, currentYear);
    if (targetYearsMap && !targetYearsMap[yr]) return;
    if (!byYear[yr]) byYear[yr] = [];
    byYear[yr].push(mapGeneral177ToRow_(c));
  });
  if (!targetYearsMap) {
    clearYearlySheetsNotInMap_(ss, SHEET_NAMES.GENERAL_177_PREFIX, byYear);
  } else {
    Object.keys(targetYearsMap).forEach(function (yr) {
      if (!byYear[yr]) byYear[yr] = [];
    });
  }
  Object.keys(byYear).forEach(function (yr) {
    var sh = ensureSheet_(ss, SHEET_NAMES.GENERAL_177_PREFIX + yr, HEADERS.GENERAL_177);
    writeTableByHeaders_(sh, HEADERS.GENERAL_177, byYear[yr]);
  });
}

function mapAttendanceToRow_(a) {
  return {
    ID: a.id || '',
    UserID: a.userId || '',
    EmployeeCode: a.employeeCode || '',
    FingerprintID: a.fingerprintId || '',
    EmployeeName: a.employeeName || '',
    Designation: a.designation || '',
    Division: a.division || '',
    Date: a.date || '',
    OfficeArrivalTime: a.officeArrivalTime || '',
    OutTime: a.outTime || '',
    InTime: a.inTime || '',
    ServiceEndTime: a.serviceEndTime || '',
    PunchesJSON: JSON.stringify(a.punches || []),
    Source: a.source || 'FINGERPRINT_PDF',
    ScheduledStartTime: a.scheduledStartTime || '08:30',
    ScheduledEndTime: a.scheduledEndTime || '16:15',
    LateMinutes: toNum_(a.lateMinutes, 0),
    ExtraStayMinutes: toNum_(a.extraStayMinutes, 0),
    LateCoverStatus: a.lateCoverStatus || 'ON_TIME',
    LateCoverMinutes: a.lateCoverMinutes !== undefined ? toNum_(a.lateCoverMinutes, 0) : '',
    LateCoverNote: a.lateCoverNote || '',
    OvertimeHours: toNum_(a.overtimeHours, 0),
    OvertimeHourlyRate: a.overtimeHourlyRate !== undefined ? a.overtimeHourlyRate : '',
    OvertimeAmount: a.overtimeAmount !== undefined ? a.overtimeAmount : '',
    OvertimePurpose: a.overtimePurpose || '',
    OvertimeStatus: a.overtimeStatus || 'NONE',
    OvertimeApproveOfficerId: a.overtimeApproveOfficerId || '',
    OvertimeApproveOfficerName: a.overtimeApproveOfficerName || '',
    OvertimeApprovedBy: a.overtimeApprovedBy || '',
    OvertimeApprovedAt: a.overtimeApprovedAt || '',
    OvertimeApprovalNote: a.overtimeApprovalNote || '',
    MissedFingerprintFlag: a.missedFingerprintFlag ? 'TRUE' : 'FALSE',
    MissedFingerprintType: a.missedFingerprintType || 'NONE',
    MissedFingerprintNote: a.missedFingerprintNote || '',
    MissedAckAt: a.missedAckAt || '',
    MissedAckBy: a.missedAckBy || '',
    UserEditedAt: a.userEditedAt || '',
    UserEditedBy: a.userEditedBy || '',
    FinalEditedBy: a.finalEditedBy || '',
    FinalEditedAt: a.finalEditedAt || '',
    FinalEditNote: a.finalEditNote || '',
    IsFinalLocked: a.isFinalLocked ? 'TRUE' : 'FALSE',
    CreatedAt: a.createdAt || '',
    UpdatedAt: a.updatedAt || ''
  };
}

function loadAttendanceFromSheets_(ss) {
  var raw = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.ATTENDANCE_PREFIX, '');
  var seen = {};
  var list = [];
  raw.forEach(function (row) {
    var aid = String(row.ID || '').trim();
    if (!aid || seen[aid]) return;
    seen[aid] = true;
    list.push({
      id: aid,
      userId: String(row.UserID || '').trim(),
      employeeCode: String(row.EmployeeCode || '').trim(),
      fingerprintId: String(row.FingerprintID || '').trim() || undefined,
      employeeName: String(row.EmployeeName || '').trim(),
      designation: String(row.Designation || '').trim(),
      division: String(row.Division || '').trim(),
      date: toIsoDate_(row.Date),
      officeArrivalTime: cleanTimeStrGs_(row.OfficeArrivalTime),
      outTime: cleanTimeStrGs_(row.OutTime),
      inTime: cleanTimeStrGs_(row.InTime),
      serviceEndTime: cleanTimeStrGs_(row.ServiceEndTime),
      punches: parseJsonArrGs_(row.PunchesJSON).map(function (p) { return cleanTimeStrGs_(p) || ''; }).filter(function (p) { return Boolean(p); }),
      source: String(row.Source || 'FINGERPRINT_PDF').trim().toUpperCase(),
      scheduledStartTime: cleanTimeStrGs_(row.ScheduledStartTime) || '08:30',
      scheduledEndTime: cleanTimeStrGs_(row.ScheduledEndTime) || '16:15',
      lateMinutes: toNum_(row.LateMinutes, 0),
      extraStayMinutes: toNum_(row.ExtraStayMinutes, 0),
      lateCoverStatus: String(row.LateCoverStatus || 'ON_TIME').trim().toUpperCase(),
      lateCoverMinutes: (row.LateCoverMinutes !== '' && row.LateCoverMinutes !== undefined) ? toNum_(row.LateCoverMinutes, 0) : undefined,
      lateCoverNote: String(row.LateCoverNote || '').trim() || undefined,
      overtimeHours: toNum_(row.OvertimeHours, 0),
      overtimeHourlyRate: (row.OvertimeHourlyRate !== '' && row.OvertimeHourlyRate !== undefined) ? toNum_(row.OvertimeHourlyRate, 0) : undefined,
      overtimeAmount: (row.OvertimeAmount !== '' && row.OvertimeAmount !== undefined) ? toNum_(row.OvertimeAmount, 0) : undefined,
      overtimePurpose: String(row.OvertimePurpose || '').trim() || undefined,
      overtimeStatus: String(row.OvertimeStatus || 'NONE').trim().toUpperCase(),
      overtimeApproveOfficerId: String(row.OvertimeApproveOfficerId || '').trim() || undefined,
      overtimeApproveOfficerName: String(row.OvertimeApproveOfficerName || '').trim() || undefined,
      overtimeApprovedBy: String(row.OvertimeApprovedBy || '').trim() || undefined,
      overtimeApprovedAt: toIsoTimestamp_(row.OvertimeApprovedAt) || undefined,
      overtimeApprovalNote: String(row.OvertimeApprovalNote || '').trim() || undefined,
      missedFingerprintFlag: toBool_(row.MissedFingerprintFlag, false),
      missedFingerprintType: String(row.MissedFingerprintType || 'NONE').trim().toUpperCase(),
      missedFingerprintNote: String(row.MissedFingerprintNote || '').trim() || undefined,
      missedAckAt: toIsoTimestamp_(row.MissedAckAt) || undefined,
      missedAckBy: String(row.MissedAckBy || '').trim() || undefined,
      userEditedAt: toIsoTimestamp_(row.UserEditedAt) || undefined,
      userEditedBy: String(row.UserEditedBy || '').trim() || undefined,
      finalEditedBy: String(row.FinalEditedBy || '').trim() || undefined,
      finalEditedAt: toIsoTimestamp_(row.FinalEditedAt) || undefined,
      finalEditNote: String(row.FinalEditNote || '').trim() || undefined,
      isFinalLocked: toBool_(row.IsFinalLocked, false) || undefined,
      createdAt: toIsoTimestamp_(row.CreatedAt) || new Date().toISOString(),
      updatedAt: toIsoTimestamp_(row.UpdatedAt) || new Date().toISOString()
    });
  });
  list.sort(function (a, b) {
    return b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName);
  });
  return list;
}

function saveAttendanceForYears_(ss, records, targetYearsMap) {
  var currentYear = String(new Date().getFullYear());
  var byYear = {};
  (records || []).forEach(function (a) {
    var yr = extractYear_(a.date || a.createdAt, currentYear);
    if (targetYearsMap && !targetYearsMap[yr]) return;
    if (!byYear[yr]) byYear[yr] = [];
    byYear[yr].push(mapAttendanceToRow_(a));
  });
  if (!targetYearsMap) {
    clearYearlySheetsNotInMap_(ss, SHEET_NAMES.ATTENDANCE_PREFIX, byYear);
  } else {
    Object.keys(targetYearsMap).forEach(function (yr) {
      if (!byYear[yr]) byYear[yr] = [];
    });
  }
  Object.keys(byYear).forEach(function (yr) {
    var sh = ensureSheet_(ss, SHEET_NAMES.ATTENDANCE_PREFIX + yr, HEADERS.ATTENDANCE);
    writeTableByHeaders_(sh, HEADERS.ATTENDANCE, byYear[yr]);
  });
}

function loadMissedAcksFromSheets_(ss) {
  var raw = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.MISSED_ACKS_PREFIX, SHEET_NAMES.LEGACY_MISSED_ACKS);
  var seen = {};
  var list = [];
  raw.forEach(function (row) {
    var mid = String(row.ID || '').trim();
    var mUid = String(row.UserID || '').trim();
    var mDate = toIsoDate_(row.Date);
    if (!mid || !mUid || !mDate || seen[mid]) return;
    seen[mid] = true;
    list.push({
      id: mid,
      userId: mUid,
      date: mDate,
      recordId: String(row.RecordID || '').trim() || undefined,
      reason: String(row.Reason || '').trim() || undefined,
      acknowledgedAt: toIsoTimestamp_(row.AcknowledgedAt),
      acknowledgedBy: String(row.AcknowledgedBy || '').trim()
    });
  });
  return list;
}

function saveMissedAcksToSheets_(ss, acks, targetYearsMap) {
  var currentYear = String(new Date().getFullYear());
  var byYear = {};
  (acks || []).forEach(function (m) {
    var yr = extractYear_(m.date || m.acknowledgedAt, currentYear);
    if (targetYearsMap && !targetYearsMap[yr]) return;
    if (!byYear[yr]) byYear[yr] = [];
    byYear[yr].push({
      ID: m.id || '',
      UserID: m.userId || '',
      Date: m.date || '',
      RecordID: m.recordId || '',
      Reason: m.reason || '',
      AcknowledgedAt: m.acknowledgedAt || '',
      AcknowledgedBy: m.acknowledgedBy || ''
    });
  });
  if (!targetYearsMap) {
    clearYearlySheetsNotInMap_(ss, SHEET_NAMES.MISSED_ACKS_PREFIX, byYear);
  } else {
    Object.keys(targetYearsMap).forEach(function (yr) {
      if (!byYear[yr]) byYear[yr] = [];
    });
  }
  Object.keys(byYear).forEach(function (yr) {
    var sh = ensureSheet_(ss, SHEET_NAMES.MISSED_ACKS_PREFIX + yr, HEADERS.MISSED_ACKS);
    writeTableByHeaders_(sh, HEADERS.MISSED_ACKS, byYear[yr]);
  });
}

function normalizeCodeTokenGs_(val) {
  return String(val || '').trim().toUpperCase().replace(/[\s\-_/]+/g, '');
}
function stripLeadingZerosGs_(val) {
  return normalizeCodeTokenGs_(val).replace(/^0+/, '');
}
function extractDigitsGs_(val) {
  return String(val || '').replace(/\D+/g, '').replace(/^0+/, '');
}

function matchUserByFingerprintGs_(users, fpId, staffName) {
  var token = normalizeCodeTokenGs_(fpId);
  var tokenNoZero = stripLeadingZerosGs_(fpId);
  var digits = extractDigitsGs_(fpId);
  var i;
  if (token) {
    for (i = 0; i < users.length; i++) {
      if (users[i].role !== 'SUPER_ADMIN' && normalizeCodeTokenGs_(users[i].fingerprintId) === token) return users[i];
    }
    for (i = 0; i < users.length; i++) {
      if (users[i].role !== 'SUPER_ADMIN' && normalizeCodeTokenGs_(users[i].employeeCode) === token) return users[i];
    }
    if (tokenNoZero) {
      for (i = 0; i < users.length; i++) {
        if (users[i].role !== 'SUPER_ADMIN' && (stripLeadingZerosGs_(users[i].fingerprintId) === tokenNoZero || stripLeadingZerosGs_(users[i].employeeCode) === tokenNoZero)) return users[i];
      }
    }
    if (digits && digits.length >= 2) {
      var dMatches = users.filter(function (u) {
        return u.role !== 'SUPER_ADMIN' && (extractDigitsGs_(u.fingerprintId) === digits || extractDigitsGs_(u.employeeCode) === digits);
      });
      if (dMatches.length === 1) return dMatches[0];
    }
  }
  if (staffName && String(staffName).trim().length >= 4) {
    var cleanName = String(staffName).trim().toLowerCase();
    for (i = 0; i < users.length; i++) {
      if (users[i].role !== 'SUPER_ADMIN' && String(users[i].fullName || '').trim().toLowerCase() === cleanName) return users[i];
    }
  }
  return null;
}

function normalizeWorkStationGs_(val) {
  var s = String(val || '').trim().toUpperCase();
  if (s === 'OFFICE' || s === 'GN_WASAM') return s;
  return undefined;
}

function normalizeFpPolicyGs_(val) {
  var s = String(val || '').trim().toUpperCase();
  if (s === 'AUTO' || s === 'DAILY' || s === 'WEEKLY_DAY' || s === 'EXEMPT') return s;
  return undefined;
}

function normalizeFpDayGs_(val) {
  var n = Number(val);
  if (!isNaN(n) && isFinite(n) && n >= 1 && n <= 5 && Math.floor(n) === n) return n;
  return undefined;
}

function isWeekendOrHolidayDateGs_(dateStr, holidays) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  if ((holidays || []).some(function (h) { return h.date === dateStr; })) return true;
  var d = new Date(dateStr + 'T00:00:00Z');
  var day = d.getUTCDay();
  return day === 0 || day === 6;
}

function computeAttendanceMetricsGs_(arrival, end, punches, scheduledStart, scheduledEnd, dateStr, holidays) {
  var startM = parseTimeMinsGs_(scheduledStart || '08:30');
  if (startM === null) startM = 510;
  var endM = parseTimeMinsGs_(scheduledEnd || '16:15');
  if (endM === null) endM = 975;
  var arrM = arrival ? parseTimeMinsGs_(arrival) : null;
  var svcM = end ? parseTimeMinsGs_(end) : null;
  var isOffDay = isWeekendOrHolidayDateGs_(dateStr, holidays);

  var lateMinutes = 0;
  var extraStayMinutes = 0;
  var lateCoverStatus = 'ON_TIME';
  var lateCoverMinutes = 0;

  if (isOffDay) {
    extraStayMinutes = (arrM !== null && svcM !== null && svcM > arrM) ? (svcM - arrM) : 0;
  } else {
    lateMinutes = (arrM !== null && arrM > startM) ? (arrM - startM) : 0;
    extraStayMinutes = (svcM !== null && svcM > endM) ? (svcM - endM) : 0;
    if (lateMinutes > 0) {
      if (extraStayMinutes >= lateMinutes) {
        lateCoverStatus = 'LATE_COVERED';
        lateCoverMinutes = lateMinutes;
      } else {
        lateCoverStatus = 'LATE_UNCOVERED';
        lateCoverMinutes = extraStayMinutes;
      }
    }
  }

  var overtimeHours = extraStayMinutes >= 30 ? Math.round((extraStayMinutes / 60) * 100) / 100 : 0;
  var missedFingerprintFlag = false;
  var missedFingerprintType = 'NONE';
  if (!arrival && !end && (!punches || punches.length === 0)) {
    missedFingerprintFlag = true;
    missedFingerprintType = 'MISSING_BOTH';
  } else if (!arrival) {
    missedFingerprintFlag = true;
    missedFingerprintType = 'MISSING_IN';
  } else if (!end) {
    missedFingerprintFlag = true;
    missedFingerprintType = 'MISSING_OUT';
  }

  return {
    lateMinutes: lateMinutes,
    extraStayMinutes: extraStayMinutes,
    lateCoverStatus: lateCoverStatus,
    lateCoverMinutes: lateCoverMinutes,
    overtimeHours: overtimeHours,
    missedFingerprintFlag: missedFingerprintFlag,
    missedFingerprintType: missedFingerprintType,
    isOffDay: isOffDay
  };
}

function canManageAttendanceAndOtGs_(actor) {
  return actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN' || actor.role === 'LEAVE_OFFICER' || Boolean(actor.isClaimOfficer);
}

function isDivisionalSecretaryActorGs_(actor) {
  if (!actor) return false;
  if (actor.role === 'SUPER_ADMIN') return true;
  var d = String(actor.designation || '').trim();
  return /divisional\s*secretary/i.test(d) && !/assistant/i.test(d);
}

function parseTimeMinsGs_(hhmm) {
  var clean = cleanTimeStrGs_(hhmm);
  if (!clean) return null;
  var m = clean.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function resolveFieldHoursGs_(outTime, inTime, serviceEndTime, rawHours) {
  var num = Number(rawHours);
  if (rawHours !== undefined && rawHours !== '' && !isNaN(num) && isFinite(num) && num >= 0 && num <= 24) {
    return Math.round(num * 100) / 100;
  }
  var outM = parseTimeMinsGs_(outTime);
  var endM = parseTimeMinsGs_(serviceEndTime);
  if (endM === null) endM = parseTimeMinsGs_(inTime);
  if (outM !== null && endM !== null && endM > outM) {
    return Math.round(((endM - outM) / 60) * 100) / 100;
  }
  return 0;
}

function mergeDefaultHolidaysGs_(holidays) {
  var list = Array.isArray(holidays) ? holidays.slice() : [];
  if (list.length === 0) {
    return DEFAULT_HOLIDAYS_ALL_GS.slice();
  }
  var byDate = {};
  var coveredYears = {};
  list.forEach(function (h) {
    if (h && h.date) {
      byDate[h.date] = h;
      var yr = String(h.date).slice(0, 4);
      if (/^\d{4}$/.test(yr)) coveredYears[yr] = true;
    }
  });
  DEFAULT_HOLIDAYS_ALL_GS.forEach(function (dh) {
    var yr = dh.date.slice(0, 4);
    if (!coveredYears[yr] && !byDate[dh.date]) {
      byDate[dh.date] = dh;
      list.push(dh);
    }
  });
  list.sort(function (a, b) { return a.date.localeCompare(b.date); });
  return list;
}

function loadHolidaysFromSheets_(ss) {
  var rawHolidays = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.HOLIDAYS_PREFIX, SHEET_NAMES.LEGACY_HOLIDAYS);
  var holSeen = {};
  var holidays = [];
  rawHolidays.forEach(function (row) {
    var hid = String(row.ID || '').trim();
    var hdate = toIsoDate_(row.Date);
    if (!hid || !hdate || holSeen[hdate]) return;
    holSeen[hdate] = true;
    holidays.push({
      id: hid,
      date: hdate,
      name: String(row.Name_EN || '').trim(),
      nameSi: String(row.Name_SI || '').trim(),
      category: String(row.Category || 'PUBLIC').trim().toUpperCase()
    });
  });
  return mergeDefaultHolidaysGs_(holidays);
}

function saveHolidaysForYears_(ss, holidays, targetYearsMap) {
  var currentYear = String(new Date().getFullYear());
  var holByYear = {};
  holidays.forEach(function (h) {
    var yr = extractYear_(h.date, currentYear);
    if (targetYearsMap && !targetYearsMap[yr]) return;
    if (!holByYear[yr]) holByYear[yr] = [];
    holByYear[yr].push({
      ID: h.id || '',
      Date: h.date || '',
      Name_EN: h.name || '',
      Name_SI: h.nameSi || '',
      Category: h.category || 'PUBLIC'
    });
  });
  if (!targetYearsMap) {
    clearYearlySheetsNotInMap_(ss, SHEET_NAMES.HOLIDAYS_PREFIX, holByYear);
  } else {
    Object.keys(targetYearsMap).forEach(function (yr) {
      if (!holByYear[yr]) holByYear[yr] = [];
    });
  }
  Object.keys(holByYear).forEach(function (yr) {
    var holSheet = ensureSheet_(ss, SHEET_NAMES.HOLIDAYS_PREFIX + yr, HEADERS.HOLIDAYS);
    writeTableByHeaders_(holSheet, HEADERS.HOLIDAYS, holByYear[yr]);
  });
}

function loadRulesFromSheets_(ss) {
  var rules = {};
  Object.keys(DEFAULT_RULES_GS).forEach(function (k) { rules[k] = DEFAULT_RULES_GS[k]; });
  var rawRules = readTableAsObjects_(ss.getSheetByName(SHEET_NAMES.RULES));
  rawRules.forEach(function (row) {
    var key = String(row.RuleKey || '').trim();
    if (!key) return;
    if (key === 'circularReference') {
      rules[key] = String(row.RuleValue || '');
    } else {
      var numVal = Number(row.RuleValue);
      rules[key] = isNaN(numVal) ? String(row.RuleValue || '') : numVal;
    }
  });
  return rules;
}

function saveRulesToSheets_(ss, rules) {
  var circRef = rules.circularReference || '';
  var ruleRows = Object.keys(rules).map(function (k) {
    return {
      RuleKey: k,
      RuleValue: String(rules[k]),
      CircularReference: circRef
    };
  });
  writeTableByHeaders_(ensureSheet_(ss, SHEET_NAMES.RULES, HEADERS.RULES), HEADERS.RULES, ruleRows);
}

function loadCatalogsFromSheets_(ss) {
  var rawCatalogs = readTableAsObjects_(ss.getSheetByName(SHEET_NAMES.CATALOGS));
  var catalogs = { divisions: [], designations: [], gnDivisions: [] };
  rawCatalogs.forEach(function (row) {
    var cat = String(row.Category || '').trim().toUpperCase();
    var val = String(row.Name || '').trim();
    if (!val) return;
    if (cat === 'DIVISION') catalogs.divisions.push(val);
    else if (cat === 'DESIGNATION') catalogs.designations.push(val);
    else if (cat === 'GN_DIVISION') catalogs.gnDivisions.push(val);
  });
  if (catalogs.divisions.length === 0) catalogs.divisions = DEFAULT_DIVISIONS_GS.slice();
  if (catalogs.designations.length === 0) catalogs.designations = DEFAULT_DESIGNATIONS_GS.slice();
  if (catalogs.gnDivisions.length === 0) catalogs.gnDivisions = DEFAULT_GN_DIVISIONS_GS.slice();
  return catalogs;
}

function saveCatalogsToSheets_(ss, catalogs) {
  var catRows = [];
  (catalogs.divisions || []).forEach(function (d) { catRows.push({ Category: 'DIVISION', Name: d }); });
  (catalogs.designations || []).forEach(function (d) { catRows.push({ Category: 'DESIGNATION', Name: d }); });
  (catalogs.gnDivisions || []).forEach(function (g) { catRows.push({ Category: 'GN_DIVISION', Name: g }); });
  writeTableByHeaders_(ensureSheet_(ss, SHEET_NAMES.CATALOGS, HEADERS.CATALOGS), HEADERS.CATALOGS, catRows);
}

var DEFAULT_TRANSLATIONS_GS = {
  'Administration & Establishment': { en: 'Administration & Establishment', si: 'පාලන හා ආයතන අංශය', ta: 'நிருவாகம் மற்றும் தாபனப் பிரிவு' },
  'Accounts & Finance': { en: 'Accounts & Finance', si: 'ගිණුම් හා මූල්‍ය අංශය', ta: 'கணக்குகள் மற்றும் நிதிப் பிரிவு' },
  'Land & Title Registration': { en: 'Land & Title Registration', si: 'ඉඩම් හා හිමිකම් ලියාපදිංචි අංශය', ta: 'காணி மற்றும் உரித்துப் பதிவுப் பிரிவு' },
  'Samurdhi & Development': { en: 'Samurdhi & Development', si: 'සමෘද්ධි හා සංවර්ධන අංශය', ta: 'சமுர்த்தி மற்றும் அபிவிருத்திப் பிரிவு' },
  'Planning & Statistics': { en: 'Planning & Statistics', si: 'සැලසුම් හා සංඛ්‍යාලේඛන අංශය', ta: 'திட்டமிடல் மற்றும் புள்ளிவிபரப் பிரிவு' },
  'Social Services': { en: 'Social Services', si: 'සමාජ සේවා අංශය', ta: 'சமூக சேவைகள் பிரிவு' },
  'Registrar & NIC Unit': { en: 'Registrar & NIC Unit', si: 'රෙජිස්ට්‍රාර් හා හැඳුනුම්පත් ඒකකය', ta: 'பதிவாளர் மற்றும் தேசிய அடையாள அட்டைப் பிரிவு' },
  'Grama Niladhari Division': { en: 'Grama Niladhari Division', si: 'ග්‍රාම නිලධාරී අංශය', ta: 'கிராம உத்தியோகத்தர் பிரிவு' },
  'ICT & Systems': { en: 'ICT & Systems', si: 'තොරතුරු හා සන්නිවේදන තාක්ෂණ අංශය', ta: 'தகவல் மற்றும் தொடர்பாடல் தொழில்நுட்பப் பிரிவு' },
  'Divisional Secretary': { en: 'Divisional Secretary', si: 'ප්‍රාදේශීය ලේකම්', ta: 'பிரதேச செயலாளர்' },
  'Assistant Divisional Secretary': { en: 'Assistant Divisional Secretary', si: 'සහකාර ප්‍රාදේශීය ලේකම්', ta: 'உதவிப் பிரதேச செயலாளர்' },
  'Accountant': { en: 'Accountant', si: 'ගණකාධිකාරී', ta: 'கணக்காளர்' },
  'Administrative Officer': { en: 'Administrative Officer', si: 'පරිපාලන නිලධාරී', ta: 'நிருவாக உத்தியோகத்தர்' },
  'Management Service Officer': { en: 'Management Service Officer', si: 'කළමනාකරණ සේවා නිලධාරී', ta: 'முகாமைத்துவ சேவை உத்தியோகத்தர்' },
  'Development Officer': { en: 'Development Officer', si: 'සංවර්ධන නිලධාරී', ta: 'அபிவிருத்தி உத்தியோகத்தர்' },
  'Grama Niladhari': { en: 'Grama Niladhari', si: 'ග්‍රාම නිලධාරී', ta: 'கிராம உத்தியோகத்தர்' },
  'Community Empowerment Officer (Praja Savibala Ganvime Niladhari)': { en: 'Community Empowerment Officer (Praja Savibala Ganvime Niladhari)', si: 'ප්‍රජා සවිබල ගැන්වීමේ නිලධාරී', ta: 'சமூக வலுவூட்டல் உத்தியோகத்தர்' },
  'Samurdhi Development Officer': { en: 'Samurdhi Development Officer', si: 'සමෘද්ධි සංවර්ධන නිලධාරී', ta: 'சமுர்த்தி அபிவிருத்தி உத்தியோகத்தர்' },
  'Social Services Officer': { en: 'Social Services Officer', si: 'සමාජ සේවා නිලධාරී', ta: 'சமூக சேவை உத்தியோகத்தர்' },
  'Planning Officer': { en: 'Planning Officer', si: 'සැලසුම් නිලධාරී', ta: 'திட்டமிடல் உத்தியோகத்தர்' },
  'ICT Assistant': { en: 'ICT Assistant', si: 'තොරතුරු හා සන්නිවේදන තාක්ෂණ සහකාර', ta: 'தகவல் தொழில்நுட்ப உதவியாளர்' },
  'Office Employee Service (KKS)': { en: 'Office Employee Service (KKS)', si: 'කාර්යාල කාර්ය සහායක සේවය (KKS)', ta: 'அலுவலக உதவியாளர் சேவை (KKS)' },
  'Driver': { en: 'Driver', si: 'රියදුරු', ta: 'சாரதி' },
  'Staff Officer': { en: 'Staff Officer', si: 'මාණ්ඩලික නිලධාරී', ta: 'பதவிநிலை உத்தியோகத்தர்' },
  'Manual Leave Register Entry': { en: 'Manual Leave Register Entry', si: 'අතින් ඇතුළත් කළ නිවාඩු ලේඛන සටහන', ta: 'கைமுறையாகப் பதிவு செய்யப்பட்ட விடுமுறைப் பதிவு' },
  'Historical Leave Register Entry': { en: 'Historical Leave Register Entry', si: 'පසුගිය වර්ෂ නිවාඩු ලේඛන සටහන', ta: 'முந்தைய ஆண்டு விடுமுறைப் பதிவேடு' }
};

var _transCacheMem = null;

function loadTranslationCache_(ss) {
  if (_transCacheMem) return _transCacheMem;
  var map = {};
  Object.keys(DEFAULT_TRANSLATIONS_GS).forEach(function (k) {
    map[k] = DEFAULT_TRANSLATIONS_GS[k];
  });
  var sheet = ss.getSheetByName(SHEET_NAMES.TRANSLATIONS);
  if (sheet && sheet.getLastRow() > 1) {
    var rows = readTableAsObjects_(sheet);
    rows.forEach(function (r) {
      var key = String(r.Key || '').trim();
      if (!key) return;
      map[key] = {
        en: String(r.EN || key).trim() || key,
        si: String(r.SI || key).trim() || key,
        ta: String(r.TA || key).trim() || key
      };
    });
  }
  _transCacheMem = map;
  return map;
}

function getTransScriptCacheKey_(text) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, text, Utilities.Charset.UTF_8);
  var hex = digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
  return 'tr_v1_' + hex;
}

function detectScriptFlagsGs_(text) {
  var hasSi = /[\u0D80-\u0DFF]/.test(text);
  var hasTa = /[\u0B80-\u0BFF]/.test(text);
  var hasEn = /[A-Za-z]/.test(text);
  return { hasSi: hasSi, hasTa: hasTa, hasEn: hasEn };
}

function translateSafeGs_(text, targetLang) {
  try {
    var out = LanguageApp.translate(text, '', targetLang);
    if (out && String(out).trim()) {
      return { ok: true, text: String(out).trim() };
    }
  } catch (ignore) {}
  return { ok: false, text: text };
}

function ensureTranslationsBatch_(ss, textList, opts) {
  var cache = loadTranslationCache_(ss);
  if (!Array.isArray(textList) || textList.length === 0) return cache;
  var options = opts || {};
  var maxNew = options.maxNew || 80;
  var maxMs = options.maxMs || 10000;
  var startMs = Date.now();

  var scriptCache = null;
  try { scriptCache = CacheService.getScriptCache(); } catch (ignore) {}

  var uniqueKeys = [];
  var seen = {};
  for (var i = 0; i < textList.length; i++) {
    var raw = String(textList[i] || '').trim();
    if (!raw || raw.length < 2 || raw.length > 500 || seen[raw] || cache[raw]) continue;
    seen[raw] = true;
    uniqueKeys.push(raw);
  }

  if (uniqueKeys.length === 0) return cache;

  var newRowsToAppend = [];
  var translatedCount = 0;
  var nowIso = new Date().toISOString();

  for (var ui = 0; ui < uniqueKeys.length; ui++) {
    var key = uniqueKeys[ui];
    var cacheKey = getTransScriptCacheKey_(key);

    if (scriptCache) {
      try {
        var cachedJson = scriptCache.get(cacheKey);
        if (cachedJson) {
          var parsed = JSON.parse(cachedJson);
          if (parsed && parsed.en && parsed.si && parsed.ta) {
            cache[key] = parsed;
            newRowsToAppend.push([key, parsed.en, parsed.si, parsed.ta, nowIso]);
            continue;
          }
        }
      } catch (ignore) {}
    }

    if (translatedCount >= maxNew || (Date.now() - startMs) >= maxMs) break;

    var flags = detectScriptFlagsGs_(key);
    if (!flags.hasSi && !flags.hasTa && !flags.hasEn) {
      var passthrough = { en: key, si: key, ta: key };
      cache[key] = passthrough;
      newRowsToAppend.push([key, key, key, key, nowIso]);
      continue;
    }

    var enRes = (flags.hasEn && !flags.hasSi && !flags.hasTa) ? { ok: true, text: key } : translateSafeGs_(key, 'en');
    var siRes = (flags.hasSi && !flags.hasEn && !flags.hasTa) ? { ok: true, text: key } : translateSafeGs_(key, 'si');
    var taRes = (flags.hasTa && !flags.hasEn && !flags.hasSi) ? { ok: true, text: key } : translateSafeGs_(key, 'ta');

    var allSucceeded = enRes.ok && siRes.ok && taRes.ok;
    var triplet = { en: enRes.text, si: siRes.text, ta: taRes.text };
    cache[key] = triplet;
    translatedCount += 1;

    if (allSucceeded) {
      newRowsToAppend.push([key, triplet.en, triplet.si, triplet.ta, nowIso]);
      if (scriptCache) {
        try { scriptCache.put(cacheKey, JSON.stringify(triplet), 21600); } catch (ignore) {}
      }
    }
  }

  if (newRowsToAppend.length > 0) {
    var sheet = ensureSheet_(ss, SHEET_NAMES.TRANSLATIONS, HEADERS.TRANSLATIONS);
    var lastRow = Math.max(1, sheet.getLastRow());
    sheet.getRange(lastRow + 1, 1, newRowsToAppend.length, HEADERS.TRANSLATIONS.length).setValues(newRowsToAppend);
  }
  return cache;
}

function collectWorkspaceTranslationKeys_(users, requests, catalogs) {
  var keys = [];
  if (catalogs) {
    (catalogs.divisions || []).forEach(function (d) { keys.push(d); });
    (catalogs.designations || []).forEach(function (d) { keys.push(d); });
  }
  (users || []).forEach(function (u) {
    if (u.designation) keys.push(u.designation);
    if (u.division) keys.push(u.division);
    if (u.specialNotes && typeof u.specialNotes === 'object') {
      Object.keys(u.specialNotes).forEach(function (yr) {
        if (u.specialNotes[yr]) keys.push(u.specialNotes[yr]);
      });
    }
  });
  (requests || []).slice(0, 150).forEach(function (r) {
    if (r.designation) keys.push(r.designation);
    if (r.division) keys.push(r.division);
    if (r.reason) keys.push(r.reason);
  });
  return keys;
}

function loadAuditLogsFromSheets_(ss) {
  var rawAudit = readPrefixedAndLegacySheets_(ss, SHEET_NAMES.AUDIT_PREFIX, SHEET_NAMES.LEGACY_AUDIT);
  var audSeen = {};
  var auditLogs = [];
  rawAudit.forEach(function (row) {
    var aid = String(row.ID || '').trim();
    var action = String(row.Action || '').trim();
    if (!aid || !action || audSeen[aid]) return;
    audSeen[aid] = true;
    auditLogs.push({
      id: aid,
      timestamp: toIsoTimestamp_(row.Timestamp),
      actorId: String(row.ActorID || '').trim(),
      actorName: String(row.ActorName || row.ActorEmailOrName || '').trim(),
      actorRole: String(row.ActorRole || 'USER').trim().toUpperCase(),
      action: action,
      targetId: String(row.TargetID || '').trim() || undefined,
      details: String(row.Details || '').trim()
    });
  });
  auditLogs.sort(function (a, b) { return b.timestamp.localeCompare(a.timestamp); });
  return auditLogs;
}

function appendAuditGs_(ss, actor, action, details, targetId) {
  var nowIso = new Date().toISOString();
  var yr = extractYear_(nowIso);
  var audSheet = ensureSheet_(ss, SHEET_NAMES.AUDIT_PREFIX + yr, HEADERS.AUDIT);
  var entry = {
    ID: 'aud-' + randomHex_(4),
    Timestamp: nowIso,
    ActorID: actor.id || '',
    ActorName: actor.fullName || '',
    ActorRole: actor.role || 'USER',
    Action: action || '',
    TargetID: targetId || '',
    Details: details || ''
  };
  var lastCol = Math.max(HEADERS.AUDIT.length, audSheet.getLastColumn());
  var sheetHeaders = audSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var rowArr = sheetHeaders.map(function (col) {
    return col && entry.hasOwnProperty(col) ? clampCell_(entry[col]) : '';
  });
  audSheet.appendRow(rowArr);
}

/* ---------- Business Logic Helpers (Establishments Code & RBAC) ---------- */

function createInitialBalanceGs_(appointmentType, rules, carriedForward) {
  var yr = new Date().getFullYear();
  var casualAllocated = (appointmentType === 'PERMANENT' || appointmentType === 'PRIMARY_MINOR')
    ? toNum_(rules.casualEntitlementPermanent, 21) : 12;
  var vacationAllocated = appointmentType === 'PERMANENT'
    ? toNum_(rules.vacationEntitlementPermanent, 24)
    : (appointmentType === 'PRIMARY_MINOR' ? toNum_(rules.vacationEntitlementMinor, 14) : 0);
  var medicalAllocated = (appointmentType === 'PERMANENT' || appointmentType === 'PRIMARY_MINOR')
    ? toNum_(rules.medicalEntitlementFullPay, 21) : 7;
  return {
    year: yr,
    casualAllocated: casualAllocated,
    casualUsed: 0,
    vacationAllocated: vacationAllocated,
    vacationCarriedForward: Math.min(toNum_(carriedForward, 0), toNum_(rules.vacationCarryForwardMax, 48)),
    vacationUsed: 0,
    medicalAllocated: medicalAllocated,
    medicalUsed: 0,
    dutyUsed: 0,
    noPayUsed: 0,
    specialUsed: 0
  };
}

function matchesAssignedDesignationGs_(officer, targetDesignation) {
  if (!officer.assignedDesignations || officer.assignedDesignations.length === 0) return true;
  var norm = String(targetDesignation || '').trim().toLowerCase();
  return officer.assignedDesignations.some(function (d) { return String(d).trim().toLowerCase() === norm; });
}

function supportsHalfDayEdgeGs_(leaveType) {
  return leaveType !== 'HALF_DAY' && leaveType !== 'SHORT_LEAVE' && leaveType !== 'MATERNITY' && leaveType !== 'PATERNITY';
}

function normalizeHalfDayEdgeGs_(leaveType, edge) {
  if (!supportsHalfDayEdgeGs_(leaveType)) return 'NONE';
  var u = String(edge || '').trim().toUpperCase();
  if (u === 'START_AFTERNOON' || u === 'END_MORNING') return u;
  return 'NONE';
}

function roundHalfStepGs_(val) {
  return Math.round(Math.max(0, Number(val) || 0) * 10) / 10;
}

function normalizeLeaveEligibilityTextGs_(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/ළ/g, 'ල')
    .replace(/ී/g, 'ි')
    .replace(/ේ/g, 'ෙ')
    .replace(/ෝ/g, 'ො')
    .replace(/ූ/g, 'ු')
    .replace(/ෑ/g, 'ැ')
    .replace(/[.:,/\\()\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isWeekendHolidayLeaveEligibleGs_(user) {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  var des = normalizeLeaveEligibilityTextGs_(user.designation || '');
  if (!des) return false;
  var isGn =
    des.indexOf('grama') >= 0 ||
    des.indexOf('ග්රාම') >= 0 ||
    des.indexOf('ග්රා නි') >= 0 ||
    des.indexOf('ග්රානි') >= 0 ||
    des.indexOf('கிராம உத்தியோகத்தர்') >= 0 ||
    des.indexOf('கிராம சேவகர்') >= 0 ||
    des.indexOf('கிராம') >= 0 ||
    /\b(gn|g n|agn|a g n)\b/.test(des);
  if (isGn) return true;
  return (
    des.indexOf('divisional secretary') >= 0 ||
    des.indexOf('assistant divisional') >= 0 ||
    des.indexOf('asst divisional') >= 0 ||
    des.indexOf('assistant ds') >= 0 ||
    des.indexOf('asst ds') >= 0 ||
    des.indexOf('asst d s') >= 0 ||
    des.indexOf('district secretary') >= 0 ||
    des.indexOf('additional district') >= 0 ||
    des.indexOf('accountant') >= 0 ||
    des.indexOf('accounts officer') >= 0 ||
    des.indexOf('administrative officer') >= 0 ||
    des.indexOf('assistant director') >= 0 ||
    des.indexOf('deputy director') >= 0 ||
    des.indexOf('planning director') >= 0 ||
    /\b(director|ads|a d s|ds|d s|ao|a o|slas|slacs|slps)\b/.test(des) ||
    des.indexOf('engineer') >= 0 ||
    des.indexOf('staff officer') >= 0 ||
    des.indexOf('executive') >= 0 ||
    des.indexOf('mandalika') >= 0 ||
    des.indexOf('මාණ්ඩලික') >= 0 ||
    des.indexOf('ප්රාදෙශිය ලෙකම්') >= 0 ||
    des.indexOf('ප්රා ලෙ') >= 0 ||
    des.indexOf('ප්රාලෙ') >= 0 ||
    des.indexOf('සහකාර ප්රා') >= 0 ||
    des.indexOf('දිස්ත්රික් ලෙකම්') >= 0 ||
    des.indexOf('ගණකාධිකාර') >= 0 ||
    des.indexOf('පරිපාලන නිලධාර') >= 0 ||
    des.indexOf('අධ්යක්ෂ') >= 0 ||
    des.indexOf('ඉංජිනෙරු') >= 0 ||
    des.indexOf('ශ්රි ලංකා පරිපාලන') >= 0 ||
    des.indexOf('பிரதேச செயலாளர்') >= 0 ||
    des.indexOf('கணக்காளர்') >= 0 ||
    des.indexOf('நிர்வாக அதிகாரி') >= 0 ||
    des.indexOf('பணிப்பாளர்') >= 0 ||
    des.indexOf('பொறியியலாளர்') >= 0
  );
}

function calculateWorkingDaysGs_(startDate, endDate, leaveType, holidays, halfDayEdge, includeNonWorkingDays) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return 0;
  if (endDate < startDate) return 0;
  if (leaveType === 'SHORT_LEAVE') return 0;
  var holSet = {};
  (holidays || []).forEach(function (h) { holSet[h.date] = true; });
  if (leaveType === 'HALF_DAY') {
    if (!includeNonWorkingDays) {
      var hd = new Date(startDate + 'T00:00:00Z');
      var hdDay = hd.getUTCDay();
      if (hdDay === 0 || hdDay === 6 || holSet[startDate]) return 0;
    }
    return 0.5;
  }
  var count = 0;
  var cur = new Date(startDate + 'T00:00:00Z');
  var end = new Date(endDate + 'T00:00:00Z');
  var safety = 0;
  while (cur <= end && safety < 400) {
    var dow = cur.getUTCDay();
    var iso = cur.toISOString().slice(0, 10);
    if (includeNonWorkingDays || (dow !== 0 && dow !== 6 && !holSet[iso])) count += 1;
    cur.setUTCDate(cur.getUTCDate() + 1);
    safety += 1;
  }
  var safeEdge = normalizeHalfDayEdgeGs_(leaveType, halfDayEdge);
  if (count >= 1 && (safeEdge === 'START_AFTERNOON' || safeEdge === 'END_MORNING')) {
    return Math.round((count - 0.5) * 10) / 10;
  }
  return count;
}

function getDefaultPastYearBalanceGs_(yr, appointmentType, rules) {
  var casualAllocated = (appointmentType === 'PERMANENT' || appointmentType === 'PRIMARY_MINOR')
    ? toNum_(rules.casualEntitlementPermanent, 21) : 12;
  var vacationAllocated = appointmentType === 'PERMANENT'
    ? toNum_(rules.vacationEntitlementPermanent, 24)
    : (appointmentType === 'PRIMARY_MINOR' ? toNum_(rules.vacationEntitlementMinor, 14) : 0);
  return {
    year: Number(yr),
    casualAllocated: casualAllocated,
    casualUsed: 0,
    vacationAllocated: vacationAllocated,
    vacationUsed: 0
  };
}

function ensurePastYearBalanceGs_(user, yearStr, rules) {
  if (!user.pastBalances) user.pastBalances = {};
  if (!user.pastBalances[yearStr]) {
    user.pastBalances[yearStr] = getDefaultPastYearBalanceGs_(yearStr, user.appointmentType, rules);
  }
  return user.pastBalances[yearStr];
}

function adjustBalanceForLeaveGs_(user, leaveType, deltaDays, balanceImpact, lapsedSourceYear, rules) {
  if (!deltaDays) return;
  if (leaveType === 'CASUAL' || leaveType === 'HALF_DAY') {
    user.balance.casualUsed = roundHalfStepGs_(user.balance.casualUsed + deltaDays);
  } else if (leaveType === 'LAPSED') {
    if (lapsedSourceYear && /^\d{4}$/.test(lapsedSourceYear) && Number(lapsedSourceYear) < user.balance.year && rules) {
      var pb = ensurePastYearBalanceGs_(user, lapsedSourceYear, rules);
      pb.vacationUsed = roundHalfStepGs_(pb.vacationUsed + deltaDays);
    } else {
      user.balance.vacationUsed = roundHalfStepGs_(user.balance.vacationUsed + deltaDays);
    }
  } else if (leaveType === 'VACATION') {
    user.balance.vacationUsed = roundHalfStepGs_(user.balance.vacationUsed + deltaDays);
  } else if (leaveType === 'FOREIGN' || leaveType === 'LOCAL') {
    if (balanceImpact === 'NO_PAY') {
      user.balance.noPayUsed = roundHalfStepGs_(user.balance.noPayUsed + deltaDays);
    } else {
      user.balance.vacationUsed = roundHalfStepGs_(user.balance.vacationUsed + deltaDays);
    }
  } else if (leaveType === 'MEDICAL') {
    user.balance.medicalUsed = roundHalfStepGs_(user.balance.medicalUsed + deltaDays);
  } else if (leaveType === 'DUTY') {
    user.balance.dutyUsed = roundHalfStepGs_(user.balance.dutyUsed + deltaDays);
  } else if (leaveType === 'NO_PAY' || leaveType === 'HALF_PAY') {
    user.balance.noPayUsed = roundHalfStepGs_(user.balance.noPayUsed + deltaDays);
  } else if (leaveType === 'MATERNITY' || leaveType === 'PATERNITY' || leaveType === 'LIEU') {
    user.balance.specialUsed = roundHalfStepGs_(user.balance.specialUsed + deltaDays);
  }
}

function validateLeaveAgainstCodeGs_(params) {
  var user = params.user;
  var leaveType = params.leaveType;
  var startDate = params.startDate;
  var endDate = params.endDate;
  var halfDayEdge = params.halfDayEdge;
  var medicalCertRef = params.medicalCertRef;
  var coveringOfficerId = params.coveringOfficerId;
  var existingRequests = params.existingRequests;
  var holidays = params.holidays;
  var rules = params.rules;

  var errors = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { valid: false, workingDays: 0, requiresMc: false, requiresSuperAdmin: false, errors: ['Valid YYYY-MM-DD start and end dates are required.'] };
  }
  if (endDate < startDate) errors.push('End date cannot precede start date.');
  if ((leaveType === 'HALF_DAY' || leaveType === 'SHORT_LEAVE') && startDate !== endDate) {
    errors.push('Half-Day and Short Leave apply to a single calendar day.');
  }

  var activeOverlaps = existingRequests.filter(function (r) {
    return r.userId === user.id &&
      (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED') &&
      r.startDate <= endDate && startDate <= r.endDate;
  });
  if (activeOverlaps.length > 0) {
    errors.push('Date range overlaps with existing leave (' + activeOverlaps[0].refNumber + ').');
  }
  if (coveringOfficerId && coveringOfficerId === user.id) {
    errors.push('Covering officer cannot be the applicant themselves.');
  }

  var allowNonWorkingGs = isWeekendHolidayLeaveEligibleGs_(user);
  var safeEdgeGs = normalizeHalfDayEdgeGs_(leaveType, halfDayEdge);
  var holSetEdgeGs = {};
  (holidays || []).forEach(function (h) { holSetEdgeGs[h.date] = true; });
  function isWorkingDateGs_(iso) {
    var dow = new Date(iso + 'T00:00:00Z').getUTCDay();
    return dow !== 0 && dow !== 6 && !holSetEdgeGs[iso];
  }
  if (!allowNonWorkingGs) {
    if (safeEdgeGs === 'START_AFTERNOON' && !isWorkingDateGs_(startDate)) {
      errors.push('Start date for afternoon half-day falls on a weekend or public holiday.');
    } else if (safeEdgeGs === 'END_MORNING' && !isWorkingDateGs_(endDate)) {
      errors.push('Return date (morning half-day before reporting afternoon) falls on a weekend or public holiday.');
    }
  }

  var workingDays = calculateWorkingDaysGs_(startDate, endDate, leaveType, holidays, safeEdgeGs, allowNonWorkingGs);
  if (leaveType !== 'SHORT_LEAVE' && workingDays <= 0) {
    errors.push('Selected date range contains zero working days (weekends/public holidays excluded).');
  }

  var b = user.balance;
  var casualRem = Math.max(0, b.casualAllocated - b.casualUsed);
  var vacRem = Math.max(0, b.vacationAllocated + b.vacationCarriedForward - b.vacationUsed);
  var medRem = Math.max(0, b.medicalAllocated - b.medicalUsed);
  var requiresMc = false;
  var requiresSuperAdmin = false;

  if (leaveType === 'CASUAL' || leaveType === 'HALF_DAY') {
    if (workingDays > casualRem) errors.push('Insufficient Casual Leave balance (' + casualRem + ' days remaining).');
    if (workingDays > rules.maxConsecutiveCasualDays) requiresSuperAdmin = true;
  } else if (leaveType === 'VACATION') {
    if (user.appointmentType === 'PROBATION' || user.appointmentType === 'CONTRACT') requiresSuperAdmin = true;
    if (workingDays > vacRem) errors.push('Insufficient Vacation Leave balance (' + vacRem + ' days remaining).');
  } else if (leaveType === 'MEDICAL') {
    if (workingDays > rules.mcRequiredAfterDays) {
      requiresMc = true;
      if ((!medicalCertRef || medicalCertRef.trim().length < 3) && !params.hasMedicalLetter) {
        errors.push('Medical Certificate reference/number or Doctor Letter attachment is mandatory for Medical Leave exceeding ' + rules.mcRequiredAfterDays + ' days.');
      }
    }
    if (workingDays > medRem) requiresSuperAdmin = true;
  } else if (leaveType === 'SHORT_LEAVE') {
    var prefix = startDate.slice(0, 7);
    var usedMonth = existingRequests.filter(function (r) {
      return r.userId === user.id && r.leaveType === 'SHORT_LEAVE' && r.startDate.indexOf(prefix) === 0 &&
        (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED');
    }).length;
    if (usedMonth >= rules.shortLeaveMaxPerMonth) {
      errors.push('Monthly Short Leave limit reached (' + rules.shortLeaveMaxPerMonth + ' per month).');
    }
  } else if (leaveType === 'MATERNITY') {
    requiresSuperAdmin = true;
    if (workingDays > rules.maternityLeaveDays) errors.push('Full-pay Maternity Leave cannot exceed ' + rules.maternityLeaveDays + ' working days.');
  } else if (leaveType === 'PATERNITY') {
    requiresSuperAdmin = true;
    if (workingDays > rules.paternityLeaveDays) errors.push('Paternity Leave cannot exceed ' + rules.paternityLeaveDays + ' working days.');
  } else if (leaveType === 'NO_PAY' || leaveType === 'HALF_PAY' || leaveType === 'LAPSED' || leaveType === 'FOREIGN' || leaveType === 'LOCAL') {
    requiresSuperAdmin = true;
  }

  if (workingDays > rules.leaveOfficerApprovalCapDays && leaveType !== 'LIEU') {
    requiresSuperAdmin = true;
  }

  return {
    valid: errors.length === 0,
    workingDays: workingDays,
    requiresMc: requiresMc,
    requiresSuperAdmin: requiresSuperAdmin,
    errors: errors
  };
}

function validateAvatarGs_(val) {
  if (val === undefined) return { valid: true };
  if (val === '' || val === null) return { valid: true, value: '' };
  if (typeof val !== 'string') return { valid: false };
  var trimmed = val.trim();
  if (trimmed.length > 48000) return { valid: false };
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return { valid: false };
  return { valid: true, value: trimmed };
}

function validateDutyLetterGs_(val, rawName, rawSize) {
  if (val === undefined) return { valid: true };
  if (val === '' || val === null) return { valid: true, cleared: true };
  if (typeof val !== 'string') return { valid: false };
  var trimmed = val.trim();
  if (!trimmed) return { valid: true, cleared: true };
  if (trimmed.length > 2100000) return { valid: false };
  var m = trimmed.match(/^data:(application\/pdf|image\/(?:jpeg|jpg|png|webp));base64,[A-Za-z0-9+/=]+$/i);
  if (!m) return { valid: false };
  var mime = String(m[1] || 'application/pdf').toLowerCase();
  if (mime === 'image/jpg') mime = 'image/jpeg';
  var ext = mime === 'application/pdf' ? 'pdf' : (mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg'));
  var fileName = cleanStrGs_(rawName, 140) || ('duty-letter.' + ext);
  var byteSize = (rawSize !== undefined && !isNaN(Number(rawSize)) && Number(rawSize) > 0)
    ? Math.round(Number(rawSize))
    : Math.round(trimmed.length * 0.74);
  return { valid: true, value: trimmed, mime: mime, fileName: fileName, size: byteSize };
}

var ATTACHMENTS_ROOT_FOLDER_NAME_GS = 'Matara_DS_Leave_Attachments';

function getOrCreateAttachmentsRootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var savedId = String(props.getProperty('ATTACHMENTS_ROOT_FOLDER_ID') || '').trim();
  if (savedId) {
    try {
      var existing = DriveApp.getFolderById(savedId);
      if (existing && !existing.isTrashed()) return existing;
    } catch (ignore) {}
  }
  var it = DriveApp.getFoldersByName(ATTACHMENTS_ROOT_FOLDER_NAME_GS);
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder(ATTACHMENTS_ROOT_FOLDER_NAME_GS);
  try {
    props.setProperty('ATTACHMENTS_ROOT_FOLDER_ID', folder.getId());
  } catch (ignore) {}
  return folder;
}

function getOrCreateAttachmentYearFolder_(yearStr) {
  var yr = /^\d{4}$/.test(String(yearStr || '')) ? String(yearStr) : String(new Date().getFullYear());
  var root = getOrCreateAttachmentsRootFolder_();
  var it = root.getFoldersByName(yr);
  return it.hasNext() ? it.next() : root.createFolder(yr);
}

function saveAttachmentToSheet_(ss, requestId, fileName, mimeType, fileSize, dataUrl, yearHint) {
  var sheet = ensureSheet_(ss, SHEET_NAMES.ATTACHMENTS, HEADERS.ATTACHMENTS);
  var allRows = readTableAsObjects_(sheet);
  allRows.forEach(function (row) {
    if (String(row.RequestID || '').trim() === requestId) {
      var oldDriveId = String(row.DriveFileId || '').trim();
      if (oldDriveId) {
        try {
          DriveApp.getFileById(oldDriveId).setTrashed(true);
        } catch (ignore) {}
      }
    }
  });
  var rows = allRows.filter(function (row) {
    return String(row.RequestID || '').trim() !== requestId;
  });

  var m = String(dataUrl || '').match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) {
    throw new Error('Invalid attachment encoding.');
  }
  var resolvedMime = mimeType || m[1] || 'application/pdf';
  var cleanName = String(fileName || 'attachment').replace(/[\\/:*?"<>|]+/g, '_');
  var driveName = String(requestId || 'att').replace(':', '_') + '_' + cleanName;
  var yr = extractYear_(yearHint || '', String(new Date().getFullYear()));
  var folder = getOrCreateAttachmentYearFolder_(yr);
  var decoded = Utilities.base64Decode(m[2]);
  var blob = Utilities.newBlob(decoded, resolvedMime, driveName);
  var driveFile = folder.createFile(blob);
  var nowStr = new Date().toISOString();

  rows.push({
    RequestID: requestId,
    Year: yr,
    FileName: cleanName,
    MimeType: resolvedMime,
    FileSize: fileSize || decoded.length,
    DriveFileId: driveFile.getId(),
    DriveFileUrl: driveFile.getUrl(),
    ChunkIndex: 0,
    TotalChunks: 1,
    ChunkData: '',
    UpdatedAt: nowStr
  });
  writeTableByHeaders_(sheet, HEADERS.ATTACHMENTS, rows);
  return { driveFileId: driveFile.getId(), driveFileUrl: driveFile.getUrl(), year: yr };
}

function deleteAttachmentFromSheet_(ss, requestId) {
  var sheet = ss.getSheetByName(SHEET_NAMES.ATTACHMENTS);
  if (!sheet || sheet.getLastRow() < 2) return;
  var allRows = readTableAsObjects_(sheet);
  allRows.forEach(function (row) {
    if (String(row.RequestID || '').trim() === requestId) {
      var oldDriveId = String(row.DriveFileId || '').trim();
      if (oldDriveId) {
        try {
          DriveApp.getFileById(oldDriveId).setTrashed(true);
        } catch (ignore) {}
      }
    }
  });
  var rows = allRows.filter(function (row) {
    return String(row.RequestID || '').trim() !== requestId;
  });
  writeTableByHeaders_(sheet, HEADERS.ATTACHMENTS, rows);
}

function loadAttachmentFromSheet_(ss, requestId) {
  var sheet = ss.getSheetByName(SHEET_NAMES.ATTACHMENTS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var matched = readTableAsObjects_(sheet).filter(function (row) {
    return String(row.RequestID || '').trim() === requestId;
  });
  if (!matched.length) return null;
  var first = matched[0];
  var driveFileId = String(first.DriveFileId || '').trim();
  var driveFileUrl = String(first.DriveFileUrl || '').trim();
  if (driveFileId) {
    try {
      var file = DriveApp.getFileById(driveFileId);
      var blob = file.getBlob();
      var resolvedMime = String(first.MimeType || '').trim() || blob.getContentType() || 'application/pdf';
      var b64 = Utilities.base64Encode(blob.getBytes());
      return {
        fileName: String(first.FileName || '').trim() || file.getName(),
        mimeType: resolvedMime,
        fileSize: toNum_(first.FileSize, blob.getBytes().length),
        dataUrl: 'data:' + resolvedMime + ';base64,' + b64,
        driveFileId: driveFileId,
        driveFileUrl: driveFileUrl || file.getUrl()
      };
    } catch (ignore) {}
  }
  matched.sort(function (a, b) {
    return Number(a.ChunkIndex || 0) - Number(b.ChunkIndex || 0);
  });
  var parts = [];
  for (var i = 0; i < matched.length; i++) {
    parts.push(String(matched[i].ChunkData || ''));
  }
  var assembled = parts.join('');
  if (!assembled) return null;
  return {
    fileName: String(first.FileName || '').trim(),
    mimeType: String(first.MimeType || '').trim() || 'application/pdf',
    fileSize: toNum_(first.FileSize, 0),
    dataUrl: assembled,
    driveFileId: driveFileId || undefined,
    driveFileUrl: driveFileUrl || undefined
  };
}

function computeStorageStatusGs_(ss) {
  var DEFAULT_15GB = 15 * 1024 * 1024 * 1024;
  var THRESHOLD_5GB = 5 * 1024 * 1024 * 1024;
  var limitBytes = DEFAULT_15GB;
  var usedBytes = 0;
  var folderUrl = '';
  try {
    var rawLimit = Number(DriveApp.getStorageLimit() || 0);
    if (isFinite(rawLimit) && rawLimit > 0) {
      limitBytes = rawLimit;
    }
    var rawUsed = Number(DriveApp.getStorageUsed() || 0);
    if (isFinite(rawUsed) && rawUsed >= 0) {
      usedBytes = rawUsed;
    }
    folderUrl = getOrCreateAttachmentsRootFolder_().getUrl();
  } catch (ignore) {}
  var remainingBytes = Math.max(0, limitBytes - usedBytes);

  var yearMap = {};
  var ensureYr = function (yrRaw) {
    var yr = /^\d{4}$/.test(String(yrRaw || '')) ? String(yrRaw) : String(new Date().getFullYear());
    if (!yearMap[yr]) {
      yearMap[yr] = {
        year: yr,
        leavesCount: 0,
        fieldDutiesCount: 0,
        attendanceCount: 0,
        claimsCount: 0,
        attachmentsCount: 0,
        attachmentsBytes: 0
      };
    }
    return yearMap[yr];
  };

  loadRequestsFromSheets_(ss).forEach(function (r) {
    ensureYr(extractYear_(r.startDate || r.createdAt)).leavesCount += 1;
  });
  loadFieldDutiesFromSheets_(ss).forEach(function (fd) {
    ensureYr(extractYear_(fd.dutyDate || fd.createdAt)).fieldDutiesCount += 1;
  });
  loadAttendanceFromSheets_(ss).forEach(function (a) {
    ensureYr(extractYear_(a.date || a.createdAt)).attendanceCount += 1;
  });
  loadGeneral177FromSheets_(ss).forEach(function (c) {
    ensureYr(extractYear_(c.claimMonth || c.createdAt)).claimsCount += 1;
  });

  var attSheet = ss.getSheetByName(SHEET_NAMES.ATTACHMENTS);
  var attRows = attSheet ? readTableAsObjects_(attSheet) : [];
  var seenAtt = {};
  var attachmentsBytes = 0;
  var attachmentsCount = 0;
  var hasDriveRows = false;
  var hasChunkRows = false;
  attRows.forEach(function (row) {
    var rid = String(row.RequestID || '').trim();
    if (!rid || seenAtt[rid]) return;
    seenAtt[rid] = true;
    if (String(row.DriveFileId || '').trim()) hasDriveRows = true;
    else if (String(row.ChunkData || '').trim()) hasChunkRows = true;
    var sz = toNum_(row.FileSize, 0);
    attachmentsBytes += sz;
    attachmentsCount += 1;
    var yr = extractYear_(String(row.Year || '') || String(row.UpdatedAt || ''));
    var yrEntry = ensureYr(yr);
    yrEntry.attachmentsCount += 1;
    yrEntry.attachmentsBytes += sz;
  });

  var availableYears = Object.keys(yearMap).sort(function (a, b) { return b.localeCompare(a); });
  var yearlyBreakdown = availableYears.map(function (y) { return yearMap[y]; });

  return {
    mode: 'APPS_SCRIPT_DRIVE',
    limitBytes: limitBytes,
    usedBytes: usedBytes,
    remainingBytes: remainingBytes,
    thresholdBytes: THRESHOLD_5GB,
    lowStorageAlert: remainingBytes <= THRESHOLD_5GB,
    attachmentsBytes: attachmentsBytes,
    attachmentsCount: attachmentsCount,
    attachmentsStorageMode: (!hasChunkRows || hasDriveRows) ? 'GOOGLE_DRIVE' : 'LEGACY_SHEET_CHUNKS',
    attachmentsFolderUrl: folderUrl || undefined,
    spreadsheetUrl: ss.getUrl(),
    spreadsheetName: ss.getName(),
    availableYears: availableYears,
    yearlyBreakdown: yearlyBreakdown,
    checkedAt: new Date().toISOString()
  };
}

function buildWorkspaceBootstrapGs_(ss, users, actor) {
  var bwRules = loadRulesFromSheets_(ss);
  var bwHols = loadHolidaysFromSheets_(ss);
  var bwCats = loadCatalogsFromSheets_(ss);
  var bwTrans = loadTranslationCache_(ss);

  var superIdsBw = {};
  users.forEach(function (u) { if (u.role === 'SUPER_ADMIN') superIdsBw[u.id] = true; });

  var bwAllReqs = loadRequestsFromSheets_(ss);
  var bwReqs = maskLeavesForNonSuper_(bwAllReqs, users, actor);
  if (actor.role === 'USER') {
    bwReqs = bwReqs.filter(function (r) {
      return r.userId === actor.id || r.coveringOfficerId === actor.id ||
        r.recommendOfficerId === actor.id || r.approveOfficerId === actor.id;
    });
  }

  var canSeeAllWorkflowBw =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'SYSTEM_ADMIN' ||
    actor.role === 'LEAVE_OFFICER' ||
    Boolean(actor.isClaimOfficer) ||
    Boolean(actor.isAccountsBranchOfficer) ||
    Boolean(actor.isFinancialOfficer) ||
    Boolean(actor.isPayApproveOfficer) ||
    Boolean(actor.isAccountant);

  var bwAllFd = loadFieldDutiesFromSheets_(ss);
  var bwFdPool = actor.role === 'SUPER_ADMIN' ? bwAllFd : bwAllFd.filter(function (fd) { return !superIdsBw[fd.userId]; });
  var bwFieldDuties = canSeeAllWorkflowBw ? bwFdPool : bwFdPool.filter(function (fd) { return fd.userId === actor.id || fd.approveOfficerId === actor.id; });

  var bwAllG177 = loadGeneral177FromSheets_(ss);
  var bwG177Pool = actor.role === 'SUPER_ADMIN' ? bwAllG177 : bwAllG177.filter(function (c) { return !superIdsBw[c.userId]; });
  var bwClaims = canSeeAllWorkflowBw ? bwG177Pool : bwG177Pool.filter(function (c) { return c.userId === actor.id; });

  var bwAllAtt = loadAttendanceFromSheets_(ss);
  var bwAttPool = actor.role === 'SUPER_ADMIN' ? bwAllAtt : bwAllAtt.filter(function (a) { return !superIdsBw[a.userId]; });
  var bwAttendance = canSeeAllWorkflowBw ? bwAttPool : bwAttPool.filter(function (a) { return a.userId === actor.id || a.overtimeApproveOfficerId === actor.id; });

  var bwAllAcks = loadMissedAcksFromSheets_(ss);
  var bwAckPool = actor.role === 'SUPER_ADMIN' ? bwAllAcks : bwAllAcks.filter(function (m) { return !superIdsBw[m.userId]; });
  var bwMissedAcks = canSeeAllWorkflowBw ? bwAckPool : bwAckPool.filter(function (m) { return m.userId === actor.id; });

  var bwCovering = users.filter(function (u) {
    return u.active && u.role !== 'SUPER_ADMIN' && u.id !== actor.id;
  }).map(function (u) {
    return {
      id: u.id, employeeCode: u.employeeCode, fingerprintId: u.fingerprintId, nic: u.nic, fullName: u.fullName,
      designation: u.designation, division: u.division, gnDivision: u.gnDivision,
      workStation: u.workStation, fingerprintPolicy: u.fingerprintPolicy, fingerprintRequiredDay: u.fingerprintRequiredDay,
      role: u.role, isClaimOfficer: Boolean(u.isClaimOfficer),
      isAccountsBranchOfficer: Boolean(u.isAccountsBranchOfficer),
      isFinancialOfficer: Boolean(u.isFinancialOfficer),
      isPayApproveOfficer: Boolean(u.isPayApproveOfficer),
      isAccountant: Boolean(u.isAccountant),
      avatarUrl: u.avatarUrl
    };
  });

  var bwUsers = [];
  if (canSeeAllWorkflowBw) {
    bwUsers = actor.role === 'SUPER_ADMIN' ? users : users.filter(function (u) { return u.role !== 'SUPER_ADMIN'; });
  }

  return {
    user: actor,
    rules: bwRules,
    holidays: bwHols,
    catalogs: bwCats,
    translations: bwTrans,
    requests: bwReqs,
    fieldDuties: bwFieldDuties,
    claims: bwClaims,
    attendance: bwAttendance,
    missedAcks: bwMissedAcks,
    staff: bwCovering,
    users: bwUsers
  };
}

function maskLeavesForNonSuper_(requests, users, actor) {
  if (actor.role === 'SUPER_ADMIN') return requests;
  var superIds = {};
  users.forEach(function (u) {
    if (u.role === 'SUPER_ADMIN') superIds[u.id] = true;
  });
  return requests.filter(function (r) {
    return !superIds[r.userId];
  }).map(function (r) {
    var clone = {};
    Object.keys(r).forEach(function (k) { clone[k] = r[k]; });
    if (clone.recommendOfficerId && superIds[clone.recommendOfficerId]) {
      clone.recommendOfficerId = undefined;
      clone.recommendOfficerName = 'Divisional Secretary';
    }
    if (clone.approveOfficerId && superIds[clone.approveOfficerId]) {
      clone.approveOfficerId = undefined;
      clone.approveOfficerName = 'Divisional Secretary';
    }
    if (clone.recommendedBy && String(clone.recommendedBy).toLowerCase().indexOf('super admin') >= 0) {
      clone.recommendedBy = 'Divisional Secretary (Sanction)';
    }
    if (clone.reviewedBy && String(clone.reviewedBy).toLowerCase().indexOf('super admin') >= 0) {
      clone.reviewedBy = 'Divisional Secretary (Sanction)';
    }
    if (clone.correctedBy && String(clone.correctedBy).toLowerCase().indexOf('super admin') >= 0) {
      clone.correctedBy = 'Divisional Secretary (Sanction)';
    }
    return clone;
  });
}

function pullStaffSheetRows_(ss) {
  var staffSheet = ss.getSheetByName('Staff_Import') || ss.getSheetByName(SHEET_NAMES.USERS);
  var pulled = [];
  if (staffSheet && staffSheet.getLastRow() > 1) {
    var values = staffSheet.getDataRange().getValues();
    var headers = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var idx = function (keys) {
      for (var k = 0; k < keys.length; k++) {
        var pos = headers.indexOf(keys[k]);
        if (pos !== -1) return pos;
      }
      return -1;
    };
    var iName = idx(['fullname', 'full name', 'name', 'officer name', 'නම']);
    var iDesig = idx(['designation', 'post', 'title', 'තනතුර']);
    var iNic = idx(['nic', 'nic number', 'national id']);
    var iEmail = idx(['email', 'official email']);
    var iCode = idx(['employeecode', 'employee code', 'code']);
    var iDiv = idx(['division', 'branch', 'section']);
    var iGnDiv = idx(['gndivision', 'gn division', 'gn_division', 'grama niladhari division']);
    var iRole = idx(['role', 'user role']);
    var iAppt = idx(['appointmenttype', 'appointment type', 'grade']);
    var iFp = idx(['fingerprintid', 'fingerprint id', 'biometric id', 'fp id']);

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var fullName = iName >= 0 ? String(row[iName] || '').trim() : '';
      var nic = iNic >= 0 ? String(row[iNic] || '').trim() : '';
      var designation = iDesig >= 0 ? String(row[iDesig] || '').trim() : '';
      if (!fullName || !nic) continue;
      pulled.push({
        fullName: fullName,
        designation: designation || 'Staff Officer',
        nic: nic,
        email: iEmail >= 0 ? String(row[iEmail] || '').trim() : '',
        employeeCode: iCode >= 0 ? String(row[iCode] || '').trim() : '',
        fingerprintId: iFp >= 0 ? String(row[iFp] || '').trim() : '',
        division: iDiv >= 0 ? String(row[iDiv] || '').trim() : '',
        gnDivision: iGnDiv >= 0 ? String(row[iGnDiv] || '').trim() : '',
        role: iRole >= 0 ? String(row[iRole] || '').trim().toUpperCase() : '',
        appointmentType: iAppt >= 0 ? String(row[iAppt] || '').trim().toUpperCase() : ''
      });
    }
  }
  return pulled;
}

/* ---------- Direct 100% Serverless API Router (No Node Server Required) ---------- */

function handleServerlessApi_(ss, data) {
  var route = String(data.route || '').trim();
  var method = String(data.method || 'GET').trim().toUpperCase();
  var body = (data.body && typeof data.body === 'object') ? data.body : {};
  var token = data.token;

  // 1. Public Auth Status
  if (method === 'GET' && route === '/api/auth/status') {
    var statusUsers = loadUsersFromSheets_(ss);
    var initialized = statusUsers.some(function (u) { return u.role === 'SUPER_ADMIN'; });
    return apiOk_({ initialized: initialized, hasEnvPasscode: false, mode: 'serverless' });
  }

  // 2. Public One-Time Super Admin Bootstrap
  if (method === 'POST' && route === '/api/auth/bootstrap') {
    var bootUsers = loadUsersFromSheets_(ss);
    if (bootUsers.some(function (u) { return u.role === 'SUPER_ADMIN'; })) {
      return apiErr_(409, 'System is already initialized. Please sign in.');
    }
    var bEmail = cleanStrGs_(body.email, 120).toLowerCase();
    var bFullName = cleanStrGs_(body.fullName, 120);
    var bUsername = cleanStrGs_(body.username, 60);
    var bDesignation = cleanStrGs_(body.designation, 120) || 'Divisional Secretary';
    var bPassword = typeof body.password === 'string' ? body.password : '';

    if (!bUsername || bUsername.length < 3 || /\s/.test(bUsername)) {
      return apiErr_(400, 'Super Admin username must be at least 3 characters with no spaces.');
    }
    if ((bEmail && bEmail.indexOf('@') < 0) || !bFullName || bPassword.length < 8) {
      return apiErr_(400, 'Full name, password (min 8 chars), and valid email (if provided) are required.');
    }

    var rules = loadRulesFromSheets_(ss);
    var catalogs = loadCatalogsFromSheets_(ss);
    var holidays = loadHolidaysFromSheets_(ss);
    var bSalt = randomHex_(16);
    var bHash = hashPasswordGs_(bPassword, bSalt, 2000);
    var nowIso = new Date().toISOString();
    var superId = 'usr-super-' + randomHex_(4);

    var superAdmin = {
      id: superId,
      employeeCode: '',
      nic: '',
      username: bUsername,
      email: bEmail,
      fullName: bFullName,
      designation: bDesignation,
      division: 'Administration & Establishment',
      role: 'SUPER_ADMIN',
      appointmentType: 'PERMANENT',
      appointmentDate: nowIso.slice(0, 10),
      active: true,
      mustChangePassword: false,
      balance: createInitialBalanceGs_('PERMANENT', rules, 0),
      createdAt: nowIso
    };

    bootUsers.push(superAdmin);
    var authMap = loadAuthMapFromSheets_(ss);
    authMap[superId] = { userId: superId, passwordHash: bHash, passwordSalt: bSalt, tokenVersion: 1 };

    saveUsersAndYearlyBalances_(ss, bootUsers);
    saveAuthMapToSheets_(ss, authMap);
    saveRulesToSheets_(ss, rules);
    saveCatalogsToSheets_(ss, catalogs);
    saveHolidaysForYears_(ss, holidays, null);
    appendAuditGs_(ss, superAdmin, 'SYSTEM_BOOTSTRAP', 'Super Admin account initialized (' + bDesignation + ')', superId);

    var bToken = signTokenGs_(superAdmin, 1);
    return apiOk_({ token: bToken, user: superAdmin }, 201);
  }

  // 3. Public Login
  if (method === 'POST' && route === '/api/auth/login') {
    var compactId = normalizeIdGs_(body.identifier, 120).toLowerCase();
    var pw = typeof body.password === 'string' ? body.password : '';
    if (!compactId || !pw) {
      return apiErr_(400, 'NIC / Staff ID / Username / Email and password are required.');
    }
    if (isRateLimitedGs_(compactId)) {
      return apiErr_(429, 'Too many failed login attempts. Wait 15 minutes or run resetSuperAdminPassword in Apps Script Editor.');
    }

    var loginUsers = loadUsersFromSheets_(ss);
    var authMapLogin = loadAuthMapFromSheets_(ss);
    migrateUnchangedPasswordsLeave2026IfNeeded_(ss, loginUsers, authMapLogin);

    var matched = null;
    for (var li = 0; li < loginUsers.length; li++) {
      var lu = loginUsers[li];
      if ((lu.nic && normalizeIdGs_(lu.nic).toLowerCase() === compactId) ||
          (lu.employeeCode && normalizeIdGs_(lu.employeeCode).toLowerCase() === compactId) ||
          (lu.username && normalizeIdGs_(lu.username).toLowerCase() === compactId) ||
          (lu.email && normalizeIdGs_(lu.email).toLowerCase() === compactId)) {
        matched = lu;
        break;
      }
    }

    if (!matched) {
      recordFailedAttemptGs_(compactId);
      return apiErr_(401, 'Invalid NIC/Username or password.');
    }

    var cred = authMapLogin[matched.id];
    if (!cred || !cred.passwordHash || !cred.passwordSalt) {
      recordFailedAttemptGs_(compactId);
      if (matched.role === 'SUPER_ADMIN') {
        return apiErr_(401, 'Super Admin credentials missing in Auth_Credentials sheet. Run resetSuperAdminPassword in Apps Script Editor to repair login.');
      }
      return apiErr_(401, 'Account credentials missing. Ask System Admin to reset your password.');
    }

    if (cred.passwordHash.indexOf('pbkdf2_sha256$') !== 0) {
      recordFailedAttemptGs_(compactId);
      if (matched.role === 'SUPER_ADMIN') {
        return apiErr_(401, 'Super Admin password was synced with legacy Node encryption (scrypt). Run resetSuperAdminPassword in Apps Script Editor (or update Code.gs + re-login on Node) to repair Serverless login.');
      }
      return apiErr_(401, 'Account password uses legacy Node encryption. Ask System Admin to reset your password in this Serverless portal.');
    }

    if (!verifyPasswordGs_(pw, cred.passwordHash, cred.passwordSalt)) {
      recordFailedAttemptGs_(compactId);
      return apiErr_(401, 'Invalid NIC/Username or password.');
    }

    if (!matched.active) {
      return apiErr_(403, 'This account is inactive. Contact your System Administrator.');
    }

    clearRateLimitGs_(compactId);
    appendAuditGs_(ss, matched, 'AUTH_LOGIN', 'Signed in via ' + (matched.nic || matched.username || matched.employeeCode || matched.email));
    var lToken = signTokenGs_(matched, cred.tokenVersion || 1);
    return apiOk_({ token: lToken, user: matched });
  }

  // 3b. Public Firebase ID Token SSO Bridge (auto-verified via Firebase Auth + Main Portal Firestore)
  if (method === 'POST' && route === '/api/auth/sso-firebase') {
    var ssoIdToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    var verifiedFb = verifyFirebaseIdTokenGs_(ssoIdToken);
    if (!verifiedFb.ok) {
      return apiErr_(verifiedFb.status || 401, verifiedFb.error || 'SSO verification failed.');
    }

    var ssoUsers = loadUsersFromSheets_(ss);
    var ssoAuthMap = loadAuthMapFromSheets_(ss);
    migrateUnchangedPasswordsLeave2026IfNeeded_(ss, ssoUsers, ssoAuthMap);

    var ssoEmail = String(verifiedFb.email || '').trim().toLowerCase();
    var fsProfile = verifiedFb.staffProfile || null;
    var fsNic = fsProfile && fsProfile.nic ? String(fsProfile.nic) : '';
    var rawBestNic = verifiedFb.nic || fsNic || '';
    var ssoNicNorm = rawBestNic ? normalizeIdGs_(rawBestNic).toLowerCase() : '';
    var ssoProps = PropertiesService.getScriptProperties();
    var superAdminEmail = String(ssoProps.getProperty('SUPER_ADMIN_EMAIL') || '').trim().toLowerCase();
    var isSuperPortalUser = Boolean(verifiedFb.isSuperAdmin) || Boolean(superAdminEmail && verifiedFb.emailVerified && ssoEmail === superAdminEmail);
    var isActivePortalUser = isSuperPortalUser || Boolean(fsProfile && fsProfile.status === 'active');

    var emailMapRaw = ssoProps.getProperty('LEAVE_SSO_EMAIL_MAP') || '';
    var mappedId = '';
    if (emailMapRaw && ssoEmail) {
      try {
        var parsedMap = JSON.parse(emailMapRaw);
        if (parsedMap && typeof parsedMap === 'object') {
          var mapVal = parsedMap[ssoEmail];
          if (typeof mapVal === 'string') mappedId = normalizeIdGs_(mapVal).toLowerCase();
        }
      } catch (ignoreMapErr) {}
    }

    var ssoMatched = null;
    for (var si = 0; si < ssoUsers.length; si++) {
      var su = ssoUsers[si];
      var suNic = su.nic ? normalizeIdGs_(su.nic).toLowerCase() : '';
      var suEmail = su.email ? String(su.email).trim().toLowerCase() : '';
      var suUser = su.username ? normalizeIdGs_(su.username).toLowerCase() : '';
      var suCode = su.employeeCode ? normalizeIdGs_(su.employeeCode).toLowerCase() : '';

      if (ssoNicNorm && (suNic === ssoNicNorm || suUser === ssoNicNorm || suCode === ssoNicNorm)) {
        ssoMatched = su;
        break;
      }
      if (verifiedFb.emailVerified && ssoEmail) {
        if (suEmail && suEmail === ssoEmail) {
          ssoMatched = su;
          break;
        }
        if (mappedId && (suNic === mappedId || suUser === mappedId || suCode === mappedId)) {
          ssoMatched = su;
          break;
        }
        if (isSuperPortalUser && su.role === 'SUPER_ADMIN') {
          ssoMatched = su;
          break;
        }
      }
    }

    var usersDirty = false;
    var authDirty = false;

    if (!ssoMatched) {
      if (!isActivePortalUser) {
        return apiErr_(403, 'SSO_USER_NOT_FOUND: Your main portal account is pending approval or has no active Leave profile.');
      }

      var ssoRules = loadRulesFromSheets_(ss);
      if (!ssoUsers.some(function (u) { return u.role === 'SUPER_ADMIN'; })) {
        saveRulesToSheets_(ss, ssoRules);
        saveCatalogsToSheets_(ss, loadCatalogsFromSheets_(ss));
        saveHolidaysForYears_(ss, loadHolidaysFromSheets_(ss), null);
      }

      var provRole = 'USER';
      if (isSuperPortalUser) {
        provRole = 'SUPER_ADMIN';
      } else if (fsProfile && fsProfile.role === 'system_admin') {
        provRole = 'SYSTEM_ADMIN';
      }

      var provName = (fsProfile && fsProfile.displayName) || verifiedFb.displayName || (isSuperPortalUser ? 'Divisional Secretary' : ssoEmail.split('@')[0] || 'Officer');
      var provDesig = (fsProfile && fsProfile.designation) || (isSuperPortalUser ? 'Divisional Secretary' : 'Officer');
      var provDiv = (fsProfile && fsProfile.staffDivision) || 'Administration & Establishment';
      var provId = (isSuperPortalUser ? 'usr-super-' : 'usr-sso-') + randomHex_(5);
      var nowIsoSso = new Date().toISOString();

      ssoMatched = {
        id: provId,
        employeeCode: '',
        nic: fsNic ? String(fsNic).trim() : (verifiedFb.nic ? String(verifiedFb.nic).trim() : ''),
        username: isSuperPortalUser ? 'ds_matara' : '',
        email: ssoEmail,
        fullName: provName,
        designation: provDesig,
        division: provDiv,
        role: provRole,
        appointmentType: 'PERMANENT',
        appointmentDate: nowIsoSso.slice(0, 10),
        active: true,
        mustChangePassword: false,
        balance: createInitialBalanceGs_('PERMANENT', ssoRules, 0),
        createdAt: nowIsoSso
      };
      ssoUsers.push(ssoMatched);
      usersDirty = true;

      var ssoRandSalt = randomHex_(16);
      ssoAuthMap[provId] = {
        userId: provId,
        passwordHash: hashPasswordGs_(randomHex_(24), ssoRandSalt, 2000),
        passwordSalt: ssoRandSalt,
        tokenVersion: 1
      };
      authDirty = true;
    }

    if (!ssoMatched.active) {
      return apiErr_(403, 'This account is inactive. Contact your System Administrator.');
    }

    var ssoCred = ssoAuthMap[ssoMatched.id];
    if (!ssoCred) {
      var repairSalt = randomHex_(16);
      ssoCred = {
        userId: ssoMatched.id,
        passwordHash: hashPasswordGs_(randomHex_(24), repairSalt, 2000),
        passwordSalt: repairSalt,
        tokenVersion: 1
      };
      ssoAuthMap[ssoMatched.id] = ssoCred;
      authDirty = true;
    }

    if (usersDirty) {
      saveUsersAndYearlyBalances_(ss, ssoUsers);
    }
    if (authDirty) {
      saveAuthMapToSheets_(ss, ssoAuthMap);
    }

    clearRateLimitGs_(ssoNicNorm || ssoEmail);
    appendAuditGs_(ss, ssoMatched, 'AUTH_SSO_LOGIN', 'Signed in via Firebase SSO (' + (ssoMatched.nic || ssoMatched.username || ssoMatched.email) + ')');
    var ssoToken = signTokenGs_(ssoMatched, ssoCred.tokenVersion || 1);
    var ssoPayload = { token: ssoToken, user: ssoMatched };
    if (body && body.includeBootstrap === true) {
      ssoPayload.bootstrap = buildWorkspaceBootstrapGs_(ss, ssoUsers, ssoMatched);
    }
    return apiOk_(ssoPayload);
  }

  // ---------- Authenticated Routes Below ----------
  var decoded = verifyTokenGs_(token);
  if (!decoded) {
    return apiErr_(401, 'Session expired or invalid. Please sign in again.');
  }
  var users = loadUsersFromSheets_(ss);
  var authMapAll = loadAuthMapFromSheets_(ss);
  migrateUnchangedPasswordsLeave2026IfNeeded_(ss, users, authMapAll);
  var actor = null;
  for (var ai = 0; ai < users.length; ai++) {
    if (users[ai].id === decoded.sub && users[ai].active) {
      actor = users[ai];
      break;
    }
  }
  var actorCred = actor ? authMapAll[actor.id] : null;
  if (!actor || !actorCred || (actorCred.tokenVersion || 1) !== decoded.ver) {
    return apiErr_(401, 'Account inactive or session revoked.');
  }

  var requireRole = function (rolesArr) {
    return rolesArr.indexOf(actor.role) !== -1;
  };

  // GET /api/me (returns cached translations immediately — no blocking translation calls on login)
  if (method === 'GET' && route === '/api/me') {
    var meRules = loadRulesFromSheets_(ss);
    var meHols = loadHolidaysFromSheets_(ss);
    var meCats = loadCatalogsFromSheets_(ss);
    var meTrans = loadTranslationCache_(ss);
    return apiOk_({
      user: actor,
      rules: meRules,
      holidays: meHols,
      catalogs: meCats,
      translations: meTrans
    });
  }

  // GET /api/bootstrap-workspace (single fast round-trip replacing 6-8 sequential calls on login/refresh)
  if (method === 'GET' && route === '/api/bootstrap-workspace') {
    return apiOk_(buildWorkspaceBootstrapGs_(ss, users, actor));
  }

  // POST /api/auth/change-password
  if (method === 'POST' && route === '/api/auth/change-password') {
    var curPw = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    var newPw = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPw.length < 8) return apiErr_(400, 'New password must be at least 8 characters.');
    if (!verifyPasswordGs_(curPw, actorCred.passwordHash, actorCred.passwordSalt)) {
      return apiErr_(403, 'Current password is incorrect.');
    }
    var nSalt = randomHex_(16);
    actorCred.passwordHash = hashPasswordGs_(newPw, nSalt, 2000);
    actorCred.passwordSalt = nSalt;
    actorCred.tokenVersion = (actorCred.tokenVersion || 1) + 1;
    actor.mustChangePassword = false;

    saveUsersAndYearlyBalances_(ss, users);
    saveAuthMapToSheets_(ss, authMapAll);
    appendAuditGs_(ss, actor, 'PASSWORD_CHANGED', 'Updated personal account password');
    return apiOk_({ token: signTokenGs_(actor, actorCred.tokenVersion), user: actor });
  }

  // PATCH /api/me/profile
  if (method === 'PATCH' && route === '/api/me/profile') {
    var pName = cleanStrGs_(body.fullName, 120);
    var pCode = normalizeIdGs_(body.employeeCode, 30).toUpperCase();
    var pUsername = normalizeIdGs_(body.username, 60).toLowerCase();
    var pNic = normalizeIdGs_(body.nic, 20).toUpperCase();
    var pEmail = normalizeIdGs_(body.email, 120).toLowerCase();
    var pDesig = cleanStrGs_(body.designation, 120);
    var pDiv = cleanStrGs_(body.division, 120);
    var pGnDiv = cleanStrGs_(body.gnDivision, 120);
    var pPhone = cleanStrGs_(body.phone, 40);
    var pAddress = cleanStrGs_(body.address, 250);
    var pHasApptDate = typeof body.appointmentDate === 'string';
    var pApptDate = pHasApptDate ? cleanStrGs_(body.appointmentDate, 20) : '';
    var avatarCheck = validateAvatarGs_(body.avatarUrl);

    if (!avatarCheck.valid) return apiErr_(400, 'Invalid profile picture format or size.');
    if (pName && pName.length < 2) return apiErr_(400, 'Full name is required.');
    if (pHasApptDate && pApptDate && !/^\d{4}-\d{2}-\d{2}$/.test(pApptDate)) {
      return apiErr_(400, 'Date of First Appointment must be a valid YYYY-MM-DD date.');
    }
    if (actor.role !== 'SUPER_ADMIN' && typeof body.nic === 'string' && !pNic) {
      return apiErr_(400, 'NIC Number cannot be blank.');
    }
    if (actor.role === 'SUPER_ADMIN' && (!pUsername || pUsername.length < 3)) {
      return apiErr_(400, 'Super Admin username must be at least 3 characters.');
    }
    if (pEmail && pEmail.indexOf('@') < 0) return apiErr_(400, 'Please provide a valid email address.');

    for (var ui = 0; ui < users.length; ui++) {
      var ou = users[ui];
      if (ou.id === actor.id) continue;
      if (actor.role !== 'SUPER_ADMIN' && pCode && normalizeIdGs_(ou.employeeCode).toUpperCase() === pCode) {
        return apiErr_(409, 'Staff ID "' + pCode + '" is already assigned.');
      }
      if (actor.role !== 'SUPER_ADMIN' && pNic && normalizeIdGs_(ou.nic).toUpperCase() === pNic) {
        return apiErr_(409, 'NIC "' + pNic + '" is already registered.');
      }
      if (pUsername && ou.username && normalizeIdGs_(ou.username).toLowerCase() === pUsername) {
        return apiErr_(409, 'Username "' + pUsername + '" is already taken.');
      }
      if (pEmail && ou.email && normalizeIdGs_(ou.email).toLowerCase() === pEmail) {
        return apiErr_(409, 'Email "' + pEmail + '" is already in use.');
      }
    }

    if (pName) actor.fullName = pName;
    if (actor.role !== 'SUPER_ADMIN' && typeof body.employeeCode === 'string') actor.employeeCode = pCode;
    if (actor.role !== 'SUPER_ADMIN' && typeof body.nic === 'string') actor.nic = pNic;
    if (typeof body.username === 'string') actor.username = pUsername || undefined;
    if (typeof body.email === 'string') actor.email = pEmail;
    if (pDesig) actor.designation = pDesig;
    if (pDiv) actor.division = pDiv;
    if (typeof body.gnDivision === 'string') actor.gnDivision = pGnDiv || undefined;
    if (body.workStation !== undefined) actor.workStation = normalizeWorkStationGs_(body.workStation);
    if (pHasApptDate) actor.appointmentDate = pApptDate;
    if (typeof body.phone === 'string') actor.phone = pPhone || undefined;
    if (typeof body.address === 'string') actor.address = pAddress || undefined;
    if (avatarCheck.value !== undefined) actor.avatarUrl = avatarCheck.value || undefined;

    var pCats = loadCatalogsFromSheets_(ss);
    var catDirty = false;
    if (pDiv && pCats.divisions.indexOf(pDiv) < 0) { pCats.divisions.push(pDiv); catDirty = true; }
    if (pDesig && pCats.designations.indexOf(pDesig) < 0) { pCats.designations.push(pDesig); catDirty = true; }
    if (pGnDiv && pCats.gnDivisions.indexOf(pGnDiv) < 0) { pCats.gnDivisions.push(pGnDiv); catDirty = true; }
    if (catDirty) saveCatalogsToSheets_(ss, pCats);

    var pTrans = ensureTranslationsBatch_(ss, [actor.designation, actor.division], { maxNew: 10, maxMs: 5000 });
    saveUsersAndYearlyBalances_(ss, users);
    appendAuditGs_(ss, actor, 'PROFILE_UPDATED', 'Updated own profile (' + (actor.employeeCode || actor.username || actor.fullName) + ')');
    return apiOk_({ user: actor, catalogs: pCats, translations: pTrans });
  }

  // POST /api/catalogs/:kind
  if (method === 'POST' && route.indexOf('/api/catalogs/') === 0) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN', 'LEAVE_OFFICER'])) {
      return apiErr_(403, 'Insufficient permissions.');
    }
    var kind = route.slice('/api/catalogs/'.length);
    var catName = cleanStrGs_(body.name, 120);
    if (catName.length < 2) return apiErr_(400, 'Name must be at least 2 characters.');
    var cats = loadCatalogsFromSheets_(ss);
    var targetArr = kind === 'divisions' ? cats.divisions : (kind === 'designations' ? cats.designations : (kind === 'gn-divisions' ? cats.gnDivisions : null));
    if (!targetArr) return apiErr_(404, 'Unknown catalog');
    if (!targetArr.some(function (x) { return x.toLowerCase() === catName.toLowerCase(); })) {
      targetArr.push(catName);
      saveCatalogsToSheets_(ss, cats);
      appendAuditGs_(ss, actor, 'CATALOG_UPDATED', 'Added ' + kind + ': ' + catName);
    }
    var catTrans = (kind === 'divisions' || kind === 'designations')
      ? ensureTranslationsBatch_(ss, [catName], { maxNew: 5, maxMs: 4000 })
      : loadTranslationCache_(ss);
    return apiOk_({ catalogs: cats, translations: catTrans }, 201);
  }

  // DELETE /api/catalogs/:kind
  if (method === 'DELETE' && route.indexOf('/api/catalogs/') === 0) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN', 'LEAVE_OFFICER'])) {
      return apiErr_(403, 'Insufficient permissions.');
    }
    var delKind = route.slice('/api/catalogs/'.length);
    var delName = cleanStrGs_(body.name, 120);
    if (!delName) return apiErr_(400, 'Catalog item name is required.');
    var delCats = loadCatalogsFromSheets_(ss);
    var delArr = delKind === 'divisions' ? delCats.divisions : (delKind === 'designations' ? delCats.designations : (delKind === 'gn-divisions' ? delCats.gnDivisions : null));
    if (!delArr) return apiErr_(404, 'Unknown catalog');
    if (delKind === 'divisions' && delArr.length <= 1) {
      return apiErr_(400, 'At least one Division must remain in the system.');
    }
    var delIdx = -1;
    for (var di = 0; di < delArr.length; di++) {
      if (delArr[di].toLowerCase() === delName.toLowerCase()) {
        delIdx = di;
        break;
      }
    }
    if (delIdx < 0) return apiErr_(404, '"' + delName + '" was not found in this list.');
    var removedCat = delArr.splice(delIdx, 1)[0];
    saveCatalogsToSheets_(ss, delCats);
    appendAuditGs_(ss, actor, 'CATALOG_ITEM_REMOVED', 'Removed ' + delKind + ': ' + removedCat);
    return apiOk_({ catalogs: delCats });
  }

  // GET /api/staff/covering-options
  if (method === 'GET' && route === '/api/staff/covering-options') {
    var opts = users.filter(function (u) {
      return u.active && u.role !== 'SUPER_ADMIN' && u.id !== actor.id;
    }).map(function (u) {
      return {
        id: u.id, employeeCode: u.employeeCode, fingerprintId: u.fingerprintId, nic: u.nic, fullName: u.fullName,
        designation: u.designation, division: u.division, gnDivision: u.gnDivision,
        workStation: u.workStation, fingerprintPolicy: u.fingerprintPolicy, fingerprintRequiredDay: u.fingerprintRequiredDay,
        role: u.role, isClaimOfficer: Boolean(u.isClaimOfficer),
        isAccountsBranchOfficer: Boolean(u.isAccountsBranchOfficer),
        isFinancialOfficer: Boolean(u.isFinancialOfficer),
        isPayApproveOfficer: Boolean(u.isPayApproveOfficer),
        isAccountant: Boolean(u.isAccountant),
        avatarUrl: u.avatarUrl
      };
    });
    return apiOk_({ staff: opts });
  }

  // GET /api/leaves
  if (method === 'GET' && route === '/api/leaves') {
    var allReqs = loadRequestsFromSheets_(ss);
    var visibleReqs = maskLeavesForNonSuper_(allReqs, users, actor);
    if (actor.role === 'USER') {
      visibleReqs = visibleReqs.filter(function (r) {
        return r.userId === actor.id || r.coveringOfficerId === actor.id ||
          r.recommendOfficerId === actor.id || r.approveOfficerId === actor.id;
      });
    }
    return apiOk_({ requests: visibleReqs });
  }

  // GET /api/leaves/:id/duty-letter
  if (method === 'GET' && /^\/api\/leaves\/[^/]+\/duty-letter$/.test(route)) {
    var dlId = route.split('/')[3];
    var allDlReqs = loadRequestsFromSheets_(ss);
    var dlReq = allDlReqs.filter(function (r) { return r.id === dlId; })[0];
    if (!dlReq) return apiErr_(404, 'Leave request not found.');
    var dlOwner = users.filter(function (u) { return u.id === dlReq.userId; })[0];
    if (dlOwner && dlOwner.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      return apiErr_(403, 'Not authorized to view this Duty Leave letter.');
    }
    var canViewDl =
      actor.role === 'SUPER_ADMIN' ||
      actor.role === 'SYSTEM_ADMIN' ||
      (actor.role === 'LEAVE_OFFICER' && matchesAssignedDesignationGs_(actor, dlReq.designation)) ||
      dlReq.userId === actor.id ||
      dlReq.coveringOfficerId === actor.id ||
      dlReq.recommendOfficerId === actor.id ||
      dlReq.approveOfficerId === actor.id;
    if (!canViewDl) return apiErr_(403, 'Not authorized to view this Duty Leave letter.');
    var att = loadAttachmentFromSheet_(ss, dlReq.id);
    if (!att || !att.dataUrl) {
      return apiErr_(404, 'No Duty Leave letter attached to this request.');
    }
    return apiOk_({
      requestId: dlReq.id,
      fileName: att.fileName || dlReq.dutyLetterName || 'duty-letter',
      mimeType: att.mimeType || dlReq.dutyLetterMime || 'application/pdf',
      size: att.fileSize || dlReq.dutyLetterSize || 0,
      dataUrl: att.dataUrl,
      driveFileUrl: att.driveFileUrl
    });
  }

  // GET /api/leaves/:id/medical-letter
  if (method === 'GET' && /^\/api\/leaves\/[^/]+\/medical-letter$/.test(route)) {
    var mlId = route.split('/')[3];
    var allMlReqs = loadRequestsFromSheets_(ss);
    var mlReq = allMlReqs.filter(function (r) { return r.id === mlId; })[0];
    if (!mlReq) return apiErr_(404, 'Leave request not found.');
    var mlOwner = users.filter(function (u) { return u.id === mlReq.userId; })[0];
    if (mlOwner && mlOwner.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      return apiErr_(403, 'Not authorized to view this Doctor Letter.');
    }
    var canViewMl =
      actor.role === 'SUPER_ADMIN' ||
      actor.role === 'SYSTEM_ADMIN' ||
      actor.role === 'LEAVE_OFFICER' ||
      mlReq.userId === actor.id ||
      mlReq.coveringOfficerId === actor.id ||
      mlReq.recommendOfficerId === actor.id ||
      mlReq.approveOfficerId === actor.id;
    if (!canViewMl) return apiErr_(403, 'Insufficient permissions to view this Doctor Letter.');
    var mlAtt = loadAttachmentFromSheet_(ss, 'med:' + mlReq.id);
    if (!mlAtt || !mlAtt.dataUrl) {
      return apiErr_(404, 'No Doctor Letter attached to this leave request.');
    }
    return apiOk_({
      requestId: mlReq.id,
      fileName: mlAtt.fileName || mlReq.medicalLetterName || 'doctor_letter',
      mimeType: mlAtt.mimeType || mlReq.medicalLetterMime || 'application/pdf',
      size: mlAtt.fileSize || mlReq.medicalLetterSize || 0,
      dataUrl: mlAtt.dataUrl,
      driveFileUrl: mlAtt.driveFileUrl,
      medicalLetterName: mlAtt.fileName || mlReq.medicalLetterName || 'doctor_letter',
      medicalLetterMime: mlAtt.mimeType || mlReq.medicalLetterMime || 'application/pdf',
      medicalLetterSize: mlAtt.fileSize || mlReq.medicalLetterSize || 0,
      medicalLetterDataUrl: mlAtt.dataUrl
    });
  }

  // POST /api/leaves
  if (method === 'POST' && route === '/api/leaves') {
    var leaveType = String(body.leaveType || '').trim().toUpperCase();
    var reqHalfEdgeNorm = normalizeHalfDayEdgeGs_(leaveType, body.halfDayEdge);
    var reqHalfEdge = reqHalfEdgeNorm !== 'NONE' ? reqHalfEdgeNorm : undefined;
    var startDate = cleanStrGs_(body.startDate, 20);
    var rawRetDate = cleanStrGs_(body.returnToServiceDate, 20) || '';
    var endDate = cleanStrGs_(body.endDate, 20);
    if (!endDate && rawRetDate && /^\d{4}-\d{2}-\d{2}$/.test(rawRetDate)) {
      endDate = (leaveType === 'HALF_DAY' || leaveType === 'SHORT_LEAVE')
        ? startDate
        : (reqHalfEdge === 'END_MORNING' ? rawRetDate : addCalendarDaysGs_(rawRetDate, -1));
    }
    if (!endDate) endDate = startDate;
    var returnToServiceDate = (leaveType === 'HALF_DAY' || leaveType === 'SHORT_LEAVE')
      ? startDate
      : (rawRetDate || (/^\d{4}-\d{2}-\d{2}$/.test(endDate) ? (reqHalfEdge === 'END_MORNING' ? endDate : addCalendarDaysGs_(endDate, 1)) : undefined));
    var reason = cleanStrGs_(body.reason, 400);
    var addressDuringLeave = cleanStrGs_(body.addressDuringLeave, 250);
    var contactPhone = cleanStrGs_(body.contactPhone, 40);
    var coveringOfficerId = cleanStrGs_(body.coveringOfficerId, 40);
    var recommendOfficerId = cleanStrGs_(body.recommendOfficerId, 40);
    var approveOfficerId = cleanStrGs_(body.approveOfficerId, 40);
    var medicalCertRef = cleanStrGs_(body.medicalCertRef, 80);
    var dutyLetterCheck = leaveType === 'DUTY'
      ? validateDutyLetterGs_(body.dutyLetterDataUrl, body.dutyLetterName, body.dutyLetterSize)
      : { valid: true };
    if (!dutyLetterCheck.valid) {
      return apiErr_(400, 'Invalid Duty Leave letter attachment. Upload a PDF, JPG, PNG, or WebP up to 1.5 MB.');
    }
    var medLetterCheck = leaveType === 'MEDICAL'
      ? validateDutyLetterGs_(body.medicalLetterDataUrl, body.medicalLetterName, body.medicalLetterSize)
      : { valid: true };
    if (!medLetterCheck.valid) {
      return apiErr_(400, 'Invalid Doctor Letter attachment. Upload a PDF, JPG, PNG, or WebP up to 1.5 MB.');
    }

    if (VALID_LEAVE_TYPES.indexOf(leaveType) < 0) return apiErr_(400, 'Invalid leave type.');
    if (reason.length < 3) return apiErr_(400, 'Please specify a valid reason for leave.');

    var allLeaves = loadRequestsFromSheets_(ss);
    var hols = loadHolidaysFromSheets_(ss);
    var curRules = loadRulesFromSheets_(ss);

    var valRes = validateLeaveAgainstCodeGs_({
      user: actor, leaveType: leaveType, startDate: startDate, endDate: endDate,
      halfDayEdge: reqHalfEdge,
      medicalCertRef: medicalCertRef,
      hasMedicalLetter: Boolean(medLetterCheck.value),
      coveringOfficerId: coveringOfficerId,
      existingRequests: allLeaves, holidays: hols, rules: curRules
    });
    if (!valRes.valid) return apiErr_(400, valRes.errors.join(' '));

    var cov = coveringOfficerId ? users.filter(function (u) { return u.id === coveringOfficerId && u.active && u.role !== 'SUPER_ADMIN'; })[0] : null;
    if (coveringOfficerId && !cov) return apiErr_(400, 'Selected covering officer not found.');
    var recOff = recommendOfficerId ? users.filter(function (u) { return u.id === recommendOfficerId && u.active && u.role !== 'SUPER_ADMIN' && u.id !== actor.id; })[0] : null;
    if (recommendOfficerId && !recOff) return apiErr_(400, 'Selected recommending officer not found.');
    if (!approveOfficerId || approveOfficerId === 'DS_SANCTION') {
      return apiErr_(400, 'Please select a specific Approving Officer account before submitting leave.');
    }
    var appOff = users.filter(function (u) { return u.id === approveOfficerId && u.active && u.role !== 'SUPER_ADMIN' && u.id !== actor.id; })[0];
    if (!appOff) return apiErr_(400, 'Selected approving officer not found.');
    var resolvedAppId = appOff.id;
    var resolvedAppName = appOff.fullName + ' (' + appOff.designation + ')';

    var yr = extractYear_(startDate);
    var seq = String(allLeaves.length + 1);
    while (seq.length < 4) seq = '0' + seq;
    var nowL = new Date().toISOString();

    var reqBalanceImpact = (leaveType === 'FOREIGN' || leaveType === 'LOCAL') ? (String(body.balanceImpact || '').toUpperCase() === 'NO_PAY' ? 'NO_PAY' : 'VACATION') : undefined;
    var newReq = {
      id: 'lv-' + randomHex_(4),
      refNumber: 'MDS/LV/' + yr + '/' + seq,
      userId: actor.id,
      employeeCode: actor.employeeCode,
      employeeName: actor.fullName,
      designation: actor.designation,
      division: actor.division,
      leaveType: leaveType,
      startDate: startDate,
      endDate: endDate,
      returnToServiceDate: returnToServiceDate,
      workingDays: valRes.workingDays,
      balanceImpact: reqBalanceImpact,
      halfDaySession: leaveType === 'HALF_DAY' ? (body.halfDaySession === 'AFTERNOON' ? 'AFTERNOON' : 'MORNING') : undefined,
      halfDayEdge: reqHalfEdge,
      shortLeaveSlot: leaveType === 'SHORT_LEAVE' ? (cleanStrGs_(body.shortLeaveSlot, 40) || '08:30-10:00') : undefined,
      reason: reason,
      addressDuringLeave: addressDuringLeave || actor.address || 'Matara',
      contactPhone: contactPhone || actor.phone || '—',
      coveringOfficerId: cov ? cov.id : undefined,
      coveringOfficerName: cov ? (cov.fullName + (cov.employeeCode ? ' (' + cov.employeeCode + ')' : '')) : undefined,
      coveringStatus: cov ? 'PENDING' : undefined,
      recommendOfficerId: recOff ? recOff.id : undefined,
      recommendOfficerName: recOff ? recOff.fullName + ' (' + recOff.designation + ')' : undefined,
      approveOfficerId: resolvedAppId,
      approveOfficerName: resolvedAppName,
      medicalCertRef: medicalCertRef || undefined,
      medicalLetterName: (leaveType === 'MEDICAL' && medLetterCheck.value) ? medLetterCheck.fileName : undefined,
      medicalLetterMime: (leaveType === 'MEDICAL' && medLetterCheck.value) ? medLetterCheck.mime : undefined,
      medicalLetterSize: (leaveType === 'MEDICAL' && medLetterCheck.value) ? medLetterCheck.size : undefined,
      hasMedicalLetter: Boolean(leaveType === 'MEDICAL' && medLetterCheck.value),
      dutyLetterName: (leaveType === 'DUTY' && dutyLetterCheck.value) ? dutyLetterCheck.fileName : undefined,
      dutyLetterMime: (leaveType === 'DUTY' && dutyLetterCheck.value) ? dutyLetterCheck.mime : undefined,
      dutyLetterSize: (leaveType === 'DUTY' && dutyLetterCheck.value) ? dutyLetterCheck.size : undefined,
      hasDutyLetter: Boolean(leaveType === 'DUTY' && dutyLetterCheck.value),
      requiresMc: valRes.requiresMc,
      requiresSuperAdmin: valRes.requiresSuperAdmin,
      status: 'PENDING',
      verificationCode: randomHex_(4).toUpperCase(),
      createdAt: nowL,
      updatedAt: nowL
    };

    var leaveTrans = ensureTranslationsBatch_(ss, [reason, actor.designation, actor.division], { maxNew: 3, maxMs: 1200 });
    appendRequestRowToSheet_(ss, newReq, yr);
    if (leaveType === 'DUTY' && dutyLetterCheck.value) {
      saveAttachmentToSheet_(ss, newReq.id, dutyLetterCheck.fileName, dutyLetterCheck.mime, dutyLetterCheck.size, dutyLetterCheck.value, yr);
    }
    if (leaveType === 'MEDICAL' && medLetterCheck.value) {
      saveAttachmentToSheet_(ss, 'med:' + newReq.id, medLetterCheck.fileName, medLetterCheck.mime, medLetterCheck.size, medLetterCheck.value, yr);
    }
    appendAuditGs_(ss, actor, 'LEAVE_APPLIED', 'Applied for ' + valRes.workingDays + 'd ' + leaveType + ' (' + newReq.refNumber + ')', newReq.id);
    return apiOk_({ request: newReq, translations: leaveTrans }, 201);
  }

  // POST /api/leaves/manual-entry
  if (method === 'POST' && route === '/api/leaves/manual-entry') {
    if (!requireRole(['LEAVE_OFFICER', 'SUPER_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var mUserId = cleanStrGs_(body.userId, 60);
    var mLookup = normalizeIdGs_(body.nic || body.employeeCode || body.identifier, 40).toUpperCase();
    var mType = String(body.leaveType || '').trim().toUpperCase();
    var mStart = cleanStrGs_(body.startDate, 20);
    var mRawRet = cleanStrGs_(body.returnToServiceDate, 20) || '';
    var mEnd = cleanStrGs_(body.endDate, 20);
    if (!mEnd && mRawRet && /^\d{4}-\d{2}-\d{2}$/.test(mRawRet)) {
      mEnd = (mType === 'HALF_DAY' || mType === 'SHORT_LEAVE') ? mStart : addCalendarDaysGs_(mRawRet, -1);
    }
    if (!mEnd) mEnd = mStart;
    var mReturnDate = (mType === 'HALF_DAY' || mType === 'SHORT_LEAVE')
      ? mStart
      : (mRawRet || (/^\d{4}-\d{2}-\d{2}$/.test(mEnd) ? addCalendarDaysGs_(mEnd, 1) : undefined));
    var mHasMD = (body.durationMonths !== undefined && !isNaN(Number(body.durationMonths))) || (body.durationDays !== undefined && !isNaN(Number(body.durationDays)));
    var mDurM = mHasMD ? Math.max(0, Math.floor(Number(body.durationMonths || 0))) : undefined;
    var mDurD = mHasMD ? Math.max(0, Number(Number(body.durationDays || 0).toFixed(1))) : undefined;
    var mDays = (body.workingDays !== undefined && !isNaN(Number(body.workingDays))) ? Number(body.workingDays) : (mHasMD ? Number(((mDurM || 0) * 30 + (mDurD || 0)).toFixed(1)) : NaN);
    var mImpact = (mType === 'FOREIGN' || mType === 'LOCAL') ? (String(body.balanceImpact || '').toUpperCase() === 'NO_PAY' ? 'NO_PAY' : 'VACATION') : undefined;
    var mLapsedYr = (mType === 'LAPSED' && /^\d{4}$/.test(cleanStrGs_(body.lapsedSourceYear, 10))) ? cleanStrGs_(body.lapsedSourceYear, 10) : undefined;
    var mDeduct = body.deductBalance !== false;
    var mMcRef = cleanStrGs_(body.medicalCertRef, 80);
    var mReason = cleanStrGs_(body.reason, 400);
    var mDutyCheck = validateDutyLetterGs_(body.dutyLetterDataUrl, body.dutyLetterName, body.dutyLetterSize);
    if (!mDutyCheck.valid) {
      return apiErr_(400, 'Invalid Duty Leave letter attachment. Upload a PDF, JPG, PNG, or WebP up to 1.5 MB.');
    }

    var mTarget = mUserId
      ? users.filter(function (u) { return u.id === mUserId; })[0]
      : users.filter(function (u) {
          return (mLookup && normalizeIdGs_(u.nic).toUpperCase() === mLookup) ||
            (mLookup && u.employeeCode && normalizeIdGs_(u.employeeCode).toUpperCase() === mLookup);
        })[0];
    if (!mTarget || mTarget.role === 'SUPER_ADMIN') return apiErr_(404, 'Officer NIC or Staff ID not found.');
    if (actor.role === 'LEAVE_OFFICER' && !matchesAssignedDesignationGs_(actor, mTarget.designation)) {
      return apiErr_(403, 'Officer designation is outside your Leave Officer scope.');
    }
    if (VALID_LEAVE_TYPES.indexOf(mType) < 0) return apiErr_(400, 'Invalid leave type.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mStart) || !/^\d{4}-\d{2}-\d{2}$/.test(mEnd) || mEnd < mStart) {
      return apiErr_(400, 'Valid YYYY-MM-DD dates are required.');
    }
    if (isNaN(mDays) || mDays < 0 || mDays > 1825) return apiErr_(400, 'Valid working days required.');

    var mRules = loadRulesFromSheets_(ss);
    if (mDeduct && mDays > 0) {
      if (mType === 'LAPSED' && mLapsedYr && Number(mLapsedYr) < mTarget.balance.year) {
        var mPb = ensurePastYearBalanceGs_(mTarget, mLapsedYr, mRules);
        var mRem = Math.max(0, mPb.vacationAllocated - mPb.vacationUsed);
        if (mDays > mRem) {
          return apiErr_(400, 'Insufficient ' + mLapsedYr + ' Vacation Leave balance (' + mRem + ' day(s) remaining, requested ' + mDays + ').');
        }
      }
      adjustBalanceForLeaveGs_(mTarget, mType, mDays, mImpact, mLapsedYr, mRules);
      saveUsersAndYearlyBalances_(ss, users);
    }

    var allReqsM = loadRequestsFromSheets_(ss);
    var mYr = extractYear_(mStart);
    var mSeq = String(allReqsM.length + 1);
    while (mSeq.length < 4) mSeq = '0' + mSeq;
    var nowM = new Date().toISOString();

    var mEntry = {
      id: 'lv-' + randomHex_(4),
      refNumber: 'MDS/MAN/' + mYr + '/' + mSeq,
      userId: mTarget.id,
      employeeCode: mTarget.employeeCode,
      employeeName: mTarget.fullName,
      designation: mTarget.designation,
      division: mTarget.division,
      leaveType: mType,
      startDate: mStart,
      endDate: mEnd,
      returnToServiceDate: mReturnDate,
      workingDays: mDays,
      balanceImpact: mImpact,
      lapsedSourceYear: mLapsedYr,
      durationMonths: mDurM,
      durationDays: mDurD,
      reason: mReason || 'Manual Leave Register Entry',
      addressDuringLeave: mTarget.address || 'Matara',
      contactPhone: mTarget.phone || '—',
      medicalCertRef: mMcRef || undefined,
      dutyLetterName: (mType === 'DUTY' && mDutyCheck.value) ? mDutyCheck.fileName : undefined,
      dutyLetterMime: (mType === 'DUTY' && mDutyCheck.value) ? mDutyCheck.mime : undefined,
      dutyLetterSize: (mType === 'DUTY' && mDutyCheck.value) ? mDutyCheck.size : undefined,
      hasDutyLetter: Boolean(mType === 'DUTY' && mDutyCheck.value),
      requiresMc: Boolean(mMcRef),
      requiresSuperAdmin: false,
      status: 'APPROVED',
      reviewedBy: actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : actor.fullName + ' (' + actor.designation + ')',
      reviewedAt: nowM,
      reviewNote: (mType === 'LIEU' ? 'Lieu Leave recorded by Leave Officer (Super Admin approval not required)' : (mType === 'LAPSED' ? 'Lapsed Vacation Leave' + (mLapsedYr ? ' (deducted from ' + mLapsedYr + ' Vacation)' : '') : (mType === 'FOREIGN' || mType === 'LOCAL' ? (mType === 'FOREIGN' ? 'Foreign' : 'Local') + ' Leave recorded from DS written approval (' + (mImpact === 'NO_PAY' ? 'No-Pay' : 'Vacation') + ')' : 'Manual final leave entry'))) + (mDeduct ? '' : ' (balance unchanged)'),
      isManualEntry: true,
      verificationCode: randomHex_(4).toUpperCase(),
      createdAt: nowM,
      updatedAt: nowM
    };
    var mTrans = ensureTranslationsBatch_(ss, [mEntry.reason, mTarget.designation, mTarget.division], { maxNew: 10, maxMs: 5000 });
    allReqsM.unshift(mEntry);
    var mYm = {};
    mYm[mYr] = true;
    saveRequestsForYears_(ss, allReqsM, mYm);
    if (mType === 'DUTY' && mDutyCheck.value) {
      saveAttachmentToSheet_(ss, mEntry.id, mDutyCheck.fileName, mDutyCheck.mime, mDutyCheck.size, mDutyCheck.value);
    }
    appendAuditGs_(ss, actor, 'LEAVE_MANUAL_ENTRY', 'Manual final ' + mType + ' (' + mDays + 'd) for ' + (mTarget.employeeCode || mTarget.nic), mEntry.id);
    return apiOk_({ request: mEntry, user: mTarget, translations: mTrans }, 201);
  }

  // POST /api/leaves/bulk-history
  if (method === 'POST' && route === '/api/leaves/bulk-history') {
    if (!requireRole(['LEAVE_OFFICER', 'SUPER_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var hMode = cleanStrGs_(body.mode, 30).toUpperCase();

    if (hMode === 'PAST_BALANCES') {
      var pbRecords = Array.isArray(body.records) ? body.records : [];
      if (pbRecords.length === 0 || pbRecords.length > 500) {
        return apiErr_(400, 'Provide between 1 and 500 officer past-5-year balance records.');
      }
      var curY = new Date().getFullYear();
      var allowedPastYrs = {};
      for (var yi = 1; yi <= 5; yi++) allowedPastYrs[String(curY - yi)] = true;
      var pbRules = loadRulesFromSheets_(ss);
      var pbUpdated = 0;
      var pbSkipped = [];

      for (var pbi = 0; pbi < pbRecords.length; pbi++) {
        var rec = pbRecords[pbi] || {};
        var pbId = normalizeIdGs_(rec.identifier || rec.nic || rec.employeeCode, 40).toUpperCase();
        var pbTarget = users.filter(function (u) {
          return (pbId && normalizeIdGs_(u.nic).toUpperCase() === pbId) ||
            (pbId && u.employeeCode && normalizeIdGs_(u.employeeCode).toUpperCase() === pbId);
        })[0];
        if (!pbTarget || pbTarget.role === 'SUPER_ADMIN') {
          pbSkipped.push({ row: pbi + 1, staffId: pbId || '(blank)', reason: 'Officer NIC or Staff ID not found' });
          continue;
        }
        if (actor.role === 'LEAVE_OFFICER' && !matchesAssignedDesignationGs_(actor, pbTarget.designation)) {
          pbSkipped.push({ row: pbi + 1, staffId: pbId, reason: 'Outside Leave Officer designation scope' });
          continue;
        }
        var yrMap = (rec.yearBalances && typeof rec.yearBalances === 'object') ? rec.yearBalances : {};
        var appliedY = 0;
        Object.keys(yrMap).forEach(function (yrK) {
          if (!allowedPastYrs[yrK]) return;
          var ent = yrMap[yrK] || {};
          var defs = getDefaultPastYearBalanceGs_(yrK, pbTarget.appointmentType, pbRules);
          var cUsed = Number(ent.casualUsed);
          var vUsed = Number(ent.vacationUsed);
          if (!pbTarget.pastBalances) pbTarget.pastBalances = {};
          pbTarget.pastBalances[yrK] = {
            year: Number(yrK),
            casualAllocated: (ent.casualAllocated !== undefined && !isNaN(Number(ent.casualAllocated))) ? Number(ent.casualAllocated) : defs.casualAllocated,
            casualUsed: (!isNaN(cUsed) && cUsed >= 0) ? Number(cUsed.toFixed(1)) : 0,
            vacationAllocated: (ent.vacationAllocated !== undefined && !isNaN(Number(ent.vacationAllocated))) ? Number(ent.vacationAllocated) : defs.vacationAllocated,
            vacationUsed: (!isNaN(vUsed) && vUsed >= 0) ? Number(vUsed.toFixed(1)) : 0
          };
          appliedY += 1;
        });
        if (appliedY > 0) pbUpdated += 1;
        else pbSkipped.push({ row: pbi + 1, staffId: pbId, reason: 'No valid past 5 years data' });
      }
      if (pbUpdated > 0) {
        saveUsersAndYearlyBalances_(ss, users);
        appendAuditGs_(ss, actor, 'PAST_5Y_BALANCES_IMPORTED', 'Imported past 5 years Casual & Vacation history for ' + pbUpdated + ' officer(s)');
      }
      return apiOk_({ updatedCount: pbUpdated, createdCount: pbUpdated, skipped: pbSkipped }, 201);
    }

    var hRows = Array.isArray(body.rows) ? body.rows : [];
    var deductCur = Boolean(body.deductCurrentBalance);
    if (hRows.length === 0 || hRows.length > 500) return apiErr_(400, 'Provide between 1 and 500 historical leave rows.');

    var allReqsH = loadRequestsFromSheets_(ss);
    var hRules = loadRulesFromSheets_(ss);
    var createdH = 0;
    var skippedH = [];
    var yearsTouched = {};
    var balTouched = false;
    var nowH = new Date().toISOString();

    for (var hi = 0; hi < hRows.length; hi++) {
      var hr = hRows[hi] || {};
      var hStaffId = normalizeIdGs_(hr.employeeCode || hr.nic || hr.identifier, 40).toUpperCase();
      var hType = String(hr.leaveType || '').toUpperCase().replace(/\s+/g, '_');
      var hStart = cleanStrGs_(hr.startDate, 20);
      var hEnd = cleanStrGs_(hr.endDate, 20) || hStart;
      var hDays = Number(hr.workingDays);
      var hImpact = (hType === 'FOREIGN' || hType === 'LOCAL') ? (String(hr.balanceImpact || '').toUpperCase() === 'NO_PAY' ? 'NO_PAY' : 'VACATION') : undefined;
      var hDurM = (hr.durationMonths !== undefined && !isNaN(Number(hr.durationMonths))) ? Math.max(0, Math.floor(Number(hr.durationMonths))) : undefined;
      var hDurD = (hr.durationDays !== undefined && !isNaN(Number(hr.durationDays))) ? Math.max(0, Number(Number(hr.durationDays).toFixed(1))) : undefined;
      var hReason = cleanStrGs_(hr.reason, 300) || 'Historical Leave Register Entry';

      var hTarget = users.filter(function (u) {
        return (hStaffId && normalizeIdGs_(u.nic).toUpperCase() === hStaffId) ||
          (hStaffId && u.employeeCode && normalizeIdGs_(u.employeeCode).toUpperCase() === hStaffId);
      })[0];
      if (!hTarget || hTarget.role === 'SUPER_ADMIN') {
        skippedH.push({ row: hi + 1, staffId: hStaffId || '(blank)', reason: 'NIC or Staff ID not found' });
        continue;
      }
      if (actor.role === 'LEAVE_OFFICER' && !matchesAssignedDesignationGs_(actor, hTarget.designation)) {
        skippedH.push({ row: hi + 1, staffId: hStaffId, reason: 'Outside Leave Officer designation scope' });
        continue;
      }
      if (VALID_LEAVE_TYPES.indexOf(hType) < 0) {
        skippedH.push({ row: hi + 1, staffId: hStaffId, reason: 'Invalid Leave Type' });
        continue;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(hStart) || !/^\d{4}-\d{2}-\d{2}$/.test(hEnd) || hEnd < hStart) {
        skippedH.push({ row: hi + 1, staffId: hStaffId, reason: 'Invalid YYYY-MM-DD dates' });
        continue;
      }
      if (isNaN(hDays) || hDays < 0 || hDays > 1825) {
        skippedH.push({ row: hi + 1, staffId: hStaffId, reason: 'Invalid working days' });
        continue;
      }
      if (deductCur && Number(hStart.slice(0, 4)) === hTarget.balance.year && hDays > 0) {
        adjustBalanceForLeaveGs_(hTarget, hType, hDays, hImpact, undefined, hRules);
        balTouched = true;
      }
      var hYr = hStart.slice(0, 4);
      yearsTouched[hYr] = true;
      var hSeq = String(allReqsH.length + 1);
      while (hSeq.length < 4) hSeq = '0' + hSeq;
      allReqsH.push({
        id: 'lv-' + randomHex_(4),
        refNumber: 'MDS/HIST/' + hYr + '/' + hSeq,
        userId: hTarget.id,
        employeeCode: hTarget.employeeCode,
        employeeName: hTarget.fullName,
        designation: hTarget.designation,
        division: hTarget.division,
        leaveType: hType,
        startDate: hStart,
        endDate: hEnd,
        workingDays: hDays,
        balanceImpact: hImpact,
        durationMonths: hDurM,
        durationDays: hDurD,
        reason: hReason,
        addressDuringLeave: hTarget.address || 'Historical Register Record',
        contactPhone: hTarget.phone || '—',
        requiresMc: false,
        requiresSuperAdmin: false,
        status: 'APPROVED',
        reviewedBy: actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : actor.fullName + ' (' + actor.designation + ')',
        reviewedAt: nowH,
        reviewNote: 'Past-year register entry (' + hYr + ')',
        isManualEntry: true,
        verificationCode: randomHex_(4).toUpperCase(),
        createdAt: nowH,
        updatedAt: nowH
      });
      createdH += 1;
    }

    var histTrans = loadTranslationCache_(ss);
    if (createdH > 0) {
      if (balTouched) saveUsersAndYearlyBalances_(ss, users);
      saveRequestsForYears_(ss, allReqsH, yearsTouched);
      var histReasons = allReqsH.slice(-createdH).map(function (hrObj) { return hrObj.reason; });
      histTrans = ensureTranslationsBatch_(ss, histReasons, { maxNew: 50, maxMs: 8000 });
      appendAuditGs_(ss, actor, 'HISTORICAL_LEAVES_IMPORTED', 'Imported ' + createdH + ' past-year leave record(s) (' + skippedH.length + ' skipped)');
    }
    return apiOk_({ createdCount: createdH, skipped: skippedH, translations: histTrans }, 201);
  }

  // POST /api/leaves/:id/correct (Leave Officer Edit Submitted OR Approved Leave)
  if (method === 'POST' && /^\/api\/leaves\/[^/]+\/correct$/.test(route)) {
    if (!requireRole(['LEAVE_OFFICER'])) return apiErr_(403, 'Only Leave Officer can edit or correct leaves.');
    var corrId = route.split('/')[3];
    var allReqsC = loadRequestsFromSheets_(ss);
    var cLeave = allReqsC.filter(function (r) { return r.id === corrId; })[0];
    if (!cLeave) return apiErr_(404, 'Leave request not found.');
    if (cLeave.status !== 'APPROVED' && cLeave.status !== 'PENDING' && cLeave.status !== 'RECOMMENDED') {
      return apiErr_(400, 'Cancelled, rejected, or reversed leave records cannot be edited.');
    }
    var cApplicant = users.filter(function (u) { return u.id === cLeave.userId; })[0];
    if (!cApplicant || cApplicant.role === 'SUPER_ADMIN') return apiErr_(404, 'Applicant record not found.');
    if (!matchesAssignedDesignationGs_(actor, cLeave.designation)) {
      return apiErr_(403, 'Applicant designation is outside your Leave Officer scope.');
    }

    var corrNote = cleanStrGs_(body.correctionNote, 400);
    if (cLeave.status === 'APPROVED' && corrNote.length < 4) return apiErr_(400, 'Correction audit reason is mandatory for approved records.');
    if (!corrNote) corrNote = 'Edited by Leave Officer prior to approval';

    var cRules = loadRulesFromSheets_(ss);
    var oldYr = extractYear_(cLeave.startDate || cLeave.createdAt);
    var nType = VALID_LEAVE_TYPES.indexOf(String(body.leaveType || '').toUpperCase()) >= 0 ? String(body.leaveType).toUpperCase() : cLeave.leaveType;
    var nHalfEdgeNorm = body.halfDayEdge !== undefined
      ? normalizeHalfDayEdgeGs_(nType, body.halfDayEdge)
      : normalizeHalfDayEdgeGs_(nType, cLeave.halfDayEdge);
    var nStart = cleanStrGs_(body.startDate, 20) || cLeave.startDate;
    var nRawRet = cleanStrGs_(body.returnToServiceDate, 20) || '';
    var nEnd = cleanStrGs_(body.endDate, 20);
    if (!nEnd && nRawRet && /^\d{4}-\d{2}-\d{2}$/.test(nRawRet)) {
      nEnd = (nType === 'HALF_DAY' || nType === 'SHORT_LEAVE')
        ? nStart
        : (nHalfEdgeNorm === 'END_MORNING' ? nRawRet : addCalendarDaysGs_(nRawRet, -1));
    }
    if (!nEnd) nEnd = cLeave.endDate;
    var nReturn = (nType === 'HALF_DAY' || nType === 'SHORT_LEAVE')
      ? nStart
      : (nRawRet || (/^\d{4}-\d{2}-\d{2}$/.test(nEnd) ? (nHalfEdgeNorm === 'END_MORNING' ? nEnd : addCalendarDaysGs_(nEnd, 1)) : cLeave.returnToServiceDate));

    var nDays = (typeof body.workingDays === 'number' && !isNaN(body.workingDays) && body.workingDays >= 0) ? body.workingDays : cLeave.workingDays;
    var nImpact = (nType === 'FOREIGN' || nType === 'LOCAL') ? (String(body.balanceImpact || '').toUpperCase() === 'NO_PAY' ? 'NO_PAY' : 'VACATION') : undefined;
    var nLapsedYr = nType === 'LAPSED' ? (cleanStrGs_(body.lapsedSourceYear, 10) || cLeave.lapsedSourceYear || undefined) : undefined;
    var nDurM = (body.durationMonths !== undefined && !isNaN(Number(body.durationMonths))) ? Math.max(0, Math.floor(Number(body.durationMonths))) : undefined;
    var nDurD = (body.durationDays !== undefined && !isNaN(Number(body.durationDays))) ? Math.max(0, Number(Number(body.durationDays).toFixed(1))) : undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(nStart) || !/^\d{4}-\d{2}-\d{2}$/.test(nEnd) || nEnd < nStart) {
      return apiErr_(400, 'Valid YYYY-MM-DD start and return/end dates are required.');
    }

    var didPrevDeduct = !(cLeave.isManualEntry && (cLeave.reviewNote || '').indexOf('(balance unchanged)') >= 0);
    if (cLeave.status === 'APPROVED' && didPrevDeduct) {
      adjustBalanceForLeaveGs_(cApplicant, cLeave.leaveType, -cLeave.workingDays, cLeave.balanceImpact, cLeave.lapsedSourceYear, cRules);
      if (nType === 'LAPSED' && nLapsedYr && Number(nLapsedYr) < cApplicant.balance.year) {
        var cPb = ensurePastYearBalanceGs_(cApplicant, nLapsedYr, cRules);
        var cRem = Math.max(0, cPb.vacationAllocated - cPb.vacationUsed);
        if (nDays > cRem) {
          adjustBalanceForLeaveGs_(cApplicant, cLeave.leaveType, cLeave.workingDays, cLeave.balanceImpact, cLeave.lapsedSourceYear, cRules);
          return apiErr_(400, 'Insufficient ' + nLapsedYr + ' Vacation Leave balance (' + cRem + ' day(s) remaining).');
        }
      }
      adjustBalanceForLeaveGs_(cApplicant, nType, nDays, nImpact, nLapsedYr, cRules);
      saveUsersAndYearlyBalances_(ss, users);
    }

    cLeave.leaveType = nType;
    cLeave.startDate = nStart;
    cLeave.endDate = nEnd;
    cLeave.returnToServiceDate = nReturn;
    cLeave.workingDays = nDays;
    cLeave.balanceImpact = nImpact;
    cLeave.lapsedSourceYear = nLapsedYr;
    cLeave.durationMonths = nDurM;
    cLeave.durationDays = nDurD;
    cLeave.halfDayEdge = nHalfEdgeNorm !== 'NONE' ? nHalfEdgeNorm : undefined;
    if (typeof body.medicalCertRef === 'string') cLeave.medicalCertRef = cleanStrGs_(body.medicalCertRef, 80) || undefined;
    if (typeof body.reason === 'string' && body.reason.trim()) cLeave.reason = cleanStrGs_(body.reason, 400);
    cLeave.correctedAt = new Date().toISOString();
    cLeave.correctedBy = actor.fullName + ' (' + actor.designation + ')';
    cLeave.correctionNote = corrNote;
    cLeave.updatedAt = cLeave.correctedAt;

    var cYms = {};
    cYms[oldYr] = true;
    cYms[extractYear_(cLeave.startDate || cLeave.createdAt)] = true;
    saveRequestsForYears_(ss, allReqsC, cYms);
    var corrTrans = ensureTranslationsBatch_(ss, [cLeave.reason], { maxNew: 5, maxMs: 4000 });
    appendAuditGs_(ss, actor, cLeave.status === 'APPROVED' ? 'LEAVE_CORRECTED' : 'LEAVE_EDITED', (cLeave.status === 'APPROVED' ? 'Corrected ' : 'Edited ') + cLeave.refNumber + ': ' + corrNote, cLeave.id);
    return apiOk_({ request: cLeave, user: cApplicant, translations: corrTrans });
  }

  // PATCH /api/leaves/:id/officers or PATCH /api/leaves/:id (Applicant edits Leave Type, Dates, Reason, and Officers before officers tick)
  if (method === 'PATCH' && (/^\/api\/leaves\/[^/]+\/officers$/.test(route) || /^\/api\/leaves\/[^/]+$/.test(route))) {
    var offLeaveId = route.split('/')[3];
    var allReqsO = loadRequestsFromSheets_(ss);
    var oLeave = allReqsO.filter(function (r) { return r.id === offLeaveId; })[0];
    if (!oLeave) return apiErr_(404, 'Leave request not found.');
    if (oLeave.userId !== actor.id && actor.role !== 'SUPER_ADMIN') {
      return apiErr_(403, 'Only the applicant can edit this pending leave request.');
    }
    if (oLeave.status !== 'PENDING') {
      return apiErr_(400, 'Leave details and officers can only be edited while the request is Pending.');
    }
    if (
      oLeave.coveringStatus === 'ACCEPTED' ||
      Boolean(oLeave.coveringAcceptedAt) ||
      Boolean(oLeave.recommendedAt) ||
      Boolean(oLeave.reviewedAt)
    ) {
      return apiErr_(400, 'Locked: A nominated officer has already ticked/acted on this request. Changes are no longer allowed.');
    }

    var oApplicant = users.filter(function (u) { return u.id === oLeave.userId; })[0] || actor;
    var oldLeaveYr = extractYear_(oLeave.startDate || oLeave.createdAt);

    var oNextType = body.leaveType !== undefined ? String(body.leaveType || '').trim().toUpperCase() : oLeave.leaveType;
    if (VALID_LEAVE_TYPES.indexOf(oNextType) < 0) return apiErr_(400, 'Invalid leave type.');

    var oNextHalfEdgeNorm = body.halfDayEdge !== undefined
      ? normalizeHalfDayEdgeGs_(oNextType, body.halfDayEdge)
      : normalizeHalfDayEdgeGs_(oNextType, oLeave.halfDayEdge);
    var oNextHalfEdge = oNextHalfEdgeNorm !== 'NONE' ? oNextHalfEdgeNorm : undefined;

    var oIsSingleDay = (oNextType === 'HALF_DAY' || oNextType === 'SHORT_LEAVE');
    var oNextStart = body.startDate !== undefined ? cleanStrGs_(body.startDate, 20) : oLeave.startDate;
    var oRawRet = body.returnToServiceDate !== undefined ? (cleanStrGs_(body.returnToServiceDate, 20) || '') : '';
    var oNextEnd = body.endDate !== undefined ? cleanStrGs_(body.endDate, 20) : '';
    if (oIsSingleDay) {
      oNextEnd = oNextStart;
    } else if (!oNextEnd) {
      if (oRawRet && /^\d{4}-\d{2}-\d{2}$/.test(oRawRet)) {
        oNextEnd = oNextHalfEdge === 'END_MORNING' ? oRawRet : addCalendarDaysGs_(oRawRet, -1);
      } else {
        oNextEnd = oLeave.endDate;
      }
    }
    var oNextReturn = oIsSingleDay
      ? oNextStart
      : (oRawRet || (body.endDate === undefined && body.startDate === undefined && oLeave.returnToServiceDate
          ? oLeave.returnToServiceDate
          : (/^\d{4}-\d{2}-\d{2}$/.test(oNextEnd) ? (oNextHalfEdge === 'END_MORNING' ? oNextEnd : addCalendarDaysGs_(oNextEnd, 1)) : oLeave.returnToServiceDate)));

    var oNextImpact = (oNextType === 'FOREIGN' || oNextType === 'LOCAL')
      ? (body.balanceImpact !== undefined
          ? (String(body.balanceImpact || '').toUpperCase() === 'NO_PAY' ? 'NO_PAY' : 'VACATION')
          : (oLeave.balanceImpact || 'VACATION'))
      : undefined;

    var oNextHalfSession = oNextType === 'HALF_DAY'
      ? (body.halfDaySession === 'AFTERNOON' ? 'AFTERNOON' : (body.halfDaySession === 'MORNING' ? 'MORNING' : (oLeave.halfDaySession || 'MORNING')))
      : undefined;

    var oNextShortSlot = oNextType === 'SHORT_LEAVE'
      ? (body.shortLeaveSlot === 'AFTERNOON' ? 'AFTERNOON' : (body.shortLeaveSlot === 'MORNING' ? 'MORNING' : (oLeave.shortLeaveSlot || 'MORNING')))
      : undefined;

    var oNextMc = oNextType === 'MEDICAL'
      ? (body.medicalCertRef !== undefined ? (cleanStrGs_(body.medicalCertRef, 80) || undefined) : oLeave.medicalCertRef)
      : undefined;

    var oNextReason = body.reason !== undefined ? cleanStrGs_(body.reason, 400) : oLeave.reason;
    if (oNextReason.length < 3) return apiErr_(400, 'Please specify a valid reason for leave.');

    var oDutyCheck = validateDutyLetterGs_(body.dutyLetterDataUrl, body.dutyLetterName, body.dutyLetterSize);
    if (!oDutyCheck.valid) {
      return apiErr_(400, 'Invalid Duty Leave letter attachment. Upload a PDF, JPG, PNG, or WebP up to 1.5 MB.');
    }
    var oMedCheck = validateDutyLetterGs_(body.medicalLetterDataUrl, body.medicalLetterName, body.medicalLetterSize);
    if (!oMedCheck.valid) {
      return apiErr_(400, 'Invalid Doctor Letter attachment. Upload a PDF, JPG, PNG, or WebP up to 1.5 MB.');
    }

    var nextCovId = body.coveringOfficerId !== undefined ? cleanStrGs_(body.coveringOfficerId, 60) : (oLeave.coveringOfficerId || '');
    var nextRecId = body.recommendOfficerId !== undefined ? cleanStrGs_(body.recommendOfficerId, 60) : (oLeave.recommendOfficerId || '');
    var nextAppId = body.approveOfficerId !== undefined ? cleanStrGs_(body.approveOfficerId, 60) : (oLeave.approveOfficerId || '');

    var oHols = loadHolidaysFromSheets_(ss);
    var oRules = loadRulesFromSheets_(ss);
    var oValRes = validateLeaveAgainstCodeGs_({
      user: oApplicant,
      leaveType: oNextType,
      startDate: oNextStart,
      endDate: oNextEnd,
      halfDayEdge: oNextHalfEdge,
      medicalCertRef: oNextMc,
      coveringOfficerId: nextCovId,
      existingRequests: allReqsO.filter(function (r) { return r.id !== oLeave.id; }),
      holidays: oHols,
      rules: oRules
    });
    if (!oValRes.valid) return apiErr_(400, oValRes.errors.join(' '));

    var oCov = null;
    if (nextCovId) {
      oCov = users.filter(function (u) { return u.id === nextCovId && u.active && u.role !== 'SUPER_ADMIN'; })[0];
      if (!oCov) return apiErr_(400, 'Selected Covering Officer is invalid or inactive.');
      if (oCov.id === oLeave.userId) return apiErr_(400, 'You cannot nominate yourself as Covering Officer.');
      var covOverlap = allReqsO.filter(function (r) {
        return r.id !== oLeave.id &&
          r.userId === oCov.id &&
          (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED') &&
          r.startDate <= oNextEnd && oNextStart <= r.endDate;
      })[0];
      if (covOverlap) {
        return apiErr_(400, 'Covering Officer ' + oCov.fullName + ' has an overlapping leave request (' + covOverlap.refNumber + ').');
      }
    }

    var oRec = null;
    if (nextRecId) {
      oRec = users.filter(function (u) { return u.id === nextRecId && u.active && u.role !== 'SUPER_ADMIN' && u.id !== oLeave.userId; })[0];
      if (!oRec) return apiErr_(400, 'Selected Recommending Officer is invalid or inactive.');
    }

    if (!nextAppId || nextAppId === 'DS_SANCTION') return apiErr_(400, 'Please select a specific Approving Officer account.');
    var oApp = users.filter(function (u) { return u.id === nextAppId && u.active && u.role !== 'SUPER_ADMIN' && u.id !== oLeave.userId; })[0];
    if (!oApp) return apiErr_(400, 'Selected Approving Officer is invalid or inactive.');
    var oAppId = oApp.id;
    var oAppName = oApp.fullName + ' (' + oApp.designation + ')';

    var oPrevSum = oLeave.leaveType + ' (' + oLeave.startDate + ' to ' + oLeave.endDate + ', ' + oLeave.workingDays + 'd)';
    oLeave.leaveType = oNextType;
    oLeave.startDate = oNextStart;
    oLeave.endDate = oNextEnd;
    oLeave.returnToServiceDate = oNextReturn;
    oLeave.workingDays = oValRes.workingDays;
    oLeave.balanceImpact = oNextImpact;
    oLeave.halfDaySession = oNextHalfSession;
    oLeave.halfDayEdge = oNextHalfEdge;
    oLeave.shortLeaveSlot = oNextShortSlot;
    oLeave.medicalCertRef = oNextMc;
    oLeave.requiresMc = oValRes.requiresMc;
    oLeave.requiresSuperAdmin = oValRes.requiresSuperAdmin;
    oLeave.reason = oNextReason;
    oLeave.coveringOfficerId = oCov ? oCov.id : undefined;
    oLeave.coveringOfficerName = oCov ? (oCov.fullName + (oCov.employeeCode ? ' (' + oCov.employeeCode + ')' : '')) : undefined;
    oLeave.coveringStatus = oCov ? 'PENDING' : undefined;
    oLeave.coveringAcceptedAt = undefined;
    oLeave.coveringAcceptedBy = undefined;
    oLeave.recommendOfficerId = oRec ? oRec.id : undefined;
    oLeave.recommendOfficerName = oRec ? (oRec.fullName + ' (' + oRec.designation + ')') : undefined;
    oLeave.approveOfficerId = oAppId;
    oLeave.approveOfficerName = oAppName;
    var newLeaveYr = extractYear_(oLeave.startDate || oLeave.createdAt);
    if (oNextType !== 'DUTY' || oDutyCheck.cleared) {
      oLeave.dutyLetterName = undefined;
      oLeave.dutyLetterMime = undefined;
      oLeave.dutyLetterSize = undefined;
      oLeave.hasDutyLetter = false;
      deleteAttachmentFromSheet_(ss, oLeave.id);
    } else if (oDutyCheck.value) {
      oLeave.dutyLetterName = oDutyCheck.fileName;
      oLeave.dutyLetterMime = oDutyCheck.mime;
      oLeave.dutyLetterSize = oDutyCheck.size;
      oLeave.hasDutyLetter = true;
      saveAttachmentToSheet_(ss, oLeave.id, oDutyCheck.fileName, oDutyCheck.mime, oDutyCheck.size, oDutyCheck.value, newLeaveYr);
    }
    if (oNextType !== 'MEDICAL' || oMedCheck.cleared) {
      oLeave.medicalLetterName = undefined;
      oLeave.medicalLetterMime = undefined;
      oLeave.medicalLetterSize = undefined;
      oLeave.hasMedicalLetter = false;
      deleteAttachmentFromSheet_(ss, 'med:' + oLeave.id);
    } else if (oMedCheck.value) {
      oLeave.medicalLetterName = oMedCheck.fileName;
      oLeave.medicalLetterMime = oMedCheck.mime;
      oLeave.medicalLetterSize = oMedCheck.size;
      oLeave.hasMedicalLetter = true;
      saveAttachmentToSheet_(ss, 'med:' + oLeave.id, oMedCheck.fileName, oMedCheck.mime, oMedCheck.size, oMedCheck.value, newLeaveYr);
    }
    oLeave.updatedAt = new Date().toISOString();

    var oYm = {};
    oYm[oldLeaveYr] = true;
    oYm[newLeaveYr] = true;
    saveRequestsForYears_(ss, allReqsO, oYm);
    var oEditTrans = ensureTranslationsBatch_(ss, [oLeave.reason], { maxNew: 5, maxMs: 4000 });
    appendAuditGs_(ss, actor, 'LEAVE_EDITED_BY_APPLICANT', 'Applicant edited pending ' + oLeave.refNumber + ': ' + oPrevSum + ' -> ' + oNextType + ' (' + oNextStart + ' to ' + oNextEnd + ', ' + oValRes.workingDays + 'd)', oLeave.id);
    return apiOk_({ request: oLeave, translations: oEditTrans });
  }

  // POST /api/leaves/:id/action
  if (method === 'POST' && /^\/api\/leaves\/[^/]+\/action$/.test(route)) {
    var actId = route.split('/')[3];
    var allReqsA = loadRequestsFromSheets_(ss);
    var aLeave = allReqsA.filter(function (r) { return r.id === actId; })[0];
    if (!aLeave) return apiErr_(404, 'Leave request not found.');

    var actionType = cleanStrGs_(body.action, 30).toUpperCase();
    var actNote = cleanStrGs_(body.note, 400);
    var nowA = new Date().toISOString();
    var aYr = extractYear_(aLeave.startDate || aLeave.createdAt);
    var aYm = {};
    aYm[aYr] = true;

    if (actionType === 'REVERSE') {
      if (aLeave.userId !== actor.id && actor.role !== 'SUPER_ADMIN') return apiErr_(403, 'Only the applicant can reverse this request prior to approval.');
      if (aLeave.status !== 'PENDING' && aLeave.status !== 'RECOMMENDED') return apiErr_(400, 'Only pending or recommended requests can be reversed.');
      aLeave.status = 'REVERSED';
      aLeave.reversedAt = nowA;
      aLeave.reverseReason = actNote || 'Reversed by officer prior to approval';
      aLeave.reviewNote = aLeave.reverseReason;
      aLeave.updatedAt = nowA;
      saveRequestsForYears_(ss, allReqsA, aYm);
      appendAuditGs_(ss, actor, 'LEAVE_REVERSED', 'Reversed ' + aLeave.refNumber + ': ' + aLeave.reverseReason, aLeave.id);
      return apiOk_({ request: aLeave });
    }

    if (actionType === 'CANCEL') {
      if (aLeave.userId !== actor.id && actor.role !== 'SUPER_ADMIN') return apiErr_(403, 'Only the applicant can cancel this request.');
      if (aLeave.status !== 'PENDING' && aLeave.status !== 'RECOMMENDED') return apiErr_(400, 'Only pending or recommended requests can be cancelled.');
      aLeave.status = 'CANCELLED';
      aLeave.reviewNote = actNote || 'Cancelled by applicant';
      aLeave.updatedAt = nowA;
      saveRequestsForYears_(ss, allReqsA, aYm);
      appendAuditGs_(ss, actor, 'LEAVE_CANCELLED', 'Cancelled ' + aLeave.refNumber, aLeave.id);
      return apiOk_({ request: aLeave });
    }

    if (actionType === 'ACCEPT_COVER') {
      if (!aLeave.coveringOfficerId) return apiErr_(400, 'No Covering Officer assigned to this request.');
      if (aLeave.coveringOfficerId !== actor.id && actor.role !== 'SUPER_ADMIN') {
        return apiErr_(403, 'Only the nominated Covering Officer can accept covering duties.');
      }
      if (aLeave.status !== 'PENDING' && aLeave.status !== 'RECOMMENDED') {
        return apiErr_(400, 'Only pending leave requests can receive covering acceptance.');
      }
      aLeave.coveringStatus = 'ACCEPTED';
      aLeave.coveringAcceptedAt = nowA;
      aLeave.coveringAcceptedBy = actor.fullName + ' (' + actor.designation + ')';
      aLeave.updatedAt = nowA;
      saveRequestsForYears_(ss, allReqsA, aYm);
      appendAuditGs_(ss, actor, 'LEAVE_COVER_ACCEPTED', 'Covering Officer accepted ' + aLeave.refNumber, aLeave.id);
      return apiOk_({ request: aLeave });
    }

    var isDesigRec = aLeave.recommendOfficerId === actor.id;
    var isDesigApp = aLeave.approveOfficerId === actor.id;
    var isDsActorGs = isDivisionalSecretaryActorGs_(actor);
    var hasRevRole = actor.role === 'LEAVE_OFFICER' || actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN' || isDsActorGs;
    if (!hasRevRole && !isDesigRec && !isDesigApp) return apiErr_(403, 'Insufficient permissions to review leave.');
    if (aLeave.userId === actor.id && actor.role !== 'SUPER_ADMIN') return apiErr_(403, 'Self-approval is prohibited.');
    if (actor.role === 'LEAVE_OFFICER' && !isDesigRec && !isDesigApp && !matchesAssignedDesignationGs_(actor, aLeave.designation)) {
      return apiErr_(403, 'Applicant designation is outside your Leave Officer assignment.');
    }

    if (actionType === 'RECOMMEND') {
      if (!hasRevRole && !isDesigRec) return apiErr_(403, 'Only Leave Officers or designated Recommending Officer can recommend.');
      if (aLeave.status !== 'PENDING') return apiErr_(400, 'Only pending requests can be recommended.');
      if (aLeave.coveringOfficerId && aLeave.coveringStatus !== 'ACCEPTED' && !aLeave.coveringAcceptedAt) {
        return apiErr_(400, 'Sequential Lock (Step 1): Covering Officer must tick/accept covering duty before Recommendation.');
      }
      aLeave.status = 'RECOMMENDED';
      aLeave.recommendedBy = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : actor.fullName + ' (' + actor.designation + ')';
      aLeave.recommendedAt = nowA;
      aLeave.recommendationNote = actNote || 'Verified against Establishments Code & division coverage.';
      aLeave.updatedAt = nowA;
      saveRequestsForYears_(ss, allReqsA, aYm);
      appendAuditGs_(ss, actor, 'LEAVE_RECOMMENDED', 'Recommended ' + aLeave.refNumber, aLeave.id);
      return apiOk_({ request: aLeave });
    }

    if (actionType === 'REJECT') {
      if (aLeave.status !== 'PENDING' && aLeave.status !== 'RECOMMENDED') return apiErr_(400, 'Only pending or recommended requests can be rejected.');
      if (actNote.length < 3) return apiErr_(400, 'Rejection requires an explicit administrative reason.');
      aLeave.status = 'REJECTED';
      aLeave.reviewedBy = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : actor.fullName + ' (' + actor.designation + ')';
      aLeave.reviewedAt = nowA;
      aLeave.reviewNote = actNote;
      aLeave.updatedAt = nowA;
      saveRequestsForYears_(ss, allReqsA, aYm);
      appendAuditGs_(ss, actor, 'LEAVE_REJECTED', 'Rejected ' + aLeave.refNumber + ': ' + actNote, aLeave.id);
      return apiOk_({ request: aLeave });
    }

    if (actionType === 'APPROVE') {
      if (aLeave.status !== 'PENDING' && aLeave.status !== 'RECOMMENDED') return apiErr_(400, 'Request is already finalized.');
      if (aLeave.coveringOfficerId && aLeave.coveringStatus !== 'ACCEPTED' && !aLeave.coveringAcceptedAt) {
        return apiErr_(400, 'Sequential Lock (Step 1): Covering Officer must tick/accept covering duty first.');
      }
      if (aLeave.recommendOfficerId && aLeave.status !== 'RECOMMENDED' && !aLeave.recommendedAt) {
        return apiErr_(400, 'Sequential Lock (Step 2): Recommending Officer must recommend this request before final approval.');
      }
      if (aLeave.requiresSuperAdmin && aLeave.leaveType !== 'LIEU' && !isDsActorGs) {
        return apiErr_(403, 'This leave requires Divisional Secretary final approval. Use Recommend instead.');
      }
      if (!isDsActorGs && actor.role !== 'LEAVE_OFFICER' && !isDesigApp) {
        return apiErr_(403, 'Insufficient permissions to approve leave.');
      }
      var appUser = users.filter(function (u) { return u.id === aLeave.userId; })[0];
      if (!appUser) return apiErr_(404, 'Applicant record not found.');

      var aRules = loadRulesFromSheets_(ss);
      var reqLapsedYr = cleanStrGs_(body.lapsedSourceYear, 10) || aLeave.lapsedSourceYear;

      if (aLeave.leaveType === 'CASUAL' || aLeave.leaveType === 'HALF_DAY') {
        if (aLeave.workingDays > (appUser.balance.casualAllocated - appUser.balance.casualUsed)) {
          return apiErr_(400, 'Insufficient Casual Leave balance.');
        }
      } else if (aLeave.leaveType === 'VACATION') {
        if (aLeave.workingDays > (appUser.balance.vacationAllocated + appUser.balance.vacationCarriedForward - appUser.balance.vacationUsed)) {
          return apiErr_(400, 'Insufficient Vacation Leave balance.');
        }
      } else if (aLeave.leaveType === 'LAPSED' && reqLapsedYr && /^\d{4}$/.test(reqLapsedYr) && Number(reqLapsedYr) < appUser.balance.year) {
        var aPb = ensurePastYearBalanceGs_(appUser, reqLapsedYr, aRules);
        var aRem = Math.max(0, aPb.vacationAllocated - aPb.vacationUsed);
        if (aLeave.workingDays > aRem) {
          return apiErr_(400, 'Applicant only has ' + aRem + ' day(s) of ' + reqLapsedYr + ' Vacation Leave remaining.');
        }
        aLeave.lapsedSourceYear = reqLapsedYr;
      }

      adjustBalanceForLeaveGs_(appUser, aLeave.leaveType, aLeave.workingDays, aLeave.balanceImpact, aLeave.lapsedSourceYear, aRules);
      aLeave.status = 'APPROVED';
      aLeave.reviewedBy = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : actor.fullName + ' (' + actor.designation + ')';
      aLeave.reviewedAt = nowA;
      aLeave.reviewNote = actNote || 'Approved under Establishments Code Ch. XII';
      aLeave.updatedAt = nowA;

      saveUsersAndYearlyBalances_(ss, users);
      saveRequestsForYears_(ss, allReqsA, aYm);
      appendAuditGs_(ss, actor, 'LEAVE_APPROVED', 'Approved ' + aLeave.refNumber + ' (' + aLeave.workingDays + 'd ' + aLeave.leaveType + ')', aLeave.id);
      return apiOk_({ request: aLeave });
    }

    return apiErr_(400, 'Invalid leave action');
  }

  // GET /api/users
  if (method === 'GET' && route === '/api/users') {
    var canViewUsersGs = requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN', 'LEAVE_OFFICER']) ||
      Boolean(actor.isClaimOfficer) ||
      Boolean(actor.isAccountsBranchOfficer) ||
      Boolean(actor.isFinancialOfficer) ||
      Boolean(actor.isPayApproveOfficer) ||
      Boolean(actor.isAccountant);
    if (!canViewUsersGs) return apiErr_(403, 'Insufficient permissions.');
    var visUsers = actor.role === 'SUPER_ADMIN' ? users : users.filter(function (u) { return u.role !== 'SUPER_ADMIN'; });
    return apiOk_({ users: visUsers });
  }

  // POST /api/users
  if (method === 'POST' && route === '/api/users') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var uRole = VALID_USER_ROLES.indexOf(body.role) >= 0 ? body.role : 'USER';
    if (uRole === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') return apiErr_(403, 'Restricted role.');
    var uEmail = normalizeIdGs_(body.email, 120).toLowerCase();
    var uName = cleanStrGs_(body.fullName, 120);
    var uUsername = normalizeIdGs_(body.username, 60).toLowerCase();
    var uNic = normalizeIdGs_(body.nic, 20).toUpperCase();
    var uCode = normalizeIdGs_(body.employeeCode, 30).toUpperCase();
    var uDesig = cleanStrGs_(body.designation, 120);
    var uDiv = cleanStrGs_(body.division, 120) || 'Administration & Establishment';
    var uGnDiv = cleanStrGs_(body.gnDivision, 120) || undefined;
    var uAppt = VALID_APPOINTMENTS.indexOf(body.appointmentType) >= 0 ? body.appointmentType : 'PERMANENT';
    var uPw = typeof body.password === 'string' ? body.password : '';

    if (uEmail && uEmail.indexOf('@') < 0) {
      return apiErr_(400, 'Please provide a valid email address or leave email blank.');
    }
    if (uRole === 'SUPER_ADMIN') {
      if (!uUsername || uUsername.length < 3) return apiErr_(400, 'Super Admin requires a login username (min 3 chars).');
      if (!uName || !uDesig || uPw.length < 8) return apiErr_(400, 'Missing required Super Admin fields.');
    } else {
      if (!uName || !uNic || uNic.length < 5 || !uDesig || uPw.length < 8) {
        return apiErr_(400, 'Full name, NIC, designation, and password (min 8 chars) are required.');
      }
    }

    var dup = users.some(function (u) {
      return (uEmail && u.email && normalizeIdGs_(u.email).toLowerCase() === uEmail) ||
        (uRole !== 'SUPER_ADMIN' && (normalizeIdGs_(u.nic).toUpperCase() === uNic || (uCode && u.employeeCode && normalizeIdGs_(u.employeeCode).toUpperCase() === uCode))) ||
        (uUsername && u.username && normalizeIdGs_(u.username).toLowerCase() === uUsername);
    });
    if (dup) return apiErr_(409, 'Email, NIC, Username, or Employee Code already exists.');

    var uRules = loadRulesFromSheets_(ss);
    var uSalt = randomHex_(16);
    var uId = 'usr-' + randomHex_(4);
    var newOfficer = {
      id: uId,
      employeeCode: uRole === 'SUPER_ADMIN' ? '' : uCode,
      nic: uRole === 'SUPER_ADMIN' ? '' : uNic,
      username: uUsername || undefined,
      email: uEmail,
      fullName: uName,
      designation: uDesig,
      division: uDiv,
      gnDivision: uGnDiv,
      workStation: uRole === 'SUPER_ADMIN' ? undefined : normalizeWorkStationGs_(body.workStation),
      fingerprintPolicy: uRole === 'SUPER_ADMIN' ? 'EXEMPT' : normalizeFpPolicyGs_(body.fingerprintPolicy),
      fingerprintRequiredDay: uRole === 'SUPER_ADMIN' ? undefined : normalizeFpDayGs_(body.fingerprintRequiredDay),
      assignedDesignations: uRole === 'LEAVE_OFFICER' && Array.isArray(body.assignedDesignations) ? body.assignedDesignations : undefined,
      role: uRole,
      fingerprintId: typeof body.fingerprintId === 'string' && body.fingerprintId.trim() ? normalizeIdGs_(body.fingerprintId, 40).toUpperCase() : undefined,
      isClaimOfficer: uRole !== 'SUPER_ADMIN' && Boolean(body.isClaimOfficer),
      isAccountsBranchOfficer: uRole !== 'SUPER_ADMIN' && Boolean(body.isAccountsBranchOfficer),
      isFinancialOfficer: uRole !== 'SUPER_ADMIN' && Boolean(body.isFinancialOfficer),
      isPayApproveOfficer: uRole !== 'SUPER_ADMIN' && Boolean(body.isPayApproveOfficer),
      isAccountant: uRole !== 'SUPER_ADMIN' && Boolean(body.isAccountant),
      appointmentType: uAppt,
      appointmentDate: /^\d{4}-\d{2}-\d{2}$/.test(String(body.appointmentDate || '')) ? String(body.appointmentDate).trim() : new Date().toISOString().slice(0, 10),
      active: true,
      mustChangePassword: true,
      balance: createInitialBalanceGs_(uAppt, uRules, Number(body.carriedForward) || 0),
      createdAt: new Date().toISOString()
    };
    users.push(newOfficer);
    authMapAll[uId] = { userId: uId, passwordHash: hashPasswordGs_(uPw, uSalt, 2000), passwordSalt: uSalt, tokenVersion: 1 };

    var uCats = loadCatalogsFromSheets_(ss);
    var uCatDirty = false;
    if (uCats.divisions.indexOf(uDiv) < 0) { uCats.divisions.push(uDiv); uCatDirty = true; }
    if (uCats.designations.indexOf(uDesig) < 0) { uCats.designations.push(uDesig); uCatDirty = true; }
    if (uGnDiv && uCats.gnDivisions.indexOf(uGnDiv) < 0) { uCats.gnDivisions.push(uGnDiv); uCatDirty = true; }
    if (uCatDirty) saveCatalogsToSheets_(ss, uCats);

    saveUsersAndYearlyBalances_(ss, users);
    saveAuthMapToSheets_(ss, authMapAll);
    var newUsrTrans = ensureTranslationsBatch_(ss, [uDesig, uDiv], { maxNew: 10, maxMs: 5000 });
    appendAuditGs_(ss, actor, 'USER_CREATED', 'Provisioned ' + uRole + ' account for ' + uName + ' (' + (newOfficer.employeeCode || newOfficer.username || newOfficer.nic) + ')', uId);
    return apiOk_({ user: newOfficer, catalogs: uCats, translations: newUsrTrans }, 201);
  }

  // POST /api/users/bulk-import
  if (method === 'POST' && route === '/api/users/bulk-import') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var bRows = Array.isArray(body.rows) ? body.rows : [];
    var batchPw = typeof body.temporaryPassword === 'string' ? body.temporaryPassword : '';
    var genRandom = Boolean(body.generateRandomPasswords);
    if (bRows.length === 0 || bRows.length > 5000) return apiErr_(400, 'Provide between 1 and 5,000 officer rows.');
    if (!genRandom && batchPw.length < 8) return apiErr_(400, 'Common temporary password must be at least 8 characters.');

    var bRules = loadRulesFromSheets_(ss);
    var bCats = loadCatalogsFromSheets_(ss);
    var bCatDirty = false;
    var createdCreds = [];
    var skippedRows = [];
    var existingCodes = {};
    var existingNics = {};
    var existingEmails = {};
    users.forEach(function (u) {
      if (u.employeeCode) existingCodes[normalizeIdGs_(u.employeeCode).toUpperCase()] = true;
      if (u.nic) existingNics[normalizeIdGs_(u.nic).toUpperCase()] = true;
      if (u.email) existingEmails[normalizeIdGs_(u.email).toLowerCase()] = true;
    });

    for (var bi = 0; bi < bRows.length; bi++) {
      var br = bRows[bi] || {};
      var bfName = cleanStrGs_(br.fullName, 120);
      var bNic = normalizeIdGs_(br.nic, 20).toUpperCase();
      var bDesig = cleanStrGs_(br.designation, 120) || 'Staff Officer';
      var bRawEmail = normalizeIdGs_(br.email, 120).toLowerCase();
      var bEmailAddr = (bRawEmail && bRawEmail.indexOf('@') > 0) ? bRawEmail : '';
      var bEmpCode = normalizeIdGs_(br.employeeCode, 30).toUpperCase();
      var bDiv = cleanStrGs_(br.division, 120) || 'Administration & Establishment';
      var bGn = cleanStrGs_(br.gnDivision, 120) || undefined;
      var brRole = VALID_USER_ROLES.indexOf(br.role) >= 0 ? br.role : 'USER';
      if (brRole === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') brRole = 'USER';
      var bApptType = VALID_APPOINTMENTS.indexOf(br.appointmentType) >= 0 ? br.appointmentType : 'PERMANENT';

      if (!bfName || !bNic || bNic.length < 5) {
        skippedRows.push({ row: bi + 1, name: bfName || '(blank)', nic: bNic || '(blank)', reason: 'Missing Name or valid NIC' });
        continue;
      }
      if (existingNics[bNic] || (bEmailAddr && existingEmails[bEmailAddr]) || (bEmpCode && existingCodes[bEmpCode])) {
        skippedRows.push({ row: bi + 1, name: bfName, nic: bNic, reason: 'Duplicate NIC, Email, or Employee Code' });
        continue;
      }

      if (!bCats.designations.some(function (d) { return d.toLowerCase() === bDesig.toLowerCase(); })) {
        bCats.designations.push(bDesig); bCatDirty = true;
      }
      if (bGn && !bCats.gnDivisions.some(function (g) { return g.toLowerCase() === bGn.toLowerCase(); })) {
        bCats.gnDivisions.push(bGn); bCatDirty = true;
      }

      var tmpPw = genRandom ? ('Mds' + randomHex_(4) + '!') : batchPw;
      var tmpSalt = randomHex_(16);
      var newUid = 'usr-' + randomHex_(4);
      var bUser = {
        id: newUid,
        employeeCode: bEmpCode,
        nic: bNic,
        email: bEmailAddr,
        fullName: bfName,
        designation: bDesig,
        division: bDiv,
        gnDivision: bGn,
        workStation: normalizeWorkStationGs_(br.workStation),
        fingerprintPolicy: normalizeFpPolicyGs_(br.fingerprintPolicy),
        fingerprintRequiredDay: normalizeFpDayGs_(br.fingerprintRequiredDay),
        role: brRole,
        fingerprintId: typeof br.fingerprintId === 'string' && br.fingerprintId.trim() ? normalizeIdGs_(br.fingerprintId, 40).toUpperCase() : undefined,
        appointmentType: bApptType,
        appointmentDate: /^\d{4}-\d{2}-\d{2}$/.test(String(br.appointmentDate || '')) ? String(br.appointmentDate).trim() : new Date().toISOString().slice(0, 10),
        active: true,
        mustChangePassword: true,
        balance: createInitialBalanceGs_(bApptType, bRules, 0),
        createdAt: new Date().toISOString()
      };
      users.push(bUser);
      authMapAll[newUid] = { userId: newUid, passwordHash: hashPasswordGs_(tmpPw, tmpSalt, 150), passwordSalt: tmpSalt, tokenVersion: 1 };
      if (bEmpCode) existingCodes[bEmpCode] = true;
      existingNics[bNic] = true;
      if (bEmailAddr) existingEmails[bEmailAddr] = true;
      createdCreds.push({ employeeCode: bEmpCode, fullName: bfName, nic: bNic, role: brRole, tempPassword: tmpPw });
    }

    var bulkTrans = loadTranslationCache_(ss);
    if (createdCreds.length > 0) {
      if (bCatDirty) saveCatalogsToSheets_(ss, bCats);
      saveUsersAndYearlyBalances_(ss, users);
      saveAuthMapToSheets_(ss, authMapAll);
      var bulkTerms = [];
      users.slice(-createdCreds.length).forEach(function (bu) {
        if (bu.designation) bulkTerms.push(bu.designation);
        if (bu.division) bulkTerms.push(bu.division);
      });
      bulkTrans = ensureTranslationsBatch_(ss, bulkTerms, { maxNew: 25, maxMs: 4000 });
      appendAuditGs_(ss, actor, 'USERS_BULK_IMPORTED', 'Bulk imported ' + createdCreds.length + ' officer accounts (' + skippedRows.length + ' skipped)');
    }
    return apiOk_({ createdCount: createdCreds.length, skipped: skippedRows, credentials: createdCreds, catalogs: bCats, translations: bulkTrans }, 201);
  }

  // PATCH /api/users/:id
  if (method === 'PATCH' && /^\/api\/users\/[^/]+$/.test(route)) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN', 'LEAVE_OFFICER'])) return apiErr_(403, 'Insufficient permissions.');
    var patchUid = route.split('/')[3];
    var pTarget = users.filter(function (u) { return u.id === patchUid; })[0];
    if (!pTarget) return apiErr_(404, 'Officer not found');
    if (pTarget.role === 'SUPER_ADMIN') {
      return apiErr_(actor.role === 'SUPER_ADMIN' ? 403 : 404, actor.role === 'SUPER_ADMIN' ? 'Super Admin account cannot be modified here.' : 'Officer not found');
    }

    if (actor.role === 'LEAVE_OFFICER') {
      var disKeys = ['active', 'role', 'designation', 'resetPassword', 'nic', 'fullName', 'email', 'username', 'assignedDesignations'];
      for (var dki = 0; dki < disKeys.length; dki++) {
        if (body[disKeys[dki]] !== undefined) {
          return apiErr_(403, 'Leave Officer can only update Staff ID, Division, GN Division, and Appointment Date on officer records.');
        }
      }
    }

    if (typeof body.active === 'boolean') {
      if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Only System Admin can change account status.');
      if (pTarget.id === actor.id && !body.active) return apiErr_(400, 'You cannot deactivate your own account.');
      pTarget.active = body.active;
      if (!body.active && authMapAll[pTarget.id]) authMapAll[pTarget.id].tokenVersion = (authMapAll[pTarget.id].tokenVersion || 1) + 1;
    }
    if (body.role && VALID_USER_ROLES.indexOf(body.role) >= 0) {
      if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Only System Admin can change roles.');
      if (body.role === 'SUPER_ADMIN') return apiErr_(403, 'Restricted role cannot be assigned.');
      pTarget.role = body.role;
      if (pTarget.role !== 'LEAVE_OFFICER') pTarget.assignedDesignations = undefined;
      if (authMapAll[pTarget.id]) authMapAll[pTarget.id].tokenVersion = (authMapAll[pTarget.id].tokenVersion || 1) + 1;
    }
    if (body.assignedDesignations !== undefined && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      pTarget.assignedDesignations = pTarget.role === 'LEAVE_OFFICER' && Array.isArray(body.assignedDesignations) ? body.assignedDesignations : undefined;
    }
    if (typeof body.fingerprintId === 'string') {
      pTarget.fingerprintId = normalizeIdGs_(body.fingerprintId, 40).toUpperCase() || undefined;
    }
    if (typeof body.isClaimOfficer === 'boolean' && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) pTarget.isClaimOfficer = body.isClaimOfficer;
    if (typeof body.isAccountsBranchOfficer === 'boolean' && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) pTarget.isAccountsBranchOfficer = body.isAccountsBranchOfficer;
    if (typeof body.isFinancialOfficer === 'boolean' && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) pTarget.isFinancialOfficer = body.isFinancialOfficer;
    if (typeof body.isPayApproveOfficer === 'boolean' && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) pTarget.isPayApproveOfficer = body.isPayApproveOfficer;
    if (typeof body.isAccountant === 'boolean' && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) pTarget.isAccountant = body.isAccountant;

    if (typeof body.fullName === 'string' && body.fullName.trim() && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      pTarget.fullName = cleanStrGs_(body.fullName, 120);
    }
    if (typeof body.nic === 'string' && body.nic.trim() && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      var nextNicP = normalizeIdGs_(body.nic, 20).toUpperCase();
      if (users.some(function (u) { return u.id !== pTarget.id && normalizeIdGs_(u.nic).toUpperCase() === nextNicP; })) {
        return apiErr_(409, 'NIC "' + nextNicP + '" is already assigned to another officer.');
      }
      pTarget.nic = nextNicP;
    }
    if (typeof body.username === 'string' && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      var nextUsrP = normalizeIdGs_(body.username, 60).toLowerCase();
      if (nextUsrP && users.some(function (u) { return u.id !== pTarget.id && u.username && normalizeIdGs_(u.username).toLowerCase() === nextUsrP; })) {
        return apiErr_(409, 'Username "' + nextUsrP + '" is already taken.');
      }
      pTarget.username = nextUsrP || undefined;
    }
    if (typeof body.employeeCode === 'string') {
      var nextCode = normalizeIdGs_(body.employeeCode, 30).toUpperCase();
      if (nextCode && users.some(function (u) { return u.id !== pTarget.id && normalizeIdGs_(u.employeeCode).toUpperCase() === nextCode; })) {
        return apiErr_(409, 'Staff ID "' + nextCode + '" is already assigned.');
      }
      pTarget.employeeCode = nextCode;
    }
    if (typeof body.division === 'string' && body.division.trim()) pTarget.division = cleanStrGs_(body.division, 120);
    if (typeof body.gnDivision === 'string') pTarget.gnDivision = cleanStrGs_(body.gnDivision, 120) || undefined;
    if (body.workStation !== undefined) pTarget.workStation = normalizeWorkStationGs_(body.workStation);
    if (body.fingerprintPolicy !== undefined && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      pTarget.fingerprintPolicy = normalizeFpPolicyGs_(body.fingerprintPolicy);
    }
    if (body.fingerprintRequiredDay !== undefined && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      pTarget.fingerprintRequiredDay = normalizeFpDayGs_(body.fingerprintRequiredDay);
    }
    if (typeof body.designation === 'string' && body.designation.trim() && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      pTarget.designation = cleanStrGs_(body.designation, 120);
    }
    if (typeof body.appointmentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.appointmentDate.trim())) {
      pTarget.appointmentDate = body.appointmentDate.trim();
    }
    if (typeof body.resetPassword === 'string' && body.resetPassword.length >= 8 && requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) {
      var rpSaltInline = randomHex_(16);
      var rpVerInline = (authMapAll[pTarget.id] && authMapAll[pTarget.id].tokenVersion) ? authMapAll[pTarget.id].tokenVersion : 1;
      authMapAll[pTarget.id] = {
        userId: pTarget.id,
        passwordHash: hashPasswordGs_(body.resetPassword, rpSaltInline, 2000),
        passwordSalt: rpSaltInline,
        tokenVersion: rpVerInline + 1
      };
      pTarget.mustChangePassword = true;
    }

    var pUpdCats = loadCatalogsFromSheets_(ss);
    var pUpdCatDirty = false;
    if (pTarget.designation && !pUpdCats.designations.some(function (d) { return d.toLowerCase() === pTarget.designation.toLowerCase(); })) {
      pUpdCats.designations.push(pTarget.designation); pUpdCatDirty = true;
    }
    if (pTarget.gnDivision && !pUpdCats.gnDivisions.some(function (g) { return g.toLowerCase() === pTarget.gnDivision.toLowerCase(); })) {
      pUpdCats.gnDivisions.push(pTarget.gnDivision); pUpdCatDirty = true;
    }
    if (pUpdCatDirty) saveCatalogsToSheets_(ss, pUpdCats);

    var pReqsSync = loadRequestsFromSheets_(ss);
    var pSyncYears = {};
    var pReqsTouched = false;
    pReqsSync.forEach(function (r) {
      if (r.userId === pTarget.id && (r.status === 'PENDING' || r.status === 'RECOMMENDED')) {
        r.employeeCode = pTarget.employeeCode;
        r.division = pTarget.division;
        r.designation = pTarget.designation;
        pSyncYears[extractYear_(r.startDate || r.createdAt)] = true;
        pReqsTouched = true;
      }
    });
    if (pReqsTouched) saveRequestsForYears_(ss, pReqsSync, pSyncYears);

    saveUsersAndYearlyBalances_(ss, users);
    saveAuthMapToSheets_(ss, authMapAll);
    var patchTrans = ensureTranslationsBatch_(ss, [pTarget.designation, pTarget.division], { maxNew: 10, maxMs: 5000 });
    appendAuditGs_(ss, actor, 'USER_UPDATED', 'Updated officer record for ' + pTarget.fullName + ' (' + (pTarget.employeeCode || pTarget.nic) + ')', pTarget.id);
    return apiOk_({ user: pTarget, catalogs: pUpdCats, translations: patchTrans });
  }

  // POST /api/users/:id/reset-password
  if (method === 'POST' && /^\/api\/users\/[^/]+\/reset-password$/.test(route)) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var rpId = route.split('/')[3];
    var rpTarget = users.filter(function (u) { return u.id === rpId; })[0];
    if (!rpTarget) return apiErr_(404, 'Officer not found.');
    if (rpTarget.role === 'SUPER_ADMIN') {
      return apiErr_(actor.role === 'SUPER_ADMIN' ? 403 : 404, 'Super Admin password cannot be reset via staff management.');
    }
    var rpPw = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (rpPw.length < 8) return apiErr_(400, 'New password must be at least 8 characters.');

    var rpSalt = randomHex_(16);
    var rpPrevVer = (authMapAll[rpTarget.id] && authMapAll[rpTarget.id].tokenVersion) ? authMapAll[rpTarget.id].tokenVersion : 1;
    authMapAll[rpTarget.id] = {
      userId: rpTarget.id,
      passwordHash: hashPasswordGs_(rpPw, rpSalt, 2000),
      passwordSalt: rpSalt,
      tokenVersion: rpPrevVer + 1
    };
    rpTarget.mustChangePassword = body.mustChangePassword !== false;

    saveUsersAndYearlyBalances_(ss, users);
    saveAuthMapToSheets_(ss, authMapAll);
    appendAuditGs_(ss, actor, 'PASSWORD_RESET_BY_ADMIN', 'Admin reset password for ' + rpTarget.fullName + ' (' + (rpTarget.employeeCode || rpTarget.nic) + ')', rpTarget.id);
    return apiOk_({ user: rpTarget });
  }

  // POST /api/users/reset-unchanged-passwords
  if (method === 'POST' && route === '/api/users/reset-unchanged-passwords') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var unchCount = 0;
    for (var ui2 = 0; ui2 < users.length; ui2++) {
      var uu = users[ui2];
      if (uu.role !== 'SUPER_ADMIN' && uu.mustChangePassword) {
        var uSalt = randomHex_(16);
        var uPrevVer = (authMapAll[uu.id] && authMapAll[uu.id].tokenVersion) ? authMapAll[uu.id].tokenVersion : 1;
        authMapAll[uu.id] = {
          userId: uu.id,
          passwordHash: hashPasswordGs_('Leave@2026', uSalt, 2000, true),
          passwordSalt: uSalt,
          tokenVersion: uPrevVer + 1
        };
        uu.mustChangePassword = true;
        unchCount += 1;
      }
    }
    if (unchCount > 0) {
      saveAuthMapToSheets_(ss, authMapAll);
    }
    try {
      PropertiesService.getScriptProperties().setProperty('COMMON_PW_LEAVE2026_DONE', '1');
    } catch (ignore) {}
    appendAuditGs_(ss, actor, 'BULK_COMMON_PASSWORD_UPDATED', 'Updated common temporary password to Leave@2026 for ' + unchCount + ' unchanged officer account(s)');
    return apiOk_({ updatedCount: unchCount });
  }

  // PATCH /api/users/:id/leave-officer-scope
  if (method === 'PATCH' && /^\/api\/users\/[^/]+\/leave-officer-scope$/.test(route)) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var loId = route.split('/')[3];
    var loTarget = users.filter(function (u) { return u.id === loId; })[0];
    if (!loTarget) return apiErr_(404, 'Officer not found');
    if (loTarget.role === 'SUPER_ADMIN') return apiErr_(actor.role === 'SUPER_ADMIN' ? 403 : 404, 'Officer not found');
    loTarget.role = 'LEAVE_OFFICER';
    loTarget.assignedDesignations = Array.isArray(body.assignedDesignations) ? body.assignedDesignations : [];
    saveUsersAndYearlyBalances_(ss, users);
    appendAuditGs_(ss, actor, 'LEAVE_OFFICER_SCOPED', 'Configured Leave Officer scope for ' + loTarget.fullName, loTarget.id);
    return apiOk_({ user: loTarget });
  }

  // POST /api/users/:id/appoint-system-admin
  if (method === 'POST' && /^\/api\/users\/[^/]+\/appoint-system-admin$/.test(route)) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var saId = route.split('/')[3];
    var saTarget = users.filter(function (u) { return u.id === saId; })[0];
    if (!saTarget) return apiErr_(404, 'Officer not found.');
    if (saTarget.role === 'SUPER_ADMIN') return apiErr_(actor.role === 'SUPER_ADMIN' ? 403 : 404, 'Officer not found.');

    var deactivated = [];
    users.forEach(function (u) {
      if (u.role === 'SYSTEM_ADMIN' && u.id !== saTarget.id && u.active) {
        u.active = false;
        if (authMapAll[u.id]) authMapAll[u.id].tokenVersion = (authMapAll[u.id].tokenVersion || 1) + 1;
        deactivated.push(u.fullName + ' (' + u.employeeCode + ')');
      }
    });
    saTarget.role = 'SYSTEM_ADMIN';
    saTarget.active = true;
    saveUsersAndYearlyBalances_(ss, users);
    saveAuthMapToSheets_(ss, authMapAll);
    appendAuditGs_(ss, actor, 'SYSTEM_ADMIN_TRANSFERRED', 'Appointed ' + saTarget.fullName + ' as System Admin.', saTarget.id);
    return apiOk_({ user: saTarget, deactivatedAdmins: deactivated });
  }

  // DELETE /api/users/:id
  if (method === 'DELETE' && /^\/api\/users\/[^/]+$/.test(route)) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var delId = route.split('/')[3];
    var delIdx = -1;
    for (var di = 0; di < users.length; di++) {
      if (users[di].id === delId) { delIdx = di; break; }
    }
    if (delIdx === -1) return apiErr_(404, 'Officer not found.');
    var delTarget = users[delIdx];
    if (delTarget.role === 'SUPER_ADMIN') return apiErr_(actor.role === 'SUPER_ADMIN' ? 403 : 404, 'Officer not found.');
    if (delTarget.id === actor.id) return apiErr_(400, 'You cannot remove your own active account.');
    users.splice(delIdx, 1);
    delete authMapAll[delTarget.id];
    saveUsersAndYearlyBalances_(ss, users);
    saveAuthMapToSheets_(ss, authMapAll);
    appendAuditGs_(ss, actor, 'USER_REMOVED', 'Removed staff account ' + delTarget.fullName + ' (' + delTarget.employeeCode + ')', delTarget.id);
    return apiOk_({ ok: true });
  }

  // POST /api/users/:id/adjust-balance
  if (method === 'POST' && /^\/api\/users\/[^/]+\/adjust-balance$/.test(route)) {
    if (!requireRole(['LEAVE_OFFICER'])) return apiErr_(403, 'Only Leave Officer can adjust balances.');
    var abId = route.split('/')[3];
    var abTarget = users.filter(function (u) { return u.id === abId; })[0];
    if (!abTarget || abTarget.role === 'SUPER_ADMIN') return apiErr_(404, 'Officer not found');
    if (!matchesAssignedDesignationGs_(actor, abTarget.designation)) return apiErr_(403, 'Officer designation outside your scope.');
    var abReason = cleanStrGs_(body.reason, 300);
    if (abReason.length < 4) return apiErr_(400, 'Audit reason is required.');

    ['casualAllocated', 'casualUsed', 'vacationAllocated', 'vacationCarriedForward', 'vacationUsed',
     'medicalAllocated', 'medicalUsed', 'dutyUsed', 'noPayUsed', 'specialUsed'].forEach(function (f) {
      if (typeof body[f] === 'number' && !isNaN(body[f]) && body[f] >= 0 && body[f] <= 365) {
        abTarget.balance[f] = body[f];
      }
    });
    saveUsersAndYearlyBalances_(ss, users);
    appendAuditGs_(ss, actor, 'BALANCE_ADJUSTED', 'Adjusted leave balance for ' + abTarget.fullName + ': ' + abReason, abTarget.id);
    return apiOk_({ user: abTarget });
  }

  // PUT /api/users/:id/special-note
  if (method === 'PUT' && /^\/api\/users\/[^/]+\/special-note$/.test(route)) {
    if (!requireRole(['LEAVE_OFFICER'])) return apiErr_(403, 'Only Leave Officer can edit Podu 190 special notes.');
    var snId = route.split('/')[3];
    var snTarget = users.filter(function (u) { return u.id === snId; })[0];
    if (!snTarget || snTarget.role === 'SUPER_ADMIN') return apiErr_(404, 'Officer not found');
    if (!matchesAssignedDesignationGs_(actor, snTarget.designation)) return apiErr_(403, 'Officer designation outside your scope.');
    var snYr = String(body.year || '').trim();
    if (!/^\d{4}$/.test(snYr)) return apiErr_(400, 'Valid 4-digit year is required.');
    var snNote = cleanStrGs_(body.note, 1000);
    if (!snTarget.specialNotes) snTarget.specialNotes = {};
    if (snNote) snTarget.specialNotes[snYr] = snNote;
    else delete snTarget.specialNotes[snYr];
    var snTrans = snNote ? ensureTranslationsBatch_(ss, [snNote], { maxNew: 5, maxMs: 5000 }) : loadTranslationCache_(ss);
    saveUsersAndYearlyBalances_(ss, users);
    appendAuditGs_(ss, actor, 'SPECIAL_NOTE_UPDATED', 'Updated ' + snYr + ' Podu 190 note for ' + snTarget.fullName, snTarget.id);
    return apiOk_({ user: snTarget, translations: snTrans });
  }

  // PATCH /api/users/:id/claim-officer
  if (method === 'PATCH' && /^\/api\/users\/[^/]+\/claim-officer$/.test(route)) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var coId = route.split('/')[3];
    var coTarget = users.filter(function (u) { return u.id === coId; })[0];
    if (!coTarget) return apiErr_(404, 'Officer not found.');
    if (coTarget.role === 'SUPER_ADMIN') return apiErr_(actor.role === 'SUPER_ADMIN' ? 403 : 404, 'Officer not found.');
    var coVal = typeof body.isClaimOfficer === 'boolean' ? body.isClaimOfficer : !Boolean(coTarget.isClaimOfficer);
    coTarget.isClaimOfficer = coVal;
    saveUsersAndYearlyBalances_(ss, users);
    appendAuditGs_(ss, actor, 'CLAIM_OFFICER_UPDATED', (coVal ? 'Appointed' : 'Removed') + ' Claim Officer role for ' + coTarget.fullName, coTarget.id);
    return apiOk_({ user: coTarget });
  }

  // PATCH /api/users/:id/workflow-roles
  if (method === 'PATCH' && /^\/api\/users\/[^/]+\/workflow-roles$/.test(route)) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var wfId = route.split('/')[3];
    var wfTarget = users.filter(function (u) { return u.id === wfId; })[0];
    if (!wfTarget) return apiErr_(404, 'Officer not found.');
    if (wfTarget.role === 'SUPER_ADMIN') return apiErr_(actor.role === 'SUPER_ADMIN' ? 403 : 404, 'Super Admin cannot be modified here.');

    var wfChanges = [];
    if (typeof body.isClaimOfficer === 'boolean') {
      wfTarget.isClaimOfficer = body.isClaimOfficer;
      wfChanges.push('Check By (Claim Officer): ' + (body.isClaimOfficer ? 'YES' : 'NO'));
    }
    if (typeof body.isAccountsBranchOfficer === 'boolean') {
      wfTarget.isAccountsBranchOfficer = body.isAccountsBranchOfficer;
      wfChanges.push('Accounts Branch Payment (35A): ' + (body.isAccountsBranchOfficer ? 'YES' : 'NO'));
    }
    if (typeof body.isFinancialOfficer === 'boolean') {
      wfTarget.isFinancialOfficer = body.isFinancialOfficer;
      wfChanges.push('Pay Recommend (Gen 177): ' + (body.isFinancialOfficer ? 'YES' : 'NO'));
    }
    if (typeof body.isPayApproveOfficer === 'boolean') {
      wfTarget.isPayApproveOfficer = body.isPayApproveOfficer;
      wfChanges.push('Pay Approve (Gen 177): ' + (body.isPayApproveOfficer ? 'YES' : 'NO'));
    }
    if (typeof body.isAccountant === 'boolean') {
      wfTarget.isAccountant = body.isAccountant;
      wfChanges.push('Accountant Approve (Gen 35A): ' + (body.isAccountant ? 'YES' : 'NO'));
    }
    if (typeof body.fingerprintId === 'string') {
      wfTarget.fingerprintId = normalizeIdGs_(body.fingerprintId, 40).toUpperCase() || undefined;
      wfChanges.push('Fingerprint ID: ' + (wfTarget.fingerprintId || 'Cleared'));
    }
    if (body.workStation !== undefined) {
      wfTarget.workStation = normalizeWorkStationGs_(body.workStation);
      wfChanges.push('Work Station: ' + (wfTarget.workStation || 'Default'));
    }
    if (body.fingerprintPolicy !== undefined) {
      wfTarget.fingerprintPolicy = normalizeFpPolicyGs_(body.fingerprintPolicy);
      wfChanges.push('FP Policy: ' + (wfTarget.fingerprintPolicy || 'AUTO'));
    }
    if (body.fingerprintRequiredDay !== undefined) {
      wfTarget.fingerprintRequiredDay = normalizeFpDayGs_(body.fingerprintRequiredDay);
      wfChanges.push('FP Weekly Day: ' + (wfTarget.fingerprintRequiredDay || 'Default'));
    }
    saveUsersAndYearlyBalances_(ss, users);
    appendAuditGs_(ss, actor, 'WORKFLOW_ROLES_UPDATED', 'Updated workflow appointments for ' + wfTarget.fullName + ' (' + (wfTarget.employeeCode || wfTarget.nic) + '): ' + wfChanges.join(', '), wfTarget.id);
    return apiOk_({ user: wfTarget });
  }

  // GET /api/field-duties
  if (method === 'GET' && route === '/api/field-duties') {
    var allFd = loadFieldDutiesFromSheets_(ss);
    var superIdsFd = {};
    users.forEach(function (u) { if (u.role === 'SUPER_ADMIN') superIdsFd[u.id] = true; });
    var fdPool = actor.role === 'SUPER_ADMIN' ? allFd : allFd.filter(function (fd) { return !superIdsFd[fd.userId]; });
    var canSeeAllFd =
      actor.role === 'SUPER_ADMIN' ||
      actor.role === 'SYSTEM_ADMIN' ||
      actor.role === 'LEAVE_OFFICER' ||
      Boolean(actor.isClaimOfficer) ||
      Boolean(actor.isAccountsBranchOfficer) ||
      Boolean(actor.isFinancialOfficer) ||
      Boolean(actor.isPayApproveOfficer) ||
      Boolean(actor.isAccountant);
    var visFd = canSeeAllFd ? fdPool : fdPool.filter(function (fd) { return fd.userId === actor.id || fd.approveOfficerId === actor.id; });
    return apiOk_({ fieldDuties: visFd });
  }

  // POST /api/field-duties
  if (method === 'POST' && route === '/api/field-duties') {
    var fdDate = cleanStrGs_(body.dutyDate, 20);
    var fdArr = cleanStrGs_(body.officeArrivalTime, 10);
    var fdOut = cleanStrGs_(body.outTime, 10);
    var fdIn = cleanStrGs_(body.inTime, 10);
    var fdEnd = cleanStrGs_(body.serviceEndTime, 10) || fdIn;
    var fdPurpose = cleanStrGs_(body.purpose, 300);
    var fdLocation = cleanStrGs_(body.location, 200);
    var fdAppId = cleanStrGs_(body.approveOfficerId, 60);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fdDate)) return apiErr_(400, 'Valid Field Duty date (YYYY-MM-DD) is required.');
    if (fdArr && parseTimeMinsGs_(fdArr) === null) return apiErr_(400, 'Office Arrival Time must be in HH:MM format.');
    if (parseTimeMinsGs_(fdOut) === null) return apiErr_(400, 'Valid Out Time (HH:MM) is required.');
    if (fdIn && parseTimeMinsGs_(fdIn) === null) return apiErr_(400, 'In Time must be in HH:MM format.');
    if (fdEnd && parseTimeMinsGs_(fdEnd) === null) return apiErr_(400, 'Service End Time must be in HH:MM format.');
    if (fdPurpose.length < 2) return apiErr_(400, 'Please specify Field Duty purpose.');
    if (fdLocation.length < 2) return apiErr_(400, 'Please specify Field Duty location.');

    if (!fdAppId) return apiErr_(400, 'Please select an Approving Officer for this Field Duty.');
    var fdAppName = '';
    if (fdAppId === 'DS_SANCTION') {
      fdAppName = 'Divisional Secretary (DS Sanction)';
    } else {
      var fdApprover = users.filter(function (u) { return u.id === fdAppId && u.active; })[0];
      if (!fdApprover) return apiErr_(400, 'Please select a valid Approving Officer.');
      if (fdApprover.id === actor.id && actor.role !== 'SUPER_ADMIN') return apiErr_(400, 'You cannot nominate yourself as Approving Officer.');
      fdAppId = fdApprover.id;
      fdAppName = fdApprover.role === 'SUPER_ADMIN' ? 'Divisional Secretary (DS Sanction)' : (fdApprover.fullName + ' (' + fdApprover.designation + ')');
    }

    var fdHours = resolveFieldHoursGs_(fdOut, fdIn, fdEnd, body.fieldHours);
    if (fdHours <= 0) return apiErr_(400, 'Field Duty hours must be greater than 0.');

    var curFds = loadFieldDutiesFromSheets_(ss);
    var fdYr = fdDate.slice(0, 4);
    var fdYrCount = curFds.filter(function (x) { return String(x.dutyDate || '').indexOf(fdYr) === 0; }).length + 1;
    var fdPad = ('0000' + fdYrCount).slice(-4);
    var fdNow = new Date().toISOString();
    var fdEntry = {
      id: 'fd-' + randomHex_(4),
      refNumber: 'MDS/FD/' + fdYr + '/' + fdPad,
      userId: actor.id,
      employeeCode: actor.employeeCode || '',
      employeeName: actor.fullName || '',
      designation: actor.designation || '',
      division: actor.division || '',
      dutyDate: fdDate,
      officeArrivalTime: fdArr || undefined,
      outTime: fdOut,
      inTime: fdIn,
      serviceEndTime: fdEnd,
      fieldHours: fdHours,
      purpose: fdPurpose,
      location: fdLocation,
      approveOfficerId: fdAppId,
      approveOfficerName: fdAppName,
      status: 'PENDING',
      createdAt: fdNow,
      updatedAt: fdNow
    };
    curFds.unshift(fdEntry);
    var fdYm = {};
    fdYm[extractYear_(fdDate)] = true;
    saveFieldDutiesForYears_(ss, curFds, fdYm);
    appendAuditGs_(ss, actor, 'FIELD_DUTY_SUBMITTED', 'Submitted field duty ' + fdEntry.refNumber + ' on ' + fdDate + ' (' + fdHours + ' hrs @ ' + fdLocation + ')', fdEntry.id);
    return apiOk_({ fieldDuty: fdEntry }, 201);
  }

  // POST /api/field-duties/check (Claim Officer Checked By)
  if (method === 'POST' && route === '/api/field-duties/check') {
    var isClaimAuth = Boolean(actor.isClaimOfficer) || actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN';
    if (!isClaimAuth) return apiErr_(403, 'Only an appointed Claim Officer or Administrator can mark Checked By.');
    var chkId = cleanStrGs_(body.id, 60);
    var chkUserId = cleanStrGs_(body.userId, 60);
    var chkMonth = cleanStrGs_(body.month, 10);
    var chkNote = cleanStrGs_(body.checkNote, 250);
    var chkNow = new Date().toISOString();
    var checkerLabel = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Claim Check)' : (actor.fullName + ' (' + actor.designation + ')');

    var chkList = loadFieldDutiesFromSheets_(ss);
    var chkYms = {};
    var chkCount = 0;
    if (chkId) {
      var chkTarget = chkList.filter(function (x) { return x.id === chkId; })[0];
      if (!chkTarget) return apiErr_(404, 'Field Duty entry not found.');
      chkTarget.checkedById = actor.id;
      chkTarget.checkedByName = checkerLabel;
      chkTarget.checkedAt = chkNow;
      if (chkNote) chkTarget.checkNote = chkNote;
      chkTarget.updatedAt = chkNow;
      chkYms[extractYear_(chkTarget.dutyDate)] = true;
      chkCount = 1;
    } else if (chkUserId && /^\d{4}-\d{2}$/.test(chkMonth)) {
      chkList.forEach(function (fd) {
        if (fd.userId === chkUserId && String(fd.dutyDate || '').indexOf(chkMonth) === 0 && fd.status === 'APPROVED') {
          fd.checkedById = actor.id;
          fd.checkedByName = checkerLabel;
          fd.checkedAt = chkNow;
          if (chkNote) fd.checkNote = chkNote;
          fd.updatedAt = chkNow;
          chkYms[extractYear_(fd.dutyDate)] = true;
          chkCount += 1;
        }
      });
      if (chkCount === 0) return apiErr_(400, 'No Approved Field Duty entries found for ' + chkMonth + ' to check.');
    } else {
      return apiErr_(400, 'Specify a Field Duty entry ID or User + Month (YYYY-MM).');
    }
    saveFieldDutiesForYears_(ss, chkList, chkYms);
    appendAuditGs_(ss, actor, 'FIELD_DUTY_CHECKED', 'Claim Officer Checked By applied to ' + chkCount + ' field duty record(s)', chkId || chkUserId);
    return apiOk_({ updatedCount: chkCount, checkedByName: checkerLabel, checkedAt: chkNow });
  }

  // POST /api/field-duties/:id/action
  if (method === 'POST' && /^\/api\/field-duties\/[^/]+\/action$/.test(route)) {
    var fdaId = route.split('/')[3];
    var fdaList = loadFieldDutiesFromSheets_(ss);
    var fdaEntry = fdaList.filter(function (x) { return x.id === fdaId; })[0];
    if (!fdaEntry) return apiErr_(404, 'Field Duty entry not found.');
    var fdaApp = users.filter(function (u) { return u.id === fdaEntry.userId; })[0];
    if (actor.role !== 'SUPER_ADMIN' && fdaApp && fdaApp.role === 'SUPER_ADMIN') return apiErr_(404, 'Field Duty entry not found.');
    if (fdaEntry.status !== 'PENDING') return apiErr_(400, 'Field Duty is already ' + fdaEntry.status + '.');
    if (fdaEntry.userId === actor.id && actor.role !== 'SUPER_ADMIN') return apiErr_(403, 'You cannot approve your own Field Duty.');
    var canAppFda = actor.role === 'SUPER_ADMIN' || (fdaEntry.approveOfficerId !== 'DS_SANCTION' && fdaEntry.approveOfficerId === actor.id);
    if (!canAppFda) return apiErr_(403, 'Only the nominated Approving Officer can approve or reject this Field Duty.');

    var fdaAct = body.action === 'APPROVE' ? 'APPROVE' : (body.action === 'REJECT' ? 'REJECT' : null);
    if (!fdaAct) return apiErr_(400, 'Invalid action. Use APPROVE or REJECT.');
    var fdaNote = cleanStrGs_(body.note, 300);
    if (fdaAct === 'REJECT' && fdaNote.length < 2) return apiErr_(400, 'Please specify a rejection reason.');

    var fdaNow = new Date().toISOString();
    fdaEntry.status = fdaAct === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    fdaEntry.approvedBy = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : (actor.fullName + ' (' + actor.designation + ')');
    fdaEntry.approvedAt = fdaNow;
    fdaEntry.approvalNote = fdaNote || (fdaAct === 'APPROVE' ? 'Approved Field Duty' : 'Rejected');
    fdaEntry.updatedAt = fdaNow;

    var fdaYm = {};
    fdaYm[extractYear_(fdaEntry.dutyDate)] = true;
    saveFieldDutiesForYears_(ss, fdaList, fdaYm);
    appendAuditGs_(ss, actor, fdaAct === 'APPROVE' ? 'FIELD_DUTY_APPROVED' : 'FIELD_DUTY_REJECTED', (fdaAct === 'APPROVE' ? 'Approved' : 'Rejected') + ' field duty ' + fdaEntry.refNumber + ' (' + fdaEntry.dutyDate + ')', fdaEntry.id);
    return apiOk_({ fieldDuty: fdaEntry });
  }

  // PATCH /api/field-duties/:id
  if (method === 'PATCH' && /^\/api\/field-duties\/[^/]+$/.test(route)) {
    var fduId = route.split('/')[3];
    var fduList = loadFieldDutiesFromSheets_(ss);
    var fduEntry = fduList.filter(function (x) { return x.id === fduId; })[0];
    if (!fduEntry) return apiErr_(404, 'Field Duty entry not found.');
    var fduApp = users.filter(function (u) { return u.id === fduEntry.userId; })[0];
    if (actor.role !== 'SUPER_ADMIN' && fduApp && fduApp.role === 'SUPER_ADMIN') return apiErr_(404, 'Field Duty entry not found.');

    var isFduOwnerPending = fduEntry.userId === actor.id && fduEntry.status === 'PENDING';
    var isFduSubject = actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN' || (actor.role === 'LEAVE_OFFICER' && (!fduApp || matchesAssignedDesignationGs_(actor, fduApp.designation)));
    if (!isFduOwnerPending && !isFduSubject) {
      return apiErr_(403, fduEntry.status !== 'PENDING' ? 'After approval, only a Leave Subject Officer can edit Field Duty entries.' : 'Insufficient permissions to edit this Field Duty.');
    }

    var nDate = body.dutyDate !== undefined ? cleanStrGs_(body.dutyDate, 20) : fduEntry.dutyDate;
    var nArr = body.officeArrivalTime !== undefined ? cleanStrGs_(body.officeArrivalTime, 10) : (fduEntry.officeArrivalTime || '');
    var nOut = body.outTime !== undefined ? cleanStrGs_(body.outTime, 10) : fduEntry.outTime;
    var nIn = body.inTime !== undefined ? cleanStrGs_(body.inTime, 10) : fduEntry.inTime;
    var nEnd = body.serviceEndTime !== undefined ? cleanStrGs_(body.serviceEndTime, 10) : fduEntry.serviceEndTime;
    var nPurp = body.purpose !== undefined ? cleanStrGs_(body.purpose, 300) : fduEntry.purpose;
    var nLoc = body.location !== undefined ? cleanStrGs_(body.location, 200) : fduEntry.location;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(nDate)) return apiErr_(400, 'Valid Field Duty date (YYYY-MM-DD) is required.');
    if (nArr && parseTimeMinsGs_(nArr) === null) return apiErr_(400, 'Office Arrival Time must be in HH:MM format.');
    if (parseTimeMinsGs_(nOut) === null) return apiErr_(400, 'Valid Out Time (HH:MM) is required.');
    if (nIn && parseTimeMinsGs_(nIn) === null) return apiErr_(400, 'In Time must be in HH:MM format.');
    if (nEnd && parseTimeMinsGs_(nEnd) === null) return apiErr_(400, 'Service End Time must be in HH:MM format.');
    if (nPurp.length < 2 || nLoc.length < 2) return apiErr_(400, 'Field Duty purpose and location are required.');

    if ((body.approveOfficerId !== undefined || !fduEntry.approveOfficerId) && isFduOwnerPending) {
      var nAppId = cleanStrGs_(body.approveOfficerId !== undefined ? body.approveOfficerId : fduEntry.approveOfficerId, 60);
      if (!nAppId) return apiErr_(400, 'Approving Officer is required and cannot be removed.');
      if (nAppId === 'DS_SANCTION') {
        fduEntry.approveOfficerId = 'DS_SANCTION';
        fduEntry.approveOfficerName = 'Divisional Secretary (DS Sanction)';
      } else {
        var nApprover = users.filter(function (u) { return u.id === nAppId && u.active; })[0];
        if (!nApprover || (nApprover.id === fduEntry.userId && actor.role !== 'SUPER_ADMIN')) return apiErr_(400, 'Invalid Approving Officer.');
        fduEntry.approveOfficerId = nApprover.id;
        fduEntry.approveOfficerName = nApprover.fullName + ' (' + nApprover.designation + ')';
      }
    }

    var nHours = resolveFieldHoursGs_(nOut, nIn, nEnd, body.fieldHours !== undefined ? body.fieldHours : fduEntry.fieldHours);
    if (nHours <= 0) return apiErr_(400, 'Field Duty hours must be greater than 0.');

    var oldYrFdu = extractYear_(fduEntry.dutyDate);
    fduEntry.dutyDate = nDate;
    fduEntry.officeArrivalTime = nArr || undefined;
    fduEntry.outTime = nOut;
    fduEntry.inTime = nIn;
    fduEntry.serviceEndTime = nEnd;
    fduEntry.fieldHours = nHours;
    fduEntry.purpose = nPurp;
    fduEntry.location = nLoc;
    var fduNow = new Date().toISOString();
    if (!isFduOwnerPending || actor.id !== fduEntry.userId) {
      fduEntry.editedBy = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : (actor.fullName + ' (' + actor.designation + ')');
      fduEntry.editedAt = fduNow;
      fduEntry.editNote = cleanStrGs_(body.editNote, 250) || 'Edited by Subject Officer';
    }
    fduEntry.updatedAt = fduNow;

    var fduYm = {};
    fduYm[oldYrFdu] = true;
    fduYm[extractYear_(nDate)] = true;
    saveFieldDutiesForYears_(ss, fduList, fduYm);
    appendAuditGs_(ss, actor, 'FIELD_DUTY_UPDATED', 'Edited field duty ' + fduEntry.refNumber + ' (' + fduEntry.employeeName + ', ' + nDate + ')', fduEntry.id);
    return apiOk_({ fieldDuty: fduEntry });
  }

  // DELETE /api/field-duties/:id
  if (method === 'DELETE' && /^\/api\/field-duties\/[^/]+$/.test(route)) {
    var fddId = route.split('/')[3];
    var fddList = loadFieldDutiesFromSheets_(ss);
    var fddIdx = -1;
    for (var fi = 0; fi < fddList.length; fi++) {
      if (fddList[fi].id === fddId) { fddIdx = fi; break; }
    }
    if (fddIdx === -1) return apiErr_(404, 'Field Duty entry not found.');
    var fddEntry = fddList[fddIdx];
    var canDelFd = (fddEntry.userId === actor.id && fddEntry.status === 'PENDING') || actor.role === 'SUPER_ADMIN';
    if (!canDelFd) return apiErr_(403, 'Only pending Field Duty entries can be deleted by the applicant.');
    fddList.splice(fddIdx, 1);
    var fddYm = {};
    fddYm[extractYear_(fddEntry.dutyDate)] = true;
    saveFieldDutiesForYears_(ss, fddList, fddYm);
    appendAuditGs_(ss, actor, 'FIELD_DUTY_DELETED', 'Deleted pending field duty ' + fddEntry.refNumber, fddEntry.id);
    return apiOk_({ ok: true });
  }

  // --- General 177 & General 35A Claims & Payment Vouchers ---
  var sanitize177ItemsGs = function (rawItems) {
    if (!Array.isArray(rawItems)) return [];
    var out = [];
    for (var i = 0; i < rawItems.length; i++) {
      var r = rawItems[i];
      if (!r || typeof r !== 'object') continue;
      var dDate = cleanStrGs_(r.dutyDate, 20);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dDate)) continue;
      var fare = roundMoneyGs_(r.fareAmount);
      var sub = roundMoneyGs_(r.subsistenceAmount);
      var lod = roundMoneyGs_(r.lodgingAmount);
      var oth = roundMoneyGs_(r.otherExpenses);
      out.push({
        fieldDutyId: cleanStrGs_(r.fieldDutyId, 60) || ('manual-' + randomHex_(3)),
        fieldDutyRef: cleanStrGs_(r.fieldDutyRef, 60) || 'MANUAL',
        dutyDate: dDate,
        adjustedDate: /^\d{4}-\d{2}-\d{2}$/.test(cleanStrGs_(r.adjustedDate, 20)) ? cleanStrGs_(r.adjustedDate, 20) : undefined,
        officeArrivalTime: cleanTimeStrGs_(r.officeArrivalTime),
        adjustedArrivalTime: cleanTimeStrGs_(r.adjustedArrivalTime),
        outTime: cleanTimeStrGs_(r.outTime) || '08:30',
        adjustedOutTime: cleanTimeStrGs_(r.adjustedOutTime),
        inTime: cleanTimeStrGs_(r.inTime),
        adjustedInTime: cleanTimeStrGs_(r.adjustedInTime),
        serviceEndTime: cleanTimeStrGs_(r.serviceEndTime),
        adjustedServiceEndTime: cleanTimeStrGs_(r.adjustedServiceEndTime),
        fieldHours: clampHoursGs_(r.fieldHours),
        adjustedFieldHours: r.adjustedFieldHours !== undefined ? clampHoursGs_(r.adjustedFieldHours) : undefined,
        fromPlace: cleanStrGs_(r.fromPlace, 120) || 'Matara DS Office',
        toPlace: cleanStrGs_(r.toPlace, 150) || 'Field Location',
        purpose: cleanStrGs_(r.purpose, 250) || 'Official Field Duty',
        transportMode: cleanStrGs_(r.transportMode, 80) || 'Public Transport',
        distanceKm: roundMoneyGs_(r.distanceKm),
        fareAmount: fare,
        subsistenceAmount: sub,
        lodgingAmount: lod,
        otherExpenses: oth,
        rowTotal: roundMoneyGs_(fare + sub + lod + oth),
        passedFareAmount: r.passedFareAmount !== undefined ? roundMoneyGs_(r.passedFareAmount) : undefined,
        passedSubsistenceAmount: r.passedSubsistenceAmount !== undefined ? roundMoneyGs_(r.passedSubsistenceAmount) : undefined,
        passedLodgingAmount: r.passedLodgingAmount !== undefined ? roundMoneyGs_(r.passedLodgingAmount) : undefined,
        passedOtherExpenses: r.passedOtherExpenses !== undefined ? roundMoneyGs_(r.passedOtherExpenses) : undefined,
        passedAmount: r.passedAmount !== undefined ? roundMoneyGs_(r.passedAmount) : undefined,
        accountsRemark: cleanStrGs_(r.accountsRemark, 200) || undefined,
        remarks: cleanStrGs_(r.remarks, 200) || undefined
      });
    }
    return out;
  };

  var sanitizeOtItemsGs = function (rawItems) {
    if (!Array.isArray(rawItems)) return [];
    var out = [];
    for (var i = 0; i < rawItems.length; i++) {
      var r = rawItems[i];
      if (!r || typeof r !== 'object') continue;
      var dDate = cleanStrGs_(r.dutyDate, 20);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dDate)) continue;
      var otHrs = clampHoursGs_(r.overtimeHours);
      var otRate = roundMoneyGs_(r.hourlyRate);
      var clAmt = (r.claimedAmount !== undefined && Number(r.claimedAmount) > 0) ? roundMoneyGs_(r.claimedAmount) : roundMoneyGs_(otHrs * otRate);
      out.push({
        attendanceId: cleanStrGs_(r.attendanceId, 60) || undefined,
        dutyDate: dDate,
        adjustedDate: /^\d{4}-\d{2}-\d{2}$/.test(cleanStrGs_(r.adjustedDate, 20)) ? cleanStrGs_(r.adjustedDate, 20) : undefined,
        inTime: cleanTimeStrGs_(r.inTime) || '16:15',
        adjustedInTime: cleanTimeStrGs_(r.adjustedInTime),
        outTime: cleanTimeStrGs_(r.outTime) || '18:15',
        adjustedOutTime: cleanTimeStrGs_(r.adjustedOutTime),
        overtimeHours: otHrs,
        adjustedHours: r.adjustedHours !== undefined ? clampHoursGs_(r.adjustedHours) : undefined,
        hourlyRate: otRate,
        adjustedHourlyRate: r.adjustedHourlyRate !== undefined ? roundMoneyGs_(r.adjustedHourlyRate) : undefined,
        claimedAmount: clAmt,
        passedAmount: r.passedAmount !== undefined ? roundMoneyGs_(r.passedAmount) : undefined,
        purpose: cleanStrGs_(r.purpose, 250) || 'Approved Overtime / General 35A Item',
        accountsRemark: cleanStrGs_(r.accountsRemark, 200) || undefined
      });
    }
    return out;
  };

  var recalcClaimTotalsGs = function (c) {
    c.totalDistanceKm = roundMoneyGs_(c.items.reduce(function (s, it) { return s + roundMoneyGs_(it.distanceKm); }, 0));
    c.totalFareAmount = roundMoneyGs_(c.items.reduce(function (s, it) { return s + roundMoneyGs_(it.fareAmount); }, 0));
    c.totalSubsistenceAmount = roundMoneyGs_(c.items.reduce(function (s, it) { return s + roundMoneyGs_(it.subsistenceAmount); }, 0));
    c.totalLodgingAmount = roundMoneyGs_(c.items.reduce(function (s, it) { return s + roundMoneyGs_(it.lodgingAmount); }, 0));
    c.totalOtherExpenses = roundMoneyGs_(c.items.reduce(function (s, it) { return s + roundMoneyGs_(it.otherExpenses); }, 0));
    var travelTotal = roundMoneyGs_(c.items.reduce(function (s, it) { return s + roundMoneyGs_(it.rowTotal); }, 0));
    var otList = c.overtimeItems || [];
    c.totalOvertimeHours = roundMoneyGs_(otList.reduce(function (s, it) { return s + clampHoursGs_(it.overtimeHours); }, 0));
    c.totalOvertimeAmount = roundMoneyGs_(otList.reduce(function (s, it) { return s + roundMoneyGs_(it.claimedAmount); }, 0));
    c.totalClaimedAmount = roundMoneyGs_(travelTotal + c.totalOvertimeAmount);
  };

  var buildLockedUser177ItemsGs = function (rawItems, ssRef, targetUserId, cMonth, existingItems) {
    if (!Array.isArray(rawItems)) return { items: [] };
    var exMap = {};
    (existingItems || []).forEach(function (ex) { if (ex.fieldDutyId) exMap[ex.fieldDutyId] = ex; });
    var fdMap = {};
    loadFieldDutiesFromSheets_(ssRef).forEach(function (fd) {
      if (fd.userId === targetUserId && fd.status === 'APPROVED' && String(fd.dutyDate || '').indexOf(cMonth) === 0) {
        fdMap[fd.id] = fd;
      }
    });
    var seen = {};
    var out = [];
    for (var i = 0; i < rawItems.length; i++) {
      var r = rawItems[i];
      if (!r || typeof r !== 'object') continue;
      var fdId = cleanStrGs_(r.fieldDutyId, 60);
      if (!fdId || seen[fdId]) continue;
      var ex = exMap[fdId];
      var fd = fdMap[fdId];
      if (!ex && !fd) {
        return { items: [], error: 'Normal users can only keep or delete approved Field Duty dates. Only a Leave Officer or Claim Officer can add or edit Field Duty dates/times.' };
      }
      seen[fdId] = true;
      var fare = roundMoneyGs_(r.fareAmount);
      var sub = roundMoneyGs_(r.subsistenceAmount);
      var lod = roundMoneyGs_(r.lodgingAmount);
      var oth = roundMoneyGs_(r.otherExpenses);
      out.push({
        fieldDutyId: fdId,
        fieldDutyRef: ex ? ex.fieldDutyRef : fd.refNumber,
        dutyDate: ex ? ex.dutyDate : fd.dutyDate,
        adjustedDate: ex ? ex.adjustedDate : undefined,
        officeArrivalTime: ex ? ex.officeArrivalTime : fd.officeArrivalTime,
        adjustedArrivalTime: ex ? ex.adjustedArrivalTime : undefined,
        outTime: ex ? ex.outTime : fd.outTime,
        adjustedOutTime: ex ? ex.adjustedOutTime : undefined,
        inTime: ex ? ex.inTime : fd.inTime,
        adjustedInTime: ex ? ex.adjustedInTime : undefined,
        serviceEndTime: ex ? ex.serviceEndTime : fd.serviceEndTime,
        adjustedServiceEndTime: ex ? ex.adjustedServiceEndTime : undefined,
        fieldHours: ex ? ex.fieldHours : fd.fieldHours,
        adjustedFieldHours: ex ? ex.adjustedFieldHours : undefined,
        fromPlace: cleanStrGs_(r.fromPlace, 120) || (ex && ex.fromPlace) || 'Matara DS Office',
        toPlace: ex ? ex.toPlace : fd.location,
        purpose: ex ? ex.purpose : fd.purpose,
        transportMode: cleanStrGs_(r.transportMode, 80) || (ex && ex.transportMode) || 'Public Transport',
        distanceKm: roundMoneyGs_(r.distanceKm),
        fareAmount: fare,
        subsistenceAmount: sub,
        lodgingAmount: lod,
        otherExpenses: oth,
        rowTotal: roundMoneyGs_(fare + sub + lod + oth),
        remarks: ex ? ex.remarks : undefined
      });
    }
    return { items: out };
  };

  var buildLockedUserOtItemsGs = function (rawItems, ssRef, targetUserId, cMonth, headerRate, existingItems) {
    if (!Array.isArray(rawItems)) return { items: [] };
    var exMap = {};
    (existingItems || []).forEach(function (ex) {
      var k = ex.attendanceId || (ex.dutyDate + '|' + ex.inTime + '|' + ex.outTime);
      exMap[k] = ex;
    });
    var attMap = {};
    loadAttendanceFromSheets_(ssRef).forEach(function (a) {
      if (a.userId === targetUserId && a.overtimeStatus !== 'REJECTED' && a.overtimeHours > 0 && String(a.date || '').indexOf(cMonth) === 0) {
        attMap[a.id] = a;
      }
    });
    var seen = {};
    var out = [];
    for (var i = 0; i < rawItems.length; i++) {
      var r = rawItems[i];
      if (!r || typeof r !== 'object') continue;
      var attId = cleanStrGs_(r.attendanceId, 60);
      var rawDate = cleanStrGs_(r.dutyDate, 20);
      var rawIn = cleanTimeStrGs_(r.inTime) || '';
      var rawOut = cleanTimeStrGs_(r.outTime) || '';
      var lKey = attId || (rawDate + '|' + rawIn + '|' + rawOut);
      if (seen[lKey]) continue;
      var ex = exMap[lKey];
      var att = attId ? attMap[attId] : null;
      if (!ex && !att) {
        return { items: [], error: 'Normal users can only keep or delete auto-recorded Overtime dates. Only a Leave Officer or Claim Officer can add or edit Overtime dates, times, or hours.' };
      }
      seen[lKey] = true;
      if (ex) {
        var rateEx = ex.hourlyRate > 0 ? ex.hourlyRate : roundMoneyGs_(headerRate);
        var clEx = ex.hourlyRate > 0 ? ex.claimedAmount : roundMoneyGs_(ex.overtimeHours * rateEx);
        out.push({
          attendanceId: ex.attendanceId, dutyDate: ex.dutyDate, adjustedDate: ex.adjustedDate,
          inTime: ex.inTime, adjustedInTime: ex.adjustedInTime, outTime: ex.outTime, adjustedOutTime: ex.adjustedOutTime,
          overtimeHours: ex.overtimeHours, adjustedHours: ex.adjustedHours, hourlyRate: rateEx,
          adjustedHourlyRate: ex.adjustedHourlyRate, claimedAmount: clEx, passedAmount: ex.passedAmount,
          purpose: ex.purpose, accountsRemark: ex.accountsRemark
        });
      } else if (att) {
        var hrs = clampHoursGs_(att.overtimeHours);
        var stTime = (att.scheduledEndTime && att.scheduledEndTime !== '16:15') ? att.scheduledEndTime : (att.officeArrivalTime && att.scheduledEndTime === att.officeArrivalTime ? att.officeArrivalTime : (att.scheduledEndTime || '16:15'));
        var lockedRate = (att.overtimeHourlyRate && att.overtimeHourlyRate > 0) ? roundMoneyGs_(att.overtimeHourlyRate) : 0;
        var effRate = lockedRate > 0 ? lockedRate : roundMoneyGs_(headerRate);
        var clAmt = (lockedRate > 0 && att.overtimeAmount && att.overtimeAmount > 0) ? roundMoneyGs_(att.overtimeAmount) : roundMoneyGs_(hrs * effRate);
        out.push({
          attendanceId: att.id,
          dutyDate: att.date,
          inTime: stTime,
          outTime: att.serviceEndTime || '18:15',
          overtimeHours: hrs,
          hourlyRate: effRate,
          claimedAmount: clAmt,
          purpose: att.overtimePurpose || (att.source === 'FINGERPRINT_PDF' ? 'Overtime Duty (Fingerprint PDF Auto)' : 'Overtime Duty')
        });
      }
    }
    return { items: out };
  };

  // GET /api/general-177
  if (method === 'GET' && route === '/api/general-177') {
    var allG177 = loadGeneral177FromSheets_(ss);
    var supG177 = {};
    users.forEach(function (u) { if (u.role === 'SUPER_ADMIN') supG177[u.id] = true; });
    var g177Pool = actor.role === 'SUPER_ADMIN' ? allG177 : allG177.filter(function (c) { return !supG177[c.userId]; });
    var canSeeAll177 =
      actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN' || actor.role === 'LEAVE_OFFICER' ||
      Boolean(actor.isClaimOfficer) || Boolean(actor.isAccountsBranchOfficer) ||
      Boolean(actor.isFinancialOfficer) || Boolean(actor.isPayApproveOfficer) || Boolean(actor.isAccountant);
    var vis177 = canSeeAll177 ? g177Pool : g177Pool.filter(function (c) { return c.userId === actor.id; });
    return apiOk_({ claims: vis177 });
  }

  // POST /api/general-177
  if (method === 'POST' && route === '/api/general-177') {
    var cMonth = cleanStrGs_(body.claimMonth, 10);
    if (!/^\d{4}-\d{2}$/.test(cMonth)) return apiErr_(400, 'Valid Claim Month (YYYY-MM) is required.');
    var fTypeRaw = cleanStrGs_(body.formType, 20);
    var cKindRaw = cleanStrGs_(body.claimKind, 20);
    var fType = fTypeRaw === 'GEN_35A' ? 'GEN_35A' : (fTypeRaw === 'GEN_177' ? 'GEN_177' : (cKindRaw === 'OVERTIME' ? 'GEN_35A' : 'GEN_177'));
    var cKind = fType === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY';
    var isOffEd = actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN' || actor.role === 'LEAVE_OFFICER' || Boolean(actor.isClaimOfficer);
    var hdrOtRate = body.overtimeHourlyRate ? roundMoneyGs_(body.overtimeHourlyRate) : 0;

    var cItems = [];
    var cOtItems = [];
    if (isOffEd) {
      cItems = fType === 'GEN_177' ? sanitize177ItemsGs(body.items) : [];
      cOtItems = fType === 'GEN_35A' ? sanitizeOtItemsGs(body.overtimeItems) : [];
    } else if (fType === 'GEN_177') {
      var lck177 = buildLockedUser177ItemsGs(body.items, ss, actor.id, cMonth, []);
      if (lck177.error) return apiErr_(403, lck177.error);
      cItems = lck177.items;
    } else {
      var lckOt = buildLockedUserOtItemsGs(body.overtimeItems, ss, actor.id, cMonth, hdrOtRate, []);
      if (lckOt.error) return apiErr_(403, lckOt.error);
      cOtItems = lckOt.items;
    }

    if (cItems.length === 0 && cOtItems.length === 0) {
      return apiErr_(400, fType === 'GEN_35A' ? 'Keep at least one Overtime date to submit General 35A.' : 'Keep at least one approved Field Duty date to submit General 177.');
    }

    var allClaimsC = loadGeneral177FromSheets_(ss);
    var cYr = cMonth.slice(0, 4);
    var cCount = allClaimsC.filter(function (c) { return String(c.claimMonth || '').indexOf(cYr) === 0 && resolveClaimFormTypeGs_(c) === fType; }).length + 1;
    var cPad = ('0000' + cCount).slice(-4);
    var cNow = new Date().toISOString();
    var subNow = Boolean(body.submitNow);
    var newClaim = {
      id: (fType === 'GEN_35A' ? 'g35a-' : 'g177-') + randomHex_(4),
      refNumber: (fType === 'GEN_35A' ? 'MDS/35A/' : 'MDS/177/') + cYr + '/' + cPad,
      formType: fType,
      claimKind: cKind,
      userId: actor.id,
      employeeCode: actor.employeeCode || '',
      nic: actor.nic || '',
      employeeName: actor.fullName || '',
      designation: actor.designation || '',
      division: actor.division || '',
      claimMonth: cMonth,
      headquarters: cleanStrGs_(body.headquarters, 120) || 'Matara Divisional Secretariat',
      salaryScale: cleanStrGs_(body.salaryScale, 80) || undefined,
      basicSalary: body.basicSalary ? roundMoneyGs_(body.basicSalary) : undefined,
      combinedAllowanceRate: body.combinedAllowanceRate ? roundMoneyGs_(body.combinedAllowanceRate) : undefined,
      overtimeHourlyRate: hdrOtRate || undefined,
      vehicleType: cleanStrGs_(body.vehicleType, 80) || (fType === 'GEN_35A' ? 'Overtime / General Voucher' : 'Public Transport'),
      vehicleRegNo: cleanStrGs_(body.vehicleRegNo, 40) || undefined,
      mileageRate: body.mileageRate ? roundMoneyGs_(body.mileageRate) : undefined,
      voteHead: cleanStrGs_(body.voteHead, 120) || undefined,
      items: cItems,
      overtimeItems: cOtItems,
      totalDistanceKm: 0, totalFareAmount: 0, totalSubsistenceAmount: 0, totalLodgingAmount: 0,
      totalOtherExpenses: 0, totalOvertimeHours: 0, totalOvertimeAmount: 0, totalClaimedAmount: 0,
      declarationNote: cleanStrGs_(body.declarationNote, 300) || undefined,
      status: subNow ? 'SUBMITTED' : 'DRAFT',
      submittedAt: subNow ? cNow : undefined,
      createdAt: cNow,
      updatedAt: cNow
    };
    recalcClaimTotalsGs(newClaim);
    newClaim.originalTotalClaimedAmount = newClaim.totalClaimedAmount;
    allClaimsC.unshift(newClaim);
    var cYm = {};
    cYm[cYr] = true;
    saveGeneral177ForYears_(ss, allClaimsC, cYm);
    appendAuditGs_(ss, actor, subNow ? 'GENERAL_177_SUBMITTED' : 'GENERAL_177_DRAFT_CREATED', (subNow ? 'Submitted ' : 'Saved draft ') + fType + ' ' + newClaim.refNumber + ' (' + cMonth + ', Rs. ' + newClaim.totalClaimedAmount.toFixed(2) + ')', newClaim.id);
    return apiOk_({ claim: newClaim }, 201);
  }

  // PATCH /api/general-177/:id
  if (method === 'PATCH' && /^\/api\/general-177\/[^/]+$/.test(route)) {
    var pCid = route.split('/')[3];
    var pClaims = loadGeneral177FromSheets_(ss);
    var pClaim = pClaims.filter(function (c) { return c.id === pCid; })[0];
    if (!pClaim) return apiErr_(404, 'Claim form not found.');
    var isPreStage = pClaim.status === 'DRAFT' || pClaim.status === 'RETURNED' || pClaim.status === 'SUBMITTED';
    var isOwnEd = pClaim.userId === actor.id && isPreStage;
    var isAdmEd = actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN';
    var isRevEd = (actor.role === 'LEAVE_OFFICER' || Boolean(actor.isClaimOfficer)) && isPreStage;
    var isOffPatchEd = isAdmEd || actor.role === 'LEAVE_OFFICER' || Boolean(actor.isClaimOfficer);
    if (!isOwnEd && !isAdmEd && !isRevEd) {
      return apiErr_(403, 'Only draft, returned, or pre-check submitted claims can be edited by the applicant, Leave Officer, or Claim Officer.');
    }

    var pfType = resolveClaimFormTypeGs_(pClaim);
    if (body.headquarters !== undefined) pClaim.headquarters = cleanStrGs_(body.headquarters, 120) || pClaim.headquarters;
    if (body.salaryScale !== undefined) pClaim.salaryScale = cleanStrGs_(body.salaryScale, 80) || undefined;
    if (body.basicSalary !== undefined) pClaim.basicSalary = roundMoneyGs_(body.basicSalary) || undefined;
    if (body.combinedAllowanceRate !== undefined) pClaim.combinedAllowanceRate = roundMoneyGs_(body.combinedAllowanceRate) || undefined;
    if (body.overtimeHourlyRate !== undefined) pClaim.overtimeHourlyRate = roundMoneyGs_(body.overtimeHourlyRate) || undefined;
    if (body.vehicleType !== undefined) pClaim.vehicleType = cleanStrGs_(body.vehicleType, 80) || pClaim.vehicleType;
    if (body.vehicleRegNo !== undefined) pClaim.vehicleRegNo = cleanStrGs_(body.vehicleRegNo, 40) || undefined;
    if (body.mileageRate !== undefined) pClaim.mileageRate = roundMoneyGs_(body.mileageRate) || undefined;
    if (body.voteHead !== undefined) pClaim.voteHead = cleanStrGs_(body.voteHead, 120) || undefined;
    if (body.declarationNote !== undefined) pClaim.declarationNote = cleanStrGs_(body.declarationNote, 300) || undefined;

    if (pfType === 'GEN_177') {
      pClaim.claimKind = 'FIELD_DUTY';
      if (body.items !== undefined) {
        if (isOffPatchEd) {
          pClaim.items = sanitize177ItemsGs(body.items);
        } else {
          var lckP177 = buildLockedUser177ItemsGs(body.items, ss, pClaim.userId, pClaim.claimMonth, pClaim.items);
          if (lckP177.error) return apiErr_(403, lckP177.error);
          pClaim.items = lckP177.items;
        }
      }
      pClaim.overtimeItems = [];
    } else {
      pClaim.claimKind = 'OVERTIME';
      pClaim.items = [];
      if (body.overtimeItems !== undefined) {
        if (isOffPatchEd) {
          pClaim.overtimeItems = sanitizeOtItemsGs(body.overtimeItems);
        } else {
          var lckPOt = buildLockedUserOtItemsGs(body.overtimeItems, ss, pClaim.userId, pClaim.claimMonth, pClaim.overtimeHourlyRate || 0, pClaim.overtimeItems || []);
          if (lckPOt.error) return apiErr_(403, lckPOt.error);
          pClaim.overtimeItems = lckPOt.items;
        }
      }
    }

    if ((pClaim.items || []).length === 0 && (pClaim.overtimeItems || []).length === 0) {
      return apiErr_(400, 'At least one line item is required.');
    }
    recalcClaimTotalsGs(pClaim);
    pClaim.originalTotalClaimedAmount = pClaim.totalClaimedAmount;
    var pCNow = new Date().toISOString();
    if (body.submitNow && (pClaim.status === 'DRAFT' || pClaim.status === 'RETURNED')) {
      pClaim.status = 'SUBMITTED';
      pClaim.submittedAt = pCNow;
    }
    pClaim.updatedAt = pCNow;
    var pCYm = {};
    pCYm[extractYear_(pClaim.claimMonth || pClaim.createdAt)] = true;
    saveGeneral177ForYears_(ss, pClaims, pCYm);
    appendAuditGs_(ss, actor, 'GENERAL_177_UPDATED', 'Updated ' + pClaim.refNumber + ' (Rs. ' + pClaim.totalClaimedAmount.toFixed(2) + ')', pClaim.id);
    return apiOk_({ claim: pClaim });
  }

  // DELETE /api/general-177/:id
  if (method === 'DELETE' && /^\/api\/general-177\/[^/]+$/.test(route)) {
    var dCid = route.split('/')[3];
    var dClaims = loadGeneral177FromSheets_(ss);
    var dIdx = -1;
    for (var dci = 0; dci < dClaims.length; dci++) {
      if (dClaims[dci].id === dCid) { dIdx = dci; break; }
    }
    if (dIdx === -1) return apiErr_(404, 'Claim form not found.');
    var dClaim = dClaims[dIdx];
    var canDelC = (dClaim.userId === actor.id && (dClaim.status === 'DRAFT' || dClaim.status === 'RETURNED' || dClaim.status === 'SUBMITTED')) || actor.role === 'SUPER_ADMIN';
    if (!canDelC) return apiErr_(403, 'Only draft, returned, or pre-check submitted claims can be deleted.');
    dClaims.splice(dIdx, 1);
    var dCYm = {};
    dCYm[extractYear_(dClaim.claimMonth || dClaim.createdAt)] = true;
    saveGeneral177ForYears_(ss, dClaims, dCYm);
    appendAuditGs_(ss, actor, 'GENERAL_177_DELETED', 'Deleted claim ' + dClaim.refNumber, dClaim.id);
    return apiOk_({ ok: true });
  }

  // POST /api/general-177/:id/action
  if (method === 'POST' && /^\/api\/general-177\/[^/]+\/action$/.test(route)) {
    var aCid = route.split('/')[3];
    var aClaims = loadGeneral177FromSheets_(ss);
    var aClaim = aClaims.filter(function (c) { return c.id === aCid; })[0];
    if (!aClaim) return apiErr_(404, 'Claim not found.');

    var cAct = cleanStrGs_(body.action, 40);
    var cNote = cleanStrGs_(body.note, 300);
    var cActNow = new Date().toISOString();
    var cActorLabel = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : (actor.fullName + ' (' + actor.designation + ')');
    var afType = resolveClaimFormTypeGs_(aClaim);
    var afLabel = afType === 'GEN_35A' ? 'General 35A (පොදු 35A)' : 'General 177 (පොදු 177)';

    var isCAdm = actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN';
    var isCClaimOff = Boolean(actor.isClaimOfficer) || isCAdm;
    var isCFinOff = Boolean(actor.isFinancialOfficer) || isCAdm;
    var isCPayAppOff = Boolean(actor.isPayApproveOfficer) || isCAdm;
    var isCAccOff = Boolean(actor.isAccountsBranchOfficer) || isCAdm;
    var isCAcct = Boolean(actor.isAccountant) || isCAdm;

    if (cAct === 'SUBMIT') {
      if (aClaim.userId !== actor.id && actor.role !== 'SUPER_ADMIN') return apiErr_(403, 'Only the applicant can submit this claim.');
      if (aClaim.status !== 'DRAFT' && aClaim.status !== 'RETURNED') return apiErr_(400, 'Cannot submit from status ' + aClaim.status + '.');
      aClaim.status = 'SUBMITTED';
      aClaim.submittedAt = cActNow;
    } else if (cAct === 'CHECK_BY') {
      if (!isCClaimOff) return apiErr_(403, 'Only an appointed Claim Officer (Check By) can check this ' + afLabel + ' claim.');
      if (aClaim.status !== 'SUBMITTED') return apiErr_(400, 'Claim must be in SUBMITTED state for Check By.');
      aClaim.status = 'CHECKED';
      aClaim.checkedById = actor.id;
      aClaim.checkedByName = cActorLabel;
      aClaim.checkedAt = cActNow;
      aClaim.checkedNote = cNote || ('Checked & Verified (' + afLabel + ')');
    } else if (cAct === 'PAY_RECOMMEND') {
      if (!isCFinOff) return apiErr_(403, 'Only an appointed Pay Recommend Officer can recommend payment.');
      if (aClaim.status !== 'CHECKED') return apiErr_(400, afLabel + ' must be Checked By Claim Officer before Pay Recommend.');
      aClaim.status = 'PAY_RECOMMENDED';
      aClaim.payRecommendedById = actor.id;
      aClaim.payRecommendedByName = cActorLabel;
      aClaim.payRecommendedAt = cActNow;
      aClaim.payRecommendNote = cNote || ('Recommended for Payment (' + afLabel + ')');
    } else if (cAct === 'GEN177_PAY_APPROVE') {
      if (!isCPayAppOff) return apiErr_(403, 'Only an appointed Pay Approve Officer can approve ' + afLabel + ' payment.');
      if (aClaim.status !== 'PAY_RECOMMENDED') return apiErr_(400, afLabel + ' must be Pay Recommended before Pay Approve.');
      aClaim.status = 'GEN177_APPROVED';
      aClaim.gen177ApprovedById = actor.id;
      aClaim.gen177ApprovedByName = cActorLabel;
      aClaim.gen177ApprovedAt = cActNow;
      aClaim.gen177ApproveNote = cNote || (afLabel + ' Payment Approved (Forwarded to Accounts Branch Check By)');
    } else if (cAct === 'ACCOUNTS_PREPARE') {
      if (!isCAccOff) return apiErr_(403, 'Only an appointed Accounts Branch Check By Officer can verify and edit claim/voucher details.');
      if (aClaim.status !== 'GEN177_APPROVED' && aClaim.status !== 'PAYMENT_PREPARED') {
        return apiErr_(400, afLabel + ' must be Pay Approved before Accounts Branch Check By.');
      }
      if (aClaim.originalTotalClaimedAmount === undefined) aClaim.originalTotalClaimedAmount = aClaim.totalClaimedAmount;
      var adjItemsRaw = Array.isArray(body.items) ? body.items : null;
      var adjOtRaw = Array.isArray(body.overtimeItems) ? body.overtimeItems : null;
      var anyEditedC = false;
      var changeNotesC = [];

      if (adjItemsRaw) {
        aClaim.items = aClaim.items.map(function (orig, idx) {
          var pt = adjItemsRaw[idx];
          if (!pt) return orig;
          var nAdjD = cleanStrGs_(pt.adjustedDate, 20);
          var validAdjD = /^\d{4}-\d{2}-\d{2}$/.test(nAdjD) ? nAdjD : undefined;
          var nAdjArr = cleanTimeStrGs_(pt.adjustedArrivalTime);
          var nAdjOut = cleanTimeStrGs_(pt.adjustedOutTime);
          var nAdjIn = cleanTimeStrGs_(pt.adjustedInTime);
          var nAdjEnd = cleanTimeStrGs_(pt.adjustedServiceEndTime);
          var nAdjHrs = pt.adjustedFieldHours !== undefined ? clampHoursGs_(pt.adjustedFieldHours) : orig.adjustedFieldHours;
          var nFare = pt.passedFareAmount !== undefined ? roundMoneyGs_(pt.passedFareAmount) : orig.passedFareAmount;
          var nSub = pt.passedSubsistenceAmount !== undefined ? roundMoneyGs_(pt.passedSubsistenceAmount) : orig.passedSubsistenceAmount;
          var nLod = pt.passedLodgingAmount !== undefined ? roundMoneyGs_(pt.passedLodgingAmount) : orig.passedLodgingAmount;
          var nOth = pt.passedOtherExpenses !== undefined ? roundMoneyGs_(pt.passedOtherExpenses) : orig.passedOtherExpenses;
          var hasBrk = pt.passedFareAmount !== undefined || pt.passedSubsistenceAmount !== undefined || pt.passedLodgingAmount !== undefined || pt.passedOtherExpenses !== undefined;
          var brkSum = roundMoneyGs_(
            (nFare !== undefined ? nFare : orig.fareAmount) +
            (nSub !== undefined ? nSub : orig.subsistenceAmount) +
            (nLod !== undefined ? nLod : orig.lodgingAmount) +
            (nOth !== undefined ? nOth : orig.otherExpenses)
          );
          var nPass = pt.passedAmount !== undefined ? roundMoneyGs_(pt.passedAmount) : (hasBrk ? brkSum : (orig.passedAmount !== undefined ? orig.passedAmount : orig.rowTotal));
          var nRem = cleanStrGs_(pt.accountsRemark, 200);
          if (validAdjD && validAdjD !== orig.dutyDate) { anyEditedC = true; changeNotesC.push('FD#' + (idx + 1) + ' Date ' + orig.dutyDate + '->' + validAdjD); }
          if (nAdjHrs !== undefined && nAdjHrs !== orig.fieldHours) { anyEditedC = true; changeNotesC.push('FD#' + (idx + 1) + ' Hrs ' + orig.fieldHours + 'h->' + nAdjHrs + 'h'); }
          if (nPass !== orig.rowTotal) { anyEditedC = true; changeNotesC.push('FD#' + (idx + 1) + ' Rs.' + orig.rowTotal.toFixed(2) + '->Rs.' + nPass.toFixed(2)); }
          return {
            fieldDutyId: orig.fieldDutyId, fieldDutyRef: orig.fieldDutyRef, dutyDate: orig.dutyDate,
            adjustedDate: (validAdjD && validAdjD !== orig.dutyDate) ? validAdjD : undefined,
            officeArrivalTime: orig.officeArrivalTime,
            adjustedArrivalTime: (nAdjArr && nAdjArr !== orig.officeArrivalTime) ? nAdjArr : undefined,
            outTime: orig.outTime,
            adjustedOutTime: (nAdjOut && nAdjOut !== orig.outTime) ? nAdjOut : undefined,
            inTime: orig.inTime,
            adjustedInTime: (nAdjIn && nAdjIn !== orig.inTime) ? nAdjIn : undefined,
            serviceEndTime: orig.serviceEndTime,
            adjustedServiceEndTime: (nAdjEnd && nAdjEnd !== orig.serviceEndTime) ? nAdjEnd : undefined,
            fieldHours: orig.fieldHours,
            adjustedFieldHours: (nAdjHrs !== undefined && nAdjHrs !== orig.fieldHours) ? nAdjHrs : undefined,
            fromPlace: orig.fromPlace, toPlace: orig.toPlace, purpose: orig.purpose, transportMode: orig.transportMode,
            distanceKm: orig.distanceKm, fareAmount: orig.fareAmount, subsistenceAmount: orig.subsistenceAmount,
            lodgingAmount: orig.lodgingAmount, otherExpenses: orig.otherExpenses, rowTotal: orig.rowTotal,
            passedFareAmount: nFare, passedSubsistenceAmount: nSub, passedLodgingAmount: nLod, passedOtherExpenses: nOth,
            passedAmount: nPass, accountsRemark: nRem || orig.accountsRemark, remarks: orig.remarks
          };
        });
      }

      if (adjOtRaw && Array.isArray(aClaim.overtimeItems)) {
        aClaim.overtimeItems = aClaim.overtimeItems.map(function (orig, idx) {
          var pt = adjOtRaw[idx];
          if (!pt) return orig;
          var nAdjD = cleanStrGs_(pt.adjustedDate, 20);
          var validAdjD = /^\d{4}-\d{2}-\d{2}$/.test(nAdjD) ? nAdjD : undefined;
          var nAdjIn = cleanTimeStrGs_(pt.adjustedInTime);
          var nAdjOut = cleanTimeStrGs_(pt.adjustedOutTime);
          var nAdjHrs = pt.adjustedHours !== undefined ? clampHoursGs_(pt.adjustedHours) : orig.adjustedHours;
          var nAdjRate = pt.adjustedHourlyRate !== undefined ? roundMoneyGs_(pt.adjustedHourlyRate) : orig.adjustedHourlyRate;
          var effH = nAdjHrs !== undefined ? nAdjHrs : orig.overtimeHours;
          var effR = nAdjRate !== undefined ? nAdjRate : orig.hourlyRate;
          var calcA = roundMoneyGs_(effH * effR);
          var nPass = pt.passedAmount !== undefined ? roundMoneyGs_(pt.passedAmount) : ((nAdjHrs !== undefined || nAdjRate !== undefined) && effR > 0 ? calcA : (orig.passedAmount !== undefined ? orig.passedAmount : orig.claimedAmount));
          var nRem = cleanStrGs_(pt.accountsRemark, 200);
          if (validAdjD && validAdjD !== orig.dutyDate) { anyEditedC = true; changeNotesC.push('OT#' + (idx + 1) + ' Date ' + orig.dutyDate + '->' + validAdjD); }
          if (nAdjHrs !== undefined && nAdjHrs !== orig.overtimeHours) { anyEditedC = true; changeNotesC.push('OT#' + (idx + 1) + ' Hrs ' + orig.overtimeHours + 'h->' + nAdjHrs + 'h'); }
          if (nPass !== orig.claimedAmount) { anyEditedC = true; changeNotesC.push('OT#' + (idx + 1) + ' Rs.' + orig.claimedAmount.toFixed(2) + '->Rs.' + nPass.toFixed(2)); }
          return {
            attendanceId: orig.attendanceId, dutyDate: orig.dutyDate,
            adjustedDate: (validAdjD && validAdjD !== orig.dutyDate) ? validAdjD : undefined,
            inTime: orig.inTime,
            adjustedInTime: (nAdjIn && nAdjIn !== orig.inTime) ? nAdjIn : undefined,
            outTime: orig.outTime,
            adjustedOutTime: (nAdjOut && nAdjOut !== orig.outTime) ? nAdjOut : undefined,
            overtimeHours: orig.overtimeHours,
            adjustedHours: (nAdjHrs !== undefined && nAdjHrs !== orig.overtimeHours) ? nAdjHrs : undefined,
            hourlyRate: orig.hourlyRate,
            adjustedHourlyRate: (nAdjRate !== undefined && nAdjRate !== orig.hourlyRate) ? nAdjRate : undefined,
            claimedAmount: orig.claimedAmount,
            passedAmount: nPass, purpose: orig.purpose, accountsRemark: nRem || orig.accountsRemark
          };
        });
      }

      var itPassSum = aClaim.items.reduce(function (s, it) { return s + roundMoneyGs_(it.passedAmount !== undefined ? it.passedAmount : it.rowTotal); }, 0);
      var otPassSum = (aClaim.overtimeItems || []).reduce(function (s, it) { return s + roundMoneyGs_(it.passedAmount !== undefined ? it.passedAmount : it.claimedAmount); }, 0);
      var defPass = roundMoneyGs_(itPassSum + otPassSum);
      var passAmt = body.passedAmount !== undefined ? roundMoneyGs_(body.passedAmount) : defPass;
      var dedAmt = roundMoneyGs_(body.deductionsAmount);
      var netAmt = Math.max(0, roundMoneyGs_(passAmt - dedAmt));
      if (passAmt !== aClaim.totalClaimedAmount || dedAmt > 0) anyEditedC = true;

      aClaim.voucherNo = cleanStrGs_(body.voucherNo, 60) || aClaim.voucherNo || ('G35A/' + aClaim.claimMonth.replace('-', '') + '/' + aClaim.refNumber.slice(-4));
      aClaim.voucherDate = /^\d{4}-\d{2}-\d{2}$/.test(cleanStrGs_(body.voucherDate, 20)) ? cleanStrGs_(body.voucherDate, 20) : cActNow.slice(0, 10);
      aClaim.voteHead = cleanStrGs_(body.voteHead, 120) || aClaim.voteHead || 'Travelling / Overtime Expenditure Head';
      aClaim.passedAmount = passAmt;
      aClaim.deductionsAmount = dedAmt;
      aClaim.netPayableAmount = netAmt;
      aClaim.voucherAdjusted = anyEditedC || Boolean(aClaim.voucherAdjusted);
      aClaim.adjustmentSummary = changeNotesC.length > 0 ? changeNotesC.join('; ') : (cleanStrGs_(body.adjustmentSummary, 300) || aClaim.adjustmentSummary);
      aClaim.accountsCheckById = actor.id;
      aClaim.accountsCheckByName = cActorLabel;
      aClaim.accountsCheckedAt = cActNow;
      aClaim.accountsCheckNote = cleanStrGs_(body.accountsCheckNote, 300) || cNote || ('Accounts Branch Checked & Verified (' + afLabel + ')');
      aClaim.paymentPreparedById = actor.id;
      aClaim.paymentPreparedByName = cActorLabel;
      aClaim.paymentPreparedAt = cActNow;
      aClaim.accountBranchNote = cleanStrGs_(body.accountBranchNote, 300) || cNote || 'Forwarded to Accountant Approve';
      aClaim.status = 'PAYMENT_PREPARED';
    } else if (cAct === 'PAY_APPROVE') {
      if (!isCAcct) return apiErr_(403, 'Only an appointed Accountant can grant final payment approval.');
      if (aClaim.status !== 'PAYMENT_PREPARED') return apiErr_(400, 'Accounts Branch Check By Officer must verify before Accountant Approval.');
      var finPay = aClaim.netPayableAmount !== undefined ? aClaim.netPayableAmount : (aClaim.passedAmount !== undefined ? aClaim.passedAmount : aClaim.totalClaimedAmount);
      aClaim.status = 'PAY_APPROVED';
      aClaim.payApprovedById = actor.id;
      aClaim.payApprovedByName = cActorLabel;
      aClaim.payApprovedAt = cActNow;
      aClaim.payApproveNote = cNote || 'Approved for Payment by Accountant';
      aClaim.paymentReadyNotifiedAt = cActNow;
      aClaim.paymentReadyMessage = 'ඔබගේ ' + (afType === 'GEN_35A' ? 'පොදු 35A' : 'පොදු 177') + ' (' + (aClaim.voucherNo || aClaim.refNumber) + ') ගෙවීම ගණකාධිකාරී විසින් අනුමත කර ඇති අතර ගෙවීම සඳහා සූදානම්ය — Rs. ' + Number(finPay).toFixed(2);
    } else if (cAct === 'RETURN') {
      if (!isCClaimOff && !isCFinOff && !isCPayAppOff && !isCAccOff && !isCAcct) {
        return apiErr_(403, 'Insufficient permissions to return this claim.');
      }
      if (cNote.length < 2) return apiErr_(400, 'Please specify a reason for returning the claim.');
      aClaim.status = 'RETURNED';
      aClaim.returnedBy = cActorLabel;
      aClaim.returnedAt = cActNow;
      aClaim.returnReason = cNote;
    } else {
      return apiErr_(400, 'Invalid General 177 / 35A action.');
    }

    aClaim.updatedAt = cActNow;
    var aCYm = {};
    aCYm[extractYear_(aClaim.claimMonth || aClaim.createdAt)] = true;
    saveGeneral177ForYears_(ss, aClaims, aCYm);
    appendAuditGs_(ss, actor, 'GENERAL_177_' + cAct, cAct + ' on ' + afType + ' ' + aClaim.refNumber + ' (' + aClaim.employeeName + ', Rs. ' + Number(aClaim.netPayableAmount !== undefined ? aClaim.netPayableAmount : aClaim.totalClaimedAmount).toFixed(2) + ')', aClaim.id);
    return apiOk_({ claim: aClaim });
  }

  // POST /api/general-177/:id/ack-payment-ready
  if (method === 'POST' && /^\/api\/general-177\/[^/]+\/ack-payment-ready$/.test(route)) {
    var ackCid = route.split('/')[3];
    var ackClaims = loadGeneral177FromSheets_(ss);
    var ackClaim = ackClaims.filter(function (c) { return c.id === ackCid; })[0];
    if (!ackClaim) return apiErr_(404, 'Claim not found.');
    if (ackClaim.userId !== actor.id && actor.role !== 'SUPER_ADMIN') {
      return apiErr_(403, 'Only the applicant can acknowledge this payment-ready notification.');
    }
    if (ackClaim.status !== 'PAY_APPROVED') {
      return apiErr_(400, 'Payment-ready notification is only available after Accountant approval.');
    }
    var ackCNow = new Date().toISOString();
    ackClaim.paymentReadyAckAt = ackCNow;
    ackClaim.updatedAt = ackCNow;
    var ackCYm = {};
    ackCYm[extractYear_(ackClaim.claimMonth || ackClaim.createdAt)] = true;
    saveGeneral177ForYears_(ss, ackClaims, ackCYm);
    appendAuditGs_(ss, actor, 'PAYMENT_READY_ACKNOWLEDGED', 'Applicant acknowledged Payment Ready alert for ' + ackClaim.refNumber, ackClaim.id);
    return apiOk_({ claim: ackClaim });
  }

  // --- Attendance, Fingerprint PDF Import, Late Cover, Missed Fingerprint & Overtime ---
  // GET /api/attendance
  if (method === 'GET' && route === '/api/attendance') {
    var allAtt = loadAttendanceFromSheets_(ss);
    var supAtt = {};
    users.forEach(function (u) { if (u.role === 'SUPER_ADMIN') supAtt[u.id] = true; });
    var attPool = actor.role === 'SUPER_ADMIN' ? allAtt : allAtt.filter(function (a) { return !supAtt[a.userId]; });
    var canSeeAllAtt =
      actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN' || actor.role === 'LEAVE_OFFICER' ||
      Boolean(actor.isClaimOfficer) || Boolean(actor.isAccountsBranchOfficer) ||
      Boolean(actor.isFinancialOfficer) || Boolean(actor.isPayApproveOfficer) || Boolean(actor.isAccountant);
    var visAtt = canSeeAllAtt ? attPool : attPool.filter(function (a) { return a.userId === actor.id || a.overtimeApproveOfficerId === actor.id; });
    var allAcks = loadMissedAcksFromSheets_(ss);
    var ackPool = actor.role === 'SUPER_ADMIN' ? allAcks : allAcks.filter(function (m) { return !supAtt[m.userId]; });
    var visAcks = canSeeAllAtt ? ackPool : ackPool.filter(function (m) { return m.userId === actor.id; });
    return apiOk_({ attendance: visAtt, missedAcks: visAcks });
  }

  // POST /api/attendance/ack-missed
  if (method === 'POST' && route === '/api/attendance/ack-missed') {
    var amDate = cleanStrGs_(body.date, 20);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(amDate)) return apiErr_(400, 'Valid date (YYYY-MM-DD) is required.');
    var amRecId = cleanStrGs_(body.recordId, 60) || undefined;
    var amReason = cleanStrGs_(body.reason, 250) || undefined;
    var amNow = new Date().toISOString();

    var allAttAm = loadAttendanceFromSheets_(ss);
    var matchRecAm = allAttAm.filter(function (a) {
      return (amRecId && a.id === amRecId && a.userId === actor.id) || (a.userId === actor.id && a.date === amDate);
    })[0];
    if (matchRecAm) {
      matchRecAm.missedAckAt = amNow;
      matchRecAm.missedAckBy = actor.fullName;
      matchRecAm.updatedAt = amNow;
      var amAttYm = {};
      amAttYm[extractYear_(matchRecAm.date)] = true;
      saveAttendanceForYears_(ss, allAttAm, amAttYm);
    }

    var allAcksAm = loadMissedAcksFromSheets_(ss);
    var existingAck = allAcksAm.filter(function (m) { return m.userId === actor.id && m.date === amDate; })[0];
    if (existingAck) {
      existingAck.acknowledgedAt = amNow;
      existingAck.acknowledgedBy = actor.fullName;
      if (amRecId) existingAck.recordId = amRecId;
      if (amReason) existingAck.reason = amReason;
    } else {
      existingAck = {
        id: 'fpack-' + randomHex_(4),
        userId: actor.id,
        date: amDate,
        recordId: (matchRecAm && matchRecAm.id) || amRecId,
        reason: amReason,
        acknowledgedAt: amNow,
        acknowledgedBy: actor.fullName
      };
      allAcksAm.unshift(existingAck);
    }
    var ackYm = {};
    ackYm[extractYear_(amDate)] = true;
    saveMissedAcksToSheets_(ss, allAcksAm, ackYm);
    appendAuditGs_(ss, actor, 'MISSED_FINGERPRINT_ACKNOWLEDGED', 'User ' + actor.fullName + ' ticked Seen on missed fingerprint reminder for ' + amDate, existingAck.recordId || existingAck.id);
    return apiOk_({ ok: true, ack: existingAck, record: matchRecAm || null });
  }

  // POST /api/attendance/import-pdf
  if (method === 'POST' && route === '/api/attendance/import-pdf') {
    if (!canManageAttendanceAndOtGs_(actor)) {
      return apiErr_(403, 'Only Leave Officer, Claim Officer, or Administrators can import Fingerprint PDFs.');
    }
    var impRows = Array.isArray(body.rows) ? body.rows : [];
    var bindFp = Boolean(body.bindFingerprintIds);
    if (impRows.length === 0 || impRows.length > 2000) {
      return apiErr_(400, 'Provide between 1 and 2,000 parsed fingerprint rows.');
    }

    var attListImp = loadAttendanceFromSheets_(ss);
    var fdListImp = loadFieldDutiesFromSheets_(ss);
    var holsImp = loadHolidaysFromSheets_(ss);
    var reqsImp = loadRequestsFromSheets_(ss);
    var impNow = new Date().toISOString();
    var impCount = 0;
    var updFdCount = 0;
    var unmatchedImp = [];
    var attImpYms = {};
    var fdImpYms = {};
    var usersDirtyImp = false;

    for (var ri = 0; ri < impRows.length; ri++) {
      var rawR = impRows[ri];
      if (!rawR || typeof rawR !== 'object') continue;
      var iDate = cleanStrGs_(rawR.date, 20);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iDate)) continue;
      var fpIdImp = cleanStrGs_(rawR.fingerprintId, 40);
      var stNameImp = cleanStrGs_(rawR.staffName, 120);
      var expUidImp = cleanStrGs_(rawR.userId, 60);

      var mUser = expUidImp
        ? users.filter(function (u) { return u.id === expUidImp && u.role !== 'SUPER_ADMIN'; })[0]
        : matchUserByFingerprintGs_(users, fpIdImp, stNameImp);
      if (!mUser) {
        unmatchedImp.push({ fingerprintId: fpIdImp || '—', staffName: stNameImp || 'Unknown', date: iDate });
        continue;
      }
      if (bindFp && fpIdImp && !mUser.fingerprintId) {
        mUser.fingerprintId = fpIdImp.toUpperCase();
        usersDirtyImp = true;
      }

      var rawP = Array.isArray(rawR.punches) ? rawR.punches : [];
      var punchSeen = {};
      var sortedPunches = [];
      for (var pi = 0; pi < rawP.length; pi++) {
        var ps = cleanStrGs_(rawP[pi], 10);
        if (parseTimeMinsGs_(ps) !== null && !punchSeen[ps]) {
          punchSeen[ps] = true;
          sortedPunches.push(ps);
        }
      }
      sortedPunches.sort(function (a, b) { return parseTimeMinsGs_(a) - parseTimeMinsGs_(b); });

      var iArr = cleanTimeStrGs_(rawR.officeArrivalTime) || sortedPunches[0] || '';
      var iEnd = cleanTimeStrGs_(rawR.serviceEndTime) || (sortedPunches.length >= 2 ? sortedPunches[sortedPunches.length - 1] : '');
      var iOut = cleanTimeStrGs_(rawR.outTime) || '';
      var iIn = cleanTimeStrGs_(rawR.inTime) || '';
      if (!iOut && sortedPunches.length >= 4) {
        iOut = sortedPunches[1];
        iIn = sortedPunches[2];
      } else if (!iOut && sortedPunches.length === 3) {
        iOut = sortedPunches[1];
      }

      var met = computeAttendanceMetricsGs_(iArr || undefined, iEnd || undefined, sortedPunches, '08:30', '16:15', iDate, holsImp);
      var hasNonFieldLeaveImp = reqsImp.some(function (lr) {
        return lr.userId === mUser.id &&
          (lr.status === 'PENDING' || lr.status === 'RECOMMENDED' || lr.status === 'APPROVED') &&
          lr.leaveType !== 'DUTY' &&
          lr.startDate <= iDate && lr.endDate >= iDate;
      });
      if (!iOut && !met.isOffDay && sortedPunches.length === 2 && !hasNonFieldLeaveImp) {
        var arrMImp = parseTimeMinsGs_(iArr);
        var endMImp = parseTimeMinsGs_(iEnd);
        if (arrMImp !== null && endMImp !== null && endMImp < 16 * 60 && (endMImp - arrMImp) >= 15) {
          iOut = iEnd;
        }
      }
      var exAtt = attListImp.filter(function (a) { return a.userId === mUser.id && a.date === iDate; })[0];
      if (exAtt) {
        if (!exAtt.isFinalLocked) {
          exAtt.fingerprintId = fpIdImp || exAtt.fingerprintId || mUser.fingerprintId;
          exAtt.officeArrivalTime = iArr || exAtt.officeArrivalTime;
          exAtt.serviceEndTime = iEnd || exAtt.serviceEndTime;
          exAtt.outTime = iOut || exAtt.outTime;
          exAtt.inTime = iIn || exAtt.inTime;
          exAtt.punches = sortedPunches.length > 0 ? sortedPunches : exAtt.punches;
          exAtt.source = 'FINGERPRINT_PDF';
          exAtt.lateMinutes = met.lateMinutes;
          exAtt.extraStayMinutes = met.extraStayMinutes;
          exAtt.lateCoverStatus = met.lateCoverStatus;
          exAtt.lateCoverMinutes = met.lateCoverMinutes;
          if (exAtt.overtimeStatus === 'NONE') exAtt.overtimeHours = met.overtimeHours;
          exAtt.missedFingerprintFlag = met.missedFingerprintFlag;
          exAtt.missedFingerprintType = met.missedFingerprintType;
          exAtt.updatedAt = impNow;
        }
      } else {
        attListImp.unshift({
          id: 'att-' + randomHex_(4),
          userId: mUser.id,
          employeeCode: mUser.employeeCode || '',
          fingerprintId: fpIdImp || mUser.fingerprintId || mUser.employeeCode,
          employeeName: mUser.fullName || '',
          designation: mUser.designation || '',
          division: mUser.division || '',
          date: iDate,
          officeArrivalTime: iArr || undefined,
          outTime: iOut || undefined,
          inTime: iIn || undefined,
          serviceEndTime: iEnd || undefined,
          punches: sortedPunches,
          source: 'FINGERPRINT_PDF',
          scheduledStartTime: met.isOffDay ? (iArr || '08:30') : '08:30',
          scheduledEndTime: met.isOffDay ? (iArr || '08:30') : '16:15',
          lateMinutes: met.lateMinutes,
          extraStayMinutes: met.extraStayMinutes,
          lateCoverStatus: met.lateCoverStatus,
          lateCoverMinutes: met.lateCoverMinutes,
          overtimeHours: met.overtimeHours,
          overtimePurpose: (met.isOffDay && met.overtimeHours > 0) ? 'Weekend / Holiday Overtime Duty (Fingerprint Auto)' : undefined,
          overtimeStatus: 'NONE',
          missedFingerprintFlag: met.missedFingerprintFlag,
          missedFingerprintType: met.missedFingerprintType,
          createdAt: impNow,
          updatedAt: impNow
        });
      }
      attImpYms[extractYear_(iDate)] = true;
      impCount += 1;

      fdListImp.forEach(function (fd) {
        if (fd.userId === mUser.id && fd.dutyDate === iDate) {
          var chg = false;
          if (iArr && !fd.officeArrivalTime) { fd.officeArrivalTime = iArr; chg = true; }
          if (iEnd && !fd.serviceEndTime) { fd.serviceEndTime = iEnd; chg = true; }
          if (iIn && !fd.inTime) { fd.inTime = iIn; chg = true; }
          if (chg) { fd.updatedAt = impNow; fdImpYms[extractYear_(fd.dutyDate)] = true; updFdCount += 1; }
        }
      });
    }

    if (usersDirtyImp) saveUsersAndYearlyBalances_(ss, users);
    if (Object.keys(attImpYms).length > 0) saveAttendanceForYears_(ss, attListImp, attImpYms);
    if (Object.keys(fdImpYms).length > 0) saveFieldDutiesForYears_(ss, fdListImp, fdImpYms);
    appendAuditGs_(ss, actor, 'FINGERPRINT_PDF_IMPORTED', 'Imported ' + impCount + ' fingerprint attendance record(s) (' + unmatchedImp.length + ' unmatched, ' + updFdCount + ' field duties auto-filled)');
    return apiOk_({ importedCount: impCount, updatedFieldDutyCount: updFdCount, unmatched: unmatchedImp }, 201);
  }

  // POST /api/attendance
  if (method === 'POST' && route === '/api/attendance') {
    if (!canManageAttendanceAndOtGs_(actor)) {
      return apiErr_(403, 'Only Leave Officer, Claim Officer, or Administrators can create attendance / OT records.');
    }
    var tgtUidA = cleanStrGs_(body.userId, 60) || actor.id;
    var tgtUserA = users.filter(function (u) { return u.id === tgtUidA; })[0];
    if (!tgtUserA) return apiErr_(404, 'Officer not found.');
    var aDate = cleanStrGs_(body.date, 20);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(aDate)) return apiErr_(400, 'Valid date (YYYY-MM-DD) is required.');
    var aArr = cleanStrGs_(body.officeArrivalTime, 10);
    var aOut = cleanStrGs_(body.outTime, 10);
    var aIn = cleanStrGs_(body.inTime, 10);
    var aEnd = cleanStrGs_(body.serviceEndTime, 10);
    if ((aArr && parseTimeMinsGs_(aArr) === null) || (aOut && parseTimeMinsGs_(aOut) === null) || (aIn && parseTimeMinsGs_(aIn) === null) || (aEnd && parseTimeMinsGs_(aEnd) === null)) {
      return apiErr_(400, 'All times must be in HH:MM format.');
    }

    var allAttP = loadAttendanceFromSheets_(ss);
    var holsP = loadHolidaysFromSheets_(ss);
    var exAttP = allAttP.filter(function (a) { return a.userId === tgtUserA.id && a.date === aDate; })[0];
    var metP = computeAttendanceMetricsGs_(aArr || undefined, aEnd || undefined, [], '08:30', '16:15', aDate, holsP);
    var aNowP = new Date().toISOString();
    var rawOtH = body.overtimeHours !== undefined ? roundMoneyGs_(body.overtimeHours) : metP.overtimeHours;
    var subOtP = Boolean(body.submitOvertime) && rawOtH > 0;
    var otAppIdP = cleanStrGs_(body.overtimeApproveOfficerId, 60);
    var otAppNameP = '';
    if (subOtP) {
      if (!otAppIdP) return apiErr_(400, 'Please select an Approving Officer before submitting Overtime.');
      if (otAppIdP === 'DS_SANCTION') {
        otAppNameP = 'Divisional Secretary (DS Sanction)';
      } else {
        var otApproverP = users.filter(function (u) { return u.id === otAppIdP && u.active; })[0];
        if (!otApproverP || (otApproverP.id === tgtUserA.id && actor.role !== 'SUPER_ADMIN')) return apiErr_(400, 'Select a valid Approving Officer for Overtime.');
        otAppIdP = otApproverP.id;
        otAppNameP = otApproverP.role === 'SUPER_ADMIN' ? 'Divisional Secretary (DS Sanction)' : (otApproverP.fullName + ' (' + otApproverP.designation + ')');
      }
    }
    var validLateS = ['ON_TIME', 'LATE_UNCOVERED', 'LATE_COVERED', 'SHORT_LEAVE', 'HALF_DAY', 'EXCUSED'];
    var reqLateS = cleanStrGs_(body.lateCoverStatus, 30);
    var aYmP = {};
    aYmP[extractYear_(aDate)] = true;

    if (exAttP) {
      exAttP.officeArrivalTime = aArr || undefined;
      exAttP.outTime = aOut || undefined;
      exAttP.inTime = aIn || undefined;
      exAttP.serviceEndTime = aEnd || undefined;
      exAttP.lateMinutes = metP.lateMinutes;
      exAttP.extraStayMinutes = metP.extraStayMinutes;
      exAttP.lateCoverStatus = validLateS.indexOf(reqLateS) >= 0 ? reqLateS : metP.lateCoverStatus;
      exAttP.lateCoverMinutes = body.lateCoverMinutes !== undefined ? Number(body.lateCoverMinutes) : metP.lateCoverMinutes;
      exAttP.lateCoverNote = cleanStrGs_(body.lateCoverNote, 250) || exAttP.lateCoverNote;
      exAttP.overtimeHours = rawOtH;
      exAttP.overtimeHourlyRate = body.overtimeHourlyRate !== undefined ? roundMoneyGs_(body.overtimeHourlyRate) : exAttP.overtimeHourlyRate;
      exAttP.overtimeAmount = exAttP.overtimeHourlyRate ? roundMoneyGs_(rawOtH * exAttP.overtimeHourlyRate) : exAttP.overtimeAmount;
      exAttP.overtimePurpose = cleanStrGs_(body.overtimePurpose, 250) || exAttP.overtimePurpose;
      if (subOtP) {
        exAttP.overtimeStatus = 'PENDING';
        exAttP.overtimeApproveOfficerId = otAppIdP;
        exAttP.overtimeApproveOfficerName = otAppNameP;
      }
      exAttP.missedFingerprintFlag = false;
      exAttP.missedFingerprintType = 'NONE';
      exAttP.missedFingerprintNote = cleanStrGs_(body.missedFingerprintNote, 250) || exAttP.missedFingerprintNote;
      exAttP.finalEditedBy = actor.fullName + ' (' + actor.designation + ')';
      exAttP.finalEditedAt = aNowP;
      exAttP.updatedAt = aNowP;
      saveAttendanceForYears_(ss, allAttP, aYmP);
      appendAuditGs_(ss, actor, 'ATTENDANCE_UPDATED_BY_LEAVE_OFFICER', 'Updated attendance for ' + tgtUserA.fullName + ' on ' + aDate, exAttP.id);
      return apiOk_({ record: exAttP });
    }

    var newAttRec = {
      id: 'att-' + randomHex_(4),
      userId: tgtUserA.id,
      employeeCode: tgtUserA.employeeCode || '',
      fingerprintId: tgtUserA.fingerprintId || tgtUserA.employeeCode,
      employeeName: tgtUserA.fullName || '',
      designation: tgtUserA.designation || '',
      division: tgtUserA.division || '',
      date: aDate,
      officeArrivalTime: aArr || undefined,
      outTime: aOut || undefined,
      inTime: aIn || undefined,
      serviceEndTime: aEnd || undefined,
      punches: [aArr, aOut, aIn, aEnd].filter(Boolean),
      source: 'LEAVE_OFFICER',
      scheduledStartTime: '08:30',
      scheduledEndTime: '16:15',
      lateMinutes: metP.lateMinutes,
      extraStayMinutes: metP.extraStayMinutes,
      lateCoverStatus: validLateS.indexOf(reqLateS) >= 0 ? reqLateS : metP.lateCoverStatus,
      lateCoverMinutes: body.lateCoverMinutes !== undefined ? Number(body.lateCoverMinutes) : metP.lateCoverMinutes,
      lateCoverNote: cleanStrGs_(body.lateCoverNote, 250) || undefined,
      overtimeHours: rawOtH,
      overtimeHourlyRate: body.overtimeHourlyRate ? roundMoneyGs_(body.overtimeHourlyRate) : undefined,
      overtimeAmount: body.overtimeHourlyRate ? roundMoneyGs_(rawOtH * roundMoneyGs_(body.overtimeHourlyRate)) : undefined,
      overtimePurpose: cleanStrGs_(body.overtimePurpose, 250) || undefined,
      overtimeStatus: subOtP ? 'PENDING' : 'NONE',
      overtimeApproveOfficerId: subOtP ? otAppIdP : undefined,
      overtimeApproveOfficerName: subOtP ? otAppNameP : undefined,
      missedFingerprintFlag: false,
      missedFingerprintType: 'NONE',
      missedFingerprintNote: cleanStrGs_(body.missedFingerprintNote, 250) || undefined,
      finalEditedBy: actor.fullName + ' (' + actor.designation + ')',
      finalEditedAt: aNowP,
      createdAt: aNowP,
      updatedAt: aNowP
    };
    allAttP.unshift(newAttRec);
    saveAttendanceForYears_(ss, allAttP, aYmP);
    appendAuditGs_(ss, actor, 'ATTENDANCE_ADDED_BY_LEAVE_OFFICER', 'Added attendance for ' + tgtUserA.fullName + ' on ' + aDate, newAttRec.id);
    return apiOk_({ record: newAttRec }, 201);
  }

  // PATCH /api/attendance/:id
  if (method === 'PATCH' && /^\/api\/attendance\/[^/]+$/.test(route)) {
    if (!canManageAttendanceAndOtGs_(actor)) {
      return apiErr_(403, 'Only Leave Officer, Claim Officer, or Administrators can edit attendance / OT records.');
    }
    var pAid = route.split('/')[3];
    var allAttEd = loadAttendanceFromSheets_(ss);
    var recEd = allAttEd.filter(function (a) { return a.id === pAid; })[0];
    if (!recEd) return apiErr_(404, 'Attendance record not found.');

    var nxArr = body.officeArrivalTime !== undefined ? cleanStrGs_(body.officeArrivalTime, 10) : (recEd.officeArrivalTime || '');
    var nxOut = body.outTime !== undefined ? cleanStrGs_(body.outTime, 10) : (recEd.outTime || '');
    var nxIn = body.inTime !== undefined ? cleanStrGs_(body.inTime, 10) : (recEd.inTime || '');
    var nxEnd = body.serviceEndTime !== undefined ? cleanStrGs_(body.serviceEndTime, 10) : (recEd.serviceEndTime || '');
    if ((nxArr && parseTimeMinsGs_(nxArr) === null) || (nxOut && parseTimeMinsGs_(nxOut) === null) || (nxIn && parseTimeMinsGs_(nxIn) === null) || (nxEnd && parseTimeMinsGs_(nxEnd) === null)) {
      return apiErr_(400, 'All times must be in HH:MM format.');
    }

    recEd.officeArrivalTime = nxArr || undefined;
    recEd.outTime = nxOut || undefined;
    recEd.inTime = nxIn || undefined;
    recEd.serviceEndTime = nxEnd || undefined;

    var holsEd = loadHolidaysFromSheets_(ss);
    var metEd = computeAttendanceMetricsGs_(recEd.officeArrivalTime, recEd.serviceEndTime, recEd.punches, '08:30', '16:15', recEd.date, holsEd);
    recEd.lateMinutes = metEd.lateMinutes;
    recEd.extraStayMinutes = metEd.extraStayMinutes;
    var validLateSEd = ['ON_TIME', 'LATE_UNCOVERED', 'LATE_COVERED', 'SHORT_LEAVE', 'HALF_DAY', 'EXCUSED'];
    recEd.lateCoverStatus = (body.lateCoverStatus && validLateSEd.indexOf(body.lateCoverStatus) >= 0) ? body.lateCoverStatus : metEd.lateCoverStatus;
    if (body.lateCoverMinutes !== undefined) recEd.lateCoverMinutes = Number(body.lateCoverMinutes) || 0;
    if (body.lateCoverNote !== undefined) recEd.lateCoverNote = cleanStrGs_(body.lateCoverNote, 250) || undefined;
    if (body.missedFingerprintNote !== undefined) {
      recEd.missedFingerprintNote = cleanStrGs_(body.missedFingerprintNote, 250) || undefined;
      if (recEd.officeArrivalTime && recEd.serviceEndTime) {
        recEd.missedFingerprintFlag = false;
        recEd.missedFingerprintType = 'NONE';
      }
    }
    if (body.overtimeHours !== undefined) recEd.overtimeHours = roundMoneyGs_(body.overtimeHours);
    if (body.overtimeHourlyRate !== undefined) recEd.overtimeHourlyRate = roundMoneyGs_(body.overtimeHourlyRate) || undefined;
    if (recEd.overtimeHourlyRate) recEd.overtimeAmount = roundMoneyGs_(recEd.overtimeHours * recEd.overtimeHourlyRate);
    if (body.overtimePurpose !== undefined) recEd.overtimePurpose = cleanStrGs_(body.overtimePurpose, 250) || undefined;

    if (body.submitOvertime && recEd.overtimeHours > 0) {
      var otAppIdEd = body.overtimeApproveOfficerId !== undefined
        ? cleanStrGs_(body.overtimeApproveOfficerId, 60)
        : (recEd.overtimeApproveOfficerId || '');
      if (!otAppIdEd) return apiErr_(400, 'Please select an Approving Officer before submitting Overtime.');
      if (otAppIdEd === 'DS_SANCTION') {
        recEd.overtimeApproveOfficerId = 'DS_SANCTION';
        recEd.overtimeApproveOfficerName = 'Divisional Secretary (DS Sanction)';
      } else {
        var otApproverEd = users.filter(function (u) { return u.id === otAppIdEd && u.active; })[0];
        if (!otApproverEd || (otApproverEd.id === recEd.userId && actor.role !== 'SUPER_ADMIN')) return apiErr_(400, 'Please select a valid Approving Officer for Overtime.');
        recEd.overtimeApproveOfficerId = otApproverEd.id;
        recEd.overtimeApproveOfficerName = otApproverEd.role === 'SUPER_ADMIN' ? 'Divisional Secretary (DS Sanction)' : (otApproverEd.fullName + ' (' + otApproverEd.designation + ')');
      }
      recEd.overtimeStatus = 'PENDING';
    }

    var edNow = new Date().toISOString();
    var edTag = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary' : (actor.fullName + ' (' + (actor.isClaimOfficer ? 'Claim Officer' : actor.designation) + ')');
    recEd.finalEditedBy = edTag;
    recEd.finalEditedAt = edNow;
    recEd.finalEditNote = cleanStrGs_(body.finalEditNote, 250) || ('Edited by ' + (actor.isClaimOfficer && actor.role !== 'LEAVE_OFFICER' ? 'Claim Officer' : 'Leave Officer'));
    if (typeof body.isFinalLocked === 'boolean') recEd.isFinalLocked = body.isFinalLocked;
    recEd.updatedAt = edNow;

    var edYm = {};
    edYm[extractYear_(recEd.date)] = true;
    saveAttendanceForYears_(ss, allAttEd, edYm);
    appendAuditGs_(ss, actor, 'ATTENDANCE_EDITED_BY_OFFICER', edTag + ' edited attendance/OT for ' + recEd.employeeName + ' (' + recEd.date + ')', recEd.id);
    return apiOk_({ record: recEd });
  }

  // DELETE /api/attendance/:id
  if (method === 'DELETE' && /^\/api\/attendance\/[^/]+$/.test(route)) {
    if (!canManageAttendanceAndOtGs_(actor)) {
      return apiErr_(403, 'Only Leave Officer, Claim Officer, or Administrators can delete attendance records.');
    }
    var delAid = route.split('/')[3];
    var allAttDel = loadAttendanceFromSheets_(ss);
    var delAttIdx = -1;
    for (var dai = 0; dai < allAttDel.length; dai++) {
      if (allAttDel[dai].id === delAid) { delAttIdx = dai; break; }
    }
    if (delAttIdx === -1) return apiErr_(404, 'Attendance record not found.');
    var delAttRec = allAttDel[delAttIdx];
    allAttDel.splice(delAttIdx, 1);
    var delAttYm = {};
    delAttYm[extractYear_(delAttRec.date)] = true;
    saveAttendanceForYears_(ss, allAttDel, delAttYm);
    appendAuditGs_(ss, actor, 'ATTENDANCE_DELETED_BY_LEAVE_OFFICER', 'Deleted attendance record for ' + delAttRec.employeeName + ' (' + delAttRec.date + ')', delAttRec.id);
    return apiOk_({ ok: true });
  }

  // POST /api/attendance/:id/overtime-action
  if (method === 'POST' && /^\/api\/attendance\/[^/]+\/overtime-action$/.test(route)) {
    var otAid = route.split('/')[3];
    var allAttOt = loadAttendanceFromSheets_(ss);
    var otRec = allAttOt.filter(function (a) { return a.id === otAid; })[0];
    if (!otRec) return apiErr_(404, 'Attendance record not found.');
    var canAppOt =
      actor.role === 'SUPER_ADMIN' || actor.role === 'SYSTEM_ADMIN' || actor.role === 'LEAVE_OFFICER' ||
      Boolean(actor.isClaimOfficer) || (otRec.overtimeApproveOfficerId && otRec.overtimeApproveOfficerId === actor.id);
    if (!canAppOt) return apiErr_(403, 'Insufficient permissions to approve or reject Overtime.');
    var otAct = body.action === 'APPROVE' ? 'APPROVED' : (body.action === 'REJECT' ? 'REJECTED' : null);
    if (!otAct) return apiErr_(400, 'Invalid action. Use APPROVE or REJECT.');
    var otNow = new Date().toISOString();
    otRec.overtimeStatus = otAct;
    otRec.overtimeApprovedBy = actor.role === 'SUPER_ADMIN' ? 'Divisional Secretary (Sanction)' : (actor.fullName + ' (' + actor.designation + ')');
    otRec.overtimeApprovedAt = otNow;
    otRec.overtimeApprovalNote = cleanStrGs_(body.note, 250) || (otAct === 'APPROVED' ? 'Overtime Approved' : 'Rejected');
    otRec.updatedAt = otNow;
    var otYm = {};
    otYm[extractYear_(otRec.date)] = true;
    saveAttendanceForYears_(ss, allAttOt, otYm);
    appendAuditGs_(ss, actor, 'OVERTIME_' + otAct, otAct + ' ' + otRec.overtimeHours + 'h overtime for ' + otRec.employeeName + ' on ' + otRec.date, otRec.id);
    return apiOk_({ record: otRec });
  }

  // Holidays
  if (method === 'GET' && route === '/api/holidays') {
    return apiOk_({ holidays: loadHolidaysFromSheets_(ss) });
  }
  if (method === 'POST' && route === '/api/holidays') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var hDate = cleanStrGs_(body.date, 20);
    var hName = cleanStrGs_(body.name, 140);
    var hNameSi = cleanStrGs_(body.nameSi, 140) || hName;
    var hCat = (body.category === 'POYA' || body.category === 'MERCANTILE') ? body.category : 'PUBLIC';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hDate) || !hName) return apiErr_(400, 'Valid date and name are required.');
    var curHols = loadHolidaysFromSheets_(ss);
    if (curHols.some(function (h) { return h.date === hDate; })) return apiErr_(409, 'Holiday already exists on this date.');
    var newHol = { id: 'hol-' + hDate + '-' + randomHex_(2), date: hDate, name: hName, nameSi: hNameSi, category: hCat };
    curHols.push(newHol);
    curHols.sort(function (a, b) { return a.date.localeCompare(b.date); });
    var hYm = {};
    hYm[extractYear_(hDate)] = true;
    saveHolidaysForYears_(ss, curHols, hYm);
    appendAuditGs_(ss, actor, 'HOLIDAY_ADDED', 'Added holiday ' + hDate + ': ' + hName, newHol.id);
    return apiOk_({ holiday: newHol }, 201);
  }
  if (method === 'DELETE' && route.indexOf('/api/holidays/') === 0) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var delHolId = route.slice('/api/holidays/'.length);
    var holList = loadHolidaysFromSheets_(ss);
    var foundHol = holList.filter(function (h) { return h.id === delHolId; })[0];
    if (!foundHol) return apiErr_(404, 'Holiday not found');
    var nextHols = holList.filter(function (h) { return h.id !== delHolId; });
    var dhYm = {};
    dhYm[extractYear_(foundHol.date)] = true;
    saveHolidaysForYears_(ss, nextHols, dhYm);
    appendAuditGs_(ss, actor, 'HOLIDAY_REMOVED', 'Removed holiday ' + delHolId, delHolId);
    return apiOk_({ ok: true });
  }

  // Rules
  if (method === 'GET' && route === '/api/rules') {
    return apiOk_({ rules: loadRulesFromSheets_(ss) });
  }
  if (method === 'PUT' && route === '/api/rules') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var prevRules = loadRulesFromSheets_(ss);
    var numR = function (v, fb, mn, mx) {
      return (typeof v === 'number' && !isNaN(v) && v >= mn && v <= mx) ? v : fb;
    };
    var nextRules = {
      casualEntitlementPermanent: numR(body.casualEntitlementPermanent, prevRules.casualEntitlementPermanent, 1, 60),
      casualEntitlementProbationMonthly: numR(body.casualEntitlementProbationMonthly, prevRules.casualEntitlementProbationMonthly, 0, 5),
      maxConsecutiveCasualDays: numR(body.maxConsecutiveCasualDays, prevRules.maxConsecutiveCasualDays, 1, 30),
      vacationEntitlementPermanent: numR(body.vacationEntitlementPermanent, prevRules.vacationEntitlementPermanent, 1, 60),
      vacationEntitlementMinor: numR(body.vacationEntitlementMinor, prevRules.vacationEntitlementMinor, 1, 60),
      vacationCarryForwardMax: numR(body.vacationCarryForwardMax, prevRules.vacationCarryForwardMax, 0, 120),
      medicalEntitlementFullPay: numR(body.medicalEntitlementFullPay, prevRules.medicalEntitlementFullPay, 1, 90),
      mcRequiredAfterDays: numR(body.mcRequiredAfterDays, prevRules.mcRequiredAfterDays, 0, 14),
      shortLeaveMaxPerMonth: numR(body.shortLeaveMaxPerMonth, prevRules.shortLeaveMaxPerMonth, 0, 10),
      shortLeaveMinutes: numR(body.shortLeaveMinutes, prevRules.shortLeaveMinutes, 15, 240),
      maternityLeaveDays: numR(body.maternityLeaveDays, prevRules.maternityLeaveDays, 1, 180),
      paternityLeaveDays: numR(body.paternityLeaveDays, prevRules.paternityLeaveDays, 0, 30),
      leaveOfficerApprovalCapDays: numR(body.leaveOfficerApprovalCapDays, prevRules.leaveOfficerApprovalCapDays, 1, 30),
      prajaFingerprintDayOfWeek: numR(body.prajaFingerprintDayOfWeek, prevRules.prajaFingerprintDayOfWeek || 1, 1, 5),
      circularReference: cleanStrGs_(body.circularReference, 200) || prevRules.circularReference
    };
    saveRulesToSheets_(ss, nextRules);
    appendAuditGs_(ss, actor, 'RULES_UPDATED', 'Updated circular parameters (' + nextRules.circularReference + ')');
    return apiOk_({ rules: nextRules });
  }

  // GET /api/audit (Super Admin strictly invisible to System Admin & Leave Officer)
  if (method === 'GET' && route === '/api/audit') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN', 'LEAVE_OFFICER'])) return apiErr_(403, 'Insufficient permissions.');
    var allAud = loadAuditLogsFromSheets_(ss);
    if (actor.role === 'SUPER_ADMIN') {
      return apiOk_({ auditLogs: allAud.slice(0, 400) });
    }
    var supUsers = users.filter(function (u) { return u.role === 'SUPER_ADMIN'; });
    var supIdMap = {};
    var supTokens = [];
    supUsers.forEach(function (u) {
      supIdMap[u.id] = true;
      [u.email, u.username, u.fullName].forEach(function (v) {
        if (v && String(v).trim().length >= 3) supTokens.push(String(v).toLowerCase());
      });
    });
    var allowedSet = { USER: true, SYSTEM_ADMIN: true, LEAVE_OFFICER: true };
    var filteredAud = allAud.filter(function (log) {
      if (!allowedSet[log.actorRole]) return false;
      if (supIdMap[log.actorId]) return false;
      if (log.targetId && supIdMap[log.targetId]) return false;
      if (log.action === 'SYSTEM_BOOTSTRAP') return false;
      var low = String(log.details || '').toLowerCase();
      if (low.indexOf('super_admin') >= 0 || low.indexOf('super admin') >= 0) return false;
      for (var ti = 0; ti < supTokens.length; ti++) {
        if (low.indexOf(supTokens[ti]) >= 0) return false;
      }
      return true;
    });
    return apiOk_({ auditLogs: filteredAud.slice(0, 400) });
  }

  // Serverless Apps Script Integration / Pull Helpers
  if (method === 'GET' && route === '/api/integrations/apps-script') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    return apiOk_({
      config: {
        webhookUrl: 'Connected directly (100% Serverless Google Apps Script)',
        hasSharedSecret: true,
        autoSyncOnMutation: true,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'SUCCESS',
        lastSyncMessage: 'Active Google Sheet: ' + ss.getName()
      }
    });
  }
  if (method === 'POST' && (route === '/api/integrations/apps-script/test' || route === '/api/integrations/apps-script/sync')) {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    return apiOk_({ ok: true, message: 'Connected directly to Google Sheet "' + ss.getName() + '"' });
  }
  if (method === 'POST' && route === '/api/integrations/apps-script/load') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var lReqs = loadRequestsFromSheets_(ss);
    var lHols = loadHolidaysFromSheets_(ss);
    var lAud = loadAuditLogsFromSheets_(ss);
    return apiOk_({
      ok: true,
      message: 'Reloaded ' + users.length + ' officers & ' + lReqs.length + ' leave records directly from "' + ss.getName() + '"',
      counts: { users: users.length, requests: lReqs.length, holidays: lHols.length, auditLogs: lAud.length }
    });
  }
  if (method === 'POST' && route === '/api/integrations/apps-script/pull-users') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN'])) return apiErr_(403, 'Insufficient permissions.');
    var pulledRows = pullStaffSheetRows_(ss);
    appendAuditGs_(ss, actor, 'APPS_SCRIPT_PULL_USERS', 'Pulled ' + pulledRows.length + ' staff rows from Google Sheet');
    return apiOk_({ ok: true, users: pulledRows, spreadsheetName: ss.getName() });
  }

  // GET /api/storage-status
  if (method === 'GET' && route === '/api/storage-status') {
    if (!requireRole(['SUPER_ADMIN', 'SYSTEM_ADMIN', 'LEAVE_OFFICER'])) {
      return apiErr_(403, 'Only Administrators or Leave Officers can inspect storage quota.');
    }
    return apiOk_({ storageStatus: computeStorageStatusGs_(ss) });
  }

  return apiErr_(404, 'Unsupported route: ' + method + ' ' + route);
}

/**
 * Health check endpoint (GET) — exposes no sensitive records.
 */
function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return jsonResponse_({
    ok: true,
    service: 'Matara DS Leave Management Serverless Backend',
    spreadsheetName: ss.getName(),
    timestamp: new Date().toISOString()
  });
}

/**
 * Unified Serverless API & Bridge Endpoint (POST)
 */
function doPost(e) {
  var data = null;
  var lock = null;
  var lockAcquired = false;

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Empty request body' });
    }

    data = JSON.parse(e.postData.contents);
    var isReadOnlyApi =
      data.action === 'API' &&
      String(data.method || 'GET').toUpperCase() === 'GET';

    // Skip global ScriptLock for read-only GET requests so concurrent users never queue behind each other
    if (!isReadOnlyApi) {
      lock = LockService.getScriptLock();
      lock.waitLock(15000);
      lockAcquired = true;
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureSchemaReady_(ss);

    // 100% Serverless Frontend API Mode (authenticated via per-user HMAC session tokens)
    if (data.action === 'API') {
      return handleServerlessApi_(ss, data);
    }

    // Node Server Bridge Mode (authenticated via Script Properties API_SECRET)
    var configuredSecret = getApiSecret_();
    if (!configuredSecret) {
      return jsonResponse_({ ok: false, error: 'API_SECRET not configured in Script Properties' });
    }
    if (!constantTimeEquals_(String(data.secret || ''), configuredSecret)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: invalid shared secret' });
    }

    var actorRole = String(data.actorRole || 'SERVER_SYNC').trim().toUpperCase();
    if (!ALLOWED_ROLES[actorRole]) {
      return jsonResponse_({ ok: false, error: 'Forbidden: invalid actor role' });
    }

    if (data.action === 'PING') {
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString()
      });
    }

    if (data.action === 'SYNC_SNAPSHOT' && data.snapshot) {
      var snap = data.snapshot;
      if (Array.isArray(snap.users)) saveUsersAndYearlyBalances_(ss, snap.users);
      if (Array.isArray(snap.requests)) {
        saveRequestsForYears_(ss, snap.requests, null);
        var existingAttRows = readTableAsObjects_(ensureSheet_(ss, SHEET_NAMES.ATTACHMENTS, HEADERS.ATTACHMENTS));
        var attById = {};
        existingAttRows.forEach(function (ar) {
          var rid = String(ar.RequestID || '').trim();
          if (rid && String(ar.DriveFileId || '').trim()) attById[rid] = true;
        });
        snap.requests.forEach(function (sr) {
          var srYr = extractYear_(sr.startDate || sr.createdAt);
          if (sr.dutyLetterDataUrl && !attById[sr.id]) {
            try {
              saveAttachmentToSheet_(ss, sr.id, sr.dutyLetterName || 'duty-letter', sr.dutyLetterMime, sr.dutyLetterSize, sr.dutyLetterDataUrl, srYr);
              attById[sr.id] = true;
            } catch (ignore) {}
          }
          if (sr.medicalLetterDataUrl && !attById['med:' + sr.id]) {
            try {
              saveAttachmentToSheet_(ss, 'med:' + sr.id, sr.medicalLetterName || 'doctor-letter', sr.medicalLetterMime, sr.medicalLetterSize, sr.medicalLetterDataUrl, srYr);
              attById['med:' + sr.id] = true;
            } catch (ignore) {}
          }
        });
      }
      if (Array.isArray(snap.fieldDuties)) saveFieldDutiesForYears_(ss, snap.fieldDuties, null);
      if (Array.isArray(snap.general177Claims)) saveGeneral177ForYears_(ss, snap.general177Claims, null);
      if (Array.isArray(snap.attendanceRecords)) saveAttendanceForYears_(ss, snap.attendanceRecords, null);
      if (Array.isArray(snap.missedFingerprintAcks)) saveMissedAcksToSheets_(ss, snap.missedFingerprintAcks, null);
      if (Array.isArray(snap.holidays)) saveHolidaysForYears_(ss, snap.holidays, null);
      if (snap.rules && typeof snap.rules === 'object') saveRulesToSheets_(ss, snap.rules);
      if (snap.catalogs && typeof snap.catalogs === 'object') saveCatalogsToSheets_(ss, snap.catalogs);

      if (Array.isArray(snap.auditLogs)) {
        var currentYear = String(new Date().getFullYear());
        var auditByYear = {};
        snap.auditLogs.slice(0, 2000).forEach(function (a) {
          var yr = extractYear_(a.timestamp, currentYear);
          if (!auditByYear[yr]) auditByYear[yr] = [];
          auditByYear[yr].push({
            ID: a.id || '', Timestamp: a.timestamp || '', ActorID: a.actorId || '',
            ActorName: a.actorName || '', ActorRole: a.actorRole || '',
            Action: a.action || '', TargetID: a.targetId || '', Details: a.details || ''
          });
        });
        clearYearlySheetsNotInMap_(ss, SHEET_NAMES.AUDIT_PREFIX, auditByYear);
        Object.keys(auditByYear).forEach(function (yr) {
          var audSheet = ensureSheet_(ss, SHEET_NAMES.AUDIT_PREFIX + yr, HEADERS.AUDIT);
          writeTableByHeaders_(audSheet, HEADERS.AUDIT, auditByYear[yr]);
        });
      }

      if (Array.isArray(snap.authCredentials)) {
        writeTableByHeaders_(ensureSheet_(ss, SHEET_NAMES.AUTH, HEADERS.AUTH), HEADERS.AUTH, snap.authCredentials.map(function (c) {
          return {
            UserID: c.userId || '',
            PasswordHash: c.passwordHash || '',
            PasswordSalt: c.passwordSalt || '',
            TokenVersion: toNum_(c.tokenVersion, 1)
          };
        }));
      }

      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString()
      });
    }

    if (data.action === 'LOAD_SNAPSHOT') {
      if (!ADMIN_ROLES[actorRole]) {
        return jsonResponse_({ ok: false, error: 'Forbidden: Admin role required to load snapshot' });
      }
      var authList = [];
      var authMapLoad = loadAuthMapFromSheets_(ss);
      Object.keys(authMapLoad).forEach(function (k) {
        if (authMapLoad[k].passwordHash && authMapLoad[k].passwordSalt) {
          authList.push(authMapLoad[k]);
        }
      });
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        loadedAt: new Date().toISOString(),
        snapshot: {
          users: loadUsersFromSheets_(ss),
          requests: loadRequestsFromSheets_(ss),
          fieldDuties: loadFieldDutiesFromSheets_(ss),
          general177Claims: loadGeneral177FromSheets_(ss),
          attendanceRecords: loadAttendanceFromSheets_(ss),
          missedFingerprintAcks: loadMissedAcksFromSheets_(ss),
          holidays: loadHolidaysFromSheets_(ss),
          rules: loadRulesFromSheets_(ss),
          catalogs: loadCatalogsFromSheets_(ss),
          auditLogs: loadAuditLogsFromSheets_(ss),
          authCredentials: authList
        }
      });
    }

    if (data.action === 'PULL_USERS') {
      if (!ADMIN_ROLES[actorRole] && actorRole !== 'SERVER_SYNC') {
        return jsonResponse_({ ok: false, error: 'Forbidden: Admin role required to pull users' });
      }
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        users: pullStaffSheetRows_(ss)
      });
    }

    if (data.action === 'GET_STORAGE_STATUS') {
      if (!ADMIN_ROLES[actorRole] && actorRole !== 'LEAVE_OFFICER') {
        return jsonResponse_({ ok: false, error: 'Forbidden: Admin or Leave Officer role required' });
      }
      return jsonResponse_({
        ok: true,
        storageStatus: computeStorageStatusGs_(ss)
      });
    }

    if (data.action === 'NOTIFY_DECISION' && data.notification) {
      var n = data.notification;
      if (n.recipientEmail) {
        MailApp.sendEmail({
          to: n.recipientEmail,
          subject: '[Matara DS Leave] ' + n.refNumber + ' — ' + n.status,
          body: 'Matara Divisional Secretariat — Paperless Leave Notification\n\n'
            + 'Reference: ' + n.refNumber + '\n'
            + 'Officer: ' + n.employeeName + '\n'
            + 'Leave Type: ' + n.leaveType + '\n'
            + 'Period: ' + n.startDate + ' to ' + n.endDate + ' (' + n.workingDays + ' working days)\n'
            + 'Status: ' + n.status + '\n'
            + 'Verification Code: ' + n.verificationCode + '\n'
            + (n.note ? 'Remarks: ' + n.note + '\n' : '')
        });
      }
      return jsonResponse_({ ok: true, notified: true });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  } finally {
    if (lockAcquired && lock) {
      try { lock.releaseLock(); } catch (ignore) {}
    }
  }
}

function decodeJwtPayloadGs_(idToken) {
  try {
    var parts = String(idToken || '').split('.');
    if (parts.length !== 3) return null;
    var payloadStr = base64UrlDecode_(parts[1]);
    return JSON.parse(payloadStr);
  } catch (e) {
    return null;
  }
}

function readFsStringFieldGs_(fields, key) {
  if (!fields || !fields[key]) return '';
  if (typeof fields[key].stringValue === 'string') return fields[key].stringValue.trim();
  return '';
}

function fetchFirestoreDocGs_(idToken, collectionName, docId) {
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(String(docId || ''))) return null;
  var url = 'https://firestore.googleapis.com/v1/projects/citric-lodge-xc43l/databases/ai-studio-0eb89725-d337-4320-97f6-bf1957a2a7de/documents/' +
    encodeURIComponent(collectionName) + '/' + encodeURIComponent(docId);
  try {
    var resp = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: { Authorization: 'Bearer ' + idToken },
      muteHttpExceptions: true
    });
    if (resp.getResponseCode() !== 200) return null;
    return JSON.parse(resp.getContentText() || '{}');
  } catch (e) {
    return null;
  }
}

function verifyFirebaseIdTokenGs_(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    return { ok: false, status: 400, error: 'Missing Firebase ID token.' };
  }
  var trimmed = idToken.trim();
  if (trimmed.length < 100 || trimmed.length > 8192 || trimmed.split('.').length !== 3) {
    return { ok: false, status: 400, error: 'Invalid Firebase ID token format.' };
  }

  var uid = '';
  var email = '';
  var emailVerified = false;
  var displayName = '';
  var verifiedViaAuthApi = false;

  var apiKey = String(PropertiesService.getScriptProperties().getProperty('FIREBASE_WEB_API_KEY') || '').trim();
  if (apiKey) {
    try {
      var resp = UrlFetchApp.fetch(
        'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(apiKey),
        {
          method: 'post',
          contentType: 'application/json',
          payload: JSON.stringify({ idToken: trimmed }),
          muteHttpExceptions: true
        }
      );
      var code = resp.getResponseCode();
      var data = JSON.parse(resp.getContentText() || '{}');
      if (code !== 200 || !data || !data.users || !data.users.length) {
        return { ok: false, status: 401, error: 'SSO_INVALID_TOKEN: Firebase ID token verification failed.' };
      }
      var fbUser = data.users[0];
      if (fbUser.disabled === true) {
        return { ok: false, status: 403, error: 'Firebase account is disabled.' };
      }
      uid = String(fbUser.localId || '').trim();
      email = String(fbUser.email || '').trim().toLowerCase();
      emailVerified = Boolean(fbUser.emailVerified);
      displayName = String(fbUser.displayName || '').trim();
      verifiedViaAuthApi = true;
    } catch (err) {
      return { ok: false, status: 502, error: 'SSO verification request failed: ' + (err && err.message ? err.message : String(err)) };
    }
  } else {
    var claims = decodeJwtPayloadGs_(trimmed);
    var nowSec = Math.floor(Date.now() / 1000);
    if (!claims || claims.aud !== 'citric-lodge-xc43l' ||
        claims.iss !== 'https://securetoken.google.com/citric-lodge-xc43l' ||
        !claims.sub || Number(claims.exp || 0) <= nowSec) {
      return { ok: false, status: 401, error: 'SSO_INVALID_TOKEN: Token claims invalid or expired.' };
    }
    uid = String(claims.sub || '').trim();
    email = String(claims.email || '').trim().toLowerCase();
    emailVerified = Boolean(claims.email_verified);
    displayName = String(claims.name || '').trim();
  }

  if (!email) {
    return { ok: false, status: 401, error: 'SSO_NO_EMAIL: Verified Firebase account has no email identifier.' };
  }
  var syntheticSuffix = '@nic.matarass.lk';
  var isSynthetic = email.length > syntheticSuffix.length && email.slice(-syntheticSuffix.length) === syntheticSuffix;
  var nic = isSynthetic ? email.slice(0, email.length - syntheticSuffix.length) : '';
  if (!isSynthetic && !emailVerified) {
    return { ok: false, status: 403, error: 'SSO_EMAIL_UNVERIFIED: Your email address must be verified before SSO login.' };
  }

  // Server-side Firestore verification (also cryptographically validates the Firebase ID token when API Key is unset)
  var isSuperAdmin = false;
  var staffProfile = null;

  var superDoc = fetchFirestoreDocGs_(trimmed, 'super_admins', uid);
  if (superDoc && superDoc.name) {
    isSuperAdmin = true;
  } else if (email === 'yureship@gmail.com' && emailVerified) {
    var bootstrapProbe = fetchFirestoreDocGs_(trimmed, 'system_settings', 'office_config') ||
      fetchFirestoreDocGs_(trimmed, 'system_settings', 'external_apps');
    if (bootstrapProbe && bootstrapProbe.name) {
      isSuperAdmin = true;
    }
  }

  var staffDoc = fetchFirestoreDocGs_(trimmed, 'staff', uid);
  if (staffDoc && staffDoc.fields) {
    var fsUid = readFsStringFieldGs_(staffDoc.fields, 'uid');
    if (!fsUid || fsUid === uid) {
      staffProfile = {
        uid: uid,
        email: readFsStringFieldGs_(staffDoc.fields, 'email').toLowerCase() || email,
        nic: readFsStringFieldGs_(staffDoc.fields, 'nic'),
        displayName: readFsStringFieldGs_(staffDoc.fields, 'displayName') || displayName,
        designation: readFsStringFieldGs_(staffDoc.fields, 'designation'),
        staffDivision: readFsStringFieldGs_(staffDoc.fields, 'staffDivision'),
        role: readFsStringFieldGs_(staffDoc.fields, 'role'),
        status: readFsStringFieldGs_(staffDoc.fields, 'status')
      };
    }
  }

  if (!verifiedViaAuthApi && !isSuperAdmin && (!staffProfile || staffProfile.status !== 'active')) {
    return {
      ok: false,
      status: 401,
      error: 'SSO_UNVERIFIED: Unable to verify active main portal staff profile. Ensure your account is active or set FIREBASE_WEB_API_KEY.'
    };
  }

  return {
    ok: true,
    uid: uid,
    email: email,
    nic: nic,
    emailVerified: emailVerified,
    displayName: displayName,
    isSuperAdmin: isSuperAdmin,
    staffProfile: staffProfile
  };
}
`;
