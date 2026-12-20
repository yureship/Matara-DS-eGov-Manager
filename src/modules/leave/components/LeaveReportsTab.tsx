import React, { useMemo, useState } from 'react';
import {
  Printer,
  Download,
  FileText,
  Building2,
  ClipboardCheck,
  AlertTriangle,
  Search,
  FileDown,
  FileSpreadsheet,
} from 'lucide-react';
import { t, trText, type Lang } from '../lib/i18n.ts';
import type { CircularRules, LeaveRequest, StaffUser } from '../types/leave.ts';
import { StaffAvatar } from './StaffAvatar.tsx';

interface LeaveReportsTabProps {
  users: StaffUser[];
  requests: LeaveRequest[];
  rules: CircularRules;
  lang?: Lang;
  onOpenPodu190: (officer: StaffUser) => void;
  onOpenBulkPodu190: () => void;
  onDownloadFullBackup?: () => void;
}

type ReportKey = 'podu190' | 'division-summary' | 'balances-cf' | 'exceptions';

const MONTH_LABELS = [
  { value: 'ALL', label: 'Full Year (All Months)' },
  { value: '01', label: '01 — January' },
  { value: '02', label: '02 — February' },
  { value: '03', label: '03 — March' },
  { value: '04', label: '04 — April' },
  { value: '05', label: '05 — May' },
  { value: '06', label: '06 — June' },
  { value: '07', label: '07 — July' },
  { value: '08', label: '08 — August' },
  { value: '09', label: '09 — September' },
  { value: '10', label: '10 — October' },
  { value: '11', label: '11 — November' },
  { value: '12', label: '12 — December' },
];

export const LeaveReportsTab: React.FC<LeaveReportsTabProps> = ({
  users,
  requests,
  rules,
  lang = 'en',
  onOpenPodu190,
  onOpenBulkPodu190,
  onDownloadFullBackup,
}) => {
  const currentYear = String(new Date().getFullYear());
  const availableYears = useMemo(() => {
    const yrs = new Set<string>([currentYear, String(Number(currentYear) - 1)]);
    for (const r of requests) {
      if (r.startDate?.length >= 4) yrs.add(r.startDate.slice(0, 4));
    }
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [requests, currentYear]);

  const [reportKey, setReportKey] = useState<ReportKey>('division-summary');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [poduSearch, setPoduSearch] = useState('');

  const periodLabel =
    selectedMonth === 'ALL' ? `Year ${selectedYear}` : `${selectedYear}-${selectedMonth}`;

  const periodApproved = useMemo(() => {
    return requests.filter((r) => {
      if (r.status !== 'APPROVED') return false;
      if (!r.startDate.startsWith(selectedYear)) return false;
      if (selectedMonth !== 'ALL' && r.startDate.slice(5, 7) !== selectedMonth) return false;
      return true;
    });
  }, [requests, selectedYear, selectedMonth]);

  const divisionRows = useMemo(() => {
    const map = new Map<
      string,
      {
        division: string;
        count: number;
        casual: number;
        vacation: number;
        medical: number;
        duty: number;
        special: number;
        noPay: number;
        shortCount: number;
        totalDays: number;
      }
    >();

    for (const u of users) {
      if (!map.has(u.division)) {
        map.set(u.division, {
          division: u.division,
          count: 0,
          casual: 0,
          vacation: 0,
          medical: 0,
          duty: 0,
          special: 0,
          noPay: 0,
          shortCount: 0,
          totalDays: 0,
        });
      }
    }

    for (const r of periodApproved) {
      const row = map.get(r.division) || {
        division: r.division,
        count: 0,
        casual: 0,
        vacation: 0,
        medical: 0,
        duty: 0,
        special: 0,
        noPay: 0,
        shortCount: 0,
        totalDays: 0,
      };
      row.count += 1;
      if (r.leaveType === 'CASUAL' || r.leaveType === 'HALF_DAY') row.casual += r.workingDays;
      else if (r.leaveType === 'VACATION' || r.leaveType === 'LAPSED') row.vacation += r.workingDays;
      else if (r.leaveType === 'FOREIGN' || r.leaveType === 'LOCAL') {
        if (r.balanceImpact === 'NO_PAY') row.noPay += r.workingDays;
        else row.vacation += r.workingDays;
      }
      else if (r.leaveType === 'MEDICAL') row.medical += r.workingDays;
      else if (r.leaveType === 'DUTY') row.duty += r.workingDays;
      else if (r.leaveType === 'LIEU' || r.leaveType === 'MATERNITY' || r.leaveType === 'PATERNITY') row.special += r.workingDays;
      else if (r.leaveType === 'NO_PAY' || r.leaveType === 'HALF_PAY') row.noPay += r.workingDays;
      else if (r.leaveType === 'SHORT_LEAVE') row.shortCount += 1;
      row.totalDays += r.workingDays;
      map.set(r.division, row);
    }

    return Array.from(map.values()).sort((a, b) => a.division.localeCompare(b.division));
  }, [users, periodApproved]);

  const balanceRows = useMemo(() => {
    return [...users]
      .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode))
      .map((u) => {
        const casRem = Math.max(0, u.balance.casualAllocated - u.balance.casualUsed);
        const vacTotal = u.balance.vacationAllocated + u.balance.vacationCarriedForward;
        const vacRem = Math.max(0, vacTotal - u.balance.vacationUsed);
        const eligibleCF = Math.min(vacRem, rules.vacationCarryForwardMax);
        const medRem = Math.max(0, u.balance.medicalAllocated - u.balance.medicalUsed);
        return {
          user: u,
          casRem,
          vacTotal,
          vacRem,
          eligibleCF,
          medRem,
        };
      });
  }, [users, rules.vacationCarryForwardMax]);

  const exceptionRows = useMemo(() => {
    return requests.filter(
      (r) =>
        r.status === 'PENDING' ||
        r.status === 'RECOMMENDED' ||
        r.status === 'REVERSED' ||
        Boolean(r.correctedAt) ||
        (r.leaveType === 'MEDICAL' && r.startDate.startsWith(selectedYear))
    );
  }, [requests, selectedYear]);

  const poduCandidates = useMemo(() => {
    const q = poduSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.employeeCode.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.nic || '').toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q) ||
        (u.gnDivision || '').toLowerCase().includes(q)
    );
  }, [users, poduSearch]);

  const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportActiveCsv = () => {
    if (reportKey === 'division-summary') {
      downloadCsv(
        `matara_ds_division_summary_${periodLabel}.csv`,
        ['Division', 'ApprovedCount', 'Casual', 'Vacation', 'Medical', 'Duty', 'Special', 'NoPay', 'ShortLeaves', 'TotalDays'],
        divisionRows.map((d) => [
          d.division,
          d.count,
          d.casual,
          d.vacation,
          d.medical,
          d.duty,
          d.special,
          d.noPay,
          d.shortCount,
          d.totalDays,
        ])
      );
    } else if (reportKey === 'balances-cf') {
      downloadCsv(
        `matara_ds_balances_carryforward_${selectedYear}.csv`,
        [
          'StaffID',
          'OfficerName',
          'Division',
          'GNDivision',
          'CasualUsed',
          'CasualRemaining',
          'VacationTotal',
          'VacationUsed',
          'VacationRemaining',
          'EligibleCarryForward',
          'MedicalRemaining',
          'DutyUsed',
          'NoPayUsed',
        ],
        balanceRows.map((r) => [
          r.user.employeeCode,
          r.user.fullName,
          r.user.division,
          r.user.gnDivision || '',
          r.user.balance.casualUsed,
          r.casRem,
          r.vacTotal,
          r.user.balance.vacationUsed,
          r.vacRem,
          r.eligibleCF,
          r.medRem,
          r.user.balance.dutyUsed || 0,
          r.user.balance.noPayUsed || 0,
        ])
      );
    } else if (reportKey === 'exceptions') {
      downloadCsv(
        `matara_ds_exceptions_mc_audit_${selectedYear}.csv`,
        ['RefNumber', 'StaffID', 'OfficerName', 'LeaveType', 'StartDate', 'EndDate', 'Days', 'Status', 'MCRef', 'CorrectionOrReverseNote'],
        exceptionRows.map((r) => [
          r.refNumber,
          r.employeeCode,
          r.employeeName,
          r.leaveType,
          r.startDate,
          r.endDate,
          r.workingDays,
          r.status,
          r.medicalCertRef || '',
          r.correctionNote || r.reverseReason || r.reviewNote || '',
        ])
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Report Switcher & Filters */}
      <div className="glass-surface rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Leave Office Official Reports (නිවාඩු කාර්යාල වාර්තා)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Print or export CSV statements for General 190, Division monthly totals, Carry-Forward balances, Medical Certificates, and Audits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Report Year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono rounded-lg glass-input"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Year {yr}
                </option>
              ))}
            </select>
            {reportKey === 'division-summary' && (
              <select
                aria-label="Report Month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg glass-input"
              >
                {MONTH_LABELS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
            {onDownloadFullBackup && (
              <button
                type="button"
                onClick={onDownloadFullBackup}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-950 dark:text-emerald-100 bg-emerald-200/80 dark:bg-emerald-600/30 hover:bg-emerald-200 dark:hover:bg-emerald-600/45 border border-emerald-400/70 dark:border-emerald-400/45 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{t(lang, 'fullLeaveBackup')}</span>
              </button>
            )}
            {reportKey !== 'podu190' && (
              <>
                <button
                  type="button"
                  onClick={handleExportActiveCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-100 bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/15 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            {
              key: 'division-summary' as const,
              title: 'Division Monthly / Annual',
              sub: 'අංශ අනුව නිවාඩු සාරාංශය',
              icon: <Building2 className="w-4 h-4" />,
            },
            {
              key: 'balances-cf' as const,
              title: 'Balances & Carry-Forward',
              sub: 'විවේක නිවාඩු ඉදිරියට ගෙනයාම',
              icon: <ClipboardCheck className="w-4 h-4" />,
            },
            {
              key: 'exceptions' as const,
              title: 'Pending, MC & Corrections',
              sub: 'වෛද්‍ය සහතික / නිවැරදි කිරීම්',
              icon: <AlertTriangle className="w-4 h-4" />,
            },
            {
              key: 'podu190' as const,
              title: 'General 190 (පොදු 190)',
              sub: 'නිලධාරී වාර්ෂික ලේඛනය',
              icon: <FileText className="w-4 h-4" />,
            },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setReportKey(item.key)}
              className={`text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                reportKey === item.key
                  ? 'bg-white/95 dark:bg-cyan-500/20 border-sky-400/70 dark:border-cyan-400/50 shadow-sm'
                  : 'bg-white/50 dark:bg-slate-900/45 border-slate-200/70 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/10'
              }`}
            >
              <div className="p-2 rounded-lg bg-sky-500/15 dark:bg-cyan-500/20 text-[#1E3A5F] dark:text-cyan-300 shrink-0">
                {item.icon}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{item.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-300 truncate">{item.sub}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Report 1: Division Monthly / Annual Summary */}
      {reportKey === 'division-summary' && (
        <div className="glass-surface rounded-2xl overflow-hidden print-only-sheet">
          <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10">
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Matara Divisional Secretariat — Division Leave Summary ({periodLabel})
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated approved leave days by division and category. Total Approved Requests: {periodApproved.length}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Division</th>
                  <th className="py-3 px-3 text-right">Approved</th>
                  <th className="py-3 px-3 text-right">Casual</th>
                  <th className="py-3 px-3 text-right">Vacation</th>
                  <th className="py-3 px-3 text-right">Medical</th>
                  <th className="py-3 px-3 text-right">Duty</th>
                  <th className="py-3 px-3 text-right">Special</th>
                  <th className="py-3 px-3 text-right">No-Pay</th>
                  <th className="py-3 px-3 text-right">Short</th>
                  <th className="py-3 px-4 text-right">Total Days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 font-mono tabular-nums">
                {divisionRows.map((d) => (
                  <tr key={d.division} className="hover:bg-white/45 dark:hover:bg-white/5">
                    <td className="py-3 px-4 font-sans font-medium text-slate-900 dark:text-white">{trText(d.division, lang)}</td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-200">{d.count}</td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-cyan-300">{d.casual}</td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-indigo-300">{d.vacation}</td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-emerald-300">{d.medical}</td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-200">{d.duty}</td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-200">{d.special}</td>
                    <td className="py-3 px-3 text-right text-red-700 dark:text-red-300">{d.noPay}</td>
                    <td className="py-3 px-3 text-right text-amber-700 dark:text-amber-300">{d.shortCount}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">{d.totalDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report 2: Annual Balances & Carry Forward */}
      {reportKey === 'balances-cf' && (
        <div className="glass-surface rounded-2xl overflow-hidden print-only-sheet">
          <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10">
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Staff Leave Balances & Vacation Carry-Forward Schedule (Max {rules.vacationCarryForwardMax} Days)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Year-end entitlement verification per Establishments Code Chapter XII.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Staff ID & Officer</th>
                  <th className="py-3 px-3 text-right">Casual Rem</th>
                  <th className="py-3 px-3 text-right">Vac Total / Used</th>
                  <th className="py-3 px-3 text-right">Vac Rem</th>
                  <th className="py-3 px-3 text-right">Carry-Fwd Elig.</th>
                  <th className="py-3 px-3 text-right">Medical Rem</th>
                  <th className="py-3 px-3 text-right">Duty</th>
                  <th className="py-3 px-4 text-right">No-Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 font-mono tabular-nums">
                {balanceRows.map((r) => (
                  <tr key={r.user.id} className="hover:bg-white/45 dark:hover:bg-white/5">
                    <td className="py-3 px-4 font-sans">
                      <div className="font-medium text-slate-900 dark:text-white">{r.user.fullName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {r.user.employeeCode && (
                          <>
                            <span className="font-mono text-slate-700 dark:text-cyan-300">{r.user.employeeCode}</span> ·{' '}
                          </>
                        )}
                        {trText(r.user.division, lang)}
                        {r.user.gnDivision ? ` · GN: ${r.user.gnDivision}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-800 dark:text-white">
                      {r.casRem} / {r.user.balance.casualAllocated}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                      {r.vacTotal} / {r.user.balance.vacationUsed}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-slate-900 dark:text-white">{r.vacRem}</td>
                    <td className="py-3 px-3 text-right font-bold text-indigo-700 dark:text-indigo-300">{r.eligibleCF}</td>
                    <td className="py-3 px-3 text-right text-slate-800 dark:text-white">
                      {r.medRem} / {r.user.balance.medicalAllocated}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-200">{r.user.balance.dutyUsed || 0}</td>
                    <td className="py-3 px-4 text-right text-red-700 dark:text-red-300">{r.user.balance.noPayUsed || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Report 3: Pending, Medical Certs & Corrections/Reversals */}
      {reportKey === 'exceptions' && (
        <div className="glass-surface rounded-2xl overflow-hidden print-only-sheet">
          <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10">
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Pending Backlog, Medical Certificates (MC) & Reversal / Correction Exceptions ({selectedYear})
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tracks unapproved pending backlog, MC verifications, officer reversals, and Leave Officer post-approval amendments.
            </p>
          </div>
          {exceptionRows.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No pending, medical, reversed, or corrected leave exceptions recorded for {selectedYear}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">Ref & Officer</th>
                    <th className="py-3 px-3">Type & Dates</th>
                    <th className="py-3 px-3 text-right">Days</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4">MC / Correction / Reversal Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                  {exceptionRows.map((r) => (
                    <tr key={r.id} className="hover:bg-white/45 dark:hover:bg-white/5">
                      <td className="py-3 px-4">
                        <div className="font-mono font-semibold text-slate-900 dark:text-cyan-300">{r.refNumber}</div>
                        <div className="text-slate-800 dark:text-white">
                          {r.employeeName}{r.employeeCode ? ` (${r.employeeCode})` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        <div>{r.leaveType}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {r.startDate} → {r.endDate}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {r.workingDays}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-800 dark:text-amber-300">
                        {r.status}
                        {r.correctedAt ? ' (AMENDED)' : ''}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                        {r.medicalCertRef && <div className="font-mono text-emerald-700 dark:text-emerald-300">MC: {r.medicalCertRef}</div>}
                        {r.correctedAt && (
                          <div className="text-indigo-700 dark:text-indigo-300">
                            Corrected by {r.correctedBy}: {r.correctionNote}
                          </div>
                        )}
                        {r.status === 'REVERSED' && (
                          <div className="text-amber-700 dark:text-amber-300">Reversed: {r.reverseReason || r.reviewNote}</div>
                        )}
                        {!r.medicalCertRef && !r.correctedAt && r.status !== 'REVERSED' && (
                          <span className="text-slate-500 dark:text-slate-400">{trText(r.reason, lang)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Report 4: Quick General 190 Launcher */}
      {reportKey === 'podu190' && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                General 190 (පොදු 190) Officer Annual Leave Sheet Launcher
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Search any officer by Staff ID, Name, or NIC and open their official General 190 ledger for printing / PDF.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Find Staff ID, Name, NIC..."
                  value={poduSearch}
                  onChange={(e) => setPoduSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 w-60 text-xs rounded-lg glass-input"
                />
              </div>
              <button
                type="button"
                onClick={onOpenBulkPodu190}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg whitespace-nowrap shadow-sm"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>All Officers පොදු 190 (Word / PDF)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {poduCandidates.map((u) => (
              <div
                key={u.id}
                className="p-3.5 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/12 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <StaffAvatar name={u.fullName} avatarUrl={u.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{u.fullName}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-cyan-300 truncate">
                      {u.employeeCode ? `${u.employeeCode} · ` : ''}{trText(u.division, lang)}
                      {u.gnDivision ? ` · GN: ${u.gnDivision}` : ''}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      Appt: {u.appointmentDate || '—'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPodu190(u)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-500/20 hover:bg-indigo-100 dark:hover:bg-indigo-500/30 border border-indigo-200/80 dark:border-indigo-400/35 rounded-lg shrink-0"
                >
                  <Printer className="w-3 h-3" />
                  <span>පොදු 190</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
