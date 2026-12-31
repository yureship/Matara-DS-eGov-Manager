import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../../../services/firebase';
import {
  AuditLogEntry,
  AuthSession,
  RoleType,
  StaffDocumentLink,
  StaffRecord,
  SubjectOfficerContact,
  UserAccount,
} from '../types/staff';
import { createEmptyStaffRecord, normalizeNic } from '../utils/staffHelpers';
import {
  matchesAssignedScopeLabel,
  matchesBranchScope,
  resolveBranchScope,
} from '../utils/branchScope';
import {
  UNASSIGNED_CANONICAL_BRANCH_LABEL,
  resolveCanonicalBranch,
} from '../../../utils/canonicalBranches';
import type { PortalStaffSyncInput } from './sandboxEngine';

export interface PfmsPortalUserInput {
  uid: string;
  email?: string;
  nic?: string;
  displayName: string;
  designation?: string;
  division?: string;
  role: string;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  isExecutiveOversight?: boolean;
  assignedBranches?: string[];
  assignedSections?: string[];
}

export interface PfmsFirestoreContext {
  officeId: string;
  districtId: string;
  officeName?: string;
  portalUser?: PfmsPortalUserInput;
  portalStaffMembers: PortalStaffSyncInput[];
}

function cleanIdPart(raw: string, fallback = 'UNKNOWN'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || fallback).slice(0, 64);
}

function buildRecordDocId(officeId: string, nicOrId: string): string {
  return `${cleanIdPart(officeId, 'OFFICE')}_${cleanIdPart(normalizeNic(nicOrId) || nicOrId, 'STAFF')}`.slice(
    0,
    120
  );
}

function sanitizeRecordMap(record: StaffRecord): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(record)) {
    if (!k || k.length > 80) continue;
    clean[k] = typeof v === 'string' ? v.slice(0, 15000) : String(v ?? '').slice(0, 15000);
  }
  return clean;
}

export function isExecutiveDsAdsAo(input: {
  role?: string;
  designation?: string;
  isExecutiveOversight?: boolean;
}): boolean {
  const role = String(input.role || '').trim().toLowerCase();
  if (
    input.isExecutiveOversight ||
    role === 'divisional_secretary' ||
    role === 'assistant_ds' ||
    role === 'district_secretary' ||
    role === 'administrative_officer'
  ) {
    return true;
  }
  const d = String(input.designation || '').trim().toLowerCase();
  if (!d) return false;
  return (
    d.includes('divisional secretary') ||
    d.includes('assistant divisional secretary') ||
    d.includes('administrative officer') ||
    d.includes('ප්‍රාදේශීය ලේකම්') ||
    d.includes('සහකාර ප්‍රාදේශීය ලේකම්') ||
    d.includes('පරිපාලන නිලධාර') ||
    d.includes('பிரதேச செயலாளர்') ||
    d.includes('உதவி பிரதேச செயலாளர்') ||
    d.includes('நிர்வாக அதிகாரி')
  );
}

function mapPortalRoleToPfmsRoles(p: {
  role?: string;
  designation?: string;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  isExecutiveOversight?: boolean;
}): RoleType[] {
  if (p.isSuperAdmin || p.role === 'super_admin') {
    return ['SUPER_ADMIN', 'SYSTEM_ADMIN', 'ADMIN_VIEWER', 'OFFICER'];
  }
  if (p.isSystemAdmin || p.role === 'system_admin' || p.role === 'district_admin') {
    return ['SYSTEM_ADMIN', 'ADMIN_VIEWER', 'OFFICER'];
  }
  if (isExecutiveDsAdsAo(p)) {
    return ['ADMIN_VIEWER', 'OFFICER'];
  }
  if (p.role === 'section_head' || p.role === 'branch_staff_officer') {
    return ['SECTION_HEAD', 'OFFICER'];
  }
  if (p.role === 'subject_officer') {
    return ['SUBJECT_OFFICER', 'OFFICER'];
  }
  return ['OFFICER'];
}

function staffMemberToFallbackRecord(m: PortalStaffSyncInput, _officeName?: string): StaffRecord {
  const rec = createEmptyStaffRecord();
  const nicRaw = String(m.nic || '').trim();
  const fallbackNic = nicRaw || `PORTAL-${m.uid.slice(0, 10)}`;
  const fallbackStaffId = nicRaw || m.uid.slice(0, 8).toUpperCase();
  const isExec = isExecutiveDsAdsAo({ role: m.role, designation: m.designation });
  const resolved = resolveCanonicalBranch({
    division: m.staffDivision || m.division,
    designation: m.designation,
    assignedBranches: m.assignedBranches,
    assignedSections: m.assignedSections,
  });
  rec.STAFF_ID = fallbackStaffId;
  rec.NIC_NO = fallbackNic;
  rec.FULL_NAME = m.displayName || m.email || 'Officer';
  rec.FULL_NAME_ENGLISH = m.displayName || m.email || 'Officer';
  rec.DESIGNATION = m.designation || (isExec ? 'Executive Officer' : 'Officer');
  rec.DIVISION = resolved ? resolved.shortSi : isExec ? 'ප්‍රාදේශීය ලේකම් / විධායක අංශය' : '';
  rec.DIVISION_ENGLISH = resolved ? resolved.shortEn : isExec ? 'Executive Management' : '';
  rec.EMAIL = m.email || '';
  rec.STATUS = m.status === 'suspended' ? 'Inactive' : 'Active';
  return rec;
}

async function appendPfmsAudit(
  ctx: PfmsFirestoreContext,
  actor: UserAccount,
  action: string,
  targetNic: string,
  details: string
): Promise<void> {
  const uid = auth.currentUser?.uid || ctx.portalUser?.uid || 'system';
  const id = `pflog_${cleanIdPart(ctx.officeId)}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'pfms_audit_logs', id), {
      officeId: cleanIdPart(ctx.officeId),
      districtId: cleanIdPart(ctx.districtId, 'MATARA'),
      actorUid: cleanIdPart(uid, 'system'),
      actorNic: String(actor.nicNo || '').slice(0, 32),
      actorName: String(actor.fullName || 'Officer').slice(0, 150) || 'Officer',
      action: String(action || 'UPDATE').slice(0, 100),
      ...(targetNic ? { targetNic: String(targetNic).slice(0, 32) } : {}),
      details: String(details || '').slice(0, 500),
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not block primary PFMS action if audit log permission is restricted for non-executives
  }
}

export const firestorePfmsAdapter = {
  async getStatus(ctx: PfmsFirestoreContext) {
    try {
      const q = query(
        collection(db, 'pfms_records'),
        where('officeId', '==', ctx.officeId),
        limit(400)
      );
      const snap = await getDocs(q);
      const portalCount = (ctx.portalStaffMembers || []).filter((m) => m.status !== 'suspended').length;
      return {
        initialized: true,
        mode: 'firestore' as const,
        gasUrl: '',
        totalStaffCount: Math.max(snap.size, portalCount),
      };
    } catch {
      return {
        initialized: true,
        mode: 'firestore' as const,
        gasUrl: '',
        totalStaffCount: (ctx.portalStaffMembers || []).filter((m) => m.status !== 'suspended').length,
      };
    }
  },

  async buildSession(ctx: PfmsFirestoreContext): Promise<{ ok: boolean; session?: AuthSession; message?: string }> {
    if (!ctx.portalUser) {
      return { ok: false, message: 'Portal user context is required.' };
    }
    const p = ctx.portalUser;
    const fallbackNic = normalizeNic(`PORTAL-${p.uid.slice(0, 10)}`);
    const nicNo = normalizeNic(p.nic || '') || fallbackNic;
    let roles = mapPortalRoleToPfmsRoles(p);
    let overrideDesigs: string[] | null = null;

    // Load persisted PFMS role override from pfms_role_assignments
    const candidateDocIds = Array.from(
      new Set([
        buildRecordDocId(ctx.officeId, nicNo),
        ...(p.nic ? [buildRecordDocId(ctx.officeId, fallbackNic)] : []),
      ])
    );
    for (const assignDocId of candidateDocIds) {
      try {
        const snap = await getDoc(doc(db, 'pfms_role_assignments', assignDocId));
        if (snap.exists()) {
          const data = snap.data() as { roles?: RoleType[]; assignedDesignations?: string[] };
          if (Array.isArray(data.roles) && data.roles.length > 0) {
            const mergedRoles = new Set<RoleType>(['OFFICER', ...data.roles]);
            // Preserve top-level portal admin authority so admins cannot lock themselves out
            if (p.isSuperAdmin || p.role === 'super_admin') mergedRoles.add('SUPER_ADMIN');
            if (p.isSystemAdmin || p.role === 'system_admin' || p.role === 'district_admin') {
              mergedRoles.add('SYSTEM_ADMIN');
            }
            roles = Array.from(mergedRoles);
            overrideDesigs = Array.isArray(data.assignedDesignations)
              ? data.assignedDesignations
              : [];
            break;
          }
        }
      } catch {
        // Non-blocking fallback to portal defaults if rules/offline fail
      }
    }

    const hasFullOfficeRole =
      roles.includes('SUPER_ADMIN') ||
      roles.includes('SYSTEM_ADMIN') ||
      roles.includes('ADMIN_VIEWER');
    const isSubjectOfficer =
      !hasFullOfficeRole &&
      (roles.includes('SUBJECT_OFFICER') || roles.includes('SECTION_HEAD'));
    const branchScope = isSubjectOfficer
      ? resolveBranchScope({
          division: p.division,
          designation: p.designation,
          assignedBranches: p.assignedBranches,
          assignedSections: p.assignedSections,
        })
      : null;
    const assignedDesignations = hasFullOfficeRole
      ? ['*']
      : isSubjectOfficer
        ? overrideDesigs !== null
          ? overrideDesigs.length > 0
            ? overrideDesigs
            : branchScope?.scopeLabels && branchScope.scopeLabels.length > 0
              ? branchScope.scopeLabels
              : ['*']
          : branchScope?.scopeLabels || []
        : [];
    const displayDivision =
      p.division ||
      (branchScope && branchScope.scopeLabels.length > 0 ? branchScope.scopeLabels[0] : '') ||
      ctx.officeName ||
      'Divisional Secretariat';
    const user: UserAccount = {
      nicNo,
      staffId: p.nic || p.uid.slice(0, 8).toUpperCase(),
      fullName: p.displayName || p.email || 'Officer',
      fullNameEnglish: p.displayName || '',
      designation: p.designation || 'Officer',
      division: displayDivision,
      roles,
      assignedDesignations,
      mustChangePassword: false,
      isActive: true,
      lastLoginAt: new Date().toISOString(),
    };
    return {
      ok: true,
      session: {
        token: `firestore-pfms-${cleanIdPart(ctx.officeId)}-${p.uid}`,
        user,
        mode: 'firestore',
      },
    };
  },

  async getStaff(
    ctx: PfmsFirestoreContext,
    session: AuthSession
  ): Promise<{ ok: boolean; records?: StaffRecord[]; message?: string }> {
    const q = query(collection(db, 'pfms_records'), where('officeId', '==', ctx.officeId), limit(600));
    const snap = await getDocs(q);
    const savedRecords: StaffRecord[] = snap.docs
      .map((d) => {
        const data = d.data() as { record?: Record<string, string> };
        if (!data.record) return null;
        const base = { ...createEmptyStaffRecord(), ...data.record } as StaffRecord;
        const resolved = resolveCanonicalBranch({
          division: base.DIVISION || base.DIVISION_ENGLISH,
          designation: base.DESIGNATION,
        });
        if (resolved) {
          base.DIVISION = resolved.shortSi;
          base.DIVISION_ENGLISH = resolved.shortEn;
        }
        return base;
      })
      .filter((r): r is StaffRecord => Boolean(r));

    const portalByNic = new Map<string, PortalStaffSyncInput>();
    const portalByEmail = new Map<string, PortalStaffSyncInput>();
    for (const m of ctx.portalStaffMembers || []) {
      const mNic = normalizeNic(m.nic || '');
      const mEmail = String(m.email || '').trim().toLowerCase();
      if (mNic) portalByNic.set(mNic, m);
      if (mEmail) portalByEmail.set(mEmail, m);
    }

    const normalizedSaved = savedRecords.map((r) => {
      const pm = portalByNic.get(normalizeNic(r.NIC_NO)) || portalByEmail.get(String(r.EMAIL || '').trim().toLowerCase());
      if (pm) {
        const portalBranch = resolveCanonicalBranch({
          division: pm.staffDivision || pm.division,
          designation: pm.designation,
          assignedBranches: pm.assignedBranches,
          assignedSections: pm.assignedSections,
        });
        if (portalBranch) {
          return {
            ...r,
            DIVISION: portalBranch.shortSi,
            DIVISION_ENGLISH: portalBranch.shortEn,
          };
        }
      }
      const fallbackBranch = resolveCanonicalBranch({
        division: r.DIVISION || r.DIVISION_ENGLISH,
        designation: r.DESIGNATION,
      });
      if (fallbackBranch) {
        return {
          ...r,
          DIVISION: fallbackBranch.shortSi,
          DIVISION_ENGLISH: fallbackBranch.shortEn,
        };
      }
      return {
        ...r,
        DIVISION: r.DIVISION || UNASSIGNED_CANONICAL_BRANCH_LABEL,
        DIVISION_ENGLISH: r.DIVISION_ENGLISH || UNASSIGNED_CANONICAL_BRANCH_LABEL,
      };
    });

    const existingNics = new Set(normalizedSaved.map((r) => normalizeNic(r.NIC_NO)).filter(Boolean));
    const existingEmails = new Set(
      normalizedSaved
        .map((r) => String((r as unknown as Record<string, unknown>).EMAIL || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const merged = [...normalizedSaved];
    for (const m of ctx.portalStaffMembers || []) {
      if (!m || !m.uid || m.status === 'suspended') continue;
      const mNic = normalizeNic(m.nic || '');
      const mEmail = String(m.email || '').trim().toLowerCase();
      const fallbackNic = normalizeNic(`PORTAL-${m.uid.slice(0, 10)}`);
      if (
        (mNic && existingNics.has(mNic)) ||
        (mEmail && existingEmails.has(mEmail)) ||
        existingNics.has(fallbackNic)
      ) {
        continue;
      }
      merged.push(staffMemberToFallbackRecord(m, ctx.officeName));
    }

    const hasFullOfficeAccess =
      session.user.roles.includes('SUPER_ADMIN') ||
      session.user.roles.includes('SYSTEM_ADMIN') ||
      session.user.roles.includes('ADMIN_VIEWER') ||
      isExecutiveDsAdsAo({
        role: ctx.portalUser?.role,
        designation: ctx.portalUser?.designation || session.user.designation,
        isExecutiveOversight: ctx.portalUser?.isExecutiveOversight,
      });

    if (hasFullOfficeAccess) {
      return { ok: true, records: merged };
    }

    const myNic = normalizeNic(session.user.nicNo);
    const myEmail = String(ctx.portalUser?.email || '').trim().toLowerCase();
    const isMyRecord = (r: StaffRecord) => {
      const rNic = normalizeNic(r.NIC_NO);
      if (myNic && rNic && rNic === myNic) return true;
      const rEmail = String(r.EMAIL || '').trim().toLowerCase();
      return Boolean(myEmail && rEmail && rEmail === myEmail);
    };

    if (session.user.roles.includes('SUBJECT_OFFICER') || session.user.roles.includes('SECTION_HEAD')) {
      const scope = resolveBranchScope({
        division: ctx.portalUser?.division || session.user.division,
        designation: ctx.portalUser?.designation || session.user.designation,
        assignedBranches: ctx.portalUser?.assignedBranches,
        assignedSections: ctx.portalUser?.assignedSections,
      });
      const assignedLabels = session.user.assignedDesignations || [];
      const hasWildcard = assignedLabels.includes('*');
      const scopedRecords = merged.filter((r) => {
        if (isMyRecord(r)) return true;
        if (hasWildcard) return true;
        if (assignedLabels.length > 0 && matchesAssignedScopeLabel(assignedLabels, r)) {
          return true;
        }
        if (scope.hasScope) return matchesBranchScope(r, scope);
        return false;
      });
      return { ok: true, records: scopedRecords };
    }

    return { ok: true, records: merged.filter(isMyRecord) };
  },

  async upsertStaff(
    ctx: PfmsFirestoreContext,
    session: AuthSession,
    record: StaffRecord
  ): Promise<{ ok: boolean; record?: StaffRecord; message?: string }> {
    const uid = auth.currentUser?.uid || ctx.portalUser?.uid || '';
    if (!uid) return { ok: false, message: 'Authentication required.' };
    const nicNorm = normalizeNic(record.NIC_NO) || normalizeNic(record.STAFF_ID) || `STAFF-${Date.now()}`;
    const myNic = normalizeNic(session.user.nicNo);
    const isAdmin =
      session.user.roles.includes('SUPER_ADMIN') ||
      session.user.roles.includes('SYSTEM_ADMIN');
    if (!isAdmin && nicNorm !== myNic) {
      if (!session.user.roles.includes('SUBJECT_OFFICER') && !session.user.roles.includes('SECTION_HEAD')) {
        return { ok: false, message: 'Permission denied: you can only edit your own record.' };
      }
      const scope = resolveBranchScope({
        division: ctx.portalUser?.division || session.user.division,
        designation: ctx.portalUser?.designation || session.user.designation,
        assignedBranches: ctx.portalUser?.assignedBranches,
        assignedSections: ctx.portalUser?.assignedSections,
      });
      const assignedLabels = session.user.assignedDesignations || [];
      const hasWildcard = assignedLabels.includes('*');
      const allowedByScope =
        hasWildcard ||
        (assignedLabels.length > 0 && matchesAssignedScopeLabel(assignedLabels, record)) ||
        (scope.hasScope && matchesBranchScope(record, scope));
      if (!allowedByScope) {
        return { ok: false, message: 'Permission denied: record is outside your assigned designation/branch scope.' };
      }
    }
    const docId = buildRecordDocId(ctx.officeId, nicNorm);
    const ref = doc(db, 'pfms_records', docId);
    const existingSnap = await getDoc(ref);
    const normalizedRecord: StaffRecord = {
      ...createEmptyStaffRecord(),
      ...record,
      NIC_NO: record.NIC_NO?.trim() || nicNorm,
    };

    const payload = {
      officeId: cleanIdPart(ctx.officeId),
      districtId: cleanIdPart(ctx.districtId, 'MATARA'),
      nicNo: nicNorm.slice(0, 32),
      record: sanitizeRecordMap(normalizedRecord),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
      ...(existingSnap.exists() ? { createdAt: existingSnap.data().createdAt || serverTimestamp() } : { createdAt: serverTimestamp() }),
    };

    await setDoc(ref, payload);
    await appendPfmsAudit(
      ctx,
      session.user,
      existingSnap.exists() ? 'UPDATE_PERSONAL_FILE' : 'CREATE_PERSONAL_FILE',
      nicNorm,
      `Saved Personal File for ${normalizedRecord.FULL_NAME || nicNorm}`
    );
    return { ok: true, record: normalizedRecord };
  },

  async bulkImportStaff(
    ctx: PfmsFirestoreContext,
    session: AuthSession,
    records: StaffRecord[]
  ): Promise<{ ok: boolean; imported?: number; skipped?: number; errors?: string[]; message?: string }> {
    const uid = auth.currentUser?.uid || ctx.portalUser?.uid || '';
    if (!uid) return { ok: false, message: 'Authentication required.' };

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (let i = 0; i < records.length; i += 400) {
      const slice = records.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const rec of slice) {
        const nicNorm = normalizeNic(rec.NIC_NO || rec.STAFF_ID || '');
        if (!nicNorm) {
          skipped += 1;
          errors.push(`Skipped row missing NIC/Staff ID (${rec.FULL_NAME || 'Unknown'})`);
          continue;
        }
        const docId = buildRecordDocId(ctx.officeId, nicNorm);
        const ref = doc(db, 'pfms_records', docId);
        const normalizedRecord: StaffRecord = {
          ...createEmptyStaffRecord(),
          ...rec,
          NIC_NO: rec.NIC_NO?.trim() || nicNorm,
        };
        batch.set(
          ref,
          {
            officeId: cleanIdPart(ctx.officeId),
            districtId: cleanIdPart(ctx.districtId, 'MATARA'),
            nicNo: nicNorm.slice(0, 32),
            record: sanitizeRecordMap(normalizedRecord),
            updatedByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: false }
        );
        imported += 1;
      }
      await batch.commit();
    }

    await appendPfmsAudit(
      ctx,
      session.user,
      'BULK_IMPORT_PFMS',
      '',
      `Imported ${imported} personal file records (${skipped} skipped)`
    );
    return { ok: true, imported, skipped, errors };
  },

  async listUsers(ctx: PfmsFirestoreContext): Promise<{ ok: boolean; users?: UserAccount[] }> {
    const overrideMap = new Map<string, { roles: RoleType[]; assignedDesignations: string[] }>();
    try {
      const q = query(
        collection(db, 'pfms_role_assignments'),
        where('officeId', '==', cleanIdPart(ctx.officeId)),
        limit(500)
      );
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const data = d.data() as { nicNo?: string; roles?: RoleType[]; assignedDesignations?: string[] };
        const norm = normalizeNic(data.nicNo || '');
        if (norm && Array.isArray(data.roles) && data.roles.length > 0) {
          overrideMap.set(norm, {
            roles: data.roles,
            assignedDesignations: Array.isArray(data.assignedDesignations) ? data.assignedDesignations : [],
          });
        }
      });
    } catch {
      // Ignore if rules/offline unavailable
    }

    const usersByNic = new Map<string, UserAccount>();
    for (const m of ctx.portalStaffMembers || []) {
      if (!m || !m.uid || m.status === 'suspended') continue;
      const nicNo = normalizeNic(m.nic || '') || normalizeNic(`PORTAL-${m.uid.slice(0, 10)}`);
      const override = overrideMap.get(nicNo);
      const baseRoles = mapPortalRoleToPfmsRoles({ role: m.role });
      const roles = override ? Array.from(new Set<RoleType>(['OFFICER', ...override.roles])) : baseRoles;
      const hasFullOfficeRole =
        roles.includes('SUPER_ADMIN') ||
        roles.includes('SYSTEM_ADMIN') ||
        roles.includes('ADMIN_VIEWER');
      const userDivision = m.staffDivision || m.division || ctx.officeName || 'Divisional Secretariat';
      const hasScopedRole = roles.includes('SUBJECT_OFFICER') || roles.includes('SECTION_HEAD');
      const branchScope =
        !hasFullOfficeRole && hasScopedRole
          ? resolveBranchScope({
              division: m.staffDivision || m.division,
              designation: m.designation,
            })
          : null;
      const assignedDesignations = hasFullOfficeRole
        ? ['*']
        : hasScopedRole
          ? override
            ? override.assignedDesignations
            : branchScope?.scopeLabels || []
          : [];
      usersByNic.set(nicNo, {
        nicNo,
        staffId: m.nic || m.uid.slice(0, 8).toUpperCase(),
        fullName: m.displayName || m.email || 'Officer',
        fullNameEnglish: m.displayName || '',
        designation: m.designation || 'Officer',
        division: userDivision,
        roles,
        assignedDesignations,
        mustChangePassword: false,
        isActive: true,
      });
    }

    // Also include PFMS records not yet in portalStaffMembers so admins can manage roles for all officers
    try {
      const recSnap = await getDocs(
        query(collection(db, 'pfms_records'), where('officeId', '==', cleanIdPart(ctx.officeId)), limit(500))
      );
      recSnap.forEach((d) => {
        const data = d.data() as { record?: Record<string, string> };
        const rec = data.record;
        if (!rec) return;
        const nicNo = normalizeNic(rec.NIC_NO || rec.STAFF_ID || '');
        if (!nicNo || usersByNic.has(nicNo)) return;
        const override = overrideMap.get(nicNo);
        const roles: RoleType[] = override
          ? Array.from(new Set<RoleType>(['OFFICER', ...override.roles]))
          : ['OFFICER'];
        usersByNic.set(nicNo, {
          nicNo,
          staffId: rec.STAFF_ID || nicNo,
          fullName: rec.FULL_NAME || rec.FULL_NAME_ENGLISH || nicNo,
          fullNameEnglish: rec.FULL_NAME_ENGLISH || rec.FULL_NAME || '',
          designation: rec.DESIGNATION || 'Officer',
          division: rec.DIVISION || rec.DIVISION_ENGLISH || ctx.officeName || '',
          roles,
          assignedDesignations: override?.assignedDesignations || [],
          mustChangePassword: false,
          isActive: true,
        });
      });
    } catch {
      // Ignore
    }

    return { ok: true, users: Array.from(usersByNic.values()) };
  },

  async assignRoles(
    ctx: PfmsFirestoreContext,
    session: AuthSession,
    targetNic: string,
    roles: RoleType[],
    assignedDesignations: string[]
  ): Promise<{ ok: boolean; message?: string }> {
    const uid = auth.currentUser?.uid || ctx.portalUser?.uid || '';
    if (!uid) return { ok: false, message: 'Authentication required.' };
    const nicNorm = normalizeNic(targetNic) || String(targetNic || '').trim();
    if (!nicNorm) return { ok: false, message: 'Target NIC is required.' };
    const cleanRoles = Array.from(new Set<RoleType>(['OFFICER', ...roles])).slice(0, 6);
    const cleanDesigs =
      cleanRoles.includes('SUBJECT_OFFICER') || cleanRoles.includes('SECTION_HEAD')
        ? Array.from(new Set(assignedDesignations.map((d) => String(d).trim()).filter(Boolean))).slice(0, 100)
        : [];
    const docId = buildRecordDocId(ctx.officeId, nicNorm);
    await setDoc(doc(db, 'pfms_role_assignments', docId), {
      officeId: cleanIdPart(ctx.officeId),
      districtId: cleanIdPart(ctx.districtId, 'MATARA'),
      nicNo: nicNorm.slice(0, 32),
      roles: cleanRoles,
      assignedDesignations: cleanDesigs,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    await appendPfmsAudit(
      ctx,
      session.user,
      'ASSIGN_PFMS_ROLES',
      nicNorm,
      `Assigned roles [${cleanRoles.join(', ')}] scopes [${cleanDesigs.join(', ') || 'None'}]`
    );
    return { ok: true, message: 'Roles saved to Firestore.' };
  },

  async getStaffDocs(
    ctx: PfmsFirestoreContext,
    nicNo: string
  ): Promise<{ ok: boolean; docs?: StaffDocumentLink[] }> {
    const norm = normalizeNic(nicNo);
    const q = query(
      collection(db, 'pfms_staff_docs'),
      where('officeId', '==', ctx.officeId),
      where('nicNo', '==', norm),
      limit(100)
    );
    const snap = await getDocs(q);
    const docsList: StaffDocumentLink[] = snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          nicNo: String(data.nicNo || norm),
          title: String(data.title || ''),
          category: (data.category as StaffDocumentLink['category']) || 'Other',
          driveUrl: String(data.driveUrl || ''),
          addedBy: String(data.addedBy || ''),
          addedAt: String(data.addedAt || ''),
        };
      })
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    return { ok: true, docs: docsList };
  },

  async addStaffDoc(
    ctx: PfmsFirestoreContext,
    session: AuthSession,
    nicNo: string,
    title: string,
    category: StaffDocumentLink['category'],
    driveUrl: string
  ): Promise<{ ok: boolean; doc?: StaffDocumentLink; message?: string }> {
    const uid = auth.currentUser?.uid || ctx.portalUser?.uid || '';
    if (!uid) return { ok: false, message: 'Authentication required.' };
    const norm = normalizeNic(nicNo);
    const id = `pfdoc_${cleanIdPart(ctx.officeId)}_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const addedAt = new Date().toISOString();
    await setDoc(doc(db, 'pfms_staff_docs', id), {
      officeId: cleanIdPart(ctx.officeId),
      districtId: cleanIdPart(ctx.districtId, 'MATARA'),
      nicNo: norm.slice(0, 32),
      title: String(title || 'Document').trim().slice(0, 200),
      category,
      driveUrl: String(driveUrl || '').trim().slice(0, 1000),
      addedBy: String(session.user.fullName || 'Officer').slice(0, 150),
      addedByUid: uid,
      addedAt,
      createdAt: serverTimestamp(),
    });
    return {
      ok: true,
      doc: {
        id,
        nicNo: norm,
        title: title.trim(),
        category,
        driveUrl: driveUrl.trim(),
        addedBy: session.user.fullName,
        addedAt,
      },
    };
  },

  async deleteStaffDoc(docId: string): Promise<{ ok: boolean }> {
    await deleteDoc(doc(db, 'pfms_staff_docs', docId));
    return { ok: true };
  },

  async getAuditLogs(ctx: PfmsFirestoreContext): Promise<{ ok: boolean; logs?: AuditLogEntry[] }> {
    const q = query(collection(db, 'pfms_audit_logs'), where('officeId', '==', ctx.officeId), limit(150));
    const snap = await getDocs(q);
    const logs: AuditLogEntry[] = snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          timestamp: String(data.timestamp || ''),
          actorNic: String(data.actorNic || ''),
          actorName: String(data.actorName || ''),
          action: String(data.action || ''),
          targetNic: data.targetNic ? String(data.targetNic) : undefined,
          details: String(data.details || ''),
        };
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return { ok: true, logs };
  },

  async getSubjectOfficers(
    ctx: PfmsFirestoreContext,
    requestedDesignation?: string,
    requestedDivision?: string
  ): Promise<{ ok: boolean; subjectOfficers?: SubjectOfficerContact[] }> {
    const myUid = ctx.portalUser?.uid || '';
    const myNic = normalizeNic(ctx.portalUser?.nic || '');
    const targetScope = resolveBranchScope({
      division: requestedDivision || ctx.portalUser?.division,
      designation: requestedDesignation,
      assignedBranches: requestedDivision ? undefined : ctx.portalUser?.assignedBranches,
      assignedSections: requestedDivision ? undefined : ctx.portalUser?.assignedSections,
    });

    const isSelf = (m: PortalStaffSyncInput) => {
      if (myUid && m.uid === myUid) return true;
      const mNic = normalizeNic(m.nic || '');
      return Boolean(myNic && mNic && mNic === myNic);
    };

    const branchHeads = (ctx.portalStaffMembers || []).filter((m) => {
      if (!m || m.status === 'suspended' || isSelf(m)) return false;
      if (m.role !== 'section_head' && m.role !== 'branch_staff_officer') return false;
      if (!targetScope.hasScope) return false;
      const candScope = resolveBranchScope({
        division: m.staffDivision || m.division,
        designation: m.designation,
        assignedBranches: m.assignedBranches,
        assignedSections: m.assignedSections,
      });
      if (!candScope.hasScope) return false;
      const keyHit = targetScope.scopeKeys.some((k) => candScope.scopeKeys.includes(k));
      const customHit = targetScope.customKeywords.some((kw) =>
        candScope.customKeywords.some((ck) => ck.includes(kw) || kw.includes(ck))
      );
      return keyHit || customHit;
    });

    const selected =
      branchHeads.length > 0
        ? branchHeads
        : (ctx.portalStaffMembers || []).filter(
            (m) => m && m.status !== 'suspended' && !isSelf(m) && m.role === 'administrative_officer'
          );

    const officers: SubjectOfficerContact[] = selected.map((m) => ({
      nicNo: normalizeNic(m.nic || '') || m.uid.slice(0, 10),
      staffId: m.nic || m.uid.slice(0, 8).toUpperCase(),
      fullName: m.displayName || 'Branch Head',
      designation: m.designation || 'Branch Head',
      division: m.staffDivision || m.division || ctx.officeName || '',
      phoneNo: '',
      whatsappNo: '',
    }));
    return { ok: true, subjectOfficers: officers };
  },
};
