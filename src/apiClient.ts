import {
  AuditLogEntry,
  AuthSession,
  RoleType,
  StaffDocumentLink,
  StaffRecord,
  SubjectOfficerContact,
  SystemStatusInfo,
  UserAccount,
} from '../types/staff';
import {
  firestorePfmsAdapter,
  type PfmsFirestoreContext,
} from './firestorePfmsAdapter';
import { PortalStaffSyncInput, sandboxApi } from './sandboxEngine';

const GAS_URL_STORAGE_KEY = 'matara_pfms_gas_webapp_url';
let injectedGasUrl = '';
let portalManagedGasUrl = false;
let pfmsFirestoreContext: PfmsFirestoreContext | null = null;

export function setInjectedGasUrl(url: string | null, managed = false): void {
  const trimmed = (url || '').trim();
  injectedGasUrl = isValidGasUrl(trimmed) ? trimmed : '';
  portalManagedGasUrl = managed;
}

export function setPfmsFirestoreContext(ctx: PfmsFirestoreContext | null): void {
  pfmsFirestoreContext = ctx;
}

export function getConfiguredGasUrl(): string {
  if (portalManagedGasUrl) {
    return injectedGasUrl.trim();
  }
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GAS_WEB_APP_URL || '';
  const saved = (() => {
    try {
      return localStorage.getItem(GAS_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  })();
  return (injectedGasUrl || saved || envUrl).trim();
}

export function setConfiguredGasUrl(url: string): void {
  const trimmed = url.trim();
  try {
    if (!trimmed) {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    } else {
      localStorage.setItem(GAS_URL_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function isValidGasUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'script.google.com';
  } catch {
    return false;
  }
}

async function callGas<T>(gasUrl: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(gasUrl, {
    method: 'POST',
    // text/plain avoids CORS preflight OPTIONS requests on Google Apps Script Web Apps
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Google Apps Script returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as T & { ok?: boolean; message?: string };
  return data;
}

export const pfmsApi = {
  async getStatus(): Promise<SystemStatusInfo> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl && isValidGasUrl(gasUrl)) {
      const res = await callGas<{
        ok: boolean;
        initialized: boolean;
        totalStaffCount: number;
        version?: string;
        message?: string;
      }>(gasUrl, { action: 'status' });
      if (!res.ok) throw new Error(res.message || 'Unable to connect to Google Apps Script.');
      return {
        initialized: res.initialized,
        mode: 'gas',
        gasUrl,
        totalStaffCount: res.totalStaffCount || 0,
        gasVersion: res.version,
      };
    }
    if (pfmsFirestoreContext) {
      return firestorePfmsAdapter.getStatus(pfmsFirestoreContext);
    }
    const local = sandboxApi.getStatus();
    return {
      initialized: local.initialized,
      mode: 'sandbox',
      gasUrl: '',
      totalStaffCount: local.totalStaffCount,
    };
  },

  async bootstrap(params: {
    superAdminUsername: string;
    superAdminPassword: string;
    systemAdminNic?: string;
    commonPassword: string;
  }): Promise<{ ok: boolean; message?: string }> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl && isValidGasUrl(gasUrl)) {
      return callGas(gasUrl, { action: 'bootstrap', ...params });
    }
    if (pfmsFirestoreContext) {
      return { ok: true };
    }
    return sandboxApi.bootstrap(params);
  },

  async launchSandboxPreview(
    rolePreset: 'SYSTEM_ADMIN' | 'SUBJECT_OFFICER' | 'ADMIN_VIEWER' | 'OFFICER' | 'SUPER_ADMIN'
  ): Promise<{ ok: boolean; session?: AuthSession; message?: string }> {
    const res = await sandboxApi.launchInstantPreview(rolePreset);
    if (!res.ok || !res.token || !res.user) {
      return { ok: false, message: res.message };
    }
    return {
      ok: true,
      session: { token: res.token, user: res.user, mode: 'sandbox' },
    };
  },

  async launchPortalFirestore(): Promise<{ ok: boolean; session?: AuthSession; message?: string }> {
    if (!pfmsFirestoreContext) {
      return { ok: false, message: 'Unified Firestore context is unavailable.' };
    }
    return firestorePfmsAdapter.buildSession(pfmsFirestoreContext);
  },

  async launchPortalSandbox(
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
  ): Promise<{ ok: boolean; session?: AuthSession; message?: string }> {
    const gasUrl = getConfiguredGasUrl();
    if (!gasUrl && pfmsFirestoreContext) {
      return firestorePfmsAdapter.buildSession({
        ...pfmsFirestoreContext,
        portalUser,
        portalStaffMembers,
      });
    }
    const res = await sandboxApi.launchPortalUser(portalUser, portalStaffMembers);
    if (!res.ok || !res.token || !res.user) {
      return { ok: false, message: 'Unable to initialize portal workspace session.' };
    }
    return {
      ok: true,
      session: { token: res.token, user: res.user, mode: 'sandbox' },
    };
  },

  syncPortalStaff(portalStaffMembers: PortalStaffSyncInput[] = []): StaffRecord[] {
    if (pfmsFirestoreContext) {
      pfmsFirestoreContext = {
        ...pfmsFirestoreContext,
        portalStaffMembers,
      };
    }
    return sandboxApi.syncPortalStaff(portalStaffMembers);
  },

  async login(nicNo: string, password: string): Promise<{ ok: boolean; session?: AuthSession; message?: string }> {
    const gasUrl = getConfiguredGasUrl();
    if (gasUrl && isValidGasUrl(gasUrl)) {
      const res = await callGas<{ ok: boolean; token?: string; user?: UserAccount; message?: string }>(gasUrl, {
        action: 'login',
        nicNo,
        password,
      });
      if (!res.ok || !res.token || !res.user) return { ok: false, message: res.message || 'Login failed.' };
      return { ok: true, session: { token: res.token, user: res.user, mode: 'gas' } };
    }
    if (pfmsFirestoreContext?.portalUser) {
      return firestorePfmsAdapter.buildSession(pfmsFirestoreContext);
    }
    const res = await sandboxApi.login(nicNo, password);
    if (!res.ok || !res.token || !res.user) return { ok: false, message: res.message || 'Login failed.' };
    return { ok: true, session: { token: res.token, user: res.user, mode: 'sandbox' } };
  },

  async ssoLoginFirebase(
    idToken: string
  ): Promise<{ ok: boolean; session?: AuthSession; error?: string; message?: string }> {
    const gasUrl = getConfiguredGasUrl();
    if (!gasUrl || !isValidGasUrl(gasUrl)) {
      if (pfmsFirestoreContext?.portalUser) {
        return firestorePfmsAdapter.buildSession(pfmsFirestoreContext);
      }
      return { ok: false, error: 'NO_GAS_URL', message: 'Google Apps Script URL is not configured.' };
    }
    const res = await callGas<{
      ok: boolean;
      token?: string;
      user?: UserAccount;
      error?: string;
      message?: string;
    }>(gasUrl, {
      action: 'ssoFirebase',
      idToken,
    });
    if (!res.ok || !res.token || !res.user) {
      return { ok: false, error: res.error, message: res.message || 'SSO login failed.' };
    }
    return { ok: true, session: { token: res.token, user: res.user, mode: 'gas' } };
  },

  async getStaff(session: AuthSession): Promise<{ ok: boolean; records?: StaffRecord[]; error?: string; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), { action: 'getStaff', token: session.token });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.getStaff(pfmsFirestoreContext, session);
    }
    return sandboxApi.getStaff(session.token);
  },

  async upsertStaff(
    session: AuthSession,
    record: StaffRecord
  ): Promise<{ ok: boolean; record?: StaffRecord; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), { action: 'upsertStaff', token: session.token, record });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.upsertStaff(pfmsFirestoreContext, session, record);
    }
    return sandboxApi.upsertStaff(session.token, record);
  },

  async bulkImportStaff(
    session: AuthSession,
    records: StaffRecord[]
  ): Promise<{ ok: boolean; imported?: number; skipped?: number; errors?: string[]; sheetName?: string; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), { action: 'bulkImportStaff', token: session.token, records });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.bulkImportStaff(pfmsFirestoreContext, session, records);
    }
    return sandboxApi.bulkImportStaff(session.token, records);
  },

  async listUsers(session: AuthSession): Promise<{ ok: boolean; users?: UserAccount[]; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), { action: 'listUsers', token: session.token });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.listUsers(pfmsFirestoreContext);
    }
    return sandboxApi.listUsers(session.token);
  },

  async assignRoles(
    session: AuthSession,
    targetNic: string,
    roles: RoleType[],
    assignedDesignations: string[]
  ): Promise<{ ok: boolean; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'assignRoles',
        token: session.token,
        targetNic,
        roles,
        assignedDesignations,
      });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.assignRoles(
        pfmsFirestoreContext,
        session,
        targetNic,
        roles,
        assignedDesignations
      );
    }
    return sandboxApi.assignRoles(session.token, targetNic, roles, assignedDesignations);
  },

  async transferSystemAdmin(
    session: AuthSession,
    targetNic: string
  ): Promise<{ ok: boolean; demotedSelf?: boolean; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'transferSystemAdmin',
        token: session.token,
        targetNic,
      });
    }
    if (session.mode === 'firestore') {
      return {
        ok: false,
        message: 'Use System Access Control in the main portal to manage System Admin roles in Unified Cloud Mode.',
      };
    }
    return sandboxApi.transferSystemAdmin(session.token, targetNic);
  },

  async changePassword(
    session: AuthSession,
    oldPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'changePassword',
        token: session.token,
        oldPassword,
        newPassword,
      });
    }
    if (session.mode === 'firestore') {
      return {
        ok: false,
        message: 'Unified Cloud Mode uses Google Single Sign-On from the main portal.',
      };
    }
    return sandboxApi.changePassword(session.token, oldPassword, newPassword);
  },

  async resetToCommonPassword(session: AuthSession, targetNic: string): Promise<{ ok: boolean; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'resetToCommonPassword',
        token: session.token,
        targetNic,
      });
    }
    if (session.mode === 'firestore') {
      return {
        ok: false,
        message: 'Unified Cloud Mode uses Google Single Sign-On from the main portal.',
      };
    }
    return sandboxApi.resetToCommonPassword(session.token, targetNic);
  },

  async updateCommonPassword(
    session: AuthSession,
    newCommonPassword: string
  ): Promise<{ ok: boolean; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'updateCommonPassword',
        token: session.token,
        newCommonPassword,
      });
    }
    if (session.mode === 'firestore') {
      return {
        ok: false,
        message: 'Unified Cloud Mode uses Google Single Sign-On from the main portal.',
      };
    }
    return sandboxApi.updateCommonPassword(session.token, newCommonPassword);
  },

  async getAuditLogs(session: AuthSession): Promise<{ ok: boolean; logs?: AuditLogEntry[]; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), { action: 'getAuditLogs', token: session.token });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.getAuditLogs(pfmsFirestoreContext);
    }
    return sandboxApi.getAuditLogs(session.token);
  },

  async getStaffDocs(
    session: AuthSession,
    nicNo: string
  ): Promise<{ ok: boolean; docs?: StaffDocumentLink[]; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), { action: 'getStaffDocs', token: session.token, nicNo });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.getStaffDocs(pfmsFirestoreContext, nicNo);
    }
    return sandboxApi.getStaffDocs(session.token, nicNo);
  },

  async addStaffDoc(
    session: AuthSession,
    nicNo: string,
    title: string,
    category: StaffDocumentLink['category'],
    driveUrl: string
  ): Promise<{ ok: boolean; doc?: StaffDocumentLink; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'addStaffDoc',
        token: session.token,
        nicNo,
        title,
        category,
        driveUrl,
      });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.addStaffDoc(pfmsFirestoreContext, session, nicNo, title, category, driveUrl);
    }
    return sandboxApi.addStaffDoc(session.token, nicNo, title, category, driveUrl);
  },

  async deleteStaffDoc(
    session: AuthSession,
    nicNo: string,
    docId: string
  ): Promise<{ ok: boolean; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'deleteStaffDoc',
        token: session.token,
        nicNo,
        docId,
      });
    }
    if (session.mode === 'firestore') {
      return firestorePfmsAdapter.deleteStaffDoc(docId);
    }
    return sandboxApi.deleteStaffDoc(session.token, nicNo, docId);
  },

  async getSubjectOfficers(
    session: AuthSession,
    designation?: string,
    division?: string
  ): Promise<{ ok: boolean; subjectOfficers?: SubjectOfficerContact[]; message?: string }> {
    if (session.mode === 'gas') {
      return callGas(getConfiguredGasUrl(), {
        action: 'getSubjectOfficers',
        token: session.token,
        designation,
        division,
      });
    }
    if (session.mode === 'firestore' && pfmsFirestoreContext) {
      return firestorePfmsAdapter.getSubjectOfficers(pfmsFirestoreContext, designation, division);
    }
    return sandboxApi.getSubjectOfficers(session.token, designation, division);
  },
};

