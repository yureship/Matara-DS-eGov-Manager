import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarDays,
  Clock,
  GraduationCap,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { AppLanguage, StaffMember } from '../types';
import { CANONICAL_BRANCHES_10 } from '../utils/canonicalBranches';
import { extractPdfTextLines } from '../utils/pdfAutofill';
import { t } from '../utils/i18n';
import {
  TRAINING_CATEGORIES,
  deleteStaffTraining,
  deleteTrainingPlan,
  listOfficeTrainings,
  listTrainingPlans,
  saveStaffTraining,
  saveTrainingPlan,
  type StaffTrainingRecord,
  type TrainingPlanItem,
  type TrainingStatus,
} from '../services/staffTrainingService';

interface StaffTrainingWorkspaceProps {
  officeId: string;
  districtId: string;
  officeName: string;
  lang: AppLanguage;
  currentUserUid: string;
  currentUserName: string;
  currentUserNic?: string;
  currentUserBranchId?: string;
  staffMembers: StaffMember[];
  canManageAll: boolean;
  onUpdateStaff?: (uid: string, updates: { canManageTraining?: boolean }) => Promise<void>;
}

function getCategoryLabel(key: string, lang: AppLanguage): string {
  const found = TRAINING_CATEGORIES.find((c) => c.key === key);
  return found ? found[lang] : key;
}

function getBranchLabel(key: string, lang: AppLanguage): string {
  const found = CANONICAL_BRANCHES_10.find((b) => b.key === key);
  if (!found) return key || t(lang, 'පොදු', 'General', 'பொது');
  return lang === 'si' ? found.shortSi : lang === 'ta' ? found.shortTa : found.shortEn;
}

export const StaffTrainingWorkspace: React.FC<StaffTrainingWorkspaceProps> = ({
  officeId,
  districtId,
  officeName,
  lang,
  currentUserUid,
  currentUserName,
  currentUserNic = '',
  currentUserBranchId = 'B01',
  staffMembers,
  canManageAll,
  onUpdateStaff,
}) => {
  const [records, setRecords] = useState<StaffTrainingRecord[]>([]);
  const [plans, setPlans] = useState<TrainingPlanItem[]>([]);
  const [planYear, setPlanYear] = useState<string>('2027');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'my' | 'all' | 'analytics' | 'plan'>(canManageAll ? 'analytics' : 'my');
  const [showForm, setShowForm] = useState(false);

  // Training Subject Officer appointment
  const [showOfficerAssign, setShowOfficerAssign] = useState(false);
  const [assignOfficerQuery, setAssignOfficerQuery] = useState('');
  const [assignBusyUid, setAssignBusyUid] = useState('');

  // Individual Officer Profile Modal
  const [profileOfficerUid, setProfileOfficerUid] = useState<string | null>(null);

  // Annual Training Plan Form
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [planTargetGroup, setPlanTargetGroup] = useState('');
  const [planQuarter, setPlanQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q1');
  const [planProvider, setPlanProvider] = useState('');
  const [planParticipants, setPlanParticipants] = useState('25');
  const [planBudget, setPlanBudget] = useState('0');
  const [planStatus, setPlanStatus] = useState<TrainingStatus>('planned');
  const [planNotes, setPlanNotes] = useState('');

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [officerFilter, setOfficerFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [category, setCategory] = useState<string>('digital_it');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [hours, setHours] = useState('8');
  const [status, setStatus] = useState<TrainingStatus>('completed');
  const [certificateRef, setCertificateRef] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, planList] = await Promise.all([
        listOfficeTrainings(officeId, canManageAll ? undefined : currentUserUid),
        listTrainingPlans(officeId, planYear).catch(() => []),
      ]);
      setRecords(list);
      setPlans(planList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load training records.');
    } finally {
      setLoading(false);
    }
  }, [officeId, canManageAll, currentUserUid, planYear]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setProvider('');
    setCategory('digital_it');
    const today = new Date().toISOString().slice(0, 10);
    setStartDate(today);
    setEndDate(today);
    setHours('8');
    setStatus('completed');
    setCertificateRef('');
    setNotes('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError('');
    try {
      await saveStaffTraining({
        id: editingId || undefined,
        officeId,
        districtId,
        officerUid: currentUserUid,
        officerName: currentUserName,
        officerNic: currentUserNic,
        branchId: currentUserBranchId || 'B01',
        title: title.trim(),
        provider: provider.trim(),
        category,
        startDate,
        endDate: endDate || startDate,
        hours: Math.max(0, Number(hours) || 0),
        certificateRef: certificateRef.trim(),
        notes: notes.trim(),
        status,
      });
      resetForm();
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save training record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rec: StaffTrainingRecord) => {
    try {
      await deleteStaffTraining(rec.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const baseRecords = useMemo(() => {
    if (tab === 'my' || !canManageAll) {
      return records.filter((r) => r.officerUid === currentUserUid);
    }
    return records;
  }, [records, tab, canManageAll, currentUserUid]);

  const filteredRecords = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return baseRecords.filter((r) => {
      if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (officerFilter !== 'ALL' && r.officerUid !== officerFilter) return false;
      if (fromDate && (r.startDate || '') < fromDate) return false;
      if (toDate && (r.startDate || '') > toDate) return false;
      if (q) {
        const hay = `${r.title} ${r.provider} ${r.officerName} ${r.officerNic} ${r.certificateRef}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [baseRecords, branchFilter, categoryFilter, officerFilter, fromDate, toDate, searchQ]);

  const totalHours = useMemo(
    () => filteredRecords.reduce((sum, r) => sum + (Number(r.hours) || 0), 0),
    [filteredRecords]
  );

  const uniqueOfficersCount = useMemo(
    () => new Set(filteredRecords.map((r) => r.officerUid)).size,
    [filteredRecords]
  );

  const completedCount = useMemo(
    () => filteredRecords.filter((r) => r.status === 'completed').length,
    [filteredRecords]
  );

  const avgHoursPerOfficer = uniqueOfficersCount > 0 ? totalHours / uniqueOfficersCount : 0;

  const hoursByBranch = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRecords) {
      const k = r.branchId || 'GENERAL';
      map.set(k, (map.get(k) || 0) + (Number(r.hours) || 0));
    }
    return Array.from(map.entries())
      .map(([key, hrs]) => ({ key, label: getBranchLabel(key, lang), hours: hrs }))
      .sort((a, b) => b.hours - a.hours);
  }, [filteredRecords, lang]);

  const hoursByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRecords) {
      const k = r.category || 'other';
      map.set(k, (map.get(k) || 0) + (Number(r.hours) || 0));
    }
    return Array.from(map.entries())
      .map(([key, hrs]) => ({ key, label: getCategoryLabel(key, lang), hours: hrs }))
      .sort((a, b) => b.hours - a.hours);
  }, [filteredRecords, lang]);

  const maxBranchHrs = Math.max(1, ...hoursByBranch.map((b) => b.hours));
  const maxCatHrs = Math.max(1, ...hoursByCategory.map((c) => c.hours));

  const officerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of records) {
      if (r.officerUid) map.set(r.officerUid, r.officerName);
    }
    for (const s of staffMembers) {
      if (s.uid && !map.has(s.uid)) map.set(s.uid, s.displayName);
    }
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [records, staffMembers]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="glass-card rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-700 text-white flex items-center justify-center shadow-sm">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 dark:text-white">
              {t(
                lang,
                'නිලධාරී පුහුණු හා පැය ගණන කළමනාකරණය',
                'Officer Training & Hours Tracking',
                'உத்தியோகத்தர் பயிற்சி & மணிநேர மேலாண்மை'
              )}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {canManageAll
                ? t(
                    lang,
                    'සියලුම නිලධාරීන්ගේ පුහුණු වාර්තා, පැය ගණන විශ්ලේෂණය, පෙරහන් හා මුද්‍රණ වාර්තා',
                    'Manage, analyze, filter, and print training hours across all officers',
                    'அனைத்து அதிகாரிகளின் பயிற்சி மணிநேர பகுப்பாய்வு மற்றும் அறிக்கைகள்'
                  )
                : t(
                    lang,
                    'ඔබගේ පුහුණු වැඩසටහන් සහ පුහුණු පැය ගණන ඇතුළත් කර බලාගන්න',
                    'Submit and track your completed and upcoming training programs and hours',
                    'உங்கள் பயிற்சி நிகழ்ச்சிகள் மற்றும் மணிநேரங்களைப் பதிவு செய்யவும்'
                  )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onUpdateStaff && (
            <button
              type="button"
              onClick={() => setShowOfficerAssign((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>{t(lang, 'පුහුණු නිලධාරී පත් කිරීම', 'Appoint Training Officer', 'பயிற்சி அதிகாரி')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'නව පුහුණුවක් එක් කරන්න', 'Add Training', 'பயிற்சி சேர்')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t(lang, 'වාර්තාව මුද්‍රණය', 'Print Report', 'அறிக்கை அச்சிடு')}</span>
          </button>
        </div>
      </div>

      {/* Appoint Training Subject Officer Drawer */}
      {showOfficerAssign && onUpdateStaff && (
        <div className="glass-card rounded-2xl p-4 space-y-3 no-print border border-emerald-400/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold text-emerald-950 dark:text-emerald-100">
                {t(lang, 'පුහුණු විෂය නිලධාරී පත් කිරීම (canManageTraining)', 'Appoint Training Subject Officer', 'பயிற்சி விடய அதிகாரி நியமனம்')}
              </h3>
              <p className="text-[11px] text-slate-500">
                {t(lang, 'පත් කළ නිලධාරියාට සියලු පුහුණු වාර්තා සහ වාර්ෂික පුහුණු සැලැස්ම කළමනාකරණය කළ හැක.', 'Appointed officers can manage all staff trainings and the Annual Training Plan.', 'அனைத்து பயிற்சிப் பதிவுகளையும் நிர்வகிக்க முடியும்.')}
              </p>
            </div>
            <button type="button" onClick={() => setShowOfficerAssign(false)} className="p-1 text-slate-500 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            value={assignOfficerQuery}
            onChange={(e) => setAssignOfficerQuery(e.target.value)}
            placeholder={t(lang, 'නම හෝ NIC සොයන්න...', 'Search officer by name or NIC...', 'தேடுக...')}
            className="glass-input w-full sm:w-80 px-3 py-1.5 rounded-xl text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto">
            {staffMembers
              .filter((s) => s.status === 'active')
              .filter((s) => {
                const q = assignOfficerQuery.trim().toLowerCase();
                if (!q) return true;
                return `${s.displayName} ${s.nic || ''} ${s.designation || ''}`.toLowerCase().includes(q);
              })
              .map((s) => {
                const activeFlag = Boolean(s.canManageTraining);
                return (
                  <div key={s.uid} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold truncate">{s.displayName}</p>
                      <p className="text-[10px] text-slate-500 truncate">{s.designation} {s.nic ? `· ${s.nic}` : ''}</p>
                    </div>
                    <button
                      type="button"
                      disabled={assignBusyUid === s.uid}
                      onClick={async () => {
                        setAssignBusyUid(s.uid);
                        try {
                          await onUpdateStaff(s.uid, { canManageTraining: !activeFlag });
                          setNotice(
                            !activeFlag
                              ? t(lang, `${s.displayName} පුහුණු විෂය නිලධාරියා ලෙස පත් කරන ලදී.`, `${s.displayName} appointed as Training Officer.`, `${s.displayName} நியமிக்கப்பட்டார்.`)
                              : t(lang, `${s.displayName} ගේ පුහුණු අවසරය ඉවත් කරන ලදී.`, `Removed Training Officer permission from ${s.displayName}.`, `அனுமதி நீக்கப்பட்டது.`)
                          );
                        } finally {
                          setAssignBusyUid('');
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                        activeFlag
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {activeFlag ? t(lang, 'පත් කර ඇත ✓', 'Appointed ✓', 'நியமிக்கப்பட்டது') : t(lang, 'පත් කරන්න', 'Appoint', 'நியமி')}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Print Header */}
      <div className="hidden print:block mb-4 border-b pb-3">
        <h2 className="text-base font-bold">{officeName} — Staff Training & Hours Report</h2>
        <p className="text-xs text-slate-600">
          Generated: {new Date().toLocaleString()} · Total Records: {filteredRecords.length} · Total Hours: {totalHours} hrs
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-xs text-rose-800 dark:text-rose-200 font-medium no-print">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-xs text-emerald-900 dark:text-emerald-200 font-medium flex items-center justify-between no-print">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        {canManageAll && (
          <>
            <button
              type="button"
              onClick={() => setTab('analytics')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'analytics'
                  ? 'bg-purple-700 text-white'
                  : 'glass-card text-slate-700 dark:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{t(lang, 'විශ්ලේෂණය (Analytics)', 'Analytics', 'பகுப்பாய்வு')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'all'
                  ? 'bg-purple-700 text-white'
                  : 'glass-card text-slate-700 dark:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t(lang, 'සියලුම නිලධාරීන්', 'All Officers', 'அனைத்து அதிகாரிகள்')} ({records.length})</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setTab('my')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === 'my'
              ? 'bg-purple-700 text-white'
              : 'glass-card text-slate-700 dark:text-slate-200'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>
            {t(lang, 'මගේ පුහුණු වාර්තා', 'My Trainings', 'எனது பயிற்சிகள்')} (
            {records.filter((r) => r.officerUid === currentUserUid).length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('plan')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === 'plan'
              ? 'bg-purple-700 text-white'
              : 'glass-card text-slate-700 dark:text-slate-200'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>{t(lang, 'වාර්ෂික පුහුණු සැලැස්ම', 'Annual Training Plan', 'வருடாந்த பயிற்சித் திட்டம்')} ({plans.length})</span>
        </button>
      </div>

      {/* Annual Training Plan Tab */}
      {tab === 'plan' && (
        <div className="space-y-4">
          <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold">{t(lang, 'වර්ෂය:', 'Plan Year:', 'ஆண்டு:')}</span>
              <select
                value={planYear}
                onChange={(e) => setPlanYear(e.target.value)}
                className="glass-input px-3 py-1.5 rounded-xl text-xs font-bold font-mono-tabular"
              >
                {['2025', '2026', '2027', '2028'].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            {canManageAll && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t(lang, 'PDF Upload / Auto-Fill', 'Upload Plan PDF', 'PDF பதிவேற்று')}</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setSaving(true);
                      try {
                        const extracted = await extractPdfTextLines(file, 15);
                        const added: string[] = [];
                        for (const line of extracted.lines.slice(0, 40)) {
                          const parts = line.split(/\t|\||\s{2,}/).map((p) => p.trim()).filter(Boolean);
                          if (parts.length >= 2 && parts[0].length >= 4) {
                            const qMatch = line.match(/Q[1-4]/i)?.[0]?.toUpperCase() as 'Q1' | 'Q2' | 'Q3' | 'Q4' | undefined;
                            const id = await saveTrainingPlan({
                              officeId,
                              districtId,
                              planYear,
                              programTitle: parts[0].slice(0, 200),
                              targetGroup: (parts[1] || 'All Staff').slice(0, 150),
                              quarter: qMatch || 'Q1',
                              provider: (parts[2] || '').slice(0, 150),
                              estimatedParticipants: Number((line.match(/\b(\d{1,3})\b/) || [])[1]) || 25,
                              budgetLkr: 0,
                              status: 'planned',
                              notes: `Imported from ${file.name}`,
                              createdByUid: currentUserUid,
                            });
                            added.push(id);
                          }
                        }
                        if (added.length === 0 && extracted.lines[0]) {
                          setPlanTitle(extracted.lines[0].slice(0, 200));
                          setPlanNotes(extracted.fullText.slice(0, 500));
                          setShowPlanForm(true);
                        } else {
                          setNotice(t(lang, `${file.name} වෙතින් පුහුණු සැලසුම් ${added.length}ක් එක් කරන ලදී.`, `Imported ${added.length} training plan items from ${file.name}.`, `${added.length} திட்டங்கள் சேர்க்கப்பட்டன.`));
                          await loadData();
                        }
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'PDF import failed.');
                      } finally {
                        setSaving(false);
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPlanTitle('');
                    setPlanTargetGroup('');
                    setPlanQuarter('Q1');
                    setPlanProvider('');
                    setPlanParticipants('25');
                    setPlanBudget('0');
                    setPlanStatus('planned');
                    setPlanNotes('');
                    setShowPlanForm(true);
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t(lang, 'සැලසුම් අයිතමයක්', 'Add Plan Item', 'திட்டம் சேர்')}</span>
                </button>
              </div>
            )}
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">Q</th>
                    <th className="py-2.5 px-3 font-bold">{t(lang, 'පුහුණු වැඩසටහන', 'Program', 'பயிற்சி')}</th>
                    <th className="py-2.5 px-3 font-bold">{t(lang, 'ඉලක්ක කණ්ඩායම', 'Target Group', 'இலக்கு')}</th>
                    <th className="py-2.5 px-3 font-bold">{t(lang, 'ආයතනය', 'Provider', 'நிறுவனம்')}</th>
                    <th className="py-2.5 px-3 font-bold text-right">{t(lang, 'සහභාගී', 'Pax', 'எண்ணிக்கை')}</th>
                    <th className="py-2.5 px-3 font-bold text-right">{t(lang, 'අයවැය රු.', 'Budget', 'வரவு')}</th>
                    <th className="py-2.5 px-3 font-bold">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                    {canManageAll && <th className="py-2.5 px-3 text-right no-print" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {plans.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        {t(lang, `${planYear} වාර්ෂික පුහුණු සැලැස්මට තවම අයිතම එක් කර නොමැත.`, `No annual training plan items for ${planYear} yet.`, 'திட்டங்கள் இல்லை.')}
                      </td>
                    </tr>
                  ) : (
                    plans.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3 font-mono-tabular font-bold">{p.quarter}</td>
                        <td className="py-2.5 px-3 font-semibold">{p.programTitle}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{p.targetGroup || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{p.provider || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">{p.estimatedParticipants}</td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">{Number(p.budgetLkr || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-3 uppercase text-[10px] font-bold">{p.status}</td>
                        {canManageAll && (
                          <td className="py-2.5 px-3 text-right no-print">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTrainingPlan(p.id);
                                await loadData();
                              }}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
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
        </div>
      )}

      {/* Filters */}
      <div className="glass-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 no-print">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder={t(lang, 'පුහුණුව / නිලධාරී / ආයතනය සොයන්න...', 'Search title, officer, provider...', 'தேடுக...')}
            className="glass-input w-full pl-8 pr-3 py-2 rounded-xl text-xs"
          />
        </div>
        {canManageAll && tab !== 'my' && (
          <>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="ALL">{t(lang, 'සියලු අංශ', 'All Branches', 'அனைத்து பிரிவுகள்')}</option>
              {CANONICAL_BRANCHES_10.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.code}. {lang === 'si' ? b.shortSi : lang === 'ta' ? b.shortTa : b.shortEn}
                </option>
              ))}
            </select>
            <select
              value={officerFilter}
              onChange={(e) => setOfficerFilter(e.target.value)}
              className="glass-input px-3 py-2 rounded-xl text-xs"
            >
              <option value="ALL">{t(lang, 'සියලු නිලධාරීන්', 'All Officers', 'அனைத்து அதிகாரிகள்')}</option>
              {officerOptions.map((o) => (
                <option key={o.uid} value={o.uid}>
                  {o.name}
                </option>
              ))}
            </select>
          </>
        )}
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="glass-input px-3 py-2 rounded-xl text-xs"
        >
          <option value="ALL">{t(lang, 'සියලු වර්ග', 'All Categories', 'அனைத்து வகைகள்')}</option>
          {TRAINING_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c[lang]}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="glass-input w-full px-2 py-2 rounded-xl text-[11px]"
            aria-label="From date"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="glass-input w-full px-2 py-2 rounded-xl text-[11px]"
            aria-label="To date"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {t(lang, 'මුළු පුහුණු වැඩසටහන්', 'Total Trainings', 'மொத்த பயிற்சிகள்')}
          </p>
          <p className="text-2xl font-extrabold text-slate-950 dark:text-white font-mono-tabular mt-1">
            {filteredRecords.length}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-purple-600" />
            {t(lang, 'මුළු පුහුණු පැය', 'Total Training Hours', 'மொத்த மணிநேரம்')}
          </p>
          <p className="text-2xl font-extrabold text-purple-700 dark:text-purple-300 font-mono-tabular mt-1">
            {totalHours.toFixed(1)}h
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {t(lang, 'නිලධාරීයෙකුගේ සාමාන්‍ය පැය', 'Avg Hours / Officer', 'சராசரி மணிநேரம்')}
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 font-mono-tabular mt-1">
            {avgHoursPerOfficer.toFixed(1)}h
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {t(lang, 'සම්පූර්ණ කළ වැඩසටහන්', 'Completed', 'முடிக்கப்பட்டது')}
          </p>
          <p className="text-2xl font-extrabold text-sky-700 dark:text-sky-300 font-mono-tabular mt-1">
            {completedCount}
          </p>
        </div>
      </div>

      {/* Analytics Charts */}
      {tab === 'analytics' && canManageAll && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass-card rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
              {t(lang, 'අංශය අනුව පුහුණු පැය (Hours by Branch)', 'Training Hours by Branch', 'பிரிவு வாரியான பயிற்சி மணிநேரம்')}
            </h3>
            {hoursByBranch.length === 0 ? (
              <p className="text-xs text-slate-500">{t(lang, 'දත්ත නොමැත.', 'No data.', 'தரவு இல்லை.')}</p>
            ) : (
              <div className="space-y-2.5">
                {hoursByBranch.map((b) => (
                  <div key={b.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{b.label}</span>
                      <span className="font-mono-tabular font-bold text-purple-700 dark:text-purple-300">
                        {b.hours.toFixed(1)}h
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-600"
                        style={{ width: `${Math.max(4, (b.hours / maxBranchHrs) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
              {t(lang, 'වර්ගය අනුව පුහුණු පැය (Hours by Category)', 'Training Hours by Category', 'வகை வாரியான பயிற்சி மணிநேரம்')}
            </h3>
            {hoursByCategory.length === 0 ? (
              <p className="text-xs text-slate-500">{t(lang, 'දත්ත නොමැත.', 'No data.', 'தரவு இல்லை.')}</p>
            ) : (
              <div className="space-y-2.5">
                {hoursByCategory.map((c) => (
                  <div key={c.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{c.label}</span>
                      <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-300">
                        {c.hours.toFixed(1)}h
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-600"
                        style={{ width: `${Math.max(4, (c.hours / maxCatHrs) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Records Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-3 px-4 font-bold">{t(lang, 'නිලධාරී / අංශය', 'Officer / Branch', 'அதிகாரி / பிரிவு')}</th>
                <th className="py-3 px-4 font-bold">{t(lang, 'පුහුණු වැඩසටහන', 'Program & Provider', 'பயிற்சி & நிறுவனம்')}</th>
                <th className="py-3 px-4 font-bold">{t(lang, 'වර්ගය', 'Category', 'வகை')}</th>
                <th className="py-3 px-4 font-bold">{t(lang, 'දින', 'Dates', 'திகதி')}</th>
                <th className="py-3 px-4 font-bold text-right">{t(lang, 'පැය', 'Hours', 'மணி')}</th>
                <th className="py-3 px-4 font-bold">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                <th className="py-3 px-4 font-bold text-right no-print">{t(lang, 'ක්‍රියා', 'Actions', 'செயல்')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    {t(lang, 'පූරණය වෙමින්...', 'Loading trainings...', 'ஏற்றுகிறது...')}
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    {t(lang, 'පුහුණු වාර්තා හමු නොවීය.', 'No training records found.', 'பயிற்சிப் பதிவுகள் இல்லை.')}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-white/60 dark:hover:bg-white/5">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setProfileOfficerUid(r.officerUid)}
                        className="font-bold text-indigo-700 dark:text-indigo-300 hover:underline text-left cursor-pointer"
                      >
                        {r.officerName}
                      </button>
                      <p className="text-[11px] text-slate-500">
                        {getBranchLabel(r.branchId, lang)} {r.officerNic ? `· ${r.officerNic}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{r.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {r.provider || '—'} {r.certificateRef ? `· Cert: ${r.certificateRef}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {getCategoryLabel(r.category, lang)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {r.startDate}
                      {r.endDate && r.endDate !== r.startDate ? ` → ${r.endDate}` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-extrabold text-purple-700 dark:text-purple-300">
                      {Number(r.hours || 0).toFixed(1)}h
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          r.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                            : r.status === 'ongoing'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                        }`}
                      >
                        {r.status === 'completed'
                          ? t(lang, 'සම්පූර්ණයි', 'Completed', 'முடிந்தது')
                          : r.status === 'ongoing'
                            ? t(lang, 'ක්‍රියාත්මකයි', 'Ongoing', 'நடைபெறுகிறது')
                            : t(lang, 'සැලසුම් කළ', 'Planned', 'திட்டமிட்டது')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right no-print">
                      {(canManageAll || r.officerUid === currentUserUid) && (
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Training Modal */}
      {showForm && (
        <div className="fixed inset-0 z-[130] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-950 dark:text-white">
                {t(lang, 'නව පුහුණු වැඩසටහනක් සටහන් කරන්න', 'Record Officer Training & Hours', 'புதிய பயிற்சிப் பதிவு')}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                  {t(lang, 'පුහුණු වැඩසටහනේ නම *', 'Training Title *', 'பயிற்சித் தலைப்பு *')}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., SLIDA Digital Governance Workshop"
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {t(lang, 'පැවැත්වූ ආයතනය', 'Provider / Institution', 'நிறுவனம்')}
                  </label>
                  <input
                    type="text"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    placeholder="e.g., SLIDA / ICTA / District Secretariat"
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {t(lang, 'වර්ගය', 'Category', 'வகை')}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    {TRAINING_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c[lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {t(lang, 'ආරම්භක දිනය *', 'Start Date *', 'தொடக்கத் திகதி *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {t(lang, 'අවසන් දිනය', 'End Date', 'முடிவுத் திகதி')}
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {t(lang, 'පුහුණු පැය ගණන *', 'Training Hours *', 'மணிநேரம் *')}
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    max="2000"
                    step="0.5"
                    required
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl font-mono-tabular"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TrainingStatus)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  >
                    <option value="completed">{t(lang, 'සම්පූර්ණයි', 'Completed', 'முடிந்தது')}</option>
                    <option value="ongoing">{t(lang, 'ක්‍රියාත්මකයි', 'Ongoing', 'நடைபெறுகிறது')}</option>
                    <option value="planned">{t(lang, 'සැලසුම් කළ', 'Planned', 'திட்டமிட்டது')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                    {t(lang, 'සහතිකපත් අංකය', 'Certificate Ref No.', 'சான்றிதழ் எண்')}
                  </label>
                  <input
                    type="text"
                    value={certificateRef}
                    onChange={(e) => setCertificateRef(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1 text-slate-800 dark:text-slate-200">
                  {t(lang, 'සටහන්', 'Notes', 'குறிப்புகள்')}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="glass-input w-full px-3 py-2 rounded-xl"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'සුරකින්න', 'Save Training', 'சேமி')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Annual Training Plan Add Modal */}
      {showPlanForm && (
        <div className="fixed inset-0 z-[130] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!planTitle.trim()) return;
              setSaving(true);
              try {
                await saveTrainingPlan({
                  officeId,
                  districtId,
                  planYear,
                  programTitle: planTitle.trim(),
                  targetGroup: planTargetGroup.trim(),
                  quarter: planQuarter,
                  provider: planProvider.trim(),
                  estimatedParticipants: Number(planParticipants) || 0,
                  budgetLkr: Number(planBudget) || 0,
                  status: planStatus,
                  notes: planNotes.trim(),
                  createdByUid: currentUserUid,
                });
                setShowPlanForm(false);
                await loadData();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to save plan.');
              } finally {
                setSaving(false);
              }
            }}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-3 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-extrabold">{t(lang, `${planYear} වාර්ෂික පුහුණු සැලසුම් අයිතමය`, `Add ${planYear} Annual Plan Item`, 'திட்டத்தைச் சேர்')}</h3>
              <button type="button" onClick={() => setShowPlanForm(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input type="text" required value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} placeholder={t(lang, 'වැඩසටහනේ නම *', 'Program Title *', 'தலைப்பு *')} className="glass-input w-full px-3 py-2 rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <select value={planQuarter} onChange={(e) => setPlanQuarter(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4')} className="glass-input px-3 py-2 rounded-xl">
                <option value="Q1">Q1 (Jan–Mar)</option>
                <option value="Q2">Q2 (Apr–Jun)</option>
                <option value="Q3">Q3 (Jul–Sep)</option>
                <option value="Q4">Q4 (Oct–Dec)</option>
              </select>
              <select value={planStatus} onChange={(e) => setPlanStatus(e.target.value as TrainingStatus)} className="glass-input px-3 py-2 rounded-xl">
                <option value="planned">Planned</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={planTargetGroup} onChange={(e) => setPlanTargetGroup(e.target.value)} placeholder={t(lang, 'ඉලක්ක කණ්ඩායම', 'Target Group', 'இலக்கு')} className="glass-input px-3 py-2 rounded-xl" />
              <input type="text" value={planProvider} onChange={(e) => setPlanProvider(e.target.value)} placeholder={t(lang, 'ආයතනය (SLIDA/ICTA)', 'Provider', 'நிறுவனம்')} className="glass-input px-3 py-2 rounded-xl" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="0" value={planParticipants} onChange={(e) => setPlanParticipants(e.target.value)} placeholder="Participants" className="glass-input px-3 py-2 rounded-xl font-mono-tabular" />
              <input type="number" min="0" value={planBudget} onChange={(e) => setPlanBudget(e.target.value)} placeholder="Budget LKR" className="glass-input px-3 py-2 rounded-xl font-mono-tabular" />
            </div>
            <textarea rows={2} value={planNotes} onChange={(e) => setPlanNotes(e.target.value)} placeholder="Notes..." className="glass-input w-full px-3 py-2 rounded-xl" />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowPlanForm(false)} className="px-4 py-2 rounded-xl border cursor-pointer">{t(lang, 'අවලංගු', 'Cancel', 'ரத்து')}</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-purple-700 text-white font-bold cursor-pointer">{t(lang, 'සුරකින්න', 'Save Plan', 'சேமி')}</button>
            </div>
          </form>
        </div>
      )}

      {/* Individual Officer Training Profile Modal */}
      {profileOfficerUid && (() => {
        const officerItems = records.filter((r) => r.officerUid === profileOfficerUid);
        const st = staffMembers.find((m) => m.uid === profileOfficerUid);
        const officerHours = officerItems.reduce((s, r) => s + (Number(r.hours) || 0), 0);
        const doneCnt = officerItems.filter((r) => r.status === 'completed').length;
        return (
          <div className="fixed inset-0 z-[135] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between border-b pb-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">{officeName}</p>
                  <h3 className="text-base font-extrabold">{st?.displayName || officerItems[0]?.officerName || 'Officer Training Profile'}</h3>
                  <p className="text-xs text-slate-500">
                    {st?.designation || ''} {st?.nic ? `· NIC: ${st.nic}` : ''} · {officerItems.length} Programs · {officerHours.toFixed(1)} Total Hours ({doneCnt} Completed)
                  </p>
                </div>
                <div className="flex items-center gap-2 no-print">
                  <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                  <button type="button" onClick={() => setProfileOfficerUid(null)} className="p-1 text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
                </div>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 border-b">
                    <th className="py-2 px-2">Program</th>
                    <th className="py-2 px-2">Provider</th>
                    <th className="py-2 px-2">Dates</th>
                    <th className="py-2 px-2 text-right">Hrs</th>
                    <th className="py-2 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {officerItems.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 px-2 font-semibold">{it.title}</td>
                      <td className="py-2 px-2 text-slate-500">{it.provider || '—'}</td>
                      <td className="py-2 px-2 font-mono-tabular whitespace-nowrap">{it.startDate}</td>
                      <td className="py-2 px-2 text-right font-mono-tabular font-bold">{it.hours}h</td>
                      <td className="py-2 px-2 uppercase text-[10px] font-bold">{it.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
