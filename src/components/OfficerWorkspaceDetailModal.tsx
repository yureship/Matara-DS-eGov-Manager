import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Search,
  ShieldCheck,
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

  // Filter records submitted by this officer in this section
  const officerRecords = records.filter(
    (r) => r.submittedByUid === officer.uid || (r.sectionId === sectionId && (r.submittedByName || '').includes(officer.displayName))
  );

  const filteredRecords = officerRecords.filter((r) => {
    if (!recordSearch.trim()) return true;
    const q = recordSearch.trim().toLowerCase();
    return (
      (r.titleOrName || '').toLowerCase().includes(q) ||
      (r.referenceNo || '').toLowerCase().includes(q) ||
      (r.nicOrRegNo || '').toLowerCase().includes(q) ||
      (r.remarks || '').toLowerCase().includes(q)
    );
  });

  const officerLogs = officerProgress.filter((p) => p.officerUid === officer.uid);
  const avgProgress =
    officerLogs.length > 0
      ? Math.round(officerLogs.reduce((acc, l) => acc + (l.progressPercent || 0), 0) / officerLogs.length)
      : officerRecords.length > 0 ? 100 : 0;

  const totalDone = officerLogs.reduce((acc, l) => acc + (l.completedCount || 0), 0);
  const totalTarget = officerLogs.reduce((acc, l) => acc + (l.targetCount || 0), 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-surface w-full max-w-4xl max-h-[90vh] rounded-3xl border border-emerald-500/30 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-cyan-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            {officer.photoURL ? (
              <img
                src={officer.photoURL}
                alt={officer.displayName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-2xl object-cover border-2 border-white/40 shadow-md"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
                <UserCheck className="w-6 h-6" />
              </div>
            )}
            <div>
              <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <span>{officer.displayName}</span>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-xs font-semibold">
                  {STAFF_ROLE_LABELS[officer.role]?.[lang] || officer.role}
                </span>
              </h3>
              <p className="text-xs text-emerald-200">
                {officer.designation} · {sectionLabel} {officer.nic ? `· NIC: ${officer.nic}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 text-slate-900 dark:text-slate-100">

          {/* Executive Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-1">
              <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                {t(lang, 'ඉදිරිපත් කළ වාර්තා', 'Submitted Records', 'சமர்ப்பிக்கப்பட்ட பதிவுகள்')}
              </p>
              <p className="text-2xl font-extrabold font-mono-tabular text-emerald-950 dark:text-emerald-50">
                {officerRecords.length}
              </p>
            </div>
            <div className="rounded-2xl p-4 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 space-y-1">
              <p className="text-[11px] font-bold text-teal-800 dark:text-teal-300">
                {t(lang, 'සාමාන්‍ය ප්‍රගතිය', 'Average Progress', 'சராசரி முன்னேற்றம்')}
              </p>
              <p className="text-2xl font-extrabold font-mono-tabular text-teal-950 dark:text-teal-50">
                {avgProgress}%
              </p>
            </div>
            <div className="rounded-2xl p-4 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 space-y-1">
              <p className="text-[11px] font-bold text-sky-800 dark:text-sky-300">
                {t(lang, 'ඉලක්ක / කළ', 'Done / Target', 'முடிந்தது / இலக்கு')}
              </p>
              <p className="text-2xl font-extrabold font-mono-tabular text-sky-950 dark:text-sky-50">
                {totalDone}/{totalTarget}
              </p>
            </div>
            <div className="rounded-2xl p-4 bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 space-y-1">
              <p className="text-[11px] font-bold text-purple-800 dark:text-purple-300">
                {t(lang, 'ප්‍රගති සටහන්', 'Progress Logs', 'முன்னேற்றப் பதிவுகள்')}
              </p>
              <p className="text-2xl font-extrabold font-mono-tabular text-purple-950 dark:text-purple-50">
                {officerLogs.length}
              </p>
            </div>
          </div>

          {/* Assigned Subjects & Sub-sections Breakdown */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>{t(lang, 'පවරා ඇති විෂයයන් හා උප කොටස්', 'Assigned Subjects & Sub-Sections', 'ஒதுக்கப்பட்ட விடயங்கள்')}</span>
            </h4>
            <div className="flex flex-wrap gap-2">
              {(officer.customOfficerSubjects && officer.customOfficerSubjects.length > 0) ? (
                officer.customOfficerSubjects.map((sub, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 text-xs font-semibold border border-emerald-300 dark:border-emerald-700"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                    {sub}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500 italic">
                  {t(lang, 'විෂය සටහන් විශේෂිතව පවරා නැත (අංශ වගකීම් යටතේ)', 'No custom subjects specifically tagged', 'குறிப்பிட்ட விடயங்கள் இல்லை')}
                </span>
              )}
              {officer.assignedSubSections && officer.assignedSubSections.map((subId) => (
                <span
                  key={subId}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-100 dark:bg-cyan-900/60 text-cyan-900 dark:text-cyan-100 text-xs font-semibold border border-cyan-300 dark:border-cyan-700"
                >
                  <FileText className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-300" />
                  {subId}
                </span>
              ))}
            </div>
          </div>

          {/* Officer Records List */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-50 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>{t(lang, `මෙම නිලධාරියාගේ වාර්තා (${officerRecords.length})`, `Officer Records (${officerRecords.length})`, 'உத்தியோகத்தரின் பதிவுகள்')}</span>
              </h4>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={recordSearch}
                  onChange={(e) => setRecordSearch(e.target.value)}
                  placeholder={t(lang, 'වාර්තා සෙවීම...', 'Search records...', 'பதிவுகளைத் தேடுக...')}
                  className="w-full glass-input pl-8 pr-3 py-1.5 rounded-xl text-xs"
                />
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-6 text-center">
                {t(lang, 'මෙම නිලධාරියා විසින් තවමත් වාර්තා ඇතුළත් කර නැත.', 'No records submitted by this officer yet.', 'பதிவுகள் எதுவும் இல்லை.')}
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">{t(lang, 'යොමු අංකය', 'Ref No', 'இல.')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'මාතෘකාව / නම', 'Title / Name', 'தலைப்பு')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'NIC / අංකය', 'NIC / Reg', 'NIC')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'දිනය', 'Date', 'திகதி')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-2.5 px-3 font-mono-tabular">{r.referenceNo || '—'}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{r.titleOrName}</td>
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-600 dark:text-slate-300">{r.nicOrRegNo || '—'}</td>
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-600 dark:text-slate-300">{r.recordDate}</td>
                        <td className="py-2.5 px-3 capitalize font-semibold text-emerald-700 dark:text-emerald-300">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end">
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
};
