import type { AppsScriptConfig } from '../types/leave.ts';
import {
  handleFirestoreLeaveApi,
  type LeaveFirestoreContext,
} from './firestoreLeaveAdapter.ts';

const STORAGE_KEY_TOKEN = 'mds_leave_session_token';
const STORAGE_KEY_TOKEN_OWNER = 'mds_leave_session_owner';
let inMemoryToken: string | null = (() => {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_KEY_TOKEN) : null;
  } catch {
    return null;
  }
})();
let inMemoryTokenOwner: string | null = (() => {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(STORAGE_KEY_TOKEN_OWNER) : null;
  } catch {
    return null;
  }
})();
let injectedAppsScriptUrl: string | null = null;
let portalManagedScriptUrl = false;
let firestoreLeaveContext: LeaveFirestoreContext | null = null;
let unauthorizedHandler: ((message: string) => void) | null = null;
let detectedNodeServer: boolean | null = null;

const STORAGE_KEY_APPS_SCRIPT_URL = 'mds_apps_script_url';
const ENV_APPS_SCRIPT_URL = (import.meta.env.VITE_APPS_SCRIPT_URL || '').trim();

export type BackendMode = 'serverless' | 'firestore' | 'node' | 'unconfigured';

export class ServerlessSetupRequiredError extends Error {
  constructor(message = 'Google Apps Script Web App URL is required in static serverless mode.') {
    super(message);
    this.name = 'ServerlessSetupRequiredError';
  }
}

export function setAuthToken(token: string | null, ownerKey?: string | null): void {
  inMemoryToken = token;
  inMemoryTokenOwner = token ? (ownerKey || null) : null;
  if (typeof window !== 'undefined') {
    try {
      if (token) {
        window.sessionStorage.setItem(STORAGE_KEY_TOKEN, token);
        if (ownerKey) {
          window.sessionStorage.setItem(STORAGE_KEY_TOKEN_OWNER, ownerKey);
        } else {
          window.sessionStorage.removeItem(STORAGE_KEY_TOKEN_OWNER);
        }
      } else {
        window.sessionStorage.removeItem(STORAGE_KEY_TOKEN);
        window.sessionStorage.removeItem(STORAGE_KEY_TOKEN_OWNER);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }
}

export function getAuthTokenOwner(): string | null {
  return inMemoryTokenOwner;
}

export function ensureAuthTokenMatchesOwner(expectedOwnerKey: string | null): boolean {
  if (!expectedOwnerKey) return true;
  if (!inMemoryToken) return true;
  if (inMemoryTokenOwner !== expectedOwnerKey) {
    setAuthToken(null);
    return false;
  }
  return true;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setInjectedAppsScriptUrl(rawUrl: string | null, managed = false): void {
  injectedAppsScriptUrl = rawUrl ? validateAppsScriptWebAppUrl(rawUrl) : null;
  portalManagedScriptUrl = managed;
}

export function setFirestoreLeaveContext(ctx: LeaveFirestoreContext | null): void {
  firestoreLeaveContext = ctx;
}

export function setUnauthorizedHandler(handler: ((message: string) => void) | null): void {
  unauthorizedHandler = handler;
}

/**
 * Validates that a Web App URL strictly targets Google Apps Script over HTTPS.
 * Web App URLs are public endpoints (never secrets).
 */
export function validateAppsScriptWebAppUrl(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (
      parsed.hostname !== 'script.google.com' &&
      parsed.hostname !== 'script.googleusercontent.com'
    ) {
      return null;
    }
    if (!parsed.pathname.startsWith('/macros/s/')) return null;
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}

export function isAppsScriptLockedByEnv(): boolean {
  return Boolean(validateAppsScriptWebAppUrl(ENV_APPS_SCRIPT_URL));
}

export function getConfiguredAppsScriptUrl(): string | null {
  if (portalManagedScriptUrl) {
    return injectedAppsScriptUrl;
  }

  if (injectedAppsScriptUrl) return injectedAppsScriptUrl;

  const fromEnv = validateAppsScriptWebAppUrl(ENV_APPS_SCRIPT_URL);
  if (fromEnv) return fromEnv;

  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = validateAppsScriptWebAppUrl(
        params.get('scriptUrl') || params.get('backend') || ''
      );
      if (fromQuery) {
        window.localStorage.setItem(STORAGE_KEY_APPS_SCRIPT_URL, fromQuery);
        return fromQuery;
      }
      const fromStorage = validateAppsScriptWebAppUrl(
        window.localStorage.getItem(STORAGE_KEY_APPS_SCRIPT_URL) || ''
      );
      if (fromStorage) return fromStorage;
    } catch {
      // Ignore storage access restrictions
    }
  }
  return null;
}

export function setConfiguredAppsScriptUrl(url: string | null): void {
  if (isAppsScriptLockedByEnv()) return;
  if (typeof window === 'undefined') return;
  if (!url || !url.trim()) {
    window.localStorage.removeItem(STORAGE_KEY_APPS_SCRIPT_URL);
    return;
  }
  const validated = validateAppsScriptWebAppUrl(url);
  if (!validated) {
    throw new Error(
      'Invalid Web App URL. It must start with https://script.google.com/macros/s/ and end with /exec.'
    );
  }
  window.localStorage.setItem(STORAGE_KEY_APPS_SCRIPT_URL, validated);
}

export function getBackendMode(): BackendMode {
  if (getConfiguredAppsScriptUrl()) return 'serverless';
  if (firestoreLeaveContext?.portalUser) return 'firestore';
  if (detectedNodeServer === true) return 'node';
  return 'unconfigured';
}

async function callAppsScriptServerless<T>(
  scriptUrl: string,
  path: string,
  method: string,
  body?: unknown
): Promise<T> {
  let res: Response;
  const controller = new AbortController();
  const timeoutMs = path === '/api/auth/status' ? 15000 : 60000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Use text/plain simple request to avoid CORS preflight (OPTIONS) rejected by Google Apps Script
    res = await fetch(scriptUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify({
        action: 'API',
        route: path,
        method,
        token: inMemoryToken || undefined,
        body,
      }),
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const reason = isAbort
      ? `Request timed out after ${Math.round(timeoutMs / 1000)}s`
      : err instanceof Error
        ? err.message
        : 'Network error';
    throw new Error(
      `Unable to reach Google Apps Script Web App (${reason}). Check internet connectivity and Web App deployment.`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const text = await res.text();
  if (!text) {
    throw new Error('Google Apps Script returned an empty response.');
  }

  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      'Google Apps Script returned an HTML page instead of JSON. Make sure Deploy -> Web app has "Execute as: Me" and "Who has access: Anyone".'
    );
  }

  let parsed: {
    ok?: boolean;
    status?: number;
    data?: T;
    error?: string;
  };
  try {
    parsed = JSON.parse(trimmed) as {
      ok?: boolean;
      status?: number;
      data?: T;
      error?: string;
    };
  } catch {
    throw new Error('Google Apps Script returned malformed JSON. Re-deploy Code.gs as a New Version.');
  }

  if (!parsed.ok) {
    const errMsg = parsed.error || `Request failed (${parsed.status || res.status || 400})`;
    if (
      errMsg.includes('API_SECRET not configured') ||
      errMsg.includes('Unsupported action')
    ) {
      throw new Error(
        'Your Google Apps Script Web App appears to be running an older Code.gs version. Paste the latest Code.gs and Deploy -> Manage deployments -> Edit -> New version.'
      );
    }
    const isAuthMutation =
      path === '/api/auth/login' ||
      path === '/api/auth/sso-firebase' ||
      path === '/api/auth/change-password';
    if (parsed.status === 401 && !isAuthMutation && inMemoryToken && unauthorizedHandler) {
      inMemoryToken = null;
      unauthorizedHandler(errMsg);
    }
    throw new Error(errMsg);
  }

  return (parsed.data !== undefined ? parsed.data : (parsed as unknown)) as T;
}

export async function probeAuthStatus(): Promise<{
  initialized: boolean;
  hasEnvPasscode: boolean;
  backendMode: BackendMode;
  scriptUrl: string | null;
  isEnvLocked: boolean;
}> {
  const scriptUrl = getConfiguredAppsScriptUrl();
  if (scriptUrl) {
    const data = await callAppsScriptServerless<{
      initialized: boolean;
      hasEnvPasscode: boolean;
    }>(scriptUrl, '/api/auth/status', 'GET');
    return {
      initialized: Boolean(data.initialized),
      hasEnvPasscode: Boolean(data.hasEnvPasscode),
      backendMode: 'serverless',
      scriptUrl,
      isEnvLocked: isAppsScriptLockedByEnv(),
    };
  }

  if (firestoreLeaveContext?.portalUser) {
    return {
      initialized: true,
      hasEnvPasscode: false,
      backendMode: 'firestore',
      scriptUrl: null,
      isEnvLocked: false,
    };
  }

  try {
    const res = await fetch('/api/auth/status', { method: 'GET' });
    const ct = res.headers.get('content-type') || '';
    const text = await res.text();
    if (res.ok && !text.trim().startsWith('<') && ct.toLowerCase().includes('json')) {
      const json = JSON.parse(text) as { initialized?: boolean; hasEnvPasscode?: boolean };
      if (typeof json.initialized === 'boolean') {
        detectedNodeServer = true;
        return {
          initialized: json.initialized,
          hasEnvPasscode: Boolean(json.hasEnvPasscode),
          backendMode: 'node',
          scriptUrl: null,
          isEnvLocked: false,
        };
      }
    }
  } catch {
    // No Node backend available — running as static site
  }

  detectedNodeServer = false;
  throw new ServerlessSetupRequiredError();
}

export async function connectServerlessAppsScript(rawUrl: string): Promise<{
  scriptUrl: string;
  initialized: boolean;
  hasEnvPasscode: boolean;
}> {
  const validated = validateAppsScriptWebAppUrl(rawUrl);
  if (!validated) {
    throw new Error(
      'Invalid Web App URL. Paste the https://script.google.com/macros/s/.../exec URL from Google Apps Script Deploy.'
    );
  }
  const status = await callAppsScriptServerless<{
    initialized: boolean;
    hasEnvPasscode: boolean;
  }>(validated, '/api/auth/status', 'GET');

  setConfiguredAppsScriptUrl(validated);
  return {
    scriptUrl: validated,
    initialized: Boolean(status.initialized),
    hasEnvPasscode: Boolean(status.hasEnvPasscode),
  };
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  const method = options.method || 'GET';
  const scriptUrl = getConfiguredAppsScriptUrl();
  if (scriptUrl) {
    return callAppsScriptServerless<T>(scriptUrl, path, method, options.body);
  }
  if (firestoreLeaveContext?.portalUser) {
    return handleFirestoreLeaveApi<T>(firestoreLeaveContext, path, method, options.body);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    throw new Error(`Unable to reach portal server (${reason}). Please verify your connection and retry.`);
  }

  const text = await res.text();
  if (text.trim().startsWith('<')) {
    throw new ServerlessSetupRequiredError(
      'Portal is running in static mode without a connected Google Apps Script Web App.'
    );
  }

  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new Error(`Server returned an unexpected response (HTTP ${res.status}).`);
      }
    }
  }

  if (!res.ok) {
    const message =
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `Request failed (${res.status})`;
    const isAuthMutation =
      path === '/api/auth/login' ||
      path === '/api/auth/sso-firebase' ||
      path === '/api/auth/change-password';
    if (res.status === 401 && !isAuthMutation && inMemoryToken && unauthorizedHandler) {
      inMemoryToken = null;
      unauthorizedHandler(message);
    }
    throw new Error(message);
  }
  return data as T;
}

export async function getAppsScriptStatus(): Promise<{ config: AppsScriptConfig }> {
  const scriptUrl = getConfiguredAppsScriptUrl();
  const data = await apiRequest<{ config: AppsScriptConfig }>('/api/integrations/apps-script');
  if (scriptUrl && data.config) {
    return {
      config: {
        ...data.config,
        webhookUrl: scriptUrl,
      },
    };
  }
  return data;
}

export async function saveAppsScriptConfig(payload: {
  webhookUrl: string;
  sharedSecret?: string;
  autoSyncOnMutation: boolean;
}): Promise<{ config: AppsScriptConfig }> {
  if (getBackendMode() === 'serverless') {
    const validated = validateAppsScriptWebAppUrl(payload.webhookUrl);
    if (!validated) {
      throw new Error(
        'Web App URL must start with https://script.google.com/macros/s/ and end with /exec.'
      );
    }
    await callAppsScriptServerless<{ initialized: boolean }>(validated, '/api/auth/status', 'GET');
    setConfiguredAppsScriptUrl(validated);
    return getAppsScriptStatus();
  }
  return apiRequest<{ config: AppsScriptConfig }>('/api/integrations/apps-script', {
    method: 'PUT',
    body: payload,
  });
}

export async function testAppsScriptConnection(): Promise<{
  ok: boolean;
  message: string;
}> {
  return apiRequest<{ ok: boolean; message: string }>('/api/integrations/apps-script/test', {
    method: 'POST',
  });
}

export async function syncAllToGoogleSheet(): Promise<{
  ok: boolean;
  message: string;
}> {
  return apiRequest<{ ok: boolean; message: string }>('/api/integrations/apps-script/sync', {
    method: 'POST',
  });
}

export async function loadAllFromGoogleSheet(): Promise<{
  ok: boolean;
  message: string;
  counts?: { users: number; requests: number; holidays: number; auditLogs: number };
}> {
  return apiRequest<{
    ok: boolean;
    message: string;
    counts?: { users: number; requests: number; holidays: number; auditLogs: number };
  }>('/api/integrations/apps-script/load', {
    method: 'POST',
  });
}

export async function ssoLoginWithFirebaseToken<TUser = unknown, TBootstrap = unknown>(
  idToken: string,
  includeBootstrap = false
): Promise<{
  token: string;
  user: TUser;
  bootstrap?: TBootstrap;
}> {
  return apiRequest<{ token: string; user: TUser; bootstrap?: TBootstrap }>('/api/auth/sso-firebase', {
    method: 'POST',
    body: includeBootstrap ? { idToken, includeBootstrap: true } : { idToken },
  });
}

export interface LiveSheetLeaveAlertRow {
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
}

export async function fetchLiveGoogleSheetLeaveAlerts(params: {
  officeId: string;
  scriptUrl?: string | null;
  portalUid: string;
  portalNic?: string;
  portalEmail?: string;
  isPortalSuperAdmin?: boolean;
  getFirebaseIdToken: () => Promise<string | null>;
}): Promise<{ source: 'google_sheet' | 'none' | 'error'; items: LiveSheetLeaveAlertRow[] }> {
  const explicitUrl = params.scriptUrl ? validateAppsScriptWebAppUrl(params.scriptUrl) : null;
  const effectiveUrl =
    params.scriptUrl !== undefined
      ? explicitUrl
      : params.officeId === 'MATARA_KS'
        ? getConfiguredAppsScriptUrl()
        : null;
  if (!effectiveUrl) {
    return { source: 'none', items: [] };
  }

  const ownerKey = `${params.portalUid || ''}::${(params.portalNic || '').trim().toUpperCase()}::${(params.portalEmail || '').trim().toLowerCase()}`;

  const rawPost = async <T>(route: string, method: 'GET' | 'POST', token?: string | null, body?: unknown): Promise<T> => {
    const res = await fetch(effectiveUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({
        action: 'API',
        route,
        method,
        token: token || undefined,
        body,
      }),
    });
    const text = (await res.text()).trim();
    if (!text || text.startsWith('<')) {
      throw new Error('Invalid Apps Script response');
    }
    const parsed = JSON.parse(text) as { ok?: boolean; status?: number; data?: T; error?: string };
    if (!parsed.ok) {
      const err = new Error(parsed.error || `GAS error (${parsed.status || res.status})`) as Error & {
        status?: number;
      };
      err.status = parsed.status || res.status;
      throw err;
    }
    return (parsed.data !== undefined ? parsed.data : (parsed as unknown)) as T;
  };

  try {
    let token = inMemoryToken && inMemoryTokenOwner === ownerKey ? inMemoryToken : null;
    if (!token) {
      const idToken = await params.getFirebaseIdToken();
      if (!idToken) return { source: 'error', items: [] };
      const sso = await rawPost<{ token: string; user: { id?: string; nic?: string; role?: string } }>(
        '/api/auth/sso-firebase',
        'POST',
        null,
        { idToken }
      );
      if (!sso?.token) return { source: 'error', items: [] };
      token = sso.token;
      setAuthToken(token, ownerKey);
    }

    let bundle: {
      user?: { id?: string; nic?: string; role?: string };
      requests?: Array<{
        id: string;
        refNumber?: string;
        userId?: string;
        employeeName?: string;
        designation?: string;
        division?: string;
        leaveType?: string;
        startDate?: string;
        endDate?: string;
        workingDays?: number;
        status?: string;
        coveringOfficerId?: string;
        coveringStatus?: string;
        coveringAcceptedAt?: string;
        recommendOfficerId?: string;
        approveOfficerId?: string;
      }>;
    };

    try {
      bundle = await rawPost('/api/bootstrap-workspace', 'GET', token);
    } catch (firstErr) {
      const status = (firstErr as { status?: number })?.status;
      if (status !== 401) throw firstErr;
      setAuthToken(null);
      const idToken = await params.getFirebaseIdToken();
      if (!idToken) return { source: 'error', items: [] };
      const sso = await rawPost<{ token: string; user: { id?: string; nic?: string; role?: string } }>(
        '/api/auth/sso-firebase',
        'POST',
        null,
        { idToken }
      );
      if (!sso?.token) return { source: 'error', items: [] };
      token = sso.token;
      setAuthToken(token, ownerKey);
      bundle = await rawPost('/api/bootstrap-workspace', 'GET', token);
    }

    const portalNicNorm = (params.portalNic || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const bundleNicNorm = (bundle.user?.nic || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!params.isPortalSuperAdmin && bundle.user?.role === 'SUPER_ADMIN') {
      setAuthToken(null);
      return { source: 'error', items: [] };
    }
    if (portalNicNorm && bundleNicNorm && portalNicNorm !== bundleNicNorm) {
      setAuthToken(null);
      return { source: 'error', items: [] };
    }

    const mySheetUserId = bundle.user?.id || '';
    const mapOfficerId = (rawId?: string) => {
      if (!rawId) return undefined;
      return mySheetUserId && rawId === mySheetUserId ? params.portalUid : rawId;
    };

    const items: LiveSheetLeaveAlertRow[] = (bundle.requests || [])
      .filter((r) => r.status === 'PENDING' || r.status === 'RECOMMENDED')
      .map((r) => ({
        id: r.id,
        officeId: params.officeId,
        userId: mapOfficerId(r.userId) || '',
        refNumber: r.refNumber || r.id,
        employeeName: r.employeeName || 'Officer',
        designation: r.designation || '',
        division: r.division || '',
        leaveType: r.leaveType || 'LEAVE',
        startDate: r.startDate || '',
        endDate: r.endDate || '',
        workingDays: Number(r.workingDays || 0),
        status: r.status || 'PENDING',
        coveringOfficerId: mapOfficerId(r.coveringOfficerId),
        coveringDone: r.coveringStatus === 'ACCEPTED' || Boolean(r.coveringAcceptedAt),
        recommendOfficerId: mapOfficerId(r.recommendOfficerId),
        approveOfficerId: mapOfficerId(r.approveOfficerId),
      }));

    return { source: 'google_sheet', items };
  } catch {
    return { source: 'error', items: [] };
  }
}
