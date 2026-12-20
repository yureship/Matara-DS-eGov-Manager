import * as XLSX from 'xlsx';
import { getDefaultPastYearBalance, getPastYearsList, matchesAssignedDesignation } from './leaveRules.ts';
import type {
  AttendanceRecord,
  CircularRules,
  FieldDutyEntry,
  General177Claim,
  HolidayEntry,
  LeaveRequest,
  StaffUser,
} from '../types/leave.ts';

export interface FullLeaveBackupParams {
  users: StaffUser[];
  requests: LeaveRequest[];
  holidays: HolidayEntry[];
  rules: CircularRules;
  exportedBy?: string;
  userId?: string;
}

export interface FullLeaveBackupResult {
  fileName: string;
  officerCount: number;
  requestCount: number;
  pastRowsCount: number;
}

export interface BackupStatusRecord {
  month: string;
  downloadedAt: string;
  fileName?: string;
}

export function getBackupMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getBackupDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getBackupStorageKey(userId: string): string {
  return `matara_ds_last_backup_${userId || 'leave_office'}`;
}

function getDismissStorageKey(userId: string): string {
  return `matara_ds_backup_dismissed_${userId || 'leave_office'}`;
}

export function getLastBackupInfo(userId: string): BackupStatusRecord | null {
  try {
    const raw = localStorage.getItem(getBackupStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BackupStatusRecord;
    if (parsed && typeof parsed.month === 'string') return parsed;
    return null;
  } catch {
    return null;
  }
}

export function isBackupDismissedToday(userId: string): boolean {
  try {
    return localStorage.getItem(getDismissStorageKey(userId)) === getBackupDayKey();
  } catch {
    return false;
  }
}

export function dismissBackupReminderToday(userId: string): void {
  try {
    localStorage.setItem(getDismissStorageKey(userId), getBackupDayKey());
    window.dispatchEvent(new CustomEvent('matara-backup-recorded'));
  } catch {
    // ignore storage quota errors
  }
}

function autoFitColumns(rows: Record<string, unknown>[], minWidth = 12, maxWidth = 42): { wch: number }[] {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    let best = key.length;
    for (const row of rows) {
      const val = row[key];
      const len = val === null || val === undefined ? 0 : String(val).length;
      if (len > best) best = len;
    }
    return { wch: Math.min(maxWidth, Math.max(minWidth, best + 2)) };
  });
}

export function downloadFullLeaveBackupXlsx({
  users,
  requests,
  holidays,
  rules,
  exportedBy,
  userId,
}: FullLeaveBackupParams): FullLeaveBackupResult {
  const currentYear = new Date().getFullYear();
  const pastYears = getPastYearsList(currentYear, 5).slice().reverse();
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentYrStr = String(currentYear);

  // Sheet 1: All Staff & Current Year Leave Balances
  const staffRows = users.map((u) => {
    const b = u.balance;
    const casualRem = Math.max(0, Number(b.casualAllocated || 0) - Number(b.casualUsed || 0));
    const vacTotal = Number(b.vacationAllocated || 0) + Number(b.vacationCarriedForward || 0);
    const vacRem = Math.max(0, vacTotal - Number(b.vacationUsed || 0));
    const medRem = Math.max(0, Number(b.medicalAllocated || 0) - Number(b.medicalUsed || 0));

    return {
      'Staff ID': u.employeeCode || '',
      NIC: u.nic || '',
      'Full Name': u.fullName || '',
      Designation: u.designation || '',
      Division: u.division || '',
      'GN Division': u.gnDivision || '',
      Role: u.role || 'USER',
      'Appointment Type': u.appointmentType || '',
      'Appointment Date': u.appointmentDate || '',
      Active: u.active !== false ? 'Yes' : 'Inactive',
      Year: b.year || currentYear,
      'Casual Allocated': Number(b.casualAllocated || 0),
      'Casual Used': Number(b.casualUsed || 0),
      'Casual Remaining': casualRem,
      'Vacation Allocated': Number(b.vacationAllocated || 0),
      'Vacation Carried Forward': Number(b.vacationCarriedForward || 0),
      'Vacation Used': Number(b.vacationUsed || 0),
      'Vacation Remaining': vacRem,
      'Medical Allocated': Number(b.medicalAllocated || 0),
      'Medical Used': Number(b.medicalUsed || 0),
      'Medical Remaining': medRem,
      'Duty Leave Used': Number(b.dutyUsed || 0),
      'No-Pay Used': Number(b.noPayUsed || 0),
      'Special Leave Used': Number(b.specialUsed || 0),
      [`Special Note (${currentYrStr})`]: u.specialNotes?.[currentYrStr] || '',
      Email: u.email || '',
      Phone: u.phone || '',
      Address: u.address || '',
    };
  });

  // Sheet 2: Past 5 Years Leave Summary for Every Officer
  const pastYearRows: Record<string, unknown>[] = [];
  for (const u of users) {
    for (const yr of pastYears) {
      const yrKey = String(yr);
      const recorded = u.pastBalances?.[yrKey];
      const bal = recorded || getDefaultPastYearBalance(yr, u.appointmentType, rules);
      const casualRem = Math.max(0, Number(bal.casualAllocated || 0) - Number(bal.casualUsed || 0));
      const vacRem = Math.max(0, Number(bal.vacationAllocated || 0) - Number(bal.vacationUsed || 0));

      pastYearRows.push({
        'Staff ID': u.employeeCode || '',
        NIC: u.nic || '',
        'Full Name': u.fullName || '',
        Designation: u.designation || '',
        Division: u.division || '',
        Year: yr,
        'Record Source': recorded ? 'Recorded' : 'Default Entitlement',
        'Casual Allocated': Number(bal.casualAllocated || 0),
        'Casual Used': Number(bal.casualUsed || 0),
        'Casual Remaining': casualRem,
        'Vacation Allocated': Number(bal.vacationAllocated || 0),
        'Vacation Used': Number(bal.vacationUsed || 0),
        'Vacation Remaining': vacRem,
        'Podu 190 Note': u.specialNotes?.[yrKey] || '',
      });
    }
  }

  // Sheet 3: All Leave Requests & Approval Trail
  const requestRows = requests.map((r) => ({
    'Ref Number': r.refNumber || '',
    'Staff ID': r.employeeCode || '',
    'Officer Name': r.employeeName || '',
    Designation: r.designation || '',
    Division: r.division || '',
    'Leave Type': r.leaveType || '',
    'Start Date': r.startDate || '',
    'End Date (Last Leave Day)': r.endDate || '',
    'Return To Service Date': r.returnToServiceDate || '',
    'Working Days': Number(r.workingDays || 0),
    'Duration Months': r.durationMonths ?? '',
    'Duration Days': r.durationDays ?? '',
    'Balance Impact': r.balanceImpact || '',
    'Lapsed Source Year': r.lapsedSourceYear || '',
    Status: r.status || '',
    'Covering Officer': r.coveringOfficerName || '',
    'Covering Status': r.coveringOfficerId ? r.coveringStatus || 'PENDING' : 'N/A',
    'Covering Accepted At': r.coveringAcceptedAt || '',
    'Recommending Officer': r.recommendOfficerName || '',
    'Recommended By': r.recommendedBy || '',
    'Recommended At': r.recommendedAt || '',
    'Recommendation Note': r.recommendationNote || '',
    'Approving Officer': r.approveOfficerName || '',
    'Reviewed By': r.reviewedBy || '',
    'Reviewed At': r.reviewedAt || '',
    'Review Note': r.reviewNote || '',
    'Medical Cert Ref': r.medicalCertRef || '',
    Reason: r.reason || '',
    'Address During Leave': r.addressDuringLeave || '',
    'Contact Phone': r.contactPhone || '',
    'Manual Entry': r.isManualEntry ? 'Yes' : 'No',
    'Corrected At': r.correctedAt || '',
    'Correction Note': r.correctionNote || '',
    'Reversed At': r.reversedAt || '',
    'Reverse Reason': r.reverseReason || '',
    'Verification Code': r.verificationCode || '',
    'Created At': r.createdAt || '',
  }));

  // Sheet 4: Holidays & Circular Rules Metadata
  const holidayRows = holidays.map((h) => ({
    Date: h.date || '',
    'Holiday Name (EN)': h.name || '',
    'Holiday Name (SI)': h.nameSi || '',
    Category: h.category || '',
  }));

  const rulesSummaryRows = [
    { Setting: 'Backup Generated At', Value: new Date().toISOString() },
    { Setting: 'Backup Generated By', Value: exportedBy || 'Leave Office / Admin' },
    { Setting: 'Total Staff Included', Value: String(users.length) },
    { Setting: 'Total Leave Requests Included', Value: String(requests.length) },
    { Setting: 'Circular Reference', Value: rules.circularReference },
    { Setting: 'Casual Entitlement (Permanent)', Value: String(rules.casualEntitlementPermanent) },
    { Setting: 'Max Consecutive Casual Days', Value: String(rules.maxConsecutiveCasualDays) },
    { Setting: 'Vacation Entitlement (Permanent)', Value: String(rules.vacationEntitlementPermanent) },
    { Setting: 'Vacation Entitlement (Minor)', Value: String(rules.vacationEntitlementMinor) },
    { Setting: 'Vacation Carry Forward Max', Value: String(rules.vacationCarryForwardMax) },
    { Setting: 'Medical Full Pay Entitlement', Value: String(rules.medicalEntitlementFullPay) },
    { Setting: 'MC Required After Days', Value: String(rules.mcRequiredAfterDays) },
    { Setting: 'Short Leave Max Per Month', Value: String(rules.shortLeaveMaxPerMonth) },
    { Setting: 'Short Leave Minutes', Value: String(rules.shortLeaveMinutes) },
    { Setting: 'Maternity Leave Days', Value: String(rules.maternityLeaveDays) },
    { Setting: 'Paternity Leave Days', Value: String(rules.paternityLeaveDays) },
    { Setting: 'Leave Officer Approval Cap Days', Value: String(rules.leaveOfficerApprovalCapDays) },
  ];

  const wb = XLSX.utils.book_new();

  const wsStaff = staffRows.length
    ? XLSX.utils.json_to_sheet(staffRows)
    : XLSX.utils.aoa_to_sheet([['Staff ID', 'NIC', 'Full Name', 'Designation', 'Division']]);
  if (staffRows.length) wsStaff['!cols'] = autoFitColumns(staffRows);
  XLSX.utils.book_append_sheet(wb, wsStaff, 'Officers_Current_Balances');

  const wsPast = pastYearRows.length
    ? XLSX.utils.json_to_sheet(pastYearRows)
    : XLSX.utils.aoa_to_sheet([['Staff ID', 'Full Name', 'Year', 'Casual Used', 'Vacation Used']]);
  if (pastYearRows.length) wsPast['!cols'] = autoFitColumns(pastYearRows);
  XLSX.utils.book_append_sheet(wb, wsPast, 'Past_5_Years_Leave');

  const wsRequests = requestRows.length
    ? XLSX.utils.json_to_sheet(requestRows)
    : XLSX.utils.aoa_to_sheet([['Ref Number', 'Staff ID', 'Officer Name', 'Leave Type', 'Start Date', 'End Date', 'Status']]);
  if (requestRows.length) wsRequests['!cols'] = autoFitColumns(requestRows);
  XLSX.utils.book_append_sheet(wb, wsRequests, 'All_Leave_Requests');

  const wsHolidays = holidayRows.length
    ? XLSX.utils.json_to_sheet(holidayRows)
    : XLSX.utils.aoa_to_sheet([['Date', 'Holiday Name (EN)', 'Holiday Name (SI)', 'Category']]);
  if (holidayRows.length) wsHolidays['!cols'] = autoFitColumns(holidayRows);
  XLSX.utils.book_append_sheet(wb, wsHolidays, 'Gazette_Holidays');

  const wsMeta = XLSX.utils.json_to_sheet(rulesSummaryRows);
  wsMeta['!cols'] = autoFitColumns(rulesSummaryRows, 16, 64);
  XLSX.utils.book_append_sheet(wb, wsMeta, 'Backup_Info_&_Rules');

  const fileName = `Matara_DS_Full_Leave_Backup_${todayIso}.xlsx`;
  XLSX.writeFile(wb, fileName);

  try {
    const rec: BackupStatusRecord = {
      month: getBackupMonthKey(),
      downloadedAt: new Date().toISOString(),
      fileName,
    };
    localStorage.setItem(getBackupStorageKey(userId || 'leave_office'), JSON.stringify(rec));
    window.dispatchEvent(new CustomEvent('matara-backup-recorded'));
  } catch {
    // ignore storage quota errors
  }

  return {
    fileName,
    officerCount: users.length,
    requestCount: requests.length,
    pastRowsCount: pastYearRows.length,
  };
}

// --- Monthly Subject Officer Payment Backup (Gen 177, Gen 35A, Field Duty & Overtime) ---

export function getPreviousMonthKey(date: Date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  const y = prev.getFullYear();
  const m = String(prev.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function isPaymentSubjectOfficer(user: StaffUser | null | undefined): boolean {
  if (!user) return false;
  return (
    user.role === 'LEAVE_OFFICER' ||
    Boolean(user.isClaimOfficer) ||
    Boolean(user.isFinancialOfficer) ||
    Boolean(user.isPayApproveOfficer) ||
    Boolean(user.isAccountsBranchOfficer) ||
    Boolean(user.isAccountant)
  );
}

function getPaymentBackupStorageKey(userId: string): string {
  return `matara_ds_last_payment_backup_${userId || 'subject_officer'}`;
}

function getPaymentDismissStorageKey(userId: string): string {
  return `matara_ds_payment_backup_dismissed_${userId || 'subject_officer'}`;
}

export function getLastPaymentBackupInfo(userId: string): BackupStatusRecord | null {
  try {
    const raw = localStorage.getItem(getPaymentBackupStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BackupStatusRecord;
    if (parsed && typeof parsed.month === 'string') return parsed;
    return null;
  } catch {
    return null;
  }
}

export function isPaymentBackupDismissedToday(userId: string): boolean {
  try {
    return localStorage.getItem(getPaymentDismissStorageKey(userId)) === getBackupDayKey();
  } catch {
    return false;
  }
}

export function dismissPaymentBackupReminderToday(userId: string): void {
  try {
    localStorage.setItem(getPaymentDismissStorageKey(userId), getBackupDayKey());
    window.dispatchEvent(new CustomEvent('matara-payment-backup-recorded'));
  } catch {
    // ignore storage errors
  }
}

export interface MonthlyPaymentsBackupParams {
  currentUser: StaffUser;
  targetMonth?: string; // YYYY-MM, defaults to previous month
  users: StaffUser[];
  claims: General177Claim[];
  fieldDuties: FieldDutyEntry[];
  attendanceRecords: AttendanceRecord[];
}

export interface MonthlyPaymentsBackupResult {
  fileName: string;
  targetMonth: string;
  claimCount: number;
  officerCount: number;
  totalNetPayable: number;
}

export function downloadMonthlyPaymentsBackupXlsx({
  currentUser,
  targetMonth,
  users,
  claims,
  fieldDuties,
  attendanceRecords,
}: MonthlyPaymentsBackupParams): MonthlyPaymentsBackupResult {
  const prevMonthKey = getPreviousMonthKey();
  const monthKey = targetMonth && /^\d{4}-\d{2}$/.test(targetMonth) ? targetMonth : prevMonthKey;

  // Scope: if LEAVE_OFFICER has assignedDesignations, filter strictly to officers matching those designations.
  // Otherwise (Claim / Pay Recommend / Pay Approve / Accounts 35A / Accountant / All-Scope Leave Officer), include all non-super-admin staff.
  const hasDesignationScope =
    currentUser.role === 'LEAVE_OFFICER' &&
    Array.isArray(currentUser.assignedDesignations) &&
    currentUser.assignedDesignations.length > 0;

  const isInOfficerScope = (designation: string): boolean => {
    if (!hasDesignationScope) return true;
    return matchesAssignedDesignation(currentUser, designation);
  };

  const scopedClaims = claims
    .filter((c) => c.claimMonth === monthKey && isInOfficerScope(c.designation))
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  const scopedFieldDuties = fieldDuties
    .filter((fd) => fd.dutyDate.startsWith(monthKey) && isInOfficerScope(fd.designation))
    .sort((a, b) => a.dutyDate.localeCompare(b.dutyDate));

  const scopedOvertime = attendanceRecords
    .filter((a) => a.date.startsWith(monthKey) && Number(a.overtimeHours || 0) > 0 && isInOfficerScope(a.designation))
    .sort((a, b) => a.date.localeCompare(b.date));

  const claimRows = scopedClaims.map((c) => ({
    'Form Type': c.formType === 'GEN_35A' || c.claimKind === 'OVERTIME' ? 'General 35A' : 'General 177',
    'Gen 177 / 35A Ref': c.refNumber,
    '35A Voucher No': c.voucherNo || '',
    'Voucher Date': c.voucherDate || '',
    'Vote Head': c.voteHead || '',
    Month: c.claimMonth,
    'Staff ID': c.employeeCode || '',
    'NIC': c.nic || '',
    'Officer Name': c.employeeName,
    Designation: c.designation,
    Division: c.division,
    'Claim Kind': c.claimKind || 'FIELD_DUTY',
    'FD Items': c.items.length,
    'Total Distance (km)': Number(c.totalDistanceKm || 0),
    'Travelling Total (Rs.)': Number(
      (c.totalFareAmount || 0) +
        (c.totalSubsistenceAmount || 0) +
        (c.totalLodgingAmount || 0) +
        (c.totalOtherExpenses || 0)
    ),
    'OT Hours': Number(c.totalOvertimeHours || 0),
    'OT Amount (Rs.)': Number(c.totalOvertimeAmount || 0),
    'Original Claimed (Rs.)': Number(c.originalTotalClaimedAmount ?? c.totalClaimedAmount ?? 0),
    'Passed Gross (Rs.)': Number(c.passedAmount ?? c.totalClaimedAmount ?? 0),
    'Deductions (Rs.)': Number(c.deductionsAmount || 0),
    'Net Payable 35A (Rs.)': Number(c.netPayableAmount ?? c.passedAmount ?? c.totalClaimedAmount ?? 0),
    Status: c.status,
    '1. Check By': c.checkedByName || '',
    '2. Pay Recommend (177)': c.payRecommendedByName || '',
    '3. Pay Approve (177)': c.gen177ApprovedByName || '',
    '4. Accounts 35A Check': c.accountsCheckByName || c.paymentPreparedByName || '',
    '5. Accountant Approve': c.payApprovedByName || '',
    'Voucher Adjusted': c.voucherAdjusted ? 'Yes' : 'No',
    'Adjustment Summary': c.adjustmentSummary || '',
  }));

  const fdLineRows: Record<string, unknown>[] = [];
  for (const c of scopedClaims) {
    for (const it of c.items) {
      fdLineRows.push({
        'Gen 177 Ref': c.refNumber,
        '35A Voucher No': c.voucherNo || '',
        'Officer Name': c.employeeName,
        'Staff ID': c.employeeCode || '',
        'Field Duty Ref': it.fieldDutyRef,
        'Claimed Date': it.dutyDate,
        'Verified Date (35A)': it.adjustedDate || it.dutyDate,
        'Arrival / Out / In / End': `${it.officeArrivalTime || '—'} / ${it.outTime} / ${it.inTime || '—'} / ${it.serviceEndTime || '—'}`,
        'From -> To': `${it.fromPlace} -> ${it.toPlace}`,
        Purpose: it.purpose,
        'Distance (km)': Number(it.distanceKm || 0),
        'Fare (Rs.)': Number(it.fareAmount || 0),
        'Subsistence (Rs.)': Number(it.subsistenceAmount || 0),
        'Lodging (Rs.)': Number(it.lodgingAmount || 0),
        'Other (Rs.)': Number(it.otherExpenses || 0),
        'Claimed Total (Rs.)': Number(it.rowTotal || 0),
        'Passed Amount (Rs.)': Number(it.passedAmount ?? it.rowTotal ?? 0),
        'Accounts Remark': it.accountsRemark || '',
      });
    }
  }
  if (fdLineRows.length === 0 && scopedFieldDuties.length > 0) {
    for (const fd of scopedFieldDuties) {
      fdLineRows.push({
        'Gen 177 Ref': '(Not yet in 177)',
        '35A Voucher No': '',
        'Officer Name': fd.employeeName,
        'Staff ID': fd.employeeCode || '',
        'Field Duty Ref': fd.refNumber,
        'Claimed Date': fd.dutyDate,
        'Verified Date (35A)': fd.dutyDate,
        'Arrival / Out / In / End': `${fd.officeArrivalTime || '—'} / ${fd.outTime} / ${fd.inTime || '—'} / ${fd.serviceEndTime || '—'}`,
        'From -> To': `Matara DS Office -> ${fd.location}`,
        Purpose: fd.purpose,
        'Distance (km)': 0,
        'Fare (Rs.)': 0,
        'Subsistence (Rs.)': 0,
        'Lodging (Rs.)': 0,
        'Other (Rs.)': 0,
        'Claimed Total (Rs.)': 0,
        'Passed Amount (Rs.)': 0,
        'Accounts Remark': `FD Status: ${fd.status}`,
      });
    }
  }

  const otRows: Record<string, unknown>[] = [];
  for (const c of scopedClaims) {
    for (const ot of c.overtimeItems || []) {
      otRows.push({
        'Gen 177 Ref': c.refNumber,
        '35A Voucher No': c.voucherNo || '',
        'Officer Name': c.employeeName,
        'Staff ID': c.employeeCode || '',
        'Claimed Date': ot.dutyDate,
        'Verified Date (35A)': ot.adjustedDate || ot.dutyDate,
        'Time Window': `${ot.inTime} - ${ot.outTime}`,
        'OT Hours': Number(ot.overtimeHours || 0),
        'Hourly Rate (Rs.)': Number(ot.hourlyRate || 0),
        'Claimed Amount (Rs.)': Number(ot.claimedAmount || 0),
        'Passed Amount (Rs.)': Number(ot.passedAmount ?? ot.claimedAmount ?? 0),
        Purpose: ot.purpose,
        Status: c.status,
        'Accounts Remark': ot.accountsRemark || '',
      });
    }
  }
  if (otRows.length === 0 && scopedOvertime.length > 0) {
    for (const a of scopedOvertime) {
      otRows.push({
        'Gen 177 Ref': '(Attendance OT Record)',
        '35A Voucher No': '',
        'Officer Name': a.employeeName,
        'Staff ID': a.employeeCode || '',
        'Claimed Date': a.date,
        'Verified Date (35A)': a.date,
        'Time Window': `${a.scheduledEndTime || '16:15'} - ${a.serviceEndTime || '—'}`,
        'OT Hours': Number(a.overtimeHours || 0),
        'Hourly Rate (Rs.)': Number(a.overtimeHourlyRate || 0),
        'Claimed Amount (Rs.)': Number(a.overtimeAmount || 0),
        'Passed Amount (Rs.)': Number(a.overtimeAmount || 0),
        Purpose: a.overtimePurpose || '',
        Status: a.overtimeStatus,
        'Accounts Remark': a.overtimeApprovedBy ? `Approved by ${a.overtimeApprovedBy}` : '',
      });
    }
  }

  const officerMap = new Map<
    string,
    {
      staffId: string;
      name: string;
      designation: string;
      division: string;
      claimsCount: number;
      fdCount: number;
      otHours: number;
      claimedTotal: number;
      netPayableTotal: number;
      approvedCount: number;
    }
  >();

  for (const u of users) {
    if (u.role === 'SUPER_ADMIN' || !isInOfficerScope(u.designation)) continue;
    const hasActivity =
      scopedClaims.some((c) => c.userId === u.id) ||
      scopedFieldDuties.some((fd) => fd.userId === u.id) ||
      scopedOvertime.some((ot) => ot.userId === u.id);
    if (!hasActivity) continue;
    officerMap.set(u.id, {
      staffId: u.employeeCode || u.nic || '',
      name: u.fullName,
      designation: u.designation,
      division: u.division,
      claimsCount: 0,
      fdCount: 0,
      otHours: 0,
      claimedTotal: 0,
      netPayableTotal: 0,
      approvedCount: 0,
    });
  }

  for (const fd of scopedFieldDuties) {
    const rec = officerMap.get(fd.userId) || {
      staffId: fd.employeeCode || '',
      name: fd.employeeName,
      designation: fd.designation,
      division: fd.division,
      claimsCount: 0,
      fdCount: 0,
      otHours: 0,
      claimedTotal: 0,
      netPayableTotal: 0,
      approvedCount: 0,
    };
    rec.fdCount += 1;
    officerMap.set(fd.userId, rec);
  }

  let totalNetPayable = 0;
  for (const c of scopedClaims) {
    const rec = officerMap.get(c.userId) || {
      staffId: c.employeeCode || c.nic || '',
      name: c.employeeName,
      designation: c.designation,
      division: c.division,
      claimsCount: 0,
      fdCount: 0,
      otHours: 0,
      claimedTotal: 0,
      netPayableTotal: 0,
      approvedCount: 0,
    };
    const net = Number(c.netPayableAmount ?? c.passedAmount ?? c.totalClaimedAmount ?? 0);
    rec.claimsCount += 1;
    rec.otHours += Number(c.totalOvertimeHours || 0);
    rec.claimedTotal += Number(c.originalTotalClaimedAmount ?? c.totalClaimedAmount ?? 0);
    rec.netPayableTotal += net;
    if (c.status === 'PAY_APPROVED') rec.approvedCount += 1;
    totalNetPayable += net;
    officerMap.set(c.userId, rec);
  }

  const officerSummaryRows = Array.from(officerMap.values())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((o) => ({
      'Staff ID': o.staffId,
      'Officer Name': o.name,
      Designation: o.designation,
      Division: o.division,
      'Field Duties (Month)': o.fdCount,
      'Gen 177 Claims': o.claimsCount,
      'Accountant Approved Claims': o.approvedCount,
      'Total OT Hours': Math.round(o.otHours * 100) / 100,
      'Total Claimed (Rs.)': Math.round(o.claimedTotal * 100) / 100,
      'Total Net Payable 35A (Rs.)': Math.round(o.netPayableTotal * 100) / 100,
    }));

  const activeRoles = [
    currentUser.role,
    currentUser.isClaimOfficer ? 'Check By (Claim Officer)' : '',
    currentUser.isFinancialOfficer ? 'Pay Recommend (177)' : '',
    currentUser.isPayApproveOfficer ? 'Pay Approve (177)' : '',
    currentUser.isAccountsBranchOfficer ? 'Accounts Branch Payment (35A)' : '',
    currentUser.isAccountant ? 'Accountant' : '',
  ]
    .filter(Boolean)
    .join(', ');

  const metaRows = [
    { Setting: 'Payment Backup Month', Value: monthKey },
    { Setting: 'Exported By', Value: `${currentUser.fullName} (${activeRoles})` },
    {
      Setting: 'Officer Scope',
      Value: hasDesignationScope ? currentUser.assignedDesignations!.join(', ') : 'All Assigned / Office Staff',
    },
    { Setting: 'Exported At', Value: new Date().toISOString() },
    { Setting: 'Total Gen 177 / 35A Claims', Value: String(scopedClaims.length) },
    { Setting: 'Total Field Duty Entries (Month)', Value: String(scopedFieldDuties.length) },
    { Setting: 'Total Officers Included', Value: String(officerSummaryRows.length) },
    { Setting: 'Total Net Payable / Claimed (Rs.)', Value: totalNetPayable.toFixed(2) },
  ];

  const wb = XLSX.utils.book_new();

  const wsClaims = claimRows.length
    ? XLSX.utils.json_to_sheet(claimRows)
    : XLSX.utils.aoa_to_sheet([['Gen 177 Ref', '35A Voucher No', 'Month', 'Officer Name', 'Net Payable 35A (Rs.)', 'Status']]);
  if (claimRows.length) wsClaims['!cols'] = autoFitColumns(claimRows);
  XLSX.utils.book_append_sheet(wb, wsClaims, 'Gen177_Gen35A_Payments');

  const wsFd = fdLineRows.length
    ? XLSX.utils.json_to_sheet(fdLineRows)
    : XLSX.utils.aoa_to_sheet([['Gen 177 Ref', 'Officer Name', 'Claimed Date', 'From -> To', 'Passed Amount (Rs.)']]);
  if (fdLineRows.length) wsFd['!cols'] = autoFitColumns(fdLineRows);
  XLSX.utils.book_append_sheet(wb, wsFd, 'Field_Duty_Travelling');

  const wsOt = otRows.length
    ? XLSX.utils.json_to_sheet(otRows)
    : XLSX.utils.aoa_to_sheet([['Gen 177 Ref', 'Officer Name', 'Claimed Date', 'OT Hours', 'Passed Amount (Rs.)']]);
  if (otRows.length) wsOt['!cols'] = autoFitColumns(otRows);
  XLSX.utils.book_append_sheet(wb, wsOt, 'Overtime_Payments');

  const wsSum = officerSummaryRows.length
    ? XLSX.utils.json_to_sheet(officerSummaryRows)
    : XLSX.utils.aoa_to_sheet([['Staff ID', 'Officer Name', 'Designation', 'Total Net Payable 35A (Rs.)']]);
  if (officerSummaryRows.length) wsSum['!cols'] = autoFitColumns(officerSummaryRows);
  XLSX.utils.book_append_sheet(wb, wsSum, 'Officer_Payment_Totals');

  const wsMeta = XLSX.utils.json_to_sheet(metaRows);
  wsMeta['!cols'] = autoFitColumns(metaRows, 18, 68);
  XLSX.utils.book_append_sheet(wb, wsMeta, 'Backup_Info');

  const safeCode = (currentUser.employeeCode || currentUser.role).replace(/[^A-Za-z0-9_-]/g, '');
  const fileName = `Matara_DS_Payments_Backup_${monthKey}_${safeCode}.xlsx`;
  XLSX.writeFile(wb, fileName);

  try {
    if (monthKey === prevMonthKey) {
      const rec: BackupStatusRecord = {
        month: prevMonthKey,
        downloadedAt: new Date().toISOString(),
        fileName,
      };
      localStorage.setItem(getPaymentBackupStorageKey(currentUser.id), JSON.stringify(rec));
      window.dispatchEvent(new CustomEvent('matara-payment-backup-recorded'));
    }
  } catch {
    // ignore storage quota errors
  }

  return {
    fileName,
    targetMonth: monthKey,
    claimCount: scopedClaims.length,
    officerCount: officerSummaryRows.length,
    totalNetPayable: Math.round(totalNetPayable * 100) / 100,
  };
}

// --- Storage Quota Reminder Helpers & Per-Year Separate Archive Exports ---

function getStorageAlertDismissKey(userId: string): string {
  return `matara_ds_storage_alert_dismissed_${userId || 'admin'}`;
}

export function isStorageAlertDismissedToday(userId: string): boolean {
  try {
    return localStorage.getItem(getStorageAlertDismissKey(userId)) === getBackupDayKey();
  } catch {
    return false;
  }
}

export function dismissStorageAlertToday(userId: string): void {
  try {
    localStorage.setItem(getStorageAlertDismissKey(userId), getBackupDayKey());
    window.dispatchEvent(new CustomEvent('matara-storage-alert-dismissed'));
  } catch {
    // ignore storage errors
  }
}

export function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  const kb = 1024;
  if (bytes >= gb) return `${(bytes / gb).toFixed(2)} GB`;
  if (bytes >= mb) return `${(bytes / mb).toFixed(1)} MB`;
  if (bytes >= kb) return `${(bytes / kb).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

export function downloadYearlyLeaveExcel(params: {
  year: string;
  users: StaffUser[];
  requests: LeaveRequest[];
  holidays: HolidayEntry[];
  rules: CircularRules;
}): { fileName: string; count: number } {
  const { year, users, requests, holidays, rules } = params;
  const yrReqs = requests.filter((r) => (r.startDate || r.createdAt || '').startsWith(year));
  const yrHols = holidays.filter((h) => (h.date || '').startsWith(year));

  const requestRows = yrReqs.map((r) => ({
    'Ref Number': r.refNumber || '',
    'Staff ID': r.employeeCode || '',
    'Officer Name': r.employeeName || '',
    Designation: r.designation || '',
    Division: r.division || '',
    'Leave Type': r.leaveType || '',
    'Start Date': r.startDate || '',
    'End Date': r.endDate || '',
    'Return To Service Date': r.returnToServiceDate || '',
    'Working Days': Number(r.workingDays || 0),
    Status: r.status || '',
    'Covering Officer': r.coveringOfficerName || '',
    'Recommending Officer': r.recommendOfficerName || '',
    'Approving Officer': r.approveOfficerName || '',
    'Reviewed By': r.reviewedBy || '',
    'Reviewed At': r.reviewedAt || '',
    'Medical Cert Ref': r.medicalCertRef || '',
    'Has Duty Letter': r.hasDutyLetter ? 'Yes' : 'No',
    'Has Medical Letter': r.hasMedicalLetter ? 'Yes' : 'No',
    Reason: r.reason || '',
    'Created At': r.createdAt || '',
  }));

  const currentYear = String(new Date().getFullYear());
  const balanceRows = users
    .filter((u) => u.role !== 'SUPER_ADMIN')
    .map((u) => {
      if (year === currentYear) {
        const b = u.balance;
        return {
          'Staff ID': u.employeeCode || '',
          NIC: u.nic || '',
          'Full Name': u.fullName || '',
          Designation: u.designation || '',
          Division: u.division || '',
          Year: year,
          'Casual Allocated': Number(b.casualAllocated || 0),
          'Casual Used': Number(b.casualUsed || 0),
          'Vacation Allocated': Number(b.vacationAllocated || 0),
          'Vacation Carried Forward': Number(b.vacationCarriedForward || 0),
          'Vacation Used': Number(b.vacationUsed || 0),
          'Medical Allocated': Number(b.medicalAllocated || 0),
          'Medical Used': Number(b.medicalUsed || 0),
          'Duty Used': Number(b.dutyUsed || 0),
          'No-Pay Used': Number(b.noPayUsed || 0),
          'Podu 190 Note': u.specialNotes?.[year] || '',
        };
      }
      const pb = u.pastBalances?.[year] || getDefaultPastYearBalance(Number(year), u.appointmentType, rules);
      return {
        'Staff ID': u.employeeCode || '',
        NIC: u.nic || '',
        'Full Name': u.fullName || '',
        Designation: u.designation || '',
        Division: u.division || '',
        Year: year,
        'Casual Allocated': Number(pb.casualAllocated || 0),
        'Casual Used': Number(pb.casualUsed || 0),
        'Vacation Allocated': Number(pb.vacationAllocated || 0),
        'Vacation Carried Forward': 0,
        'Vacation Used': Number(pb.vacationUsed || 0),
        'Medical Allocated': 0,
        'Medical Used': 0,
        'Duty Used': 0,
        'No-Pay Used': 0,
        'Podu 190 Note': u.specialNotes?.[year] || '',
      };
    });

  const holidayRows = yrHols.map((h) => ({
    Date: h.date,
    'Holiday Name (EN)': h.name,
    'Holiday Name (SI)': h.nameSi,
    Category: h.category,
  }));

  const wb = XLSX.utils.book_new();
  const wsReq = requestRows.length
    ? XLSX.utils.json_to_sheet(requestRows)
    : XLSX.utils.aoa_to_sheet([['Ref Number', 'Officer Name', 'Leave Type', 'Start Date', 'End Date', 'Status']]);
  if (requestRows.length) wsReq['!cols'] = autoFitColumns(requestRows);
  XLSX.utils.book_append_sheet(wb, wsReq, `Leave_Requests_${year}`);

  const wsBal = balanceRows.length
    ? XLSX.utils.json_to_sheet(balanceRows)
    : XLSX.utils.aoa_to_sheet([['Staff ID', 'Full Name', 'Year', 'Casual Used', 'Vacation Used']]);
  if (balanceRows.length) wsBal['!cols'] = autoFitColumns(balanceRows);
  XLSX.utils.book_append_sheet(wb, wsBal, `User_Balances_${year}`);

  const wsHol = holidayRows.length
    ? XLSX.utils.json_to_sheet(holidayRows)
    : XLSX.utils.aoa_to_sheet([['Date', 'Holiday Name (EN)', 'Holiday Name (SI)', 'Category']]);
  if (holidayRows.length) wsHol['!cols'] = autoFitColumns(holidayRows);
  XLSX.utils.book_append_sheet(wb, wsHol, `Holidays_${year}`);

  const fileName = `Matara_DS_Leave_${year}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return { fileName, count: yrReqs.length };
}

export function downloadYearlyFieldDutyExcel(params: {
  year: string;
  fieldDuties: FieldDutyEntry[];
}): { fileName: string; count: number } {
  const { year, fieldDuties } = params;
  const yrRows = fieldDuties
    .filter((fd) => (fd.dutyDate || fd.createdAt || '').startsWith(year))
    .sort((a, b) => a.dutyDate.localeCompare(b.dutyDate))
    .map((fd) => ({
      'Ref Number': fd.refNumber || '',
      'Staff ID': fd.employeeCode || '',
      'Officer Name': fd.employeeName || '',
      Designation: fd.designation || '',
      Division: fd.division || '',
      'Duty Date': fd.dutyDate || '',
      'Office Arrival': fd.officeArrivalTime || '',
      'Out Time': fd.outTime || '',
      'In Time': fd.inTime || '',
      'Service End Time': fd.serviceEndTime || '',
      'Field Hours': Number(fd.fieldHours || 0),
      Location: fd.location || '',
      Purpose: fd.purpose || '',
      'Approving Officer': fd.approveOfficerName || '',
      Status: fd.status || '',
      'Approved By': fd.approvedBy || '',
      'Approved At': fd.approvedAt || '',
      'Check By': fd.checkedByName || '',
      'Created At': fd.createdAt || '',
    }));

  const wb = XLSX.utils.book_new();
  const ws = yrRows.length
    ? XLSX.utils.json_to_sheet(yrRows)
    : XLSX.utils.aoa_to_sheet([['Ref Number', 'Officer Name', 'Duty Date', 'Location', 'Purpose', 'Status']]);
  if (yrRows.length) ws['!cols'] = autoFitColumns(yrRows);
  XLSX.utils.book_append_sheet(wb, ws, `Field_Duty_${year}`);

  const fileName = `Matara_DS_Field_Duty_${year}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return { fileName, count: yrRows.length };
}

export function downloadYearlyAttendanceOtExcel(params: {
  year: string;
  attendanceRecords: AttendanceRecord[];
}): { fileName: string; count: number } {
  const { year, attendanceRecords } = params;
  const yrRows = attendanceRecords
    .filter((a) => (a.date || '').startsWith(year))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((a) => ({
      Date: a.date || '',
      'Staff ID': a.employeeCode || '',
      'Fingerprint ID': a.fingerprintId || '',
      'Officer Name': a.employeeName || '',
      Designation: a.designation || '',
      Division: a.division || '',
      Source: a.source || '',
      'Office Arrival': a.officeArrivalTime || '',
      'Out Time': a.outTime || '',
      'In Time': a.inTime || '',
      'Service End': a.serviceEndTime || '',
      'Late Minutes': Number(a.lateMinutes || 0),
      'Late Cover Status': a.lateCoverStatus || '',
      'OT Hours': Number(a.overtimeHours || 0),
      'OT Hourly Rate (Rs.)': Number(a.overtimeHourlyRate || 0),
      'OT Amount (Rs.)': Number(a.overtimeAmount || 0),
      'OT Purpose': a.overtimePurpose || '',
      'OT Status': a.overtimeStatus || '',
      'OT Approve Officer': a.overtimeApproveOfficerName || '',
      'OT Approved By': a.overtimeApprovedBy || '',
      'Missed FP Flag': a.missedFingerprintFlag ? a.missedFingerprintType || 'YES' : 'NO',
    }));

  const wb = XLSX.utils.book_new();
  const ws = yrRows.length
    ? XLSX.utils.json_to_sheet(yrRows)
    : XLSX.utils.aoa_to_sheet([['Date', 'Staff ID', 'Officer Name', 'Office Arrival', 'OT Hours', 'OT Status']]);
  if (yrRows.length) ws['!cols'] = autoFitColumns(yrRows);
  XLSX.utils.book_append_sheet(wb, ws, `Attendance_OT_${year}`);

  const fileName = `Matara_DS_Attendance_OT_${year}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return { fileName, count: yrRows.length };
}

export function downloadYearlyClaimsExcel(params: {
  year: string;
  claims: General177Claim[];
}): { fileName: string; count: number } {
  const { year, claims } = params;
  const yrClaims = claims
    .filter((c) => (c.claimMonth || c.createdAt || '').startsWith(year))
    .sort((a, b) => (a.claimMonth || '').localeCompare(b.claimMonth || ''));

  const rows = yrClaims.map((c) => ({
    'Form Type': c.formType === 'GEN_35A' || c.claimKind === 'OVERTIME' ? 'General 35A' : 'General 177',
    'Ref Number': c.refNumber || '',
    '35A Voucher No': c.voucherNo || '',
    'Voucher Date': c.voucherDate || '',
    'Claim Month': c.claimMonth || '',
    'Staff ID': c.employeeCode || '',
    NIC: c.nic || '',
    'Officer Name': c.employeeName || '',
    Designation: c.designation || '',
    Division: c.division || '',
    'Distance (km)': Number(c.totalDistanceKm || 0),
    'Travelling Total (Rs.)': Number(
      (c.totalFareAmount || 0) +
        (c.totalSubsistenceAmount || 0) +
        (c.totalLodgingAmount || 0) +
        (c.totalOtherExpenses || 0)
    ),
    'OT Hours': Number(c.totalOvertimeHours || 0),
    'OT Amount (Rs.)': Number(c.totalOvertimeAmount || 0),
    'Claimed Total (Rs.)': Number(c.originalTotalClaimedAmount ?? c.totalClaimedAmount ?? 0),
    'Passed Gross (Rs.)': Number(c.passedAmount ?? c.totalClaimedAmount ?? 0),
    'Deductions (Rs.)': Number(c.deductionsAmount || 0),
    'Net Payable 35A (Rs.)': Number(c.netPayableAmount ?? c.passedAmount ?? c.totalClaimedAmount ?? 0),
    Status: c.status || '',
    'Check By': c.checkedByName || '',
    'Pay Recommend': c.payRecommendedByName || '',
    'Pay Approve': c.gen177ApprovedByName || '',
    'Accounts Check': c.accountsCheckByName || c.paymentPreparedByName || '',
    'Accountant Approve': c.payApprovedByName || '',
  }));

  const wb = XLSX.utils.book_new();
  const ws = rows.length
    ? XLSX.utils.json_to_sheet(rows)
    : XLSX.utils.aoa_to_sheet([['Form Type', 'Ref Number', 'Claim Month', 'Officer Name', 'Net Payable 35A (Rs.)', 'Status']]);
  if (rows.length) ws['!cols'] = autoFitColumns(rows);
  XLSX.utils.book_append_sheet(wb, ws, `Gen177_35A_${year}`);

  const fileName = `Matara_DS_Claims_177_35A_${year}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return { fileName, count: yrClaims.length };
}


