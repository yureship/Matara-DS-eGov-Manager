import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Headphones,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { AppLanguage, StaffMember } from '../types';
import { CANONICAL_BRANCHES_10, getCanonicalBranchLabel } from '../utils/canonicalBranches';
import {
  createHelpdeskTicket,
  deleteHelpdeskTicket,
  listHelpdeskTickets,
  updateHelpdeskTicket,
  type HelpdeskCategory,
  type HelpdeskPriority,
  type HelpdeskStatus,
  type ItHelpdeskTicket,
} from '../services/itHelpdeskService';
import { DEFAULT_DISTRICT_ID, DEFAULT_OFFICE_ID } from '../services/digitalGovernanceService';

const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

const STATUS_META: Record<HelpdeskStatus, { si: string; en: string; ta: string; cls: string }> = {
  open: { si: 'විවෘතයි', en: 'Open', ta: 'திறந்துள்ளது', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200' },
  assigned: { si: 'පවරා ඇත', en: 'Assigned', ta: 'ஒதுக்கப்பட்டது', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200' },
  in_progress: { si: 'ක්‍රියාත්මකයි', en: 'In Progress', ta: 'நடைபெறுகிறது', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200' },
  resolved: { si: 'විසඳා ඇත', en: 'Resolved', ta: 'தீர்க்கப்பட்டது', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200' },
  closed: { si: 'වසා ඇත', en: 'Closed', ta: 'மூடப்பட்டது', cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
};

const PRIORITY_META: Record<HelpdeskPriority, { si: string; en: string; ta: string; cls: string }> = {
  low: { si: 'අඩු', en: 'Low', ta: 'குறைவு', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  normal: { si: 'සාමාන්‍ය', en: 'Normal', ta: 'சாதாரண', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200' },
  high: { si: 'ඉහළ', en: 'High', ta: 'உயர்', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200' },
  urgent: { si: 'හදිසි', en: 'Urgent', ta: 'அவசரம்', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200' },
};

const CATEGORY_OPTIONS: Array<{ value: HelpdeskCategory; si: string; en: string; ta: string }> = [
  { value: 'hardware', si: 'පරිගණක / දෘඩාංග', en: 'Hardware / PC', ta: 'வன்பொருள்' },
  { value: 'software', si: 'මෘදුකාංග', en: 'Software', ta: 'மென்பொருள்' },
  { value: 'network', si: 'ජාල / අන්තර්ජාල', en: 'Network / Wi-Fi', ta: 'நெட்வொர்க்' },
  { value: 'printer', si: 'මුද්‍රණ යන්ත්‍ර / Scanner', en: 'Printer / Scanner', ta: 'பிரிண்டர் / ஸ்கேனர்' },
  { value: 'email_account', si: 'විද්‍යුත් තැපැල් / ගිණුම්', en: 'Email / Account', ta: 'மின்னஞ்சல் / கணக்கு' },
  { value: 'portal_access', si: 'e-Gov පෝටල ප්‍රවේශය', en: 'Portal Access', ta: 'தள அணுகல்' },
  { value: 'other', si: 'වෙනත්', en: 'Other', ta: 'மற்றவை' },
];

export interface ItHelpdeskWorkspaceProps {
  mode?: 'staff' | 'public';
  lang: AppLanguage;
  officeId?: string;
  districtId?: string;
  currentUserUid?: string;
  currentUserName?: string;
  staffMembers?: StaffMember[];
  canManage?: boolean;
}

export const ItHelpdeskWorkspace: React.FC<ItHelpdeskWorkspaceProps> = ({
  mode = 'staff',
  lang,
  officeId = DEFAULT_OFFICE_ID,
  districtId = DEFAULT_DISTRICT_ID,
  currentUserUid,
  currentUserName,
  staffMembers = [],
  canManage = false,
}) => {
  const isPublic = mode === 'public';
  const [tab, setTab] = useState<'queue' | 'new'>(isPublic ? 'new' : 'queue');
  const [tickets, setTickets] = useState<ItHelpdeskTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // New ticket form state
  const [branchId, setBranchId] = useState('B01');
  const [category, setCategory] = useState<HelpdeskCategory>('hardware');
  const [priority, setPriority] = useState<HelpdeskPriority>('normal');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [requesterName, setRequesterName] = useState(currentUserName || '');
  const [requesterPhone, setRequesterPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdTicketNo, setCreatedTicketNo] = useState<string | null>(null);

  // Filter & detail state
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | HelpdeskStatus>('all');
  const [selectedTicket, setSelectedTicket] = useState<ItHelpdeskTicket | null>(null);
  const [actionStatus, setActionStatus] = useState<HelpdeskStatus>('in_progress');
  const [actionAssigneeUid, setActionAssigneeUid] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  const loadTickets = useCallback(async () => {
    if (isPublic) return;
    setLoading(true);
    try {
      const list = await listHelpdeskTickets(officeId);
      setTickets(list);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load tickets.' });
    } finally {
      setLoading(false);
    }
  }, [officeId, isPublic]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const activeStaff = useMemo(
    () => staffMembers.filter((m) => m.status === 'active' && m.displayName),
    [staffMembers]
  );

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (!q) return true;
      return (
        t.ticketNo.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.assignedToName || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, search, filterStatus]);

  const stats = useMemo(
    () => ({
      total: tickets.length,
      open: tickets.filter((t) => t.status === 'open' || t.status === 'assigned').length,
      inProgress: tickets.filter((t) => t.status === 'in_progress').length,
      resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
    }),
    [tickets]
  );

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim() || !requesterName.trim()) {
      setNotice({
        type: 'err',
        text: tr(lang, 'කරුණාකර අවශ්‍ය සියලුම තොරතුරු සම්පූර්ණ කරන්න.', 'Please complete all required fields.', 'அனைத்து கட்டாயப் புலங்களையும் நிரப்பவும்.'),
      });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await createHelpdeskTicket({
        officeId,
        districtId,
        branchId,
        category,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        requesterName: requesterName.trim(),
        requesterPhone: requesterPhone.trim(),
        requesterUid: currentUserUid,
        source: isPublic ? 'public' : 'staff',
      });
      setCreatedTicketNo(res.ticketNo);
      setSubject('');
      setDescription('');
      if (!isPublic) {
        await loadTickets();
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create ticket.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDetail = (t: ItHelpdeskTicket) => {
    setSelectedTicket(t);
    setActionStatus(t.status);
    setActionAssigneeUid(t.assignedToUid || '');
    setActionNote('');
  };

  const handleSaveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSavingAction(true);
    try {
      const picked = activeStaff.find((s) => s.uid === actionAssigneeUid);
      const nextHistory = await updateHelpdeskTicket(selectedTicket, {
        status: actionStatus,
        assignedToUid: picked ? picked.uid : selectedTicket.assignedToUid,
        assignedToName: picked ? picked.displayName : selectedTicket.assignedToName,
        resolutionNote: actionNote.trim() || selectedTicket.resolutionNote,
        actorName: currentUserName || 'IT Officer',
        note: actionNote.trim() || `Updated to ${actionStatus}`,
      });
      const updated: ItHelpdeskTicket = {
        ...selectedTicket,
        status: actionStatus,
        assignedToUid: picked ? picked.uid : selectedTicket.assignedToUid,
        assignedToName: picked ? picked.displayName : selectedTicket.assignedToName,
        resolutionNote: actionNote.trim() || selectedTicket.resolutionNote,
        history: nextHistory,
      };
      setTickets((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      setSelectedTicket(updated);
      setActionNote('');
      setNotice({
        type: 'ok',
        text: tr(lang, `ටිකට්පත ${updated.ticketNo} යාවත්කාලීන කරන ලදී.`, `Ticket ${updated.ticketNo} updated.`, `டிக்கெட் ${updated.ticketNo} புதுப்பிக்கப்பட்டது.`),
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Headphones className="h-6 w-6 text-blue-600 dark:text-sky-400" />
            {tr(lang, 'IT සහාය සේවාව (IT Helpdesk)', 'IT Helpdesk & Support Desk', 'IT உதவி மையம் (Helpdesk)')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr(
              lang,
              'පරිගණක, ජාල, මුද්‍රණ යන්ත්‍ර සහ පද්ධති ගැටලු වාර්තා කර, නිලධාරීන්ට පවරා, විසඳුම් ඉතිහාසය නිරීක්ෂණය කරන්න.',
              'Submit support tickets, assign technicians, track progress, and record full resolution history.',
              'தொழில்நுட்பச் சிக்கல்களைப் பதிவு செய்து தீர்வுகளைக் கண்காணிக்கவும்.'
            )}
          </p>
        </div>
        {!isPublic && (
          <button
            type="button"
            onClick={() => void loadTickets()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer self-start"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{tr(lang, 'යාවත්කාලීන', 'Refresh', 'புதுப்பி')}</span>
          </button>
        )}
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!isPublic && (
        <div className="flex items-start gap-2.5 overflow-x-auto pb-1">
          {[
            { id: 'queue' as const, label: tr(lang, 'ටිකට්පත් පෝලිම', 'Ticket Queue', 'டிக்கெட்டுகள்'), Icon: Wrench },
            { id: 'new' as const, label: tr(lang, 'නව ටිකට්පතක්', 'New Ticket', 'புதிய டிக்கெட்'), Icon: Plus },
          ].map((item) => {
            const isAct = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setCreatedTicketNo(null);
                }}
                className="group flex flex-col items-center gap-1.5 min-w-[78px] px-1 cursor-pointer shrink-0"
              >
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                    isAct
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 ring-2 ring-blue-400/40'
                      : 'bg-white/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  <item.Icon className="h-5 w-5" />
                </div>
                <span className={`text-[11px] font-bold whitespace-nowrap ${isAct ? 'text-blue-600 dark:text-sky-400' : 'text-slate-600 dark:text-slate-300'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* NEW TICKET FORM */}
      {tab === 'new' && (
        <div className="glass-surface rounded-3xl p-6 max-w-3xl space-y-5">
          {createdTicketNo ? (
            <div className="py-8 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                {tr(lang, 'සහාය ටිකට්පත සාර්ථකව ලියාපදිංචි විය!', 'Support Ticket Submitted!', 'உதவி டிக்கெட் பதிவு செய்யப்பட்டது!')}
              </h2>
              <p className="font-mono text-lg font-extrabold text-blue-600 dark:text-sky-400">{createdTicketNo}</p>
              <button
                type="button"
                onClick={() => {
                  setCreatedTicketNo(null);
                  if (!isPublic) setTab('queue');
                }}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                {isPublic ? tr(lang, 'තවත් ගැටලුවක් වාර්තා කරන්න', 'Submit Another Ticket', 'மற்றொரு டிக்கெட்') : tr(lang, 'පෝලිමට යන්න', 'View Queue', 'பட்டியலைப் பார்')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitTicket} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'ඔබගේ නම *', 'Requester Name *', 'உங்கள் பெயர் *')}
                  </span>
                  <input
                    required
                    value={requesterName}
                    onChange={(e) => setRequesterName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'දුරකථන අංකය', 'Phone Number', 'தொலைபேசி எண்')}
                  </span>
                  <input
                    value={requesterPhone}
                    onChange={(e) => setRequesterPhone(e.target.value)}
                    placeholder="07X XXX XXXX"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'අංශය', 'Branch', 'பிரிவு')}
                  </span>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {CANONICAL_BRANCHES_10.map((b) => (
                      <option key={b.key} value={b.key}>
                        {getCanonicalBranchLabel(b, lang)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'වර්ගය', 'Category', 'வகை')}
                  </span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as HelpdeskCategory)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {tr(lang, c.si, c.en, c.ta)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'ප්‍රමුඛතාව', 'Priority', 'முன்னுரிமை')}
                  </span>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as HelpdeskPriority)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {(['low', 'normal', 'high', 'urgent'] as HelpdeskPriority[]).map((p) => (
                      <option key={p} value={p}>
                        {tr(lang, PRIORITY_META[p].si, PRIORITY_META[p].en, PRIORITY_META[p].ta)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {tr(lang, 'ගැටලුවේ මාතෘකාව *', 'Subject *', 'தலைப்பு *')}
                </span>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={tr(lang, 'උදා: කාර්යාල මුද්‍රණ යන්ත්‍රය සම්බන්ධ නොවේ', 'e.g., Network printer offline in Branch 02', 'எ.கா: பிரிண்டர் வேலை செய்யவில்லை')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {tr(lang, 'විස්තරය *', 'Description *', 'விளக்கம் *')}
                </span>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? '...' : tr(lang, 'ටිකට්පත යොමු කරන්න', 'Submit Ticket', 'சமர்ப்பி')}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* STAFF QUEUE */}
      {tab === 'queue' && !isPublic && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="glass-card-subtle rounded-2xl p-4">
              <p className="text-xs font-semibold text-slate-500">{tr(lang, 'මුළු ටිකට්පත්', 'Total', 'மொத்தம்')}</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{stats.total}</p>
            </div>
            <div className="glass-card-subtle rounded-2xl p-4">
              <p className="text-xs font-semibold text-slate-500">{tr(lang, 'විවෘත / පවරා ඇති', 'Open / Assigned', 'திறந்தவை')}</p>
              <p className="text-2xl font-extrabold text-sky-700 dark:text-sky-300">{stats.open}</p>
            </div>
            <div className="glass-card-subtle rounded-2xl p-4">
              <p className="text-xs font-semibold text-slate-500">{tr(lang, 'ක්‍රියාත්මක', 'In Progress', 'நடைபெறுகிறது')}</p>
              <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-300">{stats.inProgress}</p>
            </div>
            <div className="glass-card-subtle rounded-2xl p-4">
              <p className="text-xs font-semibold text-slate-500">{tr(lang, 'විසඳූ', 'Resolved / Closed', 'தீர்க்கப்பட்டது')}</p>
              <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">{stats.resolved}</p>
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr(lang, 'ටිකට් අංකය / මාතෘකාව / නම සොයන්න...', 'Search ticket #, subject, requester...', 'தேடுக...')}
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | HelpdeskStatus)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">{tr(lang, 'සියලු තත්ත්ව', 'All Status', 'அனைத்து நிலை')}</option>
              {(['open', 'assigned', 'in_progress', 'resolved', 'closed'] as HelpdeskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {tr(lang, STATUS_META[s].si, STATUS_META[s].en, STATUS_META[s].ta)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <div className={`${selectedTicket ? 'lg:col-span-7' : 'lg:col-span-12'} glass-surface rounded-3xl p-4 overflow-x-auto`}>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Ticket</th>
                    <th className="py-2 pr-3">{tr(lang, 'මාතෘකාව', 'Subject', 'தலைப்பு')}</th>
                    <th className="py-2 pr-3">{tr(lang, 'ප්‍රමුඛතාව', 'Priority', 'முன்னுரிமை')}</th>
                    <th className="py-2 pr-3">{tr(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                    <th className="py-2 pr-3">{tr(lang, 'පවරා ඇත්තේ', 'Assigned', 'பொறுப்பு')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTickets.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => handleOpenDetail(t)}
                      className={`cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800/50 ${
                        selectedTicket?.id === t.id ? 'bg-blue-50/80 dark:bg-slate-800/70' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-mono font-bold text-blue-700 dark:text-sky-400 whitespace-nowrap">
                        {t.ticketNo}
                        <div className="text-[10px] text-slate-500 font-normal">{t.createdDate}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-slate-900 dark:text-white">{t.subject}</div>
                        <div className="text-[10px] text-slate-500">{t.requesterName}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${PRIORITY_META[t.priority].cls}`}>
                          {tr(lang, PRIORITY_META[t.priority].si, PRIORITY_META[t.priority].en, PRIORITY_META[t.priority].ta)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_META[t.status].cls}`}>
                          {tr(lang, STATUS_META[t.status].si, STATUS_META[t.status].en, STATUS_META[t.status].ta)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                        {t.assignedToName || '—'}
                      </td>
                    </tr>
                  ))}
                  {filteredTickets.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        {tr(lang, 'IT සහාය ටිකට්පත් හමු නොවීය.', 'No support tickets found.', 'டிக்கெட்டுகள் எதுவும் இல்லை.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {selectedTicket && (
              <div className="lg:col-span-5 glass-surface rounded-3xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <p className="font-mono text-xs font-extrabold text-blue-600 dark:text-sky-400">{selectedTicket.ticketNo}</p>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{selectedTicket.subject}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedTicket.requesterName} {selectedTicket.requesterPhone ? `· ${selectedTicket.requesterPhone}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTicket(null)}
                    className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap bg-slate-50/80 dark:bg-slate-900/60 p-3 rounded-xl">
                  {selectedTicket.description}
                </p>

                {canManage && (
                  <form onSubmit={handleSaveAction} className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={actionStatus}
                        onChange={(e) => setActionStatus(e.target.value as HelpdeskStatus)}
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {(['open', 'assigned', 'in_progress', 'resolved', 'closed'] as HelpdeskStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {tr(lang, STATUS_META[s].si, STATUS_META[s].en, STATUS_META[s].ta)}
                          </option>
                        ))}
                      </select>
                      <select
                        value={actionAssigneeUid}
                        onChange={(e) => setActionAssigneeUid(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        <option value="">-- Assign Officer --</option>
                        {activeStaff.map((s) => (
                          <option key={s.uid} value={s.uid}>
                            {s.displayName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={actionNote}
                      onChange={(e) => setActionNote(e.target.value)}
                      placeholder={tr(lang, 'විසඳුම් / ක්‍රියාමාර්ග සටහන...', 'Resolution or progress note...', 'தீர்வுக் குறிப்பு...')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteHelpdeskTicket(selectedTicket.id);
                          setTickets((p) => p.filter((x) => x.id !== selectedTicket.id));
                          setSelectedTicket(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{tr(lang, 'ඉවත්', 'Delete', 'நீக்கு')}</span>
                      </button>
                      <button
                        type="submit"
                        disabled={savingAction}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>{savingAction ? '...' : tr(lang, 'යාවත්කාලීන කරන්න', 'Update Ticket', 'புதுப்பி')}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* History Timeline */}
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    {tr(lang, 'විසඳුම් ඉතිහාසය', 'Resolution History', 'தீர்வு வரலாறு')}
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {(selectedTicket.history || []).map((h, i) => (
                      <div key={i} className="rounded-xl bg-slate-50/90 dark:bg-slate-900/70 p-2.5 text-[11px] border border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span className="text-slate-800 dark:text-slate-100">{h.by}</span>
                          <span className="font-mono text-[10px] text-slate-500">{h.at}</span>
                        </div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">{h.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
