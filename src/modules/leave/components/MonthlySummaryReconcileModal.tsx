import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FileUp,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { pickLang, type Lang } from '../lib/i18n.ts';
import {
  APP_CODE_META,
  APP_RECONCILE_CODES,
  generateMonthlyReconcileLegalPdfBytes,
  parseMonthlySummaryPdfBytes,
  reconcileMonthlySummaryReport,
  type AppReconcileCode,
  type ReconciledMonthlyEmployee,
  type ReconciledMonthlySummaryReport,
} from '../lib/monthlyAttendanceReportReconciler.ts';
import type {
  AttendanceRecord,
  CircularRules,
  FieldDutyEntry,
  HolidayEntry,
  LeaveRequest,
  StaffDirectoryEntry,
} from '../types/leave.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface MonthlySummaryReconcileModalProps {
  open: boolean;
  onClose: () => void;
  staffDirectory: StaffDirectoryEntry[];
  leaveRequests: LeaveRequest[];
  fieldDuties: FieldDutyEntry[];
  attendanceRecords: AttendanceRecord[];
  holidays: HolidayEntry[];
  rules?: Partial<CircularRules> | null;
  lang: Lang;
}

const PRINT_PAGE_SIZE = 5;

export const MonthlySummaryReconcileModal: React.FC<MonthlySummaryReconcileModalProps> = ({
  open,
  onClose,
  staffDirectory,
  leaveRequests,
  fieldDuties,
  attendanceRecords,
  holidays,
  rules,
  lang,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [report, setReport] = useState<ReconciledMonthlySummaryReport | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [codeFilter, setCodeFilter] = useState<'ALL' | AppReconcileCode | 'MATCHED' | 'UNMATCHED'>('ALL');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const onAfterPrint = () => {
      document.body.classList.remove('printing-monthly-reconcile');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('afterprint', onAfterPrint);
      document.body.classList.remove('printing-monthly-reconcile');
    };
  }, []);

  const filteredEmployees = useMemo<ReconciledMonthlyEmployee[]>(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.reconciledEmployees.filter((emp) => {
      if (codeFilter === 'MATCHED' && !emp.matchedStaff) return false;
      if (codeFilter === 'UNMATCHED' && emp.matchedStaff) return false;
      if (
        codeFilter !== 'ALL' &&
        codeFilter !== 'MATCHED' &&
        codeFilter !== 'UNMATCHED' &&
        emp.appSummary[codeFilter] <= 0
      ) {
        return false;
      }
      if (q) {
        const hay = [
          emp.employeeId,
          emp.orderById,
          emp.name,
          emp.department,
          emp.matchedStaff?.employeeCode,
          emp.matchedStaff?.fingerprintId,
          emp.matchedStaff?.nic,
          emp.matchedStaff?.fullName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report, searchQuery, codeFilter]);

  const printPages = useMemo(() => {
    const chunks: ReconciledMonthlyEmployee[][] = [];
    for (let i = 0; i < filteredEmployees.length; i += PRINT_PAGE_SIZE) {
      chunks.push(filteredEmployees.slice(i, i + PRINT_PAGE_SIZE));
    }
    return chunks;
  }, [filteredEmployees]);

  if (!open) return null;

  const processPdfFile = async (file: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError(
        pickLang(
          lang,
          'Please select a valid PDF file.',
          'කරුණාකර නිවැරදි PDF ගොනුවක් තෝරන්න.'
        )
      );
      return;
    }
    setBusy(true);
    setError('');
    setFileName(file.name);
    try {
      const ab = await file.arrayBuffer();
      const parsed = await parseMonthlySummaryPdfBytes(new Uint8Array(ab));
      if (parsed.employees.length === 0) {
        setError(
          pickLang(
            lang,
            'No employee tables were detected in this PDF. Please upload the fingerprint Monthly Summary Report PDF.',
            'මෙම PDF ගොනුවේ නිලධාරි වගු හමු නොවීය. කරුණාකර මාසික Attendance Summary Report PDF ගොනුව උඩුගත කරන්න.'
          )
        );
        setReport(null);
      } else {
        const reconciled = reconcileMonthlySummaryReport({
          parsed,
          staffDirectory,
          leaveRequests,
          fieldDuties,
          attendanceRecords,
          holidays,
          rules,
        });
        setReport(reconciled);
        setSearchQuery('');
        setCodeFilter('ALL');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pickLang(lang, 'Failed to read PDF file.', 'PDF ගොනුව කියවීම අසාර්ථක විය.')
      );
      setReport(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processPdfFile(file);
  };

  const handleDownloadLegalPdf = () => {
    if (!report || filteredEmployees.length === 0) return;
    setDownloading(true);
    try {
      const pdfBytes = generateMonthlyReconcileLegalPdfBytes(report, filteredEmployees);
      const safeBytes = new Uint8Array(pdfBytes.byteLength);
      safeBytes.set(pdfBytes);
      const blob = new Blob([safeBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Attendance_Summary_${report.yearMonth}_Reconciled_Legal.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pickLang(lang, 'Failed to generate PDF.', 'PDF සැකසීම අසාර්ථක විය.')
      );
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintLegal = () => {
    if (!report || filteredEmployees.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-monthly-reconcile');
    setTimeout(() => {
      window.print();
    }, 120);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 no-print">
        <div className="glass-surface rounded-2xl w-full max-w-[1400px] max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200/70 dark:border-white/15">
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1E3A5F] to-cyan-700 text-white flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {pickLang(
                    lang,
                    'Monthly Attendance Summary PDF — App Reconciliation (Legal Landscape)',
                    'මාසික පැමිණීමේ සාරාංශ PDF — App දත්ත සංසන්දනය (Legal Landscape)'
                  )}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {pickLang(
                    lang,
                    'Upload the fingerprint Monthly Summary Report PDF. Adds an extra "App" row under Status / In-Out / WH / OT with DL, FD, ABH, AB, LCY, LCN, SL, HD.',
                    'Fingerprint යන්ත්‍රයේ මාසික Summary PDF උඩුගත කරන්න. සෑම නිලධාරියෙකුගේම වගුවට DL, FD, ABH, AB, LCY, LCN, SL, HD සමඟ අලුත් "App" පේළියක් එක් කර Legal PDF ලෙස ලබා ගන්න.'
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {report && filteredEmployees.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrintLegal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white bg-white/85 dark:bg-white/10 hover:bg-white border border-slate-300 dark:border-white/20 rounded-xl"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, 'Print (Legal)', 'Print (Legal)')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLegalPdf}
                    disabled={downloading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-teal-700 hover:brightness-110 rounded-xl shadow-sm disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {downloading
                        ? pickLang(lang, 'Building PDF...', 'PDF සැකසෙමින්...')
                        : pickLang(lang, 'Download Legal PDF', 'Legal PDF බාගන්න')}
                    </span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="px-5 pb-5 pt-4 overflow-y-auto flex-1 space-y-4">
            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                dragging
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-slate-300 dark:border-white/20 bg-slate-50/60 dark:bg-white/5'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processPdfFile(file);
                  e.target.value = '';
                }}
              />
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <FileUp className="w-6 h-6 text-[#1E3A5F] dark:text-cyan-400 shrink-0" />
                <div className="text-xs text-slate-700 dark:text-slate-200 text-left sm:text-center">
                  <span className="font-semibold">
                    {busy
                      ? pickLang(lang, 'Reading Monthly Summary PDF...', 'මාසික Summary PDF කියවමින් පවතී...')
                      : report
                        ? pickLang(
                            lang,
                            `Loaded: ${fileName} (${report.yearMonth}, ${report.employees.length} officers, cutoff day ${report.cutoffDay})`,
                            `ලබාගත් ගොනුව: ${fileName} (${report.yearMonth}, නිලධාරීන් ${report.employees.length}, දිනය ${report.cutoffDay} දක්වා)`
                          )
                        : pickLang(
                            lang,
                            'Drag & drop the Monthly Attendance Summary Report PDF here, or choose file.',
                            'මාසික Attendance Summary Report PDF ගොනුව මෙහි ඇද දමන්න හෝ තෝරන්න.'
                          )}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] dark:bg-cyan-600 rounded-lg hover:brightness-110 disabled:opacity-50"
                >
                  {report
                    ? pickLang(lang, 'Upload Another PDF', 'වෙනත් PDF උඩුගත කරන්න')
                    : pickLang(lang, 'Choose PDF', 'PDF තෝරන්න')}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl px-4 py-3 text-xs bg-red-500/15 border border-red-500/30 text-red-900 dark:text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Sticky Legend, Filter Chips & Search Bar */}
            {report && (
              <>
                <div className="sticky top-0 z-20 -mx-5 px-5 py-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-white/15 shadow-sm space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setCodeFilter('ALL')}
                      className={`px-2 py-1 rounded-lg border font-semibold ${
                        codeFilter === 'ALL'
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                          : 'bg-white/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-white/15'
                      }`}
                    >
                      {pickLang(lang, 'All', 'සියල්ල')} ({report.reconciledEmployees.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCodeFilter('MATCHED')}
                      className={`px-2 py-1 rounded-lg border font-semibold ${
                        codeFilter === 'MATCHED'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                      }`}
                    >
                      {pickLang(lang, 'Matched', 'ගැළපුණු')} ({report.matchedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCodeFilter('UNMATCHED')}
                      className={`px-2 py-1 rounded-lg border font-semibold ${
                        codeFilter === 'UNMATCHED'
                          ? 'bg-rose-700 text-white border-rose-700'
                          : 'bg-rose-50 text-rose-900 border-rose-300'
                      }`}
                    >
                      {pickLang(lang, 'Unmatched', 'නොගැළපුණු')} ({report.unmatchedCount})
                    </button>
                    {APP_RECONCILE_CODES.map((code) => {
                      const meta = APP_CODE_META[code];
                      const active = codeFilter === code;
                      const count = report.totalAppCounts[code] || 0;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setCodeFilter(active ? 'ALL' : code)}
                          className={`px-2 py-0.5 rounded-lg border font-semibold transition-all ${
                            active ? 'ring-2 ring-slate-900 dark:ring-white ' : ''
                          }${meta.badgeClass}${count === 0 ? ' opacity-70' : ''}`}
                          title={`${meta.labelEn} / ${meta.labelSi}`}
                        >
                          {code}: {count} ({meta.labelSi})
                        </button>
                      );
                    })}
                  </div>

                  {/* Search */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[240px] max-w-md">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={pickLang(
                          lang,
                          'Search Employee ID, NIC, Name or Department...',
                          'Staff ID, Fingerprint ID, NIC හෝ නම සොයන්න...'
                        )}
                        className="w-full pl-8 pr-8 py-1.5 rounded-lg glass-input text-xs"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                      {pickLang(
                        lang,
                        `Showing ${filteredEmployees.length} of ${report.reconciledEmployees.length} officers (${printPages.length} Legal Landscape page(s))`,
                        `නිලධාරීන් ${report.reconciledEmployees.length} න් ${filteredEmployees.length} ක් පෙන්වයි (Legal Landscape පිටු ${printPages.length})`
                      )}
                    </div>
                  </div>
                </div>

                {/* 5-Row Reconciled Preview Table */}
                <div className="space-y-3">
                  {filteredEmployees.slice(0, 60).map((emp) => (
                    <div
                      key={`${emp.employeeId}-${emp.orderById}-${emp.pageNumber}`}
                      className="rounded-xl border border-slate-300 dark:border-white/20 bg-white dark:bg-slate-900/70 overflow-hidden"
                    >
                      <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-300 dark:border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="font-bold text-slate-900 dark:text-white">
                          ID: {emp.employeeId} | Order: {emp.orderById} | {emp.name}
                          <span className="font-normal text-slate-600 dark:text-slate-300 ml-2">
                            {emp.department || '—'} · {emp.shift}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold text-[10px] border ${
                              emp.matchedStaff
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-rose-50 text-rose-800 border-rose-300'
                            }`}
                          >
                            {emp.matchedStaff
                              ? pickLang(
                                  lang,
                                  `Matched (${emp.matchMethod})`,
                                  `App සමඟ ගැළපුණා (${emp.matchMethod})`
                                )
                              : pickLang(lang, 'Unmatched', 'App හි නැත')}
                          </span>
                          {APP_RECONCILE_CODES.filter((c) => emp.appSummary[c] > 0).map((c) => (
                            <span
                              key={c}
                              className={`px-1.5 py-0.5 rounded font-bold text-[10px] border ${APP_CODE_META[c].badgeClass}`}
                            >
                              {c}:{emp.appSummary[c]}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-[10px] font-mono text-center table-fixed min-w-[1180px]">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-300">
                              <th className="w-12 py-1 border-r border-slate-300 dark:border-white/15">Row</th>
                              {Array.from({ length: 31 }, (_, idx) => {
                                const d = idx + 1;
                                const active = d <= report.daysInMonth;
                                const wl = active ? report.weekdayLabels[d] : '';
                                const isWknd = wl === 'Sat' || wl === 'Sun';
                                return (
                                  <th
                                    key={d}
                                    className={`py-0.5 border-r border-slate-200 dark:border-white/10 ${
                                      isWknd
                                        ? 'bg-slate-200/80 dark:bg-slate-800'
                                        : !active
                                          ? 'text-slate-300 dark:text-slate-600'
                                          : ''
                                    }`}
                                  >
                                    <div className="text-[8px] font-normal">{wl}</div>
                                    <div>{d}</div>
                                  </th>
                                );
                              })}
                              <th className="w-9 border-r border-slate-200 dark:border-white/10">WD</th>
                              <th className="w-8 border-r border-slate-200 dark:border-white/10">LT</th>
                              <th className="w-9 border-r border-slate-200 dark:border-white/10">AB</th>
                              <th className="w-11">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {/* Status */}
                            <tr className="border-b border-slate-200 dark:border-white/10">
                              <td className="font-sans font-semibold text-left pl-1.5 border-r border-slate-300 dark:border-white/15">
                                Status
                              </td>
                              {Array.from({ length: 31 }, (_, idx) => {
                                const d = idx + 1;
                                const val = emp.statusByDay[d] || '';
                                const up = val.toUpperCase();
                                const after = d > report.cutoffDay || d > report.daysInMonth;
                                const cls = after
                                  ? 'bg-slate-100 dark:bg-slate-800/40'
                                  : up === 'H'
                                    ? 'bg-slate-200 dark:bg-slate-700/60'
                                    : up === 'AB' || up === 'ABH'
                                      ? 'bg-red-100 text-red-900 font-bold'
                                      : '';
                                return (
                                  <td
                                    key={d}
                                    className={`py-0.5 border-r border-slate-200 dark:border-white/10 ${cls}`}
                                  >
                                    {after ? '' : val}
                                  </td>
                                );
                              })}
                              <td className="border-r border-slate-200 dark:border-white/10 font-bold">{emp.wd}</td>
                              <td className="border-r border-slate-200 dark:border-white/10 font-bold">{emp.lt}</td>
                              <td className="border-r border-slate-200 dark:border-white/10 font-bold">{emp.ab}</td>
                              <td />
                            </tr>
                            {/* In/Out */}
                            <tr className="border-b border-slate-200 dark:border-white/10 text-[8.5px] leading-tight">
                              <td className="font-sans font-semibold text-left pl-1.5 border-r border-slate-300 dark:border-white/15 text-[10px]">
                                In/Out
                              </td>
                              {Array.from({ length: 31 }, (_, idx) => {
                                const d = idx + 1;
                                const after = d > report.cutoffDay || d > report.daysInMonth;
                                const isH = (emp.statusByDay[d] || '').toUpperCase() === 'H';
                                return (
                                  <td
                                    key={d}
                                    className={`py-0.5 border-r border-slate-200 dark:border-white/10 ${
                                      after
                                        ? 'bg-slate-100 dark:bg-slate-800/40'
                                        : isH
                                          ? 'bg-slate-200/70 dark:bg-slate-700/40'
                                          : ''
                                    }`}
                                  >
                                    <div>{emp.inByDay[d] || ''}</div>
                                    <div>{emp.outByDay[d] || ''}</div>
                                  </td>
                                );
                              })}
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td />
                            </tr>
                            {/* WH */}
                            <tr className="border-b border-slate-200 dark:border-white/10 text-[9px]">
                              <td className="font-sans font-semibold text-left pl-1.5 border-r border-slate-300 dark:border-white/15 text-[10px]">
                                WH
                              </td>
                              {Array.from({ length: 31 }, (_, idx) => {
                                const d = idx + 1;
                                const after = d > report.cutoffDay || d > report.daysInMonth;
                                return (
                                  <td
                                    key={d}
                                    className={`py-0.5 border-r border-slate-200 dark:border-white/10 ${
                                      after ? 'bg-slate-100 dark:bg-slate-800/40' : ''
                                    }`}
                                  >
                                    {after ? '' : emp.whByDay[d]}
                                  </td>
                                );
                              })}
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="font-bold">{emp.whTotal}</td>
                            </tr>
                            {/* OT */}
                            <tr className="border-b border-slate-200 dark:border-white/10 text-[9px]">
                              <td className="font-sans font-semibold text-left pl-1.5 border-r border-slate-300 dark:border-white/15 text-[10px]">
                                OT
                              </td>
                              {Array.from({ length: 31 }, (_, idx) => {
                                const d = idx + 1;
                                const after = d > report.cutoffDay || d > report.daysInMonth;
                                return (
                                  <td
                                    key={d}
                                    className={`py-0.5 border-r border-slate-200 dark:border-white/10 ${
                                      after ? 'bg-slate-100 dark:bg-slate-800/40' : ''
                                    }`}
                                  >
                                    {after ? '' : emp.otByDay[d]}
                                  </td>
                                );
                              })}
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="border-r border-slate-200 dark:border-white/10" />
                              <td className="font-bold">{emp.otTotal}</td>
                            </tr>
                            {/* App (New Row 5) */}
                            <tr className="bg-sky-50/70 dark:bg-cyan-950/30">
                              <td className="font-sans font-bold text-left pl-1.5 border-r border-slate-300 dark:border-white/15 text-sky-900 dark:text-cyan-200">
                                App
                              </td>
                              {Array.from({ length: 31 }, (_, idx) => {
                                const d = idx + 1;
                                const after = d > report.cutoffDay || d > report.daysInMonth;
                                const code = emp.appByDay[d];
                                const meta = code ? APP_CODE_META[code] : null;
                                return (
                                  <td
                                    key={d}
                                    className={`py-1 border-r border-slate-200 dark:border-white/10 font-bold ${
                                      after
                                        ? 'bg-slate-100 dark:bg-slate-800/40'
                                        : meta
                                          ? meta.badgeClass
                                          : ''
                                    }`}
                                  >
                                    {after ? '' : code}
                                  </td>
                                );
                              })}
                              <td colSpan={4} className="text-[9px] font-sans font-semibold text-slate-700 dark:text-slate-200">
                                {APP_RECONCILE_CODES.filter((c) => emp.appSummary[c] > 0)
                                  .map((c) => `${c}:${emp.appSummary[c]}`)
                                  .join(' ') || '—'}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                  {filteredEmployees.length > 60 && (
                    <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-2">
                      {pickLang(
                        lang,
                        `Preview shows first 60 officers. Print / Download Legal PDF includes all ${filteredEmployees.length} officers.`,
                        `පෙරදසුනේ මුල් නිලධාරීන් 60 දෙනා පෙන්වයි. Print / Download Legal PDF මගින් සියලුම නිලධාරීන් ${filteredEmployees.length} දෙනා ලැබේ.`
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated Legal Landscape Print Portal */}
      {isPrinting &&
        report &&
        createPortal(
          <div className="monthly-reconcile-print-portal">
            <div className="monthly-reconcile-print-container">
              {printPages.map((pageEmps, pIdx) => (
                <div key={pIdx} className="monthly-reconcile-sheet monthly-reconcile-page-break">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ fontSize: 8, color: '#475569' }}>
                      {report.printedAt ? `Machine Printed: ${report.printedAt}` : ''}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 12, fontWeight: 700 }}>{report.organizationName}</div>
                      <div style={{ fontSize: 9.5, fontWeight: 600 }}>
                        {report.yearMonth} Monthly Attendance Summary — Reconciled with App Records
                      </div>
                    </div>
                    <div style={{ fontSize: 8, color: '#475569', textAlign: 'right' }}>
                      Cutoff Day: {report.cutoffDay} | Page {pIdx + 1} of {printPages.length}
                    </div>
                  </div>

                  {pageEmps.map((emp) => (
                    <div
                      key={`pr-${emp.employeeId}-${emp.orderById}-${emp.pageNumber}`}
                      style={{ marginBottom: 6, border: '1px solid #475569' }}
                    >
                      <div
                        style={{
                          background: '#e2e8f0',
                          padding: '2px 5px',
                          fontSize: 7.5,
                          fontWeight: 700,
                          display: 'flex',
                          justifyContent: 'space-between',
                          borderBottom: '1px solid #475569',
                        }}
                      >
                        <span>
                          Employee ID: {emp.employeeId} | Order ID: {emp.orderById} | Name: {emp.name} | Dept: {emp.department || '-'} | {emp.shift}
                        </span>
                        <span style={{ color: emp.matchedStaff ? '#166534' : '#991b1b' }}>
                          {emp.matchedStaff ? `Matched (${emp.matchMethod})` : 'Unmatched'}
                        </span>
                      </div>
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          tableLayout: 'fixed',
                          fontSize: 6.2,
                          textAlign: 'center',
                        }}
                      >
                        <thead>
                          <tr style={{ background: '#f1f5f9' }}>
                            <th style={{ width: '32px', borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>Row</th>
                            {Array.from({ length: 31 }, (_, idx) => {
                              const d = idx + 1;
                              const active = d <= report.daysInMonth;
                              const wl = active ? report.weekdayLabels[d] : '';
                              return (
                                <th
                                  key={d}
                                  style={{
                                    borderRight: '1px solid #94a3b8',
                                    borderBottom: '1px solid #94a3b8',
                                    background: wl === 'Sat' || wl === 'Sun' ? '#e2e8f0' : undefined,
                                    padding: '1px 0',
                                  }}
                                >
                                  <div style={{ fontSize: 5.2, fontWeight: 400 }}>{wl}</div>
                                  <div>{d}</div>
                                </th>
                              );
                            })}
                            <th style={{ width: '24px', borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>WD</th>
                            <th style={{ width: '19px', borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>LT</th>
                            <th style={{ width: '24px', borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>AB</th>
                            <th style={{ width: '30px', borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>Total</th>
                            <th style={{ width: '62px', borderBottom: '1px solid #94a3b8' }}>App Sum</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>Status</td>
                            {Array.from({ length: 31 }, (_, idx) => {
                              const d = idx + 1;
                              const after = d > report.cutoffDay || d > report.daysInMonth;
                              const st = emp.statusByDay[d] || '';
                              const up = st.toUpperCase();
                              return (
                                <td
                                  key={d}
                                  style={{
                                    borderRight: '1px solid #94a3b8',
                                    borderBottom: '1px solid #94a3b8',
                                    background: after ? '#f1f5f9' : up === 'H' ? '#cbd5e1' : up === 'AB' || up === 'ABH' ? '#fee2e2' : undefined,
                                    fontWeight: 700,
                                    padding: '1px 0',
                                  }}
                                >
                                  {after ? '' : st}
                                </td>
                              );
                            })}
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>{emp.wd}</td>
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>{emp.lt}</td>
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>{emp.ab}</td>
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td
                              rowSpan={5}
                              style={{
                                fontSize: 5.8,
                                textAlign: 'left',
                                verticalAlign: 'top',
                                padding: '2px 3px',
                                background: '#f8fafc',
                                lineHeight: 1.25,
                              }}
                            >
                              {APP_RECONCILE_CODES.filter((c) => emp.appSummary[c] > 0).map((c) => (
                                <div key={c} style={{ fontWeight: 700, color: `rgb(${APP_CODE_META[c].textRgb.join(',')})` }}>
                                  {c}: {emp.appSummary[c]}
                                </div>
                              ))}
                              {APP_RECONCILE_CODES.every((c) => emp.appSummary[c] === 0) && (
                                <span style={{ color: '#64748b' }}>—</span>
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>In/Out</td>
                            {Array.from({ length: 31 }, (_, idx) => {
                              const d = idx + 1;
                              const after = d > report.cutoffDay || d > report.daysInMonth;
                              return (
                                <td
                                  key={d}
                                  style={{
                                    borderRight: '1px solid #94a3b8',
                                    borderBottom: '1px solid #94a3b8',
                                    background: after ? '#f1f5f9' : undefined,
                                    fontSize: 5.3,
                                    lineHeight: 1.1,
                                    padding: '1px 0',
                                  }}
                                >
                                  <div>{emp.inByDay[d] || ''}</div>
                                  <div>{emp.outByDay[d] || ''}</div>
                                </td>
                              );
                            })}
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                          </tr>
                          <tr>
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>WH</td>
                            {Array.from({ length: 31 }, (_, idx) => {
                              const d = idx + 1;
                              const after = d > report.cutoffDay || d > report.daysInMonth;
                              return (
                                <td
                                  key={d}
                                  style={{
                                    borderRight: '1px solid #94a3b8',
                                    borderBottom: '1px solid #94a3b8',
                                    background: after ? '#f1f5f9' : undefined,
                                    fontSize: 5.4,
                                  }}
                                >
                                  {after ? '' : emp.whByDay[d]}
                                </td>
                              );
                            })}
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>{emp.whTotal}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>OT</td>
                            {Array.from({ length: 31 }, (_, idx) => {
                              const d = idx + 1;
                              const after = d > report.cutoffDay || d > report.daysInMonth;
                              return (
                                <td
                                  key={d}
                                  style={{
                                    borderRight: '1px solid #94a3b8',
                                    borderBottom: '1px solid #94a3b8',
                                    background: after ? '#f1f5f9' : undefined,
                                    fontSize: 5.4,
                                  }}
                                >
                                  {after ? '' : emp.otByDay[d]}
                                </td>
                              );
                            })}
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }} />
                            <td style={{ fontWeight: 700, borderRight: '1px solid #94a3b8', borderBottom: '1px solid #94a3b8' }}>{emp.otTotal}</td>
                          </tr>
                          <tr>
                            <td style={{ fontWeight: 700, background: '#e0f2fe', borderRight: '1px solid #94a3b8' }}>App</td>
                            {Array.from({ length: 31 }, (_, idx) => {
                              const d = idx + 1;
                              const after = d > report.cutoffDay || d > report.daysInMonth;
                              const code = emp.appByDay[d];
                              const meta = code ? APP_CODE_META[code] : null;
                              return (
                                <td
                                  key={d}
                                  style={{
                                    borderRight: '1px solid #94a3b8',
                                    background: after
                                      ? '#f1f5f9'
                                      : meta
                                        ? `rgb(${meta.fillRgb.join(',')})`
                                        : '#f8fafc',
                                    color: meta ? `rgb(${meta.textRgb.join(',')})` : undefined,
                                    fontWeight: 700,
                                    padding: '1.5px 0',
                                  }}
                                >
                                  {after ? '' : code}
                                </td>
                              );
                            })}
                            <td style={{ borderRight: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8' }} />
                            <td style={{ borderRight: '1px solid #94a3b8' }} />
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  ))}

                  <div
                    style={{
                      fontSize: 6.2,
                      color: '#334155',
                      borderTop: '1px solid #cbd5e1',
                      paddingTop: 3,
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>
                      App: CL=Casual | VL=Vacation | ML=Medical | LL=Lapsed | HD=Half Day | SL=Short Leave | DL=Duty | FD=Field Duty | LUL=Lieu | HPL=Half Pay | LCL=Local | FL=Foreign | MT=Maternity | PT=Paternity | NP=No Pay | LCY=Late Covered | LCN=Late Uncovered | ABH=Missed FP | AB=Absent (No Leave)
                    </span>
                    <span style={{ fontWeight: 700 }}>
                      Page {pIdx + 1} of {printPages.length}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
