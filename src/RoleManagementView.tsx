import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  KeyRound,
  RotateCcw,
  Search,
  Shield,
  UserCog,
  X,
} from 'lucide-react';
import { pfmsApi } from '../services/apiClient';
import {
  AuditLogEntry,
  AuthSession,
  RoleType,
  StaffRecord,
  TrilingualLang,
  UserAccount,
} from '../types/staff';
import { getUi } from '../utils/i18n';
import { formatRoleLabel, hasRole } from '../utils/staffHelpers';
import { CANONICAL_BRANCHES_10 } from '../../../utils/canonicalBranches';

interface RoleManagementViewProps {
  session: AuthSession;
  staffList: StaffRecord[];
  lang: TrilingualLang;
  onSelfDemoted: () => void;
  onRolesSaved?: (targetNic: string) => void;
}

export const RoleManagementView: React.FC<RoleManagementViewProps> = ({
  session,
  staffList,
  lang,
  onSelfDemoted,
  onRolesSaved,
}) => {
  const ui = getUi(lang);
  const t = ui.roles;

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | RoleType>('ALL');

  // Role edit modal
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editRoles, setEditRoles] = useState<RoleType[]>(['OFFICER']);
  const [editDesignations, setEditDesignations] = useState<string[]>([]);
  const [customDesig, setCustomDesig] = useState('');
  const [savingRoles, setSavingRoles] = useState(false);

  // Transfer System Admin
  const [transferSearch, setTransferSearch] = useState('');
  const [transferTargetNic, setTransferTargetNic] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState(false);

  // Common Password Update
  const [newCommonPass, setNewCommonPass] = useState('');

  const allDesignations = useMemo(
    () => Array.from(new Set(staffList.map((s) => s.DESIGNATION).filter(Boolean))).sort(),
    [staffList]
  );

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, lRes] = await Promise.all([
        pfmsApi.listUsers(session),
        pfmsApi.getAuditLogs(session),
      ]);
      if (uRes.ok && uRes.users) {
        setUsers(uRes.users);
      } else if (!uRes.ok && uRes.message) {
        setError(uRes.message);
      }
      if (lRes.ok && lRes.logs) setLogs(lRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [session.token]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const userRoles = Array.isArray(u.roles) ? u.roles : ['OFFICER'];
      if (roleFilter !== 'ALL' && !userRoles.includes(roleFilter)) return false;
      if (!q) return true;
      return (
        String(u.fullName || '').toLowerCase().includes(q) ||
        String(u.fullNameEnglish || '').toLowerCase().includes(q) ||
        String(u.nicNo || '').toLowerCase().includes(q) ||
        String(u.staffId || '').toLowerCase().includes(q) ||
        String(u.designation || '').toLowerCase().includes(q) ||
        String(u.division || '').toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter]);

  const startEditUser = (u: UserAccount) => {
    const safeRoles: RoleType[] =
      Array.isArray(u.roles) && u.roles.length > 0 ? [...u.roles] : ['OFFICER'];
    const safeDesigs = Array.isArray(u.assignedDesignations) ? [...u.assignedDesignations] : [];
    setEditingUser(u);
    setEditRoles(safeRoles);
    setEditDesignations(safeDesigs);
    setCustomDesig('');
    setMessage('');
    setError('');
  };

  const toggleRole = (role: RoleType) => {
    if (role === 'OFFICER') return;
    setEditRoles((prev) => {
      const removing = prev.includes(role);
      const next = removing ? prev.filter((r) => r !== role) : [...prev, role];
      if (!removing && role === 'SUBJECT_OFFICER' && editDesignations.length === 0) {
        setEditDesignations(['*']);
      }
      if (!removing && role === 'SECTION_HEAD' && editDesignations.length === 0 && editingUser?.division) {
        setEditDesignations([editingUser.division]);
      }
      return next;
    });
  };

  const toggleDesignation = (desig: string) => {
    setEditDesignations((prev) =>
      prev.includes(desig) ? prev.filter((d) => d !== desig) : [...prev, desig]
    );
  };

  const handleSaveRoles = async () => {
    if (!editingUser) return;
    setSavingRoles(true);
    setError('');
    setMessage('');
    try {
      const needsScope =
        editRoles.includes('SUBJECT_OFFICER') || editRoles.includes('SECTION_HEAD');
      const res = await pfmsApi.assignRoles(
        session,
        editingUser.nicNo,
        editRoles,
        needsScope ? editDesignations : []
      );
      if (!res.ok) {
        setError(res.message || 'භූමිකා යාවත්කාලීන කිරීමට නොහැකි විය.');
      } else {
        setMessage(
          `${editingUser.fullName || editingUser.fullNameEnglish || editingUser.nicNo} (${editingUser.nicNo}) සඳහා භූමිකා සාර්ථකව යාවත්කාලීන කරන ලදී.`
        );
        const savedNic = editingUser.nicNo;
        setEditingUser(null);
        await loadData();
        onRolesSaved?.(savedNic);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'භූමිකා යාවත්කාලීන කිරීමේ දෝෂයකි.');
    } finally {
      setSavingRoles(false);
    }
  };

  const handleResetUserPassword = async (nicNo: string) => {
    setError('');
    setMessage('');
    try {
      const res = await pfmsApi.resetToCommonPassword(session, nicNo);
      if (!res.ok) setError(res.message || 'මුරපදය යළි සැකසීම අසාර්ථකයි.');
      else setMessage(`${nicNo} සඳහා මුරපදය ආයතනයේ පොදු මුරපදයට යළි සකසන ලදී.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error resetting password.');
    }
  };

  const handleUpdateCommonPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await pfmsApi.updateCommonPassword(session, newCommonPass);
      if (!res.ok) setError(res.message || 'පොදු මුරපදය යාවත්කාලීන කිරීම අසාර්ථකයි.');
      else {
        setMessage('කාර්යාලයේ පොදු මුරපදය සාර්ථකව යාවත්කාලීන කරන ලදී.');
        setNewCommonPass('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error updating Common Password.');
    }
  };

  const handleTransferSystemAdmin = async () => {
    if (!transferTargetNic) return;
    setError('');
    try {
      const res = await pfmsApi.transferSystemAdmin(session, transferTargetNic);
      if (!res.ok) {
        setError(res.message || 'System Admin භාරදීම අසාර්ථකයි.');
        return;
      }
      setConfirmTransfer(false);
      if (res.demotedSelf) {
        onSelfDemoted();
      } else {
        setMessage(`${transferTargetNic} වෙත System Admin බලය ලබා දෙන ලදී.`);
        setTransferTargetNic('');
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer error.');
    }
  };

  const isSuperAdmin = hasRole(session.user, 'SUPER_ADMIN');
  const transferableCandidates = useMemo(() => {
    const q = transferSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        const userRoles = Array.isArray(u.roles) ? u.roles : [];
        return u.nicNo !== session.user.nicNo && !userRoles.includes('SUPER_ADMIN');
      })
      .filter((u) => {
        if (!q) return true;
        return (
          String(u.fullName || '').toLowerCase().includes(q) ||
          String(u.fullNameEnglish || '').toLowerCase().includes(q) ||
          String(u.nicNo || '').toLowerCase().includes(q) ||
          String(u.designation || '').toLowerCase().includes(q)
        );
      });
  }, [users, session.user.nicNo, transferSearch]);

  const selectableRoles: RoleType[] = isSuperAdmin
    ? ['OFFICER', 'SECTION_HEAD', 'SUBJECT_OFFICER', 'ADMIN_VIEWER', 'SYSTEM_ADMIN']
    : ['OFFICER', 'SECTION_HEAD', 'SUBJECT_OFFICER', 'ADMIN_VIEWER'];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t.title}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.subtitle}</p>
      </div>

      {message && (
        <div className="p-3 bg-emerald-50/85 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-700/40 rounded-xl text-xs text-emerald-900 dark:text-emerald-200">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50/85 dark:bg-red-950/50 border border-red-200/80 dark:border-red-700/40 rounded-xl text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Multi-Role Users Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <UserCog className="w-4 h-4 text-teal-800 dark:text-teal-300 shrink-0" />
            <span>{t.matrixTitle(filteredUsers.length, users.length)}</span>
          </div>
          {isSuperAdmin && (
            <span className="text-xs font-medium text-teal-800 dark:text-teal-300">{t.superAdminActive}</span>
          )}
        </div>

        {/* Search & Filter Toolbar */}
        <div className="p-3.5 bg-white/40 dark:bg-slate-950/30 border-b border-slate-200/80 dark:border-white/10 grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | RoleType)}
              className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
            >
              <option value="ALL">{t.allRolesFilter}</option>
              <option value="SYSTEM_ADMIN">{formatRoleLabel('SYSTEM_ADMIN')[lang]}</option>
              <option value="SECTION_HEAD">{formatRoleLabel('SECTION_HEAD')[lang]}</option>
              <option value="SUBJECT_OFFICER">{formatRoleLabel('SUBJECT_OFFICER')[lang]}</option>
              <option value="ADMIN_VIEWER">{formatRoleLabel('ADMIN_VIEWER')[lang]}</option>
              <option value="OFFICER">{formatRoleLabel('OFFICER')[lang]}</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">{t.loadingUsers}</div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-xs text-slate-600 dark:text-slate-300">{t.noUsersMatch}</p>
            {(searchQuery || roleFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('ALL');
                }}
                className="px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/80 dark:bg-teal-900/40 hover:bg-teal-100 rounded-lg"
              >
                {ui.common.clearFilters}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-3 px-4 font-semibold">{t.colOfficerNic}</th>
                  <th className="py-3 px-4 font-semibold">{t.colDesignation}</th>
                  <th className="py-3 px-4 font-semibold">{t.colAssignedRoles}</th>
                  <th className="py-3 px-4 font-semibold">{t.colSubjectScope}</th>
                  <th className="py-3 px-4 font-semibold text-right">{t.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                {filteredUsers.map((u) => {
                  const userRoles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : (['OFFICER'] as RoleType[]);
                  const assignedDesigs = Array.isArray(u.assignedDesignations) ? u.assignedDesignations : [];
                  return (
                    <tr key={u.nicNo} className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {(lang === 'en' ? u.fullNameEnglish || u.fullName : u.fullName || u.fullNameEnglish) || u.nicNo}
                        </div>
                        <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{u.nicNo}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{u.designation || '—'}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-800 dark:text-slate-200">
                          {userRoles.map((r, idx) => (
                            <React.Fragment key={r}>
                              {idx > 0 && <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">/</span>}
                              <span className={r === 'SYSTEM_ADMIN' ? 'font-semibold text-teal-800 dark:text-teal-300' : ''}>
                                {formatRoleLabel(r)[lang]}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {userRoles.includes('SUBJECT_OFFICER') || userRoles.includes('SECTION_HEAD')
                          ? assignedDesigs.length
                            ? assignedDesigs.join(', ')
                            : t.noDesigAssigned
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditUser(u)}
                            className="px-2.5 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 border border-teal-200/70 dark:border-teal-500/30 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                          >
                            {t.editRolesBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetUserPassword(u.nicNo)}
                            title={t.resetPassTooltip}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle hover:bg-white dark:hover:bg-white/10 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {t.resetPassBtn}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Role Editor Modal */}
      {editingUser &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !savingRoles && setEditingUser(null)}
          >
            <div
              className="w-full max-w-3xl max-h-[90vh] glass-modal rounded-2xl flex flex-col overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-4 shrink-0">
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  {t.modalTitle(
                    (lang === 'en'
                      ? editingUser.fullNameEnglish || editingUser.fullName
                      : editingUser.fullName || editingUser.fullNameEnglish) || editingUser.nicNo,
                    editingUser.nicNo
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.modalSubtitle}</p>
              </div>
              <button
                type="button"
                disabled={savingRoles}
                onClick={() => setEditingUser(null)}
                aria-label={ui.common.close}
                className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {selectableRoles.map((roleKey) => {
                  const checked = editRoles.includes(roleKey);
                  const card = t.roleCards[roleKey];
                  return (
                    <label
                      key={roleKey}
                      className={`p-3.5 border rounded-xl cursor-pointer transition-colors ${
                        checked
                          ? 'border-teal-700 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/50'
                          : 'border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-white/5 hover:bg-white/80 dark:hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={roleKey === 'OFFICER'}
                          onChange={() => toggleRole(roleKey)}
                          className="rounded border-slate-300 dark:border-slate-600 text-teal-800 dark:text-teal-400 focus:ring-teal-700"
                        />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">{card.title}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 pl-6">{card.desc}</p>
                    </label>
                  );
                })}
              </div>

              {editRoles.includes('SECTION_HEAD') && (
                <div className="p-4 glass-subtle rounded-xl space-y-3 border border-amber-300/60 dark:border-amber-700/40">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {lang === 'si'
                      ? 'අංශ ප්‍රධානී (Section Head) — අධීක්ෂණය කරන අංශ තෝරන්න:'
                      : lang === 'ta'
                        ? 'பிரிவுத் தலைவர் — மேற்பார்வையிடும் பிரிவுகளைத் தேர்ந்தெடுக்கவும்:'
                        : 'Section Head — Select Branch(es) to Supervise:'}
                  </p>
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                    {CANONICAL_BRANCHES_10.map((br) => {
                      const label = br.shortSi;
                      const selected = editDesignations.includes(label) || editDesignations.includes(br.shortEn);
                      return (
                        <button
                          key={br.key}
                          type="button"
                          onClick={() => toggleDesignation(label)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            selected
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-white/10'
                          }`}
                        >
                          {br.code}. {lang === 'si' ? br.shortSi : lang === 'ta' ? br.shortTa : br.shortEn}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {editRoles.includes('SUBJECT_OFFICER') && (
                <div className="p-4 glass-subtle rounded-xl space-y-3">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{t.assignDesigsLabel}</p>
                  <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
                    {allDesignations.map((d) => {
                      const selected = editDesignations.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDesignation(d)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            selected
                              ? 'bg-teal-800 dark:bg-teal-600 text-white border-teal-800 dark:border-teal-500'
                              : 'bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-white/10'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => toggleDesignation('*')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        editDesignations.includes('*')
                          ? 'bg-teal-800 dark:bg-teal-600 text-white border-teal-800 dark:border-teal-500'
                          : 'bg-white/80 dark:bg-white/5 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-white/10'
                      }`}
                    >
                      {t.allDesigsOption}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 max-w-sm">
                    <input
                      type="text"
                      value={customDesig}
                      onChange={(e) => setCustomDesig(e.target.value)}
                      placeholder={t.customDesigPlaceholder}
                      className="flex-1 px-3 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customDesig.trim()) {
                          toggleDesignation(customDesig.trim());
                          setCustomDesig('');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 glass-subtle rounded-lg hover:bg-white dark:hover:bg-white/15"
                    >
                      {ui.common.add}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-3 shrink-0 bg-white/40 dark:bg-slate-950/40">
              <button
                type="button"
                disabled={savingRoles}
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                {ui.common.cancel}
              </button>
              <button
                type="button"
                disabled={savingRoles}
                onClick={handleSaveRoles}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 disabled:opacity-50"
              >
                {savingRoles ? t.savingRoleBtn : t.saveRoleBtn}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* System Admin Transfer & Common Password */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Transfer System Admin */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <ArrowRightLeft className="w-4 h-4 text-teal-800 dark:text-teal-300" />
            <span>{t.transferTitle}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{t.transferDesc}</p>
          <input
            type="text"
            value={transferSearch}
            onChange={(e) => setTransferSearch(e.target.value)}
            placeholder={t.transferSearchPlaceholder}
            className="w-full px-3 py-1.5 text-xs glass-input rounded-xl"
          />
          <select
            value={transferTargetNic}
            onChange={(e) => {
              setTransferTargetNic(e.target.value);
              setConfirmTransfer(false);
            }}
            className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
          >
            <option value="">{t.selectSuccessor}</option>
            {transferableCandidates.map((u) => (
              <option key={u.nicNo} value={u.nicNo}>
                {(lang === 'en' ? u.fullNameEnglish || u.fullName : u.fullName || u.fullNameEnglish) || u.nicNo} — {u.designation} ({u.nicNo})
              </option>
            ))}
          </select>

          {!confirmTransfer ? (
            <button
              type="button"
              disabled={!transferTargetNic}
              onClick={() => setConfirmTransfer(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 rounded-xl hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors"
            >
              {t.initiateTransferBtn}
            </button>
          ) : (
            <div className="p-3 bg-amber-50/90 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-700/40 rounded-xl space-y-2.5">
              <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
                {t.confirmHandoverTitle(transferTargetNic, !isSuperAdmin)}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTransferSystemAdmin}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800"
                >
                  {t.confirmHandoverBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmTransfer(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {ui.common.cancel}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Update Office Common Password */}
        <form onSubmit={handleUpdateCommonPassword} className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <KeyRound className="w-4 h-4 text-teal-800 dark:text-teal-300" />
            <span>{t.commonPassTitle}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{t.commonPassDesc}</p>
          <input
            type="password"
            required
            value={newCommonPass}
            onChange={(e) => setNewCommonPass(e.target.value)}
            placeholder={t.commonPassPlaceholder}
            className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 transition-colors"
          >
            {t.updateCommonPassBtn}
          </button>
        </form>
      </div>

      {/* Audit Trail */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
          <Shield className="w-4 h-4 text-teal-800 dark:text-teal-300" />
          <span>{t.auditTitle(logs.length)}</span>
        </div>
        {logs.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">{t.noAuditLogs}</div>
        ) : (
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/80 border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4 font-medium">{t.auditCols[0]}</th>
                  <th className="py-2.5 px-4 font-medium">{t.auditCols[1]}</th>
                  <th className="py-2.5 px-4 font-medium">{t.auditCols[2]}</th>
                  <th className="py-2.5 px-4 font-medium">{t.auditCols[3]}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-white/50 dark:hover:bg-white/5">
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {l.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2 px-4 font-mono text-slate-800 dark:text-slate-200">{l.actorNic}</td>
                    <td className="py-2 px-4 font-semibold text-slate-900 dark:text-white">{l.action}</td>
                    <td className="py-2 px-4 text-slate-600 dark:text-slate-300">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
