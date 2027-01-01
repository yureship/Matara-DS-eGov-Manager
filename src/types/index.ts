export type AppLanguage = 'si' | 'en' | 'ta';
export type ThemeMode = 'light' | 'dark';

export type SectionId =
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09'
  | '10'
  | '11'
  | '12'
  | '13'
  | '14'
  | '15'
  | '16'
  | '17'
  | '18'
  | '19'
  | '20'
  | '21'
  | '22'
  | '23'
  | '24'
  | '25'
  | '26'
  | '27'
  | (string & {});

export type BranchId =
  | 'B01'
  | 'B02'
  | 'B03'
  | 'B04'
  | 'B05'
  | 'B06'
  | 'B07'
  | 'B08'
  | 'B09';

export type WorkspaceSectionId = SectionId | BranchId;

export type SubSectionId = string; // e.g. 'main', '11a'..'11m', '12a'..'12d', '13a'..'13e', '14a'..'14j', '15a'..'15b', '16a'..'16b', or custom officer sub-sections

export type OfficeType = 'divisional' | 'district' | 'national';

export type StaffRole =
  | 'officer'
  | 'subject_officer'
  | 'records_officer'
  | 'section_head'
  | 'branch_staff_officer'
  | 'administrative_officer'
  | 'divisional_secretary'
  | 'assistant_ds'
  | 'district_secretary'
  | 'district_admin'
  | 'system_admin';

export type EffectiveRole = StaffRole | 'super_admin';
export type StaffStatus = 'pending' | 'active' | 'suspended';
export type AuthAccountType = 'google' | 'email' | 'nic_password';

export interface OfficerPermissions {
  canCreateBeneficiary: boolean;
  canEditBeneficiary: boolean;
  canDeleteBeneficiary: boolean;
  canManageWelfare: boolean;
  canSyncSheets: boolean;
  canExportData: boolean;
  canEditResourceProfile?: boolean;
  canCompileAdminReport?: boolean;
  canEditHrPlan?: boolean;
  canManageOfficeOps?: boolean;
  canEnterPostMail?: boolean;
  canHandleMaintenancePayments?: boolean;
  canApproveMaintenancePayments?: boolean;
  canManageHalls?: boolean;
  canManageHallPayments?: boolean;
  canManageTraining?: boolean;
}

export interface StaffMember extends OfficerPermissions {
  uid: string;
  email: string;
  nic?: string;
  authType?: AuthAccountType;
  displayName: string;
  designation: string;
  staffDivision?: string;
  officeId?: string;
  districtId?: string;
  officeType?: OfficeType;
  parentDistrictOfficeId?: string;
  photoURL?: string;
  role: StaffRole;
  assignedBranches?: BranchId[];
  assignedSections?: SectionId[];
  assignedSubSections?: SubSectionId[];
  customOfficerSubjects?: string[];
  adminReportChapters?: string[];
  hrPlanBranches?: string[];
  maintenanceCategories?: string[];
  status: StaffStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SuperAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  addedBy: string;
  createdAt?: unknown;
}

export type BeneficiaryGroup = 'disabled' | 'elderly' | 'both';
export type GenderOption = 'Male' | 'Female' | 'Other';

export interface Beneficiary {
  id: string;
  serialNo: string;
  fileNo: string;
  name: string;
  guardianName: string;
  address: string;
  gnDivision: string;
  disabilityStatus: string;
  beneficiaryGroup: BeneficiaryGroup;
  phone: string;
  nic: string;
  dob: string;
  gender: GenderOption;
  qrCode: string;
  rehabPlan: string;
  officeId?: string;
  districtId?: string;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WelfareCategory = 'allowance' | 'equipment' | 'housing_aid' | 'rehabilitation';
export type WelfareStatus = 'requested' | 'approved' | 'disbursed' | 'completed' | 'rejected';

export interface WelfareActivity {
  id: string;
  beneficiaryId: string;
  beneficiaryName: string;
  beneficiaryNic: string;
  serviceCategory: WelfareCategory;
  serviceTitle: string;
  amountOrQty: string;
  numericAmount: number;
  status: WelfareStatus;
  dateIssued: string;
  remarks: string;
  handledByUid: string;
  handledByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type VoluntaryOrgScope = 'ds' | 'district' | 'national' | 'foreign';
export type VoluntaryOrgStatus = 'active' | 'pending_renewal' | 'inactive';

export interface VoluntaryOrg {
  id: string;
  orgName: string;
  regNo: string;
  regDate: string;
  address: string;
  gnDivision: string;
  registrationScope: VoluntaryOrgScope;
  presidentInfo: string;
  secretaryInfo: string;
  treasurerInfo: string;
  auditReportStatus: string;
  actionPlanStatus: string;
  progressReportStatus: string;
  lastAgmDate: string;
  status: VoluntaryOrgStatus;
  handledByUid: string;
  handledByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DivisionProgramModule =
  | 'nutrition'
  | 'preschool'
  | 'preschool_breakfast'
  | 'guru_abhimani'
  | 'women_dev'
  | 'child_protection'
  | 'medical_destitute'
  | 'vocational_livelihood'
  | 'field_inspection';

export type DivisionProgramStatus = 'pending' | 'verified' | 'active' | 'completed' | 'referred';

export interface DivisionProgramRecord {
  id: string;
  programModule: DivisionProgramModule;
  referenceNo: string;
  beneficiaryOrEntityName: string;
  nicOrId: string;
  phone: string;
  gnDivision: string;
  programDetail: string;
  amountOrMetric: string;
  status: DivisionProgramStatus;
  recordDate: string;
  remarks: string;
  handledByUid: string;
  handledByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DynamicFieldType = 'text' | 'number' | 'date';

export interface SectionFieldDefinition {
  key: string;
  label: string;
  fieldType: DynamicFieldType;
  isCustom?: boolean;
}

export interface SectionSchema {
  id: string; // e.g. 'schema_11a' or 'schema_B01_main'
  sectionId: WorkspaceSectionId;
  subSectionId: SubSectionId;
  subSectionTitle?: string;
  sourceFileName?: string;
  isCustomSubSection?: boolean;
  createdByUid?: string;
  columns: SectionFieldDefinition[];
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export type SubjectRecordStatus = 'pending' | 'in_progress' | 'approved' | 'completed' | 'rejected';

export interface SubjectRecord {
  id: string;
  sectionId: WorkspaceSectionId;
  subSectionId: SubSectionId;
  referenceNo: string;
  titleOrName: string;
  nicOrRegNo: string;
  gnDivision: string;
  recordDate: string; // YYYY-MM-DD
  recordYear: string;
  recordMonth: string; // '01'..'12'
  numericValue: number;
  status: SubjectRecordStatus;
  remarks: string;
  dynamicFields: Record<string, string>;
  officeId?: string;
  districtId?: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByDesignation?: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ProgressStatus = 'not_started' | 'in_progress' | 'completed' | 'delayed';

export type ReportingPeriodScope = 'ANNUAL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface OfficerProgress {
  id: string;
  officerUid: string;
  officerName: string;
  officerDesignation: string;
  officerRole: string;
  sectionId: WorkspaceSectionId;
  subSectionId: SubSectionId;
  periodYear: string;
  periodMonth: string;
  periodType?: 'annual' | 'quarterly' | 'monthly';
  periodQuarter?: ReportingPeriodScope;
  taskTitle: string;
  targetCount: number;
  completedCount: number;
  progressPercent: number;
  status: ProgressStatus;
  remarks: string;
  recordDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole: EffectiveRole;
  actorTier: 'staff' | 'super_admin';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  officeId?: string;
  districtId?: string;
  createdAt?: unknown;
}

export interface SystemSetting {
  sectionId?: string;
  ownerEmail?: string;
  spreadsheetId: string;
  sheetTitle: string;
  appsScriptUrl: string;
  discoveredTabs?: string[];
  lastSyncedAt: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface ExternalAppsConfig {
  leaveAppUrl: string;
  leaveAppLabel?: string;
  personalFilesAppUrl: string;
  personalFilesAppLabel?: string;
  updatedByUid?: string;
  updatedAt?: unknown;
}

export interface OfficeBrandingConfig {
  appTitle: string;
  officeNameSi: string;
  officeNameEn: string;
  officeNameTa: string;
  districtName: string;
  provinceName: string;
  officeCode: string;
  defaultTempPassword: string;
  logoUrl?: string;
  defaultGnCount: number;
  updatedByUid?: string;
  updatedAt?: unknown;
}

export interface SheetColumnMapping {
  serialNo: number;
  fileNo: number;
  name: number;
  guardianName: number;
  address: number;
  disabilityStatus: number;
  phone: number;
  nic: number;
  dob: number;
  gender: number;
  qrCode: number;
  rehabPlan: number;
}

export type GovernanceModuleId =
  | 'resource_profile'
  | 'hr_plan_cadre'
  | 'hr_plan_3d_gap'
  | 'hr_plan_priority'
  | 'action_plan'
  | 'strategic_plan'
  | 'activity_plan'
  | 'procurement_plan'
  | 'post_mail'
  | 'inventory'
  | 'maintenance';

export type GovernancePlanStatus = 'draft' | 'submitted' | 'approved' | 'final';

export interface GovernancePlanRecord {
  id: string;
  moduleId: GovernanceModuleId;
  subCategory?: string;
  planYear: string; // e.g. '2025' or '2025-2029'
  periodScope?: ReportingPeriodScope;
  linkedSourceId?: string;
  linkedSourceTitle?: string;
  divisionName: string;
  titleOrItem: string;
  fields: Record<string, string>;
  status: GovernancePlanStatus;
  officeId?: string;
  districtId?: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByDesignation?: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AdminReportStatus = 'draft' | 'submitted' | 'returned' | 'compiled' | 'final';

export interface AdminReportAssignedOfficer {
  uid: string;
  name: string;
  subPart?: string;
}

export interface AdminReportImageItem {
  id: string;
  url: string;
  caption?: string;
  topic?: string;
}

export interface AdminReportBlock {
  id: string;
  kind: 'text' | 'table' | 'image_group';
  heading?: string;
  text?: string;
  columns?: SectionFieldDefinition[];
  rows?: Array<Record<string, string>>;
  topic?: string;
  images?: AdminReportImageItem[];
}

export interface AdminReportChapter {
  id: string; // e.g. `${reportYear}_${chapterNo}`
  reportYear: string;
  chapterNo: string; // '01'..'47'
  chapterTitle: string;
  divisionName: string;
  narrativeText: string;
  columns: SectionFieldDefinition[];
  rows: Array<Record<string, string>>;
  blocks?: AdminReportBlock[];
  images?: AdminReportImageItem[];
  status: AdminReportStatus;
  assignedUid?: string;
  assignedName?: string;
  assignedUids?: string[];
  assignedOfficers?: AdminReportAssignedOfficer[];
  submittedByUid?: string;
  submittedByName?: string;
  returnReason?: string;
  qrVerifyCode?: string;
  dsApprovedByUid?: string;
  dsApprovedByName?: string;
  dsApprovedByDesignation?: string;
  dsApprovedAt?: string;
  updatedByUid: string;
  updatedByName: string;
  updatedByDesignation?: string;
  finalApprovedBy?: string;
  officeId?: string;
  districtId?: string;
  updatedAt?: unknown;
}

export interface AdminReportChapterDef {
  chapterNo: string;
  titleSi: string;
  titleEn: string;
  titleTa: string;
  divisionName: string;
  groupLabelSi?: string;
  defaultColumns: SectionFieldDefinition[];
  starterNarrativeSi: string;
  starterRows: Array<Record<string, string>>;
  starterImages?: AdminReportImageItem[];
  starterBlocks?: AdminReportBlock[];
}

export interface OfficeDirectoryEntry {
  id: string;
  officeCode: string;
  officeType: OfficeType;
  districtId: string;
  provinceName: string;
  nameSi: string;
  nameEn: string;
  nameTa: string;
  parentDistrictOfficeId: string;
  gnDivisions: string[];
  defaultTempPassword: string;
  logoUrl?: string;
  status: 'active' | 'inactive';
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DistrictSubmissionType =
  | 'admin_report'
  | 'governance_plan'
  | 'resource_profile'
  | 'progress_summary';

export type DistrictSubmissionStatus =
  | 'submitted_to_district'
  | 'under_district_review'
  | 'district_accepted'
  | 'returned_for_revision';

export interface DistrictSubmissionRecord {
  id: string;
  officeId: string;
  officeName: string;
  districtId: string;
  parentDistrictOfficeId: string;
  submissionType: DistrictSubmissionType;
  referenceTitle: string;
  reportYear: string;
  periodScope: string;
  divisionName: string;
  payloadSummary: string;
  rowCount: number;
  payloadItems?: Array<Record<string, string>>;
  status: DistrictSubmissionStatus;
  submittedByUid: string;
  submittedByName: string;
  submittedByDesignation: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewRemarks?: string;
  qrVerifyCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LeaveEscalationStatus =
  | 'forwarded_to_district'
  | 'district_approved'
  | 'district_returned'
  | 'district_rejected';

export interface LeaveEscalationRecord {
  id: string;
  officeId: string;
  officeName: string;
  districtId: string;
  parentDistrictOfficeId: string;
  officerUid?: string;
  officerName: string;
  officerNic: string;
  officerDesignation: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  reason: string;
  dsRecommendationNote: string;
  recommendedByUid: string;
  recommendedByName: string;
  status: LeaveEscalationStatus;
  reviewedByUid?: string;
  reviewedByName?: string;
  districtRemarks?: string;
  qrVerifyCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type InterOfficeTransferCategory = 'staff' | 'official_file' | 'leave_balance';
export type InterOfficeTransferStatus = 'pending_acceptance' | 'accepted' | 'rejected';

export interface InterOfficeTransferRecord {
  id: string;
  transferCategory: InterOfficeTransferCategory;
  sourceOfficeId: string;
  sourceOfficeName: string;
  targetOfficeId: string;
  targetOfficeName: string;
  districtId: string;
  subjectName: string;
  referenceCode: string;
  details: string;
  status: InterOfficeTransferStatus;
  initiatedByUid: string;
  initiatedByName: string;
  actionedByUid?: string;
  actionedByName?: string;
  qrVerifyCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type QrDocumentType =
  | 'leave_advice'
  | 'podu_190'
  | 'general_177'
  | 'podu_35a'
  | 'field_duty'
  | 'monthly_diary'
  | 'letter_ao'
  | 'duty_approval'
  | 'admin_report'
  | 'governance_plan'
  | 'ofms_handover'
  | 'district_submission'
  | 'leave_escalation'
  | 'inter_office_transfer';

export interface QrVerificationRecord {
  id: string;
  verifyCode: string;
  officeId: string;
  officeName: string;
  districtId: string;
  docType: QrDocumentType;
  docRef: string;
  docTitle: string;
  subjectName: string;
  approvedByUid: string;
  approvedByName: string;
  approvedByDesignation: string;
  approvedAtIso: string;
  summaryNote: string;
  status: 'valid' | 'revoked';
  createdAt?: unknown;
}

export interface AppNotificationRecord {
  id: string;
  targetOfficeId: string;
  targetDistrictId: string;
  targetRole?: string;
  targetUid?: string;
  category: 'district_submission' | 'leave_escalation' | 'transfer' | 'qr_stamp' | 'system';
  titleSi: string;
  titleEn: string;
  messageSi: string;
  messageEn: string;
  linkView?: string;
  refId?: string;
  isRead: boolean;
  readByUids?: string[];
  createdByUid: string;
  createdByName: string;
  createdAt?: unknown;
}

export interface AiUsageQuotaRecord {
  id: string;
  officeId: string;
  dateKey: string;
  dailyCount: number;
  dailyLimit: number;
  updatedByUid: string;
  updatedAt?: unknown;
}

// --- 2027 Digital Transformation Suite ---

export type CitizenRequestStatus =
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'completed'
  | 'rejected';

export type CitizenServiceCategory =
  | 'certificate'
  | 'permit_license'
  | 'land_matter'
  | 'business_reg'
  | 'social_welfare'
  | 'general_inquiry';

export interface CitizenRequestRecord {
  id: string;
  refCode: string;
  officeId: string;
  districtId: string;
  serviceCategory: CitizenServiceCategory;
  serviceType: string;
  branchName: string;
  citizenName: string;
  nic: string;
  phone: string;
  address?: string;
  gramaNiladhariDiv?: string;
  description: string;
  status: CitizenRequestStatus;
  publicNote?: string;
  internalRemarks?: string;
  assignedOfficerUid?: string;
  assignedOfficerName?: string;
  submittedDate: string;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppointmentStatus = 'booked' | 'confirmed' | 'completed' | 'cancelled';

export interface ServiceAppointmentRecord {
  id: string;
  refCode: string;
  officeId: string;
  districtId: string;
  branchName: string;
  serviceType: string;
  citizenName: string;
  nic: string;
  phone: string;
  preferredDate: string;
  timeSlot: string;
  notes?: string;
  status: AppointmentStatus;
  publicNote?: string;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** PII-free public status mirror for tracking/QR verification without login. */
export interface CitizenStatusIndexRecord {
  id: string;
  refCode: string;
  officeId: string;
  districtId: string;
  entryType: 'request' | 'appointment';
  serviceType: string;
  branchName: string;
  status: CitizenRequestStatus | AppointmentStatus;
  publicNote?: string;
  submittedDate: string;
  appointmentSlot?: string;
  updatedAt?: unknown;
}

export type PaymentMethod = 'govpay' | 'lanka_qr' | 'bank_transfer' | 'cash';

export type PaymentFeeCategory =
  | 'certificate_fee'
  | 'business_reg'
  | 'land_fee'
  | 'permit_fee'
  | 'copies_other';

export type PaymentStatus = 'recorded' | 'verified' | 'disputed';

export interface DigitalPaymentRecord {
  id: string;
  paymentRef: string;
  officeId: string;
  districtId: string;
  feeCategory: PaymentFeeCategory;
  method: PaymentMethod;
  amountLkr: number;
  payerName: string;
  payerNic?: string;
  citizenRefNo?: string;
  branchName: string;
  receiptRef: string;
  paymentDate: string;
  status: PaymentStatus;
  remarks?: string;
  recordedByUid: string;
  recordedByName: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type A11yFontScale = 'sm' | 'md' | 'lg' | 'xl';

export interface AccessibilityPrefs {
  fontScale: A11yFontScale;
  highContrast: boolean;
  reduceMotion: boolean;
  underlineLinks: boolean;
}

// --- Hall Reservation Module Types ---
export type HallVisibility = 'public_and_official' | 'internal_only';
export type HallBookingType = 'public' | 'official';
export type HallTimeSlot = 'half_day_am' | 'half_day_pm' | 'full_day';
export type HallReservationStatus =
  | 'pending_approval'
  | 'approved_awaiting_payment'
  | 'slip_uploaded'
  | 'confirmed'
  | 'rejected'
  | 'cancelled';
export type HallPaymentMethod = 'bank_slip' | 'govpay' | 'waived';

export interface HallSpec {
  id: string;
  hallCode?: string;
  officeId: string;
  districtId: string;
  officeName: string;
  nameSi: string;
  nameEn: string;
  nameTa?: string;
  visibility: HallVisibility;
  capacity: number;
  halfDayRateLkr: number; // AC 4h
  fullDayRateLkr: number; // AC 8h
  overtimeHourlyLkr: number; // AC extra hour
  halfDayNoAcRateLkr?: number; // Non-AC 4h
  fullDayNoAcRateLkr?: number; // Non-AC 8h
  overtimeNoAcHourlyLkr?: number; // Non-AC extra hour
  projectorFeeLkr?: number;
  oilLampFeeLkr?: number;
  whiteboardFeeLkr?: number;
  govtDiscountPercent?: number; // Default 50% for govt institutions
  securityDepositLkr: number;
  locationDesc?: string;
  facilities?: string;
  bankInstructions?: string;
  govPayServiceCode?: string;
  assignedOfficerUid?: string;
  assignedOfficerName?: string;
  isActive: boolean;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HallReservationRecord {
  id: string;
  refCode: string;
  hallId: string;
  hallName: string;
  officeId: string;
  districtId: string;
  officeName: string;
  bookingType: HallBookingType;
  startDate: string;
  endDate: string;
  timeSlot: HallTimeSlot;
  eventTitle: string;
  applicantName: string;
  applicantNic: string;
  applicantPhone: string;
  applicantEmail?: string;
  applicantAddress?: string;
  organizationOrBranch?: string;
  expectedAttendees: number;
  purposeNotes?: string;
  feeWaived: boolean;
  hallFeeLkr: number;
  depositLkr: number;
  totalBilledLkr: number;
  paidAmountLkr: number;
  submittedAmountLkr?: number; // From hall_status_index before Subject Officer verification
  status: HallReservationStatus;
  paymentMethod?: HallPaymentMethod;
  govPayRef?: string;
  govPayBank?: string;
  slipRef?: string;
  slipUrl?: string;
  slipFileName?: string;
  paymentDate?: string;
  payerRemarks?: string;
  publicNote?: string;
  internalRemarks?: string;
  submittedDate: string;
  assignedOfficerUid?: string;
  assignedOfficerName?: string;
  submittedByUid?: string;
  approvedByUid?: string;
  approvedByName?: string;
  paymentVerifiedByUid?: string;
  paymentVerifiedByName?: string;
  updatedByUid?: string;
  updatedByName?: string;
  slotId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HallAvailabilitySlot {
  id: string;
  hallId: string;
  officeId: string;
  districtId: string;
  startDate: string;
  endDate: string;
  timeSlot: HallTimeSlot;
  bookingType: HallBookingType;
  status: HallReservationStatus;
  updatedAt?: unknown;
}

export interface HallStatusIndexRecord {
  id: string;
  refCode: string;
  slotId?: string;
  hallId: string;
  hallName: string;
  officeId: string;
  districtId: string;
  officeName: string;
  bookingType: HallBookingType;
  startDate: string;
  endDate: string;
  timeSlot: HallTimeSlot;
  feeWaived: boolean;
  hallFeeLkr: number;
  depositLkr: number;
  totalBilledLkr: number;
  paidAmountLkr: number;
  submittedAmountLkr?: number;
  status: HallReservationStatus;
  submittedDate: string;
  bankInstructions?: string;
  govPayServiceCode?: string;
  publicNote?: string;
  paymentMethod?: HallPaymentMethod;
  govPayRef?: string;
  govPayBank?: string;
  slipRef?: string;
  slipUrl?: string;
  slipFileName?: string;
  paymentDate?: string;
  payerRemarks?: string;
  updatedAt?: unknown;
}

export type CustomerFeedbackSource = 'public_portal' | 'tablet_kiosk' | 'excel_import' | 'internal_staff';

export interface CustomerFeedbackRecord {
  id: string;
  officeId: string;
  districtId: string;
  branchId: string;
  branchLabel: string;
  officerUid?: string;
  officerName?: string;
  officerDesignation?: string;
  visitCount: number;
  taskTitle: string;
  serviceQualityRating: number;
  staffBehaviorRating: number;
  citizenName: string;
  citizenPhone: string;
  comment?: string;
  source: CustomerFeedbackSource;
  createdDate: string;
  year: number;
  month: string;
  createdAt?: unknown;
}

export interface PublicBranchOfficerEntry {
  uid: string;
  name: string;
  designation: string;
  branchId: string;
}
