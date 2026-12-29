import {
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  doc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type { StaffMember } from '../types';
import type {
  AttendanceRecord,
  CircularRules,
  FieldDutyEntry,
  General177Claim,
  HolidayEntry,
  LeaveRequest,
  MissedFingerprintAck,
  OrgCatalogs,
  StaffUser,
  UserRole,
} from '../modules/leave/types/leave';
import {
  DEFAULT_CIRCULAR_RULES,
  DEFAULT_DESIGNATIONS,
  DEFAULT_DIVISIONS,
  DEFAULT_GN_DIVISIONS,
  DEFAULT_HOLIDAYS,
  mergeWithDefaultHolidays,
} from '../modules/leave/lib/leaveRules';
import { validateAppsScriptWebAppUrl } from '../modules/leave/lib/api';
import { isValidGasUrl } from '../modules/personal-files/services/apiClient';
import type { StaffDocumentLink, StaffRecord } from '../modules/personal-files/types/staff';
import { createEmptyStaffRecord, normalizeNic } from '../modules/personal-files/utils/staffHelpers';

export interface MigrationProgress {
  stage: string;
  current: number;
  total: number;
  detail?: string;
}

export interface LeaveMigrationBundle {
  exportedAt: string;
  officeId: string;
  sourceUrl: string;
  rules: CircularRules;
  holidays: HolidayEntry[];
  catalogs: OrgCatalogs;
  users: StaffUser[];
  requests: LeaveRequest[];
  fieldDuties: FieldDutyEntry[];
  claims: General177Claim[];
  attendance: AttendanceRecord[];
  missedAcks: MissedFingerprintAck[];
}

export interface LeaveMigrationResult {
  bundle: LeaveMigrationBundle;
  configSaved: boolean;
  usersImported: number;
  requestsImported: number;
  fieldDutiesImported: number;
  claimsImported: number;
  attendanceImported: number;
  missedAcksImported: number;
  skipped: number;
  errors: string[];
  mappedUsersCount: number;
}

export interface PfmsMigrationBundle {
  exportedAt: string;
  officeId: string;
  sourceUrl: string;
  records: StaffRecord[];
  docs: Array<{ nicNo: string; doc: StaffDocumentLink }>;
}

export interface PfmsMigrationResult {
  bundle: PfmsMigrationBundle;
  recordsImported: number;
  docsImported: number;
  skipped: number;
  errors: string[];
}

const VALID_LEAVE_ROLES = new Set<UserRole>(['USER', 'LEAVE_OFFICER', 'SYSTEM_ADMIN', 'SUPER_ADMIN']);
const VALID_LEAVE_STATUS = new Set(['PENDING', 'RECOMMENDED', 'APPROVED', 'REJECTED', 'CANCELLED', 'REVERSED']);
const VALID_DUTY_STATUS = new Set(['PENDING', 'APPROVED', 'REJECTED']);
const VALID_CLAIM_STATUS = new Set([
  'DRAFT',
  'SUBMITTED',
  'CHECKED',
  'PAY_RECOMMENDED',
  'GEN177_APPROVED',
  'PAYMENT_PREPARED',
  'PAY_APPROVED',
  'RETURNED',
  'REJECTED',
]);
const VALID_OT_STATUS = new Set(['NONE', 'PENDING', 'APPROVED', 'REJECTED']);
const VALID_PFMS_DOC_CATEGORIES = new Set([
  'Appointment',
  'EB Certificate',
  'Birth / NIC',
  'Promotion',
  'Service Minute',
  'Other',
]);

function cleanIdPart(raw: string, fallback = 'ITEM'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || fallback).slice(0, 64);
}

function makeDocId(prefix: string, officeId: string, rawId: string, fallbackIdx: number): string {
  const base = `${cleanIdPart(prefix, 'doc')}_${cleanIdPart(officeId, 'MATARA_KS')}_${cleanIdPart(
    rawId || String(fallbackIdx),
    `row_${fallbackIdx}`
  )}`;
  return base.slice(0, 120);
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

function trimMapToMaxKeys(
  raw: Record<string, unknown>,
  maxKeys: number,
  maxStringLen = 60000
): Record<string, unknown> {
  const cleaned = stripUndefined(raw);
  const entries = Object.entries(cleaned).filter(([k, v]) => {
    if (!k || k.length > 80) return false;
    if (v === undefined || v === null || v === '') return false;
    return true;
  });

  const normalized: Array<[string, unknown]> = entries.map(([k, v]) => {
    if (typeof v === 'string' && v.length > maxStringLen) {
      return [k, v.slice(0, maxStringLen)];
    }
    return [k, v];
  });

  if (normalized.length <= maxKeys) {
    return Object.fromEntries(normalized);
  }
  return Object.fromEntries(normalized.slice(0, maxKeys));
}

function clipStr(val: unknown, max: number, fallback = ''): string {
  const s = String(val ?? fallback).trim();
  return s.slice(0, max);
}

function clipDate(val: unknown, fallback = '2026-01-01'): string {
  const s = String(val ?? '').trim();
  if (!s) return fallback;
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  return s.slice(0, 20).padEnd(4, '0');
}

function clipDataUrl(val: unknown, maxLen = 400_000): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  return val.length <= maxLen ? val : undefined;
}

function normEmail(raw?: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function downloadJsonBackup(filename: string, data: unknown): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function clearLocalLegacyGasCaches(): void {
  try {
    window.localStorage.removeItem('mds_apps_script_url');
    window.localStorage.removeItem('matara_pfms_gas_webapp_url');
    window.sessionStorage.removeItem('mds_leave_session_token');
    window.sessionStorage.removeItem('mds_leave_session_owner');
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith('mds_leave_ws_snap_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage access restrictions
  }
}

async function postLeaveGas<T>(
  scriptUrl: string,
  route: string,
  method: 'GET' | 'POST',
  token?: string | null,
  body?: unknown
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify({
        action: 'API',
        route,
        method,
        token: token || undefined,
        body,
      }),
    });
    const text = (await res.text()).trim();
    if (!text) throw new Error('Leave Apps Script returned an empty response.');
    if (text.startsWith('<')) {
      throw new Error(
        'Leave Apps Script returned HTML instead of JSON. Check Web App access ("Execute as: Me", "Who has access: Anyone").'
      );
    }
    const parsed = JSON.parse(text) as { ok?: boolean; status?: number; data?: T; error?: string };
    if (!parsed.ok) {
      throw new Error(parsed.error || `Leave Apps Script error (${parsed.status || res.status})`);
    }
    return (parsed.data !== undefined ? parsed.data : (parsed as unknown)) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function postPfmsGas<T>(gasUrl: string, payload: Record<string, unknown>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Personal Files Apps Script HTTP ${res.status}`);
    const text = (await res.text()).trim();
    if (!text || text.startsWith('<')) {
      throw new Error(
        'Personal Files Apps Script returned HTML instead of JSON. Check Web App deployment permissions.'
      );
    }
    return JSON.parse(text) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function runConcurrent<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

async function fetchExistingMetaMap(
  collectionName: string,
  officeId: string
): Promise<Map<string, Timestamp | null>> {
  const map = new Map<string, Timestamp | null>();
  try {
    const q = query(
      collection(db, collectionName),
      where('officeId', '==', officeId),
      limit(1500)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data() as { createdAt?: Timestamp };
      map.set(d.id, data.createdAt || null);
    }
  } catch {
    // Proceed with setDoc creates if list query isn't permitted
  }
  return map;
}

export async function migrateLeaveSheetToFirestore(params: {
  scriptUrl: string;
  officeId: string;
  districtId: string;
  officeName?: string;
  portalStaffMembers: StaffMember[];
  getFirebaseIdToken: () => Promise<string | null>;
  onProgress?: (p: MigrationProgress) => void;
}): Promise<LeaveMigrationResult> {
  const validatedUrl = validateAppsScriptWebAppUrl(params.scriptUrl);
  if (!validatedUrl) {
    throw new Error(
      'Invalid Leave Google Apps Script URL. It must start with https://script.google.com/macros/s/ and end with /exec.'
    );
  }
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) {
    throw new Error('Please sign in again before running migration.');
  }

  const safeOfficeId = cleanIdPart(params.officeId, 'MATARA_KS');
  const safeDistrictId = cleanIdPart(params.districtId, 'MATARA');

  params.onProgress?.({ stage: 'Connecting to Leave Google Sheet...', current: 0, total: 1 });
  const idToken = await params.getFirebaseIdToken();
  if (!idToken) {
    throw new Error('Could not obtain Firebase Auth token. Please refresh and sign in again.');
  }

  const sso = await postLeaveGas<{
    token?: string;
    user?: StaffUser;
    bootstrap?: {
      rules?: CircularRules;
      holidays?: HolidayEntry[];
      catalogs?: OrgCatalogs;
      users?: StaffUser[];
      requests?: LeaveRequest[];
      fieldDuties?: FieldDutyEntry[];
      claims?: General177Claim[];
      attendance?: AttendanceRecord[];
      missedAcks?: MissedFingerprintAck[];
    };
  }>(validatedUrl, '/api/auth/sso-firebase', 'POST', null, {
    idToken,
    includeBootstrap: true,
  });

  if (!sso?.token) {
    throw new Error('SSO authentication against Leave Google Sheet failed.');
  }

  let data = sso.bootstrap;
  if (!data || (!Array.isArray(data.users) && !Array.isArray(data.requests))) {
    params.onProgress?.({ stage: 'Reading Leave Google Sheet records...', current: 0, total: 1 });
    data = await postLeaveGas(validatedUrl, '/api/bootstrap-workspace', 'GET', sso.token);
  }

  const rules: CircularRules = { ...DEFAULT_CIRCULAR_RULES, ...(data?.rules || {}) };
  const holidays: HolidayEntry[] = mergeWithDefaultHolidays(
    Array.isArray(data?.holidays) && data.holidays.length > 0 ? data.holidays : DEFAULT_HOLIDAYS
  ).slice(0, 200);
  const catalogs: OrgCatalogs = {
    divisions:
      Array.isArray(data?.catalogs?.divisions) && data.catalogs.divisions.length > 0
        ? data.catalogs.divisions.slice(0, 200)
        : DEFAULT_DIVISIONS,
    designations:
      Array.isArray(data?.catalogs?.designations) && data.catalogs.designations.length > 0
        ? data.catalogs.designations.slice(0, 250)
        : DEFAULT_DESIGNATIONS,
    gnDivisions:
      Array.isArray(data?.catalogs?.gnDivisions) && data.catalogs.gnDivisions.length > 0
        ? data.catalogs.gnDivisions.slice(0, 400)
        : DEFAULT_GN_DIVISIONS,
  };

  const sheetUsers = Array.isArray(data?.users) ? data.users : [];
  const sheetRequests = Array.isArray(data?.requests) ? data.requests : [];
  const sheetFieldDuties = Array.isArray(data?.fieldDuties) ? data.fieldDuties : [];
  const sheetClaims = Array.isArray(data?.claims) ? data.claims : [];
  const sheetAttendance = Array.isArray(data?.attendance) ? data.attendance : [];
  const sheetMissedAcks = Array.isArray(data?.missedAcks) ? data.missedAcks : [];

  const bundle: LeaveMigrationBundle = {
    exportedAt: new Date().toISOString(),
    officeId: safeOfficeId,
    sourceUrl: validatedUrl,
    rules,
    holidays,
    catalogs,
    users: sheetUsers,
    requests: sheetRequests,
    fieldDuties: sheetFieldDuties,
    claims: sheetClaims,
    attendance: sheetAttendance,
    missedAcks: sheetMissedAcks,
  };

  // Map Google Sheet user IDs -> Portal Firebase Auth UIDs by NIC or Email
  const portalByNic = new Map<string, StaffMember>();
  const portalByEmail = new Map<string, StaffMember>();
  for (const m of params.portalStaffMembers || []) {
    if (!m || !m.uid) continue;
    const nicN = normalizeNic(m.nic || '');
    if (nicN) portalByNic.set(nicN, m);
    const em = normEmail(m.email);
    if (em) portalByEmail.set(em, m);
  }

  const userIdMap = new Map<string, string>();
  let mappedUsersCount = 0;
  for (const u of sheetUsers) {
    const rawId = String(u.id || '').trim();
    const nicN = normalizeNic(u.nic || '');
    const em = normEmail(u.email);
    const matched = (nicN && portalByNic.get(nicN)) || (em && portalByEmail.get(em)) || null;
    if (matched) {
      if (rawId) userIdMap.set(rawId, cleanIdPart(matched.uid));
      mappedUsersCount += 1;
    } else if (rawId) {
      userIdMap.set(rawId, cleanIdPart(rawId));
    }
  }
  const mapUid = (raw?: string): string => {
    const key = String(raw || '').trim();
    if (!key) return '';
    return userIdMap.get(key) || cleanIdPart(key);
  };

  const totalItems =
    1 +
    sheetUsers.length +
    sheetRequests.length +
    sheetFieldDuties.length +
    sheetClaims.length +
    sheetAttendance.length +
    sheetMissedAcks.length;
  let processed = 0;
  let skipped = 0;
  const errors: string[] = [];

  params.onProgress?.({
    stage: 'Checking existing Firestore records...',
    current: 0,
    total: totalItems,
  });

  const [
    existingProfiles,
    existingRequests,
    existingDuties,
    existingClaims,
    existingAttendance,
    existingMissed,
    existingCfg,
  ] = await Promise.all([
    fetchExistingMetaMap('leave_staff_profiles', safeOfficeId),
    fetchExistingMetaMap('leave_requests', safeOfficeId),
    fetchExistingMetaMap('leave_field_duties', safeOfficeId),
    fetchExistingMetaMap('leave_general_177', safeOfficeId),
    fetchExistingMetaMap('leave_attendance', safeOfficeId),
    fetchExistingMetaMap('leave_missed_acks', safeOfficeId),
    fetchExistingMetaMap('leave_office_configs', safeOfficeId),
  ]);

  // 1. Office Config
  let configSaved = false;
  try {
    const cfgPayload = {
      officeId: safeOfficeId,
      districtId: safeDistrictId,
      rules: trimMapToMaxKeys(rules as unknown as Record<string, unknown>, 30),
      holidays: holidays.slice(0, 200).map((h) => stripUndefined(h)),
      catalogs: trimMapToMaxKeys(catalogs as unknown as Record<string, unknown>, 10),
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'leave_office_configs', safeOfficeId);
    if (existingCfg.has(safeOfficeId)) {
      await updateDoc(ref, {
        rules: cfgPayload.rules,
        holidays: cfgPayload.holidays,
        catalogs: cfgPayload.catalogs,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, cfgPayload);
    }
    configSaved = true;
  } catch (err) {
    errors.push(`Office Config: ${err instanceof Error ? err.message : String(err)}`);
  }
  processed += 1;
  params.onProgress?.({ stage: 'Importing Leave staff profiles...', current: processed, total: totalItems });

  // 2. Staff Profiles
  let usersImported = 0;
  await runConcurrent(sheetUsers, 8, async (u, idx) => {
    try {
      const targetUid = mapUid(u.id || u.nic || `user_${idx}`);
      const docId = `${safeOfficeId}_${targetUid}`.slice(0, 120);
      const safeRole: UserRole = VALID_LEAVE_ROLES.has(u.role) ? u.role : 'USER';
      const profileData = trimMapToMaxKeys(
        {
          id: targetUid,
          employeeCode: u.employeeCode || u.nic || targetUid.slice(0, 8),
          fingerprintId: u.fingerprintId || '',
          nic: u.nic || '',
          username: u.username || '',
          email: u.email || '',
          fullName: u.fullName || 'Officer',
          designation: u.designation || 'Officer',
          division: u.division || params.officeName || 'Administration & Establishment',
          gnDivision: u.gnDivision || '',
          workStation: u.workStation,
          fingerprintPolicy: u.fingerprintPolicy,
          fingerprintRequiredDay: u.fingerprintRequiredDay,
          assignedDesignations: u.assignedDesignations,
          phone: u.phone || '',
          address: u.address || '',
          avatarUrl: clipDataUrl(u.avatarUrl, 60_000) || '',
          role: safeRole,
          isClaimOfficer: Boolean(u.isClaimOfficer),
          isAccountsBranchOfficer: Boolean(u.isAccountsBranchOfficer),
          isFinancialOfficer: Boolean(u.isFinancialOfficer),
          isPayApproveOfficer: Boolean(u.isPayApproveOfficer),
          isAccountant: Boolean(u.isAccountant),
          appointmentType: u.appointmentType || 'PERMANENT',
          appointmentDate: u.appointmentDate || '',
          active: u.active !== false,
          balance: u.balance,
          pastBalances: u.pastBalances,
          specialNotes: u.specialNotes,
          createdAt: u.createdAt || new Date().toISOString(),
        },
        45
      );
      const ref = doc(db, 'leave_staff_profiles', docId);
      const common = {
        employeeCode: clipStr(u.employeeCode || u.nic || targetUid.slice(0, 8), 40),
        nic: clipStr(u.nic, 32),
        fullName: clipStr(u.fullName, 150, 'Officer') || 'Officer',
        designation: clipStr(u.designation, 120, 'Officer'),
        division: clipStr(u.division || params.officeName, 120, 'Administration & Establishment'),
        leaveRole: safeRole,
        profileData,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      };
      if (existingProfiles.has(docId)) {
        await updateDoc(ref, common);
      } else {
        await setDoc(ref, {
          officeId: safeOfficeId,
          districtId: safeDistrictId,
          userId: targetUid,
          ...common,
          createdAt: serverTimestamp(),
        });
      }
      usersImported += 1;
    } catch (err) {
      errors.push(`Staff "${u.fullName || u.id}": ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      processed += 1;
      if (processed % 5 === 0 || processed === totalItems) {
        params.onProgress?.({ stage: 'Importing Leave staff profiles...', current: processed, total: totalItems });
      }
    }
  });

  // 3. Leave Requests
  let requestsImported = 0;
  await runConcurrent(sheetRequests, 8, async (req, idx) => {
    try {
      const targetUid = mapUid(req.userId) || actorUid;
      const docId = makeDocId('lreq', safeOfficeId, req.id || req.refNumber, idx);
      const safeStatus = VALID_LEAVE_STATUS.has(req.status) ? req.status : 'PENDING';
      const covId = mapUid(req.coveringOfficerId);
      const recId = mapUid(req.recommendOfficerId);
      const appId = mapUid(req.approveOfficerId);
      const details = trimMapToMaxKeys(
        {
          id: docId,
          refNumber: clipStr(req.refNumber || docId, 64, docId),
          userId: targetUid,
          employeeCode: req.employeeCode,
          employeeName: req.employeeName,
          designation: req.designation,
          division: req.division,
          leaveType: req.leaveType,
          startDate: req.startDate,
          endDate: req.endDate,
          returnToServiceDate: req.returnToServiceDate,
          workingDays: Number(req.workingDays || 0),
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
          coveringOfficerId: covId || undefined,
          coveringOfficerName: req.coveringOfficerName,
          coveringStatus: req.coveringStatus,
          coveringAcceptedAt: req.coveringAcceptedAt,
          coveringAcceptedBy: req.coveringAcceptedBy,
          recommendOfficerId: recId || undefined,
          recommendOfficerName: req.recommendOfficerName,
          approveOfficerId: appId || undefined,
          approveOfficerName: req.approveOfficerName,
          medicalCertRef: req.medicalCertRef,
          medicalLetterName: req.medicalLetterName,
          medicalLetterDataUrl: clipDataUrl(req.medicalLetterDataUrl),
          hasMedicalLetter: Boolean(req.medicalLetterDataUrl || req.hasMedicalLetter),
          dutyLetterName: req.dutyLetterName,
          dutyLetterDataUrl: clipDataUrl(req.dutyLetterDataUrl),
          hasDutyLetter: Boolean(req.dutyLetterDataUrl || req.hasDutyLetter),
          requiresMc: req.requiresMc,
          requiresSuperAdmin: req.requiresSuperAdmin,
          status: safeStatus,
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
          createdAt: req.createdAt || new Date().toISOString(),
          updatedAt: req.updatedAt || new Date().toISOString(),
        },
        55
      );
      const ref = doc(db, 'leave_requests', docId);
      const common = {
        leaveType: clipStr(req.leaveType || 'CASUAL', 48, 'CASUAL'),
        startDate: clipDate(req.startDate),
        endDate: clipDate(req.endDate || req.startDate),
        workingDays: Math.max(0, Number(req.workingDays || 0)),
        status: safeStatus,
        ...(covId ? { coveringOfficerId: covId } : {}),
        ...(recId ? { recommendOfficerId: recId } : {}),
        ...(appId ? { approveOfficerId: appId } : {}),
        details,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      };
      if (existingRequests.has(docId)) {
        await updateDoc(ref, common);
      } else {
        await setDoc(ref, {
          officeId: safeOfficeId,
          districtId: safeDistrictId,
          userId: targetUid,
          refNumber: clipStr(req.refNumber || docId, 64, docId),
          ...common,
          createdAt: serverTimestamp(),
        });
      }
      requestsImported += 1;
    } catch (err) {
      errors.push(`Leave "${req.refNumber || req.id}": ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      processed += 1;
      if (processed % 10 === 0 || processed === totalItems) {
        params.onProgress?.({ stage: 'Importing Leave applications...', current: processed, total: totalItems });
      }
    }
  });

  // 4. Field Duties
  let fieldDutiesImported = 0;
  await runConcurrent(sheetFieldDuties, 8, async (fd, idx) => {
    try {
      const targetUid = mapUid(fd.userId) || actorUid;
      const docId = makeDocId('lfd', safeOfficeId, fd.id || fd.refNumber, idx);
      const safeStatus = VALID_DUTY_STATUS.has(fd.status) ? fd.status : 'PENDING';
      const appId = mapUid(fd.approveOfficerId);
      const details = trimMapToMaxKeys(
        {
          ...(fd as unknown as Record<string, unknown>),
          id: docId,
          userId: targetUid,
          ...(appId ? { approveOfficerId: appId } : {}),
        },
        40
      );
      const ref = doc(db, 'leave_field_duties', docId);
      const common = {
        dutyDate: clipDate(fd.dutyDate),
        status: safeStatus,
        ...(appId ? { approveOfficerId: appId } : {}),
        details,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      };
      if (existingDuties.has(docId)) {
        await updateDoc(ref, common);
      } else {
        await setDoc(ref, {
          officeId: safeOfficeId,
          districtId: safeDistrictId,
          userId: targetUid,
          refNumber: clipStr(fd.refNumber || docId, 64, docId),
          ...common,
          createdAt: serverTimestamp(),
        });
      }
      fieldDutiesImported += 1;
    } catch (err) {
      errors.push(`Field Duty "${fd.refNumber || fd.id}": ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      processed += 1;
      if (processed % 10 === 0 || processed === totalItems) {
        params.onProgress?.({ stage: 'Importing field duties...', current: processed, total: totalItems });
      }
    }
  });

  // 5. General 177 / 35A Claims
  let claimsImported = 0;
  await runConcurrent(sheetClaims, 8, async (cl, idx) => {
    try {
      const targetUid = mapUid(cl.userId) || actorUid;
      const docId = makeDocId('lclm', safeOfficeId, cl.id || cl.refNumber, idx);
      const safeStatus = VALID_CLAIM_STATUS.has(cl.status) ? cl.status : 'DRAFT';
      const details = trimMapToMaxKeys(
        {
          ...(cl as unknown as Record<string, unknown>),
          id: docId,
          userId: targetUid,
        },
        65
      );
      const ref = doc(db, 'leave_general_177', docId);
      const common = {
        formType: clipStr(cl.formType || 'GEN177', 24, 'GEN177'),
        claimMonth: clipStr(cl.claimMonth || '2026-01', 16, '2026-01'),
        status: safeStatus,
        totalClaimedAmount: Math.max(0, Number(cl.totalClaimedAmount || 0)),
        details,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      };
      if (existingClaims.has(docId)) {
        await updateDoc(ref, common);
      } else {
        await setDoc(ref, {
          officeId: safeOfficeId,
          districtId: safeDistrictId,
          userId: targetUid,
          refNumber: clipStr(cl.refNumber || docId, 64, docId),
          ...common,
          createdAt: serverTimestamp(),
        });
      }
      claimsImported += 1;
    } catch (err) {
      errors.push(`Claim "${cl.refNumber || cl.id}": ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      processed += 1;
      if (processed % 10 === 0 || processed === totalItems) {
        params.onProgress?.({ stage: 'Importing General 177/35A claims...', current: processed, total: totalItems });
      }
    }
  });

  // 6. Attendance & Overtime Records
  let attendanceImported = 0;
  await runConcurrent(sheetAttendance, 8, async (att, idx) => {
    try {
      const targetUid = mapUid(att.userId) || actorUid;
      const docId = makeDocId('latt', safeOfficeId, att.id || `${targetUid}_${att.date}`, idx);
      const safeOtStatus = VALID_OT_STATUS.has(att.overtimeStatus || 'NONE')
        ? att.overtimeStatus || 'NONE'
        : 'NONE';
      const otAppId = mapUid(att.overtimeApproveOfficerId);
      const details = trimMapToMaxKeys(
        {
          ...(att as unknown as Record<string, unknown>),
          id: docId,
          userId: targetUid,
          ...(otAppId ? { overtimeApproveOfficerId: otAppId } : {}),
        },
        45
      );
      const ref = doc(db, 'leave_attendance', docId);
      const common = {
        date: clipDate(att.date),
        overtimeHours: Math.max(0, Number(att.overtimeHours || 0)),
        overtimeStatus: safeOtStatus,
        ...(otAppId ? { overtimeApproveOfficerId: otAppId } : {}),
        details,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      };
      if (existingAttendance.has(docId)) {
        await updateDoc(ref, common);
      } else {
        await setDoc(ref, {
          officeId: safeOfficeId,
          districtId: safeDistrictId,
          userId: targetUid,
          ...common,
          createdAt: serverTimestamp(),
        });
      }
      attendanceImported += 1;
    } catch (err) {
      errors.push(`Attendance "${att.date || att.id}": ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      processed += 1;
      if (processed % 15 === 0 || processed === totalItems) {
        params.onProgress?.({ stage: 'Importing attendance records...', current: processed, total: totalItems });
      }
    }
  });

  // 7. Missed Fingerprint Acknowledgements (immutable — create only, Super Admin for other users)
  let missedAcksImported = 0;
  await runConcurrent(sheetMissedAcks, 8, async (ack, idx) => {
    const docId = makeDocId('lack', safeOfficeId, ack.id || `${ack.userId}_${ack.date}`, idx);
    if (existingMissed.has(docId)) {
      skipped += 1;
      processed += 1;
      return;
    }
    try {
      const targetUid = mapUid(ack.userId) || actorUid;
      await setDoc(doc(db, 'leave_missed_acks', docId), {
        officeId: safeOfficeId,
        districtId: safeDistrictId,
        userId: targetUid,
        date: clipDate(ack.date),
        ...(ack.recordId ? { recordId: clipStr(ack.recordId, 128) } : {}),
        ...(ack.reason ? { reason: clipStr(ack.reason, 500) } : {}),
        acknowledgedAt: clipStr(ack.acknowledgedAt || new Date().toISOString(), 40),
        ...(ack.acknowledgedBy ? { acknowledgedBy: clipStr(ack.acknowledgedBy, 150) } : {}),
        createdAt: serverTimestamp(),
      });
      missedAcksImported += 1;
    } catch (err) {
      skipped += 1;
      if (errors.length < 25) {
        errors.push(`Missed Ack "${ack.date}": ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      processed += 1;
    }
  });

  params.onProgress?.({ stage: 'Leave migration complete', current: totalItems, total: totalItems });

  return {
    bundle,
    configSaved,
    usersImported,
    requestsImported,
    fieldDutiesImported,
    claimsImported,
    attendanceImported,
    missedAcksImported,
    skipped,
    errors,
    mappedUsersCount,
  };
}

export async function migratePersonalFilesSheetToFirestore(params: {
  gasUrl: string;
  officeId: string;
  districtId: string;
  includeDocs?: boolean;
  getFirebaseIdToken: () => Promise<string | null>;
  onProgress?: (p: MigrationProgress) => void;
}): Promise<PfmsMigrationResult> {
  const trimmedUrl = params.gasUrl.trim();
  if (!isValidGasUrl(trimmedUrl)) {
    throw new Error(
      'Invalid Personal Files Google Apps Script URL. It must start with https://script.google.com/.'
    );
  }
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) {
    throw new Error('Please sign in again before running migration.');
  }

  const safeOfficeId = cleanIdPart(params.officeId, 'MATARA_KS');
  const safeDistrictId = cleanIdPart(params.districtId, 'MATARA');

  params.onProgress?.({ stage: 'Connecting to Personal Files Google Sheet...', current: 0, total: 1 });
  const idToken = await params.getFirebaseIdToken();
  if (!idToken) {
    throw new Error('Could not obtain Firebase Auth token. Please refresh and sign in again.');
  }

  const sso = await postPfmsGas<{
    ok?: boolean;
    token?: string;
    message?: string;
  }>(trimmedUrl, { action: 'ssoFirebase', idToken });
  if (!sso?.ok || !sso.token) {
    throw new Error(sso?.message || 'SSO authentication against Personal Files Google Sheet failed.');
  }

  params.onProgress?.({ stage: 'Reading Personal Files records...', current: 0, total: 1 });
  const staffRes = await postPfmsGas<{
    ok?: boolean;
    records?: StaffRecord[];
    message?: string;
  }>(trimmedUrl, { action: 'getStaff', token: sso.token });
  if (!staffRes?.ok || !Array.isArray(staffRes.records)) {
    throw new Error(staffRes?.message || 'Failed to read staff records from Personal Files Google Sheet.');
  }

  const records = staffRes.records;
  const collectedDocs: Array<{ nicNo: string; doc: StaffDocumentLink }> = [];

  if (params.includeDocs) {
    params.onProgress?.({
      stage: 'Reading attached Drive document links...',
      current: 0,
      total: records.length,
    });
    let docCursor = 0;
    await runConcurrent(records, 5, async (rec) => {
      const nicNorm = normalizeNic(rec.NIC_NO || rec.STAFF_ID || '');
      if (nicNorm) {
        try {
          const dRes = await postPfmsGas<{ ok?: boolean; docs?: StaffDocumentLink[] }>(trimmedUrl, {
            action: 'getStaffDocs',
            token: sso.token,
            nicNo: nicNorm,
          });
          if (dRes?.ok && Array.isArray(dRes.docs)) {
            for (const d of dRes.docs) {
              if (d && d.driveUrl) {
                collectedDocs.push({ nicNo: nicNorm, doc: d });
              }
            }
          }
        } catch {
          // Skip doc link read failure for single officer
        }
      }
      docCursor += 1;
      if (docCursor % 5 === 0 || docCursor === records.length) {
        params.onProgress?.({
          stage: 'Reading attached Drive document links...',
          current: docCursor,
          total: records.length,
        });
      }
    });
  }

  const bundle: PfmsMigrationBundle = {
    exportedAt: new Date().toISOString(),
    officeId: safeOfficeId,
    sourceUrl: trimmedUrl,
    records,
    docs: collectedDocs,
  };

  const totalItems = records.length + collectedDocs.length;
  let processed = 0;
  let skipped = 0;
  let recordsImported = 0;
  let docsImported = 0;
  const errors: string[] = [];

  const [existingRecords, existingDocs] = await Promise.all([
    fetchExistingMetaMap('pfms_records', safeOfficeId),
    fetchExistingMetaMap('pfms_staff_docs', safeOfficeId),
  ]);

  await runConcurrent(records, 8, async (rec) => {
    try {
      const nicNorm = normalizeNic(rec.NIC_NO || rec.STAFF_ID || '');
      if (!nicNorm || nicNorm.length < 2) {
        skipped += 1;
        return;
      }
      const docId = `${safeOfficeId}_${cleanIdPart(nicNorm, 'STAFF')}`.slice(0, 120);
      const merged: StaffRecord = {
        ...createEmptyStaffRecord(),
        ...rec,
        NIC_NO: String(rec.NIC_NO || nicNorm).trim(),
      };
      const cleanRecord: Record<string, string> = {};
      const entries = Object.entries(merged).filter(([k]) => k && k.length <= 80).slice(0, 65);
      for (const [k, v] of entries) {
        cleanRecord[k] = typeof v === 'string' ? v.slice(0, 15000) : String(v ?? '').slice(0, 15000);
      }

      const ref = doc(db, 'pfms_records', docId);
      if (existingRecords.has(docId)) {
        await updateDoc(ref, {
          nicNo: nicNorm.slice(0, 32),
          record: cleanRecord,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          officeId: safeOfficeId,
          districtId: safeDistrictId,
          nicNo: nicNorm.slice(0, 32),
          record: cleanRecord,
          updatedByUid: actorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      recordsImported += 1;
    } catch (err) {
      errors.push(`PFMS "${rec.FULL_NAME || rec.NIC_NO}": ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      processed += 1;
      if (processed % 8 === 0 || processed === totalItems) {
        params.onProgress?.({ stage: 'Saving Personal Files to Firestore...', current: processed, total: totalItems });
      }
    }
  });

  await runConcurrent(collectedDocs, 8, async (item, idx) => {
    const docId = makeDocId('pfdoc', safeOfficeId, item.doc.id || `${item.nicNo}_${idx}`, idx);
    if (existingDocs.has(docId)) {
      skipped += 1;
      processed += 1;
      return;
    }
    try {
      const safeCat = VALID_PFMS_DOC_CATEGORIES.has(item.doc.category)
        ? item.doc.category
        : 'Other';
      await setDoc(doc(db, 'pfms_staff_docs', docId), {
        officeId: safeOfficeId,
        districtId: safeDistrictId,
        nicNo: item.nicNo.slice(0, 32),
        title: clipStr(item.doc.title || 'Document', 200, 'Document') || 'Document',
        category: safeCat,
        driveUrl: clipStr(item.doc.driveUrl, 1000),
        addedBy: clipStr(item.doc.addedBy || 'Migration Import', 150, 'Migration Import') || 'Migration Import',
        addedByUid: actorUid,
        addedAt: clipStr(item.doc.addedAt || new Date().toISOString(), 40),
        createdAt: serverTimestamp(),
      });
      docsImported += 1;
    } catch (err) {
      if (errors.length < 25) {
        errors.push(`PFMS Doc "${item.doc.title}": ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      processed += 1;
    }
  });

  params.onProgress?.({ stage: 'Personal Files migration complete', current: totalItems, total: totalItems });

  return {
    bundle,
    recordsImported,
    docsImported,
    skipped,
    errors,
  };
}
