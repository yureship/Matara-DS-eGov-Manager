import { INITIAL_SAMPLE_ROLES, INITIAL_SAMPLE_STAFF } from '../data/mockStaffData';
import {
  AuditLogEntry,
  RoleType,
  StaffDocumentLink,
  StaffRecord,
  SubjectOfficerContact,
  UserAccount,
} from '../types/staff';
import { createEmptyStaffRecord, normalizeNic } from '../utils/staffHelpers';
import { matchesAssignedScopeLabel, resolveBranchScope } from '../utils/branchScope';

const STORAGE_STAFF_KEY = 'matara_pfms_sandbox_staff_v1';
const STORAGE_AUTH_KEY = 'matara_pfms_sandbox_auth_v1';
const STORAGE_CONFIG_KEY = 'matara_pfms_sandbox_config_v1';
const STORAGE_AUDIT_KEY = 'matara_pfms_sandbox_audit_v1';
const STORAGE_DOCS_KEY = 'matara_pfms_sandbox_docs_v1';

export interface PortalStaffSyncInput {
  uid: string;
  email?: string;
  nic?: string;
  displayName: string;
  designation?: string;
  staffDivision?: string;
  division?: string;
  role?: string;
  status?: string;
  assignedBranches?: string[];
  assignedSections?: string[];
}

const SAMPLE_NICS = new Set(INITIAL_SAMPLE_STAFF.map((s) => normalizeNic(s.NIC_NO)));

interface SandboxAuthRecord {
  nicNo: string;
  passwordHash: string;
  salt: string;
  roles: RoleType[];
  assignedDesignations: string[];
  mustChangePassword: boolean;
  isActive: boolean;
  lastLoginAt: string;
}

interface SandboxConfig {
  initialized: boolean;
  commonPassHash: string;
  commonPassSalt: string;
}

const memorySessions = new Map<string, { nicNo: string; expiresAt: number }>();

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomToken(): string {
  const arr = new Uint8Array(24);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function readStaffStore(): StaffRecord[] {
  const raw = localStorage.getItem(STORAGE_STAFF_KEY);
  if (!raw) {
    localStorage.setItem(STORAGE_STAFF_KEY, JSON.stringify(INITIAL_SAMPLE_STAFF));
    return INITIAL_SAMPLE_STAFF.map((r) => ({ ...r }));
  }
  try {
    return JSON.parse(raw) as StaffRecord[];
  } catch {
    return INITIAL_SAMPLE_STAFF.map((r) => ({ ...r }));
  }
}

function writeStaffStore(records: StaffRecord[]): void {
  localStorage.setItem(STORAGE_STAFF_KEY, JSON.stringify(records));
}

function readAuthStore(): Record<string, SandboxAuthRecord> {
  const raw = localStorage.getItem(STORAGE_AUTH_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, SandboxAuthRecord>;
  } catch {
    return {};
  }
}

function writeAuthStore(authMap: Record<string, SandboxAuthRecord>): void {
  localStorage.setItem(STORAGE_AUTH_KEY, JSON.stringify(authMap));
}

function readConfigStore(): SandboxConfig {
  const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
  if (!raw) {
    return { initialized: false, commonPassHash: '', commonPassSalt: '' };
  }
  try {
    return JSON.parse(raw) as SandboxConfig;
  } catch {
    return { initialized: false, commonPassHash: '', commonPassSalt: '' };
  }
}

function writeConfigStore(cfg: SandboxConfig): void {
  localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(cfg));
}

function readAuditStore(): AuditLogEntry[] {
  const raw = localStorage.getItem(STORAGE_AUDIT_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as AuditLogEntry[];
  } catch {
    return [];
  }
}

function appendAudit(actorNic: string, actorName: string, action: string, targetNic: string, details: string): void {
  const logs = readAuditStore();
  logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorNic,
    actorName,
    action,
    targetNic,
    details,
  });
  localStorage.setItem(STORAGE_AUDIT_KEY, JSON.stringify(logs.slice(0, 200)));
}

function buildUserAccount(auth: SandboxAuthRecord, staff?: StaffRecord): UserAccount {
  return {
    nicNo: auth.nicNo,
    staffId: staff?.STAFF_ID || (auth.roles.includes('SUPER_ADMIN') ? 'SA-00' : 'ADMIN'),
    fullName:
      staff?.FULL_NAME ||
      staff?.FULL_NAME_ENGLISH ||
      (auth.roles.includes('SUPER_ADMIN') ? 'Super Administrator' : 'System User'),
    fullNameEnglish: staff?.FULL_NAME_ENGLISH || '',
    designation:
      staff?.DESIGNATION ||
      (auth.roles.includes('SUPER_ADMIN') ? 'Hidden Super Admin' : 'Officer'),
    division: staff?.DIVISION_ENGLISH || staff?.DIVISION || 'Administration',
    roles: auth.roles,
    assignedDesignations: auth.assignedDesignations || [],
    mustChangePassword: auth.mustChangePassword,
    isActive: auth.isActive,
    lastLoginAt: auth.lastLoginAt,
  };
}

function getCaller(token: string): { auth: SandboxAuthRecord; staff?: StaffRecord } | null {
  const sess = memorySessions.get(token);
  if (!sess || Date.now() > sess.expiresAt) return null;
  const authMap = readAuthStore();
  const auth = authMap[sess.nicNo];
  if (!auth || !auth.isActive) return null;
  const staff = readStaffStore().find((s) => normalizeNic(s.NIC_NO) === auth.nicNo);
  return { auth, staff };
}

function isSubjectOfficerForRecord(auth: SandboxAuthRecord, record: StaffRecord): boolean {
  if (!auth.roles.includes('SUBJECT_OFFICER')) return false;
  const assigned = auth.assignedDesignations || [];
  if (assigned.includes('*')) return true;
  return matchesAssignedScopeLabel(assigned, record);
}

function canManageRecord(auth: SandboxAuthRecord, record: StaffRecord): boolean {
  if (auth.roles.includes('SUPER_ADMIN') || auth.roles.includes('SYSTEM_ADMIN')) return true;
  return isSubjectOfficerForRecord(auth, record);
}

function resolveSandboxRoleAndScope(input: {
  role?: string;
  division?: string;
  designation?: string;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  isExecutiveOversight?: boolean;
  assignedBranches?: string[];
  assignedSections?: string[];
}): { roles: RoleType[]; assignedDesignations: string[] } {
  if (input.isSuperAdmin || input.role === 'super_admin') {
    return {
      roles: ['SUPER_ADMIN', 'SYSTEM_ADMIN', 'ADMIN_VIEWER', 'OFFICER'],
      assignedDesignations: ['*'],
    };
  }
  if (input.isSystemAdmin || input.role === 'system_admin' || input.role === 'district_admin') {
    return {
      roles: ['SYSTEM_ADMIN', 'ADMIN_VIEWER', 'OFFICER'],
      assignedDesignations: ['*'],
    };
  }
  if (
    input.isExecutiveOversight ||
    input.role === 'divisional_secretary' ||
    input.role === 'assistant_ds' ||
    input.role === 'district_secretary' ||
    input.role === 'administrative_officer'
  ) {
    return {
      roles: ['ADMIN_VIEWER', 'OFFICER'],
      assignedDesignations: ['*'],
    };
  }
  if (input.role === 'section_head' || input.role === 'branch_staff_officer') {
    const scope = resolveBranchScope({
      division: input.division,
      designation: input.designation,
      assignedBranches: input.assignedBranches,
      assignedSections: input.assignedSections,
    });
    return {
      roles: ['SUBJECT_OFFICER', 'OFFICER'],
      assignedDesignations: scope.scopeLabels,
    };
  }
  return {
    roles: ['OFFICER'],
    assignedDesignations: [],
  };
}

export const sandboxApi = {
  getStatus() {
    const cfg = readConfigStore();
    const staff = readStaffStore();
    return {
      ok: true,
      initialized: cfg.initialized,
      totalStaffCount: staff.length,
    };
  },

  async bootstrap(params: {
    superAdminUsername: string;
    superAdminPassword: string;
    systemAdminNic?: string;
    commonPassword: string;
  }) {
    const cfg = readConfigStore();
    if (cfg.initialized) {
      return { ok: false, message: 'Sandbox is already initialized.' };
    }
    const superNic = normalizeNic(params.superAdminUsername);
    if (!superNic || superNic.length < 3 || params.superAdminPassword.length < 6 || params.commonPassword.length < 4) {
      return { ok: false, message: 'Provide Super Admin Username (min 3 chars), password (min 6 chars), and Common Password (min 4 chars).' };
    }

    const commonSalt = randomToken();
    const commonHash = await sha256Hex(`${commonSalt}:${params.commonPassword}`);
    writeConfigStore({
      initialized: true,
      commonPassHash: commonHash,
      commonPassSalt: commonSalt,
    });

    const staff = readStaffStore();
    const authMap: Record<string, SandboxAuthRecord> = {};

    // Seed sample roles for Matara DS officers (with Common Password required on first login)
    for (const r of INITIAL_SAMPLE_ROLES) {
      const nic = normalizeNic(r.nicNo);
      authMap[nic] = {
        nicNo: nic,
        passwordHash: '',
        salt: '',
        roles: r.roles,
        assignedDesignations: r.assignedDesignations,
        mustChangePassword: true,
        isActive: true,
        lastLoginAt: '',
      };
    }

    // If user specified a custom System Admin NIC, grant them SYSTEM_ADMIN
    const sysNic = normalizeNic(params.systemAdminNic || '');
    if (sysNic && sysNic !== superNic) {
      const existing = authMap[sysNic];
      authMap[sysNic] = {
        nicNo: sysNic,
        passwordHash: existing?.passwordHash || '',
        salt: existing?.salt || '',
        roles: ['SYSTEM_ADMIN', 'ADMIN_VIEWER', 'OFFICER'],
        assignedDesignations: existing?.assignedDesignations || [],
        mustChangePassword: true,
        isActive: true,
        lastLoginAt: '',
      };
    }

    // Create Hidden Super Admin
    const superSalt = randomToken();
    const superHash = await sha256Hex(`${superSalt}:${params.superAdminPassword}`);
    authMap[superNic] = {
      nicNo: superNic,
      passwordHash: superHash,
      salt: superSalt,
      roles: ['SUPER_ADMIN'],
      assignedDesignations: ['*'],
      mustChangePassword: false,
      isActive: true,
      lastLoginAt: '',
    };

    writeStaffStore(staff);
    writeAuthStore(authMap);
    appendAudit(superNic, 'Super Admin', 'BOOTSTRAP', superNic, 'Initialized Matara DS PFMS Sandbox & Common Password.');
    return { ok: true };
  },

  /**
   * Convenience initializer for instant preview in AI Studio without hardcoded passwords:
   * creates sample roles & opens an ephemeral preview session for the chosen role.
   */
  async launchInstantPreview(rolePreset: 'SYSTEM_ADMIN' | 'SUBJECT_OFFICER' | 'ADMIN_VIEWER' | 'OFFICER' | 'SUPER_ADMIN') {
    const cfg = readConfigStore();
    let authMap = readAuthStore();
    const staff = readStaffStore();

    if (!cfg.initialized) {
      // Initialize with an ephemeral random runtime salt/hash (not a literal credential)
      const ephemeralSalt = randomToken();
      const ephemeralHash = await sha256Hex(`${ephemeralSalt}:${randomToken()}`);
      writeConfigStore({
        initialized: true,
        commonPassHash: ephemeralHash,
        commonPassSalt: ephemeralSalt,
      });

      for (const r of INITIAL_SAMPLE_ROLES) {
        const nic = normalizeNic(r.nicNo);
        authMap[nic] = {
          nicNo: nic,
          passwordHash: '',
          salt: '',
          roles: r.roles,
          assignedDesignations: r.assignedDesignations,
          mustChangePassword: false,
          isActive: true,
          lastLoginAt: '',
        };
      }
      authMap['SA-HIDDEN-01'] = {
        nicNo: 'SA-HIDDEN-01',
        passwordHash: ephemeralHash,
        salt: ephemeralSalt,
        roles: ['SUPER_ADMIN'],
        assignedDesignations: ['*'],
        mustChangePassword: false,
        isActive: true,
        lastLoginAt: '',
      };
      writeAuthStore(authMap);
      appendAudit('SA-HIDDEN-01', 'Super Admin', 'PREVIEW_INIT', '', 'Initialized instant Matara DS sandbox preview.');
    }

    authMap = readAuthStore();
    let targetNic = '847561204V';
    if (rolePreset === 'SUBJECT_OFFICER') targetNic = '905451822V';
    if (rolePreset === 'ADMIN_VIEWER') targetNic = '197510902415';
    if (rolePreset === 'OFFICER') targetNic = '199332901142';
    if (rolePreset === 'SUPER_ADMIN') {
      const sa = Object.values(authMap).find((a) => a.roles.includes('SUPER_ADMIN'));
      targetNic = sa?.nicNo || 'SA-HIDDEN-01';
    }

    const auth = authMap[targetNic];
    if (!auth) return { ok: false, message: 'Preview account not available.' };

    auth.lastLoginAt = new Date().toISOString();
    writeAuthStore(authMap);

    const token = randomToken();
    memorySessions.set(token, { nicNo: auth.nicNo, expiresAt: Date.now() + 1000 * 60 * 60 * 12 });
    const staffProfile = staff.find((s) => normalizeNic(s.NIC_NO) === auth.nicNo);
    return {
      ok: true,
      token,
      user: buildUserAccount(auth, staffProfile),
    };
  },

  syncPortalStaff(portalStaffMembers: PortalStaffSyncInput[] = []): StaffRecord[] {
    const existing = readStaffStore();
    const activeMembers = (portalStaffMembers || []).filter(
      (m) => m && m.uid && m.status !== 'suspended'
    );
    if (activeMembers.length === 0) {
      return existing;
    }

    const portalNics = new Set(
      activeMembers.map((m) => normalizeNic(m.nic || '')).filter(Boolean)
    );
    const portalEmails = new Set(
      activeMembers.map((m) => String(m.email || '').trim().toLowerCase()).filter(Boolean)
    );

    // Drop untouched mock sample rows once real Firestore staff are synced
    const nextStaff: StaffRecord[] = existing
      .filter((r) => {
        const nic = normalizeNic(r.NIC_NO);
        const email = String(r.EMAIL || '').trim().toLowerCase();
        if (SAMPLE_NICS.has(nic) && !portalNics.has(nic) && (!email || !portalEmails.has(email))) {
          return false;
        }
        return true;
      })
      .map((r) => ({ ...r }));

    for (const m of activeMembers) {
      const mNicRaw = String(m.nic || '').trim();
      const mNicNorm = normalizeNic(mNicRaw);
      const mEmail = String(m.email || '').trim().toLowerCase();
      const portalFallbackNic = `PORTAL-${m.uid.slice(0, 10)}`;
      const portalFallbackStaffId = m.nic ? m.nic : m.uid.slice(0, 8).toUpperCase();
      const divName = m.staffDivision || m.division || 'Divisional Secretariat - Matara';

      const idx = nextStaff.findIndex((r) => {
        if (mNicNorm && normalizeNic(r.NIC_NO) === mNicNorm) return true;
        if (mEmail && String(r.EMAIL || '').trim().toLowerCase() === mEmail) return true;
        if (r.NIC_NO === portalFallbackNic) return true;
        if (r.STAFF_ID === portalFallbackStaffId || r.STAFF_ID === m.uid) return true;
        return false;
      });

      if (idx >= 0) {
        const cur = nextStaff[idx];
        const curName = String(cur.FULL_NAME || '').trim();
        const curNameEn = String(cur.FULL_NAME_ENGLISH || '').trim();
        const curDesig = String(cur.DESIGNATION || '').trim();
        const curDiv = String(cur.DIVISION || '').trim();
        const curNic = String(cur.NIC_NO || '').trim();

        nextStaff[idx] = {
          ...cur,
          STAFF_ID: cur.STAFF_ID || portalFallbackStaffId,
          NIC_NO:
            mNicRaw && (!curNic || curNic.startsWith('PORTAL-') || curNic.startsWith('NIC-'))
              ? mNicRaw
              : cur.NIC_NO || portalFallbackNic,
          FULL_NAME: !curName || curName === 'Officer' ? m.displayName || cur.FULL_NAME : cur.FULL_NAME,
          FULL_NAME_ENGLISH:
            !curNameEn || curNameEn === 'Officer'
              ? m.displayName || cur.FULL_NAME_ENGLISH
              : cur.FULL_NAME_ENGLISH,
          DESIGNATION:
            !curDesig || curDesig === 'Officer' || curDesig === 'Development Officer'
              ? m.designation || curDesig || 'Officer'
              : cur.DESIGNATION,
          DIVISION:
            !curDiv || curDiv === 'Divisional Secretariat - Matara'
              ? divName
              : cur.DIVISION,
          DIVISION_ENGLISH: cur.DIVISION_ENGLISH || divName,
          EMAIL: cur.EMAIL || m.email || '',
          STATUS: cur.STATUS || 'Active',
        };
      } else {
        const rec = createEmptyStaffRecord();
        rec.STAFF_ID = portalFallbackStaffId;
        rec.NIC_NO = mNicRaw || portalFallbackNic;
        rec.FULL_NAME = m.displayName || m.email || 'Officer';
        rec.FULL_NAME_ENGLISH = m.displayName || m.email || 'Officer';
        rec.DESIGNATION = m.designation || 'Officer';
        rec.DIVISION = divName;
        rec.DIVISION_ENGLISH = divName;
        rec.EMAIL = m.email || '';
        rec.EMPLOYMENT_STATUS = 'ස්ථිර';
        rec.EMPLOYMENT_STATUS_ENGLISH = 'Permanent';
        rec.STATUS = 'Active';
        nextStaff.push(rec);
      }
    }

    writeStaffStore(nextStaff);

    // Keep cached sandbox auth roles strictly synchronized with the portal's live staff roles
    // so stale SUBJECT_OFFICER / ['*'] / SYSTEM_ADMIN entries from earlier builds are purged immediately.
    const authMap = readAuthStore();
    let authChanged = false;
    for (const m of portalStaffMembers) {
      if (!m || !m.uid) continue;
      const mNic = normalizeNic(m.nic || '');
      const key = mNic || `PORTAL_${normalizeNic(m.uid).slice(0, 14)}`;
      if (key === 'SA-HIDDEN-01') continue;
      const existing = authMap[key];
      const { roles, assignedDesignations } = resolveSandboxRoleAndScope({
        role: m.role,
        division: m.staffDivision || m.division,
        designation: m.designation,
        assignedBranches: m.assignedBranches,
        assignedSections: m.assignedSections,
      });
      authMap[key] = {
        nicNo: key,
        passwordHash: existing?.passwordHash || '',
        salt: existing?.salt || '',
        roles,
        assignedDesignations,
        mustChangePassword: false,
        isActive: m.status !== 'suspended',
        lastLoginAt: existing?.lastLoginAt || '',
      };
      authChanged = true;
    }
    if (authChanged) {
      writeAuthStore(authMap);
    }

    return nextStaff;
  },

  async launchPortalUser(
    portalUser: {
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
    },
    portalStaffMembers: PortalStaffSyncInput[] = []
  ) {
    const cfg = readConfigStore();
    let authMap = readAuthStore();
    const staff =
      portalStaffMembers && portalStaffMembers.length > 0
        ? this.syncPortalStaff(portalStaffMembers)
        : readStaffStore();

    if (!cfg.initialized) {
      const ephemeralSalt = randomToken();
      const ephemeralHash = await sha256Hex(`${ephemeralSalt}:${randomToken()}`);
      writeConfigStore({
        initialized: true,
        commonPassHash: ephemeralHash,
        commonPassSalt: ephemeralSalt,
      });
      for (const r of INITIAL_SAMPLE_ROLES) {
        const nic = normalizeNic(r.nicNo);
        authMap[nic] = {
          nicNo: nic,
          passwordHash: '',
          salt: '',
          roles: r.roles,
          assignedDesignations: r.assignedDesignations,
          mustChangePassword: false,
          isActive: true,
          lastLoginAt: '',
        };
      }
      authMap['SA-HIDDEN-01'] = {
        nicNo: 'SA-HIDDEN-01',
        passwordHash: ephemeralHash,
        salt: ephemeralSalt,
        roles: ['SUPER_ADMIN'],
        assignedDesignations: ['*'],
        mustChangePassword: false,
        isActive: true,
        lastLoginAt: '',
      };
      writeAuthStore(authMap);
    }

    authMap = readAuthStore();
    const cleanNic = normalizeNic(portalUser.nic || '');
    const key = cleanNic || `PORTAL_${normalizeNic(portalUser.uid).slice(0, 14)}`;

    const { roles, assignedDesignations } = resolveSandboxRoleAndScope({
      role: portalUser.role,
      division: portalUser.division,
      designation: portalUser.designation,
      isSuperAdmin: portalUser.isSuperAdmin,
      isSystemAdmin: portalUser.isSystemAdmin,
      isExecutiveOversight: portalUser.isExecutiveOversight,
      assignedBranches: portalUser.assignedBranches,
      assignedSections: portalUser.assignedSections,
    });

    const existingAuth = authMap[key];
    const authRec: SandboxAuthRecord = {
      nicNo: key,
      passwordHash: existingAuth?.passwordHash || '',
      salt: existingAuth?.salt || '',
      roles,
      assignedDesignations,
      mustChangePassword: false,
      isActive: true,
      lastLoginAt: new Date().toISOString(),
    };
    authMap[key] = authRec;
    writeAuthStore(authMap);

    const token = randomToken();
    memorySessions.set(token, { nicNo: authRec.nicNo, expiresAt: Date.now() + 1000 * 60 * 60 * 12 });

    let staffProfile = staff.find((s) => normalizeNic(s.NIC_NO) === authRec.nicNo || (cleanNic && normalizeNic(s.NIC_NO) === cleanNic));
    if (!staffProfile && portalUser.email) {
      staffProfile = staff.find((s) => (s.EMAIL || '').toLowerCase() === portalUser.email?.toLowerCase());
    }
    if (!staffProfile) {
      const newStaffRec = createEmptyStaffRecord();
      newStaffRec.STAFF_ID = `STF-${Date.now().toString().slice(-4)}`;
      newStaffRec.FULL_NAME = portalUser.displayName || 'Officer';
      newStaffRec.FULL_NAME_ENGLISH = portalUser.displayName || 'Officer';
      newStaffRec.NIC_NO = portalUser.nic || cleanNic || `NIC-${Date.now().toString().slice(-6)}`;
      newStaffRec.DESIGNATION = portalUser.designation || 'Development Officer';
      newStaffRec.DIVISION = portalUser.division || 'Divisional Secretariat - Matara';
      newStaffRec.EMAIL = portalUser.email || '';
      newStaffRec.APPOINTMENT_DATE = '2020-01-01';
      newStaffRec.BASIC_SALARY = '45000';
      newStaffRec.ALLOWANCES = '5000';
      newStaffRec.STATUS = 'Active';
      staff.push(newStaffRec);
      writeStaffStore(staff);
      staffProfile = newStaffRec;
    }
    const userObj = buildUserAccount(authRec, staffProfile);

    return {
      ok: true,
      token,
      user: userObj,
    };
  },

  async login(nicNo: string, password: string) {
    const cfg = readConfigStore();
    if (!cfg.initialized) {
      return { ok: false, message: 'Please complete First-Run Setup first.' };
    }
    const nic = normalizeNic(nicNo);
    const staffList = readStaffStore();
    const staffProfile = staffList.find((s) => normalizeNic(s.NIC_NO) === nic);
    const authMap = readAuthStore();
    let auth = authMap[nic];

    if (!auth && staffProfile) {
      auth = {
        nicNo: nic,
        passwordHash: '',
        salt: '',
        roles: ['OFFICER'],
        assignedDesignations: [],
        mustChangePassword: true,
        isActive: true,
        lastLoginAt: '',
      };
      authMap[nic] = auth;
    }

    if (!auth || !auth.isActive) {
      return { ok: false, message: 'NIC Number not found or account disabled.' };
    }

    let ok = false;
    let usedCommon = false;
    if (auth.passwordHash && auth.salt) {
      ok = (await sha256Hex(`${auth.salt}:${password}`)) === auth.passwordHash;
    } else {
      ok = (await sha256Hex(`${cfg.commonPassSalt}:${password}`)) === cfg.commonPassHash;
      if (ok) usedCommon = true;
    }

    if (!ok) {
      return { ok: false, message: 'Incorrect NIC Number or Password.' };
    }

    auth.lastLoginAt = new Date().toISOString();
    if (usedCommon) auth.mustChangePassword = true;
    writeAuthStore(authMap);

    const token = randomToken();
    memorySessions.set(token, { nicNo: auth.nicNo, expiresAt: Date.now() + 1000 * 60 * 60 * 12 });

    return {
      ok: true,
      token,
      user: buildUserAccount(auth, staffProfile),
    };
  },

  getStaff(token: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, error: 'SESSION_EXPIRED', message: 'Session expired.' };
    const all = readStaffStore();
    const roles = caller.auth.roles;
    if (roles.includes('SUPER_ADMIN') || roles.includes('SYSTEM_ADMIN') || roles.includes('ADMIN_VIEWER')) {
      return { ok: true, records: all };
    }
    if (roles.includes('SUBJECT_OFFICER')) {
      const filtered = all.filter(
        (s) => normalizeNic(s.NIC_NO) === caller.auth.nicNo || isSubjectOfficerForRecord(caller.auth, s)
      );
      return { ok: true, records: filtered };
    }
    return {
      ok: true,
      records: all.filter((s) => normalizeNic(s.NIC_NO) === caller.auth.nicNo),
    };
  },

  upsertStaff(token: string, record: StaffRecord) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, error: 'SESSION_EXPIRED', message: 'Session expired.' };
    const nic = normalizeNic(record.NIC_NO);
    const staffId = String(record.STAFF_ID || '').trim();
    const fullName = String(record.FULL_NAME || record.FULL_NAME_ENGLISH || '').trim();
    if (!nic && !staffId && !fullName) {
      return { ok: false, message: 'NIC_NO or STAFF_ID or FULL_NAME is required.' };
    }
    const cleanRecord = { ...record, NIC_NO: nic };

    if (!canManageRecord(caller.auth, cleanRecord)) {
      return {
        ok: false,
        message: `Record "${cleanRecord.DIVISION || cleanRecord.DESIGNATION || '(blank)'}" is outside your scope.`,
      };
    }

    const list = readStaffStore();
    let idx = -1;
    if (nic) {
      idx = list.findIndex((s) => normalizeNic(s.NIC_NO) === nic);
    }
    if (idx < 0 && staffId) {
      const normId = staffId.toUpperCase();
      idx = list.findIndex((s) => String(s.STAFF_ID || '').trim().toUpperCase() === normId);
    }
    if (idx >= 0) {
      if (!canManageRecord(caller.auth, list[idx])) {
        return { ok: false, message: 'Officer belongs to another branch/designation scope.' };
      }
      list[idx] = cleanRecord;
    } else {
      list.push(cleanRecord);
    }
    writeStaffStore(list);
    appendAudit(
      caller.auth.nicNo,
      caller.staff?.FULL_NAME_ENGLISH || caller.auth.nicNo,
      idx >= 0 ? 'UPDATE_STAFF' : 'CREATE_STAFF',
      nic || staffId,
      `Saved ${cleanRecord.FULL_NAME_ENGLISH || cleanRecord.FULL_NAME}`
    );
    return { ok: true, record: cleanRecord };
  },

  bulkImportStaff(token: string, records: StaffRecord[]) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    records.forEach((r, idx) => {
      const res = this.upsertStaff(token, r);
      if (res.ok) {
        imported++;
      } else {
        skipped++;
        if (errors.length < 10 && res.message) {
          errors.push(`Row ${idx + 1}: ${res.message}`);
        }
      }
    });
    return { ok: true, imported, skipped, errors };
  },

  listUsers(token: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const isSuper = caller.auth.roles.includes('SUPER_ADMIN');
    const isSysAdmin = caller.auth.roles.includes('SYSTEM_ADMIN');
    if (!isSuper && !isSysAdmin) return { ok: false, message: 'Forbidden.' };

    const staff = readStaffStore();
    const authMap = readAuthStore();
    const seen = new Set<string>();
    const users: UserAccount[] = [];

    for (const s of staff) {
      const nic = normalizeNic(s.NIC_NO);
      if (!nic) continue;
      seen.add(nic);
      const auth: SandboxAuthRecord = authMap[nic] || {
        nicNo: nic,
        passwordHash: '',
        salt: '',
        roles: ['OFFICER'],
        assignedDesignations: [],
        mustChangePassword: true,
        isActive: true,
        lastLoginAt: '',
      };
      if (!isSuper && auth.roles.includes('SUPER_ADMIN')) continue;
      users.push(buildUserAccount(auth, s));
    }

    for (const [nic, auth] of Object.entries(authMap)) {
      if (seen.has(nic)) continue;
      if (!isSuper && auth.roles.includes('SUPER_ADMIN')) continue;
      users.push(buildUserAccount(auth));
    }

    return { ok: true, users };
  },

  assignRoles(token: string, targetNic: string, roles: RoleType[], assignedDesignations: string[]) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const isSuper = caller.auth.roles.includes('SUPER_ADMIN');
    const isSysAdmin = caller.auth.roles.includes('SYSTEM_ADMIN');
    if (!isSuper && !isSysAdmin) return { ok: false, message: 'Forbidden.' };

    const nic = normalizeNic(targetNic);
    const authMap = readAuthStore();
    const existing = authMap[nic] || {
      nicNo: nic,
      passwordHash: '',
      salt: '',
      roles: ['OFFICER'],
      assignedDesignations: [],
      mustChangePassword: true,
      isActive: true,
      lastLoginAt: '',
    };

    if (!isSuper && existing.roles.includes('SUPER_ADMIN')) {
      return { ok: false, message: 'Cannot modify this account.' };
    }

    const sanitizedRoles = isSuper ? [...roles] : roles.filter((r) => r !== 'SUPER_ADMIN');
    if (!sanitizedRoles.includes('OFFICER')) sanitizedRoles.push('OFFICER');

    existing.roles = sanitizedRoles;
    existing.assignedDesignations = assignedDesignations;
    authMap[nic] = existing;
    writeAuthStore(authMap);

    appendAudit(
      caller.auth.nicNo,
      caller.staff?.FULL_NAME_ENGLISH || caller.auth.nicNo,
      'ASSIGN_ROLES',
      nic,
      `Roles: ${sanitizedRoles.join(', ')} | Designations: ${assignedDesignations.join(', ') || 'None'}`
    );
    return { ok: true };
  },

  transferSystemAdmin(token: string, targetNic: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const isSuper = caller.auth.roles.includes('SUPER_ADMIN');
    const isSysAdmin = caller.auth.roles.includes('SYSTEM_ADMIN');
    if (!isSuper && !isSysAdmin) return { ok: false, message: 'Forbidden.' };

    const nic = normalizeNic(targetNic);
    if (!nic || nic === caller.auth.nicNo) {
      return { ok: false, message: 'Select another officer NIC to hand over System Admin role.' };
    }

    const authMap = readAuthStore();
    const targetAuth = authMap[nic] || {
      nicNo: nic,
      passwordHash: '',
      salt: '',
      roles: ['OFFICER'],
      assignedDesignations: [],
      mustChangePassword: true,
      isActive: true,
      lastLoginAt: '',
    };

    const nextRoles = new Set<RoleType>(targetAuth.roles);
    nextRoles.add('SYSTEM_ADMIN');
    nextRoles.add('ADMIN_VIEWER');
    nextRoles.add('OFFICER');
    targetAuth.roles = Array.from(nextRoles);
    authMap[nic] = targetAuth;

    const demotedSelf = isSysAdmin && !isSuper;
    if (demotedSelf) {
      authMap[caller.auth.nicNo] = {
        ...caller.auth,
        roles: ['OFFICER'],
        assignedDesignations: [],
      };
    }

    writeAuthStore(authMap);
    appendAudit(
      caller.auth.nicNo,
      caller.staff?.FULL_NAME_ENGLISH || caller.auth.nicNo,
      'TRANSFER_SYSTEM_ADMIN',
      nic,
      `Transferred System Admin authority to ${nic}; previous admin downgraded to Normal Officer.`
    );
    return { ok: true, demotedSelf };
  },

  async changePassword(token: string, oldPassword: string, newPassword: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    if (newPassword.length < 6) return { ok: false, message: 'New password must be at least 6 characters.' };

    const cfg = readConfigStore();
    let oldOk = false;
    if (caller.auth.passwordHash && caller.auth.salt) {
      oldOk = (await sha256Hex(`${caller.auth.salt}:${oldPassword}`)) === caller.auth.passwordHash;
    } else {
      oldOk = (await sha256Hex(`${cfg.commonPassSalt}:${oldPassword}`)) === cfg.commonPassHash;
    }

    if (!oldOk) return { ok: false, message: 'Current password is incorrect.' };

    const authMap = readAuthStore();
    const newSalt = randomToken();
    authMap[caller.auth.nicNo] = {
      ...caller.auth,
      salt: newSalt,
      passwordHash: await sha256Hex(`${newSalt}:${newPassword}`),
      mustChangePassword: false,
    };
    writeAuthStore(authMap);
    appendAudit(caller.auth.nicNo, caller.staff?.FULL_NAME_ENGLISH || caller.auth.nicNo, 'CHANGE_PASSWORD', caller.auth.nicNo, 'Officer updated personal password.');
    return { ok: true };
  },

  resetToCommonPassword(token: string, targetNic: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const nic = normalizeNic(targetNic);
    const staff = readStaffStore().find((s) => normalizeNic(s.NIC_NO) === nic);
    const isSuper = caller.auth.roles.includes('SUPER_ADMIN');
    const isSysAdmin = caller.auth.roles.includes('SYSTEM_ADMIN');
    const canSubj = staff ? canManageRecord(caller.auth, staff) : false;

    if (!isSuper && !isSysAdmin && !canSubj) return { ok: false, message: 'Forbidden.' };

    const authMap = readAuthStore();
    const target = authMap[nic] || {
      nicNo: nic,
      passwordHash: '',
      salt: '',
      roles: ['OFFICER'],
      assignedDesignations: [],
      mustChangePassword: true,
      isActive: true,
      lastLoginAt: '',
    };
    if (!isSuper && target.roles.includes('SUPER_ADMIN')) return { ok: false, message: 'Forbidden.' };

    target.passwordHash = '';
    target.salt = '';
    target.mustChangePassword = true;
    authMap[nic] = target;
    writeAuthStore(authMap);

    appendAudit(caller.auth.nicNo, caller.staff?.FULL_NAME_ENGLISH || caller.auth.nicNo, 'RESET_PASSWORD', nic, 'Reset to office Common Password.');
    return { ok: true };
  },

  async updateCommonPassword(token: string, newCommonPassword: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    if (!caller.auth.roles.includes('SUPER_ADMIN') && !caller.auth.roles.includes('SYSTEM_ADMIN')) {
      return { ok: false, message: 'Forbidden.' };
    }
    if (newCommonPassword.length < 4) return { ok: false, message: 'Common password must be at least 4 characters.' };
    const salt = randomToken();
    const hash = await sha256Hex(`${salt}:${newCommonPassword}`);
    writeConfigStore({ initialized: true, commonPassHash: hash, commonPassSalt: salt });
    appendAudit(caller.auth.nicNo, caller.staff?.FULL_NAME_ENGLISH || caller.auth.nicNo, 'UPDATE_COMMON_PASSWORD', '', 'Updated office Common Password.');
    return { ok: true };
  },

  getAuditLogs(token: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const isSuper = caller.auth.roles.includes('SUPER_ADMIN');
    const isSysAdmin = caller.auth.roles.includes('SYSTEM_ADMIN');
    if (!isSuper && !isSysAdmin) return { ok: false, message: 'Forbidden.' };

    const authMap = readAuthStore();
    const logs = readAuditStore().filter((entry) => {
      if (isSuper) return true;
      const actorAuth = authMap[normalizeNic(entry.actorNic)];
      return !(actorAuth && actorAuth.roles.includes('SUPER_ADMIN'));
    });
    return { ok: true, logs };
  },

  getStaffDocs(token: string, targetNic: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const nic = normalizeNic(targetNic);
    const staff = readStaffStore().find((s) => normalizeNic(s.NIC_NO) === nic);
    const isOwner = caller.auth.nicNo === nic;
    const isPrivileged =
      caller.auth.roles.includes('SUPER_ADMIN') ||
      caller.auth.roles.includes('SYSTEM_ADMIN') ||
      caller.auth.roles.includes('ADMIN_VIEWER') ||
      (staff ? canManageRecord(caller.auth, staff) : false);

    if (!isOwner && !isPrivileged) return { ok: false, message: 'Forbidden.' };

    const raw = localStorage.getItem(STORAGE_DOCS_KEY);
    let allDocs: StaffDocumentLink[] = [];
    if (!raw) {
      allDocs = [
        {
          id: 'doc-sample-1',
          nicNo: '197510902415',
          title: 'SLAS Grade I Promotion Minute (Scanned PDF)',
          category: 'Promotion',
          driveUrl: 'https://drive.google.com',
          addedBy: '847561204V',
          addedAt: '2026-01-15T09:00:00.000Z',
        },
        {
          id: 'doc-sample-2',
          nicNo: '199332901142',
          title: 'Appointment Letter & Assumption of Duties',
          category: 'Appointment',
          driveUrl: 'https://drive.google.com',
          addedBy: '905451822V',
          addedAt: '2026-02-10T10:30:00.000Z',
        },
      ];
      localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(allDocs));
    } else {
      try {
        allDocs = JSON.parse(raw) as StaffDocumentLink[];
      } catch {
        allDocs = [];
      }
    }

    return {
      ok: true,
      docs: allDocs.filter((d) => normalizeNic(d.nicNo) === nic),
    };
  },

  addStaffDoc(
    token: string,
    targetNic: string,
    title: string,
    category: StaffDocumentLink['category'],
    driveUrl: string
  ) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const nic = normalizeNic(targetNic);
    const staff = readStaffStore().find((s) => normalizeNic(s.NIC_NO) === nic);
    const isOwner = caller.auth.nicNo === nic;
    const isManager = staff ? canManageRecord(caller.auth, staff) : false;
    if (!isOwner && !isManager) {
      return { ok: false, message: 'Only the officer or authorized Subject Officers / Administrators can attach documents.' };
    }
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(driveUrl.trim());
    } catch {
      return { ok: false, message: 'Please enter a valid https:// Google Drive link.' };
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return { ok: false, message: 'Only https:// or http:// document links are allowed.' };
    }

    const raw = localStorage.getItem(STORAGE_DOCS_KEY);
    const allDocs: StaffDocumentLink[] = raw ? (JSON.parse(raw) as StaffDocumentLink[]) : [];
    const newDoc: StaffDocumentLink = {
      id: `doc-${Date.now()}`,
      nicNo: nic,
      title: title.trim(),
      category,
      driveUrl: parsedUrl.toString(),
      addedBy: caller.auth.nicNo,
      addedAt: new Date().toISOString(),
    };
    allDocs.unshift(newDoc);
    localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(allDocs));
    appendAudit(caller.auth.nicNo, caller.staff?.FULL_NAME_ENGLISH || caller.auth.nicNo, 'ADD_DOC_LINK', nic, `Attached: ${newDoc.title}`);
    return { ok: true, doc: newDoc };
  },

  deleteStaffDoc(token: string, targetNic: string, docId: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const nic = normalizeNic(targetNic);
    const staff = readStaffStore().find((s) => normalizeNic(s.NIC_NO) === nic);
    if (!staff || !isSubjectOfficerForRecord(caller.auth, staff)) {
      return { ok: false, message: 'Only the assigned Branch Head / Subject Officer can delete document links.' };
    }
    const raw = localStorage.getItem(STORAGE_DOCS_KEY);
    const allDocs: StaffDocumentLink[] = raw ? (JSON.parse(raw) as StaffDocumentLink[]) : [];
    const filtered = allDocs.filter((d) => !(d.id === docId && normalizeNic(d.nicNo) === nic));
    localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(filtered));
    return { ok: true };
  },

  getSubjectOfficers(token: string, requestedDesignation?: string, requestedDivision?: string) {
    const caller = getCaller(token);
    if (!caller) return { ok: false, message: 'Session expired.' };
    const isPrivileged =
      caller.auth.roles.includes('SUPER_ADMIN') ||
      caller.auth.roles.includes('SYSTEM_ADMIN') ||
      caller.auth.roles.includes('ADMIN_VIEWER');

    const targetDivision = (
      isPrivileged && requestedDivision
        ? requestedDivision
        : requestedDivision || caller.staff?.DIVISION || caller.staff?.DIVISION_ENGLISH || ''
    ).trim();
    const targetDesig = (
      isPrivileged && requestedDesignation
        ? requestedDesignation
        : caller.staff?.DESIGNATION || ''
    ).trim();

    const targetScope = resolveBranchScope({
      division: targetDivision,
      designation: targetDesig,
    });

    if (!targetScope.hasScope) {
      return { ok: true, subjectOfficers: [] as SubjectOfficerContact[] };
    }

    const authMap = readAuthStore();
    const staff = readStaffStore();
    const subjectOfficers: SubjectOfficerContact[] = [];

    for (const [nic, auth] of Object.entries(authMap)) {
      if (!auth || !auth.isActive) continue;
      if (nic === caller.auth.nicNo) continue;
      if (auth.roles.includes('SUPER_ADMIN')) continue;
      if (!auth.roles.includes('SUBJECT_OFFICER')) continue;

      const assigned = (auth.assignedDesignations || []).filter(Boolean);
      // Ignore stale wildcard or empty scopes so unrelated branch officers never appear.
      if (assigned.length === 0 || assigned.includes('*')) continue;

      const profile = staff.find((s) => normalizeNic(s.NIC_NO) === nic);
      const candScope = resolveBranchScope({
        division: profile?.DIVISION || profile?.DIVISION_ENGLISH || assigned.join(', '),
        designation: profile?.DESIGNATION || '',
      });
      const keyHit =
        candScope.hasScope && targetScope.scopeKeys.some((k) => candScope.scopeKeys.includes(k));
      const customHit =
        candScope.hasScope &&
        targetScope.customKeywords.some((kw) =>
          candScope.customKeywords.some((ck) => ck.includes(kw) || kw.includes(ck))
        );
      if (!keyHit && !customHit) continue;

      subjectOfficers.push({
        nicNo: nic,
        staffId: profile?.STAFF_ID || '',
        fullName: profile?.FULL_NAME || profile?.FULL_NAME_ENGLISH || nic,
        fullNameEnglish: profile?.FULL_NAME_ENGLISH || '',
        fullNameTamil: profile?.FULL_NAME_TAMIL || '',
        designation: profile?.DESIGNATION || '',
        division: profile?.DIVISION || profile?.DIVISION_ENGLISH || '',
        phoneNo: profile?.PHONE_NO || '',
        whatsappNo: profile?.WHATSAPP_NO || profile?.PHONE_NO || '',
      });
    }

    return { ok: true, subjectOfficers };
  },

  resetSandboxData() {
    localStorage.removeItem(STORAGE_STAFF_KEY);
    localStorage.removeItem(STORAGE_AUTH_KEY);
    localStorage.removeItem(STORAGE_CONFIG_KEY);
    localStorage.removeItem(STORAGE_AUDIT_KEY);
    localStorage.removeItem(STORAGE_DOCS_KEY);
    memorySessions.clear();
  },
};
