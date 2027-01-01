import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  Download,
  FileCheck2,
  FileText,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { DigitalQrApprovalStamp } from '../../../components/DigitalQrApprovalStamp.tsx';
import { apiRequest, getAuthToken } from '../lib/api.ts';
import {
  cleanTimeDisplay,
  downloadGeneral177Docx,
  downloadGeneral35ADocx,
  formatHrsMinsText,
} from '../lib/claimFormExport.ts';
import { pickLang, t, trText, type Lang } from '../lib/i18n.ts';
import {
  applyPortalClaimWorkflowAction,
  deletePortalClaim,
  upsertPortalClaim,
} from '../lib/portalLocalStore.ts';
import type {
  AttendanceRecord,
  ClaimFormType,
  ClaimKind,
  FieldDutyEntry,
  General177Claim,
  General177LineItem,
  General177Status,
  OvertimeLineItem,
  StaffDirectoryEntry,
  StaffUser,
} from '../types/leave.ts';

interface General177PortalProps {
  mode: 'GEN177' | 'GEN35A' | 'ACCOUNTS35A';
  currentUser: StaffUser;
  claims: General177Claim[];
  fieldDuties: FieldDutyEntry[];
  attendanceRecords: AttendanceRecord[];
  staffDirectory?: StaffDirectoryEntry[];
  lang: Lang;
  isPortalLocalMode?: boolean;
  onRefresh: () => void;
}

const resolveFormType = (claim: { formType?: ClaimFormType; claimKind?: ClaimKind }): ClaimFormType => {
  if (claim.formType === 'GEN_35A') return 'GEN_35A';
  if (claim.formType === 'GEN_177') return 'GEN_177';
  return claim.claimKind === 'OVERTIME' ? 'GEN_35A' : 'GEN_177';
};

const calcHoursFromTimes = (start?: string, end?: string): number | null => {
  if (!start || !end) return null;
  const sm = start.match(/^(\d{2}):(\d{2})$/);
  const em = end.match(/^(\d{2}):(\d{2})$/);
  if (!sm || !em) return null;
  const sMins = Number(sm[1]) * 60 + Number(sm[2]);
  let eMins = Number(em[1]) * 60 + Number(em[2]);
  if (eMins < sMins) eMins += 24 * 60;
  return Math.round(((eMins - sMins) / 60) * 100) / 100;
};

const CLAIM_STATUS_META: Record<General177Status, { en: string; si: string; cls: string }> = {
  DRAFT: {
    en: 'Draft',
    si: 'කෙටුම්පත (Draft)',
    cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/30',
  },
  SUBMITTED: {
    en: '1. Pending Check By (Claim Officer)',
    si: '1. පරීක්ෂාවට යොමු කළා (Claim Officer Check By)',
    cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  },
  CHECKED: {
    en: '2. Checked By → Pending Pay Recommend',
    si: '2. Check By අවසන් → ගෙවීම් නිර්දේශයට',
    cls: 'bg-sky-500/15 text-sky-800 dark:text-cyan-300 border-sky-500/30',
  },
  PAY_RECOMMENDED: {
    en: '3. Pay Recommended → Pending Pay Approve',
    si: '3. ගෙවීම නිර්දේශිතයි → ගෙවීම් අනුමැතියට',
    cls: 'bg-violet-500/15 text-violet-800 dark:text-violet-300 border-violet-500/30',
  },
  GEN177_APPROVED: {
    en: '4. Pay Approved → Pending Accounts Branch Check By',
    si: '4. ගෙවීම අනුමතයි → ගිණුම් අංශය Check By සඳහා',
    cls: 'bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-500/30',
  },
  PAYMENT_PREPARED: {
    en: '5. Accounts Branch Checked → Pending Accountant Approve',
    si: '5. ගිණුම් අංශය Check By අවසන් → ගණකාධිකාරී අනුමැතියට',
    cls: 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-500/30',
  },
  PAY_APPROVED: {
    en: '6. Accountant Approved — Payment Ready',
    si: '6. ගණකාධිකාරී අනුමත කළා — ගෙවීම සූදානම්',
    cls: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
  },
  RETURNED: {
    en: 'Returned for Correction',
    si: 'නිවැරදි කිරීම සඳහා ආපසු එවන ලදී',
    cls: 'bg-red-500/15 text-red-800 dark:text-red-300 border-red-500/30',
  },
};

function getClaimStatusInfo(status: General177Status, lang: Lang): { label: string; cls: string } {
  const m = CLAIM_STATUS_META[status];
  return { label: pickLang(lang, m.en, m.si), cls: m.cls };
}

function fmtMoney(val?: number): string {
  return Number(val || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface DecimalNumberInputProps {
  value: number | string | undefined;
  onChangeValue?: (num: number) => void;
  onChangeText?: (text: string) => void;
  onBlurSave?: () => void;
  maxDecimals?: number;
  placeholder?: string;
  title?: string;
  className?: string;
  disabled?: boolean;
  allowEmptyZero?: boolean;
}

const DecimalNumberInput: React.FC<DecimalNumberInputProps> = ({
  value,
  onChangeValue,
  onChangeText,
  onBlurSave,
  maxDecimals = 2,
  placeholder = '0',
  title,
  className = '',
  disabled = false,
  allowEmptyZero = false,
}) => {
  const formatPropValue = (v: number | string | undefined): string => {
    if (v === undefined || v === null || v === '') return '';
    const str = String(v).trim();
    if (allowEmptyZero && (str === '0' || str === '0.0' || str === '0.00')) return '';
    return str;
  };

  const [focused, setFocused] = useState(false);
  const [text, setText] = useState<string>(() => formatPropValue(value));

  useEffect(() => {
    if (!focused) {
      setText(formatPropValue(value));
    }
  }, [value, focused]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    const cur = formatPropValue(value);
    if (cur === '' || Number(cur) === 0) {
      setText('');
    } else {
      setText(cur);
      requestAnimationFrame(() => {
        try {
          e.target.select();
        } catch {
          // Ignore selection errors
        }
      });
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, '').replace(/\s+/g, '');
    if (raw === '') {
      setText('');
      onChangeText?.('');
      onChangeValue?.(0);
      return;
    }
    // Strip leading zeros before integer digits (e.g. "0500" -> "500"), while allowing "0."
    let cleaned = raw.replace(/^0+(?=\d)/, '');
    if (cleaned.startsWith('.')) {
      cleaned = `0${cleaned}`;
    }
    const regex = new RegExp(`^\\d*(?:\\.\\d{0,${maxDecimals}})?$`);
    if (!regex.test(cleaned)) {
      return;
    }
    setText(cleaned);
    onChangeText?.(cleaned);
    const num = Number(cleaned);
    if (Number.isFinite(num)) {
      onChangeValue?.(num);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    let finalStr = text.trim();
    if (finalStr.endsWith('.')) {
      finalStr = finalStr.slice(0, -1);
    }
    if (!finalStr) {
      setText(allowEmptyZero ? '' : '0');
      onChangeText?.('');
      onChangeValue?.(0);
    } else {
      const num = Number(finalStr);
      const safeNum = Number.isFinite(num) ? num : 0;
      const normalized = safeNum === 0 && allowEmptyZero ? '' : String(safeNum);
      setText(normalized);
      onChangeText?.(normalized);
      onChangeValue?.(safeNum);
    }
    onBlurSave?.();
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      title={title}
      disabled={disabled}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};

export const General177Portal: React.FC<General177PortalProps> = ({
  mode,
  currentUser,
  claims,
  fieldDuties,
  attendanceRecords,
  staffDirectory = [],
  lang,
  isPortalLocalMode = false,
  onRefresh,
}) => {
  const isAdmin = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'SYSTEM_ADMIN';
  const canEditAsOfficer =
    isAdmin || currentUser.role === 'LEAVE_OFFICER' || Boolean(currentUser.isClaimOfficer);
  const canCheckClaim = Boolean(currentUser.isClaimOfficer) || isAdmin;
  const canPayRecommend = Boolean(currentUser.isFinancialOfficer) || isAdmin;
  const canGen177PayApprove = Boolean(currentUser.isPayApproveOfficer) || isAdmin;
  const canAccountsPrepare = Boolean(currentUser.isAccountsBranchOfficer) || isAdmin;
  const canPayApprove = Boolean(currentUser.isAccountant) || isAdmin;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [filterMonth, setFilterMonth] = useState<string>(currentMonth);
  const [showAllMonths, setShowAllMonths] = useState<boolean>(true);
  const [formFilter, setFormFilter] = useState<'ALL' | ClaimFormType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | General177Status>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);

  // Create / Edit General 177 or General 35A Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingClaimId, setEditingClaimId] = useState<string | null>(null);
  const [formType, setFormType] = useState<ClaimFormType>('GEN_177');
  const [claimKind, setClaimKind] = useState<ClaimKind>('FIELD_DUTY');
  const [claimMonth, setClaimMonth] = useState<string>(currentMonth);
  const [headquarters, setHeadquarters] = useState('Matara Divisional Secretariat');
  const [salaryScale, setSalaryScale] = useState('');
  const [basicSalary, setBasicSalary] = useState('');
  const [combinedAllowanceRate, setCombinedAllowanceRate] = useState('');
  const [overtimeHourlyRate, setOvertimeHourlyRate] = useState('');
  const [vehicleType, setVehicleType] = useState('Public Transport');
  const [vehicleRegNo, setVehicleRegNo] = useState('');
  const [mileageRate, setMileageRate] = useState('');
  const [declarationNote, setDeclarationNote] = useState(
    'I certify that the above journeys and/or overtime duties were actually performed strictly on official duty and the amounts claimed are correct.'
  );
  const [draftItems, setDraftItems] = useState<General177LineItem[]>([]);
  const [draftOtItems, setDraftOtItems] = useState<OvertimeLineItem[]>([]);
  const [editorBusy, setEditorBusy] = useState(false);
  const [editorError, setEditorError] = useState('');

  const [editorVoteHead, setEditorVoteHead] = useState('');
  const [editingClaimStatus, setEditingClaimStatus] = useState<General177Status | null>(null);
  const [editingClaimUserId, setEditingClaimUserId] = useState<string>(currentUser.id);

  // Workflow Simple Action Modal (CHECK_BY, PAY_RECOMMEND, GEN177_PAY_APPROVE, PAY_APPROVE, RETURN)
  const [wfModal, setWfModal] = useState<{
    claim: General177Claim;
    action: 'CHECK_BY' | 'PAY_RECOMMEND' | 'GEN177_PAY_APPROVE' | 'PAY_APPROVE' | 'RETURN';
  } | null>(null);
  const [wfNote, setWfNote] = useState('');
  const [wfBusy, setWfBusy] = useState(false);

  // Accounts Branch Check By & Edit Voucher Modal
  const [accModal, setAccModal] = useState<General177Claim | null>(null);
  const [accVoucherNo, setAccVoucherNo] = useState('');
  const [accVoucherDate, setAccVoucherDate] = useState('');
  const [accVoteHead, setAccVoteHead] = useState('');
  const [accItems, setAccItems] = useState<General177LineItem[]>([]);
  const [accOtItems, setAccOtItems] = useState<OvertimeLineItem[]>([]);
  const [accDeductions, setAccDeductions] = useState('0');
  const [accCheckNote, setAccCheckNote] = useState('');
  const [accBranchNote, setAccBranchNote] = useState('');
  const [accBusy, setAccBusy] = useState(false);
  const [accError, setAccError] = useState('');

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<General177Claim | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Print portals
  const [print177, setPrint177] = useState<General177Claim | null>(null);
  const [print35a, setPrint35a] = useState<General177Claim | null>(null);

  const staffById = useMemo(() => {
    const map = new Map<string, StaffDirectoryEntry>();
    for (const s of staffDirectory) {
      map.set(s.id, s);
    }
    return map;
  }, [staffDirectory]);

  const visibleClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return claims.filter((c) => {
      const fType = resolveFormType(c);
      if (mode === 'GEN177' && formFilter !== 'ALL' && fType !== formFilter) return false;
      if (mode === 'GEN35A' && fType !== 'GEN_35A') return false;
      if (mode === 'ACCOUNTS35A') {
        if (
          c.status !== 'GEN177_APPROVED' &&
          c.status !== 'PAYMENT_PREPARED' &&
          c.status !== 'PAY_APPROVED'
        ) {
          return false;
        }
        if (formFilter !== 'ALL' && fType !== formFilter) return false;
      }
      if (!showAllMonths && filterMonth && c.claimMonth !== filterMonth) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (q) {
        const staff = staffById.get(c.userId);
        const haystack = [
          c.employeeCode,
          staff?.employeeCode,
          staff?.fingerprintId,
          c.nic,
          staff?.nic,
          c.employeeName,
          staff?.fullName,
          c.designation,
          staff?.designation,
          c.refNumber,
          c.claimMonth,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [claims, mode, formFilter, showAllMonths, filterMonth, statusFilter, searchQuery, staffById]);

  const approvedFieldDutiesForMonth = useMemo(() => {
    const targetUid = editingClaimUserId || currentUser.id;
    return fieldDuties
      .filter((fd) => fd.userId === targetUid && fd.status === 'APPROVED' && fd.dutyDate.startsWith(claimMonth))
      .sort((a, b) => a.dutyDate.localeCompare(b.dutyDate));
  }, [fieldDuties, editingClaimUserId, currentUser.id, claimMonth]);

  const autoOvertimeForMonth = useMemo(() => {
    const targetUid = editingClaimUserId || currentUser.id;
    return attendanceRecords
      .filter(
        (a) =>
          a.userId === targetUid &&
          a.overtimeStatus !== 'REJECTED' &&
          a.overtimeHours > 0 &&
          a.date.startsWith(claimMonth)
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [attendanceRecords, editingClaimUserId, currentUser.id, claimMonth]);

  const buildItemsFromMonth = (
    ym: string,
    defaultOtRate: number,
    defaultVehicle: string,
    targetUid: string = currentUser.id
  ) => {
    const fdItems: General177LineItem[] = fieldDuties
      .filter((fd) => fd.userId === targetUid && fd.status === 'APPROVED' && fd.dutyDate.startsWith(ym))
      .sort((a, b) => a.dutyDate.localeCompare(b.dutyDate))
      .map((fd) => ({
        fieldDutyId: fd.id,
        fieldDutyRef: fd.refNumber,
        dutyDate: fd.dutyDate,
        officeArrivalTime: cleanTimeDisplay(fd.officeArrivalTime) || undefined,
        outTime: cleanTimeDisplay(fd.outTime) || fd.outTime,
        inTime: cleanTimeDisplay(fd.inTime) || undefined,
        serviceEndTime: cleanTimeDisplay(fd.serviceEndTime) || undefined,
        fieldHours: fd.fieldHours,
        fromPlace: 'Matara DS Office',
        toPlace: fd.location,
        purpose: fd.purpose,
        transportMode: defaultVehicle || 'Public Transport',
        distanceKm: Number(fd.distanceKm || 0),
        fareAmount: 0,
        subsistenceAmount: 0,
        lodgingAmount: 0,
        otherExpenses: 0,
        rowTotal: 0,
      }));

    const otItems: OvertimeLineItem[] = attendanceRecords
      .filter(
        (a) =>
          a.userId === targetUid &&
          a.overtimeStatus !== 'REJECTED' &&
          a.overtimeHours > 0 &&
          a.date.startsWith(ym)
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((a) => {
        const rate = a.overtimeHourlyRate || defaultOtRate || 0;
        const hrs = Number(a.overtimeHours || 0);
        const schedEndClean = cleanTimeDisplay(a.scheduledEndTime);
        const arrClean = cleanTimeDisplay(a.officeArrivalTime);
        const endClean = cleanTimeDisplay(a.serviceEndTime);
        const startTime =
          schedEndClean && schedEndClean !== '16:15'
            ? schedEndClean
            : arrClean && schedEndClean === arrClean
              ? arrClean
              : schedEndClean || '16:15';
        return {
          attendanceId: a.id,
          dutyDate: a.date,
          inTime: startTime,
          outTime: endClean || '18:15',
          overtimeHours: hrs,
          hourlyRate: rate,
          claimedAmount: a.overtimeAmount || Math.round(hrs * rate * 100) / 100,
          purpose:
            a.overtimePurpose ||
            (a.source === 'FINGERPRINT_PDF' ? 'Overtime Duty (Fingerprint PDF Auto)' : 'Overtime Duty'),
        };
      });

    return { fdItems, otItems };
  };

  const openCreateForm = (targetForm: ClaimFormType) => {
    setEditingClaimId(null);
    setEditingClaimStatus(null);
    setEditingClaimUserId(currentUser.id);
    setFormType(targetForm);
    setClaimMonth(currentMonth);
    setClaimKind(targetForm === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY');
    setHeadquarters('Matara Divisional Secretariat');
    try {
      const profileKey = `matara_ds_salary_profile_${currentUser.id}`;
      const saved = localStorage.getItem(profileKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setSalaryScale(parsed.salaryScale || '');
        setBasicSalary(parsed.basicSalary || '');
        setCombinedAllowanceRate(parsed.combinedAllowanceRate || '');
      } else {
        const prevClaim = claims.find(
          (c) =>
            c.userId === currentUser.id &&
            Boolean(c.salaryScale || c.basicSalary || c.combinedAllowanceRate)
        );
        setSalaryScale(prevClaim?.salaryScale || '');
        setBasicSalary(prevClaim?.basicSalary ? String(prevClaim.basicSalary) : '');
        setCombinedAllowanceRate(
          prevClaim?.combinedAllowanceRate ? String(prevClaim.combinedAllowanceRate) : ''
        );
      }
    } catch {
      setSalaryScale('');
      setBasicSalary('');
      setCombinedAllowanceRate('');
    }
    setOvertimeHourlyRate('');
    setVehicleType(targetForm === 'GEN_35A' ? 'Overtime / General Voucher' : 'Public Transport');
    setVehicleRegNo('');
    setMileageRate('');
    setEditorVoteHead(targetForm === 'GEN_35A' ? 'Overtime / Allowances Expenditure Head' : '');
    setDeclarationNote(
      targetForm === 'GEN_35A'
        ? 'I certify that the overtime / payment particulars claimed on this General 35A voucher were actually performed strictly on official duty and are correct.'
        : 'I certify that the field duty journeys claimed on this General 177 form were actually performed strictly on official duty and the amounts claimed are correct.'
    );
    const { fdItems, otItems } = buildItemsFromMonth(currentMonth, 0, 'Public Transport', currentUser.id);
    setDraftItems(targetForm === 'GEN_177' ? fdItems : []);
    setDraftOtItems(targetForm === 'GEN_35A' ? otItems : []);
    setEditorError('');
    setEditorOpen(true);
  };

  const openEdit177 = (claim: General177Claim) => {
    const fType = resolveFormType(claim);
    setEditingClaimId(claim.id);
    setEditingClaimStatus(claim.status);
    setEditingClaimUserId(claim.userId);
    setFormType(fType);
    setClaimKind(fType === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY');
    setClaimMonth(claim.claimMonth);
    setHeadquarters(claim.headquarters || 'Matara Divisional Secretariat');
    setSalaryScale(claim.salaryScale || '');
    setBasicSalary(claim.basicSalary ? String(claim.basicSalary) : '');
    setCombinedAllowanceRate(claim.combinedAllowanceRate ? String(claim.combinedAllowanceRate) : '');
    setOvertimeHourlyRate(claim.overtimeHourlyRate ? String(claim.overtimeHourlyRate) : '');
    setVehicleType(claim.vehicleType || 'Public Transport');
    setVehicleRegNo(claim.vehicleRegNo || '');
    setMileageRate(claim.mileageRate ? String(claim.mileageRate) : '');
    setEditorVoteHead(claim.voteHead || '');
    setDeclarationNote(claim.declarationNote || '');
    setDraftItems(fType === 'GEN_177' ? claim.items.map((it) => ({ ...it })) : []);
    setDraftOtItems(fType === 'GEN_35A' ? (claim.overtimeItems || []).map((ot) => ({ ...ot })) : []);
    setEditorError('');
    setEditorOpen(true);
  };

  const handleLoadApprovedForMonth = () => {
    const rateNum = Number(overtimeHourlyRate) || 0;
    const targetUid = editingClaimUserId || currentUser.id;
    const { fdItems, otItems } = buildItemsFromMonth(claimMonth, rateNum, vehicleType, targetUid);
    if (formType === 'GEN_177') {
      setDraftItems(fdItems);
      setDraftOtItems([]);
    } else {
      setDraftItems([]);
      setDraftOtItems(otItems);
    }
  };

  const updateDraftItem = (idx: number, patch: Partial<General177LineItem>) => {
    setDraftItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        if ((patch.outTime !== undefined || patch.inTime !== undefined || patch.serviceEndTime !== undefined) && patch.fieldHours === undefined) {
          const hrs = calcHoursFromTimes(next.outTime, next.inTime || next.serviceEndTime);
          if (hrs !== null) next.fieldHours = hrs;
        }
        if (patch.distanceKm !== undefined && Number(mileageRate) > 0 && patch.fareAmount === undefined) {
          next.fareAmount = Math.round(Number(next.distanceKm || 0) * Number(mileageRate) * 100) / 100;
        }
        next.rowTotal =
          Math.round(
            (Number(next.fareAmount || 0) +
              Number(next.subsistenceAmount || 0) +
              Number(next.lodgingAmount || 0) +
              Number(next.otherExpenses || 0)) *
              100
          ) / 100;
        return next;
      })
    );
  };

  const updateDraftOtItem = (idx: number, patch: Partial<OvertimeLineItem>) => {
    setDraftOtItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        if ((patch.inTime !== undefined || patch.outTime !== undefined) && patch.overtimeHours === undefined) {
          const hrs = calcHoursFromTimes(next.inTime, next.outTime);
          if (hrs !== null) next.overtimeHours = hrs;
        }
        if (patch.overtimeHours !== undefined || patch.hourlyRate !== undefined || patch.inTime !== undefined || patch.outTime !== undefined) {
          next.claimedAmount = Math.round(Number(next.overtimeHours || 0) * Number(next.hourlyRate || 0) * 100) / 100;
        }
        return next;
      })
    );
  };

  const draftTotals = useMemo(() => {
    const activeFd = formType === 'GEN_177' ? draftItems : [];
    const activeOt = formType === 'GEN_35A' ? draftOtItems : [];
    const travel = activeFd.reduce((s, it) => s + Number(it.rowTotal || 0), 0);
    const ot = activeOt.reduce((s, it) => s + Number(it.claimedAmount || 0), 0);
    return {
      travel: Math.round(travel * 100) / 100,
      ot: Math.round(ot * 100) / 100,
      grand: Math.round((travel + ot) * 100) / 100,
      otHours: Math.round(activeOt.reduce((s, it) => s + Number(it.overtimeHours || 0), 0) * 100) / 100,
    };
  }, [formType, draftItems, draftOtItems]);

  const handleSave177 = async (submitNow: boolean) => {
    setEditorError('');
    const activeFd = formType === 'GEN_177' ? draftItems : [];
    const activeOt = formType === 'GEN_35A' ? draftOtItems : [];
    if (activeFd.length === 0 && activeOt.length === 0) {
      setEditorError(
        formType === 'GEN_35A'
          ? pickLang(
              lang,
              'Add or load at least one Overtime / Payment Voucher line item before saving General 35A.',
              'පොදු 35අ සුරැකීමට පෙර අවම වශයෙන් එක් අතිකාල (OT) දිනයක්වත් තිබිය යුතුය.'
            )
          : pickLang(
              lang,
              'Add or load at least one approved Field Duty line item before saving General 177.',
              'පොදු 177 සුරැකීමට පෙර අවම වශයෙන් එක් අනුමත ක්ෂේත්‍ර රාජකාරි දිනයක්වත් තිබිය යුතුය.'
            )
      );
      return;
    }
    setEditorBusy(true);
    try {
      const profileKey = `matara_ds_salary_profile_${currentUser.id}`;
      localStorage.setItem(
        profileKey,
        JSON.stringify({
          salaryScale: salaryScale.trim(),
          basicSalary: basicSalary.trim(),
          combinedAllowanceRate: combinedAllowanceRate.trim(),
        })
      );
    } catch {}
    const payload = {
      formType,
      claimKind: (formType === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY') as 'OVERTIME' | 'FIELD_DUTY',
      claimMonth,
      headquarters: headquarters.trim() || 'Matara Divisional Secretariat',
      salaryScale: salaryScale.trim() || undefined,
      basicSalary: basicSalary ? Number(basicSalary) : undefined,
      combinedAllowanceRate: combinedAllowanceRate ? Number(combinedAllowanceRate) : undefined,
      overtimeHourlyRate: overtimeHourlyRate ? Number(overtimeHourlyRate) : undefined,
      vehicleType: vehicleType.trim() || (formType === 'GEN_35A' ? 'Overtime / General Voucher' : 'Public Transport'),
      vehicleRegNo: vehicleRegNo.trim() || undefined,
      mileageRate: mileageRate ? Number(mileageRate) : undefined,
      voteHead: editorVoteHead.trim() || undefined,
      declarationNote: declarationNote.trim() || undefined,
      items: activeFd,
      overtimeItems: activeOt,
      submitNow,
    };
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      if (usePortalFallback) {
        upsertPortalClaim(payload, currentUser, editingClaimId);
      } else if (editingClaimId) {
        await apiRequest(`/api/general-177/${editingClaimId}`, { method: 'PATCH', body: payload });
      } else {
        await apiRequest('/api/general-177', { method: 'POST', body: payload });
      }
      setEditorOpen(false);
      const label =
        formType === 'GEN_35A'
          ? pickLang(lang, 'General 35A (Overtime)', 'පොදු 35අ (අතිකාල)')
          : pickLang(lang, 'General 177 (Travelling)', 'පොදු 177 (ගමන් වියදම්)');
      setFeedback({
        type: 'ok',
        text: submitNow
          ? pickLang(
              lang,
              `${label} submitted to Claim Officer (Check By) for separate verification.`,
              `${label} වෙනම පරීක්ෂාව සඳහා Claim Officer (Check By) වෙත ඉදිරිපත් කරන ලදී.`
            )
          : pickLang(lang, `${label} saved as draft.`, `${label} කෙටුම්පතක් ලෙස සුරැකිණි.`),
      });
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        upsertPortalClaim(payload, currentUser, editingClaimId);
        setEditorOpen(false);
        const label =
          formType === 'GEN_35A'
            ? pickLang(lang, 'General 35A (Overtime)', 'පොදු 35අ (අතිකාල)')
            : pickLang(lang, 'General 177 (Travelling)', 'පොදු 177 (ගමන් වියදම්)');
        setFeedback({
          type: 'ok',
          text: submitNow
            ? pickLang(
                lang,
                `${label} saved and submitted locally (Google Sheet sync unavailable without active GAS session).`,
                `${label} සාර්ථකව සුරැකී ඉදිරිපත් කරන ලදී (ප්‍රාදේශීය ගිණුම හරහා සුරැකිණි).`
              )
            : pickLang(lang, `${label} saved locally as draft.`, `${label} කෙටුම්පතක් ලෙස සුරැකිණි.`),
        });
        onRefresh();
      } else {
        setEditorError(
          msg || pickLang(lang, 'Unable to save claim form.', 'ආකෘති පත්‍රය සුරැකීමට නොහැකි විය.')
        );
      }
    } finally {
      setEditorBusy(false);
    }
  };

  const openAccountsModal = (claim: General177Claim) => {
    setAccModal(claim);
    setAccVoucherNo(claim.voucherNo || `G35A/${claim.claimMonth.replace('-', '')}/${claim.refNumber.slice(-4)}`);
    setAccVoucherDate(claim.voucherDate || new Date().toISOString().slice(0, 10));
    setAccVoteHead(claim.voteHead || 'Travelling & Overtime Expenditure Head');
    setAccItems(
      claim.items.map((it) => ({
        ...it,
        adjustedDate: it.adjustedDate || it.dutyDate,
        adjustedArrivalTime: cleanTimeDisplay(it.adjustedArrivalTime || it.officeArrivalTime),
        adjustedOutTime: cleanTimeDisplay(it.adjustedOutTime || it.outTime) || '08:30',
        adjustedInTime: cleanTimeDisplay(it.adjustedInTime || it.inTime),
        adjustedServiceEndTime: cleanTimeDisplay(it.adjustedServiceEndTime || it.serviceEndTime),
        adjustedFieldHours: it.adjustedFieldHours ?? it.fieldHours,
        passedFareAmount: it.passedFareAmount ?? it.fareAmount,
        passedSubsistenceAmount: it.passedSubsistenceAmount ?? it.subsistenceAmount,
        passedLodgingAmount: it.passedLodgingAmount ?? it.lodgingAmount,
        passedOtherExpenses: it.passedOtherExpenses ?? it.otherExpenses,
        passedAmount: it.passedAmount !== undefined ? it.passedAmount : it.rowTotal,
      }))
    );
    setAccOtItems(
      (claim.overtimeItems || []).map((ot) => ({
        ...ot,
        adjustedDate: ot.adjustedDate || ot.dutyDate,
        adjustedInTime: cleanTimeDisplay(ot.adjustedInTime || ot.inTime) || '16:15',
        adjustedOutTime: cleanTimeDisplay(ot.adjustedOutTime || ot.outTime) || '18:15',
        adjustedHours: ot.adjustedHours ?? ot.overtimeHours,
        adjustedHourlyRate: ot.adjustedHourlyRate ?? ot.hourlyRate,
        passedAmount: ot.passedAmount !== undefined ? ot.passedAmount : ot.claimedAmount,
      }))
    );
    setAccDeductions(String(claim.deductionsAmount || 0));
    setAccCheckNote(claim.accountsCheckNote || 'Checked & verified by Accounts Branch Check By Officer');
    setAccBranchNote(claim.accountBranchNote || 'Forwarded to Accountant Approve');
    setAccError('');
  };

  const updateAccItem = (idx: number, patch: Partial<General177LineItem>, recalcFromBreakdown = false) => {
    setAccItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (
          (patch.adjustedOutTime !== undefined ||
            patch.adjustedInTime !== undefined ||
            patch.adjustedServiceEndTime !== undefined) &&
          patch.adjustedFieldHours === undefined
        ) {
          const hrs = calcHoursFromTimes(
            next.adjustedOutTime || next.outTime,
            next.adjustedInTime || next.adjustedServiceEndTime || next.inTime || next.serviceEndTime
          );
          if (hrs !== null) next.adjustedFieldHours = hrs;
        }
        if (recalcFromBreakdown && patch.passedAmount === undefined) {
          next.passedAmount =
            Math.round(
              (Number(next.passedFareAmount ?? next.fareAmount ?? 0) +
                Number(next.passedSubsistenceAmount ?? next.subsistenceAmount ?? 0) +
                Number(next.passedLodgingAmount ?? next.lodgingAmount ?? 0) +
                Number(next.passedOtherExpenses ?? next.otherExpenses ?? 0)) *
                100
            ) / 100;
        }
        return next;
      })
    );
  };

  const updateAccOtItem = (idx: number, patch: Partial<OvertimeLineItem>, recalcAmount = false) => {
    setAccOtItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if ((patch.adjustedInTime !== undefined || patch.adjustedOutTime !== undefined) && patch.adjustedHours === undefined) {
          const hrs = calcHoursFromTimes(next.adjustedInTime || next.inTime, next.adjustedOutTime || next.outTime);
          if (hrs !== null) next.adjustedHours = hrs;
        }
        if (recalcAmount && patch.passedAmount === undefined) {
          const hrs = Number(next.adjustedHours ?? next.overtimeHours ?? 0);
          const rate = Number(next.adjustedHourlyRate ?? next.hourlyRate ?? 0);
          if (rate > 0) {
            next.passedAmount = Math.round(hrs * rate * 100) / 100;
          }
        }
        return next;
      })
    );
  };

  const accTotals = useMemo(() => {
    const fdPassed = accItems.reduce((s, it) => s + Number(it.passedAmount ?? it.rowTotal ?? 0), 0);
    const otPassed = accOtItems.reduce((s, it) => s + Number(it.passedAmount ?? it.claimedAmount ?? 0), 0);
    const gross = Math.round((fdPassed + otPassed) * 100) / 100;
    const ded = Math.max(0, Number(accDeductions) || 0);
    const net = Math.max(0, Math.round((gross - ded) * 100) / 100);
    return { gross, ded, net };
  }, [accItems, accOtItems, accDeductions]);

  const handleSaveAccounts35A = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accModal) return;
    setAccBusy(true);
    setAccError('');
    const actionBody = {
      action: 'ACCOUNTS_PREPARE',
      voucherNo: accVoucherNo.trim(),
      voucherDate: accVoucherDate,
      voteHead: accVoteHead.trim(),
      items: accItems.map((it) => ({
        adjustedDate: it.adjustedDate || undefined,
        adjustedArrivalTime: it.adjustedArrivalTime || undefined,
        adjustedOutTime: it.adjustedOutTime || undefined,
        adjustedInTime: it.adjustedInTime || undefined,
        adjustedServiceEndTime: it.adjustedServiceEndTime || undefined,
        adjustedFieldHours: it.adjustedFieldHours !== undefined ? Number(it.adjustedFieldHours) : undefined,
        passedFareAmount: it.passedFareAmount !== undefined ? Number(it.passedFareAmount) : undefined,
        passedSubsistenceAmount: it.passedSubsistenceAmount !== undefined ? Number(it.passedSubsistenceAmount) : undefined,
        passedLodgingAmount: it.passedLodgingAmount !== undefined ? Number(it.passedLodgingAmount) : undefined,
        passedOtherExpenses: it.passedOtherExpenses !== undefined ? Number(it.passedOtherExpenses) : undefined,
        passedAmount: Number(it.passedAmount ?? it.rowTotal),
        accountsRemark: it.accountsRemark,
      })),
      overtimeItems: accOtItems.map((ot) => ({
        adjustedDate: ot.adjustedDate || undefined,
        adjustedInTime: ot.adjustedInTime || undefined,
        adjustedOutTime: ot.adjustedOutTime || undefined,
        adjustedHours: ot.adjustedHours !== undefined ? Number(ot.adjustedHours) : undefined,
        adjustedHourlyRate: ot.adjustedHourlyRate !== undefined ? Number(ot.adjustedHourlyRate) : undefined,
        passedAmount: Number(ot.passedAmount ?? ot.claimedAmount),
        accountsRemark: ot.accountsRemark,
      })),
      passedAmount: accTotals.gross,
      deductionsAmount: accTotals.ded,
      accountsCheckNote: accCheckNote.trim(),
      accountBranchNote: accBranchNote.trim(),
      note: accCheckNote.trim() || accBranchNote.trim(),
    };
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      if (usePortalFallback) {
        applyPortalClaimWorkflowAction(accModal.id, 'ACCOUNTS_PREPARE', currentUser, actionBody);
      } else {
        await apiRequest(`/api/general-177/${accModal.id}/action`, {
          method: 'POST',
          body: actionBody,
        });
      }
      setAccModal(null);
      setFeedback({
        type: 'ok',
        text: pickLang(
          lang,
          `Accounts Branch Check By verified (${accVoucherNo.trim()}) and forwarded for Accountant Approve.`,
          `ගිණුම් අංශය Check By සනාථ කර (${accVoucherNo.trim()}) ගණකාධිකාරී අනුමැතියට යොමු කරන ලදී.`
        ),
      });
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        applyPortalClaimWorkflowAction(accModal.id, 'ACCOUNTS_PREPARE', currentUser, actionBody);
        setAccModal(null);
        setFeedback({
          type: 'ok',
          text: pickLang(
            lang,
            `Accounts Branch Check By verified locally (${accVoucherNo.trim()}).`,
            `ගිණුම් අංශය Check By සනාථ කරන ලදී (${accVoucherNo.trim()}).`
          ),
        });
        onRefresh();
      } else {
        setAccError(
          msg || pickLang(lang, 'Unable to save Accounts Branch Check By changes.', 'ගිණුම් අංශ Check By වෙනස්කම් සුරැකීමට නොහැකි විය.')
        );
      }
    } finally {
      setAccBusy(false);
    }
  };

  const handleConfirmWfAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfModal) return;
    setWfBusy(true);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      if (usePortalFallback) {
        applyPortalClaimWorkflowAction(wfModal.claim.id, wfModal.action, currentUser, { note: wfNote.trim() });
      } else {
        await apiRequest(`/api/general-177/${wfModal.claim.id}/action`, {
          method: 'POST',
          body: { action: wfModal.action, note: wfNote.trim() },
        });
      }
      setFeedback({
        type: 'ok',
        text:
          wfModal.action === 'PAY_APPROVE'
            ? pickLang(
                lang,
                `Accountant approved ${wfModal.claim.refNumber}. Applicant has been notified that payment is ready.`,
                `ගණකාධිකාරී විසින් ${wfModal.claim.refNumber} අනුමත කරන ලදී. ගෙවීම සූදානම් බව නිලධාරියාට දැනුම් දෙන ලදී.`
              )
            : pickLang(
                lang,
                `${wfModal.action.replace(/_/g, ' ')} completed on ${wfModal.claim.refNumber}.`,
                `${wfModal.claim.refNumber} සඳහා ක්‍රියාව සාර්ථකව සිදු කරන ලදී.`
              ),
      });
      setWfModal(null);
      setWfNote('');
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        applyPortalClaimWorkflowAction(wfModal.claim.id, wfModal.action, currentUser, { note: wfNote.trim() });
        setFeedback({
          type: 'ok',
          text: pickLang(
            lang,
            `${wfModal.action.replace(/_/g, ' ')} completed locally on ${wfModal.claim.refNumber}.`,
            `${wfModal.claim.refNumber} සඳහා ක්‍රියාව සාර්ථකව සිදු කරන ලදී.`
          ),
        });
        setWfModal(null);
        setWfNote('');
        onRefresh();
      } else {
        setFeedback({ type: 'err', text: msg || pickLang(lang, 'Workflow action failed.', 'ක්‍රියාව අසාර්ථක විය.') });
      }
    } finally {
      setWfBusy(false);
    }
  };

  const handleAckPaymentReady = async (claim: General177Claim) => {
    setAckBusyId(claim.id);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      if (usePortalFallback) {
        applyPortalClaimWorkflowAction(claim.id, 'ACK_PAYMENT_READY', currentUser);
      } else {
        await apiRequest(`/api/general-177/${claim.id}/ack-payment-ready`, { method: 'POST' });
      }
      setFeedback({
        type: 'ok',
        text: pickLang(
          lang,
          `Payment Ready notice acknowledged for ${claim.refNumber}.`,
          `${claim.refNumber} ගෙවීම සූදානම් බව දැක්කා ලෙස සනිටුහන් කළා.`
        ),
      });
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        applyPortalClaimWorkflowAction(claim.id, 'ACK_PAYMENT_READY', currentUser);
        setFeedback({
          type: 'ok',
          text: pickLang(
            lang,
            `Payment Ready notice acknowledged for ${claim.refNumber}.`,
            `${claim.refNumber} ගෙවීම සූදානම් බව දැක්කා ලෙස සනිටුහන් කළා.`
          ),
        });
        onRefresh();
      } else {
        setFeedback({
          type: 'err',
          text: msg || pickLang(lang, 'Unable to acknowledge notification.', 'දැනුම්දීම සනිටුහන් කිරීමට නොහැකි විය.'),
        });
      }
    } finally {
      setAckBusyId(null);
    }
  };

  const handleDeleteClaim = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    const usePortalFallback = Boolean(isPortalLocalMode) || !getAuthToken();
    try {
      if (usePortalFallback) {
        deletePortalClaim(deleteTarget.id);
      } else {
        await apiRequest(`/api/general-177/${deleteTarget.id}`, { method: 'DELETE' });
      }
      setFeedback({
        type: 'ok',
        text: pickLang(lang, `Deleted draft claim ${deleteTarget.refNumber}.`, `${deleteTarget.refNumber} කෙටුම්පත මකා දමන ලදී.`),
      });
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/session expired|invalid|sign in/i.test(msg)) {
        deletePortalClaim(deleteTarget.id);
        setFeedback({
          type: 'ok',
          text: pickLang(lang, `Deleted draft claim ${deleteTarget.refNumber}.`, `${deleteTarget.refNumber} කෙටුම්පත මකා දමන ලදී.`),
        });
        setDeleteTarget(null);
        onRefresh();
      } else {
        setFeedback({
          type: 'err',
          text: msg || pickLang(lang, 'Failed to delete claim.', 'ඉල්ලීම මකා දැමීම අසාර්ථක විය.'),
        });
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Toolbar */}
      <div className="glass-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1E3A5F] to-indigo-700 text-white flex items-center justify-center shrink-0">
              {mode === 'GEN177' ? <FileText className="w-5 h-5" /> : <DollarSign className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {mode === 'GEN177'
                  ? pickLang(
                      lang,
                      'General 177 (Travelling) / General 35A (Overtime) — Claims & Vouchers',
                      'පොදු 177 (ගමන් වියදම්) / පොදු 35අ (අතිකාල) — ඉල්ලීම් සහ වවුචර් ලේඛනය'
                    )
                  : mode === 'GEN35A'
                    ? pickLang(
                        lang,
                        'General 35A (Overtime) — Overtime Voucher Register',
                        'පොදු 35අ (අතිකාල) — අතිකාල දීමනා වවුචරය'
                      )
                    : pickLang(
                        lang,
                        'Accounts Branch Check By & Accountant Approval — General 177 / General 35A',
                        'ගිණුම් අංශය (Accounts Branch Check By) හා ගණකාධිකාරී අනුමැතිය — පොදු 177 / පොදු 35අ'
                      )}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {mode === 'GEN177'
                  ? pickLang(
                      lang,
                      'Fill General 177 (Travelling) & General 35A (Overtime) separately. Route: Check By → Pay Recommend → Pay Approve → Accounts Check By → Accountant Approve.',
                      'පොදු 177 (ගමන් වියදම්) සහ පොදු 35අ (අතිකාල) වෙන වෙනම පුරවා අනවශ්‍ය දින Delete කළ හැක. Check By → ගෙවීම් නිර්දේශ → ගෙවීම් අනුමත → ගිණුම් අංශ Check By → ගණකාධිකාරී අනුමැතිය හරහා යොමු වේ.'
                    )
                  : mode === 'GEN35A'
                    ? pickLang(
                        lang,
                        'Daily / multi-day Fingerprint PDF Overtime dates & hours auto-populate General 35A. Users can delete unwanted dates; Leave/Claim Officers can edit.',
                        'දිනපතා / බහු-දින Fingerprint PDF අනුව අතිකාල දින සහ පැය ගණන් පොදු 35අ වෙත ස්වයංක්‍රීයව එක්වේ. අනවශ්‍ය දින Userට ඉවත් කළ හැකි අතර Leave Officer හා Claim Officerට සංස්කරණය කළ හැක.'
                      )
                    : pickLang(
                        lang,
                        'Accounts Branch Check By officer can edit dates, times, hours & passed amounts on Pay-Approved General 177 / General 35A claims and forward to Accountant Approve.',
                        'ගෙවීම් අනුමත වූ පොදු 177 හා පොදු 35අ ඉල්ලීම්වල දින, වේලාවන්, පැය ගණන් සහ මුදල් Accounts Branch Check By නිලධාරියාට සංස්කරණය කර ගණකාධිකාරී අනුමැතියට යොමු කළ හැක.'
                      )}
              </p>
            </div>
          </div>

          {mode === 'GEN177' && (
            <button
              type="button"
              onClick={() => openCreateForm('GEN_177')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 rounded-xl shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>
                {pickLang(
                  lang,
                  'New General 177 Claim / General 35A',
                  'නව පොදු 177 (ගමන් වියදම්) / පොදු 35අ (අතිකාල)'
                )}
              </span>
            </button>
          )}
          {mode === 'GEN35A' && (
            <button
              type="button"
              onClick={() => openCreateForm('GEN_35A')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-700 to-violet-700 hover:brightness-110 rounded-xl shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>
                {pickLang(lang, 'New General 35A (Overtime)', 'නව පොදු 35අ (අතිකාල)')}
              </span>
            </button>
          )}
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10 text-xs">
          {(mode === 'ACCOUNTS35A' || mode === 'GEN177') && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/15 overflow-hidden bg-white/60 dark:bg-slate-900/50">
              {(['ALL', 'GEN_177', 'GEN_35A'] as const).map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setFormFilter(ft)}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                    formFilter === ft
                      ? 'bg-[#1E3A5F] text-white dark:bg-cyan-600'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/80'
                  }`}
                >
                  {ft === 'ALL'
                    ? pickLang(lang, 'All Forms (177 & 35A)', 'සියලුම ආකෘති (177 හා 35අ)')
                    : ft === 'GEN_177'
                      ? pickLang(lang, 'General 177 Only', 'පොදු 177 (ගමන් වියදම්)')
                      : pickLang(lang, 'General 35A Only', 'පොදු 35අ (අතිකාල)')}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor={`g177-month-${mode}`} className="font-semibold text-slate-700 dark:text-slate-200">
              {pickLang(lang, 'Month:', 'මාසය:')}
            </label>
            <input
              id={`g177-month-${mode}`}
              type="month"
              disabled={showAllMonths}
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="px-3 py-1.5 font-mono rounded-lg glass-input disabled:opacity-50"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showAllMonths}
              onChange={(e) => setShowAllMonths(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>{pickLang(lang, 'All Months', 'සියලුම මාස')}</span>
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | General177Status)}
            className="px-3 py-1.5 rounded-lg glass-input"
          >
            <option value="ALL">{pickLang(lang, 'All Statuses', 'සියලුම තත්ත්වයන්')}</option>
            {(Object.keys(CLAIM_STATUS_META) as General177Status[]).map((k) => (
              <option key={k} value={k}>
                {getClaimStatusInfo(k, lang).label}
              </option>
            ))}
          </select>
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pickLang(
                lang,
                'Search Staff ID, NIC, Name or Ref...',
                'Staff ID, NIC, නම හෝ අංකය සොයන්න...'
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
        </div>
      </div>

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

      {/* Claims & Vouchers Table */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">{pickLang(lang, 'Form & Ref', 'ආකෘතිය හා අංකය')}</th>
                <th className="py-3 px-4">{pickLang(lang, 'Officer & Particulars', 'නිලධාරියා සහ විස්තර')}</th>
                <th className="py-3 px-4 text-right">{pickLang(lang, 'Claimed / Passed (Rs.)', 'ඉල්ලූ / අනුමත මුදල (රු.)')}</th>
                <th className="py-3 px-4">{pickLang(lang, '5-Stage Chain (Check → Rec → PayApp → AccCheck → Acct)', 'අදියර 5 (Check → නිර්දේශ → අනුමත → ගිණුම් → ගණකාධිකාරී)')}</th>
                <th className="py-3 px-4">{pickLang(lang, 'Status', 'තත්ත්වය')}</th>
                <th className="py-3 px-4 text-right">{pickLang(lang, 'Actions & Print', 'ක්‍රියා සහ මුද්‍රණය')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/10 text-xs">
              {visibleClaims.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    {mode === 'GEN177'
                      ? pickLang(
                          lang,
                          'No General 177 / General 35A claims found. Click "+ New General 177 Claim / General 35A" to create a form.',
                          'පොදු 177 හෝ පොදු 35අ ඉල්ලීම් හමු නොවීය. ඉහත "+ නව පොදු 177 (ගමන් වියදම්) / පොදු 35අ (අතිකාල)" බොත්තම ඔබන්න.'
                        )
                      : mode === 'GEN35A'
                        ? pickLang(
                            lang,
                            'No General 35A Overtime vouchers found. Click "+ New General 35A (Overtime)" to auto-load your Fingerprint OT & submit.',
                            'පොදු 35අ අතිකාල වවුචර හමු නොවීය. "+ නව පොදු 35අ (අතිකාල)" ක්ලික් කර Fingerprint OT පුරවා යොමු කරන්න.'
                          )
                        : pickLang(
                            lang,
                            'No Pay-Approved claims awaiting Accounts Branch Check By verification yet.',
                            'ගිණුම් අංශ Check By පරීක්ෂාව සඳහා ගෙවීම් අනුමත වූ ඉල්ලීම් තවමත් නොමැත.'
                          )}
                  </td>
                </tr>
              ) : (
                visibleClaims.map((c) => {
                  const st = getClaimStatusInfo(c.status, lang);
                  const fType = resolveFormType(c);
                  const isPreCheckStage = c.status === 'DRAFT' || c.status === 'RETURNED' || c.status === 'SUBMITTED';
                  const canEditDates = (c.userId === currentUser.id || canEditAsOfficer) && isPreCheckStage;
                  const canDeleteClaim =
                    (c.userId === currentUser.id && isPreCheckStage) || currentUser.role === 'SUPER_ADMIN';
                  const pendingText = pickLang(lang, 'Pending', 'පොරොත්තුයි');
                  return (
                    <tr key={c.id} className="hover:bg-white/40 dark:hover:bg-white/5 align-top">
                      <td className="py-3 px-4 whitespace-nowrap font-mono space-y-1">
                        <div>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              fType === 'GEN_35A'
                                ? 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 border-indigo-400/35'
                                : 'bg-sky-500/15 text-sky-900 dark:text-cyan-200 border-sky-400/35'
                            }`}
                          >
                            {fType === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'}
                          </span>
                        </div>
                        <div className="font-bold text-[#1E3A5F] dark:text-cyan-300">{c.refNumber}</div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">{c.claimMonth}</div>
                        {c.voucherNo && (
                          <div className="text-[10px] text-indigo-700 dark:text-indigo-300">
                            {pickLang(lang, 'Voucher', 'වවුචරය')}: {c.voucherNo} ({c.voucherDate})
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{c.employeeName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {c.employeeCode || c.nic} · {trText(c.designation, lang)}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 font-mono">
                          {c.items.length > 0
                            ? `${pickLang(lang, 'FD Items', 'බැහැර දින')}: ${c.items.length} (${c.totalDistanceKm} km)`
                            : ''}
                          {c.items.length > 0 && (c.overtimeItems?.length || 0) > 0 ? ' · ' : ''}
                          {(c.overtimeItems?.length || 0) > 0
                            ? `${pickLang(lang, 'OT Items', 'අතිකාල දින')}: ${c.overtimeItems!.length} (${c.totalOvertimeHours || 0}h / ${formatHrsMinsText(c.totalOvertimeHours)})`
                            : ''}
                        </div>
                        {c.adjustmentSummary && (
                          <div className="text-[10px] text-amber-800 dark:text-amber-300 mt-1 max-w-xs">
                            {pickLang(lang, 'Accounts Edit', 'ගිණුම් අංශ සංස්කරණය')}: {c.adjustmentSummary}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {pickLang(lang, 'Claimed:', 'ඉල්ලූ මුදල:')}{' '}
                          {fmtMoney(c.originalTotalClaimedAmount ?? c.totalClaimedAmount)}
                        </div>
                        {c.netPayableAmount !== undefined && (
                          <div className="text-emerald-700 dark:text-emerald-300 font-bold mt-0.5">
                            {pickLang(lang, 'Passed Net:', 'අනුමත ශුද්ධ:')} {fmtMoney(c.netPayableAmount)}
                          </div>
                        )}
                        {c.voucherAdjusted && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5">
                            {pickLang(lang, 'Edited by Accounts Check By', 'ගිණුම් අංශය සංස්කරණය කළා')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 space-y-1 text-[11px]">
                        <div>
                          <span className="font-semibold">{pickLang(lang, '1. Claim Check By:', '1. Claim Check By:')}</span>{' '}
                          {c.checkedByName ? (
                            <span className="text-emerald-700 dark:text-emerald-300">{c.checkedByName}</span>
                          ) : (
                            <span className="text-slate-400">{pendingText}</span>
                          )}
                        </div>
                        <div>
                          <span className="font-semibold">{pickLang(lang, '2. Pay Recommend:', '2. ගෙවීම් නිර්දේශ:')}</span>{' '}
                          {c.payRecommendedByName ? (
                            <span className="text-violet-700 dark:text-violet-300">{c.payRecommendedByName}</span>
                          ) : (
                            <span className="text-slate-400">{pendingText}</span>
                          )}
                        </div>
                        <div>
                          <span className="font-semibold">{pickLang(lang, '3. Pay Approve:', '3. ගෙවීම් අනුමත:')}</span>{' '}
                          {c.gen177ApprovedByName ? (
                            <span className="text-teal-700 dark:text-teal-300">{c.gen177ApprovedByName}</span>
                          ) : (
                            <span className="text-slate-400">{pendingText}</span>
                          )}
                        </div>
                        <div>
                          <span className="font-semibold">{pickLang(lang, '4. Accounts Check By:', '4. ගිණුම් අංශ Check By:')}</span>{' '}
                          {c.accountsCheckByName || c.paymentPreparedByName ? (
                            <span className="text-sky-700 dark:text-cyan-300">
                              {c.accountsCheckByName || c.paymentPreparedByName}
                            </span>
                          ) : (
                            <span className="text-slate-400">{pendingText}</span>
                          )}
                        </div>
                        <div>
                          <span className="font-semibold">{pickLang(lang, '5. Accountant Approve:', '5. ගණකාධිකාරී අනුමත:')}</span>{' '}
                          {c.payApprovedByName ? (
                            <span className="text-emerald-700 dark:text-emerald-300">{c.payApprovedByName}</span>
                          ) : (
                            <span className="text-slate-400">{pendingText}</span>
                          )}
                        </div>
                        {c.returnReason && c.status === 'RETURNED' && (
                          <div className="text-red-700 dark:text-red-300 font-medium">
                            {pickLang(lang, 'Return Note:', 'ආපසු එවීමේ සටහන:')} {c.returnReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 space-y-1.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${st.cls}`}>
                          {st.label}
                        </span>
                        {c.status === 'PAY_APPROVED' && (
                          <div className="p-2 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-[10.5px] text-emerald-900 dark:text-emerald-200 max-w-[210px] space-y-1">
                            <div className="font-bold">
                              {pickLang(lang, 'Payment Ready', 'ගෙවීම සූදානම්')}
                            </div>
                            <div>
                              {pickLang(lang, 'Net:', 'ශුද්ධ:')} Rs.{' '}
                              {fmtMoney(c.netPayableAmount ?? c.passedAmount ?? c.totalClaimedAmount)}
                            </div>
                            {c.userId === currentUser.id && !c.paymentReadyAckAt && (
                              <button
                                type="button"
                                disabled={ackBusyId === c.id}
                                onClick={() => handleAckPaymentReady(c)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{ackBusyId === c.id ? '...' : pickLang(lang, 'Seen (දැක්කා)', 'දැක්කා (Seen)')}</span>
                              </button>
                            )}
                            {c.paymentReadyAckAt && (
                              <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300">
                                දැක්කා ✓ ({c.paymentReadyAckAt.slice(0, 10)})
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-y-1.5 whitespace-nowrap">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {(fType === 'GEN_177' || c.items.length > 0) && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPrint177(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 hover:bg-white border border-slate-300 dark:border-white/15 rounded-lg"
                              >
                                <Printer className="w-3 h-3" />
                                <span>පොදු 177</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void downloadGeneral177Docx(c, lang);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-500/30 rounded-lg"
                                title={pickLang(lang, 'Download General 177 Word (.docx)', 'පොදු 177 Word (.docx) බාගන්න')}
                              >
                                <Download className="w-3 h-3" />
                                <span>177 .docx</span>
                              </button>
                            </>
                          )}

                          {(fType === 'GEN_35A' ||
                            c.voucherNo ||
                            c.status === 'PAYMENT_PREPARED' ||
                            c.status === 'PAY_APPROVED') && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPrint35a(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 border border-indigo-300 dark:border-indigo-500/30 rounded-lg"
                              >
                                <Printer className="w-3 h-3" />
                                <span>පොදු 35අ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void downloadGeneral35ADocx(c, lang);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-violet-800 dark:text-violet-200 bg-violet-50 dark:bg-violet-950/40 hover:bg-violet-100 border border-violet-300 dark:border-violet-500/30 rounded-lg"
                                title={pickLang(lang, 'Download General 35A Word (.docx)', 'පොදු 35අ Word (.docx) බාගන්න')}
                              >
                                <Download className="w-3 h-3" />
                                <span>35A .docx</span>
                              </button>
                            </>
                          )}

                          {canEditDates && (
                            <button
                              type="button"
                              onClick={() => openEdit177(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-800 dark:text-cyan-200 bg-sky-50 dark:bg-cyan-500/20 border border-sky-300 dark:border-cyan-400/30 rounded-lg"
                            >
                              {canEditAsOfficer ? <Pencil className="w-3 h-3" /> : <Trash2 className="w-3 h-3" />}
                              <span>
                                {canEditAsOfficer
                                  ? pickLang(lang, 'Edit Dates/Rows', 'දින/පේළි සංස්කරණය')
                                  : pickLang(lang, 'Delete Unwanted Dates', 'අනවශ්‍ය දින ඉවත් කරන්න')}
                              </span>
                            </button>
                          )}

                          {canDeleteClaim && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 rounded-lg"
                              title={pickLang(lang, 'Delete claim', 'ඉල්ලීම මකන්න')}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap justify-end gap-1.5">
                          {c.status === 'SUBMITTED' && canCheckClaim && (
                            <button
                              type="button"
                              onClick={() => {
                                setWfNote(
                                  pickLang(
                                    lang,
                                    `Checked & Verified (${fType === 'GEN_35A' ? 'General 35A' : 'General 177'})`,
                                    `පරීක්ෂා කර සනාථ කළා (${fType === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'})`
                                  )
                                );
                                setWfModal({ claim: c, action: 'CHECK_BY' });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg"
                            >
                              <ClipboardCheck className="w-3 h-3" />
                              <span>Check By ({fType === 'GEN_35A' ? '35අ' : '177'})</span>
                            </button>
                          )}

                          {c.status === 'CHECKED' && canPayRecommend && (
                            <button
                              type="button"
                              onClick={() => {
                                setWfNote(
                                  pickLang(
                                    lang,
                                    `Recommended for Payment (${fType === 'GEN_35A' ? 'General 35A' : 'General 177'})`,
                                    `ගෙවීම සඳහා නිර්දේශ කළා (${fType === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'})`
                                  )
                                );
                                setWfModal({ claim: c, action: 'PAY_RECOMMEND' });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-lg"
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span>{pickLang(lang, 'Pay Recommend', 'ගෙවීම් නිර්දේශ කරන්න')}</span>
                            </button>
                          )}

                          {c.status === 'PAY_RECOMMENDED' && canGen177PayApprove && (
                            <button
                              type="button"
                              onClick={() => {
                                setWfNote(
                                  pickLang(
                                    lang,
                                    `Payment Approved (${fType === 'GEN_35A' ? 'General 35A' : 'General 177'} → Accounts Branch)`,
                                    `ගෙවීම අනුමත කළා (${fType === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'} → ගිණුම් අංශය)`
                                  )
                                );
                                setWfModal({ claim: c, action: 'GEN177_PAY_APPROVE' });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{pickLang(lang, 'Pay Approve', 'ගෙවීම් අනුමත කරන්න')}</span>
                            </button>
                          )}

                          {(c.status === 'GEN177_APPROVED' || c.status === 'PAYMENT_PREPARED') && canAccountsPrepare && (
                            <button
                              type="button"
                              onClick={() => openAccountsModal(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span>
                                {c.status === 'GEN177_APPROVED'
                                  ? pickLang(lang, 'Accounts Check By & Edit', 'ගිණුම් අංශ Check By හා සංස්කරණය')
                                  : pickLang(lang, 'Re-Edit Accounts Check', 'නැවත ගිණුම් Check සංස්කරණය')}
                              </span>
                            </button>
                          )}

                          {c.status === 'PAYMENT_PREPARED' && canPayApprove && (
                            <button
                              type="button"
                              onClick={() => {
                                setWfNote(pickLang(lang, 'Approved for Payment by Accountant', 'ගණකාධිකාරී විසින් ගෙවීම අනුමත කරන ලදී'));
                                setWfModal({ claim: c, action: 'PAY_APPROVE' });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{pickLang(lang, 'Accountant Approve', 'ගණකාධිකාරී අනුමත කරන්න')}</span>
                            </button>
                          )}

                          {((c.status === 'SUBMITTED' && canCheckClaim) ||
                            (c.status === 'CHECKED' && canPayRecommend) ||
                            (c.status === 'PAY_RECOMMENDED' && canGen177PayApprove) ||
                            (c.status === 'GEN177_APPROVED' && canAccountsPrepare) ||
                            (c.status === 'PAYMENT_PREPARED' && (canAccountsPrepare || canPayApprove))) && (
                            <button
                              type="button"
                              onClick={() => {
                                setWfNote('');
                                setWfModal({ claim: c, action: 'RETURN' });
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 rounded-lg"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{pickLang(lang, 'Return', 'ආපසු යවන්න')}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT GENERAL 177 OR GENERAL 35A MODAL */}
      {editorOpen && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto no-print">
          <div className="glass-surface rounded-2xl w-full max-w-5xl p-5 sm:p-6 space-y-4 my-4 max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {formType === 'GEN_35A'
                    ? editingClaimId
                      ? pickLang(lang, 'Edit General 35A (Overtime Voucher)', 'පොදු 35අ (අතිකාල දීමනා වවුචරය) සංස්කරණය')
                      : pickLang(lang, 'General 35A (පොදු 35අ) — Overtime & General Payment Voucher', 'පොදු 35අ (General 35a) — අතිකාල දීමනා වවුචරය')
                    : editingClaimId
                      ? pickLang(lang, 'Edit General 177 (Travelling Claim)', 'පොදු 177 (ගමන් වියදම්) සංස්කරණය')
                      : pickLang(lang, 'General 177 (පොදු 177) — Travelling Expenses Claim Form', 'පොදු 177 (General 177) — සාමාන්‍ය රාජකාරී ගමන් වියදම් ඉල්ලීම් ආකෘති පත්‍රය')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {canEditAsOfficer
                    ? formType === 'GEN_35A'
                      ? pickLang(
                          lang,
                          'Leave Officer / Claim Officer Access: You can edit, add, or delete OT dates, times, hours, and rows.',
                          'නිවාඩු නිලධාරි / Claim Officer ප්‍රවේශය: අතිකාල දින, වේලාවන්, පැය ගණන් සහ පේළි සංස්කරණය, එක් කිරීම හෝ ඉවත් කිරීම කළ හැක.'
                        )
                      : pickLang(
                          lang,
                          'Leave Officer / Claim Officer Access: You can edit, add, or delete Field Duty dates, times, hours, and rows.',
                          'නිවාඩු නිලධාරි / Claim Officer ප්‍රවේශය: ක්ෂේත්‍ර රාජකාරි දින, වේලාවන්, පැය ගණන් සහ පේළි සංස්කරණය, එක් කිරීම හෝ ඉවත් කිරීම කළ හැක.'
                        )
                    : formType === 'GEN_35A'
                      ? pickLang(
                          lang,
                          'Keep only the OT dates submitted for payment and Delete unwanted dates. Only Leave Officer or Claim Officer can modify dates/times/hours.',
                          'ගෙවීමට යොමු කරන අතිකාල (OT) දින පමණක් ඉතිරි කර අනවශ්‍ය දින Delete කරන්න. දින/වේලාවන්/පැය වෙනස් කිරීම Leave Officer හෝ Claim Officer සිදු කරයි.'
                        )
                      : pickLang(
                          lang,
                          'Keep only the Field Duty dates submitted for payment and Delete unwanted dates. Only Leave Officer or Claim Officer can modify dates/times.',
                          'අනුමත බැහැර රාජකාරි දින වලින් ගෙවීමට යොමු කරන දින පමණක් ඉතිරි කර අනවශ්‍ය දින Delete කරන්න (දින/වේලාවන් Leave Officer හෝ Claim Officer පමණක් වෙනස් කරයි).'
                        )}
                </p>
              </div>
              <button type="button" onClick={() => setEditorOpen(false)} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {editorError && (
              <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-900 dark:text-red-200">
                {editorError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-5 min-w-0">
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Form Type (Separate Forms)', 'ආකෘති පත්‍රය (වෙන වෙනම පිරවිය යුතුය)')}
                </label>
                {!editingClaimId ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setFormType('GEN_177');
                        setClaimKind('FIELD_DUTY');
                        setVehicleType('Public Transport');
                        setEditorVoteHead('');
                        const { fdItems } = buildItemsFromMonth(claimMonth, 0, 'Public Transport', editingClaimUserId || currentUser.id);
                        setDraftItems(fdItems);
                        setDraftOtItems([]);
                      }}
                      className={`px-2.5 py-2 rounded-lg font-bold border text-center transition-colors ${
                        formType === 'GEN_177'
                          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] dark:bg-cyan-600 dark:border-cyan-500'
                          : 'bg-slate-100/80 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-white/15'
                      }`}
                    >
                      {pickLang(lang, 'General 177 (Travel)', 'පොදු 177 (ගමන් වියදම්)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormType('GEN_35A');
                        setClaimKind('OVERTIME');
                        setVehicleType('Overtime / General Voucher');
                        setEditorVoteHead('Overtime / Allowances Expenditure Head');
                        const { otItems } = buildItemsFromMonth(
                          claimMonth,
                          Number(overtimeHourlyRate) || 0,
                          'Overtime / General Voucher',
                          editingClaimUserId || currentUser.id
                        );
                        setDraftItems([]);
                        setDraftOtItems(otItems);
                      }}
                      className={`px-2.5 py-2 rounded-lg font-bold border text-center transition-colors ${
                        formType === 'GEN_35A'
                          ? 'bg-indigo-700 text-white border-indigo-700 dark:bg-indigo-600 dark:border-indigo-500'
                          : 'bg-slate-100/80 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-white/15'
                      }`}
                    >
                      {pickLang(lang, 'General 35A (OT)', 'පොදු 35අ (අතිකාල)')}
                    </button>
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-lg bg-slate-100/80 dark:bg-slate-900/60 font-bold text-[#1E3A5F] dark:text-cyan-300 border border-slate-200/80 dark:border-white/10">
                    {formType === 'GEN_35A'
                      ? pickLang(lang, 'General 35A (Overtime)', 'පොදු 35අ (අතිකාල)')
                      : pickLang(lang, 'General 177 (Travelling)', 'පොදු 177 (ගමන් වියදම්)')}
                  </div>
                )}
              </div>
              <div className="md:col-span-4 min-w-0">
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Claim Month', 'ඉල්ලීම් මාසය')}
                </label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 min-w-0">
                  <input
                    type="month"
                    value={claimMonth}
                    onChange={(e) => setClaimMonth(e.target.value)}
                    className="min-w-0 flex-1 px-2.5 py-2 font-mono rounded-lg glass-input"
                  />
                  <button
                    type="button"
                    onClick={handleLoadApprovedForMonth}
                    className="shrink-0 px-2.5 py-2 font-semibold text-sky-800 dark:text-cyan-200 bg-sky-100 dark:bg-cyan-500/20 rounded-lg whitespace-nowrap"
                    title={pickLang(lang, 'Reload approved entries for selected month', 'තෝරාගත් මාසයේ අනුමත දත්ත නැවත පූරණය කරන්න')}
                  >
                    {pickLang(lang, 'Load', 'පූරණය')} (
                    {formType === 'GEN_177' ? approvedFieldDutiesForMonth.length : autoOvertimeForMonth.length})
                  </button>
                </div>
              </div>
              <div className="md:col-span-3 min-w-0">
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Headquarters', 'මූලස්ථානය')}
                </label>
                <input
                  type="text"
                  value={headquarters}
                  onChange={(e) => setHeadquarters(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                />
              </div>

              <div className="md:col-span-3 min-w-0">
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Salary Scale & Basic Salary (Rs.)', 'වැටුප් පරිමාණය හා මූලික වැටුප (රු.)')}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder={pickLang(lang, 'e.g. MN-2', 'උදා: MN-2')}
                    value={salaryScale}
                    onChange={(e) => setSalaryScale(e.target.value)}
                    onBlur={() => {
                      try {
                        localStorage.setItem(
                          `matara_ds_salary_profile_${currentUser.id}`,
                          JSON.stringify({
                            salaryScale: salaryScale.trim(),
                            basicSalary: basicSalary.trim(),
                            combinedAllowanceRate: combinedAllowanceRate.trim(),
                          })
                        );
                      } catch {}
                    }}
                    className="w-1/2 min-w-0 px-2.5 py-2 rounded-lg glass-input"
                  />
                  <DecimalNumberInput
                    value={basicSalary}
                    allowEmptyZero
                    placeholder={pickLang(lang, 'Basic', 'මූලික වැටුප')}
                    onChangeText={(txt) => setBasicSalary(txt)}
                    onBlurSave={() => {
                      try {
                        localStorage.setItem(
                          `matara_ds_salary_profile_${currentUser.id}`,
                          JSON.stringify({
                            salaryScale: salaryScale.trim(),
                            basicSalary: basicSalary.trim(),
                            combinedAllowanceRate: combinedAllowanceRate.trim(),
                          })
                        );
                      } catch {}
                    }}
                    className="w-1/2 min-w-0 px-2.5 py-2 font-mono rounded-lg glass-input"
                  />
                </div>
              </div>

              {formType === 'GEN_177' ? (
                <>
                  <div className="md:col-span-2 min-w-0">
                    <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Combined Allowance (Rs.)', 'සංයුක්ත දීමනා ගාස්තුව (රු.)')}
                    </label>
                    <DecimalNumberInput
                      value={combinedAllowanceRate}
                      allowEmptyZero
                      placeholder="0.00"
                      onChangeText={(txt) => setCombinedAllowanceRate(txt)}
                      onBlurSave={() => {
                        try {
                          localStorage.setItem(
                            `matara_ds_salary_profile_${currentUser.id}`,
                            JSON.stringify({
                              salaryScale: salaryScale.trim(),
                              basicSalary: basicSalary.trim(),
                              combinedAllowanceRate: combinedAllowanceRate.trim(),
                            })
                          );
                        } catch {}
                      }}
                      className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                    />
                  </div>
                  <div className="md:col-span-2 min-w-0">
                    <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Transport Mode / Vehicle', 'ගමන් මාධ්‍යය / වාහනය')}
                    </label>
                    <input
                      type="text"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      placeholder={pickLang(lang, 'Bus / Train / Bike / Car', 'බස් / දුම්රිය / යතුරුපැදි')}
                      className="w-full px-3 py-2 rounded-lg glass-input"
                    />
                  </div>
                  <div className="md:col-span-3 min-w-0">
                    <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Vehicle Reg. No & Mileage Rate (Rs/km)', 'වාහන අංකය හා කි.මී. ගාස්තුව (රු/km)')}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder={pickLang(lang, 'Reg No', 'වාහන අංකය')}
                        value={vehicleRegNo}
                        onChange={(e) => setVehicleRegNo(e.target.value)}
                        className="w-1/2 min-w-0 px-2.5 py-2 font-mono rounded-lg glass-input"
                      />
                      <DecimalNumberInput
                        value={mileageRate}
                        allowEmptyZero
                        placeholder={pickLang(lang, 'Rs/km', 'රු/km')}
                        onChangeText={(txt) => setMileageRate(txt)}
                        className="w-1/2 min-w-0 px-2.5 py-2 font-mono rounded-lg glass-input"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2 min-w-0">
                    <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Vote Head (Optional)', 'වැය ශීර්ෂය (අත්‍යවශ්‍ය නොවේ)')}
                    </label>
                    <input
                      type="text"
                      placeholder={pickLang(lang, 'Travelling Head', 'ගමන් වියදම් ශීර්ෂය')}
                      value={editorVoteHead}
                      onChange={(e) => setEditorVoteHead(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg glass-input"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="md:col-span-3 min-w-0">
                    <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'OT / Voucher Hourly Rate (Rs.)', 'පැයකට අතිකාල ගාස්තුව (රු.)')}
                    </label>
                    <DecimalNumberInput
                      value={overtimeHourlyRate}
                      allowEmptyZero
                      placeholder="0.00"
                      onChangeText={(val) => {
                        const prevHeaderRate = Number(overtimeHourlyRate) || 0;
                        const nextRate = Number(val) || 0;
                        setOvertimeHourlyRate(val);
                        setDraftOtItems((prev) =>
                          prev.map((ot) => {
                            if (ot.hourlyRate === 0 || ot.hourlyRate === prevHeaderRate || canEditAsOfficer) {
                              return {
                                ...ot,
                                hourlyRate: nextRate,
                                claimedAmount: Math.round(Number(ot.overtimeHours || 0) * nextRate * 100) / 100,
                              };
                            }
                            return ot;
                          })
                        );
                      }}
                      className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                    />
                  </div>
                  <div className="md:col-span-3 min-w-0">
                    <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Expenditure Vote Head', 'වැය ශීර්ෂය')}
                    </label>
                    <input
                      type="text"
                      placeholder={pickLang(lang, 'e.g. Overtime Expenditure Head', 'උදා: අතිකාල වැය ශීර්ෂය')}
                      value={editorVoteHead}
                      onChange={(e) => setEditorVoteHead(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg glass-input"
                    />
                  </div>
                  <div className="md:col-span-3 min-w-0">
                    <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {pickLang(lang, 'Voucher Category', 'වවුචර් වර්ගය')}
                    </label>
                    <input
                      type="text"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      placeholder={pickLang(lang, 'Overtime / General Voucher', 'අතිකාල / පොදු වවුචරය')}
                      className="w-full px-3 py-2 rounded-lg glass-input"
                    />
                  </div>
                </>
              )}
            </div>

            {/* පොදු 177: Field Duty Travelling Items Table */}
            {formType === 'GEN_177' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    {pickLang(
                      lang,
                      `General 177 Approved Field Duty Dates & Travel (${draftItems.length})`,
                      `පොදු 177 බැහැර රාජකාරි දින සහ ගමන් වියදම් (${draftItems.length})`
                    )}
                  </h4>
                  {canEditAsOfficer ? (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) => [
                          ...prev,
                          {
                            fieldDutyId: `manual-${Date.now()}`,
                            fieldDutyRef: 'MANUAL-177',
                            dutyDate: `${claimMonth}-01`,
                            officeArrivalTime: '08:30',
                            outTime: '09:00',
                            inTime: '16:00',
                            serviceEndTime: '16:15',
                            fieldHours: 7,
                            fromPlace: 'Matara DS Office',
                            toPlace: 'Field Location',
                            purpose: 'Official Field Duty',
                            transportMode: vehicleType || 'Public Transport',
                            distanceKm: 0,
                            fareAmount: 0,
                            subsistenceAmount: 0,
                            lodgingAmount: 0,
                            otherExpenses: 0,
                            rowTotal: 0,
                          },
                        ])
                      }
                      className="text-[11px] font-semibold text-sky-700 dark:text-cyan-300 hover:underline"
                    >
                      + {pickLang(lang, 'Add Manual Field Duty Row (Leave/Claim Officer)', 'අතින් බැහැර රාජකාරි පේළියක් එක් කරන්න (නිවාඩු / Claim නිලධාරි)')}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {pickLang(
                        lang,
                        'Keep only dates to claim for payment and Delete unwanted dates.',
                        'ගෙවීමට අවශ්‍ය දින පමණක් තබා අනවශ්‍ය දින Delete (🗑️) කරන්න.'
                      )}
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto border border-slate-200/70 dark:border-white/15 rounded-xl">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-100/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200">
                      <tr>
                        <th className="py-2 px-2">{pickLang(lang, 'Date / Times (Arr / Out / In / End)', 'දිනය / වේලාවන් (පැමිණි / පිටවූ / ආපසු / අවසන්)')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'From → To & Duty', 'සිට → දක්වා සහ රාජකාරිය')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Mode', 'මාධ්‍යය')}</th>
                        <th className="py-2 px-2 w-16">{pickLang(lang, 'Km', 'කි.මී.')}</th>
                        <th className="py-2 px-2 w-20">{pickLang(lang, 'Fare', 'ගමන් ගාස්තු')}</th>
                        <th className="py-2 px-2 w-20">{pickLang(lang, 'Subsist.', 'සංයුක්ත')}</th>
                        <th className="py-2 px-2 w-20">{pickLang(lang, 'Lodging', 'නවාතැන්')}</th>
                        <th className="py-2 px-2 w-20">{pickLang(lang, 'Other', 'වෙනත්')}</th>
                        <th className="py-2 px-2 text-right">{pickLang(lang, 'Row Total', 'පේළි එකතුව')}</th>
                        <th className="py-2 px-1">{pickLang(lang, 'Delete', 'ඉවත්')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                      {draftItems.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-4 text-center text-slate-500">
                            {pickLang(
                              lang,
                              `No approved Field Duty items loaded for ${claimMonth}. Approve a Field Duty and click Load.`,
                              `${claimMonth} සඳහා අනුමත ක්ෂේත්‍ර රාජකාරි දින නොමැත. බැහැර රාජකාරියක් අනුමත වූ පසු "පූරණය" ඔබන්න.`
                            )}
                          </td>
                        </tr>
                      ) : (
                        draftItems.map((it, idx) => (
                          <tr key={`${it.fieldDutyId}-${idx}`}>
                            <td className="py-1.5 px-2 font-mono whitespace-nowrap space-y-1">
                              {canEditAsOfficer ? (
                                <>
                                  <input
                                    type="date"
                                    value={it.dutyDate}
                                    onChange={(e) => updateDraftItem(idx, { dutyDate: e.target.value })}
                                    className="px-1.5 py-0.5 font-mono rounded glass-input text-[10.5px]"
                                  />
                                  <div className="flex gap-1 text-[10px]">
                                    <input
                                      type="time"
                                      title={pickLang(lang, 'Arrival', 'පැමිණීම')}
                                      value={it.officeArrivalTime || ''}
                                      onChange={(e) => updateDraftItem(idx, { officeArrivalTime: e.target.value })}
                                      className="px-1 py-0.5 rounded glass-input"
                                    />
                                    <input
                                      type="time"
                                      title={pickLang(lang, 'Out', 'පිටවීම')}
                                      value={it.outTime}
                                      onChange={(e) => updateDraftItem(idx, { outTime: e.target.value })}
                                      className="px-1 py-0.5 rounded glass-input"
                                    />
                                    <input
                                      type="time"
                                      title={pickLang(lang, 'In/End', 'ආපසු/අවසන්')}
                                      value={it.inTime || it.serviceEndTime || ''}
                                      onChange={(e) => updateDraftItem(idx, { inTime: e.target.value })}
                                      className="px-1 py-0.5 rounded glass-input"
                                    />
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="font-bold text-slate-900 dark:text-white">{it.dutyDate}</div>
                                  <div className="text-[10px] text-slate-600 dark:text-slate-300">
                                    {pickLang(lang, 'Arr', 'පැමිණි')} {cleanTimeDisplay(it.officeArrivalTime) || '—'} · {pickLang(lang, 'Out', 'පිටවූ')} {cleanTimeDisplay(it.outTime) || it.outTime} ·{' '}
                                    {pickLang(lang, 'In/End', 'ආපසු/අවසන්')} {cleanTimeDisplay(it.inTime || it.serviceEndTime) || '—'}
                                  </div>
                                </>
                              )}
                              <div className="text-[10px] text-slate-500">
                                {pickLang(lang, 'Hours:', 'පැය:')} {it.fieldHours}h ({formatHrsMinsText(it.fieldHours)})
                              </div>
                            </td>
                            <td className="py-1.5 px-2 min-w-[180px] space-y-1">
                              <div className="flex gap-1">
                                <input
                                  type="text"
                                  value={it.fromPlace}
                                  onChange={(e) => updateDraftItem(idx, { fromPlace: e.target.value })}
                                  className="w-1/2 px-1.5 py-1 rounded glass-input"
                                  placeholder={pickLang(lang, 'From', 'සිට')}
                                />
                                {canEditAsOfficer ? (
                                  <input
                                    type="text"
                                    value={it.toPlace}
                                    onChange={(e) => updateDraftItem(idx, { toPlace: e.target.value })}
                                    className="w-1/2 px-1.5 py-1 rounded glass-input"
                                    placeholder={pickLang(lang, 'To', 'දක්වා')}
                                  />
                                ) : (
                                  <div className="w-1/2 px-1.5 py-1 rounded bg-slate-100/80 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200 truncate">
                                    {it.toPlace}
                                  </div>
                                )}
                              </div>
                              {canEditAsOfficer ? (
                                <input
                                  type="text"
                                  value={it.purpose}
                                  onChange={(e) => updateDraftItem(idx, { purpose: e.target.value })}
                                  className="w-full px-1.5 py-1 rounded glass-input"
                                />
                              ) : (
                                <div className="px-1.5 py-1 rounded bg-slate-100/80 dark:bg-slate-900/50 text-slate-700 dark:text-slate-200">
                                  {it.purpose}
                                </div>
                              )}
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={it.transportMode}
                                onChange={(e) => updateDraftItem(idx, { transportMode: e.target.value })}
                                className="w-24 px-1.5 py-1 rounded glass-input"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <DecimalNumberInput
                                value={it.distanceKm}
                                maxDecimals={2}
                                onChangeValue={(num) => updateDraftItem(idx, { distanceKm: num })}
                                className="w-16 px-1.5 py-1 font-mono rounded glass-input"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <DecimalNumberInput
                                value={it.fareAmount}
                                maxDecimals={2}
                                onChangeValue={(num) => updateDraftItem(idx, { fareAmount: num })}
                                className="w-20 px-1.5 py-1 font-mono rounded glass-input"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <DecimalNumberInput
                                value={it.subsistenceAmount}
                                maxDecimals={2}
                                onChangeValue={(num) => updateDraftItem(idx, { subsistenceAmount: num })}
                                className="w-20 px-1.5 py-1 font-mono rounded glass-input"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <DecimalNumberInput
                                value={it.lodgingAmount}
                                maxDecimals={2}
                                onChangeValue={(num) => updateDraftItem(idx, { lodgingAmount: num })}
                                className="w-20 px-1.5 py-1 font-mono rounded glass-input"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <DecimalNumberInput
                                value={it.otherExpenses}
                                maxDecimals={2}
                                onChangeValue={(num) => updateDraftItem(idx, { otherExpenses: num })}
                                className="w-20 px-1.5 py-1 font-mono rounded glass-input"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold whitespace-nowrap">
                              {fmtMoney(it.rowTotal)}
                            </td>
                            <td className="py-1.5 px-1 text-right">
                              <button
                                type="button"
                                onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 text-red-600 hover:bg-red-50 rounded"
                                title={pickLang(lang, 'Delete unwanted Field Duty date', 'අනවශ්‍ය බැහැර රාජකාරි දිනය ඉවත් කරන්න')}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* පොදු 35A: Overtime / Voucher Particulars Table */}
            {formType === 'GEN_35A' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    {pickLang(
                      lang,
                      `General 35A — Overtime Dates & Hours (${draftOtItems.length})`,
                      `පොදු 35අ — අතිකාල (Overtime) දින සහ පැය (${draftOtItems.length})`
                    )}
                  </h4>
                  {canEditAsOfficer ? (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftOtItems((prev) => [
                          ...prev,
                          {
                            dutyDate: `${claimMonth}-01`,
                            inTime: '16:15',
                            outTime: '18:15',
                            overtimeHours: 2,
                            hourlyRate: Number(overtimeHourlyRate) || 0,
                            claimedAmount: Math.round(2 * (Number(overtimeHourlyRate) || 0) * 100) / 100,
                            purpose: 'Overtime / General 35A Payment Particular',
                          },
                        ])
                      }
                      className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                    >
                      + {pickLang(lang, 'Add Voucher / OT Row (Leave/Claim Officer)', 'අතින් අතිකාල (OT) පේළියක් එක් කරන්න (නිවාඩු / Claim නිලධාරි)')}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {pickLang(
                        lang,
                        'Keep only OT dates submitted for payment and Delete unwanted dates.',
                        'ගෙවීමට යොමු කරන OT දින පමණක් තබා අනවශ්‍ය දින Delete (🗑️) කරන්න.'
                      )}
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto border border-slate-200/70 dark:border-white/15 rounded-xl">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-100/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200">
                      <tr>
                        <th className="py-2 px-2">{pickLang(lang, 'Date', 'දිනය')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'From / To Time', 'සිට / දක්වා වේලාව')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Hours', 'පැය ගණන')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Hourly Rate (Rs.)', 'පැය ගාස්තුව (රු.)')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Particulars / Purpose', 'විස්තරය / කාර්යය')}</th>
                        <th className="py-2 px-2 text-right">{pickLang(lang, 'Amount (Rs.)', 'මුදල (රු.)')}</th>
                        <th className="py-2 px-1 text-right">{pickLang(lang, 'Delete', 'ඉවත්')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                      {draftOtItems.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-4 text-center text-slate-500">
                            {pickLang(
                              lang,
                              `No Overtime line items loaded for ${claimMonth}. Upload Fingerprint PDF (Leave/Claim Officer) and click Load.`,
                              `${claimMonth} සඳහා අතිකාල (OT) දින පූරණය වී නොමැත. Fingerprint PDF උඩුගත කළ පසු "පූරණය" ඔබන්න.`
                            )}
                          </td>
                        </tr>
                      ) : (
                        draftOtItems.map((ot, idx) => (
                          <tr key={`${ot.dutyDate}-${idx}`}>
                            <td className="py-1.5 px-2 font-mono">
                              {canEditAsOfficer ? (
                                <input
                                  type="date"
                                  value={ot.dutyDate}
                                  onChange={(e) => updateDraftOtItem(idx, { dutyDate: e.target.value })}
                                  className="px-1.5 py-1 font-mono rounded glass-input"
                                />
                              ) : (
                                <span className="font-bold text-slate-900 dark:text-white">{ot.dutyDate}</span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 whitespace-nowrap font-mono">
                              {canEditAsOfficer ? (
                                <div className="flex gap-1">
                                  <input
                                    type="time"
                                    value={ot.inTime}
                                    onChange={(e) => updateDraftOtItem(idx, { inTime: e.target.value })}
                                    className="px-1.5 py-1 font-mono rounded glass-input"
                                  />
                                  <input
                                    type="time"
                                    value={ot.outTime}
                                    onChange={(e) => updateDraftOtItem(idx, { outTime: e.target.value })}
                                    className="px-1.5 py-1 font-mono rounded glass-input"
                                  />
                                </div>
                              ) : (
                                <span>
                                  {cleanTimeDisplay(ot.inTime) || ot.inTime} – {cleanTimeDisplay(ot.outTime) || ot.outTime}
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 font-mono">
                              {canEditAsOfficer ? (
                                <>
                                  <DecimalNumberInput
                                    value={ot.overtimeHours}
                                    maxDecimals={2}
                                    onChangeValue={(num) => updateDraftOtItem(idx, { overtimeHours: num })}
                                    className="w-20 px-1.5 py-1 font-mono rounded glass-input"
                                  />
                                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                    {formatHrsMinsText(ot.overtimeHours)}
                                  </div>
                                </>
                              ) : (
                                <div>
                                  <span className="font-bold">{formatHrsMinsText(ot.overtimeHours)}</span>
                                  <div className="text-[10px] text-slate-500">{ot.overtimeHours}h</div>
                                </div>
                              )}
                            </td>
                            <td className="py-1.5 px-2 font-mono">
                              {canEditAsOfficer ? (
                                <DecimalNumberInput
                                  value={ot.hourlyRate}
                                  maxDecimals={2}
                                  onChangeValue={(num) => updateDraftOtItem(idx, { hourlyRate: num })}
                                  className="w-24 px-1.5 py-1 font-mono rounded glass-input"
                                />
                              ) : (
                                <span>{fmtMoney(ot.hourlyRate)}</span>
                              )}
                            </td>
                            <td className="py-1.5 px-2">
                              {canEditAsOfficer ? (
                                <input
                                  type="text"
                                  value={ot.purpose}
                                  onChange={(e) => updateDraftOtItem(idx, { purpose: e.target.value })}
                                  className="w-full min-w-[160px] px-1.5 py-1 rounded glass-input"
                                />
                              ) : (
                                <span className="text-slate-700 dark:text-slate-200">{ot.purpose}</span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold whitespace-nowrap">
                              {canEditAsOfficer ? (
                                <DecimalNumberInput
                                  value={ot.claimedAmount}
                                  maxDecimals={2}
                                  onChangeValue={(num) => updateDraftOtItem(idx, { claimedAmount: num })}
                                  className="w-24 px-1.5 py-1 font-mono text-right rounded glass-input"
                                />
                              ) : (
                                <span>{fmtMoney(ot.claimedAmount)}</span>
                              )}
                            </td>
                            <td className="py-1.5 px-1 text-right">
                              <button
                                type="button"
                                onClick={() => setDraftOtItems((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 text-red-600 hover:bg-red-50 rounded"
                                title={pickLang(lang, 'Delete unwanted OT date', 'අනවශ්‍ය OT දිනය ඉවත් කරන්න')}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-200/70 dark:border-white/10">
              <div className="sm:col-span-7 text-xs">
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Officer Declaration / Certification Note', 'නිලධාරියාගේ ප්‍රකාශය / සහතික කිරීම')}
                </label>
                <input
                  type="text"
                  value={declarationNote}
                  onChange={(e) => setDeclarationNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                />
              </div>
              <div className="sm:col-span-5 px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 text-xs font-mono text-right">
                <div>
                  {formType === 'GEN_177'
                    ? `${pickLang(lang, 'Field Travel:', 'ගමන් වියදම්:')} Rs. ${fmtMoney(draftTotals.travel)}`
                    : `${pickLang(lang, '35A / OT', 'පොදු 35අ / OT')} (${draftTotals.otHours}h · ${formatHrsMinsText(draftTotals.otHours)}): Rs. ${fmtMoney(draftTotals.ot)}`}
                </div>
                <div className="text-sm font-bold text-[#1E3A5F] dark:text-cyan-300 mt-0.5">
                  {pickLang(lang, 'Total Claimed:', 'මුළු ඉල්ලූ මුදල:')} Rs. {fmtMoney(draftTotals.grand)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              {editingClaimStatus === 'SUBMITTED' ? (
                <button
                  type="button"
                  disabled={editorBusy}
                  onClick={() => handleSave177(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 rounded-xl disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {editorBusy
                      ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                      : pickLang(lang, 'Save Updated Dates / Rows', 'යාවත්කාලීන කළ දින / පේළි සුරකින්න')}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={editorBusy}
                    onClick={() => handleSave177(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-800 dark:text-white bg-white dark:bg-white/15 border border-slate-300 dark:border-white/20 rounded-xl disabled:opacity-50"
                  >
                    {pickLang(lang, 'Save Draft', 'කෙටුම්පතක් ලෙස සුරකින්න')}
                  </button>
                  <button
                    type="button"
                    disabled={editorBusy}
                    onClick={() => handleSave177(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 rounded-xl disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {editorBusy
                        ? pickLang(lang, 'Submitting...', 'යොමු කරමින්...')
                        : pickLang(lang, 'Submit for Claim Officer Check By', 'Claim Officer (Check By) වෙත ඉදිරිපත් කරන්න')}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ACCOUNTS BRANCH CHECK BY OFFICER: FULL EDIT (DATES, TIMES, HOURS, AMOUNTS) */}
      {accModal && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto no-print">
          <form
            onSubmit={handleSaveAccounts35A}
            className="glass-surface rounded-2xl w-full max-w-6xl p-5 sm:p-6 space-y-4 my-4 max-h-[92vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {pickLang(
                    lang,
                    `Accounts Branch Check By & Edit (${resolveFormType(accModal) === 'GEN_35A' ? 'General 35A' : 'General 177'}) — ${accModal.refNumber}`,
                    `ගිණුම් අංශය Check By හා සංස්කරණය (${resolveFormType(accModal) === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'}) — ${accModal.refNumber}`
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {accModal.employeeName} ({accModal.employeeCode || accModal.nic}) ·{' '}
                  {pickLang(
                    lang,
                    'Edit dates, times, hours, and passed amounts, then forward for Accountant Approve.',
                    'දින, වේලාවන්, පැය ගණන් සහ ගෙවීම් මුදල් සංස්කරණය කර ගණකාධිකාරී අනුමැතිය (Accountant Approve) වෙත යොමු කරන්න.'
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setAccModal(null)} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {accError && (
              <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-900 dark:text-red-200">
                {accError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Voucher No.', 'වවුචර් අංකය')}
                </label>
                <input
                  type="text"
                  required
                  value={accVoucherNo}
                  onChange={(e) => setAccVoucherNo(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Voucher Date', 'වවුචර් දිනය')}
                </label>
                <input
                  type="date"
                  required
                  value={accVoucherDate}
                  onChange={(e) => setAccVoucherDate(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Expenditure Vote Head', 'වැය ශීර්ෂය')}
                </label>
                <input
                  type="text"
                  required
                  value={accVoteHead}
                  onChange={(e) => setAccVoteHead(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                />
              </div>
            </div>

            {accItems.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  {pickLang(
                    lang,
                    'Field Duty Items (General 177) — Edit Dates, Times, Hours & Payment Breakdown',
                    'ක්ෂේත්‍ර රාජකාරි දින (පොදු 177) — දින, වේලාවන්, පැය හා ගෙවීම් සංස්කරණය'
                  )}
                </h4>
                <div className="overflow-x-auto border border-slate-200/70 dark:border-white/15 rounded-xl">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-100/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200">
                      <tr>
                        <th className="py-2 px-2">{pickLang(lang, 'Original / Edit Date', 'මුල් / සංස්කරිත දිනය')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Times & Hours (Edit)', 'වේලාවන් හා පැය (සංස්කරණය)')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Journey & Duty', 'ගමන හා රාජකාරිය')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Passed Breakdown (Fare / Sub / Lodg / Other)', 'අනුමත විස්තරය (ගාස්තු / සංයුක්ත / නවාතැන් / වෙනත්)')}</th>
                        <th className="py-2 px-2 text-right">{pickLang(lang, 'Passed Total (Edit)', 'අනුමත එකතුව')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Accounts Remark', 'ගිණුම් සටහන')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                      {accItems.map((it, idx) => (
                        <tr key={`${it.fieldDutyId}-${idx}`} className="align-top">
                          <td className="py-1.5 px-2 font-mono space-y-1 whitespace-nowrap">
                            <div className="text-[10px] text-slate-500">{pickLang(lang, 'Orig:', 'මුල්:')} {it.dutyDate}</div>
                            <input
                              type="date"
                              value={it.adjustedDate || it.dutyDate}
                              onChange={(e) => updateAccItem(idx, { adjustedDate: e.target.value })}
                              className="px-1.5 py-1 font-mono rounded glass-input"
                            />
                          </td>
                          <td className="py-1.5 px-2 font-mono space-y-1 whitespace-nowrap">
                            <div className="text-[10px] text-slate-500">
                              {pickLang(lang, 'Orig:', 'මුල්:')} {cleanTimeDisplay(it.officeArrivalTime) || '—'} / {cleanTimeDisplay(it.outTime) || it.outTime} / {cleanTimeDisplay(it.inTime) || '—'} / {cleanTimeDisplay(it.serviceEndTime) || '—'} ({it.fieldHours}h)
                            </div>
                            <div className="grid grid-cols-2 gap-1">
                              <input
                                type="time"
                                title={pickLang(lang, 'Arrival Time', 'පැමිණි වේලාව')}
                                value={it.adjustedArrivalTime || ''}
                                onChange={(e) => updateAccItem(idx, { adjustedArrivalTime: e.target.value })}
                                className="px-1 py-0.5 rounded glass-input text-[10.5px]"
                              />
                              <input
                                type="time"
                                title={pickLang(lang, 'Field Out Time', 'පිටවූ වේලාව')}
                                value={it.adjustedOutTime || it.outTime}
                                onChange={(e) => updateAccItem(idx, { adjustedOutTime: e.target.value })}
                                className="px-1 py-0.5 rounded glass-input text-[10.5px]"
                              />
                              <input
                                type="time"
                                title={pickLang(lang, 'Return In Time', 'ආපසු පැමිණි වේලාව')}
                                value={it.adjustedInTime || ''}
                                onChange={(e) => updateAccItem(idx, { adjustedInTime: e.target.value })}
                                className="px-1 py-0.5 rounded glass-input text-[10.5px]"
                              />
                              <input
                                type="time"
                                title={pickLang(lang, 'Service End Time', 'සේවය අවසන් වේලාව')}
                                value={it.adjustedServiceEndTime || ''}
                                onChange={(e) => updateAccItem(idx, { adjustedServiceEndTime: e.target.value })}
                                className="px-1 py-0.5 rounded glass-input text-[10.5px]"
                              />
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px]">{pickLang(lang, 'Hrs:', 'පැය:')}</span>
                              <DecimalNumberInput
                                value={it.adjustedFieldHours ?? it.fieldHours}
                                maxDecimals={2}
                                onChangeValue={(num) => updateAccItem(idx, { adjustedFieldHours: num })}
                                className="w-16 px-1.5 py-0.5 font-mono rounded glass-input"
                              />
                            </div>
                          </td>
                          <td className="py-1.5 px-2 min-w-[150px]">
                            <div className="font-semibold">
                              {it.fromPlace} → {it.toPlace}
                            </div>
                            <div className="text-slate-500">{it.purpose}</div>
                            <div className="text-[10px] font-mono text-slate-500 mt-1">
                              {pickLang(lang, 'Claimed:', 'ඉල්ලූ:')} Rs. {fmtMoney(it.rowTotal)}
                            </div>
                          </td>
                          <td className="py-1.5 px-2 font-mono">
                            <div className="grid grid-cols-2 gap-1 min-w-[165px]">
                              <label className="text-[10px]">
                                {pickLang(lang, 'Fare', 'ගාස්තු')}
                                <DecimalNumberInput
                                  value={it.passedFareAmount ?? it.fareAmount}
                                  maxDecimals={2}
                                  onChangeValue={(num) => updateAccItem(idx, { passedFareAmount: num }, true)}
                                  className="w-full px-1.5 py-0.5 rounded glass-input"
                                />
                              </label>
                              <label className="text-[10px]">
                                {pickLang(lang, 'Subsist.', 'සංයුක්ත')}
                                <DecimalNumberInput
                                  value={it.passedSubsistenceAmount ?? it.subsistenceAmount}
                                  maxDecimals={2}
                                  onChangeValue={(num) => updateAccItem(idx, { passedSubsistenceAmount: num }, true)}
                                  className="w-full px-1.5 py-0.5 rounded glass-input"
                                />
                              </label>
                              <label className="text-[10px]">
                                {pickLang(lang, 'Lodging', 'නවාතැන්')}
                                <DecimalNumberInput
                                  value={it.passedLodgingAmount ?? it.lodgingAmount}
                                  maxDecimals={2}
                                  onChangeValue={(num) => updateAccItem(idx, { passedLodgingAmount: num }, true)}
                                  className="w-full px-1.5 py-0.5 rounded glass-input"
                                />
                              </label>
                              <label className="text-[10px]">
                                {pickLang(lang, 'Other', 'වෙනත්')}
                                <DecimalNumberInput
                                  value={it.passedOtherExpenses ?? it.otherExpenses}
                                  maxDecimals={2}
                                  onChangeValue={(num) => updateAccItem(idx, { passedOtherExpenses: num }, true)}
                                  className="w-full px-1.5 py-0.5 rounded glass-input"
                                />
                              </label>
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono">
                            <DecimalNumberInput
                              value={it.passedAmount ?? it.rowTotal}
                              maxDecimals={2}
                              onChangeValue={(num) => updateAccItem(idx, { passedAmount: num })}
                              className="w-24 px-2 py-1 font-mono font-bold text-right rounded glass-input"
                            />
                          </td>
                          <td className="py-1.5 px-2 min-w-[140px]">
                            <input
                              type="text"
                              placeholder={pickLang(lang, 'Edit reason...', 'වෙනස් කිරීමට හේතුව...')}
                              value={it.accountsRemark || ''}
                              onChange={(e) => updateAccItem(idx, { accountsRemark: e.target.value })}
                              className="w-full px-2 py-1 rounded glass-input"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {accOtItems.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  {pickLang(
                    lang,
                    'Overtime / General 35A Voucher Items — Edit Dates, Times, Hours, Rate & Amounts',
                    'අතිකාල / පොදු 35අ වවුචර් දින — දින, වේලාවන්, පැය ගණන, ගාස්තුව හා මුදල් සංස්කරණය'
                  )}
                </h4>
                <div className="overflow-x-auto border border-slate-200/70 dark:border-white/15 rounded-xl">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-100/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200">
                      <tr>
                        <th className="py-2 px-2">{pickLang(lang, 'Original / Edit Date', 'මුල් / සංස්කරිත දිනය')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'In / Out Times (Edit)', 'ආරම්භ / අවසන් වේලාව')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Hours & Rate (Edit)', 'පැය ගණන හා ගාස්තුව')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Particulars & Claimed', 'විස්තරය හා ඉල්ලූ මුදල')}</th>
                        <th className="py-2 px-2 w-28 text-right">{pickLang(lang, 'Passed Amount (Edit)', 'අනුමත මුදල')}</th>
                        <th className="py-2 px-2">{pickLang(lang, 'Accounts Remark', 'ගිණුම් සටහන')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50 dark:divide-white/10">
                      {accOtItems.map((ot, idx) => (
                        <tr key={`${ot.dutyDate}-ot-${idx}`} className="align-top">
                          <td className="py-1.5 px-2 font-mono space-y-1 whitespace-nowrap">
                            <div className="text-[10px] text-slate-500">{pickLang(lang, 'Orig:', 'මුල්:')} {ot.dutyDate}</div>
                            <input
                              type="date"
                              value={ot.adjustedDate || ot.dutyDate}
                              onChange={(e) => updateAccOtItem(idx, { adjustedDate: e.target.value })}
                              className="px-1.5 py-1 font-mono rounded glass-input"
                            />
                          </td>
                          <td className="py-1.5 px-2 font-mono space-y-1 whitespace-nowrap">
                            <div className="text-[10px] text-slate-500">
                              {pickLang(lang, 'Orig:', 'මුල්:')} {cleanTimeDisplay(ot.inTime) || ot.inTime}–{cleanTimeDisplay(ot.outTime) || ot.outTime}
                            </div>
                            <div className="flex gap-1">
                              <input
                                type="time"
                                value={ot.adjustedInTime || ot.inTime}
                                onChange={(e) => updateAccOtItem(idx, { adjustedInTime: e.target.value }, true)}
                                className="px-1 py-0.5 rounded glass-input"
                              />
                              <input
                                type="time"
                                value={ot.adjustedOutTime || ot.outTime}
                                onChange={(e) => updateAccOtItem(idx, { adjustedOutTime: e.target.value }, true)}
                                className="px-1 py-0.5 rounded glass-input"
                              />
                            </div>
                          </td>
                          <td className="py-1.5 px-2 font-mono space-y-1 whitespace-nowrap">
                            <div className="text-[10px] text-slate-500">
                              {pickLang(lang, 'Orig:', 'මුල්:')} {ot.overtimeHours}h × Rs.{fmtMoney(ot.hourlyRate)}
                            </div>
                            <div className="flex items-center gap-1">
                              <DecimalNumberInput
                                value={ot.adjustedHours ?? ot.overtimeHours}
                                maxDecimals={2}
                                title={pickLang(lang, 'Hours', 'පැය ගණන')}
                                onChangeValue={(num) => updateAccOtItem(idx, { adjustedHours: num }, true)}
                                className="w-16 px-1.5 py-0.5 font-mono rounded glass-input"
                              />
                              <span>h ×</span>
                              <DecimalNumberInput
                                value={ot.adjustedHourlyRate ?? ot.hourlyRate}
                                maxDecimals={2}
                                title={pickLang(lang, 'Hourly Rate', 'පැය ගාස්තුව')}
                                onChangeValue={(num) => updateAccOtItem(idx, { adjustedHourlyRate: num }, true)}
                                className="w-20 px-1.5 py-0.5 font-mono rounded glass-input"
                              />
                            </div>
                          </td>
                          <td className="py-1.5 px-2">
                            <div className="font-medium">{ot.purpose}</div>
                            <div className="text-[10px] font-mono text-slate-500 mt-1">
                              {pickLang(lang, 'Claimed:', 'ඉල්ලූ:')} Rs. {fmtMoney(ot.claimedAmount)}
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            <DecimalNumberInput
                              value={ot.passedAmount ?? ot.claimedAmount}
                              maxDecimals={2}
                              onChangeValue={(num) => updateAccOtItem(idx, { passedAmount: num })}
                              className="w-28 px-2 py-1 font-mono font-bold text-right rounded glass-input"
                            />
                          </td>
                          <td className="py-1.5 px-2 min-w-[140px]">
                            <input
                              type="text"
                              placeholder={pickLang(lang, 'Edit reason...', 'වෙනස් කිරීමට හේතුව...')}
                              value={ot.accountsRemark || ''}
                              onChange={(e) => updateAccOtItem(idx, { accountsRemark: e.target.value })}
                              className="w-full px-2 py-1 rounded glass-input"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-200/70 dark:border-white/10">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Deductions / Recoveries (Rs.)', 'අඩු කිරීම් (රු.)')}
                </label>
                <DecimalNumberInput
                  value={accDeductions}
                  maxDecimals={2}
                  onChangeText={(txt) => setAccDeductions(txt || '0')}
                  className="w-full px-3 py-2 font-mono rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Accounts Check By Note', 'ගිණුම් අංශ Check By සටහන')}
                </label>
                <input
                  type="text"
                  value={accCheckNote}
                  onChange={(e) => setAccCheckNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {pickLang(lang, 'Note for Accountant', 'ගණකාධිකාරී වෙත සටහන')}
                </label>
                <input
                  type="text"
                  value={accBranchNote}
                  onChange={(e) => setAccBranchNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input"
                />
              </div>
              <div className="px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 font-mono text-right">
                <div>
                  {pickLang(lang, 'Claimed:', 'ඉල්ලූ මුදල:')} Rs. {fmtMoney(accModal.originalTotalClaimedAmount ?? accModal.totalClaimedAmount)}
                </div>
                <div>
                  {pickLang(lang, 'Passed Gross:', 'අනුමත දළ මුදල:')} Rs. {fmtMoney(accTotals.gross)}
                </div>
                <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  {pickLang(lang, 'Net Payable:', 'ගෙවිය යුතු ශුද්ධ මුදල:')} Rs. {fmtMoney(accTotals.net)}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setAccModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={accBusy}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50"
              >
                {accBusy
                  ? pickLang(lang, 'Saving...', 'සුරැකෙමින්...')
                  : pickLang(lang, 'Accounts Checked By → Forward to Accountant Approve', 'ගිණුම් අංශය Checked By → ගණකාධිකාරී අනුමැතියට යොමු කරන්න')}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* WORKFLOW CHECK_BY / PAY_RECOMMEND / GEN177_PAY_APPROVE / PAY_APPROVE / RETURN MODAL */}
      {wfModal && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form onSubmit={handleConfirmWfAction} className="glass-surface rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {wfModal.action === 'CHECK_BY'
                ? pickLang(
                    lang,
                    `Claim Officer Check By (${resolveFormType(wfModal.claim) === 'GEN_35A' ? 'General 35A' : 'General 177'})`,
                    `Claim Officer Check By (${resolveFormType(wfModal.claim) === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'})`
                  )
                : wfModal.action === 'PAY_RECOMMEND'
                  ? pickLang(
                      lang,
                      `Pay Recommend (${resolveFormType(wfModal.claim) === 'GEN_35A' ? 'General 35A' : 'General 177'})`,
                      `ගෙවීම් නිර්දේශ කිරීම (${resolveFormType(wfModal.claim) === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'})`
                    )
                  : wfModal.action === 'GEN177_PAY_APPROVE'
                    ? pickLang(
                        lang,
                        `Pay Approve (${resolveFormType(wfModal.claim) === 'GEN_35A' ? 'General 35A' : 'General 177'} → Accounts Branch)`,
                        `ගෙවීම් අනුමැතිය (${resolveFormType(wfModal.claim) === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'} → ගිණුම් අංශය)`
                      )
                    : wfModal.action === 'PAY_APPROVE'
                      ? pickLang(lang, 'Accountant Final Approve (Notify Applicant Payment Ready)', 'ගණකාධිකාරී අවසාන අනුමැතිය (ගෙවීම සූදානම් බව දන්වන්න)')
                      : pickLang(lang, 'Return Claim / Voucher', 'ඉල්ලීම / වවුචරය ආපසු යවන්න')}
            </h3>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div>
                <strong>{pickLang(lang, 'Form & Ref:', 'ආකෘතිය හා අංකය:')}</strong>{' '}
                {resolveFormType(wfModal.claim) === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'} · {wfModal.claim.refNumber} ({wfModal.claim.employeeName})
              </div>
              <div>
                <strong>{pickLang(lang, 'Net Payable:', 'ගෙවිය යුතු ශුද්ධ මුදල:')}</strong> Rs.{' '}
                {fmtMoney(wfModal.claim.netPayableAmount ?? wfModal.claim.passedAmount ?? wfModal.claim.totalClaimedAmount)}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {wfModal.action === 'RETURN'
                  ? pickLang(lang, 'Reason for Return (Required)', 'ආපසු යැවීමට හේතුව (අනිවාර්යයි)')
                  : pickLang(lang, 'Official Remark (Optional)', 'නිල සටහන (අත්‍යවශ්‍ය නොවේ)')}
              </label>
              <textarea
                rows={2}
                required={wfModal.action === 'RETURN'}
                value={wfNote}
                onChange={(e) => setWfNote(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg glass-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWfModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 rounded-xl"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={wfBusy}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-xl disabled:opacity-50 ${
                  wfModal.action === 'RETURN' ? 'bg-red-600 hover:bg-red-700' : 'bg-[#1E3A5F] hover:bg-[#152a45] dark:bg-cyan-600'
                }`}
              >
                {wfBusy ? pickLang(lang, 'Processing...', 'සැකසෙමින්...') : pickLang(lang, 'Confirm', 'තහවුරු කරන්න')}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleteTarget && createPortal(
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="glass-surface rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {pickLang(
                lang,
                `Delete Draft Claim (${resolveFormType(deleteTarget) === 'GEN_35A' ? 'General 35A' : 'General 177'})?`,
                `කෙටුම්පත් ඉල්ලීම (${resolveFormType(deleteTarget) === 'GEN_35A' ? 'පොදු 35අ' : 'පොදු 177'}) මකා දමන්නද?`
              )}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {pickLang(
                lang,
                `Remove ${deleteTarget.refNumber} (${deleteTarget.claimMonth})?`,
                `${deleteTarget.refNumber} (${deleteTarget.claimMonth}) ඉල්ලීම මකා දැමීමට අවශ්‍යද?`
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-xs bg-slate-100 dark:bg-white/10 rounded-xl">
                {t(lang, 'cancel')}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleDeleteClaim}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl"
              >
                {deleteBusy ? pickLang(lang, 'Deleting...', 'මකමින්...') : pickLang(lang, 'Confirm Delete', 'මකා දැමීම තහවුරු කරන්න')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* OFFICIAL GENERAL 177 A4 PRINT SHEET */}
      {print177 && <General177PrintModal claim={print177} lang={lang} onClose={() => setPrint177(null)} />}

      {/* OFFICIAL GENERAL 35A A4 PRINT SHEET */}
      {print35a && <General35APrintModal claim={print35a} lang={lang} onClose={() => setPrint35a(null)} />}
    </div>
  );
};

const General177PrintModal: React.FC<{ claim: General177Claim; lang: Lang; onClose: () => void }> = ({ claim, lang, onClose }) => {
  useEffect(() => {
    document.body.classList.add('printing-podu190');
    return () => document.body.classList.remove('printing-podu190');
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto podu-print-portal">
      <div className="bg-white border border-slate-300 shadow-2xl rounded-2xl w-full max-w-5xl overflow-hidden my-6 podu-print-container">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 no-print">
          <div className="text-sm font-bold text-slate-900">
            පොදු 177 (General 177) — {claim.refNumber}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void downloadGeneral177Docx(claim, lang);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Download 177 (.docx)', 'පොදු 177 (.docx) බාගන්න')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Print / Save PDF', 'මුද්‍රණය / PDF සුරකින්න')}</span>
            </button>
            <button type="button" onClick={onClose} className="p-2 text-slate-500 hover:text-slate-900 rounded-lg">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="podu190-sheet bg-white text-black px-8 py-6 text-[11px] space-y-4">
          <div className="flex justify-between items-start border-b-2 border-black pb-2">
            <div>
              <div className="font-bold">පොදු 177 (General 177)</div>
              <div>මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · Matara Divisional Secretariat</div>
            </div>
            <div className="text-right font-mono">
              <div>Ref: <strong>{claim.refNumber}</strong></div>
              <div>Month: <strong>{claim.claimMonth}</strong></div>
            </div>
          </div>
          <div className="text-center font-bold text-sm">
            සාමාන්‍ය රාජකාරී ගමන් වියදම් ඉල්ලීම් ආකෘති පත්‍රය · TRAVELLING CLAIM FORM (GENERAL 177)
          </div>

          <div className="grid grid-cols-12 gap-2 border border-black p-2.5 text-[10.5px]">
            <div className="col-span-6"><strong>නිලධාරියාගේ නම / Name:</strong> {claim.employeeName}</div>
            <div className="col-span-6"><strong>Staff ID / NIC:</strong> {claim.employeeCode || '—'} / {claim.nic}</div>
            <div className="col-span-6"><strong>තනතුර / Designation:</strong> {trText(claim.designation, lang)}</div>
            <div className="col-span-6"><strong>අංශය / Division:</strong> {trText(claim.division, lang)}</div>
            <div className="col-span-4"><strong>මූලස්ථානය / HQ:</strong> {claim.headquarters}</div>
            <div className="col-span-4"><strong>වැටුප් පරිමාණය / Salary Scale:</strong> {claim.salaryScale || '—'}</div>
            <div className="col-span-4"><strong>වාහනය / Transport:</strong> {claim.vehicleType} {claim.vehicleRegNo ? `(${claim.vehicleRegNo})` : ''}</div>
          </div>

          {claim.items.length > 0 && (
            <table className="w-full border-collapse border border-black text-[10px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-black p-1">Date</th>
                  <th className="border border-black p-1">Arrival / Out / End (Hrs)</th>
                  <th className="border border-black p-1 text-left">From → To &amp; Official Purpose</th>
                  <th className="border border-black p-1 text-right">Km</th>
                  <th className="border border-black p-1 text-right">Fare</th>
                  <th className="border border-black p-1 text-right">Subsistence</th>
                  <th className="border border-black p-1 text-right">Lodging</th>
                  <th className="border border-black p-1 text-right">Other</th>
                  <th className="border border-black p-1 text-right">Claimed / Passed (Rs.)</th>
                </tr>
              </thead>
              <tbody>
                {claim.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="border border-black p-1 font-mono text-center">
                      {it.adjustedDate && it.adjustedDate !== it.dutyDate ? `${it.adjustedDate} (Orig ${it.dutyDate})` : it.dutyDate}
                    </td>
                    <td className="border border-black p-1 font-mono text-center">
                      {cleanTimeDisplay(it.adjustedArrivalTime || it.officeArrivalTime) || '—'} / {cleanTimeDisplay(it.adjustedOutTime || it.outTime) || it.outTime} /{' '}
                      {cleanTimeDisplay(it.adjustedServiceEndTime || it.adjustedInTime || it.serviceEndTime || it.inTime) || '—'} (
                      {formatHrsMinsText(it.adjustedFieldHours ?? it.fieldHours)})
                    </td>
                    <td className="border border-black p-1">
                      <strong>{it.fromPlace} → {it.toPlace}</strong>: {it.purpose}
                    </td>
                    <td className="border border-black p-1 text-right font-mono">{it.distanceKm}</td>
                    <td className="border border-black p-1 text-right font-mono">{fmtMoney(it.passedFareAmount ?? it.fareAmount)}</td>
                    <td className="border border-black p-1 text-right font-mono">{fmtMoney(it.passedSubsistenceAmount ?? it.subsistenceAmount)}</td>
                    <td className="border border-black p-1 text-right font-mono">{fmtMoney(it.passedLodgingAmount ?? it.lodgingAmount)}</td>
                    <td className="border border-black p-1 text-right font-mono">{fmtMoney(it.passedOtherExpenses ?? it.otherExpenses)}</td>
                    <td className="border border-black p-1 text-right font-mono font-bold">
                      {it.passedAmount !== undefined && it.passedAmount !== it.rowTotal
                        ? `${fmtMoney(it.passedAmount)} (Claim: ${fmtMoney(it.rowTotal)})`
                        : fmtMoney(it.rowTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="flex justify-between items-center border border-black p-2 bg-slate-50 font-mono font-bold">
            <span>CLAIMED / PASSED AMOUNT:</span>
            <span className="text-sm">
              Claimed: Rs. {fmtMoney(claim.originalTotalClaimedAmount ?? claim.totalClaimedAmount)}
              {claim.netPayableAmount !== undefined ? ` · Passed Net: Rs. ${fmtMoney(claim.netPayableAmount)}` : ''}
            </span>
          </div>

          <div className="text-[10px] italic border-t border-slate-300 pt-2">
            {claim.declarationNote}
          </div>

          <div className="grid grid-cols-5 gap-3 pt-8 text-center text-[10px]">
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">Claimant</div>
              <div>{claim.employeeName}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">1. Check By</div>
              <div>{claim.checkedByName || 'Pending'}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">2. Pay Recommend</div>
              <div>{claim.payRecommendedByName || 'Pending'}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">3. Pay Approve</div>
              <div>{claim.gen177ApprovedByName || 'Pending'}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">4/5. Accounts &amp; Acct</div>
              <div>{claim.payApprovedByName || claim.accountsCheckByName || 'Pending'}</div>
            </div>
          </div>

          <div className="pt-3">
            <DigitalQrApprovalStamp
              verifyCode={`G177-${(claim.refNumber || claim.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`}
              officeName={claim.headquarters || 'Matara Divisional Secretariat'}
              docType="general_177"
              docRef={claim.refNumber}
              docTitle={`General 177 Travelling Claim (${claim.claimMonth})`}
              subjectName={claim.employeeName}
              approvedByName={claim.payApprovedByName || claim.gen177ApprovedByName || claim.checkedByName || claim.employeeName}
              approvedByDesignation={claim.payApprovedByName ? 'Accountant / Pay Approver' : 'Claim Officer / Recommender'}
              summaryNote={`Claimed Rs. ${fmtMoney(claim.originalTotalClaimedAmount ?? claim.totalClaimedAmount)}${claim.netPayableAmount !== undefined ? ` · Net Rs. ${fmtMoney(claim.netPayableAmount)}` : ''}`}
              lang={lang === 'si' ? 'si' : 'en'}
              compact
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

const General35APrintModal: React.FC<{ claim: General177Claim; lang: Lang; onClose: () => void }> = ({ claim, lang, onClose }) => {
  useEffect(() => {
    document.body.classList.add('printing-podu190');
    return () => document.body.classList.remove('printing-podu190');
  }, []);

  const otList = claim.overtimeItems || [];
  const netPayable = claim.netPayableAmount ?? claim.passedAmount ?? claim.totalClaimedAmount;
  const totalOtHours = otList.reduce((s, o) => s + Number(o.adjustedHours ?? o.overtimeHours ?? 0), 0);
  const firstRate = otList[0]?.adjustedHourlyRate ?? otList[0]?.hourlyRate ?? claim.overtimeHourlyRate ?? 0;

  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto podu-print-portal">
      <div className="bg-white border border-slate-300 shadow-2xl rounded-2xl w-full max-w-5xl overflow-hidden my-6 podu-print-container">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 no-print">
          <div className="text-sm font-bold text-slate-900">
            පොදු 35 අ (General 35 a) — අතිකාල දීමනා වවුචරය · {claim.voucherNo || claim.refNumber}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void downloadGeneral35ADocx(claim, lang);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Download 35A (.docx)', 'පොදු 35අ (.docx) බාගන්න')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Print / Save PDF', 'මුද්‍රණය / PDF සුරකින්න')}</span>
            </button>
            <button type="button" onClick={onClose} className="p-2 text-slate-500 hover:text-slate-900 rounded-lg">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="podu190-sheet bg-white text-black px-8 py-6 text-[11px] space-y-3.5">
          <div className="flex justify-between items-start border-b-2 border-black pb-2">
            <div>
              <div className="text-base font-bold">අතිකාල දීමනා වවුචරය / OVERTIME VOUCHER</div>
              <div className="text-[10.5px]">මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · Matara Divisional Secretariat</div>
            </div>
            <div className="text-right font-mono text-[10px]">
              <div className="font-bold">පොදු 35 අ / பொது 35 அ / General 35 a</div>
              <div>Ref: <strong>{claim.refNumber}</strong> · Month: <strong>{claim.claimMonth}</strong></div>
              <div>Voucher No: <strong>{claim.voucherNo || claim.refNumber}</strong></div>
            </div>
          </div>

          <div className="font-bold text-[11px]">අ. බලය දීම / A. Authorisation</div>
          <div className="grid grid-cols-12 gap-2 border border-black p-2.5 text-[10.5px]">
            <div className="col-span-6"><strong>1.(අ) ඉල්ලුම්කරුගේ නම / Name of Claimant:</strong> {claim.employeeName} ({claim.employeeCode || claim.nic})</div>
            <div className="col-span-6"><strong>1.(ආ) පදවි නාමය / Designation:</strong> {trText(claim.designation, lang)}</div>
            <div className="col-span-6"><strong>2. සේවා ස්ථානය / Place of Work:</strong> {claim.headquarters || 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය'}</div>
            <div className="col-span-6"><strong>3. ගෙවීම් ඒකකය / Pay Unit:</strong> {trText(claim.division, lang)}</div>
            <div className="col-span-6"><strong>4. මාසික වැටුප රු. / Salary per month:</strong> {claim.basicSalary ? `Rs. ${fmtMoney(claim.basicSalary)}` : '—'} ({claim.salaryScale || '—'})</div>
            <div className="col-span-6"><strong>5. පැයකට අතිකාල ගාස්තු / OT Rate per hour:</strong> Rs. {fmtMoney(firstRate)}</div>
          </div>

          <div className="font-bold text-[11px] pt-1">
            ආ. අනුමැතිය / B. Approval — 7. අවසන් කර ඇති අතිකාල වැඩ පිළිබඳ විස්තර / Details of overtime work done
          </div>
          <table className="w-full border-collapse border border-black text-[10px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-black p-1">(අ/a) දිනය / Date</th>
                <th className="border border-black p-1">(ආ/b) වේලාව / Time (From–To)</th>
                <th className="border border-black p-1 text-right">(ඇ/c) පැය ගණන / Hours</th>
                <th className="border border-black p-1 text-left">(ඈ/d) වැඩ විස්තරය / Description of Work</th>
                <th className="border border-black p-1 text-right">Claimed (Rs.)</th>
                <th className="border border-black p-1 text-right">Passed (Rs.)</th>
              </tr>
            </thead>
            <tbody>
              {otList.map((ot, idx) => {
                const hrs = ot.adjustedHours ?? ot.overtimeHours;
                return (
                  <tr key={`ot-${idx}`}>
                    <td className="border border-black p-1 font-mono text-center">
                      {ot.adjustedDate && ot.adjustedDate !== ot.dutyDate
                        ? `${ot.adjustedDate} (Orig: ${ot.dutyDate})`
                        : ot.dutyDate}
                    </td>
                    <td className="border border-black p-1 font-mono text-center">
                      {cleanTimeDisplay(ot.adjustedInTime || ot.inTime) || ot.inTime} – {cleanTimeDisplay(ot.adjustedOutTime || ot.outTime) || ot.outTime}
                    </td>
                    <td className="border border-black p-1 font-mono text-right">
                      {hrs}h ({formatHrsMinsText(hrs)})
                    </td>
                    <td className="border border-black p-1">
                      {ot.purpose} (@ Rs. {fmtMoney(ot.adjustedHourlyRate ?? ot.hourlyRate)}/h)
                      {ot.accountsRemark ? ` · [${ot.accountsRemark}]` : ''}
                    </td>
                    <td className="border border-black p-1 text-right font-mono">{fmtMoney(ot.claimedAmount)}</td>
                    <td className="border border-black p-1 text-right font-mono font-bold">
                      {fmtMoney(ot.passedAmount ?? ot.claimedAmount)}
                    </td>
                  </tr>
                );
              })}
              {claim.items.map((it, idx) => (
                <tr key={`fd-${idx}`}>
                  <td className="border border-black p-1 font-mono text-center">{it.adjustedDate || it.dutyDate}</td>
                  <td className="border border-black p-1 font-mono text-center">
                    {cleanTimeDisplay(it.adjustedOutTime || it.outTime) || it.outTime} – {cleanTimeDisplay(it.adjustedInTime || it.serviceEndTime) || '—'}
                  </td>
                  <td className="border border-black p-1 font-mono text-right">
                    {formatHrsMinsText(it.adjustedFieldHours ?? it.fieldHours)}
                  </td>
                  <td className="border border-black p-1">
                    {it.fromPlace} → {it.toPlace} ({it.purpose})
                  </td>
                  <td className="border border-black p-1 text-right font-mono">{fmtMoney(it.rowTotal)}</td>
                  <td className="border border-black p-1 text-right font-mono font-bold">
                    {fmtMoney(it.passedAmount ?? it.rowTotal)}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-mono font-bold">
                <td colSpan={2} className="border border-black p-1.5 text-right">එකතුව / Total:</td>
                <td className="border border-black p-1.5 text-right">{totalOtHours.toFixed(2)}h ({formatHrsMinsText(totalOtHours)})</td>
                <td className="border border-black p-1.5">Deductions: Rs. {fmtMoney(claim.deductionsAmount || 0)}</td>
                <td className="border border-black p-1.5 text-right">{fmtMoney(claim.originalTotalClaimedAmount ?? claim.totalClaimedAmount)}</td>
                <td className="border border-black p-1.5 text-right">Rs. {fmtMoney(netPayable)}</td>
              </tr>
            </tbody>
          </table>

          <div className="font-bold text-[11px] pt-1">ඇ. ගෙවීම / C. Payment</div>
          <div className="grid grid-cols-12 gap-2 border border-black p-2.5 text-[10.5px]">
            <div className="col-span-6"><strong>10. දෙපාර්තමේන්තුව / Department:</strong> මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය</div>
            <div className="col-span-6"><strong>11. වවුචර් අංකය හා දිනය / Voucher No &amp; Date:</strong> {claim.voucherNo || claim.refNumber} ({claim.voucherDate || claim.claimMonth})</div>
            <div className="col-span-6"><strong>13. වැය වර්ගීකරණය / Vote Head:</strong> {claim.voteHead || '—'}</div>
            <div className="col-span-6"><strong>15. ගෙවිය යුතු ශුද්ධ මුදල / Net Amount Payable:</strong> Rs. {fmtMoney(netPayable)}</div>
          </div>

          {claim.voucherAdjusted && claim.adjustmentSummary && (
            <div className="border border-amber-700 bg-amber-50 p-2 text-[10px]">
              <strong>Accounts Branch Adjustment Record:</strong> {claim.adjustmentSummary}
            </div>
          )}

          <div className="grid grid-cols-5 gap-3 pt-6 text-center text-[10px]">
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">1. Check By (Claim)</div>
              <div>{claim.checkedByName || '—'}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">2. Pay Recommend</div>
              <div>{claim.payRecommendedByName || '—'}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">3. Pay Approve</div>
              <div>{claim.gen177ApprovedByName || '—'}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">4. Accounts Check By</div>
              <div>{claim.accountsCheckByName || claim.paymentPreparedByName || 'Pending'}</div>
            </div>
            <div>
              <div className="border-t border-dotted border-black pt-1 font-semibold">5. Accountant Approve</div>
              <div>{claim.payApprovedByName || 'Pending'}</div>
            </div>
          </div>

          <div className="pt-3">
            <DigitalQrApprovalStamp
              verifyCode={`G35A-${(claim.voucherNo || claim.refNumber || claim.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`}
              officeName={claim.headquarters || 'Matara Divisional Secretariat'}
              docType="podu_35a"
              docRef={claim.voucherNo || claim.refNumber}
              docTitle={`General 35A Overtime Voucher (${claim.claimMonth})`}
              subjectName={claim.employeeName}
              approvedByName={claim.payApprovedByName || claim.gen177ApprovedByName || claim.checkedByName || claim.employeeName}
              approvedByDesignation={claim.payApprovedByName ? 'Accountant' : 'Authorizing Officer'}
              summaryNote={`Net Payable Rs. ${fmtMoney(netPayable)}`}
              lang={lang === 'si' ? 'si' : 'en'}
              compact
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
