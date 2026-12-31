import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, Search, Users, X } from 'lucide-react';
import type { Lang } from '../lib/i18n.ts';
import { trText } from '../lib/i18n.ts';
import { downloadPodu190Docx, PODU190_ROWS_PER_PAGE } from '../lib/podu190Export.ts';
import type { LeaveRequest, StaffUser } from '../types/leave.ts';
import { Podu190Sheet } from './Podu190Sheet.tsx';

interface BulkPodu190ModalProps {
  users: StaffUser[];
  requests: LeaveRequest[];
  lang?: Lang;
  onClose: () => void;
}

export const BulkPodu190Modal: React.FC<BulkPodu190ModalProps> = ({ users, requests, lang = 'en', onClose }) => {
  const currentYear = new Date().getFullYear();

  const years = useMemo(() => {
    const set = new Set<number>([currentYear, currentYear - 1, currentYear + 1]);
    for (const u of users) {
      if (u.balance?.year) set.add(u.balance.year);
    }
    for (const r of requests) {
      const y = Number(r.startDate.slice(0, 4));
      if (Number.isFinite(y) && y >= 2020 && y <= 2035) set.add(y);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [users, requests, currentYear]);

  const divisions = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (u.role !== 'SUPER_ADMIN' && u.division) set.add(u.division);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [users]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedDivision, setSelectedDivision] = useState<string>('ALL');
  const [includeInactive, setIncludeInactive] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [exportingWord, setExportingWord] = useState<boolean>(false);

  useEffect(() => {
    document.body.classList.add('printing-podu190');
    return () => {
      document.body.classList.remove('printing-podu190');
    };
  }, []);

  const selectedOfficers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users
      .filter((u) => {
        if (u.role === 'SUPER_ADMIN') return false;
        if (!includeInactive && !u.active) return false;
        if (selectedDivision !== 'ALL' && u.division !== selectedDivision) return false;
        if (q) {
          const match =
            u.fullName.toLowerCase().includes(q) ||
            u.employeeCode.toLowerCase().includes(q) ||
            (u.nic || '').toLowerCase().includes(q) ||
            u.designation.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  }, [users, includeInactive, selectedDivision, searchQuery]);

  const handleDownloadAllWord = async () => {
    if (selectedOfficers.length === 0) return;
    setExportingWord(true);
    try {
      const divTag =
        selectedDivision === 'ALL'
          ? 'All_Officers'
          : selectedDivision.replace(/[^a-zA-Z0-9_-]/g, '_');
      await downloadPodu190Docx(
        selectedOfficers,
        requests,
        selectedYear,
        `Matara_DS_Podu_190_${divTag}_${selectedYear}.docx`,
        lang
      );
    } finally {
      setExportingWord(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto podu-print-portal">
      <style media="print">{`@page { size: legal portrait; margin: 8mm 10mm; }`}</style>
      <div className="bg-white border border-slate-300 shadow-2xl rounded-2xl w-full max-w-6xl overflow-hidden my-6 podu-print-container">
        {/* Sticky Toolbar (hidden when printing PDF) */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[#1E3A5F]/10 text-[#1E3A5F]">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    සියලු නිලධාරීන්ගේ පොදු 190 එකවර බාගත කිරීම (Bulk General 190 — Word &amp; PDF)
                  </h3>
                  <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-slate-200/80 text-slate-700 rounded-md">
                    Legal 8.5&quot; × 14&quot;
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Generate and export the official Form 190 Leave Register for all selected officers in {selectedYear} (
                  <strong>{selectedOfficers.length}</strong> officer{selectedOfficers.length === 1 ? '' : 's'}).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingWord || selectedOfficers.length === 0}
                onClick={handleDownloadAllWord}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-950 bg-sky-100 hover:bg-sky-200 border border-sky-300 rounded-lg transition-colors disabled:opacity-50"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {exportingWord
                    ? 'Creating Word File...'
                    : `Download All Word (.docx · ${selectedOfficers.length})`}
                </span>
              </button>
              <button
                type="button"
                disabled={selectedOfficers.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] rounded-lg transition-colors disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print All / Save Multi-Page PDF</span>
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

          {/* Filter Strip */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/80 text-xs">
            <div className="flex items-center gap-1.5">
              <label htmlFor="bulk-podu-year" className="font-semibold text-slate-700">
                Year:
              </label>
              <select
                id="bulk-podu-year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-2.5 py-1.5 font-mono font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="bulk-podu-div" className="font-semibold text-slate-700">
                Division:
              </label>
              <select
                id="bulk-podu-div"
                value={selectedDivision}
                onChange={(e) => setSelectedDivision(e.target.value)}
                className="px-2.5 py-1.5 text-slate-900 bg-white border border-slate-300 rounded-lg max-w-xs"
              >
                <option value="ALL">All Divisions ({users.filter((u) => u.role !== 'SUPER_ADMIN').length})</option>
                {divisions.map((d) => (
                  <option key={d} value={d}>
                    {trText(d, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter by Name / Staff ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-slate-900 bg-white border border-slate-300 rounded-lg w-52"
              />
            </div>

            <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer ml-auto">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Include Inactive Staff</span>
            </label>
          </div>
        </div>

        {/* Multi-page Podu 190 Preview & Print Container */}
        <div className="bg-white">
          {selectedOfficers.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No officers match the current filter.
            </div>
          ) : (
            selectedOfficers.map((officer) => (
              <Podu190Sheet
                key={officer.id}
                officer={officer}
                requests={requests}
                year={selectedYear}
                rowsPerPage={PODU190_ROWS_PER_PAGE}
                isBulkPage
                lang={lang}
              />
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
