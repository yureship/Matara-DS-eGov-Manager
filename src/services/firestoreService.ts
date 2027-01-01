import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  Query,
  query,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AdminReportChapter,
  AdminReportStatus,
  AiUsageQuotaRecord,
  AppNotificationRecord,
  AuditLogEntry,
  AuthAccountType,
  Beneficiary,
  BranchId,
  DistrictSubmissionRecord,
  DistrictSubmissionStatus,
  DistrictSubmissionType,
  DivisionProgramRecord,
  EffectiveRole,
  ExternalAppsConfig,
  GovernanceModuleId,
  GovernancePlanRecord,
  GovernancePlanStatus,
  InterOfficeTransferCategory,
  InterOfficeTransferRecord,
  InterOfficeTransferStatus,
  LeaveEscalationRecord,
  LeaveEscalationStatus,
  OfficeBrandingConfig,
  OfficeDirectoryEntry,
  OfficerProgress,
  OfficeType,
  ProgressStatus,
  QrDocumentType,
  QrVerificationRecord,
  SectionFieldDefinition,
  SectionId,
  SectionSchema,
  StaffMember,
  StaffRole,
  SubjectRecord,
  SubjectRecordStatus,
  SubSectionId,
  SuperAdminRecord,
  SystemSetting,
  VoluntaryOrg,
  WelfareActivity,
  WorkspaceSectionId,
} from '../types';
import {
  ALL_BRANCH_IDS,
  ALL_SECTION_IDS,
  ALL_SUBSECTION_IDS,
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  isSyntheticNicEmail,
  normalizeNic,
  STATE_EMBLEM_URL,
  SUPER_ADMIN_DISPLAY_NAME,
} from '../utils/sriLankaUtils';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_DISTRICT_OFFICE_ID,
  DEFAULT_OFFICE_ID,
  buildBaselineOfficesCatalog,
} from '../utils/sriLankaDistrictsData';
import {
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  notifyQuotaExceeded,
  OperationType,
} from './firebase';

const clip = (val: string | undefined | null, max: number): string =>
  String(val ?? '').trim().slice(0, max);

const safeId = (prefix: string): string =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const READ_TTL_PREFIX = 'egov_fs_ttl_v1:';

function isCacheFresh(cacheKey: string, ttlMs: number): boolean {
  if (typeof window === 'undefined' || ttlMs <= 0) return false;
  try {
    const raw = window.localStorage.getItem(READ_TTL_PREFIX + cacheKey);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < ttlMs;
  } catch {
    return false;
  }
}

function markCacheFresh(cacheKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(READ_TTL_PREFIX + cacheKey, String(Date.now()));
  } catch {
    // ignore storage quota
  }
}

export function clearFirestoreReadTtlCache(cacheKey?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (cacheKey) {
      window.localStorage.removeItem(READ_TTL_PREFIX + cacheKey);
      return;
    }
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(READ_TTL_PREFIX)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

function shouldFallbackToCache(err: unknown): boolean {
  if (isFirestoreQuotaError(err)) return true;
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore backend')
  );
}

async function getDocSmart<T = DocumentData>(
  ref: DocumentReference<T>,
  cacheKey?: string,
  ttlMs?: number
): Promise<DocumentSnapshot<T>> {
  if (cacheKey && ttlMs && isCacheFresh(cacheKey, ttlMs)) {
    try {
      const cached = await getDocFromCache(ref);
      if (cached.exists()) return cached;
    } catch {
      // fall through to network
    }
  }
  try {
    const snap = await getDoc(ref);
    if (cacheKey) markCacheFresh(cacheKey);
    return snap;
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      notifyQuotaExceeded();
    }
    if (shouldFallbackToCache(err)) {
      try {
        const cached = await getDocFromCache(ref);
        if (cached.exists()) return cached;
      } catch {
        // ignore cache miss
      }
    }
    throw err;
  }
}

async function getDocsSmart<T = DocumentData>(
  q: Query<T>,
  cacheKey?: string,
  ttlMs?: number
): Promise<QuerySnapshot<T>> {
  if (cacheKey && ttlMs && isCacheFresh(cacheKey, ttlMs)) {
    try {
      const cached = await getDocsFromCache(q);
      if (!cached.empty) return cached;
    } catch {
      // fall through to network
    }
  }
  try {
    const snap = await getDocs(q);
    if (cacheKey) markCacheFresh(cacheKey);
    return snap;
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      notifyQuotaExceeded();
    }
    if (shouldFallbackToCache(err)) {
      try {
        const cached = await getDocsFromCache(q);
        if (!cached.empty) return cached;
      } catch {
        // ignore cache miss
      }
    }
    throw err;
  }
}

export interface ResolvedIdentity {
  effectiveRole: EffectiveRole;
  isSuperAdmin: boolean;
  isSystemAdmin: boolean;
  isDistrictOversight: boolean;
  isExecutiveOversight: boolean; // Divisional Secretary, Asst. DS, District Secretary, System Admin, Super Admin
  isActive: boolean;
  officeId: string;
  districtId: string;
  officeType: OfficeType;
  parentDistrictOfficeId: string;
  assignedBranches: BranchId[];
  assignedSections: SectionId[];
  assignedSubSections: SubSectionId[];
  customOfficerSubjects: string[];
  staffProfile: StaffMember | null;
}

export async function resolveUserIdentity(user: User): Promise<ResolvedIdentity> {
  const email = (user.email || '').toLowerCase();
  const isBootstrap = Boolean(user.emailVerified && email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase());

  let isListedSuperAdmin = false;
  const isPasswordUser =
    isSyntheticNicEmail(user.email) ||
    user.providerData.some((p) => p.providerId === 'password');
  if (!isBootstrap && (user.emailVerified || isPasswordUser)) {
    try {
      const saSnap = await getDoc(doc(db, 'super_admins', user.uid));
      isListedSuperAdmin = saSnap.exists();
    } catch {
      isListedSuperAdmin = false;
    }
  }

  if (isBootstrap || isListedSuperAdmin) {
    return {
      effectiveRole: 'super_admin',
      isSuperAdmin: true,
      isSystemAdmin: true,
      isDistrictOversight: true,
      isExecutiveOversight: true,
      isActive: true,
      officeId: DEFAULT_OFFICE_ID,
      districtId: DEFAULT_DISTRICT_ID,
      officeType: 'national',
      parentDistrictOfficeId: DEFAULT_DISTRICT_OFFICE_ID,
      assignedBranches: ALL_BRANCH_IDS,
      assignedSections: ALL_SECTION_IDS,
      assignedSubSections: ALL_SUBSECTION_IDS,
      customOfficerSubjects: [],
      staffProfile: null,
    };
  }

  const staffPath = `staff/${user.uid}`;
  try {
    const staffRef = doc(db, 'staff', user.uid);
    const snap = await getDocSmart(staffRef);
    if (snap.exists()) {
      const profile = snap.data() as StaffMember;
      if (profile.status === 'active' && !profile.photoURL && user.photoURL) {
        updateDoc(staffRef, {
          photoURL: clip(user.photoURL, 15000),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }

      const isActive = profile.status === 'active';
      const isDistrictOversight =
        isActive &&
        (profile.role === 'district_secretary' || profile.role === 'district_admin');
      const isSystemAdmin =
        isActive && (profile.role === 'system_admin' || profile.role === 'district_admin');
      const isExecutive =
        isSystemAdmin ||
        isDistrictOversight ||
        (isActive &&
          (profile.role === 'divisional_secretary' ||
            profile.role === 'assistant_ds' ||
            profile.role === 'administrative_officer'));

      const officeId = profile.officeId || DEFAULT_OFFICE_ID;
      const districtId = profile.districtId || DEFAULT_DISTRICT_ID;
      const officeType: OfficeType =
        profile.officeType ||
        (profile.role === 'district_secretary' || profile.role === 'district_admin'
          ? 'district'
          : 'divisional');
      const parentDistrictOfficeId =
        profile.parentDistrictOfficeId || `DIST_${districtId}`;

      const branches: BranchId[] = isExecutive
        ? ALL_BRANCH_IDS
        : Array.isArray(profile.assignedBranches)
        ? profile.assignedBranches
        : profile.role === 'officer' && isActive
        ? ALL_BRANCH_IDS
        : [];

      const sections: SectionId[] = isExecutive
        ? ALL_SECTION_IDS
        : Array.isArray(profile.assignedSections)
        ? profile.assignedSections
        : profile.role === 'officer' && isActive
        ? ALL_SECTION_IDS
        : [];

      const subSections: SubSectionId[] = isExecutive
        ? ALL_SUBSECTION_IDS
        : Array.isArray(profile.assignedSubSections)
        ? profile.assignedSubSections
        : [];

      const customOfficerSubjects: string[] = Array.isArray(profile.customOfficerSubjects)
        ? profile.customOfficerSubjects
        : [];

      return {
        effectiveRole: profile.role,
        isSuperAdmin: false,
        isSystemAdmin,
        isDistrictOversight,
        isExecutiveOversight: isExecutive,
        isActive,
        officeId,
        districtId,
        officeType,
        parentDistrictOfficeId,
        assignedBranches: branches,
        assignedSections: sections,
        assignedSubSections: subSections,
        customOfficerSubjects,
        staffProfile: {
          ...profile,
          officeId,
          districtId,
          officeType,
          parentDistrictOfficeId,
          photoURL: profile.photoURL || user.photoURL || '',
        },
      };
    }

    // First-time Google/Email sign-in: register a pending officer request with zero permissions
    const newProfile: StaffMember = {
      uid: user.uid,
      email: clip(user.email, 200),
      nic: '',
      authType: 'google',
      displayName: clip(user.displayName || user.email || 'Officer', 150),
      designation: 'Subject Officer (Pending)',
      staffDivision: 'සමාජ සේවා අංශය (Social Services Division)',
      photoURL: clip(user.photoURL, 15000),
      role: 'subject_officer',
      assignedBranches: [],
      assignedSections: [],
      assignedSubSections: [],
      customOfficerSubjects: [],
      adminReportChapters: [],
      maintenanceCategories: [],
      status: 'pending',
      canCreateBeneficiary: false,
      canEditBeneficiary: false,
      canDeleteBeneficiary: false,
      canManageWelfare: false,
      canSyncSheets: false,
      canExportData: false,
      canEditResourceProfile: false,
      canCompileAdminReport: false,
      canEditHrPlan: false,
      canManageOfficeOps: false,
      canEnterPostMail: false,
      canHandleMaintenancePayments: false,
      canApproveMaintenancePayments: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(staffRef, newProfile);
    return {
      effectiveRole: 'subject_officer',
      isSuperAdmin: false,
      isSystemAdmin: false,
      isDistrictOversight: false,
      isExecutiveOversight: false,
      isActive: false,
      officeId: DEFAULT_OFFICE_ID,
      districtId: DEFAULT_DISTRICT_ID,
      officeType: 'divisional',
      parentDistrictOfficeId: DEFAULT_DISTRICT_OFFICE_ID,
      assignedBranches: [],
      assignedSections: [],
      assignedSubSections: [],
      customOfficerSubjects: [],
      staffProfile: newProfile,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, staffPath);
  }
}

// --- Audit Logging ---
export async function logAuditAction(params: {
  user: User;
  identity: ResolvedIdentity;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}) {
  const { user, identity, action, targetType, targetId, details } = params;
  const logId = safeId('log');
  const path = `audit_logs/${logId}`;
  const rawDiv = (identity.staffProfile?.staffDivision || '').trim();
  const branchTag =
    rawDiv ||
    (identity.assignedBranches?.[0] ? `Branch ${identity.assignedBranches[0]}` : '') ||
    (identity.assignedSections?.length ? 'Social Services' : '');
  const cleanDetails = (details || '').trim();
  const taggedDetails =
    branchTag && !cleanDetails.startsWith('[')
      ? `[${branchTag}] ${cleanDetails}`
      : cleanDetails;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actorUid: user.uid,
      actorEmail: clip(user.email, 200),
      actorName: clip(
        identity.isSuperAdmin
          ? SUPER_ADMIN_DISPLAY_NAME
          : identity.staffProfile?.displayName || user.displayName || user.email || 'User',
        150
      ),
      actorRole: identity.effectiveRole,
      actorTier: identity.isSuperAdmin ? 'super_admin' : 'staff',
      action: clip(action, 120),
      targetType: clip(targetType, 64),
      targetId: clip(targetId, 128),
      details: clip(taggedDetails, 500),
      officeId: clip(identity.officeId || DEFAULT_OFFICE_ID, 64),
      districtId: clip(identity.districtId || DEFAULT_DISTRICT_ID, 64),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listAuditLogs(isSuperAdmin: boolean): Promise<AuditLogEntry[]> {
  const path = 'audit_logs';
  try {
    const q = isSuperAdmin
      ? query(collection(db, path), limit(150))
      : query(collection(db, path), where('actorTier', '==', 'staff'), limit(150));
    const snap = await getDocsSmart(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as AuditLogEntry))
      .filter((entry) =>
        isSuperAdmin ? true : entry.actorTier !== 'super_admin' && entry.actorRole !== 'super_admin'
      );
    return items.sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number })?.seconds ?? 0;
      const tb = (b.createdAt as { seconds?: number })?.seconds ?? 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// --- Section Schemas (Excel Format + Custom Extra Fields) ---
export function getSchemaDocId(sectionId: WorkspaceSectionId, subSectionId: SubSectionId): string {
  const safeSub = (subSectionId || 'main').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `schema_${sectionId}_${safeSub}`;
}

export async function listSectionSchemas(): Promise<Record<string, SectionSchema>> {
  const path = 'section_schemas';
  try {
    const q = query(collection(db, path), limit(350));
    const snap = await getDocsSmart(q, 'section_schemas', 15 * 60_000);
    const map: Record<string, SectionSchema> = {};
    snap.docs.forEach((d) => {
      map[d.id] = { id: d.id, ...d.data() } as SectionSchema;
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSectionSchema(params: {
  sectionId: WorkspaceSectionId;
  subSectionId: SubSectionId;
  subSectionTitle?: string;
  sourceFileName?: string;
  isCustomSubSection?: boolean;
  createdByUid?: string;
  columns: SectionFieldDefinition[];
  user: User;
  actorName: string;
}): Promise<string> {
  const docId = getSchemaDocId(params.sectionId, params.subSectionId);
  const path = `section_schemas/${docId}`;
  try {
    const cleanCols = params.columns.slice(0, 40).map((col, idx) => ({
      key: clip(col.key || `col_${idx}`, 64),
      label: clip(col.label || `Field ${idx + 1}`, 120),
      fieldType: col.fieldType === 'number' || col.fieldType === 'date' ? col.fieldType : 'text',
      isCustom: Boolean(col.isCustom),
    }));
    await setDoc(doc(db, 'section_schemas', docId), {
      sectionId: clip(params.sectionId, 8),
      subSectionId: clip(params.subSectionId || 'main', 40),
      ...(params.subSectionTitle ? { subSectionTitle: clip(params.subSectionTitle, 140) } : {}),
      ...(params.sourceFileName ? { sourceFileName: clip(params.sourceFileName, 160) } : {}),
      ...(params.isCustomSubSection !== undefined ? { isCustomSubSection: Boolean(params.isCustomSubSection) } : {}),
      ...(params.createdByUid ? { createdByUid: clip(params.createdByUid, 128) } : {}),
      columns: cleanCols,
      updatedByUid: params.user.uid,
      updatedByName: clip(params.actorName || params.user.email || 'Officer', 150),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('section_schemas');
    return docId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSectionSchema(docId: string): Promise<void> {
  const path = `section_schemas/${docId}`;
  try {
    await deleteDoc(doc(db, 'section_schemas', docId));
    clearFirestoreReadTtlCache('section_schemas');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Unified Subject Section & Sub-Section Records ---
export type SubjectRecordInput = {
  sectionId: WorkspaceSectionId;
  subSectionId: SubSectionId;
  referenceNo: string;
  titleOrName: string;
  nicOrRegNo: string;
  gnDivision: string;
  recordDate: string;
  numericValue: number;
  status: SubjectRecordStatus;
  remarks: string;
  dynamicFields: Record<string, string>;
};

function sanitizeDynamicFields(raw: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  const entries = Object.entries(raw || {}).slice(0, 40);
  for (const [k, v] of entries) {
    const key = clip(k, 120);
    if (!key) continue;
    out[key] = clip(v, 400);
  }
  return out;
}

function deriveYearMonth(dateStr: string): { year: string; month: string } {
  const clean = clip(dateStr, 20);
  const match = clean.match(/^(\d{4})-(\d{2})/);
  if (match) {
    return { year: match[1], month: match[2] };
  }
  const now = new Date();
  return {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, '0'),
  };
}

export async function listSubjectRecords(): Promise<SubjectRecord[]> {
  const path = 'subject_records';
  try {
    const q = query(collection(db, path), limit(3000));
    const snap = await getDocsSmart(q, 'subject_records', 3 * 60_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SubjectRecord));
    return items.sort((a, b) => (b.recordDate || '').localeCompare(a.recordDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSubjectRecord(
  input: SubjectRecordInput,
  user: User,
  submitterName: string,
  submitterDesignation: string
): Promise<string> {
  const id = safeId('sub');
  const path = `subject_records/${id}`;
  const { year, month } = deriveYearMonth(input.recordDate);
  try {
    await setDoc(doc(db, 'subject_records', id), {
      sectionId: clip(input.sectionId, 8),
      subSectionId: clip(input.subSectionId || 'main', 40),
      referenceNo: clip(input.referenceNo || `REF-${Date.now().toString().slice(-5)}`, 80),
      titleOrName: clip(input.titleOrName || 'Untitled Record', 200),
      nicOrRegNo: clip(input.nicOrRegNo, 40),
      gnDivision: clip(input.gnDivision, 100),
      recordDate: clip(input.recordDate || new Date().toISOString().slice(0, 10), 20),
      recordYear: year,
      recordMonth: month,
      numericValue: Math.max(0, Number(input.numericValue) || 0),
      status: input.status,
      remarks: clip(input.remarks, 600),
      dynamicFields: sanitizeDynamicFields(input.dynamicFields),
      submittedByUid: user.uid,
      submittedByName: clip(submitterName || user.displayName || user.email || 'Officer', 150),
      submittedByDesignation: clip(submitterDesignation || 'Officer', 120),
      updatedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('subject_records');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function batchCreateSubjectRecords(
  rows: SubjectRecordInput[],
  user: User,
  submitterName: string,
  submitterDesignation: string
): Promise<number> {
  const path = 'subject_records';
  try {
    let imported = 0;
    const chunkSize = 200;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const input of chunk) {
        const id = safeId('sub');
        const { year, month } = deriveYearMonth(input.recordDate);
        batch.set(doc(db, 'subject_records', id), {
          sectionId: clip(input.sectionId, 8),
          subSectionId: clip(input.subSectionId || 'main', 40),
          referenceNo: clip(input.referenceNo || `XLS-${imported + 1}`, 80),
          titleOrName: clip(input.titleOrName || `Row ${imported + 1}`, 200),
          nicOrRegNo: clip(input.nicOrRegNo, 40),
          gnDivision: clip(input.gnDivision, 100),
          recordDate: clip(input.recordDate || new Date().toISOString().slice(0, 10), 20),
          recordYear: year,
          recordMonth: month,
          numericValue: Math.max(0, Number(input.numericValue) || 0),
          status: input.status || 'pending',
          remarks: clip(input.remarks, 600),
          dynamicFields: sanitizeDynamicFields(input.dynamicFields),
          submittedByUid: user.uid,
          submittedByName: clip(submitterName || user.displayName || user.email || 'Officer', 150),
          submittedByDesignation: clip(submitterDesignation || 'Officer', 120),
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        imported++;
      }
      await batch.commit();
    }
    clearFirestoreReadTtlCache('subject_records');
    return imported;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateSubjectRecord(
  id: string,
  input: Partial<SubjectRecordInput>,
  user: User
): Promise<void> {
  const path = `subject_records/${id}`;
  try {
    const payload: Record<string, unknown> = {
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (input.sectionId !== undefined) payload.sectionId = clip(input.sectionId, 8);
    if (input.subSectionId !== undefined) payload.subSectionId = clip(input.subSectionId, 40);
    if (input.referenceNo !== undefined) payload.referenceNo = clip(input.referenceNo, 80);
    if (input.titleOrName !== undefined) payload.titleOrName = clip(input.titleOrName, 200);
    if (input.nicOrRegNo !== undefined) payload.nicOrRegNo = clip(input.nicOrRegNo, 40);
    if (input.gnDivision !== undefined) payload.gnDivision = clip(input.gnDivision, 100);
    if (input.recordDate !== undefined) {
      const { year, month } = deriveYearMonth(input.recordDate);
      payload.recordDate = clip(input.recordDate, 20);
      payload.recordYear = year;
      payload.recordMonth = month;
    }
    if (input.numericValue !== undefined) payload.numericValue = Math.max(0, Number(input.numericValue) || 0);
    if (input.status !== undefined) payload.status = input.status;
    if (input.remarks !== undefined) payload.remarks = clip(input.remarks, 600);
    if (input.dynamicFields !== undefined) payload.dynamicFields = sanitizeDynamicFields(input.dynamicFields);

    await updateDoc(doc(db, 'subject_records', id), payload);
    clearFirestoreReadTtlCache('subject_records');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSubjectRecord(id: string): Promise<void> {
  const path = `subject_records/${id}`;
  try {
    await deleteDoc(doc(db, 'subject_records', id));
    clearFirestoreReadTtlCache('subject_records');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Individual Officer Performance & Progress ---
export type OfficerProgressInput = {
  sectionId: WorkspaceSectionId;
  subSectionId: SubSectionId;
  periodYear: string;
  periodMonth: string;
  periodType?: 'annual' | 'quarterly' | 'monthly';
  periodQuarter?: 'ANNUAL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';
  taskTitle: string;
  targetCount: number;
  completedCount: number;
  status: ProgressStatus;
  remarks: string;
  recordDate: string;
};

export async function listOfficerProgress(): Promise<OfficerProgress[]> {
  const path = 'officer_progress';
  try {
    const q = query(collection(db, path), limit(1500));
    const snap = await getDocsSmart(q, 'officer_progress', 3 * 60_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as OfficerProgress));
    return items.sort((a, b) => (b.recordDate || '').localeCompare(a.recordDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createOfficerProgress(
  input: OfficerProgressInput,
  user: User,
  identity: ResolvedIdentity
): Promise<string> {
  const id = safeId('prg');
  const path = `officer_progress/${id}`;
  const target = Math.max(0, Number(input.targetCount) || 0);
  const completed = Math.max(0, Number(input.completedCount) || 0);
  const pct =
    target > 0
      ? Math.min(100, Math.round((completed / target) * 100))
      : input.status === 'completed'
      ? 100
      : 0;

  try {
    const payload: Record<string, unknown> = {
      officerUid: user.uid,
      officerName: clip(identity.staffProfile?.displayName || user.displayName || user.email || 'Officer', 150),
      officerDesignation: clip(identity.staffProfile?.designation || 'Officer', 120),
      officerRole: clip(identity.effectiveRole, 40),
      sectionId: clip(input.sectionId, 8),
      subSectionId: clip(input.subSectionId || 'main', 40),
      periodYear: clip(input.periodYear || String(new Date().getFullYear()), 8),
      periodMonth: clip(input.periodMonth || String(new Date().getMonth() + 1).padStart(2, '0'), 8),
      taskTitle: clip(input.taskTitle, 200),
      targetCount: target,
      completedCount: completed,
      progressPercent: pct,
      status: input.status,
      remarks: clip(input.remarks, 500),
      recordDate: clip(input.recordDate || new Date().toISOString().slice(0, 10), 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.periodType) payload.periodType = input.periodType;
    if (input.periodQuarter) payload.periodQuarter = input.periodQuarter;
    await setDoc(doc(db, 'officer_progress', id), payload);
    clearFirestoreReadTtlCache('officer_progress');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateOfficerProgress(
  id: string,
  input: Partial<OfficerProgressInput>
): Promise<void> {
  const path = `officer_progress/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.sectionId !== undefined) payload.sectionId = clip(input.sectionId, 8);
    if (input.subSectionId !== undefined) payload.subSectionId = clip(input.subSectionId, 40);
    if (input.periodYear !== undefined) payload.periodYear = clip(input.periodYear, 8);
    if (input.periodMonth !== undefined) payload.periodMonth = clip(input.periodMonth, 8);
    if (input.periodType !== undefined) payload.periodType = input.periodType;
    if (input.periodQuarter !== undefined) payload.periodQuarter = input.periodQuarter;
    if (input.taskTitle !== undefined) payload.taskTitle = clip(input.taskTitle, 200);
    if (input.targetCount !== undefined && input.completedCount !== undefined) {
      const target = Math.max(0, Number(input.targetCount) || 0);
      const completed = Math.max(0, Number(input.completedCount) || 0);
      payload.targetCount = target;
      payload.completedCount = completed;
      payload.progressPercent = target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0;
    }
    if (input.status !== undefined) payload.status = input.status;
    if (input.remarks !== undefined) payload.remarks = clip(input.remarks, 500);
    if (input.recordDate !== undefined) payload.recordDate = clip(input.recordDate, 20);
    await updateDoc(doc(db, 'officer_progress', id), payload);
    clearFirestoreReadTtlCache('officer_progress');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteOfficerProgress(id: string): Promise<void> {
  const path = `officer_progress/${id}`;
  try {
    await deleteDoc(doc(db, 'officer_progress', id));
    clearFirestoreReadTtlCache('officer_progress');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Beneficiaries CRUD (66 GN Divisions) ---
export async function listBeneficiaries(): Promise<Beneficiary[]> {
  const path = 'beneficiaries';
  try {
    const q = query(collection(db, path), limit(2500));
    const snap = await getDocsSmart(q, 'beneficiaries', 5 * 60_000);
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Beneficiary));
    return rows.sort((a, b) => {
      const gnCmp = (a.gnDivision || '').localeCompare(b.gnDivision || '');
      if (gnCmp !== 0) return gnCmp;
      const na = parseInt(a.serialNo, 10);
      const nb = parseInt(b.serialNo, 10);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      return a.serialNo.localeCompare(b.serialNo);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export type BeneficiaryInput = Omit<
  Beneficiary,
  'id' | 'createdByUid' | 'createdByName' | 'updatedByUid' | 'createdAt' | 'updatedAt'
>;

export async function createBeneficiary(
  input: BeneficiaryInput,
  user: User
): Promise<string> {
  const id = safeId('ben');
  const path = `beneficiaries/${id}`;
  try {
    await setDoc(doc(db, 'beneficiaries', id), {
      serialNo: clip(input.serialNo || '1', 32),
      fileNo: clip(input.fileNo || `MTR-${Date.now().toString().slice(-4)}`, 64),
      name: clip(input.name, 150),
      guardianName: clip(input.guardianName, 150),
      address: clip(input.address || 'Matara', 300),
      gnDivision: clip(input.gnDivision || 'Matara Fort (කොටුව)', 100),
      disabilityStatus: clip(input.disabilityStatus || 'Unspecified', 120),
      beneficiaryGroup: input.beneficiaryGroup,
      phone: clip(input.phone, 30),
      nic: clip(input.nic, 20),
      dob: clip(input.dob, 20),
      gender: input.gender,
      qrCode: clip(input.qrCode, 64),
      rehabPlan: clip(input.rehabPlan, 500),
      createdByUid: user.uid,
      createdByName: clip(user.displayName || user.email || 'Officer', 150),
      updatedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('beneficiaries');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateBeneficiary(
  id: string,
  input: BeneficiaryInput,
  user: User
): Promise<void> {
  const path = `beneficiaries/${id}`;
  try {
    await updateDoc(doc(db, 'beneficiaries', id), {
      serialNo: clip(input.serialNo || '1', 32),
      fileNo: clip(input.fileNo || '-', 64),
      name: clip(input.name, 150),
      guardianName: clip(input.guardianName, 150),
      address: clip(input.address || 'Matara', 300),
      gnDivision: clip(input.gnDivision, 100),
      disabilityStatus: clip(input.disabilityStatus || 'Unspecified', 120),
      beneficiaryGroup: input.beneficiaryGroup,
      phone: clip(input.phone, 30),
      nic: clip(input.nic, 20),
      dob: clip(input.dob, 20),
      gender: input.gender,
      qrCode: clip(input.qrCode, 64),
      rehabPlan: clip(input.rehabPlan, 500),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('beneficiaries');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteBeneficiary(id: string): Promise<void> {
  const path = `beneficiaries/${id}`;
  try {
    await deleteDoc(doc(db, 'beneficiaries', id));
    clearFirestoreReadTtlCache('beneficiaries');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function batchImportBeneficiaries(
  rows: BeneficiaryInput[],
  user: User,
  existingBeneficiaries: Beneficiary[] = []
): Promise<{ imported: number; skippedDuplicates: number }> {
  const path = 'beneficiaries';
  try {
    const seenKeys = new Set<string>();
    for (const ex of existingBeneficiaries) {
      const gn = clip(ex.gnDivision, 100).toLowerCase();
      const name = clip(ex.name, 150).toLowerCase();
      const nic = clip(ex.nic, 20).toUpperCase();
      const fileNo = clip(ex.fileNo, 64).toLowerCase();
      const serial = clip(ex.serialNo, 32).toLowerCase();
      if (nic) seenKeys.add(`nic|${gn}|${nic}`);
      if (fileNo && name) seenKeys.add(`file|${gn}|${fileNo}|${name}`);
      if (serial && name) seenKeys.add(`ser|${gn}|${serial}|${name}`);
    }

    const toInsert: BeneficiaryInput[] = [];
    let skippedDuplicates = 0;
    for (const row of rows) {
      const gn = clip(row.gnDivision || 'Other Matara DS GN', 100).toLowerCase();
      const name = clip(row.name || 'Unnamed', 150).toLowerCase();
      const nic = clip(row.nic, 20).toUpperCase();
      const fileNo = clip(row.fileNo, 64).toLowerCase();
      const serial = clip(row.serialNo, 32).toLowerCase();

      const isDup =
        (nic && seenKeys.has(`nic|${gn}|${nic}`)) ||
        (fileNo && name && seenKeys.has(`file|${gn}|${fileNo}|${name}`)) ||
        (serial && name && seenKeys.has(`ser|${gn}|${serial}|${name}`));

      if (isDup) {
        skippedDuplicates++;
        continue;
      }

      if (nic) seenKeys.add(`nic|${gn}|${nic}`);
      if (fileNo && name) seenKeys.add(`file|${gn}|${fileNo}|${name}`);
      if (serial && name) seenKeys.add(`ser|${gn}|${serial}|${name}`);
      toInsert.push(row);
    }

    let imported = 0;
    const chunkSize = 200;
    for (let i = 0; i < toInsert.length; i += chunkSize) {
      const chunk = toInsert.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const input of chunk) {
        const id = safeId('ben');
        batch.set(doc(db, 'beneficiaries', id), {
          serialNo: clip(input.serialNo || String(imported + 1), 32),
          fileNo: clip(input.fileNo || `SH-${imported + 1}`, 64),
          name: clip(input.name || 'Unnamed', 150),
          guardianName: clip(input.guardianName, 150),
          address: clip(input.address || 'Matara', 300),
          gnDivision: clip(input.gnDivision || 'Other Matara DS GN', 100),
          disabilityStatus: clip(input.disabilityStatus || 'Not Specified', 120),
          beneficiaryGroup: input.beneficiaryGroup,
          phone: clip(input.phone, 30),
          nic: clip(input.nic, 20),
          dob: clip(input.dob, 20),
          gender: input.gender,
          qrCode: clip(input.qrCode, 64),
          rehabPlan: clip(input.rehabPlan, 500),
          createdByUid: user.uid,
          createdByName: clip(user.displayName || user.email || 'Officer', 150),
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        imported++;
      }
      await batch.commit();
    }
    clearFirestoreReadTtlCache('beneficiaries');
    return { imported, skippedDuplicates };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Welfare Activities CRUD ---
export async function listWelfareActivities(): Promise<WelfareActivity[]> {
  const path = 'welfare_activities';
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocsSmart(q, 'welfare_activities', 5 * 60_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as WelfareActivity));
    return items.sort((a, b) => (b.dateIssued || '').localeCompare(a.dateIssued || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export type WelfareInput = Omit<
  WelfareActivity,
  'id' | 'handledByUid' | 'handledByName' | 'createdAt' | 'updatedAt'
>;

export async function createWelfareActivity(
  input: WelfareInput,
  user: User
): Promise<string> {
  const id = safeId('wel');
  const path = `welfare_activities/${id}`;
  try {
    await setDoc(doc(db, 'welfare_activities', id), {
      beneficiaryId: clip(input.beneficiaryId, 128),
      beneficiaryName: clip(input.beneficiaryName, 150),
      beneficiaryNic: clip(input.beneficiaryNic, 20),
      serviceCategory: input.serviceCategory,
      serviceTitle: clip(input.serviceTitle, 150),
      amountOrQty: clip(input.amountOrQty, 64),
      numericAmount: Math.max(0, Number(input.numericAmount) || 0),
      status: input.status,
      dateIssued: clip(input.dateIssued, 20),
      remarks: clip(input.remarks, 500),
      handledByUid: user.uid,
      handledByName: clip(user.displayName || user.email || 'Officer', 150),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('welfare_activities');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateWelfareActivity(
  id: string,
  input: Partial<WelfareInput>
): Promise<void> {
  const path = `welfare_activities/${id}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (input.beneficiaryName !== undefined) payload.beneficiaryName = clip(input.beneficiaryName, 150);
    if (input.beneficiaryNic !== undefined) payload.beneficiaryNic = clip(input.beneficiaryNic, 20);
    if (input.serviceCategory !== undefined) payload.serviceCategory = input.serviceCategory;
    if (input.serviceTitle !== undefined) payload.serviceTitle = clip(input.serviceTitle, 150);
    if (input.amountOrQty !== undefined) payload.amountOrQty = clip(input.amountOrQty, 64);
    if (input.numericAmount !== undefined) payload.numericAmount = Math.max(0, Number(input.numericAmount) || 0);
    if (input.status !== undefined) payload.status = input.status;
    if (input.dateIssued !== undefined) payload.dateIssued = clip(input.dateIssued, 20);
    if (input.remarks !== undefined) payload.remarks = clip(input.remarks, 500);

    await updateDoc(doc(db, 'welfare_activities', id), payload);
    clearFirestoreReadTtlCache('welfare_activities');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteWelfareActivity(id: string): Promise<void> {
  const path = `welfare_activities/${id}`;
  try {
    await deleteDoc(doc(db, 'welfare_activities', id));
    clearFirestoreReadTtlCache('welfare_activities');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Staff & 8-Branch / 16-Section / Custom Subject Access Management ---
export async function listStaffMembers(): Promise<StaffMember[]> {
  const path = 'staff';
  try {
    const q = query(collection(db, path), limit(1200));
    const snap = await getDocsSmart(q, 'staff', 5 * 60_000);
    return snap.docs.map((d) => d.data() as StaffMember);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createStaffProfileByAdmin(params: {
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
  assignedSections: SectionId[];
  assignedSubSections: SubSectionId[];
  customOfficerSubjects?: string[];
  adminReportChapters?: string[];
  hrPlanBranches?: string[];
  maintenanceCategories?: string[];
  canEditResourceProfile?: boolean;
  canCompileAdminReport?: boolean;
  canEditHrPlan?: boolean;
  canManageOfficeOps?: boolean;
  canEnterPostMail?: boolean;
  canHandleMaintenancePayments?: boolean;
  canApproveMaintenancePayments?: boolean;
  canCreateBeneficiary?: boolean;
  canEditBeneficiary?: boolean;
  canDeleteBeneficiary?: boolean;
  canManageWelfare?: boolean;
  canSyncSheets?: boolean;
  canExportData?: boolean;
  canManageHalls?: boolean;
  canManageHallPayments?: boolean;
  canManageTraining?: boolean;
  status?: 'pending' | 'active' | 'suspended';
}): Promise<void> {
  const path = `staff/${params.uid}`;
  const isExec =
    params.role === 'system_admin' ||
    params.role === 'divisional_secretary' ||
    params.role === 'assistant_ds' ||
    params.role === 'administrative_officer' ||
    params.role === 'district_secretary' ||
    params.role === 'district_admin';
  const isOfficerEditor =
    params.role === 'subject_officer' ||
    params.role === 'records_officer' ||
    params.role === 'section_head' ||
    params.role === 'branch_staff_officer' ||
    params.role === 'officer';

  // Enforce strict single-branch exclusivity for non-executive officers
  const cleanBranches = Array.isArray(params.assignedBranches)
    ? params.assignedBranches.filter(Boolean).slice(0, 1)
    : [];
  const hasCoreBranch = cleanBranches.length > 0;
  const cleanHrBranches = Array.isArray(params.hrPlanBranches)
    ? Array.from(new Set(params.hrPlanBranches.map((b) => clip(b, 16)).filter(Boolean))).slice(0, 10)
    : [];
  const resolvedDistrict = clip(params.districtId || DEFAULT_DISTRICT_ID, 64);
  const resolvedOfficeType: OfficeType =
    params.officeType ||
    (params.role === 'district_secretary' || params.role === 'district_admin' ? 'district' : 'divisional');
  const resolvedOffice = clip(
    params.officeId ||
      (resolvedOfficeType === 'district' ? `DIST_${resolvedDistrict}` : DEFAULT_OFFICE_ID),
    64
  );
  const resolvedParentDistrict = clip(
    params.parentDistrictOfficeId || `DIST_${resolvedDistrict}`,
    64
  );

  try {
    await setDoc(doc(db, 'staff', params.uid), {
      uid: clip(params.uid, 128),
      email: clip(params.email, 200),
      nic: normalizeNic(params.nic || '').slice(0, 20),
      authType: params.authType || 'nic_password',
      displayName: clip(params.displayName, 150),
      designation: clip(params.designation || 'Subject Officer', 120),
      staffDivision: clip(params.staffDivision || 'ආයතන අංශය (Establishments)', 120),
      officeId: resolvedOffice,
      districtId: resolvedDistrict,
      officeType: resolvedOfficeType,
      parentDistrictOfficeId: resolvedParentDistrict,
      photoURL: clip(params.photoURL, 15000),
      role: params.role,
      assignedBranches: isExec ? ALL_BRANCH_IDS : cleanBranches,
      assignedSections: isExec
        ? ALL_SECTION_IDS
        : hasCoreBranch
        ? []
        : params.assignedSections.slice(0, 40),
      assignedSubSections: isExec
        ? ALL_SUBSECTION_IDS
        : hasCoreBranch
        ? []
        : params.assignedSubSections.slice(0, 80),
      customOfficerSubjects: Array.isArray(params.customOfficerSubjects)
        ? params.customOfficerSubjects.map((s) => clip(s, 120)).filter(Boolean).slice(0, 25)
        : [],
      adminReportChapters: isExec
        ? []
        : Array.isArray(params.adminReportChapters)
        ? params.adminReportChapters.slice(0, 16)
        : [],
      hrPlanBranches: isExec ? [] : cleanHrBranches,
      maintenanceCategories: isExec
        ? []
        : Array.isArray(params.maintenanceCategories)
        ? Array.from(new Set(params.maintenanceCategories.map((c) => clip(c, 60)).filter(Boolean))).slice(0, 15)
        : [],
      status: params.status || 'active',
      canCreateBeneficiary: Boolean(params.canCreateBeneficiary ?? (isOfficerEditor || isExec)),
      canEditBeneficiary: Boolean(params.canEditBeneficiary ?? (isOfficerEditor || isExec)),
      canDeleteBeneficiary: Boolean(params.canDeleteBeneficiary ?? (isOfficerEditor || isExec)),
      canManageWelfare: Boolean(params.canManageWelfare ?? (isOfficerEditor || isExec)),
      canSyncSheets: Boolean(
        params.canSyncSheets ??
          (params.role === 'section_head' || params.role === 'branch_staff_officer' || isExec)
      ),
      canExportData: Boolean(params.canExportData ?? true),
      canEditResourceProfile: Boolean(params.canEditResourceProfile ?? isExec),
      canCompileAdminReport: Boolean(params.canCompileAdminReport ?? isExec),
      canEditHrPlan: Boolean(
        params.canEditHrPlan ??
          (isExec ||
            params.role === 'section_head' ||
            params.role === 'branch_staff_officer' ||
            cleanHrBranches.length > 0)
      ),
      canManageOfficeOps: Boolean(params.canManageOfficeOps ?? isExec),
      canEnterPostMail: Boolean(params.canEnterPostMail ?? isExec),
      canHandleMaintenancePayments: Boolean(params.canHandleMaintenancePayments ?? isExec),
      canApproveMaintenancePayments: Boolean(params.canApproveMaintenancePayments ?? isExec),
      canManageHalls: Boolean(params.canManageHalls ?? isExec),
      canManageHallPayments: Boolean(params.canManageHallPayments ?? isExec),
      canManageTraining: Boolean(params.canManageTraining ?? isExec),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('staff');
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStaffMember(
  uid: string,
  updates: Partial<
    Pick<
      StaffMember,
      | 'displayName'
      | 'designation'
      | 'staffDivision'
      | 'email'
      | 'officeId'
      | 'districtId'
      | 'officeType'
      | 'parentDistrictOfficeId'
      | 'nic'
      | 'authType'
      | 'photoURL'
      | 'role'
      | 'assignedBranches'
      | 'assignedSections'
      | 'assignedSubSections'
      | 'customOfficerSubjects'
      | 'adminReportChapters'
      | 'hrPlanBranches'
      | 'maintenanceCategories'
      | 'status'
      | 'canCreateBeneficiary'
      | 'canEditBeneficiary'
      | 'canDeleteBeneficiary'
      | 'canManageWelfare'
      | 'canSyncSheets'
      | 'canExportData'
      | 'canEditResourceProfile'
      | 'canCompileAdminReport'
      | 'canEditHrPlan'
      | 'canManageOfficeOps'
      | 'canEnterPostMail'
      | 'canHandleMaintenancePayments'
      | 'canApproveMaintenancePayments'
      | 'canManageHalls'
      | 'canManageHallPayments'
      | 'canManageTraining'
    >
  >
): Promise<void> {
  const path = `staff/${uid}`;
  try {
    const cleanUpdates: Record<string, unknown> = { ...updates, updatedAt: serverTimestamp() };
    const isExecRoleUpdate =
      updates.role === 'system_admin' ||
      updates.role === 'divisional_secretary' ||
      updates.role === 'assistant_ds' ||
      updates.role === 'administrative_officer' ||
      updates.role === 'district_secretary' ||
      updates.role === 'district_admin';

    if (typeof updates.displayName === 'string') cleanUpdates.displayName = clip(updates.displayName, 150);
    if (typeof updates.designation === 'string') cleanUpdates.designation = clip(updates.designation, 120);
    if (typeof updates.staffDivision === 'string') {
      cleanUpdates.staffDivision = clip(updates.staffDivision, 120);
    }
    if (typeof updates.email === 'string') {
      const trimmedEmail = updates.email.trim().toLowerCase();
      if (trimmedEmail.length >= 3) {
        cleanUpdates.email = clip(trimmedEmail, 200);
      } else {
        delete cleanUpdates.email;
      }
    }
    if (typeof updates.nic === 'string') cleanUpdates.nic = normalizeNic(updates.nic).slice(0, 20);
    if (typeof updates.photoURL === 'string') cleanUpdates.photoURL = clip(updates.photoURL, 15000);
    if (Array.isArray(updates.assignedBranches)) {
      const uniqueBranches = Array.from(
        new Set(updates.assignedBranches.map((b) => clip(b, 8)).filter(Boolean))
      );
      cleanUpdates.assignedBranches = isExecRoleUpdate
        ? uniqueBranches.slice(0, 10)
        : uniqueBranches.slice(0, 1);
    }
    if (Array.isArray(updates.assignedSections)) {
      cleanUpdates.assignedSections = Array.from(
        new Set(updates.assignedSections.map((s) => clip(s, 10)).filter(Boolean))
      ).slice(0, 40);
    }
    if (Array.isArray(updates.assignedSubSections)) {
      cleanUpdates.assignedSubSections = Array.from(
        new Set(updates.assignedSubSections.map((s) => clip(s, 40)).filter(Boolean))
      ).slice(0, 80);
    }
    if (Array.isArray(updates.customOfficerSubjects)) {
      cleanUpdates.customOfficerSubjects = Array.from(
        new Set(updates.customOfficerSubjects.map((s) => clip(s, 120)).filter(Boolean))
      ).slice(0, 25);
    }
    if (Array.isArray(updates.adminReportChapters)) {
      cleanUpdates.adminReportChapters = Array.from(
        new Set(updates.adminReportChapters.map((c) => clip(c, 8)).filter(Boolean))
      ).slice(0, 16);
    }
    if (Array.isArray(updates.hrPlanBranches)) {
      cleanUpdates.hrPlanBranches = Array.from(
        new Set(updates.hrPlanBranches.map((b) => clip(b, 16)).filter(Boolean))
      ).slice(0, 10);
    }
    if (Array.isArray(updates.maintenanceCategories)) {
      cleanUpdates.maintenanceCategories = Array.from(
        new Set(updates.maintenanceCategories.map((c) => clip(c, 60)).filter(Boolean))
      ).slice(0, 15);
    }
    await updateDoc(doc(db, 'staff', uid), cleanUpdates);
    clearFirestoreReadTtlCache('staff');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function batchDeleteStaffMembers(uids: string[]): Promise<number> {
  const uniqueUids = Array.from(new Set(uids.filter(Boolean)));
  let deleted = 0;
  try {
    for (let i = 0; i < uniqueUids.length; i += 400) {
      const chunk = uniqueUids.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const uid of chunk) {
        batch.delete(doc(db, 'staff', uid));
      }
      await batch.commit();
      deleted += chunk.length;
    }
    clearFirestoreReadTtlCache('staff');
    return deleted;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'staff');
    return deleted;
  }
}

export async function updateOwnPhotoUrl(uid: string, photoURL: string): Promise<void> {
  const path = `staff/${uid}`;
  try {
    await updateDoc(doc(db, 'staff', uid), {
      photoURL: clip(photoURL, 15000),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('staff');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnProfile(
  uid: string,
  profile: { displayName: string; designation: string; photoURL: string }
): Promise<void> {
  const path = `staff/${uid}`;
  try {
    await updateDoc(doc(db, 'staff', uid), {
      displayName: clip(profile.displayName || 'Officer', 150),
      designation: clip(profile.designation || 'Officer', 120),
      photoURL: clip(profile.photoURL || '', 15000),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('staff');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Atomically promotes a target officer to system_admin and demotes the previous
 * system_admin to a normal subject_officer (when performed by a System Admin).
 */
export async function handoverSystemAdminRole(
  targetUid: string,
  currentAdminUid: string
): Promise<void> {
  const path = `staff/${targetUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff', targetUid), {
      role: 'system_admin',
      status: 'active',
      assignedBranches: ALL_BRANCH_IDS,
      assignedSections: ALL_SECTION_IDS,
      assignedSubSections: ALL_SUBSECTION_IDS,
      canExportData: true,
      canEditResourceProfile: true,
      canCompileAdminReport: true,
      canEditHrPlan: true,
      canManageOfficeOps: true,
      updatedAt: serverTimestamp(),
    });
    if (currentAdminUid && currentAdminUid !== targetUid) {
      batch.update(doc(db, 'staff', currentAdminUid), {
        role: 'subject_officer',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    clearFirestoreReadTtlCache('staff');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function getExternalAppsDocId(officeId?: string): string {
  const clean = clip((officeId || '').trim(), 48).replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!clean || clean === DEFAULT_OFFICE_ID) {
    return 'external_apps';
  }
  return `external_apps_${clean}`;
}

export async function getExternalAppsConfig(officeId?: string): Promise<ExternalAppsConfig> {
  const docId = getExternalAppsDocId(officeId);
  const path = `system_settings/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'system_settings', docId));
    if (!snap.exists()) {
      return {
        leaveAppUrl: '',
        leaveAppLabel: 'Leave Management App',
        personalFilesAppUrl: '',
        personalFilesAppLabel: 'Personal Files App',
      };
    }
    const data = snap.data() as Partial<ExternalAppsConfig>;
    return {
      leaveAppUrl: data.leaveAppUrl || '',
      leaveAppLabel: data.leaveAppLabel || 'Leave Management App',
      personalFilesAppUrl: data.personalFilesAppUrl || '',
      personalFilesAppLabel: data.personalFilesAppLabel || 'Personal Files App',
      updatedByUid: data.updatedByUid,
      updatedAt: data.updatedAt,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'unavailable' || msg.includes('the client is offline')) {
      return {
        leaveAppUrl: '',
        leaveAppLabel: 'Leave Management App',
        personalFilesAppUrl: '',
        personalFilesAppLabel: 'Personal Files App',
      };
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveExternalAppsConfig(
  config: Pick<ExternalAppsConfig, 'leaveAppUrl' | 'leaveAppLabel' | 'personalFilesAppUrl' | 'personalFilesAppLabel'>,
  user: User,
  officeId?: string
): Promise<void> {
  const docId = getExternalAppsDocId(officeId);
  const path = `system_settings/${docId}`;
  try {
    await setDoc(doc(db, 'system_settings', docId), {
      leaveAppUrl: clip((config.leaveAppUrl || '').trim(), 500),
      leaveAppLabel: clip((config.leaveAppLabel || 'Leave Management App').trim(), 120),
      personalFilesAppUrl: clip((config.personalFilesAppUrl || '').trim(), 500),
      personalFilesAppLabel: clip((config.personalFilesAppLabel || 'Personal Files App').trim(), 120),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export const DEFAULT_OFFICE_CONFIG: OfficeBrandingConfig = {
  appTitle: 'MATARA DS e-GOV MANAGER',
  officeNameSi: 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
  officeNameEn: 'Matara Kadawathsathara Divisional Secretariat',
  officeNameTa: 'மாத்தறை கடவத் சதர பிரதேச செயலகம்',
  districtName: 'Matara',
  provinceName: 'Southern Province',
  officeCode: '18/6',
  defaultTempPassword: 'Matara@2026',
  logoUrl: STATE_EMBLEM_URL,
  defaultGnCount: 66,
};

export async function getOfficeConfig(): Promise<OfficeBrandingConfig> {
  const path = 'system_settings/office_config';
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'office_config'));
    if (!snap.exists()) return { ...DEFAULT_OFFICE_CONFIG };
    const data = snap.data() as Partial<OfficeBrandingConfig>;
    return {
      appTitle: data.appTitle || DEFAULT_OFFICE_CONFIG.appTitle,
      officeNameSi: data.officeNameSi || DEFAULT_OFFICE_CONFIG.officeNameSi,
      officeNameEn: data.officeNameEn || DEFAULT_OFFICE_CONFIG.officeNameEn,
      officeNameTa: data.officeNameTa || DEFAULT_OFFICE_CONFIG.officeNameTa,
      districtName: data.districtName || DEFAULT_OFFICE_CONFIG.districtName,
      provinceName: data.provinceName || DEFAULT_OFFICE_CONFIG.provinceName,
      officeCode: data.officeCode || DEFAULT_OFFICE_CONFIG.officeCode,
      defaultTempPassword: data.defaultTempPassword || DEFAULT_OFFICE_CONFIG.defaultTempPassword,
      logoUrl:
        !data.logoUrl || data.logoUrl === '/assets/aistudio/images_7190501d.png'
          ? STATE_EMBLEM_URL
          : data.logoUrl,
      defaultGnCount: Number(data.defaultGnCount) || DEFAULT_OFFICE_CONFIG.defaultGnCount,
      updatedByUid: data.updatedByUid,
      updatedAt: data.updatedAt,
    };
  } catch {
    return { ...DEFAULT_OFFICE_CONFIG };
  }
}

export async function saveOfficeConfig(
  config: Omit<OfficeBrandingConfig, 'updatedByUid' | 'updatedAt'>,
  user: User
): Promise<void> {
  const path = 'system_settings/office_config';
  try {
    const safePw = clip(config.defaultTempPassword || 'Matara@2026', 64);
    if (safePw.length < 6) {
      throw new Error('Default temporary password must be at least 6 characters.');
    }
    const safeGn = Math.max(1, Math.min(500, Math.round(Number(config.defaultGnCount) || 66)));
    await setDoc(doc(db, 'system_settings', 'office_config'), {
      appTitle: clip(config.appTitle || DEFAULT_OFFICE_CONFIG.appTitle, 120),
      officeNameSi: clip(config.officeNameSi || '', 200),
      officeNameEn: clip(config.officeNameEn || '', 200),
      officeNameTa: clip(config.officeNameTa || '', 200),
      districtName: clip(config.districtName || '', 100),
      provinceName: clip(config.provinceName || '', 100),
      officeCode: clip(config.officeCode || '18/6', 40),
      defaultTempPassword: safePw,
      logoUrl: clip(config.logoUrl ?? '', 50000),
      defaultGnCount: safeGn,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStaffMember(uid: string): Promise<void> {
  const path = `staff/${uid}`;
  try {
    await deleteDoc(doc(db, 'staff', uid));
    clearFirestoreReadTtlCache('staff');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Hidden Super Admins ---
export async function listSuperAdmins(): Promise<SuperAdminRecord[]> {
  const path = 'super_admins';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocsSmart(q);
    return snap.docs.map((d) => d.data() as SuperAdminRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addSuperAdmin(params: {
  uid: string;
  email: string;
  displayName: string;
  addedByUid: string;
}): Promise<void> {
  const path = `super_admins/${params.uid}`;
  try {
    await setDoc(doc(db, 'super_admins', params.uid), {
      uid: clip(params.uid, 128),
      email: clip(params.email, 200),
      displayName: clip(params.displayName, 150),
      addedBy: clip(params.addedByUid, 128),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeSuperAdmin(uid: string): Promise<void> {
  const path = `super_admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'super_admins', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Voluntary Organizations / NGOs CRUD ---
export async function listVoluntaryOrgs(): Promise<VoluntaryOrg[]> {
  const path = 'voluntary_orgs';
  try {
    const q = query(collection(db, path), limit(500));
    const snap = await getDocsSmart(q, 'voluntary_orgs', 10 * 60_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as VoluntaryOrg));
    return items.sort((a, b) => (a.orgName || '').localeCompare(b.orgName || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export type VoluntaryOrgInput = Omit<
  VoluntaryOrg,
  'id' | 'handledByUid' | 'handledByName' | 'createdAt' | 'updatedAt'
>;

export async function createVoluntaryOrg(
  input: VoluntaryOrgInput,
  user: User
): Promise<string> {
  const id = safeId('org');
  const path = `voluntary_orgs/${id}`;
  try {
    await setDoc(doc(db, 'voluntary_orgs', id), {
      orgName: clip(input.orgName, 180),
      regNo: clip(input.regNo, 64),
      regDate: clip(input.regDate, 20),
      address: clip(input.address, 300),
      gnDivision: clip(input.gnDivision, 100),
      registrationScope: input.registrationScope,
      presidentInfo: clip(input.presidentInfo, 180),
      secretaryInfo: clip(input.secretaryInfo, 180),
      treasurerInfo: clip(input.treasurerInfo, 180),
      auditReportStatus: clip(input.auditReportStatus, 100),
      actionPlanStatus: clip(input.actionPlanStatus, 100),
      progressReportStatus: clip(input.progressReportStatus, 100),
      lastAgmDate: clip(input.lastAgmDate, 64),
      status: input.status,
      handledByUid: user.uid,
      handledByName: clip(user.displayName || user.email || 'Officer', 150),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('voluntary_orgs');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateVoluntaryOrg(
  id: string,
  input: Partial<VoluntaryOrgInput>
): Promise<void> {
  const path = `voluntary_orgs/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.orgName !== undefined) payload.orgName = clip(input.orgName, 180);
    if (input.regNo !== undefined) payload.regNo = clip(input.regNo, 64);
    if (input.regDate !== undefined) payload.regDate = clip(input.regDate, 20);
    if (input.address !== undefined) payload.address = clip(input.address, 300);
    if (input.gnDivision !== undefined) payload.gnDivision = clip(input.gnDivision, 100);
    if (input.registrationScope !== undefined) payload.registrationScope = input.registrationScope;
    if (input.presidentInfo !== undefined) payload.presidentInfo = clip(input.presidentInfo, 180);
    if (input.secretaryInfo !== undefined) payload.secretaryInfo = clip(input.secretaryInfo, 180);
    if (input.treasurerInfo !== undefined) payload.treasurerInfo = clip(input.treasurerInfo, 180);
    if (input.auditReportStatus !== undefined) payload.auditReportStatus = clip(input.auditReportStatus, 100);
    if (input.actionPlanStatus !== undefined) payload.actionPlanStatus = clip(input.actionPlanStatus, 100);
    if (input.progressReportStatus !== undefined) payload.progressReportStatus = clip(input.progressReportStatus, 100);
    if (input.lastAgmDate !== undefined) payload.lastAgmDate = clip(input.lastAgmDate, 64);
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, 'voluntary_orgs', id), payload);
    clearFirestoreReadTtlCache('voluntary_orgs');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteVoluntaryOrg(id: string): Promise<void> {
  const path = `voluntary_orgs/${id}`;
  try {
    await deleteDoc(doc(db, 'voluntary_orgs', id));
    clearFirestoreReadTtlCache('voluntary_orgs');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Division Programs CRUD ---
export async function listDivisionPrograms(): Promise<DivisionProgramRecord[]> {
  const path = 'division_programs';
  try {
    const q = query(collection(db, path), limit(800));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as DivisionProgramRecord));
    return items.sort((a, b) => (b.recordDate || '').localeCompare(a.recordDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export type DivisionProgramInput = Omit<
  DivisionProgramRecord,
  'id' | 'handledByUid' | 'handledByName' | 'createdAt' | 'updatedAt'
>;

export async function createDivisionProgram(
  input: DivisionProgramInput,
  user: User
): Promise<string> {
  const id = safeId('prg');
  const path = `division_programs/${id}`;
  try {
    await setDoc(doc(db, 'division_programs', id), {
      programModule: input.programModule,
      referenceNo: clip(input.referenceNo || `PRG-${Date.now().toString().slice(-4)}`, 64),
      beneficiaryOrEntityName: clip(input.beneficiaryOrEntityName, 180),
      nicOrId: clip(input.nicOrId, 40),
      phone: clip(input.phone, 30),
      gnDivision: clip(input.gnDivision, 100),
      programDetail: clip(input.programDetail, 200),
      amountOrMetric: clip(input.amountOrMetric, 80),
      status: input.status,
      recordDate: clip(input.recordDate, 20),
      remarks: clip(input.remarks, 500),
      handledByUid: user.uid,
      handledByName: clip(user.displayName || user.email || 'Officer', 150),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDivisionProgram(
  id: string,
  input: Partial<DivisionProgramInput>
): Promise<void> {
  const path = `division_programs/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.programModule !== undefined) payload.programModule = input.programModule;
    if (input.referenceNo !== undefined) payload.referenceNo = clip(input.referenceNo, 64);
    if (input.beneficiaryOrEntityName !== undefined) {
      payload.beneficiaryOrEntityName = clip(input.beneficiaryOrEntityName, 180);
    }
    if (input.nicOrId !== undefined) payload.nicOrId = clip(input.nicOrId, 40);
    if (input.phone !== undefined) payload.phone = clip(input.phone, 30);
    if (input.gnDivision !== undefined) payload.gnDivision = clip(input.gnDivision, 100);
    if (input.programDetail !== undefined) payload.programDetail = clip(input.programDetail, 200);
    if (input.amountOrMetric !== undefined) payload.amountOrMetric = clip(input.amountOrMetric, 80);
    if (input.status !== undefined) payload.status = input.status;
    if (input.recordDate !== undefined) payload.recordDate = clip(input.recordDate, 20);
    if (input.remarks !== undefined) payload.remarks = clip(input.remarks, 500);
    await updateDoc(doc(db, 'division_programs', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDivisionProgram(id: string): Promise<void> {
  const path = `division_programs/${id}`;
  try {
    await deleteDoc(doc(db, 'division_programs', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Shared & Per-Section Google Sheet Settings ---
export async function getSheetSetting(docId = 'sheet_config'): Promise<SystemSetting | null> {
  const path = `system_settings/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'system_settings', docId));
    return snap.exists() ? (snap.data() as SystemSetting) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listAllSheetSettings(): Promise<Record<string, SystemSetting>> {
  const path = 'system_settings';
  try {
    const q = query(collection(db, path), limit(40));
    const snap = await getDocsSmart(q, 'system_settings', 10 * 60_000);
    const out: Record<string, SystemSetting> = {};
    snap.docs.forEach((d) => {
      out[d.id] = d.data() as SystemSetting;
    });
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSheetSetting(
  setting: Omit<SystemSetting, 'updatedByUid' | 'updatedAt'>,
  user: User,
  docId = 'sheet_config'
): Promise<void> {
  const path = `system_settings/${docId}`;
  try {
    const cleanTabs = Array.isArray(setting.discoveredTabs)
      ? Array.from(new Set(setting.discoveredTabs.map((t) => clip(t, 120)).filter(Boolean))).slice(0, 100)
      : undefined;

    await setDoc(doc(db, 'system_settings', docId), {
      ...(setting.sectionId ? { sectionId: clip(setting.sectionId, 16) } : {}),
      ...(setting.ownerEmail ? { ownerEmail: clip(setting.ownerEmail, 200) } : {}),
      spreadsheetId: clip(setting.spreadsheetId, 200),
      sheetTitle: clip(setting.sheetTitle, 120),
      appsScriptUrl: clip(setting.appsScriptUrl, 350),
      ...(cleanTabs ? { discoveredTabs: cleanTabs } : {}),
      lastSyncedAt: clip(setting.lastSyncedAt, 64),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    clearFirestoreReadTtlCache('system_settings');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Governance Plans, Resource Profile, HR Plan, Office Ops ---
export type GovernancePlanInput = {
  moduleId: GovernanceModuleId;
  subCategory?: string;
  planYear: string;
  periodScope?: 'ANNUAL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';
  linkedSourceId?: string;
  linkedSourceTitle?: string;
  divisionName: string;
  titleOrItem: string;
  fields: Record<string, string>;
  status: GovernancePlanStatus;
};

function sanitizeGovernanceFields(raw: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  const entries = Object.entries(raw || {}).slice(0, 40);
  for (const [k, v] of entries) {
    const key = clip(k, 120);
    if (!key) continue;
    out[key] = clip(v, 1000);
  }
  return out;
}

export async function listGovernancePlans(
  moduleId?: GovernanceModuleId
): Promise<GovernancePlanRecord[]> {
  const path = 'governance_plans';
  try {
    const q = moduleId
      ? query(collection(db, path), where('moduleId', '==', moduleId), limit(1500))
      : query(collection(db, path), limit(2500));
    const snap = moduleId
      ? await getDocsSmart(q)
      : await getDocsSmart(q, 'governance_plans', 3 * 60_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as GovernancePlanRecord));
    return items.sort((a, b) => {
      const yCmp = (b.planYear || '').localeCompare(a.planYear || '');
      if (yCmp !== 0) return yCmp;
      return (a.titleOrItem || '').localeCompare(b.titleOrItem || '');
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createGovernancePlan(
  input: GovernancePlanInput,
  user: User,
  submitterName: string,
  submitterDesignation: string
): Promise<string> {
  const id = safeId('gov');
  const path = `governance_plans/${id}`;
  try {
    const payload: Record<string, unknown> = {
      moduleId: clip(input.moduleId, 32),
      subCategory: clip(input.subCategory || '', 48),
      planYear: clip(input.planYear || String(new Date().getFullYear()), 16),
      divisionName: clip(input.divisionName || 'පාලන අංශය (Administration Division)', 120),
      titleOrItem: clip(input.titleOrItem || 'Untitled Entry', 200),
      fields: sanitizeGovernanceFields(input.fields),
      status: input.status || 'draft',
      submittedByUid: user.uid,
      submittedByName: clip(submitterName || user.displayName || user.email || 'Officer', 150),
      submittedByDesignation: clip(submitterDesignation || 'Officer', 120),
      updatedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.periodScope) payload.periodScope = input.periodScope;
    if (input.linkedSourceId) payload.linkedSourceId = clip(input.linkedSourceId, 128);
    if (input.linkedSourceTitle) payload.linkedSourceTitle = clip(input.linkedSourceTitle, 200);
    await setDoc(doc(db, 'governance_plans', id), payload);
    clearFirestoreReadTtlCache('governance_plans');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function batchCreateGovernancePlans(
  rows: GovernancePlanInput[],
  user: User,
  submitterName: string,
  submitterDesignation: string
): Promise<number> {
  const path = 'governance_plans';
  try {
    let imported = 0;
    const chunkSize = 200;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const input of chunk) {
        const id = safeId('gov');
        const payload: Record<string, unknown> = {
          moduleId: clip(input.moduleId, 32),
          subCategory: clip(input.subCategory || '', 48),
          planYear: clip(input.planYear || String(new Date().getFullYear()), 16),
          divisionName: clip(input.divisionName || 'පාලන අංශය (Administration Division)', 120),
          titleOrItem: clip(input.titleOrItem || `Item ${imported + 1}`, 200),
          fields: sanitizeGovernanceFields(input.fields),
          status: input.status || 'submitted',
          submittedByUid: user.uid,
          submittedByName: clip(submitterName || user.displayName || user.email || 'Officer', 150),
          submittedByDesignation: clip(submitterDesignation || 'Officer', 120),
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (input.periodScope) payload.periodScope = input.periodScope;
        if (input.linkedSourceId) payload.linkedSourceId = clip(input.linkedSourceId, 128);
        if (input.linkedSourceTitle) payload.linkedSourceTitle = clip(input.linkedSourceTitle, 200);
        batch.set(doc(db, 'governance_plans', id), payload);
        imported++;
      }
      await batch.commit();
    }
    clearFirestoreReadTtlCache('governance_plans');
    return imported;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateGovernancePlan(
  id: string,
  input: Partial<GovernancePlanInput>,
  user: User
): Promise<void> {
  const path = `governance_plans/${id}`;
  try {
    const payload: Record<string, unknown> = {
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (input.subCategory !== undefined) payload.subCategory = clip(input.subCategory, 48);
    if (input.planYear !== undefined) payload.planYear = clip(input.planYear, 16);
    if (input.periodScope !== undefined) payload.periodScope = input.periodScope;
    if (input.linkedSourceId !== undefined) payload.linkedSourceId = clip(input.linkedSourceId, 128);
    if (input.linkedSourceTitle !== undefined) payload.linkedSourceTitle = clip(input.linkedSourceTitle, 200);
    if (input.divisionName !== undefined) payload.divisionName = clip(input.divisionName, 120);
    if (input.titleOrItem !== undefined) payload.titleOrItem = clip(input.titleOrItem, 200);
    if (input.fields !== undefined) payload.fields = sanitizeGovernanceFields(input.fields);
    if (input.status !== undefined) payload.status = input.status;
    await updateDoc(doc(db, 'governance_plans', id), payload);
    clearFirestoreReadTtlCache('governance_plans');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGovernancePlan(id: string): Promise<void> {
  const path = `governance_plans/${id}`;
  try {
    await deleteDoc(doc(db, 'governance_plans', id));
    clearFirestoreReadTtlCache('governance_plans');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function batchDeleteGovernancePlans(ids: string[]): Promise<number> {
  const path = 'governance_plans';
  try {
    let deleted = 0;
    const chunkSize = 200;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'governance_plans', id));
        deleted++;
      }
      await batch.commit();
    }
    clearFirestoreReadTtlCache('governance_plans');
    return deleted;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Annual Administration Report (16 Official Chapters) ---
export async function listAdminReportChapters(reportYear?: string): Promise<AdminReportChapter[]> {
  const path = 'admin_report_chapters';
  try {
    const q = reportYear
      ? query(collection(db, path), where('reportYear', '==', reportYear), limit(60))
      : query(collection(db, path), limit(200));
    const snap = reportYear
      ? await getDocsSmart(q)
      : await getDocsSmart(q, 'admin_report_chapters', 3 * 60_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdminReportChapter));
    return items.sort((a, b) => (a.chapterNo || '').localeCompare(b.chapterNo || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAdminReportChapter(
  chapter: {
    reportYear: string;
    chapterNo: string;
    chapterTitle: string;
    divisionName: string;
    narrativeText: string;
    columns: SectionFieldDefinition[];
    rows: Array<Record<string, string>>;
    blocks?: AdminReportChapter['blocks'];
    images?: AdminReportChapter['images'];
    status: AdminReportStatus;
    assignedUid?: string;
    assignedName?: string;
    assignedUids?: string[];
    assignedOfficers?: Array<{ uid: string; name: string; subPart?: string }>;
    submittedByUid?: string;
    submittedByName?: string;
    returnReason?: string;
    qrVerifyCode?: string;
    dsApprovedByUid?: string;
    dsApprovedByName?: string;
    dsApprovedByDesignation?: string;
    dsApprovedAt?: string;
    finalApprovedBy?: string;
  },
  user: User,
  actorName: string,
  actorDesignation: string
): Promise<string> {
  const safeYear = clip(chapter.reportYear || String(new Date().getFullYear()), 8).replace(/[^0-9A-Za-z_-]/g, '');
  const safeChap = clip(chapter.chapterNo || '01', 8).replace(/[^0-9A-Za-z_-]/g, '');
  const id = `rep_${safeYear}_${safeChap}`;
  const path = `admin_report_chapters/${id}`;
  try {
    const cleanCols = (chapter.columns || []).slice(0, 40).map((col, idx) => ({
      key: clip(col.key || `col_${idx}`, 64),
      label: clip(col.label || `Field ${idx + 1}`, 120),
      fieldType: col.fieldType === 'number' || col.fieldType === 'date' ? col.fieldType : 'text',
      isCustom: Boolean(col.isCustom),
    }));
    const cleanRows = (chapter.rows || []).slice(0, 120).map((r) => sanitizeGovernanceFields(r));
    const sanitizeImg = (im: { id?: string; url?: string; caption?: string; topic?: string }, idx: number) => ({
      id: clip(im.id || `img_${idx}`, 64),
      url: clip(im.url || '', 120000),
      caption: clip(im.caption || '', 240),
      topic: clip(im.topic || '', 160),
    });
    const cleanImages = (chapter.images || [])
      .filter((im) => im && typeof im.url === 'string' && im.url.trim())
      .slice(0, 20)
      .map(sanitizeImg);
    const cleanBlocks = (chapter.blocks || [])
      .filter((b) => b && (b.kind === 'text' || b.kind === 'table' || b.kind === 'image_group'))
      .slice(0, 30)
      .map((b, idx) => ({
        id: clip(b.id || `blk_${idx}`, 64),
        kind: b.kind,
        heading: clip(b.heading || '', 200),
        text: clip(b.text || '', 8000),
        topic: clip(b.topic || '', 160),
        columns: (b.columns || []).slice(0, 25).map((col, ci) => ({
          key: clip(col.key || `col_${ci}`, 64),
          label: clip(col.label || `Col ${ci + 1}`, 120),
          fieldType: col.fieldType === 'number' || col.fieldType === 'date' ? col.fieldType : 'text',
          isCustom: Boolean(col.isCustom),
        })),
        rows: (b.rows || []).slice(0, 120).map((r) => sanitizeGovernanceFields(r)),
        images: (b.images || [])
          .filter((im) => im && typeof im.url === 'string' && im.url.trim())
          .slice(0, 12)
          .map(sanitizeImg),
      }));

    const cleanOfficers = (chapter.assignedOfficers || [])
      .filter((o) => o && typeof o.uid === 'string' && o.uid.trim())
      .slice(0, 20)
      .map((o) => ({
        uid: clip(o.uid, 128),
        name: clip(o.name || 'Officer', 150),
        subPart: clip(o.subPart || '', 120),
      }));
    const cleanUids = Array.from(
      new Set([
        ...cleanOfficers.map((o) => o.uid),
        ...(chapter.assignedUids || []).map((u) => clip(u, 128)).filter(Boolean),
        ...(chapter.assignedUid ? [clip(chapter.assignedUid, 128)] : []),
      ])
    ).slice(0, 20);

    const primaryUid = cleanOfficers[0]?.uid || clip(chapter.assignedUid || '', 128);
    const primaryName =
      cleanOfficers.length > 0
        ? cleanOfficers.map((o) => (o.subPart ? `${o.name} (${o.subPart})` : o.name)).join(', ')
        : clip(chapter.assignedName || '', 150);

    const docPayload: Record<string, unknown> = {
      reportYear: clip(chapter.reportYear, 8),
      chapterNo: clip(chapter.chapterNo, 8),
      chapterTitle: clip(chapter.chapterTitle, 180),
      divisionName: clip(chapter.divisionName, 120),
      narrativeText: clip(chapter.narrativeText, 12000),
      columns: cleanCols,
      rows: cleanRows,
      blocks: cleanBlocks,
      images: cleanImages,
      status: chapter.status || 'draft',
      assignedUid: primaryUid,
      assignedName: clip(primaryName, 150),
      assignedUids: cleanUids,
      assignedOfficers: cleanOfficers,
      submittedByUid: clip(chapter.submittedByUid || '', 128),
      submittedByName: clip(chapter.submittedByName || '', 150),
      returnReason: clip(chapter.returnReason || '', 500),
      qrVerifyCode: clip(chapter.qrVerifyCode || '', 80),
      dsApprovedByUid: clip(chapter.dsApprovedByUid || '', 128),
      dsApprovedByName: clip(chapter.dsApprovedByName || '', 150),
      dsApprovedByDesignation: clip(chapter.dsApprovedByDesignation || '', 150),
      dsApprovedAt: clip(chapter.dsApprovedAt || '', 64),
      finalApprovedBy: clip(chapter.finalApprovedBy || '', 150),
      updatedByUid: user.uid,
      updatedByName: clip(actorName || user.displayName || user.email || 'Officer', 150),
      updatedByDesignation: clip(actorDesignation || 'Officer', 120),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'admin_report_chapters', id), docPayload);
    clearFirestoreReadTtlCache('admin_report_chapters');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAdminReportChapter(id: string): Promise<void> {
  const path = `admin_report_chapters/${id}`;
  try {
    await deleteDoc(doc(db, 'admin_report_chapters', id));
    clearFirestoreReadTtlCache('admin_report_chapters');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Island-Wide Multi-Office Directory ---
export async function getOfficeDirectoryEntry(officeId: string): Promise<OfficeDirectoryEntry | null> {
  const cleanId = clip(officeId, 64).replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleanId) return null;
  try {
    const snap = await getDocSmart(
      doc(db, 'office_directory', cleanId),
      `office_entry_${cleanId}`,
      30 * 60_000
    );
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as OfficeDirectoryEntry) : null;
  } catch {
    return null;
  }
}

export async function listOfficeDirectory(): Promise<OfficeDirectoryEntry[]> {
  const path = 'office_directory';
  try {
    const q = query(collection(db, path), limit(600));
    const snap = await getDocsSmart(q, 'office_directory', 30 * 60_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as OfficeDirectoryEntry));
    return items.sort((a, b) => {
      const distCmp = (a.districtId || '').localeCompare(b.districtId || '');
      if (distCmp !== 0) return distCmp;
      if (a.officeType !== b.officeType) return a.officeType === 'district' ? -1 : 1;
      return (a.nameEn || '').localeCompare(b.nameEn || '');
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveOfficeDirectoryEntry(
  entry: Omit<OfficeDirectoryEntry, 'createdByUid' | 'createdAt' | 'updatedAt'>,
  user: User
): Promise<void> {
  const cleanId = clip(entry.id, 64).replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `office_directory/${cleanId}`;
  try {
    const docRef = doc(db, 'office_directory', cleanId);
    const existingSnap = await getDoc(docRef);
    const cleanGns = Array.from(
      new Set((entry.gnDivisions || []).map((g) => clip(g, 120)).filter(Boolean))
    ).slice(0, 400);

    const baseFields = {
      officeCode: clip(entry.officeCode, 40),
      officeType: entry.officeType,
      districtId: clip(entry.districtId, 64),
      provinceName: clip(entry.provinceName, 100),
      nameSi: clip(entry.nameSi, 200),
      nameEn: clip(entry.nameEn || cleanId, 200),
      nameTa: clip(entry.nameTa, 200),
      parentDistrictOfficeId: clip(entry.parentDistrictOfficeId || `DIST_${entry.districtId}`, 64),
      gnDivisions: cleanGns,
      defaultTempPassword: clip(entry.defaultTempPassword || 'DsUser@2026', 64),
      status: entry.status || 'active',
      ...(entry.logoUrl ? { logoUrl: clip(entry.logoUrl, 50000) } : {}),
    };

    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        ...baseFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: cleanId,
        ...baseFields,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    clearFirestoreReadTtlCache('office_directory');
    clearFirestoreReadTtlCache(`office_entry_${cleanId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function seedBaselineOfficesCatalog(
  mataraGnDivisions: string[],
  user: User
): Promise<number> {
  const path = 'office_directory';
  try {
    const baseline = buildBaselineOfficesCatalog(mataraGnDivisions);
    const existingSnap = await getDocs(query(collection(db, path), limit(600)));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missing = baseline.filter((o) => !existingIds.has(o.id));
    let created = 0;
    for (let i = 0; i < missing.length; i += 200) {
      const chunk = missing.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, 'office_directory', item.id), {
          ...item,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created++;
      }
      await batch.commit();
    }
    clearFirestoreReadTtlCache('office_directory');
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- DS -> District Secretariat Submissions ---
export async function listDistrictSubmissions(
  identity: ResolvedIdentity
): Promise<DistrictSubmissionRecord[]> {
  const path = 'district_submissions';
  try {
    const q = identity.isSuperAdmin
      ? query(collection(db, path), limit(300))
      : identity.isDistrictOversight
      ? query(collection(db, path), where('districtId', '==', identity.districtId), limit(300))
      : query(collection(db, path), where('officeId', '==', identity.officeId), limit(300));
    const snap = await getDocsSmart(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as DistrictSubmissionRecord));
    return items.sort((a, b) => {
      const ta = (a.updatedAt as { seconds?: number })?.seconds ?? 0;
      const tb = (b.updatedAt as { seconds?: number })?.seconds ?? 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createDistrictSubmission(
  input: {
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
    qrVerifyCode: string;
  },
  user: User,
  actorName: string,
  actorDesignation: string
): Promise<string> {
  const id = safeId('dsub');
  const path = `district_submissions/${id}`;
  try {
    const cleanItems = (input.payloadItems || []).slice(0, 120).map((row) => sanitizeGovernanceFields(row));
    await setDoc(doc(db, 'district_submissions', id), {
      officeId: clip(input.officeId, 64),
      officeName: clip(input.officeName, 200),
      districtId: clip(input.districtId, 64),
      parentDistrictOfficeId: clip(input.parentDistrictOfficeId, 64),
      submissionType: input.submissionType,
      referenceTitle: clip(input.referenceTitle, 200),
      reportYear: clip(input.reportYear, 16),
      periodScope: clip(input.periodScope || 'ANNUAL', 16),
      divisionName: clip(input.divisionName || 'All Divisions', 120),
      payloadSummary: clip(input.payloadSummary, 12000),
      rowCount: Math.max(0, Number(input.rowCount) || 0),
      ...(cleanItems.length > 0 ? { payloadItems: cleanItems } : {}),
      status: 'submitted_to_district',
      submittedByUid: user.uid,
      submittedByName: clip(actorName, 150),
      submittedByDesignation: clip(actorDesignation, 120),
      qrVerifyCode: clip(input.qrVerifyCode, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reviewDistrictSubmission(
  id: string,
  status: DistrictSubmissionStatus,
  reviewRemarks: string,
  qrVerifyCode: string,
  user: User,
  reviewerName: string
): Promise<void> {
  const path = `district_submissions/${id}`;
  try {
    await updateDoc(doc(db, 'district_submissions', id), {
      status,
      reviewedByUid: user.uid,
      reviewedByName: clip(reviewerName, 150),
      reviewRemarks: clip(reviewRemarks, 1000),
      qrVerifyCode: clip(qrVerifyCode, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- DS -> District Secretariat Leave Escalations ---
export async function listLeaveEscalations(
  identity: ResolvedIdentity
): Promise<LeaveEscalationRecord[]> {
  const path = 'leave_escalations';
  try {
    const q = identity.isSuperAdmin
      ? query(collection(db, path), limit(300))
      : identity.isDistrictOversight
      ? query(collection(db, path), where('districtId', '==', identity.districtId), limit(300))
      : query(collection(db, path), where('officeId', '==', identity.officeId), limit(300));
    const snap = await getDocsSmart(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as LeaveEscalationRecord));
    return items.sort((a, b) => {
      const ta = (a.updatedAt as { seconds?: number })?.seconds ?? 0;
      const tb = (b.updatedAt as { seconds?: number })?.seconds ?? 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createLeaveEscalation(
  input: Omit<
    LeaveEscalationRecord,
    'id' | 'recommendedByUid' | 'recommendedByName' | 'status' | 'createdAt' | 'updatedAt'
  >,
  user: User,
  recommenderName: string
): Promise<string> {
  const id = safeId('lesc');
  const path = `leave_escalations/${id}`;
  try {
    await setDoc(doc(db, 'leave_escalations', id), {
      officeId: clip(input.officeId, 64),
      officeName: clip(input.officeName, 200),
      districtId: clip(input.districtId, 64),
      parentDistrictOfficeId: clip(input.parentDistrictOfficeId, 64),
      ...(input.officerUid ? { officerUid: clip(input.officerUid, 128) } : {}),
      officerName: clip(input.officerName, 150),
      officerNic: clip(input.officerNic, 30),
      officerDesignation: clip(input.officerDesignation, 120),
      leaveType: clip(input.leaveType, 64),
      startDate: clip(input.startDate, 20),
      endDate: clip(input.endDate, 20),
      workingDays: Math.max(0, Number(input.workingDays) || 0),
      reason: clip(input.reason, 1000),
      dsRecommendationNote: clip(input.dsRecommendationNote, 1000),
      recommendedByUid: user.uid,
      recommendedByName: clip(recommenderName, 150),
      status: 'forwarded_to_district',
      qrVerifyCode: clip(input.qrVerifyCode, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reviewLeaveEscalation(
  id: string,
  status: LeaveEscalationStatus,
  districtRemarks: string,
  qrVerifyCode: string,
  user: User,
  reviewerName: string
): Promise<void> {
  const path = `leave_escalations/${id}`;
  try {
    await updateDoc(doc(db, 'leave_escalations', id), {
      status,
      reviewedByUid: user.uid,
      reviewedByName: clip(reviewerName, 150),
      districtRemarks: clip(districtRemarks, 1000),
      qrVerifyCode: clip(qrVerifyCode, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Inter-Office Transfers (Staff / Official Files / Leave Balances) ---
export async function listInterOfficeTransfers(
  identity: ResolvedIdentity
): Promise<InterOfficeTransferRecord[]> {
  const path = 'inter_office_transfers';
  try {
    const map = new Map<string, InterOfficeTransferRecord>();
    if (identity.isSuperAdmin) {
      const snap = await getDocsSmart(query(collection(db, path), limit(300)));
      snap.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() } as InterOfficeTransferRecord));
    } else if (identity.isDistrictOversight) {
      const snap = await getDocsSmart(
        query(collection(db, path), where('districtId', '==', identity.districtId), limit(300))
      );
      snap.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() } as InterOfficeTransferRecord));
    } else {
      const [outSnap, inSnap] = await Promise.all([
        getDocsSmart(query(collection(db, path), where('sourceOfficeId', '==', identity.officeId), limit(150))),
        getDocsSmart(query(collection(db, path), where('targetOfficeId', '==', identity.officeId), limit(150))),
      ]);
      outSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() } as InterOfficeTransferRecord));
      inSnap.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() } as InterOfficeTransferRecord));
    }
    return Array.from(map.values()).sort((a, b) => {
      const ta = (a.updatedAt as { seconds?: number })?.seconds ?? 0;
      const tb = (b.updatedAt as { seconds?: number })?.seconds ?? 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createInterOfficeTransfer(
  input: {
    transferCategory: InterOfficeTransferCategory;
    sourceOfficeId: string;
    sourceOfficeName: string;
    targetOfficeId: string;
    targetOfficeName: string;
    districtId: string;
    subjectName: string;
    referenceCode: string;
    details: string;
    qrVerifyCode: string;
  },
  user: User,
  initiatorName: string
): Promise<string> {
  const id = safeId('trf');
  const path = `inter_office_transfers/${id}`;
  try {
    await setDoc(doc(db, 'inter_office_transfers', id), {
      transferCategory: input.transferCategory,
      sourceOfficeId: clip(input.sourceOfficeId, 64),
      sourceOfficeName: clip(input.sourceOfficeName, 200),
      targetOfficeId: clip(input.targetOfficeId, 64),
      targetOfficeName: clip(input.targetOfficeName, 200),
      districtId: clip(input.districtId, 64),
      subjectName: clip(input.subjectName, 200),
      referenceCode: clip(input.referenceCode, 64),
      details: clip(input.details, 1000),
      status: 'pending_acceptance',
      initiatedByUid: user.uid,
      initiatedByName: clip(initiatorName, 150),
      qrVerifyCode: clip(input.qrVerifyCode, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function actionInterOfficeTransfer(
  id: string,
  status: InterOfficeTransferStatus,
  user: User,
  actorName: string
): Promise<void> {
  const path = `inter_office_transfers/${id}`;
  try {
    await updateDoc(doc(db, 'inter_office_transfers', id), {
      status,
      actionedByUid: user.uid,
      actionedByName: clip(actorName, 150),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Digital QR Approval Stamp Registry ---
export function generateStampVerifyCode(prefix = 'SLDS'): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'SLDS';
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `${cleanPrefix}-${ts}-${rand}`;
}

export async function issueQrVerification(
  params: {
    verifyCode?: string;
    officeId: string;
    officeName: string;
    districtId: string;
    docType: QrDocumentType;
    docRef: string;
    docTitle: string;
    subjectName: string;
    approvedByDesignation: string;
    summaryNote: string;
  },
  user: User,
  approverName: string
): Promise<QrVerificationRecord> {
  const verifyCode = clip(params.verifyCode || generateStampVerifyCode('QRV'), 64);
  const docId = verifyCode.replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `qr_verifications/${docId}`;
  const approvedAtIso = new Date().toISOString();
  try {
    const payload = {
      verifyCode,
      officeId: clip(params.officeId || DEFAULT_OFFICE_ID, 64),
      officeName: clip(params.officeName || 'Divisional Secretariat', 200),
      districtId: clip(params.districtId || DEFAULT_DISTRICT_ID, 64),
      docType: params.docType,
      docRef: clip(params.docRef, 120),
      docTitle: clip(params.docTitle, 200),
      subjectName: clip(params.subjectName, 180),
      approvedByUid: user.uid,
      approvedByName: clip(approverName || 'Authorized Officer', 150),
      approvedByDesignation: clip(params.approvedByDesignation || 'Authorized Officer', 120),
      approvedAtIso,
      summaryNote: clip(params.summaryNote, 500),
      status: 'valid' as const,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'qr_verifications', docId), payload);
    return {
      id: docId,
      ...payload,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function lookupQrVerification(
  codeOrId: string
): Promise<QrVerificationRecord | null> {
  const clean = clip(codeOrId, 64);
  if (!clean) return null;
  const docId = clean.replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `qr_verifications/${docId}`;
  try {
    const directSnap = await getDoc(doc(db, 'qr_verifications', docId));
    if (directSnap.exists()) {
      return { id: directSnap.id, ...directSnap.data() } as QrVerificationRecord;
    }
    const q = query(collection(db, 'qr_verifications'), where('verifyCode', '==', clean), limit(1));
    const qSnap = await getDocs(q);
    if (!qSnap.empty) {
      const first = qSnap.docs[0];
      return { id: first.id, ...first.data() } as QrVerificationRecord;
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listRecentQrVerifications(officeId?: string): Promise<QrVerificationRecord[]> {
  const path = 'qr_verifications';
  try {
    const q = officeId
      ? query(collection(db, path), where('officeId', '==', officeId), limit(60))
      : query(collection(db, path), limit(80));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as QrVerificationRecord));
    return items.sort((a, b) => (b.approvedAtIso || '').localeCompare(a.approvedAtIso || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// --- Real-Time Notification Bell ---
export async function createAppNotification(
  input: Omit<AppNotificationRecord, 'id' | 'isRead' | 'createdByUid' | 'createdByName' | 'createdAt'>,
  user: User,
  actorName: string
): Promise<string> {
  const id = safeId('ntf');
  const path = `app_notifications/${id}`;
  try {
    await setDoc(doc(db, 'app_notifications', id), {
      targetOfficeId: clip(input.targetOfficeId, 64),
      targetDistrictId: clip(input.targetDistrictId, 64),
      ...(input.targetRole ? { targetRole: clip(input.targetRole, 64) } : {}),
      ...(input.targetUid ? { targetUid: clip(input.targetUid, 128) } : {}),
      category: input.category,
      titleSi: clip(input.titleSi, 200),
      titleEn: clip(input.titleEn, 200),
      messageSi: clip(input.messageSi, 500),
      messageEn: clip(input.messageEn, 500),
      ...(input.linkView ? { linkView: clip(input.linkView, 64) } : {}),
      ...(input.refId ? { refId: clip(input.refId, 128) } : {}),
      isRead: false,
      readByUids: [],
      createdByUid: user.uid,
      createdByName: clip(actorName, 150),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listAppNotifications(
  identity: ResolvedIdentity
): Promise<AppNotificationRecord[]> {
  const path = 'app_notifications';
  try {
    const q = identity.isSuperAdmin
      ? query(collection(db, path), limit(80))
      : identity.isDistrictOversight
      ? query(collection(db, path), where('targetDistrictId', '==', identity.districtId), limit(80))
      : query(collection(db, path), where('targetOfficeId', '==', identity.officeId), limit(80));
    const snap = await getDocsSmart(q, `notifications_${identity.officeId}`, 90_000);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotificationRecord));
    return items.sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number })?.seconds ?? 0;
      const tb = (b.createdAt as { seconds?: number })?.seconds ?? 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markNotificationRead(id: string, uid: string): Promise<void> {
  const path = `app_notifications/${id}`;
  try {
    const snap = await getDoc(doc(db, 'app_notifications', id));
    if (!snap.exists()) return;
    const prev = (snap.data()?.readByUids as string[]) || [];
    const next = Array.from(new Set([...prev, uid])).slice(0, 100);
    await updateDoc(doc(db, 'app_notifications', id), {
      isRead: true,
      readByUids: next,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Per-Office Daily AI Rate Limiting ---
export const DEFAULT_DAILY_AI_LIMIT = 40;

export async function getAiDailyUsageQuota(officeId: string): Promise<AiUsageQuotaRecord> {
  const cleanOffice = clip(officeId || DEFAULT_OFFICE_ID, 64).replace(/[^a-zA-Z0-9_-]/g, '_');
  const dateKey = new Date().toISOString().slice(0, 10);
  const id = `quota_${cleanOffice}_${dateKey}`;
  const path = `ai_usage_quotas/${id}`;
  try {
    const snap = await getDoc(doc(db, 'ai_usage_quotas', id));
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as AiUsageQuotaRecord;
    }
    return {
      id,
      officeId: cleanOffice,
      dateKey,
      dailyCount: 0,
      dailyLimit: DEFAULT_DAILY_AI_LIMIT,
      updatedByUid: '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function incrementAiDailyUsageQuota(
  officeId: string,
  user: User,
  dailyLimit = DEFAULT_DAILY_AI_LIMIT
): Promise<AiUsageQuotaRecord> {
  const cleanOffice = clip(officeId || DEFAULT_OFFICE_ID, 64).replace(/[^a-zA-Z0-9_-]/g, '_');
  const dateKey = new Date().toISOString().slice(0, 10);
  const id = `quota_${cleanOffice}_${dateKey}`;
  const path = `ai_usage_quotas/${id}`;
  try {
    const current = await getAiDailyUsageQuota(cleanOffice);
    const nextCount = (current.dailyCount || 0) + 1;
    await setDoc(doc(db, 'ai_usage_quotas', id), {
      officeId: cleanOffice,
      dateKey,
      dailyCount: nextCount,
      dailyLimit: Math.max(1, Math.min(1000, current.dailyLimit || dailyLimit)),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      officeId: cleanOffice,
      dateKey,
      dailyCount: nextCount,
      dailyLimit: current.dailyLimit || dailyLimit,
      updatedByUid: user.uid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface DashboardLeaveAlertItem {
  id: string;
  officeId: string;
  userId: string;
  refNumber: string;
  employeeName: string;
  designation: string;
  division: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  status: string;
  coveringOfficerId?: string;
  coveringDone?: boolean;
  recommendOfficerId?: string;
  approveOfficerId?: string;
  recordKind?: 'leave' | 'field_duty';
  location?: string;
  outTime?: string;
  purpose?: string;
}

export async function listOfficeLeaveRequestsForAlerts(
  identity: ResolvedIdentity
): Promise<DashboardLeaveAlertItem[]> {
  try {
    const safeOfficeId = clip(identity.officeId || DEFAULT_OFFICE_ID, 64).replace(
      /[^a-zA-Z0-9_-]/g,
      '_'
    );
    const q = query(
      collection(db, 'leave_requests'),
      where('officeId', '==', safeOfficeId),
      limit(300)
    );
    const snap = await getDocsSmart(q, `leave_alerts_${safeOfficeId}`, 35_000);
    const items: DashboardLeaveAlertItem[] = [];
    for (const d of snap.docs) {
      const raw = d.data() as {
        officeId?: string;
        userId?: string;
        leaveType?: string;
        startDate?: string;
        endDate?: string;
        workingDays?: number;
        status?: string;
        coveringOfficerId?: string;
        recommendOfficerId?: string;
        approveOfficerId?: string;
        details?: {
          refNumber?: string;
          employeeName?: string;
          designation?: string;
          division?: string;
          coveringStatus?: string;
          coveringAcceptedAt?: string;
        };
      };
      const st = String(raw.status || '').toUpperCase();
      if (st !== 'PENDING' && st !== 'RECOMMENDED') continue;
      const startIso = String(raw.startDate || '').slice(0, 10);
      if (new Date().toISOString().slice(0, 10) >= '2027-01-01' && startIso && startIso < '2027-01-01') {
        continue;
      }
      const details = raw.details || {};
      const covId = raw.coveringOfficerId || undefined;
      const coveringDone =
        !covId ||
        details.coveringStatus === 'ACCEPTED' ||
        Boolean(details.coveringAcceptedAt);
      items.push({
        id: d.id,
        officeId: String(raw.officeId || safeOfficeId),
        userId: String(raw.userId || ''),
        refNumber: String(details.refNumber || d.id.slice(0, 10)),
        employeeName: String(details.employeeName || 'Officer'),
        designation: String(details.designation || 'Officer'),
        division: String(details.division || 'General'),
        leaveType: String(raw.leaveType || 'CASUAL'),
        startDate: String(raw.startDate || ''),
        endDate: String(raw.endDate || ''),
        workingDays: Number(raw.workingDays || 0),
        status: st,
        coveringOfficerId: covId,
        coveringDone,
        recommendOfficerId: raw.recommendOfficerId || undefined,
        approveOfficerId: raw.approveOfficerId || undefined,
        recordKind: 'leave',
      });
    }
    return items.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  } catch {
    return [];
  }
}

export async function listOfficeFieldDutiesForAlerts(
  identity: ResolvedIdentity
): Promise<DashboardLeaveAlertItem[]> {
  try {
    const safeOfficeId = clip(identity.officeId || DEFAULT_OFFICE_ID, 64).replace(
      /[^a-zA-Z0-9_-]/g,
      '_'
    );
    const q = query(
      collection(db, 'leave_field_duties'),
      where('officeId', '==', safeOfficeId),
      limit(300)
    );
    const snap = await getDocsSmart(q, `fd_alerts_${safeOfficeId}`, 35_000);
    const items: DashboardLeaveAlertItem[] = [];
    for (const d of snap.docs) {
      const raw = d.data() as {
        officeId?: string;
        userId?: string;
        refNumber?: string;
        dutyDate?: string;
        status?: string;
        approveOfficerId?: string;
        details?: {
          refNumber?: string;
          employeeName?: string;
          designation?: string;
          division?: string;
          outTime?: string;
          purpose?: string;
          location?: string;
          fieldHours?: number;
          approveOfficerId?: string;
        };
      };
      const st = String(raw.status || '').toUpperCase();
      if (st !== 'PENDING') continue;
      const dutyIso = String(raw.dutyDate || '').slice(0, 10);
      if (new Date().toISOString().slice(0, 10) >= '2027-01-01' && dutyIso && dutyIso < '2027-01-01') {
        continue;
      }
      const details = raw.details || {};
      items.push({
        id: d.id,
        officeId: String(raw.officeId || safeOfficeId),
        userId: String(raw.userId || ''),
        refNumber: String(details.refNumber || raw.refNumber || d.id.slice(0, 10)),
        employeeName: String(details.employeeName || 'Officer'),
        designation: String(details.designation || 'Officer'),
        division: String(details.division || 'General'),
        leaveType: 'FIELD_DUTY',
        startDate: dutyIso,
        endDate: dutyIso,
        workingDays: Number(details.fieldHours || 0),
        status: st,
        approveOfficerId: raw.approveOfficerId || details.approveOfficerId || undefined,
        recordKind: 'field_duty',
        location: details.location || undefined,
        outTime: details.outTime || undefined,
        purpose: details.purpose || undefined,
      });
    }
    return items.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  } catch {
    return [];
  }
}

