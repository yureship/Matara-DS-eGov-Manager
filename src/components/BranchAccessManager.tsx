import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crown,
  Download,
  FileSpreadsheet,
  Search,
  ShieldCheck,
  Upload,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  BranchId,
  SectionId,
  SectionSchema,
  StaffMember,
  StaffRole,
  SubSectionId,
} from '../types';
import {
  ALL_BRANCH_IDS,
  ALL_SECTION_IDS,
  ALL_SUBSECTION_IDS,
  getCombinedSubjectSections,
  getSectionLabel,
  getSubSectionLabel,
  isExecutiveRole,
  normalizeNic,
  STAFF_ROLE_LABELS,
} from '../utils/sriLankaUtils';
import { mapDivisionStringToBranchesAndSections } from '../utils/dsStaffDirectoryData';
import { ADMIN_REPORT_CHAPTERS_16 } from '../utils/dsGovernanceTemplates';
import {
  exportRowsToExcelXlsx,
  parseUploadedExcelFile,
} from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';

export type StaffUpdatePayload = Partial<
  Pick<
    StaffMember,
    | 'displayName'
    | 'designation'
    | 'nic'
    | 'email'
    | 'photoURL'
    | 'role'
    | 'officeId'
    | 'districtId'
    | 'staffDivision'
    | 'assignedBranches'
    | 'assignedSections'
    | 'assignedSubSections'
    | 'customOfficerSubjects'
    | 'adminReportChapters'
    | 'hrPlanBranches'
    | 'maintenanceCategories'
    | 'status'
    | 'canCreateBeneficiary'
    | 'canEditBeneficiary'
    | 'canDeleteBeneficiary'
    | 'canManageWelfare'
    | 'canSyncSheets'
    | 'canExportData'
    | 'canEditResourceProfile'
    | 'canCompileAdminReport'
    | 'canEditHrPlan'
    | 'canManageOfficeOps'
    | 'canEnterPostMail'
    | 'canHandleMaintenancePayments'
    | 'canApproveMaintenancePayments'
    | 'canManageHalls'
    | 'canManageHallPayments'
    | 'canManageTraining'
  >
>;

export interface ProvisionOfficerPayload {
  nic: string;
  email: string;
  tempPassword: string;
  displayName: string;
  designation: string;
  staffDivision?: string;
  officeId?: string;
  districtId?: string;
  photoURL?: string;
  role: StaffRole;
  assignedBranches?: BranchId[];
  assignedSections: SectionId[];
  assignedSubSections: SubSectionId[];
  customOfficerSubjects?: string[];
  adminReportChapters?: string[];
  hrPlanBranches?: string[];
  maintenanceCategories?: string[];
  canEditResourceProfile?: boolean;
  canCompileAdminReport?: boolean;
  canEditHrPlan?: boolean;
  canManageOfficeOps?: boolean;
  canEnterPostMail?: boolean;
  canHandleMaintenancePayments?: boolean;
  canApproveMaintenancePayments?: boolean;
  canManageHalls?: boolean;
  canManageHallPayments?: boolean;
}

interface BranchAccessManagerProps {
  mode: 'branch' | 'social_services';
  branchId?: BranchId;
  branchLabel: string;
  staffMembers: StaffMember[];
  schemas?: Record<string, SectionSchema>;
  lang: AppLanguage;
  canManageFullAccess?: boolean;
  onUpdateStaff: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
  onProvisionOfficer?: (
    params: ProvisionOfficerPayload,
    options?: { skipReload?: boolean }
  ) => Promise<void>;
  onRefreshStaff?: () => Promise<void>;
}

interface ParsedBranchOfficerRow {
  nic: string;
  email: string;
  tempPassword: string;
  displayName: string;
  designation: string;
  role: StaffRole;
  sections: SectionId[];
  subSections: SubSectionId[];
  customSubjects: string[];
  alreadyExists: boolean;
}

function normalizeRoleCell(raw: string, fallback: StaffRole): StaffRole {
  const low = raw.trim().toLowerCase();
  if (!low) return fallback;
  if (low === 'section_head' || low.includes('section head') || low.includes('අංශ ප්‍රධාන') || low.includes('chief')) {
    return 'section_head';
  }
  if (
    low === 'branch_staff_officer' ||
    low.includes('staff officer') ||
    low.includes('මාණ්ඩලික') ||
    low.includes('accountant') ||
    low.includes('deputy') ||
    low.includes('assistant director')
  ) {
    return 'branch_staff_officer';
  }
  if (low === 'records_officer' || low.includes('records') || low.includes('ලේඛන')) {
    return 'records_officer';
  }
  if (low === 'subject_officer' || low.includes('subject') || low.includes('විෂය')) {
    return 'subject_officer';
  }
  return fallback;
}

export const BranchAccessManager: React.FC<BranchAccessManagerProps> = ({
  mode,
  branchId,
  branchLabel,
  staffMembers,
  schemas,
  lang,
  canManageFullAccess = true,
  onUpdateStaff,
  onProvisionOfficer,
  onRefreshStaff,
}) => {
  const isSocial = mode === 'social_services';
  const branchHrKey = isSocial ? 'SOCIAL' : (branchId || 'B01');
  const allSocialSections = useMemo(() => getCombinedSubjectSections(schemas), [schemas]);
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [addExistingSearch, setAddExistingSearch] = useState('');
  const [showAddExisting, setShowAddExisting] = useState(false);
  const [subjectDraftByUid, setSubjectDraftByUid] = useState<Record<string, string>>({});
  const [expandedSecByUid, setExpandedSecByUid] = useState<Record<string, SectionId | null>>({});
  const [expandedChaptersUid, setExpandedChaptersUid] = useState<string | null>(null);

  // Excel Bulk Upload state
  const [defaultTempPassword, setDefaultTempPassword] = useState('Matara@2026');
  const [bulkRows, setBulkRows] = useState<ParsedBranchOfficerRow[]>([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const [bulkSkipDetails, setBulkSkipDetails] = useState<string[]>([]);

  const existingNicSet = useMemo(
    () => new Set(staffMembers.map((m) => normalizeNic(m.nic || '')).filter(Boolean)),
    [staffMembers]
  );

  const existingEmailSet = useMemo(
    () => new Set(staffMembers.map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean)),
    [staffMembers]
  );

  const branchOfficers = useMemo(() => {
    return staffMembers
      .filter((st) => {
        if (isExecutiveRole(st.role)) return false;
        const hasCoreBranch = Array.isArray(st.assignedBranches) && st.assignedBranches.length > 0;
        if (isSocial) {
          if (hasCoreBranch) return false;
          return (
            (Array.isArray(st.assignedSections) && st.assignedSections.length > 0) ||
            (st.staffDivision || '').toLowerCase().includes('social') ||
            (st.staffDivision || '').includes('සමාජ')
          );
        }
        return Boolean(branchId && Array.isArray(st.assignedBranches) && st.assignedBranches.includes(branchId));
      })
      .sort((a, b) => {
        const rank = (r: StaffRole) =>
          r === 'section_head' ? 0 : r === 'branch_staff_officer' ? 1 : 2;
        if (rank(a.role) !== rank(b.role)) return rank(a.role) - rank(b.role);
        return a.displayName.localeCompare(b.displayName);
      });
  }, [staffMembers, isSocial, branchId]);

  const filteredOfficers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return branchOfficers;
    return branchOfficers.filter(
      (s) =>
        (s.displayName || '').toLowerCase().includes(q) ||
        (s.nic || '').toLowerCase().includes(q) ||
        (s.designation || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
    );
  }, [branchOfficers, search]);

  const otherOfficers = useMemo(() => {
    const inBranch = new Set(branchOfficers.map((o) => o.uid));
    const q = addExistingSearch.trim().toLowerCase();
    return staffMembers
      .filter((s) => !inBranch.has(s.uid) && !isExecutiveRole(s.role))
      .filter(
        (s) =>
          !q ||
          (s.displayName || '').toLowerCase().includes(q) ||
          (s.nic || '').toLowerCase().includes(q) ||
          (s.designation || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [staffMembers, branchOfficers, addExistingSearch]);

  const sectionHeads = useMemo(
    () => branchOfficers.filter((o) => o.role === 'section_head'),
    [branchOfficers]
  );

  const handleDownloadSample = () => {
    const filename = isSocial
      ? 'Social_Services_Officers_Bulk_Template.xlsx'
      : `${branchId || 'Branch'}_Officers_Bulk_Template.xlsx`;

    exportRowsToExcelXlsx({
      filename,
      sheetName: 'Officers',
      headers: ['NIC', 'DisplayName', 'Designation', 'Role', 'Email', 'TempPassword', 'Subjects'],
      rows: isSocial
        ? [
            ['198812345678', 'ඒ. බී. කමලා පෙරේරා', 'සමාජ සේවා නිලධාරී', '', '', 'Matara@2026', ''],
            ['198423456789', 'කේ. එම්. සුනිල් ද සිල්වා', 'වැඩිහිටි නිලධාරී', '', '', 'Matara@2026', ''],
            ['199034567890', 'ටී. ආර්. නිර්මලා මිය', 'බෞද්ධ කටයුතු සමායෝජක', '', '', 'Matara@2026', ''],
            ['197945678901', 'ඩබ්. ජී. අනුර මයා', 'ආපදා සහන සේවා නිලධාරී', '', '', 'Matara@2026', ''],
            ['198156789012', 'එස්. පී. ජයන්ති මිය', 'අංශ ප්‍රධානී (සමාජ සේවා)', 'section_head', '', 'Matara@2026', ''],
          ]
        : [
            ['198512345678', 'කේ. ඒ. නිමල් පෙරේරා', 'අංශ ප්‍රධානී', 'section_head', '', 'Matara@2026', ''],
            ['199123456789', 'එස්. එම්. කුමාරි සිල්වා', 'සංවර්ධන නිලධාරි', '', '', 'Matara@2026', 'විෂය කොටස 1'],
            ['199334567890', 'ආර්. පී. කසුන් මයා', 'කළමනාකරණ සේවා නිලධාරි', '', '', 'Matara@2026', 'ලේඛන'],
          ],
    });
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setToast(null);
    try {
      const parsed = await parseUploadedExcelFile(file);
      const getCell = (row: Record<string, string>, keys: string[]): string => {
        for (const [k, v] of Object.entries(row)) {
          const nk = k.toLowerCase().trim();
          if (keys.some((p) => nk.includes(p))) return String(v || '').trim();
        }
        return '';
      };

      const divisionForDetection = isSocial ? 'Social Services' : branchLabel;

      const mapped: ParsedBranchOfficerRow[] = parsed.rows
        .map((r) => {
          const nic = getCell(r, ['nic', 'ජා.හැ', 'හැඳුනුම්පත්', 'ජාතික', 'identity', 'id no', 'id_no']);
          const email = getCell(r, ['email', 'mail', 'ඊමේල්']);
          const displayName = getCell(r, ['name', 'නම', 'officer', 'fullname', 'නිලධාරි', 'නිලධාරී']);
          const designation = getCell(r, ['designation', 'තනතුර', 'post', 'title', 'පදවිය']) || 'සංවර්ධන නිලධාරි';
          const tempPassword = getCell(r, ['password', 'pass', 'මුරපද']) || defaultTempPassword || 'Matara@2026';
          const roleRaw = getCell(r, ['role', 'කාර්යභාර', 'තත්ත්වය']);
          const subjectsRaw = getCell(r, ['subject', 'විෂය']);

          const detected = mapDivisionStringToBranchesAndSections(divisionForDetection, designation);
          const role = normalizeRoleCell(roleRaw, detected.role);

          const manualSubjects = subjectsRaw
            ? subjectsRaw.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
            : [];

          const combinedSubjects = Array.from(new Set([...detected.defaultSubjects, ...manualSubjects])).slice(0, 20);
          const normNic = nic ? normalizeNic(nic) : '';
          const normEmail = email ? email.trim().toLowerCase() : '';

          return {
            nic,
            email,
            tempPassword,
            displayName,
            designation,
            role,
            sections: isSocial ? detected.sections : [],
            subSections: isSocial ? detected.subSections : [],
            customSubjects: combinedSubjects,
            alreadyExists: Boolean(
              (normNic && existingNicSet.has(normNic)) ||
                (normEmail && existingEmailSet.has(normEmail))
            ),
          };
        })
        .filter((row) => row.displayName && (row.nic || row.email))
        .sort((a, b) => Number(a.alreadyExists) - Number(b.alreadyExists));

      setBulkRows(mapped);
      setBulkFileName(file.name);
      if (mapped.length === 0) {
        setToast({
          type: 'err',
          text: t(
            lang,
            'වලංගු නිලධාරී පේළි හමු නොවීය. NIC (හෝ Email) සහ නම (DisplayName) තීරු අනිවාර්යයි.',
            'No valid rows found. NIC (or Email) and DisplayName columns are required.',
            'செல்லுபடியாகும் வரிசைகள் இல்லை.'
          ),
        });
      }
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to read Excel file.',
      });
    }
  };

  const handleRunBulkUpload = async () => {
    const toImport = bulkRows.filter((r) => !r.alreadyExists);
    if (!onProvisionOfficer || toImport.length === 0) return;

    setBulkImporting(true);
    setBulkProgress({ done: 0, total: toImport.length });
    setToast(null);
    setBulkSkipDetails([]);

    let created = 0;
    const skipped: string[] = [];
    const createdNicSet = new Set<string>();
    const createdEmailSet = new Set<string>();
    let rateLimited = false;

    for (let i = 0; i < toImport.length; i++) {
      const row = toImport[i];
      if (!row.tempPassword || row.tempPassword.length < 6) {
        skipped.push(`${row.displayName}: Password < 6 chars`);
        setBulkProgress({ done: i + 1, total: toImport.length });
        continue;
      }
      if (i > 0) {
        await new Promise((res) => setTimeout(res, 220));
      }
      try {
        const execFlag = isExecutiveRole(row.role);
        await onProvisionOfficer(
          {
            nic: row.nic,
            email: row.email,
            tempPassword: row.tempPassword,
            displayName: row.displayName,
            designation: row.designation,
            staffDivision: isSocial ? 'සමාජ සේවා අංශය (Social Services Division)' : branchLabel,
            role: row.role,
            assignedBranches: execFlag ? ALL_BRANCH_IDS : isSocial ? [] : branchId ? [branchId] : [],
            assignedSections: execFlag ? ALL_SECTION_IDS : isSocial ? row.sections : [],
            assignedSubSections: execFlag ? ALL_SUBSECTION_IDS : isSocial ? row.subSections : [],
            customOfficerSubjects: row.customSubjects,
            canEditResourceProfile: execFlag,
            canCompileAdminReport: execFlag,
            canEditHrPlan: execFlag || row.role === 'section_head' || row.role === 'branch_staff_officer',
            canManageOfficeOps: execFlag,
          },
          { skipReload: true }
        );
        created++;
        if (row.nic) createdNicSet.add(normalizeNic(row.nic));
        if (row.email) createdEmailSet.add(row.email.trim().toLowerCase());
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed';
        skipped.push(`${row.displayName} (${row.nic || row.email}): ${msg}`);
        if (
          msg.includes('too-many-requests') ||
          msg.includes('තාවකාලිකව අවහිර') ||
          msg.includes('operation-not-allowed')
        ) {
          rateLimited = true;
          const remaining = toImport.length - (i + 1);
          if (remaining > 0) {
            skipped.push(
              t(
                lang,
                `තවත් පේළි ${remaining}ක් Firebase පැයක ගිණුම් ~100 සීමාව නිසා නතර කරන ලදී — පැය 1කින් හෝ වෙනත් අන්තර්ජාල සබැඳියකින් (Mobile Hotspot) නැවත උත්සාහ කරන්න.`,
                `Paused ${remaining} remaining row(s) due to Firebase Auth's ~100/hour IP limit — retry in ~1 hour or from another network/mobile hotspot.`,
                `மீதமுள்ள ${remaining} வரிசைகள் நிறுத்தப்பட்டன.`
              )
            );
          }
          setBulkProgress({ done: toImport.length, total: toImport.length });
          break;
        }
      }
      setBulkProgress({ done: i + 1, total: toImport.length });
    }

    if (created > 0) {
      await onRefreshStaff?.();
    }

    setBulkImporting(false);
    if (!rateLimited && skipped.length === 0) {
      setBulkRows([]);
      setBulkFileName('');
    } else if (created > 0) {
      setBulkRows((prev) =>
        prev
          .map((r) => {
            const matched =
              (r.nic && createdNicSet.has(normalizeNic(r.nic))) ||
              (r.email && createdEmailSet.has(r.email.trim().toLowerCase()));
            return matched ? { ...r, alreadyExists: true } : r;
          })
          .sort((a, b) => Number(a.alreadyExists) - Number(b.alreadyExists))
      );
    }
    setBulkSkipDetails(skipped);
    setToast({
      type: created > 0 ? 'ok' : 'err',
      text: rateLimited
        ? t(
            lang,
            `නිලධාරීන් ${created}ක් එක් කළා — Firebase Auth පැයකට ගිණුම් ~100 IP සීමාව (too-many-requests) නිසා ඉතිරිය නතර විය. පැය 1කින් නැවත Upload කරන්න (නැතිනම් Mobile Hotspot වැනි වෙනත් IP එකකින් දැන්ම ඉතිරිය එක් කළ හැක).`,
            `Added ${created} officer(s) — paused remaining rows due to Firebase Auth's ~100/hour IP limit (too-many-requests). Wait ~1 hour or switch to another network/hotspot to add the rest.`,
            `${created} சேர்க்கப்பட்டது — Firebase வரம்பு காரணமாக நிறுத்தப்பட்டது.`
          )
        : t(
            lang,
            `නිලධාරීන් ${created}ක් සාර්ථකව අංශයට එක් කළා.${skipped.length > 0 ? ` (${skipped.length} මඟහරින ලදී)` : ''}`,
            `Added ${created} officers to this branch.${skipped.length > 0 ? ` (${skipped.length} skipped)` : ''}`,
            `${created} உத்தியோகத்தர்கள் சேர்க்கப்பட்டனர்.`
          ),
    });
  };

  const handleAssignExistingFromBulk = async () => {
    const existingRows = bulkRows.filter((r) => r.alreadyExists);
    if (existingRows.length === 0) return;

    setBulkImporting(true);
    setBulkProgress({ done: 0, total: existingRows.length });
    setToast(null);
    setBulkSkipDetails([]);

    let assigned = 0;
    const failed: string[] = [];

    for (let i = 0; i < existingRows.length; i++) {
      const row = existingRows[i];
      const match = staffMembers.find(
        (m) =>
          (row.nic && normalizeNic(m.nic || '') === normalizeNic(row.nic)) ||
          (row.email && (m.email || '').toLowerCase() === row.email.trim().toLowerCase())
      );
      if (!match) {
        failed.push(`${row.displayName}: Not found in staff roster`);
        setBulkProgress({ done: i + 1, total: existingRows.length });
        continue;
      }
      try {
        const execFlag = isExecutiveRole(match.role);
        if (!execFlag) {
          const nextRole =
            row.role === 'section_head' || row.role === 'branch_staff_officer' ? row.role : match.role;
          if (isSocial) {
            const nextSecs = Array.from(new Set([...(match.assignedSections || []), ...row.sections]));
            const nextSubs = Array.from(new Set([...(match.assignedSubSections || []), ...row.subSections]));
            await onUpdateStaff(match.uid, {
              role: nextRole,
              assignedSections: nextSecs,
              assignedSubSections: nextSubs,
              customOfficerSubjects: Array.from(
                new Set([...(match.customOfficerSubjects || []), ...row.customSubjects])
              ).slice(0, 25),
              staffDivision: 'සමාජ සේවා අංශය (Social Services Division)',
            });
          } else if (branchId) {
            await onUpdateStaff(match.uid, {
              role: nextRole,
              assignedBranches: [branchId],
              customOfficerSubjects: Array.from(
                new Set([...(match.customOfficerSubjects || []), ...row.customSubjects])
              ).slice(0, 25),
              staffDivision: branchLabel,
            });
          }
          assigned++;
        }
      } catch (err) {
        failed.push(`${row.displayName}: ${err instanceof Error ? err.message : 'Failed'}`);
      }
      setBulkProgress({ done: i + 1, total: existingRows.length });
    }

    setBulkImporting(false);
    setBulkSkipDetails(failed);
    setToast({
      type: assigned > 0 ? 'ok' : 'err',
      text: t(
        lang,
        `දැනටමත් සිටි නිලධාරීන් ${assigned}ක් මෙම අංශයට පවරන ලදී.${failed.length > 0 ? ` (${failed.length} අසාර්ථකයි)` : ''}`,
        `Assigned ${assigned} existing officer(s) to this branch.${failed.length > 0 ? ` (${failed.length} failed)` : ''}`,
        `${assigned} உத்தியோகத்தர்கள் இப்பிரிவில் சேர்க்கப்பட்டனர்.`
      ),
    });
  };

  const handleToggleSectionHead = async (staff: StaffMember) => {
    setBusyUid(staff.uid);
    try {
      const nextRole: StaffRole = staff.role === 'section_head' ? 'subject_officer' : 'section_head';
      await onUpdateStaff(staff.uid, {
        role: nextRole,
        canEditHrPlan: nextRole === 'section_head' ? true : Boolean(staff.canEditHrPlan),
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleStaffOfficer = async (staff: StaffMember) => {
    setBusyUid(staff.uid);
    try {
      const nextRole: StaffRole =
        staff.role === 'branch_staff_officer' ? 'subject_officer' : 'branch_staff_officer';
      await onUpdateStaff(staff.uid, {
        role: nextRole,
        canEditHrPlan: nextRole === 'branch_staff_officer' ? true : Boolean(staff.canEditHrPlan),
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleAddExistingOfficer = async (staff: StaffMember, asHead: boolean) => {
    setBusyUid(staff.uid);
    try {
      // Strict single-branch exclusivity: moving an officer replaces their previous branch completely
      if (isSocial) {
        const detected = mapDivisionStringToBranchesAndSections('Social Services', staff.designation);
        await onUpdateStaff(staff.uid, {
          assignedBranches: [],
          assignedSections: detected.sections.length > 0 ? detected.sections : ['14'],
          assignedSubSections: detected.subSections,
          staffDivision: 'සමාජ සේවා අංශය (Social Services Division)',
          ...(asHead ? { role: 'section_head', canEditHrPlan: true } : {}),
        });
      } else if (branchId) {
        await onUpdateStaff(staff.uid, {
          assignedBranches: [branchId],
          assignedSections: [],
          assignedSubSections: [],
          staffDivision: branchLabel,
          ...(asHead ? { role: 'section_head', canEditHrPlan: true } : {}),
        });
      }
      setToast({
        type: 'ok',
        text: asHead
          ? t(
              lang,
              `${staff.displayName} මෙම අංශයට මාරු කර අංශ ප්‍රධානී ලෙස පත් කළා.`,
              `${staff.displayName} moved here as Section Head.`,
              'பிரிவுத் தலைவராக நியமிக்கப்பட்டார்.'
            )
          : t(
              lang,
              `${staff.displayName} මෙම අංශයට පමණක් මාරු කළා (පෙර අංශයෙන් ඉවත් කරන ලදී).`,
              `${staff.displayName} moved exclusively to this branch.`,
              'இப்பிரிவிற்கு மாற்றப்பட்டார்.'
            ),
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveFromBranch = async (staff: StaffMember) => {
    setBusyUid(staff.uid);
    try {
      if (isSocial) {
        await onUpdateStaff(staff.uid, {
          assignedSections: [],
          assignedSubSections: [],
        });
      } else if (branchId) {
        const currentBrs = Array.isArray(staff.assignedBranches) ? staff.assignedBranches : [];
        await onUpdateStaff(staff.uid, {
          assignedBranches: currentBrs.filter((b) => b !== branchId),
        });
      }
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSsSection = async (staff: StaffMember, sectionId: SectionId) => {
    setBusyUid(staff.uid);
    try {
      const secDef = allSocialSections.find((s) => s.id === sectionId);
      const currentSecs = Array.isArray(staff.assignedSections) ? staff.assignedSections : [];
      const currentSubs = Array.isArray(staff.assignedSubSections) ? staff.assignedSubSections : [];
      const exists = currentSecs.includes(sectionId);
      const nextSecs = exists ? currentSecs.filter((s) => s !== sectionId) : [...currentSecs, sectionId];
      const secSubIds = secDef ? secDef.subSections.map((sub) => sub.id) : [];
      const nextSubs = exists
        ? currentSubs.filter((id) => !secSubIds.includes(id))
        : Array.from(new Set([...currentSubs, ...secSubIds]));
      await onUpdateStaff(staff.uid, { assignedSections: nextSecs, assignedSubSections: nextSubs });
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSsSub = async (staff: StaffMember, sectionId: SectionId, subId: SubSectionId) => {
    setBusyUid(staff.uid);
    try {
      const currentSecs = Array.isArray(staff.assignedSections) ? staff.assignedSections : [];
      const currentSubs = Array.isArray(staff.assignedSubSections) ? staff.assignedSubSections : [];
      const exists = currentSubs.includes(subId);
      const nextSubs = exists ? currentSubs.filter((id) => id !== subId) : [...currentSubs, subId];
      const nextSecs =
        !exists && !currentSecs.includes(sectionId) ? [...currentSecs, sectionId] : currentSecs;
      await onUpdateStaff(staff.uid, { assignedSections: nextSecs, assignedSubSections: nextSubs });
    } finally {
      setBusyUid(null);
    }
  };

  const handleAddSubject = async (staff: StaffMember) => {
    const val = (subjectDraftByUid[staff.uid] || '').trim();
    if (!val) return;
    setBusyUid(staff.uid);
    try {
      const current = Array.isArray(staff.customOfficerSubjects) ? staff.customOfficerSubjects : [];
      if (!current.includes(val)) {
        await onUpdateStaff(staff.uid, { customOfficerSubjects: [...current, val].slice(0, 25) });
      }
      setSubjectDraftByUid((prev) => ({ ...prev, [staff.uid]: '' }));
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveSubject = async (staff: StaffMember, subject: string) => {
    setBusyUid(staff.uid);
    try {
      const current = Array.isArray(staff.customOfficerSubjects) ? staff.customOfficerSubjects : [];
      await onUpdateStaff(staff.uid, { customOfficerSubjects: current.filter((s) => s !== subject) });
    } finally {
      setBusyUid(null);
    }
  };

  const handleTogglePerm = async (
    staff: StaffMember,
    key: 'canCreateBeneficiary' | 'canEditBeneficiary' | 'canDeleteBeneficiary' | 'canExportData'
  ) => {
    setBusyUid(staff.uid);
    try {
      await onUpdateStaff(staff.uid, { [key]: !staff[key] });
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleBranchHrPlan = async (staff: StaffMember) => {
    setBusyUid(staff.uid);
    try {
      const current = Array.isArray(staff.hrPlanBranches) ? staff.hrPlanBranches : [];
      const hasThisBranch = current.includes(branchHrKey);
      const nextBranches = hasThisBranch
        ? current.filter((k) => k !== branchHrKey)
        : [...current, branchHrKey];
      await onUpdateStaff(staff.uid, {
        hrPlanBranches: nextBranches,
        canEditHrPlan: nextBranches.length > 0,
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleAdminChapter = async (staff: StaffMember, chNo: string) => {
    setBusyUid(staff.uid);
    try {
      const current = Array.isArray(staff.adminReportChapters) ? staff.adminReportChapters : [];
      const next = current.includes(chNo)
        ? current.filter((c) => c !== chNo)
        : [...current, chNo].sort();
      await onUpdateStaff(staff.uid, { adminReportChapters: next.slice(0, 16) });
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border space-y-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {toast.text}
            </span>
            <button
              type="button"
              onClick={() => {
                setToast(null);
                setBulkSkipDetails([]);
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {bulkSkipDetails.length > 0 && (
            <ul className="pl-6 list-disc space-y-0.5 text-[11px] font-normal max-h-32 overflow-y-auto opacity-90">
              {bulkSkipDetails.slice(0, 8).map((detail, idx) => (
                <li key={idx}>{detail}</li>
              ))}
              {bulkSkipDetails.length > 8 && (
                <li>... +{bulkSkipDetails.length - 8} more</li>
              )}
            </ul>
          )}
        </div>
      )}

      {/* Section Heads Banner */}
      <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-200 dark:bg-amber-900 flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4 text-amber-900 dark:text-amber-200" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-amber-950 dark:text-amber-100">
              {t(lang, 'අංශ ප්‍රධානීන් (Section Heads)', 'Assigned Section Head(s)', 'பிரிவுத் தலைவர்கள்')} ({sectionHeads.length})
            </p>
            {sectionHeads.length === 0 ? (
              <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
                {t(
                  lang,
                  'තවම අංශ ප්‍රධානියෙකු පත් කර නොමැත. පහත ලැයිස්තුවෙන් හෝ Excel Bulk Upload මඟින් පත් කරන්න.',
                  'No Section Head assigned yet. Promote an officer below or add via Excel upload.',
                  'இன்னும் பிரிவுத் தலைவர் நியமிக்கப்படவில்லை.'
                )}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 mt-1">
                {sectionHeads.map((h) => (
                  <span
                    key={h.uid}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-slate-900 dark:text-white"
                  >
                    <Crown className="w-3 h-3 text-amber-600" />
                    {h.displayName} ({h.designation})
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {canManageFullAccess && (
          <button
            type="button"
            onClick={() => setShowAddExisting((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{t(lang, '+ පවතින නිලධාරියෙකු එක් කරන්න', '+ Add Existing Officer', '+ உத்தியோகத்தர் சேர்')}</span>
          </button>
        )}
      </div>

      {/* Add Existing Officer Picker */}
      {canManageFullAccess && showAddExisting && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              {t(lang, 'වෙනත් නිලධාරීන් සොයා මෙම අංශයට / අංශ ප්‍රධානී ලෙස එක් කරන්න', 'Search & Add Existing Officer to this Branch', 'உத்தியோகத்தரைத் தேடி சேர்க்கவும்')}
            </h4>
            <button type="button" onClick={() => setShowAddExisting(false)} className="p-1 text-slate-500 hover:text-slate-800">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={addExistingSearch}
              onChange={(e) => setAddExistingSearch(e.target.value)}
              placeholder={t(lang, 'NIC, නම හෝ තනතුර සොයන්න...', 'Search NIC, name, or designation...', 'NIC / பெயர் தேடுக...')}
              className="glass-input w-full pl-9 pr-3 py-2 rounded-xl text-xs"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {otherOfficers.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">
                {t(lang, 'ගැලපෙන නිලධාරීන් නොමැත.', 'No matching officers found.', 'உத்தியோகத்தர்கள் இல்லை.')}
              </p>
            ) : (
              otherOfficers.map((off) => (
                <div key={off.uid} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{off.displayName}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {off.designation} · {off.nic || off.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyUid === off.uid}
                      onClick={() => handleAddExistingOfficer(off, false)}
                      className="px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/60 text-purple-900 dark:text-purple-100 border border-purple-300 dark:border-purple-700 font-semibold cursor-pointer"
                    >
                      {t(lang, '+ නිලධාරී', '+ Officer', '+ சேர்')}
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === off.uid}
                      onClick={() => handleAddExistingOfficer(off, true)}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                    >
                      {t(lang, '+ අංශ ප්‍රධානී', '+ Section Head', '+ தலைவர்')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Excel Bulk Upload for This Branch */}
      {canManageFullAccess && onProvisionOfficer && (
      <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-300 dark:border-sky-800 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-xs font-extrabold text-sky-950 dark:text-sky-100 flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-sky-700 dark:text-sky-300" />
              <span>
                {isSocial
                  ? t(
                      lang,
                      'සමාජ සේවා අංශයට Excel Bulk Upload (තනතුර අනුව කොටස් ස්වයංක්‍රීයව හඳුනාගනී)',
                      'Social Services Excel Bulk Upload (Auto-maps Sections by Designation)',
                      'சமூக சேவை Excel மொத்தப் பதிவேற்றம்'
                    )
                  : t(
                      lang,
                      `${branchLabel} — Excel Bulk Upload (තනතුර ස්වයංක්‍රීයව හඳුනාගනී)`,
                      `${branchLabel} — Excel Bulk Upload (Auto-detects Designation & Role)`,
                      `${branchLabel} — Excel மொத்தப் பதிவேற்றம்`
                    )}
              </span>
            </h4>
            <p className="text-[11px] text-sky-900/80 dark:text-sky-200/80 mt-0.5">
              {isSocial
                ? t(
                    lang,
                    'තනතුර (Designation) අනුව පරිසර, බෞද්ධ, ආපදා, සංස්කෘතික, සමාජ සේවා, වැඩිහිටි, විශෝධන ඇතුළු කොටස් 16 හා උප කොටස් ස්වයංක්‍රීයව ලබා දේ.',
                    'Automatically maps designations (Elderly, Buddhist, Disaster, Cultural, Social Service, etc.) to their matching 01–16 sections and sub-sections.',
                    'பதவியின் அடிப்படையில் 01–16 பிரிவுகள் தானாகவே ஒதுக்கப்படும்.'
                  )
                : t(
                    lang,
                    'අංශ ප්‍රධානී, සංවර්ධන නිලධාරි, කළමනාකරණ සේවා වැනි තනතුරු හඳුනාගෙන මෙම අංශයට ගිණුම් සාදයි.',
                    'Detects designations and roles (Section Head, Records Officer, Subject Officer) and assigns officers straight to this branch.',
                    'பதவி மற்றும் பங்கைக் கண்டறிந்து இப்பிரிவில் சேர்க்கும்.'
                  )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={defaultTempPassword}
              onChange={(e) => setDefaultTempPassword(e.target.value)}
              placeholder="Default Pass"
              className="px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-950 text-xs font-mono-tabular w-32 text-slate-900 dark:text-white"
              title={t(lang, 'තාවකාලික මුරපදය', 'Default Temp Password', 'தற்காலிக கடவுச்சொல்')}
            />
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 text-xs font-semibold text-sky-900 dark:text-sky-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t(lang, 'Sample Excel', 'Template', 'மாதிரி')}</span>
            </button>
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold">
              <Upload className="w-3.5 h-3.5" />
              <span>{t(lang, 'Excel Upload', 'Upload .xlsx', 'பதிவேற்றம்')}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {bulkRows.length > 0 && (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {bulkFileName} — {bulkRows.filter((r) => !r.alreadyExists).length}{' '}
                {t(lang, 'නව එක් කිරීමට සූදානම්', 'new ready', 'புதிய கணக்குகள்')}
                {' · '}
                {bulkRows.filter((r) => r.alreadyExists).length}{' '}
                {t(lang, 'දැනටමත් ඇත', 'already exist', 'ஏற்கனவே உள்ளது')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkRows([]);
                    setBulkFileName('');
                    setBulkSkipDetails([]);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Clear', 'அழி')}
                </button>
                {bulkRows.some((r) => r.alreadyExists) && (
                  <button
                    type="button"
                    disabled={bulkImporting}
                    onClick={handleAssignExistingFromBulk}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>
                      {t(
                        lang,
                        `පවතින (${bulkRows.filter((r) => r.alreadyExists).length}) අංශයට පවරන්න`,
                        `Assign Existing (${bulkRows.filter((r) => r.alreadyExists).length})`,
                        `உள்ளவர்களைச் சேர்`
                      )}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={bulkImporting || bulkRows.every((r) => r.alreadyExists)}
                  onClick={handleRunBulkUpload}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {bulkImporting
                      ? `${bulkProgress.done}/${bulkProgress.total}...`
                      : t(lang, 'සියල්ල අංශයට එක් කරන්න', 'Provision & Add to Branch', 'அனைத்தையும் சேர்')}
                  </span>
                </button>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-[11px]">
              {bulkRows.map((row, idx) => (
                <div key={`${row.nic || row.email}-${idx}`} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 dark:text-white">{row.displayName}</span>
                    <span className="text-slate-600 dark:text-slate-300 ml-2">
                      {row.designation} · {row.nic || row.email}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {row.alreadyExists ? (
                      <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100 font-semibold">
                        {t(lang, 'දැනටමත් ඇත', 'Exists', 'உள்ளது')}
                        {(() => {
                          const existing = staffMembers.find(
                            (m) => normalizeNic(m.nic || '') === normalizeNic(row.nic || '')
                          );
                          return existing?.staffDivision ? ` (${existing.staffDivision})` : '';
                        })()}
                      </span>
                    ) : (
                      <>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            row.role === 'section_head'
                              ? 'bg-amber-200 text-amber-950'
                              : 'bg-purple-100 text-purple-900 dark:bg-purple-900/60 dark:text-purple-100'
                          }`}
                        >
                          {STAFF_ROLE_LABELS[row.role]?.[lang]}
                        </span>
                        {isSocial && row.sections.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 font-semibold">
                            {t(lang, 'කොටස්:', 'Sec:', 'பிரிவு:')} {row.sections.join(', ')}
                            {row.subSections.length > 0 ? ` (${row.subSections.length} sub)` : ''}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Officers Access Matrix for This Branch */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-purple-700 dark:text-purple-300" />
            <span>
              {t(lang, 'අංශයේ නිලධාරීන් සහ කොටස් ප්‍රවේශය', 'Branch Officers & Section Access', 'பிரிவு உத்தியோகத்தர்கள் & அணுகல்')} ({filteredOfficers.length})
            </span>
          </h4>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'නිලධාරියා සොයන්න...', 'Search officer...', 'தேடுக...')}
              className="glass-input w-full pl-8 pr-3 py-1.5 rounded-xl text-xs"
            />
          </div>
        </div>

        {filteredOfficers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
            {t(
              lang,
              'මෙම අංශයට තවම නිලධාරීන් පවරා නොමැත. ඉහත Excel Upload හෝ "+ පවතින නිලධාරියෙකු එක් කරන්න" භාවිතා කරන්න.',
              'No officers assigned to this branch yet. Use Excel Bulk Upload or "+ Add Existing Officer" above.',
              'இன்னும் உத்தியோகத்தர்கள் ஒதுக்கப்படவில்லை.'
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOfficers.map((staff) => {
              const isBusy = busyUid === staff.uid;
              const isHead = staff.role === 'section_head';
              const isExec = isExecutiveRole(staff.role);
              const assignedSecs = Array.isArray(staff.assignedSections) ? staff.assignedSections : [];
              const assignedSubs = Array.isArray(staff.assignedSubSections) ? staff.assignedSubSections : [];
              const customSubjects = Array.isArray(staff.customOfficerSubjects) ? staff.customOfficerSubjects : [];
              const expSec = expandedSecByUid[staff.uid] || null;

              return (
                <div
                  key={staff.uid}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    isHead
                      ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm text-slate-950 dark:text-white">{staff.displayName}</p>
                        {isHead && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-200 dark:bg-amber-800 text-amber-950 dark:text-amber-100 text-[10px] font-bold">
                            <Crown className="w-3 h-3" />
                            {t(lang, 'අංශ ප්‍රධානී', 'Section Head', 'பிரிவுத் தலைவர்')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {staff.designation} · {staff.nic || staff.email}
                      </p>
                    </div>

                    {!isExec && canManageFullAccess && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleStaffOfficer(staff)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            staff.role === 'branch_staff_officer'
                              ? 'bg-indigo-700 text-white border-indigo-800'
                              : 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700 hover:bg-indigo-50'
                          }`}
                        >
                          <span>
                            {staff.role === 'branch_staff_officer'
                              ? t(lang, '✓ මාණ්ඩලික නිලධාරී', '✓ Staff Grade', '✓ பதவி நிலை')
                              : t(lang, '+ මාණ්ඩලික නිලධාරී', '+ Staff Grade', '+ பதவி நிலை')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleSectionHead(staff)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            isHead
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 hover:bg-amber-50'
                          }`}
                        >
                          <Crown className="w-3 h-3" />
                          <span>
                            {isHead
                              ? t(lang, 'අංශ ප්‍රධානී ඉවත් කරන්න', 'Demote Head', 'நீக்கு')
                              : t(lang, 'අංශ ප්‍රධානී කරන්න', 'Make Section Head', 'தலைவராக்கு')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRemoveFromBranch(staff)}
                          title={t(lang, 'මෙම අංශයෙන් ඉවත් කරන්න', 'Remove from branch', 'பிரிவிலிருந்து நீக்கு')}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Branch-Level HR Plan & Admin Report Chapter Nomination (Section Head + Admin) */}
                  {!isExec && (() => {
                    const hrList = Array.isArray(staff.hrPlanBranches) ? staff.hrPlanBranches : [];
                    const hasHrForBranch = hrList.includes(branchHrKey);
                    const chList = Array.isArray(staff.adminReportChapters) ? staff.adminReportChapters : [];
                    const isChExpanded = expandedChaptersUid === staff.uid;
                    return (
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleBranchHrPlan(staff)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                              hasHrForBranch
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 border-purple-300 dark:border-purple-700'
                            }`}
                          >
                            {hasHrForBranch ? '✓ ' : '+ '}
                            {t(lang, 'මෙම අංශයේ HR සැලැස්මට ප්‍රවේශය', 'HR Plan Access (This Branch)', 'HR திட்ட அணுகல்')}
                          </button>

                          <button
                            type="button"
                            onClick={() => setExpandedChaptersUid(isChExpanded ? null : staff.uid)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer inline-flex items-center gap-1 ${
                              chList.length > 0
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                            }`}
                          >
                            <span>
                              {t(lang, 'පාලන වාර්තා පරිච්ඡේද', 'Admin Report Ch.', 'நிருவாக அறிக்கை')} ({chList.length}/16)
                            </span>
                            {isChExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                          </button>
                        </div>

                        {isChExpanded && (
                          <div className="p-2.5 rounded-xl bg-amber-50/75 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 flex flex-wrap gap-1.5">
                            <span className="w-full text-[10px] font-bold text-amber-950 dark:text-amber-100">
                              {t(lang, 'මෙම නිලධාරියාට පවරන පාලන වාර්තා පරිච්ඡේද (01–16) තෝරන්න:', 'Select Admin Report Chapters (01–16) for this officer:', 'அறிக்கை அத்தியாயங்களைத் தேர்க:')}
                            </span>
                            {ADMIN_REPORT_CHAPTERS_16.map((ch) => {
                              const on = chList.includes(ch.chapterNo);
                              return (
                                <button
                                  key={ch.chapterNo}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleAdminChapter(staff, ch.chapterNo)}
                                  title={lang === 'si' ? ch.titleSi : ch.titleEn}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                                    on
                                      ? 'bg-amber-700 text-white border-amber-700'
                                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  {ch.chapterNo}. {(lang === 'si' ? ch.titleSi : ch.titleEn).slice(0, 18)}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Quick Record Permissions (Admin Only) */}
                  {!isExec && canManageFullAccess && (
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { k: 'canCreateBeneficiary', label: t(lang, 'එක් කරන්න (Create)', 'Create', 'உருவாக்கு') },
                          { k: 'canEditBeneficiary', label: t(lang, 'සංස්කරණය (Edit)', 'Edit', 'திருத்து') },
                          { k: 'canDeleteBeneficiary', label: t(lang, 'මකන්න (Delete)', 'Delete', 'நீக்கு') },
                          { k: 'canExportData', label: t(lang, 'Print / Excel', 'Export', 'ஏற்றுமதி') },
                        ] as const
                      ).map((p) => {
                        const on = Boolean(staff[p.k]);
                        return (
                          <button
                            key={p.k}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTogglePerm(staff, p.k)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                              on
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {on ? '✓ ' : '+ '}
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Per-Branch Custom Subjects OR Social Services 16 Section Matrix (Admin Only) */}
                  {canManageFullAccess && isSocial && !isExec ? (
                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                        {t(
                          lang,
                          `සමාජ සේවා විෂය කොටස් ප්‍රවේශය (${allSocialSections.length})`,
                          `Social Services Section Access (${allSocialSections.length})`,
                          `சமூக சேவைப் பிரிவுகள் (${allSocialSections.length})`
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {allSocialSections.map((sec) => {
                          const secId = sec.id as SectionId;
                          const on = assignedSecs.includes(secId);
                          const isExp = expSec === secId;
                          return (
                            <div key={sec.id} className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleSsSection(staff, secId)}
                                className={`px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                                  on
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {sec.id}. {lang === 'si' ? sec.shortSi : lang === 'ta' ? sec.shortTa : sec.shortEn}
                              </button>
                              {sec.subSections.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSecByUid((prev) => ({
                                      ...prev,
                                      [staff.uid]: isExp ? null : secId,
                                    }))
                                  }
                                  className="px-1 py-1 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  {isExp ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {expSec && (() => {
                        const secObj = allSocialSections.find((s) => s.id === expSec);
                        if (!secObj || secObj.subSections.length === 0) return null;
                        return (
                          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap gap-1.5">
                            <span className="w-full text-[10px] font-bold text-emerald-900 dark:text-emerald-200 mb-0.5">
                              {getSectionLabel(secObj, lang)} — {t(lang, 'උප කොටස්', 'Sub-sections', 'துணைப் பிரிவுகள்')}
                            </span>
                            {secObj.subSections.map((sub) => {
                              const on = assignedSubs.includes(sub.id);
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleSsSub(staff, expSec, sub.id)}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                                    on
                                      ? 'bg-emerald-700 text-white border-emerald-700'
                                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  {getSubSectionLabel(sub, lang)}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  ) : canManageFullAccess && !isExec ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] font-bold text-slate-500 mr-1">
                        {t(lang, 'පැවරූ විෂයයන්:', 'Assigned Subjects:', 'விடயங்கள்:')}
                      </span>
                      {customSubjects.map((subj) => (
                        <span
                          key={subj}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-100 dark:bg-cyan-900/50 text-cyan-950 dark:text-cyan-100 text-[10px] font-semibold"
                        >
                          {subj}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveSubject(staff, subj)}
                            className="hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={subjectDraftByUid[staff.uid] || ''}
                        onChange={(e) =>
                          setSubjectDraftByUid((prev) => ({ ...prev, [staff.uid]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSubject(staff);
                          }
                        }}
                        placeholder={t(lang, '+ විෂයයක් එක් කරන්න', '+ Add subject', '+ விடயம்')}
                        className="glass-input px-2 py-0.5 rounded-lg text-[11px] w-40"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !(subjectDraftByUid[staff.uid] || '').trim()}
                        onClick={() => handleAddSubject(staff)}
                        className="px-2 py-0.5 rounded-lg bg-purple-700 text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
