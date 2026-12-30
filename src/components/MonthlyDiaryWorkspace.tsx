import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarCheck,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Download,
  FileCheck2,
  Loader2,
  MapPin,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { AppLanguage, OfficeBrandingConfig, StaffMember } from '../types';
import { ResolvedIdentity } from '../services/firestoreService';
import {
  AdvanceProgramEntry,
  listMonthlyDiaries,
  MonthlyDiaryRecord,
  MonthlyDiaryStatus,
  saveMonthlyDiary,
  WorkDiaryEntry,
} from '../services/smartOpsService';
import { DigitalQrApprovalStamp } from './DigitalQrApprovalStamp';
import { t } from '../utils/i18n';
import { STATE_EMBLEM_URL } from '../utils/sriLankaUtils';

interface MonthlyDiaryWorkspaceProps {
  user: User;
  identity: ResolvedIdentity;
  staffMembers: StaffMember[];
  currentOfficerName: string;
  currentRoleLabel: string;
  officeConfig: OfficeBrandingConfig;
  lang: AppLanguage;
}

const DIARY_STATUS_LABELS: Record<
  MonthlyDiaryStatus,
  { si: string; en: string; ta: string; badgeClass: string }
> = {
  draft: {
    si: 'කෙටුම්පත (Draft)',
    en: 'Draft',
    ta: 'வரைவு',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  },
  officer_signed: {
    si: '1. නිලධාරියා අත්සන් කළා (ලිපිකරු පරීක්ෂාවට)',
    en: '1. Officer Signed (Pending Clerk)',
    ta: '1. அதிகாரி கையொப்பம் (எழுத்தர் நிலுவை)',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
  },
  clerk_checked: {
    si: '2. ලිපිකරු පරීක්ෂා කළා (අධීක්ෂණ නිලධාරිට)',
    en: '2. Clerk Checked (Pending Supervisor)',
    ta: '2. எழுத்தர் சரிபார்த்தார் (மேற்பார்வையாளர் நிலுவை)',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700',
  },
  supervisor_approved: {
    si: '3. අධීක්ෂණ නිලධාරි අනුමත කළා (ප්‍රධානී අනුමැතියට)',
    en: '3. Supervisor Approved (Pending Head)',
    ta: '3. மேற்பார்வையாளர் அனுமதி (தலைவர் நிலுவை)',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700',
  },
  head_approved: {
    si: '4. ආයතන ප්‍රධානී අවසන් අනුමැතිය (සම්පූර්ණයි)',
    en: '4. Final Head Approved (Complete)',
    ta: '4. இறுதித் தலைவர் அனுமதி (முடிந்தது)',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700',
  },
  returned: {
    si: 'සංශෝධනය සඳහා ආපසු එවන ලදී',
    en: 'Returned for Revision',
    ta: 'திருத்தத்திற்காக திருப்பப்பட்டது',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  },
};

function makeRowId(): string {
  return `R_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeStageVerifyCode(monthKey: string, officerUid: string, stageNo: 1 | 2 | 3 | 4): string {
  const ym = monthKey.replace(/[^0-9]/g, '');
  const uidPart = officerUid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  return `DIARY-${ym}-${uidPart}-S${stageNo}`;
}

export const MonthlyDiaryWorkspace: React.FC<MonthlyDiaryWorkspaceProps> = ({
  user,
  identity,
  staffMembers,
  currentOfficerName,
  currentRoleLabel,
  officeConfig,
  lang,
}) => {
  const currentMonthDefault = new Date().toISOString().slice(0, 7);
  const [monthKey, setMonthKey] = useState<string>(currentMonthDefault);
  const [selectedOfficerUid, setSelectedOfficerUid] = useState<string>(user.uid);
  const [subTab, setSubTab] = useState<'advance' | 'diary' | 'workflow'>('diary');

  const [allDiaries, setAllDiaries] = useState<MonthlyDiaryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Editable draft buffers for the active diary
  const [advanceEntries, setAdvanceEntries] = useState<AdvanceProgramEntry[]>([]);
  const [workEntries, setWorkEntries] = useState<WorkDiaryEntry[]>([]);
  const [diaryRemarks, setDiaryRemarks] = useState<string>('');
  const [stageNote, setStageNote] = useState<string>('');

  // Quick-add row states
  const [newAdvDate, setNewAdvDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [newAdvDuty, setNewAdvDuty] = useState<string>('');
  const [newAdvLocation, setNewAdvLocation] = useState<string>('');
  const [newAdvKm, setNewAdvKm] = useState<string>('0');

  const [newWorkDate, setNewWorkDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [newWorkFrom, setNewWorkFrom] = useState<string>('08:30');
  const [newWorkTo, setNewWorkTo] = useState<string>('16:15');
  const [newWorkLocation, setNewWorkLocation] = useState<string>('');
  const [newWorkDuty, setNewWorkDuty] = useState<string>('');
  const [newWorkKm, setNewWorkKm] = useState<string>('0');
  const [newWorkRemarks, setNewWorkRemarks] = useState<string>('');

  const canReviewAsClerkOrSupervisor =
    identity.isSuperAdmin ||
    identity.effectiveRole === 'system_admin' ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'assistant_ds' ||
    identity.effectiveRole === 'administrative_officer' ||
    identity.effectiveRole === 'district_secretary' ||
    identity.effectiveRole === 'district_admin' ||
    identity.effectiveRole === 'section_head' ||
    identity.effectiveRole === 'branch_staff_officer' ||
    identity.effectiveRole === 'records_officer' ||
    identity.effectiveRole === 'subject_officer';

  const canApproveAsHead =
    identity.isSuperAdmin ||
    identity.effectiveRole === 'system_admin' ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'assistant_ds' ||
    identity.effectiveRole === 'administrative_officer' ||
    identity.effectiveRole === 'district_secretary' ||
    identity.effectiveRole === 'district_admin';

  const reloadDiaries = async () => {
    setLoading(true);
    try {
      const list = await listMonthlyDiaries(identity.officeId || 'MATARA_KS');
      setAllDiaries(list);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load monthly diaries.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reloadDiaries();
  }, [identity.officeId]);

  const officeDisplayName =
    lang === 'si'
      ? officeConfig.officeNameSi
      : lang === 'ta'
      ? officeConfig.officeNameTa
      : officeConfig.officeNameEn;

  const selectableOfficers = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; designation: string; division: string; nic: string }>();
    map.set(user.uid, {
      uid: user.uid,
      name: currentOfficerName,
      designation: currentRoleLabel,
      division: identity.staffProfile?.staffDivision || officeDisplayName,
      nic: identity.staffProfile?.nic || '',
    });
    if (canReviewAsClerkOrSupervisor) {
      staffMembers.forEach((s) => {
        if (!map.has(s.uid)) {
          map.set(s.uid, {
            uid: s.uid,
            name: s.displayName,
            designation: s.designation || s.role,
            division: s.staffDivision || '',
            nic: s.nic || '',
          });
        }
      });
      allDiaries.forEach((d) => {
        if (!map.has(d.officerUid)) {
          map.set(d.officerUid, {
            uid: d.officerUid,
            name: d.officerName,
            designation: d.officerDesignation || 'Officer',
            division: d.officerDivision || '',
            nic: d.officerNic || '',
          });
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [
    user.uid,
    currentOfficerName,
    currentRoleLabel,
    identity.staffProfile,
    officeDisplayName,
    canReviewAsClerkOrSupervisor,
    staffMembers,
    allDiaries,
  ]);

  const activeOfficerInfo =
    selectableOfficers.find((o) => o.uid === selectedOfficerUid) || selectableOfficers[0];

  const activeDiary = useMemo(
    () =>
      allDiaries.find(
        (d) => d.monthKey === monthKey && d.officerUid === (activeOfficerInfo?.uid || user.uid)
      ) || null,
    [allDiaries, monthKey, activeOfficerInfo?.uid, user.uid]
  );

  useEffect(() => {
    setAdvanceEntries(activeDiary?.advanceEntries ? [...activeDiary.advanceEntries] : []);
    setWorkEntries(activeDiary?.workEntries ? [...activeDiary.workEntries] : []);
    setDiaryRemarks(activeDiary?.remarks || '');
  }, [activeDiary]);

  const activeStatus: MonthlyDiaryStatus = activeDiary?.status || 'draft';
  const isOwner = (activeOfficerInfo?.uid || user.uid) === user.uid;
  const canOwnerEdit = isOwner && (activeStatus === 'draft' || activeStatus === 'returned');

  const computedTotalDays = useMemo(() => {
    const s = new Set(workEntries.map((w) => w.date.trim()).filter(Boolean));
    return Math.min(31, s.size);
  }, [workEntries]);

  const computedTotalKm = useMemo(
    () =>
      Math.round(
        workEntries.reduce((acc, w) => acc + Math.max(0, Number(w.distanceKm || 0)), 0) * 10
      ) / 10,
    [workEntries]
  );

  const computedPlannedKm = useMemo(
    () =>
      Math.round(
        advanceEntries.reduce((acc, a) => acc + Math.max(0, Number(a.estimatedKm || 0)), 0) * 10
      ) / 10,
    [advanceEntries]
  );

  const persistDiary = async (
    nextStatus: MonthlyDiaryStatus,
    overrides?: Partial<Pick<MonthlyDiaryRecord, 'stageOfficer' | 'stageClerk' | 'stageSupervisor' | 'stageHead'>>
  ) => {
    if (!activeOfficerInfo) return;
    if (!activeDiary && activeOfficerInfo.uid !== user.uid && !identity.isSuperAdmin) {
      setToast({
        type: 'err',
        text: t(
          lang,
          'වෙනත් නිලධාරියෙකුගේ මාසික දිනපොත අදාළ නිලධාරියා විසින් ආරම්භ කළ යුතුය.',
          'Each officer must initialize their own monthly diary before supervisors review it.',
          'அதிகாரி தனது மாதாந்த நாட்குறிப்பை முதலில் உருவாக்க வேண்டும்.'
        ),
      });
      return;
    }

    setSaving(true);
    setToast(null);
    try {
      await saveMonthlyDiary({
        id: activeDiary?.id,
        officeId: identity.officeId || 'MATARA_KS',
        districtId: identity.districtId || 'MATARA',
        monthKey,
        officerUid: activeOfficerInfo.uid,
        officerNic: activeOfficerInfo.nic || undefined,
        officerName: activeOfficerInfo.name,
        officerDesignation: activeOfficerInfo.designation || undefined,
        officerDivision: activeOfficerInfo.division || undefined,
        advanceEntries,
        workEntries,
        totalKm: computedTotalKm,
        totalDays: computedTotalDays,
        status: nextStatus,
        stageOfficer: overrides?.stageOfficer ?? activeDiary?.stageOfficer,
        stageClerk: overrides?.stageClerk ?? activeDiary?.stageClerk,
        stageSupervisor: overrides?.stageSupervisor ?? activeDiary?.stageSupervisor,
        stageHead: overrides?.stageHead ?? activeDiary?.stageHead,
        remarks: diaryRemarks.trim() || undefined,
        updatedByUid: user.uid,
        createdAt: activeDiary?.createdAt,
      });
      await reloadDiaries();
      setStageNote('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          'මාසික වැඩසටහන හා දිනපොත සාර්ථකව සුරැකුණි.',
          'Monthly program & work diary saved.',
          'மாதாந்த வேலைத் திட்டம் & நாட்குறிப்பு சேமிக்கப்பட்டது.'
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save monthly diary.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddAdvanceRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdvDuty.trim() || !newAdvDate) return;
    setAdvanceEntries((prev) =>
      [
        ...prev,
        {
          id: makeRowId(),
          date: newAdvDate,
          plannedDuty: newAdvDuty.trim(),
          plannedLocation: newAdvLocation.trim() || officeDisplayName,
          estimatedKm: Math.max(0, Number(newAdvKm || 0)),
        },
      ].sort((a, b) => a.date.localeCompare(b.date))
    );
    setNewAdvDuty('');
    setNewAdvLocation('');
    setNewAdvKm('0');
  };

  const handleAddWorkRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkDuty.trim() || !newWorkDate) return;
    setWorkEntries((prev) =>
      [
        ...prev,
        {
          id: makeRowId(),
          date: newWorkDate,
          timeFrom: newWorkFrom || '08:30',
          timeTo: newWorkTo || '16:15',
          location: newWorkLocation.trim() || officeDisplayName,
          dutyDone: newWorkDuty.trim(),
          distanceKm: Math.max(0, Number(newWorkKm || 0)),
          remarks: newWorkRemarks.trim() || undefined,
        },
      ].sort((a, b) => a.date.localeCompare(b.date) || a.timeFrom.localeCompare(b.timeFrom))
    );
    setNewWorkDuty('');
    setNewWorkLocation('');
    setNewWorkKm('0');
    setNewWorkRemarks('');
  };

  const handleExportCsv = () => {
    const lines = [
      ['Date', 'Time From', 'Time To', 'Location', 'Duty / Task Performed', 'Distance (KM)', 'Remarks'].join(','),
      ...workEntries.map((w) =>
        [
          w.date,
          w.timeFrom,
          w.timeTo,
          `"${(w.location || '').replace(/"/g, '""')}"`,
          `"${(w.dutyDone || '').replace(/"/g, '""')}"`,
          String(w.distanceKm || 0),
          `"${(w.remarks || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Work_Diary_${activeOfficerInfo?.name.replace(/\W+/g, '_') || 'Officer'}_${monthKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const nowIso = new Date().toISOString();
  const statusMeta = DIARY_STATUS_LABELS[activeStatus];
  const latestSignedStage =
    activeDiary?.stageHead ||
    activeDiary?.stageSupervisor ||
    activeDiary?.stageClerk ||
    activeDiary?.stageOfficer;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="glass-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white flex items-center justify-center shadow-lg shrink-0">
            <CalendarRange className="w-6 h-6" />
          </span>
          <div>
            <h2 className="text-xl font-display font-extrabold text-slate-950 dark:text-white">
              {t(
                lang,
                'මාසික වැඩසටහන සහ දිනපොත (Monthly Program & Work Diary)',
                'Monthly Program & Work Done Diary',
                'மாதாந்த வேலைத் திட்டம் & நாட்குறிப்பு'
              )}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'මාසික පූර්ව වැඩසටහන, දෛනික ක්ෂේත්‍ර/කාර්යාල රාජකාරි හා අදියර 4ක QR අත්සන් අනුමැතිය.',
                'Advance monthly program, daily work done register (KM & times) and 4-stage QR signature verification.',
                'மாதாந்த முன்னோடித் திட்டம், தினசரி கடமைப் பதிவேடு மற்றும் 4-கட்ட QR கையொப்பம்.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
              {t(lang, 'මාසය (Month)', 'Month', 'மாதம்')}
            </label>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value || currentMonthDefault)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold"
            />
          </div>

          {canReviewAsClerkOrSupervisor && selectableOfficers.length > 1 && (
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                {t(lang, 'නිලධාරියා තෝරන්න', 'Select Officer', 'அதிகாரி')}
              </label>
              <select
                value={selectedOfficerUid}
                onChange={(e) => setSelectedOfficerUid(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold max-w-[230px]"
              >
                {selectableOfficers.map((o) => (
                  <option key={o.uid} value={o.uid}>
                    {o.name} ({o.designation})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1.5 pt-3.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> {t(lang, 'මුද්‍රණය', 'Print', 'அச்சிடு')}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip + Status Badge */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="glass-surface rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'පූර්ව වැඩසටහන්', 'Advance Entries', 'முன் திட்டம்')}
          </div>
          <div className="text-2xl font-display font-extrabold font-mono mt-1 text-indigo-700 dark:text-indigo-300">
            {advanceEntries.length}{' '}
            <span className="text-xs font-normal text-slate-500">({computedPlannedKm} km)</span>
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'දෛනික රාජකාරි සටහන්', 'Work Done Logs', 'வேலைப் பதிவுகள்')}
          </div>
          <div className="text-2xl font-display font-extrabold font-mono mt-1 text-emerald-700 dark:text-emerald-300">
            {workEntries.length}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({computedTotalDays} {t(lang, 'දින', 'days', 'நாட்கள்')})
            </span>
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'මුළු ගමන් දුර (KM)', 'Total Distance (KM)', 'மொத்த தூரம் (KM)')}
          </div>
          <div className="text-2xl font-display font-extrabold font-mono mt-1 text-amber-700 dark:text-amber-300">
            {computedTotalKm} <span className="text-xs font-normal">KM</span>
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-4 flex flex-col justify-between">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'අනුමැති අදියර', 'Approval Status', 'அனுமதி நிலை')}
          </div>
          <span className={`inline-block mt-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${statusMeta.badgeClass}`}>
            {statusMeta[lang] || statusMeta.en}
          </span>
        </div>
      </div>

      {toast && (
        <div
          className={`no-print rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border border-emerald-300 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-100'
              : 'bg-rose-50 border border-rose-300 text-rose-900 dark:bg-rose-950/60 dark:border-rose-700 dark:text-rose-100'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer font-bold">
            ✕
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        {(
          [
            {
              key: 'advance',
              icon: Compass,
              label: t(lang, '1. මාසික පූර්ව වැඩසටහන (Advance Program)', '1. Advance Monthly Program', '1. மாதாந்த முன்னோடித் திட்டம்'),
            },
            {
              key: 'diary',
              icon: CalendarCheck,
              label: t(lang, '2. දෛනික රාජකාරි දිනපොත (Work Done Diary)', '2. Daily Work Done Diary', '2. தினசரி வேலை நாட்குறிப்பு'),
            },
            {
              key: 'workflow',
              icon: ShieldCheck,
              label: t(lang, '3. අදියර 4 QR අත්සන් අනුමැතිය', '3. 4-Stage QR Verification', '3. 4-கட்ட QR அனுமதி'),
            },
          ] as const
        ).map((tb) => {
          const Icon = tb.icon;
          const act = subTab === tb.key;
          return (
            <button
              key={tb.key}
              type="button"
              onClick={() => setSubTab(tb.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                act
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'glass-surface text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tb.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="glass-surface rounded-2xl p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{t(lang, 'දත්ත පූරණය වෙමින්...', 'Loading diaries...', 'ஏற்றப்படுகிறது...')}</span>
        </div>
      ) : (
        <>
          {/* TAB 1: ADVANCE MONTHLY PROGRAM */}
          {subTab === 'advance' && (
            <div className="glass-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {t(
                    lang,
                    `මාසික පූර්ව වැඩසටහන — ${monthKey}`,
                    `Advance Monthly Program — ${monthKey}`,
                    `மாதாந்த முன்னோடித் திட்டம் — ${monthKey}`
                  )}
                </h3>
                {canOwnerEdit && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => persistDiary(activeStatus)}
                    className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'වැඩසටහන සුරකින්න', 'Save Program', 'திட்டத்தை சேமி')}</span>
                  </button>
                )}
              </div>

              {canOwnerEdit && (
                <form
                  onSubmit={handleAddAdvanceRow}
                  className="no-print grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 items-end"
                >
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'දිනය', 'Date', 'தேதி')}
                    </label>
                    <input
                      type="date"
                      required
                      value={newAdvDate}
                      onChange={(e) => setNewAdvDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'සැලසුම් කළ රාජකාරිය *', 'Planned Duty *', 'திட்டமிட்ட கடமை *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={newAdvDuty}
                      onChange={(e) => setNewAdvDuty(e.target.value)}
                      placeholder={t(lang, 'උදා: ග්‍රාම නිලධාරී වසම් ක්ෂේත්‍ර පරීක්ෂාව', 'e.g. GN Division field inspection', 'எ.கா: கள ஆய்வு')}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'ස්ථානය', 'Location / GN', 'இடம்')}
                    </label>
                    <input
                      type="text"
                      value={newAdvLocation}
                      onChange={(e) => setNewAdvLocation(e.target.value)}
                      placeholder={t(lang, 'වසම / කොට්ඨාසය', 'Division / Site', 'பிரிவு / இடம்')}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">KM</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={newAdvKm}
                      onChange={(e) => setNewAdvKm(e.target.value)}
                      className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t(lang, 'එක් කරන්න', 'Add', 'சேர்')}</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
                      <th className="py-2.5 px-3 font-bold">#</th>
                      <th className="py-2.5 px-3 font-bold">{t(lang, 'දිනය', 'Date', 'தேதி')}</th>
                      <th className="py-2.5 px-3 font-bold">{t(lang, 'සැලසුම් කළ රාජකාරිය', 'Planned Duty', 'திட்டமிட்ட கடமை')}</th>
                      <th className="py-2.5 px-3 font-bold">{t(lang, 'ස්ථානය', 'Location', 'இடம்')}</th>
                      <th className="py-2.5 px-3 font-bold text-right">{t(lang, 'ඇස්තමේන්තු දුර (KM)', 'Est. KM', 'மதிப்பீட்டு KM')}</th>
                      {canOwnerEdit && <th className="py-2.5 px-3 text-right no-print">{t(lang, 'ක්‍රියා', 'Action', 'செயல்')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {advanceEntries.length === 0 ? (
                      <tr>
                        <td colSpan={canOwnerEdit ? 6 : 5} className="py-8 text-center text-slate-500">
                          {t(lang, 'මෙම මාසය සඳහා පූර්ව වැඩසටහන් සටහන් තවම එක් කර නැත.', 'No advance program entries for this month yet.', 'முன்னோடித் திட்டப் பதிவுகள் இல்லை.')}
                        </td>
                      </tr>
                    ) : (
                      advanceEntries.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-mono font-semibold whitespace-nowrap">{row.date}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{row.plannedDuty}</td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{row.plannedLocation}</td>
                          <td className="py-2 px-3 text-right font-mono">{row.estimatedKm} km</td>
                          {canOwnerEdit && (
                            <td className="py-2 px-3 text-right no-print">
                              <button
                                type="button"
                                onClick={() => setAdvanceEntries((prev) => prev.filter((x) => x.id !== row.id))}
                                className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: DAILY WORK DONE DIARY */}
          {subTab === 'diary' && (
            <div className="glass-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                    {t(
                      lang,
                      `දෛනික රාජකාරි දිනපොත — ${activeOfficerInfo?.name || currentOfficerName} (${monthKey})`,
                      `Daily Work Done Diary — ${activeOfficerInfo?.name || currentOfficerName} (${monthKey})`,
                      `தினசரி வேலை நாட்குறிப்பு — ${activeOfficerInfo?.name || currentOfficerName} (${monthKey})`
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {t(lang, 'සේවා ස්ථාන, වේලාවන්, ඉටු කළ රාජකාරි හා ගමන් දුර (KM) සටහන් කරන්න.', 'Log daily locations, time range, duties performed and travel distance (KM).', 'தினசரி இடங்கள், நேரம், கடமைகள் மற்றும் தூரத்தை (KM) பதிவு செய்யவும்.')}
                  </p>
                </div>
                {canOwnerEdit && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => persistDiary(activeStatus)}
                    className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'දිනපොත සුරකින්න', 'Save Diary', 'நாட்குறிப்பை சேமி')}</span>
                  </button>
                )}
              </div>

              {canOwnerEdit && (
                <form
                  onSubmit={handleAddWorkRow}
                  className="no-print grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 items-end"
                >
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'දිනය', 'Date', 'தேதி')}
                    </label>
                    <input
                      type="date"
                      required
                      value={newWorkDate}
                      onChange={(e) => setNewWorkDate(e.target.value)}
                      className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'සිට', 'From', 'தொடக்கம்')}
                    </label>
                    <input
                      type="time"
                      value={newWorkFrom}
                      onChange={(e) => setNewWorkFrom(e.target.value)}
                      className="w-full px-1.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'දක්වා', 'To', 'முடிவு')}
                    </label>
                    <input
                      type="time"
                      value={newWorkTo}
                      onChange={(e) => setNewWorkTo(e.target.value)}
                      className="w-full px-1.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'ස්ථානය', 'Location', 'இடம்')}
                    </label>
                    <input
                      type="text"
                      value={newWorkLocation}
                      onChange={(e) => setNewWorkLocation(e.target.value)}
                      placeholder={t(lang, 'ස්ථානය / වසම', 'Place / GN', 'இடம்')}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      {t(lang, 'ඉටු කළ රාජකාරිය *', 'Work / Duty Done *', 'செய்த கடமை *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={newWorkDuty}
                      onChange={(e) => setNewWorkDuty(e.target.value)}
                      placeholder={t(lang, 'සිදු කළ රාජකාරිය...', 'Work performed...', 'செய்த வேலை...')}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">KM</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={newWorkKm}
                      onChange={(e) => setNewWorkKm(e.target.value)}
                      className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t(lang, 'සටහන එක් කරන්න', 'Add Entry', 'சேர்')}</span>
                    </button>
                  </div>
                  <div className="sm:col-span-12">
                    <input
                      type="text"
                      value={newWorkRemarks}
                      onChange={(e) => setNewWorkRemarks(e.target.value)}
                      placeholder={t(lang, 'අමතර සටහන් (විකල්ප)', 'Additional remarks (optional)', 'கூடுதல் குறிப்புகள் (விருப்பம்)')}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                </form>
              )}

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
                      <th className="py-2.5 px-3 font-bold">{t(lang, 'දිනය', 'Date', 'தேதி')}</th>
                      <th className="py-2.5 px-3 font-bold">{t(lang, 'වේලාව', 'Time', 'நேரம்')}</th>
                      <th className="py-2.5 px-3 font-bold">{t(lang, 'ස්ථානය', 'Location', 'இடம்')}</th>
                      <th className="py-2.5 px-3 font-bold">{t(lang, 'ඉටු කළ රාජකාරිය', 'Duty Performed', 'செய்த கடமை')}</th>
                      <th className="py-2.5 px-3 font-bold text-right">{t(lang, 'දුර (KM)', 'KM', 'KM')}</th>
                      {canOwnerEdit && <th className="py-2.5 px-3 text-right no-print">{t(lang, 'ක්‍රියා', 'Action', 'செயல்')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {workEntries.length === 0 ? (
                      <tr>
                        <td colSpan={canOwnerEdit ? 6 : 5} className="py-8 text-center text-slate-500">
                          {t(lang, 'දිනපොත් සටහන් තවම ඇතුළත් කර නොමැත.', 'No daily diary entries logged yet.', 'தினசரிப் பதிவுகள் இல்லை.')}
                        </td>
                      </tr>
                    ) : (
                      workEntries.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">{row.date}</td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {row.timeFrom} – {row.timeTo}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                              <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                              {row.location}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-white">{row.dutyDone}</div>
                            {row.remarks && <div className="text-[11px] text-slate-500">{row.remarks}</div>}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">{row.distanceKm} km</td>
                          {canOwnerEdit && (
                            <td className="py-2.5 px-3 text-right no-print">
                              <button
                                type="button"
                                onClick={() => setWorkEntries((prev) => prev.filter((x) => x.id !== row.id))}
                                className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                    {workEntries.length > 0 && (
                      <tr className="bg-slate-100/70 dark:bg-slate-800/80 font-bold">
                        <td colSpan={4} className="py-2.5 px-3 text-right">
                          {t(
                            lang,
                            `මුළු වැඩ කළ දින ගණන: ${computedTotalDays} · මුළු ගමන් දුර:`,
                            `Total Active Days: ${computedTotalDays} · Total Distance:`,
                            `மொத்த நாட்கள்: ${computedTotalDays} · மொத்த தூரம்:`
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-700 dark:text-emerald-300">
                          {computedTotalKm} KM
                        </td>
                        {canOwnerEdit && <td className="no-print" />}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="no-print">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {t(lang, 'මාසික සාරාංශ සටහන / ප්‍රකාශය', 'Monthly Summary Remarks', 'மாதாந்த சுருக்கக் குறிப்பு')}
                </label>
                <textarea
                  rows={2}
                  disabled={!canOwnerEdit}
                  value={diaryRemarks}
                  onChange={(e) => setDiaryRemarks(e.target.value)}
                  placeholder={t(lang, 'ගමන් වියදම් / ක්ෂේත්‍ර සටහන් පිළිබඳ විශේෂ කරුණු...', 'Optional travelling / diary remarks...', 'கூடுதல் குறிப்புகள்...')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
            </div>
          )}

          {/* TAB 3: 4-STAGE QR SIGNATURE WORKFLOW */}
          {subTab === 'workflow' && (
            <div className="glass-surface rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                    {t(
                      lang,
                      'අදියර 4 QR අත්සන් තහවුරු කිරීමේ ක්‍රියාවලිය',
                      '4-Stage Digital QR Signature Verification',
                      '4-கட்ட டிஜிட்டல் QR கையொப்ப சரிபார்ப்பு'
                    )}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t(
                      lang,
                      'නිලධාරියා → විෂය ලිපිකරු → අධීක්ෂණ නිලධාරි → ආයතන ප්‍රධානියා',
                      'Officer → Subject Clerk → Supervising Officer → Head of Institution / DS',
                      'அதிகாரி → எழுத்தர் → மேற்பார்வையாளர் → நிறுவனத் தலைவர்'
                    )}
                  </p>
                </div>
                <span className={`px-3 py-1 rounded-lg border text-xs font-bold ${statusMeta.badgeClass}`}>
                  {statusMeta[lang] || statusMeta.en}
                </span>
              </div>

              {/* 4-Stage Visual Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {(
                  [
                    {
                      stage: 1 as const,
                      title: t(lang, 'අදියර 1: නිලධාරියා', 'Stage 1: Officer', 'கட்டம் 1: அதிகாரி'),
                      sign: activeDiary?.stageOfficer,
                      canSign:
                        isOwner && (activeStatus === 'draft' || activeStatus === 'returned'),
                      btnLabel: t(lang, 'නිලධාරී QR අත්සන යොදන්න', 'Sign & Submit Diary', 'கையொப்பமிட்டு சமர்ப்பி'),
                      onSign: () =>
                        persistDiary('officer_signed', {
                          stageOfficer: {
                            uid: user.uid,
                            name: currentOfficerName,
                            designation: currentRoleLabel,
                            signedAt: nowIso,
                            verifyCode: makeStageVerifyCode(monthKey, activeOfficerInfo?.uid || user.uid, 1),
                            note: stageNote.trim() || undefined,
                          },
                        }),
                    },
                    {
                      stage: 2 as const,
                      title: t(lang, 'අදියර 2: ලිපිකරු පරීක්ෂාව', 'Stage 2: Subject Clerk', 'கட்டம் 2: எழுத்தர்'),
                      sign: activeDiary?.stageClerk,
                      canSign:
                        Boolean(activeDiary) &&
                        canReviewAsClerkOrSupervisor &&
                        activeStatus === 'officer_signed',
                      btnLabel: t(lang, 'ලිපිකරු QR පරීක්ෂාව තහවුරු කරන්න', 'Mark Clerk Checked', 'எழுத்தர் சரிபார்ப்பு'),
                      onSign: () =>
                        persistDiary('clerk_checked', {
                          stageClerk: {
                            uid: user.uid,
                            name: currentOfficerName,
                            designation: currentRoleLabel,
                            signedAt: nowIso,
                            verifyCode: makeStageVerifyCode(monthKey, activeOfficerInfo?.uid || user.uid, 2),
                            note: stageNote.trim() || undefined,
                          },
                        }),
                    },
                    {
                      stage: 3 as const,
                      title: t(lang, 'අදියර 3: අධීක්ෂණ නිලධාරි', 'Stage 3: Supervising Officer', 'கட்டம் 3: மேற்பார்வையாளர்'),
                      sign: activeDiary?.stageSupervisor,
                      canSign:
                        Boolean(activeDiary) &&
                        canReviewAsClerkOrSupervisor &&
                        activeStatus === 'clerk_checked',
                      btnLabel: t(lang, 'අධීක්ෂණ අනුමැතිය (QR)', 'Supervisor Approve', 'மேற்பார்வையாளர் அனுமதி'),
                      onSign: () =>
                        persistDiary('supervisor_approved', {
                          stageSupervisor: {
                            uid: user.uid,
                            name: currentOfficerName,
                            designation: currentRoleLabel,
                            signedAt: nowIso,
                            verifyCode: makeStageVerifyCode(monthKey, activeOfficerInfo?.uid || user.uid, 3),
                            note: stageNote.trim() || undefined,
                          },
                        }),
                    },
                    {
                      stage: 4 as const,
                      title: t(lang, 'අදියර 4: ආයතන ප්‍රධානියා', 'Stage 4: Head / DS', 'கட்டம் 4: தலைவர் / பிரதேச செயலாளர்'),
                      sign: activeDiary?.stageHead,
                      canSign:
                        Boolean(activeDiary) &&
                        canApproveAsHead &&
                        activeStatus === 'supervisor_approved',
                      btnLabel: t(lang, 'අවසන් ප්‍රධානී QR අනුමැතිය', 'Final Head Approval', 'இறுதித் தலைவர் அனுமதி'),
                      onSign: () =>
                        persistDiary('head_approved', {
                          stageHead: {
                            uid: user.uid,
                            name: currentOfficerName,
                            designation: currentRoleLabel,
                            signedAt: nowIso,
                            verifyCode: makeStageVerifyCode(monthKey, activeOfficerInfo?.uid || user.uid, 4),
                            note: stageNote.trim() || undefined,
                          },
                        }),
                    },
                  ]
                ).map((step) => (
                  <div
                    key={step.stage}
                    className={`rounded-2xl border p-4 space-y-2.5 flex flex-col justify-between ${
                      step.sign
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                        : 'bg-white/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {step.title}
                        </span>
                        {step.sign ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <FileCheck2 className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </div>

                      {step.sign ? (
                        <div className="text-[11px] space-y-0.5 text-slate-700 dark:text-slate-200">
                          <div className="font-bold">{step.sign.name}</div>
                          {step.sign.designation && (
                            <div className="text-slate-500 dark:text-slate-400">{step.sign.designation}</div>
                          )}
                          <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                            {step.sign.verifyCode}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {step.sign.signedAt.slice(0, 16).replace('T', ' ')}
                          </div>
                          {step.sign.note && (
                            <div className="italic text-slate-600 dark:text-slate-300 pt-0.5">
                              “{step.sign.note}”
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          {t(lang, 'තවම අත්සන් කර නැත.', 'Pending verification.', 'நிலுவையில் உள்ளது.')}
                        </p>
                      )}
                    </div>

                    {step.canSign && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void step.onSign()}
                        className="no-print w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>{step.btnLabel}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Optional stage remark & Return action for supervisors */}
              {(canOwnerEdit || canReviewAsClerkOrSupervisor) && activeStatus !== 'head_approved' && (
                <div className="no-print flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <input
                    type="text"
                    value={stageNote}
                    onChange={(e) => setStageNote(e.target.value)}
                    placeholder={t(
                      lang,
                      'අත්සන් / ආපසු යැවීමේ සටහන (විකල්ප)...',
                      'Stage endorsement / return note (optional)...',
                      'கையொப்பம் / திருப்புதல் குறிப்பு (விருப்பம்)...'
                    )}
                    className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  {Boolean(activeDiary) &&
                    canReviewAsClerkOrSupervisor &&
                    (activeStatus === 'officer_signed' ||
                      activeStatus === 'clerk_checked' ||
                      activeStatus === 'supervisor_approved') && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void persistDiary('returned', {
                            stageClerk: activeDiary?.stageClerk,
                            stageSupervisor: activeDiary?.stageSupervisor,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t(lang, 'නිලධාරියාට ආපසු යවන්න', 'Return to Officer', 'அதிகாரிக்கு திருப்பு')}</span>
                      </button>
                    )}
                </div>
              )}

              {/* Latest QR Verification Seal */}
              {latestSignedStage && (
                <div className="pt-2">
                  <DigitalQrApprovalStamp
                    verifyCode={latestSignedStage.verifyCode}
                    officeId={identity.officeId}
                    districtId={identity.districtId}
                    officeName={officeDisplayName}
                    docType="monthly_diary"
                    docRef={`DIARY/${monthKey}/${activeOfficerInfo?.nic || activeOfficerInfo?.name || ''}`}
                    docTitle={`Monthly Program & Work Diary (${monthKey})`}
                    subjectName={activeOfficerInfo?.name || currentOfficerName}
                    approvedByName={latestSignedStage.name}
                    approvedByDesignation={latestSignedStage.designation || statusMeta.en}
                    approvedAtIso={latestSignedStage.signedAt}
                    summaryNote={`${workEntries.length} logs · ${computedTotalDays} days · ${computedTotalKm} KM (${statusMeta.en})`}
                    lang={lang}
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* PRINTABLE MONTHLY DIARY & ADVANCE PROGRAM SHEET */}
      <div className="hidden print:block bg-white text-black p-4 space-y-4">
        <div className="flex items-center gap-3 border-b-2 border-black pb-2">
          <img src={STATE_EMBLEM_URL} alt="" className="w-12 h-12 object-contain" />
          <div>
            <h1 className="text-base font-bold">{officeDisplayName}</h1>
            <p className="text-xs">
              {t(lang, 'මාසික වැඩසටහන හා දිනපොත (Monthly Program & Work Done Diary)', 'Monthly Program & Work Done Diary', 'மாதாந்த வேலைத் திட்டம் & நாட்குறிப்பு')} — {monthKey}
            </p>
            <p className="text-xs">
              {activeOfficerInfo?.name} · {activeOfficerInfo?.designation} · {computedTotalDays} Days · {computedTotalKm} KM
            </p>
          </div>
        </div>
        <table className="w-full border-collapse border border-black text-[10.5px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black p-1">Date</th>
              <th className="border border-black p-1">Time</th>
              <th className="border border-black p-1">Location</th>
              <th className="border border-black p-1">Work / Duty Performed</th>
              <th className="border border-black p-1 text-right">KM</th>
            </tr>
          </thead>
          <tbody>
            {workEntries.map((w) => (
              <tr key={w.id}>
                <td className="border border-black p-1">{w.date}</td>
                <td className="border border-black p-1">{w.timeFrom}-{w.timeTo}</td>
                <td className="border border-black p-1">{w.location}</td>
                <td className="border border-black p-1">{w.dutyDone}</td>
                <td className="border border-black p-1 text-right">{w.distanceKm}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
