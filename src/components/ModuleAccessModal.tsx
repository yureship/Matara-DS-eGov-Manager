import React, { useMemo, useState } from 'react';
import { Check, Search, ShieldCheck, X } from 'lucide-react';
import { AppLanguage, StaffMember } from '../types';
import { ADMIN_REPORT_CHAPTERS_16 } from '../utils/dsGovernanceTemplates';
import { DS_BRANCH_AND_SOCIAL_OPTIONS, isExecutiveRole, STAFF_ROLE_LABELS } from '../utils/sriLankaUtils';
import { INVENTORY_CATEGORY_CATALOG } from '../utils/officeOpsCatalog';
import { t } from '../utils/i18n';
import { StaffUpdatePayload } from './BranchAccessManager';

export type ModuleAccessScope =
  | 'resource_profile'
  | 'hr_plan'
  | 'admin_report'
  | 'office_ops'
  | 'post_mail'
  | 'planning_general'
  | 'connected_apps';

interface ModuleAccessModalProps {
  open: boolean;
  onClose: () => void;
  scope: ModuleAccessScope;
  moduleTitle: string;
  staffMembers: StaffMember[];
  lang: AppLanguage;
  onUpdateStaff: (
    uid: string,
    updates: StaffUpdatePayload & { adminReportChapters?: string[]; hrPlanBranches?: string[] }
  ) => Promise<void>;
}

export const ModuleAccessModal: React.FC<ModuleAccessModalProps> = ({
  open,
  onClose,
  scope,
  moduleTitle,
  staffMembers,
  lang,
  onUpdateStaff,
}) => {
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffMembers
      .filter((s) => s.status === 'active')
      .filter(
        (s) =>
          !q ||
          (s.displayName || '').toLowerCase().includes(q) ||
          (s.nic || '').toLowerCase().includes(q) ||
          (s.designation || '').toLowerCase().includes(q) ||
          (s.staffDivision || '').toLowerCase().includes(q)
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [staffMembers, search]);

  if (!open) return null;

  const toggleFlag = async (
    staff: StaffMember,
    key:
      | 'canEditResourceProfile'
      | 'canEditHrPlan'
      | 'canCompileAdminReport'
      | 'canManageOfficeOps'
      | 'canEnterPostMail'
      | 'canHandleMaintenancePayments'
      | 'canApproveMaintenancePayments'
      | 'canExportData'
      | 'canDeleteBeneficiary'
  ) => {
    setBusyUid(staff.uid);
    try {
      await onUpdateStaff(staff.uid, { [key]: !staff[key] });
    } finally {
      setBusyUid(null);
    }
  };

  const toggleMaintenanceCat = async (staff: StaffMember, cat: string) => {
    setBusyUid(staff.uid);
    try {
      const current = Array.isArray(staff.maintenanceCategories) ? staff.maintenanceCategories : [];
      const next = current.includes(cat) ? current.filter((c) => c !== cat) : [...current, cat];
      await onUpdateStaff(staff.uid, { maintenanceCategories: next });
    } finally {
      setBusyUid(null);
    }
  };

  const toggleHrBranch = async (staff: StaffMember, branchKey: string) => {
    setBusyUid(staff.uid);
    try {
      const current = Array.isArray(staff.hrPlanBranches) ? staff.hrPlanBranches : [];
      const next = current.includes(branchKey)
        ? current.filter((b) => b !== branchKey)
        : [...current, branchKey];
      const keepHrFlag =
        next.length > 0 || staff.role === 'section_head' || staff.role === 'branch_staff_officer';
      await onUpdateStaff(staff.uid, {
        hrPlanBranches: next,
        canEditHrPlan: keepHrFlag,
      });
    } finally {
      setBusyUid(null);
    }
  };

  const toggleReportChapter = async (staff: StaffMember, chapNo: string) => {
    setBusyUid(staff.uid);
    try {
      const current = Array.isArray(staff.adminReportChapters) ? staff.adminReportChapters : [];
      const next = current.includes(chapNo)
        ? current.filter((c) => c !== chapNo)
        : [...current, chapNo];
      await onUpdateStaff(staff.uid, { adminReportChapters: next });
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 no-print">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-purple-50 dark:bg-purple-950/40">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-700 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                {t(lang, 'නිලධාරී ප්‍රවේශ පාලනය (Access Control)', 'Module Officer Access Control', 'அணுகல் கட்டுப்பாடு')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{moduleTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'NIC, නම, තනතුර හෝ අංශය සොයන්න...', 'Search NIC, name, designation, or division...', 'தேடுக...')}
              className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
            />
          </div>
          {scope === 'hr_plan' && (
            <p className="mt-2 text-[11px] font-medium text-purple-900 dark:text-purple-200">
              {t(
                lang,
                'මානව සම්පත් සැලැස්ම සඳහා එක් එක් අංශය වෙනුවෙන් නිලධාරීන් එක් අයෙකු හෝ කිහිප දෙනෙකු නම් කරන්න.',
                'Nominate 1 or more officers per branch for HR Plan updates.',
                'மனிதவளத் திட்டத்திற்கு ஒவ்வொரு பிரிவிற்கும் 1 அல்லது அதற்கு மேற்பட்ட உத்தியோகத்தர்களை நியமிக்கவும்.'
              )}
            </p>
          )}
          {scope === 'office_ops' && (
            <p className="mt-2 text-[11px] font-medium text-sky-900 dark:text-sky-200">
              {t(
                lang,
                'තැපැල් ලිපි ඇතුළත් කිරීම සහ අංශ වෙත යොමු කිරීම සඳහා "තැපැල් ඇතුළත් නිලධාරී" ලබා දෙන්න.',
                'Enable "Post Entry Officer" for the subject officer who logs incoming/outgoing mail and routes it to branches.',
                'தபால் பதிவு செய்து பிரிவுகளுக்கு அனுப்ப "தபால் பதிவு அதிகாரி" அனுமதி வழங்கவும்.'
              )}
            </p>
          )}
          {scope === 'post_mail' && (
            <div className="mt-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-3 py-2 text-[11px] font-medium text-indigo-950 dark:text-indigo-200 space-y-0.5">
              <p>
                {t(
                  lang,
                  '• "තැපැල් ඇතුළත් නිලධාරී" (Post Entry): නව ලිපි ඇතුළත් කිරීම, Scan කිරීම, සංස්කරණය සහ අංශ/නිලධාරීන් වෙත යොමු කිරීම.',
                  '• "Post Entry Officer": Register/scan incoming & outgoing mail, edit records, and route letters to branches/officers.',
                  '• "தபால் பதிவு அதிகாரி": கடிதங்களைப் பதிவு செய்தல், ஸ்கேன் செய்தல் மற்றும் பிரிவுகளுக்கு அனுப்புதல்.'
                )}
              </p>
              <p className="text-[10px] text-indigo-800 dark:text-indigo-300">
                {t(
                  lang,
                  '• විධායක නිලධාරීන් (DS/ADS/AO) සහ අංශ ප්‍රධානීන්ට සියලු ලිපි පෙනෙන අතර, අනෙක් නිලධාරීන්ට තමන් වෙත හෝ තම අංශයට යොමු කළ ලිපි පමණක් දිස්වේ.',
                  '• Executive Officers (DS/ADS/AO) & Branch Heads automatically oversee all letters; other officers see only mail routed to them or their branch.',
                  '• நிர்வாகிகள் மற்றும் பிரிவுத் தலைவர்கள் அனைத்து கடிதங்களையும் பார்வையிடலாம்; பிற அதிகாரிகள் தங்களுக்கு அனுப்பப்பட்ட கடிதங்களை மட்டுமே பார்க்க முடியும்.'
                )}
              </p>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {filteredStaff.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {t(lang, 'සක්‍රීය නිලධාරීන් හමු නොවීය.', 'No active officers found.', 'உத்தியோகத்தர்கள் இல்லை.')}
            </p>
          ) : (
            filteredStaff.map((staff) => {
              const isExec = isExecutiveRole(staff.role);
              const isBusy = busyUid === staff.uid;
              const chapters = Array.isArray(staff.adminReportChapters) ? staff.adminReportChapters : [];
              const hrBranches = Array.isArray(staff.hrPlanBranches) ? staff.hrPlanBranches : [];
              const isExp = expandedUid === staff.uid;

              return (
                <div
                  key={staff.uid}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-950 dark:text-white truncate">{staff.displayName}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {staff.designation} · {staff.staffDivision || STAFF_ROLE_LABELS[staff.role]?.[lang]}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isExec ? (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 text-[10px] font-bold">
                          {t(lang, 'විධායක පූර්ණ ප්‍රවේශය', 'Executive Full Access', 'முழு அணுகல்')}
                        </span>
                      ) : scope === 'resource_profile' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => toggleFlag(staff, 'canEditResourceProfile')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            staff.canEditResourceProfile
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {staff.canEditResourceProfile && <Check className="w-3 h-3" />}
                          <span>
                            {staff.canEditResourceProfile
                              ? t(lang, 'සංස්කරණ ප්‍රවේශය ඇත', 'Can Edit', 'திருத்தலாம்')
                              : t(lang, '+ ප්‍රවේශය දෙන්න', '+ Grant Edit', '+ அணுகல்')}
                          </span>
                        </button>
                      ) : scope === 'hr_plan' ? (
                        <>
                          {(staff.role === 'section_head' || staff.role === 'branch_staff_officer') && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100 text-[10px] font-bold">
                              {STAFF_ROLE_LABELS[staff.role]?.[lang]}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleFlag(staff, 'canEditHrPlan')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              staff.canEditHrPlan || hrBranches.length > 0
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {(staff.canEditHrPlan || hrBranches.length > 0) && <Check className="w-3 h-3" />}
                            <span>
                              {t(lang, 'HR සංස්කරණය', 'HR Edit', 'HR திருத்தம்')}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedUid(isExp ? null : staff.uid)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              hrBranches.length > 0
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-amber-100 dark:bg-amber-900/50 text-amber-950 dark:text-amber-100 border-amber-300 dark:border-amber-700'
                            }`}
                          >
                            {t(lang, `අංශ නම් කරන්න (${hrBranches.length})`, `Branches (${hrBranches.length})`, `பிரிவுகள் (${hrBranches.length})`)}
                          </button>
                        </>
                      ) : scope === 'post_mail' ? (
                        <>
                          {(staff.role === 'section_head' ||
                            staff.role === 'branch_staff_officer' ||
                            staff.role === 'records_officer') && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/50 text-sky-900 dark:text-sky-100 text-[10px] font-bold">
                              {STAFF_ROLE_LABELS[staff.role]?.[lang]}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleFlag(staff, 'canEnterPostMail')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              staff.canEnterPostMail
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {staff.canEnterPostMail && <Check className="w-3 h-3" />}
                            <span>
                              {staff.canEnterPostMail
                                ? t(lang, 'තැපැල් ඇතුළත් නිලධාරී', 'Post Entry Officer', 'தபால் பதிவு அதிகாரி')
                                : t(lang, '+ තැපැල් ඇතුළත් කිරීම', '+ Post Entry', '+ தபால் பதிவு')}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleFlag(staff, 'canManageOfficeOps')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              staff.canManageOfficeOps
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {staff.canManageOfficeOps && <Check className="w-3 h-3" />}
                            <span>
                              {staff.canManageOfficeOps
                                ? t(lang, 'පූර්ණ Office Ops ඇත', 'Full Office Ops', 'முழு Office Ops')
                                : t(lang, '+ Office Ops', '+ Office Ops', '+ அணுகல்')}
                            </span>
                          </button>
                        </>
                      ) : scope === 'office_ops' || scope === 'connected_apps' ? (
                        <>
                          {scope === 'office_ops' &&
                            (staff.role === 'section_head' ||
                              staff.role === 'branch_staff_officer' ||
                              staff.role === 'records_officer') && (
                              <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/50 text-sky-900 dark:text-sky-100 text-[10px] font-bold">
                                {STAFF_ROLE_LABELS[staff.role]?.[lang]}
                              </span>
                            )}
                          {scope === 'office_ops' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => toggleFlag(staff, 'canEnterPostMail')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                  staff.canEnterPostMail
                                    ? 'bg-sky-700 text-white border-sky-700'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {staff.canEnterPostMail && <Check className="w-3 h-3" />}
                                <span>
                                  {staff.canEnterPostMail
                                    ? t(lang, 'තැපැල් ඇතුළත් නිලධාරී', 'Post Entry Officer', 'தபால் பதிவு அதிகாரி')
                                    : t(lang, '+ තැපැල් ඇතුළත් කිරීම', '+ Post Entry', '+ தபால் பதிவு')}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => toggleFlag(staff, 'canHandleMaintenancePayments')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                  staff.canHandleMaintenancePayments
                                    ? 'bg-purple-700 text-white border-purple-700'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {staff.canHandleMaintenancePayments && <Check className="w-3 h-3" />}
                                <span>{t(lang, 'නඩත්තු ගෙවීම්', 'Maint. Pay', 'கொடுப்பனவு')}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => toggleFlag(staff, 'canApproveMaintenancePayments')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                  staff.canApproveMaintenancePayments
                                    ? 'bg-teal-700 text-white border-teal-700'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {staff.canApproveMaintenancePayments && <Check className="w-3 h-3" />}
                                <span>{t(lang, 'ගණකාධිකාරී අනුමැතිය', 'Accountant', 'கணக்காளர்')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedUid(isExp ? null : staff.uid)}
                                className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 text-indigo-950 dark:text-indigo-100 border border-indigo-300 dark:border-indigo-700 text-[11px] font-bold cursor-pointer"
                              >
                                {t(
                                  lang,
                                  `නඩත්තු වර්ග (${(staff.maintenanceCategories || []).length})`,
                                  `Maint. Cat (${(staff.maintenanceCategories || []).length})`,
                                  `வகை (${(staff.maintenanceCategories || []).length})`
                                )}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleFlag(staff, 'canManageOfficeOps')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              staff.canManageOfficeOps
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {staff.canManageOfficeOps && <Check className="w-3 h-3" />}
                            <span>
                              {staff.canManageOfficeOps
                                ? t(lang, 'Office Ops ප්‍රවේශය ඇත', 'Office Ops Access', 'அணுகல் உள்ளது')
                                : t(lang, '+ Office Ops', '+ Office Ops', '+ அணுகல்')}
                            </span>
                          </button>
                        </>
                      ) : scope === 'admin_report' ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleFlag(staff, 'canCompileAdminReport')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              staff.canCompileAdminReport
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {staff.canCompileAdminReport && <Check className="w-3 h-3" />}
                            <span>{t(lang, 'සම්පූර්ණ වාර්තා සම්පාදක', 'Full Compiler', 'முழு தொகுப்பாளர்')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedUid(isExp ? null : staff.uid)}
                            className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-700 text-[11px] font-bold cursor-pointer"
                          >
                            {t(lang, `පරිච්ඡේද (${chapters.length})`, `Chapters (${chapters.length})`, `அத்தியாயம் (${chapters.length})`)}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleFlag(staff, 'canExportData')}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                              staff.canExportData
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300'
                            }`}
                          >
                            {t(lang, 'Print / Excel', 'Export', 'ஏற்றுமதி')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleFlag(staff, 'canDeleteBeneficiary')}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                              staff.canDeleteBeneficiary
                                ? 'bg-rose-700 text-white border-rose-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300'
                            }`}
                          >
                            {t(lang, 'මකන්න (Delete)', 'Delete', 'நீக்கு')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {scope === 'hr_plan' && !isExec && isExp && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-purple-800 dark:text-purple-200">
                        {t(lang, 'HR සැලැස්ම සඳහා නම් කරන අංශ (1 හෝ වැඩි ගණනක්)', 'Nominated Branch(es) for HR Plan', 'HR திட்டப் பிரிவுகள்')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {DS_BRANCH_AND_SOCIAL_OPTIONS.map((opt) => {
                          const on = hrBranches.includes(opt.key);
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => toggleHrBranch(staff, opt.key)}
                              className={`px-2.5 py-1 rounded-md text-[10px] font-semibold border cursor-pointer ${
                                on
                                  ? 'bg-purple-700 text-white border-purple-700'
                                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {on ? '✓ ' : '+ '}
                              {lang === 'si' ? opt.labelSi : opt.labelEn}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {scope === 'office_ops' && !isExec && isExp && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5">
                      {INVENTORY_CATEGORY_CATALOG.map((cat) => {
                        const on = (staff.maintenanceCategories || []).includes(cat.value);
                        return (
                          <button
                            key={cat.value}
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleMaintenanceCat(staff, cat.value)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                              on
                                ? 'bg-indigo-700 text-white border-indigo-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {on ? '✓ ' : '+ '}
                            {cat[lang]}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {scope === 'admin_report' && !isExec && isExp && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5">
                      {ADMIN_REPORT_CHAPTERS_16.map((ch) => {
                        const on = chapters.includes(ch.chapterNo);
                        return (
                          <button
                            key={ch.chapterNo}
                            type="button"
                            disabled={isBusy}
                            onClick={() => toggleReportChapter(staff, ch.chapterNo)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                              on
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {ch.chapterNo}. {lang === 'si' ? ch.titleSi : ch.titleEn}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
