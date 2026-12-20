import React, { useMemo, useState } from 'react';
import { BellRing, CalendarClock, Check, CheckCircle2, Copy, MessageCircle, Phone } from 'lucide-react';
import { HrAlertCategory, StaffRecord, TrilingualLang } from '../types/staff';
import { getUi } from '../utils/i18n';
import {
  computeHrAlerts,
  formatTelHref,
  formatWhatsAppLink,
  normalizeNic,
} from '../utils/staffHelpers';

interface HrAlertsViewProps {
  staffList: StaffRecord[];
  lang: TrilingualLang;
  onOpenStaffByNic: (nicNo: string) => void;
}

export const HrAlertsView: React.FC<HrAlertsViewProps> = ({
  staffList,
  lang,
  onOpenStaffByNic,
}) => {
  const ui = getUi(lang);
  const t = ui.hrAlerts;
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | HrAlertCategory>('ALL');
  const [copiedDigest, setCopiedDigest] = useState(false);

  const staffByNic = useMemo(() => {
    const map = new Map<string, StaffRecord>();
    for (const s of staffList) {
      const nic = normalizeNic(s.NIC_NO);
      if (nic) map.set(nic, s);
    }
    return map;
  }, [staffList]);

  const alerts = useMemo(() => computeHrAlerts(staffList), [staffList]);

  const filtered = useMemo(() => {
    if (categoryFilter === 'ALL') return alerts;
    return alerts.filter((a) => a.category === categoryFilter);
  }, [alerts, categoryFilter]);

  const overdueCount = alerts.filter((a) => a.severity === 'overdue').length;
  const upcomingCount = alerts.filter((a) => a.severity === 'upcoming').length;

  const handleCopyWeeklyDigest = async () => {
    const lines = [
      'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය — සතිපතා මානව සම්පත් ඇඟවීම් වාර්තාව',
      `Matara DS Weekly HR Digest (${new Date().toISOString().slice(0, 10)})`,
      '--------------------------------------------------',
      ...filtered.map(
        (al, idx) =>
          `${idx + 1}. [${al.title}] ${al.fullName} (${al.designation} · ${al.nicNo}) — Due: ${al.dueDate} (${al.detail})`
      ),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedDigest(true);
    setTimeout(() => setCopiedDigest(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t.title}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
            <span className="text-red-700 dark:text-red-400 font-semibold">{overdueCount} {t.overdue}</span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="text-amber-700 dark:text-amber-400 font-semibold">{upcomingCount} {t.dueSoon}</span>
          </div>
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={handleCopyWeeklyDigest}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              {copiedDigest ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedDigest ? t.copiedDigest : t.copyDigest}
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 glass-subtle rounded-xl w-fit">
          {(
            [
              { id: 'ALL', label: t.tabs.ALL },
              { id: 'increment', label: t.tabs.increment },
              { id: 'retirement', label: t.tabs.retirement },
              { id: 'probation', label: t.tabs.probation },
              { id: 'second_language', label: t.tabs.second_language },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === tab.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">{t.triggerHint}</span>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{t.noAlertsTitle}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.noAlertsDesc}</p>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/75 border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 font-semibold">{t.cols[0]}</th>
                  <th className="py-3 px-4 font-semibold">{t.cols[1]}</th>
                  <th className="py-3 px-4 font-semibold">{t.cols[2]}</th>
                  <th className="py-3 px-4 font-semibold">{t.cols[3]}</th>
                  <th className="py-3 px-4 font-semibold text-right">{t.cols[4]}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                {filtered.map((al) => (
                  <tr key={al.id} className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {al.severity === 'overdue' ? (
                          <BellRing className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                        ) : (
                          <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <span
                          className={`font-semibold ${
                            al.severity === 'overdue'
                              ? 'text-red-800 dark:text-red-300'
                              : al.severity === 'upcoming'
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {al.title}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{al.fullName}</div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {al.designation} · <span className="font-mono">{al.nicNo}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {al.dueDate}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{al.detail}</td>
                    <td className="py-3 px-4 text-right">
                      {(() => {
                        const matchedStaff = staffByNic.get(normalizeNic(al.nicNo));
                        const telHref = formatTelHref(matchedStaff?.PHONE_NO || '');
                        const waHref = formatWhatsAppLink(
                          matchedStaff?.WHATSAPP_NO || matchedStaff?.PHONE_NO || ''
                        );
                        return (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {telHref && (
                              <a
                                href={telHref}
                                title={ui.registry.callTooltip}
                                className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-white/80 dark:hover:bg-white/10 rounded-lg"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noreferrer"
                                title={ui.registry.whatsappTooltip}
                                className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 rounded-lg"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenStaffByNic(al.nicNo)}
                              className="px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg whitespace-nowrap shrink-0"
                            >
                              {t.openFileBtn}
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
