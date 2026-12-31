import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Building2,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  FileBarChart2,
  Globe,
  Landmark,
  LayoutDashboard,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AppLanguage,
  HallBookingType,
  HallPaymentMethod,
  HallReservationRecord,
  HallReservationStatus,
  HallSpec,
  HallTimeSlot,
  HallVisibility,
  StaffMember,
} from '../types';
import {
  createOfficialHallReservation,
  deleteHallReservationRecord,
  deleteHallSpec,
  findConflictingAvailabilitySlots,
  listStaffAvailabilitySlots,
  listStaffHallReservations,
  listStaffHalls,
  saveHallSpec,
  STANDARD_HALL_RATES,
  updateHallReservationWorkflow,
  verifyHallPaymentBySubjectOfficer,
} from '../services/hallReservationService';
import { ResolvedIdentity } from '../services/firestoreService';
import { StaffUpdatePayload } from './BranchAccessManager';
import { GovPayLogo } from './GovPayLogo';
import { t } from '../utils/i18n';
import { exportRowsToCsv } from '../services/digitalGovernanceService';

interface HallReservationDashboardProps {
  lang: AppLanguage;
  user: User;
  identity: ResolvedIdentity;
  staffMembers: StaffMember[];
  currentOfficerName: string;
  officeName: string;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
  onOpenPublicPortalTab?: () => void;
}

type HallDashboardTab =
  | 'dashboard'
  | 'halls'
  | 'reservations'
  | 'official'
  | 'reports'
  | 'access'
  | 'public_portal';

const SLOT_LABELS: Record<HallTimeSlot, { si: string; en: string; ta: string }> = {
  half_day_am: { si: 'පෙරවරු (08:30 - 12:30)', en: 'Half Day AM (08:30 - 12:30)', ta: 'முற்பகல் (08:30 - 12:30)' },
  half_day_pm: { si: 'පස්වරු (12:30 - 16:30)', en: 'Half Day PM (12:30 - 16:30)', ta: 'பிற்பகல் (12:30 - 16:30)' },
  full_day: { si: 'පූර්ණ දිනය (08:30 - 16:30)', en: 'Full Day (08:30 - 16:30)', ta: 'முழு நாள் (08:30 - 16:30)' },
};

const STATUS_META: Record<
  HallReservationStatus,
  { si: string; en: string; ta: string; badgeClass: string; calClass: string; dotColor: string }
> = {
  pending_approval: {
    si: 'අනුමැතිය අපේක්ෂිත',
    en: 'Pending Approval',
    ta: 'ஒப்புதல் நிலுவையில்',
    badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
    calClass: 'bg-amber-500 text-white',
    dotColor: 'bg-amber-500',
  },
  approved_awaiting_payment: {
    si: 'අනුමතයි (ගෙවීම් අපේක්ෂිත)',
    en: 'Approved (Payment Pending)',
    ta: 'அங்கீகரிப்பு (கட்டணம் நிலுவை)',
    badgeClass: 'bg-cyan-100 text-cyan-900 dark:bg-cyan-900/50 dark:text-cyan-200',
    calClass: 'bg-cyan-500 text-white',
    dotColor: 'bg-cyan-500',
  },
  slip_uploaded: {
    si: 'රිසිට්පත / GovPay යොමු කර ඇත',
    en: 'Slip / GovPay Uploaded',
    ta: 'ரசீது / GovPay பதிவேற்றம்',
    badgeClass: 'bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200',
    calClass: 'bg-blue-600 text-white',
    dotColor: 'bg-blue-600',
  },
  confirmed: {
    si: 'තහවුරු කරන ලදී',
    en: 'Confirmed',
    ta: 'உறுதிப்படுத்தப்பட்டது',
    badgeClass: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200',
    calClass: 'bg-emerald-600 text-white',
    dotColor: 'bg-emerald-600',
  },
  rejected: {
    si: 'ප්‍රතික්ෂේප කරන ලදී',
    en: 'Rejected',
    ta: 'நிராகரிக்கப்பட்டது',
    badgeClass: 'bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-200',
    calClass: 'bg-rose-500 text-white',
    dotColor: 'bg-rose-500',
  },
  cancelled: {
    si: 'අවලංගු කරන ලදී',
    en: 'Cancelled',
    ta: 'ரத்து செய்யப்பட்டது',
    badgeClass: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    calClass: 'bg-slate-500 text-white',
    dotColor: 'bg-slate-500',
  },
};

function formatLkr(amount: number): string {
  return Number(amount || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const HallReservationDashboard: React.FC<HallReservationDashboardProps> = ({
  lang,
  user,
  identity,
  staffMembers,
  currentOfficerName,
  officeName,
  onUpdateStaff,
  onOpenPublicPortalTab,
}) => {
  const [activeTab, setActiveTab] = useState<HallDashboardTab>('dashboard');
  const [halls, setHalls] = useState<HallSpec[]>([]);
  const [reservations, setReservations] = useState<HallReservationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const isExecutiveOrAdmin =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    identity.isExecutiveOversight ||
    ['divisional_secretary', 'assistant_ds', 'administrative_officer', 'district_secretary', 'district_admin'].includes(
      identity.effectiveRole || ''
    );
  const canManageHallInventory =
    isExecutiveOrAdmin ||
    Boolean(identity.staffProfile?.canManageHalls) ||
    Boolean(identity.staffProfile?.canManageOfficeOps) ||
    Boolean(identity.staffProfile?.canManageHallPayments);
  const isSubjectOfficerGlobal =
    identity.isSuperAdmin || Boolean(identity.staffProfile?.canManageHallPayments);
  const canCreateOfficialBooking =
    isExecutiveOrAdmin ||
    canManageHallInventory ||
    ['subject_officer', 'officer', 'section_head', 'branch_staff_officer'].includes(
      identity.effectiveRole || ''
    );

  const canVerifyPaymentForReservation = useCallback(
    (res: HallReservationRecord) => {
      if (isSubjectOfficerGlobal) return true;
      if (res.assignedOfficerUid && res.assignedOfficerUid === user.uid) return true;
      const hall = halls.find((h) => h.id === res.hallId);
      if (hall?.assignedOfficerUid && hall.assignedOfficerUid === user.uid) return true;
      return false;
    },
    [halls, isSubjectOfficerGlobal, user.uid]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hList, rList] = await Promise.all([
        listStaffHalls(identity.officeId, identity.isDistrictOversight, identity.districtId),
        listStaffHallReservations(identity.officeId, identity.isDistrictOversight, identity.districtId),
      ]);
      setHalls(hList);
      setReservations(rList);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load hall reservation data.',
      });
    } finally {
      setLoading(false);
    }
  }, [identity.districtId, identity.isDistrictOversight, identity.officeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [calHallFilter, setCalHallFilter] = useState<string>('all');
  const [inspectRes, setInspectRes] = useState<HallReservationRecord | null>(null);

  // Add/Edit Hall modal/form state
  const [showHallForm, setShowHallForm] = useState(false);
  const [editingHallId, setEditingHallId] = useState<string | undefined>(undefined);
  const [hallCode, setHallCode] = useState('');
  const [hallNameSi, setHallNameSi] = useState('');
  const [hallNameEn, setHallNameEn] = useState('');
  const [hallNameTa, setHallNameTa] = useState('');
  const [hallVisibility, setHallVisibility] = useState<HallVisibility>('public_and_official');
  const [hallCapacity, setHallCapacity] = useState('100');
  const [hallHalfDayRate, setHallHalfDayRate] = useState(String(STANDARD_HALL_RATES.halfDayRateLkr));
  const [hallFullDayRate, setHallFullDayRate] = useState(String(STANDARD_HALL_RATES.fullDayRateLkr));
  const [hallOvertimeRate, setHallOvertimeRate] = useState(String(STANDARD_HALL_RATES.overtimeHourlyLkr));
  const [hallHalfDayNoAcRate, setHallHalfDayNoAcRate] = useState(String(STANDARD_HALL_RATES.halfDayNoAcRateLkr));
  const [hallFullDayNoAcRate, setHallFullDayNoAcRate] = useState(String(STANDARD_HALL_RATES.fullDayNoAcRateLkr));
  const [hallOvertimeNoAcRate, setHallOvertimeNoAcRate] = useState(String(STANDARD_HALL_RATES.overtimeNoAcHourlyLkr));
  const [hallProjectorFee, setHallProjectorFee] = useState(String(STANDARD_HALL_RATES.projectorFeeLkr));
  const [hallOilLampFee, setHallOilLampFee] = useState(String(STANDARD_HALL_RATES.oilLampFeeLkr));
  const [hallWhiteboardFee, setHallWhiteboardFee] = useState(String(STANDARD_HALL_RATES.whiteboardFeeLkr));
  const [hallGovtDiscount, setHallGovtDiscount] = useState(String(STANDARD_HALL_RATES.govtDiscountPercent));
  const [hallDeposit, setHallDeposit] = useState(String(STANDARD_HALL_RATES.securityDepositLkr));
  const [hallLocationDesc, setHallLocationDesc] = useState('');
  const [hallFacilities, setHallFacilities] = useState('');
  const [hallBankInfo, setHallBankInfo] = useState('');
  const [hallGovPayCode, setHallGovPayCode] = useState('');
  const [hallOfficerUid, setHallOfficerUid] = useState('');
  const [hallIsActive, setHallIsActive] = useState(true);
  const [savingHall, setSavingHall] = useState(false);

  // Reservations filter & payment verification modal
  const [resSearch, setResSearch] = useState('');
  const [resStatusFilter, setResStatusFilter] = useState<string>('all');
  const [resTypeFilter, setResTypeFilter] = useState<string>('all');
  const [workflowNote, setWorkflowNote] = useState('');
  const [verifyPaidAmount, setVerifyPaidAmount] = useState('');
  const [verifyMethod, setVerifyMethod] = useState<HallPaymentMethod>('bank_slip');
  const [verifyGovPayRef, setVerifyGovPayRef] = useState('');
  const [verifyGovPayBank, setVerifyGovPayBank] = useState('');
  const [verifySlipRef, setVerifySlipRef] = useState('');
  const [verifyPayDate, setVerifyPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [verifyPublicNote, setVerifyPublicNote] = useState('');
  const [verifyInternalNote, setVerifyInternalNote] = useState('');
  const [processingRes, setProcessingRes] = useState(false);

  // Official reservation form
  const [offHallId, setOffHallId] = useState('');
  const [offStartDate, setOffStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [offEndDate, setOffEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [offTimeSlot, setOffTimeSlot] = useState<HallTimeSlot>('full_day');
  const [offAttendees, setOffAttendees] = useState('50');
  const [offEventTitle, setOffEventTitle] = useState('');
  const [offBranch, setOffBranch] = useState(identity.staffProfile?.staffDivision || 'Establishment');
  const [offOfficerName, setOffOfficerName] = useState(currentOfficerName);
  const [offPhone, setOffPhone] = useState('');
  const [offNotes, setOffNotes] = useState('');
  const [savingOfficial, setSavingOfficial] = useState(false);

  // Reports state
  const [repFrom, setRepFrom] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [repTo, setRepTo] = useState(() => {
    const d = new Date();
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
  });
  const [repHallId, setRepHallId] = useState('all');
  const [repType, setRepType] = useState('all');
  const [repStatus, setRepStatus] = useState('all');
  const [repPayMethod, setRepPayMethod] = useState('all');

  // Manage Access NIC search
  const [accessSearch, setAccessSearch] = useState('');
  const [updatingAccessUid, setUpdatingAccessUid] = useState<string | null>(null);

  const activeHalls = useMemo(() => halls.filter((h) => h.isActive), [halls]);

  useEffect(() => {
    if (!offHallId && activeHalls.length > 0) {
      setOffHallId(activeHalls[0].id);
    }
  }, [activeHalls, offHallId]);

  const metrics = useMemo(() => {
    const activeHallsCount = activeHalls.length;
    const pendingApproval = reservations.filter((r) => r.status === 'pending_approval').length;
    const awaitingPayment = reservations.filter((r) => r.status === 'approved_awaiting_payment').length;
    const slipsToVerify = reservations.filter((r) => r.status === 'slip_uploaded').length;
    const confirmed = reservations.filter((r) => r.status === 'confirmed').length;
    const collectedLkr = reservations.reduce((sum, r) => sum + (Number(r.paidAmountLkr) || 0), 0);
    return { activeHallsCount, pendingApproval, awaitingPayment, slipsToVerify, confirmed, collectedLkr };
  }, [activeHalls.length, reservations]);

  const actionQueue = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.status === 'pending_approval' ||
          r.status === 'slip_uploaded' ||
          r.status === 'approved_awaiting_payment'
      ),
    [reservations]
  );

  // Calendar grid generation
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, dayNum: d });
    }
    return cells;
  }, [calMonth]);

  const calendarVisibleReservations = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.status !== 'rejected' &&
          r.status !== 'cancelled' &&
          (calHallFilter === 'all' || r.hallId === calHallFilter)
      ),
    [calHallFilter, reservations]
  );

  const openInspectReservation = (res: HallReservationRecord) => {
    setInspectRes(res);
    setWorkflowNote(res.publicNote || '');
    setVerifyPaidAmount(String(res.submittedAmountLkr ?? res.totalBilledLkr ?? 0));
    setVerifyMethod(res.paymentMethod || 'bank_slip');
    setVerifyGovPayRef(res.govPayRef || '');
    setVerifyGovPayBank(res.govPayBank || '');
    setVerifySlipRef(res.slipRef || '');
    setVerifyPayDate(res.paymentDate || new Date().toISOString().slice(0, 10));
    setVerifyPublicNote(res.publicNote || '');
    setVerifyInternalNote(res.internalRemarks || '');
  };

  const publicPortalUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?view=citizen&tab=hall_reservation';
    return `${window.location.origin}/?view=citizen&tab=hall_reservation`;
  }, []);

  const handleCopyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(publicPortalUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const applyStandardRateCard = () => {
    setHallHalfDayRate(String(STANDARD_HALL_RATES.halfDayRateLkr));
    setHallFullDayRate(String(STANDARD_HALL_RATES.fullDayRateLkr));
    setHallOvertimeRate(String(STANDARD_HALL_RATES.overtimeHourlyLkr));
    setHallHalfDayNoAcRate(String(STANDARD_HALL_RATES.halfDayNoAcRateLkr));
    setHallFullDayNoAcRate(String(STANDARD_HALL_RATES.fullDayNoAcRateLkr));
    setHallOvertimeNoAcRate(String(STANDARD_HALL_RATES.overtimeNoAcHourlyLkr));
    setHallProjectorFee(String(STANDARD_HALL_RATES.projectorFeeLkr));
    setHallOilLampFee(String(STANDARD_HALL_RATES.oilLampFeeLkr));
    setHallWhiteboardFee(String(STANDARD_HALL_RATES.whiteboardFeeLkr));
    setHallDeposit(String(STANDARD_HALL_RATES.securityDepositLkr));
    setHallGovtDiscount(String(STANDARD_HALL_RATES.govtDiscountPercent));
  };

  const openNewHallForm = () => {
    setEditingHallId(undefined);
    setHallCode('');
    setHallNameSi('');
    setHallNameEn('');
    setHallNameTa('');
    setHallVisibility('public_and_official');
    setHallCapacity('150');
    applyStandardRateCard();
    setHallLocationDesc('');
    setHallFacilities('');
    setHallBankInfo('');
    setHallGovPayCode('');
    setHallOfficerUid('');
    setHallIsActive(true);
    setShowHallForm(true);
  };

  const openEditHallForm = (h: HallSpec) => {
    setEditingHallId(h.id);
    setHallCode(h.hallCode || '');
    setHallNameSi(h.nameSi || '');
    setHallNameEn(h.nameEn || '');
    setHallNameTa(h.nameTa || '');
    setHallVisibility(h.visibility);
    setHallCapacity(String(h.capacity));
    setHallHalfDayRate(String(h.halfDayRateLkr));
    setHallFullDayRate(String(h.fullDayRateLkr));
    setHallOvertimeRate(String(h.overtimeHourlyLkr));
    setHallHalfDayNoAcRate(String(h.halfDayNoAcRateLkr ?? STANDARD_HALL_RATES.halfDayNoAcRateLkr));
    setHallFullDayNoAcRate(String(h.fullDayNoAcRateLkr ?? STANDARD_HALL_RATES.fullDayNoAcRateLkr));
    setHallOvertimeNoAcRate(String(h.overtimeNoAcHourlyLkr ?? STANDARD_HALL_RATES.overtimeNoAcHourlyLkr));
    setHallProjectorFee(String(h.projectorFeeLkr ?? STANDARD_HALL_RATES.projectorFeeLkr));
    setHallOilLampFee(String(h.oilLampFeeLkr ?? STANDARD_HALL_RATES.oilLampFeeLkr));
    setHallWhiteboardFee(String(h.whiteboardFeeLkr ?? STANDARD_HALL_RATES.whiteboardFeeLkr));
    setHallGovtDiscount(String(h.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent));
    setHallDeposit(String(h.securityDepositLkr));
    setHallLocationDesc(h.locationDesc || '');
    setHallFacilities(h.facilities || '');
    setHallBankInfo(h.bankInstructions || '');
    setHallGovPayCode(h.govPayServiceCode || '');
    setHallOfficerUid(h.assignedOfficerUid || '');
    setHallIsActive(h.isActive);
    setShowHallForm(true);
  };

  const handleSaveHall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hallNameSi.trim() && !hallNameEn.trim()) return;
    setSavingHall(true);
    setFeedback(null);
    try {
      const assignedStaff = staffMembers.find((s) => s.uid === hallOfficerUid);
      await saveHallSpec(
        {
          id: editingHallId,
          hallCode,
          officeId: identity.officeId,
          districtId: identity.districtId,
          officeName,
          nameSi: hallNameSi || hallNameEn,
          nameEn: hallNameEn || hallNameSi,
          nameTa: hallNameTa,
          visibility: hallVisibility,
          capacity: Number(hallCapacity) || 50,
          halfDayRateLkr: Number(hallHalfDayRate) || 0,
          fullDayRateLkr: Number(hallFullDayRate) || 0,
          overtimeHourlyLkr: Number(hallOvertimeRate) || 0,
          securityDepositLkr: Number(hallDeposit) || 0,
          halfDayNoAcRateLkr: Number(hallHalfDayNoAcRate) || 0,
          fullDayNoAcRateLkr: Number(hallFullDayNoAcRate) || 0,
          overtimeNoAcHourlyLkr: Number(hallOvertimeNoAcRate) || 0,
          projectorFeeLkr: Number(hallProjectorFee) || 0,
          oilLampFeeLkr: Number(hallOilLampFee) || 0,
          whiteboardFeeLkr: Number(hallWhiteboardFee) || 0,
          govtDiscountPercent: Number(hallGovtDiscount) || 0,
          locationDesc: hallLocationDesc,
          facilities: hallFacilities,
          bankInstructions: hallBankInfo,
          govPayServiceCode: hallGovPayCode,
          assignedOfficerUid: hallOfficerUid || undefined,
          assignedOfficerName: assignedStaff?.displayName || undefined,
          isActive: hallIsActive,
        },
        { uid: user.uid, name: currentOfficerName }
      );
      setShowHallForm(false);
      setFeedback({
        type: 'ok',
        text: t(lang, 'ශාලා තොරතුරු සාර්ථකව සුරකින ලදී.', 'Hall details saved successfully.', 'மண்டப விவரம் சேமிக்கப்பட்டது.'),
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save hall.',
      });
    } finally {
      setSavingHall(false);
    }
  };

  const handleDeleteHall = async (hall: HallSpec) => {
    try {
      await deleteHallSpec(hall.id);
      setFeedback({
        type: 'ok',
        text: t(lang, 'ශාලාව මකා දමන ලදී.', 'Hall removed.', 'மண்டபம் நீக்கப்பட்டது.'),
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete hall.',
      });
    }
  };

  const officialConflicts = useMemo(() => {
    if (!offHallId || !offStartDate || !offEndDate) return [];
    const activeSlots = reservations.map((r) => ({
      id: r.slotId || r.id,
      hallId: r.hallId,
      officeId: r.officeId,
      districtId: r.districtId,
      startDate: r.startDate,
      endDate: r.endDate,
      timeSlot: r.timeSlot,
      bookingType: r.bookingType,
      status: r.status,
    }));
    return findConflictingAvailabilitySlots(activeSlots, offHallId, offStartDate, offEndDate, offTimeSlot);
  }, [offEndDate, offHallId, offStartDate, offTimeSlot, reservations]);

  const handleCreateOfficial = async (e: React.FormEvent) => {
    e.preventDefault();
    const hall = halls.find((h) => h.id === offHallId);
    if (!hall || !offEventTitle.trim() || !offOfficerName.trim()) return;
    setSavingOfficial(true);
    setFeedback(null);
    try {
      const refCode = await createOfficialHallReservation(
        {
          hall,
          startDate: offStartDate,
          endDate: offEndDate < offStartDate ? offStartDate : offEndDate,
          timeSlot: offTimeSlot,
          eventTitle: offEventTitle.trim(),
          organizingBranch: offBranch.trim() || 'Secretariat',
          responsibleOfficerName: offOfficerName.trim(),
          contactPhone: offPhone.trim() || 'Office',
          expectedAttendees: Number(offAttendees) || 20,
          purposeNotes: offNotes.trim(),
        },
        { uid: user.uid, name: currentOfficerName }
      );
      setOffEventTitle('');
      setOffNotes('');
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `නිල වෙන්කිරීම සාර්ථකව තහවුරු විය (${refCode}).`,
          `Official reservation confirmed (${refCode}).`,
          `அலுவலக முன்பதிவு உறுதிசெய்யப்பட்டது (${refCode}).`
        ),
      });
      await loadData();
      setActiveTab('dashboard');
    } catch (err) {
      const msg = err instanceof Error && err.message === 'CONFLICT_SLOT_TAKEN'
        ? t(lang, 'මෙම දිනය සහ වේලාව දැනටමත් වෙන්කර ඇත!', 'Selected date and time slot is already booked!', 'தேர்ந்தெடுக்கப்பட்ட தேதி மற்றும் நேரம் ஏற்கனவே முன்பதிவு செய்யப்பட்டுள்ளது!')
        : err instanceof Error
          ? err.message
          : 'Failed to create official reservation.';
      setFeedback({ type: 'err', text: msg });
    } finally {
      setSavingOfficial(false);
    }
  };

  const handleWorkflowAction = async (
    res: HallReservationRecord,
    action: 'approve_for_payment' | 'reject' | 'cancel'
  ) => {
    setProcessingRes(true);
    setFeedback(null);
    try {
      await updateHallReservationWorkflow(
        res.refCode,
        res.slotId,
        action,
        { uid: user.uid, name: currentOfficerName },
        { publicNote: workflowNote }
      );
      setInspectRes(null);
      setFeedback({
        type: 'ok',
        text: t(lang, 'වෙන්කිරීමේ තත්ත්වය යාවත්කාලීන කරන ලදී.', 'Reservation status updated.', 'முன்பதிவு நிலை புதுப்பிக்கப்பட்டது.'),
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setProcessingRes(false);
    }
  };

  const handlePaymentVerification = async (
    res: HallReservationRecord,
    action: 'confirm_payment' | 'return_payment'
  ) => {
    if (!canVerifyPaymentForReservation(res)) {
      setFeedback({
        type: 'err',
        text: t(
          lang,
          'ගෙවීම් පරීක්ෂාව සහ තහවුරු කිරීම අදාළ Subject Officer විසින් පමණක් සිදු කළ යුතුය.',
          'Payment verification is strictly restricted to the designated Hall Subject Officer.',
          'கட்டணச் சரிபார்ப்பு குறிப்பிட்ட Subject Officer ஆல் மட்டுமே செய்யப்பட வேண்டும்.'
        ),
      });
      return;
    }
    setProcessingRes(true);
    setFeedback(null);
    try {
      await verifyHallPaymentBySubjectOfficer(
        res.refCode,
        {
          action,
          slotId: res.slotId,
          paidAmountLkr: Number(verifyPaidAmount) || res.totalBilledLkr,
          paymentMethod: verifyMethod,
          govPayRef: verifyGovPayRef || undefined,
          govPayBank: verifyGovPayBank || undefined,
          slipRef: verifySlipRef || undefined,
          slipUrl: res.slipUrl,
          slipFileName: res.slipFileName,
          paymentDate: verifyPayDate,
          payerRemarks: res.payerRemarks,
          publicNote: verifyPublicNote,
          internalRemarks: verifyInternalNote,
        },
        { uid: user.uid, name: currentOfficerName }
      );
      setInspectRes(null);
      setFeedback({
        type: 'ok',
        text:
          action === 'confirm_payment'
            ? t(lang, 'ගෙවීම තහවුරු කර වෙන්කිරීම සම්පූර්ණ කරන ලදී!', 'Payment verified and reservation confirmed!', 'கட்டணம் உறுதிசெய்யப்பட்டு முன்பதிவு முடிந்தது!')
            : t(lang, 'නිවැරදි රිසිට්පතක් සඳහා අයදුම්කරු වෙත ආපසු යවන ලදී.', 'Returned for valid payment proof.', 'சரியான ரசீதுக்காக திருப்பி அனுப்பப்பட்டது.'),
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Payment verification failed.' });
    } finally {
      setProcessingRes(false);
    }
  };

  const filteredReservations = useMemo(() => {
    const q = resSearch.trim().toLowerCase();
    return reservations.filter((r) => {
      if (resStatusFilter !== 'all' && r.status !== resStatusFilter) return false;
      if (resTypeFilter !== 'all' && r.bookingType !== resTypeFilter) return false;
      if (!q) return true;
      return (
        r.refCode.toLowerCase().includes(q) ||
        r.hallName.toLowerCase().includes(q) ||
        r.eventTitle.toLowerCase().includes(q) ||
        r.applicantName.toLowerCase().includes(q) ||
        r.applicantNic.toLowerCase().includes(q) ||
        (r.govPayRef || '').toLowerCase().includes(q) ||
        (r.slipRef || '').toLowerCase().includes(q)
      );
    });
  }, [resSearch, resStatusFilter, resTypeFilter, reservations]);

  // Report filtered rows & KPIs
  const reportRows = useMemo(() => {
    return reservations.filter((r) => {
      if (repFrom && r.startDate < repFrom) return false;
      if (repTo && r.startDate > repTo) return false;
      if (repHallId !== 'all' && r.hallId !== repHallId) return false;
      if (repType !== 'all' && r.bookingType !== repType) return false;
      if (repStatus !== 'all' && r.status !== repStatus) return false;
      if (repPayMethod !== 'all' && (r.paymentMethod || '') !== repPayMethod) return false;
      return true;
    });
  }, [repFrom, repHallId, repPayMethod, repStatus, repTo, repType, reservations]);

  const reportSummary = useMemo(() => {
    const total = reportRows.length;
    const pubCount = reportRows.filter((r) => r.bookingType === 'public').length;
    const offCount = reportRows.filter((r) => r.bookingType === 'official').length;
    const confirmed = reportRows.filter((r) => r.status === 'confirmed').length;
    const billed = reportRows.reduce((s, r) => s + (Number(r.totalBilledLkr) || 0), 0);
    const paid = reportRows.reduce((s, r) => s + (Number(r.paidAmountLkr) || 0), 0);
    const outstanding = Math.max(0, billed - paid);
    return { total, pubCount, offCount, confirmed, billed, paid, outstanding };
  }, [reportRows]);

  const handleExportReportCsv = () => {
    const headers = [
      'Ref No',
      'Start Date',
      'End Date',
      'Time Slot',
      'Hall',
      'Type',
      'Applicant / Event',
      'NIC',
      'Phone',
      'Status',
      'Total Billed (LKR)',
      'Paid (LKR)',
      'Balance (LKR)',
      'Payment Method',
      'Payment Ref',
    ];
    const rows = reportRows.map((r) => [
      r.refCode,
      r.startDate,
      r.endDate,
      r.timeSlot,
      r.hallName,
      r.bookingType,
      `${r.applicantName} / ${r.eventTitle}`,
      r.applicantNic,
      r.applicantPhone,
      r.status,
      Number(r.totalBilledLkr || 0).toFixed(2),
      Number(r.paidAmountLkr || 0).toFixed(2),
      Math.max(0, Number(r.totalBilledLkr || 0) - Number(r.paidAmountLkr || 0)).toFixed(2),
      r.paymentMethod || (r.feeWaived ? 'waived' : '-'),
      r.govPayRef || r.slipRef || '-',
    ]);
    exportRowsToCsv(`hall-reservations-report-${repFrom}-to-${repTo}.csv`, headers, rows);
  };

  // Manage Access staff list (office-scoped)
  const filteredAccessStaff = useMemo(() => {
    const q = accessSearch.trim().toLowerCase();
    return staffMembers
      .filter((s) => s.status === 'active')
      .filter((s) => !identity.officeId || !s.officeId || s.officeId === identity.officeId || identity.isDistrictOversight)
      .filter((s) => {
        if (!q) return true;
        return (
          s.displayName.toLowerCase().includes(q) ||
          (s.nic || '').toLowerCase().includes(q) ||
          (s.designation || '').toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q)
        );
      });
  }, [accessSearch, identity.isDistrictOversight, identity.officeId, staffMembers]);

  const handleToggleStaffHallRole = async (
    staff: StaffMember,
    field: 'canManageHalls' | 'canManageHallPayments'
  ) => {
    if (!onUpdateStaff) return;
    setUpdatingAccessUid(staff.uid);
    setFeedback(null);
    try {
      await onUpdateStaff(staff.uid, { [field]: !Boolean(staff[field]) });
      setFeedback({
        type: 'ok',
        text: t(
          lang,
          `${staff.displayName} සඳහා ශාලා ප්‍රවේශ අවසරය යාවත්කාලීන කරන ලදී.`,
          `Updated hall reservation permission for ${staff.displayName}.`,
          `${staff.displayName} க்கான மண்டப அனுமதி புதுப்பிக்கப்பட்டது.`
        ),
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to update officer access.' });
    } finally {
      setUpdatingAccessUid(null);
    }
  };

  const tabItems: Array<{ id: HallDashboardTab; icon: React.ReactNode; label: string }> = [
    { id: 'dashboard', icon: <LayoutDashboard className="w-5 h-5" />, label: t(lang, 'පුවරුව', 'Dashboard', 'முகப்பு') },
    { id: 'halls', icon: <Building2 className="w-5 h-5" />, label: t(lang, 'ශාලා සහ විස්තර', 'Halls & Specs', 'மண்டபங்கள்') },
    { id: 'reservations', icon: <CalendarIcon className="w-5 h-5" />, label: t(lang, 'වෙන්කිරීම්', 'Reservations', 'முன்பதிவுகள்') },
    { id: 'official', icon: <CalendarPlus className="w-5 h-5" />, label: t(lang, 'නිල වෙන්කිරීම', 'Official Reservation', 'அலுவலக முன்பதிவு') },
    { id: 'reports', icon: <FileBarChart2 className="w-5 h-5" />, label: t(lang, 'වාර්තා', 'Reports', 'அறிக்கைகள்') },
    { id: 'access', icon: <ShieldCheck className="w-5 h-5" />, label: t(lang, 'ප්‍රවේශ පාලනය', 'Manage Access', 'அணுகல்') },
    { id: 'public_portal', icon: <Globe className="w-5 h-5" />, label: t(lang, 'මහජන පෝටලය', 'Public Portal', 'பொது தளம்') },
  ];

  const roleBadgeLabel = useMemo(() => {
    if (isSubjectOfficerGlobal && isExecutiveOrAdmin) {
      return t(lang, 'පරිපාලක සහ ගෙවීම් Subject Officer', 'Admin & Payment Subject Officer', 'நிர்வாகம் & கட்டண அதிகாரி');
    }
    if (isSubjectOfficerGlobal) {
      return t(lang, 'Subject Officer (ගෙවීම් හා රිසිට්පත් පරීක්ෂාව)', 'Subject Officer (Payments & Verification)', 'Subject Officer (கட்டணச் சரிபார்ப்பு)');
    }
    return t(lang, 'පරිපාලක (දින දර්ශනය, ශාලා සහ නිල වෙන්කිරීම්)', 'Admin (Calendar, Halls & Official Reservations)', 'நிர்வாகம் (நாட்காட்டி, மண்டபங்கள்)');
  }, [isExecutiveOrAdmin, isSubjectOfficerGlobal, lang]);

  return (
    <div className="space-y-5">
      {/* Top Horizontal Icon Tab Strip */}
      <div className="glass-surface rounded-2xl p-2.5 flex items-center gap-2 overflow-x-auto no-print">
        {tabItems.map((tab) => {
          const isAct = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl min-w-[96px] text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                isAct
                  ? 'bg-teal-600 text-white shadow-md'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Hero Header Banner matching reference */}
      <div className="rounded-2xl bg-gradient-to-r from-teal-800 via-teal-600 to-cyan-600 p-5 sm:p-6 text-white shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2.5 tracking-tight">
            <Building2 className="w-6 h-6 shrink-0" />
            <span>{t(lang, 'ශාලා වෙන්කිරීමේ කළමනාකරණය', 'Hall Reservation Management', 'மண்டப முன்பதிவு மேலாண்மை')}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-teal-50">
            <span className="font-semibold">{officeName}</span>
            <span className="opacity-70">|</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-0.5 font-semibold">
              {roleBadgeLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (onOpenPublicPortalTab) {
                onOpenPublicPortalTab();
              } else {
                setActiveTab('public_portal');
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-white text-slate-900 hover:bg-teal-50 px-4 py-2 text-xs sm:text-sm font-bold shadow cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'මහජන වෙන්කිරීමේ පිටුව', 'Public Reservation Page', 'பொது முன்பதிவு பக்கம்')}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyPublicLink()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/10 hover:bg-white/20 text-white px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Copy className="w-4 h-4 shrink-0" />
            <span>
              {copiedLink
                ? t(lang, 'පිටපත් කළා!', 'Copied!', 'நகலெடுக்கப்பட்டது!')
                : t(lang, 'පොදු සබැඳිය පිටපත් කරන්න', 'Copy Public Link', 'இணைப்பை நகலெடு')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            aria-label="Refresh"
            className="inline-flex items-center justify-center rounded-xl border border-white/40 bg-white/10 hover:bg-white/20 p-2 text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm font-medium flex items-center justify-between no-print ${
            feedback.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
              : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: DASHBOARD (KPIs + Live Calendar + Action Queue) */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              { label: t(lang, 'සක්‍රීය ශාලා', 'ACTIVE HALLS', 'செயலில் உள்ள மண்டபங்கள்'), val: String(metrics.activeHallsCount), cls: 'text-blue-600 dark:text-blue-400' },
              { label: t(lang, 'අනුමැතියට ඇති', 'PENDING APPROVAL', 'ஒப்புதல் நிலுவை'), val: String(metrics.pendingApproval), cls: 'text-amber-600 dark:text-amber-400' },
              { label: t(lang, 'ගෙවීම් අපේක්ෂිත', 'AWAITING PAYMENT', 'கட்டணம் நிலுவை'), val: String(metrics.awaitingPayment), cls: 'text-cyan-600 dark:text-cyan-400' },
              { label: t(lang, 'පරීක්ෂාවට ඇති රිසිට්පත්', 'SLIPS / GOVPAY TO VERIFY', 'சரிபார்க்க வேண்டியவை'), val: String(metrics.slipsToVerify), cls: 'text-violet-600 dark:text-violet-400' },
              { label: t(lang, 'තහවුරු කළ', 'CONFIRMED', 'உறுதிப்படுத்தப்பட்டது'), val: String(metrics.confirmed), cls: 'text-emerald-600 dark:text-emerald-400' },
              { label: t(lang, 'මුළු ආදායම (රු.)', 'COLLECTED (LKR)', 'வசூலிக்கப்பட்டது (LKR)'), val: formatLkr(metrics.collectedLkr), cls: 'text-emerald-600 dark:text-emerald-400' },
            ].map((kpi) => (
              <div key={kpi.label} className="glass-surface rounded-2xl p-4 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </p>
                <p className={`mt-1.5 text-2xl font-extrabold font-mono-tabular ${kpi.cls}`}>{kpi.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Live Calendar (Public + Official + Internal Halls) */}
            <div className="xl:col-span-8 glass-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-teal-600" />
                  <span>{t(lang, 'ශාලා ලබාගැනීමේ සහ වෙන්කිරීම් දින දර්ශනය', 'Hall Availability & Reservation Calendar', 'மண்டப கிடைக்கும் தன்மை & முன்பதிவு நாட்காட்டி')}</span>
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={calHallFilter}
                    onChange={(e) => setCalHallFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="all">{t(lang, 'සියලුම ශාලා (Public + Internal)', 'All Halls (Public + Internal)', 'அனைத்து மண்டபங்களும்')}</option>
                    {halls.map((h) => (
                      <option key={h.id} value={h.id}>
                        {lang === 'si' ? h.nameSi : lang === 'ta' ? h.nameTa || h.nameEn : h.nameEn}
                      </option>
                    ))}
                  </select>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-bold min-w-[130px] text-center text-slate-900 dark:text-white">
                      {calMonth.toLocaleString(lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-amber-500 inline-block" />
                  {t(lang, 'අනුමැතිය අපේක්ෂිත', 'Pending Approval', 'ஒப்புதல் நிலுவை')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-cyan-500 inline-block" />
                  {t(lang, 'අනුමතයි (ගෙවීම් අපේක්ෂිත)', 'Approved (Payment Pending)', 'கட்டணம் நிலுவை')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-blue-600 inline-block" />
                  {t(lang, 'රිසිට් / GovPay ඉදිරිපත් කර ඇත', 'Slip / GovPay Uploaded', 'ரசீது பதிவேற்றம்')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
                  {t(lang, 'තහවුරුයි (මහජන)', 'Confirmed (Public)', 'உறுதி (பொது)')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-slate-900 dark:bg-slate-200 inline-block" />
                  {t(lang, 'නිල වෙන්කිරීම (Official)', 'Official Reservation', 'அலுவலக முன்பதிவு')}
                </span>
              </div>

              {/* Day headers */}
              <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {calendarDays.map((cell, idx) => {
                  if (!cell.dateStr) {
                    return <div key={`empty-${idx}`} className="min-h-[76px] rounded-xl bg-slate-50/40 dark:bg-slate-900/20" />;
                  }
                  const dayBookings = calendarVisibleReservations.filter(
                    (r) => r.startDate <= cell.dateStr! && cell.dateStr! <= r.endDate
                  );
                  return (
                    <div
                      key={cell.dateStr}
                      className="min-h-[78px] rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/50 p-1.5 flex flex-col gap-1"
                    >
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{cell.dayNum}</span>
                      <div className="space-y-1 overflow-y-auto max-h-[60px]">
                        {dayBookings.map((b) => {
                          const cls =
                            b.bookingType === 'official'
                              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                              : STATUS_META[b.status].calClass;
                          return (
                            <button
                              key={`${cell.dateStr}-${b.refCode}`}
                              type="button"
                              onClick={() => openInspectReservation(b)}
                              title={`${b.hallName} — ${b.eventTitle}`}
                              className={`w-full text-left rounded-md px-1.5 py-0.5 text-[10px] font-semibold truncate cursor-pointer ${cls}`}
                            >
                              {b.bookingType === 'official' ? '★ ' : ''}
                              {b.hallName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action Queue */}
            <div className="xl:col-span-4 glass-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{t(lang, 'ක්‍රියාමාර්ග පෝලිම (Action Queue)', 'Action Queue', 'செயல்பாட்டு வரிசை')}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('reservations')}
                  className="rounded-lg border border-sky-400 px-3 py-1 text-xs font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 cursor-pointer"
                >
                  {t(lang, 'සියල්ල බලන්න', 'View All', 'அனைத்தையும் பார்')}
                </button>
              </div>

              {actionQueue.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t(lang, 'තවම පරීක්ෂාවට ඇති වෙන්කිරීම් නොමැත.', 'No bookings pending action.', 'செயல்பாட்டுக்கான முன்பதிவுகள் இல்லை.')}
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                  {actionQueue.map((item) => (
                    <button
                      key={item.refCode}
                      type="button"
                      onClick={() => openInspectReservation(item)}
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 p-3 hover:border-teal-500 transition space-y-1 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
                          {item.refCode}
                        </span>
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${STATUS_META[item.status].badgeClass}`}>
                          {STATUS_META[item.status][lang]}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.hallName}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {item.startDate} · {item.applicantName}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HALLS & SPECS */}
      {activeTab === 'halls' && (
        <div className="glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {t(lang, 'ශ්‍රවණාගාර හා රැස්වීම් ශාලා ලේඛනය', 'Auditoriums & Conference Halls Directory', 'மண்டபங்கள் & மாநாட்டு அறைகள்')}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t(
                  lang,
                  'Public & Official ශාලා මහජන පෝටලයේ පෙන්වන අතර Internal Only ශාලා අභ්‍යන්තර නිල කටයුතු සඳහා පමණක් වේ.',
                  'Public & Official halls appear on the Public Portal; Internal Only halls are reserved for internal government meetings.',
                  'Public & Official மண்டபங்கள் பொது தளத்திலும் Internal Only மண்டபங்கள் அலுவலகக் கூட்டங்களுக்கும் காட்டப்படும்.'
                )}
              </p>
            </div>
            {canManageHallInventory && (
              <button
                type="button"
                onClick={openNewHallForm}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t(lang, 'නව ශාලාවක් එක් කරන්න', 'Add New Hall', 'புதிய மண்டபம் சேர்')}</span>
              </button>
            )}
          </div>

          {showHallForm && (
            <form onSubmit={handleSaveHall} className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-white/90 dark:bg-slate-900/80 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingHallId
                    ? t(lang, 'ශාලා විස්තර සංස්කරණය', 'Edit Hall Details', 'மண்டப விவரங்களைத் திருத்து')
                    : t(lang, 'නව ශාලාවක් ලියාපදිංචි කරන්න', 'Register New Hall / Auditorium', 'புதிய மண்டபத்தைப் பதிவுசெய்')}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={applyStandardRateCard}
                    className="rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 px-3 py-1 text-[11px] font-bold text-teal-800 dark:text-teal-200 hover:bg-teal-100 cursor-pointer"
                  >
                    {t(lang, 'සම්මත ගාස්තු යොදන්න', 'Apply Standard Rate Card', 'நிலையான கட்டணத்தை இடு')}
                  </button>
                  <button type="button" onClick={() => setShowHallForm(false)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ශාලාවේ නම (සිංහල) *', 'Hall Name (Sinhala) *', 'மண்டபப் பெயர் (சிங்களம்) *')}
                  <input
                    type="text"
                    required
                    value={hallNameSi}
                    onChange={(e) => setHallNameSi(e.target.value)}
                    placeholder="ප්‍රධාන ශ්‍රවණාගාරය"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ශාලාවේ නම (English) *', 'Hall Name (English) *', 'மண்டபப் பெயர் (ஆங்கிலம்) *')}
                  <input
                    type="text"
                    required
                    value={hallNameEn}
                    onChange={(e) => setHallNameEn(e.target.value)}
                    placeholder="Main Auditorium"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ශාලාවේ නම (தமிழ்)', 'Hall Name (Tamil)', 'மண்டபப் பெயர் (தமிழ்)')}
                  <input
                    type="text"
                    value={hallNameTa}
                    onChange={(e) => setHallNameTa(e.target.value)}
                    placeholder="பிரதான கேட்போர் கூடம்"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'දෘශ්‍යතාව (Visibility)', 'Visibility', 'பார்வை நிலை')}
                  <select
                    value={hallVisibility}
                    onChange={(e) => setHallVisibility(e.target.value as HallVisibility)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="public_and_official">
                      {t(lang, 'මහජන සහ නිල (Public & Official)', 'Public & Official', 'பொது & அலுவலகம்')}
                    </option>
                    <option value="internal_only">
                      {t(lang, 'අභ්‍යන්තර කටයුතු පමණි (Internal Only)', 'Internal Only', 'அலுவலகத்திற்கு மட்டும்')}
                    </option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ආසන ධාරිතාව (Capacity) *', 'Seating Capacity *', 'இருக்கை கொள்ளளவு *')}
                  <input
                    type="number"
                    min={1}
                    required
                    value={hallCapacity}
                    onChange={(e) => setHallCapacity(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ශාලා කේතය', 'Hall Code', 'மண்டபக் குறியீடு')}
                  <input
                    type="text"
                    value={hallCode}
                    onChange={(e) => setHallCode(e.target.value)}
                    placeholder="AUD-01"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'වගකිවයුතු Subject Officer', 'Assigned Subject Officer', 'பொறுப்பு அதிகாரி')}
                  <select
                    value={hallOfficerUid}
                    onChange={(e) => setHallOfficerUid(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">{t(lang, '-- ඕනෑම බලයලත් Subject Officer --', '-- Any Hall Subject Officer --', '-- எந்தவொரு அதிகாரி --')}</option>
                    {staffMembers
                      .filter((s) => s.status === 'active')
                      .map((s) => (
                        <option key={s.uid} value={s.uid}>
                          {s.displayName} ({s.nic || s.designation})
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-950/40 p-3 space-y-3">
                <p className="text-[11px] font-extrabold text-teal-700 dark:text-teal-300 uppercase tracking-wide">
                  {t(lang, 'වායුසමීකරණ (A/C) සහිත ගාස්තු', 'A/C Hall Rates (LKR)', 'குளிரூட்டப்பட்ட (A/C) கட்டணங்கள்')}
                </p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'A/C පැය 4 (අර්ධ දින)', 'A/C Half-Day 4h (LKR)', 'A/C 4 மணி (LKR)')}
                    <input
                      type="number"
                      min={0}
                      required
                      value={hallHalfDayRate}
                      onChange={(e) => setHallHalfDayRate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'A/C පැය 8 (පූර්ණ දින)', 'A/C Full-Day 8h (LKR)', 'A/C 8 மணி (LKR)')}
                    <input
                      type="number"
                      min={0}
                      required
                      value={hallFullDayRate}
                      onChange={(e) => setHallFullDayRate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'A/C අමතර පැයකට', 'A/C Extra / Hr (LKR)', 'A/C மேலதிக மணி')}
                    <input
                      type="number"
                      min={0}
                      value={hallOvertimeRate}
                      onChange={(e) => setHallOvertimeRate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'ආපසු ගෙවන තැන්පතුව', 'Refundable Deposit (LKR)', 'பாதுகாப்பு வைப்பு (LKR)')}
                    <input
                      type="number"
                      min={0}
                      value={hallDeposit}
                      onChange={(e) => setHallDeposit(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <p className="text-[11px] font-extrabold text-slate-600 dark:text-slate-400 uppercase tracking-wide pt-1">
                  {t(lang, 'වායුසමීකරණ රහිත (Non-A/C) සහ උපකරණ ගාස්තු', 'Non-A/C Rates, Equipment & Govt Discount', 'Non-A/C, உபகரண & அரசு தள்ளுபடி')}
                </p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'Non-A/C පැය 4', 'Non-A/C Half-Day 4h', 'Non-A/C 4 மணி')}
                    <input
                      type="number"
                      min={0}
                      value={hallHalfDayNoAcRate}
                      onChange={(e) => setHallHalfDayNoAcRate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'Non-A/C පැය 8', 'Non-A/C Full-Day 8h', 'Non-A/C 8 மணி')}
                    <input
                      type="number"
                      min={0}
                      value={hallFullDayNoAcRate}
                      onChange={(e) => setHallFullDayNoAcRate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'Non-A/C අමතර පැය', 'Non-A/C Extra / Hr', 'Non-A/C மேலதிக மணி')}
                    <input
                      type="number"
                      min={0}
                      value={hallOvertimeNoAcRate}
                      onChange={(e) => setHallOvertimeNoAcRate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'රාජ්‍ය ආයතන වට්ටම (%)', 'Govt Discount (%)', 'அரசு தள்ளுபடி (%)')}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hallGovtDiscount}
                      onChange={(e) => setHallGovtDiscount(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'Projector ගාස්තුව (රු.)', 'Projector Fee (LKR)', 'Projector கட்டணம்')}
                    <input
                      type="number"
                      min={0}
                      value={hallProjectorFee}
                      onChange={(e) => setHallProjectorFee(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'පොල් තෙල් පහන (රු.)', 'Oil Lamp Fee (LKR)', 'குத்துவிளக்கு கட்டணம்')}
                    <input
                      type="number"
                      min={0}
                      value={hallOilLampFee}
                      onChange={(e) => setHallOilLampFee(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'Whiteboard ගාස්තුව (රු.)', 'Whiteboard Fee (LKR)', 'Whiteboard கட்டணம்')}
                    <input
                      type="number"
                      min={0}
                      value={hallWhiteboardFee}
                      onChange={(e) => setHallWhiteboardFee(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'පහසුකම් (A/C, ශබ්ද විකාශන, Projector ආදිය)', 'Facilities (A/C, Sound System, Projector, etc.)', 'வசதிகள் (A/C, ஒலி அமைப்பு, Projector)')}
                  <input
                    type="text"
                    value={hallFacilities}
                    onChange={(e) => setHallFacilities(e.target.value)}
                    placeholder="Central A/C, Podium, LED Screen, Sound System, Parking"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'GovPay සේවා කේතය / යොමු විස්තරය', 'GovPay Service Code / Payment Ref Note', 'GovPay சேவை குறியீடு')}
                  <input
                    type="text"
                    value={hallGovPayCode}
                    onChange={(e) => setHallGovPayCode(e.target.value)}
                    placeholder="DS-HALL-FEE / GovPay -> Divisional Secretariat -> Hall Rent"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'බැංකු ගිණුම් හා ගෙවීම් උපදෙස්', 'Bank Account & Payment Instructions', 'வங்கி கணக்கு & கட்டண விபரம்')}
                  <textarea
                    rows={2}
                    value={hallBankInfo}
                    onChange={(e) => setHallBankInfo(e.target.value)}
                    placeholder="Bank of Ceylon - Acc No: XXXXXXXX (Pay via GovPay Online or upload deposit slip)"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ස්ථානය / මහල', 'Location / Floor', 'இடம் / மாடி')}
                  <input
                    type="text"
                    value={hallLocationDesc}
                    onChange={(e) => setHallLocationDesc(e.target.value)}
                    placeholder="2nd Floor, New Administration Wing"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hallIsActive}
                    onChange={(e) => setHallIsActive(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  <span>{t(lang, 'සක්‍රීය ශාලාවකි (වෙන්කිරීම් සඳහා විවෘතයි)', 'Active (Available for booking)', 'செயலில் (முன்பதிவுக்கு திறந்தது)')}</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHallForm(false)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingHall}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-5 py-2 text-xs font-bold shadow disabled:opacity-60 cursor-pointer"
                  >
                    {savingHall
                      ? t(lang, 'සුරකිමින්...', 'Saving...', 'சேமிக்கிறது...')
                      : t(lang, 'ශාලාව සුරකින්න', 'Save Hall', 'மண்டபத்தை சேமி')}
                  </button>
                </div>
              </div>
            </form>
          )}

          {halls.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-14 text-center space-y-2">
              <Building2 className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {t(lang, 'තවම ශාලා ලියාපදිංචි කර නොමැත.', 'No halls registered yet for this office.', 'இன்னும் மண்டபங்கள் பதிவு செய்யப்படவில்லை.')}
              </p>
              <p className="text-xs text-slate-500">
                {t(
                  lang,
                  'නිල හෝ මහජන වෙන්කිරීම් ආරම්භ කිරීමට ඉහත "නව ශාලාවක් එක් කරන්න" ක්ලික් කරන්න.',
                  'Click "Add New Hall" above to register your auditoriums and meeting rooms.',
                  'மண்டபங்களைச் சேர்க்க மேலுள்ள பொத்தானை அழுத்தவும்.'
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {halls.map((h) => (
                <div
                  key={h.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            h.visibility === 'public_and_official'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                              : 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {h.visibility === 'public_and_official'
                            ? t(lang, 'මහජන + නිල', 'Public & Official', 'பொது + அலுவலகம்')
                            : t(lang, 'අභ්‍යන්තර පමණි', 'Internal Only', 'அலுவலகம் மட்டும்')}
                        </span>
                        {!h.isActive && (
                          <span className="rounded-md bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold">
                            {t(lang, 'අක්‍රීයයි', 'Inactive', 'செயலற்றது')}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white">
                        {lang === 'si' ? h.nameSi : lang === 'ta' ? h.nameTa || h.nameEn : h.nameEn}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {h.hallCode ? `${h.hallCode} · ` : ''}
                        {t(lang, `ආසන ${h.capacity}`, `Capacity: ${h.capacity}`, `இருக்கைகள்: ${h.capacity}`)}
                        {h.locationDesc ? ` · ${h.locationDesc}` : ''}
                      </p>
                    </div>
                    {canManageHallInventory && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditHallForm(h)}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {isExecutiveOrAdmin && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteHall(h)}
                            className="rounded-lg border border-rose-200 dark:border-rose-800 p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5 text-xs space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <p className="text-[10px] text-slate-500">{t(lang, 'A/C පැය 4 / 8', 'A/C 4h / 8h', 'A/C 4h / 8h')}</p>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {formatLkr(h.halfDayRateLkr)} / {formatLkr(h.fullDayRateLkr)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">{t(lang, 'Non-A/C පැය 4 / 8', 'Non-A/C 4h / 8h', 'Non-A/C 4h / 8h')}</p>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {formatLkr(h.halfDayNoAcRateLkr ?? STANDARD_HALL_RATES.halfDayNoAcRateLkr)} / {formatLkr(h.fullDayNoAcRateLkr ?? STANDARD_HALL_RATES.fullDayNoAcRateLkr)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">{t(lang, 'තැන්පතුව', 'Deposit', 'வைப்பு')}</p>
                        <p className="font-bold text-slate-900 dark:text-white">LKR {formatLkr(h.securityDepositLkr)}</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-slate-200/70 dark:border-slate-700/60 pt-1.5">
                      {t(lang, 'අමතර පැය:', 'Extra/hr:', 'மேலதிக மணி:')} A/C Rs.{formatLkr(h.overtimeHourlyLkr)} · Non-A/C Rs.{formatLkr(h.overtimeNoAcHourlyLkr ?? STANDARD_HALL_RATES.overtimeNoAcHourlyLkr)} · Projector Rs.{formatLkr(h.projectorFeeLkr ?? STANDARD_HALL_RATES.projectorFeeLkr)} · {t(lang, 'පහන', 'Oil Lamp', 'விளக்கு')} Rs.{formatLkr(h.oilLampFeeLkr ?? STANDARD_HALL_RATES.oilLampFeeLkr)} · Whiteboard Rs.{formatLkr(h.whiteboardFeeLkr ?? STANDARD_HALL_RATES.whiteboardFeeLkr)} · {t(lang, 'රාජ්‍ය ආයතන', 'Govt', 'அரசு')} {h.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% {t(lang, 'වට්ටම', 'off', 'தள்ளுபடி')}
                    </p>
                  </div>

                  {h.facilities && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>{t(lang, 'පහසුකම්:', 'Facilities:', 'வசதிகள்:')}</strong> {h.facilities}
                    </p>
                  )}
                  {h.assignedOfficerName && (
                    <p className="text-xs text-teal-700 dark:text-teal-300 font-semibold">
                      {t(lang, 'වගකිවයුතු Subject Officer:', 'Subject Officer:', 'பொறுப்பு அதிகாரி:')} {h.assignedOfficerName}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RESERVATIONS & SLIP/GOVPAY VERIFICATION */}
      {activeTab === 'reservations' && (
        <div className="glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {t(lang, 'සියලුම ශාලා වෙන්කිරීම් සහ ගෙවීම් පරීක්ෂාව', 'All Hall Reservations & Payment Verification', 'அனைத்து முன்பதிவுகள் & கட்டணச் சரிபார்ப்பு')}
              </h2>
              <p className="text-xs text-amber-700 dark:text-amber-300 font-semibold flex items-center gap-1.5 mt-0.5">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t(
                    lang,
                    'ගෙවීම් රිසිට්පත් / GovPay පරීක්ෂා කිරීම සහ තහවුරු කිරීම අදාළ Subject Officer විසින් පමණක් සිදු කෙරේ.',
                    'Checking payment receipts / GovPay references and confirming payments is restricted exclusively to the Subject Officer.',
                    'கட்டண ரசீதுகள் / GovPay சரிபார்ப்பு Subject Officer ஆல் மட்டுமே செய்யப்படும்.'
                  )}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={resSearch}
                  onChange={(e) => setResSearch(e.target.value)}
                  placeholder={t(lang, 'Ref / නම / GovPay සොයන්න...', 'Search Ref / Applicant / GovPay...', 'தேடுக...')}
                  className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <select
                value={resTypeFilter}
                onChange={(e) => setResTypeFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="all">{t(lang, 'සියලුම වර්ග', 'All Types', 'அனைத்து வகை')}</option>
                <option value="public">{t(lang, 'මහජන (Public)', 'Public', 'பொது')}</option>
                <option value="official">{t(lang, 'නිල (Official)', 'Official', 'அலுவலகம்')}</option>
              </select>
              <select
                value={resStatusFilter}
                onChange={(e) => setResStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="all">{t(lang, 'සියලුම තත්ත්ව', 'All Statuses', 'அனைத்து நிலை')}</option>
                <option value="pending_approval">{STATUS_META.pending_approval[lang]}</option>
                <option value="approved_awaiting_payment">{STATUS_META.approved_awaiting_payment[lang]}</option>
                <option value="slip_uploaded">{STATUS_META.slip_uploaded[lang]}</option>
                <option value="confirmed">{STATUS_META.confirmed[lang]}</option>
                <option value="rejected">{STATUS_META.rejected[lang]}</option>
                <option value="cancelled">{STATUS_META.cancelled[lang]}</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-3 font-bold">{t(lang, 'යොමු අංකය', 'Ref No', 'குறிப்பு எண்')}</th>
                  <th className="py-2.5 px-3 font-bold">{t(lang, 'දිනය / වේලාව', 'Date / Slot', 'தேதி / நேரம்')}</th>
                  <th className="py-2.5 px-3 font-bold">{t(lang, 'ශාලාව', 'Hall', 'மண்டபம்')}</th>
                  <th className="py-2.5 px-3 font-bold">{t(lang, 'අයදුම්කරු / වැඩසටහන', 'Applicant / Event', 'விண்ணப்பதாரர் / நிகழ்வு')}</th>
                  <th className="py-2.5 px-3 font-bold">{t(lang, 'ගාස්තු / ගෙවීම්', 'Fee / Payment', 'கட்டணம்')}</th>
                  <th className="py-2.5 px-3 font-bold">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                  <th className="py-2.5 px-3 font-bold text-right">{t(lang, 'ක්‍රියා', 'Action', 'செயல்')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReservations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      {t(lang, 'වෙන්කිරීම් හමු නොවීය.', 'No reservations match your filter.', 'முன்பதிவுகள் இல்லை.')}
                    </td>
                  </tr>
                ) : (
                  filteredReservations.map((r) => (
                    <tr key={r.refCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-mono font-bold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                        {r.refCode}
                        <span className="block text-[10px] font-sans font-semibold text-slate-500">
                          {r.bookingType === 'official' ? 'Official' : 'Public'}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {r.startDate}
                          {r.endDate !== r.startDate ? ` → ${r.endDate}` : ''}
                        </span>
                        <span className="block text-[10px] text-slate-500">{SLOT_LABELS[r.timeSlot][lang]}</span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-200">{r.hallName}</td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-900 dark:text-white">{r.applicantName}</p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[220px]">
                          {r.eventTitle} · {r.applicantPhone}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {r.feeWaived ? (
                          <span className="text-[11px] font-bold text-slate-500">
                            {t(lang, 'ගාස්තු නිදහස් (නිල)', 'Fee Waived (Official)', 'கட்டணம் விலக்கு')}
                          </span>
                        ) : (
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">
                              LKR {formatLkr(r.totalBilledLkr)}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {r.paymentMethod === 'govpay'
                                ? `GovPay: ${r.govPayRef || '-'}`
                                : r.paymentMethod === 'bank_slip'
                                  ? `Bank Slip: ${r.slipRef || '-'}`
                                  : `Paid: LKR ${formatLkr(r.paidAmountLkr)}`}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${STATUS_META[r.status].badgeClass}`}>
                          {STATUS_META[r.status][lang]}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openInspectReservation(r)}
                          className="rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          {t(lang, 'පරීක්ෂා කරන්න', 'Manage', 'நிர்வகி')}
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

      {/* TAB 4: OFFICIAL RESERVATION */}
      {activeTab === 'official' && (
        <form onSubmit={handleCreateOfficial} className="glass-surface rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Landmark className="w-5 h-5 text-teal-600" />
              <span>{t(lang, 'අභ්‍යන්තර නිල වෙන්කිරීමක් සාදන්න', 'Create Internal Official Reservation', 'அலுவலக உள் முன்பதிவு உருவாக்குக')}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {t(
                lang,
                'කාර්යාලීය රැස්වීම්, වැඩමුළු හා රජයේ වැඩසටහන් සඳහා ශාලා වෙන්කරන්න (ස්වයංක්‍රීයව තහවුරු වේ · ගාස්තු අය නොකෙරේ).',
                'Reserve a hall directly for official government meetings, workshops, or events (auto-confirmed, fee waived).',
                'அலுவலகக் கூட்டங்கள், பயிற்சிகள் மற்றும் அரசு நிகழ்ச்சிகளுக்கு மண்டபத்தை முன்பதிவு செய்க (கட்டணம் இல்லை).'
              )}
            </p>
          </div>

          {!canCreateOfficialBooking ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              {t(lang, 'නිල වෙන්කිරීම් සිදු කිරීමට අවසර නොමැත.', 'You do not have permission to create official reservations.', 'அனுமதி இல்லை.')}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ශාලාව තෝරන්න *', 'Select Hall *', 'மண்டபத்தைத் தேர்ந்தெடுக்கவும் *')}
                  <select
                    required
                    value={offHallId}
                    onChange={(e) => setOffHallId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  >
                    {activeHalls.length === 0 ? (
                      <option value="">
                        {t(lang, 'සක්‍රීය ශාලා නොමැත — පළමුව ශාලාවක් එක් කරන්න', 'No active halls in your location — add a hall first', 'செயலில் மண்டபம் இல்லை')}
                      </option>
                    ) : (
                      activeHalls.map((h) => (
                        <option key={h.id} value={h.id}>
                          {lang === 'si' ? h.nameSi : lang === 'ta' ? h.nameTa || h.nameEn : h.nameEn} ({h.visibility === 'internal_only' ? 'Internal' : 'Public'})
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'ආරම්භක දිනය *', 'Start Date *', 'தொடக்க தேதி *')}
                  <input
                    type="date"
                    required
                    value={offStartDate}
                    onChange={(e) => {
                      setOffStartDate(e.target.value);
                      if (offEndDate < e.target.value) setOffEndDate(e.target.value);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'අවසන් දිනය *', 'End Date *', 'முடிவு தேதி *')}
                  <input
                    type="date"
                    required
                    value={offEndDate}
                    min={offStartDate}
                    onChange={(e) => setOffEndDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  />
                </label>
              </div>

              {officialConflicts.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/50 px-4 py-3 text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {t(
                      lang,
                      'අවවාදයයි: තෝරාගත් දිනය සහ වේලාව සඳහා දැනටමත් වෙනත් වෙන්කිරීමක් ඇත!',
                      'Conflict detected: The selected hall is already booked during this date and time slot!',
                      'முரண்பாடு: இந்த நேரத்தில் ஏற்கனவே முன்பதிவு உள்ளது!'
                    )}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'වේලාව (Time Slot) *', 'Time Slot *', 'நேரம் *')}
                  <select
                    value={offTimeSlot}
                    onChange={(e) => setOffTimeSlot(e.target.value as HallTimeSlot)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  >
                    <option value="full_day">{SLOT_LABELS.full_day[lang]}</option>
                    <option value="half_day_am">{SLOT_LABELS.half_day_am[lang]}</option>
                    <option value="half_day_pm">{SLOT_LABELS.half_day_pm[lang]}</option>
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'අපේක්ෂිත සහභාගීවන්නන් සංඛ්‍යාව', 'Expected Attendees', 'எதிர்பார்க்கப்படும் நபர்கள்')}
                  <input
                    type="number"
                    min={1}
                    value={offAttendees}
                    onChange={(e) => setOffAttendees(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'නිල රැස්වීම / වැඩසටහනේ නම *', 'Official Event / Meeting Title *', 'நிகழ்வு / கூட்டத் தலைப்பு *')}
                  <input
                    type="text"
                    required
                    value={offEventTitle}
                    onChange={(e) => setOffEventTitle(e.target.value)}
                    placeholder={t(lang, 'උදා: දිස්ත්‍රික් සම්බන්ධීකරණ කමිටු රැස්වීම', 'e.g., District Coordinating Committee Meeting', 'உதாரணம்: மாவட்ட ஒருங்கிணைப்புக் கூட்டம்')}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'සංවිධානය කරන අංශය / දෙපාර්තමේන්තුව', 'Organizing Branch / Ministry / Department', 'ஏற்பாடு செய்யும் பிரிவு / திணைக்களம்')}
                  <input
                    type="text"
                    value={offBranch}
                    onChange={(e) => setOffBranch(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'වගකිවයුතු නිලධාරියාගේ නම *', 'Responsible Officer Name *', 'பொறுப்பு அதிகாரியின் பெயர் *')}
                  <input
                    type="text"
                    required
                    value={offOfficerName}
                    onChange={(e) => setOffOfficerName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'දුරකථන අංකය', 'Contact Phone', 'தொலைபேசி எண்')}
                  <input
                    type="tel"
                    value={offPhone}
                    onChange={(e) => setOffPhone(e.target.value)}
                    placeholder="07X-XXXXXXX"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                  />
                </label>
              </div>

              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {t(lang, 'අරමුණ / විශේෂ පහසුකම් අවශ්‍යතා', 'Purpose / Special Arrangements', 'நோக்கம் / சிறப்பு ஏற்பாடுகள்')}
                <textarea
                  rows={2}
                  value={offNotes}
                  onChange={(e) => setOffNotes(e.target.value)}
                  placeholder={t(lang, 'ආසන සැකසුම්, ශබ්ද පද්ධති අවශ්‍යතා...', 'Optional details, seating setup, audio requirements...', 'கூடுதல் விவரங்கள்...')}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
                />
              </label>

              <div>
                <button
                  type="submit"
                  disabled={savingOfficial || activeHalls.length === 0 || officialConflicts.length > 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-bold shadow disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {savingOfficial
                      ? t(lang, 'තහවුරු කරමින්...', 'Confirming...', 'உறுதிப்படுத்துகிறது...')
                      : t(lang, 'නිල වෙන්කිරීම තහවුරු කරන්න', 'Confirm Official Reservation', 'அலுவலக முன்பதிவை உறுதிப்படுத்துக')}
                  </span>
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* TAB 5: REPORTS (Date Range Summary & Payment Report + GovPay/Slip Breakdown) */}
      {activeTab === 'reports' && (
        <div className="glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileBarChart2 className="w-5 h-5 text-blue-600" />
              <span>{t(lang, 'දින පරාස වෙන්කිරීම් හා ගෙවීම් සාරාංශ වාර්තාව', 'Date Range Reservation Summary & Payment Report', 'தேதி வரம்பு முன்பதிவு & கட்டண அறிக்கை')}</span>
            </h2>
            <div className="flex items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t(lang, 'මුද්‍රණය කරන්න', 'Print', 'அச்சிடு')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportReportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold shadow cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t(lang, 'CSV බාගන්න', 'Export CSV', 'CSV பதிவிறக்கு')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end no-print">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {t(lang, 'සිට (From Date)', 'From Date', 'தொடக்க தேதி')}
              <input
                type="date"
                value={repFrom}
                onChange={(e) => setRepFrom(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {t(lang, 'දක්වා (To Date)', 'To Date', 'முடிவு தேதி')}
              <input
                type="date"
                value={repTo}
                onChange={(e) => setRepTo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {t(lang, 'ශාලාව', 'Hall', 'மண்டபம்')}
              <select
                value={repHallId}
                onChange={(e) => setRepHallId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
              >
                <option value="all">{t(lang, 'සියලුම ශාලා', 'All Halls', 'அனைத்தும்')}</option>
                {halls.map((h) => (
                  <option key={h.id} value={h.id}>
                    {lang === 'si' ? h.nameSi : lang === 'ta' ? h.nameTa || h.nameEn : h.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {t(lang, 'වර්ගය', 'Type', 'வகை')}
              <select
                value={repType}
                onChange={(e) => setRepType(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
              >
                <option value="all">{t(lang, 'සියලුම වර්ග', 'All Types', 'அனைத்தும்')}</option>
                <option value="public">{t(lang, 'මහජන', 'Public', 'பொது')}</option>
                <option value="official">{t(lang, 'නිල', 'Official', 'அலுவலகம்')}</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {t(lang, 'තත්ත්වය', 'Status', 'நிலை')}
              <select
                value={repStatus}
                onChange={(e) => setRepStatus(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
              >
                <option value="all">{t(lang, 'සියලුම තත්ත්ව', 'All Statuses', 'அனைத்தும்')}</option>
                <option value="confirmed">{STATUS_META.confirmed[lang]}</option>
                <option value="slip_uploaded">{STATUS_META.slip_uploaded[lang]}</option>
                <option value="approved_awaiting_payment">{STATUS_META.approved_awaiting_payment[lang]}</option>
                <option value="pending_approval">{STATUS_META.pending_approval[lang]}</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {t(lang, 'ගෙවීම් ක්‍රමය', 'Payment Method', 'கட்டண முறை')}
              <select
                value={repPayMethod}
                onChange={(e) => setRepPayMethod(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
              >
                <option value="all">{t(lang, 'සියල්ල', 'All Methods', 'அனைத்தும்')}</option>
                <option value="govpay">GovPay Online</option>
                <option value="bank_slip">{t(lang, 'බැංකු රිසිට්පත', 'Bank Slip', 'வங்கி ரசீது')}</option>
                <option value="waived">{t(lang, 'නිදහස් (Official)', 'Waived', 'விலக்கு')}</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <p className="text-[11px] text-slate-500">{t(lang, 'මුළු වෙන්කිරීම්', 'Total Reservations', 'மொத்த முன்பதிவு')}</p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">{reportSummary.total}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <p className="text-[11px] text-slate-500">{t(lang, 'මහජන / නිල', 'Public / Official', 'பொது / அலுவலக')}</p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                {reportSummary.pubCount} / {reportSummary.offCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <p className="text-[11px] text-slate-500">{t(lang, 'තහවුරු කළ', 'Confirmed', 'உறுதி')}</p>
              <p className="text-xl font-extrabold text-emerald-600 mt-0.5">{reportSummary.confirmed}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <p className="text-[11px] text-slate-500">{t(lang, 'මුළු බිල්පත', 'Total Billed', 'மொத்த கட்டணம்')}</p>
              <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">LKR {formatLkr(reportSummary.billed)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <p className="text-[11px] text-slate-500">{t(lang, 'මුළු ගෙවූ මුදල', 'Total Paid', 'செலுத்தியது')}</p>
              <p className="text-xl font-extrabold text-emerald-600 mt-0.5">LKR {formatLkr(reportSummary.paid)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <p className="text-[11px] text-slate-500">{t(lang, 'හිඟ මුදල', 'Outstanding', 'நிலுவைத் தொகை')}</p>
              <p className="text-xl font-extrabold text-rose-600 mt-0.5">LKR {formatLkr(reportSummary.outstanding)}</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'යොමු අංකය', 'Ref No', 'குறிப்பு')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'දිනය', 'Date', 'தேதி')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'ශාලාව', 'Hall', 'மண்டபம்')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'වර්ගය', 'Type', 'வகை')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'අයදුම්කරු / වැඩසටහන', 'Applicant / Event', 'விண்ணப்பதாரர்')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'මුළු ගාස්තුව', 'Total (LKR)', 'மொத்தம்')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'ගෙවූ මුදල', 'Paid (LKR)', 'செலுத்தியது')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'ශේෂය', 'Balance (LKR)', 'மீதி')}</th>
                  <th className="py-2.5 px-2.5 font-bold">{t(lang, 'ගෙවීම් විස්තර', 'Payment Details', 'கட்டண விபரம்')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500">
                      {t(lang, 'තෝරාගත් දින පරාසය තුළ වෙන්කිරීම් නොමැත.', 'No bookings in selected date range.', 'தேர்ந்தெடுக்கப்பட்ட தேதியில் முன்பதிவுகள் இல்லை.')}
                    </td>
                  </tr>
                ) : (
                  reportRows.map((r) => {
                    const bal = Math.max(0, Number(r.totalBilledLkr || 0) - Number(r.paidAmountLkr || 0));
                    return (
                      <tr key={r.refCode}>
                        <td className="py-2.5 px-2.5 font-mono font-semibold">{r.refCode}</td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">{r.startDate}</td>
                        <td className="py-2.5 px-2.5">{r.hallName}</td>
                        <td className="py-2.5 px-2.5 capitalize">{r.bookingType}</td>
                        <td className="py-2.5 px-2.5">{r.applicantName} · {r.eventTitle}</td>
                        <td className="py-2.5 px-2.5">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${STATUS_META[r.status].badgeClass}`}>
                            {STATUS_META[r.status][lang]}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 font-mono">{formatLkr(r.totalBilledLkr)}</td>
                        <td className="py-2.5 px-2.5 font-mono text-emerald-700 dark:text-emerald-300">{formatLkr(r.paidAmountLkr)}</td>
                        <td className="py-2.5 px-2.5 font-mono text-rose-700 dark:text-rose-300">{formatLkr(bal)}</td>
                        <td className="py-2.5 px-2.5 text-[11px]">
                          {r.feeWaived
                            ? t(lang, 'ගාස්තු නිදහස් (නිල)', 'Fee Waived', 'கட்டணம் விலக்கு')
                            : r.paymentMethod === 'govpay'
                              ? `GovPay: ${r.govPayRef || 'Ref pending'}`
                              : r.paymentMethod === 'bank_slip'
                                ? `Bank Slip: ${r.slipRef || 'Slip uploaded'}`
                                : '-'}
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

      {/* TAB 6: MANAGE ACCESS (Assign Subject Officer via NIC/Name Search) */}
      {activeTab === 'access' && (
        <div className="glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-600" />
                <span>{t(lang, 'ශාලා වෙන්කිරීම් හා ගෙවීම් Subject Officer ප්‍රවේශ පාලනය', 'Hall Access & Payment Subject Officer Assignment', 'மண்டப அணுகல் & கட்டண அதிகாரி ஒதுக்கீடு')}</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {t(
                  lang,
                  'NIC හෝ නම සොයා අදාළ Subject Officer හට ගෙවීම් රිසිට්පත් / GovPay පරීක්ෂා කිරීමේ සහ තහවුරු කිරීමේ බලය පවරන්න.',
                  'Search staff by NIC or name to designate the Subject Officer exclusively authorized to verify slips/GovPay and confirm payments.',
                  'NIC அல்லது பெயர் மூலம் தேடி கட்டண ரசீதுகளை சரிபார்க்கும் Subject Officer ஐ நியமிக்கவும்.'
                )}
              </p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={accessSearch}
                onChange={(e) => setAccessSearch(e.target.value)}
                placeholder={t(lang, 'NIC හෝ නිලධාරි නම සොයන්න...', 'Search NIC or Officer Name...', 'NIC அல்லது பெயரைத் தேடுக...')}
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs w-64"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60">
            {filteredAccessStaff.map((s) => (
              <div key={s.uid} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{s.displayName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {s.designation} · NIC: <span className="font-mono">{s.nic || '-'}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!onUpdateStaff || !isExecutiveOrAdmin || updatingAccessUid === s.uid}
                    onClick={() => void handleToggleStaffHallRole(s, 'canManageHalls')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                      s.canManageHalls
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {s.canManageHalls
                      ? t(lang, '✓ ශාලා කළමනාකරණය', '✓ Manage Halls', '✓ மண்டப நிர்வாகம்')
                      : t(lang, '+ ශාලා කළමනාකරණය', '+ Manage Halls', '+ மண்டப நிர்வாகம்')}
                  </button>
                  <button
                    type="button"
                    disabled={!onUpdateStaff || !isExecutiveOrAdmin || updatingAccessUid === s.uid}
                    onClick={() => void handleToggleStaffHallRole(s, 'canManageHallPayments')}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                      s.canManageHallPayments
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {s.canManageHallPayments
                      ? t(lang, '✓ ගෙවීම් Subject Officer', '✓ Payment Subject Officer', '✓ கட்டண Subject Officer')
                      : t(lang, '+ ගෙවීම් Subject Officer', '+ Payment Subject Officer', '+ கட்டண Subject Officer')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: PUBLIC PORTAL LAUNCHER & QR */}
      {activeTab === 'public_portal' && (
        <div className="glass-surface rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-5 h-5 text-teal-600" />
              <span>{t(lang, 'මහජන ශාලා වෙන්කිරීමේ පෝටලය', 'Public Hall Reservation Portal', 'பொது மண்டப முன்பதிவு தளம்')}</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t(
                lang,
                'මහජනතාවට Login වීමකින් තොරව දිස්ත්‍රික්කය හා කාර්යාලය තෝරා ශාලා ලබාගැනීමේ දින දර්ශනය පරීක්ෂා කිරීමට, වෙන්කිරීමේ ඉල්ලීම යොමු කිරීමට සහ GovPay / බැංකු රිසිට්පත් මගින් ගෙවීම් සිදු කිරීමට පහත සබැඳිය හෝ QR කේතය භාවිතා කළ හැක.',
                'Share this direct link or QR code so citizens can check live availability, submit reservation requests, and pay via GovPay or Bank Deposit Slip without logging in.',
                'பொதுமக்கள் உள்நுழையாமல் மண்டப நாட்காட்டியைப் பார்க்கவும், முன்பதிவு செய்யவும், GovPay / வங்கி ரசீது மூலம் கட்டணம் செலுத்தவும் இந்த இணைப்பைப் பகிரவும்.'
              )}
            </p>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs font-mono break-all text-slate-700 dark:text-slate-200">
              {publicPortalUrl}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyPublicLink()}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-bold shadow cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>{copiedLink ? t(lang, 'පිටපත් කළා!', 'Copied!', 'நகலெடுக்கப்பட்டது!') : t(lang, 'සබැඳිය පිටපත් කරන්න', 'Copy Public Link', 'இணைப்பை நகலெடு')}</span>
              </button>
              <a
                href={publicPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-teal-500 px-4 py-2 text-xs font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t(lang, 'නව ටැබයකින් විවෘත කරන්න', 'Open Public Page', 'புதிய தாவலில் திற')}</span>
              </a>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-md border border-slate-200 text-center space-y-2 shrink-0">
            <QRCodeSVG value={publicPortalUrl} size={156} level="M" includeMargin />
            <p className="text-[11px] font-bold text-slate-700">
              {t(lang, 'ශාලා වෙන්කිරීම QR', 'Hall Booking QR', 'மண்டப முன்பதிவு QR')}
            </p>
          </div>
        </div>
      )}

      {/* RESERVATION INSPECTION / APPROVAL / SUBJECT-OFFICER PAYMENT VERIFICATION MODAL */}
      {inspectRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-teal-700 dark:text-teal-300">
                    {inspectRes.refCode}
                  </span>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${STATUS_META[inspectRes.status].badgeClass}`}>
                    {STATUS_META[inspectRes.status][lang]}
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
                  {inspectRes.hallName} — {inspectRes.eventTitle}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {inspectRes.startDate}
                  {inspectRes.endDate !== inspectRes.startDate ? ` → ${inspectRes.endDate}` : ''} · {SLOT_LABELS[inspectRes.timeSlot][lang]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectRes(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Applicant & Financial Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 text-xs">
              <div className="space-y-1">
                <p className="font-bold text-slate-500 uppercase text-[10px]">
                  {t(lang, 'අයදුම්කරු / නිලධාරි විස්තර', 'Applicant / Officer Details', 'விண்ணப்பதாரர் விபரம்')}
                </p>
                <p className="font-bold text-slate-900 dark:text-white">{inspectRes.applicantName}</p>
                <p>NIC: {inspectRes.applicantNic} · Tel: {inspectRes.applicantPhone}</p>
                {inspectRes.organizationOrBranch && <p>{inspectRes.organizationOrBranch}</p>}
                <p>{t(lang, 'පිරිස:', 'Attendees:', 'நபர்கள்:')} {inspectRes.expectedAttendees}</p>
              </div>
              <div className="space-y-1">
                <p className="font-bold text-slate-500 uppercase text-[10px]">
                  {t(lang, 'ගාස්තු විස්තර', 'Fee Breakdown', 'கட்டண விபரம்')}
                </p>
                {inspectRes.feeWaived ? (
                  <p className="font-bold text-emerald-700 dark:text-emerald-300">
                    {t(lang, 'නිල වෙන්කිරීම — ගාස්තු නිදහස්', 'Official Booking — Fee Waived', 'அலுவலக முன்பதிவு — கட்டணம் இல்லை')}
                  </p>
                ) : (
                  <>
                    <p>{t(lang, 'ශාලා ගාස්තුව:', 'Hall Fee:', 'மண்டபக் கட்டணம்:')} LKR {formatLkr(inspectRes.hallFeeLkr)}</p>
                    <p>{t(lang, 'ආරක්ෂක තැන්පතුව:', 'Deposit:', 'வைப்பு:')} LKR {formatLkr(inspectRes.depositLkr)}</p>
                    <p className="font-extrabold text-slate-900 dark:text-white">
                      {t(lang, 'මුළු ගෙවිය යුතු මුදල:', 'Total Billed:', 'மொத்த தொகை:')} LKR {formatLkr(inspectRes.totalBilledLkr)}
                    </p>
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      {t(lang, 'තහවුරු කළ ගෙවීම:', 'Verified Paid:', 'உறுதிப்படுத்தப்பட்ட கட்டணம்:')} LKR {formatLkr(inspectRes.paidAmountLkr)}
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Citizen Uploaded Payment / GovPay Details */}
            {!inspectRes.feeWaived && (inspectRes.paymentMethod || inspectRes.slipRef || inspectRes.govPayRef || inspectRes.slipUrl) && (
              <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-blue-900 dark:text-blue-100 flex items-center gap-1.5">
                    {inspectRes.paymentMethod === 'govpay' ? (
                      <CreditCard className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Upload className="w-4 h-4 text-blue-600" />
                    )}
                    {inspectRes.paymentMethod === 'govpay'
                      ? 'GovPay Online Payment Reference'
                      : t(lang, 'ඉදිරිපත් කළ බැංකු රිසිට්පත', 'Submitted Bank Deposit Slip', 'சமர்ப்பிக்கப்பட்ட வங்கி ரசீது')}
                  </span>
                  {inspectRes.submittedAmountLkr !== undefined && (
                    <span className="font-mono font-bold text-blue-900 dark:text-blue-100">
                      LKR {formatLkr(inspectRes.submittedAmountLkr)}
                    </span>
                  )}
                </div>
                {inspectRes.govPayRef && (
                  <p>
                    <strong>GovPay Ref:</strong> {inspectRes.govPayRef}
                    {inspectRes.govPayBank ? ` (${inspectRes.govPayBank})` : ''}
                  </p>
                )}
                {inspectRes.slipRef && (
                  <p>
                    <strong>{t(lang, 'රිසිට්පත් අංකය:', 'Slip Ref:', 'ரசீது எண்:')}</strong> {inspectRes.slipRef}
                  </p>
                )}
                {inspectRes.paymentDate && (
                  <p>
                    <strong>{t(lang, 'ගෙවූ දිනය:', 'Payment Date:', 'செலுத்திய தேதி:')}</strong> {inspectRes.paymentDate}
                  </p>
                )}
                {inspectRes.slipUrl && (
                  <a
                    href={inspectRes.slipUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-blue-700 dark:text-blue-300 underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{inspectRes.slipFileName || t(lang, 'රිසිට්පත විවෘත කරන්න', 'View Uploaded Receipt', 'ரசீதைப் பார்')}</span>
                  </a>
                )}
                {inspectRes.payerRemarks && <p className="italic text-slate-600 dark:text-slate-300">{inspectRes.payerRemarks}</p>}
              </div>
            )}

            {/* Admin / Hall Manager Approval Stage */}
            {inspectRes.status === 'pending_approval' && canManageHallInventory && (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 p-4 space-y-3">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  {t(lang, 'පියවර 1: ඉල්ලීම පරීක්ෂා කර ගෙවීම් සඳහා අනුමත කරන්න', 'Step 1: Approve Booking Request for Payment', 'படி 1: கட்டணத்திற்காக முன்பதிவை அங்கீகரிக்கவும்')}
                </p>
                <input
                  type="text"
                  value={workflowNote}
                  onChange={(e) => setWorkflowNote(e.target.value)}
                  placeholder={t(lang, 'අයදුම්කරුට දැනුම් දෙන සටහන (විකල්ප)', 'Public note for applicant (optional)', 'பொது குறிப்பு (விருப்பம்)')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={processingRes}
                    onClick={() => void handleWorkflowAction(inspectRes, 'approve_for_payment')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t(lang, 'අනුමත කර ගෙවීමට යොමු කරන්න', 'Approve for Payment', 'கட்டணத்திற்கு அங்கீகரி')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={processingRes}
                    onClick={() => void handleWorkflowAction(inspectRes, 'reject')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{t(lang, 'ප්‍රතික්ෂේප කරන්න', 'Reject', 'நிராகரி')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Strict Subject-Officer Only Payment Verification Stage */}
            {!inspectRes.feeWaived &&
              (inspectRes.status === 'approved_awaiting_payment' || inspectRes.status === 'slip_uploaded') && (
                <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                      {t(lang, 'පියවර 2: ගෙවීම් පරීක්ෂාව සහ තහවුරු කිරීම (Subject Officer පමණි)', 'Step 2: Payment Verification & Confirmation (Subject Officer Only)', 'படி 2: கட்டணச் சரிபார்ப்பு (Subject Officer மட்டும்)')}
                    </p>
                  </div>

                  {!canVerifyPaymentForReservation(inspectRes) ? (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/50 p-3 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        {t(
                          lang,
                          'ගෙවීම් රිසිට්පත් පරීක්ෂා කිරීම සහ ගෙවීම් තහවුරු කිරීම අදාළ Subject Officer විසින් පමණක් සිදු කළ යුතුය. ("ප්‍රවේශ පාලනය" තුළින් Subject Officer නම් කරන්න.)',
                          'Only the assigned Hall Subject Officer can verify payment slips / GovPay receipts and confirm payment. Assign Subject Officer in Manage Access.',
                          'கட்டண ரசீதுகளை சரிபார்த்து உறுதிசெய்ய Subject Officer க்கு மட்டுமே அனுமதி உள்ளது.'
                        )}
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'ගෙවීම් ක්‍රමය', 'Payment Method', 'கட்டண முறை')}
                          <select
                            value={verifyMethod}
                            onChange={(e) => setVerifyMethod(e.target.value as HallPaymentMethod)}
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                          >
                            <option value="bank_slip">{t(lang, 'බැංකු තැන්පතු රිසිට්පත', 'Bank Deposit Slip', 'வங்கி ரசீது')}</option>
                            <option value="govpay">GovPay Online (govpay.lk)</option>
                          </select>
                        </label>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'තහවුරු කළ මුදල (රු.) *', 'Verified Paid Amount (LKR) *', 'சரிபார்க்கப்பட்ட தொகை *')}
                          <input
                            type="number"
                            min={0}
                            value={verifyPaidAmount}
                            onChange={(e) => setVerifyPaidAmount(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                          />
                        </label>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'ගෙවූ දිනය', 'Payment Date', 'கட்டண தேதி')}
                          <input
                            type="date"
                            value={verifyPayDate}
                            onChange={(e) => setVerifyPayDate(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                          />
                        </label>
                      </div>

                      {verifyMethod === 'govpay' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                            GovPay Transaction / Receipt Ref *
                            <input
                              type="text"
                              value={verifyGovPayRef}
                              onChange={(e) => setVerifyGovPayRef(e.target.value)}
                              placeholder="GP-XXXXXXXX"
                              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                            {t(lang, 'බැංකුව / ගෙවීම් නාලිකාව', 'Bank / Channel', 'வங்கி / முறை')}
                            <input
                              type="text"
                              value={verifyGovPayBank}
                              onChange={(e) => setVerifyGovPayBank(e.target.value)}
                              placeholder="BOC / LankaQR / Commercial"
                              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                            />
                          </label>
                        </div>
                      ) : (
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'බැංකු රිසිට්පත් අංකය', 'Bank Slip / Receipt Ref No', 'வங்கி ரசீது எண்')}
                          <input
                            type="text"
                            value={verifySlipRef}
                            onChange={(e) => setVerifySlipRef(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                          />
                        </label>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={verifyPublicNote}
                          onChange={(e) => setVerifyPublicNote(e.target.value)}
                          placeholder={t(lang, 'මහජන සටහන (QR Tracker හි පෙනේ)', 'Public confirmation note', 'பொது குறிப்பு')}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={verifyInternalNote}
                          onChange={(e) => setVerifyInternalNote(e.target.value)}
                          placeholder={t(lang, 'අභ්‍යන්තර කාර්යාල සටහන', 'Internal verification remarks', 'அலுவலக குறிப்பு')}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={processingRes}
                          onClick={() => void handlePaymentVerification(inspectRes, 'confirm_payment')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold shadow cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{t(lang, 'ගෙවීම තහවුරු කර වෙන්කිරීම සම්පූර්ණ කරන්න', 'Verify Payment & Confirm Hall', 'கட்டணத்தை உறுதிப்படுத்துக')}</span>
                        </button>
                        {inspectRes.status === 'slip_uploaded' && (
                          <button
                            type="button"
                            disabled={processingRes}
                            onClick={() => void handlePaymentVerification(inspectRes, 'return_payment')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500 text-amber-800 dark:text-amber-300 px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            <span>{t(lang, 'නිවැරදි රිසිට්පතක් ඉල්ලන්න', 'Return for Re-upload', 'திரும்ப அனுப்பு')}</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

            {/* Cancel / Print / Delete Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {inspectRes.status !== 'cancelled' && inspectRes.status !== 'rejected' && canManageHallInventory && (
                  <button
                    type="button"
                    disabled={processingRes}
                    onClick={() => void handleWorkflowAction(inspectRes, 'cancel')}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {t(lang, 'වෙන්කිරීම අවලංගු කරන්න', 'Cancel Booking', 'ரத்து செய்')}
                  </button>
                )}
                {isExecutiveOrAdmin && (
                  <button
                    type="button"
                    disabled={processingRes}
                    onClick={async () => {
                      await deleteHallReservationRecord(inspectRes.refCode, inspectRes.slotId);
                      setInspectRes(null);
                      await loadData();
                    }}
                    className="rounded-xl border border-rose-300 text-rose-700 px-3 py-1.5 text-xs font-bold hover:bg-rose-50 cursor-pointer"
                  >
                    {t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t(lang, 'මුද්‍රණය කරන්න', 'Print Permit', 'அச்சிடு')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
