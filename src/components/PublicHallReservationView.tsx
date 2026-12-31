import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  MapPin,
  Printer,
  QrCode,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  HallAvailabilitySlot,
  HallSpec,
  HallStatusIndexRecord,
  HallTimeSlot,
} from '../types';
import {
  calculateHallPricing,
  findConflictingAvailabilitySlots,
  listPublicHallAvailabilitySlots,
  listPublicHallsByLocation,
  lookupHallStatusIndex,
  STANDARD_HALL_RATES,
  submitCitizenHallPayment,
  submitPublicHallReservation,
} from '../services/hallReservationService';
import {
  buildBaselineOfficesCatalog,
  DEFAULT_DISTRICT_ID,
  SRI_LANKA_DISTRICTS_25,
} from '../utils/sriLankaDistrictsData';
import { MATARA_GN_DIVISIONS } from '../utils/sriLankaUtils';
import { GovPayLogo } from './GovPayLogo';
import { t } from '../utils/i18n';

interface PublicHallReservationViewProps {
  lang: AppLanguage;
  initialRefCode?: string;
}

const SLOT_LABELS: Record<HallTimeSlot, { si: string; en: string; ta: string }> = {
  half_day_am: { si: 'පෙරවරු (08:30 - 12:30)', en: 'Half Day AM (08:30 - 12:30)', ta: 'முற்பகல் (08:30 - 12:30)' },
  half_day_pm: { si: 'පස්වරු (12:30 - 16:30)', en: 'Half Day PM (12:30 - 16:30)', ta: 'பிற்பகல் (12:30 - 16:30)' },
  full_day: { si: 'පූර්ණ දිනය (08:30 - 16:30)', en: 'Full Day (08:30 - 16:30)', ta: 'முழு நாள் (08:30 - 16:30)' },
};

const PUBLIC_STATUS_LABELS: Record<
  string,
  { si: string; en: string; ta: string; badge: string }
> = {
  pending_approval: {
    si: 'අනුමැතිය අපේක්ෂිතයි',
    en: 'Pending Office Approval',
    ta: 'அலுவலக ஒப்புதல் நிலுவை',
    badge: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
  },
  approved_awaiting_payment: {
    si: 'අනුමතයි — දැන් ගෙවීම් සිදු කළ හැක',
    en: 'Approved — Payment Required',
    ta: 'அங்கீகரிக்கப்பட்டது — கட்டணம் செலுத்தவும்',
    badge: 'bg-cyan-100 text-cyan-900 dark:bg-cyan-900/50 dark:text-cyan-200',
  },
  slip_uploaded: {
    si: 'ගෙවීම් විස්තර යොමු කර ඇත (Subject Officer පරීක්ෂාවට)',
    en: 'Payment Submitted (Pending Subject Officer Verification)',
    ta: 'கட்டண விபரம் சமர்ப்பிக்கப்பட்டது (சரிபார்ப்பில்)',
    badge: 'bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200',
  },
  confirmed: {
    si: 'වෙන්කිරීම තහවුරු කරන ලදී!',
    en: 'Reservation Confirmed!',
    ta: 'முன்பதிவு உறுதிசெய்யப்பட்டது!',
    badge: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200',
  },
  rejected: {
    si: 'ප්‍රතික්ෂේප කරන ලදී',
    en: 'Rejected',
    ta: 'நிராகரிக்கப்பட்டது',
    badge: 'bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-200',
  },
  cancelled: {
    si: 'අවලංගු කරන ලදී',
    en: 'Cancelled',
    ta: 'ரத்து செய்யப்பட்டது',
    badge: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  },
};

function fmtLkr(val: number): string {
  return Number(val || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const PublicHallReservationView: React.FC<PublicHallReservationViewProps> = ({
  lang,
  initialRefCode = '',
}) => {
  const officesCatalog = useMemo(() => buildBaselineOfficesCatalog(MATARA_GN_DIVISIONS), []);

  // Location Search State
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>('ALL');
  const [searchingHalls, setSearchingHalls] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [foundHalls, setFoundHalls] = useState<HallSpec[]>([]);

  // Selected Hall & Availability Calendar
  const [selectedHall, setSelectedHall] = useState<HallSpec | null>(null);
  const [hallSlots, setHallSlots] = useState<HallAvailabilitySlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  // Public Booking Form State
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState<HallTimeSlot>('full_day');
  const [acMode, setAcMode] = useState<'ac' | 'non_ac'>('ac');
  const [extraHours, setExtraHours] = useState<number>(0);
  const [useProjector, setUseProjector] = useState<boolean>(false);
  const [useOilLamp, setUseOilLamp] = useState<boolean>(false);
  const [useWhiteboard, setUseWhiteboard] = useState<boolean>(false);
  const [isGovernmentOrg, setIsGovernmentOrg] = useState<boolean>(false);
  const [eventTitle, setEventTitle] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [applicantNic, setApplicantNic] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [applicantAddress, setApplicantAddress] = useState('');
  const [organization, setOrganization] = useState('');
  const [expectedAttendees, setExpectedAttendees] = useState('50');
  const [purposeNotes, setPurposeNotes] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSlipResult, setBookingSlipResult] = useState<{
    refCode: string;
    hallName: string;
    officeName: string;
    startDate: string;
    endDate: string;
    timeSlot: HallTimeSlot;
    totalBilledLkr: number;
  } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // Status Check & GovPay / Bank Slip Payment State
  const [lookupRef, setLookupRef] = useState(initialRefCode);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [statusRecord, setStatusRecord] = useState<HallStatusIndexRecord | null>(null);

  const [payTab, setPayTab] = useState<'govpay' | 'bank_slip'>('govpay');
  const [govPayRef, setGovPayRef] = useState('');
  const [govPayBank, setGovPayBank] = useState('');
  const [slipRef, setSlipRef] = useState('');
  const [slipUrl, setSlipUrl] = useState('');
  const [slipFileName, setSlipFileName] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentAmount, setPaymentAmount] = useState('');
  const [payerRemarks, setPayerRemarks] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const officesInDistrict = useMemo(() => {
    if (!selectedDistrictId) return [];
    return officesCatalog.filter((o) => o.districtId === selectedDistrictId);
  }, [officesCatalog, selectedDistrictId]);

  const handleSearchHalls = async (e?: React.FormEvent, distOverride?: string, officeOverride?: string) => {
    if (e) e.preventDefault();
    const targetDist = distOverride || selectedDistrictId;
    if (!targetDist) return;
    setSearchingHalls(true);
    setHasSearched(true);
    setSelectedHall(null);
    setBookingSlipResult(null);
    try {
      const list = await listPublicHallsByLocation(targetDist, officeOverride || selectedOfficeId);
      setFoundHalls(list);
    } finally {
      setSearchingHalls(false);
    }
  };

  const handleSelectHall = async (hall: HallSpec) => {
    setSelectedHall(hall);
    setBookingError(null);
    setBookingSlipResult(null);
    setExpectedAttendees(String(Math.min(50, hall.capacity)));
    setLoadingSlots(true);
    try {
      const slots = await listPublicHallAvailabilitySlots(hall.id);
      setHallSlots(slots);
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleLookupStatus = useCallback(
    async (overrideRef?: string) => {
      const code = (overrideRef ?? lookupRef).trim().toUpperCase();
      if (!code) return;
      setLookingUp(true);
      setLookupError(null);
      setPaymentMessage(null);
      try {
        const res = await lookupHallStatusIndex(code);
        if (!res) {
          setStatusRecord(null);
          setLookupError(
            t(
              lang,
              'මෙම යොමු අංකයට අදාළ වෙන්කිරීමක් හමු නොවීය.',
              'No hall reservation found for this Reference Number.',
              'இந்த குறிப்பு எண்ணிற்கான முன்பதிவு எதுவும் கிடைக்கவில்லை.'
            )
          );
        } else {
          setStatusRecord(res);
          setPaymentAmount(String(res.totalBilledLkr || 0));
          if (res.paymentMethod === 'bank_slip') setPayTab('bank_slip');
        }
      } finally {
        setLookingUp(false);
      }
    },
    [lang, lookupRef]
  );

  useEffect(() => {
    if (initialRefCode) {
      void handleLookupStatus(initialRefCode);
    }
  }, [handleLookupStatus, initialRefCode]);

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        dayNum: d,
      });
    }
    return cells;
  }, [calMonth]);

  const bookingConflicts = useMemo(() => {
    if (!selectedHall || !startDate || !endDate) return [];
    return findConflictingAvailabilitySlots(hallSlots, selectedHall.id, startDate, endDate, timeSlot);
  }, [endDate, hallSlots, selectedHall, startDate, timeSlot]);

  const pricingPreview = useMemo(() => {
    if (!selectedHall) {
      return {
        days: 1,
        baseHallFeeLkr: 0,
        discountLkr: 0,
        hallFeeLkr: 0,
        extraHoursFeeLkr: 0,
        equipmentFeeLkr: 0,
        depositLkr: 0,
        totalBilledLkr: 0,
      };
    }
    return calculateHallPricing(selectedHall, startDate, endDate, timeSlot, false, {
      acMode,
      extraHours,
      useProjector,
      useOilLamp,
      useWhiteboard,
      isGovernmentOrg,
    });
  }, [acMode, endDate, extraHours, isGovernmentOrg, selectedHall, startDate, timeSlot, useOilLamp, useProjector, useWhiteboard]);

  const handleSubmitPublicBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHall) return;
    setBookingError(null);
    if (!applicantName.trim() || !applicantNic.trim() || !applicantPhone.trim() || !eventTitle.trim()) {
      setBookingError(
        t(lang, 'කරුණාකර සියලු අනිවාර්ය තොරතුරු සම්පූර්ණ කරන්න.', 'Please complete all required fields.', 'தேவையான அனைத்து தகவல்களையும் நிரப்பவும்.')
      );
      return;
    }
    if (bookingConflicts.length > 0) {
      setBookingError(
        t(lang, 'තෝරාගත් දිනය/වේලාව දැනටමත් වෙන්කර ඇත!', 'Selected date and slot is already occupied!', 'தேர்ந்தெடுக்கப்பட்ட நேரம் ஏற்கனவே முன்பதிவு செய்யப்பட்டுள்ளது!')
      );
      return;
    }
    setSubmittingBooking(true);
    try {
      const effectiveEnd = endDate < startDate ? startDate : endDate;
      const res = await submitPublicHallReservation({
        hall: selectedHall,
        startDate,
        endDate: effectiveEnd,
        timeSlot,
        eventTitle,
        applicantName,
        applicantNic,
        applicantPhone,
        applicantEmail,
        applicantAddress,
        organizationOrBranch: organization,
        expectedAttendees: Number(expectedAttendees) || 10,
        purposeNotes,
        pricingOptions: {
          acMode,
          extraHours,
          useProjector,
          useOilLamp,
          useWhiteboard,
          isGovernmentOrg,
        },
      });
      setBookingSlipResult({
        refCode: res.refCode,
        hallName: lang === 'si' ? selectedHall.nameSi : lang === 'ta' ? selectedHall.nameTa || selectedHall.nameEn : selectedHall.nameEn,
        officeName: selectedHall.officeName,
        startDate,
        endDate: effectiveEnd,
        timeSlot,
        totalBilledLkr: res.totalBilledLkr,
      });
      setEventTitle('');
      setPurposeNotes('');
      const refreshedSlots = await listPublicHallAvailabilitySlots(selectedHall.id);
      setHallSlots(refreshedSlots);
    } catch (err) {
      const msg =
        err instanceof Error && err.message === 'CONFLICT_SLOT_TAKEN'
          ? t(lang, 'මෙම දිනය සහ වේලාව දැනටමත් වෙන්කර ඇත!', 'This date & slot was just reserved by someone else!', 'இந்த நேரம் ஏற்கனவே முன்பதிவு செய்யப்பட்டது!')
          : t(lang, 'වෙන්කිරීම යැවීමට නොහැකි විය. නැවත උත්සාහ කරන්න.', 'Could not submit reservation. Please try again.', 'முன்பதிவைச் சமர்ப்பிக்க முடியவில்லை.');
      setBookingError(msg);
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusRecord) return;
    setPaymentMessage(null);
    if (payTab === 'govpay' && !govPayRef.trim()) {
      setPaymentMessage({
        type: 'err',
        text: t(lang, 'GovPay ගනුදෙනු යොමු අංකය (Transaction Ref) ඇතුළත් කරන්න.', 'Please enter your GovPay Transaction Reference.', 'GovPay பரிவர்த்தனை எண்ணை உள்ளிடவும்.'),
      });
      return;
    }
    if (payTab === 'bank_slip' && !slipRef.trim() && !slipUrl.trim()) {
      setPaymentMessage({
        type: 'err',
        text: t(lang, 'බැංකු රිසිට්පත් අංකය හෝ රිසිට්පත් සබැඳිය ඇතුළත් කරන්න.', 'Please enter your Bank Deposit Slip Reference or Receipt URL.', 'வங்கி ரசீது எண் அல்லது இணைப்பை உள்ளிடவும்.'),
      });
      return;
    }
    setSubmittingPayment(true);
    try {
      await submitCitizenHallPayment(statusRecord.refCode, {
        paymentMethod: payTab,
        slotId: statusRecord.slotId,
        govPayRef: payTab === 'govpay' ? govPayRef.trim() : undefined,
        govPayBank: payTab === 'govpay' ? govPayBank.trim() : undefined,
        slipRef: payTab === 'bank_slip' ? slipRef.trim() : undefined,
        slipUrl: payTab === 'bank_slip' ? slipUrl.trim() : undefined,
        slipFileName: payTab === 'bank_slip' ? slipFileName.trim() : undefined,
        paymentDate,
        submittedAmountLkr: Number(paymentAmount) || statusRecord.totalBilledLkr,
        payerRemarks: payerRemarks.trim(),
      });
      setPaymentMessage({
        type: 'ok',
        text: t(
          lang,
          'ඔබගේ ගෙවීම් විස්තර සාර්ථකව යොමු කරන ලදී! අදාළ Subject Officer විසින් පරීක්ෂා කර තහවුරු කරනු ඇත.',
          'Payment details submitted successfully! The Subject Officer will verify your payment and confirm the reservation.',
          'கட்டண விவரங்கள் சமர்ப்பிக்கப்பட்டன! Subject Officer சரிபார்த்து முன்பதிவை உறுதிப்படுத்துவார்.'
        ),
      });
      await handleLookupStatus(statusRecord.refCode);
    } catch {
      setPaymentMessage({
        type: 'err',
        text: t(lang, 'ගෙවීම් විස්තර යොමු කිරීමේදී දෝෂයක් ඇති විය.', 'Failed to submit payment details.', 'கட்டண விவரங்களைச் சமர்ப்பிக்க முடியவில்லை.'),
      });
    } finally {
      setSubmittingPayment(false);
    }
  };

  const trackDeepLink = useCallback((ref: string) => {
    if (typeof window === 'undefined') return ref;
    return `${window.location.origin}/?view=citizen&tab=hall_reservation&hallRef=${encodeURIComponent(ref)}`;
  }, []);

  return (
    <div className="space-y-6">
      {/* Banner + Quick Check Card (Matches attached Public Reservation Portal reference) */}
      <div className="rounded-3xl bg-gradient-to-r from-teal-900 via-teal-700 to-cyan-700 p-6 sm:p-7 text-white shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-2.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight">
            {t(
              lang,
              'දිස්ත්‍රික් සහ ප්‍රාදේශීය ලේකම් කාර්යාල ශාලා මාර්ගගතව වෙන්කරන්න',
              'Reserve District & Divisional Secretariat Halls Online',
              'மாவட்ட & பிரதேச செயலக மண்டபங்களை இணையவழியில் முன்பதிவு செய்க'
            )}
          </h2>
          <p className="text-xs sm:text-sm text-teal-50 leading-relaxed max-w-2xl">
            {t(
              lang,
              'දිස්ත්‍රික්කය හෝ ප්‍රාදේශීය ලේකම් කාර්යාලය අනුව ශ්‍රවණාගාර සහ රැස්වීම් ශාලා සොයන්න, සජීවී දින දර්ශනයෙන් ලබාගැනීම පරීක්ෂා කරන්න, අනුමැතියෙන් පසු GovPay හෝ බැංකු රිසිට්පත මගින් ගෙවීම් සිදු කරන්න.',
              'Search available auditoriums and conference halls by District or Divisional Secretariat, check real-time calendar availability, request a reservation, and pay via GovPay or Bank Deposit Slip once approved.',
              'மாவட்டம் அல்லது பிரதேச செயலகம் வாரியாக மண்டபங்களைத் தேடி, நாட்காட்டியில் கிடைக்கும் தன்மையைப் பார்த்து, GovPay அல்லது வங்கி ரசீது மூலம் கட்டணம் செலுத்தவும்.'
            )}
          </p>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 shadow-lg space-y-2">
          <p className="text-xs font-extrabold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
            <QrCode className="w-4 h-4 shrink-0" />
            <span>
              {t(
                lang,
                'වෙන්කිරීමේ තත්ත්වය / GovPay හා බැංකු ගෙවීම් සිදු කරන්න',
                'Check Reservation Status / Pay (GovPay & Slip)',
                'முன்பதிவு நிலை / GovPay & ரசீது கட்டணம்'
              )}
            </span>
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={lookupRef}
              onChange={(e) => setLookupRef(e.target.value)}
              placeholder={t(lang, 'යොමු අංකය (උදා: HB-20261230-...)', 'Enter Reference No (e.g. HB-20261230-...)', 'குறிப்பு எண் (HB-20261230-...)')}
              className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              disabled={lookingUp}
              onClick={() => void handleLookupStatus()}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
            >
              {lookingUp ? '...' : t(lang, 'පරීක්ෂා කරන්න', 'Check', 'சரிபார்')}
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {t(
              lang,
              'දැනටමත් වෙන්කර ඇත්නම්, තාවකාලික රිසිට්පතේ ඇති යොමු අංකය ඇතුළත් කර ගෙවීම් සිදු කරන්න.',
              'Already reserved? Enter your Reference Number or scan the QR code on your Temporary Reservation Slip.',
              'ஏற்கனவே முன்பதிவு செய்திருந்தால் உங்கள் குறிப்பு எண்ணை உள்ளிடவும்.'
            )}
          </p>
        </div>
      </div>

      {/* Status Lookup Result & Dual Payment Panel (GovPay + Bank Slip) */}
      {(lookupError || statusRecord) && (
        <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5 border border-blue-200 dark:border-blue-800">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Search className="w-5 h-5 text-blue-600" />
              <span>{t(lang, 'වෙන්කිරීමේ තත්ත්වය සහ ගෙවීම් පුවරුව', 'Reservation Status & Payment Portal', 'முன்பதிவு நிலை & கட்டண தளம்')}</span>
            </h3>
            <button
              type="button"
              onClick={() => {
                setStatusRecord(null);
                setLookupError(null);
              }}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {lookupError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
              {lookupError}
            </div>
          )}

          {statusRecord && (
            <div className="space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-extrabold text-teal-700 dark:text-teal-300">
                      {statusRecord.refCode}
                    </span>
                    <span className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${PUBLIC_STATUS_LABELS[statusRecord.status]?.badge || ''}`}>
                      {PUBLIC_STATUS_LABELS[statusRecord.status]?.[lang] || statusRecord.status}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {statusRecord.hallName} — {statusRecord.officeName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {statusRecord.startDate}
                    {statusRecord.endDate !== statusRecord.startDate ? ` → ${statusRecord.endDate}` : ''} · {SLOT_LABELS[statusRecord.timeSlot][lang]}
                  </p>
                  {statusRecord.publicNote && (
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 pt-1">
                      {t(lang, 'කාර්යාල පණිවිඩය:', 'Office Note:', 'அலுவலக குறிப்பு:')} {statusRecord.publicNote}
                    </p>
                  )}
                </div>

                {!statusRecord.feeWaived && (
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs space-y-1 shrink-0">
                    <p>{t(lang, 'ශාලා ගාස්තුව:', 'Hall Fee:', 'மண்டபக் கட்டணம்:')} <strong>LKR {fmtLkr(statusRecord.hallFeeLkr)}</strong></p>
                    <p>{t(lang, 'ආරක්ෂක තැන්පතුව:', 'Deposit:', 'வைப்பு:')} <strong>LKR {fmtLkr(statusRecord.depositLkr)}</strong></p>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {t(lang, 'මුළු මුදල:', 'Total Billed:', 'மொத்தம்:')} LKR {fmtLkr(statusRecord.totalBilledLkr)}
                    </p>
                    <p className="font-bold text-emerald-600">
                      {t(lang, 'ගෙවා තහවුරු කළ මුදල:', 'Verified Paid:', 'செலுத்தியது:')} LKR {fmtLkr(statusRecord.paidAmountLkr)}
                    </p>
                  </div>
                )}
              </div>

              {statusRecord.bankInstructions && (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-xs text-slate-800 dark:text-slate-200">
                  <p className="font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                    {t(lang, 'ගෙවීම් සහ බැංකු උපදෙස්', 'Payment & Bank Instructions', 'கட்டணம் & வங்கி விபரம்')}
                  </p>
                  <p>{statusRecord.bankInstructions}</p>
                </div>
              )}

              {paymentMessage && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
                    paymentMessage.type === 'ok'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
                      : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100'
                  }`}
                >
                  {paymentMessage.text}
                </div>
              )}

              {/* Payment Form when Approved (or updating slip before verification) */}
              {!statusRecord.feeWaived &&
                (statusRecord.status === 'approved_awaiting_payment' || statusRecord.status === 'slip_uploaded') && (
                  <form onSubmit={handleSubmitPayment} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/70 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {t(lang, 'ගෙවීම් ක්‍රමය තෝරන්න (GovPay Online හෝ බැංකු රිසිට්පත)', 'Choose Payment Method (GovPay Online or Bank Slip)', 'கட்டண முறையைத் தேர்ந்தெடுக்கவும்')}
                      </h4>
                      <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                        <button
                          type="button"
                          onClick={() => setPayTab('govpay')}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            payTab === 'govpay'
                              ? 'bg-emerald-600 text-white shadow'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          GovPay Online
                        </button>
                        <button
                          type="button"
                          onClick={() => setPayTab('bank_slip')}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            payTab === 'bank_slip'
                              ? 'bg-blue-600 text-white shadow'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {t(lang, 'බැංකු තැන්පතු රිසිට්පත', 'Bank Deposit Slip', 'வங்கி ரசீது')}
                        </button>
                      </div>
                    </div>

                    {payTab === 'govpay' ? (
                      <div className="space-y-4">
                        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <GovPayLogo />
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                              {t(
                                lang,
                                `1. govpay.lk වෙත පිවිස LKR ${fmtLkr(statusRecord.totalBilledLkr)} මුදල ${statusRecord.officeName} වෙත ගෙවන්න (${statusRecord.govPayServiceCode || statusRecord.refCode}).\n2. ගෙවීමෙන් පසු ලැබෙන GovPay Reference අංකය පහතින් ඇතුළත් කර යොමු කරන්න.`,
                                `1. Pay LKR ${fmtLkr(statusRecord.totalBilledLkr)} via govpay.lk using Reference ${statusRecord.govPayServiceCode || statusRecord.refCode}.\n2. Enter your GovPay Transaction Reference below to notify the Subject Officer.`,
                                `1. govpay.lk மூலம் LKR ${fmtLkr(statusRecord.totalBilledLkr)} செலுத்தவும்.\n2. கீழே GovPay பரிவர்த்தனை எண்ணை உள்ளிடவும்.`
                              )}
                            </p>
                          </div>
                          <a
                            href="https://govpay.lk"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-5 py-2.5 text-xs font-bold shadow-md whitespace-nowrap shrink-0"
                          >
                            <span>{t(lang, 'GovPay (govpay.lk) වෙත පිවිසෙන්න', 'Pay on govpay.lk', 'govpay.lk இல் செலுத்துக')}</span>
                            <ExternalLink className="w-4 h-4 shrink-0" />
                          </a>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                            {t(lang, 'GovPay යොමු අංකය *', 'GovPay Transaction Ref *', 'GovPay குறிப்பு எண் *')}
                            <input
                              type="text"
                              required
                              value={govPayRef}
                              onChange={(e) => setGovPayRef(e.target.value)}
                              placeholder="GP-XXXXXXXX"
                              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                            {t(lang, 'බැංකුව / නාලිකාව', 'Bank / App Used', 'வங்கி / செயலி')}
                            <input
                              type="text"
                              value={govPayBank}
                              onChange={(e) => setGovPayBank(e.target.value)}
                              placeholder="BOC SmartPay / FriMi / Solo"
                              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                            {t(lang, 'ගෙවූ මුදල (රු.) *', 'Amount Paid (LKR) *', 'செலுத்திய தொகை *')}
                            <input
                              type="number"
                              min={0}
                              required
                              value={paymentAmount}
                              onChange={(e) => setPaymentAmount(e.target.value)}
                              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                            {t(lang, 'ගෙවූ දිනය *', 'Payment Date *', 'கட்டண தேதி *')}
                            <input
                              type="date"
                              required
                              value={paymentDate}
                              onChange={(e) => setPaymentDate(e.target.value)}
                              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                            />
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'බැංකු රිසිට්පත් අංකය *', 'Bank Deposit Slip No *', 'வங்கி ரசீது எண் *')}
                          <input
                            type="text"
                            value={slipRef}
                            onChange={(e) => setSlipRef(e.target.value)}
                            placeholder="SLIP-123456"
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                          />
                        </label>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'රිසිට්පත් රූප සබැඳිය (විකල්ප)', 'Receipt Image / Drive Link (Optional)', 'ரசீது இணைப்பு (விருப்பம்)')}
                          <input
                            type="url"
                            value={slipUrl}
                            onChange={(e) => setSlipUrl(e.target.value)}
                            placeholder="https://..."
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                          />
                        </label>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'තැන්පත් කළ මුදල (රු.) *', 'Deposited Amount (LKR) *', 'வைப்பிலிட்ட தொகை *')}
                          <input
                            type="number"
                            min={0}
                            required
                            value={paymentAmount}
                            onChange={(e) => setPaymentAmount(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                          />
                        </label>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {t(lang, 'තැන්පත් කළ දිනය *', 'Deposit Date *', 'தேதி *')}
                          <input
                            type="date"
                            required
                            value={paymentDate}
                            onChange={(e) => setPaymentDate(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                          />
                        </label>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <input
                        type="text"
                        value={payerRemarks}
                        onChange={(e) => setPayerRemarks(e.target.value)}
                        placeholder={t(lang, 'ගෙවීම් පිළිබඳ අමතර සටහන් (විකල්ප)', 'Additional payment notes (optional)', 'கூடுதல் குறிப்பு')}
                        className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={submittingPayment}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 text-xs font-bold shadow cursor-pointer disabled:opacity-60"
                      >
                        {payTab === 'govpay' ? <CreditCard className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                        <span>
                          {submittingPayment
                            ? t(lang, 'යවමින්...', 'Submitting...', 'சமர்ப்பிக்கிறது...')
                            : t(lang, 'ගෙවීම් විස්තර Subject Officer වෙත යවන්න', 'Submit Payment Details', 'கட்டண விவரத்தைச் சமர்ப்பி')}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

              {statusRecord.status === 'confirmed' && (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-100 text-sm font-bold">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>
                      {t(
                        lang,
                        'මෙම ශාලා වෙන්කිරීම සම්පූර්ණයෙන් තහවුරු කර ඇත! උත්සව දිනයේදී මෙම යොමු අංකය හා QR පත ඉදිරිපත් කරන්න.',
                        'This hall reservation is officially CONFIRMED! Present this Reference No. & QR Slip at the Secretariat.',
                        'இந்த மண்டப முன்பதிவு உறுதிப்படுத்தப்பட்டது! அலுவலகத்தில் இந்த QR பத்திரத்தைக் காட்டவும்.'
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{t(lang, 'තහවුරු රිසිට්පත මුද්‍රණය කරන්න', 'Print Confirmation', 'அச்சிடு')}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Search Available Halls by District & Secretariat Card (Matches attached screenshot 4) */}
      <form onSubmit={(e) => void handleSearchHalls(e)} className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-600" />
            <span>{t(lang, 'ස්ථානය අනුව ලබාගත හැකි ශාලා සොයන්න', 'Find Available Halls by Location', 'இருப்பிடம் வாரியாக மண்டபங்களைத் தேடுக')}</span>
          </h3>
          <button
            type="button"
            onClick={() => {
              setSelectedDistrictId(DEFAULT_DISTRICT_ID);
              setSelectedOfficeId('ALL');
              void handleSearchHalls(undefined, DEFAULT_DISTRICT_ID, 'ALL');
            }}
            className="text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
          >
            {t(lang, 'මාතර දිස්ත්‍රික්කයේ ශාලා පෙන්වන්න →', 'Quick View: Matara District →', 'மாத்தறை மாவட்டம் →')}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <label className="md:col-span-5 block text-xs font-bold text-slate-700 dark:text-slate-300">
            {t(lang, 'දිස්ත්‍රික්කය *', 'District *', 'மாவட்டம் *')}
            <select
              required
              value={selectedDistrictId}
              onChange={(e) => {
                setSelectedDistrictId(e.target.value);
                setSelectedOfficeId('ALL');
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
            >
              <option value="">{t(lang, '-- දිස්ත්‍රික්කය තෝරන්න --', '-- Select District --', '-- மாவட்டத்தைத் தேர்ந்தெடுக்கவும் --')}</option>
              {SRI_LANKA_DISTRICTS_25.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'si' ? d.nameSi : lang === 'ta' ? d.nameTa : d.nameEn}
                </option>
              ))}
            </select>
          </label>

          <label className="md:col-span-5 block text-xs font-bold text-slate-700 dark:text-slate-300">
            {t(lang, 'දිස්ත්‍රික් / ප්‍රාදේශීය ලේකම් කාර්යාලය', 'District Secretariat / Divisional Secretariat', 'மாவட்ட / பிரதேச செயலகம்')}
            <select
              value={selectedOfficeId}
              onChange={(e) => setSelectedOfficeId(e.target.value)}
              disabled={!selectedDistrictId}
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm disabled:opacity-60"
            >
              <option value="ALL">
                {t(lang, '-- තෝරාගත් දිස්ත්‍රික්කයේ සියලුම කාර්යාල --', '-- All Offices in Selected District --', '-- தேர்ந்தெடுத்த மாவட்டத்தின் அனைத்து அலுவலகங்களும் --')}
              </option>
              {officesInDistrict.map((off) => (
                <option key={off.id} value={off.id}>
                  {lang === 'si' ? off.nameSi : lang === 'ta' ? off.nameTa : off.nameEn}
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!selectedDistrictId || searchingHalls}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-sm font-bold shadow cursor-pointer disabled:opacity-60"
            >
              <Search className="w-4 h-4" />
              <span>{searchingHalls ? '...' : t(lang, 'ශාලා සොයන්න', 'Search Halls', 'தேடுக')}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Initial / Search Results Area */}
      {!hasSearched ? (
        <div className="glass-surface rounded-3xl py-12 px-6 text-center space-y-2">
          <MapPin className="w-9 h-9 mx-auto text-emerald-600" />
          <p className="text-base font-bold text-slate-900 dark:text-white">
            {t(
              lang,
              'ලබාගත හැකි ශාලා බැලීමට දිස්ත්‍රික්කය සහ කාර්යාලය තෝරන්න',
              'Select a District and Office to view available halls',
              'கிடைக்கும் மண்டபங்களைப் பார்க்க மாவட்டம் மற்றும் அலுவலகத்தைத் தேர்ந்தெடுக்கவும்'
            )}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {t(
              lang,
              'එම ප්‍රදේශයේ ශාලා බැලීමට ඉහතින් දිස්ත්‍රික්කයක් (සහ අවශ්‍ය නම් දිස්ත්‍රික් හෝ ප්‍රාදේශීය ලේකම් කාර්යාලයක්) තෝරන්න.',
              'Choose a District (and optionally a District Secretariat or Divisional Secretariat) above to browse halls in that location.',
              'மண்டபங்களைப் பார்க்க மேலே ஒரு மாவட்டத்தைத் தேர்ந்தெடுக்கவும்.'
            )}
          </p>
        </div>
      ) : foundHalls.length === 0 ? (
        <div className="glass-surface rounded-3xl py-12 px-6 text-center space-y-2">
          <Building2 className="w-9 h-9 mx-auto text-slate-400" />
          <p className="text-base font-bold text-slate-900 dark:text-white">
            {t(
              lang,
              'මෙම කාර්යාලය සඳහා දැනට මහජන වෙන්කිරීම් සඳහා විවෘත ශාලා නොමැත.',
              'No public halls are currently listed for this location.',
              'இந்த இடத்தில் பொது முன்பதிவுக்கு மண்டபங்கள் இல்லை.'
            )}
          </p>
          <p className="text-xs text-slate-500">
            {t(
              lang,
              'සමහර ශාලා අභ්‍යන්තර නිල කටයුතු සඳහා පමණක් වෙන්කර තිබිය හැකිය.',
              'Try selecting all offices in the district or check back later.',
              'மாவட்டத்தின் அனைத்து அலுவலகங்களையும் தேர்ந்தெடுத்து முயற்சிக்கவும்.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {foundHalls.map((h) => {
            const isSel = selectedHall?.id === h.id;
            return (
              <div
                key={h.id}
                className={`glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4 border transition ${
                  isSel
                    ? 'border-teal-600 ring-2 ring-teal-500/30'
                    : 'border-slate-200/80 dark:border-slate-700/70'
                }`}
              >
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-teal-700 dark:text-teal-300">{h.officeName}</p>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {lang === 'si' ? h.nameSi : lang === 'ta' ? h.nameTa || h.nameEn : h.nameEn}
                  </h4>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {h.capacity} {t(lang, 'ආසන', 'seats', 'இருக்கைகள்')}
                    </span>
                    {h.locationDesc && <span>· {h.locationDesc}</span>}
                  </div>
                  {h.facilities && <p className="text-xs text-slate-500 dark:text-slate-400">{h.facilities}</p>}
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 text-xs space-y-1.5">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <p className="text-[10px] text-slate-500">{t(lang, 'A/C පැය 4 / 8', 'A/C 4h / 8h', 'A/C 4h / 8h')}</p>
                        <p className="font-bold">Rs. {fmtLkr(h.halfDayRateLkr)} / {fmtLkr(h.fullDayRateLkr)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">{t(lang, 'Non-A/C පැය 4 / 8', 'Non-A/C 4h / 8h', 'Non-A/C 4h / 8h')}</p>
                        <p className="font-bold">
                          Rs. {fmtLkr(h.halfDayNoAcRateLkr ?? STANDARD_HALL_RATES.halfDayNoAcRateLkr)} / {fmtLkr(h.fullDayNoAcRateLkr ?? STANDARD_HALL_RATES.fullDayNoAcRateLkr)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">{t(lang, 'තැන්පතු', 'Deposit', 'வைப்பு')}</p>
                        <p className="font-bold">Rs. {fmtLkr(h.securityDepositLkr)}</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-slate-200/70 dark:border-slate-700/60 pt-1">
                      {t(lang, 'Projector:', 'Projector:', 'Projector:')} Rs. {fmtLkr(h.projectorFeeLkr ?? STANDARD_HALL_RATES.projectorFeeLkr)} ·{' '}
                      {t(lang, 'පොල් තෙල් පහන:', 'Oil Lamp:', 'விளக்கு:')} Rs. {fmtLkr(h.oilLampFeeLkr ?? STANDARD_HALL_RATES.oilLampFeeLkr)} ·{' '}
                      Whiteboard: Rs. {fmtLkr(h.whiteboardFeeLkr ?? STANDARD_HALL_RATES.whiteboardFeeLkr)} ·{' '}
                      <span className="font-bold text-teal-700 dark:text-teal-300">
                        {t(lang, `රාජ්‍ය ආයතන ${h.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% වට්ටම`, `Govt ${h.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% off`, `அரசு ${h.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% தள்ளுபடி`)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSelectHall(h)}
                    className="w-full rounded-xl bg-teal-600 hover:bg-teal-700 text-white py-2.5 text-xs font-bold shadow cursor-pointer"
                  >
                    {t(lang, 'ලබාගැනීම පරීක්ෂා කර වෙන්කරන්න', 'Check Availability & Reserve', 'கிடைப்பதைப் பார்த்து முன்பதிவு செய்க')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Hall: Live Calendar + Public Booking Form OR Temporary Confirmation Slip */}
      {selectedHall && (
        <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-6 border border-teal-500/30">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Landmark className="w-5 h-5 text-teal-600" />
                <span>
                  {lang === 'si' ? selectedHall.nameSi : lang === 'ta' ? selectedHall.nameTa || selectedHall.nameEn : selectedHall.nameEn}
                </span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {selectedHall.officeName} · {t(lang, `ආසන ${selectedHall.capacity}`, `Capacity: ${selectedHall.capacity}`, `கொள்ளளவு: ${selectedHall.capacity}`)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedHall(null);
                setBookingSlipResult(null);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              {t(lang, 'වසන්න', 'Close', 'மூடு')}
            </button>
          </div>

          {bookingSlipResult ? (
            <div className="max-w-xl mx-auto text-center space-y-5 py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {t(lang, 'තාවකාලික ශාලා වෙන්කිරීමේ ඉල්ලීම ලැබුණි!', 'Temporary Hall Reservation Submitted!', 'தற்காலிக மண்டப முன்பதிவு சமர்ப்பிக்கப்பட்டது!')}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {bookingSlipResult.officeName} · {bookingSlipResult.hallName}
                </p>
              </div>

              <div className="rounded-2xl border border-teal-200 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/40 p-4 space-y-2">
                <p className="text-xs font-bold uppercase text-teal-700 dark:text-teal-300">
                  {t(lang, 'යොමු අංකය (Reference No)', 'Tracking Reference No', 'குறிப்பு எண்')}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <span className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                    {bookingSlipResult.refCode}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(bookingSlipResult.refCode);
                      setCopiedRef(true);
                      setTimeout(() => setCopiedRef(false), 1800);
                    }}
                    className="rounded-lg border border-teal-300 bg-white dark:bg-slate-900 p-1.5 text-teal-700 cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                {copiedRef && (
                  <p className="text-xs font-bold text-emerald-600">{t(lang, 'පිටපත් කරන ලදී!', 'Copied!', 'நகலெடுக்கப்பட்டது!')}</p>
                )}
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {bookingSlipResult.startDate}
                  {bookingSlipResult.endDate !== bookingSlipResult.startDate ? ` → ${bookingSlipResult.endDate}` : ''} · {SLOT_LABELS[bookingSlipResult.timeSlot][lang]}
                </p>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {t(lang, 'අනුමැතියෙන් පසු ගෙවිය යුතු මුළු මුදල:', 'Total Payable After Approval:', 'ஒப்புதலுக்குப் பின் செலுத்த வேண்டிய தொகை:')} LKR {fmtLkr(bookingSlipResult.totalBilledLkr)}
                </p>
              </div>

              <div className="flex flex-col items-center gap-2">
                <div className="rounded-2xl bg-white p-3 border border-slate-200 shadow-md">
                  <QRCodeSVG value={trackDeepLink(bookingSlipResult.refCode)} size={140} level="M" includeMargin />
                </div>
                <p className="text-[11px] text-slate-500">
                  {t(
                    lang,
                    'කාර්යාල අනුමැතිය ලැබුණු පසු මෙම අංකය හෝ QR කේතය භාවිතයෙන් GovPay හෝ බැංකු රිසිට්පත මගින් ගෙවීම් කළ හැක.',
                    'Once approved by the Secretariat, use this Reference No. or QR code to pay via GovPay or Bank Deposit Slip.',
                    'அலுவலகம் அங்கீகரித்ததும் இந்த எண் மூலம் GovPay அல்லது வங்கி ரசீது வழியாகக் கட்டணம் செலுத்தலாம்.'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t(lang, 'තාවකාලික රිසිට්පත මුද්‍රණය කරන්න', 'Print Temporary Slip', 'அச்சிடு')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const code = bookingSlipResult.refCode;
                    setLookupRef(code);
                    setBookingSlipResult(null);
                    setSelectedHall(null);
                    void handleLookupStatus(code);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{t(lang, 'තත්ත්වය / ගෙවීම් පරීක්ෂා කරන්න', 'Track & Pay Status', 'நிலையைப் பார்')}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Real-time Availability Calendar (PII-Free) */}
              <div className="xl:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-teal-600" />
                    <span>{t(lang, 'සජීවී ලබාගැනීමේ දින දර්ශනය', 'Real-Time Availability Calendar', 'கிடைக்கும் தன்மை நாட்காட்டி')}</span>
                  </h4>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 p-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-bold min-w-[100px] text-center">
                      {calMonth.toLocaleString(lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US', {
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 p-1 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {loadingSlots ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    {t(lang, 'දින දර්ශනය පූරණය වෙමින්...', 'Loading availability...', 'ஏற்றுகிறது...')}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-500">
                      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                        <div key={i}>{d}</div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {calendarDays.map((cell, idx) => {
                        if (!cell.dateStr) {
                          return <div key={`e-${idx}`} className="h-12 rounded-lg bg-slate-50/40 dark:bg-slate-900/20" />;
                        }
                        const daySlots = hallSlots.filter(
                          (s) => s.startDate <= cell.dateStr! && cell.dateStr! <= s.endDate
                        );
                        const hasFull = daySlots.some((s) => s.timeSlot === 'full_day');
                        const hasAm = daySlots.some((s) => s.timeSlot === 'half_day_am');
                        const hasPm = daySlots.some((s) => s.timeSlot === 'half_day_pm');
                        const cellBg = hasFull || (hasAm && hasPm)
                          ? 'bg-rose-100 border-rose-300 text-rose-900 dark:bg-rose-950/60 dark:border-rose-700 dark:text-rose-200'
                          : hasAm || hasPm
                            ? 'bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-950/60 dark:border-amber-700 dark:text-amber-200'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200';
                        return (
                          <button
                            key={cell.dateStr}
                            type="button"
                            onClick={() => {
                              setStartDate(cell.dateStr!);
                              setEndDate(cell.dateStr!);
                            }}
                            className={`h-12 rounded-lg border p-1 flex flex-col items-center justify-between text-xs font-bold cursor-pointer ${cellBg}`}
                          >
                            <span>{cell.dayNum}</span>
                            <span className="text-[9px] font-semibold leading-none">
                              {hasFull || (hasAm && hasPm)
                                ? t(lang, 'වෙන්ව ඇත', 'Full', 'நிரம்பியது')
                                : hasAm
                                  ? 'PM Free'
                                  : hasPm
                                    ? 'AM Free'
                                    : t(lang, 'හිස්', 'Open', 'காலி')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" /> {t(lang, 'විවෘතයි', 'Available', 'காலி')}</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-500 inline-block" /> {t(lang, 'අර්ධ වශයෙන් වෙන්ව ඇත', 'Partial', 'பகுதி')}</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-500 inline-block" /> {t(lang, 'සම්පූර්ණයෙන් වෙන්ව ඇත', 'Booked', 'நிரம்பியது')}</span>
                </div>
              </div>

              {/* Public Reservation Form */}
              <form onSubmit={handleSubmitPublicBooking} className="xl:col-span-7 space-y-4">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {t(lang, 'වෙන්කිරීමේ අයදුම්පත', 'Reservation Request Form', 'முன்பதிவு விண்ணப்பப் படிவம்')}
                </h4>

                {bookingError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-bold text-rose-800">
                    {bookingError}
                  </div>
                )}

                {bookingConflicts.length > 0 && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 px-4 py-2.5 text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{t(lang, 'තෝරාගත් දිනය සහ වේලාව දැනටමත් වෙන්කර ඇත!', 'Selected date and slot is already reserved!', 'தேர்ந்தெடுக்கப்பட்ட நேரம் ஏற்கனவே முன்பதிவு செய்யப்பட்டுள்ளது!')}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'ආරම්භක දිනය *', 'Start Date *', 'தொடக்க தேதி *')}
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (endDate < e.target.value) setEndDate(e.target.value);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'අවසන් දිනය *', 'End Date *', 'முடிவு தேதி *')}
                    <input
                      type="date"
                      required
                      min={startDate}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'වේලාව *', 'Time Slot *', 'நேரம் *')}
                    <select
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value as HallTimeSlot)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option value="full_day">{SLOT_LABELS.full_day[lang]}</option>
                      <option value="half_day_am">{SLOT_LABELS.half_day_am[lang]}</option>
                      <option value="half_day_pm">{SLOT_LABELS.half_day_pm[lang]}</option>
                    </select>
                  </label>
                </div>

                {/* A/C Mode, Extra Hours, Equipment & Govt Discount */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        {t(lang, 'වායුසමීකරණ තේරීම', 'A/C Selection', 'குளிரூட்டல் தேர்வு')}
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAcMode('ac')}
                          className={`rounded-lg py-1.5 px-2 font-bold border cursor-pointer ${
                            acMode === 'ac'
                              ? 'bg-teal-600 text-white border-teal-600'
                              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {t(lang, 'A/C සහිත', 'With A/C', 'A/C உடன்')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAcMode('non_ac')}
                          className={`rounded-lg py-1.5 px-2 font-bold border cursor-pointer ${
                            acMode === 'non_ac'
                              ? 'bg-teal-600 text-white border-teal-600'
                              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {t(lang, 'Non-A/C', 'Non-A/C', 'Non-A/C')}
                        </button>
                      </div>
                    </div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300">
                      {t(
                        lang,
                        `අමතර පැය ගණන (Rs. ${acMode === 'ac' ? selectedHall.overtimeHourlyLkr : (selectedHall.overtimeNoAcHourlyLkr ?? STANDARD_HALL_RATES.overtimeNoAcHourlyLkr)}/පැය)`,
                        `Extra Hours (Rs. ${acMode === 'ac' ? selectedHall.overtimeHourlyLkr : (selectedHall.overtimeNoAcHourlyLkr ?? STANDARD_HALL_RATES.overtimeNoAcHourlyLkr)}/hr)`,
                        'மேலதிக மணி நேரம்'
                      )}
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={extraHours}
                        onChange={(e) => setExtraHours(Math.max(0, Math.min(12, Number(e.target.value) || 0)))}
                        className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useProjector}
                        onChange={(e) => setUseProjector(e.target.checked)}
                        className="rounded border-slate-300 text-teal-600"
                      />
                      <span>
                        Projector (+Rs. {fmtLkr(selectedHall.projectorFeeLkr ?? STANDARD_HALL_RATES.projectorFeeLkr)})
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useOilLamp}
                        onChange={(e) => setUseOilLamp(e.target.checked)}
                        className="rounded border-slate-300 text-teal-600"
                      />
                      <span>
                        {t(lang, 'පොල් තෙල් පහන', 'Oil Lamp', 'குத்துவிளக்கு')} (+Rs. {fmtLkr(selectedHall.oilLampFeeLkr ?? STANDARD_HALL_RATES.oilLampFeeLkr)})
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useWhiteboard}
                        onChange={(e) => setUseWhiteboard(e.target.checked)}
                        className="rounded border-slate-300 text-teal-600"
                      />
                      <span>
                        Whiteboard (+Rs. {fmtLkr(selectedHall.whiteboardFeeLkr ?? STANDARD_HALL_RATES.whiteboardFeeLkr)})
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold text-teal-800 dark:text-teal-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isGovernmentOrg}
                        onChange={(e) => setIsGovernmentOrg(e.target.checked)}
                        className="rounded border-teal-400 text-teal-600"
                      />
                      <span>
                        {t(
                          lang,
                          `රාජ්‍ය ආයතනයක් (${selectedHall.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% වට්ටම)`,
                          `Government Institution (${selectedHall.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% off hall fee)`,
                          `அரசு நிறுவனம் (${selectedHall.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% தள்ளுபடி)`
                        )}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Live Pricing Box */}
                <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 p-3 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {t(lang, `දින ${pricingPreview.days}`, `${pricingPreview.days} Day(s)`, `${pricingPreview.days} நாள்`)} ·{' '}
                      {acMode === 'ac' ? 'A/C' : 'Non-A/C'} ·{' '}
                      {t(lang, 'ශාලා ගාස්තුව:', 'Hall Fee:', 'கட்டணம்:')}{' '}
                      <strong>LKR {fmtLkr(pricingPreview.hallFeeLkr)}</strong>
                      {pricingPreview.discountLkr > 0 && (
                        <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                          {' '}(-{fmtLkr(pricingPreview.discountLkr)})
                        </span>
                      )}
                      {pricingPreview.extraHoursFeeLkr > 0 && (
                        <> + {t(lang, 'අමතර පැය:', 'Extra:', 'மேலதிக:')} <strong>{fmtLkr(pricingPreview.extraHoursFeeLkr)}</strong></>
                      )}
                      {pricingPreview.equipmentFeeLkr > 0 && (
                        <> + {t(lang, 'උපකරණ:', 'Equipment:', 'உபகரணம்:')} <strong>{fmtLkr(pricingPreview.equipmentFeeLkr)}</strong></>
                      )}
                      {' '}+ {t(lang, 'තැන්පතුව:', 'Deposit:', 'வைப்பு:')} <strong>LKR {fmtLkr(pricingPreview.depositLkr)}</strong>
                    </span>
                    <span className="text-sm font-extrabold text-teal-800 dark:text-teal-200">
                      {t(lang, 'මුළු ගාස්තුව:', 'Total:', 'மொத்தம்:')} LKR {fmtLkr(pricingPreview.totalBilledLkr)}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400">
                    {t(
                      lang,
                      '* ආරක්ෂක තැන්පතුව උත්සවය අවසන් වී ශාලාව පරීක්ෂා කිරීමෙන් පසු ආපසු ගෙවනු ලැබේ.',
                      '* Security deposit is refundable after post-event inspection.',
                      '* பாதுகாப்பு வைப்பு நிகழ்ச்சிக்குப் பிறகு திருப்பித் தரப்படும்.'
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'උත්සවය / වැඩසටහනේ නම *', 'Event / Program Title *', 'நிகழ்ச்சித் தலைப்பு *')}
                    <input
                      type="text"
                      required
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'ආයතනය / සංවිධානය (විකල්ප)', 'Organization / Group (Optional)', 'நிறுவனம் (விருப்பம்)')}
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'අයදුම්කරුගේ නම *', 'Applicant Name *', 'விண்ணப்பதாரர் பெயர் *')}
                    <input
                      type="text"
                      required
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'ජා.හැ.අංකය (NIC) *', 'NIC Number *', 'NIC எண் *')}
                    <input
                      type="text"
                      required
                      value={applicantNic}
                      onChange={(e) => setApplicantNic(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'දුරකථන අංකය *', 'Phone Number *', 'தொலைபேசி எண் *')}
                    <input
                      type="tel"
                      required
                      value={applicantPhone}
                      onChange={(e) => setApplicantPhone(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'ඊමේල් (විකල්ප)', 'Email (Optional)', 'மின்னஞ்சல்')}
                    <input
                      type="email"
                      value={applicantEmail}
                      onChange={(e) => setApplicantEmail(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, 'ලිපිනය (විකල්ප)', 'Address (Optional)', 'முகவரி')}
                    <input
                      type="text"
                      value={applicantAddress}
                      onChange={(e) => setApplicantAddress(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t(lang, `පිරිස (උපරිම ${selectedHall.capacity}) *`, `Attendees (Max ${selectedHall.capacity}) *`, `நபர்கள் (அதிகபட்சம் ${selectedHall.capacity}) *`)}
                    <input
                      type="number"
                      min={1}
                      max={selectedHall.capacity}
                      required
                      value={expectedAttendees}
                      onChange={(e) => setExpectedAttendees(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </label>
                </div>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t(lang, 'විශේෂ අවශ්‍යතා / සටහන්', 'Special Requirements / Purpose', 'சிறப்புத் தேவைகள் / குறிப்பு')}
                  <textarea
                    rows={2}
                    value={purposeNotes}
                    onChange={(e) => setPurposeNotes(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingBooking || bookingConflicts.length > 0}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-6 py-2.5 text-sm font-bold shadow cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {submittingBooking
                        ? t(lang, 'ඉල්ලීම යවමින්...', 'Submitting...', 'சமர்ப்பிக்கிறது...')
                        : t(lang, 'ශාලා වෙන්කිරීමේ ඉල්ලීම යොමු කරන්න', 'Submit Hall Reservation Request', 'முன்பதிவு விண்ணப்பத்தைச் சமர்ப்பி')}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
