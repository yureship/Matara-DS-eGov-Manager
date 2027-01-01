import React, { useState } from 'react';
import {
  Camera,
  Check,
  FolderPlus,
  KeyRound,
  Layers,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { AppLanguage, BranchId, SectionId, StaffMember, StaffRole, StaffStatus } from '../types';
import { StaffUpdatePayload } from './BranchAccessManager';
import {
  ALL_BRANCH_IDS,
  ALL_SECTION_IDS,
  DS_BRANCHES_8,
  DS_DIVISIONS,
  isExecutiveRole,
  isSyntheticNicEmail,
  normalizeNic,
  SERVICE_SECTIONS_16,
  STAFF_ROLE_LABELS,
} from '../utils/sriLankaUtils';
import { ADMIN_REPORT_CHAPTERS_16 } from '../utils/dsGovernanceTemplates';
import { INVENTORY_CATEGORY_CATALOG } from '../utils/officeOpsCatalog';
import { compressProfileImageToDataUrl } from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';

interface OfficerAccessEditModalProps {
  officer: StaffMember;
  currentUserUid?: string;
  lang: AppLanguage;
  onClose: () => void;
  onSave: (
    uid: string,
    updates: StaffUpdatePayload & { adminReportChapters?: string[] }
  ) => Promise<void>;
}

export const OfficerAccessEditModal: React.FC<OfficerAccessEditModalProps> = ({
  officer,
  currentUserUid,
  lang,
  onClose,
  onSave,
}) => {
  const isSelf = Boolean(currentUserUid && officer.uid === currentUserUid);

  const [displayName, setDisplayName] = useState(officer.displayName || '');
  const [nic, setNic] = useState(officer.nic || '');
  const [designation, setDesignation] = useState(officer.designation || '');
  const [staffDivision, setStaffDivision] = useState(officer.staffDivision || '');
  const [email, setEmail] = useState(officer.email || '');
  const [photoURL, setPhotoURL] = useState(officer.photoURL || '');
  const [role, setRole] = useState<StaffRole>(officer.role || 'subject_officer');
  const [status, setStatus] = useState<StaffStatus>(officer.status || 'active');
  const [assignedBranches, setAssignedBranches] = useState<BranchId[]>([
    ...(officer.assignedBranches || []),
  ]);
  const [assignedSections, setAssignedSections] = useState<SectionId[]>([
    ...(officer.assignedSections || []),
  ]);
  const [customSubjects, setCustomSubjects] = useState<string[]>([
    ...(officer.customOfficerSubjects || []),
  ]);
  const [newCustomSubject, setNewCustomSubject] = useState('');
  const [adminReportChapters, setAdminReportChapters] = useState<string[]>([
    ...(officer.adminReportChapters || []),
  ]);
  const [hrPlanBranches] = useState<string[]>([
    ...(officer.hrPlanBranches || []),
  ]);

  // Permission flags
  const [canCreateBeneficiary, setCanCreateBeneficiary] = useState(Boolean(officer.canCreateBeneficiary));
  const [canEditBeneficiary, setCanEditBeneficiary] = useState(Boolean(officer.canEditBeneficiary));
  const [canDeleteBeneficiary, setCanDeleteBeneficiary] = useState(Boolean(officer.canDeleteBeneficiary));
  const [canManageWelfare, setCanManageWelfare] = useState(Boolean(officer.canManageWelfare));
  const [canSyncSheets, setCanSyncSheets] = useState(Boolean(officer.canSyncSheets));
  const [canExportData, setCanExportData] = useState(Boolean(officer.canExportData));
  const [canEditResourceProfile, setCanEditResourceProfile] = useState(Boolean(officer.canEditResourceProfile));
  const [canCompileAdminReport, setCanCompileAdminReport] = useState(Boolean(officer.canCompileAdminReport));
  const [canEditHrPlan, setCanEditHrPlan] = useState(Boolean(officer.canEditHrPlan));
  const [canManageOfficeOps, setCanManageOfficeOps] = useState(Boolean(officer.canManageOfficeOps));
  const [canEnterPostMail, setCanEnterPostMail] = useState(Boolean(officer.canEnterPostMail));
  const [canHandleMaintenancePayments, setCanHandleMaintenancePayments] = useState(
    Boolean(officer.canHandleMaintenancePayments)
  );
  const [canApproveMaintenancePayments, setCanApproveMaintenancePayments] = useState(
    Boolean(officer.canApproveMaintenancePayments)
  );
  const [canManageTraining, setCanManageTraining] = useState(
    Boolean(officer.canManageTraining)
  );
  const [maintenanceCategories, setMaintenanceCategories] = useState<string[]>([
    ...(officer.maintenanceCategories || []),
  ]);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const toggleBranch = (bId: BranchId) => {
    setAssignedBranches((prev) =>
      prev.includes(bId) ? prev.filter((b) => b !== bId) : [...prev, bId]
    );
  };

  const toggleSection = (sId: SectionId) => {
    setAssignedSections((prev) =>
      prev.includes(sId) ? prev.filter((s) => s !== sId) : [...prev, sId]
    );
  };

  const toggleChapter = (chNo: string) => {
    setAdminReportChapters((prev) =>
      prev.includes(chNo) ? prev.filter((c) => c !== chNo) : [...prev, chNo].slice(0, 16)
    );
  };

  const handlePhotoUpload = async (file: File) => {
    try {
      const compressed = await compressProfileImageToDataUrl(file);
      setPhotoURL(compressed);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to process photo.',
      });
    }
  };

  const handleAddCustomSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCustomSubject.trim();
    if (!val) return;
    if (customSubjects.includes(val)) {
      setNewCustomSubject('');
      return;
    }
    setCustomSubjects((prev) => [...prev, val]);
    setNewCustomSubject('');
  };

  const handleRemoveCustomSubject = (sub: string) => {
    setCustomSubjects((prev) => prev.filter((s) => s !== sub));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const cleanName = displayName.trim();
      const cleanDesig = designation.trim();
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanName || !cleanDesig) {
        throw new Error(
          t(
            lang,
            'නිලධාරියාගේ නම සහ තනතුර අනිවාර්ය වේ.',
            'Officer Name and Designation are required.',
            'பெயர் மற்றும் பதவி தேவை.'
          )
        );
      }
      if (cleanEmail && cleanEmail.length < 3) {
        throw new Error(
          t(
            lang,
            'වලංගු Email ලිපිනයක් ඇතුළත් කරන්න.',
            'Please enter a valid email address.',
            'சரியான மின்னஞ்சலை உள்ளிடவும்.'
          )
        );
      }

      const isExec = isExecutiveRole(role);
      const updates: StaffUpdatePayload & { adminReportChapters?: string[] } = {
        displayName: cleanName,
        nic: normalizeNic(nic),
        designation: cleanDesig,
        staffDivision: staffDivision.trim(),
        ...(cleanEmail && cleanEmail !== (officer.email || '').toLowerCase() ? { email: cleanEmail } : {}),
        photoURL: photoURL.trim(),
        ...(isSelf ? {} : { role, status }),
        assignedBranches: isExec ? ALL_BRANCH_IDS : assignedBranches,
        assignedSections: isExec ? ALL_SECTION_IDS : assignedSections,
        customOfficerSubjects: customSubjects,
        adminReportChapters,
        hrPlanBranches,
        maintenanceCategories,
        canCreateBeneficiary,
        canEditBeneficiary,
        canDeleteBeneficiary,
        canManageWelfare,
        canSyncSheets,
        canExportData,
        canEditResourceProfile: isExec ? true : canEditResourceProfile,
        canCompileAdminReport: isExec ? true : canCompileAdminReport,
        canEditHrPlan: isExec ? true : canEditHrPlan,
        canManageOfficeOps: isExec ? true : canManageOfficeOps,
        canEnterPostMail: isExec ? true : canEnterPostMail,
        canHandleMaintenancePayments: isExec ? true : canHandleMaintenancePayments,
        canApproveMaintenancePayments: isExec ? true : canApproveMaintenancePayments,
        canManageTraining: isExec ? true : canManageTraining,
      };

      await onSave(officer.uid, updates);
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          'නිලධාරී පැතිකඩ තොරතුරු හා ප්‍රවේශ අවසර සාර්ථකව යාවත්කාලීන කරන ලදී.',
          'Officer profile and access permissions updated successfully.',
          'உத்தியோகத்தர் விவரம் மற்றும் அணுகல் புதுப்பிக்கப்பட்டது.'
        ),
      });
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Update failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const divisionListId = `edit-modal-divisions-${officer.uid}`;
  const isSyntheticAuth = isSyntheticNicEmail(officer.email);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm no-print">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto space-y-5">
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            {photoURL ? (
              <img
                src={photoURL}
                alt={displayName || officer.displayName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
            )}
            <div>
              <h3 className="text-base font-extrabold text-slate-950 dark:text-white flex flex-wrap items-center gap-2">
                <span>{displayName || officer.displayName}</span>
                <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-200 text-[11px] font-bold">
                  {STAFF_ROLE_LABELS[role]?.[lang] || role}
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                NIC: <span className="font-mono-tabular font-bold">{nic || 'N/A'}</span> ·{' '}
                {isSyntheticNicEmail(email) ? 'NIC Password Account' : email || officer.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-2xl text-xs font-semibold ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-100 border border-emerald-300 dark:border-emerald-700'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-100 border border-rose-300 dark:border-rose-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Section 1: Officer Profile Details (Name, NIC, Designation, Division, Email, Photo, Role, Status) */}
          <div className="space-y-3 p-3.5 rounded-2xl bg-purple-50/60 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/60">
            <span className="font-extrabold text-xs text-purple-950 dark:text-purple-100 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-purple-600 dark:text-purple-300" />
              {t(
                lang,
                'නිලධාරී පැතිකඩ තොරතුරු (Name, NIC, Designation, Division & Photo)',
                'Officer Profile Details (Name, NIC, Designation, Division & Photo)',
                'உத்தியோகத்தர் சுயவிவர விவரங்கள்'
              )}
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'නිලධාරියාගේ සම්පූර්ණ නම *', 'Officer Full Name *', 'முழுப் பெயர் *')}
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ජා.හැ. අංකය (NIC No.)', 'NIC Number', 'தேசிய அடையாள அட்டை எண்')}
                </label>
                <input
                  type="text"
                  value={nic}
                  onChange={(e) => setNic(e.target.value)}
                  placeholder="199012345678 / 901234567V"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono-tabular font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'තනතුර (Designation) *', 'Designation *', 'பதவி *')}
                </label>
                <input
                  type="text"
                  required
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="උදා: සංවර්ධන නිලධාරී"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'අයත් කාර්යාල අංශය (Staff Division)', 'Staff Division / Branch', 'பிரிவு')}
                </label>
                <input
                  type="text"
                  list={divisionListId}
                  value={staffDivision}
                  onChange={(e) => setStaffDivision(e.target.value)}
                  placeholder="උදා: ආයතන අංශය (Establishments)"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
                <datalist id={divisionListId}>
                  {DS_DIVISIONS.map((div) => (
                    <option key={div} value={div} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'විද්‍යුත් තැපෑල (Email)', 'Email Address', 'மின்னஞ்சல்')}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="officer@gov.lk"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'පද්ධති භූමිකාව (System Role)', 'System Role', 'பங்கு')}
                </label>
                <select
                  value={role === 'officer' ? 'subject_officer' : role}
                  disabled={isSelf}
                  onChange={(e) => setRole(e.target.value as StaffRole)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-purple-700 dark:text-purple-300 disabled:opacity-60"
                >
                  <option value="subject_officer">Subject Officer (විෂය නිලධාරී)</option>
                  <option value="records_officer">Records Officer (ලේඛන නිලධාරී)</option>
                  <option value="branch_staff_officer">Branch Staff Officer (මණ්ඩලික නිලධාරී)</option>
                  <option value="section_head">Section Head (අංශ ප්‍රධානී)</option>
                  <option value="administrative_officer">Administrative Officer (පරිපාලන නිලධාරී)</option>
                  <option value="assistant_ds">Assistant DS (සහකාර ප්‍රාදේශීය ලේකම්)</option>
                  <option value="divisional_secretary">Divisional Secretary (ප්‍රාදේශීය ලේකම්)</option>
                  <option value="district_admin">District Admin (දිස්ත්‍රික් පරිපාලක)</option>
                  <option value="district_secretary">District Secretary (දිස්ත්‍රික් ලේකම්)</option>
                  <option value="system_admin">System Admin (පද්ධති පරිපාලක)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'ගිණුම් තත්ත්වය (Account Status)', 'Account Status', 'கணக்கு நிலை')}
                </label>
                <select
                  value={status}
                  disabled={isSelf}
                  onChange={(e) => setStatus(e.target.value as StaffStatus)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white disabled:opacity-60"
                >
                  <option value="active">Active (සක්‍රීය)</option>
                  <option value="pending">Pending (පොරොත්තු)</option>
                  <option value="suspended">Suspended (අත්හිටුවා ඇත)</option>
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {t(lang, 'පැතිකඩ ඡායාරූපය (Profile Photo)', 'Profile Photo Upload / URL', 'சுயவிவரப் படம்')}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t(lang, 'ඡායාරූපය තෝරන්න', 'Upload Photo', 'படம் பதிவேற்று')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePhotoUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={photoURL}
                    onChange={(e) => setPhotoURL(e.target.value)}
                    placeholder="https://... (විකල්ප ඡායාරූප සබැඳිය)"
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                  {photoURL && (
                    <button
                      type="button"
                      onClick={() => setPhotoURL('')}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t(lang, 'ඉවත් කරන්න', 'Clear', 'நீக்கு')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isSyntheticAuth && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2">
                {t(
                  lang,
                  'සටහන: මෙහි NIC අංකය වෙනස් කළ විට නිලධාරි ලේඛන, හැඳුනුම්පත් සහ නිවාඩු/රාජකාරි වාර්තා සියල්ලේම NIC යාවත්කාලීන වේ. (Login පිවිසුම සඳහා මුලින් ගිණුම සෑදූ NIC අංකයම වලංගු වේ.)',
                  'Note: Updating NIC here updates all officer records, QR IDs, and reports. Initial Firebase Auth login credential remains tied to the provisioned login ID.',
                  'குறிப்பு: NIC எண் அனைத்து அறிக்கைகளிலும் புதுப்பிக்கப்படும்.'
                )}
              </p>
            )}
          </div>

          {/* Section 2: Core Branches (B01 - B08) */}
          <div className="space-y-2 p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-purple-600" />
              {t(lang, 'ප්‍රධාන කාර්යාල අංශ ප්‍රවේශය (Core DS Branches 01–09)', 'Core DS Branches (01–09)', 'பிரதான பிரிவுகள்')}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DS_BRANCHES_8.map((b) => {
                const checked = assignedBranches.includes(b.id as BranchId);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBranch(b.id as BranchId)}
                    className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      checked
                        ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                        checked ? 'bg-white text-purple-700 border-white' : 'border-slate-400'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span className="truncate font-semibold">{b.labelSi}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 3: Subject Sections (01 - 18) */}
          <div className="space-y-2 p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
              <FolderPlus className="w-4 h-4 text-teal-600" />
              {t(lang, 'විෂය කොටස් ප්‍රවේශය (Subject Sections 01–18)', 'Subject Sections (01–18)', 'விடயப் பிரிவுகள்')}
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {SERVICE_SECTIONS_16.map((s) => {
                const checked = assignedSections.includes(s.id as SectionId);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSection(s.id as SectionId)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                      checked
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {s.codeNumber || s.id}. {s.shortSi}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 4: Custom Officer Subjects */}
          <div className="space-y-2 p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              {t(lang, 'පවරා ඇති අමතර විෂයයන් (Custom Officer Subjects)', 'Custom Officer Subjects', 'கூடுதல் விடயங்கள்')}
            </span>

            <div className="flex gap-2">
              <input
                type="text"
                value={newCustomSubject}
                onChange={(e) => setNewCustomSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSubject(e);
                  }
                }}
                placeholder="උදා: ජ්‍යෙෂ්ඨ පුරවැසි දීමනා, ළමා සුරැකුම්, පරිසර නියාමන..."
                className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
              />
              <button
                type="button"
                onClick={handleAddCustomSubject}
                className="px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer"
              >
                + {t(lang, 'එක් කරන්න', 'Add Tag', 'சேர்')}
              </button>
            </div>

            {customSubjects.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {customSubjects.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 text-[11px] font-bold border border-indigo-200 dark:border-indigo-800"
                  >
                    <span>{sub}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomSubject(sub)}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Section 5: Admin Report Chapters 01 - 16 */}
          <div className="space-y-2 p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-sky-600" />
              {t(lang, 'පාලන වාර්තාවේ පරිච්ඡේද 16 පැවරීම (Admin Report Chapters 01–16)', 'Admin Report Chapters', 'அறிக்கை அத்தியாயங்கள்')}
            </span>
            <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
              {ADMIN_REPORT_CHAPTERS_16.map((ch) => {
                const checked = adminReportChapters.includes(ch.chapterNo);
                return (
                  <button
                    key={ch.chapterNo}
                    type="button"
                    onClick={() => toggleChapter(ch.chapterNo)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                      checked
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Ch.{ch.chapterNo}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 6: Permissions Checklist */}
          <div className="space-y-2 p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-amber-600" />
              {t(lang, 'පද්ධති ක්‍රියාකාරකම් අවසර (Action Permissions)', 'System Permissions', 'அனுமதிகள்')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              {[
                { key: 'canCreateBeneficiary', label: 'දත්ත ඇතුළත් කිරීම (Create Record)', val: canCreateBeneficiary, set: setCanCreateBeneficiary },
                { key: 'canEditBeneficiary', label: 'දත්ත සංස්කරණය (Edit Record)', val: canEditBeneficiary, set: setCanEditBeneficiary },
                { key: 'canDeleteBeneficiary', label: 'දත්ත මැකීම (Delete Record)', val: canDeleteBeneficiary, set: setCanDeleteBeneficiary },
                { key: 'canManageWelfare', label: 'සුබසාධන කළමනාකරණය (Manage Welfare)', val: canManageWelfare, set: setCanManageWelfare },
                { key: 'canSyncSheets', label: 'Google Sheets Sync', val: canSyncSheets, set: setCanSyncSheets },
                { key: 'canExportData', label: 'Excel/Word Export', val: canExportData, set: setCanExportData },
                { key: 'canEditResourceProfile', label: 'සම්පත් පැතිකඩ සංස්කරණය', val: canEditResourceProfile, set: setCanEditResourceProfile },
                { key: 'canCompileAdminReport', label: 'පාලන වාර්තාව සම්පාදනය', val: canCompileAdminReport, set: setCanCompileAdminReport },
                { key: 'canEditHrPlan', label: t(lang, 'මානව සම්පත් සැලැස්ම (HR Plan)', 'HR Plan Access', 'மனிதவளத் திட்டம்'), val: canEditHrPlan, set: setCanEditHrPlan },
                { key: 'canManageOfficeOps', label: t(lang, 'කාර්යාල මෙහෙයුම් (Office Ops)', 'Office Ops Management', 'அலுவலக செயல்பாடு'), val: canManageOfficeOps, set: setCanManageOfficeOps },
                { key: 'canEnterPostMail', label: t(lang, 'තැපැල් ලේඛනය (Post Mail)', 'Post Mail Entry', 'தபால் பதிவு'), val: canEnterPostMail, set: setCanEnterPostMail },
                { key: 'canHandleMaintenancePayments', label: t(lang, 'නඩත්තු ගෙවීම් නිලධාරී (Accounts)', 'Maintenance Payment Officer', 'பராமரிப்பு கொடுப்பனவு அதிகாரி'), val: canHandleMaintenancePayments, set: setCanHandleMaintenancePayments },
                { key: 'canApproveMaintenancePayments', label: t(lang, 'නඩත්තු ගෙවීම් අනුමැතිය (ගණකාධිකාරී)', 'Maintenance Accountant Approver', 'கணக்காளர் கொடுப்பனவு அனுமதி'), val: canApproveMaintenancePayments, set: setCanApproveMaintenancePayments },
                { key: 'canManageTraining', label: t(lang, 'පුහුණු විෂය නිලධාරී (සියලුම පුහුණු හා පැය)', 'Training Subject Officer (All Trainings)', 'பயிற்சி விடய அதிகாரி'), val: canManageTraining, set: setCanManageTraining },
              ].map((p) => (
                <label key={p.key} className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={p.val}
                    onChange={(e) => p.set(e.target.checked)}
                    className="w-4 h-4 rounded text-purple-700"
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{p.label}</span>
                </label>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
              <span className="block font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                {t(
                  lang,
                  'නඩත්තු කටයුතු සඳහා නම් කළ ඉන්වෙන්ටරි වර්ග (Nominated Maintenance Categories):',
                  'Nominated Maintenance Categories:',
                  'நியமிக்கப்பட்ட பராமரிப்பு வகைகள்:'
                )}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {INVENTORY_CATEGORY_CATALOG.map((cat) => {
                  const active = maintenanceCategories.includes(cat.value);
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() =>
                        setMaintenanceCategories((prev) =>
                          prev.includes(cat.value)
                            ? prev.filter((c) => c !== cat.value)
                            : [...prev, cat.value]
                        )
                      }
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        active
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {cat[lang]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
            >
              {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer disabled:opacity-60 shadow-sm"
            >
              {busy
                ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                : t(lang, 'වෙනස්කම් සුරකින්න', 'Save Changes', 'சேமி')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
