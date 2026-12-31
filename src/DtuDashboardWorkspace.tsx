import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  CheckCircle2,
  Cpu,
  CreditCard,
  Download,
  Globe,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {
  AppLanguage,
  CitizenRequestRecord,
  DigitalPaymentRecord,
  GovernancePlanRecord,
  ServiceAppointmentRecord,
  StaffMember,
} from '../types';
import {
  exportRowsToCsv,
  listCitizenRequests,
  listDigitalPayments,
  listServiceAppointments,
} from '../services/digitalGovernanceService';
const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

function daysSince(isoDate?: string): number {
  if (!isoDate) return 0;
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor((Date.now() - parsed) / 86400000));
}

interface DtuDashboardWorkspaceProps {
  lang: AppLanguage;
  officeId: string;
  officeName: string;
  staffMembers: StaffMember[];
  governancePlans: GovernancePlanRecord[];
  onNavigate?: (view: 'citizen_services' | 'digital_payments') => void;
}

export const DtuDashboardWorkspace: React.FC<DtuDashboardWorkspaceProps> = ({
  lang,
  officeId,
  officeName,
  staffMembers,
  governancePlans,
  onNavigate,
}) => {
  const [requests, setRequests] = useState<CitizenRequestRecord[]>([]);
  const [appointments, setAppointments] = useState<ServiceAppointmentRecord[]>([]);
  const [payments, setPayments] = useState<DigitalPaymentRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, appts, pays] = await Promise.all([
        listCitizenRequests(officeId),
        listServiceAppointments(officeId),
        listDigitalPayments(officeId),
      ]);
      setRequests(reqs);
      setAppointments(appts);
      setPayments(pays);
    } finally {
      setLoading(false);
    }
  }, [officeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const analytics = useMemo(() => {
    const activeStaff = staffMembers.filter((s) => s.status === 'active').length;
    const totalStaff = staffMembers.length;
    const staffDigitalRatio = totalStaff > 0 ? Math.round((activeStaff / totalStaff) * 100) : 0;

    // Payments
    let totalLkr = 0;
    let digitalLkr = 0;
    for (const p of payments) {
      const amt = Number(p.amountLkr) || 0;
      totalLkr += amt;
      if (p.method !== 'cash') digitalLkr += amt;
    }
    const digitalPayPct = totalLkr > 0 ? Math.round((digitalLkr / totalLkr) * 100) : 0;

    // Citizen requests SLA (> 3d warning, > 7d critical)
    const overdueRequests = requests
      .filter((r) => r.status === 'submitted' || r.status === 'in_review')
      .map((r) => ({ ...r, ageDays: daysSince(r.submittedDate) }))
      .filter((r) => r.ageDays >= 3)
      .sort((a, b) => b.ageDays - a.ageDays);

    const onTimeRequests = requests.length - overdueRequests.length;
    const slaPct = requests.length > 0 ? Math.round((onTimeRequests / requests.length) * 100) : 100;

    // Post mail SLA from governancePlans
    const postMailItems = governancePlans.filter((p) => p.moduleId === 'post_mail');
    const overdueMail = postMailItems
      .filter((p) => p.status === 'draft' || p.status === 'submitted')
      .map((p) => {
        const recDate = String(p.fields?.receivedDate || p.fields?.date || '');
        return { id: p.id, title: p.titleOrItem, branch: String(p.fields?.routedBranch || 'Registry'), ageDays: daysSince(recDate) };
      })
      .filter((m) => m.ageDays >= 7)
      .sort((a, b) => b.ageDays - a.ageDays);

    // Online intake score
    const onlineIntakeTotal = requests.length + appointments.length;
    const intakeScore = Math.min(100, onlineIntakeTotal > 0 ? Math.round(40 + Math.min(60, onlineIntakeTotal * 4)) : 25);

    // Overall Readiness Score (0-100) weighted across the 4 pillars
    const readinessScore = Math.round(
      intakeScore * 0.25 + digitalPayPct * 0.25 + slaPct * 0.25 + staffDigitalRatio * 0.25
    );

    // Branch breakdown
    const branchMap = new Map<string, { branch: string; requests: number; appts: number; payments: number; digitalAmt: number }>();
    const touch = (name: string) => {
      const k = name || 'General';
      if (!branchMap.has(k)) {
        branchMap.set(k, { branch: k, requests: 0, appts: 0, payments: 0, digitalAmt: 0 });
      }
      return branchMap.get(k)!;
    };
    requests.forEach((r) => { touch(r.branchName).requests += 1; });
    appointments.forEach((a) => { touch(a.branchName).appts += 1; });
    payments.forEach((p) => {
      const row = touch(p.branchName);
      row.payments += 1;
      if (p.method !== 'cash') row.digitalAmt += Number(p.amountLkr) || 0;
    });

    return {
      activeStaff,
      totalStaff,
      staffDigitalRatio,
      totalLkr,
      digitalLkr,
      digitalPayPct,
      overdueRequests,
      overdueMail,
      slaPct,
      onlineIntakeTotal,
      readinessScore,
      branchRows: Array.from(branchMap.values()).sort(
        (a, b) => b.requests + b.appts + b.payments - (a.requests + a.appts + a.payments)
      ),
    };
  }, [staffMembers, payments, requests, appointments, governancePlans]);

  const handleExportReportJson = () => {
    const payload = {
      officeId,
      officeName,
      generatedAt: new Date().toISOString(),
      budget2027ReadinessScore: analytics.readinessScore,
      pillars: {
        onlineCitizenServices: { requests: requests.length, appointments: appointments.length },
        digitalPayments: { totalLkr: analytics.totalLkr, digitalLkr: analytics.digitalLkr, digitalSharePct: analytics.digitalPayPct },
        dtuSlaCompliance: { slaPct: analytics.slaPct, overdueCitizenRequests: analytics.overdueRequests.length, overduePostMail: analytics.overdueMail.length },
        accessibility: { wcagLevel: '2.1 AA', languages: ['si', 'en', 'ta'], activeStaffRatioPct: analytics.staffDigitalRatio },
      },
      branches: analytics.branchRows,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DTU_2027_Progress_${officeId}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportBranchesCsv = () => {
    exportRowsToCsv(
      `DTU_2027_Branches_${officeId}_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Branch', 'OnlineRequests', 'Appointments', 'PaymentsCount', 'DigitalRevenueLKR'],
      analytics.branchRows.map((b) => [b.branch, b.requests, b.appts, b.payments, b.digitalAmt])
    );
  };

  return (
    <div className="space-y-5">
      <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Cpu className="h-6 w-6 text-violet-600 dark:text-violet-400" />
            {tr(lang, 'DTU ඩිජිටල් පරිවර්තන මෙහෙයුම් පුවරුව (2027)', 'DTU Digital Transformation Dashboard (2027)', 'DTU டிஜிட்டல் மாற்றப் பலகை (2027)')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {tr(
              lang,
              '2027 අයවැය යෝජනා 02 වැනි වගන්තියට අනුකූලව කාර්යාලයේ ඩිජිටල් සේවා, GovPay/QR, DTU SLA සහ W3C ප්‍රවේශ්‍යතා ප්‍රගතිය.',
              'Live readiness scorecard aligned with the 2027 Budget Implementation directive (Clause 02).',
              '2027 வரவுசெலவுத் திட்ட வழிகாட்டலுக்கு இணங்க நேரடி முன்னேற்றம்.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
          >
            <Printer className="h-4 w-4" />
            {tr(lang, 'වාර්තාව මුද්‍රණය කරන්න', 'Print 2027 Report', 'அறிக்கை அச்சிடு')}
          </button>
          <button
            type="button"
            onClick={handleExportReportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:border-violet-700 dark:bg-slate-900 dark:text-violet-300"
          >
            <Download className="h-4 w-4" />
            JSON
          </button>
          <button
            type="button"
            onClick={handleExportBranchesCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            aria-label="Refresh DTU stats"
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Overall Score Banner */}
      <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg">
          <span className="text-3xl font-extrabold">{analytics.readinessScore}</span>
          <span className="text-[11px] font-semibold opacity-90">/ 100</span>
        </div>
        <div className="flex-1 space-y-2">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {tr(lang, 'සමස්ත 2027 ඩිජිටල් සූදානම් දර්ශකය', 'Overall 2027 Digital Readiness Score', 'ஒட்டுமொத்த 2027 டிஜிட்டல் தயார்நிலை')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {officeName} · {new Date().toISOString().slice(0, 10)}
          </p>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-emerald-500 transition-all"
              style={{ width: `${analytics.readinessScore}%` }}
            />
          </div>
        </div>
      </div>

      {/* 4 Clause-02 Pillar Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate?.('citizen_services')}
          className="glass-card-subtle rounded-2xl p-4 text-left hover:border-violet-400 transition space-y-1.5"
        >
          <Globe className="h-5 w-5 text-sky-600 dark:text-sky-400" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {tr(lang, '1. මහජන e-සේවා', '1. Remote e-Services', '1. இணைய e-சேவைகள்')}
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{analytics.onlineIntakeTotal}</p>
          <p className="text-[11px] text-slate-500">
            {requests.length} {tr(lang, 'අයදුම්පත්', 'reqs', 'விண்ணப்பங்கள்')} · {appointments.length} {tr(lang, 'හමුවීම්', 'appts', 'சந்திப்புகள்')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('digital_payments')}
          className="glass-card-subtle rounded-2xl p-4 text-left hover:border-emerald-400 transition space-y-1.5"
        >
          <CreditCard className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {tr(lang, '2. GovPay / QR ගෙවීම්', '2. GovPay / QR Share', '2. GovPay / QR பங்கு')}
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{analytics.digitalPayPct}%</p>
          <p className="text-[11px] text-slate-500">
            Rs. {analytics.digitalLkr.toLocaleString('en-LK')} / {analytics.totalLkr.toLocaleString('en-LK')}
          </p>
        </button>

        <div className="glass-card-subtle rounded-2xl p-4 space-y-1.5">
          <CheckCircle2 className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {tr(lang, '3. DTU SLA අනුකූලතාව', '3. DTU SLA Compliance', '3. DTU SLA இணக்கம்')}
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{analytics.slaPct}%</p>
          <p className="text-[11px] text-slate-500">
            {analytics.overdueRequests.length + analytics.overdueMail.length} {tr(lang, 'ප්‍රමාද අනතුරු ඇඟවීම්', 'overdue alerts', 'தாமத எச்சரிக்கைகள்')}
          </p>
        </div>

        <div className="glass-card-subtle rounded-2xl p-4 space-y-1.5">
          <Accessibility className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-400" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {tr(lang, '4. W3C ප්‍රවේශ්‍යතාව', '4. W3C Accessibility', '4. W3C அணுகல்தன்மை')}
          </p>
          <p className="text-2xl font-extrabold text-fuchsia-600 dark:text-fuchsia-400">AA</p>
          <p className="text-[11px] text-slate-500">
            {tr(lang, 'සිං/EN/தமிழ் · හඬ · Contrast', 'SI/EN/TA · TTS · Contrast', 'SI/EN/TA · குரல் · மாறுபாடு')}
          </p>
        </div>
      </div>

      {/* Overdue SLA Alerts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass-surface rounded-3xl p-5 space-y-3">
          <h3 className="text-base font-bold flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <AlertCircle className="h-5 w-5" />
            {tr(lang, 'ප්‍රමාද වූ මහජන අයදුම්පත් (දින 3+)', 'Overdue Citizen Requests (3+ Days)', 'தாமதமான விண்ணப்பங்கள் (3+ நாட்கள்)')}
          </h3>
          {analytics.overdueRequests.length === 0 ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              {tr(lang, 'ප්‍රමාද වූ මහජන අයදුම්පත් නොමැත.', 'No overdue citizen requests.', 'தாமதமான விண்ணப்பங்கள் இல்லை.')}
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.overdueRequests.slice(0, 8).map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs dark:border-amber-800 dark:bg-amber-950/30">
                  <div className="min-w-0 pr-2">
                    <span className="font-mono font-bold">{r.refCode}</span> — {r.serviceType}
                    <div className="text-[11px] text-slate-500">{r.branchName}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${
                    r.ageDays >= 7 ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                  }`}>
                    {r.ageDays}d
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-surface rounded-3xl p-5 space-y-3">
          <h3 className="text-base font-bold flex items-center gap-2 text-rose-700 dark:text-rose-300">
            <AlertCircle className="h-5 w-5" />
            {tr(lang, 'ප්‍රමාද වූ ලිපි / තැපැල් (දින 7+)', 'Overdue Post Mail (7+ Days)', 'தாமதமான தபால் (7+ நாட்கள்)')}
          </h3>
          {analytics.overdueMail.length === 0 ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              {tr(lang, 'ප්‍රමාද වූ තැපැල් ලේඛන නොමැත.', 'No overdue post mail records.', 'தாமதமான தபால் இல்லை.')}
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.overdueMail.slice(0, 8).map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs dark:border-rose-800 dark:bg-rose-950/30">
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold truncate">{m.title}</div>
                    <div className="text-[11px] text-slate-500">{m.branch}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 font-bold text-white">
                    {m.ageDays}d
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Branch Digital Adoption Table */}
      <div className="glass-surface rounded-3xl p-5 space-y-3">
        <h3 className="text-base font-bold">
          {tr(lang, 'අංශ අනුව ඩිජිටල් භාවිතය (Branch Adoption)', 'Branch Digital Adoption Breakdown', 'பிரிவு வாரியான டிஜிட்டல் பயன்பாடு')}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="py-2 pr-3">{tr(lang, 'අංශය', 'Branch', 'பிரிவு')}</th>
                <th className="py-2 pr-3 text-right">{tr(lang, 'e-අයදුම්පත්', 'Requests', 'விண்ணப்பங்கள்')}</th>
                <th className="py-2 pr-3 text-right">{tr(lang, 'හමුවීම්', 'Appointments', 'சந்திப்புகள்')}</th>
                <th className="py-2 pr-3 text-right">{tr(lang, 'ගෙවීම් ගණන', 'Payments', 'கட்டணங்கள்')}</th>
                <th className="py-2 text-right">{tr(lang, 'ඩිජිටල් ආදායම (LKR)', 'Digital Revenue (LKR)', 'டிஜிட்டல் வருவாய்')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.branchRows.map((b) => (
                <tr key={b.branch}>
                  <td className="py-2.5 pr-3 font-semibold">{b.branch}</td>
                  <td className="py-2.5 pr-3 text-right">{b.requests}</td>
                  <td className="py-2.5 pr-3 text-right">{b.appts}</td>
                  <td className="py-2.5 pr-3 text-right">{b.payments}</td>
                  <td className="py-2.5 text-right font-bold text-emerald-700 dark:text-emerald-300">
                    Rs. {b.digitalAmt.toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
              {analytics.branchRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                    {tr(lang, 'තවමත් අංශ දත්ත සටහන් වී නොමැත.', 'No branch digital activity recorded yet.', 'இன்னும் தரவு இல்லை.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Staff Digital Adoption Summary */}
      <div className="glass-card-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <span>
          {tr(
            lang,
            `ක්‍රියාකාරී ඩිජිටල් නිලධාරීන්: ${analytics.activeStaff} / ${analytics.totalStaff} (${analytics.staffDigitalRatio}%)`,
            `Active Digital Staff Accounts: ${analytics.activeStaff} / ${analytics.totalStaff} (${analytics.staffDigitalRatio}%)`,
            `செயலில் உள்ள டிஜிட்டல் பணியாளர்கள்: ${analytics.activeStaff} / ${analytics.totalStaff} (${analytics.staffDigitalRatio}%)`
          )}
        </span>
        <span className="font-semibold text-violet-700 dark:text-violet-300">
          {tr(lang, '2027 අයවැය වගන්ති 02 · DTU වාර්තාව', '2027 Budget Clause 02 · DTU Report', '2027 DTU அறிக்கை')}
        </span>
      </div>
    </div>
  );
};
