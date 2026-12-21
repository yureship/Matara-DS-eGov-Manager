import React, { useState, useMemo } from 'react';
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
  AlertTriangle,
  UserCheck,
  Calendar,
  Building,
  Tag,
  ShieldCheck,
  Download,
  Printer,
  Sparkles,
  Layers,
  Clock,
  Check,
  X,
  FileCheck2,
} from 'lucide-react';
import { OfficialFileRecord, ArchiveRecord, FileHandoverEntry, FileMovementLog, FileType, FileStatus, FilePriority } from './types';
import { INITIAL_OFFICIAL_FILES, INITIAL_ARCHIVE_RECORDS, INITIAL_HANDOVERS, INITIAL_MOVEMENT_LOGS } from './officialFilesMockData';

export type Lang = 'si' | 'ta' | 'en';

export interface OfficialFilesModuleWorkspaceProps {
  mainLang: Lang;
  mainTheme: 'light' | 'dark';
  currentUser?: { fullName: string; designation: string; division: string; nic?: string };
  staffList?: Array<{ fullName?: string; displayName?: string; designation: string; staffDivision?: string; nic?: string }>;
}

type OFMSTab = 'dashboard' | 'registry' | 'transfer' | 'archive' | 'register' | 'reports';

export function OfficialFilesModuleWorkspace({
  mainLang,
  mainTheme: _mainTheme,
  currentUser,
  staffList = [],
}: OfficialFilesModuleWorkspaceProps) {
  const [lang, setLang] = useState<Lang>(mainLang);
  const [activeTab, setActiveTab] = useState<OFMSTab>('dashboard');
  const [files, setFiles] = useState<OfficialFileRecord[]>(INITIAL_OFFICIAL_FILES);
  const [archives, setArchives] = useState<ArchiveRecord[]>(INITIAL_ARCHIVE_RECORDS);
  const [handovers, setHandovers] = useState<FileHandoverEntry[]>(INITIAL_HANDOVERS);
  const [movementLogs, setMovementLogs] = useState<FileMovementLog[]>(INITIAL_MOVEMENT_LOGS);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDivisionFilter, setSelectedDivisionFilter] = useState('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');

  // Modals
  const [showAddFileModal, setShowAddFileModal] = useState(false);
  const [selectedFileForDetail, setSelectedFileForDetail] = useState<OfficialFileRecord | null>(null);
  const [clearanceOfficerSearch, setClearanceOfficerSearch] = useState('');
  const [selectedClearanceOfficer, setSelectedClearanceOfficer] = useState<string>('');

  // New File Form state
  const [newFileNumber, setNewFileNumber] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDivision, setNewDivision] = useState('ආයතන අංශය');
  const [newFileType, setNewFileType] = useState<FileType>('SUBJECT');
  const [newCustodian, setNewCustodian] = useState(currentUser?.fullName || 'නිලධාරී');
  const [newLocation, setNewLocation] = useState('ප්‍රධාන කාර්යාලය');
  const [newPriority, setNewPriority] = useState<FilePriority>('NORMAL');
  const [newRemarks, setNewRemarks] = useState('');

  // Translations helper
  const t = (si: string, en: string, ta: string) => {
    if (lang === 'si') return si;
    if (lang === 'ta') return ta;
    return en;
  };

  // Divisions list
  const divisions = useMemo(() => {
    const set = new Set(files.map((f) => f.division));
    return Array.from(set);
  }, [files]);

  // Filtered files
  const filteredFiles = useMemo(() => {
    return files.filter((f) => {
      const matchQuery =
        !searchQuery ||
        f.fileNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.fileName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.currentCustodian.toLowerCase().includes(searchQuery.toLowerCase());
      const matchDiv = selectedDivisionFilter === 'ALL' || f.division === selectedDivisionFilter;
      const matchType = selectedTypeFilter === 'ALL' || f.fileType === selectedTypeFilter;
      return matchQuery && matchDiv && matchType;
    });
  }, [files, searchQuery, selectedDivisionFilter, selectedTypeFilter]);

  // KPIs
  const totalFilesCount = files.length;
  const activeFilesCount = files.filter((f) => f.status === 'ACTIVE').length;
  const archiveFilesCount = archives.length;
  const pendingHandoversCount = handovers.filter((h) => h.status === 'PENDING').length;

  // Handle Add File
  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileNumber.trim() || !newFileName.trim()) return;
    const newRecord: OfficialFileRecord = {
      id: `f-${Date.now()}`,
      fileNumber: newFileNumber.trim(),
      fileName: newFileName.trim(),
      subject: newSubject.trim() || 'සාමාන්‍ය විෂය',
      division: newDivision,
      fileType: newFileType,
      openDate: new Date().toISOString().slice(0, 10),
      createdOfficer: currentUser?.fullName || 'ප්‍රධාන නිලධාරී',
      currentCustodian: newCustodian.trim() || 'නිලධාරී',
      location: newLocation.trim(),
      status: 'ACTIVE',
      priority: newPriority,
      remarks: newRemarks.trim(),
      createdAt: new Date().toISOString(),
    };
    setFiles([newRecord, ...files]);
    setMovementLogs([
      {
        id: `log-${Date.now()}`,
        fileNumber: newRecord.fileNumber,
        action: 'REGISTRATION',
        actor: currentUser?.fullName || 'පරිපාලක',
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        details: `නව ලිපිගොනුව ලියාපදිංචි කරන ලදී (${newRecord.division}).`,
      },
      ...movementLogs,
    ]);
    setNewFileNumber('');
    setNewFileName('');
    setNewSubject('');
    setNewRemarks('');
    setShowAddFileModal(false);
  };

  // Held files for selected clearance officer
  const officerHeldFiles = useMemo(() => {
    if (!selectedClearanceOfficer) return [];
    return files.filter(
      (f) =>
        f.currentCustodian.toLowerCase().includes(selectedClearanceOfficer.toLowerCase()) ||
        selectedClearanceOfficer.toLowerCase().includes(f.currentCustodian.toLowerCase())
    );
  }, [files, selectedClearanceOfficer]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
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
            onClick={() => setShowAddFileModal(true)}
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
                {divisions.map((div) => {
                  const count = files.filter((f) => f.division === div).length;
                  const percentage = totalFilesCount > 0 ? Math.round((count / totalFilesCount) * 100) : 0;
                  return (
                    <div key={div} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>{div}</span>
                        <span className="font-mono font-bold text-teal-600 dark:text-teal-400">{count} ({percentage}%)</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-teal-500 rounded-full" style={{ width: `${percentage}%` }} />
                      </div>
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
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {movementLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-start gap-3">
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
            <div className="flex flex-wrap items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('ගොනු අංකය, නම හෝ විෂය මඟින් සොයන්න...', 'Search by file number, name or subject...', 'கோப்பு எண் அல்லது பெயரால் தேടുക...')}
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedDivisionFilter}
                onChange={(e) => setSelectedDivisionFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="ALL">{t('සියලුම අංශ', 'All Divisions', 'அனைத்து பிரிவுகளும்')}</option>
                {divisions.map((div) => (
                  <option key={div} value={div}>{div}</option>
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
                    <th className="p-3.5 text-right">ක්‍රියා</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {filteredFiles.map((file) => (
                    <tr key={file.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-teal-700 dark:text-teal-400">{file.fileNumber}</td>
                      <td className="p-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{file.fileName}</p>
                        <p className="text-[11px] text-slate-500">{file.subject} · {file.fileType}</p>
                      </td>
                      <td className="p-3.5 text-slate-700 dark:text-slate-300">{file.division}</td>
                      <td className="p-3.5 font-medium text-slate-800 dark:text-slate-200">{file.currentCustodian}</td>
                      <td className="p-3.5 text-slate-600 dark:text-slate-400">{file.location}</td>
                      <td className="p-3.5">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          file.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-slate-500/10 text-slate-600'
                        }`}>
                          {file.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedFileForDetail(file)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 transition-colors"
                        >
                          {t('විස්තර', 'Details', 'விவரங்கள்')}
                        </button>
                      </td>
                    </tr>
                  ))}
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
              <span>{t('ස්ථාන මාරු සහ විශ්‍රාම ගොනු නිෂ්කාශනය (Transfer & Retirement Clearance)', 'Transfer & Retirement File Clearance', 'இடமாற்ற மற்றும் ஓய்வூதிய கோப்பு அனுமதி')}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                'නිලධාරියෙකු ස්ථාන මාරු වන විට හෝ විශ්‍රාම යන විට ඔහුගේ භාරයේ ඇති සියලුම ලිපිගොනු ස්වයංක්‍රීයව ලැයිස්තුගත කර භාරදීම් සහතිකය මුද්‍රණය කළ හැක.',
                'Select an officer to view all files currently in their custody for transfer or retirement clearance handover.',
                'அதிகாரியைத் தேர்ந்தெடுத்து கோப்புகளை ஒப்படைக்கவும்.'
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[280px]">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('නිලධාරියා තෝරන්න (Select Officer)', 'Select Officer', 'அதிகாரியைத் தேர்ந்தெடுக்கவும்')}
                </label>
                <select
                  value={selectedClearanceOfficer}
                  onChange={(e) => setSelectedClearanceOfficer(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none"
                >
                  <option value="">-- {t('නිලධාරියෙකු තෝරන්න', 'Select an officer', 'அதிகாரியைத் தேர்ந்தெடுக்கவும்')} --</option>
                  <option value="පී.වී.එම්.පී. වර්ණසූරිය මිය">පී.වී.එම්.පී. වර්ණසූරිය මිය (කළමනාකරණ සේවා)</option>
                  <option value="එස්.පී. ජයවර්ධන මයා">එස්.පී. ජයවර්ධන මයා (සංවර්ධන නිලධාරී)</option>
                  <option value="කේ.ආර්. සිල්වා මයා">කේ.ආර්. සිල්වා මයා (ඉඩම් නිලධාරී)</option>
                  <option value="නිතා පතිරණගේ මිය">නිතා පතිරණගේ මිය (පරිපාලන නිලධාරී)</option>
                </select>
              </div>

              {selectedClearanceOfficer && (
                <div className="flex items-end pt-5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 rounded-xl transition-all shadow-sm"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{t('නිශ්කාශන වාර්තාව මුද්‍රණය', 'Print Clearance Report', 'அறிக்கையை அச்சிடு')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {selectedClearanceOfficer && (
            <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {selectedClearanceOfficer} - {t('භාරයේ ඇති ලිපිගොනු ලැයිස්තුව', 'Files Held in Custody', 'கையிருப்பில் உள்ள கோப்புகள்')} ({officerHeldFiles.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">ස්ථාන මාරු හෝ විශ්‍රාම යාමේදී අනිවාර්යයෙන් භාරදිය යුතු ගොනු</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                  officerHeldFiles.length === 0 ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                }`}>
                  {officerHeldFiles.length === 0 ? 'Clearance Complete (නිශ්කාශිතයි)' : 'Handover Pending (භාරදීමට ඇත)'}
                </span>
              </div>

              <div className="space-y-2">
                {officerHeldFiles.length === 0 ? (
                  <p className="text-xs text-slate-500 italic p-4 text-center">මෙම නිලධාරියා සතුව වර්තමානයේ සක්‍රීය ගොනු නොමැත.</p>
                ) : (
                  officerHeldFiles.map((f) => (
                    <div key={f.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-teal-500/10 text-teal-600 flex items-center justify-center font-mono font-bold text-xs">
                          {f.fileNumber.slice(0, 3)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{f.fileNumber} - {f.fileName}</p>
                          <p className="text-[11px] text-slate-500">{f.division} · ආරම්භය: {f.openDate}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-teal-500/10 text-teal-700 dark:text-teal-300">
                          {f.status}
                        </span>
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
          <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Archive className="w-5 h-5 text-purple-500" />
              <span>{t('ලේඛනාගාර කළමනාකරණය (Archive Register)', 'Archive Management Register', 'காப்பக முகாமைத்துவப் பதிவு')}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                'ස්ථිරව හෝ තාවකාලිකව ලේඛනාගාරයට භාර දුන් ලිපිගොනු, පෙට්ටි අංක, රාක්ක අංක සහ රඳවාගැනීමේ කාල සීමාවන් මෙහි පාලනය වේ.',
                'Manage archived files, box numbers, rack numbers, retention periods and issue/return logs.',
                'காப்பகப்படுத்தப்பட்ட கோப்புகள் மற்றும் பெட்டி எண்களை நிர்வகிக்கவும்.'
              )}
            </p>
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
                    <th className="p-3.5">විශ්‍රාම/කාල සීමාව (Retention)</th>
                    <th className="p-3.5 text-right">තත්ත්වය</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {archives.map((arc) => (
                    <tr key={arc.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-purple-700 dark:text-purple-400">{arc.fileNumber}</td>
                      <td className="p-3.5 font-semibold text-slate-900 dark:text-white">{arc.fileName}</td>
                      <td className="p-3.5 text-slate-700 dark:text-slate-300">{arc.division}</td>
                      <td className="p-3.5 font-mono text-slate-800 dark:text-slate-200">{arc.boxNumber} / {arc.rackNumber}</td>
                      <td className="p-3.5 font-mono text-slate-600">{arc.archiveReference}</td>
                      <td className="p-3.5 text-slate-600">{arc.retentionPeriod} (කල් ඉකුම: {arc.disposalDueDate})</td>
                      <td className="p-3.5 text-right">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300">
                          {arc.isIssuedOut ? 'Issued Out (නිකුත් කර ඇත)' : 'In Archive (ලේඛනාගාරයේ ඇත)'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: HANDOVER REGISTER */}
      {activeTab === 'register' && (
        <div className="space-y-4">
          <div className="glass-surface p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-teal-500" />
              <span>{t('ගොනු භාරදීම් ලේඛනය (File Handover Register)', 'File Handover Register', 'கோப்பு ஒப்படைப்புப் பதிவு')}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(
                'නිලධාරීන් අතර හෝ ලේඛනාගාරයට ගොනු භාරදීමේ සහ භාරගැනීමේ ස්වයංක්‍රීය ලේඛනය.',
                'Automated register of file handovers between officers and archive.',
                'அதிகாரிகளுக்கு இடையேயான கோப்பு ஒப்படைப்புப் பதிவு.'
              )}
            </p>
          </div>

          <div className="glass-surface rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-900/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5">ගොනු අංකය (File No)</th>
                    <th className="p-3.5">ගොනු නම (File Name)</th>
                    <th className="p-3.5">භාරදුන් අය (Handed Over By)</th>
                    <th className="p-3.5">භාරගත් අය (Taken Over By)</th>
                    <th className="p-3.5">දිනය (Date)</th>
                    <th className="p-3.5 text-right">තත්ත්වය (Status)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {handovers.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                      <td className="p-3.5 font-mono font-bold text-teal-700 dark:text-teal-400">{h.fileNumber}</td>
                      <td className="p-3.5 font-semibold text-slate-900 dark:text-white">{h.fileName}</td>
                      <td className="p-3.5 text-slate-700 dark:text-slate-300">{h.handingOverOfficer} ({h.oldDivision})</td>
                      <td className="p-3.5 text-slate-700 dark:text-slate-300">{h.takingOverOfficer} ({h.newDivision})</td>
                      <td className="p-3.5 font-mono text-slate-600">{h.transferDate}</td>
                      <td className="p-3.5 text-right">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          h.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                        }`}>
                          {h.status}
                        </span>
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
                'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය සඳහා අවශ්‍ය සියලුම මාසික හා වාර්ෂික ලිපිගොනු වාර්තා.',
                'All required monthly and annual file management reports for Matara Divisional Secretariat.',
                'அனைத்து கோப்பு முகாமைத்துவ அறிக்கைகளும்.'
              )}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {[
                { title: '1. එක් එක් නිලධාරියා සතුව පවතින ලිපිගොනු වාර්තාව', desc: 'Officer-wise file custody report' },
                { title: '2. අංශ අනුව මුළු ලිපිගොනු සංඛ්‍යා වාර්තාව', desc: 'Division-wise total active files summary' },
                { title: '3. ලේඛනාගාරයේ පවතින ගොනු හා පෙට්ටි ලැයිස්තුව', desc: 'Archive boxes & rack master report' },
                { title: '4. ස්ථාන මාරුවීම්වලදී භාර නොදුන් ගොනු වාර්තාව', desc: 'Pending transfer handovers report' },
                { title: '5. ලේඛනාගාරයෙන් ලබාගෙන නැවත භාර නොදුන් ගොනු', desc: 'Unreturned archive files audit report' },
                { title: '6. විශ්‍රාම සහ ස්ථාන මාරු නිශ්කාශන සහතිකය', desc: 'Retirement & Transfer clearance certificate' },
              ].map((rep, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">{rep.title}</h3>
                    <p className="text-[11px] text-slate-500 mt-1">{rep.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t('වාර්තාව ලබාගැනීම', 'Generate Report', 'அறிக்கையைப் பெறு')}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW FILE */}
      {showAddFileModal && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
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
                    <option value="SUBJECT">{t('විෂයගත', 'Subject', 'விஷய')}</option>
                    <option value="INSTITUTIONAL">{t('ආයතනික', 'Institutional', 'நிறுவன')}</option>
                    <option value="PERSONAL">{t('පුද්ගලික', 'Personal', 'தனிப்பட்ட')}</option>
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
                    {t('අංශය (Division)', 'Division', 'பிரிவு')}
                  </label>
                  <select
                    value={newDivision}
                    onChange={(e) => setNewDivision(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="ආයතන අංශය">ආයතන අංශය</option>
                    <option value="සංවර්ධන අංශය">සංවර්ධන අංශය</option>
                    <option value="ඉඩම් අංශය">ඉඩම් අංශය</option>
                    <option value="ගිණුම් අංශය">ගිණුම් අංශය</option>
                    <option value="සමාජ සේවා අංශය">සමාජ සේවා අංශය</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('වර්තමාන භාරකරු (Current Custodian)', 'Current Custodian', 'தற்போதைய பொறுப்பாளர்')}
                  </label>
                  <input
                    type="text"
                    value={newCustodian}
                    onChange={(e) => setNewCustodian(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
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

      {/* MODAL: FILE DETAIL */}
      {selectedFileForDetail && (
        <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold text-teal-600 bg-teal-500/10 px-2 py-0.5 rounded">
                  {selectedFileForDetail.fileNumber}
                </span>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-1">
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
              <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800">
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
                  <p className="text-[10px] font-bold uppercase tracking-wider mb-0.5">ప్రత్యೇಕ සටහන් / Remarks:</p>
                  <p>{selectedFileForDetail.remarks}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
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
    </div>
  );
}
