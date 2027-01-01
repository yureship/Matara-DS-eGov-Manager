export type UserRole = 'USER' | 'LEAVE_OFFICER' | 'SYSTEM_ADMIN' | 'SUPER_ADMIN';

export type AppointmentType =
  | 'PERMANENT'
  | 'PROBATION'
  | 'CONTRACT'
  | 'TEMPORARY'
  | 'MINOR_STAFF'
  | string;

export type WorkStationType = 'OFFICE' | 'GN_WASAM' | 'FIELD';

export type FingerprintPolicyMode = 'AUTO' | 'DAILY' | 'WEEKLY_DAY' | 'EXEMPT';

export type DivisionName = string;

export type LeaveType =
  | 'CASUAL'
  | 'VACATION'
  | 'MEDICAL'
  | 'SHORT'
  | 'HALF_DAY'
  | 'DUTY'
  | 'LIEU'
  | 'LAPSED'
  | 'NO_PAY'
  | 'HALF_PAY'
  | 'MATERNITY'
  | 'PATERNITY'
  | 'STUDY'
  | 'SPECIAL'
  | 'SPECIAL_DISABILITY'
  | string;

export type HalfDaySession = 'MORNING' | 'AFTERNOON';

export type HalfDayEdge = 'NONE' | 'START_AFTERNOON' | 'END_MORNING' | 'BOTH';

export type LeaveStatus =
  | 'PENDING'
  | 'RECOMMENDED'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'REVERSED';

export type LateCoverStatus = 'NONE' | 'COVERED_LATE' | 'PENDING' | 'EXEMPT' | 'SHORT_LEAVE' | 'HALF_DAY' | string;

export type ClaimFormType = 'GEN_177' | 'GEN_35A';

export type ClaimKind = 'FIELD_DUTY' | 'TRAVEL_SUBSISTENCE' | 'OVERTIME';

export type General177Status =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CHECKED'
  | 'PAY_RECOMMENDED'
  | 'GEN177_APPROVED'
  | 'PAYMENT_PREPARED'
  | 'PAY_APPROVED'
  | 'RETURNED'
  | 'REJECTED'
  | string;

export interface LeaveBalance {
  year: number;
  casualAllocated: number;
  casualUsed: number;
  vacationAllocated: number;
  vacationCarriedForward: number;
  vacationUsed: number;
  medicalAllocated: number;
  medicalUsed: number;
  dutyUsed: number;
  noPayUsed: number;
  specialUsed?: number;
  specialNote?: string;
  [key: string]: number | string | undefined;
}

export interface PastYearBalance {
  year: number;
  casualAllocated: number;
  casualUsed: number;
  vacationAllocated: number;
  vacationCarriedForward?: number;
  vacationUsed: number;
  medicalAllocated?: number;
  medicalUsed?: number;
  dutyUsed?: number;
  noPayUsed?: number;
  specialUsed?: number;
  specialNote?: string;
}

export interface StaffUser {
  id: string;
  employeeCode: string;
  fingerprintId?: string;
  nic?: string;
  username?: string;
  email: string;
  fullName: string;
  designation: string;
  division: DivisionName;
  gnDivision?: string;
  workStation?: WorkStationType;
  fingerprintPolicy?: FingerprintPolicyMode;
  fingerprintRequiredDay?: number;
  assignedDesignations?: string[];
  phone?: string;
  address?: string;
  avatarUrl?: string;
  role: UserRole;
  isClaimOfficer?: boolean;
  isAccountsBranchOfficer?: boolean;
  isFinancialOfficer?: boolean;
  isPayApproveOfficer?: boolean;
  isAccountant?: boolean;
  appointmentType: AppointmentType;
  appointmentDate?: string;
  active: boolean;
  mustChangePassword?: boolean;
  balance: LeaveBalance;
  pastBalances?: Record<string, PastYearBalance>;
  pastYearBalances?: Record<string, PastYearBalance>;
  specialNotes?: Record<string, string>;
  createdAt?: string;
}

export interface StaffDirectoryEntry {
  id: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  division: DivisionName;
  gnDivision?: string;
  workStation?: WorkStationType;
  fingerprintPolicy?: FingerprintPolicyMode;
  fingerprintRequiredDay?: number;
  role: UserRole;
  avatarUrl?: string;
  fingerprintId?: string;
  nic?: string;
  isClaimOfficer?: boolean;
  isAccountsBranchOfficer?: boolean;
  isFinancialOfficer?: boolean;
  isPayApproveOfficer?: boolean;
  isAccountant?: boolean;
}

export interface LeaveRequest {
  id: string;
  refNumber: string;
  userId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  division: DivisionName;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  returnToServiceDate?: string;
  workingDays: number;
  balanceImpact?: 'VACATION' | 'NO_PAY';
  lapsedSourceYear?: string;
  durationMonths?: number;
  durationDays?: number;
  halfDaySession?: HalfDaySession;
  halfDayEdge?: HalfDayEdge;
  shortLeaveSlot?: string;
  reason: string;
  addressDuringLeave?: string;
  contactPhone?: string;
  coveringOfficerId?: string;
  coveringOfficerName?: string;
  coveringStatus?: 'PENDING' | 'ACCEPTED' | 'DECLINED' | string;
  coveringAcceptedAt?: string;
  coveringAcceptedBy?: string;
  recommendOfficerId?: string;
  recommendOfficerName?: string;
  approveOfficerId?: string;
  approveOfficerName?: string;
  medicalCertRef?: string;
  medicalLetterName?: string;
  medicalLetterMime?: string;
  medicalLetterSize?: number;
  medicalLetterDataUrl?: string;
  hasMedicalLetter?: boolean;
  dutyLetterName?: string;
  dutyLetterMime?: string;
  dutyLetterSize?: number;
  dutyLetterDataUrl?: string;
  hasDutyLetter?: boolean;
  requiresMc?: boolean;
  requiresSuperAdmin?: boolean;
  status: LeaveStatus;
  recommendedBy?: string;
  recommendedAt?: string;
  recommendationNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  isManualEntry?: boolean;
  reversedAt?: string;
  reverseReason?: string;
  correctedAt?: string;
  correctedBy?: string;
  correctionNote?: string;
  verificationCode?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface FieldDutyEntry {
  id: string;
  refNumber: string;
  userId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  division: DivisionName;
  dutyDate: string;
  officeArrivalTime: string;
  outTime: string;
  inTime: string;
  serviceEndTime: string;
  fieldHours: number;
  distanceKm?: number;
  purpose: string;
  location: string;
  approveOfficerId?: string;
  approveOfficerName?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  approvedBy?: string;
  approvedAt?: string;
  approvalNote?: string;
  editedBy?: string;
  editedAt?: string;
  editNote?: string;
  checkedById?: string;
  checkedByName?: string;
  checkedAt?: string;
  checkNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface General177LineItem {
  id?: string;
  fieldDutyId?: string;
  fieldDutyRef?: string;
  date?: string;
  dutyDate: string;
  officeArrivalTime?: string;
  outTime?: string;
  inTime?: string;
  serviceEndTime?: string;
  fieldHours?: number;
  fromPlace?: string;
  toPlace?: string;
  from?: string;
  to?: string;
  departureTime?: string;
  arrivalTime?: string;
  purpose?: string;
  transportMode?: string;
  modeOfTravel?: string;
  distanceKm?: number;
  fareAmount?: number;
  subsistenceDays?: number;
  subsistenceAmount?: number;
  lodgingNights?: number;
  lodgingAmount?: number;
  otherExpenses?: number;
  rowTotal?: number;
  totalAmount?: number;
  claimedAmount?: number;
  passedAmount?: number;
  passedFareAmount?: number;
  passedSubsistenceAmount?: number;
  passedLodgingAmount?: number;
  passedOtherExpenses?: number;
  adjustedDate?: string;
  adjustedArrivalTime?: string;
  adjustedOutTime?: string;
  adjustedInTime?: string;
  adjustedServiceEndTime?: string;
  adjustedFieldHours?: number;
  accountsRemark?: string;
  note?: string;
}

export interface OvertimeLineItem {
  id?: string;
  date?: string;
  dutyDate?: string;
  fromTime?: string;
  toTime?: string;
  startTime?: string;
  endTime?: string;
  inTime?: string;
  outTime?: string;
  officeArrivalTime?: string;
  serviceEndTime?: string;
  normalEndTime?: string;
  hours?: number;
  overtimeHours?: number;
  rate?: number;
  hourlyRate?: number;
  amount?: number;
  claimedAmount?: number;
  passedAmount?: number;
  passedHours?: number;
  adjustedHours?: number;
  adjustedDate?: string;
  adjustedFromTime?: string;
  adjustedToTime?: string;
  adjustedInTime?: string;
  adjustedOutTime?: string;
  adjustedHourlyRate?: number;
  purpose?: string;
  source?: string;
  attendanceId?: string;
  accountsRemark?: string;
  note?: string;
}

export interface General177Claim {
  id: string;
  refNumber: string;
  formType?: ClaimFormType;
  claimKind?: ClaimKind;
  userId: string;
  employeeCode: string;
  nic?: string;
  employeeName: string;
  designation: string;
  division: DivisionName;
  claimMonth: string;
  headquarters?: string;
  salaryScale?: string;
  basicSalary?: number;
  combinedAllowanceRate?: number;
  overtimeHourlyRate?: number;
  vehicleType?: string;
  vehicleRegNo?: string;
  mileageRate?: number;
  voteHead?: string;
  items: General177LineItem[];
  overtimeItems?: OvertimeLineItem[];
  totalDistanceKm: number;
  totalFareAmount: number;
  totalSubsistenceAmount: number;
  totalLodgingAmount: number;
  totalOtherExpenses: number;
  totalOvertimeHours?: number;
  totalOvertimeAmount?: number;
  totalClaimedAmount: number;
  originalTotalClaimedAmount?: number;
  declarationNote?: string;
  status: General177Status;
  submittedAt?: string;
  checkedById?: string;
  checkedByName?: string;
  checkedAt?: string;
  checkedNote?: string;
  payRecommendedById?: string;
  payRecommendedByName?: string;
  payRecommendedAt?: string;
  payRecommendNote?: string;
  gen177ApprovedById?: string;
  gen177ApprovedByName?: string;
  gen177ApprovedAt?: string;
  gen177ApproveNote?: string;
  paymentPreparedById?: string;
  paymentPreparedByName?: string;
  paymentPreparedAt?: string;
  accountsCheckById?: string;
  accountsCheckByName?: string;
  accountsCheckedAt?: string;
  accountsCheckNote?: string;
  voucherNo?: string;
  voucherDate?: string;
  voucherAdjusted?: boolean;
  adjustmentSummary?: string;
  passedAmount?: number;
  deductionsAmount?: number;
  netPayableAmount?: number;
  accountBranchNote?: string;
  payApprovedById?: string;
  payApprovedByName?: string;
  payApprovedAt?: string;
  payApproveNote?: string;
  paymentReadyNotifiedAt?: string;
  paymentReadyMessage?: string;
  paymentReadyAckAt?: string;
  returnedBy?: string;
  returnedAt?: string;
  returnReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  employeeCode: string;
  fingerprintId?: string;
  employeeName: string;
  designation: string;
  division: DivisionName;
  date: string;
  officeArrivalTime: string;
  outTime: string;
  inTime: string;
  serviceEndTime: string;
  punches?: string[];
  source?: string;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  lateMinutes: number;
  extraStayMinutes: number;
  lateCoverStatus: LateCoverStatus;
  lateCoverMinutes?: number;
  lateCoverNote?: string;
  overtimeHours: number;
  overtimeHourlyRate?: number;
  overtimeAmount?: number;
  overtimePurpose?: string;
  overtimeStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  overtimeApproveOfficerId?: string;
  overtimeApproveOfficerName?: string;
  overtimeApprovedBy?: string;
  overtimeApprovedAt?: string;
  overtimeApprovalNote?: string;
  missedFingerprintFlag?: boolean;
  missedFingerprintType?: string;
  missedFingerprintNote?: string;
  missedAckAt?: string;
  missedAckBy?: string;
  userEditedAt?: string;
  userEditedBy?: string;
  finalEditedBy?: string;
  finalEditedAt?: string;
  finalEditNote?: string;
  isFinalLocked?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MissedFingerprintAck {
  id: string;
  userId: string;
  date: string;
  recordId?: string;
  reason?: string;
  acknowledgedAt: string;
  acknowledgedBy?: string;
}

export interface HolidayEntry {
  id: string;
  date: string;
  name: string;
  nameSi?: string;
  nameTa?: string;
  category: 'POYA' | 'PUBLIC' | 'SPECIAL' | 'BANK' | string;
}

export interface CircularRules {
  casualEntitlementPermanent: number;
  casualEntitlementProbationMonthly: number;
  maxConsecutiveCasualDays: number;
  vacationEntitlementPermanent: number;
  vacationEntitlementMinor: number;
  vacationCarryForwardMax: number;
  medicalEntitlementFullPay: number;
  mcRequiredAfterDays: number;
  shortLeaveMaxPerMonth: number;
  shortLeaveMinutes: number;
  maternityLeaveDays: number;
  paternityLeaveDays: number;
  leaveOfficerApprovalCapDays: number;
  prajaFingerprintDayOfWeek?: number;
  circularReference: string;
  [key: string]: number | string | undefined;
}

export interface OrgCatalogs {
  divisions: string[];
  designations: string[];
  gnDivisions: string[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | string;
  action: string;
  targetId?: string;
  details: string;
}

export interface AppsScriptConfig {
  webhookUrl: string;
  hasSharedSecret: boolean;
  autoSyncOnMutation: boolean;
  lastSyncAt?: string;
  lastSyncStatus?: 'SUCCESS' | 'ERROR' | 'PENDING' | string;
  lastSyncMessage?: string;
}

export interface StorageQuotaStatus {
  usedBytes: number;
  limitBytes: number;
  remainingBytes: number;
  attachmentsCount: number;
  attachmentsBytes: number;
  lowStorageAlert?: boolean;
  note?: string;
  driveUsedBytes?: number;
  driveLimitBytes?: number;
  drivePercentUsed?: number;
  attachmentsTotalBytes?: number;
  sheetRowsTotal?: number;
  sheetCellsUsed?: number;
  sheetCellLimit?: number;
  sheetPercentUsed?: number;
  attachmentsStorageMode?: 'GOOGLE_DRIVE' | 'LEGACY_SHEET_CHUNKS' | string;
  attachmentsFolderUrl?: string;
  spreadsheetUrl?: string;
  spreadsheetName?: string;
  availableYears: string[];
  yearlyBreakdown: Array<{
    year: string;
    requests?: number;
    leaveRequests?: number;
    fieldDuties?: number;
    claims?: number;
    attendance?: number;
    auditLogs?: number;
    holidays?: number;
    [key: string]: string | number | undefined;
  }>;
  checkedAt?: string;
  alertLevel?: 'OK' | 'WARNING' | 'CRITICAL' | string;
}

export type TranslationDictionary = Record<
  string,
  {
    en: string;
    si: string;
    ta: string;
  }
>;
