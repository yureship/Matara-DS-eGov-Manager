import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import { StaffRecord, TrilingualLang, UserAccount } from '../types/staff';
import { getUi } from '../utils/i18n';
import {
  canEditStaffRecord,
  canPrintAllStaff,
  exportStaffToTsv,
  formatTelHref,
  formatWhatsAppLink,
  getLocalizedField,
  hasRole,
} from '../utils/staffHelpers';
import {
  StaffAnalyticsDashboard,
  UNASSIGNED_DIVISION_KEY,
  UNSPECIFIED_DESIG_KEY,
} from './StaffAnalyticsDashboard';

interface StaffRegistryViewProps {
  staffList: StaffRecord[];
  currentUser: UserAccount;
  lang: TrilingualLang;
  loading: boolean;
  loadError?: string;
  initialDesigFilter?: string;
  initialDivisionFilter?: string;
  onRefresh?: () => Promise<void>;
  onSelectStaff: (staff: StaffRecord) => void;
  onEditStaff: (staff: StaffRecord) => void;
  onAddNew: () => void;
}

export const StaffRegistryView: React.FC<StaffRegistryViewProps> = ({
  staffList,
  currentUser,
  lang,
  loading,
  loadError,
  initialDesigFilter = 'ALL',
  initialDivisionFilter = 'ALL',
  onRefresh,
  onSelectStaff,
  onEditStaff,
  onAddNew,
}) => {
  const ui = getUi(lang);
  const t = ui.registry;
  const [search, setSearch] = useState('');
  const [desigFilter, setDesigFilter] = useState(initialDesigFilter);
  const [divisionFilter, setDivisionFilter] = useState(initialDivisionFilter);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setDesigFilter(initialDesigFilter);
  }, [initialDesigFilter]);

  useEffect(() => {
    setDivisionFilter(initialDivisionFilter);
  }, [initialDivisionFilter]);

  const designations = useMemo(
    () =>
      Array.from(
        new Set(staffList.map((s) => String(s.DESIGNATION || '').trim()).filter(Boolean))
      ).sort(),
    [staffList]
  );
  const hasUnspecifiedDesig = useMemo(
    () => staffList.some((s) => !String(s.DESIGNATION || '').trim()),
    [staffList]
  );

  const divisions = useMemo(
    () =>
      Array.from(
        new Set(
          staffList
            .map((s) => String(getLocalizedField(s, lang, 'DIVISION') || '').trim())
            .filter(Boolean)
        )
      ).sort(),
    [staffList, lang]
  );
  const hasUnassignedDivision = useMemo(
    () => staffList.some((s) => !String(getLocalizedField(s, lang, 'DIVISION') || '').trim()),
    [staffList, lang]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffList.filter((s) => {
      const rawDesig = String(s.DESIGNATION || '').trim();
      if (desigFilter === UNSPECIFIED_DESIG_KEY) {
        if (rawDesig !== '') return false;
      } else if (desigFilter !== 'ALL' && rawDesig !== desigFilter) {
        return false;
      }

      const divName = String(getLocalizedField(s, lang, 'DIVISION') || '').trim();
      if (divisionFilter === UNASSIGNED_DIVISION_KEY) {
        if (divName !== '') return false;
      } else if (divisionFilter !== 'ALL' && divName !== divisionFilter) {
        return false;
      }

      if (!q) return true;
      return (
        String(s.FULL_NAME || '').toLowerCase().includes(q) ||
        String(s.FULL_NAME_ENGLISH || '').toLowerCase().includes(q) ||
        String(s.FULL_NAME_TAMIL || '').toLowerCase().includes(q) ||
        String(s.NIC_NO || '').toLowerCase().includes(q) ||
        String(s.STAFF_ID || '').toLowerCase().includes(q) ||
        String(s.PERSONAL_FILE_NO || '').toLowerCase().includes(q) ||
        rawDesig.toLowerCase().includes(q) ||
        divName.toLowerCase().includes(q)
      );
    });
  }, [staffList, search, desigFilter, divisionFilter, lang]);

  const canAdd =
    hasRole(currentUser, 'SUPER_ADMIN') ||
    hasRole(currentUser, 'SYSTEM_ADMIN') ||
    hasRole(currentUser, 'SUBJECT_OFFICER');

  const isSubjectScoped =
    hasRole(currentUser, 'SUBJECT_OFFICER') &&
    !hasRole(currentUser, 'SYSTEM_ADMIN') &&
    !hasRole(currentUser, 'SUPER_ADMIN') &&
    !hasRole(currentUser, 'ADMIN_VIEWER');

  const handleCopyRow = async (e: React.MouseEvent, staff: StaffRecord) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(exportStaffToTsv([staff], false));
    setCopiedId(staff.NIC_NO);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Controls */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {t.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isSubjectScoped
              ? `${t.subtitleScope} ${(currentUser.assignedDesignations || []).join(', ') || ui.common.noData} · ${t.subtitleCount(filtered.length, staffList.length)}`
              : t.subtitleCount(filtered.length, staffList.length)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              disabled={loading}
              onClick={() => onRefresh()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {ui.common.refresh}
            </button>
          )}
          {canPrintAllStaff(currentUser) && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              {t.printRegister}
            </button>
          )}
          {canAdd && (
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addNewOfficer}
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div className="no-print p-3 bg-red-50/85 dark:bg-red-950/50 border border-red-200/80 dark:border-red-700/40 rounded-xl text-xs text-red-900 dark:text-red-200">
          {loadError}
        </div>
      )}

      {/* Smart Column Chart Analytics Dashboard */}
      <StaffAnalyticsDashboard
        staffList={staffList}
        currentUser={currentUser}
        lang={lang}
        loading={loading}
        activeDesigFilter={desigFilter}
        activeDivisionFilter={divisionFilter}
        onSelectDesignation={setDesigFilter}
        onSelectDivision={setDivisionFilter}
        onClearFilters={() => {
          setDesigFilter('ALL');
          setDivisionFilter('ALL');
        }}
      />

      {/* Filter Bar */}
      <div className="no-print grid grid-cols-1 md:grid-cols-12 gap-3 glass-panel p-3.5 rounded-2xl">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={desigFilter}
            onChange={(e) => setDesigFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
          >
            <option value="ALL">{t.allDesignations(designations.length)}</option>
            {designations.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            {hasUnspecifiedDesig && (
              <option value={UNSPECIFIED_DESIG_KEY}>{ui.dashboard.unspecifiedDesig}</option>
            )}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
          >
            <option value="ALL">{t.allDivisions(divisions.length)}</option>
            {divisions.map((div) => (
              <option key={div} value={div}>
                {div}
              </option>
            ))}
            {hasUnassignedDivision && (
              <option value={UNASSIGNED_DIVISION_KEY}>{ui.dashboard.unassignedLabel}</option>
            )}
          </select>
        </div>
      </div>

      {/* Print Heading */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h1 className="text-lg font-bold text-slate-900">
          MATARA DIVISIONAL SECRETARIAT — STAFF PERSONAL FILE REGISTER
        </h1>
        <p className="text-xs text-slate-600">
          Total Records: {filtered.length} · Designation Filter: {desigFilter} · Division Filter: {divisionFilter}
        </p>
      </div>

      {/* Data Grid */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-10 bg-slate-200/70 dark:bg-white/10 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {staffList.length > 0 ? t.emptyFilterTitle : t.emptyListTitle}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {staffList.length > 0 ? t.emptyFilterDesc(staffList.length) : t.emptyListDesc}
            </p>
            {(search || desigFilter !== 'ALL' || divisionFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDesigFilter('ALL');
                  setDivisionFilter('ALL');
                }}
                className="px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/80 dark:bg-teal-900/40 hover:bg-teal-100 rounded-lg"
              >
                {ui.common.clearFilters}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/75 border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 font-semibold">{t.colStaffFile}</th>
                  <th className="py-3 px-4 font-semibold">{t.colOfficerName}</th>
                  <th className="py-3 px-4 font-semibold">{t.colDesigDivision}</th>
                  <th className="py-3 px-4 font-semibold">{t.colNic}</th>
                  <th className="py-3 px-4 font-semibold">{t.colPhoneStatus}</th>
                  <th className="py-3 px-4 font-semibold text-right no-print">{t.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                {filtered.map((staff, idx) => {
                  const editable = canEditStaffRecord(currentUser, staff);
                  const displayName = getLocalizedField(staff, lang, 'FULL_NAME');
                  const division = getLocalizedField(staff, lang, 'DIVISION');
                  const statusText = getLocalizedField(staff, lang, 'EMPLOYMENT_STATUS');

                  return (
                    <tr
                      key={`${staff.NIC_NO}-${staff.STAFF_ID}-${idx}`}
                      onClick={() => onSelectStaff(staff)}
                      className="hover:bg-white/60 dark:hover:bg-white/5 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{staff.STAFF_ID || '—'}</div>
                        <div className="text-slate-500 dark:text-slate-400">{staff.PERSONAL_FILE_NO || '—'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{displayName || '—'}</div>
                        {lang !== 'en' && staff.FULL_NAME_ENGLISH && (
                          <div className="text-slate-500 dark:text-slate-400">{staff.FULL_NAME_ENGLISH}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-teal-800 dark:text-teal-300">{staff.DESIGNATION || '—'}</div>
                        <div className="text-slate-500 dark:text-slate-400">{division || '—'}</div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {staff.NIC_NO}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{staff.PHONE_NO || '—'}</div>
                        <div className="text-slate-500 dark:text-slate-400">{statusText || '—'}</div>
                      </td>
                      <td
                        className="py-3 px-4 text-right no-print"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {formatTelHref(staff.PHONE_NO) && (
                            <a
                              href={formatTelHref(staff.PHONE_NO)}
                              title={t.callTooltip}
                              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-white/80 dark:hover:bg-white/10 rounded-lg"
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                          )}
                          {formatWhatsAppLink(staff.WHATSAPP_NO || staff.PHONE_NO) && (
                            <a
                              href={formatWhatsAppLink(staff.WHATSAPP_NO || staff.PHONE_NO)}
                              target="_blank"
                              rel="noreferrer"
                              title={t.whatsappTooltip}
                              className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 rounded-lg"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectStaff(staff)}
                            title={t.viewFileTooltip}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-white/80 dark:hover:bg-white/10 rounded-lg"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {editable && (
                            <button
                              type="button"
                              onClick={() => onEditStaff(staff)}
                              title={t.editRecordTooltip}
                              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-white/80 dark:hover:bg-white/10 rounded-lg"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handleCopyRow(e, staff)}
                            title={t.copyRowTooltip}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-white/80 dark:hover:bg-white/10 rounded-lg"
                          >
                            {copiedId === staff.NIC_NO ? (
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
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
    </div>
  );
};
