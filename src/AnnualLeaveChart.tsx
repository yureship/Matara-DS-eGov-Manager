import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { Lang } from '../lib/i18n.ts';
import { MONTH_NAMES_SHORT, t } from '../lib/i18n.ts';
import type { LeaveRequest, LeaveType, StaffUser } from '../types/leave.ts';

interface AnnualLeaveChartProps {
  requests: LeaveRequest[];
  currentUser: StaffUser;
  lang: Lang;
}

type BucketKey = 'casual' | 'vacation' | 'medical' | 'dutySpecial' | 'noPay';

function classifyLeave(leaveType: LeaveType): BucketKey {
  if (leaveType === 'CASUAL' || leaveType === 'HALF_DAY') return 'casual';
  if (leaveType === 'VACATION') return 'vacation';
  if (leaveType === 'MEDICAL') return 'medical';
  if (leaveType === 'NO_PAY') return 'noPay';
  return 'dutySpecial';
}

export const AnnualLeaveChart: React.FC<AnnualLeaveChartProps> = ({ requests, currentUser, lang }) => {
  const canViewOffice = currentUser.role !== 'USER';
  const currentYear = new Date().getFullYear();

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, currentYear - 1, currentYear + 1]);
    for (const r of requests) {
      const y = Number(r.startDate.slice(0, 4));
      if (Number.isFinite(y) && y >= 2020 && y <= 2035) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [requests, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [scope, setScope] = useState<'ME' | 'OFFICE'>('ME');
  const [activeMonth, setActiveMonth] = useState<number | null>(null);

  const scopedRequests = useMemo(() => {
    const yearPrefix = String(selectedYear);
    return requests.filter((r) => {
      if (!r.startDate.startsWith(yearPrefix)) return false;
      if (scope === 'ME' && r.userId !== currentUser.id) return false;
      return r.status === 'APPROVED' || r.status === 'PENDING' || r.status === 'RECOMMENDED';
    });
  }, [requests, selectedYear, scope, currentUser.id]);

  const monthlyData = useMemo(() => {
    const buckets = Array.from({ length: 12 }, () => ({
      casual: 0,
      vacation: 0,
      medical: 0,
      dutySpecial: 0,
      noPay: 0,
      pendingCount: 0,
      shortCount: 0,
      totalApproved: 0,
    }));

    for (const r of scopedRequests) {
      const monthIdx = Number(r.startDate.slice(5, 7)) - 1;
      if (monthIdx < 0 || monthIdx > 11) continue;
      if (r.status === 'PENDING' || r.status === 'RECOMMENDED') {
        buckets[monthIdx].pendingCount += 1;
        continue;
      }
      if (r.leaveType === 'SHORT_LEAVE') {
        buckets[monthIdx].shortCount += 1;
        continue;
      }
      const key = classifyLeave(r.leaveType);
      buckets[monthIdx][key] += r.workingDays;
      buckets[monthIdx].totalApproved += r.workingDays;
    }
    return buckets;
  }, [scopedRequests]);

  const totals = useMemo(() => {
    return monthlyData.reduce(
      (acc, m) => ({
        casual: acc.casual + m.casual,
        vacation: acc.vacation + m.vacation,
        medical: acc.medical + m.medical,
        dutySpecial: acc.dutySpecial + m.dutySpecial,
        noPay: acc.noPay + m.noPay,
        totalApproved: acc.totalApproved + m.totalApproved,
        shortCount: acc.shortCount + m.shortCount,
        pendingCount: acc.pendingCount + m.pendingCount,
      }),
      { casual: 0, vacation: 0, medical: 0, dutySpecial: 0, noPay: 0, totalApproved: 0, shortCount: 0, pendingCount: 0 }
    );
  }, [monthlyData]);

  const maxMonthDays = useMemo(() => {
    const peak = Math.max(...monthlyData.map((m) => m.totalApproved), 0);
    return Math.max(4, Math.ceil(peak * 1.2));
  }, [monthlyData]);

  const labels = MONTH_NAMES_SHORT[lang];
  const focusedMonth = activeMonth !== null ? monthlyData[activeMonth] : null;

  return (
    <section className="glass-surface rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 dark:bg-cyan-500/20 border border-sky-400/30 dark:border-cyan-400/35 text-sky-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'si'
                ? `${selectedYear} වර්ෂයේ සජීවී නිවාඩු ලබාගැනීමේ ප්‍රස්තාරය`
                : lang === 'ta'
                  ? `${selectedYear} ஆம் ஆண்டு நேரலை விடுமுறை வரைபடம்`
                  : `Live ${selectedYear} Annual Leave Chart`}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {lang === 'si'
                ? 'අනුමත කළ නිවාඩු දින මාසිකව (සජීවීව යාවත්කාලීන වේ)'
                : lang === 'ta'
                  ? 'மாதாந்தம் அனுமதிக்கப்பட்ட விடுமுறை நாட்கள் (நேரலையில் புதுப்பிக்கப்படும்)'
                  : 'Approved working days by month — updates live with approvals, manual entries, and reversals'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewOffice && (
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900/75 border border-white/70 dark:border-white/15 rounded-lg">
              <button
                type="button"
                onClick={() => setScope('ME')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scope === 'ME'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                {t(lang, 'myScope')}
              </button>
              <button
                type="button"
                onClick={() => setScope('OFFICE')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  scope === 'OFFICE'
                    ? 'bg-white dark:bg-cyan-500/20 text-slate-900 dark:text-cyan-100 border border-slate-200/60 dark:border-cyan-400/35 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                {t(lang, 'officeScope')}
              </button>
            </div>
          )}

          <select
            aria-label="Select chart year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-mono font-semibold rounded-lg glass-input"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live Bar Chart Canvas */}
      <div className="rounded-xl bg-white/60 dark:bg-slate-950/50 border border-white/80 dark:border-white/10 p-4 sm:p-5">
        <div className="relative h-52 flex items-end justify-between gap-2 sm:gap-3 pt-6">
          {/* Subtle Horizontal Guide Lines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => (
            <div
              key={ratio}
              className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-slate-300/60 dark:border-white/10 flex justify-end"
              style={{ bottom: `${ratio * 100 * 0.8 + 14}%` }}
            >
              <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 -mt-3.5 pr-1">
                {Math.round(maxMonthDays * ratio)}d
              </span>
            </div>
          ))}

          {monthlyData.map((m, idx) => {
            const totalH = Math.min(100, (m.totalApproved / maxMonthDays) * 100);
            const seg = (val: number) => (m.totalApproved > 0 ? (val / m.totalApproved) * 100 : 0);
            const isSelected = activeMonth === idx;

            return (
              <button
                key={idx}
                type="button"
                onMouseEnter={() => setActiveMonth(idx)}
                onFocus={() => setActiveMonth(idx)}
                onClick={() => setActiveMonth(isSelected ? null : idx)}
                className={`group relative flex-1 h-full flex flex-col items-center justify-end focus:outline-none rounded-lg transition-colors ${
                  isSelected ? 'bg-sky-500/10 dark:bg-cyan-400/10' : 'hover:bg-white/40 dark:hover:bg-white/5'
                }`}
              >
                <span className="text-[10px] font-mono tabular-nums font-semibold text-slate-700 dark:text-cyan-200 mb-1 h-4">
                  {m.totalApproved > 0 ? `${m.totalApproved}d` : ''}
                </span>
                <div className="w-full max-w-[28px] h-[78%] flex flex-col justify-end rounded-t-md overflow-hidden bg-slate-200/50 dark:bg-white/5 border border-white/60 dark:border-white/10">
                  {m.totalApproved > 0 && (
                    <div className="w-full flex flex-col-reverse transition-all duration-300" style={{ height: `${totalH}%` }}>
                      {m.casual > 0 && <div className="w-full bg-sky-600 dark:bg-cyan-400" style={{ height: `${seg(m.casual)}%` }} />}
                      {m.vacation > 0 && <div className="w-full bg-indigo-600 dark:bg-indigo-400" style={{ height: `${seg(m.vacation)}%` }} />}
                      {m.medical > 0 && <div className="w-full bg-emerald-600 dark:bg-emerald-400" style={{ height: `${seg(m.medical)}%` }} />}
                      {m.dutySpecial > 0 && <div className="w-full bg-amber-500 dark:bg-amber-400" style={{ height: `${seg(m.dutySpecial)}%` }} />}
                      {m.noPay > 0 && <div className="w-full bg-rose-600 dark:bg-rose-400" style={{ height: `${seg(m.noPay)}%` }} />}
                    </div>
                  )}
                </div>
                <span className="mt-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {labels[idx]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Legend & Live Hover Readout */}
        <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 dark:bg-cyan-400" />
              <span>{t(lang, 'casualLeave')} ({totals.casual}d)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 dark:bg-indigo-400" />
              <span>{t(lang, 'vacationLeave')} ({totals.vacation}d)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-400" />
              <span>{t(lang, 'medicalLeave')} ({totals.medical}d)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 dark:bg-amber-400" />
              <span>{t(lang, 'dutyLeave')} ({totals.dutySpecial}d)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-600 dark:bg-rose-400" />
              <span>{t(lang, 'noPayLeave')} ({totals.noPay}d)</span>
            </span>
          </div>

          <div className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-cyan-200">
            {focusedMonth && activeMonth !== null
              ? `${labels[activeMonth]} ${selectedYear}: ${focusedMonth.totalApproved}d ${t(lang, 'approved')} · ${focusedMonth.shortCount} ${t(lang, 'shortLeave')} · ${focusedMonth.pendingCount} ${t(lang, 'pending')}`
              : `${selectedYear}: ${totals.totalApproved}d ${t(lang, 'approved')} · ${totals.shortCount} ${t(lang, 'shortLeave')} · ${totals.pendingCount} ${t(lang, 'pending')}`}
          </div>
        </div>
      </div>
    </section>
  );
};
