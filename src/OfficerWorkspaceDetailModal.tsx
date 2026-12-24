import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  OfficerProgress,
  StaffMember,
  SubjectRecord,
  WorkspaceSectionId,
} from '../types';
import { STAFF_ROLE_LABELS } from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';

interface OfficerWorkspaceDetailModalProps {
  officer: StaffMember;
  sectionId: WorkspaceSectionId;
  sectionLabel: string;
  records: SubjectRecord[];
  officerProgress?: OfficerProgress[];
  lang: AppLanguage;
  onClose: () => void;
}

export const OfficerWorkspaceDetailModal: React.FC<OfficerWorkspaceDetailModalProps> = ({
  officer,
  sectionId,
  sectionLabel,
  records,
  officerProgress = [],
  lang,
  onClose,
}) => {
  const [recordSearch, setRecordSearch] = useState('');
  const [activeSubFilter, setActiveSubFilter] = useState<string>('ALL');
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const officerRecords = useMemo(() => {
    const normName = (officer.displayName || '').trim().toLowerCase();
    return records.filter(
      (r) =>
        r.submittedByUid === officer.uid ||
        (r.sectionId === sectionId &&
          normName.length > 0 &&
          (r.submittedByName || '').trim().toLowerCase().includes(normName))
    );
  }, [records, officer.uid, officer.displayName, sectionId]);

  const distinctRecordSubSections = useMemo(() => {
    const set = new Set<string>();
    (officer.assignedSubSections || []).forEach((s) => {
      if (s && s !== 'main') set.add(s);
    });
    officerRecords.forEach((r) => {
      if (r.subSectionId && r.subSectionId !== 'main') set.add(r.subSectionId);
    });
    return Array.from(set);
  }, [officer.assignedSubSections, officerRecords]);

  const filteredRecords = useMemo(() => {
    return officerRecords.filter((r) => {
      if (activeSubFilter !== 'ALL') {
        const subMatch = (r.subSectionId || '') === activeSubFilter;
        const textMatch =
          (r.titleOrName || '').toLowerCase().includes(activeSubFilter.toLowerCase()) ||
          (r.remarks || '').toLowerCase().includes(activeSubFilter.toLowerCase());
        if (!subMatch && !textMatch) return false;
      }
      if (!recordSearch.trim()) return true;
      const q = recordSearch.trim().toLowerCase();
      return (
        (r.titleOrName || '').toLowerCase().includes(q) ||
        (r.referenceNo || '').toLowerCase().includes(q) ||
        (r.nicOrRegNo || '').toLowerCase().includes(q) ||
        (r.gnDivision || '').toLowerCase().includes(q) ||
        (r.remarks || '').toLowerCase().includes(q)
      );
    });
  }, [officerRecords, activeSubFilter, recordSearch]);

  const officerLogs = useMemo(
    () => officerProgress.filter((p) => p.officerUid === officer.uid),
    [officerProgress, officer.uid]
  );

  const avgProgress =
    officerLogs.length > 0
      ? Math.round(
          officerLogs.reduce((acc, l) => acc + (l.progressPercent || 0), 0) / officerLogs.length
        )
      : officerRecords.length > 0
        ? 100
        : 0;

  const totalDone = officerLogs.reduce((acc, l) => acc + (l.completedCount || 0), 0);
  const totalTarget = officerLogs.reduce((acc, l) => acc + (l.targetCount || 0), 0);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-white dark:bg-slate-900 border border-emerald-500/35 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-cyan-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {officer.photoURL ? (
              <img
                src={officer.photoURL}
                alt={officer.displayName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-cover border-2 border-white/40 shadow-md shrink-0"
              />
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-white shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm sm:text-lg font-bold flex flex-wrap items-center gap-2">
                <span className="truncate">{officer.displayName}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] sm:text-xs font-semibold">
                  {STAFF_ROLE_LABELS[officer.role]?.[lang] || officer.role}
                </span>
              </h3>
              <p className="text-[11px] sm:text-xs text-emerald-100 truncate">
                {officer.designation} · {sectionLabel} {officer.nic ? `· NIC: ${officer.nic}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1 text-slate-900 dark:text-slate-100">
          {/* Executive Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="rounded-2xl p-3 sm:p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-0.5">
              <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                {t(lang, 'ඉදිරිපත් කළ වාර්තා', 'Submitted Records', 'சமர்ப்பிக்கப்பட்ட பதிவுகள்')}
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-emerald-950 dark:text-emerald-50">
                {officerRecords.length}
              </p>
            </div>
            <div className="rounded-2xl p-3 sm:p-4 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 space-y-0.5">
              <p className="text-[11px] font-bold text-teal-800 dark:text-teal-300">
                {t(lang, 'සාමාන්‍ය ප්‍රගතිය', 'Average Progress', 'சராசரி முன்னேற்றம்')}
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-teal-950 dark:text-teal-50">
                {avgProgress}%
              </p>
            </div>
            <div className="rounded-2xl p-3 sm:p-4 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 space-y-0.5">
              <p className="text-[11px] font-bold text-sky-800 dark:text-sky-300">
                {t(lang, 'ඉලක්ක / කළ', 'Done / Target', 'முடிந்தது / இலக்கு')}
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-sky-950 dark:text-sky-50">
                {totalDone}/{totalTarget}
              </p>
            </div>
            <div className="rounded-2xl p-3 sm:p-4 bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 space-y-0.5">
              <p className="text-[11px] font-bold text-purple-800 dark:text-purple-300">
                {t(lang, 'ප්‍රගති සටහන්', 'Progress Logs', 'முன்னேற்றப் பதிவுகள்')}
              </p>
              <p className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-purple-950 dark:text-purple-50">
                {officerLogs.length}
              </p>
            </div>
          </div>

          {/* Assigned Subjects (separate section) */}
          <div className="rounded-2xl p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <h4 className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>
                {t(
                  lang,
                  `පවරා ඇති විෂයයන් (${(officer.customOfficerSubjects || []).length})`,
                  `Assigned Subjects (${(officer.customOfficerSubjects || []).length})`,
                  'ஒதுக்கப்பட்ட விடயங்கள்'
                )}
              </span>
            </h4>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveSubFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  activeSubFilter === 'ALL'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                }`}
              >
                {t(lang, `සියල්ල (${officerRecords.length})`, `All (${officerRecords.length})`, `அனைத்தும் (${officerRecords.length})`)}
              </button>
              {(officer.customOfficerSubjects || []).length > 0 ? (
                (officer.customOfficerSubjects || []).map((sub, idx) => (
                  <button
                    type="button"
                    key={`sub-${idx}`}
                    onClick={() => setActiveSubFilter((prev) => (prev === sub ? 'ALL' : sub))}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      activeSubFilter === sub
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-emerald-100/80 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-100 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-200/80'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {sub}
                  </button>
                ))
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400 italic self-center">
                  {t(
                    lang,
                    'විශේෂිත විෂය සටහන් තවම පවරා නැත.',
                    'No custom subjects tagged yet.',
                    'குறிப்பிட்ட விடயங்கள் இல்லை.'
                  )}
                </span>
              )}
            </div>

            {/* Sub-Sections (separate row) */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
              <h4 className="text-xs sm:text-sm font-bold text-cyan-950 dark:text-cyan-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
                <span>
                  {t(
                    lang,
                    `උප කොටස් (${distinctRecordSubSections.length})`,
                    `Sub-Sections (${distinctRecordSubSections.length})`,
                    'துணைப் பிரிவுகள்'
                  )}
                </span>
              </h4>
              <div className="flex flex-wrap gap-2">
                {distinctRecordSubSections.length > 0 ? (
                  distinctRecordSubSections.map((subId) => {
                    const cnt = officerRecords.filter((r) => r.subSectionId === subId).length;
                    return (
                      <button
                        type="button"
                        key={subId}
                        onClick={() => setActiveSubFilter((prev) => (prev === subId ? 'ALL' : subId))}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          activeSubFilter === subId
                            ? 'bg-cyan-700 text-white border-cyan-700'
                            : 'bg-cyan-100/80 dark:bg-cyan-900/50 text-cyan-900 dark:text-cyan-100 border-cyan-300 dark:border-cyan-700 hover:bg-cyan-200/80'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{subId}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-white/70 dark:bg-slate-900/70 text-[10px] font-bold">
                          {cnt}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400 italic">
                    {t(
                      lang,
                      'මෙම අංශයට පවරා ඇති වෙනම උප කොටස් නැත.',
                      'No separate sub-sections assigned.',
                      'தனித் துணைப் பிரிவுகள் இல்லை.'
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Progress Logs Preview */}
          {officerLogs.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs sm:text-sm font-bold text-purple-950 dark:text-purple-100">
                {t(lang, `ප්‍රගති සටහන් (${officerLogs.length})`, `Progress Logs (${officerLogs.length})`, 'முன்னேற்றப் பதிவுகள்')}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {officerLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl p-3 bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white truncate">{log.taskTitle}</span>
                      <span className="font-mono-tabular font-extrabold text-purple-700 dark:text-purple-300 shrink-0">
                        {log.progressPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-purple-900/15 overflow-hidden">
                      <div className="h-full bg-purple-600 rounded-full" style={{ width: `${log.progressPercent}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {log.completedCount}/{log.targetCount} · {log.recordDate || ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Officer Records List */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h4 className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>
                  {t(
                    lang,
                    `මෙම නිලධාරියාගේ වාර්තා (${filteredRecords.length})`,
                    `Officer Records (${filteredRecords.length})`,
                    'உத்தியோகத்தரின் பதிவுகள்'
                  )}
                </span>
              </h4>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={recordSearch}
                  onChange={(e) => setRecordSearch(e.target.value)}
                  placeholder={t(lang, 'වාර්තා සෙවීම...', 'Search records...', 'பதிவுகளைத் தேடுக...')}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 italic py-6 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                {t(
                  lang,
                  'තෝරාගත් විෂයයට/පෙරහනට අදාළ වාර්තා තවමත් ඇතුළත් කර නැත.',
                  'No records submitted for the selected filter yet.',
                  'பதிவுகள் எதுவும் இல்லை.'
                )}
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map((r) => {
                  const isExpanded = expandedRecordId === r.id;
                  return (
                    <div key={r.id} className="bg-white dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => setExpandedRecordId((prev) => (prev === r.id ? null : r.id))}
                        className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {r.titleOrName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {r.referenceNo || '—'} · {r.nicOrRegNo || '—'} · {r.recordDate || ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 capitalize">
                            {r.status}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                      </button>
                      {isExpanded && (
                        <div className="px-4 pb-3 pt-1 bg-slate-50 dark:bg-slate-800/40 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-slate-100 dark:border-slate-800">
                          <div>
                            <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                              {t(lang, 'උප කොටස', 'Sub-Section', 'துணைப் பிரிவு')}
                            </span>
                            <span className="font-semibold">{r.subSectionId || 'main'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                              {t(lang, 'ග්‍රාම නිලධාරී වසම', 'GN Division', 'GN பிரிவு')}
                            </span>
                            <span className="font-semibold">{r.gnDivision || '—'}</span>
                          </div>
                          {r.remarks && (
                            <div className="sm:col-span-2">
                              <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                                {t(lang, 'සටහන්', 'Remarks', 'குறிப்புகள்')}
                              </span>
                              <span>{r.remarks}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            {t(lang, 'වසන්න', 'Close', 'மூடு')}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
