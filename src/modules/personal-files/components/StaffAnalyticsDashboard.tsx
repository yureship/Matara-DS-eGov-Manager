import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  ChevronDown,
  ChevronUp,
  FilterX,
  Layers,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  StaffRecord,
  TrilingualLang,
  UserAccount,
} from '../types/staff';
import {
  CANONICAL_BRANCHES_10,
  resolveCanonicalBranch,
} from '../../../utils/canonicalBranches';
import { getUi } from '../utils/i18n';
import {
  formatRoleLabel,
  getLocalizedField,
  hasRole,
} from '../utils/staffHelpers';

export const UNASSIGNED_DIVISION_KEY = '__UNASSIGNED__';
export const UNSPECIFIED_DESIG_KEY = '__UNSPECIFIED_DESIG__';

interface ChartBarItem {
  key: string;
  label: string;
  count: number;
  percentage: number;
  isUnassigned?: boolean;
}

interface StaffAnalyticsDashboardProps {
  staffList: StaffRecord[];
  currentUser: UserAccount;
  lang: TrilingualLang;
  loading?: boolean;
  activeDesigFilter?: string;
  activeDivisionFilter?: string;
  onSelectDesignation?: (designation: string) => void;
  onSelectDivision?: (division: string) => void;
  onClearFilters?: () => void;
  onOpenRegistry?: () => void;
}

function computeNiceAxisMax(maxVal: number): number {
  if (maxVal <= 0) return 4;
  if (maxVal <= 4) return 4;
  const rawStep = maxVal / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let niceNorm = 1;
  if (norm <= 1) niceNorm = 1;
  else if (norm <= 1.25) niceNorm = 1.25;
  else if (norm <= 1.5) niceNorm = 1.5;
  else if (norm <= 2) niceNorm = 2;
  else if (norm <= 2.5) niceNorm = 2.5;
  else if (norm <= 5) niceNorm = 5;
  else niceNorm = 10;
  return Math.ceil(maxVal / (niceNorm * mag)) * (niceNorm * mag);
}

interface SmartColumnChartProps {
  title: string;
  subtitle: string;
  items: ChartBarItem[];
  activeKey?: string;
  accent: 'teal' | 'sky';
  unitLabel: string;
  clickHint: string;
  emptyHint: string;
  onBarClick?: (key: string) => void;
  headerRight?: React.ReactNode;
  footerAction?: React.ReactNode;
}

const SmartColumnChart: React.FC<SmartColumnChartProps> = ({
  title,
  subtitle,
  items,
  activeKey,
  accent,
  unitLabel,
  clickHint,
  emptyHint,
  onBarClick,
  headerRight,
  footerAction,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const maxCount = useMemo(
    () => items.reduce((max, item) => Math.max(max, item.count), 0),
    [items]
  );
  const niceMax = useMemo(() => computeNiceAxisMax(maxCount), [maxCount]);
  const yTicks = useMemo(
    () => [
      niceMax,
      Math.round(niceMax * 0.75),
      Math.round(niceMax * 0.5),
      Math.round(niceMax * 0.25),
      0,
    ],
    [niceMax]
  );

  const inspectedItem = useMemo(() => {
    const targetKey = hoveredKey || (activeKey && activeKey !== 'ALL' ? activeKey : null);
    if (!targetKey) return null;
    return items.find((i) => i.key === targetKey) || null;
  }, [hoveredKey, activeKey, items]);

  const hasActiveFilter = Boolean(activeKey && activeKey !== 'ALL');
  const needsScroll = items.length > 9;

  return (
    <section className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {title}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {subtitle}
          </p>
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      {/* Live Hover / Active Readout Bar */}
      <div className="h-7 px-3 rounded-lg bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
        {inspectedItem ? (
          <>
            <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
              {inspectedItem.label}
            </span>
            <span className="font-mono tabular-nums font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap shrink-0">
              {inspectedItem.count} {unitLabel} · {inspectedItem.percentage.toFixed(1)}%
            </span>
          </>
        ) : (
          <span className="text-slate-500 dark:text-slate-400 truncate">
            {clickHint}
          </span>
        )}
      </div>

      {/* Smart Vertical Column Plot */}
      {items.length === 0 ? (
        <div className="h-56 flex flex-col items-center justify-center text-center px-4 gap-3 rounded-xl bg-slate-50/60 dark:bg-slate-950/30 border border-dashed border-slate-200/80 dark:border-white/10">
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
            {emptyHint}
          </p>
          {footerAction}
        </div>
      ) : (
        <div className="flex items-stretch gap-2 pt-1">
          {/* Y-Axis Scale */}
          <div className="w-9 shrink-0 h-56 flex flex-col justify-between items-end pr-1.5 pb-0.5 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 select-none">
            {yTicks.map((tick, idx) => (
              <span key={`${tick}-${idx}`} className="leading-none">
                {tick}
              </span>
            ))}
          </div>

          {/* Scrollable Plot Area + X-Axis Labels */}
          <div className="flex-1 min-w-0 overflow-x-auto pb-1">
            <div
              className="flex flex-col"
              style={needsScroll ? { minWidth: `${items.length * 76}px` } : undefined}
            >
              {/* Plot Grid & Columns */}
              <div className="relative h-56 border-b border-slate-300/80 dark:border-white/15">
                {/* Horizontal Gridlines */}
                <div
                  className="absolute inset-0 flex flex-col justify-between pointer-events-none"
                  aria-hidden="true"
                >
                  {yTicks.slice(0, -1).map((_, idx) => (
                    <div
                      key={idx}
                      className="w-full border-t border-dashed border-slate-200/90 dark:border-white/10"
                    />
                  ))}
                  <div className="w-full" />
                </div>

                {/* Columns Row */}
                <div className="relative z-10 h-full flex items-end gap-2 sm:gap-3 px-1.5 pt-6">
                  {items.map((item) => {
                    const rawPct = niceMax > 0 ? (item.count / niceMax) * 100 : 0;
                    const heightPct = item.count > 0 ? Math.max(rawPct, 4) : 0;
                    const isSelected = hasActiveFilter && activeKey === item.key;
                    const isDimmed = hasActiveFilter && activeKey !== item.key;
                    const isMuted = Boolean(item.isUnassigned);

                    const barColorClass = isMuted
                      ? 'bg-gradient-to-t from-slate-400 to-slate-300 dark:from-slate-600 dark:to-slate-500'
                      : accent === 'teal'
                        ? isSelected
                          ? 'bg-gradient-to-t from-teal-800 via-teal-600 to-emerald-400 dark:from-teal-600 dark:via-teal-400 dark:to-emerald-300'
                          : 'bg-gradient-to-t from-teal-800/90 via-teal-600/85 to-emerald-500/80 dark:from-teal-600/90 dark:via-teal-500/85 dark:to-emerald-400/80 hover:from-teal-700 hover:to-emerald-400'
                        : isSelected
                          ? 'bg-gradient-to-t from-sky-800 via-sky-600 to-cyan-400 dark:from-sky-600 dark:via-sky-400 dark:to-cyan-300'
                          : 'bg-gradient-to-t from-sky-700/90 via-sky-500/85 to-cyan-400/80 dark:from-sky-600/90 dark:via-sky-500/85 dark:to-cyan-400/80 hover:from-sky-600 hover:to-cyan-300';

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => onBarClick?.(item.key)}
                        onMouseEnter={() => setHoveredKey(item.key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        onFocus={() => setHoveredKey(item.key)}
                        onBlur={() => setHoveredKey(null)}
                        title={`${item.label}: ${item.count} (${item.percentage.toFixed(1)}%)`}
                        aria-pressed={isSelected}
                        className={`group flex-1 min-w-[44px] h-full flex flex-col justify-end items-center focus:outline-none transition-opacity duration-200 cursor-pointer ${
                          isDimmed ? 'opacity-45 hover:opacity-90' : 'opacity-100'
                        }`}
                      >
                        {/* Value Label Above Bar */}
                        <span
                          className={`mb-1 text-[11px] font-mono tabular-nums font-semibold transition-transform duration-150 group-hover:-translate-y-0.5 ${
                            isSelected
                              ? 'text-teal-800 dark:text-teal-300 scale-105'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {item.count}
                        </span>

                        {/* Vertical Glass Column */}
                        <div
                          className={`w-full max-w-[46px] rounded-t-lg transition-all duration-300 ease-out shadow-xs ${barColorClass} ${
                            isSelected
                              ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 ring-teal-600 dark:ring-teal-400'
                              : 'group-hover:brightness-105'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* X-Axis Category Labels */}
              <div className="flex items-start gap-2 sm:gap-3 px-1.5 pt-2">
                {items.map((item) => {
                  const isSelected = hasActiveFilter && activeKey === item.key;
                  return (
                    <button
                      key={`lbl-${item.key}`}
                      type="button"
                      onClick={() => onBarClick?.(item.key)}
                      onMouseEnter={() => setHoveredKey(item.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      title={item.label}
                      className={`flex-1 min-w-[44px] text-center text-[11px] leading-snug line-clamp-2 break-words transition-colors cursor-pointer ${
                        isSelected
                          ? 'font-semibold text-teal-800 dark:text-teal-300'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export const StaffAnalyticsDashboard: React.FC<StaffAnalyticsDashboardProps> = ({
  staffList,
  currentUser,
  lang,
  loading = false,
  activeDesigFilter = 'ALL',
  activeDivisionFilter = 'ALL',
  onSelectDesignation,
  onSelectDivision,
  onClearFilters,
  onOpenRegistry,
}) => {
  const ui = getUi(lang);
  const t = ui.dashboard;

  const [collapsed, setCollapsed] = useState(false);
  const [desigLimit, setDesigLimit] = useState<'8' | '12' | 'ALL'>('8');
  const [showUnassignedBranches, setShowUnassignedBranches] = useState(false);

  const isSubjectScoped =
    hasRole(currentUser, 'SUBJECT_OFFICER') &&
    !hasRole(currentUser, 'SUPER_ADMIN') &&
    !hasRole(currentUser, 'SYSTEM_ADMIN') &&
    !hasRole(currentUser, 'ADMIN_VIEWER');

  const highestViewerRoleLabel = useMemo(() => {
    if (hasRole(currentUser, 'SUPER_ADMIN')) return formatRoleLabel('SUPER_ADMIN')[lang];
    if (hasRole(currentUser, 'SYSTEM_ADMIN')) return formatRoleLabel('SYSTEM_ADMIN')[lang];
    if (hasRole(currentUser, 'ADMIN_VIEWER')) return formatRoleLabel('ADMIN_VIEWER')[lang];
    return formatRoleLabel('SUBJECT_OFFICER')[lang];
  }, [currentUser, lang]);

  const analytics = useMemo(() => {
    const total = staffList.length;
    const desigMap = new Map<string, number>();
    const branchMap = new Map<string, number>();
    let unassignedBranchCount = 0;
    let permanentCount = 0;

    for (const rec of staffList) {
      const rawDesig = String(rec.DESIGNATION || '').trim();
      const desigKey = rawDesig || UNSPECIFIED_DESIG_KEY;
      desigMap.set(desigKey, (desigMap.get(desigKey) || 0) + 1);

      const resolvedBranch = resolveCanonicalBranch({
        division: getLocalizedField(rec, lang, 'DIVISION') || rec.DIVISION_ENGLISH || rec.DIVISION,
        designation: rec.DESIGNATION,
      });
      if (resolvedBranch) {
        const branchLabel =
          lang === 'si' ? resolvedBranch.shortSi : lang === 'ta' ? resolvedBranch.shortTa : resolvedBranch.shortEn;
        branchMap.set(branchLabel, (branchMap.get(branchLabel) || 0) + 1);
      } else {
        unassignedBranchCount += 1;
      }

      const statusCombined = `${rec.EMPLOYMENT_STATUS || ''} ${rec.EMPLOYMENT_STATUS_ENGLISH || ''} ${rec.EMPLOYMENT_STATUS_TAMIL || ''}`.toLowerCase();
      if (
        statusCombined.includes('ස්ථිර') ||
        statusCombined.includes('permanent') ||
        statusCombined.includes('நிரந்தரம்')
      ) {
        permanentCount += 1;
      }
    }

    const allDesignations: ChartBarItem[] = Array.from(desigMap.entries())
      .map(([key, count]) => ({
        key,
        label: key === UNSPECIFIED_DESIG_KEY ? t.unspecifiedDesig : key,
        count,
        percentage: total > 0 ? (count / total) * 100 : 0,
        isUnassigned: key === UNSPECIFIED_DESIG_KEY,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    const canonicalOrder = new Map<string, number>();
    CANONICAL_BRANCHES_10.forEach((b, idx) => {
      const lbl = lang === 'si' ? b.shortSi : lang === 'ta' ? b.shortTa : b.shortEn;
      canonicalOrder.set(lbl, idx);
    });

    const namedBranches: ChartBarItem[] = Array.from(branchMap.entries())
      .map(([key, count]) => ({
        key,
        label: key,
        count,
        percentage: total > 0 ? (count / total) * 100 : 0,
      }))
      .sort((a, b) => (canonicalOrder.get(a.key) ?? 99) - (canonicalOrder.get(b.key) ?? 99));

    return {
      total,
      allDesignations,
      namedBranches,
      unassignedBranchCount,
      assignedBranchOfficersCount: total - unassignedBranchCount,
      permanentCount,
    };
  }, [staffList, lang, t.unspecifiedDesig]);

  const visibleDesignations = useMemo(() => {
    if (desigLimit === 'ALL') return analytics.allDesignations;
    const limitNum = desigLimit === '12' ? 12 : 8;
    return analytics.allDesignations.slice(0, limitNum);
  }, [analytics.allDesignations, desigLimit]);

  const visibleBranches = useMemo(() => {
    const list = [...analytics.namedBranches];
    if (
      (showUnassignedBranches || list.length === 0) &&
      analytics.unassignedBranchCount > 0
    ) {
      list.push({
        key: UNASSIGNED_DIVISION_KEY,
        label: t.unassignedLabel,
        count: analytics.unassignedBranchCount,
        percentage:
          analytics.total > 0
            ? (analytics.unassignedBranchCount / analytics.total) * 100
            : 0,
        isUnassigned: true,
      });
    }
    return list;
  }, [
    analytics.namedBranches,
    analytics.unassignedBranchCount,
    analytics.total,
    showUnassignedBranches,
    t.unassignedLabel,
  ]);

  const scopeLabel = useMemo(() => {
    const list = currentUser.assignedDesignations || [];
    if (list.includes('*')) return ui.roles.allDesigsOption;
    return list.join(', ') || ui.common.noData;
  }, [currentUser.assignedDesignations, ui.common.noData, ui.roles.allDesigsOption]);

  const handleToggleDesignation = (key: string) => {
    if (!onSelectDesignation) return;
    if (activeDesigFilter === key) {
      onSelectDesignation('ALL');
    } else {
      onSelectDesignation(key);
    }
  };

  const handleToggleDivision = (key: string) => {
    if (!onSelectDivision) return;
    if (activeDivisionFilter === key) {
      onSelectDivision('ALL');
    } else {
      onSelectDivision(key);
    }
  };

  const hasChartSelection =
    (activeDesigFilter && activeDesigFilter !== 'ALL') ||
    (activeDivisionFilter && activeDivisionFilter !== 'ALL');

  return (
    <div className="no-print space-y-4">
      {/* Analytics Top Header Strip */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
              {isSubjectScoped ? t.titleScoped : t.titleAll}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isSubjectScoped
              ? t.subtitleScoped(scopeLabel)
              : t.subtitleAll(highestViewerRoleLabel)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasChartSelection && onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 border border-teal-200/80 dark:border-teal-500/30 rounded-xl hover:bg-teal-100 dark:hover:bg-teal-900/60 whitespace-nowrap transition-colors"
            >
              <FilterX className="w-3.5 h-3.5" />
              {t.clearChartFilter}
            </button>
          )}
          {onOpenRegistry && (
            <button
              type="button"
              onClick={onOpenRegistry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 whitespace-nowrap transition-colors"
            >
              {t.openInRegistry}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap transition-colors"
          >
            {collapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                {t.showCharts}
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                {t.hideCharts}
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-24 glass-subtle rounded-2xl animate-pulse"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="h-80 glass-panel rounded-2xl animate-pulse" />
                <div className="h-80 glass-panel rounded-2xl animate-pulse" />
              </div>
            </div>
          ) : staffList.length === 0 ? (
            <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.noChartData}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 4-Card KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="glass-subtle rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {isSubjectScoped ? t.kpiScopedOfficers : t.kpiTotalOfficers}
                    </span>
                    <Users className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
                  </div>
                  <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-2">
                    {analytics.total}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {t.kpiBranchRecorded(
                      analytics.assignedBranchOfficersCount,
                      analytics.total
                    )}
                  </p>
                </div>

                <div className="glass-subtle rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{t.kpiDesignations}</span>
                    <Layers className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
                  </div>
                  <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-2">
                    {analytics.allDesignations.length}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {analytics.allDesignations[0]
                      ? `${analytics.allDesignations[0].label} (${analytics.allDesignations[0].count})`
                      : ui.common.noData}
                  </p>
                </div>

                <div className="glass-subtle rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{t.kpiBranches}</span>
                    <Building2 className="w-4 h-4 text-sky-700 dark:text-sky-300 shrink-0" />
                  </div>
                  <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-2">
                    {analytics.namedBranches.length}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {analytics.namedBranches[0]
                      ? `${analytics.namedBranches[0].label} (${analytics.namedBranches[0].count})`
                      : t.unassignedLabel}
                  </p>
                </div>

                <div className="glass-subtle rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{t.kpiPermanent}</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  </div>
                  <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-2">
                    {analytics.permanentCount}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                    {analytics.total > 0
                      ? `${((analytics.permanentCount / analytics.total) * 100).toFixed(1)}%`
                      : '0%'}
                  </p>
                </div>
              </div>

              {/* Dual Smart Column Charts Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {/* Chart 1: By Designation */}
                <SmartColumnChart
                  title={t.byDesignationTitle}
                  subtitle={t.byDesignationSub(
                    visibleDesignations.length,
                    analytics.allDesignations.length
                  )}
                  items={visibleDesignations}
                  activeKey={activeDesigFilter}
                  accent="teal"
                  unitLabel={t.officersUnit}
                  clickHint={t.clickToFilterHint}
                  emptyHint={t.noChartData}
                  onBarClick={onSelectDesignation ? handleToggleDesignation : undefined}
                  headerRight={
                    analytics.allDesignations.length > 8 && (
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10">
                        {(['8', '12', 'ALL'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setDesigLimit(mode)}
                            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                              desigLimit === mode
                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {mode === '8'
                              ? t.top8
                              : mode === '12'
                                ? t.top12
                                : t.showAll}
                          </button>
                        ))}
                      </div>
                    )
                  }
                />

                {/* Chart 2: By Branch / Division */}
                <SmartColumnChart
                  title={t.byBranchTitle}
                  subtitle={t.byBranchSub(
                    analytics.namedBranches.length,
                    analytics.unassignedBranchCount
                  )}
                  items={visibleBranches}
                  activeKey={activeDivisionFilter}
                  accent="sky"
                  unitLabel={t.officersUnit}
                  clickHint={t.clickToFilterHint}
                  emptyHint={t.noBranchDataHint}
                  onBarClick={onSelectDivision ? handleToggleDivision : undefined}
                  headerRight={
                    analytics.namedBranches.length > 0 &&
                    analytics.unassignedBranchCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowUnassignedBranches((prev) => !prev)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          showUnassignedBranches
                            ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200'
                            : 'bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-white/15 hover:bg-white dark:hover:bg-white/15'
                        }`}
                      >
                        {showUnassignedBranches ? t.namedOnly : t.showUnassigned}
                      </button>
                    )
                  }
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
