import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../../../services/firebase';
import type {
  AttendanceRecord,
  AuditLogEntry,
  CircularRules,
  FieldDutyEntry,
  General177Claim,
  General177LineItem,
  HolidayEntry,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  MissedFingerprintAck,
  OrgCatalogs,
  OvertimeLineItem,
  PastYearBalance,
  StaffDirectoryEntry,
  StaffUser,
  StorageQuotaStatus,
  UserRole,
} from '../types/leave.ts';
import {
  DEFAULT_CIRCULAR_RULES,
  DEFAULT_DESIGNATIONS,
  DEFAULT_DIVISIONS,
  DEFAULT_GN_DIVISIONS,
  DEFAULT_HOLIDAYS,
  calculateWorkingDays,
  createInitialBalance,
  getDefaultPastYearBalance,
  isWeekendHolidayLeaveEligible,
  mergeWithDefaultHolidays,
  normalizeHalfDayEdge,
  validateLeaveAgainstCode,
} from './leaveRules.ts';
import {
  CANONICAL_LEAVE_DIVISIONS,
  UNASSIGNED_CANONICAL_BRANCH_LABEL,
  isCanonicalLeaveDivision,
  matchCanonicalBranchFromText,
  resolveCanonicalBranch,
} from '../../../utils/canonicalBranches';

export interface LeaveFirestoreUserInput {
  uid: string;
  email?: string;
  nic?: string;
  displayName: string;
  designation?: string;
  division?: string;
  assignedBranches?: string[];
  assignedSections?: string[];
  role: string;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  isExecutiveOversight?: boolean;
}

export interface LeaveFirestoreStaffMemberInput {
  uid: string;
  displayName: string;
  designation?: string;
  staffDivision?: string;
  assignedBranches?: string[];
  assignedSections?: string[];
  nic?: string;
  email?: string;
  role?: string;
  photoURL?: string;
  status?: string;
}

export interface LeaveFirestoreContext {
  officeId: string;
  districtId: string;
  officeName?: string;
  portalUser?: LeaveFirestoreUserInput;
  portalStaffMembers: LeaveFirestoreStaffMemberInput[];
}

function cleanIdPart(raw: string, fallback = 'UNKNOWN'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || fallback).slice(0, 64);
}

function buildProfileDocId(officeId: string, userId: string): string {
  return `${cleanIdPart(officeId, 'MATARA_KS')}_${cleanIdPart(userId, 'USER')}`.slice(0, 120);
}

function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

function clipDataUrl(val: unknown, maxLen = 700_000): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  return val.length <= maxLen ? val : undefined;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function mapPortalRoleToLeaveRole(p: {
  role?: string;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  isExecutiveOversight?: boolean;
}): UserRole {
  if (p.isSuperAdmin || p.role === 'super_admin') return 'SUPER_ADMIN';
  if (
    p.isSystemAdmin ||
    p.role === 'system_admin' ||
    p.role === 'district_admin' ||
    p.isExecutiveOversight ||
    p.role === 'divisional_secretary' ||
    p.role === 'assistant_ds' ||
    p.role === 'district_secretary'
  ) {
    return 'SYSTEM_ADMIN';
  }
  if (p.role === 'section_head' || p.role === 'administrative_officer' || p.role === 'branch_staff_officer') {
    return 'LEAVE_OFFICER';
  }
  return 'USER';
}

function resolveLeaveDivisionValue(input: {
  division?: string;
  designation?: string;
  assignedBranches?: string[];
  assignedSections?: string[];
}): string {
  const resolved = resolveCanonicalBranch(input);
  return resolved ? resolved.leaveLabel : UNASSIGNED_CANONICAL_BRANCH_LABEL;
}

function makeDefaultStaffUser(
  m: {
    uid: string;
    email?: string;
    nic?: string;
    displayName: string;
    designation?: string;
    division?: string;
    assignedBranches?: string[];
    assignedSections?: string[];
    role?: string;
    photoURL?: string;
    isSuperAdmin?: boolean;
    isSystemAdmin?: boolean;
    isExecutiveOversight?: boolean;
  },
  _officeName: string | undefined,
  rules: CircularRules
): StaffUser {
  const mappedRole = mapPortalRoleToLeaveRole(m);
  const bal = createInitialBalance('PERMANENT', rules, new Date().getFullYear(), 0);
  return {
    id: m.uid,
    employeeCode: (m.nic || m.uid.slice(0, 8)).toUpperCase(),
    nic: m.nic || '',
    email: m.email || '',
    fullName: m.displayName || m.email || 'Officer',
    designation: m.designation || 'Officer',
    division: resolveLeaveDivisionValue({
      division: m.division,
      designation: m.designation,
      assignedBranches: m.assignedBranches,
      assignedSections: m.assignedSections,
    }),
    role: mappedRole,
    appointmentType: 'PERMANENT',
    active: true,
    mustChangePassword: false,
    avatarUrl: clipDataUrl(m.photoURL || '', 60_000) || '',
    balance: bal,
    createdAt: new Date().toISOString(),
  };
}

function sanitizeStaffUserForStorage(user: StaffUser): Record<string, unknown> {
  const copy: Record<string, unknown> = stripUndefined({
    id: user.id,
    employeeCode: user.employeeCode || '',
    fingerprintId: user.fingerprintId || '',
    nic: user.nic || '',
    username: user.username || '',
    email: user.email || '',
    fullName: user.fullName || 'Officer',
    designation: user.designation || 'Officer',
    division: resolveLeaveDivisionValue({ division: user.division, designation: user.designation }),
    gnDivision: user.gnDivision || '',
    workStation: user.workStation,
    fingerprintPolicy: user.fingerprintPolicy,
    fingerprintRequiredDay: user.fingerprintRequiredDay,
    assignedDesignations: user.assignedDesignations,
    phone: user.phone || '',
    address: user.address || '',
    avatarUrl: clipDataUrl(user.avatarUrl, 60_000) || '',
    role: user.role,
    isClaimOfficer: Boolean(user.isClaimOfficer),
    isAccountsBranchOfficer: Boolean(user.isAccountsBranchOfficer),
    isFinancialOfficer: Boolean(user.isFinancialOfficer),
    isPayApproveOfficer: Boolean(user.isPayApproveOfficer),
    isAccountant: Boolean(user.isAccountant),
    appointmentType: user.appointmentType || 'PERMANENT',
    appointmentDate: user.appointmentDate || '',
    active: user.active !== false,
    balance: user.balance,
    pastBalances: user.pastBalances,
    specialNotes: user.specialNotes,
    createdAt: user.createdAt || new Date().toISOString(),
  });
  return copy;
}

function toDirectoryEntry(u: StaffUser): StaffDirectoryEntry {
  return {
    id: u.id,
    employeeCode: u.employeeCode,
    fullName: u.fullName,
    designation: u.designation,
    division: u.division,
    gnDivision: u.gnDivision,
    workStation: u.workStation,
    fingerprintPolicy: u.fingerprintPolicy,
    fingerprintRequiredDay: u.fingerprintRequiredDay,
    role: u.role,
    avatarUrl: u.avatarUrl,
    fingerprintId: u.fingerprintId,
    nic: u.nic,
    isClaimOfficer: u.isClaimOfficer,
    isAccountsBranchOfficer: u.isAccountsBranchOfficer,
    isFinancialOfficer: u.isFinancialOfficer,
    isPayApproveOfficer: u.isPayApproveOfficer,
    isAccountant: u.isAccountant,
  };
}

function getActorUid(ctx: LeaveFirestoreContext): string {
  return auth.currentUser?.uid || ctx.portalUser?.uid || '';
}

async function getOfficeConfig(ctx: LeaveFirestoreContext): Promise<{
  rules: CircularRules;
  holidays: HolidayEntry[];
  catalogs: OrgCatalogs;
  exists: boolean;
}> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  try {
    const snap = await getDoc(doc(db, 'leave_office_configs', safeOfficeId));
    if (snap.exists()) {
      const d = snap.data() as {
        rules?: CircularRules;
        holidays?: HolidayEntry[];
        catalogs?: OrgCatalogs;
      };
      return {
        rules: { ...DEFAULT_CIRCULAR_RULES, ...(d.rules || {}) },
        holidays: mergeWithDefaultHolidays(Array.isArray(d.holidays) ? d.holidays : DEFAULT_HOLIDAYS),
        catalogs: {
          // Enforce strictly the exact 10 canonical branches
          divisions: [...CANONICAL_LEAVE_DIVISIONS],
          designations: d.catalogs?.designations?.length ? d.catalogs.designations : DEFAULT_DESIGNATIONS,
          gnDivisions: d.catalogs?.gnDivisions?.length ? d.catalogs.gnDivisions : DEFAULT_GN_DIVISIONS,
        },
        exists: true,
      };
    }
  } catch {
    // Return defaults if config doc hasn't been initialized yet
  }
  return {
    rules: { ...DEFAULT_CIRCULAR_RULES },
    holidays: [...DEFAULT_HOLIDAYS],
    catalogs: {
      divisions: [...CANONICAL_LEAVE_DIVISIONS],
      designations: [...DEFAULT_DESIGNATIONS],
      gnDivisions: [...DEFAULT_GN_DIVISIONS],
    },
    exists: false,
  };
}

async function saveOfficeConfig(
  ctx: LeaveFirestoreContext,
  next: { rules: CircularRules; holidays: HolidayEntry[]; catalogs: OrgCatalogs },
  existsHint?: boolean
): Promise<void> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const actorUid = getActorUid(ctx);
  if (!actorUid) throw new Error('Authentication required.');
  const ref = doc(db, 'leave_office_configs', safeOfficeId);
  let exists = existsHint;
  if (exists === undefined) {
    const s = await getDoc(ref);
    exists = s.exists();
  }
  const payload = {
    officeId: safeOfficeId,
    districtId: cleanIdPart(ctx.districtId, 'MATARA'),
    rules: stripUndefined(next.rules),
    holidays: stripUndefined(next.holidays.slice(0, 200)),
    catalogs: stripUndefined({
      divisions: next.catalogs.divisions.slice(0, 80),
      designations: next.catalogs.designations.slice(0, 120),
      gnDivisions: next.catalogs.gnDivisions.slice(0, 250),
    }),
    updatedByUid: actorUid,
    updatedAt: serverTimestamp(),
  };
  if (exists) {
    await updateDoc(ref, {
      rules: payload.rules,
      holidays: payload.holidays,
      catalogs: payload.catalogs,
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, payload);
  }
}

async function fetchStaffProfilesSnap(ctx: LeaveFirestoreContext) {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const q = query(collection(db, 'leave_staff_profiles'), where('officeId', '==', safeOfficeId), limit(600));
  return getDocs(q);
}

async function loadMergedUsers(
  ctx: LeaveFirestoreContext,
  rules: CircularRules,
  prefetchedSnap?: Awaited<ReturnType<typeof fetchStaffProfilesSnap>>
): Promise<{ users: StaffUser[]; savedMap: Map<string, StaffUser> }> {
  const snap = prefetchedSnap || (await fetchStaffProfilesSnap(ctx));

  const savedMap = new Map<string, StaffUser>();
  for (const d of snap.docs) {
    const data = d.data() as { userId?: string; profileData?: Partial<StaffUser>; leaveRole?: UserRole };
    const uid = String(data.userId || '').trim();
    if (!uid || !data.profileData) continue;
    const rawSavedDiv = String(data.profileData.division || '').trim();
    const matchedSaved = matchCanonicalBranchFromText(rawSavedDiv);
    const normalizedSavedDiv = matchedSaved ? matchedSaved.leaveLabel : UNASSIGNED_CANONICAL_BRANCH_LABEL;
    const merged: StaffUser = {
      ...makeDefaultStaffUser(
        {
          uid,
          displayName: String(data.profileData.fullName || 'Officer'),
          designation: String(data.profileData.designation || 'Officer'),
          division: normalizedSavedDiv,
        },
        ctx.officeName,
        rules
      ),
      ...data.profileData,
      id: uid,
      division: normalizedSavedDiv,
      role: (data.leaveRole || data.profileData.role || 'USER') as UserRole,
    };
    savedMap.set(uid, merged);
  }

  const byId = new Map<string, StaffUser>(savedMap);
  for (const m of ctx.portalStaffMembers || []) {
    if (!m || !m.uid || m.status === 'suspended' || m.status === 'rejected') continue;
    const existing = byId.get(m.uid);
    const portalCanonicalDiv = resolveLeaveDivisionValue({
      division: m.staffDivision,
      designation: m.designation,
      assignedBranches: m.assignedBranches,
      assignedSections: m.assignedSections,
    });
    if (!existing) {
      byId.set(
        m.uid,
        makeDefaultStaffUser(
          {
            uid: m.uid,
            email: m.email,
            nic: m.nic,
            displayName: m.displayName,
            designation: m.designation,
            division: m.staffDivision,
            assignedBranches: m.assignedBranches,
            assignedSections: m.assignedSections,
            role: m.role,
            photoURL: m.photoURL,
          },
          ctx.officeName,
          rules
        )
      );
    } else {
      const nextDiv = isCanonicalLeaveDivision(portalCanonicalDiv)
        ? portalCanonicalDiv
        : existing.division;
      byId.set(m.uid, {
        ...existing,
        fullName: m.displayName?.trim() || existing.fullName,
        designation: m.designation?.trim() || existing.designation,
        division: isCanonicalLeaveDivision(nextDiv) ? nextDiv : UNASSIGNED_CANONICAL_BRANCH_LABEL,
        email: m.email?.trim() || existing.email || '',
        nic: m.nic !== undefined ? (m.nic.trim() || existing.nic || '') : (existing.nic || ''),
        avatarUrl: m.photoURL !== undefined ? (clipDataUrl(m.photoURL || '', 60_000) || existing.avatarUrl || '') : (existing.avatarUrl || ''),
      });
    }
  }

  if (ctx.portalUser) {
    const p = ctx.portalUser;
    const existingMe = byId.get(p.uid);
    if (!existingMe) {
      byId.set(p.uid, makeDefaultStaffUser(p, ctx.officeName, rules));
    } else {
      const portalLeaveRole = mapPortalRoleToLeaveRole(p);
      const effectiveRole: UserRole =
        portalLeaveRole === 'SUPER_ADMIN'
          ? 'SUPER_ADMIN'
          : portalLeaveRole === 'SYSTEM_ADMIN' && existingMe.role !== 'SUPER_ADMIN'
            ? 'SYSTEM_ADMIN'
            : existingMe.role;
      byId.set(p.uid, { ...existingMe, role: effectiveRole });
    }
  }

  return { users: Array.from(byId.values()), savedMap };
}

async function saveStaffProfileDoc(
  ctx: LeaveFirestoreContext,
  user: StaffUser,
  actorUid: string,
  existsHint?: boolean
): Promise<void> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const docId = buildProfileDocId(safeOfficeId, user.id);
  const ref = doc(db, 'leave_staff_profiles', docId);
  let exists = existsHint;
  if (exists === undefined) {
    const s = await getDoc(ref);
    exists = s.exists();
  }
  const cleanUser = sanitizeStaffUserForStorage(user);
  const commonFields = {
    employeeCode: String(user.employeeCode || user.nic || user.id.slice(0, 8)).slice(0, 40),
    nic: String(user.nic || '').slice(0, 32),
    fullName: String(user.fullName || 'Officer').slice(0, 150) || 'Officer',
    designation: String(user.designation || 'Officer').slice(0, 120),
    division: resolveLeaveDivisionValue({ division: user.division, designation: user.designation }).slice(0, 120),
    leaveRole: user.role,
    profileData: cleanUser,
    updatedByUid: actorUid,
    updatedAt: serverTimestamp(),
  };

  if (exists) {
    await updateDoc(ref, commonFields);
  } else {
    await setDoc(ref, {
      officeId: safeOfficeId,
      districtId: cleanIdPart(ctx.districtId, 'MATARA'),
      userId: cleanIdPart(user.id),
      ...commonFields,
      createdAt: serverTimestamp(),
    });
  }
}

async function appendLeaveAudit(
  ctx: LeaveFirestoreContext,
  actor: StaffUser,
  action: string,
  targetId: string | undefined,
  details: string
): Promise<void> {
  const actorUid = getActorUid(ctx);
  if (!actorUid) return;
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const id = `lvlog_${safeOfficeId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'leave_audit_logs', id), {
      officeId: safeOfficeId,
      districtId: cleanIdPart(ctx.districtId, 'MATARA'),
      actorUid: cleanIdPart(actorUid),
      actorId: cleanIdPart(actor.id),
      actorName: String(actor.fullName || 'Officer').slice(0, 150) || 'Officer',
      actorRole: String(actor.role || 'USER').slice(0, 40),
      action: String(action || 'UPDATE').slice(0, 100),
      ...(targetId ? { targetId: String(targetId).slice(0, 128) } : {}),
      details: String(details || '').slice(0, 600),
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit logging
  }
}

function applyBalanceDelta(
  balance: LeaveBalance,
  leaveType: LeaveType,
  workingDays: number,
  direction: 1 | -1,
  balanceImpact?: 'VACATION' | 'NO_PAY'
): LeaveBalance {
  const next = { ...balance };
  const delta = round2(workingDays * direction);
  const clamp = (v: number) => Math.max(0, round2(v));
  if (leaveType === 'CASUAL' || leaveType === 'HALF_DAY') {
    next.casualUsed = clamp((next.casualUsed || 0) + delta);
  } else if (leaveType === 'VACATION') {
    next.vacationUsed = clamp((next.vacationUsed || 0) + delta);
  } else if (leaveType === 'MEDICAL') {
    next.medicalUsed = clamp((next.medicalUsed || 0) + delta);
  } else if (leaveType === 'DUTY') {
    next.dutyUsed = clamp((next.dutyUsed || 0) + delta);
  } else if (leaveType === 'NO_PAY' || leaveType === 'HALF_PAY') {
    next.noPayUsed = clamp((next.noPayUsed || 0) + delta);
  } else if (leaveType === 'FOREIGN' || leaveType === 'LOCAL') {
    if (balanceImpact === 'NO_PAY') {
      next.noPayUsed = clamp((next.noPayUsed || 0) + delta);
    } else {
      next.vacationUsed = clamp((next.vacationUsed || 0) + delta);
    }
  } else if (leaveType === 'SPECIAL' || leaveType === 'MATERNITY' || leaveType === 'PATERNITY' || leaveType === 'STUDY') {
    next.specialUsed = clamp((next.specialUsed || 0) + delta);
  }
  return next;
}

function computeClaimTotals(items: General177LineItem[], otItems: OvertimeLineItem[]) {
  const normalizedItems: General177LineItem[] = (items || []).map((it) => {
    const fareAmount = round2(it.fareAmount || 0);
    const subsistenceAmount = round2(it.subsistenceAmount || 0);
    const lodgingAmount = round2(it.lodgingAmount || 0);
    const otherExpenses = round2(it.otherExpenses || 0);
    const rowTotal = round2(fareAmount + subsistenceAmount + lodgingAmount + otherExpenses);
    return {
      ...it,
      distanceKm: round2(it.distanceKm || 0),
      fareAmount,
      subsistenceAmount,
      lodgingAmount,
      otherExpenses,
      rowTotal,
    };
  });
  const normalizedOt: OvertimeLineItem[] = (otItems || []).map((ot) => {
    const overtimeHours = round2(ot.overtimeHours || 0);
    const hourlyRate = round2(ot.hourlyRate || 0);
    const claimedAmount =
      ot.claimedAmount !== undefined ? round2(ot.claimedAmount) : round2(overtimeHours * hourlyRate);
    return { ...ot, overtimeHours, hourlyRate, claimedAmount };
  });
  const totalDistanceKm = round2(normalizedItems.reduce((s, it) => s + Number(it.distanceKm || 0), 0));
  const totalFareAmount = round2(normalizedItems.reduce((s, it) => s + Number(it.fareAmount || 0), 0));
  const totalSubsistenceAmount = round2(normalizedItems.reduce((s, it) => s + Number(it.subsistenceAmount || 0), 0));
  const totalLodgingAmount = round2(normalizedItems.reduce((s, it) => s + Number(it.lodgingAmount || 0), 0));
  const totalOtherExpenses = round2(normalizedItems.reduce((s, it) => s + Number(it.otherExpenses || 0), 0));
  const travelTotal = round2(normalizedItems.reduce((s, it) => s + Number(it.rowTotal || 0), 0));
  const totalOvertimeHours = round2(normalizedOt.reduce((s, ot) => s + Number(ot.overtimeHours || 0), 0));
  const totalOvertimeAmount = round2(normalizedOt.reduce((s, ot) => s + Number(ot.claimedAmount || 0), 0));
  const totalClaimedAmount = round2(travelTotal + totalOvertimeAmount);
  return {
    normalizedItems,
    normalizedOt,
    totalDistanceKm,
    totalFareAmount,
    totalSubsistenceAmount,
    totalLodgingAmount,
    totalOtherExpenses,
    totalOvertimeHours,
    totalOvertimeAmount,
    totalClaimedAmount,
  };
}

function buildLeaveDetailsForFirestore(req: LeaveRequest): Record<string, unknown> {
  // Keep details object <= 55 keys as enforced by firestore.rules
  return stripUndefined({
    id: req.id,
    refNumber: req.refNumber,
    userId: req.userId,
    employeeCode: req.employeeCode,
    employeeName: req.employeeName,
    designation: req.designation,
    division: req.division,
    leaveType: req.leaveType,
    startDate: req.startDate,
    endDate: req.endDate,
    returnToServiceDate: req.returnToServiceDate,
    workingDays: req.workingDays,
    balanceImpact: req.balanceImpact,
    lapsedSourceYear: req.lapsedSourceYear,
    durationMonths: req.durationMonths,
    durationDays: req.durationDays,
    halfDaySession: req.halfDaySession,
    halfDayEdge: req.halfDayEdge,
    shortLeaveSlot: req.shortLeaveSlot,
    reason: req.reason,
    addressDuringLeave: req.addressDuringLeave,
    contactPhone: req.contactPhone,
    coveringOfficerId: req.coveringOfficerId,
    coveringOfficerName: req.coveringOfficerName,
    coveringStatus: req.coveringStatus,
    coveringAcceptedAt: req.coveringAcceptedAt,
    coveringAcceptedBy: req.coveringAcceptedBy,
    recommendOfficerId: req.recommendOfficerId,
    recommendOfficerName: req.recommendOfficerName,
    approveOfficerId: req.approveOfficerId,
    approveOfficerName: req.approveOfficerName,
    medicalCertRef: req.medicalCertRef,
    medicalLetterName: req.medicalLetterName,
    medicalLetterMime: req.medicalLetterMime,
    medicalLetterSize: req.medicalLetterSize,
    medicalLetterDataUrl: clipDataUrl(req.medicalLetterDataUrl),
    hasMedicalLetter: Boolean(req.medicalLetterDataUrl || req.hasMedicalLetter),
    dutyLetterName: req.dutyLetterName,
    dutyLetterMime: req.dutyLetterMime,
    dutyLetterSize: req.dutyLetterSize,
    dutyLetterDataUrl: clipDataUrl(req.dutyLetterDataUrl),
    hasDutyLetter: Boolean(req.dutyLetterDataUrl || req.hasDutyLetter),
    requiresMc: req.requiresMc,
    requiresSuperAdmin: req.requiresSuperAdmin,
    status: req.status,
    recommendedBy: req.recommendedBy,
    recommendedAt: req.recommendedAt,
    recommendationNote: req.recommendationNote,
    reviewedBy: req.reviewedBy,
    reviewedAt: req.reviewedAt,
    reviewNote: req.reviewNote,
    isManualEntry: req.isManualEntry,
    reversedAt: req.reversedAt,
    reverseReason: req.reverseReason,
    correctedAt: req.correctedAt,
    correctedBy: req.correctedBy,
    correctionNote: req.correctionNote,
    verificationCode: req.verificationCode,
    createdAt: req.createdAt,
    updatedAt: req.updatedAt,
  });
}

async function fetchLeaveRequests(ctx: LeaveFirestoreContext): Promise<LeaveRequest[]> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const q = query(collection(db, 'leave_requests'), where('officeId', '==', safeOfficeId), limit(600));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data() as { details?: LeaveRequest };
      return data.details ? { ...data.details, id: d.id } : null;
    })
    .filter((x): x is LeaveRequest => Boolean(x))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

async function fetchFieldDuties(ctx: LeaveFirestoreContext): Promise<FieldDutyEntry[]> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const q = query(collection(db, 'leave_field_duties'), where('officeId', '==', safeOfficeId), limit(600));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data() as { details?: FieldDutyEntry };
      return data.details ? { ...data.details, id: d.id } : null;
    })
    .filter((x): x is FieldDutyEntry => Boolean(x))
    .sort((a, b) => (b.dutyDate || '').localeCompare(a.dutyDate || ''));
}

async function fetchGeneral177Claims(ctx: LeaveFirestoreContext): Promise<General177Claim[]> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const q = query(collection(db, 'leave_general_177'), where('officeId', '==', safeOfficeId), limit(600));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data() as { details?: General177Claim };
      return data.details ? { ...data.details, id: d.id } : null;
    })
    .filter((x): x is General177Claim => Boolean(x))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

async function fetchAttendanceRecords(ctx: LeaveFirestoreContext): Promise<AttendanceRecord[]> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const q = query(collection(db, 'leave_attendance'), where('officeId', '==', safeOfficeId), limit(800));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data() as { details?: AttendanceRecord };
      return data.details ? { ...data.details, id: d.id } : null;
    })
    .filter((x): x is AttendanceRecord => Boolean(x))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

async function fetchMissedAcks(ctx: LeaveFirestoreContext): Promise<MissedFingerprintAck[]> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const q = query(collection(db, 'leave_missed_acks'), where('officeId', '==', safeOfficeId), limit(400));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      userId: String(data.userId || ''),
      date: String(data.date || ''),
      recordId: data.recordId ? String(data.recordId) : undefined,
      reason: data.reason ? String(data.reason) : undefined,
      acknowledgedAt: String(data.acknowledgedAt || ''),
      acknowledgedBy: data.acknowledgedBy ? String(data.acknowledgedBy) : undefined,
    };
  });
}

async function resolveCurrentLeaveUser(ctx: LeaveFirestoreContext): Promise<{
  me: StaffUser;
  users: StaffUser[];
  savedMap: Map<string, StaffUser>;
  cfg: Awaited<ReturnType<typeof getOfficeConfig>>;
}> {
  const [cfg, profilesSnap] = await Promise.all([
    getOfficeConfig(ctx),
    fetchStaffProfilesSnap(ctx),
  ]);
  const { users, savedMap } = await loadMergedUsers(ctx, cfg.rules, profilesSnap);
  const actorUid = getActorUid(ctx);
  const found = users.find((u) => u.id === actorUid);
  if (found) {
    return { me: found, users, savedMap, cfg };
  }
  if (!ctx.portalUser) {
    throw new Error('Authentication required for Unified Cloud Leave Management.');
  }
  const me = makeDefaultStaffUser(ctx.portalUser, ctx.officeName, cfg.rules);
  return { me, users: [me, ...users], savedMap, cfg };
}

export async function handleFirestoreLeaveApi<T>(
  ctx: LeaveFirestoreContext,
  rawPath: string,
  method: string,
  rawBody?: unknown
): Promise<T> {
  const path = rawPath.split('?')[0];
  const m = method.toUpperCase();
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  const safeDistrictId = cleanIdPart(ctx.districtId, 'MATARA');
  const actorUid = getActorUid(ctx);

  // 1. Auth & Bootstrap
  if (path === '/api/auth/status') {
    return { initialized: true, hasEnvPasscode: false } as T;
  }

  if (path === '/api/auth/sso-firebase' || path === '/api/auth/login') {
    const { me } = await resolveCurrentLeaveUser(ctx);
    return {
      token: `firestore-leave-${safeOfficeId}-${me.id}`,
      user: me,
    } as T;
  }

  if (path === '/api/bootstrap-workspace') {
    const { me, users, cfg } = await resolveCurrentLeaveUser(ctx);
    const [requests, fieldDuties, claims, attendance, missedAcks] = await Promise.all([
      fetchLeaveRequests(ctx),
      fetchFieldDuties(ctx),
      fetchGeneral177Claims(ctx),
      fetchAttendanceRecords(ctx),
      fetchMissedAcks(ctx),
    ]);
    return {
      user: me,
      rules: cfg.rules,
      holidays: cfg.holidays,
      catalogs: cfg.catalogs,
      requests,
      fieldDuties,
      claims,
      attendance,
      missedAcks,
      staff: users.filter((u) => u.active).map(toDirectoryEntry),
      users,
    } as T;
  }

  if (path === '/api/me' && m === 'GET') {
    const { me, cfg } = await resolveCurrentLeaveUser(ctx);
    return {
      user: me,
      rules: cfg.rules,
      holidays: cfg.holidays,
      catalogs: cfg.catalogs,
    } as T;
  }

  if (path === '/api/me/profile' && m === 'PATCH') {
    const { me, savedMap, cfg } = await resolveCurrentLeaveUser(ctx);
    const updated: StaffUser = {
      ...me,
      fullName: typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : me.fullName,
      employeeCode:
        typeof body.employeeCode === 'string' ? body.employeeCode.trim().toUpperCase() : me.employeeCode,
      fingerprintId: typeof body.fingerprintId === 'string' ? body.fingerprintId.trim() : me.fingerprintId,
      username: typeof body.username === 'string' ? body.username.trim() : me.username,
      nic: typeof body.nic === 'string' ? body.nic.trim().toUpperCase() : me.nic,
      email: typeof body.email === 'string' ? body.email.trim() : me.email,
      designation: typeof body.designation === 'string' ? body.designation.trim() : me.designation,
      division: typeof body.division === 'string' ? body.division.trim() : me.division,
      gnDivision: typeof body.gnDivision === 'string' ? body.gnDivision.trim() : me.gnDivision,
      workStation: (body.workStation as StaffUser['workStation']) || me.workStation,
      appointmentDate: typeof body.appointmentDate === 'string' ? body.appointmentDate.trim() : me.appointmentDate,
      phone: typeof body.phone === 'string' ? body.phone.trim() : me.phone,
      address: typeof body.address === 'string' ? body.address.trim() : me.address,
      avatarUrl: typeof body.avatarUrl === 'string' ? clipDataUrl(body.avatarUrl, 60_000) || '' : me.avatarUrl,
    };
    await saveStaffProfileDoc(ctx, updated, actorUid, savedMap.has(me.id));
    await appendLeaveAudit(ctx, me, 'UPDATE_SELF_PROFILE', me.id, `Updated own leave profile (${updated.fullName})`);
    return { user: updated, catalogs: cfg.catalogs } as T;
  }

  // 2. Leaves
  if (path === '/api/leaves' && m === 'GET') {
    const requests = await fetchLeaveRequests(ctx);
    return { requests } as T;
  }

  if (path === '/api/leaves' && m === 'POST') {
    const [{ me, users, cfg }, existingRequests] = await Promise.all([
      resolveCurrentLeaveUser(ctx),
      fetchLeaveRequests(ctx),
    ]);
    const leaveType = String(body.leaveType || 'CASUAL') as LeaveType;
    const startDate = String(body.startDate || '');
    const endDate = String(body.endDate || startDate);
    const returnToServiceDate = String(body.returnToServiceDate || endDate);
    const halfDayEdge = normalizeHalfDayEdge(leaveType, body.halfDayEdge as string | undefined);
    const coveringOfficerId = typeof body.coveringOfficerId === 'string' ? body.coveringOfficerId.trim() : '';
    const recommendOfficerId = typeof body.recommendOfficerId === 'string' ? body.recommendOfficerId.trim() : '';
    const approveOfficerId = typeof body.approveOfficerId === 'string' ? body.approveOfficerId.trim() : '';

    const validation = validateLeaveAgainstCode({
      user: me,
      leaveType,
      startDate,
      endDate,
      halfDayEdge,
      balanceImpact: body.balanceImpact as 'VACATION' | 'NO_PAY' | undefined,
      medicalCertRef: typeof body.medicalCertRef === 'string' ? body.medicalCertRef : undefined,
      hasMedicalLetter: Boolean(body.medicalLetterDataUrl),
      coveringOfficerId: coveringOfficerId || undefined,
      existingRequests,
      allUsers: users,
      holidays: cfg.holidays,
      rules: cfg.rules,
    });
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    const covUser = users.find((u) => u.id === coveringOfficerId);
    const recUser = users.find((u) => u.id === recommendOfficerId);
    const appUser = users.find((u) => u.id === approveOfficerId);
    const yr = startDate.slice(0, 4) || String(new Date().getFullYear());
    const seq = String(existingRequests.length + 1).padStart(4, '0');
    const id = `lv_${safeOfficeId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    const reqObj: LeaveRequest = {
      id,
      refNumber: `LV/${yr}/${seq}`,
      userId: me.id,
      employeeCode: me.employeeCode,
      employeeName: me.fullName,
      designation: me.designation,
      division: me.division,
      leaveType,
      startDate,
      endDate,
      returnToServiceDate,
      workingDays: validation.workingDays,
      balanceImpact: body.balanceImpact as 'VACATION' | 'NO_PAY' | undefined,
      halfDaySession: body.halfDaySession as LeaveRequest['halfDaySession'],
      halfDayEdge,
      shortLeaveSlot: typeof body.shortLeaveSlot === 'string' ? body.shortLeaveSlot : undefined,
      reason: String(body.reason || '').trim(),
      addressDuringLeave: typeof body.addressDuringLeave === 'string' ? body.addressDuringLeave.trim() : undefined,
      contactPhone: typeof body.contactPhone === 'string' ? body.contactPhone.trim() : undefined,
      coveringOfficerId: coveringOfficerId || undefined,
      coveringOfficerName: covUser?.fullName,
      coveringStatus: coveringOfficerId ? 'PENDING' : undefined,
      recommendOfficerId: recommendOfficerId || undefined,
      recommendOfficerName: recUser?.fullName,
      approveOfficerId: approveOfficerId || undefined,
      approveOfficerName: appUser?.fullName,
      medicalCertRef: typeof body.medicalCertRef === 'string' ? body.medicalCertRef.trim() : undefined,
      medicalLetterName: typeof body.medicalLetterName === 'string' ? body.medicalLetterName : undefined,
      medicalLetterSize: typeof body.medicalLetterSize === 'number' ? body.medicalLetterSize : undefined,
      medicalLetterDataUrl: clipDataUrl(body.medicalLetterDataUrl),
      hasMedicalLetter: Boolean(body.medicalLetterDataUrl),
      dutyLetterName: typeof body.dutyLetterName === 'string' ? body.dutyLetterName : undefined,
      dutyLetterSize: typeof body.dutyLetterSize === 'number' ? body.dutyLetterSize : undefined,
      dutyLetterDataUrl: clipDataUrl(body.dutyLetterDataUrl),
      hasDutyLetter: Boolean(body.dutyLetterDataUrl),
      requiresMc: validation.requiresMc,
      requiresSuperAdmin: validation.requiresSuperAdmin,
      status: 'PENDING',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const details = buildLeaveDetailsForFirestore(reqObj);
    await setDoc(doc(db, 'leave_requests', id), {
      officeId: safeOfficeId,
      districtId: safeDistrictId,
      userId: cleanIdPart(me.id),
      refNumber: reqObj.refNumber.slice(0, 64),
      leaveType: String(reqObj.leaveType).slice(0, 48),
      startDate: reqObj.startDate.slice(0, 20),
      endDate: reqObj.endDate.slice(0, 20),
      workingDays: reqObj.workingDays,
      status: reqObj.status,
      ...(coveringOfficerId ? { coveringOfficerId: cleanIdPart(coveringOfficerId) } : {}),
      ...(recommendOfficerId ? { recommendOfficerId: cleanIdPart(recommendOfficerId) } : {}),
      ...(approveOfficerId ? { approveOfficerId: cleanIdPart(approveOfficerId) } : {}),
      details,
      updatedByUid: cleanIdPart(actorUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    void appendLeaveAudit(ctx, me, 'SUBMIT_LEAVE', id, `Submitted ${reqObj.leaveType} leave (${reqObj.refNumber}, ${reqObj.workingDays}d)`);
    return { request: reqObj } as T;
  }

  if (path === '/api/leaves/manual-entry' && m === 'POST') {
    const { me, users, savedMap } = await resolveCurrentLeaveUser(ctx);
    const identifier = String(body.identifier || '').trim().toUpperCase();
    const target = users.find(
      (u) =>
        u.id.toUpperCase() === identifier ||
        (u.nic || '').toUpperCase() === identifier ||
        (u.employeeCode || '').toUpperCase() === identifier
    );
    if (!target) throw new Error(`Officer not found for identifier "${identifier}".`);

    const leaveType = String(body.leaveType || 'CASUAL') as LeaveType;
    const startDate = String(body.startDate || '');
    const endDate = String(body.endDate || startDate);
    const workingDays = round2(Number(body.workingDays || 1));
    const deductBalance = body.deductBalance !== false;
    const balanceImpact = body.balanceImpact as 'VACATION' | 'NO_PAY' | undefined;
    const lapsedSourceYear = typeof body.lapsedSourceYear === 'string' ? body.lapsedSourceYear : undefined;
    const nowIso = new Date().toISOString();
    const existingRequests = await fetchLeaveRequests(ctx);
    const yr = startDate.slice(0, 4) || String(new Date().getFullYear());
    const seq = String(existingRequests.length + 1).padStart(4, '0');
    const id = `lv_${safeOfficeId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const reqObj: LeaveRequest = {
      id,
      refNumber: `LV/${yr}/${seq}`,
      userId: target.id,
      employeeCode: target.employeeCode,
      employeeName: target.fullName,
      designation: target.designation,
      division: target.division,
      leaveType,
      startDate,
      endDate,
      returnToServiceDate: String(body.returnToServiceDate || endDate),
      workingDays,
      balanceImpact,
      lapsedSourceYear,
      durationMonths: typeof body.durationMonths === 'number' ? body.durationMonths : undefined,
      durationDays: typeof body.durationDays === 'number' ? body.durationDays : undefined,
      medicalCertRef: typeof body.medicalCertRef === 'string' ? body.medicalCertRef : undefined,
      medicalLetterName: typeof body.medicalLetterName === 'string' ? body.medicalLetterName : undefined,
      medicalLetterSize: typeof body.medicalLetterSize === 'number' ? body.medicalLetterSize : undefined,
      medicalLetterDataUrl: clipDataUrl(body.medicalLetterDataUrl),
      hasMedicalLetter: Boolean(body.medicalLetterDataUrl),
      dutyLetterName: typeof body.dutyLetterName === 'string' ? body.dutyLetterName : undefined,
      dutyLetterSize: typeof body.dutyLetterSize === 'number' ? body.dutyLetterSize : undefined,
      dutyLetterDataUrl: clipDataUrl(body.dutyLetterDataUrl),
      hasDutyLetter: Boolean(body.dutyLetterDataUrl),
      reason: String(body.reason || 'Manual entry by Leave Officer').trim(),
      status: 'APPROVED',
      reviewedBy: me.fullName,
      reviewedAt: nowIso,
      reviewNote: 'Recorded via Manual Leave Entry',
      isManualEntry: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await setDoc(doc(db, 'leave_requests', id), {
      officeId: safeOfficeId,
      districtId: safeDistrictId,
      userId: cleanIdPart(target.id),
      refNumber: reqObj.refNumber.slice(0, 64),
      leaveType: String(reqObj.leaveType).slice(0, 48),
      startDate: reqObj.startDate.slice(0, 20),
      endDate: reqObj.endDate.slice(0, 20),
      workingDays: reqObj.workingDays,
      status: 'APPROVED',
      details: buildLeaveDetailsForFirestore(reqObj),
      updatedByUid: cleanIdPart(actorUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (deductBalance) {
      let nextBal = target.balance;
      let nextPast = target.pastBalances ? { ...target.pastBalances } : undefined;
      if (leaveType === 'LAPSED' && lapsedSourceYear) {
        nextPast = nextPast || {};
        const prev =
          nextPast[lapsedSourceYear] ||
          getDefaultPastYearBalance(Number(lapsedSourceYear), target.appointmentType, DEFAULT_CIRCULAR_RULES);
        nextPast[lapsedSourceYear] = {
          ...prev,
          vacationUsed: round2((prev.vacationUsed || 0) + workingDays),
        };
      } else {
        nextBal = applyBalanceDelta(target.balance, leaveType, workingDays, 1, balanceImpact);
      }
      await saveStaffProfileDoc(
        ctx,
        { ...target, balance: nextBal, pastBalances: nextPast },
        actorUid,
        savedMap.has(target.id)
      );
    }

    await appendLeaveAudit(ctx, me, 'MANUAL_LEAVE_ENTRY', id, `Manual ${leaveType} (${workingDays}d) for ${target.fullName}`);
    return { request: reqObj } as T;
  }

  if (path === '/api/leaves/bulk-history' && m === 'POST') {
    const { me, users, savedMap, cfg } = await resolveCurrentLeaveUser(ctx);
    const skipped: { row: number; staffId: string; reason: string }[] = [];
    if (body.mode === 'PAST_BALANCES' && Array.isArray(body.records)) {
      let updatedCount = 0;
      const recs = body.records as Array<{
        identifier: string;
        yearBalances: Record<string, PastYearBalance>;
      }>;
      for (let i = 0; i < recs.length; i += 1) {
        const item = recs[i];
        const key = String(item.identifier || '').trim().toUpperCase();
        const target = users.find(
          (u) =>
            u.id.toUpperCase() === key ||
            (u.nic || '').toUpperCase() === key ||
            (u.employeeCode || '').toUpperCase() === key
        );
        if (!target) {
          skipped.push({ row: i + 1, staffId: key, reason: 'Staff officer not found' });
          continue;
        }
        const mergedPast = { ...(target.pastBalances || {}), ...(item.yearBalances || {}) };
        await saveStaffProfileDoc(ctx, { ...target, pastBalances: mergedPast }, actorUid, savedMap.has(target.id));
        savedMap.set(target.id, target);
        updatedCount += 1;
      }
      await appendLeaveAudit(ctx, me, 'BULK_PAST_BALANCES', undefined, `Updated past-year balances for ${updatedCount} officer(s)`);
      return { updatedCount, skipped } as T;
    }

    const rows = Array.isArray(body.rows) ? (body.rows as Array<Record<string, unknown>>) : [];
    const deductCurrent = Boolean(body.deductCurrentBalance);
    let createdCount = 0;
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const key = String(r.identifier || r.staffId || r.nic || '').trim().toUpperCase();
      const target = users.find(
        (u) =>
          u.id.toUpperCase() === key ||
          (u.nic || '').toUpperCase() === key ||
          (u.employeeCode || '').toUpperCase() === key
      );
      if (!target) {
        skipped.push({ row: i + 1, staffId: key, reason: 'Staff officer not found' });
        continue;
      }
      const lt = String(r.leaveType || 'CASUAL') as LeaveType;
      const sd = String(r.startDate || '');
      const ed = String(r.endDate || sd);
      const wd = round2(Number(r.workingDays || calculateWorkingDays(sd, ed, lt, cfg.holidays) || 1));
      const nowIso = new Date().toISOString();
      const id = `lvh_${safeOfficeId}_${Date.now().toString(36)}_${i}`;
      const reqObj: LeaveRequest = {
        id,
        refNumber: `LVH/${sd.slice(0, 4) || new Date().getFullYear()}/${String(i + 1).padStart(4, '0')}`,
        userId: target.id,
        employeeCode: target.employeeCode,
        employeeName: target.fullName,
        designation: target.designation,
        division: target.division,
        leaveType: lt,
        startDate: sd,
        endDate: ed,
        workingDays: wd,
        reason: String(r.reason || 'Historical leave record'),
        status: 'APPROVED',
        reviewedBy: me.fullName,
        reviewedAt: nowIso,
        isManualEntry: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await setDoc(doc(db, 'leave_requests', id), {
        officeId: safeOfficeId,
        districtId: safeDistrictId,
        userId: cleanIdPart(target.id),
        refNumber: reqObj.refNumber,
        leaveType: lt,
        startDate: sd,
        endDate: ed,
        workingDays: wd,
        status: 'APPROVED',
        details: buildLeaveDetailsForFirestore(reqObj),
        updatedByUid: cleanIdPart(actorUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (deductCurrent) {
        const nextBal = applyBalanceDelta(target.balance, lt, wd, 1);
        target.balance = nextBal;
        await saveStaffProfileDoc(ctx, target, actorUid, savedMap.has(target.id));
        savedMap.set(target.id, target);
      }
      createdCount += 1;
    }
    return { createdCount, skipped } as T;
  }

  // Dynamic leave routes: /api/leaves/:id/...
  const leaveMatch = path.match(/^\/api\/leaves\/([^/]+)\/(action|officers|correct|duty-letter|medical-letter)$/);
  if (leaveMatch) {
    const leaveId = decodeURIComponent(leaveMatch[1]);
    const subAction = leaveMatch[2];
    const ref = doc(db, 'leave_requests', leaveId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Leave request not found.');
    const docData = snap.data() as { details: LeaveRequest; userId: string };
    const existing = { ...docData.details, id: leaveId };
    const { me, users, savedMap, cfg } = await resolveCurrentLeaveUser(ctx);

    if (subAction === 'duty-letter') {
      return {
        requestId: leaveId,
        fileName: existing.dutyLetterName || 'duty-letter',
        mimeType: existing.dutyLetterMime || 'application/pdf',
        size: existing.dutyLetterSize,
        dataUrl: existing.dutyLetterDataUrl || '',
      } as T;
    }

    if (subAction === 'medical-letter') {
      return {
        requestId: leaveId,
        fileName: existing.medicalLetterName || 'doctor-letter',
        mimeType: existing.medicalLetterMime || 'application/pdf',
        size: existing.medicalLetterSize,
        dataUrl: existing.medicalLetterDataUrl || '',
      } as T;
    }

    if (subAction === 'officers' && m === 'PATCH') {
      const nextLeaveType = (body.leaveType as LeaveType) || existing.leaveType;
      const nextStart = String(body.startDate || existing.startDate);
      const nextEnd = String(body.endDate || existing.endDate);
      const nextEdge = normalizeHalfDayEdge(nextLeaveType, (body.halfDayEdge as string) || existing.halfDayEdge);
      const covId = typeof body.coveringOfficerId === 'string' ? body.coveringOfficerId.trim() : existing.coveringOfficerId || '';
      const recId = typeof body.recommendOfficerId === 'string' ? body.recommendOfficerId.trim() : existing.recommendOfficerId || '';
      const appId = typeof body.approveOfficerId === 'string' ? body.approveOfficerId.trim() : existing.approveOfficerId || '';
      const applicantForDays = users.find((u) => u.id === existing.userId) || me;
      const workingDays = calculateWorkingDays(
        nextStart,
        nextEnd,
        nextLeaveType,
        cfg.holidays,
        nextEdge,
        isWeekendHolidayLeaveEligible(applicantForDays)
      );
      const covUser = users.find((u) => u.id === covId);
      const recUser = users.find((u) => u.id === recId);
      const appUser = users.find((u) => u.id === appId);
      const nowIso = new Date().toISOString();

      const updated: LeaveRequest = {
        ...existing,
        leaveType: nextLeaveType,
        startDate: nextStart,
        endDate: nextEnd,
        returnToServiceDate: String(body.returnToServiceDate || existing.returnToServiceDate || nextEnd),
        workingDays,
        balanceImpact: (body.balanceImpact as LeaveRequest['balanceImpact']) ?? existing.balanceImpact,
        halfDaySession: (body.halfDaySession as LeaveRequest['halfDaySession']) ?? existing.halfDaySession,
        halfDayEdge: nextEdge,
        shortLeaveSlot: typeof body.shortLeaveSlot === 'string' ? body.shortLeaveSlot : existing.shortLeaveSlot,
        medicalCertRef: typeof body.medicalCertRef === 'string' ? body.medicalCertRef : existing.medicalCertRef,
        reason: typeof body.reason === 'string' ? body.reason : existing.reason,
        coveringOfficerId: covId || undefined,
        coveringOfficerName: covUser?.fullName,
        coveringStatus: covId ? 'PENDING' : undefined,
        recommendOfficerId: recId || undefined,
        recommendOfficerName: recUser?.fullName,
        approveOfficerId: appId || undefined,
        approveOfficerName: appUser?.fullName,
        dutyLetterDataUrl:
          body.dutyLetterDataUrl === ''
            ? undefined
            : clipDataUrl(body.dutyLetterDataUrl) || existing.dutyLetterDataUrl,
        dutyLetterName:
          body.dutyLetterDataUrl === ''
            ? undefined
            : (typeof body.dutyLetterName === 'string' ? body.dutyLetterName : existing.dutyLetterName),
        dutyLetterSize:
          body.dutyLetterDataUrl === ''
            ? undefined
            : (typeof body.dutyLetterSize === 'number' ? body.dutyLetterSize : existing.dutyLetterSize),
        hasDutyLetter: body.dutyLetterDataUrl === '' ? false : Boolean(body.dutyLetterDataUrl || existing.hasDutyLetter),
        medicalLetterDataUrl:
          body.medicalLetterDataUrl === ''
            ? undefined
            : clipDataUrl(body.medicalLetterDataUrl) || existing.medicalLetterDataUrl,
        medicalLetterName:
          body.medicalLetterDataUrl === ''
            ? undefined
            : (typeof body.medicalLetterName === 'string' ? body.medicalLetterName : existing.medicalLetterName),
        medicalLetterSize:
          body.medicalLetterDataUrl === ''
            ? undefined
            : (typeof body.medicalLetterSize === 'number' ? body.medicalLetterSize : existing.medicalLetterSize),
        hasMedicalLetter: body.medicalLetterDataUrl === '' ? false : Boolean(body.medicalLetterDataUrl || existing.hasMedicalLetter),
        updatedAt: nowIso,
      };

      await updateDoc(ref, {
        leaveType: String(updated.leaveType).slice(0, 48),
        startDate: updated.startDate.slice(0, 20),
        endDate: updated.endDate.slice(0, 20),
        workingDays: updated.workingDays,
        coveringOfficerId: covId ? cleanIdPart(covId) : deleteField(),
        recommendOfficerId: recId ? cleanIdPart(recId) : deleteField(),
        approveOfficerId: appId ? cleanIdPart(appId) : deleteField(),
        details: buildLeaveDetailsForFirestore(updated),
        updatedByUid: cleanIdPart(actorUid),
        updatedAt: serverTimestamp(),
      });
      await appendLeaveAudit(ctx, me, 'EDIT_LEAVE_OFFICERS', leaveId, `Updated pending leave details (${existing.refNumber})`);
      return { request: updated } as T;
    }

    if (subAction === 'correct' && m === 'POST') {
      const nextLeaveType = (body.leaveType as LeaveType) || existing.leaveType;
      const nextStart = String(body.startDate || existing.startDate);
      const nextEnd = String(body.endDate || existing.endDate);
      const nextDays = round2(Number(body.workingDays ?? existing.workingDays));
      const nextImpact = (body.balanceImpact as 'VACATION' | 'NO_PAY' | undefined) ?? existing.balanceImpact;
      const nowIso = new Date().toISOString();

      const updated: LeaveRequest = {
        ...existing,
        leaveType: nextLeaveType,
        startDate: nextStart,
        endDate: nextEnd,
        returnToServiceDate: String(body.returnToServiceDate || existing.returnToServiceDate || nextEnd),
        halfDayEdge: normalizeHalfDayEdge(nextLeaveType, body.halfDayEdge as string | undefined),
        workingDays: nextDays,
        balanceImpact: nextImpact,
        lapsedSourceYear: typeof body.lapsedSourceYear === 'string' ? body.lapsedSourceYear : existing.lapsedSourceYear,
        durationMonths: typeof body.durationMonths === 'number' ? body.durationMonths : existing.durationMonths,
        durationDays: typeof body.durationDays === 'number' ? body.durationDays : existing.durationDays,
        medicalCertRef: typeof body.medicalCertRef === 'string' ? body.medicalCertRef : existing.medicalCertRef,
        reason: typeof body.reason === 'string' ? body.reason : existing.reason,
        correctedAt: nowIso,
        correctedBy: me.fullName,
        correctionNote: typeof body.correctionNote === 'string' ? body.correctionNote : '',
        updatedAt: nowIso,
      };

      if (existing.status === 'APPROVED') {
        const applicant = users.find((u) => u.id === existing.userId);
        if (applicant) {
          let adjusted = applyBalanceDelta(
            applicant.balance,
            existing.leaveType,
            existing.workingDays,
            -1,
            existing.balanceImpact
          );
          adjusted = applyBalanceDelta(adjusted, nextLeaveType, nextDays, 1, nextImpact);
          await saveStaffProfileDoc(ctx, { ...applicant, balance: adjusted }, actorUid, savedMap.has(applicant.id));
        }
      }

      await updateDoc(ref, {
        leaveType: String(updated.leaveType).slice(0, 48),
        startDate: updated.startDate.slice(0, 20),
        endDate: updated.endDate.slice(0, 20),
        workingDays: updated.workingDays,
        details: buildLeaveDetailsForFirestore(updated),
        updatedByUid: cleanIdPart(actorUid),
        updatedAt: serverTimestamp(),
      });
      await appendLeaveAudit(ctx, me, 'CORRECT_LEAVE', leaveId, `Corrected ${existing.refNumber} (${nextDays}d)`);
      return { request: updated } as T;
    }

    if (subAction === 'action' && m === 'POST') {
      const act = String(body.action || '').toUpperCase();
      const note = typeof body.note === 'string' ? body.note.trim() : '';
      const nowIso = new Date().toISOString();
      let updated: LeaveRequest = { ...existing, updatedAt: nowIso };

      if (act === 'ACCEPT_COVER') {
        updated = {
          ...updated,
          coveringStatus: 'ACCEPTED',
          coveringAcceptedAt: nowIso,
          coveringAcceptedBy: me.fullName,
        };
      } else if (act === 'RECOMMEND') {
        updated = {
          ...updated,
          status: 'RECOMMENDED',
          recommendedBy: me.fullName,
          recommendedAt: nowIso,
          recommendationNote: note,
        };
      } else if (act === 'APPROVE') {
        const lapsedYear = typeof body.lapsedSourceYear === 'string' ? body.lapsedSourceYear : existing.lapsedSourceYear;
        const verCode =
          existing.verificationCode || `QR-LV-${safeOfficeId.slice(0, 6)}-${Date.now().toString(36).toUpperCase()}`;
        updated = {
          ...updated,
          status: 'APPROVED',
          lapsedSourceYear: lapsedYear,
          reviewedBy: me.fullName,
          reviewedAt: nowIso,
          reviewNote: note,
          verificationCode: verCode,
        };
        if (existing.status !== 'APPROVED') {
          const applicant = users.find((u) => u.id === existing.userId);
          if (applicant) {
            let nextBal = applicant.balance;
            let nextPast = applicant.pastBalances ? { ...applicant.pastBalances } : undefined;
            if (existing.leaveType === 'LAPSED' && lapsedYear) {
              nextPast = nextPast || {};
              const prev =
                nextPast[lapsedYear] ||
                getDefaultPastYearBalance(Number(lapsedYear), applicant.appointmentType, cfg.rules);
              nextPast[lapsedYear] = {
                ...prev,
                vacationUsed: round2((prev.vacationUsed || 0) + existing.workingDays),
              };
            } else {
              nextBal = applyBalanceDelta(
                applicant.balance,
                existing.leaveType,
                existing.workingDays,
                1,
                existing.balanceImpact
              );
            }
            await saveStaffProfileDoc(
              ctx,
              { ...applicant, balance: nextBal, pastBalances: nextPast },
              actorUid,
              savedMap.has(applicant.id)
            );
          }
        }
      } else if (act === 'REJECT') {
        updated = {
          ...updated,
          status: 'REJECTED',
          reviewedBy: me.fullName,
          reviewedAt: nowIso,
          reviewNote: note,
        };
      } else if (act === 'REVERSE' || act === 'CANCEL') {
        if (existing.status === 'APPROVED') {
          const applicant = users.find((u) => u.id === existing.userId);
          if (applicant) {
            const restored = applyBalanceDelta(
              applicant.balance,
              existing.leaveType,
              existing.workingDays,
              -1,
              existing.balanceImpact
            );
            await saveStaffProfileDoc(ctx, { ...applicant, balance: restored }, actorUid, savedMap.has(applicant.id));
          }
        }
        updated = {
          ...updated,
          status: act === 'CANCEL' ? 'CANCELLED' : 'REVERSED',
          reversedAt: nowIso,
          reverseReason: note,
        };
      }

      await updateDoc(ref, {
        status: updated.status,
        details: buildLeaveDetailsForFirestore(updated),
        updatedByUid: cleanIdPart(actorUid),
        updatedAt: serverTimestamp(),
      });
      await appendLeaveAudit(ctx, me, `LEAVE_${act}`, leaveId, `${act} on ${existing.refNumber} ${note ? `(${note})` : ''}`);
      return { request: updated } as T;
    }
  }

  // 3. Field Duties
  if (path === '/api/field-duties' && m === 'GET') {
    const fieldDuties = await fetchFieldDuties(ctx);
    return { fieldDuties } as T;
  }

  if (path === '/api/field-duties' && m === 'POST') {
    const { me, users } = await resolveCurrentLeaveUser(ctx);
    const existingList = await fetchFieldDuties(ctx);
    const dutyDate = String(body.dutyDate || '');
    const appId = typeof body.approveOfficerId === 'string' ? body.approveOfficerId.trim() : '';
    const approver = users.find((u) => u.id === appId);
    const yr = dutyDate.slice(0, 4) || String(new Date().getFullYear());
    const seq = String(existingList.length + 1).padStart(4, '0');
    const id = `fd_${safeOfficeId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    const fd: FieldDutyEntry = {
      id,
      refNumber: `FD/${yr}/${seq}`,
      userId: me.id,
      employeeCode: me.employeeCode,
      employeeName: me.fullName,
      designation: me.designation,
      division: me.division,
      dutyDate,
      officeArrivalTime: String(body.officeArrivalTime || ''),
      outTime: String(body.outTime || ''),
      inTime: String(body.inTime || ''),
      serviceEndTime: String(body.serviceEndTime || ''),
      fieldHours: round2(Number(body.fieldHours || 0)),
      distanceKm: typeof body.distanceKm === 'number' ? round2(Math.max(0, body.distanceKm)) : undefined,
      purpose: String(body.purpose || '').trim(),
      location: String(body.location || '').trim(),
      approveOfficerId: appId || undefined,
      approveOfficerName: approver?.fullName,
      status: 'PENDING',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await setDoc(doc(db, 'leave_field_duties', id), {
      officeId: safeOfficeId,
      districtId: safeDistrictId,
      userId: cleanIdPart(me.id),
      refNumber: fd.refNumber,
      dutyDate: fd.dutyDate.slice(0, 20),
      status: 'PENDING',
      ...(appId ? { approveOfficerId: cleanIdPart(appId) } : {}),
      details: stripUndefined(fd),
      updatedByUid: cleanIdPart(actorUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { fieldDuty: fd } as T;
  }

  if (path === '/api/field-duties/check' && m === 'POST') {
    const { me } = await resolveCurrentLeaveUser(ctx);
    const list = await fetchFieldDuties(ctx);
    const nowIso = new Date().toISOString();
    let updatedCount = 0;
    for (const fd of list) {
      const matchSingle = body.id && fd.id === body.id;
      const matchBatch =
        !body.id &&
        body.userId &&
        body.month &&
        fd.userId === body.userId &&
        fd.dutyDate.startsWith(String(body.month)) &&
        fd.status === 'APPROVED';
      if (matchSingle || matchBatch) {
        const next: FieldDutyEntry = {
          ...fd,
          checkedById: me.id,
          checkedByName: me.fullName,
          checkedAt: nowIso,
          checkNote: typeof body.checkNote === 'string' ? body.checkNote : '',
          updatedAt: nowIso,
        };
        await updateDoc(doc(db, 'leave_field_duties', fd.id), {
          details: stripUndefined(next),
          updatedByUid: cleanIdPart(actorUid),
          updatedAt: serverTimestamp(),
        });
        updatedCount += 1;
      }
    }
    return { updatedCount } as T;
  }

  const fdActionMatch = path.match(/^\/api\/field-duties\/([^/]+)\/action$/);
  if (fdActionMatch && m === 'POST') {
    const id = decodeURIComponent(fdActionMatch[1]);
    const ref = doc(db, 'leave_field_duties', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Field duty record not found.');
    const existing = (snap.data() as { details: FieldDutyEntry }).details;
    const { me } = await resolveCurrentLeaveUser(ctx);
    const act = String(body.action || 'APPROVE').toUpperCase();
    const status = act === 'REJECT' ? 'REJECTED' : 'APPROVED';
    const nowIso = new Date().toISOString();
    const next: FieldDutyEntry = {
      ...existing,
      status,
      approvedBy: me.fullName,
      approvedAt: nowIso,
      approvalNote: typeof body.note === 'string' ? body.note : '',
      updatedAt: nowIso,
    };
    await updateDoc(ref, {
      status,
      details: stripUndefined(next),
      updatedByUid: cleanIdPart(actorUid),
      updatedAt: serverTimestamp(),
    });
    return { fieldDuty: next } as T;
  }

  const fdIdMatch = path.match(/^\/api\/field-duties\/([^/]+)$/);
  if (fdIdMatch) {
    const id = decodeURIComponent(fdIdMatch[1]);
    const ref = doc(db, 'leave_field_duties', id);
    if (m === 'DELETE') {
      await deleteDoc(ref);
      return { ok: true } as T;
    }
    if (m === 'PATCH') {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Field duty record not found.');
      const existing = (snap.data() as { details: FieldDutyEntry }).details;
      const { me, users } = await resolveCurrentLeaveUser(ctx);
      const appId = typeof body.approveOfficerId === 'string' ? body.approveOfficerId.trim() : existing.approveOfficerId || '';
      const approver = users.find((u) => u.id === appId);
      const nowIso = new Date().toISOString();
      const next: FieldDutyEntry = {
        ...existing,
        dutyDate: String(body.dutyDate || existing.dutyDate),
        officeArrivalTime: typeof body.officeArrivalTime === 'string' ? body.officeArrivalTime : existing.officeArrivalTime,
        outTime: String(body.outTime || existing.outTime),
        inTime: String(body.inTime || existing.inTime),
        serviceEndTime: String(body.serviceEndTime || existing.serviceEndTime),
        fieldHours: typeof body.fieldHours === 'number' ? round2(body.fieldHours) : existing.fieldHours,
        distanceKm:
          typeof body.distanceKm === 'number'
            ? round2(Math.max(0, body.distanceKm))
            : existing.distanceKm,
        purpose: typeof body.purpose === 'string' ? body.purpose : existing.purpose,
        location: typeof body.location === 'string' ? body.location : existing.location,
        approveOfficerId: appId || undefined,
        approveOfficerName: approver?.fullName || existing.approveOfficerName,
        editedBy: me.fullName,
        editedAt: nowIso,
        editNote: typeof body.editNote === 'string' ? body.editNote : existing.editNote,
        updatedAt: nowIso,
      };
      await updateDoc(ref, {
        dutyDate: next.dutyDate.slice(0, 20),
        approveOfficerId: appId ? cleanIdPart(appId) : deleteField(),
        details: stripUndefined(next),
        updatedByUid: cleanIdPart(actorUid),
        updatedAt: serverTimestamp(),
      });
      return { fieldDuty: next } as T;
    }
  }

  // 4. General 177 / 35A Claims
  if (path === '/api/general-177' && m === 'GET') {
    const claims = await fetchGeneral177Claims(ctx);
    return { claims } as T;
  }

  if (path === '/api/general-177' && m === 'POST') {
    const { me } = await resolveCurrentLeaveUser(ctx);
    const existingList = await fetchGeneral177Claims(ctx);
    const items = Array.isArray(body.items) ? (body.items as General177LineItem[]) : [];
    const otItems = Array.isArray(body.overtimeItems) ? (body.overtimeItems as OvertimeLineItem[]) : [];
    const totals = computeClaimTotals(items, otItems);
    const fType = body.formType === 'GEN_35A' || body.claimKind === 'OVERTIME' ? 'GEN_35A' : 'GEN_177';
    const prefix = fType === 'GEN_35A' ? 'G35A' : 'G177';
    const claimMonth = String(body.claimMonth || new Date().toISOString().slice(0, 7));
    const seq = String(existingList.length + 1).padStart(4, '0');
    const id = `g177_${safeOfficeId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const status = body.submitNow ? 'SUBMITTED' : 'DRAFT';

    const claim: General177Claim = {
      id,
      refNumber: `${prefix}/${claimMonth.slice(0, 4)}/${seq}`,
      formType: fType,
      claimKind: (body.claimKind as General177Claim['claimKind']) || (fType === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY'),
      userId: me.id,
      employeeCode: me.employeeCode,
      nic: me.nic || '',
      employeeName: me.fullName,
      designation: me.designation,
      division: me.division,
      claimMonth,
      headquarters: String(body.headquarters || ctx.officeName || 'Divisional Secretariat'),
      salaryScale: typeof body.salaryScale === 'string' ? body.salaryScale : undefined,
      basicSalary: typeof body.basicSalary === 'number' ? body.basicSalary : undefined,
      combinedAllowanceRate: typeof body.combinedAllowanceRate === 'number' ? body.combinedAllowanceRate : undefined,
      overtimeHourlyRate: typeof body.overtimeHourlyRate === 'number' ? body.overtimeHourlyRate : undefined,
      vehicleType: typeof body.vehicleType === 'string' ? body.vehicleType : undefined,
      vehicleRegNo: typeof body.vehicleRegNo === 'string' ? body.vehicleRegNo : undefined,
      mileageRate: typeof body.mileageRate === 'number' ? body.mileageRate : undefined,
      voteHead: typeof body.voteHead === 'string' ? body.voteHead : undefined,
      declarationNote: typeof body.declarationNote === 'string' ? body.declarationNote : undefined,
      items: totals.normalizedItems,
      overtimeItems: totals.normalizedOt,
      totalDistanceKm: totals.totalDistanceKm,
      totalFareAmount: totals.totalFareAmount,
      totalSubsistenceAmount: totals.totalSubsistenceAmount,
      totalLodgingAmount: totals.totalLodgingAmount,
      totalOtherExpenses: totals.totalOtherExpenses,
      totalOvertimeHours: totals.totalOvertimeHours,
      totalOvertimeAmount: totals.totalOvertimeAmount,
      totalClaimedAmount: totals.totalClaimedAmount,
      originalTotalClaimedAmount: totals.totalClaimedAmount,
      status,
      submittedAt: status === 'SUBMITTED' ? nowIso : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await setDoc(doc(db, 'leave_general_177', id), {
      officeId: safeOfficeId,
      districtId: safeDistrictId,
      userId: cleanIdPart(me.id),
      refNumber: claim.refNumber,
      formType: fType,
      claimMonth: claimMonth.slice(0, 16),
      status,
      totalClaimedAmount: claim.totalClaimedAmount,
      details: stripUndefined(claim),
      updatedByUid: cleanIdPart(actorUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { claim } as T;
  }

  const g177SubMatch = path.match(/^\/api\/general-177\/([^/]+)\/(action|ack-payment-ready)$/);
  if (g177SubMatch && m === 'POST') {
    const id = decodeURIComponent(g177SubMatch[1]);
    const sub = g177SubMatch[2];
    const ref = doc(db, 'leave_general_177', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('General 177 claim not found.');
    const existing = (snap.data() as { details: General177Claim }).details;
    const { me } = await resolveCurrentLeaveUser(ctx);
    const nowIso = new Date().toISOString();
    const note = typeof body.note === 'string' ? body.note : '';
    const act = sub === 'ack-payment-ready' ? 'ACK_PAYMENT_READY' : String(body.action || '');

    let next: General177Claim = { ...existing, updatedAt: nowIso };
    if (act === 'CHECK') {
      next = { ...next, status: 'CHECKED', checkedById: me.id, checkedByName: me.fullName, checkedAt: nowIso, checkedNote: note };
    } else if (act === 'PAY_RECOMMEND') {
      next = {
        ...next,
        status: 'PAY_RECOMMENDED',
        payRecommendedById: me.id,
        payRecommendedByName: me.fullName,
        payRecommendedAt: nowIso,
        payRecommendNote: note,
      };
    } else if (act === 'GEN177_APPROVE') {
      next = {
        ...next,
        status: 'GEN177_APPROVED',
        gen177ApprovedById: me.id,
        gen177ApprovedByName: me.fullName,
        gen177ApprovedAt: nowIso,
        gen177ApproveNote: note,
      };
    } else if (act === 'ACCOUNTS_PREPARE') {
      const passedItemsPatch = Array.isArray(body.items) ? (body.items as Partial<General177LineItem>[]) : [];
      const passedOtPatch = Array.isArray(body.overtimeItems) ? (body.overtimeItems as Partial<OvertimeLineItem>[]) : [];
      const mergedItems = existing.items.map((it, idx) => ({ ...it, ...(passedItemsPatch[idx] || {}) }));
      const mergedOt = (existing.overtimeItems || []).map((ot, idx) => ({ ...ot, ...(passedOtPatch[idx] || {}) }));
      const passedAmount = round2(Number(body.passedAmount ?? existing.totalClaimedAmount));
      const deductionsAmount = round2(Number(body.deductionsAmount || 0));
      const netPayableAmount = Math.max(0, round2(passedAmount - deductionsAmount));
      next = {
        ...next,
        status: 'PAYMENT_PREPARED',
        voucherNo: String(body.voucherNo || existing.voucherNo || ''),
        voucherDate: String(body.voucherDate || existing.voucherDate || nowIso.slice(0, 10)),
        voteHead: String(body.voteHead || existing.voteHead || ''),
        items: mergedItems,
        overtimeItems: mergedOt,
        passedAmount,
        deductionsAmount,
        netPayableAmount,
        voucherAdjusted: passedAmount !== existing.totalClaimedAmount || deductionsAmount > 0,
        paymentPreparedById: me.id,
        paymentPreparedByName: me.fullName,
        paymentPreparedAt: nowIso,
        accountsCheckById: me.id,
        accountsCheckByName: me.fullName,
        accountsCheckedAt: nowIso,
        accountsCheckNote: String(body.accountsCheckNote || note || ''),
        accountBranchNote: String(body.accountBranchNote || note || ''),
      };
    } else if (act === 'PAY_APPROVE') {
      next = {
        ...next,
        status: 'PAY_APPROVED',
        payApprovedById: me.id,
        payApprovedByName: me.fullName,
        payApprovedAt: nowIso,
        payApproveNote: note,
        paymentReadyNotifiedAt: nowIso,
        paymentReadyMessage: `Approved for payment (${existing.refNumber})`,
      };
    } else if (act === 'RETURN') {
      next = { ...next, status: 'RETURNED', returnedBy: me.fullName, returnedAt: nowIso, returnReason: note };
    } else if (act === 'REJECT') {
      next = { ...next, status: 'REJECTED', returnedBy: me.fullName, returnedAt: nowIso, returnReason: note };
    } else if (act === 'ACK_PAYMENT_READY') {
      next = { ...next, paymentReadyAckAt: nowIso };
    }

    await updateDoc(ref, {
      status: next.status,
      totalClaimedAmount: next.totalClaimedAmount,
      details: stripUndefined(next),
      updatedByUid: cleanIdPart(actorUid),
      updatedAt: serverTimestamp(),
    });
    return { claim: next } as T;
  }

  const g177IdMatch = path.match(/^\/api\/general-177\/([^/]+)$/);
  if (g177IdMatch) {
    const id = decodeURIComponent(g177IdMatch[1]);
    const ref = doc(db, 'leave_general_177', id);
    if (m === 'DELETE') {
      await deleteDoc(ref);
      return { ok: true } as T;
    }
    if (m === 'PATCH') {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('General 177 claim not found.');
      const existing = (snap.data() as { details: General177Claim }).details;
      const items = Array.isArray(body.items) ? (body.items as General177LineItem[]) : existing.items;
      const otItems = Array.isArray(body.overtimeItems)
        ? (body.overtimeItems as OvertimeLineItem[])
        : existing.overtimeItems || [];
      const totals = computeClaimTotals(items, otItems);
      const fType = body.formType === 'GEN_35A' || body.claimKind === 'OVERTIME' ? 'GEN_35A' : 'GEN_177';
      const nextStatus =
        body.submitNow && (existing.status === 'DRAFT' || existing.status === 'RETURNED')
          ? 'SUBMITTED'
          : existing.status;
      const nowIso = new Date().toISOString();
      const next: General177Claim = {
        ...existing,
        formType: fType,
        claimKind: (body.claimKind as General177Claim['claimKind']) || existing.claimKind,
        claimMonth: String(body.claimMonth || existing.claimMonth),
        headquarters: String(body.headquarters || existing.headquarters || ''),
        salaryScale: typeof body.salaryScale === 'string' ? body.salaryScale : existing.salaryScale,
        basicSalary: typeof body.basicSalary === 'number' ? body.basicSalary : existing.basicSalary,
        combinedAllowanceRate:
          typeof body.combinedAllowanceRate === 'number' ? body.combinedAllowanceRate : existing.combinedAllowanceRate,
        overtimeHourlyRate:
          typeof body.overtimeHourlyRate === 'number' ? body.overtimeHourlyRate : existing.overtimeHourlyRate,
        vehicleType: typeof body.vehicleType === 'string' ? body.vehicleType : existing.vehicleType,
        vehicleRegNo: typeof body.vehicleRegNo === 'string' ? body.vehicleRegNo : existing.vehicleRegNo,
        mileageRate: typeof body.mileageRate === 'number' ? body.mileageRate : existing.mileageRate,
        voteHead: typeof body.voteHead === 'string' ? body.voteHead : existing.voteHead,
        declarationNote: typeof body.declarationNote === 'string' ? body.declarationNote : existing.declarationNote,
        items: totals.normalizedItems,
        overtimeItems: totals.normalizedOt,
        totalDistanceKm: totals.totalDistanceKm,
        totalFareAmount: totals.totalFareAmount,
        totalSubsistenceAmount: totals.totalSubsistenceAmount,
        totalLodgingAmount: totals.totalLodgingAmount,
        totalOtherExpenses: totals.totalOtherExpenses,
        totalOvertimeHours: totals.totalOvertimeHours,
        totalOvertimeAmount: totals.totalOvertimeAmount,
        totalClaimedAmount: totals.totalClaimedAmount,
        originalTotalClaimedAmount: existing.originalTotalClaimedAmount ?? totals.totalClaimedAmount,
        status: nextStatus,
        submittedAt: nextStatus === 'SUBMITTED' && !existing.submittedAt ? nowIso : existing.submittedAt,
        updatedAt: nowIso,
      };
      await updateDoc(ref, {
        formType: fType,
        claimMonth: next.claimMonth.slice(0, 16),
        status: next.status,
        totalClaimedAmount: next.totalClaimedAmount,
        details: stripUndefined(next),
        updatedByUid: cleanIdPart(actorUid),
        updatedAt: serverTimestamp(),
      });
      return { claim: next } as T;
    }
  }

  // 5. Attendance & Overtime
  if (path === '/api/attendance' && m === 'GET') {
    const [attendance, missedAcks] = await Promise.all([fetchAttendanceRecords(ctx), fetchMissedAcks(ctx)]);
    return { attendance, missedAcks } as T;
  }

  if (path === '/api/attendance/ack-missed' && m === 'POST') {
    const { me } = await resolveCurrentLeaveUser(ctx);
    const ackDate = String(body.date || new Date().toISOString().slice(0, 10));
    const ackId = `ack_${safeOfficeId}_${cleanIdPart(me.id)}_${ackDate.replace(/[^0-9]/g, '')}`;
    const acknowledgedAt = new Date().toISOString();
    await setDoc(doc(db, 'leave_missed_acks', ackId), {
      officeId: safeOfficeId,
      districtId: safeDistrictId,
      userId: cleanIdPart(me.id),
      date: ackDate.slice(0, 20),
      ...(typeof body.recordId === 'string' && body.recordId ? { recordId: String(body.recordId).slice(0, 128) } : {}),
      ...(typeof body.reason === 'string' && body.reason ? { reason: String(body.reason).slice(0, 500) } : {}),
      acknowledgedAt,
      acknowledgedBy: String(me.fullName || 'Officer').slice(0, 150),
      createdAt: serverTimestamp(),
    });
    return { ok: true } as T;
  }

  if (path === '/api/attendance/import-pdf' && m === 'POST') {
    const { me, users, savedMap } = await resolveCurrentLeaveUser(ctx);
    const rows = Array.isArray(body.rows) ? (body.rows as Array<Record<string, unknown>>) : [];
    const bindFp = Boolean(body.bindFingerprintIds);
    const unmatched: { fingerprintId: string; staffName: string; date: string }[] = [];
    let importedCount = 0;
    let updatedFieldDutyCount = 0;
    const nowIso = new Date().toISOString();

    const existingFieldDuties = await fetchFieldDuties(ctx);
    const fdByUserDate = new Map<string, FieldDutyEntry[]>();
    for (const fd of existingFieldDuties) {
      const key = `${fd.userId}_${fd.dutyDate}`;
      const list = fdByUserDate.get(key) || [];
      list.push(fd);
      fdByUserDate.set(key, list);
    }

    const toMinutes = (hhmm: string): number | null => {
      const mt = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
      if (!mt) return null;
      return Number(mt[1]) * 60 + Number(mt[2]);
    };

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const fpId = String(r.fingerprintId || '').trim();
      const dt = String(r.date || '').slice(0, 20);
      const staffName = String(r.staffName || '');
      const targetUser =
        (typeof r.userId === 'string' && users.find((u) => u.id === r.userId)) ||
        users.find((u) => u.fingerprintId && fpId && u.fingerprintId.toUpperCase() === fpId.toUpperCase());
      if (!targetUser) {
        unmatched.push({ fingerprintId: fpId, staffName, date: dt });
        continue;
      }
      if (bindFp && fpId && targetUser.fingerprintId !== fpId) {
        targetUser.fingerprintId = fpId;
        await saveStaffProfileDoc(ctx, targetUser, actorUid, savedMap.has(targetUser.id));
        savedMap.set(targetUser.id, targetUser);
      }
      const fpArr = String(r.officeArrivalTime || '').trim();
      const fpOut = String(r.outTime || '').trim();
      const fpIn = String(r.inTime || '').trim();
      const fpEnd = String(r.serviceEndTime || '').trim();

      const id = `att_${safeOfficeId}_${cleanIdPart(targetUser.id)}_${dt.replace(/[^0-9]/g, '') || i}`;
      const rec: AttendanceRecord = {
        id,
        userId: targetUser.id,
        employeeCode: targetUser.employeeCode,
        fingerprintId: fpId || targetUser.fingerprintId,
        employeeName: targetUser.fullName,
        designation: targetUser.designation,
        division: targetUser.division,
        date: dt,
        officeArrivalTime: fpArr,
        outTime: fpOut,
        inTime: fpIn,
        serviceEndTime: fpEnd,
        punches: Array.isArray(r.punches) ? (r.punches as string[]) : undefined,
        source: 'FINGERPRINT_PDF',
        lateMinutes: 0,
        extraStayMinutes: 0,
        lateCoverStatus: 'NONE',
        overtimeHours: 0,
        overtimeStatus: 'NONE',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await setDoc(doc(db, 'leave_attendance', id), {
        officeId: safeOfficeId,
        districtId: safeDistrictId,
        userId: cleanIdPart(targetUser.id),
        date: dt,
        overtimeHours: 0,
        overtimeStatus: 'NONE',
        details: stripUndefined(rec),
        updatedByUid: cleanIdPart(actorUid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      importedCount += 1;

      // Auto-correct any matching Field Duty records on that date with verified fingerprint times
      const matchingFds = fdByUserDate.get(`${targetUser.id}_${dt}`) || [];
      for (const fd of matchingFds) {
        const nextArr = fpArr || fd.officeArrivalTime || '';
        const nextOut = fpOut || fd.outTime;
        const nextIn = fpIn || fd.inTime || '';
        const nextEnd = fpEnd && fpEnd !== nextOut ? fpEnd : fd.serviceEndTime || '';
        const changed =
          nextArr !== (fd.officeArrivalTime || '') ||
          nextOut !== fd.outTime ||
          nextIn !== (fd.inTime || '') ||
          (nextEnd && nextEnd !== (fd.serviceEndTime || ''));
        if (!changed) continue;
        let nextHours = fd.fieldHours;
        const sMin = toMinutes(nextOut);
        const eMin = toMinutes(nextEnd || nextIn);
        if (sMin !== null && eMin !== null && eMin > sMin) {
          nextHours = round2((eMin - sMin) / 60);
        }
        const updatedFd: FieldDutyEntry = {
          ...fd,
          officeArrivalTime: nextArr,
          outTime: nextOut,
          inTime: nextIn,
          serviceEndTime: nextEnd,
          fieldHours: nextHours,
          editedBy: fd.editedBy || 'Fingerprint Auto-Sync',
          editedAt: nowIso,
          editNote: 'Auto-synced arrival/out/in times from fingerprint attendance record',
          updatedAt: nowIso,
        };
        await updateDoc(doc(db, 'leave_field_duties', fd.id), {
          details: stripUndefined(updatedFd),
          updatedByUid: cleanIdPart(actorUid),
          updatedAt: serverTimestamp(),
        });
        updatedFieldDutyCount += 1;
      }
    }

    await appendLeaveAudit(
      ctx,
      me,
      'IMPORT_FINGERPRINT_PDF',
      undefined,
      `Imported ${importedCount} fingerprint rows; auto-updated ${updatedFieldDutyCount} field duty record(s)`
    );
    return { importedCount, updatedFieldDutyCount, unmatched } as T;
  }

  if (path === '/api/attendance' && m === 'POST') {
    const { me, users } = await resolveCurrentLeaveUser(ctx);
    const targetId = typeof body.userId === 'string' && body.userId ? body.userId : me.id;
    const target = users.find((u) => u.id === targetId) || me;
    const otHours = round2(Number(body.overtimeHours || 0));
    const otRate = body.overtimeHourlyRate ? Number(body.overtimeHourlyRate) : undefined;
    const otStatus = otHours > 0 && body.submitOvertime ? 'PENDING' : 'NONE';
    const otApproverId = otStatus === 'PENDING' && typeof body.overtimeApproveOfficerId === 'string'
      ? body.overtimeApproveOfficerId
      : '';
    const otApprover = users.find((u) => u.id === otApproverId);
    const dateStr = String(body.date || new Date().toISOString().slice(0, 10));
    const nowIso = new Date().toISOString();
    const id = `att_${safeOfficeId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const rec: AttendanceRecord = {
      id,
      userId: target.id,
      employeeCode: target.employeeCode,
      fingerprintId: target.fingerprintId,
      employeeName: target.fullName,
      designation: target.designation,
      division: target.division,
      date: dateStr,
      officeArrivalTime: String(body.officeArrivalTime || ''),
      outTime: String(body.outTime || ''),
      inTime: String(body.inTime || ''),
      serviceEndTime: String(body.serviceEndTime || ''),
      lateMinutes: 0,
      extraStayMinutes: 0,
      lateCoverStatus: String(body.lateCoverStatus || 'NONE'),
      lateCoverNote: typeof body.lateCoverNote === 'string' ? body.lateCoverNote : undefined,
      missedFingerprintNote: typeof body.missedFingerprintNote === 'string' ? body.missedFingerprintNote : undefined,
      overtimeHours: otHours,
      overtimeHourlyRate: otRate,
      overtimeAmount: otRate !== undefined ? round2(otHours * otRate) : undefined,
      overtimePurpose: typeof body.overtimePurpose === 'string' ? body.overtimePurpose : undefined,
      overtimeStatus: otStatus,
      overtimeApproveOfficerId: otApproverId || undefined,
      overtimeApproveOfficerName: otApprover?.fullName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await setDoc(doc(db, 'leave_attendance', id), {
      officeId: safeOfficeId,
      districtId: safeDistrictId,
      userId: cleanIdPart(target.id),
      date: dateStr.slice(0, 20),
      overtimeHours: otHours,
      overtimeStatus: otStatus,
      ...(otApproverId ? { overtimeApproveOfficerId: cleanIdPart(otApproverId) } : {}),
      details: stripUndefined(rec),
      updatedByUid: cleanIdPart(actorUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { record: rec } as T;
  }

  const attOtMatch = path.match(/^\/api\/attendance\/([^/]+)\/overtime-action$/);
  if (attOtMatch && m === 'POST') {
    const id = decodeURIComponent(attOtMatch[1]);
    const ref = doc(db, 'leave_attendance', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Attendance record not found.');
    const existing = (snap.data() as { details: AttendanceRecord }).details;
    const { me } = await resolveCurrentLeaveUser(ctx);
    const nextStatus = String(body.action || '').toUpperCase() === 'REJECT' ? 'REJECTED' : 'APPROVED';
    const nowIso = new Date().toISOString();
    const next: AttendanceRecord = {
      ...existing,
      overtimeStatus: nextStatus,
      overtimeApprovedBy: me.fullName,
      overtimeApprovedAt: nowIso,
      overtimeApprovalNote: typeof body.note === 'string' ? body.note : '',
      updatedAt: nowIso,
    };
    await updateDoc(ref, {
      overtimeStatus: nextStatus,
      details: stripUndefined(next),
      updatedByUid: cleanIdPart(actorUid),
      updatedAt: serverTimestamp(),
    });
    return { record: next } as T;
  }

  const attIdMatch = path.match(/^\/api\/attendance\/([^/]+)$/);
  if (attIdMatch) {
    const id = decodeURIComponent(attIdMatch[1]);
    const ref = doc(db, 'leave_attendance', id);
    if (m === 'DELETE') {
      await deleteDoc(ref);
      return { ok: true } as T;
    }
    if (m === 'PATCH') {
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Attendance record not found.');
      const existing = (snap.data() as { details: AttendanceRecord }).details;
      const { me, users } = await resolveCurrentLeaveUser(ctx);
      const otHours = typeof body.overtimeHours === 'number' ? round2(body.overtimeHours) : existing.overtimeHours;
      const otRate =
        typeof body.overtimeHourlyRate === 'number' ? body.overtimeHourlyRate : existing.overtimeHourlyRate;
      const otStatus =
        otHours > 0 && body.submitOvertime
          ? 'PENDING'
          : otHours <= 0
            ? 'NONE'
            : existing.overtimeStatus;
      const otApproverId =
        otStatus === 'PENDING' && typeof body.overtimeApproveOfficerId === 'string'
          ? body.overtimeApproveOfficerId
          : existing.overtimeApproveOfficerId || '';
      const otApprover = users.find((u) => u.id === otApproverId);
      const nowIso = new Date().toISOString();

      const next: AttendanceRecord = {
        ...existing,
        officeArrivalTime: String(body.officeArrivalTime ?? existing.officeArrivalTime),
        outTime: String(body.outTime ?? existing.outTime),
        inTime: String(body.inTime ?? existing.inTime),
        serviceEndTime: String(body.serviceEndTime ?? existing.serviceEndTime),
        lateCoverStatus: String(body.lateCoverStatus ?? existing.lateCoverStatus),
        lateCoverNote: typeof body.lateCoverNote === 'string' ? body.lateCoverNote : existing.lateCoverNote,
        missedFingerprintNote:
          typeof body.missedFingerprintNote === 'string' ? body.missedFingerprintNote : existing.missedFingerprintNote,
        overtimeHours: otHours,
        overtimeHourlyRate: otRate,
        overtimeAmount: otRate !== undefined ? round2(otHours * otRate) : existing.overtimeAmount,
        overtimePurpose: typeof body.overtimePurpose === 'string' ? body.overtimePurpose : existing.overtimePurpose,
        overtimeStatus: otStatus,
        overtimeApproveOfficerId: otApproverId || undefined,
        overtimeApproveOfficerName: otApprover?.fullName || existing.overtimeApproveOfficerName,
        ...(body.isFinalEdit
          ? {
              finalEditedBy: me.fullName,
              finalEditedAt: nowIso,
              finalEditNote: typeof body.finalEditNote === 'string' ? body.finalEditNote : existing.finalEditNote,
            }
          : { userEditedBy: me.fullName, userEditedAt: nowIso }),
        isFinalLocked: typeof body.isFinalLocked === 'boolean' ? body.isFinalLocked : existing.isFinalLocked,
        updatedAt: nowIso,
      };
      await updateDoc(ref, {
        overtimeHours: otHours,
        overtimeStatus: otStatus,
        overtimeApproveOfficerId: otApproverId ? cleanIdPart(otApproverId) : deleteField(),
        details: stripUndefined(next),
        updatedByUid: cleanIdPart(actorUid),
        updatedAt: serverTimestamp(),
      });
      return { record: next } as T;
    }
  }

  // 6. Staff / Users Management
  if (path === '/api/staff/covering-options' && m === 'GET') {
    const { users } = await resolveCurrentLeaveUser(ctx);
    return { staff: users.filter((u) => u.active).map(toDirectoryEntry) } as T;
  }

  if (path === '/api/users' && m === 'GET') {
    const { users } = await resolveCurrentLeaveUser(ctx);
    return { users } as T;
  }

  if (path === '/api/users' && m === 'POST') {
    const { me, cfg } = await resolveCurrentLeaveUser(ctx);
    const uid = `manual_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const appt = (body.appointmentType as StaffUser['appointmentType']) || 'PERMANENT';
    const newUser: StaffUser = {
      id: uid,
      employeeCode: String(body.employeeCode || body.nic || uid.slice(0, 8)).toUpperCase(),
      fingerprintId: String(body.fingerprintId || ''),
      nic: String(body.nic || '').toUpperCase(),
      username: typeof body.username === 'string' ? body.username : undefined,
      email: String(body.email || ''),
      fullName: String(body.fullName || 'Officer'),
      designation: String(body.designation || 'Officer'),
      division: resolveLeaveDivisionValue({
        division: typeof body.division === 'string' ? body.division : '',
        designation: String(body.designation || 'Officer'),
      }),
      gnDivision: typeof body.gnDivision === 'string' ? body.gnDivision : undefined,
      workStation: body.workStation as StaffUser['workStation'],
      fingerprintPolicy: body.fingerprintPolicy as StaffUser['fingerprintPolicy'],
      fingerprintRequiredDay: typeof body.fingerprintRequiredDay === 'number' ? body.fingerprintRequiredDay : undefined,
      role: (body.role as UserRole) || 'USER',
      isClaimOfficer: Boolean(body.isClaimOfficer),
      isFinancialOfficer: Boolean(body.isFinancialOfficer),
      isPayApproveOfficer: Boolean(body.isPayApproveOfficer),
      isAccountsBranchOfficer: Boolean(body.isAccountsBranchOfficer),
      isAccountant: Boolean(body.isAccountant),
      assignedDesignations: Array.isArray(body.assignedDesignations)
        ? (body.assignedDesignations as string[])
        : undefined,
      appointmentType: appt,
      appointmentDate: typeof body.appointmentDate === 'string' ? body.appointmentDate : undefined,
      active: true,
      balance: createInitialBalance(appt, cfg.rules, new Date().getFullYear(), Number(body.carriedForward || 0)),
      createdAt: new Date().toISOString(),
    };
    await saveStaffProfileDoc(ctx, newUser, actorUid, false);
    await appendLeaveAudit(ctx, me, 'CREATE_LEAVE_USER', uid, `Created leave profile for ${newUser.fullName}`);
    return { user: newUser } as T;
  }

  if (path === '/api/users/bulk-import' && m === 'POST') {
    const { me, users, cfg } = await resolveCurrentLeaveUser(ctx);
    const rows = Array.isArray(body.rows) ? (body.rows as Array<Record<string, unknown>>) : [];
    let createdCount = 0;
    const skipped: { row: number; name: string; nic: string; reason: string }[] = [];
    const credentials: { employeeCode: string; fullName: string; nic: string; role: UserRole; tempPassword: string }[] = [];

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const nic = String(r.nic || '').toUpperCase().trim();
      const fullName = String(r.fullName || '').trim();
      if (!fullName || !nic) {
        skipped.push({ row: i + 1, name: fullName, nic, reason: 'Missing fullName or NIC' });
        continue;
      }
      const existing = users.find((u) => (u.nic || '').toUpperCase() === nic);
      const id = existing?.id || `imp_${nic.replace(/[^A-Z0-9]/g, '')}`;
      const nextUser: StaffUser = {
        ...(existing ||
          makeDefaultStaffUser(
            {
              uid: id,
              email: String(r.email || ''),
              nic,
              displayName: fullName,
              designation: String(r.designation || 'Officer'),
              division: resolveLeaveDivisionValue({
                division: typeof r.division === 'string' ? r.division : '',
                designation: String(r.designation || 'Officer'),
              }),
              role: 'staff',
            },
            ctx.officeName,
            cfg.rules
          )),
        employeeCode: existing?.employeeCode || nic,
        nic,
        fullName,
        designation: String(r.designation || existing?.designation || 'Officer'),
        division: resolveLeaveDivisionValue({
          division: String(r.division || existing?.division || ''),
          designation: String(r.designation || existing?.designation || 'Officer'),
        }),
        gnDivision: typeof r.gnDivision === 'string' ? r.gnDivision : existing?.gnDivision,
        workStation: (r.workStation as StaffUser['workStation']) || existing?.workStation,
        role: (r.role as UserRole) || existing?.role || 'USER',
      };
      await saveStaffProfileDoc(ctx, nextUser, actorUid, undefined);
      createdCount += 1;
      credentials.push({
        employeeCode: nextUser.employeeCode,
        fullName: nextUser.fullName,
        nic,
        role: nextUser.role,
        tempPassword: 'SSO Login',
      });
    }
    await appendLeaveAudit(ctx, me, 'BULK_IMPORT_USERS', undefined, `Imported/updated ${createdCount} staff profile(s)`);
    return { createdCount, skipped, credentials } as T;
  }

  if (path === '/api/users/reset-unchanged-passwords' && m === 'POST') {
    return { updatedCount: 0 } as T;
  }

  const userSubMatch = path.match(
    /^\/api\/users\/([^/]+)\/(workflow-roles|leave-officer-scope|adjust-balance|special-note|reset-password|appoint-system-admin)$/
  );
  if (userSubMatch) {
    const targetId = decodeURIComponent(userSubMatch[1]);
    const sub = userSubMatch[2];
    const { me, users, savedMap } = await resolveCurrentLeaveUser(ctx);
    const target = users.find((u) => u.id === targetId);
    if (!target) throw new Error('Staff user not found.');
    const existsInDb = savedMap.has(targetId);

    if (sub === 'workflow-roles' && m === 'PATCH') {
      const updated: StaffUser = {
        ...target,
        isClaimOfficer: Boolean(body.isClaimOfficer),
        isFinancialOfficer: Boolean(body.isFinancialOfficer),
        isPayApproveOfficer: Boolean(body.isPayApproveOfficer),
        isAccountsBranchOfficer: Boolean(body.isAccountsBranchOfficer),
        isAccountant: Boolean(body.isAccountant),
        fingerprintId: typeof body.fingerprintId === 'string' ? body.fingerprintId : target.fingerprintId,
        workStation: (body.workStation as StaffUser['workStation']) || undefined,
        fingerprintPolicy: (body.fingerprintPolicy as StaffUser['fingerprintPolicy']) || undefined,
        fingerprintRequiredDay:
          typeof body.fingerprintRequiredDay === 'number' ? body.fingerprintRequiredDay : undefined,
      };
      await saveStaffProfileDoc(ctx, updated, actorUid, existsInDb);
      await appendLeaveAudit(ctx, me, 'UPDATE_WORKFLOW_ROLES', targetId, `Updated workflow appointments for ${target.fullName}`);
      return { user: updated } as T;
    }

    if (sub === 'leave-officer-scope' && m === 'PATCH') {
      const updated: StaffUser = {
        ...target,
        role: 'LEAVE_OFFICER',
        assignedDesignations: Array.isArray(body.assignedDesignations)
          ? (body.assignedDesignations as string[])
          : [],
      };
      await saveStaffProfileDoc(ctx, updated, actorUid, existsInDb);
      await appendLeaveAudit(ctx, me, 'ASSIGN_LEAVE_OFFICER_SCOPE', targetId, `Configured Leave Officer scope for ${target.fullName}`);
      return { user: updated } as T;
    }

    if (sub === 'adjust-balance' && m === 'POST') {
      const nextBal: LeaveBalance = {
        ...target.balance,
        casualAllocated: Number(body.casualAllocated ?? target.balance.casualAllocated),
        casualUsed: Number(body.casualUsed ?? target.balance.casualUsed),
        vacationAllocated: Number(body.vacationAllocated ?? target.balance.vacationAllocated),
        vacationCarriedForward: Number(body.vacationCarriedForward ?? target.balance.vacationCarriedForward),
        vacationUsed: Number(body.vacationUsed ?? target.balance.vacationUsed),
        medicalAllocated: Number(body.medicalAllocated ?? target.balance.medicalAllocated),
        medicalUsed: Number(body.medicalUsed ?? target.balance.medicalUsed),
        dutyUsed: Number(body.dutyUsed ?? target.balance.dutyUsed),
        noPayUsed: Number(body.noPayUsed ?? target.balance.noPayUsed),
        specialUsed: Number(body.specialUsed ?? (target.balance.specialUsed || 0)),
      };
      const updated: StaffUser = { ...target, balance: nextBal };
      await saveStaffProfileDoc(ctx, updated, actorUid, existsInDb);
      await appendLeaveAudit(ctx, me, 'ADJUST_LEAVE_BALANCE', targetId, `Adjusted balance for ${target.fullName}: ${String(body.reason || '')}`);
      return { user: updated } as T;
    }

    if (sub === 'special-note' && m === 'PUT') {
      const yr = String(body.year || new Date().getFullYear());
      const noteText = String(body.note || '').trim();
      const nextNotes = { ...(target.specialNotes || {}) };
      if (noteText) nextNotes[yr] = noteText;
      else delete nextNotes[yr];
      const updated: StaffUser = { ...target, specialNotes: nextNotes };
      await saveStaffProfileDoc(ctx, updated, actorUid, existsInDb);
      await appendLeaveAudit(ctx, me, 'UPDATE_SPECIAL_NOTE', targetId, `Updated ${yr} Podu 190 note for ${target.fullName}`);
      return { user: updated } as T;
    }

    if (sub === 'appoint-system-admin' && m === 'POST') {
      const updated: StaffUser = { ...target, role: 'SYSTEM_ADMIN' };
      await saveStaffProfileDoc(ctx, updated, actorUid, existsInDb);
      return { deactivatedAdmins: [] } as T;
    }

    if (sub === 'reset-password' && m === 'POST') {
      return { ok: true } as T;
    }
  }

  const userIdMatch = path.match(/^\/api\/users\/([^/]+)$/);
  if (userIdMatch) {
    const targetId = decodeURIComponent(userIdMatch[1]);
    const { me, users, savedMap } = await resolveCurrentLeaveUser(ctx);
    const docId = buildProfileDocId(safeOfficeId, targetId);
    if (m === 'DELETE') {
      await deleteDoc(doc(db, 'leave_staff_profiles', docId));
      await appendLeaveAudit(ctx, me, 'DELETE_LEAVE_USER', targetId, `Removed leave profile ${targetId}`);
      return { ok: true } as T;
    }
    if (m === 'PATCH') {
      const target = users.find((u) => u.id === targetId);
      if (!target) throw new Error('Staff user not found.');
      const updated: StaffUser = {
        ...target,
        ...(typeof body.active === 'boolean' ? { active: body.active } : {}),
        ...(typeof body.role === 'string' ? { role: body.role as UserRole } : {}),
        ...(typeof body.division === 'string' ? { division: body.division } : {}),
        ...(typeof body.gnDivision === 'string' ? { gnDivision: body.gnDivision } : {}),
        ...(typeof body.workStation === 'string' ? { workStation: body.workStation as StaffUser['workStation'] } : {}),
        ...(typeof body.designation === 'string' ? { designation: body.designation } : {}),
        ...(typeof body.appointmentDate === 'string' ? { appointmentDate: body.appointmentDate } : {}),
        ...(typeof body.fingerprintPolicy === 'string' ? { fingerprintPolicy: body.fingerprintPolicy as StaffUser['fingerprintPolicy'] } : {}),
        ...(typeof body.fingerprintRequiredDay === 'number' ? { fingerprintRequiredDay: body.fingerprintRequiredDay } : {}),
        ...(typeof body.employeeCode === 'string' ? { employeeCode: body.employeeCode } : {}),
        ...(typeof body.fingerprintId === 'string' ? { fingerprintId: body.fingerprintId } : {}),
      };
      await saveStaffProfileDoc(ctx, updated, actorUid, savedMap.has(targetId));
      await appendLeaveAudit(ctx, me, 'UPDATE_LEAVE_USER', targetId, `Updated profile for ${updated.fullName}`);
      return { user: updated } as T;
    }
  }

  // 7. Catalogs, Holidays & Rules
  const catMatch = path.match(/^\/api\/catalogs\/(divisions|designations|gn-divisions)$/);
  if (catMatch) {
    const kind = catMatch[1] as 'divisions' | 'designations' | 'gn-divisions';
    const key: keyof OrgCatalogs = kind === 'gn-divisions' ? 'gnDivisions' : kind;
    const name = String(body.name || '').trim();
    const { me, cfg } = await resolveCurrentLeaveUser(ctx);
    const currentArr = [...cfg.catalogs[key]];
    let nextArr = currentArr;
    if (m === 'POST' && name && !currentArr.includes(name)) {
      nextArr = [...currentArr, name];
    } else if (m === 'DELETE' && name) {
      nextArr = currentArr.filter((x) => x !== name);
    }
    const nextCatalogs = { ...cfg.catalogs, [key]: nextArr };
    await saveOfficeConfig(ctx, { rules: cfg.rules, holidays: cfg.holidays, catalogs: nextCatalogs }, cfg.exists);
    await appendLeaveAudit(ctx, me, `CATALOG_${m}`, kind, `${m} ${name} in ${kind}`);
    return { catalogs: nextCatalogs } as T;
  }

  if (path === '/api/holidays' && m === 'POST') {
    const { me, cfg } = await resolveCurrentLeaveUser(ctx);
    const newHol: HolidayEntry = {
      id: `hol_${Date.now().toString(36)}`,
      date: String(body.date || ''),
      name: String(body.name || ''),
      nameSi: String(body.nameSi || body.name || ''),
      category: String(body.category || 'SPECIAL'),
    };
    const nextHolidays = [...cfg.holidays, newHol].sort((a, b) => a.date.localeCompare(b.date));
    await saveOfficeConfig(ctx, { rules: cfg.rules, holidays: nextHolidays, catalogs: cfg.catalogs }, cfg.exists);
    await appendLeaveAudit(ctx, me, 'ADD_HOLIDAY', newHol.date, `Added holiday ${newHol.name}`);
    return { holiday: newHol, holidays: nextHolidays } as T;
  }

  const holIdMatch = path.match(/^\/api\/holidays\/([^/]+)$/);
  if (holIdMatch && m === 'DELETE') {
    const id = decodeURIComponent(holIdMatch[1]);
    const { me, cfg } = await resolveCurrentLeaveUser(ctx);
    const nextHolidays = cfg.holidays.filter((h) => h.id !== id);
    await saveOfficeConfig(ctx, { rules: cfg.rules, holidays: nextHolidays, catalogs: cfg.catalogs }, cfg.exists);
    await appendLeaveAudit(ctx, me, 'DELETE_HOLIDAY', id, `Removed holiday ${id}`);
    return { ok: true, holidays: nextHolidays } as T;
  }

  if (path === '/api/rules' && m === 'PUT') {
    const { me, cfg } = await resolveCurrentLeaveUser(ctx);
    const nextRules: CircularRules = { ...cfg.rules, ...(body as Partial<CircularRules>) };
    await saveOfficeConfig(ctx, { rules: nextRules, holidays: cfg.holidays, catalogs: cfg.catalogs }, cfg.exists);
    await appendLeaveAudit(ctx, me, 'UPDATE_CIRCULAR_RULES', safeOfficeId, 'Updated office circular leave rules');
    return { rules: nextRules } as T;
  }

  // 8. Audit & Storage Status
  if (path === '/api/audit' && m === 'GET') {
    const q = query(collection(db, 'leave_audit_logs'), where('officeId', '==', safeOfficeId), limit(150));
    const snap = await getDocs(q);
    const auditLogs: AuditLogEntry[] = snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          timestamp: String(data.timestamp || ''),
          actorId: String(data.actorId || ''),
          actorName: String(data.actorName || ''),
          actorRole: String(data.actorRole || ''),
          action: String(data.action || ''),
          targetId: data.targetId ? String(data.targetId) : undefined,
          details: String(data.details || ''),
        };
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return { auditLogs } as T;
  }

  if (path === '/api/storage-status' && m === 'GET') {
    const currentYear = String(new Date().getFullYear());
    const storageStatus: StorageQuotaStatus = {
      usedBytes: 0,
      limitBytes: 1024 * 1024 * 1024,
      remainingBytes: 1024 * 1024 * 1024,
      attachmentsCount: 0,
      attachmentsBytes: 0,
      attachmentsStorageMode: 'FIRESTORE_UNIFIED_CLOUD',
      availableYears: [currentYear],
      yearlyBreakdown: [{ year: currentYear }],
      checkedAt: new Date().toISOString(),
      alertLevel: 'OK',
      note: 'Unified Multi-Office Firestore Storage Active',
    };
    return { storageStatus } as T;
  }

  if (path.startsWith('/api/integrations/apps-script')) {
    return {
      config: {
        webhookUrl: '',
        hasSharedSecret: false,
        autoSyncOnMutation: false,
      },
      ok: true,
      message: 'Unified Cloud (Firestore) mode active — Google Apps Script is optional.',
    } as T;
  }

  if (path === '/api/admin/purge-pre-2027' && m === 'POST') {
    const { me } = await resolveCurrentLeaveUser(ctx);
    if (me.role !== 'SUPER_ADMIN' && me.role !== 'SYSTEM_ADMIN') {
      throw new Error('Only Super Admin or System Admin can purge pre-2027 leave & field duty records.');
    }
    const cutoff = '2027-01-01';
    const result = await purgePre2027LeaveAndFieldDuty(ctx, cutoff);
    await appendLeaveAudit(
      ctx,
      me,
      'PURGE_PRE_2027_RECORDS',
      safeOfficeId,
      `Deleted ${result.deletedLeaves} leave request(s) and ${result.deletedFieldDuties} field duty record(s) dated before ${cutoff}.`
    );
    return result as T;
  }

  throw new Error(`Unsupported Firestore Leave route: ${m} ${path}`);
}

export async function purgePre2027LeaveAndFieldDuty(
  ctx: LeaveFirestoreContext,
  cutoffIso = '2027-01-01'
): Promise<{ ok: boolean; deletedLeaves: number; deletedFieldDuties: number; cutoff: string }> {
  const safeOfficeId = cleanIdPart(ctx.officeId, 'MATARA_KS');
  let deletedLeaves = 0;
  let deletedFieldDuties = 0;

  const leaveSnap = await getDocs(
    query(collection(db, 'leave_requests'), where('officeId', '==', safeOfficeId), limit(1000))
  );
  for (const d of leaveSnap.docs) {
    const data = d.data() as { startDate?: string; details?: { startDate?: string; createdAt?: string } };
    const dateVal = String(
      data.startDate || data.details?.startDate || (data.details?.createdAt || '').slice(0, 10) || ''
    ).slice(0, 10);
    if (!dateVal || dateVal < cutoffIso) {
      await deleteDoc(doc(db, 'leave_requests', d.id));
      deletedLeaves += 1;
    }
  }

  const fdSnap = await getDocs(
    query(collection(db, 'leave_field_duties'), where('officeId', '==', safeOfficeId), limit(1000))
  );
  for (const d of fdSnap.docs) {
    const data = d.data() as { dutyDate?: string; details?: { dutyDate?: string; createdAt?: string } };
    const dateVal = String(
      data.dutyDate || data.details?.dutyDate || (data.details?.createdAt || '').slice(0, 10) || ''
    ).slice(0, 10);
    if (!dateVal || dateVal < cutoffIso) {
      await deleteDoc(doc(db, 'leave_field_duties', d.id));
      deletedFieldDuties += 1;
    }
  }

  return { ok: true, deletedLeaves, deletedFieldDuties, cutoff: cutoffIso };
}
