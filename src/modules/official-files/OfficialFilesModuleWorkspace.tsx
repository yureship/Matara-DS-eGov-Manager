import React, { useState, useMemo, useEffect } from 'react';
import {
  FolderOpen,
  Plus,
  Search,
  FileText,
  Archive,
  ArrowRightLeft,
  ClipboardList,
  BarChart3,
  CheckCircle2,
  UserCheck,
  Printer,
  Layers,
  Clock,
  Check,
  X,
  FileCheck2,
  RotateCcw,
  Send,
  History,
  Lock,
  Unlock,
  AlertCircle,
  QrCode,
  FileUp,
} from 'lucide-react';
import { extractPdfTextLines, parseOfficialFileFromText } from '../../utils/pdfAutofill';
import { DigitalQrApprovalStamp } from '../../components/DigitalQrApprovalStamp';
import {
  OfficialFileRecord,
  ArchiveRecord,
  FileHandoverEntry,
  FileMovementLog,
  FileType,
  FileStatus,
  FilePriority,
} from './types';
import {
  INITIAL_OFFICIAL_FILES,
  INITIAL_ARCHIVE_RECORDS,
  INITIAL_HANDOVERS,
  INITIAL_MOVEMENT_LOGS,
} from './officialFilesMockData';
import { DS_BRANCHES_8, SERVICE_SECTIONS_16 } from '../../utils/sriLankaUtils';
import { SaveToMyDriveButton } from '../../components/SaveToMyDriveButton';
import { buildRowsWordDocBlob } from '../../services/userDriveService';

export type Lang = 'si' | 'ta' | 'en';

export interface OfficialFilesModuleWorkspaceProps {
  mainLang: Lang;
  mainTheme: 'light' | 'dark';
  currentUser?: { fullName: string; designation: string; division: string; nic?: string };
  staffList?: Array<{
    fullName?: string;
    displayName?: string;
    designation: string;
    staffDivision?: string;
    nic?: string;
  }>;
}

type OFMSTab = 'dashboard' | 'registry' | 'transfer' | 'archive' | 'register' | 'reports';

interface PersistedOFMSState {
  files: OfficialFileRecord[];
  archives: ArchiveRecord[];
  handovers: FileHandoverEntry[];
  movementLogs: FileMovementLog[];
}

const OFMS_STORAGE_KEY = 'matara_ds_ofms_state_v1';

const SPECIAL_OFFICE_UNITS: string[] = [
  'සැලසුම් හා සංඛ්‍යාලේඛන අංශය (Planning & Statistics)',
  'තොරතුරු තාක්ෂණ ඒකකය (ICT & Systems)',
  'ජාතික හැඳුනුම්පත් ඒකකය (NIC Unit)',
  'ප්‍රාදේශීය ලේකම් / විධායක අංශය (Executive / DS Office)',
  'ලේඛනාගාරය හා තැපැල් ඒකකය (Record Room & Mail)',
  'ප්‍රසම්පාදන හා ගබඩා අංශය (Procurement & Stores)',
];

const CORE_BRANCH_LABELS: string[] = DS_BRANCHES_8.map((b) =>
  b.id === 'B06' ? 'ඉඩම් අංශය (Land Division)' : `${b.shortSi} (${b.shortEn})`
);

const SERVICE_SECTION_LABELS: string[] = SERVICE_SECTIONS_16.map((s) =>
  s.id === '14'
    ? 'සමාජ සේවා අංශය (Social Services)'
    : `${s.id}. ${s.shortSi} (${s.shortEn})`
);

function getTodayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNowTimestamp(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 16);
}

function computeDisposalDate(baseDate: string, retention: string): string {
  if (retention.includes('ස්ථිර') || retention.toLowerCase().includes('permanent')) {
    return 'ස්ථිර (Permanent)';
  }
  const match = retention.match(/(\d+)/);
  const years = match ? parseInt(match[1], 10) : 5;
  const d = new Date(baseDate || getTodayDate());
  if (Number.isNaN(d.getTime())) return getTodayDate();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}

function loadInitialOFMSState(): PersistedOFMSState {
  try {
    const raw = localStorage.getItem(OFMS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedOFMSState>;
      if (
        Array.isArray(parsed.files) &&
        Array.isArray(parsed.archives) &&
        Array.isArray(parsed.handovers) &&
        Array.isArray(parsed.movementLogs)
      ) {
        return {
          files: parsed.files,
          archives: parsed.archives,
          handovers: parsed.handovers,
          movementLogs: parsed.movementLogs,
        };
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return {
    files: INITIAL_OFFICIAL_FILES,
    archives: INITIAL_ARCHIVE_RECORDS,
    handovers: INITIAL_HANDOVERS,
    movementLogs: INITIAL_MOVEMENT_LOGS,
  };
}

interface OfmsOfficerOption {
  name: string;
  designation: string;
  division: string;
  nic?: string;
}

interface OfmsOfficerSearchInputProps {
  value: string;
  onChange: (val: string) => void;
  officers: OfmsOfficerOption[];
  placeholder?: string;
  required?: boolean;
}

function OfmsOfficerSearchInput({
  value,
  onChange,
  officers,
  placeholder = 'නම හෝ NIC කොටසක් ටයිප් කර තෝරන්න...',
  required = false,
}: OfmsOfficerSearchInputProps) {
  const [focused, setFocused] = useState(false);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return officers.slice(0, 8);
    return officers
      .filter(
        (o) =>
          o.name.toLowerCase().includes(q) ||
          (o.nic && o.nic.toLowerCase().includes(q)) ||
          o.designation.toLowerCase().includes(q) ||
          o.division.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [value, officers]);

  const exactMatch = useMemo(
    () => officers.find((o) => o.name.toLowerCase() === value.trim().toLowerCase()),
    [officers, value]
  );

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          required={required}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 180)}
          onChange={(e) => {
            onChange(e.target.value);
            setFocused(true);
          }}
          placeholder={placeholder}
          className="w-full pl-8 pr-7 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            title="Clear"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {exactMatch && (
        <p className="mt-1 text-[10px] text-teal-700 dark:text-teal-300 font-medium truncate">
          {exactMatch.designation}
          {exactMatch.nic ? ` · NIC: ${exactMatch.nic}` : ''}
          {exactMatch.division ? ` · ${exactMatch.division}` : ''}
        </p>
      )}

      {focused && matches.length > 0 && (
        <div className="absolute z-[100] left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
          {matches.map((off) => (
            <button
              key={`${off.name}-${off.nic || ''}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(off.name);
                setFocused(false);
              }}
              className="w-full text-left px-3 py-2 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {off.name}
                </span>
                {off.nic && (
                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300 font-mono text-[10px] font-bold">
                    {off.nic}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {off.designation}
                {off.division ? ` · ${off.division}` : ''}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function OfficialFilesModuleWorkspace({
  mainLang,
  mainTheme: _mainTheme,
  currentUser,
  staffList = [],
}: OfficialFilesModuleWorkspaceProps) {
  const [lang, setLang] = useState<Lang>(mainLang);
  useEffect(() => {
    setLang(mainLang);
  }, [mainLang]);

  const [initialState] = useState<PersistedOFMSState>(() => loadInitialOFMSState());

  const [activeTab, setActiveTab] = useState<OFMSTab>('dashboard');
  const [files, setFiles] = useState<OfficialFileRecord[]>(initialState.files);
  const [archives, setArchives] = useState<ArchiveRecord[]>(initialState.archives);
  const [handovers, setHandovers] = useState<FileHandoverEntry[]>(initialState.handovers);
  const [movementLogs, setMovementLogs] = useState<FileMovementLog[]>(initialState.movementLogs);

  // Persist to localStorage whenever state updates
  useEffect(() => {
    try {
      const payload: PersistedOFMSState = { files, archives, handovers, movementLogs };
      localStorage.setItem(OFMS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [files, archives, handovers, movementLogs]);

  // Inline feedback banner
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
    window.setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL');

  // Modals & Interactive Workflow State
  const [showAddFileModal, setShowAddFileModal] = useState(false);
  const [selectedFileForDetail, setSelectedFileForDetail] = useState<OfficialFileRecord | null>(null);
  const [selectedClearanceOfficer, setSelectedClearanceOfficer] = useState<string>('');
  const [clearanceOfficerSearch, setClearanceOfficerSearch] = useState<string>('');
  const [qrHandoverReceipt, setQrHandoverReceipt] = useState<FileHandoverEntry | null>(null);

  // Handover Modal (supports single file, bulk files, or picker from Register tab)
  const [handoverModalState, setHandoverModalState] = useState<{
    mode: 'single' | 'bulk' | 'pick';
    files: OfficialFileRecord[];
    pickedFileId: string;
    handingOverOfficer: string;
    takingOverOfficer: string;
    newDivision: string;
    newLocation: string;
    transferDate: string;
    completionMode: 'COMPLETED' | 'PENDING';
    notes: string;
  } | null>(null);

  // Archive Modal (can be opened from a file OR from Archive tab with file picker)
  const [archiveModalState, setArchiveModalState] = useState<{
    pickedFileId: string;
    boxNumber: string;
    rackNumber: string;
    shelfLocation: string;
    archiveReference: string;
    retentionPeriod: string;
    disposalDueDate: string;
    archivedDate: string;
    recordsOfficer: string;
  } | null>(null);

  // Issue-Out Archive Modal
  const [issueArchiveModalState, setIssueArchiveModalState] = useState<{
    archive: ArchiveRecord;
    issuedTo: string;
    issuedDate: string;
    returnDueDate: string;
    issueReason: string;
  } | null>(null);

  // Report Preview Modal
  const [activeReportIndex, setActiveReportIndex] = useState<number | null>(null);

  // New File Form state
  const [newFileNumber, setNewFileNumber] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDivision, setNewDivision] = useState(CORE_BRANCH_LABELS[0] || 'ආයතන අංශය (Establishments)');
  const [newFileType, setNewFileType] = useState<FileType>('SUBJECT');
  const [newOpenDate, setNewOpenDate] = useState(getTodayDate());
  const [newPriority, setNewPriority] = useState<FilePriority>('NORMAL');
  const [newCustodian, setNewCustodian] = useState(currentUser?.fullName || '');
  const [newLocation, setNewLocation] = useState('ප්‍රධාන කාර්යාලය');
  const [newRemarks, setNewRemarks] = useState('');
  const [newFileError, setNewFileError] = useState('');

  // Translations helper
  const t = (si: string, en: string, ta: string) => {
    if (lang === 'si') return si;
    if (lang === 'ta') return ta;
    return en;
  };

  // Dynamic Divisions across the entire Matara DS Office
  const customDivisionsFromStaff = useMemo(() => {
    const known = new Set([...CORE_BRANCH_LABELS, ...SERVICE_SECTION_LABELS, ...SPECIAL_OFFICE_UNITS]);
    const extras = new Set<string>();
    staffList.forEach((s) => {
      const div = s.staffDivision?.trim();
      if (div && !known.has(div)) extras.add(div);
    });
    files.forEach((f) => {
      const div = f.division?.trim();
      if (div && !known.has(div)) extras.add(div);
    });
    return Array.from(extras);
  }, [staffList, files]);

  const allOfficeDivisions = useMemo(() => {
    return [
      ...CORE_BRANCH_LABELS,
      ...SERVICE_SECTION_LABELS,
      ...SPECIAL_OFFICE_UNITS,
      ...customDivisionsFromStaff,
    ];
  }, [customDivisionsFromStaff]);

  // Divisions currently present in registered files (for Dashboard distribution)
  const fileDivisions = useMemo(() => {
    const set = new Set(files.map((f) => f.division));
    return Array.from(set);
  }, [files]);

  // Complete deduplicated officers list from staffList + files + currentUser
  const allOfficers = useMemo(() => {
    const map = new Map<string, OfmsOfficerOption>();

    const addOfficer = (rawName?: string, designation?: string, division?: string, nic?: string) => {
      const name = rawName?.trim();
      if (!name) return;
      const existing = map.get(name);
      if (!existing) {
        map.set(name, {
          name,
          designation: designation?.trim() || 'නිලධාරී',
          division: division?.trim() || '',
          nic: nic?.trim() || '',
        });
      } else {
        if (!existing.nic && nic?.trim()) existing.nic = nic.trim();
        if (existing.designation === 'නිලධාරී' && designation?.trim()) {
          existing.designation = designation.trim();
        }
        if (!existing.division && division?.trim()) existing.division = division.trim();
      }
    };

    if (currentUser?.fullName) {
      addOfficer(currentUser.fullName, currentUser.designation, currentUser.division, currentUser.nic);
    }

    staffList.forEach((s) => {
      addOfficer(s.fullName || s.displayName, s.designation, s.staffDivision, s.nic);
    });

    files.forEach((f) => {
      addOfficer(f.currentCustodian, 'ගොනු භාරකරු', f.division);
      addOfficer(f.createdOfficer, 'ආරම්භක නිලධාරී', f.division);
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [currentUser, staffList, files]);

  const filteredClearanceOfficers = useMemo(() => {
    const q = clearanceOfficerSearch.trim().toLowerCase();
    if (!q) return allOfficers;
    return allOfficers.filter(
      (off) =>
        off.name.toLowerCase().includes(q) ||
        (off.nic && off.nic.toLowerCase().includes(q)) ||
        off.designation.toLowerCase().includes(q) ||
        off.division.toLowerCase().includes(q)
    );
  }, [allOfficers, clearanceOfficerSearch]);

  // Filtered files
  const filteredFiles = useMemo(() => {
    return files.filter((f) => {
      const q = searchQuery.toLowerCase();
      const matchQuery =
        !searchQuery ||
        f.fileNumber.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        f.subject.toLowerCase().includes(q) ||
        f.currentCustodian.toLowerCase().includes(q) ||
        f.division.toLowerCase().includes(q);
      const matchDiv = selectedDivisionFilter === 'ALL' || f.division === selectedDivisionFilter;
      const matchType = selectedTypeFilter === 'ALL' || f.fileType === selectedTypeFilter;
      const matchStatus = selectedStatusFilter === 'ALL' || f.status === selectedStatusFilter;
      return matchQuery && matchDiv && matchType && matchStatus;
    });
  }, [files, searchQuery, selectedDivisionFilter, selectedTypeFilter, selectedStatusFilter]);

  // Non-archived files available to archive
  const archivableFiles = useMemo(() => {
    return files.filter((f) => f.status !== 'ARCHIVED');
  }, [files]);

  // Active/Closed files available for handover
  const transferableFiles = useMemo(() => {
    return files.filter((f) => f.status !== 'ARCHIVED');
  }, [files]);

  // KPIs
  const totalFilesCount = files.length;
  const activeFilesCount = files.filter((f) => f.status === 'ACTIVE').length;
  const archiveFilesCount = archives.length;
  const pendingHandoversCount = handovers.filter((h) => h.status === 'PENDING').length;

  // Held files for selected clearance officer
  const officerHeldFiles = useMemo(() => {
    if (!selectedClearanceOfficer) return [];
    const target = selectedClearanceOfficer.toLowerCase();
    return files.filter(
      (f) =>
        f.status !== 'ARCHIVED' &&
        (f.currentCustodian.toLowerCase().includes(target) || target.includes(f.currentCustodian.toLowerCase()))
    );
  }, [files, selectedClearanceOfficer]);

  // Open Handover Modal helpers
  const openSingleHandoverModal = (file: OfficialFileRecord) => {
    setHandoverModalState({
      mode: 'single',
      files: [file],
      pickedFileId: file.id,
      handingOverOfficer: file.currentCustodian,
      takingOverOfficer: '',
      newDivision: file.division,
      newLocation: file.location,
      transferDate: getTodayDate(),
      completionMode: 'COMPLETED',
      notes: '',
    });
  };

  const openBulkHandoverModal = (heldFiles: OfficialFileRecord[], officerName: string) => {
    if (heldFiles.length === 0) return;
    setHandoverModalState({
      mode: 'bulk',
      files: heldFiles,
      pickedFileId: heldFiles[0].id,
      handingOverOfficer: officerName,
      takingOverOfficer: '',
      newDivision: heldFiles[0].division,
      newLocation: heldFiles[0].location,
      transferDate: getTodayDate(),
      completionMode: 'COMPLETED',
      notes: `${officerName} ගේ ස්ථාන මාරු නිශ්කාශනය යටතේ සමූහ භාරදීම.`,
    });
  };

  const openPickHandoverModal = () => {
    const first = transferableFiles[0];
    if (!first) {
      showFeedback('error', 'භාරදීමට සක්‍රීය ලිපිගොනු නොමැත.');
      return;
    }
    setHandoverModalState({
      mode: 'pick',
      files: [first],
      pickedFileId: first.id,
      handingOverOfficer: first.currentCustodian,
      takingOverOfficer: '',
      newDivision: first.division,
      newLocation: first.location,
      transferDate: getTodayDate(),
      completionMode: 'COMPLETED',
      notes: '',
    });
  };

  const openArchiveModal = (file?: OfficialFileRecord) => {
    const target = file || archivableFiles[0];
    if (!target) {
      showFeedback('error', 'ලේඛනාගාරයට යොමු කිරීමට සක්‍රීය/වසා දැමූ ලිපිගොනු නොමැත.');
      return;
    }
    const today = getTodayDate();
    const defaultRetention = 'වසර 5';
    const nextSeq = String(archives.length + 1).padStart(3, '0');
    setArchiveModalState({
      pickedFileId: target.id,
      boxNumber: `BOX-${String(Math.ceil((archives.length + 1) / 5)).padStart(2, '0')}`,
      rackNumber: 'RACK-A',
      shelfLocation: 'Shelf 01',
      archiveReference: `MAT/DS/ARC/${today.slice(0, 4)}/${nextSeq}`,
      retentionPeriod: defaultRetention,
      disposalDueDate: computeDisposalDate(today, defaultRetention),
      archivedDate: today,
      recordsOfficer: currentUser?.fullName || 'ලේඛනාගාර නිලධාරී',
    });
  };

  // Handle Create New File
  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNum = newFileNumber.trim();
    const trimmedName = newFileName.trim();
    if (!trimmedNum || !trimmedName) {
      setNewFileError('ගොනු අංකය සහ ගොනු නම අනිවාර්යයෙන්ම ඇතුළත් කරන්න.');
      return;
    }
    if (files.some((f) => f.fileNumber.toLowerCase() === trimmedNum.toLowerCase())) {
      setNewFileError(`"${trimmedNum}" ගොනු අංකය දැනටමත් පද්ධතියේ ලියාපදිංචි වී ඇත.`);
      return;
    }
    setNewFileError('');

    const newRecord: OfficialFileRecord = {
      id: `f-${Date.now()}`,
      fileNumber: trimmedNum,
      fileName: trimmedName,
      subject: newSubject.trim() || 'සාමාන්‍ය විෂය',
      division: newDivision,
      fileType: newFileType,
      openDate: newOpenDate || getTodayDate(),
      createdOfficer: currentUser?.fullName || 'ප්‍රධාන නිලධාරී',
      currentCustodian: newCustodian.trim() || currentUser?.fullName || 'නිලධාරී',
      location: newLocation.trim() || newDivision,
      status: 'ACTIVE',
      priority: newPriority,
      remarks: newRemarks.trim(),
      createdAt: new Date().toISOString(),
    };

    setFiles((prev) => [newRecord, ...prev]);
    setMovementLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        fileNumber: newRecord.fileNumber,
        action: 'REGISTRATION',
        actor: newRecord.createdOfficer,
        timestamp: getNowTimestamp(),
        details: `නව ලිපිගොනුව ලියාපදිංචි කරන ලදී (${newRecord.division}).`,
      },
      ...prev,
    ]);

    setNewFileNumber('');
    setNewFileName('');
    setNewSubject('');
    setNewRemarks('');
    setNewPriority('NORMAL');
    setNewOpenDate(getTodayDate());
    setShowAddFileModal(false);
    showFeedback('success', `ලිපිගොනුව (${newRecord.fileNumber}) සාර්ථකව ලියාපදිංචි කරන ලදී.`);
  };

  // Handle Submit Handover
  const handleSubmitHandover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverModalState) return;
    const taker = handoverModalState.takingOverOfficer.trim();
    if (!taker) return;

    const targetFiles =
      handoverModalState.mode === 'pick'
        ? files.filter((f) => f.id === handoverModalState.pickedFileId)
        : handoverModalState.files;

    if (targetFiles.length === 0) return;

    const isCompleted = handoverModalState.completionMode === 'COMPLETED';
    const nowTs = getNowTimestamp();

    const newHandoverEntries: FileHandoverEntry[] = targetFiles.map((f, idx) => ({
      id: `ho-${Date.now()}-${idx}`,
      fileNumber: f.fileNumber,
      fileName: f.fileName,
      handingOverOfficer: handoverModalState.handingOverOfficer.trim() || f.currentCustodian,
      takingOverOfficer: taker,
      oldDivision: f.division,
      newDivision: handoverModalState.newDivision || f.division,
      transferDate: handoverModalState.transferDate || getTodayDate(),
      status: isCompleted ? 'COMPLETED' : 'PENDING',
      confirmedByHander: true,
      confirmedByTaker: isCompleted,
      approvedByAuthority: isCompleted,
      notes: handoverModalState.notes.trim() || (isCompleted ? 'සම්පූර්ණ කරන ලද භාරදීම.' : 'භාරගැනීමේ තහවුරු කිරීම අපේක්ෂිතයි.'),
    }));

    const newLogs: FileMovementLog[] = targetFiles.map((f, idx) => ({
      id: `log-${Date.now()}-${idx}`,
      fileNumber: f.fileNumber,
      action: isCompleted ? 'TRANSFER' : 'HANDOVER_REQUEST',
      actor: currentUser?.fullName || handoverModalState.handingOverOfficer || 'පරිපාලක',
      timestamp: nowTs,
      details: isCompleted
        ? `${f.currentCustodian} වෙතින් ${taker} (${handoverModalState.newDivision}) වෙත ලිපිගොනුව භාර දෙන ලදී.`
        : `${taker} වෙත භාරදීම සඳහා ලේඛනගත කරන ලදී (තහවුරු කිරීම අපේක්ෂිතයි).`,
    }));

    setHandovers((prev) => [...newHandoverEntries, ...prev]);
    setMovementLogs((prev) => [...newLogs, ...prev]);

    if (isCompleted) {
      const targetIds = new Set(targetFiles.map((f) => f.id));
      setFiles((prev) =>
        prev.map((f) =>
          targetIds.has(f.id)
            ? {
                ...f,
                currentCustodian: taker,
                division: handoverModalState.newDivision || f.division,
                location: handoverModalState.newLocation.trim() || handoverModalState.newDivision || f.location,
              }
            : f
        )
      );
      if (selectedFileForDetail && targetIds.has(selectedFileForDetail.id)) {
        setSelectedFileForDetail({
          ...selectedFileForDetail,
          currentCustodian: taker,
          division: handoverModalState.newDivision || selectedFileForDetail.division,
          location: handoverModalState.newLocation.trim() || selectedFileForDetail.location,
        });
      }
    }

    setHandoverModalState(null);
    showFeedback(
      'success',
      isCompleted
        ? `ලිපිගොනු ${targetFiles.length}ක් ${taker} වෙත සාර්ථකව භාර දෙන ලදී.`
        : `ලිපිගොනු ${targetFiles.length}ක් භාරදීම් ලේඛනයට (Pending) එක් කරන ලදී.`
    );
  };

  // Handle Confirm or Reject Pending Handover in Register Tab
  const handleHandoverStatusDecision = (entry: FileHandoverEntry, decision: 'COMPLETED' | 'REJECTED') => {
    setHandovers((prev) =>
      prev.map((h) =>
        h.id === entry.id
          ? {
              ...h,
              status: decision,
              confirmedByTaker: decision === 'COMPLETED',
              approvedByAuthority: decision === 'COMPLETED',
            }
          : h
      )
    );

    if (decision === 'COMPLETED') {
      setFiles((prev) =>
        prev.map((f) =>
          f.fileNumber === entry.fileNumber
            ? {
                ...f,
                currentCustodian: entry.takingOverOfficer,
                division: entry.newDivision || f.division,
                location: `${entry.newDivision || f.division}`,
              }
            : f
        )
      );
    }

    setMovementLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        fileNumber: entry.fileNumber,
        action: decision === 'COMPLETED' ? 'HANDOVER_CONFIRMED' : 'HANDOVER_REJECTED',
        actor: currentUser?.fullName || entry.takingOverOfficer,
        timestamp: getNowTimestamp(),
        details:
          decision === 'COMPLETED'
            ? `${entry.takingOverOfficer} විසින් ගොනුව භාරගැනීම තහවුරු කරන ලදී.`
            : `${entry.fileNumber} භාරදීම අවලංගු කරන ලදී.`,
      },
      ...prev,
    ]);

    showFeedback(
      'success',
      decision === 'COMPLETED'
        ? `${entry.fileNumber} ගොනුව ${entry.takingOverOfficer} වෙත භාරගැනීම තහවුරු කරන ලදී.`
        : `${entry.fileNumber} භාරදීම අවලංගු කරන ලදී.`
    );
  };

  // Handle Submit Send to Archive
  const handleSubmitArchive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveModalState) return;
    const targetFile = files.find((f) => f.id === archiveModalState.pickedFileId);
    if (!targetFile) return;

    const newArchive: ArchiveRecord = {
      id: `arc-${Date.now()}`,
      fileId: targetFile.id,
      fileNumber: targetFile.fileNumber,
      fileName: targetFile.fileName,
      division: targetFile.division,
      officerName: targetFile.currentCustodian,
      archivedDate: archiveModalState.archivedDate || getTodayDate(),
      boxNumber: archiveModalState.boxNumber.trim() || 'BOX-01',
      rackNumber: archiveModalState.rackNumber.trim() || 'RACK-A',
      shelfLocation: archiveModalState.shelfLocation.trim() || 'Shelf 01',
      archiveReference: archiveModalState.archiveReference.trim() || `MAT/DS/ARC/${Date.now()}`,
      retentionPeriod: archiveModalState.retentionPeriod,
      disposalDueDate: archiveModalState.disposalDueDate,
      recordsOfficer: archiveModalState.recordsOfficer.trim() || 'ලේඛනාගාර නිලධාරී',
      isIssuedOut: false,
    };

    const archiveLoc = `ලේඛනාගාරය (${newArchive.boxNumber} / ${newArchive.rackNumber})`;

    setArchives((prev) => [newArchive, ...prev]);
    setFiles((prev) =>
      prev.map((f) =>
        f.id === targetFile.id
          ? {
              ...f,
              status: 'ARCHIVED',
              location: archiveLoc,
              currentCustodian: newArchive.recordsOfficer,
            }
          : f
      )
    );
    setHandovers((prev) => [
      {
        id: `ho-arc-${Date.now()}`,
        fileNumber: targetFile.fileNumber,
        fileName: targetFile.fileName,
        handingOverOfficer: targetFile.currentCustodian,
        takingOverOfficer: `ලේඛනාගාරය (${newArchive.recordsOfficer})`,
        oldDivision: targetFile.division,
        newDivision: 'ලේඛනාගාරය (Archive)',
        transferDate: newArchive.archivedDate,
        status: 'COMPLETED',
        confirmedByHander: true,
        confirmedByTaker: true,
        approvedByAuthority: true,
        notes: `පෙට්ටිය: ${newArchive.boxNumber}, රාක්කය: ${newArchive.rackNumber}, යොමුව: ${newArchive.archiveReference}`,
      },
      ...prev,
    ]);
    setMovementLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        fileNumber: targetFile.fileNumber,
        action: 'ARCHIVE',
        actor: newArchive.recordsOfficer,
        timestamp: getNowTimestamp(),
        details: `ලේඛනාගාරයට භාර දෙන ලදී (${newArchive.boxNumber} / ${newArchive.rackNumber} · ${newArchive.archiveReference}).`,
      },
      ...prev,
    ]);

    if (selectedFileForDetail?.id === targetFile.id) {
      setSelectedFileForDetail({
        ...targetFile,
        status: 'ARCHIVED',
        location: archiveLoc,
        currentCustodian: newArchive.recordsOfficer,
      });
    }

    setArchiveModalState(null);
    showFeedback('success', `${targetFile.fileNumber} ගොනුව ලේඛනාගාරයට සාර්ථකව භාර දෙන ලදී.`);
  };

  // Handle Issue Out Archived File Temporarily
  const handleSubmitIssueArchive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueArchiveModalState) return;
    const { archive, issuedTo, issuedDate, returnDueDate, issueReason } = issueArchiveModalState;
    if (!issuedTo.trim()) return;

    setArchives((prev) =>
      prev.map((a) =>
        a.id === archive.id
          ? {
              ...a,
              isIssuedOut: true,
              issuedTo: issuedTo.trim(),
              issuedDate,
              returnDueDate,
              issueReason: issueReason.trim() || 'විමර්ශන කටයුතු සඳහා',
            }
          : a
      )
    );

    setFiles((prev) =>
      prev.map((f) =>
        f.fileNumber === archive.fileNumber
          ? {
              ...f,
              location: `තාවකාලික නිකුත් (${issuedTo.trim()})`,
            }
          : f
      )
    );

    setMovementLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        fileNumber: archive.fileNumber,
        action: 'ARCHIVE_ISSUE',
        actor: currentUser?.fullName || archive.recordsOfficer,
        timestamp: getNowTimestamp(),
        details: `ලේඛනාගාරයෙන් ${issuedTo.trim()} වෙත තාවකාලිකව නිකුත් කරන ලදී (ආපසු දිනය: ${returnDueDate || '-'}).`,
      },
      ...prev,
    ]);

    setIssueArchiveModalState(null);
    showFeedback('success', `${archive.fileNumber} ගොනුව ${issuedTo.trim()} වෙත තාවකාලිකව නිකුත් කරන ලදී.`);
  };

  // Handle Return Archive File
  const handleReturnToArchive = (arc: ArchiveRecord) => {
    const returnDate = getTodayDate();
    setArchives((prev) =>
      prev.map((a) =>
        a.id === arc.id
          ? {
              ...a,
              isIssuedOut: false,
              actualReturnDate: returnDate,
            }
          : a
      )
    );
    setFiles((prev) =>
      prev.map((f) =>
        f.fileNumber === arc.fileNumber
          ? {
              ...f,
              location: `ලේඛනාගාරය (${arc.boxNumber} / ${arc.rackNumber})`,
            }
          : f
      )
    );
    setMovementLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        fileNumber: arc.fileNumber,
        action: 'ARCHIVE_RETURN',
        actor: currentUser?.fullName || arc.recordsOfficer,
        timestamp: getNowTimestamp(),
        details: `${arc.issuedTo || 'නිලධාරී'} වෙතින් ගොනුව නැවත ලේඛනාගාරයට (${arc.boxNumber} / ${arc.rackNumber}) භාරගන්නා ලදී.`,
      },
      ...prev,
    ]);
    showFeedback('success', `${arc.fileNumber} ගොනුව නැවත ලේඛනාගාරයට භාරගන්නා ලදී.`);
  };

  // Toggle Active / Closed status
  const handleToggleFileStatus = (file: OfficialFileRecord) => {
    if (file.status === 'ARCHIVED') return;
    const nextStatus: FileStatus = file.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE';
    setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, status: nextStatus } : f)));
    if (selectedFileForDetail?.id === file.id) {
      setSelectedFileForDetail({ ...file, status: nextStatus });
    }
    setMovementLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        fileNumber: file.fileNumber,
        action: nextStatus === 'CLOSED' ? 'CLOSE_FILE' : 'REOPEN_FILE',
        actor: currentUser?.fullName || 'පරිපාලක',
        timestamp: getNowTimestamp(),
        details: nextStatus === 'CLOSED' ? 'ලිපිගොනුවේ කටයුතු අවසන් කර වසා දමන ලදී (Closed).' : 'ලිපිගොනුව නැවත සක්‍රීය කරන ලදී (Active).',
      },
      ...prev,
    ]);
    showFeedback('success', `${file.fileNumber} තත්ත්වය "${nextStatus}" ලෙස යාවත්කාලීන කරන ලදී.`);
  };

  const reportDefinitions = [
    { title: '1. එක් එක් නිලධාරියා සතුව පවතින ලිපිගොනු වාර්තාව', desc: 'Officer-wise file custody report' },
    { title: '2. අංශ අනුව මුළු ලිපිගොනු සංඛ්‍යා වාර්තාව', desc: 'Division-wise total active files summary' },
    { title: '3. ලේඛනාගාරයේ පවතින ගොනු හා පෙට්ටි ලැයිස්තුව', desc: 'Archive boxes & rack master report' },
    { title: '4. ස්ථාන මාරුවීම්වලදී භාර නොදුන් ගොනු වාර්තාව', desc: 'Pending transfer handovers report' },
    { title: '5. ලේඛනාගාරයෙන් ලබාගෙන නැවත භාර නොදුන් ගොනු', desc: 'Unreturned archive files audit report' },
    { title: '6. විශ්‍රාම සහ ස්ථාන මාරු නිශ්කාශන සහතිකය', desc: 'Retirement & Transfer clearance certificate' },
  ];

  const getStatusBadgeClass = (status: FileStatus) => {
    if (status === 'ACTIVE') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
    if (status === 'ARCHIVED') return 'bg-purple-500/10 text-purple-600 dark:text-purple-400';
    return 'bg-slate-500/15 text-slate-600 dark:text-slate-300';
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Datalist for fast officer autocomplete across modals (includes NIC) */}
      <datalist id="ofms-officers-list">
        {allOfficers.map((o) => (
          <option key={`${o.name}-${o.nic || ''}`} value={o.name}>
            {o.nic ? `NIC: ${o.nic} · ` : ''}
            {o.designation}
            {o.division ? ` · ${o.division}` : ''}
          </option>
        ))}
      </datalist>

      {/* Inline Feedback Toast */}
      {feedbackBanner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 border shadow-md ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="glass-surface rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 border border-teal-500/20 shadow-lg">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-700 flex items-center justify-center text-white shadow-md">
            <FolderOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {t(
                'නිල ලිපිගොනු කළමනාකරණ පද්ධතිය (OFMS)',
                'Official File Management System (OFMS)',
                'அதிகாரப்பூர்வ கோப்பு முகாமைத்துவ அமைப்பு (OFMS)'
              )}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {t(
                'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · අංශ ගොනු, ස්ථාන මාරු නිශ්කාශන සහ ලේඛනාගාර කළමනාකරණය',
                'Matara Divisional Secretariat · Branch files, transfer clearance & archive management',
                'மாத்துறை பிரதேச செயலகம் · கோப்பு முகாமைத்துவ அமைப்பு'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewFileError('');
              setShowAddFileModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 rounded-xl shadow-md transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>{t('නව ලිපිගොනුවක් එක් කරන්න', 'Register New File', 'புதிய கோப்பைப் பதிவு செய்')}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-surface p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-600 dark:text-sky-300 flex items-center justify-center">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('මුළු ලිපිගොනු', 'Total Files', 'மொத்த கோப்புகள்')}
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{totalFilesCount}</p>
          </div>
        </div>

        <div className="glass-surface p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('සක්‍රීය ගොනු', 'Active Files', 'செயலில் உள்ள கோப்புகள்')}
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{activeFilesCount}</p>
          </div>
        </div>

        <div className="glass-surface p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-300 flex items-center justify-center">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('ලේඛනාගාර ගොනු', 'Archive Files', 'காப்பக கோப்புகள்')}
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{archiveFilesCount}</p>
          </div>
        </div>

        <div className="glass-surface p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('භාරදීමට ඇති ගොනු', 'Pending Handovers', 'நிலுவை மாற்றங்கள்')}
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{pendingHandoversCount}</p>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'dashboard', label: t('සාරාංශය (Dashboard)', 'Dashboard', 'முகப்பு'), icon: BarChart3 },
          { id: 'registry', label: t('ගොනු ලියාපදිංචිය & නඩත්තුව', 'File Registry & Maintenance', 'கோப்புப் பதிவு'), icon: ClipboardList },
          { id: 'transfer', label: t('ස්ථාන මාරු & නිශ්කාශනය', 'Transfer & Clearance', 'இடமாற்ற அனுமதிகள்'), icon: UserCheck },
          { id: 'archive', label: t('ලේඛනාගාරය (Archive)', 'Archive Management', 'காப்பகம்'), icon: Archive },
          { id: 'register', label: t('භාරදීම් ලේඛනය (Register)', 'Handover Register', 'ஒப்படைப்புப் பதிவு'), icon: ArrowRightLeft },
          { id: 'reports', label: t('වාර්තා (Reports)', 'Reports', 'அறிக்கைகள்'), icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as OFMSTab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl transition-all ${
                isActive
                  ? 'bg-teal-600 text-white shadow-md'
                  : 'bg-white/70 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.id === 'register' && pendingHandoversCount > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-amber-500 text-white">
                  {pendingHandoversCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-teal-500" />
                <span>{t('අංශ අනුව ලිපිගොනු බෙදීයාම', 'Files Distribution by Division', 'பிரிவு வாரியான கோப்புகள்')}</span>
              </h2>
              <div className="space-y-3">
                {fileDivisions.map((div) => {
                  const count = files.filter((f) => f.division === div).length;
                  const percentage = totalFilesCount > 0 ? Math.round((count / totalFilesCount) * 100) : 0;
                  return (
                    <div key={div} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>{div}</span>
                        <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                          {count} ({percentage}%)
                        </span>
                      </div>
                      <progress
                        value={percentage}
                        max={100}
                        className="appearance-none w-full h-2 rounded-full overflow-hidden [&::-webkit-progress-bar]:bg-slate-200 dark:[&::-webkit-progress-bar]:bg-slate-800 [&::-webkit-progress-value]:bg-teal-500 [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:bg-teal-500"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-500" />
                <span>{t('මෑතකාලීන ගොනු චලන (Recent Movements)', 'Recent File Movements', 'சமீபத்திய கோப்பு நகர்வுகள்')}</span>
              </h2>
              <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                {movementLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-start gap-3"
                  >
                    <div className="w-7 h-7 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white font-mono">{log.fileNumber}</p>
                        <span className="text-[10px] font-mono text-slate-500">{log.timestamp}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{log.details}</p>
                      <p className="text-[10px] text-teal-600 dark:text-teal-400 mt-1">භාරකරු/නිලධාරී: {log.actor}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REGISTRY & MAINTENANCE */}
      {activeTab === 'registry' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px] max-w-md">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(
                    'ගොනු අංකය, නම, විෂය හෝ නිලධාරියා මඟින් සොයන්න...',
                    'Search by file number, name, subject or officer...',
                    'கோப்பு எண் அல்லது பெயரால் தேடுக...'
                  )}
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedDivisionFilter}
                onChange={(e) => setSelectedDivisionFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none max-w-[220px]"
              >
                <option value="ALL">{t('සියලුම අංශ', 'All Divisions', 'அனைத்து பிரிவுகளும்')}</option>
                {allOfficeDivisions.map((div) => (
                  <option key={div} value={div}>
                    {div}
                  </option>
                ))}
              </select>

              <select
                value={selectedTypeFilter}
                onChange={(e) => setSelectedTypeFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="ALL">{t('සියලුම වර්ග', 'All Types', 'அனைத்து வகைகளும்')}</option>
                <option value="PERSONAL">{t('පුද්ගලික', 'Personal', 'தனிப்பட்ட')}</option>
                <option value="INSTITUTIONAL">{t('ආයතනික', 'Institutional', 'நிறுவன')}</option>
                <option value="SUBJECT">{t('විෂයගත', 'Subject', 'விஷய')}</option>
              </select>

              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="ALL">{t('සියලුම තත්ත්ව', 'All Status', 'அனைத்து நிலை')}</option>
                <option value="ACTIVE">ACTIVE (සක්‍රීය)</option>
                <option value="CLOSED">CLOSED (වසා ඇත)</option>
                <option value="ARCHIVED">ARCHIVED (ලේඛනාගාර)</option>
              </select>
            </div>
          </div>

          <div className="glass-surface rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-900/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5">ගොනු අංකය (File No)</th>
                    <th className="p-3.5">ගොනු නම සහ විෂය (File Name & Subject)</th>
                    <th className="p-3.5">අංශය (Division)</th>
                    <th className="p-3.5">වර්තමාන භාරකරු (Custodian)</th>
                    <th className="p-3.5">ස්ථානය (Location)</th>
                    <th className="p-3.5">තත්ත්වය (Status)</th>
                    <th className="p-3.5 text-right">ක්‍රියා (Actions)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {filteredFiles.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        ගැලපෙන ලිපිගොනු හමු නොවීය.
                      </td>
                    </tr>
                  ) : (
                    filteredFiles.map((file) => (
                      <tr key={file.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                        <td className="p-3.5 font-mono font-bold text-teal-700 dark:text-teal-400">
                          <div>{file.fileNumber}</div>
                          {file.priority === 'URGENT' && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 text-[9px] rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-sans">
                              හදිසි (URGENT)
                            </span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <p className="font-semibold text-slate-900 dark:text-white">{file.fileName}</p>
                          <p className="text-[11px] text-slate-500">
                            {file.subject} · {file.fileType}
                          </p>
                        </td>
                        <td className="p-3.5 text-slate-700 dark:text-slate-300">{file.division}</td>
                        <td className="p-3.5 font-medium text-slate-800 dark:text-slate-200">{file.currentCustodian}</td>
                        <td className="p-3.5 text-slate-600 dark:text-slate-400">{file.location}</td>
                        <td className="p-3.5">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${getStatusBadgeClass(file.status)}`}>
                            {file.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setSelectedFileForDetail(file)}
                              className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 transition-colors"
                            >
                              {t('විස්තර', 'Details', 'விவரங்கள்')}
                            </button>
                            {file.status !== 'ARCHIVED' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openSingleHandoverModal(file)}
                                  className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 transition-colors"
                                >
                                  {t('භාරදීම', 'Handover', 'ஒப்படை')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openArchiveModal(file)}
                                  className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 hover:bg-purple-100 transition-colors"
                                >
                                  {t('ලේඛනාගාරයට', 'Archive', 'காப்பகம்')}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TRANSFER & CLEARANCE */}
      {activeTab === 'transfer' && (
        <div className="space-y-6">
          <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-teal-500" />
              <span>
                {t(
                  'ස්ථාන මාරු සහ විශ්‍රාම ගොනු නිෂ්කාශනය (Transfer & Retirement Clearance)',
                  'Transfer & Retirement File Clearance',
                  'இடமாற்ற மற்றும் ஓய்வூதிய கோப்பு அனுமதி'
                )}
              </span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                'නිලධාරියෙකු ස්ථාන මාරු වන විට හෝ විශ්‍රාම යන විට ඔහුගේ භාරයේ ඇති සියලුම ලිපිගොනු ස්වයංක්‍රීයව හඳුනාගෙන තනි තනිව හෝ සියල්ල එකවර වෙනත් නිලධාරියෙකුට භාරදී නිශ්කාශන සහතිකය ලබාගත හැක.',
                'Select an officer to view all files currently in their custody, hand them over individually or in bulk, and print the clearance certificate.',
                'அதிகாரியைத் தேர்ந்தெடுத்து கோப்புகளை ஒப்படைக்கவும்.'
              )}
            </p>

            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t(
                      'NIC අංකය හෝ නම කොටසක් මගින් සොයන්න (Search by NIC / Name)',
                      'Search Officer by NIC or Partial Name',
                      'NIC அல்லது பெயரால் தேடுங்கள்'
                    )}
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={clearanceOfficerSearch}
                      onChange={(e) => setClearanceOfficerSearch(e.target.value)}
                      placeholder="උදා: 1989... හෝ කමල් / සමන්..."
                      className="w-full pl-8 pr-8 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-teal-500"
                    />
                    {clearanceOfficerSearch && (
                      <button
                        type="button"
                        onClick={() => setClearanceOfficerSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('නිලධාරියා තෝරන්න (Select Officer)', 'Select Officer', 'அதிகாரியைத் தேர்ந்தெடுக்கவும்')} ({filteredClearanceOfficers.length})
                  </label>
                  <select
                    value={selectedClearanceOfficer}
                    onChange={(e) => setSelectedClearanceOfficer(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-teal-500"
                  >
                    <option value="">-- {t('නිලධාරියෙකු තෝරන්න', 'Select an officer', 'அதிகாரியைத் தேர்ந்தெடுக்கவும்')} --</option>
                    {filteredClearanceOfficers.map((off) => {
                      const heldCount = files.filter(
                        (f) =>
                          f.status !== 'ARCHIVED' &&
                          f.currentCustodian.toLowerCase() === off.name.toLowerCase()
                      ).length;
                      return (
                        <option key={`${off.name}-${off.nic || ''}`} value={off.name}>
                          {off.name}
                          {off.nic ? ` [NIC: ${off.nic}]` : ''} ({off.designation}) — ගොනු {heldCount}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {clearanceOfficerSearch.trim() && filteredClearanceOfficers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {filteredClearanceOfficers.slice(0, 8).map((off) => {
                    const isSel = selectedClearanceOfficer === off.name;
                    const heldCount = files.filter(
                      (f) =>
                        f.status !== 'ARCHIVED' &&
                        f.currentCustodian.toLowerCase() === off.name.toLowerCase()
                    ).length;
                    return (
                      <button
                        key={`pill-${off.name}-${off.nic || ''}`}
                        type="button"
                        onClick={() => setSelectedClearanceOfficer(off.name)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition-colors ${
                          isSel
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-500'
                        }`}
                      >
                        <span className="font-bold">{off.name}</span>
                        {off.nic ? <span className="ml-1 opacity-80 font-mono">({off.nic})</span> : null}
                        <span className="ml-1.5 opacity-80">· ගොනු {heldCount}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedClearanceOfficer && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {officerHeldFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openBulkHandoverModal(officerHeldFiles, selectedClearanceOfficer)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-all shadow-sm"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                      <span>සියලුම ගොනු එකවර භාරදෙන්න ({officerHeldFiles.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 rounded-xl transition-all shadow-sm"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{t('නිශ්කාශන වාර්තාව මුද්‍රණය', 'Print Clearance Report', 'அறிக்கையை அச்சிடு')}</span>
                  </button>
                  <SaveToMyDriveButton
                    logicalKey={`ofms_clearance_${selectedClearanceOfficer}`}
                    title={`${selectedClearanceOfficer} - Clearance Report`}
                    category="files"
                    lang={mainLang}
                    getFile={() => {
                      const headers = [
                        t('ගොනු අංකය', 'File No', 'கோப்பு எண்'),
                        t('ගොනු නම', 'File Name', 'கோப்பு பெயர்'),
                        t('අංශය', 'Division', 'பிரிவு'),
                        t('ස්ථානය', 'Location', 'இடம்'),
                        t('ආරම්භක දිනය', 'Open Date', 'தொடக்க தேதி'),
                        t('තත්ත්වය', 'Status', 'நிலை'),
                      ];
                      const rows = officerHeldFiles.map((f) => [
                        f.fileNumber,
                        f.fileName,
                        f.division,
                        f.location,
                        f.openDate,
                        f.status,
                      ]);
                      const blob = buildRowsWordDocBlob(
                        `${selectedClearanceOfficer} — Official File Clearance Report`,
                        `Held Files: ${officerHeldFiles.length} | Generated ${new Date().toISOString().slice(0, 10)}`,
                        headers,
                        rows,
                        'landscape'
                      );
                      const safeOfficer = selectedClearanceOfficer.replace(/[^a-zA-Z0-9\u0D80-\u0DFF_-]+/g, '_').slice(0, 48) || 'officer';
                      return {
                        blob,
                        fileName: `OFMS_Clearance_${safeOfficer}.doc`,
                        mimeType: 'application/msword',
                      };
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {selectedClearanceOfficer && (
            <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {selectedClearanceOfficer} -{' '}
                    {t('භාරයේ ඇති ලිපිගොනු ලැයිස්තුව', 'Files Held in Custody', 'கையிருப்பில் உள்ள கோப்புகள்')} (
                    {officerHeldFiles.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ස්ථාන මාරු හෝ විශ්‍රාම යාමේදී අනිවාර්යයෙන් භාරදිය යුතු සක්‍රීය/වසා ඇති ගොනු
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    officerHeldFiles.length === 0
                      ? 'bg-emerald-500/10 text-emerald-600'
                      : 'bg-amber-500/10 text-amber-600'
                  }`}
                >
                  {officerHeldFiles.length === 0
                    ? 'Clearance Complete (නිශ්කාශිතයි)'
                    : 'Handover Pending (භාරදීමට ඇත)'}
                </span>
              </div>

              <div className="space-y-2">
                {officerHeldFiles.length === 0 ? (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium p-4 text-center bg-emerald-500/5 rounded-xl border border-emerald-500/20">
                    මෙම නිලධාරියා සතුව වර්තමානයේ භාරදීමට ඇති ලිපිගොනු නොමැත — ස්ථාන මාරු නිශ්කාශනය සඳහා සුදුසුයි.
                  </p>
                ) : (
                  officerHeldFiles.map((f) => (
                    <div
                      key={f.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-teal-500/10 text-teal-600 flex items-center justify-center font-mono font-bold text-xs">
                          {f.fileNumber.slice(0, 4)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {f.fileNumber} - {f.fileName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {f.division} · ස්ථානය: {f.location} · ආරම්භය: {f.openDate}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${getStatusBadgeClass(f.status)}`}>
                          {f.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => openSingleHandoverModal(f)}
                          className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors"
                        >
                          භාරදීම (Handover)
                        </button>
                        <button
                          type="button"
                          onClick={() => openArchiveModal(f)}
                          className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-purple-500/15 text-purple-700 dark:text-purple-300 hover:bg-purple-500/25 transition-colors"
                        >
                          ලේඛනාගාරයට
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ARCHIVE MANAGEMENT */}
      {activeTab === 'archive' && (
        <div className="space-y-4">
          <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Archive className="w-5 h-5 text-purple-500" />
                <span>{t('ලේඛනාගාර කළමනාකරණය (Archive Register)', 'Archive Management Register', 'காப்பக முகாமைத்துவப் பதிவு')}</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t(
                  'ලිපිගොනු ස්ථිරව හෝ තාවකාලිකව ලේඛනාගාරයට භාර දීම, පෙට්ටි/රාක්ක අංක ලබාදීම, අවශ්‍ය විට තාවකාලිකව නිකුත් කිරීම සහ නැවත භාරගැනීම මෙහි සිදුකරයි.',
                  'Archive files with box/rack numbers, temporarily issue out to officers, and log returns.',
                  'காப்பகப்படுத்தப்பட்ட கோப்புகள் மற்றும் பெட்டி எண்களை நிர்வகிக்கவும்.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openArchiveModal()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t('ගොනුවක් ලේඛනාගාරයට භාරදෙන්න', 'Archive a File', 'காப்பகத்திற்கு ஒப்படை')}</span>
            </button>
          </div>

          <div className="glass-surface rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-900/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5">ගොනු අංකය (File No)</th>
                    <th className="p-3.5">ගොනු නම (File Name)</th>
                    <th className="p-3.5">අංශය (Division)</th>
                    <th className="p-3.5">පෙට්ටි / රාක්කය (Box / Rack)</th>
                    <th className="p-3.5">ලේඛනාගාර අංකය (Archive Ref)</th>
                    <th className="p-3.5">කාල සීමාව (Retention)</th>
                    <th className="p-3.5">තත්ත්වය (Status)</th>
                    <th className="p-3.5 text-right">ක්‍රියා (Action)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {archives.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
                        ලේඛනාගාරයේ ගොනු තවමත් ඇතුළත් කර නොමැත.
                      </td>
                    </tr>
                  ) : (
                    archives.map((arc) => (
                      <tr key={arc.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                        <td className="p-3.5 font-mono font-bold text-purple-700 dark:text-purple-400">{arc.fileNumber}</td>
                        <td className="p-3.5 font-semibold text-slate-900 dark:text-white">{arc.fileName}</td>
                        <td className="p-3.5 text-slate-700 dark:text-slate-300">{arc.division}</td>
                        <td className="p-3.5 font-mono text-slate-800 dark:text-slate-200">
                          {arc.boxNumber} / {arc.rackNumber}
                        </td>
                        <td className="p-3.5 font-mono text-slate-600 dark:text-slate-400">{arc.archiveReference}</td>
                        <td className="p-3.5 text-slate-600 dark:text-slate-300">
                          {arc.retentionPeriod} ({arc.disposalDueDate})
                        </td>
                        <td className="p-3.5">
                          {arc.isIssuedOut ? (
                            <div className="space-y-0.5">
                              <span className="inline-block px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                නිකුත් කර ඇත (Issued Out)
                              </span>
                              <p className="text-[10px] text-slate-500">
                                වෙත: {arc.issuedTo} (ආපසු: {arc.returnDueDate || '-'})
                              </p>
                            </div>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300">
                              ලේඛනාගාරයේ ඇත (In Archive)
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-right">
                          {arc.isIssuedOut ? (
                            <button
                              type="button"
                              onClick={() => handleReturnToArchive(arc)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>නැවත භාරගන්න</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setIssueArchiveModalState({
                                  archive: arc,
                                  issuedTo: '',
                                  issuedDate: getTodayDate(),
                                  returnDueDate: '',
                                  issueReason: '',
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 transition-colors"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>තාවකාලිකව නිකුත් කරන්න</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: HANDOVER REGISTER */}
      {activeTab === 'register' && (
        <div className="space-y-4">
          <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-teal-500" />
                <span>{t('ගොනු භාරදීම් ලේඛනය (File Handover Register)', 'File Handover Register', 'கோப்பு ஒப்படைப்புப் பதிவு')}</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t(
                  'නිලධාරීන් අතර හෝ ලේඛනාගාරයට ගොනු භාරදීමේ සම්පූර්ණ ලේඛනය. Pending භාරදීම් මෙතැනින් තහවුරු කිරීමට හෝ අවලංගු කිරීමට හැකිය.',
                  'Complete register of file handovers. Confirm or cancel pending handovers directly here.',
                  'அதிகாரிகளுக்கு இடையேயான கோப்பு ஒப்படைப்புப் பதிவு.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={openPickHandoverModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t('නව භාරදීමක් සිදුකරන්න', 'New Handover', 'புதிய ஒப்படைப்பு')}</span>
            </button>
          </div>

          <div className="glass-surface rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-900/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5">ගොනු අංකය (File No)</th>
                    <th className="p-3.5">ගොනු නම සහ සටහන්</th>
                    <th className="p-3.5">භාරදුන් අය (Handed Over By)</th>
                    <th className="p-3.5">භාරගත් අය (Taken Over By)</th>
                    <th className="p-3.5">දිනය (Date)</th>
                    <th className="p-3.5">තත්ත්වය (Status)</th>
                    <th className="p-3.5 text-right">ක්‍රියා (Action)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {handovers.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-teal-700 dark:text-teal-400">{h.fileNumber}</td>
                      <td className="p-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{h.fileName}</p>
                        {h.notes && <p className="text-[11px] text-slate-500 mt-0.5">{h.notes}</p>}
                      </td>
                      <td className="p-3.5 text-slate-700 dark:text-slate-300">
                        <div>{h.handingOverOfficer}</div>
                        <div className="text-[10px] text-slate-500">{h.oldDivision}</div>
                      </td>
                      <td className="p-3.5 text-slate-700 dark:text-slate-300">
                        <div className="font-medium">{h.takingOverOfficer}</div>
                        <div className="text-[10px] text-slate-500">{h.newDivision}</div>
                      </td>
                      <td className="p-3.5 font-mono text-slate-600 dark:text-slate-400">{h.transferDate}</td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            h.status === 'COMPLETED'
                              ? 'bg-emerald-500/10 text-emerald-600'
                              : h.status === 'REJECTED'
                              ? 'bg-rose-500/10 text-rose-600'
                              : 'bg-amber-500/15 text-amber-600'
                          }`}
                        >
                          {h.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        {h.status === 'PENDING' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleHandoverStatusDecision(h, 'COMPLETED')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>තහවුරු කරන්න</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHandoverStatusDecision(h, 'REJECTED')}
                              className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-rose-500/10 text-rose-600 hover:bg-rose-500/20"
                            >
                              අවලංගු
                            </button>
                          </div>
                        ) : h.status === 'COMPLETED' ? (
                          <button
                            type="button"
                            onClick={() => setQrHandoverReceipt(h)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>{t('QR කුවිතාන්සිය', 'QR Receipt', 'QR ரசீது')}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-teal-500" />
              <span>{t('ලිපිගොනු කළමනාකරණ වාර්තා (OFMS Reports)', 'File Management Reports', 'கோப்பு முகாமைத்துவ அறிக்கைகள்')}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය සඳහා අවශ්‍ය සියලුම මාසික හා වාර්ෂික ලිපිගොනු වාර්තා මෙහිදී පරීක්ෂා කර මුද්‍රණය කළ හැක.',
                'Preview and print monthly & annual file management reports for Matara Divisional Secretariat.',
                'அனைத்து கோப்பு முகாமைத்துவ அறிக்கைகளும்.'
              )}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {reportDefinitions.map((rep, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">{rep.title}</h3>
                    <p className="text-[11px] text-slate-500 mt-1">{rep.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveReportIndex(idx)}
                    className="inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t('වාර්තාව පරීක්ෂා / මුද්‍රණය', 'View & Print Report', 'அறிக்கையைப் பெறு')}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW FILE */}
      {showAddFileModal && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t('නව ලිපිගොනුවක් ලියාපදිංචි කිරීම', 'Register New Official File', 'புதிய கோப்பைப் பதிவு செய்தல்')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddFileModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {newFileError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-medium">
                {newFileError}
              </div>
            )}

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60">
              <div className="text-xs text-teal-950 dark:text-teal-100">
                <p className="font-semibold">
                  {t('PDF ලිපිගොනුව උඩුගත කර ස්වයංක්‍රීයව පුරවන්න', 'Upload PDF & Autofill File Form', 'PDF பதிவேற்றி தானாக நிரப்பவும்')}
                </p>
                <p className="text-[11px] text-teal-800/80 dark:text-teal-300/80">
                  {t('ගොනු අංකය, නම, විෂය, දිනය සහ අංශය PDF එකෙන් ස්වයංක්‍රීයව ලබාගෙන සංස්කරණය කරන්න.', 'Extracts File No., Title, Subject, Open Date, and Division hint for review.', 'கோப்பு எண், பெயர், விடயம், திகதி ஆகியவற்றை நிரப்பும்.')}
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer shrink-0">
                <FileUp className="w-3.5 h-3.5" />
                <span>{t('PDF තෝරන්න', 'Select PDF', 'PDF தேர்ந்தெடு')}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setNewFileError('');
                    try {
                      const { lines, fullText, pageCount } = await extractPdfTextLines(file);
                      const parsed = parseOfficialFileFromText(lines, fullText, file.name, pageCount);
                      if (parsed.fileNumber) setNewFileNumber(parsed.fileNumber);
                      if (parsed.fileName) setNewFileName(parsed.fileName);
                      if (parsed.subject) setNewSubject(parsed.subject);
                      if (parsed.openDate) setNewOpenDate(parsed.openDate);
                      if (parsed.divisionHint) {
                        const hintLow = parsed.divisionHint.toLowerCase();
                        const allDivs = [...CORE_BRANCH_LABELS, ...SERVICE_SECTION_LABELS, ...SPECIAL_OFFICE_UNITS];
                        const match = allDivs.find((d) => {
                          const dl = d.toLowerCase();
                          return dl.includes(hintLow) || hintLow.split(/\s+/).some((w) => w.length > 3 && dl.includes(w));
                        });
                        if (match) setNewDivision(match);
                      }
                    } catch (err) {
                      setNewFileError(err instanceof Error ? err.message : 'PDF extraction failed.');
                    }
                  }}
                />
              </label>
            </div>

            <form onSubmit={handleCreateFile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('ගොනු අංකය (File Number)', 'File Number', 'கோப்பு எண்')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFileNumber}
                    onChange={(e) => setNewFileNumber(e.target.value)}
                    placeholder="උදා: EST/05/2026"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('ගොනු වර්ගය (File Type)', 'File Type', 'கோப்பு வகை')}
                  </label>
                  <select
                    value={newFileType}
                    onChange={(e) => setNewFileType(e.target.value as FileType)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="SUBJECT">{t('විෂයගත (Subject)', 'Subject', 'விஷய')}</option>
                    <option value="INSTITUTIONAL">{t('ආයතනික (Institutional)', 'Institutional', 'நிறுவன')}</option>
                    <option value="PERSONAL">{t('පුද්ගලික (Personal)', 'Personal', 'தனிப்பட்ட')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('ගොනු නම (File Name)', 'File Name', 'கோப்புப் பெயர்')} *
                </label>
                <input
                  type="text"
                  required
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="උදා: සංවර්ධන අංශයේ වාර්ෂික ප්‍රගති වාර්තා"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('විෂය (Subject)', 'Subject', 'விஷயம்')}
                  </label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="උදා: ආයතන විෂය"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('අංශය (Division — සියලුම අංශ)', 'Division (All Office Sections)', 'பிரிவு')}
                  </label>
                  <select
                    value={newDivision}
                    onChange={(e) => setNewDivision(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <optgroup label="ප්‍රධාන කාර්යාල අංශ (Core Branches)">
                      {CORE_BRANCH_LABELS.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="සමාජ සේවා හා සංවර්ධන විෂය ඒකක (Service & Subject Sections)">
                      {SERVICE_SECTION_LABELS.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="විශේෂ සහ කාර්යාලීය ඒකක (Administrative & Special Units)">
                      {SPECIAL_OFFICE_UNITS.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </optgroup>
                    {customDivisionsFromStaff.length > 0 && (
                      <optgroup label="වෙනත් කාර්ය මණ්ඩල අංශ (Other Staff Divisions)">
                        {customDivisionsFromStaff.map((div) => (
                          <option key={div} value={div}>
                            {div}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('ආරම්භ කළ දිනය (Open Date)', 'Open Date', 'தொடக்கத் திகதி')}
                  </label>
                  <input
                    type="date"
                    value={newOpenDate}
                    onChange={(e) => setNewOpenDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('ප්‍රමුඛතාව (Priority)', 'Priority', 'முன்னுரிமை')}
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as FilePriority)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="NORMAL">සාමාන්‍ය (NORMAL)</option>
                    <option value="URGENT">හදිසි (URGENT)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('වර්තමාන භාරකරු (Current Custodian · නම/NIC)', 'Current Custodian (Name/NIC)', 'தற்போதைய பொறுப்பாளர்')}
                  </label>
                  <OfmsOfficerSearchInput
                    value={newCustodian}
                    onChange={setNewCustodian}
                    officers={allOfficers}
                    placeholder="නිලධාරියාගේ නම හෝ NIC කොටසක් ටයිප් කරන්න..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('ස්ථානය (Location)', 'Location', 'இடம்')}
                  </label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="උදා: ආයතන අංශය - රාක්කය 02"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('විශේෂ සටහන් / නිරීක්ෂණ (Remarks)', 'Remarks', 'குறிப்புகள்')}
                </label>
                <textarea
                  rows={2}
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddFileModal(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 transition-colors"
                >
                  {t('අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 text-white hover:bg-teal-700 transition-colors shadow-sm"
                >
                  {t('ලියාපදිංචි කරන්න', 'Save File', 'பதிவு செய்')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FILE DETAIL + MOVEMENT TIMELINE + ACTIONS */}
      {selectedFileForDetail && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold text-teal-600 bg-teal-500/10 px-2 py-0.5 rounded">
                    {selectedFileForDetail.fileNumber}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getStatusBadgeClass(selectedFileForDetail.status)}`}>
                    {selectedFileForDetail.status}
                  </span>
                  {selectedFileForDetail.priority === 'URGENT' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-600">
                      URGENT
                    </span>
                  )}
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-1.5">
                  {selectedFileForDetail.fileName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFileForDetail(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800">
                <div>
                  <p className="text-[10px] text-slate-400">අංශය (Division):</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{selectedFileForDetail.division}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">විෂය (Subject):</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{selectedFileForDetail.subject}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">වර්තමාන භාරකරු:</p>
                  <p className="font-semibold text-teal-600 dark:text-teal-400">{selectedFileForDetail.currentCustodian}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">ස්ථානය (Location):</p>
                  <p className="font-semibold text-slate-900 dark:text-white">{selectedFileForDetail.location}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">ආරම්භ කළ දිනය:</p>
                  <p className="font-mono text-slate-800 dark:text-slate-200">{selectedFileForDetail.openDate}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">ගොනු වර්ගය:</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedFileForDetail.fileType}</p>
                </div>
              </div>

              {selectedFileForDetail.remarks && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200">
                  <p className="text-[10px] font-bold uppercase tracking-wider mb-0.5">විශේෂ සටහන් / Remarks:</p>
                  <p>{selectedFileForDetail.remarks}</p>
                </div>
              )}

              {/* File Movement Path / History */}
              <div className="space-y-2 pt-1">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-teal-500" />
                  <span>ගොනු ගමන් මාර්ගය (File Movement History)</span>
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {movementLogs.filter((l) => l.fileNumber === selectedFileForDetail.fileNumber).length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">චලන වාර්තා නොමැත.</p>
                  ) : (
                    movementLogs
                      .filter((l) => l.fileNumber === selectedFileForDetail.fileNumber)
                      .map((l) => (
                        <div
                          key={l.id}
                          className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-[11px]"
                        >
                          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                            <span>{l.action}</span>
                            <span>{l.timestamp}</span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 mt-0.5">{l.details}</p>
                          <p className="text-[10px] text-teal-600 dark:text-teal-400 mt-0.5">නිලධාරී: {l.actor}</p>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                {selectedFileForDetail.status !== 'ARCHIVED' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openSingleHandoverModal(selectedFileForDetail)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-amber-500 text-white hover:bg-amber-600 transition-colors"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>භාරදීම (Transfer)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openArchiveModal(selectedFileForDetail)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-purple-600 text-white hover:bg-purple-700 transition-colors"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>ලේඛනාගාරයට</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFileStatus(selectedFileForDetail)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition-colors"
                    >
                      {selectedFileForDetail.status === 'ACTIVE' ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>ගොනුව වසන්න</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>නැවත සක්‍රීය කරන්න</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedFileForDetail(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-white hover:bg-slate-900 transition-colors"
              >
                {t('වසන්න', 'Close', 'மூடு')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FILE HANDOVER / TRANSFER */}
      {handoverModalState && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {handoverModalState.mode === 'bulk'
                    ? `සියලුම ගොනු භාරදීම (${handoverModalState.files.length})`
                    : 'ලිපිගොනුව භාරදීම (File Handover)'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {handoverModalState.mode === 'bulk'
                    ? `${handoverModalState.handingOverOfficer} සතු ගොනු සියල්ල වෙනත් නිලධාරියෙකුට පැවරීම`
                    : handoverModalState.mode === 'single'
                    ? `${handoverModalState.files[0]?.fileNumber} · ${handoverModalState.files[0]?.fileName}`
                    : 'භාරදිය යුතු ලිපිගොනුව තෝරන්න'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHandoverModalState(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitHandover} className="space-y-3.5">
              {handoverModalState.mode === 'pick' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ලිපිගොනුව තෝරන්න *
                  </label>
                  <select
                    value={handoverModalState.pickedFileId}
                    onChange={(e) => {
                      const chosen = transferableFiles.find((f) => f.id === e.target.value);
                      if (chosen) {
                        setHandoverModalState({
                          ...handoverModalState,
                          pickedFileId: chosen.id,
                          files: [chosen],
                          handingOverOfficer: chosen.currentCustodian,
                          newDivision: chosen.division,
                          newLocation: chosen.location,
                        });
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  >
                    {transferableFiles.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.fileNumber} — {f.fileName} ({f.currentCustodian})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    භාරදෙන නිලධාරියා (Handing Over · නම/NIC)
                  </label>
                  <OfmsOfficerSearchInput
                    value={handoverModalState.handingOverOfficer}
                    onChange={(val) =>
                      setHandoverModalState({ ...handoverModalState, handingOverOfficer: val })
                    }
                    officers={allOfficers}
                    placeholder="නම හෝ NIC කොටසක් ටයිප් කරන්න..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    භාරගන්නා නිලධාරියා (Taking Over · නම/NIC) *
                  </label>
                  <OfmsOfficerSearchInput
                    required
                    value={handoverModalState.takingOverOfficer}
                    onChange={(val) =>
                      setHandoverModalState({ ...handoverModalState, takingOverOfficer: val })
                    }
                    officers={allOfficers}
                    placeholder="නම හෝ NIC කොටසක් ටයිප් කර තෝරන්න..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    නව අංශය (New Division)
                  </label>
                  <select
                    value={handoverModalState.newDivision}
                    onChange={(e) =>
                      setHandoverModalState({ ...handoverModalState, newDivision: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  >
                    {allOfficeDivisions.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    භාරදෙන දිනය (Transfer Date)
                  </label>
                  <input
                    type="date"
                    value={handoverModalState.transferDate}
                    onChange={(e) =>
                      setHandoverModalState({ ...handoverModalState, transferDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    නව ස්ථානය (New Location)
                  </label>
                  <input
                    type="text"
                    value={handoverModalState.newLocation}
                    onChange={(e) =>
                      setHandoverModalState({ ...handoverModalState, newLocation: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    භාරදීමේ ආකාරය (Confirmation Mode)
                  </label>
                  <select
                    value={handoverModalState.completionMode}
                    onChange={(e) =>
                      setHandoverModalState({
                        ...handoverModalState,
                        completionMode: e.target.value as 'COMPLETED' | 'PENDING',
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="COMPLETED">සෘජුවම භාරදී සම්පූර්ණ කරන්න (Completed)</option>
                    <option value="PENDING">භාරගන්නාගේ තහවුරු කිරීම සඳහා යොමු කරන්න (Pending)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  පිටු / වෙළුම් සහ විශේෂ සටහන් (Notes)
                </label>
                <textarea
                  rows={2}
                  value={handoverModalState.notes}
                  onChange={(e) => setHandoverModalState({ ...handoverModalState, notes: e.target.value })}
                  placeholder="උදා: වෙළුම් 02ක් සහ ලිපි 45ක් සමඟ භාරදෙන ලදී."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setHandoverModalState(null)}
                  className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  අවලංගු කරන්න
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 text-white hover:bg-teal-700 shadow-sm"
                >
                  භාරදීම සටහන් කරන්න
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SEND TO ARCHIVE */}
      {archiveModalState && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  ලේඛනාගාරයට භාර දීම (Send File to Archive)
                </h3>
                <p className="text-[11px] text-slate-500">
                  පෙට්ටි අංකය, රාක්කය සහ රඳවාගැනීමේ කාල සීමාව ඇතුළත් කරන්න.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setArchiveModalState(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitArchive} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ලේඛනාගාරගත කරන ලිපිගොනුව *
                </label>
                <select
                  value={archiveModalState.pickedFileId}
                  onChange={(e) => setArchiveModalState({ ...archiveModalState, pickedFileId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                >
                  {archivableFiles.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.fileNumber} — {f.fileName} ({f.division})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    පෙට්ටි අංකය (Box No) *
                  </label>
                  <input
                    type="text"
                    required
                    value={archiveModalState.boxNumber}
                    onChange={(e) => setArchiveModalState({ ...archiveModalState, boxNumber: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    රාක්ක අංකය (Rack No) *
                  </label>
                  <input
                    type="text"
                    required
                    value={archiveModalState.rackNumber}
                    onChange={(e) => setArchiveModalState({ ...archiveModalState, rackNumber: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    තට්ටුව (Shelf)
                  </label>
                  <input
                    type="text"
                    value={archiveModalState.shelfLocation}
                    onChange={(e) => setArchiveModalState({ ...archiveModalState, shelfLocation: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ලේඛනාගාර යොමු අංකය (Archive Ref)
                  </label>
                  <input
                    type="text"
                    value={archiveModalState.archiveReference}
                    onChange={(e) => setArchiveModalState({ ...archiveModalState, archiveReference: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ලේඛනාගාර භාරකරු (Records Officer · නම/NIC)
                  </label>
                  <OfmsOfficerSearchInput
                    value={archiveModalState.recordsOfficer}
                    onChange={(val) =>
                      setArchiveModalState({ ...archiveModalState, recordsOfficer: val })
                    }
                    officers={allOfficers}
                    placeholder="නම හෝ NIC කොටසක් ටයිප් කරන්න..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    භාරදෙන දිනය
                  </label>
                  <input
                    type="date"
                    value={archiveModalState.archivedDate}
                    onChange={(e) => {
                      const d = e.target.value;
                      setArchiveModalState({
                        ...archiveModalState,
                        archivedDate: d,
                        disposalDueDate: computeDisposalDate(d, archiveModalState.retentionPeriod),
                      });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    රඳවාගැනීමේ කාලය (Retention)
                  </label>
                  <select
                    value={archiveModalState.retentionPeriod}
                    onChange={(e) => {
                      const ret = e.target.value;
                      setArchiveModalState({
                        ...archiveModalState,
                        retentionPeriod: ret,
                        disposalDueDate: computeDisposalDate(archiveModalState.archivedDate, ret),
                      });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="වසර 3">වසර 3</option>
                    <option value="වසර 5">වසර 5</option>
                    <option value="වසර 10">වසර 10</option>
                    <option value="වසර 25">වසර 25</option>
                    <option value="ස්ථිර (Permanent)">ස්ථිර (Permanent)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    කල් ඉකුත්වන දිනය
                  </label>
                  <input
                    type="text"
                    value={archiveModalState.disposalDueDate}
                    onChange={(e) => setArchiveModalState({ ...archiveModalState, disposalDueDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setArchiveModalState(null)}
                  className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  අවලංගු කරන්න
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-purple-600 text-white hover:bg-purple-700 shadow-sm"
                >
                  ලේඛනාගාරයට භාරදෙන්න
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ISSUE OUT ARCHIVE FILE TEMPORARILY */}
      {issueArchiveModalState && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  ලේඛනාගාර ගොනුවක් තාවකාලිකව නිකුත් කිරීම
                </h3>
                <p className="text-[11px] text-slate-500">
                  {issueArchiveModalState.archive.fileNumber} · {issueArchiveModalState.archive.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssueArchiveModalState(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitIssueArchive} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  නිකුත් කරන නිලධාරියා (Issued To · නම/NIC) *
                </label>
                <OfmsOfficerSearchInput
                  required
                  value={issueArchiveModalState.issuedTo}
                  onChange={(val) => setIssueArchiveModalState({ ...issueArchiveModalState, issuedTo: val })}
                  officers={allOfficers}
                  placeholder="නම හෝ NIC කොටසක් ටයිප් කර තෝරන්න..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    නිකුත් කළ දිනය
                  </label>
                  <input
                    type="date"
                    value={issueArchiveModalState.issuedDate}
                    onChange={(e) => setIssueArchiveModalState({ ...issueArchiveModalState, issuedDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ආපසු භාරදිය යුතු දිනය
                  </label>
                  <input
                    type="date"
                    value={issueArchiveModalState.returnDueDate}
                    onChange={(e) => setIssueArchiveModalState({ ...issueArchiveModalState, returnDueDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  හේතුව / සටහන් (Reason)
                </label>
                <input
                  type="text"
                  value={issueArchiveModalState.issueReason}
                  onChange={(e) => setIssueArchiveModalState({ ...issueArchiveModalState, issueReason: e.target.value })}
                  placeholder="උදා: විගණන පරීක්ෂාව සඳහා"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIssueArchiveModalState(null)}
                  className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  අවලංගු කරන්න
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 shadow-sm"
                >
                  තාවකාලිකව නිකුත් කරන්න
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: LIVE REPORT PREVIEW */}
      {activeReportIndex !== null && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <p className="text-[11px] font-semibold text-teal-600">මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · OFMS වාර්තාව</p>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {reportDefinitions[activeReportIndex]?.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveReportIndex(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto text-xs space-y-3">
              {activeReportIndex === 0 && (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                      <th className="p-2.5">නිලධාරියා (Officer)</th>
                      <th className="p-2.5">ගොනු අංකය</th>
                      <th className="p-2.5">ගොනු නම</th>
                      <th className="p-2.5">අංශය</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {files.map((f) => (
                      <tr key={f.id}>
                        <td className="p-2.5 font-semibold">{f.currentCustodian}</td>
                        <td className="p-2.5 font-mono">{f.fileNumber}</td>
                        <td className="p-2.5">{f.fileName}</td>
                        <td className="p-2.5">{f.division}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReportIndex === 1 && (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                      <th className="p-2.5">අංශය (Division)</th>
                      <th className="p-2.5">සක්‍රීය (Active)</th>
                      <th className="p-2.5">වසා ඇති (Closed)</th>
                      <th className="p-2.5">ලේඛනාගාර (Archived)</th>
                      <th className="p-2.5">මුළු ගණන</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {fileDivisions.map((div) => {
                      const list = files.filter((f) => f.division === div);
                      return (
                        <tr key={div}>
                          <td className="p-2.5 font-semibold">{div}</td>
                          <td className="p-2.5">{list.filter((f) => f.status === 'ACTIVE').length}</td>
                          <td className="p-2.5">{list.filter((f) => f.status === 'CLOSED').length}</td>
                          <td className="p-2.5">{list.filter((f) => f.status === 'ARCHIVED').length}</td>
                          <td className="p-2.5 font-bold">{list.length}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {activeReportIndex === 2 && (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                      <th className="p-2.5">ලේඛනාගාර අංකය</th>
                      <th className="p-2.5">ගොනු අංකය / නම</th>
                      <th className="p-2.5">පෙට්ටිය / රාක්කය</th>
                      <th className="p-2.5">කාල සීමාව</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {archives.map((a) => (
                      <tr key={a.id}>
                        <td className="p-2.5 font-mono">{a.archiveReference}</td>
                        <td className="p-2.5">
                          <span className="font-mono font-bold">{a.fileNumber}</span> — {a.fileName}
                        </td>
                        <td className="p-2.5 font-mono">
                          {a.boxNumber} / {a.rackNumber} ({a.shelfLocation})
                        </td>
                        <td className="p-2.5">{a.retentionPeriod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReportIndex === 3 && (
                <div className="space-y-2">
                  {handovers.filter((h) => h.status === 'PENDING').length === 0 ? (
                    <p className="p-4 text-center text-emerald-600 font-medium">
                      භාර නොදුන් / තහවුරු නොකළ ගොනු කිසිවක් නොමැත.
                    </p>
                  ) : (
                    handovers
                      .filter((h) => h.status === 'PENDING')
                      .map((h) => (
                        <div key={h.id} className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                          <p className="font-bold">
                            {h.fileNumber} — {h.fileName}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                            {h.handingOverOfficer} ➔ {h.takingOverOfficer} ({h.transferDate})
                          </p>
                        </div>
                      ))
                  )}
                </div>
              )}

              {activeReportIndex === 4 && (
                <div className="space-y-2">
                  {archives.filter((a) => a.isIssuedOut).length === 0 ? (
                    <p className="p-4 text-center text-emerald-600 font-medium">
                      ලේඛනාගාරයෙන් ලබාගෙන නැවත භාර නොදුන් ගොනු කිසිවක් නොමැත.
                    </p>
                  ) : (
                    archives
                      .filter((a) => a.isIssuedOut)
                      .map((a) => (
                        <div key={a.id} className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                          <p className="font-bold">
                            {a.fileNumber} — {a.fileName}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                            ලබාගත් නිලධාරී: {a.issuedTo} · දිනය: {a.issuedDate} · ආපසු දිනය: {a.returnDueDate || '-'}
                          </p>
                        </div>
                      ))
                  )}
                </div>
              )}

              {activeReportIndex === 5 && (
                <div className="p-5 rounded-xl border border-slate-300 dark:border-slate-700 space-y-3 bg-slate-50 dark:bg-slate-950">
                  <p className="font-bold text-center text-sm">
                    මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය — ලිපිගොනු නිශ්කාශන සහතිකය
                  </p>
                  <p>
                    මුළු ලියාපදිංචි ගොනු: {totalFilesCount} | සක්‍රීය ගොනු: {activeFilesCount} | ලේඛනාගාර ගොනු:{' '}
                    {archiveFilesCount} | තහවුරු නොකළ භාරදීම්: {pendingHandoversCount}
                  </p>
                  <p className="text-slate-500">
                    නිලධාරියෙකු සඳහා විශේෂිත නිශ්කාශන සහතිකයක් ලබාගැනීමට "ස්ථාන මාරු & නිශ්කාශනය" ටැබයෙන් අදාළ නිලධාරියා තෝරන්න.
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveReportIndex(null)}
                className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                වසන්න
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 text-white hover:bg-teal-700"
              >
                <Printer className="w-4 h-4" />
                <span>මුද්‍රණය කරන්න (Print)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {qrHandoverReceipt && (
        <div className="fixed inset-0 z-[9999] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 no-print">
              <h3 className="text-sm font-bold text-slate-900">
                {t('නිල ලිපිගොනු භාරදීම් QR කුවිතාන්සිය', 'Official File Handover QR Receipt', 'கோப்பு ஒப்படைப்பு QR ரசீது')}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button type="button" onClick={() => setQrHandoverReceipt(null)} className="p-1.5 text-slate-500">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-800 border border-slate-200 rounded-xl p-4 bg-slate-50">
              <p><strong>File No &amp; Name:</strong> {qrHandoverReceipt.fileNumber} — {qrHandoverReceipt.fileName}</p>
              <p><strong>Handed Over By:</strong> {qrHandoverReceipt.handingOverOfficer} ({qrHandoverReceipt.oldDivision})</p>
              <p><strong>Taken Over By:</strong> {qrHandoverReceipt.takingOverOfficer} ({qrHandoverReceipt.newDivision})</p>
              <p><strong>Transfer Date:</strong> {qrHandoverReceipt.transferDate}</p>
              {qrHandoverReceipt.notes && <p><strong>Notes:</strong> {qrHandoverReceipt.notes}</p>}
            </div>

            <DigitalQrApprovalStamp
              verifyCode={`OFMS-${(qrHandoverReceipt.fileNumber || qrHandoverReceipt.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`}
              officeName="Matara Divisional Secretariat (OFMS)"
              docType="ofms_handover"
              docRef={qrHandoverReceipt.fileNumber}
              docTitle={`File Handover: ${qrHandoverReceipt.fileName}`}
              subjectName={`${qrHandoverReceipt.handingOverOfficer} → ${qrHandoverReceipt.takingOverOfficer}`}
              approvedByName={qrHandoverReceipt.takingOverOfficer}
              approvedByDesignation={qrHandoverReceipt.newDivision}
              summaryNote={`Completed file handover on ${qrHandoverReceipt.transferDate}`}
              lang={lang}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}
