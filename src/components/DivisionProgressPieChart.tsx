import React, { useState } from 'react';
import { ArrowUpRight, Compass, PieChart as PieChartIcon, TrendingUp } from 'lucide-react';
import { AppLanguage, SubSectionId, WorkspaceSectionId } from '../types';
import { t } from '../utils/i18n';

export interface DivisionMetricItem {
  id: WorkspaceSectionId;
  code: string;
  label: string;
  labelEn: string;
  short: string;
  recordsCount: number;
  officersCount: number;
  progress: number;
  color: string;
}

interface DivisionProgressPieChartProps {
  divisionAnalytics: DivisionMetricItem[];
  progressStatusCounts: {
    completed: number;
    in_progress: number;
    delayed: number;
    not_started: number;
  };
  totalRecords: number;
  lang: AppLanguage;
  onOpenSection: (sectionId: WorkspaceSectionId, subSectionId?: SubSectionId) => void;
}

export const DivisionProgressPieChart: React.FC<DivisionProgressPieChartProps> = ({
  divisionAnalytics,
  progressStatusCounts,
  totalRecords,
  lang,
  onOpenSection,
}) => {
  const [chartMode, setChartMode] = useState<'division' | 'status'>('division');
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  // SVG circle geometry for radius = 70:
  // circumference = 2 * PI * 70 = 439.8229715
  const radius = 70;
  const circumference = 2 * Math.PI * radius;

  // Slices for Division Mode
  const divisionSlices = (() => {
    // If total records is 0, give each division an equal share for visual representation
    const totalActivity = divisionAnalytics.reduce((sum, d) => sum + (d.recordsCount || d.progress || 1), 0);
    let cumulative = 0;

    return divisionAnalytics.map((div) => {
      const val = div.recordsCount || div.progress || 1;
      const share = totalActivity > 0 ? val / totalActivity : 1 / divisionAnalytics.length;
      const strokeLength = share * circumference;
      const strokeOffset = cumulative * circumference;
      cumulative += share;

      return {
        id: div.id,
        label: div.label,
        labelEn: div.labelEn,
        value: div.recordsCount,
        progress: div.progress,
        color: div.color,
        strokeLength,
        strokeOffset,
        pct: Math.round(share * 100),
      };
    });
  })();

  // Slices for Status Mode
  const statusSlices = (() => {
    const items = [
      {
        id: 'completed',
        label: t(lang, 'සම්පූර්ණයි (Completed)', 'Completed', 'நிறைவு'),
        value: progressStatusCounts.completed,
        color: '#10b981', // emerald
      },
      {
        id: 'in_progress',
        label: t(lang, 'ක්‍රියාත්මක වෙමින් (In Progress)', 'In Progress', 'செயற்பாட்டில்'),
        value: progressStatusCounts.in_progress,
        color: '#0284c7', // sky
      },
      {
        id: 'delayed',
        label: t(lang, 'ප්‍රමාද වී ඇත (Delayed)', 'Delayed', 'தாமதம்'),
        value: progressStatusCounts.delayed,
        color: '#f43f5e', // rose
      },
      {
        id: 'not_started',
        label: t(lang, 'ආරම්භ කර නැත (Not Started)', 'Not Started', 'தொடங்கவில்லை'),
        value: progressStatusCounts.not_started,
        color: '#94a3b8', // slate
      },
    ];

    const totalStatus = items.reduce((sum, s) => sum + s.value, 0) || 1;
    let cumulative = 0;

    return items.map((item) => {
      const share = totalStatus > 0 ? item.value / totalStatus : 0.25;
      const strokeLength = share * circumference;
      const strokeOffset = cumulative * circumference;
      cumulative += share;

      return {
        ...item,
        strokeLength,
        strokeOffset,
        pct: Math.round(share * 100),
      };
    });
  })();

  const activeSlices = chartMode === 'division' ? divisionSlices : statusSlices;
  const hoveredInfo = activeSlices.find((s) => s.id === hoveredSlice);

  return (
    <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-6 border border-emerald-900/10 dark:border-emerald-400/15 shadow-sm">
      {/* Header & Chart Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-purple-700/10 dark:bg-purple-400/15 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
            <PieChartIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {t(
                lang,
                'අංශ හා විෂය කාර්යසාධන ප්‍රගති විශ්ලේෂණය (Division Progress Pie Chart)',
                'Division Progress & Analytics Pie Chart',
                'பிரிவு முன்னேற்ற வட்ட விளக்கப்படம்'
              )}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'ප්‍රධාන කාර්යාල අංශ 8 සහ සමාජ සේවා විෂය කොටස්වල ප්‍රගතිය සහ දත්ත වාර්තා බෙදීයාම.',
                'Progress and records distribution across the 8 Core DS Branches & Social Services.',
                '8 பிரதான பிரிவுகள் மற்றும் சமூக சேவைகளின் முன்னேற்றம்.'
              )}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setChartMode('division');
              setHoveredSlice(null);
            }}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              chartMode === 'division'
                ? 'bg-purple-700 text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t(lang, 'අංශ අනුව බෙදීයාම', 'Division Share', 'பிரிவுப் பகிர்வு')}
          </button>
          <button
            type="button"
            onClick={() => {
              setChartMode('status');
              setHoveredSlice(null);
            }}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              chartMode === 'status'
                ? 'bg-purple-700 text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t(lang, 'ප්‍රගති තත්ත්වය (Status)', 'Progress Status', 'முன்னேற்ற நிலை')}
          </button>
        </div>
      </div>

      {/* Pie Chart Visuals & Legend */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* SVG Donut Chart */}
        <div className="md:col-span-5 flex flex-col items-center justify-center relative">
          <svg className="w-56 h-56 transform -rotate-90" viewBox="0 0 200 200">
            {/* Background track circle */}
            <circle
              cx="100"
              cy="100"
              r={radius}
              className="stroke-slate-100 dark:stroke-slate-800/80"
              strokeWidth="24"
              fill="transparent"
            />
            {/* Segment slices */}
            {activeSlices.map((slice) => {
              const isHovered = hoveredSlice === slice.id;
              return (
                <circle
                  key={slice.id}
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="transparent"
                  stroke={slice.color}
                  strokeWidth={isHovered ? 30 : 24}
                  strokeDasharray={`${slice.strokeLength} ${circumference}`}
                  strokeDashoffset={-slice.strokeOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-300 cursor-pointer"
                  onMouseEnter={() => setHoveredSlice(slice.id)}
                  onMouseLeave={() => setHoveredSlice(null)}
                  onClick={() => {
                    if (chartMode === 'division') {
                      onOpenSection(slice.id as WorkspaceSectionId);
                    }
                  }}
                />
              );
            })}
          </svg>

          {/* Center Info in Donut */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
            {hoveredInfo ? (
              <>
                <span className="text-xl font-extrabold font-mono-tabular text-slate-950 dark:text-white">
                  {hoveredInfo.pct}%
                </span>
                <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 line-clamp-1 max-w-[120px]">
                  {hoveredInfo.label}
                </span>
                <span className="text-[10px] text-slate-500 font-mono-tabular">
                  {hoveredInfo.value} {chartMode === 'division' ? 'වාර්තා' : 'සටහන්'}
                </span>
              </>
            ) : (
              <>
                <span className="text-2xl font-extrabold font-mono-tabular text-slate-950 dark:text-white">
                  {totalRecords}
                </span>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {chartMode === 'division'
                    ? t(lang, 'සමස්ත වාර්තා', 'Total Records', 'மொத்தப் பதிவுகள்')
                    : t(lang, 'ප්‍රගති සටහන්', 'Progress Logs', 'முன்னேற்றப் பதிவுகள்')}
                </span>
                <span className="text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                  {t(lang, 'අංශ 09ක්', '9 Divisions', '9 பிரிவுகள்')}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Legend Grid */}
        <div className="md:col-span-7">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {activeSlices.map((slice) => {
              const isHovered = hoveredSlice === slice.id;
              return (
                <div
                  key={slice.id}
                  onMouseEnter={() => setHoveredSlice(slice.id)}
                  onMouseLeave={() => setHoveredSlice(null)}
                  className={`flex items-center justify-between p-2 rounded-xl transition-all cursor-pointer ${
                    isHovered
                      ? 'bg-purple-100/70 dark:bg-purple-950/50 ring-1 ring-purple-400'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                  onClick={() => {
                    if (chartMode === 'division') {
                      onOpenSection(slice.id as WorkspaceSectionId);
                    }
                  }}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {slice.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono-tabular">
                    <span className="text-[11px] text-slate-500 font-semibold">{slice.value}</span>
                    <span className="font-extrabold text-xs text-purple-700 dark:text-purple-300">
                      {slice.pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Underneath the Pie Chart: Responsive Compact Division Cards (කුඩා cards ලෙස අංශයේ නම පෙන්වීම) */}
      <div className="space-y-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            {t(
              lang,
              'අංශය මත ක්ලික් කර අදාළ අංශයේ වැඩබිමට පිවිසෙන්න:',
              'Click any division card to open its workspace:',
              'பிரிவின் பணியிடத்திற்குச் செல்ல கிளிக் செய்யவும்:'
            )}
          </span>
          <span className="text-[11px] text-slate-500">
            {t(lang, 'ප්‍රධාන අංශ 8 + සමාජ සේවා අංශය', '8 Core Branches + Social Services', '8 பிரதான பிரிவுகள்')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {divisionAnalytics.map((div) => {
            const isHovered = hoveredSlice === div.id;
            return (
              <button
                key={div.id}
                type="button"
                onClick={() => onOpenSection(div.id)}
                onMouseEnter={() => setHoveredSlice(div.id)}
                onMouseLeave={() => setHoveredSlice(null)}
                className={`text-left rounded-2xl p-3 border transition-all duration-200 hover:scale-[1.02] hover:shadow-md cursor-pointer group bg-white dark:bg-slate-900 ${
                  isHovered
                    ? 'border-purple-600 ring-2 ring-purple-300 dark:ring-purple-700 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 hover:border-purple-500'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                      style={{ backgroundColor: div.color }}
                    />
                    <span className="font-extrabold text-xs text-slate-900 dark:text-white truncate">
                      {lang === 'si' ? div.label : div.labelEn}
                    </span>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-purple-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                </div>

                <div className="flex items-baseline justify-between mt-2.5 text-xs">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    {div.recordsCount} {t(lang, 'වාර්තා', 'records', 'பதிவுகள்')}
                  </span>
                  <span className="font-mono-tabular font-extrabold text-xs text-purple-700 dark:text-purple-300">
                    {div.progress}%
                  </span>
                </div>

                <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(6, Math.min(100, div.progress))}%`,
                      backgroundColor: div.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
