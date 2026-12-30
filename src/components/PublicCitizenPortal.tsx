import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FilePlus2,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  AppointmentStatus,
  CitizenRequestRecord,
  CitizenRequestStatus,
  CitizenServiceCategory,
  CitizenStatusIndexRecord,
  ServiceAppointmentRecord,
} from '../types';
import {
  APPOINTMENT_TIME_SLOTS,
  bookServiceAppointment,
  buildSmsHref,
  buildWhatsAppHref,
  CITIZEN_BRANCH_OPTIONS,
  DEFAULT_DISTRICT_ID,
  DEFAULT_OFFICE_ID,
  deleteCitizenRequest,
  deleteServiceAppointment,
  IAU_CONTACT_INFO,
  listCitizenRequests,
  listServiceAppointments,
  lookupCitizenStatus,
  normalizeSlPhone,
  submitCitizenRequest,
  updateCitizenRequestStatus,
  updateServiceAppointmentStatus,
} from '../services/digitalGovernanceService';
import { AccessibilityToolbar } from './AccessibilityToolbar';
import { SriLankaEmblem } from './SriLankaEmblem';
import { PublicHallReservationView } from './PublicHallReservationView';
import { CustomerFeedbackWorkspace } from './CustomerFeedbackWorkspace';

const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

const SERVICE_CATEGORIES: { id: CitizenServiceCategory; si: string; en: string; ta: string; defaultBranch: string }[] = [
  { id: 'certificate', si: 'සහතික පත්‍ර (උප්පැන්න / විවාහ / මරණ / පදිංචි)', en: 'Certificates (Birth / Marriage / Death / Residence)', ta: 'சான்றிதழ்கள் (பிறப்பு / திருமணம் / இறப்பு)', defaultBranch: '04. Registrar' },
  { id: 'permit_license', si: 'බලපත්‍ර සහ අවසර පත්‍ර (පාලන අංශය)', en: 'Permits & Licenses (Administration)', ta: 'அனுமதிப்பத்திரங்கள் (நிருவாகம்)', defaultBranch: '02. Administration' },
  { id: 'land_matter', si: 'ඉඩම් කටයුතු සහ ඔප්පු (ඉඩම් අංශය)', en: 'Land Matters & Deeds (Lands)', ta: 'காணி விடயங்கள் (காணி)', defaultBranch: '06. Lands' },
  { id: 'business_reg', si: 'ව්‍යාපාර ලියාපදිංචිය (පාලන අංශය)', en: 'Business Registration (Administration)', ta: 'வணிகப் பதிவு (நிருவாகம்)', defaultBranch: '02. Administration' },
  { id: 'social_welfare', si: 'ආබාධිත / වැඩිහිටි / සමාජ සේවා (සමාජ සේවා අංශය)', en: 'Disability / Elderly / Social Services', ta: 'மாற்றுத்திறனாளி / முதியோர் / சமூக சேவை', defaultBranch: '09. Social Services' },
  { id: 'general_inquiry', si: 'පොදු විමසීම් සහ පැමිණිලි (පාලන අංශය)', en: 'General Inquiry & Complaints (Administration)', ta: 'பொது விசாரணை / முறைப்பாடு (நிருவாகம்)', defaultBranch: '02. Administration' },
];

const STATUS_BADGE: Record<string, { className: string; si: string; en: string; ta: string }> = {
  submitted: { className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200', si: 'ලැබුණි', en: 'Submitted', ta: 'சமர்ப்பிக்கப்பட்டது' },
  in_review: { className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200', si: 'පරීක්ෂා කෙරේ', en: 'In Review', ta: 'பரிசீலனையில்' },
  approved: { className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200', si: 'අනුමතයි', en: 'Approved', ta: 'அங்கீகரிக்கப்பட்டது' },
  completed: { className: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200', si: 'අවසන්', en: 'Completed', ta: 'நிறைவடைந்தது' },
  rejected: { className: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200', si: 'ප්‍රතික්ෂේපයි', en: 'Rejected', ta: 'நிராகரிக்கப்பட்டது' },
  booked: { className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200', si: 'වෙන්කර ඇත', en: 'Booked', ta: 'முன்பதிவு செய்யப்பட்டது' },
  confirmed: { className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200', si: 'තහවුරුයි', en: 'Confirmed', ta: 'உறுதிப்படுத்தப்பட்டது' },
  cancelled: { className: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200', si: 'අවලංගුයි', en: 'Cancelled', ta: 'ரத்து செய்யப்பட்டது' },
};

interface PublicCitizenPortalProps {
  mode: 'public' | 'staff';
  initialPublicTab?: 'apply' | 'track' | 'appointment' | 'iau' | 'hall_reservation' | 'feedback';
  initialKioskMode?: boolean;
  lang: AppLanguage;
  onChangeLang?: (lang: AppLanguage) => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onBackToStaffLogin?: () => void;
  officeId?: string;
  districtId?: string;
  officeName?: string;
  actorUid?: string;
  actorName?: string;
  canDelete?: boolean;
}

export const PublicCitizenPortal: React.FC<PublicCitizenPortalProps> = ({
  mode,
  initialPublicTab,
  initialKioskMode,
  lang,
  onChangeLang,
  darkMode,
  onToggleDarkMode,
  onBackToStaffLogin,
  officeId = DEFAULT_OFFICE_ID,
  districtId = DEFAULT_DISTRICT_ID,
  officeName = 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
  actorUid = '',
  actorName = '',
  canDelete = false,
}) => {
  // Public tabs
  const [publicTab, setPublicTab] = useState<'apply' | 'track' | 'appointment' | 'iau' | 'hall_reservation' | 'feedback'>(() => {
    if (initialPublicTab) return initialPublicTab;
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const tab = sp.get('tab');
      if (tab === 'iau' || tab === 'track' || tab === 'appointment' || tab === 'hall_reservation' || tab === 'feedback') return tab;
      if (sp.get('portal') === 'feedback' || sp.get('kiosk') === 'feedback' || sp.get('kiosk') === '1') return 'feedback';
      if (sp.get('portal') === 'hall-reservation' || sp.get('hallRef')) return 'hall_reservation';
      if (sp.get('ref')) return 'track';
    }
    return 'apply';
  });
  const [kioskMode, setKioskMode] = useState<boolean>(() => {
    if (typeof initialKioskMode === 'boolean') return initialKioskMode;
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return sp.get('kiosk') === '1' || sp.get('kiosk') === 'feedback';
  });
  const initialHallRef = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('hallRef') || '').trim();
  }, []);
  const [showIauPoster, setShowIauPoster] = useState(false);

  useEffect(() => {
    if (initialPublicTab) {
      setPublicTab(initialPublicTab);
      setConfirmation(null);
      setFormError(null);
    }
  }, [initialPublicTab]);

  useEffect(() => {
    if (typeof initialKioskMode === 'boolean') {
      setKioskMode(initialKioskMode);
    }
  }, [initialKioskMode]);

  // Apply online form
  const [serviceCategory, setServiceCategory] = useState<CitizenServiceCategory>('certificate');
  const [serviceType, setServiceType] = useState('');
  const [branchName, setBranchName] = useState('04. Registrar');
  const [citizenName, setCitizenName] = useState('');
  const [nic, setNic] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gnDiv, setGnDiv] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    kind: 'request' | 'appointment';
    refCode: string;
    serviceType: string;
    branchName: string;
    summary: string;
  } | null>(null);

  // Appointment form
  const [apptBranch, setApptBranch] = useState('04. Registrar');
  const [apptService, setApptService] = useState('');
  const [apptName, setApptName] = useState('');
  const [apptNic, setApptNic] = useState('');
  const [apptPhone, setApptPhone] = useState('');
  const [apptDate, setApptDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [apptSlot, setApptSlot] = useState(APPOINTMENT_TIME_SLOTS[0]);
  const [apptNotes, setApptNotes] = useState('');

  // Status tracker
  const [trackRef, setTrackRef] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('ref') || '';
    }
    return '';
  });
  const [tracking, setTracking] = useState(false);
  const [trackResult, setTrackResult] = useState<CitizenStatusIndexRecord | null>(null);
  const [trackNotFound, setTrackNotFound] = useState(false);

  // Staff mode state
  const [staffTab, setStaffTab] = useState<'requests' | 'appointments'>('requests');
  const [requests, setRequests] = useState<CitizenRequestRecord[]>([]);
  const [appointments, setAppointments] = useState<ServiceAppointmentRecord[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [staffFeedback, setStaffFeedback] = useState<string | null>(null);

  // Edit modal (staff)
  const [editingReq, setEditingReq] = useState<CitizenRequestRecord | null>(null);
  const [editReqStatus, setEditReqStatus] = useState<CitizenRequestStatus>('in_review');
  const [editPublicNote, setEditPublicNote] = useState('');
  const [editInternalNote, setEditInternalNote] = useState('');

  const [editingAppt, setEditingAppt] = useState<ServiceAppointmentRecord | null>(null);
  const [editApptStatus, setEditApptStatus] = useState<AppointmentStatus>('confirmed');
  const [editApptDate, setEditApptDate] = useState('');
  const [editApptSlot, setEditApptSlot] = useState(APPOINTMENT_TIME_SLOTS[0]);
  const [editApptNote, setEditApptNote] = useState('');
  const [editApptSmsMsg, setEditApptSmsMsg] = useState('');
  const [lastSavedNotify, setLastSavedNotify] = useState<{
    citizenName: string;
    phone: string;
    message: string;
    refCode: string;
  } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [savingUpdate, setSavingUpdate] = useState(false);

  const [copiedRef, setCopiedRef] = useState(false);

  const loadStaffData = useCallback(async () => {
    if (mode !== 'staff') return;
    setLoadingStaff(true);
    try {
      const [reqs, appts] = await Promise.all([
        listCitizenRequests(officeId),
        listServiceAppointments(officeId),
      ]);
      setRequests(reqs);
      setAppointments(appts);
    } catch (err) {
      setStaffFeedback(err instanceof Error ? err.message : 'Failed to load citizen queue.');
    } finally {
      setLoadingStaff(false);
    }
  }, [mode, officeId]);

  useEffect(() => {
    void loadStaffData();
  }, [loadStaffData]);

  const handleTrackSubmit = useCallback(
    async (overrideRef?: string) => {
      const queryRef = (overrideRef ?? trackRef).trim().toUpperCase();
      if (!queryRef) return;
      setTracking(true);
      setTrackNotFound(false);
      setTrackResult(null);
      try {
        const res = await lookupCitizenStatus(queryRef);
        if (!res) {
          setTrackNotFound(true);
        } else {
          setTrackResult(res);
        }
      } catch {
        setTrackNotFound(true);
      } finally {
        setTracking(false);
      }
    },
    [trackRef]
  );

  useEffect(() => {
    if (mode === 'public' && typeof window !== 'undefined') {
      const initialRef = new URLSearchParams(window.location.search).get('ref');
      if (initialRef) {
        void handleTrackSubmit(initialRef);
      }
    }
  }, [mode, handleTrackSubmit]);

  const handleCategoryChange = (cat: CitizenServiceCategory) => {
    setServiceCategory(cat);
    const meta = SERVICE_CATEGORIES.find((c) => c.id === cat);
    if (meta) setBranchName(meta.defaultBranch);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!citizenName.trim() || !nic.trim() || !phone.trim() || !serviceType.trim() || description.trim().length < 5) {
      setFormError(
        tr(
          lang,
          'කරුණාකර අනිවාර්ය සියලු කොටස් නිවැරදිව සම්පූර්ණ කරන්න (විස්තරය අවම අකුරු 5ක්).',
          'Please complete all required fields (description at least 5 characters).',
          'தயவுசெய்து அனைத்து தேவையான புலங்களையும் நிரப்பவும்.'
        )
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitCitizenRequest({
        officeId,
        districtId,
        serviceCategory,
        serviceType,
        branchName,
        citizenName,
        nic,
        phone,
        address,
        gramaNiladhariDiv: gnDiv,
        description,
      });
      setConfirmation({
        kind: 'request',
        refCode: res.refCode,
        serviceType: serviceType.trim(),
        branchName,
        summary: `${res.submittedDate}`,
      });
      setServiceType('');
      setCitizenName('');
      setNic('');
      setPhone('');
      setAddress('');
      setGnDiv('');
      setDescription('');
    } catch {
      setFormError(
        tr(
          lang,
          'අයදුම්පත යැවීමට නොහැකි විය. අන්තර්ජාල සම්බන්ධතාවය පරීක්ෂා කර නැවත උත්සාහ කරන්න.',
          'Could not submit application. Please check your connection and retry.',
          'விண்ணப்பத்தை அனுப்ப முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!apptName.trim() || !apptNic.trim() || !apptPhone.trim() || !apptService.trim() || !apptDate) {
      setFormError(
        tr(
          lang,
          'කරුණාකර වේලාව වෙන්කිරීමට අනිවාර්ය සියලු තොරතුරු ඇතුළත් කරන්න.',
          'Please complete all required appointment fields.',
          'தயவுசெய்து அனைத்து முன்பதிவு விவரங்களையும் நிரப்பவும்.'
        )
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await bookServiceAppointment({
        officeId,
        districtId,
        branchName: apptBranch,
        serviceType: apptService,
        citizenName: apptName,
        nic: apptNic,
        phone: apptPhone,
        preferredDate: apptDate,
        timeSlot: apptSlot,
        notes: apptNotes,
      });
      setConfirmation({
        kind: 'appointment',
        refCode: res.refCode,
        serviceType: apptService.trim(),
        branchName: apptBranch,
        summary: res.slotSummary,
      });
      setApptService('');
      setApptName('');
      setApptNic('');
      setApptPhone('');
      setApptNotes('');
    } catch {
      setFormError(
        tr(
          lang,
          'වේලාව වෙන්කිරීමට නොහැකි විය. නැවත උත්සාහ කරන්න.',
          'Could not book appointment. Please try again.',
          'முன்பதிவு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRequestUpdate = async () => {
    if (!editingReq) return;
    setSavingUpdate(true);
    try {
      await updateCitizenRequestStatus({
        refCode: editingReq.refCode,
        status: editReqStatus,
        publicNote: editPublicNote,
        internalRemarks: editInternalNote,
        actorUid,
        actorName: actorName || 'Officer',
      });
      setEditingReq(null);
      setStaffFeedback(
        tr(lang, 'තත්ත්වය යාවත්කාලීන කරන ලදී (මහජන QR පුවරුවටද සමමුහුර්ත විය).', 'Status updated and synced to public tracking index.', 'நிலை புதுப்பிக்கப்பட்டது.')
      );
      await loadStaffData();
    } catch (err) {
      setStaffFeedback(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const buildApptMessage = useCallback(
    (
      appt: ServiceAppointmentRecord,
      status: AppointmentStatus,
      date: string,
      slot: string,
      note: string
    ) => {
      const noteLine = note.trim() ? `\nසටහන: ${note.trim()}` : '';
      if (status === 'confirmed') {
        return `මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය\nඔබගේ හමුවීම අනුමත කර ඇත (CONFIRMED).\nයොමු අංකය: ${appt.refCode}\nඅංශය: ${appt.branchName}\nදිනය/වේලාව: ${date} · ${slot}${noteLine}\nකරුණාකර මුල් NIC සහ QR රිසිට්පත රැගෙන එන්න.`;
      }
      if (status === 'cancelled') {
        return `මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය\nඔබගේ හමුවීම අවලංගු කර ඇත (CANCELLED).\nයොමු අංකය: ${appt.refCode}\nඅංශය: ${appt.branchName}${noteLine}\nවෙනත් දිනයක් සඳහා මාර්ගගතව නැවත වෙන්කර ගන්න.`;
      }
      if (status === 'completed') {
        return `මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය\nඔබගේ හමුවීම සාර්ථකව අවසන් විය (COMPLETED).\nයොමු අංකය: ${appt.refCode}${noteLine}\nස්තුතියි.`;
      }
      return `මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය\nඔබගේ හමුවීම් දැනුම්දීම.\nයොමු අංකය: ${appt.refCode}\nඅංශය: ${appt.branchName}\nදිනය/වේලාව: ${date} · ${slot}${noteLine}`;
    },
    []
  );

  const handleSaveApptUpdate = async () => {
    if (!editingAppt) return;
    setSavingUpdate(true);
    try {
      const targetDate = editApptDate || editingAppt.preferredDate;
      const targetSlot = editApptSlot || editingAppt.timeSlot;
      await updateServiceAppointmentStatus({
        refCode: editingAppt.refCode,
        status: editApptStatus,
        publicNote: editApptNote,
        preferredDate: targetDate,
        timeSlot: targetSlot,
        actorUid,
        actorName: actorName || 'Officer',
      });
      const finalMsg =
        editApptSmsMsg.trim() ||
        buildApptMessage(editingAppt, editApptStatus, targetDate, targetSlot, editApptNote);
      setLastSavedNotify({
        citizenName: editingAppt.citizenName,
        phone: editingAppt.phone,
        message: finalMsg,
        refCode: editingAppt.refCode,
      });
      setEditingAppt(null);
      setStaffFeedback(
        tr(
          lang,
          'හමුවීම් තත්ත්වය යාවත්කාලීන කරන ලදී. පහත බොත්තම්වලින් SMS / WhatsApp පණිවිඩය අදාළ පුරවැසියාට යවන්න.',
          'Appointment updated. Use the SMS / WhatsApp buttons below to notify the citizen.',
          'முன்பதிவு புதுப்பிக்கப்பட்டது. SMS / WhatsApp மூலம் அறிவிக்கவும்.'
        )
      );
      await loadStaffData();
    } catch (err) {
      setStaffFeedback(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const filteredRequests = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.refCode.toLowerCase().includes(q) ||
        r.citizenName.toLowerCase().includes(q) ||
        r.nic.toLowerCase().includes(q) ||
        r.serviceType.toLowerCase().includes(q) ||
        r.branchName.toLowerCase().includes(q)
      );
    });
  }, [requests, staffSearch, statusFilter]);

  const filteredAppointments = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return appointments.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.refCode.toLowerCase().includes(q) ||
        a.citizenName.toLowerCase().includes(q) ||
        a.nic.toLowerCase().includes(q) ||
        a.serviceType.toLowerCase().includes(q) ||
        a.branchName.toLowerCase().includes(q)
      );
    });
  }, [appointments, staffSearch, statusFilter]);

  const getPublicVerifyUrl = (refCode: string) => {
    if (typeof window === 'undefined') return refCode;
    return `${window.location.origin}/?view=citizen&ref=${encodeURIComponent(refCode)}`;
  };

  const handleCopyRef = async (refCode: string) => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const renderConfirmation = () => {
    if (!confirmation) return null;
    const verifyUrl = getPublicVerifyUrl(confirmation.refCode);
    return (
      <div className="glass-surface rounded-3xl p-6 sm:p-8 text-center space-y-5 max-w-xl mx-auto">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {confirmation.kind === 'request'
              ? tr(lang, 'ඔබගේ අයදුම්පත සාර්ථකව ලැබුණි!', 'Application Submitted Successfully!', 'விண்ணப்பம் வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது!')
              : tr(lang, 'ඔබගේ හමුවීම් වේලාව වෙන්කරන ලදී!', 'Appointment Booked Successfully!', 'சந்திப்பு நேரம் முன்பதிவு செய்யப்பட்டது!')}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {officeName}
          </p>
        </div>

        <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4 dark:border-violet-800 dark:bg-violet-950/40">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
            {tr(lang, 'යොමු අංකය (Tracking Reference)', 'Tracking Reference Code', 'கண்காணிப்பு எண்')}
          </p>
          <div className="mt-1 flex items-center justify-center gap-2">
            <span className="font-mono text-2xl font-extrabold tracking-wider text-slate-900 dark:text-white">
              {confirmation.refCode}
            </span>
            <button
              type="button"
              onClick={() => handleCopyRef(confirmation.refCode)}
              aria-label={tr(lang, 'අංකය පිටපත් කරන්න', 'Copy reference code', 'நகலெடு')}
              className="rounded-lg border border-violet-300 bg-white p-1.5 text-violet-700 hover:bg-violet-100 dark:border-violet-700 dark:bg-slate-900 dark:text-violet-300"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
          {copiedRef && (
            <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {tr(lang, 'පිටපත් කරන ලදී!', 'Copied!', 'நகலெடுக்கப்பட்டது!')}
            </p>
          )}
          <div className="mt-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <p><strong>{confirmation.serviceType}</strong></p>
            <p>{confirmation.branchName} · {confirmation.summary}</p>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-2">
          <div className="rounded-2xl bg-white p-3 shadow-md border border-slate-200">
            <QRCodeSVG value={verifyUrl} size={148} level="M" includeMargin />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {tr(
              lang,
              'මෙම QR කේතය ස්කෑන් කර ඕනෑම වේලාවක තත්ත්වය පරීක්ෂා කළ හැක (පුද්ගලික තොරතුරු ප්‍රදර්ශනය නොවේ).',
              'Scan this QR anytime to verify status (no personal data is exposed publicly).',
              'எப்போது வேண்டுமானாலும் நிலையைச் சரிபார்க்க இந்த QR ஐ ஸ்கேன் செய்யவும்.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
          >
            <Printer className="h-4 w-4" />
            {tr(lang, 'රිසිට්පත මුද්‍රණය කරන්න', 'Print Slip', 'அச்சிடு')}
          </button>
          <button
            type="button"
            onClick={() => {
              const code = confirmation.refCode;
              setConfirmation(null);
              setTrackRef(code);
              setPublicTab('track');
              void handleTrackSubmit(code);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-300 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:border-violet-700 dark:text-violet-300 dark:hover:bg-violet-950/50"
          >
            <Search className="h-4 w-4" />
            {tr(lang, 'තත්ත්වය පරීක්ෂා කරන්න', 'Track Status', 'நிலையைக் கண்காணிக்க')}
          </button>
          <button
            type="button"
            onClick={() => setConfirmation(null)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            {tr(lang, 'නව අයදුම්පතක්', 'New Submission', 'புதிய விண்ணப்பம்')}
          </button>
        </div>
      </div>
    );
  };

  // --- STAFF REVIEW QUEUE MODE ---
  if (mode === 'staff') {
    const publicPortalUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/?view=citizen` : '/?view=citizen';
    const openRequests = requests.filter((r) => r.status === 'submitted' || r.status === 'in_review').length;
    const activeAppts = appointments.filter((a) => a.status === 'booked' || a.status === 'confirmed').length;

    return (
      <div className="space-y-5">
        <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
              <ShieldCheck className="h-6 w-6 text-violet-600 dark:text-violet-400" />
              {tr(lang, 'මහජන e-සේවා සහ හමුවීම් පාලනය', 'Citizen e-Services & Appointments Queue', 'பொது e-சேவை மற்றும் சந்திப்புகள்')}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {tr(
                lang,
                'කාර්යාලයට පැමිණීමකින් තොරව මහජනතාව එවන අයදුම්පත් සහ වෙන්කරගත් හමුවීම් මෙහිදී පරීක්ෂා කර QR තත්ත්වය යාවත්කාලීන කරන්න.',
                'Review online citizen applications and booked appointments. Updates sync instantly to the PII-free public QR status tracker.',
                'இணைய விண்ணப்பங்கள் மற்றும் சந்திப்புகளை இங்கே பரிசீலித்து புதுப்பிக்கவும்.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={publicPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow hover:bg-violet-700"
            >
              <ExternalLink className="h-4 w-4" />
              {tr(lang, 'මහජන පෝටලය විවෘත කරන්න', 'Open Public Portal', 'பொது இணையதளத்தைத் திற')}
            </a>
            <button
              type="button"
              onClick={() => void loadStaffData()}
              disabled={loadingStaff}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw className={`h-4 w-4 ${loadingStaff ? 'animate-spin' : ''}`} />
              {tr(lang, 'නැවුම් කරන්න', 'Refresh', 'புதுப்பி')}
            </button>
          </div>
        </div>

        {staffFeedback && (
          <div className="flex items-center justify-between rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-medium text-violet-900 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-100">
            <span>{staffFeedback}</span>
            <button type="button" onClick={() => setStaffFeedback(null)} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="glass-card-subtle rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(lang, 'මුළු අයදුම්පත්', 'Total Requests', 'மொத்த விண்ணப்பங்கள்')}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{requests.length}</p>
          </div>
          <div className="glass-card-subtle rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(lang, 'පරීක්ෂාවට ඇති (Pending)', 'Pending Review', 'நிலுவையில் உள்ளவை')}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-600 dark:text-amber-400">{openRequests}</p>
          </div>
          <div className="glass-card-subtle rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(lang, 'මුළු හමුවීම්', 'Total Appointments', 'மொத்த சந்திப்புகள்')}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{appointments.length}</p>
          </div>
          <div className="glass-card-subtle rounded-2xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr(lang, 'ක්‍රියාකාරී හමුවීම්', 'Active Bookings', 'செயலில் உள்ளவை')}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{activeAppts}</p>
          </div>
        </div>

        <div className="glass-surface rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="inline-flex rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  setStaffTab('requests');
                  setStatusFilter('all');
                }}
                className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition ${
                  staffTab === 'requests'
                    ? 'bg-white text-violet-700 shadow dark:bg-slate-900 dark:text-violet-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tr(lang, `අයදුම්පත් (${requests.length})`, `Applications (${requests.length})`, `விண்ணப்பங்கள் (${requests.length})`)}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStaffTab('appointments');
                  setStatusFilter('all');
                }}
                className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition ${
                  staffTab === 'appointments'
                    ? 'bg-white text-violet-700 shadow dark:bg-slate-900 dark:text-violet-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tr(lang, `හමුවීම් (${appointments.length})`, `Appointments (${appointments.length})`, `சந்திப்புகள் (${appointments.length})`)}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder={tr(lang, 'යොමු අංකය / NIC / නම...', 'Search ref, NIC, name...', 'தேடு...')}
                  className="rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="all">{tr(lang, 'සියලු තත්ත්ව', 'All Status', 'அனைத்தும்')}</option>
                {staffTab === 'requests' ? (
                  <>
                    <option value="submitted">Submitted</option>
                    <option value="in_review">In Review</option>
                    <option value="approved">Approved</option>
                    <option value="completed">Completed</option>
                    <option value="rejected">Rejected</option>
                  </>
                ) : (
                  <>
                    <option value="booked">Booked</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {staffTab === 'requests' ? (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <th className="py-2.5 pr-3">Ref</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'පුරවැසියා / NIC', 'Citizen / NIC', 'பெயர் / NIC')}</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'සේවාව / අංශය', 'Service / Branch', 'சேவை / பிரிவு')}</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'දිනය', 'Date', 'தேதி')}</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                    <th className="py-2.5 text-right">{tr(lang, 'ක්‍රියා', 'Action', 'செயல்')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRequests.map((r) => {
                    const badge = STATUS_BADGE[r.status] || STATUS_BADGE.submitted;
                    return (
                      <tr key={r.id} className="hover:bg-violet-50/40 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 font-mono text-xs font-bold text-violet-700 dark:text-violet-300">
                          {r.refCode}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{r.citizenName}</div>
                          <div className="text-xs text-slate-500">{r.nic} · {r.phone}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-800 dark:text-slate-100">{r.serviceType}</div>
                          <div className="text-xs text-slate-500">{r.branchName}</div>
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-600 dark:text-slate-300">{r.submittedDate}</td>
                        <td className="py-3 pr-3">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.className}`}>
                            {tr(lang, badge.si, badge.en, badge.ta)}
                          </span>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReq(r);
                              setEditReqStatus(r.status);
                              setEditPublicNote(r.publicNote || '');
                              setEditInternalNote(r.internalRemarks || '');
                            }}
                            className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-bold text-white hover:bg-violet-700"
                          >
                            {tr(lang, 'යාවත්කාලීන', 'Update', 'புதுப்பி')}
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteCitizenRequest(r.refCode);
                                await loadStaffData();
                              }}
                              aria-label="Delete request"
                              className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRequests.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                        {tr(lang, 'තවමත් අයදුම්පත් ලැබී නොමැත.', 'No citizen applications found.', 'விண்ணப்பங்கள் எதுவும் இல்லை.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <th className="py-2.5 pr-3">Ref</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'පුරවැසියා / NIC', 'Citizen / NIC', 'பெயர் / NIC')}</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'සේවාව / අංශය', 'Service / Branch', 'சேவை / பிரிவு')}</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'දිනය සහ වේලාව', 'Date & Slot', 'தேதி மற்றும் நேரம்')}</th>
                    <th className="py-2.5 pr-3">{tr(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                    <th className="py-2.5 text-right">{tr(lang, 'ක්‍රියා', 'Action', 'செயல்')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAppointments.map((a) => {
                    const badge = STATUS_BADGE[a.status] || STATUS_BADGE.booked;
                    return (
                      <tr key={a.id} className="hover:bg-violet-50/40 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 font-mono text-xs font-bold text-violet-700 dark:text-violet-300">
                          {a.refCode}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{a.citizenName}</div>
                          <div className="text-xs text-slate-500">{a.nic} · {a.phone}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-800 dark:text-slate-100">{a.serviceType}</div>
                          <div className="text-xs text-slate-500">{a.branchName}</div>
                        </td>
                        <td className="py-3 pr-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                          {a.preferredDate} · {a.timeSlot}
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.className}`}>
                            {tr(lang, badge.si, badge.en, badge.ta)}
                          </span>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAppt(a);
                              setEditApptStatus(a.status);
                              setEditApptDate(a.preferredDate);
                              setEditApptSlot(a.timeSlot);
                              setEditApptNote(a.publicNote || '');
                              setEditApptSmsMsg(
                                buildApptMessage(a, a.status, a.preferredDate, a.timeSlot, a.publicNote || '')
                              );
                            }}
                            className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-bold text-white hover:bg-violet-700"
                          >
                            {tr(lang, 'යාවත්කාලීන / SMS', 'Update / SMS', 'புதுப்பி / SMS')}
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteServiceAppointment(a.refCode);
                                await loadStaffData();
                              }}
                              aria-label="Delete appointment"
                              className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredAppointments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                        {tr(lang, 'තවමත් හමුවීම් වෙන්කර නොමැත.', 'No appointments booked yet.', 'சந்திப்புகள் எதுவும் இல்லை.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Update Request Modal */}
        {editingReq && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {editingReq.refCode}
                  </h3>
                  <p className="text-xs text-slate-500">{editingReq.citizenName} · {editingReq.serviceType}</p>
                </div>
                <button type="button" onClick={() => setEditingReq(null)} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <p className="font-semibold mb-1">{tr(lang, 'විස්තරය:', 'Description:', 'விபரம்:')}</p>
                <p>{editingReq.description}</p>
              </div>
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {tr(lang, 'තත්ත්වය (Status)', 'Status', 'நிலை')}
                  <select
                    value={editReqStatus}
                    onChange={(e) => setEditReqStatus(e.target.value as CitizenRequestStatus)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="submitted">Submitted (ලැබුණි)</option>
                    <option value="in_review">In Review (පරීක්ෂා කෙරේ)</option>
                    <option value="approved">Approved (අනුමතයි)</option>
                    <option value="completed">Completed (අවසන්)</option>
                    <option value="rejected">Rejected (ප්‍රතික්ෂේපයි)</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {tr(lang, 'මහජන සටහන (QR පරීක්ෂාවේදී පෙන්වයි — පුද්ගලික තොරතුරු නොලියන්න)', 'Public Note (visible on QR tracker — no PII)', 'பொதுக் குறிப்பு')}
                  <textarea
                    rows={2}
                    value={editPublicNote}
                    onChange={(e) => setEditPublicNote(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {tr(lang, 'අභ්‍යන්තර නිලධාරී සටහන (Internal Only)', 'Internal Officer Remarks', 'உள்நாட்டுக் குறிப்பு')}
                  <textarea
                    rows={2}
                    value={editInternalNote}
                    onChange={(e) => setEditInternalNote(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingReq(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">
                  {tr(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="button"
                  disabled={savingUpdate}
                  onClick={() => void handleSaveRequestUpdate()}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {savingUpdate ? '...' : tr(lang, 'සුරකින්න', 'Save Update', 'சேமி')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Post-Save Quick Citizen SMS / WhatsApp Notification Bar */}
        {lastSavedNotify && (
          <div className="fixed bottom-4 right-4 z-50 w-[92vw] max-w-md rounded-2xl border border-emerald-300 bg-white p-4 shadow-2xl dark:border-emerald-700 dark:bg-slate-900 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  {tr(lang, 'පුරවැසියාට දැනුම්දීම යවන්න', 'Notify Citizen Now', 'குடிமகனுக்கு அறிவிக்கவும்')}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {lastSavedNotify.refCode} · {lastSavedNotify.citizenName} ({lastSavedNotify.phone})
                </p>
              </div>
              <button type="button" onClick={() => setLastSavedNotify(null)} aria-label="Close notification">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildSmsHref(lastSavedNotify.phone, lastSavedNotify.message)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700"
              >
                <Send className="h-3.5 w-3.5" />
                {tr(lang, 'SMS යවන්න', 'Send SMS', 'SMS அனுப்பு')}
              </a>
              <a
                href={buildWhatsAppHref(lastSavedNotify.phone, lastSavedNotify.message)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
              <a
                href={normalizeSlPhone(lastSavedNotify.phone).telHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5" />
                Call
              </a>
            </div>
          </div>
        )}

        {/* Update Appointment Modal */}
        {editingAppt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm overflow-y-auto">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 my-auto">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{editingAppt.refCode}</h3>
                  <p className="text-xs text-slate-500">
                    {editingAppt.citizenName} · {editingAppt.phone} · {editingAppt.branchName}
                  </p>
                </div>
                <button type="button" onClick={() => setEditingAppt(null)} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {tr(lang, 'තත්ත්වය', 'Status', 'நிலை')}
                  <select
                    value={editApptStatus}
                    onChange={(e) => {
                      const next = e.target.value as AppointmentStatus;
                      setEditApptStatus(next);
                      setEditApptSmsMsg(buildApptMessage(editingAppt, next, editApptDate, editApptSlot, editApptNote));
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="booked">Booked (වෙන්කර ඇත)</option>
                    <option value="confirmed">Confirmed (අනුමතයි)</option>
                    <option value="completed">Completed (අවසන්)</option>
                    <option value="cancelled">Cancelled (අවලංගුයි)</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {tr(lang, 'දිනය (වෙනස් කළ හැක)', 'Date (Reschedule)', 'தேதி')}
                  <input
                    type="date"
                    value={editApptDate}
                    onChange={(e) => {
                      const d = e.target.value;
                      setEditApptDate(d);
                      setEditApptSmsMsg(buildApptMessage(editingAppt, editApptStatus, d, editApptSlot, editApptNote));
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {tr(lang, 'වේලාව', 'Time Slot', 'நேரம்')}
                  <select
                    value={editApptSlot}
                    onChange={(e) => {
                      const s = e.target.value;
                      setEditApptSlot(s);
                      setEditApptSmsMsg(buildApptMessage(editingAppt, editApptStatus, editApptDate, s, editApptNote));
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {APPOINTMENT_TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>{slot}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'මහජන සටහන (QR Tracker එකේ පෙන්වයි)', 'Public Note (shown on QR tracker)', 'பொதுக் குறிப்பு')}
                <textarea
                  rows={2}
                  value={editApptNote}
                  onChange={(e) => {
                    const n = e.target.value;
                    setEditApptNote(n);
                    setEditApptSmsMsg(buildApptMessage(editingAppt, editApptStatus, editApptDate, editApptSlot, n));
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </label>

              <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3 space-y-2 dark:border-sky-800 dark:bg-sky-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                    {tr(lang, 'SMS / WhatsApp පණිවිඩය (Editable)', 'SMS / WhatsApp Message', 'SMS / WhatsApp செய்தி')}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditApptStatus('confirmed');
                        setEditApptSmsMsg(buildApptMessage(editingAppt, 'confirmed', editApptDate, editApptSlot, editApptNote));
                      }}
                      className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditApptStatus('cancelled');
                        setEditApptSmsMsg(buildApptMessage(editingAppt, 'cancelled', editApptDate, editApptSlot, editApptNote));
                      }}
                      className="rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditApptSmsMsg(
                          `මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය\nහමුවීම් වේලාව වෙනස් කර ඇත (RESCHEDULED).\nයොමු අංකය: ${editingAppt.refCode}\nනව දිනය/වේලාව: ${editApptDate} · ${editApptSlot}${editApptNote.trim() ? `\nසටහන: ${editApptNote.trim()}` : ''}`
                        )
                      }
                      className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800"
                    >
                      Change Time
                    </button>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={editApptSmsMsg}
                  onChange={(e) => setEditApptSmsMsg(e.target.value)}
                  className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs dark:border-sky-800 dark:bg-slate-900 dark:text-white"
                />
                <div className="flex flex-wrap gap-2">
                  <a
                    href={buildSmsHref(editingAppt.phone, editApptSmsMsg)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {tr(lang, 'SMS යවන්න', 'Send SMS', 'SMS அனுப்பு')}
                  </a>
                  <a
                    href={buildWhatsAppHref(editingAppt.phone, editApptSmsMsg)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                  <a
                    href={normalizeSlPhone(editingAppt.phone).telHref}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Call
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(editApptSmsMsg);
                        setCopiedMsg(true);
                        setTimeout(() => setCopiedMsg(false), 1800);
                      } catch {
                        // ignore
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedMsg ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {tr(
                    lang,
                    'සටහන: මෙය ඔබගේ දුරකථනයේ / පරිගණකයේ SMS / WhatsApp හරහා සෘජුවම පණිවිඩය විවෘත කරයි. ස්වයංක්‍රීය (Background) SMS සඳහා Notify.lk / Text.lk / Dialog eSMS API ගිණුමක් සම්බන්ධ කළ හැක.',
                    'Note: Opens your device SMS/WhatsApp pre-filled with the message. Automatic background SMS requires a Sri Lankan SMS Gateway API (Notify.lk / Text.lk / Dialog eSMS).',
                    'தானியங்கி SMS அனுப்ப SMS Gateway API (Notify.lk / Text.lk / Dialog eSMS) தேவை.'
                  )}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setEditingAppt(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">
                  {tr(lang, 'අවලංගු', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="button"
                  disabled={savingUpdate}
                  onClick={() => void handleSaveApptUpdate()}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {savingUpdate ? '...' : tr(lang, 'සුරකින්න (Save & Sync)', 'Save & Sync', 'சேமி')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- STANDALONE TABLET KIOSK MODE (ONLY FEEDBACK CARD SHOWN) ---
  if (mode === 'public' && publicTab === 'feedback' && kioskMode) {
    return (
      <CustomerFeedbackWorkspace
        mode="kiosk"
        lang={lang}
        onChangeLang={onChangeLang}
        darkMode={darkMode}
        onToggleDarkMode={onToggleDarkMode}
        officeId={officeId}
        districtId={districtId}
        officeName={officeName}
        onExitKiosk={() => {
          setKioskMode(false);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('kiosk');
            window.history.replaceState({}, '', url.pathname + url.search);
          }
        }}
      />
    );
  }

  // --- PUBLIC NO-LOGIN CITIZEN PORTAL ---
  return (
    <div className="min-h-screen app-aura-bg text-slate-900 dark:text-slate-100">
      <a href="#main-content" className="skip-to-content">
        {tr(lang, 'ප්‍රධාන අන්තර්ගතයට යන්න', 'Skip to main content', 'முதன்மை உள்ளடக்கத்திற்குச் செல்')}
      </a>
      <header className="sticky top-0 z-50 border-b border-violet-200/70 bg-white/85 backdrop-blur-lg dark:border-slate-800 dark:bg-slate-950/85 no-print">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <SriLankaEmblem className="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-violet-700 dark:text-violet-300">
                {tr(lang, 'මහජන ඩිජිටල් සේවා පෝටලය', 'Public Citizen e-Service Portal', 'பொது e-சேவை இணையதளம்')}
              </p>
              <p className="truncate text-sm font-extrabold">{officeName}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onChangeLang && (
              <div className="hidden sm:inline-flex rounded-full border border-violet-200 bg-white/90 p-0.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-900">
                {(['si', 'en', 'ta'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onChangeLang(code)}
                    className={`rounded-full px-2.5 py-1 transition ${
                      lang === code ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {code === 'si' ? 'සිං' : code === 'en' ? 'EN' : 'த'}
                  </button>
                ))}
              </div>
            )}
            <AccessibilityToolbar lang={lang} compact />
            {onToggleDarkMode && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Toggle dark mode"
                className="rounded-full border border-violet-200 bg-white/80 p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}
            {onBackToStaffLogin && (
              <button
                type="button"
                onClick={onBackToStaffLogin}
                className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tr(lang, 'නිලධාරී පිවිසුම', 'Staff Sign-In', 'அதிகாரி நுழைவு')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className={`mx-auto px-4 py-6 sm:py-8 space-y-6 ${publicTab === 'hall_reservation' ? 'max-w-5xl' : 'max-w-4xl'}`}>
        <div className="text-center space-y-2 no-print">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {tr(
              lang,
              'කාර්යාලයට නොපැමිණ සේවා ලබා ගන්න',
              'Access Government Services Without Visiting',
              'அலுவலகம் வராமல் அரசு சேவைகளைப் பெறுங்கள்'
            )}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            {tr(
              lang,
              '2027 ඩිජිටල් රාජ්‍ය පරිවර්තන වැඩපිළිවෙළ යටතේ අන්තර්ජාලයෙන් අයදුම් කරන්න, QR යොමු අංකයකින් තත්ත්වය බලන්න, හෝ හමුවීම් වේලාවක් වෙන්කර ගන්න.',
              'Submit requests online, track progress with a privacy-safe QR reference code, or reserve an appointment slot in advance.',
              'இணையத்தில் விண்ணப்பிக்கவும், QR எண்ணில் நிலையைப் பார்க்கவும் அல்லது சந்திப்பு நேரத்தை முன்பதிவு செய்யவும்.'
            )}
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 rounded-2xl border border-violet-200/80 bg-white/70 p-1.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/70 no-print">
          <button
            type="button"
            onClick={() => {
              setPublicTab('apply');
              setConfirmation(null);
              setFormError(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              publicTab === 'apply'
                ? 'bg-violet-600 text-white shadow'
                : 'text-slate-700 hover:bg-violet-50 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <FilePlus2 className="h-4 w-4 shrink-0" />
            <span>{tr(lang, 'අයදුම් කරන්න', 'Apply Online', 'விண்ணப்பிக்க')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPublicTab('track');
              setConfirmation(null);
              setFormError(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              publicTab === 'track'
                ? 'bg-violet-600 text-white shadow'
                : 'text-slate-700 hover:bg-violet-50 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="h-4 w-4 shrink-0" />
            <span>{tr(lang, 'තත්ත්වය / QR', 'Track / Verify', 'நிலை / QR')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPublicTab('appointment');
              setConfirmation(null);
              setFormError(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              publicTab === 'appointment'
                ? 'bg-violet-600 text-white shadow'
                : 'text-slate-700 hover:bg-violet-50 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Calendar className="h-4 w-4 shrink-0" />
            <span>{tr(lang, 'හමුවීම් වේලාවක්', 'Appointment', 'சந்திப்பு')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPublicTab('iau');
              setConfirmation(null);
              setFormError(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              publicTab === 'iau'
                ? 'bg-sky-700 text-white shadow'
                : 'text-sky-800 hover:bg-sky-50 dark:text-sky-200 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{tr(lang, 'අභ්‍යන්තර කටයුතු (IAU)', 'Internal Affairs', 'உள் விவகார (IAU)')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPublicTab('hall_reservation');
              setConfirmation(null);
              setFormError(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              publicTab === 'hall_reservation'
                ? 'bg-teal-600 text-white shadow'
                : 'text-teal-800 hover:bg-teal-50 dark:text-teal-200 dark:hover:bg-slate-800'
            }`}
          >
            <Building2 className="h-4 w-4 shrink-0" />
            <span>{tr(lang, 'ශාලා වෙන්කිරීම', 'Hall Booking', 'மண்டபம்')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPublicTab('feedback');
              setConfirmation(null);
              setFormError(null);
            }}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              publicTab === 'feedback'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-indigo-800 hover:bg-indigo-50 dark:text-indigo-200 dark:hover:bg-slate-800'
            }`}
          >
            <Star className="h-4 w-4 shrink-0" />
            <span>{tr(lang, 'ප්‍රතිවාර', 'Feedback', 'கருத்து')}</span>
          </button>
        </div>

        {confirmation ? (
          renderConfirmation()
        ) : publicTab === 'feedback' ? (
          <CustomerFeedbackWorkspace
            mode="public"
            lang={lang}
            onChangeLang={onChangeLang}
            darkMode={darkMode}
            onToggleDarkMode={onToggleDarkMode}
            officeId={officeId}
            districtId={districtId}
            officeName={officeName}
          />
        ) : publicTab === 'hall_reservation' ? (
          <PublicHallReservationView lang={lang} initialRefCode={initialHallRef} />
        ) : publicTab === 'apply' ? (
          <form onSubmit={handleSubmitRequest} className="glass-surface rounded-3xl p-5 sm:p-7 space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              {tr(lang, 'මාර්ගගත සේවා අයදුම්පත', 'Online Service Application', 'இணைய சேவை விண்ணப்பம்')}
            </h2>

            {formError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'සේවා වර්ගය *', 'Service Category *', 'சேவை வகை *')}
                <select
                  value={serviceCategory}
                  onChange={(e) => handleCategoryChange(e.target.value as CitizenServiceCategory)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {tr(lang, c.si, c.en, c.ta)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'අදාළ අංශය *', 'Responsible Branch *', 'சம்பந்தப்பட்ட பிரிவு *')}
                <select
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {CITIZEN_BRANCH_OPTIONS.map((b) => (
                    <option key={b.id} value={b.en}>
                      {tr(lang, b.si, b.en, b.ta)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {tr(lang, 'අවශ්‍ය සේවාව කෙටියෙන් *', 'Requested Service Title *', 'வேண்டப்படும் சேவை *')}
              <input
                type="text"
                required
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                placeholder={tr(lang, 'උදා: උප්පැන්න සහතික පිටපතක් / ව්‍යාපාර නාම ලියාපදිංචිය', 'e.g., Certified copy of Birth Certificate', 'எ.கா., பிறப்பு சான்றிதழ் நகல்')}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'සම්පූර්ණ නම *', 'Full Name *', 'முழுப் பெயர் *')}
                <input
                  type="text"
                  required
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'ජා.හැ.අංකය (NIC) *', 'NIC Number *', 'தேசிய அடையாள அட்டை *')}
                <input
                  type="text"
                  required
                  value={nic}
                  onChange={(e) => setNic(e.target.value)}
                  placeholder="901234567V"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'දුරකථන අංකය *', 'Phone Number *', 'தொலைபேசி எண் *')}
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07X-XXXXXXX"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'ලිපිනය', 'Address', 'முகவரி')}
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'ග්‍රාම නිලධාරී වසම', 'Grama Niladhari Division', 'கிராம உத்தியோகத்தர் பிரிவு')}
                <input
                  type="text"
                  value={gnDiv}
                  onChange={(e) => setGnDiv(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {tr(lang, 'ඉල්ලීමේ විස්තරය *', 'Request Details *', 'கோரிக்கை விபரம் *')}
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <a
                href="https://govpay.lk"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-300"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {tr(lang, 'GovPay නිල ගෙවීම් ද්වාරය (govpay.lk)', 'Official GovPay Portal (govpay.lk)', 'அதிகாரப்பூர்வ GovPay (govpay.lk)')}
              </a>
              <button
                type="submit"
                disabled={submitting}
                className="glass-cta rounded-xl px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {submitting
                  ? tr(lang, 'යවමින් පවතී...', 'Submitting...', 'அனுப்புகிறது...')
                  : tr(lang, 'අයදුම්පත යොමු කරන්න', 'Submit Application', 'விண்ணப்பத்தைச் சமர்ப்பி')}
              </button>
            </div>
          </form>
        ) : publicTab === 'track' ? (
          <div className="glass-surface rounded-3xl p-5 sm:p-7 space-y-5">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Search className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              {tr(lang, 'තත්ත්වය සහ QR යොමු අංකය පරීක්ෂා කරන්න', 'Track Application or Verify QR Reference', 'விண்ணப்ப நிலை / QR சரிபார்ப்பு')}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleTrackSubmit();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={trackRef}
                onChange={(e) => setTrackRef(e.target.value)}
                placeholder="MDS-2027-XXXXXX / APT-2027-XXXXXX"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-mono text-sm uppercase dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="submit"
                disabled={tracking}
                className="glass-cta rounded-xl px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {tracking ? '...' : tr(lang, 'පරීක්ෂා කරන්න', 'Check Status', 'சரிபார்')}
              </button>
            </form>

            {trackNotFound && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                {tr(
                  lang,
                  'මෙම යොමු අංකයට අදාළ වාර්තාවක් හමු නොවීය. කරුණාකර අංකය නිවැරදි දැයි නැවත පරීක්ෂා කරන්න.',
                  'No record found for this reference code. Please check the code and try again.',
                  'இந்தக் குறிப்பு எண்ணுக்குப் பதிவு எதுவும் இல்லை.'
                )}
              </div>
            )}

            {trackResult && (
              <div className="rounded-2xl border border-emerald-200 bg-white/90 p-5 dark:border-emerald-800 dark:bg-slate-900/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-lg font-extrabold text-violet-700 dark:text-violet-300">
                    {trackResult.refCode}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      (STATUS_BADGE[trackResult.status] || STATUS_BADGE.submitted).className
                    }`}
                  >
                    {tr(
                      lang,
                      (STATUS_BADGE[trackResult.status] || STATUS_BADGE.submitted).si,
                      (STATUS_BADGE[trackResult.status] || STATUS_BADGE.submitted).en,
                      (STATUS_BADGE[trackResult.status] || STATUS_BADGE.submitted).ta
                    )}
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-xs text-slate-500">{tr(lang, 'සේවාව:', 'Service:', 'சேவை:')}</span>{' '}
                    <strong>{trackResult.serviceType}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">{tr(lang, 'අංශය:', 'Branch:', 'பிரிவு:')}</span>{' '}
                    <strong>{trackResult.branchName}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">{tr(lang, 'යොමු කළ දිනය:', 'Submitted:', 'தேதி:')}</span>{' '}
                    <strong>{trackResult.submittedDate}</strong>
                  </div>
                  {trackResult.appointmentSlot && (
                    <div>
                      <span className="text-xs text-slate-500">{tr(lang, 'හමුවීම් වේලාව:', 'Slot:', 'நேரம்:')}</span>{' '}
                      <strong>{trackResult.appointmentSlot}</strong>
                    </div>
                  )}
                </div>
                {trackResult.publicNote && (
                  <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {trackResult.publicNote}
                  </div>
                )}
                <p className="text-[11px] text-slate-500">
                  {tr(
                    lang,
                    'පුද්ගලිකත්වය ආරක්ෂා කිරීම සඳහා නම, NIC හෝ දුරකථන අංක මෙහි ප්‍රදර්ශනය නොකෙරේ.',
                    'For your privacy, personal details (name, NIC, phone) are never displayed publicly.',
                    'தனியுரிமைக்காக தனிப்பட்ட விவரங்கள் இங்கே காட்டப்படவில்லை.'
                  )}
                </p>
              </div>
            )}
          </div>
        ) : publicTab === 'iau' ? (
          <div className="glass-surface rounded-3xl overflow-hidden shadow-xl">
            {/* Official IAU Header Banner */}
            <div className="bg-gradient-to-r from-sky-800 to-blue-700 px-6 py-5 text-white space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 border border-white/25">
                    <ShieldCheck className="h-7 w-7 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-extrabold">
                      {tr(lang, 'අභ්‍යන්තර කටයුතු ඒකකය (IAU)', 'Internal Affairs Unit (IAU)', 'உள் விவகார அலகு (IAU)')}
                    </h2>
                    <p className="text-xs sm:text-sm text-sky-100">
                      {tr(
                        lang,
                        'සුපිළිපන් රාජ්‍ය සේවයක් සඳහා ඔබත් දායක වන්න · ' + IAU_CONTACT_INFO.unitCode,
                        'Integrity in Public Service · Divisional Secretariat Matara (Four Gravets)',
                        'நேர்மையான அரசாங்க சேவைக்கு நீங்களும் பங்களியுங்கள்'
                      )}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-extrabold text-white">
                  {tr(lang, 'රහස්‍යභාවය සුරැකේ', 'Confidential', 'இரகசியம் காக்கப்படும்')}
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-7 space-y-6">
              {/* Alert Prompts */}
              <div className="grid sm:grid-cols-3 gap-2.5 text-center text-xs sm:text-sm font-bold text-sky-900 dark:text-sky-100">
                <div className="rounded-2xl bg-sky-100/90 border border-sky-200 px-3 py-3 dark:bg-sky-950/60 dark:border-sky-800">
                  {tr(lang, 'අල්ලස් ඉල්ලනවාද?', 'Demanding bribes?', 'இலஞ்சம் கேட்கிறார்களா?')}
                </div>
                <div className="rounded-2xl bg-sky-100/90 border border-sky-200 px-3 py-3 dark:bg-sky-950/60 dark:border-sky-800">
                  {tr(lang, 'දූෂණ ක්‍රියාවක් සිදුකරනවාද?', 'Any corrupt act?', 'ஊழல் நடவடிக்கை?')}
                </div>
                <div className="rounded-2xl bg-sky-100/90 border border-sky-200 px-3 py-3 dark:bg-sky-950/60 dark:border-sky-800">
                  {tr(lang, 'වෙනත් අක්‍රමිකතාවක් සිදුකරනවාද?', 'Other irregularity?', 'வேறு முறைகேடுகள்?')}
                </div>
              </div>

              <div className="grid gap-6 md:grid-cols-12 items-start">
                {/* Direct One-Tap Contacts */}
                <div className="md:col-span-7 space-y-3">
                  <p className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                    {tr(
                      lang,
                      'එසේ නම් අභ්‍යන්තර කටයුතු ඒකකයට වහාම දැනුම් දෙන්න:',
                      'Report confidentially to the Internal Affairs Unit:',
                      'அப்படியானால் உள் விவகார அலகுக்குத் தெரிவியுங்கள்:'
                    )}
                  </p>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <a
                      href={`tel:${IAU_CONTACT_INFO.phoneE164}`}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm hover:border-blue-500 hover:bg-blue-50 transition dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                        <Phone className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {tr(lang, 'ඇමතුමක් ගන්න (Call)', 'Direct Call', 'அழைக்க')}
                        </p>
                        <p className="text-base font-extrabold text-slate-900 dark:text-white tracking-wide">
                          {IAU_CONTACT_INFO.phoneDisplay}
                        </p>
                      </div>
                    </a>

                    <a
                      href={buildWhatsAppHref(
                        IAU_CONTACT_INFO.phoneDisplay,
                        'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය - අභ්‍යන්තර කටයුතු ඒකකය (IAU) වෙත රහස්‍ය දැනුම්දීමක්:'
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 shadow-sm hover:border-emerald-500 hover:bg-emerald-100 transition dark:border-emerald-800 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                        <MessageCircle className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {tr(lang, 'WhatsApp පණිවිඩයක්', 'WhatsApp Message', 'WhatsApp செய்தி')}
                        </p>
                        <p className="text-base font-extrabold text-emerald-950 dark:text-emerald-100 tracking-wide">
                          {IAU_CONTACT_INFO.phoneDisplay}
                        </p>
                      </div>
                    </a>
                  </div>

                  <a
                    href={`mailto:${IAU_CONTACT_INFO.email}?subject=${encodeURIComponent('IAU Confidential Report - Matara Four Gravets DS')}`}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm hover:border-violet-500 hover:bg-violet-50 transition dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {tr(lang, 'ඊමේල් පණිවිඩයක් යවන්න (Email)', 'Send Confidential Email', 'மின்னஞ்சல் அனுப்ப')}
                      </p>
                      <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                        {IAU_CONTACT_INFO.email}
                      </p>
                    </div>
                  </a>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/70">
                      <MapPin className="h-5 w-5 text-rose-600 shrink-0" />
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(lang, 'ලිපිනය', 'Location', 'இடம்')}
                        </p>
                        <p className="text-sm font-bold">{IAU_CONTACT_INFO.address}</p>
                      </div>
                    </div>

                    <a
                      href={`tel:${IAU_CONTACT_INFO.ciabocHotline}`}
                      className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 hover:bg-rose-100 transition dark:border-rose-800 dark:bg-rose-950/50"
                    >
                      <Phone className="h-5 w-5 text-rose-600 shrink-0" />
                      <div>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
                          CIABOC Hotline
                        </p>
                        <p className="text-lg font-extrabold text-rose-700 dark:text-rose-200">
                          {IAU_CONTACT_INFO.ciabocHotline}
                        </p>
                      </div>
                    </a>
                  </div>

                  <div className="rounded-2xl bg-rose-600 px-4 py-3 text-center text-xs sm:text-sm font-bold text-white shadow">
                    {tr(
                      lang,
                      'ඔබගේ රහස්‍යභාවය සුරැකීමට අපි බැඳී සිටින්නෙමු.',
                      'We are strictly committed to protecting your confidentiality.',
                      'உங்களது இரகசியத்தன்மையைப் பாதுகாப்பதற்கு நாங்கள் கட்டுப்பட்டுள்ளோம்.'
                    )}
                  </div>
                </div>

                {/* High-Contrast Scannable QR Code Panel */}
                <div className="md:col-span-5 flex flex-col items-center rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900 space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-sky-800 dark:text-sky-300">
                    {tr(lang, 'ජනාධිපති කාර්යාල නිල පැමිණිලි QR කේතය', 'Official Complaint QR Code', 'அதிகாரப்பூர்வ QR குறியீடு')}
                  </p>
                  <div className="rounded-2xl border-2 border-slate-900 bg-white p-3 shadow-inner">
                    <QRCodeSVG
                      value={IAU_CONTACT_INFO.complaintFormUrl}
                      size={196}
                      level="M"
                      bgColor="#FFFFFF"
                      fgColor="#000000"
                      includeMargin
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 break-all font-mono">
                    {IAU_CONTACT_INFO.complaintFormUrl}
                  </p>
                  <a
                    href={IAU_CONTACT_INFO.complaintFormUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-sky-800"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {tr(lang, 'පැමිණිලි පෝරමය කෙලින්ම විවෘත කරන්න', 'Open Official Complaint Form', 'முறைப்பாட்டுப் படிவத்தைத் திற')}
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowIauPoster((v) => !v)}
                    className="text-xs font-bold text-sky-700 underline hover:text-sky-900 dark:text-sky-300"
                  >
                    {showIauPoster
                      ? tr(lang, 'නිල පෝස්ටරය සඟවන්න', 'Hide Official Poster', 'சுவரொட்டியை மறை')
                      : tr(lang, 'නිල පෝස්ටරය සහ QR පින්තූරය බලන්න', 'View Official Poster & QR', 'அதிகாரப்பூர்வ சுவரொட்டியைப் பார்')}
                  </button>
                </div>
              </div>

              {showIauPoster && (
                <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <img
                    src={IAU_CONTACT_INFO.posterImage}
                    alt="Internal Affairs Unit Official Poster"
                    className="w-full rounded-2xl border border-slate-200 shadow"
                  />
                  <img
                    src={IAU_CONTACT_INFO.officialQrImage}
                    alt="Internal Affairs Unit Official QR DVMTRF"
                    className="w-full rounded-2xl border border-slate-200 shadow bg-white"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleBookAppointment} className="glass-surface rounded-3xl p-5 sm:p-7 space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Calendar className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              {tr(lang, 'මාර්ගගත හමුවීම් වේලාවක් වෙන්කරන්න', 'Book an Office Appointment Online', 'அலுவலக சந்திப்பு நேரத்தை முன்பதிவு செய்க')}
            </h2>

            {formError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'අංශය *', 'Branch *', 'பிரிவு *')}
                <select
                  value={apptBranch}
                  onChange={(e) => setApptBranch(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {CITIZEN_BRANCH_OPTIONS.map((b) => (
                    <option key={b.id} value={b.en}>
                      {tr(lang, b.si, b.en, b.ta)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'අවශ්‍ය සේවාව *', 'Service Purpose *', 'சேவை நோக்கம் *')}
                <input
                  type="text"
                  required
                  value={apptService}
                  onChange={(e) => setApptService(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'නම *', 'Full Name *', 'பெயர் *')}
                <input
                  type="text"
                  required
                  value={apptName}
                  onChange={(e) => setApptName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'NIC අංකය *', 'NIC *', 'NIC *')}
                <input
                  type="text"
                  required
                  value={apptNic}
                  onChange={(e) => setApptNic(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'දුරකථනය *', 'Phone *', 'தொலைபேசி *')}
                <input
                  type="tel"
                  required
                  value={apptPhone}
                  onChange={(e) => setApptPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'දිනය *', 'Preferred Date *', 'விரும்பும் தேதி *')}
                <input
                  type="date"
                  required
                  value={apptDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setApptDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {tr(lang, 'වේලාව *', 'Time Slot *', 'நேரம் *')}
                <select
                  value={apptSlot}
                  onChange={(e) => setApptSlot(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {APPOINTMENT_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              {tr(lang, 'අමතර සටහන්', 'Notes (Optional)', 'கூடுதல் குறிப்பு')}
              <textarea
                rows={2}
                value={apptNotes}
                onChange={(e) => setApptNotes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="glass-cta rounded-xl px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {submitting
                  ? tr(lang, 'වෙන්කරමින්...', 'Booking...', 'முன்பதிவு செய்கிறது...')
                  : tr(lang, 'වේලාව වෙන්කරන්න', 'Confirm Appointment', 'சந்திப்பை உறுதிப்படுத்து')}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
