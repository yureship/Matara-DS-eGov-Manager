/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  ClipboardPaste,
  CloudCog,
  FileText,
  IdCard,
  Menu,
  Moon,
  ShieldAlert,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { OfficerNameBoardAndIdCardModal } from '../../components/OfficerNameBoardAndIdCard';
import { DeploymentAndIdeasView } from './components/DeploymentAndIdeasView';
import { HrAlertsView } from './components/HrAlertsView';
import { RoleManagementView } from './components/RoleManagementView';
import { StaffAnalyticsDashboard } from './components/StaffAnalyticsDashboard';
import { StaffDossierView } from './components/StaffDossierView';
import { StaffEditorModal } from './components/StaffEditorModal';
import { StaffRegistryView } from './components/StaffRegistryView';
import { TsvSyncView } from './components/TsvSyncView';
import {
  pfmsApi,
  setInjectedGasUrl,
  setPfmsFirestoreContext,
} from './services/apiClient';
import type { PortalStaffSyncInput } from './services/sandboxEngine';
import {
  AuthSession,
  StaffRecord,
  SystemStatusInfo,
  TrilingualLang,
} from './types/staff';
import { getUi } from './utils/i18n';
import {
  canViewStaffDirectory,
  formatRoleLabel,
  hasRole,
  normalizeNic,
} from './utils/staffHelpers';

type WorkspaceTab =
  | 'my_profile'
  | 'registry'
  | 'hr_alerts'
  | 'tsv_sync'
  | 'role_admin'
  | 'deploy_ideas'
  | 'super_vault';

type ThemeMode = 'light' | 'dark';

const SESSION_STORAGE_KEY = 'matara_pfms_session_v1';

export interface PersonalFilesPortalUser {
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

export interface PersonalFilesModuleWorkspaceProps {
  externalGasUrl?: string;
  officeId?: string;
  districtId?: string;
  officeName?: string;
  embedded?: boolean;
  mainLang: TrilingualLang;
  mainTheme: 'light' | 'dark';
  prefillNic?: string;
  portalUser?: PersonalFilesPortalUser;
  portalStaffMembers?: PortalStaffSyncInput[];
  getFirebaseIdToken?: () => Promise<string | null>;
}

export function PersonalFilesModuleWorkspace({
  externalGasUrl,
  officeId = 'MATARA_KS',
  districtId = 'MATARA',
  officeName,
  embedded = false,
  mainLang,
  mainTheme,
  prefillNic = '',
  portalUser,
  portalStaffMembers = [],
  getFirebaseIdToken,
}: PersonalFilesModuleWorkspaceProps) {
  const sessionStorageKey = `${SESSION_STORAGE_KEY}_${officeId || 'MATARA_KS'}_${portalUser?.uid || 'anon'}`;
  const [status, setStatus] = useState<SystemStatusInfo>({
    initialized: false,
    mode: 'sandbox',
    gasUrl: '',
    totalStaffCount: 0,
  });
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const raw = window.sessionStorage.getItem(
        `${SESSION_STORAGE_KEY}_${officeId || 'MATARA_KS'}_${portalUser?.uid || 'anon'}`
      );
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && (parsed.mode === 'gas' || parsed.mode === 'firestore') && parsed.token) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffLoadError, setStaffLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('registry');
  const [selectedStaff, setSelectedStaff] = useState<StaffRecord | null>(null);
  const [editingStaff, setEditingStaff] = useState<StaffRecord | null | undefined>(undefined);
  const [lang, setLang] = useState<TrilingualLang>(mainLang);
  const [theme, setTheme] = useState<ThemeMode>(mainTheme);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showSelfNameBoard, setShowSelfNameBoard] = useState(false);
  const [globalNotice, setGlobalNotice] = useState('');
  const [ssoBusy, setSsoBusy] = useState(false);
  const ssoAttemptedRef = useRef(false);
  const ssoRunIdRef = useRef(0);
  const manualLogoutRef = useRef(false);
  const lastSyncedStaffSigRef = useRef('');
  const portalStaffRef = useRef<PortalStaffSyncInput[]>(portalStaffMembers);
  portalStaffRef.current = portalStaffMembers;
  const portalUserRef = useRef(portalUser);
  portalUserRef.current = portalUser;
  const getFirebaseIdTokenRef = useRef(getFirebaseIdToken);
  getFirebaseIdTokenRef.current = getFirebaseIdToken;
  const langRef = useRef(lang);
  langRef.current = lang;
  const [vaultDesigFilter, setVaultDesigFilter] = useState('ALL');
  const [vaultDivisionFilter, setVaultDivisionFilter] = useState('ALL');

  useEffect(() => {
    setLang(mainLang);
  }, [mainLang]);

  useEffect(() => {
    setTheme(mainTheme);
  }, [mainTheme]);

  useEffect(() => {
    setPfmsFirestoreContext(
      portalUser
        ? {
            officeId: officeId || 'MATARA_KS',
            districtId: districtId || 'MATARA',
            officeName,
            portalUser,
            portalStaffMembers,
          }
        : null
    );
  }, [officeId, districtId, officeName, portalUser, portalStaffMembers]);

  // Re-validate cached sessionStorage session against the authoritative portal role/scope
  // so stale ADMIN_VIEWER / ['*'] scopes from earlier builds never persist across logins.
  useEffect(() => {
    if (!statusLoaded || status.mode !== 'firestore' || !portalUser || !session) return;
    if (session.mode !== 'firestore') return;
    let cancelled = false;
    (async () => {
      const res = await pfmsApi.launchPortalFirestore();
      if (cancelled || !res.ok || !res.session) return;
      const expected = res.session.user;
      const current = session.user;
      const rolesMatch =
        JSON.stringify([...(current.roles || [])].sort()) ===
        JSON.stringify([...(expected.roles || [])].sort());
      const scopeMatch =
        JSON.stringify([...(current.assignedDesignations || [])].sort()) ===
        JSON.stringify([...(expected.assignedDesignations || [])].sort());
      const identityMatch =
        normalizeNic(current.nicNo) === normalizeNic(expected.nicNo) &&
        String(current.division || '') === String(expected.division || '');
      if (!rolesMatch || !scopeMatch || !identityMatch) {
        setSession(res.session);
        setSelectedStaff(null);
        setStaffList([]);
        if (!canViewStaffDirectory(expected)) {
          setActiveTab('my_profile');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusLoaded, status.mode, portalUser, session, officeId, districtId, officeName]);

  useEffect(() => {
    try {
      if (session && (session.mode === 'gas' || session.mode === 'firestore')) {
        window.sessionStorage.setItem(sessionStorageKey, JSON.stringify(session));
      } else {
        window.sessionStorage.removeItem(sessionStorageKey);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [session, sessionStorageKey]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const refreshStatus = useCallback(async () => {
    try {
      const s = await pfmsApi.getStatus();
      setStatus(s);
    } catch {
      setStatus({ initialized: false, mode: 'sandbox', gasUrl: '', totalStaffCount: 0 });
    } finally {
      setStatusLoaded(true);
    }
  }, []);

  useEffect(() => {
    ssoAttemptedRef.current = false;
    ssoRunIdRef.current += 1;
    setSsoBusy(false);
    setInjectedGasUrl(externalGasUrl ? externalGasUrl : null, externalGasUrl !== undefined);
    setSelectedStaff(null);
    setSession((prev) => {
      if (!prev) return null;
      if (externalGasUrl && prev.mode !== 'gas') return null;
      if (externalGasUrl === '' && prev.mode === 'gas') return null;
      return prev;
    });
    void refreshStatus();
  }, [externalGasUrl, officeId, refreshStatus]);

  const loadStaffRecords = useCallback(async (activeSession: AuthSession) => {
    setLoadingStaff(true);
    setStaffLoadError('');
    try {
      const res = await pfmsApi.getStaff(activeSession);
      const currentPortalStaff = portalStaffRef.current || [];
      if (res.ok && res.records) {
        if (
          activeSession.mode === 'gas' &&
          canViewStaffDirectory(activeSession.user) &&
          currentPortalStaff.length > 0
        ) {
          const syncedFromPortal = pfmsApi.syncPortalStaff(currentPortalStaff);
          const merged = [...res.records];
          const existingNics = new Set(merged.map((r) => normalizeNic(r.NIC_NO)).filter(Boolean));
          const existingEmails = new Set(
            merged.map((r) => String(r.EMAIL || '').trim().toLowerCase()).filter(Boolean)
          );
          for (const p of syncedFromPortal) {
            const pNic = normalizeNic(p.NIC_NO);
            const pEmail = String(p.EMAIL || '').trim().toLowerCase();
            if ((pNic && existingNics.has(pNic)) || (pEmail && existingEmails.has(pEmail))) {
              continue;
            }
            merged.push(p);
          }
          setStaffList(merged);
        } else {
          setStaffList(res.records);
        }
      } else {
        const maybeErr = (res as { error?: string }).error;
        const msg = String(res.message || '');
        if (
          maybeErr === 'SESSION_EXPIRED' ||
          maybeErr === 'ACCOUNT_DISABLED' ||
          /session expired|invalid token|unauthorized|sign in/i.test(msg)
        ) {
          setSession(null);
          setStaffList([]);
          ssoAttemptedRef.current = false;
          return;
        }
        setStaffLoadError(msg || 'Unable to load staff records.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid token|unauthorized|sign in/i.test(msg)) {
        setSession(null);
        setStaffList([]);
        ssoAttemptedRef.current = false;
        return;
      }
      setStaffLoadError(msg || 'Unable to load staff records.');
    } finally {
      setLoadingStaff(false);
    }
  }, []);

  useEffect(() => {
    if (!portalStaffMembers || portalStaffMembers.length === 0) return;
    const sig = portalStaffMembers
      .map((m) => `${m.uid}:${m.nic || ''}:${m.displayName}:${m.designation || ''}:${m.staffDivision || ''}:${m.status || ''}`)
      .join('|');
    if (sig === lastSyncedStaffSigRef.current) return;
    lastSyncedStaffSigRef.current = sig;
    pfmsApi.syncPortalStaff(portalStaffMembers);
    if (session) {
      void loadStaffRecords(session);
    }
  }, [portalStaffMembers, session, loadStaffRecords]);

  useEffect(() => {
    if (session && staffList.length === 0 && !loadingStaff) {
      loadStaffRecords(session);
    }
  }, [session, staffList.length, loadingStaff, loadStaffRecords]);

  const handleLoginSuccess = useCallback(async (newSession: AuthSession) => {
    manualLogoutRef.current = false;
    setGlobalNotice('');
    setSession(newSession);
    setSelectedStaff(null);
    if (canViewStaffDirectory(newSession.user)) {
      setActiveTab('registry');
    } else {
      setActiveTab('my_profile');
    }
    await loadStaffRecords(newSession);
  }, [loadStaffRecords]);

  useEffect(() => {
    if (!statusLoaded) return;
    if (session || manualLogoutRef.current) return;
    if (ssoAttemptedRef.current) return;
    const activePortalUser = portalUserRef.current;
    const activeTokenGetter = getFirebaseIdTokenRef.current;
    if (!activePortalUser && !activeTokenGetter) return;

    ssoAttemptedRef.current = true;
    const runId = ++ssoRunIdRef.current;
    setSsoBusy(true);

    (async () => {
      try {
        if (status.mode === 'firestore') {
          const fsRes = await pfmsApi.launchPortalFirestore();
          if (runId !== ssoRunIdRef.current) return;
          if (fsRes.ok && fsRes.session) {
            await handleLoginSuccess(fsRes.session);
            return;
          }
          if (activePortalUser) {
            const sbRes = await pfmsApi.launchPortalSandbox(activePortalUser, portalStaffRef.current);
            if (runId === ssoRunIdRef.current && sbRes.ok && sbRes.session) {
              await handleLoginSuccess(sbRes.session);
            }
          }
          return;
        }

        if (status.mode === 'sandbox') {
          if (!activePortalUser) return;
          const sbRes = await pfmsApi.launchPortalSandbox(activePortalUser, portalStaffRef.current);
          if (runId === ssoRunIdRef.current && sbRes.ok && sbRes.session) {
            await handleLoginSuccess(sbRes.session);
          }
          return;
        }

        if (activeTokenGetter) {
          const idToken = await activeTokenGetter();
          if (idToken && runId === ssoRunIdRef.current) {
            const res = await pfmsApi.ssoLoginFirebase(idToken);
            if (runId === ssoRunIdRef.current && res.ok && res.session) {
              await handleLoginSuccess(res.session);
              return;
            }
          }
        }

        // Bypass standalone Login page: launch directly into Personal Files Dashboard with Portal identity
        if (runId === ssoRunIdRef.current && activePortalUser) {
          const sbRes = await pfmsApi.launchPortalSandbox(activePortalUser, portalStaffRef.current);
          if (runId === ssoRunIdRef.current && sbRes.ok && sbRes.session) {
            await handleLoginSuccess(sbRes.session);
            if (sbRes.session.mode !== 'firestore') {
              const curLang = langRef.current;
              setGlobalNotice(
                curLang === 'si'
                  ? 'ප්‍රධාන පද්ධති ගිණුමෙන් සෘජුවම පුද්ගලික ලිපිගොනු පුවරුවට පිවිස ඇත.'
                  : curLang === 'ta'
                    ? 'பிரதான கணக்கின் மூலம் நேரடியாக உள்நுழைந்துள்ளீர்கள்.'
                    : 'Opened Personal Files dashboard directly from your portal account.'
              );
            }
          }
        }
      } catch {
        // Fallback directly into Dashboard instead of showing a blocking login page
        if (runId === ssoRunIdRef.current && activePortalUser) {
          try {
            const sbRes = await pfmsApi.launchPortalSandbox(activePortalUser, portalStaffRef.current);
            if (runId === ssoRunIdRef.current && sbRes.ok && sbRes.session) {
              await handleLoginSuccess(sbRes.session);
            }
          } catch {
            // Leave fallback notice blank
          }
        }
      } finally {
        if (runId === ssoRunIdRef.current) {
          setSsoBusy(false);
        }
      }
    })();
  }, [statusLoaded, status.mode, session, officeId, externalGasUrl, handleLoginSuccess]);

  const handleSignOut = () => {
    manualLogoutRef.current = true;
    setSession(null);
    setStaffList([]);
    setSelectedStaff(null);
    setEditingStaff(undefined);
  };

  const handleSelfDemoted = () => {
    manualLogoutRef.current = false;
    ssoAttemptedRef.current = false;
    setSession(null);
    setStaffList([]);
    setSelectedStaff(null);
    setEditingStaff(undefined);
    setGlobalNotice(
      lang === 'si'
        ? 'System Admin බලය පවරා දෙන ලදී. ඔබේ ප්‍රධාන පද්ධති ගිණුමෙන් සැසිය යාවත්කාලීන වේ.'
        : lang === 'ta'
          ? 'System Admin அதிகாரம் மாற்றப்பட்டது. பிரதான கணக்கின் மூலம் அமர்வு புதுப்பிக்கப்படுகிறது.'
          : 'System Admin role handed over. Reloading session with your portal account.'
    );
  };

  const myStaffRecord = useMemo(() => {
    if (!session) return null;
    const myNic = normalizeNic(session.user.nicNo);
    return staffList.find((s) => normalizeNic(s.NIC_NO) === myNic) || null;
  }, [session, staffList]);

  const availableDesignations = useMemo(
    () => Array.from(new Set(staffList.map((s) => s.DESIGNATION).filter(Boolean))).sort(),
    [staffList]
  );

  const handleSaveStaff = async (record: StaffRecord) => {
    if (!session) return;
    const res = await pfmsApi.upsertStaff(session, record);
    if (!res.ok) {
      throw new Error(res.message || 'Unable to save personal file.');
    }
    await loadStaffRecords(session);
    if (selectedStaff && normalizeNic(selectedStaff.NIC_NO) === normalizeNic(record.NIC_NO)) {
      setSelectedStaff(record);
    }
  };

  const handleOpenStaffByNic = (nicNo: string) => {
    const match = staffList.find((s) => normalizeNic(s.NIC_NO) === normalizeNic(nicNo));
    if (match) {
      setSelectedStaff(match);
      setActiveTab('registry');
    }
  };

  if (!statusLoaded || ssoBusy) {
    return (
      <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex items-center justify-center text-xs text-slate-600 dark:text-slate-400">
        {ssoBusy
          ? lang === 'si'
            ? 'පුද්ගලික ලිපිගොනු පද්ධතියට ස්වයංක්‍රීයව පිවිසෙමින් පවතී...'
            : lang === 'ta'
              ? 'தனிப்பட்ட கோப்பு அமைப்பில் தானாக உள்நுழைகிறது...'
              : 'Signing into Personal Files automatically...'
          : 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · පුද්ගලික ලිපිගොනු පද්ධතිය පූරණය වෙමින් පවතී...'}
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-[420px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {lang === 'si'
            ? 'පුද්ගලික ලිපිගොනු පද්ධතියට පිවිසීමට කරුණාකර ප්‍රධාන e-Gov පද්ධතිය හරහා පිවිසෙන්න.'
            : lang === 'ta'
              ? 'தனிப்பட்ட கோப்புகள் அமைப்பை அணுக பிரதான e-Gov தளத்தின் மூலம் உள்நுழையவும்.'
              : 'Please sign in through the main e-Gov Portal to access Personal Files.'}
        </p>
        {globalNotice && (
          <p className="max-w-md text-xs text-teal-800 dark:text-teal-300">{globalNotice}</p>
        )}
        {portalUser && (
          <button
            type="button"
            onClick={() => {
              manualLogoutRef.current = false;
              ssoAttemptedRef.current = false;
              setStatusLoaded(false);
              void refreshStatus();
            }}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {lang === 'si'
              ? 'ප්‍රධාන ගිණුමෙන් නැවත විවෘත කරන්න'
              : lang === 'ta'
                ? 'பிரதான கணக்கின் மூலம் மீண்டும் திறக்கவும்'
                : 'Open with Portal Account'}
          </button>
        )}
      </div>
    );
  }

  const ui = getUi(lang);
  const modeLabel =
    session.mode === 'gas'
      ? ui.liveGoogleSheets
      : session.mode === 'firestore'
        ? lang === 'si'
          ? 'ඒකාබද්ධ Cloud දත්ත සමුදාය'
          : lang === 'ta'
            ? 'ஒருங்கிணைந்த Cloud தரவுத்தளம்'
            : 'Unified Cloud Database'
        : ui.sandboxPreview;
  const user = session.user;
  const isSuperAdmin = hasRole(user, 'SUPER_ADMIN');
  const isSysAdmin = hasRole(user, 'SYSTEM_ADMIN');
  const canManageSystem = isSuperAdmin || isSysAdmin;
  const canViewAll = canViewStaffDirectory(user);

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }> = [
    {
      id: 'my_profile',
      label: ui.nav.my_profile,
      icon: UserCheck,
      visible: true,
    },
    {
      id: 'registry',
      label: ui.nav.registry,
      icon: Users,
      visible: canViewAll,
    },
    {
      id: 'hr_alerts',
      label: ui.nav.hr_alerts,
      icon: Bell,
      visible: true,
    },
    {
      id: 'tsv_sync',
      label: ui.nav.tsv_sync,
      icon: ClipboardPaste,
      visible: canManageSystem,
    },
    {
      id: 'role_admin',
      label: ui.nav.role_admin,
      icon: ShieldAlert,
      visible: canManageSystem,
    },
    {
      id: 'deploy_ideas',
      label: ui.nav.deploy_ideas,
      icon: CloudCog,
      visible: canManageSystem,
    },
    {
      id: 'super_vault',
      label: ui.nav.super_vault,
      icon: FileText,
      visible: isSuperAdmin,
    },
  ];

  const activeNav = navItems.filter((n) => n.visible);
  const effectiveTab: WorkspaceTab = (() => {
    if (activeTab === 'registry' && !canViewAll) return 'my_profile';
    if (
      (activeTab === 'tsv_sync' || activeTab === 'role_admin' || activeTab === 'deploy_ideas') &&
      !canManageSystem
    ) {
      return canViewAll ? 'registry' : 'my_profile';
    }
    if (activeTab === 'super_vault' && !isSuperAdmin) {
      return canViewAll ? 'registry' : 'my_profile';
    }
    return activeTab;
  })();
  const currentTabTitle = activeNav.find((n) => n.id === effectiveTab)?.label || ui.common.workspace;

  return (
    <div className="min-h-[720px] rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex relative transition-colors duration-200 shadow-sm">
      {/* Ambient Glassmorphism Backdrop Mesh */}
      <div className="no-print absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
        <div className="absolute -top-32 -left-24 w-[42rem] h-[42rem] rounded-full bg-gradient-to-br from-teal-400/20 via-cyan-300/15 to-transparent dark:from-teal-500/20 dark:via-emerald-500/10 blur-3xl" />
        <div className="absolute top-1/3 -right-32 w-[38rem] h-[38rem] rounded-full bg-gradient-to-tl from-sky-400/15 via-teal-300/10 to-transparent dark:from-sky-500/15 dark:via-indigo-500/10 blur-3xl" />
        <div className="absolute -bottom-36 left-1/3 w-[34rem] h-[34rem] rounded-full bg-gradient-to-tr from-emerald-400/15 via-teal-200/10 to-transparent dark:from-emerald-500/15 dark:via-teal-700/10 blur-3xl" />
      </div>

      {/* Sidebar Navigation (Desktop Glass) */}
      <aside className="no-print hidden lg:flex lg:w-60 lg:flex-col lg:shrink-0 z-20 bg-white/75 dark:bg-slate-900/70 backdrop-blur-xl border-r border-slate-200/80 dark:border-white/10">
        <div className="h-16 px-5 border-b border-slate-200/80 dark:border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-800 dark:bg-teal-600 shadow-sm flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{ui.appTitle}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {modeLabel}
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {activeNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSelectedStaff(null);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-xl transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-teal-800 dark:bg-teal-600 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-white/10 space-y-3 bg-white/35 dark:bg-slate-950/30">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {lang === 'en' ? user.fullNameEnglish || user.fullName : user.fullName || user.fullNameEnglish}
            </p>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">{user.nicNo}</p>
            <p className="text-[11px] text-teal-800 dark:text-teal-300 mt-0.5 truncate">
              {user.roles.map((r) => formatRoleLabel(r)[lang]).join(' · ')}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl h-full flex flex-col border-r border-slate-200/80 dark:border-white/10 z-10">
            <div className="h-14 px-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ui.appTitle}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 dark:text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-3 pt-3 pb-1 flex items-center gap-1">
              {(['si', 'ta', 'en'] as TrilingualLang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    lang === code
                      ? 'bg-teal-800 dark:bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {code === 'si' ? 'සිංහල' : code === 'ta' ? 'தமிழ்' : 'English'}
                </button>
              ))}
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {activeNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSelectedStaff(null);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-xl ${
                      active
                        ? 'bg-teal-800 dark:bg-teal-600 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200/80 dark:border-white/10">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-center gap-2 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-lg"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                {theme === 'dark' ? ui.common.lightMode : ui.common.darkMode}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 Clean Zones */}
        {!embedded && (
        <header className="no-print h-16 bg-white/70 dark:bg-slate-900/65 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10 px-4 sm:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={ui.common.openMenu}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate whitespace-nowrap">
              {selectedStaff
                ? `${currentTabTitle} / ${lang === 'en' ? selectedStaff.FULL_NAME_ENGLISH || selectedStaff.NIC_NO : selectedStaff.FULL_NAME || selectedStaff.FULL_NAME_ENGLISH || selectedStaff.NIC_NO}`
                : `${ui.appTitle.split('·')[0].trim()} / ${currentTabTitle}`}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1 p-1 bg-slate-200/60 dark:bg-slate-800/70 backdrop-blur-md border border-slate-200/70 dark:border-white/10 rounded-xl shrink-0">
            {(['si', 'ta', 'en'] as TrilingualLang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  lang === code
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {code === 'si' ? 'සිංහල' : code === 'ta' ? 'தமிழ்' : 'English'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              title={ui.common.themeToggle}
              aria-label={ui.common.themeToggle}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/70 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 hover:bg-white dark:hover:bg-white/15 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-700" />
              )}
              <span className="hidden md:inline">
                {theme === 'dark' ? ui.common.lightMode : ui.common.darkMode}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('my_profile')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/70 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 hover:bg-white dark:hover:bg-white/15 rounded-xl whitespace-nowrap shrink-0 transition-colors"
            >
              {user.staffId || user.nicNo}
            </button>
          </div>
        </header>
        )}

        {embedded && (
          <div className="no-print lg:hidden px-4 py-2.5 bg-white/75 dark:bg-slate-900/75 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={ui.common.openMenu}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-4 h-4" />
              <span>{currentTabTitle}</span>
            </button>
            <span className="text-[11px] font-medium text-teal-800 dark:text-teal-300 truncate">
              {modeLabel}
            </span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {effectiveTab === 'my_profile' && (
            myStaffRecord ? (
              <StaffDossierView
                session={session}
                staff={myStaffRecord}
                currentUser={user}
                lang={lang}
                officeId={officeId}
                districtId={districtId}
                officeName={officeName}
                onLangChange={setLang}
                onEdit={(rec) => setEditingStaff(rec)}
              />
            ) : (
              <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 pb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {lang === 'en' ? user.fullNameEnglish || user.fullName : user.fullName || user.fullNameEnglish}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {user.designation} · {user.division}
                    </p>
                  </div>
                  <span className="inline-flex items-center px-3 py-1 rounded-xl text-xs font-semibold bg-teal-800/10 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 border border-teal-500/20 w-fit">
                    {user.roles.map((r) => formatRoleLabel(r)[lang]).join(' · ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 glass-subtle rounded-xl">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{ui.common.workspace}</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                      {modeLabel}
                    </p>
                  </div>
                  <div className="p-4 glass-subtle rounded-xl">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Portal ID / NIC</p>
                    <p className="text-sm font-mono font-semibold text-slate-900 dark:text-white mt-1">
                      {user.nicNo}
                    </p>
                  </div>
                  <div className="p-4 glass-subtle rounded-xl">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{ui.nav.hr_alerts}</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('hr_alerts')}
                      className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{ui.nav.hr_alerts}</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {ui.noProfileFoundDesc}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSelfNameBoard(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    <IdCard className="w-4 h-4" />
                    <span>
                      {lang === 'si'
                        ? 'නාම පුවරුව සහ නිල හැඳුනුම්පත (QR)'
                        : lang === 'ta'
                          ? 'பெயர்ப்பலகை & அடையாள அட்டை'
                          : 'Print Name Board & ID Card (QR)'}
                    </span>
                  </button>
                  {canViewAll && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('registry')}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-teal-800 dark:bg-teal-600 text-white hover:bg-teal-700 transition-colors cursor-pointer"
                    >
                      <Users className="w-4 h-4" />
                      <span>{ui.nav.registry}</span>
                    </button>
                  )}
                </div>
              </div>
            )
          )}

          {effectiveTab === 'registry' && canViewAll && (
            selectedStaff ? (
              <StaffDossierView
                session={session}
                staff={selectedStaff}
                currentUser={user}
                lang={lang}
                officeId={officeId}
                districtId={districtId}
                officeName={officeName}
                onLangChange={setLang}
                onEdit={(rec) => setEditingStaff(rec)}
                onBack={() => setSelectedStaff(null)}
              />
            ) : (
              <StaffRegistryView
                staffList={staffList}
                currentUser={user}
                lang={lang}
                loading={loadingStaff}
                loadError={staffLoadError}
                initialDesigFilter={vaultDesigFilter}
                initialDivisionFilter={vaultDivisionFilter}
                onRefresh={() => loadStaffRecords(session)}
                onSelectStaff={(s) => setSelectedStaff(s)}
                onEditStaff={(s) => setEditingStaff(s)}
                onAddNew={() => setEditingStaff(null)}
              />
            )
          )}

          {effectiveTab === 'hr_alerts' && (
            <HrAlertsView
              staffList={staffList}
              lang={lang}
              onOpenStaffByNic={handleOpenStaffByNic}
            />
          )}

          {effectiveTab === 'tsv_sync' && canManageSystem && (
            <TsvSyncView
              session={session}
              staffList={staffList}
              lang={lang}
              onRefreshStaff={() => loadStaffRecords(session)}
              onViewRegistry={() => {
                setSelectedStaff(null);
                setActiveTab('registry');
              }}
            />
          )}

          {effectiveTab === 'role_admin' && canManageSystem && (
            <RoleManagementView
              session={session}
              staffList={staffList}
              lang={lang}
              onSelfDemoted={handleSelfDemoted}
              onRolesSaved={async (savedNic) => {
                if (normalizeNic(savedNic) === normalizeNic(session.user.nicNo)) {
                  const res = await pfmsApi.launchPortalFirestore();
                  if (res.ok && res.session) {
                    setSession(res.session);
                    await loadStaffRecords(res.session);
                  }
                }
              }}
            />
          )}

          {effectiveTab === 'deploy_ideas' && canManageSystem && (
            <DeploymentAndIdeasView
              session={session}
              lang={lang}
              onReconnect={async () => {
                manualLogoutRef.current = false;
                ssoAttemptedRef.current = false;
                setSession(null);
                await refreshStatus();
              }}
            />
          )}

          {effectiveTab === 'super_vault' && isSuperAdmin && (
            <div className="space-y-6">
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {ui.superVault.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {ui.superVault.desc}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 glass-subtle rounded-xl">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{ui.superVault.totalFiles}</p>
                    <p className="text-xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-1">
                      {staffList.length}
                    </p>
                  </div>
                  <div className="p-4 glass-subtle rounded-xl">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{ui.superVault.backendMode}</p>
                    <p className="text-xl font-semibold text-teal-800 dark:text-teal-300 mt-1">
                      {modeLabel}
                    </p>
                  </div>
                  <div className="p-4 glass-subtle rounded-xl">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{ui.superVault.visibilityShield}</p>
                    <p className="text-xl font-semibold text-slate-900 dark:text-white mt-1">
                      {ui.superVault.hiddenValue}
                    </p>
                  </div>
                </div>
              </div>

              <StaffAnalyticsDashboard
                staffList={staffList}
                currentUser={user}
                lang={lang}
                loading={loadingStaff}
                activeDesigFilter={vaultDesigFilter}
                activeDivisionFilter={vaultDivisionFilter}
                onSelectDesignation={setVaultDesigFilter}
                onSelectDivision={setVaultDivisionFilter}
                onClearFilters={() => {
                  setVaultDesigFilter('ALL');
                  setVaultDivisionFilter('ALL');
                }}
                onOpenRegistry={() => {
                  setSelectedStaff(null);
                  setActiveTab('registry');
                }}
              />
            </div>
          )}
        </main>
      </div>

      {/* Staff Add / Edit Modal */}
      {editingStaff !== undefined && (
        <StaffEditorModal
          initialRecord={editingStaff}
          currentUser={user}
          lang={lang}
          availableDesignations={availableDesignations}
          onSave={handleSaveStaff}
          onClose={() => setEditingStaff(undefined)}
        />
      )}

      {showSelfNameBoard && (
        <OfficerNameBoardAndIdCardModal
          profile={{
            uid: portalUser?.uid,
            nic: user.nicNo,
            staffId: user.staffId || user.nicNo,
            fullNameSi: user.fullName || user.fullNameEnglish || user.nicNo,
            fullNameEn: user.fullNameEnglish || user.fullName || user.nicNo,
            designationSi: user.designation || 'Officer',
            designationEn: user.designation || 'Officer',
            division: user.division || '',
            officeId,
            districtId,
            officeNameSi: officeName || 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
            officeNameEn: officeName || 'Matara Divisional Secretariat',
            officeNameTa: officeName || 'மாத்தறை பிரதேச செயலகம்',
          }}
          lang={lang}
          onClose={() => setShowSelfNameBoard(false)}
        />
      )}
    </div>
  );
}
