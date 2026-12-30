import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  ListChecks,
  Loader2,
  Plus,
  QrCode,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { AppLanguage, OfficeBrandingConfig, StaffMember } from '../types';
import { generateStampVerifyCode, ResolvedIdentity } from '../services/firestoreService';
import {
  deleteDutyAssignment,
  DutyAssignmentRecord,
  DutyStatus,
  listDutyAssignments,
  saveDutyAssignment,
  updateDutyProgress,
} from '../services/smartOpsService';
import { DigitalQrApprovalStamp } from './DigitalQrApprovalStamp';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from '../utils/sriLankaUtils';
import { getBranchLabel } from '../utils/officeOpsCatalog';
import { t } from '../utils/i18n';

interface DutyTrackingWorkspaceProps {
  user: User;
  identity: ResolvedIdentity;
  staffMembers: StaffMember[];
  currentOfficerName: string;
  officeConfig: OfficeBrandingConfig;
  lang: AppLanguage;
}

const DUTY_STATUS_META: Record<
  DutyStatus,
  { si: string; en: string; ta: string; badgeClass: string }
> = {
  assigned: {
    si: 'පවරා ඇත',
    en: 'Assigned',
    ta: 'ஒதுக்கப்பட்டது',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/70 dark:text-blue-200 dark:border-blue-700',
  },
  in_progress: {
    si: 'ක්‍රියාත්මක වෙමින්',
    en: 'In Progress',
    ta: 'செயல்பாட்டில்',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700',
  },
  extension_requested: {
    si: 'කාල සීමා දීර්ඝ ඉල්ලීමක්',
    en: 'Extension Requested',
    ta: 'கால நீட்டிப்பு கோரிக்கை',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
  },
  completed_pending_review: {
    si: 'අධීක්ෂණ අනුමැතිය අපේක්ෂිතයි',
    en: 'Pending Review',
    ta: 'மதிப்பாய்வு நிலுவை',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700',
  },
  approved: {
    si: 'අනුමත හා ඇගයුම් සම්පූර්ණයි (QR)',
    en: 'Approved & Rated (QR)',
    ta: 'அனுமதிக்கப்பட்டது (QR)',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700',
  },
  returned: {
    si: 'නැවත සැකසීමට ආපසු එවා ඇත',
    en: 'Returned for Rework',
    ta: 'திருப்பப்பட்டது',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  },
};

export const DutyTrackingWorkspace: React.FC<DutyTrackingWorkspaceProps> = ({
  user,
  identity,
  staffMembers,
  currentOfficerName,
  officeConfig,
  lang,
}) => {
  const [duties, setDuties] = useState<DutyAssignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'my' | 'assign' | 'review'>('my');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Assign Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'Urgent' | 'Top Urgent'>('Normal');
  const [branchId, setBranchId] = useState<string>(DS_BRANCH_AND_SOCIAL_OPTIONS[0].key);
  const [assignedToUid, setAssignedToUid] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentTitle, setAttachmentTitle] = useState('');

  // Progress Update / Extension Request Modal State
  const [progressTarget, setProgressTarget] = useState<DutyAssignmentRecord | null>(null);
  const [progressVal, setProgressVal] = useState<number>(50);
  const [progressNotes, setProgressNotes] = useState('');
  const [nextDutyStatus, setNextDutyStatus] = useState<DutyStatus>('in_progress');
  const [requestedDueDate, setRequestedDueDate] = useState('');
  const [extensionReason, setExtensionReason] = useState('');

  // Supervisor Review & Star Rating Modal State
  const [reviewTarget, setReviewTarget] = useState<DutyAssignmentRecord | null>(null);
  const [ratingVal, setRatingVal] = useState<number>(5);
  const [supervisorFeedback, setSupervisorFeedback] = useState('');

  // QR Pass View Modal
  const [qrViewTarget, setQrViewTarget] = useState<DutyAssignmentRecord | null>(null);

  const officeId = identity.officeId || 'MATARA_KS';
  const districtId = identity.districtId || 'MATARA';
  const officeDisplayName =
    lang === 'si'
      ? officeConfig.officeNameSi
      : lang === 'ta'
      ? officeConfig.officeNameTa
      : officeConfig.officeNameEn;

  const isSupervisor =
    identity.isSuperAdmin ||
    identity.effectiveRole === 'system_admin' ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'assistant_ds' ||
    identity.effectiveRole === 'administrative_officer' ||
    identity.effectiveRole === 'district_secretary' ||
    identity.effectiveRole === 'district_admin' ||
    identity.effectiveRole === 'section_head' ||
    identity.effectiveRole === 'branch_staff_officer' ||
    identity.effectiveRole === 'subject_officer';

  const loadDuties = async () => {
    setLoading(true);
    try {
      const list = await listDutyAssignments(officeId);
      setDuties(list);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load duties.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDuties();
  }, [officeId]);

  useEffect(() => {
    if (!assignedToUid && staffMembers.length > 0) {
      const first = staffMembers.find((s) => s.uid !== user.uid) || staffMembers[0];
      if (first) setAssignedToUid(first.uid);
    }
  }, [staffMembers, assignedToUid, user.uid]);

  const myDuties = useMemo(
    () => duties.filter((d) => d.assignedToUid === user.uid),
    [duties, user.uid]
  );

  const reviewDuties = useMemo(
    () =>
      isSupervisor
        ? duties
        : duties.filter((d) => d.assignedByUid === user.uid),
    [duties, isSupervisor, user.uid]
  );

  const kpis = useMemo(() => {
    const mineOpen = myDuties.filter((d) => d.status !== 'approved').length;
    const pendingReviews = reviewDuties.filter(
      (d) => d.status === 'completed_pending_review' || d.status === 'extension_requested'
    ).length;
    const approvedCount = duties.filter((d) => d.status === 'approved').length;
    const rated = myDuties.filter((d) => typeof d.rating === 'number' && d.rating > 0);
    const avgRating = rated.length
      ? (rated.reduce((s, r) => s + Number(r.rating || 0), 0) / rated.length).toFixed(1)
      : '—';
    return { mineOpen, pendingReviews, approvedCount, avgRating };
  }, [myDuties, reviewDuties, duties]);

  const handleAssignDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !assignedToUid) return;
    const officer = staffMembers.find((s) => s.uid === assignedToUid);
    const branchDef = DS_BRANCH_AND_SOCIAL_OPTIONS.find((b) => b.key === branchId);
    setBusy(true);
    setToast(null);
    try {
      const dutyNo = `DUTY/${new Date().getFullYear()}/${String(duties.length + 1).padStart(4, '0')}`;
      await saveDutyAssignment({
        officeId,
        districtId,
        dutyNo,
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        branchId,
        branchName: branchDef?.divisionName || officeDisplayName,
        assignedToUid,
        assignedToName: officer?.displayName || 'Officer',
        assignedByUid: user.uid,
        assignedByName: currentOfficerName,
        dueDate,
        attachmentUrl: attachmentUrl.trim() || undefined,
        attachmentTitle: attachmentTitle.trim() || undefined,
        status: 'assigned',
        progressPercent: 0,
        createdDate: new Date().toISOString().slice(0, 10),
      });
      setTitle('');
      setDescription('');
      setAttachmentUrl('');
      setAttachmentTitle('');
      setTab('review');
      await loadDuties();
      setToast({
        type: 'ok',
        text: t(lang, 'නව රාජකාරිය සාර්ථකව පවරන ලදී.', 'Duty assigned to officer successfully.', 'கடமை வெற்றிகரமாக ஒதுக்கப்பட்டது.'),
      });
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to assign duty.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressTarget) return;
    setBusy(true);
    setToast(null);
    try {
      await updateDutyProgress(progressTarget.id, {
        status: nextDutyStatus,
        progressPercent: nextDutyStatus === 'completed_pending_review' ? 100 : progressVal,
        progressNotes: progressNotes.trim(),
        requestedDueDate:
          nextDutyStatus === 'extension_requested' ? requestedDueDate || progressTarget.dueDate : undefined,
        extensionReason:
          nextDutyStatus === 'extension_requested' ? extensionReason.trim() : undefined,
      });
      setProgressTarget(null);
      await loadDuties();
      setToast({
        type: 'ok',
        text: t(lang, 'රාජකාරි ප්‍රගතිය යාවත්කාලීන කරන ලදී.', 'Progress updated cleanly.', 'முன்னேற்றம் புதுப்பிக்கப்பட்டது.'),
      });
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSupervisorDecision = async (action: 'approve_complete' | 'approve_extension' | 'return') => {
    if (!reviewTarget) return;
    setBusy(true);
    setToast(null);
    try {
      if (action === 'approve_complete') {
        const verifyCode = generateStampVerifyCode('DTY');
        await saveDutyAssignment({
          ...reviewTarget,
          status: 'approved',
          progressPercent: 100,
          rating: ratingVal,
          supervisorFeedback: supervisorFeedback.trim() || undefined,
          qrVerifyCode: reviewTarget.qrVerifyCode || verifyCode,
          approvedByUid: user.uid,
          approvedByName: currentOfficerName,
        });
      } else if (action === 'approve_extension') {
        await saveDutyAssignment({
          ...reviewTarget,
          status: 'in_progress',
          dueDate: reviewTarget.requestedDueDate || reviewTarget.dueDate,
          supervisorFeedback:
            supervisorFeedback.trim() ||
            `Due date extended to ${reviewTarget.requestedDueDate || reviewTarget.dueDate}`,
        });
      } else {
        await saveDutyAssignment({
          ...reviewTarget,
          status: 'returned',
          supervisorFeedback: supervisorFeedback.trim() || 'Returned for further follow-up',
        });
      }
      setReviewTarget(null);
      await loadDuties();
      setToast({
        type: 'ok',
        text: t(lang, 'අධීක්ෂණ තීරණය සුරකින ලදී.', 'Supervisory action saved.', 'மேற்பார்வை முடிவு சேமிக்கப்பட்டது.'),
      });
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-surface rounded-2xl p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{t(lang, 'රාජකාරි දත්ත පූරණය වෙමින්...', 'Loading duty assignments...', 'ஏற்றப்படுகிறது...')}</span>
      </div>
    );
  }

  const renderDutyCard = (d: DutyAssignmentRecord, isReviewView: boolean) => {
    const meta = DUTY_STATUS_META[d.status];
    return (
      <div
        key={d.id}
        className="glass-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">{d.dutyNo}</span>
            <span className={`px-2 py-0.5 rounded-md border font-bold ${meta.badgeClass}`}>
              {meta[lang] || meta.en}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md border font-bold ${
                d.priority === 'Top Urgent'
                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                  : d.priority === 'Urgent'
                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                  : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
              }`}
            >
              {d.priority}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-slate-600 dark:text-slate-300">
              <Clock className="w-3 h-3" />
              {t(lang, 'අවසන් දිනය:', 'Due:', 'கெடு:')} <strong>{d.dueDate}</strong>
            </span>
          </div>

          <h4 className="text-sm font-extrabold text-slate-950 dark:text-white">{d.title}</h4>
          {d.description && <p className="text-xs text-slate-600 dark:text-slate-300">{d.description}</p>}

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
            <span>
              {t(lang, 'පැවරූ නිලධාරියා:', 'Assigned By:', 'ஒதுக்கியவர்:')} <strong>{d.assignedByName}</strong>
            </span>
            <span>
              {t(lang, 'භාර නිලධාරියා:', 'Officer:', 'அதிகாரி:')} <strong>{d.assignedToName}</strong>
            </span>
            {d.branchName && <span>· {getBranchLabel(d.branchName, lang)}</span>}
            {d.attachmentUrl && (
              <a
                href={d.attachmentUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 dark:text-cyan-300 font-bold hover:underline"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{d.attachmentTitle || 'Attachment'}</span>
              </a>
            )}
          </div>

          {/* Progress Bar */}
          <div className="pt-1 max-w-md space-y-1">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>{t(lang, 'ප්‍රගතිය', 'Progress', 'முன்னேற்றம்')}</span>
              <span className="font-mono">{d.progressPercent}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all"
                style={{ width: `${Math.min(100, Math.max(0, d.progressPercent))}%` }}
              />
            </div>
            {d.progressNotes && (
              <p className="text-[11px] text-slate-500 italic">“{d.progressNotes}”</p>
            )}
            {d.status === 'extension_requested' && (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {t(lang, 'ඉල්ලූ නව දිනය:', 'Requested Due:', 'கோரிய தேதி:')} {d.requestedDueDate} — {d.extensionReason}
              </p>
            )}
            {typeof d.rating === 'number' && d.rating > 0 && (
              <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-300 font-bold">
                <span>{'★'.repeat(d.rating)}{'☆'.repeat(Math.max(0, 5 - d.rating))}</span>
                {d.supervisorFeedback && <span className="font-normal text-slate-600 dark:text-slate-300">({d.supervisorFeedback})</span>}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {d.assignedToUid === user.uid && d.status !== 'approved' && (
            <button
              type="button"
              onClick={() => {
                setProgressTarget(d);
                setProgressVal(d.progressPercent || 25);
                setProgressNotes(d.progressNotes || '');
                setNextDutyStatus(d.status === 'assigned' ? 'in_progress' : d.status);
                setRequestedDueDate(d.requestedDueDate || d.dueDate);
                setExtensionReason(d.extensionReason || '');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>{t(lang, 'ප්‍රගතිය / දීර්ඝ කිරීම', 'Update Progress', 'முன்னேற்றம் புதுப்பி')}</span>
            </button>
          )}

          {isReviewView && (isSupervisor || d.assignedByUid === user.uid) && d.status !== 'approved' && (
            <button
              type="button"
              onClick={() => {
                setReviewTarget(d);
                setRatingVal(d.rating || 5);
                setSupervisorFeedback(d.supervisorFeedback || '');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" />
              <span>{t(lang, 'අධීක්ෂණ අනුමැතිය & ඇගයීම', 'Review & Rate (QR)', 'மதிப்பீடு & அனுமதி')}</span>
            </button>
          )}

          {d.status === 'approved' && (
            <button
              type="button"
              onClick={() => setQrViewTarget(d)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-bold cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{t(lang, 'QR අනුමැති මුද්‍රාව', 'QR Seal', 'QR முத்திரை')}</span>
            </button>
          )}

          {(identity.isSuperAdmin || identity.effectiveRole === 'system_admin' || d.assignedByUid === user.uid) && (
            <button
              type="button"
              onClick={async () => {
                await deleteDutyAssignment(d.id);
                await loadDuties();
              }}
              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
              title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="glass-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-lg shrink-0">
            <ListChecks className="w-6 h-6" />
          </span>
          <div>
            <h2 className="text-xl font-display font-extrabold text-slate-950 dark:text-white">
              {t(lang, 'රාජකාරි පැවරීම සහ පසු විපරම (My Duties)', 'Duty Assignment & Tracking (My Duties)', 'கடமை ஒப்படைப்பு & கண்காணிப்பு')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'කාල සීමා සමඟ රාජකාරි පැවරීම, ප්‍රගතිය (%) වාර්තා කිරීම, කාල දීර්ඝ ඉල්ලීම් සහ QR අනුමැතිය + තරු 1–5 ඇගයීම.',
                'Assign tasks with deadlines, log % progress, request due-date extensions, and approve with QR seal & 1–5 star ratings.',
                'கெடுவுடன் கடமைகளை ஒதுக்கி, முன்னேற்றம் மற்றும் QR முத்திரை + நட்சத்திர மதிப்பீடு வழங்கவும்.'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-surface rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'මගේ විවෘත රාජකාරි', 'My Open Duties', 'எனது நிலுவைக் கடமைகள்')}
          </div>
          <div className="text-2xl font-display font-extrabold font-mono mt-1 text-blue-700 dark:text-blue-300">
            {kpis.mineOpen}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'අධීක්ෂණ අනුමැතියට', 'Pending Review', 'மதிப்பாய்வு நிலுவை')}
          </div>
          <div className="text-2xl font-display font-extrabold font-mono mt-1 text-amber-700 dark:text-amber-300">
            {kpis.pendingReviews}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'සම්පූර්ණ කළ (QR)', 'Approved (QR)', 'அனுமதிக்கப்பட்டவை')}
          </div>
          <div className="text-2xl font-display font-extrabold font-mono mt-1 text-emerald-700 dark:text-emerald-300">
            {kpis.approvedCount}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            {t(lang, 'මගේ සාමාන්‍ය ඇගයීම', 'My Avg. Star Rating', 'சராசரி மதிப்பீடு')}
          </div>
          <div className="text-2xl font-display font-extrabold font-mono mt-1 text-amber-600 dark:text-amber-300">
            ★ {kpis.avgRating}
          </div>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between ${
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('my')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
            tab === 'my' ? 'bg-blue-600 text-white shadow' : 'glass-surface text-slate-700 dark:text-slate-200'
          }`}
        >
          {t(lang, `මගේ රාජකාරි (${myDuties.length})`, `My Assigned Duties (${myDuties.length})`, `எனது கடமைகள் (${myDuties.length})`)}
        </button>
        {isSupervisor && (
          <button
            type="button"
            onClick={() => setTab('assign')}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'assign' ? 'bg-indigo-600 text-white shadow' : 'glass-surface text-slate-700 dark:text-slate-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(lang, 'නව රාජකාරියක් පවරන්න', 'Assign New Duty', 'புதிய கடமை ஒதுக்கு')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('review')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
            tab === 'review' ? 'bg-emerald-600 text-white shadow' : 'glass-surface text-slate-700 dark:text-slate-200'
          }`}
        >
          {t(lang, `පසු විපරම් සහ අනුමැතිය (${reviewDuties.length})`, `Tracking & Supervisory Review (${reviewDuties.length})`, `கண்காணிப்பு & அனுமதி (${reviewDuties.length})`)}
        </button>
      </div>

      {tab === 'my' && (
        <div className="space-y-3">
          {myDuties.length === 0 ? (
            <div className="glass-surface rounded-2xl p-12 text-center text-xs text-slate-500">
              {t(lang, 'ඔබට දැනට පවරා ඇති රාජකාරි කිසිවක් නොමැත.', 'No duties currently assigned to you.', 'உங்களுக்கு ஒதுக்கப்பட்ட கடமைகள் இல்லை.')}
            </div>
          ) : (
            myDuties.map((d) => renderDutyCard(d, false))
          )}
        </div>
      )}

      {tab === 'assign' && isSupervisor && (
        <form onSubmit={handleAssignDuty} className="glass-surface rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-slate-950 dark:text-white">
            {t(lang, 'නිලධාරියෙකුට නව රාජකාරියක් පවරන්න', 'Assign New Duty with Deadline', 'புதிய கடமை ஒதுக்கீடு')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
            <div className="lg:col-span-2">
              <label className="block font-bold mb-1">{t(lang, 'රාජකාරිය / කාර්යය *', 'Duty Title *', 'கடமைத் தலைப்பு *')}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t(lang, 'උදා: 2027 වාර්ෂික සංවර්ධන වාර්තාව සම්පාදනය', 'e.g. Compile 2027 Divisional Progress Return', 'எ.கா: முன்னேற்ற அறிக்கை தயாரித்தல்')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">{t(lang, 'ප්‍රමුඛතාවය', 'Priority', 'முன்னுரிமை')}</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'Normal' | 'Urgent' | 'Top Urgent')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="Normal">{t(lang, 'සාමාන්‍ය (Normal)', 'Normal', 'சாதாரண')}</option>
                <option value="Urgent">{t(lang, 'හදිසි (Urgent)', 'Urgent', 'அவசர')}</option>
                <option value="Top Urgent">{t(lang, 'අති හදිසි (Top Urgent)', 'Top Urgent', 'மிக அவசர')}</option>
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">{t(lang, 'නිලධාරියා තෝරන්න *', 'Assign To Officer *', 'அதிகாரி *')}</label>
              <select
                required
                value={assignedToUid}
                onChange={(e) => setAssignedToUid(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {staffMembers.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.displayName} ({s.designation || s.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">{t(lang, 'අංශය', 'Branch / Division', 'பிரிவு')}</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                  <option key={b.key} value={b.key}>
                    {getBranchLabel(b.divisionName, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">{t(lang, 'සම්පූර්ණ කළ යුතු අවසන් දිනය *', 'Deadline Date *', 'இறுதித் தேதி *')}</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold mb-1">{t(lang, 'උපදෙස් හා ඇමුණුම් URL (විකල්ප)', 'Attachment / Reference Link (Optional)', 'இணைப்பு (விருப்பம்)')}</label>
              <input
                type="url"
                value={attachmentUrl}
                onChange={(e) => setAttachmentUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">{t(lang, 'ඇමුණුම් නාමය', 'Attachment Name', 'இணைப்புப் பெயர்')}</label>
              <input
                type="text"
                value={attachmentTitle}
                onChange={(e) => setAttachmentTitle(e.target.value)}
                placeholder="Instructions.pdf"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-bold mb-1">{t(lang, 'සවිස්තර උපදෙස්', 'Detailed Instructions', 'விளக்கமான அறிவுறுத்தல்கள்')}</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{busy ? t(lang, 'සුරකිමින්...', 'Assigning...', 'ஒதுக்குகிறது...') : t(lang, 'රාජකාරිය පවරන්න', 'Assign Duty', 'கடமையை ஒதுக்கு')}</span>
            </button>
          </div>
        </form>
      )}

      {tab === 'review' && (
        <div className="space-y-3">
          {reviewDuties.length === 0 ? (
            <div className="glass-surface rounded-2xl p-12 text-center text-xs text-slate-500">
              {t(lang, 'පසු විපරම් රාජකාරි තවම නොමැත.', 'No duties to track yet.', 'கடமைகள் எதுவும் இல்லை.')}
            </div>
          ) : (
            reviewDuties.map((d) => renderDutyCard(d, true))
          )}
        </div>
      )}

      {/* Officer Progress Update / Extension Request Modal */}
      {progressTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProgress}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
              {t(lang, 'රාජකාරි ප්‍රගතිය යාවත්කාලීන කරන්න', 'Update Duty Progress', 'கடமை முன்னேற்றத்தைப் புதுப்பி')}
            </h3>
            <p className="font-semibold text-slate-600 dark:text-slate-300">
              {progressTarget.dutyNo} · {progressTarget.title}
            </p>

            <div>
              <label className="block font-bold mb-1">{t(lang, 'තත්ත්වය', 'Action / Status', 'நிலை')}</label>
              <select
                value={nextDutyStatus}
                onChange={(e) => setNextDutyStatus(e.target.value as DutyStatus)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="in_progress">{t(lang, 'ක්‍රියාත්මක වෙමින් (In Progress)', 'In Progress', 'செயல்பாட்டில்')}</option>
                <option value="extension_requested">{t(lang, 'කාල සීමා දීර්ඝ කිරීමක් ඉල්ලන්න', 'Request Deadline Extension', 'கெடு நீட்டிப்பு கோரு')}</option>
                <option value="completed_pending_review">{t(lang, 'සම්පූර්ණයි — අනුමැතිය සඳහා යොමු කරන්න', 'Completed — Submit for Approval', 'முடிந்தது — அனுமதிக்கு அனுப்பு')}</option>
              </select>
            </div>

            {nextDutyStatus !== 'completed_pending_review' && (
              <div>
                <label className="block font-bold mb-1">
                  {t(lang, `ප්‍රගති ප්‍රතිශතය: ${progressVal}%`, `Progress: ${progressVal}%`, `முன்னேற்றம்: ${progressVal}%`)}
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progressVal}
                  onChange={(e) => setProgressVal(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            )}

            {nextDutyStatus === 'extension_requested' && (
              <div className="space-y-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700 p-3">
                <div>
                  <label className="block font-bold mb-1">{t(lang, 'ඉල්ලන නව අවසන් දිනය *', 'Requested New Due Date *', 'புதிய கெடு தேதி *')}</label>
                  <input
                    type="date"
                    required
                    value={requestedDueDate}
                    onChange={(e) => setRequestedDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">{t(lang, 'හේතුව *', 'Reason for Extension *', 'காரணம் *')}</label>
                  <textarea
                    rows={2}
                    required
                    value={extensionReason}
                    onChange={(e) => setExtensionReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-bold mb-1">{t(lang, 'ප්‍රගති සටහන', 'Progress Notes', 'முன்னேற்றக் குறிப்பு')}</label>
              <textarea
                rows={2}
                value={progressNotes}
                onChange={(e) => setProgressNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProgressTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                {busy ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'සුරකින්න', 'Save Progress', 'சேமி')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Supervisor Review, Star Rating & QR Approval Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 text-xs">
            <h3 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-emerald-600" />
              <span>{t(lang, 'අධීක්ෂණ අනුමැතිය හා කාර්ය සාධන ඇගයීම', 'Supervisory Review & Star Rating', 'மேற்பார்வை அனுமதி & மதிப்பீடு')}</span>
            </h3>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
              <p className="font-bold text-slate-900 dark:text-white">
                {reviewTarget.dutyNo} · {reviewTarget.title}
              </p>
              <p className="text-slate-500">
                {reviewTarget.assignedToName} · {t(lang, 'ප්‍රගතිය:', 'Progress:', 'முன்னேற்றம்:')} {reviewTarget.progressPercent}%
              </p>
              {reviewTarget.status === 'extension_requested' && (
                <p className="text-amber-700 dark:text-amber-300 font-semibold">
                  Extension Requested → {reviewTarget.requestedDueDate} ({reviewTarget.extensionReason})
                </p>
              )}
            </div>

            <div>
              <label className="block font-bold mb-1.5">
                {t(lang, 'කාර්ය සාධන තරු ඇගයීම (1–5 Stars)', 'Performance Rating (1–5 Stars)', 'செயல்திறன் மதிப்பீடு (1–5)')}
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRatingVal(s)}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        s <= ratingVal ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">{t(lang, 'අධීක්ෂණ සටහන / ප්‍රතිපෝෂණය', 'Supervisor Feedback', 'மேற்பார்வைக் கருத்து')}</label>
              <textarea
                rows={2}
                value={supervisorFeedback}
                onChange={(e) => setSupervisorFeedback(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {t(lang, 'වසන්න', 'Close', 'மூடு')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSupervisorDecision('return')}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'ආපසු යවන්න', 'Return', 'திருப்பு')}</span>
              </button>
              {reviewTarget.status === 'extension_requested' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSupervisorDecision('approve_extension')}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{t(lang, 'දින දීර්ඝය අනුමත කරන්න', 'Approve Extension', 'நீட்டிப்பை அனுமதி')}</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSupervisorDecision('approve_complete')}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t(lang, 'අවසන් QR අනුමැතිය & ඇගයීම', 'Approve & Issue QR Seal', 'அனுமதி & QR முத்திரை')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duty QR Seal Modal */}
      {qrViewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-sm font-extrabold text-slate-950 dark:text-white">
                {qrViewTarget.dutyNo} — {qrViewTarget.title}
              </h3>
              <button
                type="button"
                onClick={() => setQrViewTarget(null)}
                className="text-xs font-bold px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <DigitalQrApprovalStamp
              verifyCode={qrViewTarget.qrVerifyCode || `DTY-${qrViewTarget.id.slice(-8)}`}
              officeId={officeId}
              districtId={districtId}
              officeName={officeDisplayName}
              docType="duty_approval"
              docRef={qrViewTarget.dutyNo}
              docTitle={qrViewTarget.title}
              subjectName={qrViewTarget.assignedToName}
              approvedByName={qrViewTarget.approvedByName || qrViewTarget.assignedByName}
              approvedByDesignation="Supervising Officer"
              summaryNote={`Rating: ${qrViewTarget.rating || 5}/5 ★ · ${qrViewTarget.supervisorFeedback || 'Completed'}`}
              lang={lang}
            />
          </div>
        </div>
      )}
    </div>
  );
};
