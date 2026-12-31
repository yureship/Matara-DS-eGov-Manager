import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CalendarClock, ChevronLeft, ChevronRight, UserCheck, Building2, Sparkles } from 'lucide-react';
import type { Lang } from '../lib/i18n.ts';
import {
  MONTH_NAMES_FULL,
  WEEKDAY_NAMES_MOBILE,
  WEEKDAY_NAMES_SHORT,
  getLeaveStatusLabel,
  getLeaveTypeLabel,
  getLocalizedHolidayName,
  t,
  trText,
} from '../lib/i18n.ts';
import type { HolidayEntry, LeaveRequest, StaffUser } from '../types/leave.ts';
import { expandScheduleByIsoDate } from '../../../data/meetingSchedule2027';
import { loadMeetingSchedule } from '../../../services/meetingScheduleService';

interface DashboardLeaveCalendarProps {
  requests: LeaveRequest[];
  holidays: HolidayEntry[];
  currentUser: StaffUser;
  lang: Lang;
  officeId?: string;
  districtId?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIdx: number, day: number): string {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

export const DashboardLeaveCalendar: React.FC<DashboardLeaveCalendarProps> = ({
  requests,
  holidays,
  currentUser,
  lang,
  officeId = 'MATARA_KS',
  districtId = 'MATARA',
}) => {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const currentYear = now.getFullYear();

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([currentYear, currentYear - 1, currentYear + 1, 2026, 2027]);
    for (const h of holidays) {
      const y = Number(h.date.slice(0, 4));
      if (Number.isFinite(y) && y >= 2020 && y <= 2035) yrs.add(y);
    }
    for (const r of requests) {
      const y = Number(r.startDate.slice(0, 4));
      if (Number.isFinite(y) && y >= 2020 && y <= 2035) yrs.add(y);
    }
    return Array.from(yrs).sort((a, b) => b - a);
  }, [requests, holidays, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [scope, setScope] = useState<'ME' | 'OFFICE'>('ME');
  const [meetingsByDate, setMeetingsByDate] = useState<
    Map<string, Array<{ groupNo: string; committee: string; time: string }>>
  >(() => new Map());

  useEffect(() => {
    let active = true;
    loadMeetingSchedule(officeId, districtId, selectedYear)
      .then((sched) => {
        if (!active) return;
        setMeetingsByDate(expandScheduleByIsoDate(sched));
      })
      .catch(() => {
        if (active) setMeetingsByDate(new Map());
      });
    return () => {
      active = false;
    };
  }, [officeId, districtId, selectedYear]);

  const canSeeOffice = currentUser.role !== 'USER';

  const holidayMap = useMemo(() => {
    const map = new Map<string, HolidayEntry>();
    for (const h of holidays) {
      map.set(h.date, h);
    }
    return map;
  }, [holidays]);

  const monthNames = MONTH_NAMES_FULL[lang];
  const weekdayNames = WEEKDAY_NAMES_SHORT[lang];
  const mobileWeekdayNames = WEEKDAY_NAMES_MOBILE[lang];

  const daysInMonth = useMemo(() => {
    return new Date(selectedYear, selectedMonth + 1, 0).getDate();
  }, [selectedYear, selectedMonth]);

  const leadingEmptyCells = useMemo(() => {
    return new Date(selectedYear, selectedMonth, 1).getDay();
  }, [selectedYear, selectedMonth]);

  const monthLeavesByDate = useMemo(() => {
    const map = new Map<
      string,
      {
        personal: LeaveRequest[];
        covering: LeaveRequest[];
        office: LeaveRequest[];
      }
    >();

    const firstIso = toIsoDate(selectedYear, selectedMonth, 1);
    const lastIso = toIsoDate(selectedYear, selectedMonth, daysInMonth);

    const activePool = requests.filter(
      (r) =>
        r.status !== 'CANCELLED' &&
        r.status !== 'REJECTED' &&
        r.status !== 'REVERSED' &&
        r.endDate >= firstIso &&
        r.startDate <= lastIso
    );

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIsoDate(selectedYear, selectedMonth, day);
      const personal: LeaveRequest[] = [];
      const covering: LeaveRequest[] = [];
      const office: LeaveRequest[] = [];

      for (const r of activePool) {
        if (iso < r.startDate || iso > r.endDate) continue;
        if (r.userId === currentUser.id) {
          personal.push(r);
        } else if (r.coveringOfficerId === currentUser.id) {
          covering.push(r);
        } else if (scope === 'OFFICE' && canSeeOffice) {
          office.push(r);
        } else if (r.recommendOfficerId === currentUser.id || r.approveOfficerId === currentUser.id) {
          office.push(r);
        }
      }

      if (personal.length > 0 || covering.length > 0 || office.length > 0) {
        map.set(iso, { personal, covering, office });
      }
    }
    return map;
  }, [requests, selectedYear, selectedMonth, daysInMonth, currentUser.id, scope, canSeeOffice]);

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedYear((y) => y - 1);
      setSelectedMonth(11);
      setSelectedDate(toIsoDate(selectedYear - 1, 11, 1));
    } else {
      const m = selectedMonth - 1;
      setSelectedMonth(m);
      setSelectedDate(toIsoDate(selectedYear, m, 1));
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedYear((y) => y + 1);
      setSelectedMonth(0);
      setSelectedDate(toIsoDate(selectedYear + 1, 0, 1));
    } else {
      const m = selectedMonth + 1;
      setSelectedMonth(m);
      setSelectedDate(toIsoDate(selectedYear, m, 1));
    }
  };

  const handleJumpToday = () => {
    setSelectedYear(currentYear);
    setSelectedMonth(now.getMonth());
    setSelectedDate(todayStr);
  };

  const selectedDayInfo = useMemo(() => {
    const holiday = holidayMap.get(selectedDate);
    const events = monthLeavesByDate.get(selectedDate) || { personal: [], covering: [], office: [] };
    const meetings = meetingsByDate.get(selectedDate) || [];
    const [yy, mm, dd] = selectedDate.split('-').map(Number);
    const dow = yy && mm && dd ? new Date(yy, mm - 1, dd).getDay() : 0;
    const isWeekend = dow === 0 || dow === 6;
    return { holiday, events, meetings, isWeekend, dow };
  }, [selectedDate, holidayMap, monthLeavesByDate, meetingsByDate]);

  return (
    <section className="glass-surface rounded-2xl p-3 sm:p-6 space-y-4 sm:space-y-5">
      {/* Header & Month Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 dark:bg-cyan-500/20 border border-sky-400/30 dark:border-cyan-400/35 text-sky-700 dark:text-cyan-300 flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              {t(lang, 'leaveCalendarTitle')} — {monthNames[selectedMonth]} {selectedYear}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">{t(lang, 'leaveCalendarSub')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSeeOffice && (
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

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg glass-input hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              aria-label="Select month"
              value={selectedMonth}
              onChange={(e) => {
                const m = Number(e.target.value);
                setSelectedMonth(m);
                setSelectedDate(toIsoDate(selectedYear, m, 1));
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg glass-input"
            >
              {monthNames.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName}
                </option>
              ))}
            </select>
            <select
              aria-label="Select calendar year"
              value={selectedYear}
              onChange={(e) => {
                const y = Number(e.target.value);
                setSelectedYear(y);
                setSelectedDate(toIsoDate(y, selectedMonth, 1));
              }}
              className="px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg glass-input"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg glass-input hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToday}
            className="px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] dark:text-cyan-200 bg-white/80 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-cyan-400/30 rounded-lg transition-colors"
          >
            {t(lang, 'today')}
          </button>
        </div>
      </div>

      {/* Calendar Grid + Selected Day Details */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="xl:col-span-8 rounded-xl bg-white/60 dark:bg-slate-950/50 border border-white/80 dark:border-white/10 p-2 sm:p-4">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1.5 sm:mb-2">
            {weekdayNames.map((wd, idx) => (
              <div
                key={wd}
                className={`text-center text-[10px] sm:text-[11px] font-semibold py-1 truncate ${
                  idx === 0 || idx === 6
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className="sm:hidden">{mobileWeekdayNames[idx]}</span>
                <span className="hidden sm:inline">{wd}</span>
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {Array.from({ length: leadingEmptyCells }).map((_, idx) => (
              <div key={`empty-${idx}`} className="min-h-[54px] sm:min-h-[78px] rounded-lg bg-slate-100/30 dark:bg-white/[0.02]" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const iso = toIsoDate(selectedYear, selectedMonth, dayNum);
              const dow = (leadingEmptyCells + idx) % 7;
              const isWeekend = dow === 0 || dow === 6;
              const holiday = holidayMap.get(iso);
              const dayEvents = monthLeavesByDate.get(iso);
              const isToday = iso === todayStr;
              const isSelected = iso === selectedDate;

              const hasPersonal = (dayEvents?.personal.length || 0) > 0;
              const hasCovering = (dayEvents?.covering.length || 0) > 0;
              const hasOffice = (dayEvents?.office.length || 0) > 0;
              const dayMeetings = meetingsByDate.get(iso) || [];

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  className={`min-h-[54px] sm:min-h-[78px] p-1 sm:p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all overflow-hidden ${
                    isSelected
                      ? 'bg-sky-50/95 dark:bg-cyan-500/20 border-sky-500 dark:border-cyan-400 shadow-sm ring-1 ring-sky-400/50 dark:ring-cyan-400/40'
                      : holiday
                        ? 'bg-amber-50/75 dark:bg-amber-950/35 border-amber-200/80 dark:border-amber-400/30 hover:bg-amber-50 dark:hover:bg-amber-950/50'
                        : isWeekend
                          ? 'bg-slate-100/65 dark:bg-slate-900/45 border-slate-200/50 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/10'
                          : 'bg-white/75 dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`font-mono tabular-nums text-xs font-semibold ${
                        isToday
                          ? 'px-1.5 py-0.5 rounded bg-[#1E3A5F] dark:bg-cyan-500 text-white dark:text-slate-950'
                          : isWeekend || holiday
                            ? 'text-rose-700 dark:text-rose-300'
                            : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {dayNum}
                    </span>
                    <div className="flex items-center gap-1">
                      {dayMeetings.length > 0 && (
                        <span
                          className="w-2 h-2 rounded-full bg-violet-600 dark:bg-violet-400 shrink-0"
                          title={dayMeetings.map((m) => `${m.committee} (${m.time})`).join(', ')}
                        />
                      )}
                      {holiday && (
                        <span className="text-[9px] font-mono font-bold text-amber-800 dark:text-amber-300 uppercase">
                          {holiday.category === 'POYA' ? 'POYA' : 'HOL'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-0.5 w-full mt-1">
                    {holiday && (
                      <div
                        className="text-[10px] leading-tight font-medium text-amber-900 dark:text-amber-200 truncate"
                        title={getLocalizedHolidayName(holiday, lang)}
                      >
                        {getLocalizedHolidayName(holiday, lang)}
                      </div>
                    )}

                    {hasPersonal &&
                      dayEvents!.personal.slice(0, 1).map((r) => (
                        <div
                          key={r.id}
                          className={`px-1 py-0.5 rounded text-[10px] font-medium truncate ${
                            r.status === 'APPROVED'
                              ? 'bg-emerald-600/15 dark:bg-emerald-500/25 text-emerald-900 dark:text-emerald-200'
                              : 'bg-sky-600/15 dark:bg-cyan-500/25 text-sky-900 dark:text-cyan-200'
                          }`}
                        >
                          {getLeaveTypeLabel(r.leaveType, lang)}
                        </div>
                      ))}

                    {hasCovering && (
                      <div className="px-1 py-0.5 rounded text-[10px] font-medium bg-indigo-600/15 dark:bg-indigo-500/25 text-indigo-900 dark:text-indigo-200 truncate">
                        {t(lang, 'actingDutyLabel')} ({dayEvents!.covering.length})
                      </div>
                    )}

                    {hasOffice && !hasPersonal && (
                      <div className="px-1 py-0.5 rounded text-[10px] font-mono bg-slate-200/80 dark:bg-white/10 text-slate-800 dark:text-slate-200 truncate">
                        +{dayEvents!.office.length} {t(lang, 'officeLeaveLabel')}
                      </div>
                    )}

                    {dayMeetings.length > 0 && (
                      <div
                        className="px-1 py-0.5 rounded text-[9px] font-semibold bg-violet-600/15 dark:bg-violet-500/25 text-violet-900 dark:text-violet-200 truncate"
                        title={dayMeetings.map((m) => m.committee).join(', ')}
                      >
                        ● {dayMeetings.length}{' '}
                        {lang === 'si' ? 'රැස්වීම්' : lang === 'ta' ? 'கூட்டம்' : 'mtg'}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Calendar Legend */}
          <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-4 text-[11px] text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-400" />
              <span>{t(lang, 'approved')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 dark:bg-cyan-400" />
              <span>{t(lang, 'pending')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 dark:bg-indigo-400" />
              <span>{t(lang, 'actingDutyLabel')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 dark:bg-amber-400" />
              <span>{t(lang, 'publicHolidayLabel')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-600 dark:bg-violet-400" />
              <span>
                {lang === 'si'
                  ? 'කාර්යාල රැස්වීම්'
                  : lang === 'ta'
                    ? 'அலுவலகக் கூட்டங்கள்'
                    : 'Scheduled Meetings'}
              </span>
            </span>
          </div>
        </div>

        {/* Selected Date Detail Inspector */}
        <div className="xl:col-span-4 rounded-xl bg-white/65 dark:bg-slate-950/55 border border-white/80 dark:border-white/12 p-4 space-y-3">
          <div className="border-b border-slate-200/70 dark:border-white/10 pb-2.5">
            <p className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300">
              {t(lang, 'selectDateDetails')}
            </p>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <h3 className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                {selectedDate}
              </h3>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {weekdayNames[selectedDayInfo.dow]}
                {selectedDayInfo.isWeekend ? ` · ${t(lang, 'weekendLabel')}` : ''}
              </span>
            </div>
          </div>

          {selectedDayInfo.holiday && (
            <div className="p-3 rounded-lg bg-amber-50/90 dark:bg-amber-950/45 border border-amber-200/80 dark:border-amber-400/35 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{t(lang, 'publicHolidayLabel')}</span>
              </div>
              <p className="text-xs font-medium text-slate-900 dark:text-white">
                {getLocalizedHolidayName(selectedDayInfo.holiday, lang)}
              </p>
              <p className="text-[11px] font-mono text-amber-800 dark:text-amber-300">
                {selectedDayInfo.holiday.category}
              </p>
            </div>
          )}

          {selectedDayInfo.meetings.length > 0 && (
            <div className="p-3 rounded-lg bg-violet-50/90 dark:bg-violet-950/45 border border-violet-200/80 dark:border-violet-400/35 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-900 dark:text-violet-200">
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lang === 'si'
                    ? 'නියමිත රැස්වීම්'
                    : lang === 'ta'
                      ? 'திட்டமிடப்பட்ட கூட்டங்கள்'
                      : 'Scheduled Meetings'}
                </span>
              </div>
              <div className="space-y-1.5">
                {selectedDayInfo.meetings.map((m, idx) => (
                  <div
                    key={`${m.groupNo}-${m.committee}-${idx}`}
                    className="rounded-md bg-white/80 dark:bg-slate-900/60 px-2.5 py-1.5 text-xs"
                  >
                    <p className="font-bold text-slate-900 dark:text-white leading-snug">
                      {m.committee}
                    </p>
                    <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                      {m.time}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedDayInfo.events.personal.length === 0 &&
          selectedDayInfo.events.covering.length === 0 &&
          selectedDayInfo.events.office.length === 0 &&
          selectedDayInfo.meetings.length === 0 &&
          !selectedDayInfo.holiday ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {t(lang, 'noEventsOnDate')}
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
              {selectedDayInfo.events.personal.map((r) => (
                <div
                  key={`p-${r.id}`}
                  className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-cyan-400/25 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {t(lang, 'personalLeaveLabel')}: {getLeaveTypeLabel(r.leaveType, lang)}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-cyan-300">
                      {getLeaveStatusLabel(r.status, lang)}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    {r.refNumber} · {r.startDate} → {r.endDate} ({r.workingDays} {t(lang, 'daysUnit')})
                  </p>
                  {r.coveringOfficerName && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t(lang, 'coveringOfficer')}: {r.coveringOfficerName}
                    </p>
                  )}
                </div>
              ))}

              {selectedDayInfo.events.covering.map((r) => (
                <div
                  key={`c-${r.id}`}
                  className="p-3 rounded-lg bg-indigo-50/80 dark:bg-indigo-950/45 border border-indigo-200/80 dark:border-indigo-400/30 space-y-1"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{t(lang, 'actingDutyLabel')}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-900 dark:text-white">
                    {r.employeeName}{r.employeeCode ? ` (${r.employeeCode})` : ''}
                  </p>
                  <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                    {getLeaveTypeLabel(r.leaveType, lang)} · {getLeaveStatusLabel(r.status, lang)}
                  </p>
                </div>
              ))}

              {selectedDayInfo.events.office.map((r) => (
                <div
                  key={`o-${r.id}`}
                  className="p-3 rounded-lg bg-slate-50/85 dark:bg-slate-900/60 border border-slate-200/75 dark:border-white/10 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                      <Building2 className="w-3.5 h-3.5 text-slate-500 dark:text-cyan-300 shrink-0" />
                      <span>{r.employeeName}</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-cyan-300">
                      {getLeaveStatusLabel(r.status, lang)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {r.employeeCode ? `${r.employeeCode} · ` : ''}{trText(r.division, lang)} · {getLeaveTypeLabel(r.leaveType, lang)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
