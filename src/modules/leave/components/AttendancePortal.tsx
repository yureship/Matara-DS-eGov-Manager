import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileUp,
  Fingerprint,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { cleanTimeDisplay, formatHrsMinsText } from '../lib/claimFormExport.ts';
import {
  matchFingerprintRowToStaff,
  parseFingerprintLines,
  parseMultipleFingerprintPdfFiles,
  type ParsedFingerprintRow,
} from '../lib/fingerprintPdfParser.ts';
import { pickLang, t, trText, type Lang } from '../lib/i18n.ts';
import {
  computeUserMissedFingerprintReminders,
  getNonFieldLeaveDatesMap,
  getWeekdayLabel,
} from '../lib/leaveRules.ts';
import type {
  AttendanceRecord,
  CircularRules,
  FieldDutyEntry,
  HolidayEntry,
  LateCoverStatus,
  LeaveRequest,
  MissedFingerprintAck,
  StaffDirectoryEntry,
  StaffUser,
} from '../types/leave.ts';
import { MonthlySummaryReconcileModal } from './MonthlySummaryReconcileModal.tsx';
import { OfficerAutocomplete } from './OfficerAutocomplete.tsx';

interface AttendancePortalProps {
  currentUser: StaffUser;
  attendanceRecords: AttendanceRecord[];
  missedFingerprintAcks?: MissedFingerprintAck[];
  fieldDuties: FieldDutyEntry[];
  leaveRequests: LeaveRequest[];
  holidays: HolidayEntry[];
  rules?: CircularRules | null;
  staffDirectory: StaffDirectoryEntry[];
  approverOptions: StaffDirectoryEntry[];
  lang: Lang;
  onRefresh: () => void;
}

const LATE_STATUS_META: Record<LateCoverStatus, { en: string; si: string; ta: string; cls: string }> = {
  ON_TIME: {
    en: 'On Time',
    si: 'නියමිත වේලාවට',
    ta: 'சரியான நேரத்தில்',
    cls: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/25',
  },
  LATE_COVERED: {
    en: 'Late Covered',
    si: 'ප්‍රමාදය ආවරණය කළා',
    ta: 'தாமதம் ஈடுசெய்யப்பட்டது',
    cls: 'bg-sky-500/15 text-sky-800 dark:text-cyan-300 border-sky-500/25',
  },
  LATE_UNCOVERED: {
    en: 'Late Uncovered',
    si: 'ප්‍රමාදය ආවරණය කර නැත',
    ta: 'தாமதம் ஈடுசெய்யப்படவில்லை',
    cls: 'bg-red-500/15 text-red-800 dark:text-red-300 border-red-500/25',
  },
  SHORT_LEAVE: {
    en: 'Covered by Short Leave',
    si: 'කෙටි නිවාඩුවකින් ආවරණය කළා',
    ta: 'குறுகிய விடுமுறையால் ஈடு',
    cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
  },
  HALF_DAY: {
    en: 'Covered by Half Day',
    si: 'අර්ධ දින නිවාඩුවකින් ආවරණය කළා',
    ta: 'அரை நாள் விடுமுறையால் ஈடு',
    cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
  },
  EXCUSED: {
    en: 'Excused (Field / Official)',
    si: 'නිදහස් කළා (ක්ෂේත්‍ර / නිල)',
    ta: 'விலக்கு அளிக்கப்பட்டது',
    cls: 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-500/25',
  },
};

function getLateStatusLabel(status: LateCoverStatus, lang: Lang): { label: string; cls: string } {
  const m = LATE_STATUS_META[status];
  return { label: pickLang(lang, m.en, m.si, m.ta), cls: m.cls };
}

function getEffectiveFieldOutTime(
  rec: AttendanceRecord,
  holidays: HolidayEntry[],
  leaveOnDate?: LeaveRequest
): string {
  const explicitOut = cleanTimeDisplay(rec.outTime);
  const arr = cleanTimeDisplay(rec.officeArrivalTime);
  const end = cleanTimeDisplay(rec.serviceEndTime);
  if (leaveOnDate) {
    if (leaveOnDate.leaveType === 'HALF_DAY' || leaveOnDate.leaveType === 'SHORT_LEAVE') {
      return '';
    }
    const punchesCount = rec.punches?.length || 0;
    if (!explicitOut || (punchesCount === 2 && explicitOut === end)) {
      return '';
    }
  }
  if (explicitOut) return explicitOut;
  if (!arr || !end) return '';
  if (holidays.some((h) => h.date === rec.date)) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(rec.date)) {
    const day = new Date(`${rec.date}T00:00:00Z`).getUTCDay();
    if (day === 0 || day === 6) return '';
  }
  const [ah, am] = arr.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const arrM = ah * 60 + am;
  const endM = eh * 60 + em;
  if (endM < 16 * 60 && endM - arrM >= 15) return end;
  return '';
}

export const AttendancePortal: React.FC<AttendancePortalProps> = ({
  currentUser,
  attendanceRecords,
  missedFingerprintAcks = [],
  fieldDuties,
  leaveRequests,
  holidays,
  rules = null,
  staffDirectory,
  approverOptions,
  lang,
  onRefresh,
}) => {
  const isLeaveOrAdmin =
    currentUser.role === 'LEAVE_OFFICER' ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'SUPER_ADMIN';
  const canManageAttendanceOrOt = isLeaveOrAdmin || Boolean(currentUser.isClaimOfficer);
  const isCheckingOfficer = Boolean(
    currentUser.isAccountsBranchOfficer ||
      currentUser.isFinancialOfficer ||
      currentUser.isPayApproveOfficer ||
      currentUser.isAccountant
  );
  const canViewAllAttendance = canManageAttendanceOrOt || isCheckingOfficer;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [subView, setSubView] = useState<'daily' | 'late-cover' | 'overtime'>('daily');
  const [filterMonth, setFilterMonth] = useState(currentMonth);
  const [filterOfficerId, setFilterOfficerId] = useState<string>(canViewAllAttendance ? '' : currentUser.id);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [monthlyPdfModalOpen, setMonthlyPdfModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [ackBusyDate, setAckBusyDate] = useState<string | null>(null);

  // Fingerprint PDF Upload & Preview Modal state
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfDetectedDate, setPdfDetectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [pdfRows, setPdfRows] = useState<(ParsedFingerprintRow & { matchedUserId: string })[]>([]);
  const [bindFpIds, setBindFpIds] = useState(true);
  const [rawPasteText, setRawPasteText] = useState('');

  // Create / Edit Attendance / OT / Late Cover / Missed Punch Modal
  const [editModal, setEditModal] = useState<{
    mode: 'CREATE' | 'EDIT';
    existing?: AttendanceRecord;
  } | null>(null);
  const [edTargetUserId, setEdTargetUserId] = useState(currentUser.id);
  const [edDate, setEdDate] = useState(new Date().toISOString().slice(0, 10));
  const [edArrival, setEdArrival] = useState('08:30');
  const [edOut, setEdOut] = useState('');
  const [edIn, setEdIn] = useState('');
  const [edEnd, setEdEnd] = useState('16:15');
  const [edLateStatus, setEdLateStatus] = useState<LateCoverStatus>('ON_TIME');
  const [edLateNote, setEdLateNote] = useState('');
  const [edMissedNote, setEdMissedNote] = useState('');
  const [edOtHours, setEdOtHours] = useState('0');
  const [edOtRate, setEdOtRate] = useState('');
  const [edOtPurpose, setEdOtPurpose] = useState('');
  const [edSubmitOt, setEdSubmitOt] = useState(false);
  const [edOtApproverId, setEdOtApproverId] = useState('');
  const [edFinalEditNote, setEdFinalEditNote] = useState('');
  const [edFinalLocked, setEdFinalLocked] = useState(false);
  const [edBusy, setEdBusy] = useState(false);
  const [edError, setEdError] = useState('');

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AttendanceRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Overtime Approve/Reject modal
  const [otActionTarget, setOtActionTarget] = useState<{
    rec: AttendanceRecord;
    action: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [otActionNote, setOtActionNote] = useState('');
  const [otActionBusy, setOtActionBusy] = useState(false);

  const myAckByDate = useMemo(() => {
    const map = new Map<string, MissedFingerprintAck>();
    for (const ack of missedFingerprintAcks) {
      if (ack.userId === currentUser.id) {
        map.set(ack.date, ack);
      }
    }
    return map;
  }, [missedFingerprintAcks, currentUser.id]);

  const allAckMap = useMemo(() => {
    const map = new Map<string, MissedFingerprintAck>();
    for (const ack of missedFingerprintAcks) {
      map.set(`${ack.userId}::${ack.date}`, ack);
    }
    return map;
  }, [missedFingerprintAcks]);

  const nonFieldLeaveByUserDate = useMemo(() => {
    const map = new Map<string, LeaveRequest>();
    const userIds = Array.from(new Set(leaveRequests.map((r) => r.userId)));
    for (const uid of userIds) {
      const uMap = getNonFieldLeaveDatesMap(leaveRequests, uid);
      uMap.forEach((req, dt) => map.set(`${uid}::${dt}`, req));
    }
    return map;
  }, [leaveRequests]);

  // Missed fingerprint reminders for currentUser (respects role FP policy + suppresses any leave dates)
  const myMissedAlerts = useMemo(
    () =>
      computeUserMissedFingerprintReminders({
        user: currentUser,
        attendanceRecords,
        fieldDuties,
        holidays,
        leaveRequests,
        rules,
        monthFilter: filterMonth,
      }),
    [currentUser, attendanceRecords, fieldDuties, holidays, leaveRequests, rules, filterMonth]
  );

  const staffById = useMemo(() => {
    const map = new Map<string, StaffDirectoryEntry>();
    for (const s of staffDirectory) {
      map.set(s.id, s);
    }
    return map;
  }, [staffDirectory]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attendanceRecords
      .filter((a) => {
        if (filterMonth && !a.date.startsWith(filterMonth)) return false;
        if (!canViewAllAttendance) {
          if (subView === 'overtime') {
            return a.userId === currentUser.id || a.overtimeApproveOfficerId === currentUser.id;
          }
          return a.userId === currentUser.id;
        }
        if (filterOfficerId && a.userId !== filterOfficerId) return false;
        if (q) {
          const staff = staffById.get(a.userId);
          const haystack = [
            a.employeeCode,
            staff?.employeeCode,
            a.fingerprintId,
            staff?.fingerprintId,
            staff?.nic,
            a.employeeName,
            staff?.fullName,
            a.designation,
            staff?.designation,
            a.date,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName));
  }, [
    attendanceRecords,
    filterMonth,
    canViewAllAttendance,
    filterOfficerId,
    searchQuery,
    staffById,
    currentUser.id,
    subView,
  ]);

  const lateCoverRows = useMemo(
    () => filteredRecords.filter((a) => a.lateMinutes > 0 || a.lateCoverStatus !== 'ON_TIME'),
    [filteredRecords]
  );

  const overtimeRows = useMemo(
    () => filteredRecords.filter((a) => a.overtimeHours > 0 || a.overtimeStatus !== 'NONE' || a.extraStayMinutes >= 30),
    [filteredRecords]
  );

  const pendingOtApprovals = useMemo(
    () =>
      attendanceRecords.filter(
        (a) =>
          a.overtimeStatus === 'PENDING' &&
          (a.overtimeApproveOfficerId === currentUser.id ||
            (currentUser.role === 'SUPER_ADMIN' && a.userId !== currentUser.id))
      ),
    [attendanceRecords, currentUser.id, currentUser.role]
  );

  const fdMapByUserDate = useMemo(() => {
    const map = new Map<string, FieldDutyEntry[]>();
    for (const fd of fieldDuties) {
      const key = `${fd.userId}::${fd.dutyDate}`;
      const list = map.get(key) || [];
      list.push(fd);
      map.set(key, list);
    }
    return map;
  }, [fieldDuties]);

  const handlePdfFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    setPdfError('');
    setPdfBusy(true);
    setPdfFileName(files.length === 1 ? files[0].name : `${files.length} PDF files (${files.map((f) => f.name).join(', ')})`);
    try {
      const result = await parseMultipleFingerprintPdfFiles(files);
      setPdfDetectedDate(result.detectedDate);
      const mapped = result.rows.map((r) => {
        const match = matchFingerprintRowToStaff(r.fingerprintId, r.staffName, staffDirectory);
        return { ...r, matchedUserId: match?.id || '' };
      });
      setPdfRows(mapped);
      if (mapped.length === 0) {
        setRawPasteText(result.rawLinesPreview.join('\n'));
        setPdfError(
          pickLang(
            lang,
            'No punch rows were automatically recognized. Review the extracted text below or adjust lines.',
            'ඇඟිලි සලකුණු පේළි ස්වයංක්‍රීයව හඳුනාගත නොහැකි විය. පහත උපුටා ගත් පෙළ පරීක්ෂා කර සකසන්න.'
          )
        );
      }
      setPdfModalOpen(true);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : pickLang(lang, 'Unable to parse PDF file.', 'PDF ගොනුව කියවීමට නොහැකි විය.')
      );
      setPdfModalOpen(true);
    } finally {
      setPdfBusy(false);
    }
  };

  const handleReparseRawText = () => {
    const lines = rawPasteText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = parseFingerprintLines(lines, pdfDetectedDate);
    setPdfRows(
      parsed.map((r) => {
        const match = matchFingerprintRowToStaff(r.fingerprintId, r.staffName, staffDirectory);
        return { ...r, matchedUserId: match?.id || '' };
      })
    );
    setPdfError(
      parsed.length === 0
        ? pickLang(
            lang,
            'Still no punch rows matched. Format: FP_ID  Name  08:25  16:20',
            'තවමත් පේළි ගැළපී නැත. ආකෘතිය: FP_ID  නම  08:25  16:20'
          )
        : ''
    );
  };

  const handleApplyDetectedDateToAll = (newDate: string) => {
    setPdfDetectedDate(newDate);
    setPdfRows((prev) => prev.map((r) => ({ ...r, date: newDate })));
  };

  const handleConfirmPdfImport = async () => {
    if (pdfRows.length === 0) return;
    setPdfBusy(true);
    setPdfError('');
    try {
      const payloadRows = pdfRows.map((r) => ({
        date: r.date || pdfDetectedDate,
        fingerprintId: r.fingerprintId,
        staffName: r.staffName,
        userId: r.matchedUserId || undefined,
        punches: r.punches,
        officeArrivalTime: r.officeArrivalTime,
        outTime: r.outTime,
        inTime: r.inTime,
        serviceEndTime: r.serviceEndTime,
      }));
      const res = await apiRequest<{
        importedCount: number;
        updatedFieldDutyCount: number;
        unmatched: { fingerprintId: string; staffName: string; date: string }[];
      }>('/api/attendance/import-pdf', {
        method: 'POST',
        body: { rows: payloadRows, bindFingerprintIds: bindFpIds },
      });
      setPdfModalOpen(false);
      setPdfRows([]);
      setFeedback({
        type: 'ok',
        text: pickLang(
          lang,
          `Imported ${res.importedCount} fingerprint record(s) and auto-filled ${res.updatedFieldDutyCount} Field Duty record(s)${
            res.unmatched.length > 0 ? ` (${res.unmatched.length} unmatched)` : ''
          }.`,
          `ඇඟිලි සලකුණු වාර්තා ${res.importedCount}ක් ඇතුළත් කර ක්ෂේත්‍ර රාජකාරි වාර්තා ${res.updatedFieldDutyCount}ක් ස්වයංක්‍රීයව පුරවන ලදී${
            res.unmatched.length > 0 ? ` (නොගැළපුණු ${res.unmatched.length})` : ''
          }.`
        ),
      });
      onRefresh();
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : pickLang(lang, 'Fingerprint import failed.', 'ඇඟිලි සලකුණු ඇතුළත් කිරීම අසාර්ථක විය.')
      );
    } finally {
      setPdfBusy(false);
    }
  };

  const matchedAttendanceForCreate = useMemo(
    () =>
      editModal?.mode === 'CREATE'
        ? attendanceRecords.find((a) => a.userId === edTargetUserId && a.date === edDate) || null
        : null,
    [attendanceRecords, editModal?.mode, edTargetUserId, edDate]
  );

  const applyAttendanceForOfficerAndDate = (uid: string, targetDate: string, prefillMissedNote?: string) => {
    const fpRec = attendanceRecords.find((a) => a.userId === uid && a.date === targetDate);
    if (fpRec) {
      const leaveOnDate = nonFieldLeaveByUserDate.get(`${uid}::${targetDate}`);
      setEdArrival(cleanTimeDisplay(fpRec.officeArrivalTime));
      setEdOut(getEffectiveFieldOutTime(fpRec, holidays, leaveOnDate));
      setEdIn(cleanTimeDisplay(fpRec.inTime));
      setEdEnd(cleanTimeDisplay(fpRec.serviceEndTime));
      setEdLateStatus(fpRec.lateCoverStatus);
      setEdLateNote(fpRec.lateCoverNote || '');
      setEdMissedNote(prefillMissedNote || fpRec.missedFingerprintNote || '');
      setEdOtHours(String(fpRec.overtimeHours || 0));
      setEdOtRate(fpRec.overtimeHourlyRate ? String(fpRec.overtimeHourlyRate) : '');
      setEdOtPurpose(fpRec.overtimePurpose || '');
    } else {
      setEdArrival('08:30');
      setEdOut('');
      setEdIn('');
      setEdEnd('16:15');
      setEdLateStatus('ON_TIME');
      setEdLateNote('');
      setEdMissedNote(prefillMissedNote || '');
      setEdOtHours('0');
      setEdOtRate('');
      setEdOtPurpose('');
    }
  };

  const openCreateModal = (prefillDate?: string, prefillMissedNote?: string) => {
    const targetDate = prefillDate || new Date().toISOString().slice(0, 10);
    setEdTargetUserId(currentUser.id);
    setEdDate(targetDate);
    applyAttendanceForOfficerAndDate(currentUser.id, targetDate, prefillMissedNote);
    setEdSubmitOt(false);
    setEdOtApproverId('');
    setEdFinalEditNote('');
    setEdFinalLocked(false);
    setEdError('');
    setEditModal({ mode: 'CREATE' });
  };

  const openEditModal = (rec: AttendanceRecord) => {
    const leaveOnDate = nonFieldLeaveByUserDate.get(`${rec.userId}::${rec.date}`);
    setEdTargetUserId(rec.userId);
    setEdDate(rec.date);
    setEdArrival(cleanTimeDisplay(rec.officeArrivalTime));
    setEdOut(getEffectiveFieldOutTime(rec, holidays, leaveOnDate));
    setEdIn(cleanTimeDisplay(rec.inTime));
    setEdEnd(cleanTimeDisplay(rec.serviceEndTime));
    setEdLateStatus(rec.lateCoverStatus);
    setEdLateNote(rec.lateCoverNote || '');
    setEdMissedNote(rec.missedFingerprintNote || '');
    setEdOtHours(String(rec.overtimeHours || 0));
    setEdOtRate(rec.overtimeHourlyRate ? String(rec.overtimeHourlyRate) : '');
    setEdOtPurpose(rec.overtimePurpose || '');
    setEdSubmitOt(rec.overtimeStatus === 'PENDING');
    setEdOtApproverId(rec.overtimeApproveOfficerId || '');
    setEdFinalEditNote(rec.finalEditNote || '');
    setEdFinalLocked(Boolean(rec.isFinalLocked));
    setEdError('');
    setEditModal({ mode: 'EDIT', existing: rec });
  };

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
    setEdError('');
    const parsedOtHours = Number(edOtHours) || 0;
    const willSubmitOt = parsedOtHours > 0 && edSubmitOt;
    if (willSubmitOt && !edOtApproverId) {
      setEdError(
        pickLang(
          lang,
          'Please select an OT Approving Officer before submitting Overtime.',
          'අතිකාල (OT) අනුමැතිය සඳහා යොමු කිරීමට අවම වශයෙන් OT අනුමත කරන නිලධාරියෙකු (Approving Officer) තෝරාගත යුතුය.'
        )
      );
      return;
    }
    setEdBusy(true);
    try {
      if (editModal.mode === 'CREATE') {
        await apiRequest('/api/attendance', {
          method: 'POST',
          body: {
            userId: edTargetUserId,
            date: edDate,
            officeArrivalTime: edArrival,
            outTime: edOut,
            inTime: edIn,
            serviceEndTime: edEnd,
            lateCoverStatus: edLateStatus,
            lateCoverNote: edLateNote,
            missedFingerprintNote: edMissedNote,
            overtimeHours: parsedOtHours,
            overtimeHourlyRate: edOtRate ? Number(edOtRate) : undefined,
            overtimePurpose: edOtPurpose,
            submitOvertime: willSubmitOt,
            overtimeApproveOfficerId: willSubmitOt ? edOtApproverId : undefined,
          },
        });
        setFeedback({
          type: 'ok',
          text: pickLang(lang, `Attendance / regularization saved for ${edDate}.`, `${edDate} දින පැමිණීම / අතිකාල වාර්තාව සුරැකිණි.`),
        });
      } else if (editModal.existing) {
        const isFinalEdit = canManageAttendanceOrOt && (editModal.existing.userId !== currentUser.id || edFinalLocked || Boolean(edFinalEditNote.trim()));
        await apiRequest(`/api/attendance/${editModal.existing.id}`, {
          method: 'PATCH',
          body: {
            officeArrivalTime: edArrival,
            outTime: edOut,
            inTime: edIn,
            serviceEndTime: edEnd,
            lateCoverStatus: edLateStatus,
            lateCoverNote: edLateNote,
            missedFingerprintNote: edMissedNote,
            overtimeHours: parsedOtHours,
            overtimeHourlyRate: edOtRate ? Number(edOtRate) : undefined,
            overtimePurpose: edOtPurpose,
            submitOvertime: willSubmitOt,
            overtimeApproveOfficerId: willSubmitOt ? edOtApproverId : undefined,
            isFinalEdit,
            finalEditNote: isFinalEdit ? edFinalEditNote : undefined,
            isFinalLocked: canManageAttendanceOrOt ? edFinalLocked : undefined,
          },
        });
        setFeedback({
          type: 'ok',
          text: isFinalEdit
            ? pickLang(
                lang,
                `Attendance / OT updated by ${currentUser.isClaimOfficer && !isLeaveOrAdmin ? 'Claim Officer' : 'Leave Office'} for ${editModal.existing.employeeName} (${editModal.existing.date}).`,
                `${editModal.existing.employeeName} (${editModal.existing.date}) සඳහා ${currentUser.isClaimOfficer && !isLeaveOrAdmin ? 'Claim Officer' : 'නිවාඩු නිලධාරි'} විසින් පැමිණීම / OT යාවත්කාලීන කරන ලදී.`
              )
            : pickLang(lang, `Updated attendance record for ${editModal.existing.date}.`, `${editModal.existing.date} දින පැමිණීමේ වාර්තාව යාවත්කාලීන කෙරිණි.`),
        });
      }
      setEditModal(null);
      onRefresh();
    } catch (err) {
      setEdError(err instanceof Error ? err.message : pickLang(lang, 'Unable to save attendance record.', 'පැමිණීමේ වාර්තාව සුරැකීමට නොහැකි විය.'));
    } finally {
      setEdBusy(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/attendance/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedback({
        type: 'ok',
        text: pickLang(lang, `Deleted attendance record (${deleteTarget.date}).`, `පැමිණීමේ වාර්තාව (${deleteTarget.date}) මකා දමන ලදී.`),
      });
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : pickLang(lang, 'Failed to delete record.', 'වාර්තාව මකා දැමීම අසාර්ථක විය.') });
      setDeleteTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleOtApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otActionTarget) return;
    setOtActionBusy(true);
    try {
      await apiRequest(`/api/attendance/${otActionTarget.rec.id}/overtime-action`, {
        method: 'POST',
        body: { action: otActionTarget.action, note: otActionNote.trim() },
      });
      setFeedback({
        type: 'ok',
        text: pickLang(
          lang,
          `Overtime ${otActionTarget.action === 'APPROVE' ? 'Approved' : 'Rejected'} for ${otActionTarget.rec.employeeName} (${otActionTarget.rec.date}).`,
          `${otActionTarget.rec.employeeName} (${otActionTarget.rec.date}) සඳහා අතිකාල ${otActionTarget.action === 'APPROVE' ? 'අනුමත කරන ලදී' : 'ප්‍රතික්ෂේප කරන ලදී'}.`
        ),
      });
      setOtActionTarget(null);
      setOtActionNote('');
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : pickLang(lang, 'OT action failed.', 'අතිකාල ක්‍රියාව අසාර්ථක විය.') });
    } finally {
      setOtActionBusy(false);
    }
  };

  const handleAckMissedFingerprint = async (date: string, recordId?: string, reason?: string) => {
    setAckBusyDate(date);
    setFeedback(null);
    try {
      await apiRequest('/api/attendance/ack-missed', {
        method: 'POST',
        body: { date, recordId, reason },
      });
      setFeedback({
        type: 'ok',
        text:
          lang === 'si'
            ? `✓ දැක්කා — ${date} දින ඇඟිලි සලකුණු සිහිකැඳවීම සනිටුහන් කළා. වේලාවන් සකස් කිරීම Leave Officer වෙත දැනුම් දෙනු ඇත.`
            : `✓ Marked as Seen (දැක්කා) for ${date}. Time updates are handled by the Leave Officer.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to mark reminder as seen.' });
    } finally {
      setAckBusyDate(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="glass-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1E3A5F] to-teal-700 text-white flex items-center justify-center shrink-0">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {pickLang(
                  lang,
                  `${t(lang, 'attendanceNavTab')} & Fingerprint Daily In/Out`,
                  'දෛනික පැමිණීම, අතිකාල (OT) හා ඇඟිලි සලකුණු (In/Out) වාර්තා'
                )}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {pickLang(
                  lang,
                  'Leave Officer or Claim Officer imports daily or multi-day Fingerprint PDFs (single or multiple files) — matching Fingerprint ID ↔ Staff ID and auto-adding OT dates & hours to පොදු 35A (audited). Users can view attendance and tick "දැක්කා (Seen)" on missed fingerprint reminders.',
                  'නිවාඩු නිලධාරි හෝ Claim Officer දිනපතා / බහු-දින ඇඟිලි සලකුණු PDF උඩුගත කළ විට Fingerprint ID ↔ Staff ID සංසන්දනය කර OT දින සහ පැය පොදු 35අ වෙත ස්වයංක්‍රීයව එක් වේ. ඇඟිලි සලකුණු අමතක වූ සිහිකැඳවීම් සඳහා "දැක්කා (Seen)" සලකුණු කළ හැක.'
                )}
              </p>
            </div>
          </div>

          {(canViewAllAttendance || canManageAttendanceOrOt) && (
            <div className="flex flex-wrap items-center gap-2">
              {canViewAllAttendance && (
                <button
                  type="button"
                  onClick={() => setMonthlyPdfModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-700 to-cyan-700 hover:brightness-110 rounded-xl shadow-sm"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>
                    {pickLang(
                      lang,
                      'Monthly Summary PDF (Legal)',
                      'මාසික Summary PDF (Legal)'
                    )}
                  </span>
                </button>
              )}
              {canManageAttendanceOrOt && (
                <>
                  <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-teal-700 dark:from-cyan-600 dark:to-teal-600 hover:brightness-110 rounded-xl shadow-sm cursor-pointer">
                    <FileUp className="w-4 h-4" />
                    <span>
                      {pdfBusy
                        ? pickLang(lang, 'Parsing PDF(s)...', 'PDF කියවමින් පවතී...')
                        : pickLang(lang, `${t(lang, 'fingerprintPdfUpload')} (Multi)`, `${t(lang, 'fingerprintPdfUpload')} (බහු-ගොනු)`)}
                    </span>
                    <input type="file" multiple accept="application/pdf,.pdf" onChange={handlePdfFileSelect} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white bg-white/80 dark:bg-white/10 hover:bg-white border border-slate-300 dark:border-white/15 rounded-xl"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{pickLang(lang, 'Record Attendance / OT', 'පැමිණීම / අතිකාල (OT) ඇතුළත් කරන්න')}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Filters & Sub-View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubView('daily')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                subView === 'daily'
                  ? 'bg-[#1E3A5F] text-white dark:bg-cyan-600'
                  : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-200'
              }`}
            >
              {pickLang(lang, 'Daily Attendance & Field Duty', 'දෛනික පැමිණීම සහ බැහැර රාජකාරි')} ({filteredRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('late-cover')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                subView === 'late-cover'
                  ? 'bg-[#1E3A5F] text-white dark:bg-cyan-600'
                  : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-200'
              }`}
            >
              {t(lang, 'lateCoverTab')} ({lateCoverRows.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('overtime')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                subView === 'overtime'
                  ? 'bg-[#1E3A5F] text-white dark:bg-cyan-600'
                  : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-200'
              }`}
            >
              {t(lang, 'overtimeWorkTab')} ({overtimeRows.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="px-3 py-1.5 font-mono rounded-lg glass-input"
            />
            {canViewAllAttendance && (
              <>
                <select
                  value={filterOfficerId}
                  onChange={(e) => setFilterOfficerId(e.target.value)}
                  className="px-3 py-1.5 rounded-lg glass-input max-w-xs"
                >
                  <option value="">
                    {pickLang(lang, 'All Officers', 'සියලුම නිලධාරීන්')} ({staffDirectory.length})
                  </option>
                  {staffDirectory.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.fingerprintId || s.employeeCode || s.nic})
                    </option>
                  ))}
                </select>
                <div className="relative min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={pickLang(
                      lang,
                      'Search Staff ID, NIC or Name...',
                      'Staff ID, NIC හෝ නම සොයන්න...'
                    )}
                    className="w-full pl-8 pr-7 py-1.5 rounded-lg glass-input text-xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Missed Fingerprint Reminder Banner */}
      {(myMissedAlerts.flagged.length > 0 ||
        myMissedAlerts.missingDays.length > 0 ||
        myMissedAlerts.fdWithoutArrival.length > 0) && (
        <div className="rounded-2xl p-4 bg-amber-500/12 border border-amber-500/30 text-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'missedFingerprintAlert')}</span>
              {myMissedAlerts.policy.mode === 'WEEKLY_DAY' && myMissedAlerts.policy.requiredDay != null && (
                <span className="font-normal text-[11px] text-amber-800 dark:text-amber-300">
                  ({pickLang(lang, 'Weekly Day', 'සතියේ දිනය')}: {getWeekdayLabel(myMissedAlerts.policy.requiredDay, lang)})
                </span>
              )}
            </div>
            <span className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
              {isLeaveOrAdmin
                ? pickLang(
                    lang,
                    'Tick Seen or update time as Leave Officer (audited).',
                    'දැක්කා ලෙස සලකුණු කරන්න හෝ නිවාඩු නිලධාරි ලෙස වේලාව යාවත්කාලීන කරන්න (Audit වේ).'
                  )
                : pickLang(
                    lang,
                    'Tick "දැක්කා (Seen)" to acknowledge. Time corrections are added/edited only by Leave Officer.',
                    '"දැක්කා (Seen)" tick කරන්න. වේලාවන් වෙනස් කිරීම හෝ එක් කිරීම නිවාඩු නිලධාරි (Leave Officer) පමණක් සිදු කරයි.'
                  )}
            </span>
          </div>
          <div className="space-y-1.5">
            {myMissedAlerts.flagged.map((rec) => {
              const ack = myAckByDate.get(rec.date) || (rec.missedAckAt ? { acknowledgedAt: rec.missedAckAt } : undefined);
              return (
                <div key={rec.id} className="flex flex-wrap items-center justify-between gap-2 text-amber-950 dark:text-amber-100">
                  <span>
                    <strong className="font-mono">{rec.date}</strong> · {rec.missedFingerprintType} (
                    {pickLang(lang, 'Arr', 'පැමිණීම')}: {rec.officeArrivalTime || pickLang(lang, 'Missing', 'නැත')},{' '}
                    {pickLang(lang, 'End', 'අවසන්')}: {rec.serviceEndTime || pickLang(lang, 'Missing', 'නැත')})
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ack ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 border border-emerald-500/35 rounded-lg">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>✓ දැක්කා ({ack.acknowledgedAt.slice(0, 16).replace('T', ' ')})</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={ackBusyDate === rec.date}
                        onClick={() => handleAckMissedFingerprint(rec.date, rec.id, rec.missedFingerprintType)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg disabled:opacity-50"
                      >
                        <input type="checkbox" readOnly checked={false} className="pointer-events-none rounded border-white" />
                        <span>
                          {ackBusyDate === rec.date
                            ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                            : pickLang(lang, 'Seen (දැක්කා)', 'දැක්කා (Seen)')}
                        </span>
                      </button>
                    )}
                    {isLeaveOrAdmin && (
                      <button
                        type="button"
                        onClick={() => openEditModal(rec)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#1E3A5F] text-white rounded-lg"
                      >
                        {pickLang(lang, 'Edit Time', 'වේලාව සකසන්න')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {myMissedAlerts.missingDays.map((m) => {
              const ack = myAckByDate.get(m.date);
              const reasonText = pickLang(lang, m.reasonEn, m.reasonSi, m.reasonTa);
              return (
                <div key={m.date} className="flex flex-wrap items-center justify-between gap-2 text-amber-950 dark:text-amber-100">
                  <span>
                    <strong className="font-mono">{m.date}</strong> · {reasonText}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ack ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 border border-emerald-500/35 rounded-lg">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>✓ දැක්කා ({ack.acknowledgedAt.slice(0, 16).replace('T', ' ')})</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={ackBusyDate === m.date}
                        onClick={() => handleAckMissedFingerprint(m.date, undefined, reasonText)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg disabled:opacity-50"
                      >
                        <input type="checkbox" readOnly checked={false} className="pointer-events-none rounded border-white" />
                        <span>
                          {ackBusyDate === m.date
                            ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                            : pickLang(lang, 'Seen (දැක්කා)', 'දැක්කා (Seen)')}
                        </span>
                      </button>
                    )}
                    {isLeaveOrAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          openCreateModal(
                            m.date,
                            pickLang(
                              lang,
                              'Forgot fingerprint punch — entered by Leave Officer',
                              'ඇඟිලි සලකුණ අමතක විය — නිවාඩු නිලධාරි විසින් ඇතුළත් කරන ලදී'
                            )
                          )
                        }
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#1E3A5F] text-white rounded-lg"
                      >
                        {pickLang(lang, 'Add Time', 'වේලාව එක් කරන්න')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {myMissedAlerts.fdWithoutArrival.map((fd) => {
              const ack = myAckByDate.get(fd.dutyDate);
              return (
                <div key={fd.id} className="flex flex-wrap items-center justify-between gap-2 text-amber-950 dark:text-amber-100">
                  <span>
                    <strong className="font-mono">{fd.dutyDate}</strong> ·{' '}
                    {pickLang(
                      lang,
                      `Field Duty (${fd.refNumber}) recorded without morning Office Arrival Time.`,
                      `බැහැර රාජකාරිය (${fd.refNumber}) උදෑසන කාර්යාල පැමිණි වේලාව නොමැතිව සටහන් කර ඇත.`
                    )}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ack ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 border border-emerald-500/35 rounded-lg">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>✓ දැක්කා ({ack.acknowledgedAt.slice(0, 16).replace('T', ' ')})</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={ackBusyDate === fd.dutyDate}
                        onClick={() => handleAckMissedFingerprint(fd.dutyDate, undefined, `Field Duty (${fd.refNumber}) missing arrival`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg disabled:opacity-50"
                      >
                        <input type="checkbox" readOnly checked={false} className="pointer-events-none rounded border-white" />
                        <span>
                          {ackBusyDate === fd.dutyDate
                            ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                            : pickLang(lang, 'Seen (දැක්කා)', 'දැක්කා (Seen)')}
                        </span>
                      </button>
                    )}
                    {isLeaveOrAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          openCreateModal(
                            fd.dutyDate,
                            pickLang(
                              lang,
                              `Field Duty day (${fd.refNumber}) — missed morning fingerprint`,
                              `බැහැර රාජකාරි දිනය (${fd.refNumber}) — උදෑසන ඇඟිලි සලකුණ අමතක විය`
                            )
                          )
                        }
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#1E3A5F] text-white rounded-lg"
                      >
                        {pickLang(lang, 'Add Time', 'වේලාව එක් කරන්න')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pending OT Approvals Queue (for Approving Officers) */}
      {pendingOtApprovals.length > 0 && (
        <div className="glass-surface rounded-2xl p-4 space-y-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-600" />
            <span>
              {pickLang(
                lang,
                'Pending Overtime Approvals Assigned to You',
                'ඔබ වෙත යොමු කර ඇති අනුමත කළ යුතු අතිකාල (OT) ඉල්ලීම්'
              )}{' '}
              ({pendingOtApprovals.length})
            </span>
          </div>
          <div className="divide-y divide-slate-200/60 dark:divide-white/10">
            {pendingOtApprovals.map((rec) => (
              <div key={rec.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">{rec.employeeName}</span>{' '}
                  <span className="font-mono text-slate-500">({rec.date})</span> ·{' '}
                  <strong className="font-mono text-[#1E3A5F] dark:text-cyan-300">
                    {formatHrsMinsText(rec.overtimeHours)} ({rec.overtimeHours}h OT)
                  </strong>{' '}
                  · <span>{rec.overtimePurpose || pickLang(lang, 'Overtime Duty', 'අතිකාල රාජකාරි')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOtActionNote(pickLang(lang, 'Approved', 'අනුමත කරන ලදී'));
                      setOtActionTarget({ rec, action: 'APPROVE' });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold text-white bg-emerald-600 rounded-lg"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{pickLang(lang, 'Approve OT', 'OT අනුමත කරන්න')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtActionNote('');
                      setOtActionTarget({ rec, action: 'REJECT' });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg"
                  >
                    <XCircle className="w-3 h-3" />
                    <span>{pickLang(lang, 'Reject', 'ප්‍රතික්ෂේප කරන්න')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-500/15 border-red-500/30 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SUB-VIEW 1: DAILY ATTENDANCE & OWN FIELD DUTIES */}
      {subView === 'daily' && (
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">{pickLang(lang, 'Date & Officer', 'දිනය සහ නිලධාරියා')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Arrival (Initial In)', 'මුල් පැමිණීම (කාර්යාලයට)')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Out / In', 'පිටවූ / ආපසු පැමිණි')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Service End', 'සේවය අවසන්')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Own Field Duties & Source', 'බැහැර රාජකාරි සහ මූලාශ්‍රය')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Late / OT / Lock', 'ප්‍රමාද / OT / තත්ත්වය')}</th>
                  <th className="py-3 px-4 text-right">{pickLang(lang, 'Actions', 'ක්‍රියා')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      {pickLang(
                        lang,
                        `No attendance records for ${filterMonth}. Leave Officer can upload Daily Fingerprint PDF or record manually.`,
                        `${filterMonth} සඳහා පැමිණීමේ වාර්තා නොමැත. නිවාඩු නිලධාරිට දෛනික Fingerprint PDF උඩුගත කිරීමට හෝ අතින් ඇතුළත් කිරීමට හැක.`
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => {
                    const fds = fdMapByUserDate.get(`${rec.userId}::${rec.date}`) || [];
                    const leaveOnDate = nonFieldLeaveByUserDate.get(`${rec.userId}::${rec.date}`);
                    const canUserModify = canManageAttendanceOrOt;
                    const rowAck = allAckMap.get(`${rec.userId}::${rec.date}`);
                    const seenAt = rec.missedAckAt || rowAck?.acknowledgedAt;
                    const lateMeta = getLateStatusLabel(rec.lateCoverStatus, lang);
                    const arrClean = cleanTimeDisplay(rec.officeArrivalTime);
                    const outClean = getEffectiveFieldOutTime(rec, holidays, leaveOnDate);
                    const inClean = cleanTimeDisplay(rec.inTime);
                    const endClean = cleanTimeDisplay(rec.serviceEndTime);
                    return (
                      <tr key={rec.id} className="hover:bg-white/40 dark:hover:bg-white/5 align-top">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">{rec.date}</div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200">{rec.employeeName}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {pickLang(lang, 'Staff', 'නිලධාරි')}: {rec.employeeCode || '—'} · FP: {rec.fingerprintId || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <div className="font-bold text-slate-900 dark:text-cyan-300">{arrClean || '—'}</div>
                          {rec.missedFingerprintFlag && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold">
                              {rec.missedFingerprintType}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                          <div>{pickLang(lang, 'Out', 'පිටවීම')}: {outClean || '—'}</div>
                          <div>{pickLang(lang, 'In', 'පැමිණීම')}: {inClean || '—'}</div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          {endClean || '—'}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <div className="text-[10px] font-mono text-slate-500">{rec.source}</div>
                          {fds.length > 0 ? (
                            fds.map((fd) => (
                              <div key={fd.id} className="text-[11px] text-sky-800 dark:text-cyan-300">
                                <strong>{fd.refNumber}</strong> ({fd.status}): {cleanTimeDisplay(fd.outTime) || fd.outTime} · {fd.location}
                              </div>
                            ))
                          ) : leaveOnDate && (leaveOnDate.leaveType === 'HALF_DAY' || leaveOnDate.leaveType === 'SHORT_LEAVE') ? (
                            <span className="inline-block text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              {leaveOnDate.leaveType === 'HALF_DAY'
                                ? pickLang(lang, 'Half-Day Leave — excluded from Field Duty', 'වරු නිවාඩු — බැහැර රාජකාරි සඳහා ඇතුළත් නොවේ')
                                : pickLang(lang, 'Short Leave — excluded from Field Duty', 'කෙටි නිවාඩු — බැහැර රාජකාරි සඳහා ඇතුළත් නොවේ')}
                            </span>
                          ) : outClean ? (
                            <span className="inline-block text-[11px] font-medium text-sky-700 dark:text-cyan-300">
                              {pickLang(
                                lang,
                                `Field exit detected (${outClean}) — complete under My Field Duties`,
                                `බැහැර පිටවීමක් (${outClean}) — මගේ ක්ෂේත්‍ර රාජකාරි හරහා සම්පූර්ණ කරන්න`
                              )}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {pickLang(lang, 'No field duty on date', 'මෙම දින බැහැර රාජකාරි නැත')}
                            </span>
                          )}
                          {rec.missedFingerprintNote && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-300">
                              {pickLang(lang, 'Note', 'සටහන')}: {rec.missedFingerprintNote}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1 text-[11px]">
                          {rec.lateMinutes > 0 && (
                            <div className="text-red-700 dark:text-red-300 font-mono">
                              {pickLang(lang, 'Late', 'ප්‍රමාදය')}: {rec.lateMinutes}m ({lateMeta.label})
                            </div>
                          )}
                          {rec.overtimeHours > 0 && (
                            <div className="text-indigo-700 dark:text-indigo-300 font-mono">
                              OT: {rec.overtimeHours}h / {formatHrsMinsText(rec.overtimeHours)} ({rec.overtimeStatus})
                            </div>
                          )}
                          {seenAt && (
                            <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>දැක්කා ({seenAt.slice(0, 10)})</span>
                            </div>
                          )}
                          {rec.isFinalLocked ? (
                            <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                              <Lock className="w-3 h-3" />
                              <span>
                                {pickLang(lang, 'Finalized', 'ස්ථිර කළා')} ({rec.finalEditedBy || pickLang(lang, 'Leave Office', 'නිවාඩු කාර්යාලය')})
                              </span>
                            </div>
                          ) : rec.finalEditedAt ? (
                            <div className="text-[10px] text-slate-500">
                              {pickLang(lang, 'Edited by Leave Office', 'නිවාඩු නිලධාරි සංස්කරණය කළා')}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          {canUserModify ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 border border-slate-300 dark:border-white/15 rounded-lg"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>{pickLang(lang, 'Edit / Finalize', 'සංස්කරණය / ස්ථිර කරන්න')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rec)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 rounded-lg"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Lock className="w-3 h-3" />
                              <span>{pickLang(lang, 'Leave Office only', 'නිවාඩු අංශයට පමණි')}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: LATE ARRIVAL & LATE COVER */}
      {subView === 'late-cover' && (
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">{pickLang(lang, 'Date & Officer', 'දිනය සහ නිලධාරියා')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Arrival / End', 'පැමිණීම / අවසන්')}</th>
                  <th className="py-3 px-4 text-right">{pickLang(lang, 'Late Mins (>08:30)', 'ප්‍රමාද මිනිත්තු (>08:30)')}</th>
                  <th className="py-3 px-4 text-right">{pickLang(lang, 'Extra Stay (>16:15)', 'අමතර රැඳී සිටීම (>16:15)')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Late Cover Status & Note', 'ප්‍රමාද ආවරණ තත්ත්වය හා සටහන')}</th>
                  <th className="py-3 px-4 text-right">{pickLang(lang, 'Edit Cover', 'ආවරණය සකසන්න')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                {lateCoverRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      {pickLang(lang, `No late arrivals recorded for ${filterMonth}.`, `${filterMonth} සඳහා ප්‍රමාද පැමිණීම් වාර්තා වී නොමැත.`)}
                    </td>
                  </tr>
                ) : (
                  lateCoverRows.map((rec) => {
                    const st = getLateStatusLabel(rec.lateCoverStatus, lang);
                    return (
                      <tr key={rec.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold">{rec.date}</div>
                          <div className="font-semibold">{rec.employeeName}</div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {pickLang(lang, 'In', 'පැමිණීම')} {cleanTimeDisplay(rec.officeArrivalTime) || '—'} · {pickLang(lang, 'End', 'අවසන්')} {cleanTimeDisplay(rec.serviceEndTime) || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-red-700 dark:text-red-300">
                          {rec.lateMinutes}m
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-sky-700 dark:text-cyan-300">
                          {rec.extraStayMinutes}m
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold border ${st.cls}`}>
                            {st.label}
                          </span>
                          {rec.lateCoverNote && <div className="text-[11px] text-slate-500 mt-0.5">{rec.lateCoverNote}</div>}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isLeaveOrAdmin ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white/80 dark:bg-white/10 border border-slate-300 dark:border-white/15 rounded-lg"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{pickLang(lang, 'Update Cover', 'ආවරණය යාවත්කාලීන කරන්න')}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">{pickLang(lang, 'Leave Office only', 'නිවාඩු අංශයට පමණි')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: OVERTIME WORKS */}
      {subView === 'overtime' && (
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-cyan-300" />
            <span>
              {pickLang(
                lang,
                'Fingerprint PDF OT dates & hours automatically populate පොදු 35A (General 35A Overtime Voucher). Leave Officer and Claim Officer can edit OT dates/hours here.',
                'ඇඟිලි සලකුණු PDF අනුව OT දින හා පැය ගණන් ස්වයංක්‍රීයව පොදු 35අ (අතිකාල) වවුචරයට එක් වේ. නිවාඩු නිලධාරිට සහ Claim Officerට මෙහිදී OT දින/පැය සංස්කරණය කළ හැක.'
              )}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">{pickLang(lang, 'Date & Officer', 'දිනය සහ නිලධාරියා')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'End Time / Extra Mins', 'අවසන් වේලාව / අමතර මිනිත්තු')}</th>
                  <th className="py-3 px-4 text-right">{pickLang(lang, 'OT Hours (Hrs/Mins) & Amount', 'OT පැය (පැය/මිනිත්තු) හා මුදල')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'Purpose & Approver', 'කාර්යය හා අනුමත කළ නිලධාරියා')}</th>
                  <th className="py-3 px-4">{pickLang(lang, 'OT Status', 'OT තත්ත්වය')}</th>
                  <th className="py-3 px-4 text-right">{pickLang(lang, 'Action', 'ක්‍රියාව')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
                {overtimeRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      {pickLang(lang, `No Overtime entries found for ${filterMonth}.`, `${filterMonth} සඳහා අතිකාල (OT) වාර්තා නොමැත.`)}
                    </td>
                  </tr>
                ) : (
                  overtimeRows.map((rec) => (
                    <tr key={rec.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold">{rec.date}</div>
                        <div className="font-semibold">{rec.employeeName}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {pickLang(lang, 'Arr', 'පැමිණීම')} {cleanTimeDisplay(rec.officeArrivalTime) || '—'} · {pickLang(lang, 'End', 'අවසන්')} {cleanTimeDisplay(rec.serviceEndTime) || '—'} (+{rec.extraStayMinutes}m)
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold text-indigo-700 dark:text-cyan-300">
                          {rec.overtimeHours} hrs ({formatHrsMinsText(rec.overtimeHours)})
                        </div>
                        {rec.overtimeAmount !== undefined && (
                          <div className="text-[11px] text-slate-500">Rs. {rec.overtimeAmount.toFixed(2)}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div>{rec.overtimePurpose || pickLang(lang, 'Overtime Duty', 'අතිකාල රාජකාරි')}</div>
                        <div className="text-[11px] text-slate-500">
                          {rec.overtimeApprovedBy ||
                            rec.overtimeApproveOfficerName ||
                            pickLang(lang, 'Auto-loaded to පොදු 35A', 'පොදු 35අ වෙත ස්වයංක්‍රීයව එක් වේ')}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold">{rec.overtimeStatus}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {canManageAttendanceOrOt ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white/80 dark:bg-white/10 border border-slate-300 dark:border-white/15 rounded-lg"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{pickLang(lang, 'Edit / Submit OT', 'සංස්කරණය / OT යොමු කරන්න')}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {pickLang(lang, 'Leave / Claim Office only', 'නිවාඩු / Claim නිලධාරිට පමණි')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FINGERPRINT PDF PREVIEW & MAPPING MODAL */}
      {pdfModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-surface rounded-2xl w-full max-w-5xl p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {pickLang(
                    lang,
                    'Fingerprint Daily In/Out PDF Preview & Staff ID Matching',
                    'ඇඟිලි සලකුණු (In/Out) PDF පෙරදසුන හා Staff ID ගැළපීම'
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {pickLang(lang, 'File', 'ගොනුව')}: <strong>{pdfFileName}</strong> ·{' '}
                  {pickLang(
                    lang,
                    'Verify matched officers and times before importing into Attendance & Field Duties.',
                    'පැමිණීම්, බැහැර රාජකාරි සහ පොදු 35අ (අතිකාල) වෙත ඇතුළත් කිරීමට පෙර නිලධාරීන් හා වේලාවන් පරීක්ෂා කරන්න.'
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setPdfModalOpen(false)} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {pdfError && (
              <div className="px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
                {pdfError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <label className="font-semibold">
                  {pickLang(lang, 'Report Date Override:', 'වාර්තා දිනය වෙනස් කරන්න:')}
                </label>
                <input
                  type="date"
                  value={pdfDetectedDate}
                  onChange={(e) => handleApplyDetectedDateToAll(e.target.value)}
                  className="px-3 py-1.5 font-mono rounded-lg glass-input"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bindFpIds}
                  onChange={(e) => setBindFpIds(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>
                  {pickLang(
                    lang,
                    'Save newly matched Fingerprint IDs onto officer profiles for future PDF uploads',
                    'ඉදිරි PDF උඩුගත කිරීම් සඳහා අලුතින් ගැළපූ Fingerprint ID නිලධාරි ගිණුම්වල සුරකින්න'
                  )}
                </span>
              </label>
            </div>

            {pdfRows.length > 0 ? (
              <div className="overflow-x-auto max-h-96 border border-slate-200/70 dark:border-white/15 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-100/80 dark:bg-slate-900/70 sticky top-0">
                    <tr>
                      <th className="py-2 px-2">{pickLang(lang, 'Date', 'දිනය')}</th>
                      <th className="py-2 px-2">{pickLang(lang, 'PDF FP ID & Name', 'PDF FP අංකය හා නම')}</th>
                      <th className="py-2 px-2">{pickLang(lang, 'Matched Staff Officer', 'ගැළපුණු නිලධාරියා')}</th>
                      <th className="py-2 px-2">{pickLang(lang, 'Arrival', 'පැමිණීම')}</th>
                      <th className="py-2 px-2">{pickLang(lang, 'Out / In', 'පිටවීම / ඇතුළුවීම')}</th>
                      <th className="py-2 px-2">{pickLang(lang, 'End', 'අවසන්')}</th>
                      <th className="py-2 px-1"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                    {pdfRows.map((row, idx) => (
                      <tr key={row.rowKey}>
                        <td className="py-1.5 px-2 font-mono">{row.date}</td>
                        <td className="py-1.5 px-2">
                          <div className="font-mono font-bold">{row.fingerprintId || '—'}</div>
                          <div className="text-slate-500">{row.staffName || '—'}</div>
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={row.matchedUserId}
                            onChange={(e) =>
                              setPdfRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, matchedUserId: e.target.value } : r))
                              )
                            }
                            className={`w-full max-w-xs px-2 py-1 rounded glass-input ${
                              !row.matchedUserId ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30' : ''
                            }`}
                          >
                            <option value="">
                              {pickLang(lang, '-- Unmatched (Skip or Select Officer) --', '-- නොගැළපුණි (මඟ හරින්න හෝ නිලධාරියෙකු තෝරන්න) --')}
                            </option>
                            {staffDirectory.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.fullName} ({s.employeeCode || s.nic}
                                {s.fingerprintId ? ` · FP:${s.fingerprintId}` : ''})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="time"
                            value={row.officeArrivalTime || ''}
                            onChange={(e) =>
                              setPdfRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, officeArrivalTime: e.target.value } : r))
                              )
                            }
                            className="px-1.5 py-1 font-mono rounded glass-input"
                          />
                        </td>
                        <td className="py-1.5 px-2 font-mono">
                          {row.outTime || '—'} / {row.inTime || '—'}
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="time"
                            value={row.serviceEndTime || ''}
                            onChange={(e) =>
                              setPdfRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, serviceEndTime: e.target.value } : r))
                              )
                            }
                            className="px-1.5 py-1 font-mono rounded glass-input"
                          />
                        </td>
                        <td className="py-1.5 px-1 text-right">
                          <button
                            type="button"
                            onClick={() => setPdfRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <label className="block font-semibold">
                  {pickLang(
                    lang,
                    'Extracted PDF Text / Paste Lines (Format: ID Name 08:25 16:20):',
                    'PDF එකෙන් ගත් පෙළ / පේළි අලවන්න (ආකෘතිය: ID නම 08:25 16:20):'
                  )}
                </label>
                <textarea
                  rows={6}
                  value={rawPasteText}
                  onChange={(e) => setRawPasteText(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-xl glass-input"
                />
                <button
                  type="button"
                  onClick={handleReparseRawText}
                  className="px-3 py-1.5 font-semibold text-white bg-[#1E3A5F] rounded-lg"
                >
                  {pickLang(lang, 'Parse Lines', 'පේළි විශ්ලේෂණය කරන්න')}
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setPdfModalOpen(false)}
                className="px-4 py-2 text-xs bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                disabled={pdfBusy || pdfRows.filter((r) => Boolean(r.matchedUserId)).length === 0}
                onClick={handleConfirmPdfImport}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-teal-700 rounded-xl disabled:opacity-40"
              >
                {pdfBusy
                  ? pickLang(lang, 'Importing...', 'ඇතුළත් කරමින්...')
                  : pickLang(
                      lang,
                      `Import ${pdfRows.filter((r) => Boolean(r.matchedUserId)).length} Matched Record(s)`,
                      `ගැළපුණු වාර්තා ${pdfRows.filter((r) => Boolean(r.matchedUserId)).length}ක් ඇතුළත් කරන්න`
                    )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT ATTENDANCE + LATE COVER + OT MODAL */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveAttendance}
            className="glass-surface rounded-2xl w-full max-w-2xl p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {editModal.mode === 'CREATE'
                    ? pickLang(lang, 'Record Attendance / Missed Punch / Overtime', 'පැමිණීම / අමතක වූ ඇඟිලි සලකුණ / අතිකාල (OT) ඇතුළත් කිරීම')
                    : `${
                        canManageAttendanceOrOt
                          ? currentUser.isClaimOfficer && !isLeaveOrAdmin
                            ? pickLang(lang, 'Claim Officer OT Edit', 'Claim Officer අතිකාල සංස්කරණය')
                            : pickLang(lang, 'Leave Officer Final Edit', 'නිවාඩු නිලධාරි අවසාන සංස්කරණය')
                          : pickLang(lang, 'Edit Attendance', 'පැමිණීම සංස්කරණය')
                      } · ${editModal.existing?.employeeName}`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {pickLang(
                    lang,
                    'Update morning arrival, field out/in, service end, Late Cover status, or edit Overtime hours for පොදු 35A.',
                    'උදෑසන පැමිණීම, බැහැර පිටවීම/පැමිණීම, සේවය අවසන් වේලාව, ප්‍රමාද ආවරණ තත්ත්වය හෝ පොදු 35අ සඳහා අතිකාල පැය ගණන යාවත්කාලීන කරන්න.'
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setEditModal(null)} className="p-1.5 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            {edError && (
              <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-900 dark:text-red-200">
                {edError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {editModal.mode === 'CREATE' && canManageAttendanceOrOt && (
                <div className="sm:col-span-2">
                  <OfficerAutocomplete
                    label={pickLang(lang, 'Select Officer', 'නිලධාරියා තෝරන්න')}
                    placeholder={pickLang(lang, 'Search officer...', 'නිලධාරියා සොයන්න...')}
                    options={staffDirectory}
                    selectedId={edTargetUserId}
                    onSelect={(id) => {
                      setEdTargetUserId(id);
                      applyAttendanceForOfficerAndDate(id, edDate);
                    }}
                    lang={lang}
                  />
                </div>
              )}
              <div>
                <label className="block font-medium mb-1">{pickLang(lang, 'Date', 'දිනය')}</label>
                <input
                  type="date"
                  required
                  disabled={editModal.mode === 'EDIT'}
                  value={edDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setEdDate(nextDate);
                    if (editModal.mode === 'CREATE' && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                      applyAttendanceForOfficerAndDate(edTargetUserId, nextDate);
                    }
                  }}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input disabled:opacity-60"
                />
                {editModal.mode === 'CREATE' && matchedAttendanceForCreate && (
                  <div className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-300">
                    {pickLang(
                      lang,
                      `✓ Existing fingerprint record loaded (${cleanTimeDisplay(matchedAttendanceForCreate.officeArrivalTime) || '—'} → ${cleanTimeDisplay(matchedAttendanceForCreate.serviceEndTime) || '—'}, OT: ${matchedAttendanceForCreate.overtimeHours}h)`,
                      `✓ පවතින ඇඟිලි සලකුණු වාර්තාව ලැබුණි (${cleanTimeDisplay(matchedAttendanceForCreate.officeArrivalTime) || '—'} → ${cleanTimeDisplay(matchedAttendanceForCreate.serviceEndTime) || '—'}, OT: ${matchedAttendanceForCreate.overtimeHours}h)`
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="block font-medium mb-1">{t(lang, 'officeArrivalTime')}</label>
                <input
                  type="time"
                  value={edArrival}
                  onChange={(e) => setEdArrival(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  {t(lang, 'outTime')} ({pickLang(lang, 'Optional', 'අනිවාර්ය නොවේ')})
                </label>
                <input
                  type="time"
                  value={edOut}
                  onChange={(e) => setEdOut(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  {t(lang, 'inTime')} ({pickLang(lang, 'Optional', 'අනිවාර්ය නොවේ')})
                </label>
                <input
                  type="time"
                  value={edIn}
                  onChange={(e) => setEdIn(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">{t(lang, 'serviceEndTime')}</label>
                <input
                  type="time"
                  value={edEnd}
                  onChange={(e) => setEdEnd(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">{pickLang(lang, 'Late Cover Status', 'ප්‍රමාද ආවරණ තත්ත්වය')}</label>
                <select
                  value={edLateStatus}
                  onChange={(e) => setEdLateStatus(e.target.value as LateCoverStatus)}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                >
                  {(Object.keys(LATE_STATUS_META) as LateCoverStatus[]).map((k) => (
                    <option key={k} value={k}>
                      {getLateStatusLabel(k, lang).label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">{pickLang(lang, 'Late Cover Note', 'ප්‍රමාද ආවරණ සටහන')}</label>
                <input
                  type="text"
                  value={edLateNote}
                  onChange={(e) => setEdLateNote(e.target.value)}
                  placeholder={pickLang(lang, 'e.g. Stayed 25 mins extra / Short leave applied', 'උදා: මිනිත්තු 25ක් වැඩිපුර රැඳී සිටියා / කෙටි නිවාඩු')}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">{pickLang(lang, 'Missed Fingerprint Note', 'ඇඟිලි සලකුණු අමතක වීමේ සටහන')}</label>
                <input
                  type="text"
                  value={edMissedNote}
                  onChange={(e) => setEdMissedNote(e.target.value)}
                  placeholder={pickLang(lang, 'e.g. Machine fault / Field start', 'උදා: යන්ත්‍ර දෝෂය / බැහැර සිට රාජකාරි ඇරඹීම')}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                />
              </div>
            </div>

            {/* Overtime Section */}
            <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 space-y-3 text-xs">
              <div className="font-bold text-slate-900 dark:text-white">
                {pickLang(lang, 'Overtime Work & Approval', 'අතිකාල (OT) රාජකාරි සහ අනුමැතිය')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">{pickLang(lang, 'Overtime Hours', 'අතිකාල පැය ගණන')}</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="24"
                    value={edOtHours}
                    onChange={(e) => setEdOtHours(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">{pickLang(lang, 'Hourly Rate (Rs.)', 'පැය ගාස්තුව (රු.)')}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={edOtRate}
                    onChange={(e) => setEdOtRate(e.target.value)}
                    className="w-full px-3 py-1.5 font-mono rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">{pickLang(lang, 'OT Purpose', 'අතිකාල රාජකාරිය')}</label>
                  <input
                    type="text"
                    value={edOtPurpose}
                    onChange={(e) => setEdOtPurpose(e.target.value)}
                    placeholder={pickLang(lang, 'e.g. Audit report / Election / Mobile service', 'උදා: විගණන වාර්තා / මැතිවරණ / ජංගම සේවය')}
                    className="w-full px-3 py-1.5 rounded-lg glass-input"
                  />
                </div>
              </div>
              {Number(edOtHours) > 0 && (
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={edSubmitOt}
                      onChange={(e) => setEdSubmitOt(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>
                      {pickLang(
                        lang,
                        'Submit Overtime for Approving Officer Approval (for General 177 / 35A payment)',
                        'පොදු 35අ (අතිකාල) ගෙවීම් සඳහා අනුමත කරන නිලධාරියා වෙත යොමු කරන්න'
                      )}
                    </span>
                  </label>
                  {edSubmitOt && (
                    <OfficerAutocomplete
                      label={pickLang(lang, 'OT Approving Officer', 'OT අනුමත කරන නිලධාරියා')}
                      optionalNote={pickLang(lang, 'Required', 'අනිවාර්යයි')}
                      placeholder={pickLang(lang, 'Select approving officer...', 'අනුමත කරන නිලධාරියා තෝරන්න...')}
                      options={approverOptions}
                      selectedId={edOtApproverId}
                      onSelect={(id) => setEdOtApproverId(id)}
                      required
                      specialOption={{
                        id: 'DS_SANCTION',
                        label: pickLang(lang, 'Divisional Secretary (DS Sanction)', 'ප්‍රාදේශීය ලේකම් (DS අනුමැතිය)'),
                        subtitle: pickLang(lang, 'Divisional Secretariat Head Approval', 'ප්‍රාදේශීය ලේකම් කාර්යාල ප්‍රධානී අනුමැතිය'),
                      }}
                      lang={lang}
                    />
                  )}
                </div>
              )}
            </div>

            {canManageAttendanceOrOt && editModal.mode === 'EDIT' && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-2 text-xs">
                <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  {edFinalLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>
                    {pickLang(
                      lang,
                      'Leave Officer / Claim Officer Audit Edit Controls',
                      'නිවාඩු නිලධාරි / Claim Officer අවසාන සංස්කරණ පාලනය (Audit)'
                    )}
                  </span>
                </div>
                <input
                  type="text"
                  placeholder={pickLang(lang, 'Edit Note (Optional)...', 'සංස්කරණ සටහන (අත්‍යවශ්‍ය නොවේ)...')}
                  value={edFinalEditNote}
                  onChange={(e) => setEdFinalEditNote(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg glass-input"
                />
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={edFinalLocked}
                    onChange={(e) => setEdFinalLocked(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    {pickLang(
                      lang,
                      'Lock record after final edit (prevents overwriting by PDF re-import)',
                      'අවසාන සංස්කරණයෙන් පසු වාර්තාව Lock කරන්න (නැවත PDF උඩුගත කිරීමේදී වෙනස් නොවේ)'
                    )}
                  </span>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="px-4 py-2 text-xs bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={edBusy}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#152a45] dark:bg-cyan-600 rounded-xl"
              >
                {edBusy
                  ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                  : pickLang(lang, 'Save Attendance', 'පැමිණීම සුරකින්න')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {pickLang(lang, 'Delete Attendance Record?', 'පැමිණීමේ වාර්තාව මකා දමන්නද?')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {pickLang(
                lang,
                `Remove attendance entry for ${deleteTarget.employeeName} on ${deleteTarget.date}?`,
                `${deleteTarget.employeeName} ගේ ${deleteTarget.date} දින පැමිණීමේ වාර්තාව මකා දැමීමට අවශ්‍යද?`
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-xs bg-slate-100 dark:bg-white/10 rounded-xl">
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleDeleteRecord}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl"
              >
                {deleteBusy
                  ? pickLang(lang, 'Deleting...', 'මකමින්...')
                  : pickLang(lang, 'Confirm Delete', 'මකා දැමීම තහවුරු කරන්න')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OVERTIME APPROVE / REJECT MODAL */}
      {otActionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleOtApproval} className="glass-surface rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {otActionTarget.action === 'APPROVE'
                ? pickLang(lang, 'Approve Overtime Work', 'අතිකාල රාජකාරි අනුමත කරන්න')
                : pickLang(lang, 'Reject Overtime Work', 'අතිකාල රාජකාරි ප්‍රතික්ෂේප කරන්න')}
            </h3>
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {otActionTarget.rec.employeeName} · <span className="font-mono">{otActionTarget.rec.date}</span> ·{' '}
              <strong>
                {formatHrsMinsText(otActionTarget.rec.overtimeHours)} ({otActionTarget.rec.overtimeHours} hrs)
              </strong>
            </div>
            <textarea
              rows={2}
              required={otActionTarget.action === 'REJECT'}
              value={otActionNote}
              onChange={(e) => setOtActionNote(e.target.value)}
              placeholder={
                otActionTarget.action === 'REJECT'
                  ? pickLang(lang, 'Rejection reason...', 'ප්‍රතික්ෂේප කිරීමට හේතුව...')
                  : pickLang(lang, 'Optional approval note...', 'අනුමත සටහන (අත්‍යවශ්‍ය නොවේ)...')
              }
              className="w-full px-3 py-2 text-xs rounded-lg glass-input"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOtActionTarget(null)} className="px-4 py-2 text-xs bg-slate-100 dark:bg-white/10 rounded-xl">
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={otActionBusy}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-xl ${
                  otActionTarget.action === 'APPROVE' ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              >
                {otActionBusy
                  ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                  : pickLang(lang, 'Confirm', 'තහවුරු කරන්න')}
              </button>
            </div>
          </form>
        </div>
      )}

      <MonthlySummaryReconcileModal
        open={monthlyPdfModalOpen}
        onClose={() => setMonthlyPdfModalOpen(false)}
        staffDirectory={staffDirectory}
        leaveRequests={leaveRequests}
        fieldDuties={fieldDuties}
        attendanceRecords={attendanceRecords}
        holidays={holidays}
        rules={rules}
        lang={lang}
      />
    </div>
  );
};
