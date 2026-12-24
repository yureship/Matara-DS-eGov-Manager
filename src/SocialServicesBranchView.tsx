import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Crown,
  FolderPlus,
  LayoutGrid,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCircle2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  SectionFieldDefinition,
  SectionId,
  SectionSchema,
  StaffMember,
  SubjectRecord,
  SubSectionId,
  WorkspaceSectionId,
} from '../types';
import {
  getCombinedSubSections,
  getCombinedSubjectSections,
  getSectionLabel,
  STANDARD_SUBJECT_COLUMNS,
} from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';
import {
  BranchAccessManager,
  ProvisionOfficerPayload,
  StaffUpdatePayload,
} from './BranchAccessManager';

interface SocialServicesBranchViewProps {
  assignedSections: SectionId[];
  assignedSubSections: SubSectionId[];
  isExecutiveOversight: boolean;
  canManageAccess: boolean;
  canManageFullAccess?: boolean;
  schemas: Record<string, SectionSchema>;
  records: SubjectRecord[];
  staffMembers: StaffMember[];
  lang: AppLanguage;
  onOpenSection: (sectionId: WorkspaceSectionId, subSectionId?: SubSectionId) => void;
  onUpdateStaff: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
  onProvisionOfficer?: (
    params: ProvisionOfficerPayload,
    options?: { skipReload?: boolean }
  ) => Promise<void>;
  onRefreshStaff?: () => Promise<void>;
  onCreateCustomSection?: (payload: {
    titleSi: string;
    titleEn: string;
    titleTa: string;
    columns: SectionFieldDefinition[];
    assignedOfficerUids?: string[];
  }) => Promise<void>;
  onDeleteCustomSection?: (schemaDocId: string) => Promise<void>;
}

export const SocialServicesBranchView: React.FC<SocialServicesBranchViewProps> = ({
  assignedSections,
  assignedSubSections,
  isExecutiveOversight,
  canManageAccess,
  canManageFullAccess = true,
  schemas,
  records,
  staffMembers,
  lang,
  onOpenSection,
  onUpdateStaff,
  onProvisionOfficer,
  onRefreshStaff,
  onCreateCustomSection,
  onDeleteCustomSection,
}) => {
  const [activeTab, setActiveTab] = useState<'subjects' | 'access'>('subjects');
  const [showSubSecPicker, setShowSubSecPicker] = useState(false);
  const [showNewSecForm, setShowNewSecForm] = useState(false);
  const [newSecTitleSi, setNewSecTitleSi] = useState('');
  const [newSecTitleEn, setNewSecTitleEn] = useState('');
  const [newSecTitleTa, setNewSecTitleTa] = useState('');
  const [newSecColInput, setNewSecColInput] = useState('');
  const [newSecCols, setNewSecCols] = useState<SectionFieldDefinition[]>(() =>
    STANDARD_SUBJECT_COLUMNS.map((c) => ({ ...c }))
  );
  const [newSecBusy, setNewSecBusy] = useState(false);
  const [newSecError, setNewSecError] = useState('');
  const [newSecSuccess, setNewSecSuccess] = useState('');
  const [newSecAssignedUids, setNewSecAssignedUids] = useState<string[]>([]);
  const [newSecOfficerSearch, setNewSecOfficerSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<string | null>(null);

  const assignableOfficers = useMemo(
    () =>
      staffMembers
        .filter(
          (st) =>
            st.status === 'active' &&
            st.role !== 'divisional_secretary' &&
            st.role !== 'assistant_ds' &&
            st.role !== 'system_admin'
        )
        .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '')),
    [staffMembers]
  );

  const allSubjectSections = useMemo(() => getCombinedSubjectSections(schemas), [schemas]);

  const visibleSections = useMemo(() => {
    if (isExecutiveOversight) return allSubjectSections;
    return allSubjectSections.filter(
      (s) =>
        assignedSections.includes(s.id as SectionId) ||
        s.subSections.some((sub) => assignedSubSections.includes(sub.id))
    );
  }, [allSubjectSections, isExecutiveOversight, assignedSections, assignedSubSections]);

  const canCreateCustomSection = Boolean((isExecutiveOversight || canManageAccess) && onCreateCustomSection);

  const handleAddFieldDraft = () => {
    const clean = newSecColInput.trim();
    if (!clean) return;
    if (newSecCols.some((c) => c.label.toLowerCase() === clean.toLowerCase())) {
      setNewSecColInput('');
      return;
    }
    const key = clean
      .toLowerCase()
      .replace(/[^a-z0-9\u0D80-\u0DFF\u0B80-\u0BFF]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || `field_${newSecCols.length + 1}`;
    setNewSecCols((prev) => [...prev, { key, label: clean, fieldType: 'text', isCustom: true }]);
    setNewSecColInput('');
  };

  const handleCreateCustomSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateCustomSection) return;
    const titleSi = newSecTitleSi.trim();
    if (!titleSi) {
      setNewSecError(
        t(lang, 'කරුණාකර නව විෂය කොටසේ නම ඇතුළත් කරන්න.', 'Please enter a subject section title.', 'பிரிவின் பெயரை உள்ளிடவும்.')
      );
      return;
    }
    setNewSecBusy(true);
    setNewSecError('');
    setNewSecSuccess('');
    try {
      await onCreateCustomSection({
        titleSi,
        titleEn: newSecTitleEn.trim() || titleSi,
        titleTa: newSecTitleTa.trim() || titleSi,
        columns: newSecCols.length > 0 ? newSecCols : STANDARD_SUBJECT_COLUMNS,
        assignedOfficerUids: canManageFullAccess ? newSecAssignedUids : undefined,
      });
      setNewSecTitleSi('');
      setNewSecTitleEn('');
      setNewSecTitleTa('');
      setNewSecColInput('');
      setNewSecCols(STANDARD_SUBJECT_COLUMNS.map((c) => ({ ...c })));
      setNewSecAssignedUids([]);
      setNewSecOfficerSearch('');
      setShowNewSecForm(false);
      setNewSecSuccess(
        t(
          lang,
          `"${titleSi}" නව විෂය කොටස සාර්ථකව එකතු කරන ලදී.`,
          `"${titleSi}" subject section added successfully.`,
          `"${titleSi}" பிரிவு சேர்க்கப்பட்டது.`
        )
      );
    } catch (err) {
      setNewSecError(err instanceof Error ? err.message : 'Unable to create subject section.');
    } finally {
      setNewSecBusy(false);
    }
  };

  const socialLeadership = useMemo(() => {
    const isSocialMember = (st: StaffMember) => {
      if (st.status !== 'active') return false;
      const hasCoreBranch = Array.isArray(st.assignedBranches) && st.assignedBranches.length > 0;
      if (hasCoreBranch) return false;
      return (
        (Array.isArray(st.assignedSections) && st.assignedSections.length > 0) ||
        (st.staffDivision || '').toLowerCase().includes('social') ||
        (st.staffDivision || '').includes('සමාජ')
      );
    };
    return {
      sectionHeads: staffMembers.filter((st) => isSocialMember(st) && st.role === 'section_head'),
      staffOfficers: staffMembers.filter((st) => isSocialMember(st) && st.role === 'branch_staff_officer'),
    };
  }, [staffMembers]);

  const cards = useMemo(() => {
    return visibleSections.map((sec) => {
      const secRecs = records.filter((r) => r.sectionId === sec.id);
      const totalVal = secRecs.reduce((sum, r) => sum + (Number(r.numericValue) || 0), 0);
      const officers = staffMembers.filter(
        (st) =>
          st.status === 'active' &&
          ((Array.isArray(st.assignedSections) && st.assignedSections.includes(sec.id as SectionId)) ||
            sec.subSections.some((sub) => st.assignedSubSections?.includes(sub.id)))
      );
      const allSubs = getCombinedSubSections(sec.id, schemas, lang);
      const visibleSubs = isExecutiveOversight
        ? allSubs
        : allSubs.filter((sub) => sub.isCustomSubSection || assignedSubSections.includes(sub.id));
      return { sec, recordsCount: secRecs.length, totalVal, officers, visibleSubs };
    });
  }, [visibleSections, records, staffMembers, schemas, lang, isExecutiveOversight, assignedSubSections]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl p-5 bg-teal-100/90 dark:bg-teal-950/70 border-2 border-teal-300 dark:border-teal-700 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-block font-mono-tabular text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-teal-900 dark:text-teal-200 mb-1">
              09
            </span>
            <h2 className="text-xl sm:text-2xl font-display font-extrabold text-slate-950 dark:text-white">
              {t(lang, 'සමාජ සේවා අංශය (Social Services)', '09. Social Services Division', '09. சமூக சேவைப் பிரிவு')}
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-200 mt-1">
              {t(
                lang,
                `ප්‍රධාන විෂය කොටස් ${allSubjectSections.length}, ප්‍රතිලාභී ලේඛනය, ආධාර හා උපකරණ, ස්වේච්ඡා සංවිධාන සහ නිලධාරී ප්‍රවේශ පාලනය.`,
                `All ${allSubjectSections.length} Social Services subject sections, Beneficiary Registry, Welfare Aid, Voluntary Orgs, and Officer Access.`,
                `${allSubjectSections.length} சமூக சேவைப் பிரிவுகள், பயனாளிகள், நலன்புரி மற்றும் அணுகல் கட்டுப்பாடு.`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 relative">
            {canCreateCustomSection && (
              <button
                type="button"
                onClick={() => {
                  setShowSubSecPicker(false);
                  setShowNewSecForm((prev) => !prev);
                  setNewSecError('');
                  setNewSecSuccess('');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t(lang, '+ නව විෂය කොටසක්', '+ New Subject Section', '+ புதிய பிரிவு')}</span>
              </button>
            )}
            {visibleSections.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewSecForm(false);
                    setShowSubSecPicker((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>{t(lang, '+ නව උප කොටසක්', '+ New Sub-Section', '+ புதிய துணைப்பிரிவு')}</span>
                </button>
                {showSubSecPicker && (
                  <div className="absolute right-0 mt-2 w-72 max-h-80 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border-2 border-violet-300 dark:border-violet-700 shadow-xl z-30 p-2 space-y-1">
                    <p className="px-2 py-1 text-[11px] font-bold text-violet-900 dark:text-violet-200 border-b border-slate-200 dark:border-slate-700">
                      {t(
                        lang,
                        'උප කොටස එක් කළ යුතු අංශය තෝරන්න:',
                        'Choose a section to add a sub-section:',
                        'பிரிவைத் தேர்ந்தெடுக்கவும்:'
                      )}
                    </p>
                    {visibleSections.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          setShowSubSecPicker(false);
                          onOpenSection(sec.id);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-violet-50 dark:hover:bg-violet-950/60 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate">{getSectionLabel(sec, lang)}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Workspace Tab Toggle */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-teal-300/70 dark:border-teal-700">
          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === 'subjects'
                ? 'bg-purple-700 text-white'
                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-teal-300 dark:border-teal-700'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{t(lang, `විෂය කොටස් (${cards.length})`, `Subject Sections (${cards.length})`, `பிரிவுகள் (${cards.length})`)}</span>
          </button>

          {canManageAccess && (
            <button
              type="button"
              onClick={() => setActiveTab('access')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                activeTab === 'access'
                  ? 'bg-purple-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-teal-300 dark:border-teal-700'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {t(
                  lang,
                  'නිලධාරීන්, Excel Bulk Upload & අංශ ප්‍රධානී',
                  'Officers, Excel Bulk Upload & Section Heads',
                  'உத்தியோகத்தர் & அணுகல்'
                )}
              </span>
            </button>
          )}
        </div>
      </section>

      {(socialLeadership.sectionHeads.length > 0 || socialLeadership.staffOfficers.length > 0) && (
        <section className="rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-teal-200 dark:border-teal-800 p-4 space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-900/75 dark:text-teal-200">
            {t(
              lang,
              'සමාජ සේවා අංශ ප්‍රධානීන් සහ මාණ්ඩලික නිලධාරීන්',
              'Social Services Section Heads & Staff Officers',
              'சமூக சேவைப் பிரிவுத் தலைவர்கள் & பதவிநிலை உத்தியோகத்தர்கள்'
            )}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {socialLeadership.sectionHeads.map((off) => (
              <div
                key={off.uid}
                className="rounded-xl p-3 bg-gradient-to-br from-amber-50 to-orange-50/90 dark:from-amber-950/65 dark:to-orange-950/50 border-2 border-amber-400 dark:border-amber-500 flex items-center gap-3"
              >
                {off.photoURL ? (
                  <img
                    src={off.photoURL}
                    alt={off.displayName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover border-2 border-amber-400 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-amber-200/80 dark:bg-amber-800/70 flex items-center justify-center text-amber-900 dark:text-amber-100 shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-extrabold mb-0.5">
                    <Crown className="w-2.5 h-2.5" />
                    {t(lang, 'අංශ ප්‍රධානී', 'Section Head', 'பிரிவுத் தலைவர்')}
                  </span>
                  <p className="text-xs font-extrabold text-slate-950 dark:text-white truncate">{off.displayName}</p>
                  <p className="text-[11px] text-amber-950/80 dark:text-amber-200/85 truncate">{off.designation}</p>
                </div>
              </div>
            ))}
            {socialLeadership.staffOfficers.map((off) => (
              <div
                key={off.uid}
                className="rounded-xl p-3 bg-gradient-to-br from-indigo-50 to-sky-50/90 dark:from-indigo-950/65 dark:to-sky-950/50 border-2 border-indigo-400 dark:border-indigo-500 flex items-center gap-3"
              >
                {off.photoURL ? (
                  <img
                    src={off.photoURL}
                    alt={off.displayName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover border-2 border-indigo-400 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-indigo-200/80 dark:bg-indigo-800/70 flex items-center justify-center text-indigo-900 dark:text-indigo-100 shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-extrabold mb-0.5">
                    <ShieldCheck className="w-2.5 h-2.5" />
                    {t(lang, 'මාණ්ඩලික නිලධාරී', 'Staff Officer', 'பதவிநிலை உத்தியோகத்தர்')}
                  </span>
                  <p className="text-xs font-extrabold text-slate-950 dark:text-white truncate">{off.displayName}</p>
                  <p className="text-[11px] text-indigo-950/80 dark:text-indigo-200/85 truncate">{off.designation}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {newSecSuccess && (
        <div className="rounded-xl px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{newSecSuccess}</span>
          <button
            type="button"
            onClick={() => setNewSecSuccess('')}
            className="text-emerald-700 dark:text-emerald-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showNewSecForm && canCreateCustomSection && (
        <form
          onSubmit={handleCreateCustomSectionSubmit}
          className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-teal-400 dark:border-teal-600 p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                {t(
                  lang,
                  'සමාජ සේවා අංශයට නව විෂය කොටසක් (Card) එක් කරන්න',
                  'Add New Subject Section Card to Social Services',
                  'சமூக சேவைப் பிரிவில் புதிய அட்டையைச் சேர்க்கவும்'
                )}
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {t(
                  lang,
                  'උදා: නිවාස සංවර්ධන නිලධාරී, කුඩා ව්‍යාපාර අංශය, තරුණ කටයුතු අංශය ආදිය.',
                  'e.g., Youth Affairs Unit, Housing Development, Small Enterprise Unit, etc.',
                  'எ.கா: இளைஞர் விவகாரப் பிரிவு, வீட்டுவசதி பிரிவு முதலியன.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewSecForm(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                {t(lang, 'සිංහල නම *', 'Sinhala Title *', 'சிங்கள பெயர் *')}
              </span>
              <input
                type="text"
                required
                value={newSecTitleSi}
                onChange={(e) => setNewSecTitleSi(e.target.value)}
                placeholder="උදා: තරුණ කටයුතු නිලධාරී"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                {t(lang, 'English Name', 'English Name', 'ஆங்கில பெயர்')}
              </span>
              <input
                type="text"
                value={newSecTitleEn}
                onChange={(e) => setNewSecTitleEn(e.target.value)}
                placeholder="e.g., Youth Affairs Officer"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                {t(lang, 'தமிழ் பெயர்', 'Tamil Name', 'தமிழ் பெயர்')}
              </span>
              <input
                type="text"
                value={newSecTitleTa}
                onChange={(e) => setNewSecTitleTa(e.target.value)}
                placeholder="விருப்பமானால்"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
              {t(
                lang,
                `ප්‍රධාන දත්ත තීරු / Fields (${newSecCols.length})`,
                `Default Data Fields / Columns (${newSecCols.length})`,
                `தரவு நெடுவரிசைகள் (${newSecCols.length})`
              )}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {newSecCols.map((col) => (
                <span
                  key={col.key}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                >
                  <span>{col.label}</span>
                  {newSecCols.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setNewSecCols((prev) => prev.filter((c) => c.key !== col.key))}
                      className="text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex gap-2 max-w-md">
              <input
                type="text"
                value={newSecColInput}
                onChange={(e) => setNewSecColInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddFieldDraft();
                  }
                }}
                placeholder={t(lang, 'නව තීරුවක් එක් කරන්න...', 'Add a custom field...', 'புதிய நெடுவரிசை சேர்க்கவும்...')}
                className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddFieldDraft}
                className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold hover:bg-slate-300 dark:hover:bg-slate-600 cursor-pointer"
              >
                {t(lang, 'එක් කරන්න', 'Add', 'சேர்')}
              </button>
            </div>
          </div>

          {canManageFullAccess && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-teal-600" />
                  {t(
                    lang,
                    `වගකිවයුතු නිලධාරීන් පවරන්න (1 හෝ කිහිපයක් · තෝරාගත්: ${newSecAssignedUids.length})`,
                    `Assign 1 or Multiple Officers (Selected: ${newSecAssignedUids.length})`,
                    `உத்தியோகத்தர்களை நியமிக்கவும் (${newSecAssignedUids.length})`
                  )}
                </span>
                {newSecAssignedUids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNewSecAssignedUids([])}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    {t(lang, 'සියල්ල ඉවත් කරන්න', 'Clear All', 'நீக்கு')}
                  </button>
                )}
              </div>
              <div className="relative max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={newSecOfficerSearch}
                  onChange={(e) => setNewSecOfficerSearch(e.target.value)}
                  placeholder={t(lang, 'නම හෝ NIC කොටසක් මගින් සොයන්න...', 'Search by Name or NIC...', 'பெயர் அல்லது NIC...')}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {assignableOfficers
                  .filter((st) => {
                    const q = newSecOfficerSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (st.displayName || '').toLowerCase().includes(q) ||
                      (st.nic || '').toLowerCase().includes(q) ||
                      (st.designation || '').toLowerCase().includes(q)
                    );
                  })
                  .slice(0, 40)
                  .map((st) => {
                    const checked = newSecAssignedUids.includes(st.uid);
                    return (
                      <label
                        key={st.uid}
                        className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] cursor-pointer ${
                          checked
                            ? 'bg-teal-700 text-white border-teal-800'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewSecAssignedUids((prev) =>
                              prev.includes(st.uid)
                                ? prev.filter((id) => id !== st.uid)
                                : [...prev, st.uid]
                            )
                          }
                          className="mt-0.5 rounded"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="font-bold block truncate">{st.displayName}</span>
                          <span className={`block text-[10px] truncate ${checked ? 'text-teal-100' : 'text-slate-500'}`}>
                            {st.designation}
                            {st.nic ? ` · ${st.nic}` : ''}
                          </span>
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}

          {newSecError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{newSecError}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowNewSecForm(false)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
            </button>
            <button
              type="submit"
              disabled={newSecBusy}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {newSecBusy
                ? t(lang, 'සුරකිමින් පවතී...', 'Creating...', 'உருவாக்கப்படுகிறது...')
                : t(lang, 'නව විෂය කොටස සාදන්න', 'Create Subject Section', 'பிரிவை உருவாக்கு')}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'access' && canManageAccess ? (
        <BranchAccessManager
          mode="social_services"
          branchLabel={t(lang, '09. සමාජ සේවා අංශය', '09. Social Services Division', '09. சமூக சேவைப் பிரிவு')}
          staffMembers={staffMembers}
          schemas={schemas}
          lang={lang}
          canManageFullAccess={canManageFullAccess}
          onUpdateStaff={onUpdateStaff}
          onProvisionOfficer={onProvisionOfficer}
          onRefreshStaff={onRefreshStaff}
        />
      ) : cards.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
          {t(
            lang,
            'ඔබට තවම සමාජ සේවා විෂය කොටස් පවරා නොමැත.',
            'No Social Services sections have been assigned to you yet.',
            'உங்களுக்கு இன்னும் சமூக சேவைப் பிரிவுகள் ஒதுக்கப்படவில்லை.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {cards.map(({ sec, recordsCount, totalVal, officers, visibleSubs }) => (
            <div
              key={sec.id}
              className={`rounded-2xl p-4 border-2 ${sec.pastelBg} ${sec.pastelBorder} flex flex-col justify-between gap-3 transition-colors hover:border-purple-600`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSection(sec.id)}
                    className="flex-1 min-w-0 text-left font-bold text-sm text-slate-950 dark:text-white hover:underline leading-snug group cursor-pointer"
                  >
                    <span>{getSectionLabel(sec, lang)}</span>
                    <ArrowRight className="w-3.5 h-3.5 inline-block ml-1.5 -mt-0.5 align-middle opacity-75 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {sec.isCustomSection && sec.schemaDocId && onDeleteCustomSection && (canManageAccess || isExecutiveOversight) && (
                      confirmDeleteId === sec.schemaDocId ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deleteBusyId === sec.schemaDocId}
                            onClick={async () => {
                              setDeleteBusyId(sec.schemaDocId!);
                              try {
                                await onDeleteCustomSection(sec.schemaDocId!);
                                setConfirmDeleteId(null);
                              } finally {
                                setDeleteBusyId(null);
                              }
                            }}
                            className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {t(lang, 'මකන්න', 'Yes', 'ஆம்')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-[10px] font-semibold cursor-pointer"
                          >
                            {t(lang, 'නැත', 'No', 'இல்லை')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(sec.schemaDocId!)}
                          title={t(lang, 'මෙම කොටස මකන්න', 'Delete custom section', 'பிரிவை நீக்கு')}
                          className="p-1 rounded-md bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-slate-600 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )
                    )}
                    <span className="font-mono-tabular text-xs font-extrabold text-slate-950 dark:text-white bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                      {recordsCount}
                    </span>
                  </div>
                </div>

                {totalVal > 0 && (
                  <p className="text-[11px] font-mono-tabular text-slate-700 dark:text-slate-200">
                    {t(lang, 'මුළු අගය:', 'Total Value:', 'மொத்த மதிப்பு:')} Rs. {totalVal.toLocaleString()}
                  </p>
                )}

                {visibleSubs.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {visibleSubs.slice(0, 6).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onOpenSection(sec.id, sub.id)}
                        className="px-2 py-0.5 rounded-md border text-[10px] font-semibold max-w-[140px] truncate bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-purple-50 cursor-pointer"
                        title={sub.label}
                      >
                        {sub.isCustomSubSection ? sub.label : sub.id}
                      </button>
                    ))}
                    {visibleSubs.length > 6 && (
                      <button
                        type="button"
                        onClick={() => onOpenSection(sec.id)}
                        className="px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        +{visibleSubs.length - 6} {t(lang, 'තවත්', 'more', 'மேலும்')}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {officers.length > 0 && (
                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap gap-2">
                  {officers.slice(0, 3).map((off) => (
                    <div key={off.uid} className="inline-flex items-center gap-1.5 max-w-[150px]">
                      {off.photoURL ? (
                        <img
                          src={off.photoURL}
                          alt={off.displayName}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-md object-cover border border-slate-300 dark:border-slate-600 shrink-0"
                        />
                      ) : (
                        <UserCircle2 className="w-5 h-5 text-slate-600 dark:text-slate-300 shrink-0" />
                      )}
                      <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {off.displayName}
                      </span>
                    </div>
                  ))}
                  {officers.length > 3 && (
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 self-center">
                      +{officers.length - 3}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
