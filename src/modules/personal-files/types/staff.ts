export const STAFF_REGISTER_HEADERS = [
  'STAFF_ID',
  'DESIGNATION',
  'FULL_NAME',
  'PERSONAL_FILE_NO',
  'APPOINTMENT_NO',
  'APPOINTMENT_DATE',
  'DATE_OF_BIRTH',
  'OFFICE_JOIN_DATE',
  'NIC_NO',
  'ADDRESS',
  'PHONE_NO',
  'DIVISION',
  'EMPLOYMENT_STATUS',
  'REMARKS',
  'සමත් වූ කඩඉම් විභාගය',
  'වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය',
  'FULL_NAME_TAMIL',
  'FULL_NAME_ENGLISH',
  'ADDRESS_TAMIL',
  'ADDRESS_ENGLISH',
  'EMPLOYMENT_STATUS_TAMIL',
  'EMPLOYMENT_STATUS_ENGLISH',
  'EXAM_TAMIL',
  'EXAM_ENGLISH',
  'REMARKS_TAMIL',
  'REMARKS_ENGLISH',
  'DIVISION_TAMIL',
  'DIVISION_ENGLISH',
  'WHATSAPP_NO',
  'LAST_INCREMENT_DATE',
  'GRADE_III_APPOINTMENT_DATE',
  'GRADE_III_EB_PASS_DATE',
  'SECOND_LANGUAGE_DATE',
  'PROBATION_FROM',
  'PROBATION_TO',
  'POST_CONFIRMATION_DATE',
  'GRADE_II_APPOINTMENT_DATE',
  'GRADE_II_EB_PASS_DATE',
  'GRADE_I_APPOINTMENT_DATE',
  'GRADE_I_EB_PASS_DATE',
  'SUPRA_GRADE_APPOINTMENT_DATE',
  'PREVIOUS_PUBLIC_SERVICE_POSTS_JSON',
  'EDUCATION_QUALIFICATIONS_JSON',
  'PREVIOUS_WORKPLACES_JSON',
  'FAMILY_INFORMATION_JSON',
] as const;

export type StaffColumnKey = (typeof STAFF_REGISTER_HEADERS)[number];

export type StaffRecord = Record<StaffColumnKey, string> & Record<string, string>;

export type RoleType =
  | 'SUPER_ADMIN'
  | 'SYSTEM_ADMIN'
  | 'ADMIN_VIEWER'
  | 'SECTION_HEAD'
  | 'SUBJECT_OFFICER'
  | 'OFFICER';

export type TrilingualLang = 'si' | 'ta' | 'en';

export interface PreviousPostItem {
  id: string;
  post: string;
  department: string;
  grade: string;
  fromDate: string;
  toDate: string;
  remarks: string;
  [key: string]: unknown;
}

export interface EducationQualificationItem {
  id: string;
  qualification: string;
  institution: string;
  year: string;
  gradeOrResult: string;
  stream: string;
  [key: string]: unknown;
}

export interface PreviousWorkplaceItem {
  id: string;
  workplace: string;
  designation: string;
  fromDate: string;
  toDate: string;
  duration: string;
  [key: string]: unknown;
}

export interface FamilyMemberItem {
  id: string;
  name: string;
  relationship: string;
  nicOrDob: string;
  occupation: string;
  contactNo: string;
  dependent: string;
  [key: string]: unknown;
}

export interface UserAccount {
  nicNo: string;
  staffId: string;
  fullName: string;
  fullNameEnglish?: string;
  designation: string;
  division: string;
  roles: RoleType[];
  assignedDesignations: string[];
  mustChangePassword: boolean;
  isActive: boolean;
  lastLoginAt?: string;
}

export interface AuthSession {
  token: string;
  user: UserAccount;
  mode: 'gas' | 'firestore' | 'sandbox';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorNic: string;
  actorName: string;
  action: string;
  targetNic?: string;
  details: string;
}

export type HrAlertSeverity = 'overdue' | 'upcoming' | 'info';

export type HrAlertCategory =
  | 'increment'
  | 'retirement'
  | 'probation'
  | 'eb_exam'
  | 'second_language';

export interface HrAlertItem {
  id: string;
  staffId: string;
  nicNo: string;
  fullName: string;
  designation: string;
  category: HrAlertCategory;
  severity: HrAlertSeverity;
  title: string;
  dueDate: string;
  daysDelta: number;
  detail: string;
}

export interface SystemStatusInfo {
  initialized: boolean;
  mode: 'gas' | 'firestore' | 'sandbox';
  gasUrl: string;
  totalStaffCount: number;
  gasVersion?: string;
}

export interface StaffDocumentLink {
  id: string;
  nicNo: string;
  title: string;
  category: 'Appointment' | 'EB Certificate' | 'Birth / NIC' | 'Promotion' | 'Service Minute' | 'Other';
  driveUrl: string;
  addedBy: string;
  addedAt: string;
}

export interface SubjectOfficerContact {
  nicNo: string;
  staffId: string;
  fullName: string;
  fullNameEnglish?: string;
  fullNameTamil?: string;
  designation: string;
  division?: string;
  phoneNo: string;
  whatsappNo: string;
}

