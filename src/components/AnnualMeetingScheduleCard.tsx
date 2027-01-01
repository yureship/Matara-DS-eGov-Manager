import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  ChevronRight,
  Edit3,
  FileUp,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types';
import { t } from '../utils/i18n';
import {
  AnnualMeetingSchedule,
  DEFAULT_MEETING_SCHEDULE_2027,
  MEETING_MONTH_LABELS_SI,
  MeetingScheduleRow,
} from '../data/meetingSchedule2027';
import {
  loadMeetingSchedule,
  saveMeetingSchedule,
} from '../services/meetingScheduleService';

interface AnnualMeetingScheduleCardProps {
  officeId: string;
  districtId: string;
  userUid: string;
  canEdit: boolean;
  lang: AppLanguage;
}

const MONTH_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;

function parseMeetingPdfLines(lines: string[]): MeetingScheduleRow[] {
  const parsed: MeetingScheduleRow[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.length < 6) continue;
    const match = line.match(/^(\d{1,2})\s+(.+?)\s+((?:පෙ\.ව\.|ප\.ව\.|AM|PM)\s*[\d.:]+)\s*(.*)$/i);
    if (!match) continue;
    const [, groupNo, committeeRaw, timeRaw, restDays] = match;
    const committee = committeeRaw.trim();
    if (committee.length < 3) continue;
    const dayTokens = (restDays || '').match(/\b\d{1,2}\b/g) || [];
    const months: Record<string, string> = {};
    if (dayTokens.length === 12) {
      dayTokens.forEach((d, idx) => {
        months[String(idx + 1)] = d.padStart(2, '0');
      });
    } else if (dayTokens.length > 0 && dayTokens.length <= 12) {
      dayTokens.forEach((d, idx) => {
        months[String(idx + 1)] = d.padStart(2, '0');
      });
    }
    parsed.push({
      id: `pdf_${Date.now()}_${i}`,
      groupNo: groupNo.padStart(2, '0'),
      committee,
      time: timeRaw.trim(),
      months,
    });
  }
  return parsed;
}

export const AnnualMeetingScheduleCard: React.FC<AnnualMeetingScheduleCardProps> = ({
  officeId,
  districtId,
  userUid,
  canEdit,
  lang,
}) => {
  const now = new Date();
  const defaultYear = now.getFullYear() < 2027 ? 2027 : now.getFullYear();

  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const [schedule, setSchedule] = useState<AnnualMeetingSchedule>(() => ({
    id: `${officeId}_${defaultYear}`,
    officeId,
    districtId,
    ...DEFAULT_MEETING_SCHEDULE_2027,
    year: defaultYear,
    titleSi: `${defaultYear} වර්ෂයේ මාසික රැස්වීම් කාලසටහන`,
  }));
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AnnualMeetingSchedule | null>(null);
  const [saving, setSaving] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadMeetingSchedule(officeId, districtId, selectedYear)
      .then((res) => {
        if (!active) return;
        setSchedule(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [officeId, districtId, selectedYear]);

  const upcomingMeetings = useMemo(() => {
    const refYear = schedule.year;
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const list: Array<{ iso: string; day: string; monthIdx: number; committee: string; time: string; groupNo: string }> = [];

    for (const row of schedule.rows || []) {
      for (let m = 1; m <= 12; m += 1) {
        const raw = row.months?.[String(m)];
        if (!raw) continue;
        const days = String(raw).match(/\d{1,2}/g);
        if (!days) continue;
        for (const dStr of days) {
          const dayNum = Number(dStr);
          if (dayNum < 1 || dayNum > 31) continue;
          const iso = `${refYear}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          list.push({
            iso,
            day: String(dayNum).padStart(2, '0'),
            monthIdx: m - 1,
            committee: row.committee,
            time: row.time,
            groupNo: row.groupNo,
          });
        }
      }
    }

    list.sort((a, b) => a.iso.localeCompare(b.iso) || a.groupNo.localeCompare(b.groupNo));
    const future = list.filter((item) => item.iso >= todayIso);
    return (future.length > 0 ? future : list).slice(0, 6);
  }, [schedule]);

  const openFullModal = (startEdit = false) => {
    setFeedback(null);
    setDraft(
      startEdit
        ? {
            ...schedule,
            rows: schedule.rows.map((r) => ({ ...r, months: { ...r.months } })),
          }
        : null
    );
    setEditing(startEdit && canEdit);
    setModalOpen(true);
  };

  const handleStartEdit = () => {
    setFeedback(null);
    setDraft({
      ...schedule,
      rows: schedule.rows.map((r) => ({ ...r, months: { ...r.months } })),
    });
    setEditing(true);
  };

  const handleAddRow = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: [
          ...prev.rows,
          {
            id: `row_${Date.now()}`,
            groupNo: String(prev.rows.length + 1).padStart(2, '0'),
            committee: '',
            time: 'පෙ.ව. 9.30',
            months: {},
          },
        ],
      };
    });
  };

  const handleDeleteRow = (rowId: string) => {
    setDraft((prev) =>
      prev ? { ...prev, rows: prev.rows.filter((r) => r.id !== rowId) } : prev
    );
  };

  const handleUpdateRow = (
    rowId: string,
    field: 'groupNo' | 'committee' | 'time',
    value: string
  ) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            rows: prev.rows.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)),
          }
        : prev
    );
  };

  const handleUpdateRowMonth = (rowId: string, monthKey: string, value: string) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            rows: prev.rows.map((r) =>
              r.id === rowId
                ? { ...r, months: { ...r.months, [monthKey]: value } }
                : r
            ),
          }
        : prev
    );
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !draft) return;
    setImportingPdf(true);
    setFeedback(null);
    try {
      const { extractPdfTextLines } = await import('../utils/pdfAutofill');
      const { lines } = await extractPdfTextLines(file, 6);
      const parsedRows = parseMeetingPdfLines(lines);
      if (parsedRows.length > 0) {
        setDraft((prev) => (prev ? { ...prev, rows: parsedRows } : prev));
        setFeedback({
          type: 'ok',
          text: t(
            lang,
            `PDF ගොනුවෙන් රැස්වීම් පේළි ${parsedRows.length}ක් ස්වයංක්‍රීයව පුරවන ලදී. කරුණාකර පරීක්ෂා කර සුරකින්න.`,
            `Auto-filled ${parsedRows.length} meeting rows from PDF. Please verify and save.`,
            `PDF இலிருந்து ${parsedRows.length} வரிசைகள் நிரப்பப்பட்டன. சரிபார்த்து சேமிக்கவும்.`
          ),
        });
      } else {
        setFeedback({
          type: 'err',
          text: t(
            lang,
            'PDF ගොනුවෙන් රැස්වීම් වගු පේළි හඳුනාගත නොහැකි විය. අවශ්‍ය පේළි අතින් සංස්කරණය කරන්න.',
            'Could not auto-detect structured meeting rows in this PDF. Please add/edit rows manually.',
            'PDF இல் அட்டவணை வரிசைகளைக் கண்டறிய முடியவில்லை. கைமுறையாகத் திருத்தவும்.'
          ),
        });
      }
    } catch {
      setFeedback({
        type: 'err',
        text: t(
          lang,
          'PDF ගොනුව කියවීමේදී දෝෂයක් ඇති විය.',
          'Failed to read PDF file.',
          'PDF கோப்பைப் படிக்க முடியவில்லை.'
        ),
      });
    } finally {
      setImportingPdf(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await saveMeetingSchedule(draft, userUid);
      setSchedule(saved);
      setEditing(false);
      setDraft(null);
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          'වාර්ෂික රැස්වීම් කාලසටහන සාර්ථකව සුරකින ලදී.',
          'Annual meeting schedule saved successfully.',
          'வருடாந்தக் கூட்ட அட்டவணை சேமிக்கப்பட்டது.'
        ),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save schedule.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const viewData = editing && draft ? draft : schedule;

  return (
    <>
      {/* Compact Dashboard Widget for ALL staff */}
      <section className="glass-surface rounded-2xl p-4 sm:p-5 border border-violet-200/70 dark:border-violet-500/25 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-600/15 dark:bg-violet-500/25 border border-violet-400/35 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {schedule.titleSi || t(lang, `${schedule.year} මාසික රැස්වීම් කාලසටහන`, `${schedule.year} Annual Meeting Schedule`, `${schedule.year} மாதாந்தக் கூட்ட அட்டவணை`)}
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                {schedule.officeLabelSi} · {schedule.rows.length}{' '}
                {t(lang, 'කමිටු / රැස්වීම්', 'committees', 'குழுக்கள்')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => openFullModal(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-violet-300 dark:border-violet-600/60 bg-violet-50 dark:bg-violet-950/50 px-2.5 py-1.5 text-[11px] font-bold text-violet-800 dark:text-violet-200 hover:bg-violet-100 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t(lang, 'සංස්කරණය', 'Edit', 'திருத்து')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openFullModal(false)}
              className="inline-flex items-center gap-1 rounded-xl bg-violet-600 hover:bg-violet-700 text-white px-3 py-1.5 text-[11px] font-bold shadow cursor-pointer"
            >
              <span>{t(lang, 'මාස 12 කාලසටහන', 'Full 12-Month Schedule', 'முழு அட்டவணை')}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="h-16 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
        ) : upcomingMeetings.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            {t(lang, 'රැස්වීම් දින තවම ඇතුළත් කර නොමැත.', 'No meeting dates scheduled yet.', 'கூட்டத் தேதிகள் சேர்க்கப்படவில்லை.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {upcomingMeetings.map((m, idx) => (
              <div
                key={`${m.iso}-${m.committee}-${idx}`}
                className="flex items-start gap-2.5 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/75 dark:border-white/10 p-2.5"
              >
                <div className="w-11 shrink-0 rounded-lg bg-violet-600 text-white text-center py-1">
                  <div className="text-[9px] font-bold uppercase opacity-90 leading-none">
                    {MEETING_MONTH_LABELS_SI[m.monthIdx]}
                  </div>
                  <div className="text-sm font-extrabold font-mono leading-tight">{m.day}</div>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                    {m.committee}
                  </p>
                  <p className="text-[10px] font-semibold text-violet-700 dark:text-violet-300 mt-0.5">
                    {m.time} · {m.iso}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full 12-Month Modal */}
      {modalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-[96vw] max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-violet-50/70 dark:bg-violet-950/30">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {viewData.titleSi}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {viewData.officeLabelSi}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <select
                  aria-label="Year"
                  value={selectedYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setSelectedYear(y);
                    setEditing(false);
                    setDraft(null);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold"
                >
                  {[2026, 2027, 2028].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>

                {!editing && (
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'මුද්‍රණය', 'Print', 'அச்சிடு')}</span>
                  </button>
                )}

                {canEdit && !editing && (
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t(lang, 'සංස්කරණය කරන්න', 'Edit Schedule', 'திருத்து')}</span>
                  </button>
                )}

                {editing && (
                  <>
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={handlePdfUpload}
                    />
                    <button
                      type="button"
                      disabled={importingPdf}
                      onClick={() => pdfInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>
                        {importingPdf
                          ? t(lang, 'කියවමින්...', 'Reading PDF...', 'படிக்கிறது...')
                          : t(lang, 'PDF මගින් පුරවන්න', 'PDF Autofill', 'PDF மூலம் நிரப்பு')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t(lang, 'පේළියක් එක් කරන්න', 'Add Row', 'வரிசை சேர்')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...') : t(lang, 'සුරකින්න', 'Save', 'சேமி')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(false);
                        setDraft(null);
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-4">
              {feedback && (
                <div
                  className={`rounded-xl px-4 py-2.5 text-xs font-bold border ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {editing && draft && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 p-3 text-xs">
                  <label className="block font-bold">
                    {t(lang, 'ශීර්ෂය', 'Title', 'தலைப்பு')}
                    <input
                      type="text"
                      value={draft.titleSi}
                      onChange={(e) => setDraft({ ...draft, titleSi: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </label>
                  <label className="block font-bold">
                    {t(lang, 'කාර්යාලයේ නම', 'Office Label', 'அலுவலகப் பெயர்')}
                    <input
                      type="text"
                      value={draft.officeLabelSi}
                      onChange={(e) => setDraft({ ...draft, officeLabelSi: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </label>
                  <label className="block font-bold">
                    {t(lang, 'අත්සන් කරන නිලධාරියා', 'Signatory', 'கையொப்பமிடுபவர்')}
                    <input
                      type="text"
                      value={draft.signatorySi}
                      onChange={(e) => setDraft({ ...draft, signatorySi: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </label>
                  <label className="block font-bold">
                    {t(lang, 'දිනය', 'Signed Date', 'தேதி')}
                    <input
                      type="date"
                      value={draft.signedDate}
                      onChange={(e) => setDraft({ ...draft, signedDate: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </label>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-slate-700">
                <table className="w-full text-xs border-collapse min-w-[1050px]">
                  <thead className="bg-violet-100/90 dark:bg-violet-950/60 text-slate-900 dark:text-white">
                    <tr>
                      <th className="border border-slate-300 dark:border-slate-700 px-2 py-2 w-12">#</th>
                      <th className="border border-slate-300 dark:border-slate-700 px-2 py-2 text-left min-w-[240px]">
                        {t(lang, 'කමිටුව / රැස්වීම', 'Committee / Meeting', 'குழு / கூட்டம்')}
                      </th>
                      <th className="border border-slate-300 dark:border-slate-700 px-2 py-2 w-24">
                        {t(lang, 'වේලාව', 'Time', 'நேரம்')}
                      </th>
                      {MEETING_MONTH_LABELS_SI.map((label, idx) => (
                        <th
                          key={label}
                          className={`border border-slate-300 dark:border-slate-700 px-1 py-2 w-12 text-center ${
                            idx === now.getMonth() && viewData.year === now.getFullYear()
                              ? 'bg-violet-600 text-white'
                              : ''
                          }`}
                        >
                          {label}
                        </th>
                      ))}
                      {editing && (
                        <th className="border border-slate-300 dark:border-slate-700 px-1 py-2 w-10 print:hidden" />
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {viewData.rows.map((row) => (
                      <tr
                        key={row.id}
                        className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-950/60"
                      >
                        <td className="border border-slate-300 dark:border-slate-700 px-1.5 py-1.5 text-center font-bold">
                          {editing ? (
                            <input
                              type="text"
                              value={row.groupNo}
                              onChange={(e) => handleUpdateRow(row.id, 'groupNo', e.target.value)}
                              className="w-full text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1 py-0.5 text-xs"
                            />
                          ) : (
                            row.groupNo
                          )}
                        </td>
                        <td className="border border-slate-300 dark:border-slate-700 px-2 py-1.5 font-semibold">
                          {editing ? (
                            <input
                              type="text"
                              value={row.committee}
                              onChange={(e) => handleUpdateRow(row.id, 'committee', e.target.value)}
                              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-xs"
                            />
                          ) : (
                            row.committee
                          )}
                        </td>
                        <td className="border border-slate-300 dark:border-slate-700 px-1.5 py-1.5 text-center font-mono text-[11px]">
                          {editing ? (
                            <input
                              type="text"
                              value={row.time}
                              onChange={(e) => handleUpdateRow(row.id, 'time', e.target.value)}
                              className="w-full text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1 py-0.5 text-[11px]"
                            />
                          ) : (
                            row.time
                          )}
                        </td>
                        {MONTH_KEYS.map((mk, mIdx) => (
                          <td
                            key={mk}
                            className={`border border-slate-300 dark:border-slate-700 px-1 py-1.5 text-center font-mono font-bold ${
                              mIdx === now.getMonth() && viewData.year === now.getFullYear()
                                ? 'bg-violet-50 dark:bg-violet-950/40 text-violet-900 dark:text-violet-200'
                                : ''
                            }`}
                          >
                            {editing ? (
                              <input
                                type="text"
                                value={row.months?.[mk] || ''}
                                onChange={(e) => handleUpdateRowMonth(row.id, mk, e.target.value)}
                                placeholder="-"
                                className="w-10 text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-0.5 py-0.5 text-[11px]"
                              />
                            ) : (
                              row.months?.[mk] || ''
                            )}
                          </td>
                        ))}
                        {editing && (
                          <td className="border border-slate-300 dark:border-slate-700 px-1 py-1.5 text-center print:hidden">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1 rounded cursor-pointer"
                              title="Delete row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {viewData.noteSi && (
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl px-4 py-2">
                  {viewData.noteSi}
                </p>
              )}

              {(viewData.signatorySi || viewData.signedDate) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
                  <span>{viewData.signedDate ? `දිනය: ${viewData.signedDate}` : ''}</span>
                  <span className="font-bold text-slate-900 dark:text-white">{viewData.signatorySi}</span>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
