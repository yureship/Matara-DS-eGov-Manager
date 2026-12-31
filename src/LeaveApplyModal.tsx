import React, { useMemo, useState } from 'react';
import { X, AlertTriangle, CheckCircle2, FileText, Paperclip, Upload, Trash2, Loader2 } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { formatFileSize, prepareDutyLetterFile } from '../lib/fileAttachment.ts';
import type { Lang } from '../lib/i18n.ts';
import { mergeDynamicTranslations, pickLang, t, trText } from '../lib/i18n.ts';
import { loadSavedOfficersForUser, saveOfficersForUser } from '../lib/savedOfficers.ts';
import {
  addCalendarDays,
  getLastLeaveDateBeforeReturn,
  isDivisionalSecretaryAccount,
  isWeekendHolidayLeaveEligible,
  splitMonthsAndDays,
  supportsHalfDayEdge,
  validateLeaveAgainstCode,
} from '../lib/leaveRules.ts';
import type {
  CircularRules,
  HalfDayEdge,
  HalfDaySession,
  HolidayEntry,
  LeaveRequest,
  LeaveType,
  StaffDirectoryEntry,
  StaffUser,
  TranslationDictionary,
} from '../types/leave.ts';
import { OfficerAutocomplete } from './OfficerAutocomplete.tsx';

interface LeaveApplyModalProps {
  user: StaffUser;
  coveringOptions: StaffDirectoryEntry[];
  existingRequests: LeaveRequest[];
  holidays: HolidayEntry[];
  rules: CircularRules;
  lang: Lang;
  onClose: () => void;
  onSubmitted: (createdRequest?: LeaveRequest) => void;
}

export const LEAVE_TYPE_OPTIONS: { value: LeaveType; labelEn: string; labelSi: string; labelTa: string }[] = [
  { value: 'CASUAL', labelEn: 'Casual Leave (අනියම් නිවාඩු)', labelSi: 'අනියම් නිවාඩු (Casual)', labelTa: 'சாதாரண விடுமுறை (Casual)' },
  { value: 'VACATION', labelEn: 'Vacation / Annual Leave (විවේක නිවාඩු)', labelSi: 'විවේක / වාර්ෂික නිවාඩු (Vacation)', labelTa: 'வருடாந்த விடுமுறை (Vacation)' },
  { value: 'MEDICAL', labelEn: 'Medical Leave (වෛද්‍ය / අසනීප නිවාඩු)', labelSi: 'වෛද්‍ය / අසනීප නිවාඩු (Medical)', labelTa: 'மருத்துவ விடுமுறை (Medical)' },
  { value: 'LAPSED', labelEn: 'Lapsed Leave / Ikuth Niwadu (ඉකුත් නිවාඩු)', labelSi: 'ඉකුත් නිවාඩු (Lapsed / Ikuth)', labelTa: 'காலாவதியான விடுமுறை (Lapsed / Ikuth)' },
  { value: 'HALF_PAY', labelEn: 'Half-Pay Leave (අඩ වැටුප් නිවාඩු)', labelSi: 'අඩ වැටුප් නිවාඩු (Half-Pay)', labelTa: 'அரைச் சம்பள விடுமுறை (Half-Pay)' },
  { value: 'HALF_DAY', labelEn: 'Half-Day Casual Leave (අර්ධ දින)', labelSi: 'අර්ධ දින නිවාඩු (Half-Day)', labelTa: 'அரை நாள் விடுமுறை (Half-Day)' },
  { value: 'SHORT_LEAVE', labelEn: 'Short Leave — 1.5 hrs (කෙටි නිවාඩු)', labelSi: 'කෙටි නිවාඩු — පැය 1.5 (Short Leave)', labelTa: 'குறுகிய நேர விடுமுறை — 1.5 மணி (Short Leave)' },
  { value: 'DUTY', labelEn: 'Duty / Official Leave (රාජකාරි නිවාඩු)', labelSi: 'රාජකාරි නිවාඩු (Duty Leave)', labelTa: 'கடமை விடுமுறை (Duty Leave)' },
  { value: 'LIEU', labelEn: 'Lieu Leave / Hilaw Niwadu (හිලව් නිවාඩු)', labelSi: 'හිලව් නිවාඩු (Lieu Leave)', labelTa: 'மாற்று விடுமுறை (Lieu Leave)' },
  { value: 'LOCAL', labelEn: 'Local Study / Training / Special Leave (දේශීය නිවාඩු)', labelSi: 'දේශීය නිවාඩු — අධ්‍යයන/පුහුණු/විශේෂ (Local)', labelTa: 'உள்நாட்டு விடுமுறை (Local Leave)' },
  { value: 'FOREIGN', labelEn: 'Foreign Leave — Out of the Island (විදේශීය නිවාඩු)', labelSi: 'විදේශීය නිවාඩු (Foreign Leave)', labelTa: 'வெளிநாட்டு விடுமுறை (Foreign Leave)' },
  { value: 'MATERNITY', labelEn: 'Maternity Leave — 84 Days (මාතෘ නිවාඩු)', labelSi: 'මාතෘ නිවාඩු — දින 84 (Maternity)', labelTa: 'மகப்பேறு விடுமுறை — 84 நாட்கள் (Maternity)' },
  { value: 'PATERNITY', labelEn: 'Paternity Leave — 3 Days (පීතෘ නිවාඩු)', labelSi: 'පීතෘ නිවාඩු — දින 3 (Paternity)', labelTa: 'தந்தைவழி விடுமுறை — 3 நாட்கள் (Paternity)' },
  { value: 'NO_PAY', labelEn: 'No-Pay Leave (වැටුප් රහිත නිවාඩු)', labelSi: 'වැටුප් රහිත නිවාඩු (No-Pay)', labelTa: 'சம்பளமற்ற விடுமுறை (No-Pay)' },
];

export const LeaveApplyModal: React.FC<LeaveApplyModalProps> = ({
  user,
  coveringOptions,
  existingRequests,
  holidays,
  rules,
  lang,
  onClose,
  onSubmitted,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [leaveType, setLeaveType] = useState<LeaveType>('CASUAL');
  const [balanceImpact, setBalanceImpact] = useState<'VACATION' | 'NO_PAY'>('VACATION');
  const [startDate, setStartDate] = useState(today);
  const [returnToServiceDate, setReturnToServiceDate] = useState(addCalendarDays(today, 1));
  const [session, setSession] = useState<HalfDaySession>('MORNING');
  const [halfDayEdge, setHalfDayEdge] = useState<HalfDayEdge>('NONE');
  const [initialSavedOfficers] = useState(() =>
    loadSavedOfficersForUser(user.id, coveringOptions, existingRequests)
  );
  const [coveringOfficerId, setCoveringOfficerId] = useState(initialSavedOfficers.coveringOfficerId);
  const [recommendOfficerId, setRecommendOfficerId] = useState(initialSavedOfficers.recommendOfficerId);
  const [approveOfficerId, setApproveOfficerId] = useState(initialSavedOfficers.approveOfficerId);
  const [dutyLetterName, setDutyLetterName] = useState('');
  const [dutyLetterSize, setDutyLetterSize] = useState<number | undefined>(undefined);
  const [dutyLetterDataUrl, setDutyLetterDataUrl] = useState('');
  const [dutyLetterBusy, setDutyLetterBusy] = useState(false);
  const [medicalCertRef, setMedicalCertRef] = useState('');
  const [medicalLetterName, setMedicalLetterName] = useState('');
  const [medicalLetterSize, setMedicalLetterSize] = useState<number | undefined>(undefined);
  const [medicalLetterDataUrl, setMedicalLetterDataUrl] = useState('');
  const [medicalLetterBusy, setMedicalLetterBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [addressDuringLeave, setAddressDuringLeave] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleDutyLetterChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setDutyLetterBusy(true);
    try {
      const prepared = await prepareDutyLetterFile(file);
      setDutyLetterName(prepared.name);
      setDutyLetterSize(prepared.size);
      setDutyLetterDataUrl(prepared.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process attachment.');
    } finally {
      setDutyLetterBusy(false);
    }
  };

  const handleMedicalLetterChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setMedicalLetterBusy(true);
    try {
      const prepared = await prepareDutyLetterFile(file);
      setMedicalLetterName(prepared.name);
      setMedicalLetterSize(prepared.size);
      setMedicalLetterDataUrl(prepared.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process Doctor Letter attachment.');
    } finally {
      setMedicalLetterBusy(false);
    }
  };

  const handleSelectCovering = (id: string) => {
    setCoveringOfficerId(id);
    saveOfficersForUser(user.id, {
      coveringOfficerId: id,
      recommendOfficerId,
      approveOfficerId,
    });
  };

  const handleSelectRecommend = (id: string) => {
    setRecommendOfficerId(id);
    saveOfficersForUser(user.id, {
      coveringOfficerId,
      recommendOfficerId: id,
      approveOfficerId,
    });
  };

  const handleSelectApprove = (id: string) => {
    setApproveOfficerId(id);
    saveOfficersForUser(user.id, {
      coveringOfficerId,
      recommendOfficerId,
      approveOfficerId: id,
    });
  };

  const handleClearAllOfficers = () => {
    setCoveringOfficerId('');
    setRecommendOfficerId('');
    setApproveOfficerId('');
    saveOfficersForUser(user.id, {
      coveringOfficerId: '',
      recommendOfficerId: '',
      approveOfficerId: '',
    });
  };

  const isSingleDaySlot = leaveType === 'HALF_DAY' || leaveType === 'SHORT_LEAVE';
  const showHalfDayEdge = supportsHalfDayEdge(leaveType);
  const effectiveHalfDayEdge: HalfDayEdge = showHalfDayEdge ? halfDayEdge : 'NONE';
  const effectiveEnd = isSingleDaySlot
    ? startDate
    : getLastLeaveDateBeforeReturn(startDate, returnToServiceDate, leaveType, effectiveHalfDayEdge);
  const effectiveReturnDate = isSingleDaySlot ? startDate : returnToServiceDate;
  const allowWeekendHolidayLeave = isWeekendHolidayLeaveEligible(user);

  const prioritizedReviewers = useMemo(() => {
    const rank = (role: StaffDirectoryEntry['role']) =>
      role === 'LEAVE_OFFICER' ? 0 : role === 'SYSTEM_ADMIN' ? 1 : 2;
    return [...coveringOptions].sort((a, b) => rank(a.role) - rank(b.role));
  }, [coveringOptions]);

  const previewValidation = useMemo(() => {
    const pseudoUsers: StaffUser[] = coveringOptions.map((c) => ({
      id: c.id,
      employeeCode: c.employeeCode,
      nic: c.nic,
      email: '',
      fullName: c.fullName,
      designation: c.designation,
      division: c.division as StaffUser['division'],
      role: c.role,
      avatarUrl: c.avatarUrl,
      appointmentType: 'PERMANENT',
      appointmentDate: today,
      active: true,
      mustChangePassword: false,
      balance: user.balance,
      createdAt: today,
    }));

    return validateLeaveAgainstCode({
      user,
      leaveType,
      startDate,
      endDate: effectiveEnd,
      halfDayEdge: effectiveHalfDayEdge,
      balanceImpact: leaveType === 'FOREIGN' || leaveType === 'LOCAL' ? balanceImpact : undefined,
      medicalCertRef: medicalCertRef || undefined,
      hasMedicalLetter: Boolean(medicalLetterDataUrl),
      coveringOfficerId: coveringOfficerId || undefined,
      existingRequests,
      allUsers: [user, ...pseudoUsers],
      holidays,
      rules,
    });
  }, [
    user,
    leaveType,
    balanceImpact,
    medicalCertRef,
    medicalLetterDataUrl,
    startDate,
    effectiveEnd,
    effectiveHalfDayEdge,
    coveringOfficerId,
    existingRequests,
    coveringOptions,
    holidays,
    rules,
    today,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!previewValidation.valid) {
      setError(previewValidation.errors.join(' '));
      return;
    }
    if (!approveOfficerId) {
      setError(
        pickLang(
          lang,
          'Please select an Approving Officer (minimum required) before submitting leave.',
          'නිවාඩු ඉල්ලීම යොමු කිරීමට අවම වශයෙන් අනුමත කරන නිලධාරියෙකු (Approving Officer) තෝරාගත යුතුය.',
          'விடுப்பு விண்ணப்பத்தைச் சமர்ப்பிக்க குறைந்தபட்சம் அங்கீகரிக்கும் அதிகாரியைத் தேர்ந்தெடுக்க வேண்டும்.'
        )
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ request: LeaveRequest; translations?: TranslationDictionary }>('/api/leaves', {
        method: 'POST',
        body: {
          leaveType,
          startDate,
          endDate: effectiveEnd,
          returnToServiceDate: effectiveReturnDate,
          balanceImpact: leaveType === 'FOREIGN' || leaveType === 'LOCAL' ? balanceImpact : undefined,
          halfDaySession: leaveType === 'HALF_DAY' ? session : undefined,
          halfDayEdge: showHalfDayEdge ? halfDayEdge : undefined,
          shortLeaveSlot: leaveType === 'SHORT_LEAVE' ? session : undefined,
          coveringOfficerId: coveringOfficerId || undefined,
          recommendOfficerId: recommendOfficerId || undefined,
          approveOfficerId: approveOfficerId || undefined,
          medicalCertRef: leaveType === 'MEDICAL' && medicalCertRef.trim() ? medicalCertRef.trim() : undefined,
          medicalLetterDataUrl: leaveType === 'MEDICAL' && medicalLetterDataUrl ? medicalLetterDataUrl : undefined,
          medicalLetterName: leaveType === 'MEDICAL' && medicalLetterDataUrl ? medicalLetterName : undefined,
          medicalLetterSize: leaveType === 'MEDICAL' && medicalLetterDataUrl ? medicalLetterSize : undefined,
          dutyLetterDataUrl: leaveType === 'DUTY' && dutyLetterDataUrl ? dutyLetterDataUrl : undefined,
          dutyLetterName: leaveType === 'DUTY' && dutyLetterDataUrl ? dutyLetterName : undefined,
          dutyLetterSize: leaveType === 'DUTY' && dutyLetterDataUrl ? dutyLetterSize : undefined,
          reason,
          addressDuringLeave,
          contactPhone,
        },
      });
      if (res.translations) mergeDynamicTranslations(res.translations);
      saveOfficersForUser(user.id, {
        coveringOfficerId,
        recommendOfficerId,
        approveOfficerId,
      });
      onSubmitted(res.request);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-white/85 dark:border-cyan-400/25 shadow-2xl dark:shadow-[0_20px_60px_-15px_rgba(34,211,238,0.25)] rounded-2xl w-full max-w-2xl overflow-hidden my-2 sm:my-8">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/80 dark:border-white/12 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              {t(lang, 'applyLeave')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user.fullName}
              {user.employeeCode ? ` · ${user.employeeCode}` : ''}
              {user.designation ? ` · ${trText(user.designation, lang)}` : ''} · {trText(user.division, lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {lang === 'si' ? 'නිවාඩු වර්ගය' : lang === 'ta' ? 'விடுமுறை வகை' : 'Leave Category'}
              </label>
              <select
                value={leaveType}
                onChange={(e) => {
                  const next = e.target.value as LeaveType;
                  setLeaveType(next);
                  if (!supportsHalfDayEdge(next)) setHalfDayEdge('NONE');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              >
                {LEAVE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {lang === 'si' ? opt.labelSi : lang === 'ta' ? opt.labelTa : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>

            {(leaveType === 'FOREIGN' || leaveType === 'LOCAL') && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Deduct From / Charge To (ශේෂය අඩු කළ යුතු කාණ්ඩය)
                </label>
                <select
                  value={balanceImpact}
                  onChange={(e) => setBalanceImpact(e.target.value as 'VACATION' | 'NO_PAY')}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                >
                  <option value="VACATION">Vacation Leave Balance (විවේක නිවාඩු ශේෂයෙන්)</option>
                  <option value="NO_PAY">No-Pay Leave (වැටුප් රහිත ලෙස)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isSingleDaySlot ? 'Date (දිනය)' : 'From Date (ආරම්භක දිනය)'}
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartDate(nextStart);
                  if (nextStart) {
                    if (effectiveHalfDayEdge === 'END_MORNING' && returnToServiceDate < nextStart) {
                      setReturnToServiceDate(nextStart);
                    } else if (effectiveHalfDayEdge !== 'END_MORNING' && returnToServiceDate <= nextStart) {
                      setReturnToServiceDate(addCalendarDays(nextStart, 1));
                    }
                  }
                }}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>

            {isSingleDaySlot ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Session (වේලාව)
                </label>
                <select
                  value={session}
                  onChange={(e) => setSession(e.target.value as HalfDaySession)}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                >
                  <option value="MORNING">
                    {leaveType === 'SHORT_LEAVE' ? 'Morning (8:30 AM – 10:00 AM)' : 'Morning Half (පෙරවරු)'}
                  </option>
                  <option value="AFTERNOON">
                    {leaveType === 'SHORT_LEAVE' ? 'Afternoon (2:45 PM – 4:15 PM)' : 'Afternoon Half (පස්වරු)'}
                  </option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t(lang, 'returnToServiceDate')} ({lang === 'en' ? 'නැවත සේවයට පැමිණෙන දිනය' : 'Return Date'})
                </label>
                <input
                  type="date"
                  required
                  min={effectiveHalfDayEdge === 'END_MORNING' ? startDate : addCalendarDays(startDate, 1)}
                  value={returnToServiceDate}
                  onChange={(e) => setReturnToServiceDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                />
                {effectiveEnd && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    {effectiveHalfDayEdge === 'END_MORNING'
                      ? `Leave ends: ${effectiveEnd} Morning Half (reports afternoon)`
                      : `Leave period ends: ${effectiveEnd} (return date excluded)`}
                  </p>
                )}
              </div>
            )}

            {showHalfDayEdge && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t(lang, 'halfDayEdgeLabel')}
                </label>
                <select
                  value={halfDayEdge}
                  onChange={(e) => {
                    const nextEdge = e.target.value as HalfDayEdge;
                    setHalfDayEdge(nextEdge);
                    if (nextEdge !== 'END_MORNING' && startDate && returnToServiceDate <= startDate) {
                      setReturnToServiceDate(addCalendarDays(startDate, 1));
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                >
                  <option value="NONE">{t(lang, 'halfDayEdgeNone')}</option>
                  <option value="START_AFTERNOON">{t(lang, 'halfDayEdgeStartAfternoon')}</option>
                  <option value="END_MORNING">{t(lang, 'halfDayEdgeEndMorning')}</option>
                </select>
              </div>
            )}
          </div>

          {/* Live Establishments Code Calculation Strip */}
          <div className="p-4 rounded-xl bg-slate-50/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-cyan-300" />
                Establishments Code Compliance Check
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {previewValidation.workingDays}{' '}
                {allowWeekendHolidayLeave
                  ? pickLang(
                      lang,
                      'Leave Day(s) (Weekends/Holidays included)',
                      'නිවාඩු දින (සති අන්ත/රජයේ නිවාඩු ඇතුළත්)',
                      'விடுப்பு நாள்(கள்) (வார இறுதி/விடுமுறை உட்பட)'
                    )
                  : 'Working Day(s)'}
                {effectiveHalfDayEdge === 'START_AFTERNOON' && ' (Starts Afternoon · -0.5d)'}
                {effectiveHalfDayEdge === 'END_MORNING' && ' (Reports Afternoon on Return Date · -0.5d)'}
                {(leaveType === 'HALF_PAY' ||
                  leaveType === 'NO_PAY' ||
                  ((leaveType === 'FOREIGN' || leaveType === 'LOCAL') && balanceImpact === 'NO_PAY')) &&
                  previewValidation.workingDays > 0 && (() => {
                    const md = splitMonthsAndDays(previewValidation.workingDays);
                    return ` (${md.months} Mth${md.months === 1 ? '' : 's'} ${md.days} Day${md.days === 1 ? '' : 's'})`;
                  })()}
              </span>
            </div>

            {allowWeekendHolidayLeave && (
              <p className="text-[11px] text-teal-800 dark:text-teal-200 bg-teal-50/85 dark:bg-teal-950/45 border border-teal-200/80 dark:border-teal-500/30 rounded-lg px-2.5 py-1.5">
                {pickLang(
                  lang,
                  'Staff Officer / Grama Niladhari schedule: You may apply for leave on Saturdays, Sundays, and public holidays.',
                  'මාණ්ඩලික / ග්‍රාම නිලධාරී පහසුකම: සෙනසුරාදා, ඉරිදා සහ රජයේ නිවාඩු දින සඳහාද නිවාඩු අයදුම් කළ හැක.',
                  'அலுவலக உயர் அதிகாரி / கிராம உத்தியோகத்தர்: சனி, ஞாயிறு மற்றும் அரச விடுமுறை நாட்களிலும் விடுப்பு விண்ணப்பிக்கலாம்.'
                )}
              </p>
            )}

            {previewValidation.errors.length > 0 ? (
              <ul className="space-y-1 text-xs text-red-700 dark:text-red-300">
                {previewValidation.errors.map((errMsg, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{errMsg}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Eligible under {rules.circularReference}.
                  {previewValidation.requiresSuperAdmin
                    ? ' Routed to Divisional Secretary for final sanction.'
                    : ' Eligible for Leave Officer approval.'}
                </span>
              </p>
            )}

            {previewValidation.warnings.map((w, idx) => (
              <p key={idx} className="text-xs text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{w}</span>
              </p>
            ))}
          </div>

          {leaveType === 'DUTY' && (
            <div className="p-3.5 rounded-xl bg-sky-50/75 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-400/30 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-sky-950 dark:text-cyan-200 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>{t(lang, 'dutyLetterLabel')}</span>
                </label>
                <span className="text-[11px] text-sky-800/80 dark:text-cyan-300/80">
                  {t(lang, 'dutyLetterUploadHint')}
                </span>
              </div>

              {dutyLetterDataUrl ? (
                <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-sky-200/80 dark:border-sky-500/30">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-sky-700 dark:text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{dutyLetterName}</p>
                      {dutyLetterSize !== undefined && (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {formatFileSize(dutyLetterSize)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="px-2.5 py-1 text-[11px] font-medium text-sky-800 dark:text-cyan-200 bg-sky-100/80 dark:bg-sky-900/50 hover:bg-sky-200/80 rounded-md cursor-pointer">
                      Replace
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        onChange={handleDutyLetterChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setDutyLetterName('');
                        setDutyLetterSize(undefined);
                        setDutyLetterDataUrl('');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 rounded-md"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t(lang, 'removeDutyLetter')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-sky-300 dark:border-cyan-400/40 bg-white/65 dark:bg-slate-900/50 hover:bg-white/90 dark:hover:bg-slate-900/75 text-xs font-medium text-sky-900 dark:text-cyan-200 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>{dutyLetterBusy ? 'Processing letter...' : 'Attach Duty Letter (PDF, JPG, PNG, WebP)'}</span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    disabled={dutyLetterBusy}
                    onChange={handleDutyLetterChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          )}

          {leaveType === 'MEDICAL' && (
            <div className="p-3.5 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-400/30 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-emerald-950 dark:text-emerald-200 mb-1">
                  Medical Certificate / Doctor Ref No. (Optional if Doctor Letter attached)
                </label>
                <input
                  type="text"
                  placeholder="e.g. MC-2026-0412 / Hospital Clinic Ref"
                  value={medicalCertRef}
                  onChange={(e) => setMedicalCertRef(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg glass-input"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>{t(lang, 'medicalLetterLabel')}</span>
                </label>
                <span className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                  {t(lang, 'medicalLetterUploadHint')}
                </span>
              </div>

              {medicalLetterDataUrl ? (
                <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-emerald-200/80 dark:border-emerald-500/30">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{medicalLetterName}</p>
                      {medicalLetterSize !== undefined && (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {formatFileSize(medicalLetterSize)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-900/50 hover:bg-emerald-200/80 rounded-md cursor-pointer">
                      Replace
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        onChange={handleMedicalLetterChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMedicalLetterName('');
                        setMedicalLetterSize(undefined);
                        setMedicalLetterDataUrl('');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 rounded-md"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t(lang, 'removeDutyLetter')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-emerald-300 dark:border-emerald-400/40 bg-white/65 dark:bg-slate-900/50 hover:bg-white/90 dark:hover:bg-slate-900/75 text-xs font-medium text-emerald-900 dark:text-emerald-200 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>{medicalLetterBusy ? 'Processing letter...' : 'Attach Doctor Letter / Medical Certificate (PDF, JPG, PNG, WebP)'}</span>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    disabled={medicalLetterBusy}
                    onChange={handleMedicalLetterChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          )}

          <div className="space-y-4 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-950/45 border border-slate-200/75 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-cyan-200">
                  Officer Workflow Nominations (Type Name, NIC, or Staff ID)
                </p>
                {initialSavedOfficers.fromSaved && (
                  <p className="text-[11px] text-sky-700 dark:text-cyan-300/90 mt-0.5">
                    {t(lang, 'savedOfficersAutoHint')}
                  </p>
                )}
              </div>
              {(coveringOfficerId || recommendOfficerId || approveOfficerId) && (
                <button
                  type="button"
                  onClick={handleClearAllOfficers}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white/85 dark:bg-white/10 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300 border border-slate-200/80 dark:border-white/15 rounded-md transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{lang === 'si' ? 'සියල්ල ඉවත් කරන්න' : lang === 'ta' ? 'அனைத்தையும் நீக்கு' : 'Clear All'}</span>
                </button>
              )}
            </div>

            <OfficerAutocomplete
              label={`${t(lang, 'coveringOfficer')} (වැඩබලන නිලධාරි)`}
              optionalNote="Optional / සිටී නම් පමණක්"
              placeholder="Type Acting officer's Name, NIC, or Staff ID..."
              options={coveringOptions}
              selectedId={coveringOfficerId}
              onSelect={handleSelectCovering}
              lang={lang}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <OfficerAutocomplete
                label="Recommending Officer (නිර්දේශ කරන නිලධාරි)"
                optionalNote="Name / NIC / Staff ID"
                placeholder="Search Recommending Officer..."
                options={prioritizedReviewers}
                selectedId={recommendOfficerId}
                onSelect={handleSelectRecommend}
                lang={lang}
              />

              <OfficerAutocomplete
                label="Approving Officer (අනුමත කරන නිලධාරි)"
                optionalNote={pickLang(lang, 'Required · Name / NIC / Staff ID', 'අනිවාර්යයි · නම / NIC / Staff ID', 'கட்டாயம் · பெயர் / NIC / Staff ID')}
                placeholder="Search Approving Officer..."
                options={prioritizedReviewers}
                selectedId={approveOfficerId === 'DS_SANCTION' ? '' : approveOfficerId}
                onSelect={handleSelectApprove}
                required
                lang={lang}
              />
            </div>

            {previewValidation.requiresSuperAdmin &&
              !coveringOptions.some((o) => o.id === approveOfficerId && isDivisionalSecretaryAccount(o)) && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                {pickLang(
                  lang,
                  'Tip: Because this request requires Divisional Secretary approval, please select your Divisional Secretary account as Approving Officer.',
                  'සටහන: මෙම ඉල්ලීමට ප්‍රාදේශීය ලේකම් අනුමැතිය අවශ්‍ය බැවින් අනුමත කරන නිලධාරියා ලෙස ප්‍රාදේශීය ලේකම් (Divisional Secretary) ගිණුම තෝරන්න.',
                  'குறிப்பு: இந்த விண்ணப்பத்திற்கு பிரதேச செயலாளர் அனுமதி தேவைப்படுவதால், அனுமதிக்கும் அதிகாரியாக பிரதேச செயலாளர் (Divisional Secretary) கணக்கைத் தேர்ந்தெடுக்கவும்.'
                )}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              Reason for Leave (නිවාඩු ඉල්ලීමට හේතුව)
            </label>
            <textarea
              required
              rows={2}
              placeholder={
                leaveType === 'LIEU'
                  ? 'State the authorized Public Holiday / Weekend duty date(s) (Establishments Code Ch. XII §25)...'
                  : 'State official or personal reason clearly...'
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg glass-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Address During Leave
              </label>
              <input
                type="text"
                placeholder="Address while away from station"
                value={addressDuringLeave}
                onChange={(e) => setAddressDuringLeave(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                Contact Telephone
              </label>
              <input
                type="tel"
                placeholder="07X-XXXXXXX"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200/80 dark:border-white/12">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200/70 dark:border-white/15 rounded-lg transition-colors whitespace-nowrap"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting || !previewValidation.valid}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all disabled:opacity-50 whitespace-nowrap shadow-sm dark:shadow-[0_0_20px_-4px_rgba(34,211,238,0.4)]"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {submitting
                  ? pickLang(lang, 'Submitting...', 'යොමු කරමින්...', 'சமர்ப்பிக்கிறது...')
                  : pickLang(lang, 'Submit Paperless Application', 'නිවාඩු ඉල්ලීම යොමු කරන්න', 'விடுமுறை விண்ணப்பத்தை சமர்ப்பிக்கவும்')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
