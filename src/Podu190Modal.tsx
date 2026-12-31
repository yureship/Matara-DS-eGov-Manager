import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, StickyNote, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { mergeDynamicTranslations, type Lang } from '../lib/i18n.ts';
import {
  downloadPodu190Docx,
  PODU190_ROWS_PER_PAGE,
} from '../lib/podu190Export.ts';
import type { LeaveRequest, StaffUser, TranslationDictionary } from '../types/leave.ts';
import { Podu190Sheet } from './Podu190Sheet.tsx';
import { DigitalQrApprovalStamp } from '../../../components/DigitalQrApprovalStamp.tsx';

interface Podu190ModalProps {
  officer: StaffUser;
  requests: LeaveRequest[];
  lang?: Lang;
  onClose: () => void;
  canEditSpecialNote?: boolean;
  onUpdated?: () => void;
}

export const Podu190Modal: React.FC<Podu190ModalProps> = ({
  officer,
  requests,
  lang = 'en',
  onClose,
  canEditSpecialNote = false,
  onUpdated,
}) => {
  const currentYear = new Date().getFullYear();

  const years = useMemo(() => {
    const set = new Set<number>([currentYear, currentYear - 1, currentYear + 1, officer.balance.year]);
    for (const r of requests) {
      if (r.userId === officer.id) {
        const y = Number(r.startDate.slice(0, 4));
        if (Number.isFinite(y) && y >= 2020 && y <= 2035) set.add(y);
      }
    }
    for (const yKey of Object.keys(officer.specialNotes || {})) {
      const y = Number(yKey);
      if (Number.isFinite(y) && y >= 2000 && y <= 2100) set.add(y);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [requests, officer.id, officer.balance.year, officer.specialNotes, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [exportingWord, setExportingWord] = useState(false);

  const [localNotes, setLocalNotes] = useState<Record<string, string>>(
    () => officer.specialNotes || {}
  );
  useEffect(() => {
    setLocalNotes(officer.specialNotes || {});
  }, [officer]);

  const effectiveOfficer = useMemo(
    () => ({ ...officer, specialNotes: localNotes }),
    [officer, localNotes]
  );

  const savedYearNote = localNotes[String(selectedYear)] || '';
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(savedYearNote);
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const noteEditorRef = useRef<HTMLDivElement>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);

  const openNoteEditorAndFocus = () => {
    setEditingNote(true);
    setTimeout(() => {
      noteEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      noteTextareaRef.current?.focus();
    }, 40);
  };

  useEffect(() => {
    setNoteDraft(localNotes[String(selectedYear)] || '');
  }, [selectedYear, localNotes]);

  useEffect(() => {
    setNoteFeedback(null);
  }, [selectedYear, officer.id]);

  useEffect(() => {
    document.body.classList.add('printing-podu190');
    return () => {
      document.body.classList.remove('printing-podu190');
    };
  }, []);

  const handleSaveSpecialNote = async (overrideValue?: string) => {
    const noteToSave = overrideValue !== undefined ? overrideValue : noteDraft;
    setNoteBusy(true);
    setNoteFeedback(null);
    try {
      const res = await apiRequest<{ user: StaffUser; translations?: TranslationDictionary }>(
        `/api/users/${officer.id}/special-note`,
        {
          method: 'PUT',
          body: { year: String(selectedYear), note: noteToSave },
        }
      );
      if (res.translations) mergeDynamicTranslations(res.translations);
      const trimmed = noteToSave.trim();
      setLocalNotes((prev) => {
        const next = { ...prev };
        if (trimmed) next[String(selectedYear)] = trimmed;
        else delete next[String(selectedYear)];
        return next;
      });
      setNoteDraft(trimmed);
      setNoteFeedback({
        type: 'ok',
        text: trimmed
          ? `${selectedYear} Special Note saved to පොදු 190.`
          : `${selectedYear} Special Note cleared.`,
      });
      setEditingNote(false);
      onUpdated?.();
    } catch (err) {
      setNoteFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update Special Note',
      });
    } finally {
      setNoteBusy(false);
    }
  };

  const handleDownloadWord = async () => {
    setExportingWord(true);
    try {
      const safeCode = (officer.employeeCode || 'officer').replace(/[^a-zA-Z0-9_-]/g, '_');
      await downloadPodu190Docx(
        [effectiveOfficer],
        requests,
        selectedYear,
        `Podu_190_${safeCode}_${selectedYear}.docx`,
        lang
      );
    } finally {
      setExportingWord(false);
    }
  };

  const officerPageCount = useMemo(() => {
    const yearStr = String(selectedYear);
    const approvedCount = requests.filter(
      (r) => r.userId === officer.id && r.startDate.startsWith(yearStr) && r.status === 'APPROVED'
    ).length;
    return Math.max(1, Math.ceil(approvedCount / PODU190_ROWS_PER_PAGE));
  }, [requests, officer.id, selectedYear]);

  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto podu-print-portal">
      <style media="print">{`@page { size: legal portrait; margin: 8mm 10mm; }`}</style>
      <div className="bg-white border border-slate-300 shadow-2xl rounded-2xl w-full max-w-5xl overflow-hidden my-6 podu-print-container">
        {/* Toolbar (hidden during print) */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50 no-print">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                190 පොදු ආකෘති පත්‍රය (General 190) — නිවාඩු ලේඛනය
              </h3>
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-slate-200/80 text-slate-700 rounded-md">
                Legal 8.5&quot; × 14&quot; · {officerPageCount} {officerPageCount === 1 ? 'Page' : 'Pages'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              {officer.fullName}
              {officer.employeeCode ? (
                <>
                  {' '}· Staff ID:{' '}
                  <span className="font-mono font-semibold">{officer.employeeCode}</span>
                </>
              ) : officer.nic ? (
                <>
                  {' '}· NIC: <span className="font-mono font-semibold">{officer.nic}</span>
                </>
              ) : null}{' '}
              · Appt: <span className="font-mono">{officer.appointmentDate || '—'}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-medium text-slate-700" htmlFor="podu-year">
              Year:
            </label>
            <select
              id="podu-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            {canEditSpecialNote && (
              <button
                type="button"
                onClick={() => setEditingNote((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors"
              >
                <StickyNote className="w-3.5 h-3.5" />
                <span>{savedYearNote ? `Edit 190 Special Note (${selectedYear})` : `190 Special Note (${selectedYear})`}</span>
              </button>
            )}
            <button
              type="button"
              disabled={exportingWord}
              onClick={handleDownloadWord}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-sky-950 bg-sky-100 hover:bg-sky-200 border border-sky-300 rounded-lg transition-colors disabled:opacity-60"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{exportingWord ? 'Generating...' : 'Download Word (.docx)'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] rounded-lg transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {canEditSpecialNote && (editingNote || noteFeedback) && (
          <div ref={noteEditorRef} className="px-6 py-3 border-b border-slate-200 bg-amber-50/70 space-y-2 no-print">
            {noteFeedback && (
              <div
                className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${
                  noteFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {noteFeedback.text}
              </div>
            )}
            {editingNote && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800" htmlFor="podu-special-note-input">
                  විශේෂ සටහන් ({selectedYear} Special Note for {officer.fullName}):
                </label>
                <textarea
                  ref={noteTextareaRef}
                  id="podu-special-note-input"
                  rows={2}
                  maxLength={1000}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Enter year-specific official special note (e.g. Acting duty allowance, transfer note, salary increment/no-pay remark)..."
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {noteDraft.length} / 1000
                  </span>
                  <div className="flex items-center gap-2">
                    {savedYearNote && (
                      <button
                        type="button"
                        disabled={noteBusy}
                        onClick={() => handleSaveSpecialNote('')}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg disabled:opacity-50"
                      >
                        Clear Note
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNoteDraft(savedYearNote);
                        setEditingNote(false);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={noteBusy}
                      onClick={() => handleSaveSpecialNote()}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] rounded-lg disabled:opacity-50"
                    >
                      {noteBusy ? 'Saving...' : `Save ${selectedYear} Note`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <Podu190Sheet
          officer={effectiveOfficer}
          requests={requests}
          year={selectedYear}
          rowsPerPage={PODU190_ROWS_PER_PAGE}
          lang={lang}
        />

        <div className="px-8 pb-6 pt-2">
          <DigitalQrApprovalStamp
            verifyCode={`P190-${(officer.employeeCode || officer.nic || officer.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}-${selectedYear}`}
            officeName="මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · Matara Divisional Secretariat"
            docType="podu_190"
            docRef={`PODU-190/${selectedYear}/${officer.employeeCode || officer.nic || officer.id}`}
            docTitle={`General 190 Leave Register (${selectedYear})`}
            subjectName={officer.fullName}
            approvedByName="Authorized Leave / Establishments Officer"
            approvedByDesignation="Establishments Branch"
            summaryNote={`Annual General 190 Leave Sheet for ${officer.fullName} (${selectedYear})`}
            lang={lang}
            compact
          />
        </div>

        {canEditSpecialNote && !editingNote && (
          <div className="px-8 py-3 border-t border-slate-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="text-xs text-slate-700">
              <span className="font-semibold text-amber-950">විශේෂ සටහන් (190 Special Note · {selectedYear}): </span>
              {savedYearNote ? (
                <span className="text-slate-800">{savedYearNote}</span>
              ) : (
                <span className="text-slate-500">
                  මෙම පොදු 190 පත්‍රයේ අවසානයට විශේෂ සටහනක් එක් කිරීමට දකුණු පස බොත්තම ඔබන්න.
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={openNoteEditorAndFocus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors shrink-0"
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span>{savedYearNote ? `Edit 190 Note (${selectedYear})` : `+ Add 190 Special Note (${selectedYear})`}</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
