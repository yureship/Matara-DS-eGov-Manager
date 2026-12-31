import React, { useMemo, useState } from 'react';
import { Briefcase, CalendarDays, Download, Printer, Search, Users } from 'lucide-react';
import { getLeaveStatusLabel, getLeaveTypeLabel, pickLang, trText, type Lang } from '../lib/i18n.ts';
import type {
  FieldDutyEntry,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  StaffDirectoryEntry,
  StaffUser,
} from '../types/leave.ts';
import { OfficerAutocomplete } from './OfficerAutocomplete.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';

interface StaffLeaveLookupTabProps {
  users: StaffUser[];
  requests: LeaveRequest[];
  fieldDuties?: FieldDutyEntry[];
  lang: Lang;
  onOpenPodu190: (officer: StaffUser) => void;
}

const ALL_LEAVE_TYPES: LeaveType[] = [
  'CASUAL',
  'VACATION',
  'LAPSED',
  'MEDICAL',
  'HALF_PAY',
  'HALF_DAY',
  'SHORT_LEAVE',
  'DUTY',
  'LIEU',
  'LOCAL',
  'FOREIGN',
  'MATERNITY',
  'PATERNITY',
  'NO_PAY',
];

function fmtDays(n: number): string {
  if (!n) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export const StaffLeaveLookupTab: React.FC<StaffLeaveLookupTabProps> = ({
  users,
  requests,
  fieldDuties = [],
  lang,
  onOpenPodu190,
}) => {
  const currentYear = new Date().getFullYear();

  const staffUsers = useMemo(
    () =>
      users
        .filter((u) => u.role !== 'SUPER_ADMIN')
        .slice()
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [users]
  );

  const directoryOptions = useMemo<StaffDirectoryEntry[]>(
    () =>
      staffUsers.map((u) => ({
        id: u.id,
        employeeCode: u.employeeCode,
        nic: u.nic,
        fullName: u.fullName,
        designation: u.designation,
        division: u.division,
        gnDivision: u.gnDivision,
        role: u.role,
        isClaimOfficer: Boolean(u.isClaimOfficer),
        avatarUrl: u.avatarUrl,
      })),
    [staffUsers]
  );

  const years = useMemo(() => {
    const set = new Set<number>([currentYear, currentYear - 1]);
    requests.forEach((r) => {
      const y = Number(r.startDate.slice(0, 4));
      if (Number.isFinite(y) && y >= 2015 && y <= 2035) set.add(y);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [requests, currentYear]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonthIso = todayIso.slice(0, 7);

  const [selectedOfficerId, setSelectedOfficerId] = useState<string>('');
  const [quickFilter, setQuickFilter] = useState<string>('');
  const [periodMode, setPeriodMode] = useState<'YEAR' | 'MONTH' | 'DAY' | 'ALL'>('YEAR');
  const [yearFilter, setYearFilter] = useState<string>(String(currentYear));
  const [monthFilter, setMonthFilter] = useState<string>(currentMonthIso);
  const [dayFilter, setDayFilter] = useState<string>(todayIso);
  const [typeFilter, setTypeFilter] = useState<'ALL' | LeaveType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LeaveStatus>('APPROVED');

  const periodRange = useMemo<{ start: string; end: string } | null>(() => {
    if (periodMode === 'ALL') return null;
    if (periodMode === 'DAY') {
      const d = dayFilter || todayIso;
      return { start: d, end: d };
    }
    if (periodMode === 'MONTH') {
      const ym = monthFilter || currentMonthIso;
      const [yy, mm] = ym.split('-').map(Number);
      const lastDay = yy && mm ? new Date(yy, mm, 0).getDate() : 31;
      return { start: `${ym}-01`, end: `${ym}-${String(lastDay).padStart(2, '0')}` };
    }
    const y = yearFilter || String(currentYear);
    return { start: `${y}-01-01`, end: `${y}-12-31` };
  }, [periodMode, yearFilter, monthFilter, dayFilter, todayIso, currentMonthIso, currentYear]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'ALL') return pickLang(lang, 'All Years', 'සියලුම වර්ෂ');
    if (periodMode === 'DAY') return dayFilter || todayIso;
    if (periodMode === 'MONTH') return monthFilter || currentMonthIso;
    return yearFilter || String(currentYear);
  }, [periodMode, yearFilter, monthFilter, dayFilter, todayIso, currentMonthIso, currentYear, lang]);

  const periodFileTag = useMemo(() => {
    if (periodMode === 'ALL') return 'ALL';
    if (periodMode === 'DAY') return dayFilter || todayIso;
    if (periodMode === 'MONTH') return monthFilter || currentMonthIso;
    return yearFilter || String(currentYear);
  }, [periodMode, yearFilter, monthFilter, dayFilter, todayIso, currentMonthIso, currentYear]);

  const matchesLeavePeriod = (r: LeaveRequest): boolean => {
    if (!periodRange) return true;
    return Boolean(r.startDate && r.endDate && r.startDate <= periodRange.end && r.endDate >= periodRange.start);
  };

  const matchesFdPeriod = (fd: FieldDutyEntry): boolean => {
    if (!periodRange) return true;
    return Boolean(fd.dutyDate && fd.dutyDate >= periodRange.start && fd.dutyDate <= periodRange.end);
  };

  const selectedOfficer = useMemo(
    () => staffUsers.find((u) => u.id === selectedOfficerId) || null,
    [staffUsers, selectedOfficerId]
  );

  const filteredDirectoryRows = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    if (!q) return staffUsers;
    return staffUsers.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.employeeCode.toLowerCase().includes(q) ||
        (u.nic || '').toLowerCase().includes(q) ||
        u.designation.toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q)
    );
  }, [staffUsers, quickFilter]);

  const officerAllYearRequests = useMemo(() => {
    if (!selectedOfficer) return [];
    return requests
      .filter((r) => {
        if (r.userId !== selectedOfficer.id) return false;
        if (!matchesLeavePeriod(r)) return false;
        return true;
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt));
  }, [requests, selectedOfficer, periodRange]);

  const summaryByType = useMemo(() => {
    const map = new Map<LeaveType, { approvedDays: number; approvedCount: number; pendingCount: number }>();
    ALL_LEAVE_TYPES.forEach((lt) => map.set(lt, { approvedDays: 0, approvedCount: 0, pendingCount: 0 }));

    for (const r of officerAllYearRequests) {
      const bucket = map.get(r.leaveType);
      if (!bucket) continue;
      if (r.status === 'APPROVED') {
        bucket.approvedDays += Number(r.workingDays || 0);
        bucket.approvedCount += 1;
      } else if (r.status === 'PENDING' || r.status === 'RECOMMENDED') {
        bucket.pendingCount += 1;
      }
    }
    return map;
  }, [officerAllYearRequests]);

  const itemizedRequests = useMemo(() => {
    return officerAllYearRequests.filter((r) => {
      if (typeFilter !== 'ALL' && r.leaveType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      return true;
    });
  }, [officerAllYearRequests, typeFilter, statusFilter]);

  const officerFieldDuties = useMemo(() => {
    if (!selectedOfficer) return [];
    return fieldDuties.filter(
      (fd) => fd.userId === selectedOfficer.id && matchesFdPeriod(fd)
    );
  }, [fieldDuties, selectedOfficer, periodRange]);

  const officerFieldStats = useMemo(() => {
    const approved = officerFieldDuties.filter((fd) => fd.status === 'APPROVED');
    const hrs = approved.reduce((s, fd) => s + Number(fd.fieldHours || 0), 0);
    return { total: officerFieldDuties.length, approved: approved.length, hours: Math.round(hrs * 100) / 100 };
  }, [officerFieldDuties]);

  const exportOfficerCsv = () => {
    if (!selectedOfficer) return;
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['RefNumber', 'StaffID', 'OfficerName', 'LeaveType', 'FromDate', 'ToDate', 'ReturnToService', 'WorkingDays', 'Status', 'Reason', 'ReviewedBy'].join(','),
      ...itemizedRequests.map((r) =>
        [
          r.refNumber,
          r.employeeCode,
          selectedOfficer.fullName,
          getLeaveTypeLabel(r.leaveType, lang),
          r.startDate,
          r.endDate,
          r.returnToServiceDate || '',
          r.workingDays,
          r.status,
          r.reason,
          r.reviewedBy || '',
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Leave_History_${selectedOfficer.employeeCode || selectedOfficer.nic}_${periodFileTag}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Search & Filter Header */}
      <div className="glass-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Unified Staff Leave Lookup — All 14 Leave Types &amp; Dates (සියලු නිලධාරීන්ගේ නිවාඩු සෙවුම)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Search any officer in the office from one place to inspect all 14 leave types, balances, leave dates, and field duty outings.
            </p>
          </div>
          {selectedOfficer && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenPodu190(selectedOfficer)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-900 dark:text-indigo-200 bg-indigo-100 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-400/30 rounded-xl"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>පොදු 190</span>
              </button>
              <button
                type="button"
                disabled={itemizedRequests.length === 0}
                onClick={exportOfficerCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white bg-white/80 dark:bg-white/10 border border-slate-300 dark:border-white/15 rounded-xl disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-4">
            <OfficerAutocomplete
              label="Search & Select Officer (නිලධාරියා සොයන්න)"
              placeholder="Type Name, Staff ID, NIC, or Designation..."
              options={directoryOptions}
              selectedId={selectedOfficerId}
              onSelect={(id) => setSelectedOfficerId(id)}
              lang={lang}
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              Period View (කාල සීමාව — දිනපතා / මාසික / වාර්ෂික)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/15 overflow-hidden bg-white/70 dark:bg-slate-900/60 shrink-0">
                {(
                  [
                    { key: 'DAY', label: 'Daily' },
                    { key: 'MONTH', label: 'Monthly' },
                    { key: 'YEAR', label: 'Yearly' },
                    { key: 'ALL', label: 'All' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPeriodMode(opt.key)}
                    className={`px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      periodMode === opt.key
                        ? 'bg-[#1E3A5F] text-white dark:bg-cyan-600'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {periodMode === 'YEAR' && (
                <select
                  id="lookup-year"
                  aria-label="Select Year"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="flex-1 min-w-[90px] px-3 py-2 text-sm font-mono rounded-lg glass-input tabular-nums"
                >
                  {years.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
              )}
              {periodMode === 'MONTH' && (
                <input
                  id="lookup-month"
                  aria-label="Select Month"
                  type="month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="flex-1 min-w-[130px] px-3 py-2 text-sm font-mono rounded-lg glass-input tabular-nums"
                />
              )}
              {periodMode === 'DAY' && (
                <input
                  id="lookup-day"
                  aria-label="Select Date"
                  type="date"
                  value={dayFilter}
                  onChange={(e) => setDayFilter(e.target.value)}
                  className="flex-1 min-w-[130px] px-3 py-2 text-sm font-mono rounded-lg glass-input tabular-nums"
                />
              )}
            </div>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="lookup-type" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              Leave Type (නිවාඩු වර්ගය)
            </label>
            <select
              id="lookup-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | LeaveType)}
              className="w-full px-3 py-2 text-sm rounded-lg glass-input"
            >
              <option value="ALL">All 14 Leave Types</option>
              {ALL_LEAVE_TYPES.map((lt) => (
                <option key={lt} value={lt}>
                  {getLeaveTypeLabel(lt, lang)}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="lookup-status" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              Status
            </label>
            <select
              id="lookup-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | LeaveStatus)}
              className="w-full px-3 py-2 text-sm rounded-lg glass-input"
            >
              <option value="ALL">All Statuses</option>
              <option value="APPROVED">Approved Only</option>
              <option value="PENDING">Pending</option>
              <option value="RECOMMENDED">Recommended</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* When no single officer is selected, show quick clickable office directory */}
      {!selectedOfficer ? (
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Click Any Officer to View Complete 14-Leave-Type Profile &amp; Dates ({filteredDirectoryRows.length})
              </h4>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickFilter}
                onChange={(e) => setQuickFilter(e.target.value)}
                placeholder="Quick filter staff..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg glass-input w-56"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">Officer</th>
                  <th className="py-2.5 px-4">Designation &amp; Division</th>
                  <th className="py-2.5 px-4 text-right">Casual Rem</th>
                  <th className="py-2.5 px-4 text-right">Vacation Rem</th>
                  <th className="py-2.5 px-4 text-right">Medical Rem</th>
                  <th className="py-2.5 px-4 text-right">Total Leaves ({periodLabel})</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                {filteredDirectoryRows.map((u) => {
                  const casRem = u.balance.casualAllocated - u.balance.casualUsed;
                  const vacRem = u.balance.vacationAllocated + u.balance.vacationCarriedForward - u.balance.vacationUsed;
                  const medRem = u.balance.medicalAllocated - u.balance.medicalUsed;
                  const totalReqs = requests.filter(
                    (r) =>
                      r.userId === u.id &&
                      r.status === 'APPROVED' &&
                      matchesLeavePeriod(r)
                  ).length;

                  return (
                    <tr key={u.id} className="hover:bg-white/45 dark:hover:bg-white/5">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <StaffAvatar name={u.fullName} avatarUrl={u.avatarUrl} size="sm" />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">{u.fullName}</div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {u.employeeCode || '—'} · {u.nic || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-slate-800 dark:text-slate-200">{trText(u.designation, lang)}</div>
                        <div className="text-[11px] text-slate-500">{trText(u.division, lang)}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">{fmtDays(casRem)} / {u.balance.casualAllocated}</td>
                      <td className="py-2.5 px-4 text-right font-mono">
                        {fmtDays(vacRem)} / {u.balance.vacationAllocated + u.balance.vacationCarriedForward}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">{fmtDays(medRem)} / {u.balance.medicalAllocated}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold">{totalReqs}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedOfficerId(u.id)}
                          className="px-3 py-1 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] dark:bg-cyan-600 rounded-lg"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Selected Officer Profile Strip */}
          <div className="glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <StaffAvatar name={selectedOfficer.fullName} avatarUrl={selectedOfficer.avatarUrl} size="md" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {selectedOfficer.fullName}
                  </h4>
                  {selectedOfficer.isClaimOfficer && (
                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-sky-500/15 text-sky-800 dark:text-cyan-300 border border-sky-500/25">
                      Claim Officer
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                  {selectedOfficer.employeeCode || 'No Staff ID'} · NIC: {selectedOfficer.nic || '—'} · Appt:{' '}
                  {selectedOfficer.appointmentDate || '—'}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {trText(selectedOfficer.designation, lang)} · {trText(selectedOfficer.division, lang)}
                  {selectedOfficer.gnDivision ? ` · GN: ${selectedOfficer.gnDivision}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-sky-700 dark:text-cyan-300" />
                <span>
                  Field Duty ({periodLabel}): <strong>{officerFieldStats.approved}</strong> approved ({officerFieldStats.hours} hrs) ·{' '}
                  <span className="text-[11px] text-slate-500">Not counted as leave</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOfficerId('')}
                className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/75 dark:bg-white/10 border border-slate-300 dark:border-white/15 rounded-xl"
              >
                All Staff List
              </button>
            </div>
          </div>

          {/* 14 Leave Types Breakdown Grid */}
          <div className="glass-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h5 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                All 14 Leave Categories ({periodLabel}) — Click any card to filter dates
              </h5>
              {typeFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setTypeFilter('ALL')}
                  className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
                >
                  Show All 14 Types
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {ALL_LEAVE_TYPES.map((lt) => {
                const stats = summaryByType.get(lt) || { approvedDays: 0, approvedCount: 0, pendingCount: 0 };
                const active = typeFilter === lt;

                let balanceCaption = '';
                if (lt === 'CASUAL') {
                  const rem = selectedOfficer.balance.casualAllocated - selectedOfficer.balance.casualUsed;
                  balanceCaption = `Bal: ${fmtDays(rem)} / ${selectedOfficer.balance.casualAllocated}`;
                } else if (lt === 'VACATION') {
                  const tot = selectedOfficer.balance.vacationAllocated + selectedOfficer.balance.vacationCarriedForward;
                  const rem = tot - selectedOfficer.balance.vacationUsed;
                  balanceCaption = `Bal: ${fmtDays(rem)} / ${tot}`;
                } else if (lt === 'MEDICAL') {
                  const rem = selectedOfficer.balance.medicalAllocated - selectedOfficer.balance.medicalUsed;
                  balanceCaption = `Bal: ${fmtDays(rem)} / ${selectedOfficer.balance.medicalAllocated}`;
                }

                return (
                  <button
                    key={lt}
                    type="button"
                    onClick={() => setTypeFilter((prev) => (prev === lt ? 'ALL' : lt))}
                    className={`text-left p-2.5 rounded-xl border transition-all ${
                      active
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] dark:bg-cyan-600 dark:border-cyan-400 shadow-md'
                        : 'bg-white/65 dark:bg-slate-900/55 border-slate-200/75 dark:border-white/10 hover:border-[#1E3A5F]/40'
                    }`}
                  >
                    <div className={`text-[11px] font-semibold truncate ${active ? 'text-white' : 'text-slate-700 dark:text-slate-200'}`}>
                      {getLeaveTypeLabel(lt, lang)}
                    </div>
                    <div className={`text-lg font-mono font-bold mt-0.5 ${active ? 'text-white' : 'text-slate-900 dark:text-cyan-300'}`}>
                      {fmtDays(stats.approvedDays)}d
                    </div>
                    <div className={`text-[10px] ${active ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                      {stats.approvedCount} req{stats.approvedCount === 1 ? '' : 's'}
                      {stats.pendingCount > 0 ? ` · ${stats.pendingCount} pend` : ''}
                    </div>
                    {balanceCaption && (
                      <div className={`text-[10px] font-mono mt-0.5 ${active ? 'text-cyan-100' : 'text-emerald-700 dark:text-emerald-300'}`}>
                        {balanceCaption}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Itemized Leave Dates Table */}
          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#1E3A5F] dark:text-cyan-300" />
                <h5 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Itemized Leave Dates &amp; Records ({itemizedRequests.length})
                </h5>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Total Days Shown:{' '}
                <strong>{fmtDays(itemizedRequests.reduce((s, r) => s + Number(r.workingDays || 0), 0))}d</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-4">Ref</th>
                    <th className="py-2.5 px-4">Leave Type</th>
                    <th className="py-2.5 px-4">From → To (Return Date)</th>
                    <th className="py-2.5 px-4 text-right">Days</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Reason &amp; Approver</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                  {itemizedRequests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                        No leave records match the current filters for {selectedOfficer.fullName}.
                      </td>
                    </tr>
                  ) : (
                    itemizedRequests.map((r) => (
                      <tr key={r.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-cyan-300 whitespace-nowrap">
                          {r.refNumber}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {getLeaveTypeLabel(r.leaveType, lang)}
                          {r.lapsedSourceYear ? (
                            <span className="ml-1 text-[10px] font-mono text-amber-700 dark:text-amber-300">
                              ({r.lapsedSourceYear})
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                          <div>
                            {r.startDate} → {r.endDate}
                          </div>
                          {r.returnToServiceDate && (
                            <div className="text-[10px] text-slate-500">Return: {r.returnToServiceDate}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {fmtDays(r.workingDays)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              r.status === 'APPROVED'
                                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                : r.status === 'REJECTED'
                                  ? 'bg-red-500/15 text-red-800 dark:text-red-300'
                                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {getLeaveStatusLabel(r.status, lang)}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="text-slate-800 dark:text-slate-200">{trText(r.reason, lang)}</div>
                          {r.reviewedBy && (
                            <div className="text-[10px] text-slate-500">
                              By: {r.reviewedBy}{r.reviewNote ? ` · ${r.reviewNote}` : ''}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
