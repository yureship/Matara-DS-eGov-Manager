import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FolderOpen,
  IdCard,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { OfficerNameBoardAndIdCardModal } from '../../../components/OfficerNameBoardAndIdCard';
import { pfmsApi } from '../services/apiClient';
import {
  AuthSession,
  StaffDocumentLink,
  StaffRecord,
  SubjectOfficerContact,
  TrilingualLang,
  UserAccount,
} from '../types/staff';
import { getUi } from '../utils/i18n';
import {
  canAttachStaffDoc,
  canDeleteStaffDoc,
  canEditStaffRecord,
  computeHrAlerts,
  exportStaffToTsv,
  formatDateIso,
  formatTelHref,
  formatWhatsAppLink,
  getExtraSheetColumns,
  getLocalizedField,
  isSecondLanguageExemptDesignation,
  isSecondLanguageNotApplicable,
  normalizeNic,
  parseDateSafe,
  parseEducation,
  parseFamily,
  parsePreviousPosts,
  parseWorkplaces,
} from '../utils/staffHelpers';

interface StaffDossierViewProps {
  session: AuthSession;
  staff: StaffRecord;
  currentUser: UserAccount;
  lang: TrilingualLang;
  officeId?: string;
  districtId?: string;
  officeName?: string;
  onLangChange: (lang: TrilingualLang) => void;
  onEdit?: (staff: StaffRecord) => void;
  onBack?: () => void;
}

export const StaffDossierView: React.FC<StaffDossierViewProps> = ({
  session,
  staff,
  currentUser,
  lang,
  officeId = 'MATARA_KS',
  districtId = 'MATARA',
  officeName = 'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
  onLangChange,
  onEdit,
  onBack,
}) => {
  const ui = getUi(lang);
  const t = ui.dossier;
  const [copiedRow, setCopiedRow] = useState(false);
  const [showNameBoardModal, setShowNameBoardModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [docs, setDocs] = useState<StaffDocumentLink[]>([]);
  const [showDocForm, setShowDocForm] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<StaffDocumentLink['category']>('Appointment');
  const [docUrl, setDocUrl] = useState('');
  const [docError, setDocError] = useState('');
  const [subjectOfficers, setSubjectOfficers] = useState<SubjectOfficerContact[]>([]);
  const [loadingSubjectOfficers, setLoadingSubjectOfficers] = useState(false);

  const isOwnProfile = normalizeNic(currentUser.nicNo) === normalizeNic(staff.NIC_NO);

  useEffect(() => {
    const verificationPayload = [
      'MATARA-DS-PFMS',
      `ID:${staff.STAFF_ID || '-'}`,
      `FILE:${staff.PERSONAL_FILE_NO || '-'}`,
      `NIC:${staff.NIC_NO}`,
      `NAME:${staff.FULL_NAME_ENGLISH || staff.FULL_NAME}`,
      `DESIG:${staff.DESIGNATION}`,
    ].join(' | ');
    QRCode.toDataURL(verificationPayload, { width: 120, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [staff]);

  const loadDocs = async () => {
    const res = await pfmsApi.getStaffDocs(session, staff.NIC_NO);
    if (res.ok && res.docs) setDocs(res.docs);
  };

  useEffect(() => {
    loadDocs();
  }, [session.token, staff.NIC_NO]);

  useEffect(() => {
    let cancelled = false;
    if (!isOwnProfile) {
      setSubjectOfficers([]);
      return;
    }
    setLoadingSubjectOfficers(true);
    const targetDivision = staff.DIVISION || staff.DIVISION_ENGLISH || '';
    pfmsApi
      .getSubjectOfficers(session, staff.DESIGNATION, targetDivision)
      .then((res) => {
        if (!cancelled && res.ok && res.subjectOfficers) {
          setSubjectOfficers(res.subjectOfficers);
        }
      })
      .catch(() => {
        if (!cancelled) setSubjectOfficers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSubjectOfficers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session.token, isOwnProfile, staff.DESIGNATION, staff.DIVISION, staff.DIVISION_ENGLISH]);

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocError('');
    const res = await pfmsApi.addStaffDoc(session, staff.NIC_NO, docTitle, docCategory, docUrl);
    if (!res.ok) {
      setDocError(res.message || 'Failed to attach document link.');
      return;
    }
    setDocTitle('');
    setDocUrl('');
    setShowDocForm(false);
    await loadDocs();
  };

  const handleDeleteDoc = async (docId: string) => {
    setDocError('');
    const res = await pfmsApi.deleteStaffDoc(session, staff.NIC_NO, docId);
    if (!res.ok) {
      setDocError(res.message || 'Only the assigned Subject Officer can delete document links.');
      return;
    }
    await loadDocs();
  };

  const canEdit = canEditStaffRecord(currentUser, staff);
  const canAttachDoc = canAttachStaffDoc(currentUser, staff);
  const canDeleteDoc = canDeleteStaffDoc(currentUser, staff);
  const previousPosts = parsePreviousPosts(staff.PREVIOUS_PUBLIC_SERVICE_POSTS_JSON);
  const education = parseEducation(staff.EDUCATION_QUALIFICATIONS_JSON);
  const workplaces = parseWorkplaces(staff.PREVIOUS_WORKPLACES_JSON);
  const family = parseFamily(staff.FAMILY_INFORMATION_JSON);
  const extraColumns = getExtraSheetColumns(staff);
  const alerts = computeHrAlerts([staff]);

  const dob = parseDateSafe(staff.DATE_OF_BIRTH);
  const retirementDate = dob
    ? formatDateIso(new Date(dob.getFullYear() + 60, dob.getMonth(), dob.getDate()))
    : '—';

  const lastInc = parseDateSafe(staff.LAST_INCREMENT_DATE);
  const nextIncDate = lastInc
    ? formatDateIso(new Date(lastInc.getFullYear() + 1, lastInc.getMonth(), lastInc.getDate()))
    : '—';

  const telHref = formatTelHref(staff.PHONE_NO);
  const waUrl = formatWhatsAppLink(staff.WHATSAPP_NO || staff.PHONE_NO);

  const handleCopyTsvRow = async () => {
    const tsv = exportStaffToTsv([staff], false);
    await navigator.clipboard.writeText(tsv);
    setCopiedRow(true);
    setTimeout(() => setCopiedRow(false), 2000);
  };

  const localizedName = getLocalizedField(staff, lang, 'FULL_NAME');
  const localizedAddress = getLocalizedField(staff, lang, 'ADDRESS');
  const localizedDivision = getLocalizedField(staff, lang, 'DIVISION');
  const localizedStatus = getLocalizedField(staff, lang, 'EMPLOYMENT_STATUS');
  const localizedExam = getLocalizedField(staff, lang, 'EXAM');
  const localizedRemarks = getLocalizedField(staff, lang, 'REMARKS');

  const milestones = [
    { label: t.milestoneLabels.dob, date: staff.DATE_OF_BIRTH },
    { label: t.milestoneLabels.firstApp, date: staff.APPOINTMENT_DATE },
    { label: t.milestoneLabels.joinedOffice, date: staff.OFFICE_JOIN_DATE },
    { label: t.milestoneLabels.probation, date: staff.PROBATION_FROM ? `${staff.PROBATION_FROM} → ${staff.PROBATION_TO || '—'}` : '' },
    { label: t.milestoneLabels.confirmation, date: staff.POST_CONFIRMATION_DATE },
    { label: t.milestoneLabels.grade3App, date: staff.GRADE_III_APPOINTMENT_DATE },
    { label: t.milestoneLabels.grade3Eb, date: staff.GRADE_III_EB_PASS_DATE },
    {
      label: t.milestoneLabels.secondLang,
      date:
        isSecondLanguageNotApplicable(staff.SECOND_LANGUAGE_DATE) ||
        (!staff.SECOND_LANGUAGE_DATE.trim() && isSecondLanguageExemptDesignation(staff.DESIGNATION))
          ? ui.editor.secondLangNotApplicable
          : staff.SECOND_LANGUAGE_DATE,
    },
    { label: t.milestoneLabels.grade2App, date: staff.GRADE_II_APPOINTMENT_DATE },
    { label: t.milestoneLabels.grade2Eb, date: staff.GRADE_II_EB_PASS_DATE },
    { label: t.milestoneLabels.grade1App, date: staff.GRADE_I_APPOINTMENT_DATE },
    { label: t.milestoneLabels.grade1Eb, date: staff.GRADE_I_EB_PASS_DATE },
    { label: t.milestoneLabels.supraApp, date: staff.SUPRA_GRADE_APPOINTMENT_DATE },
    { label: t.milestoneLabels.lastInc, date: staff.LAST_INCREMENT_DATE },
  ];

  return (
    <div className="space-y-6">
      {/* Action Toolbar (Hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t.backToRegistry}
            </button>
          )}
          <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl">
            {(['si', 'ta', 'en'] as TrilingualLang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onLangChange(code)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  lang === code
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {code === 'si' ? 'සිංහල' : code === 'ta' ? 'தமிழ்' : 'English'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {telHref && (
            <a
              href={telHref}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              <Phone className="w-3.5 h-3.5" />
              {t.call}
            </a>
          )}
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 glass-subtle rounded-xl hover:bg-emerald-50/80 dark:hover:bg-emerald-950/50 whitespace-nowrap shrink-0 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {t.whatsapp}
            </a>
          )}
          <button
            type="button"
            onClick={handleCopyTsvRow}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
          >
            {copiedRow ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedRow ? t.copiedRow : t.copySheetRow}
          </button>
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(staff)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 glass-subtle rounded-xl hover:bg-white dark:hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {t.editFile}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNameBoardModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-950 dark:text-amber-100 bg-amber-100/90 dark:bg-amber-500/20 border border-amber-300/80 dark:border-amber-400/35 hover:bg-amber-200 dark:hover:bg-amber-500/30 rounded-xl whitespace-nowrap shrink-0 transition-colors"
          >
            <IdCard className="w-3.5 h-3.5" />
            <span>
              {lang === 'si'
                ? 'නාම පුවරුව & ID (QR)'
                : lang === 'ta'
                  ? 'பெயர்ப்பலகை & ID'
                  : 'Name Board & ID'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 whitespace-nowrap shrink-0 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            {t.printPersonalFile}
          </button>
        </div>
      </div>

      {showNameBoardModal && (
        <OfficerNameBoardAndIdCardModal
          profile={{
            nic: staff.NIC_NO,
            staffId: staff.STAFF_ID || staff.NIC_NO,
            fullNameSi: staff.FULL_NAME || staff.FULL_NAME_ENGLISH || staff.NIC_NO,
            fullNameTa: staff.FULL_NAME_TAMIL || '',
            fullNameEn: staff.FULL_NAME_ENGLISH || staff.FULL_NAME || staff.NIC_NO,
            designationSi: staff.DESIGNATION || 'Officer',
            designationTa: '',
            designationEn: staff.DESIGNATION || 'Officer',
            division: staff.DIVISION || staff.DIVISION_ENGLISH || '',
            officeId,
            districtId,
            officeNameSi: officeName,
            officeNameEn: officeName,
            officeNameTa: officeName,
            phone: staff.PHONE_NO,
            email: staff.EMAIL,
          }}
          lang={lang}
          onClose={() => setShowNameBoardModal(false)}
        />
      )}

      {/* Assigned Subject Officer Contact Card (Shown on Own Profile) */}
      {isOwnProfile && (
        <div className="no-print glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.subjectOfficerTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.subjectOfficerDesc}
            </p>
          </div>
          {loadingSubjectOfficers ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.loadingSubjectOfficers}
            </p>
          ) : subjectOfficers.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.noSubjectOfficerAssigned}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {subjectOfficers.map((so) => {
                const soName =
                  lang === 'en'
                    ? so.fullNameEnglish || so.fullName
                    : lang === 'ta'
                      ? so.fullNameTamil || so.fullName || so.fullNameEnglish
                      : so.fullName || so.fullNameEnglish;
                const soTel = formatTelHref(so.phoneNo || so.whatsappNo);
                const soWa = formatWhatsAppLink(so.whatsappNo || so.phoneNo);
                return (
                  <div
                    key={so.nicNo}
                    className="p-3.5 glass-subtle rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {soName || so.nicNo}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {so.designation || '—'}
                        {(so.phoneNo || so.whatsappNo)
                          ? ` · ${so.phoneNo || so.whatsappNo}`
                          : ` · ${t.noPhoneRecorded}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {soTel && (
                        <a
                          href={soTel}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/10 border border-slate-200/80 dark:border-white/15 rounded-xl hover:bg-white dark:hover:bg-white/20 whitespace-nowrap transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          {t.call}
                        </a>
                      )}
                      {soWa && (
                        <a
                          href={soWa}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50/90 dark:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-500/30 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {t.whatsapp}
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Official Print Letterhead */}
      <div className="glass-panel rounded-2xl p-6 sm:p-8 print:border-0 print:p-0">
        <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-600">
                මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය · மாத்தறை பிரதேச செயலகம்
              </p>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                MATARA DIVISIONAL SECRETARIAT — OFFICER PERSONAL FILE DOSSIER
              </h1>
            </div>
            <div className="text-right text-xs font-mono tabular-nums text-slate-600">
              <div>File No: {staff.PERSONAL_FILE_NO || '—'}</div>
              <div>Printed: {formatDateIso(new Date())}</div>
            </div>
          </div>
        </div>

        {/* Identity Header */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-slate-200/80 dark:border-white/10">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>{staff.STAFF_ID || 'NO-ID'}</span>
              <span aria-hidden="true">·</span>
              <span>File: {staff.PERSONAL_FILE_NO || '—'}</span>
              <span aria-hidden="true">·</span>
              <span>NIC: {staff.NIC_NO}</span>
            </div>
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white [text-wrap:balance]">
              {localizedName || staff.FULL_NAME_ENGLISH || staff.NIC_NO}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <span className="font-medium text-teal-800 dark:text-teal-300">{staff.DESIGNATION}</span>
              <span aria-hidden="true">·</span>
              <span>{localizedDivision || '—'}</span>
              <span aria-hidden="true">·</span>
              <span>{localizedStatus || '—'}</span>
            </div>
            {lang !== 'en' && staff.FULL_NAME_ENGLISH && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                English: {staff.FULL_NAME_ENGLISH}
                {staff.FULL_NAME_TAMIL ? ` · தமிழ்: ${staff.FULL_NAME_TAMIL}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 md:text-right">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.nextIncrement}</p>
                <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {nextIncDate}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.retirementAge60}</p>
                <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {retirementDate}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.wopNumber}</p>
                <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {staff['වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය'] || '—'}
                </p>
              </div>
            </div>
            {qrDataUrl && (
              <div className="flex flex-col items-center p-1.5 bg-white border border-slate-200 rounded-xl shrink-0">
                <img
                  src={qrDataUrl}
                  alt={`QR Verification for ${staff.NIC_NO}`}
                  className="w-16 h-16"
                />
                <span className="text-[10px] font-mono text-slate-600 mt-0.5">{t.qrVerify}</span>
              </div>
            )}
          </div>
        </div>

        {/* Active HR Alerts */}
        {alerts.length > 0 && (
          <div className="no-print py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap gap-x-6 gap-y-2 text-xs">
            {alerts.map((al) => (
              <div key={al.id} className="flex items-center gap-2">
                <span
                  className={`font-semibold ${
                    al.severity === 'overdue'
                      ? 'text-red-700 dark:text-red-400'
                      : al.severity === 'upcoming'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {al.title}:
                </span>
                <span className="text-slate-600 dark:text-slate-300">{al.detail}</span>
              </div>
            ))}
          </div>
        )}

        {/* Core Details Grid */}
        <div className="py-6 border-b border-slate-200/80 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5 print-break-inside-avoid">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.appointmentNo}</p>
            <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {staff.APPOINTMENT_NO || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.phoneWhatsapp}</p>
            <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {staff.PHONE_NO || '—'}
              {staff.WHATSAPP_NO && staff.WHATSAPP_NO !== staff.PHONE_NO
                ? ` / WA: ${staff.WHATSAPP_NO}`
                : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.ebExams}</p>
            <p className="text-sm text-slate-900 dark:text-slate-100 mt-0.5">{localizedExam || '—'}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.address}</p>
            <p className="text-sm text-slate-900 dark:text-slate-100 mt-0.5">{localizedAddress || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.remarks}</p>
            <p className="text-sm text-slate-900 dark:text-slate-100 mt-0.5">{localizedRemarks || '—'}</p>
          </div>
        </div>

        {/* Service & Grade Timeline */}
        <div className="py-6 border-b border-slate-200/80 dark:border-white/10 print-break-inside-avoid">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {t.milestonesHeading}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {milestones.map((m) => (
              <div key={m.label} className="py-2 border-b border-slate-200/60 dark:border-white/10">
                <p className="text-xs text-slate-500 dark:text-slate-400">{m.label}</p>
                <p className="text-sm font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                  {m.date || '—'}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 4 Structured JSON Sections */}
        <div className="pt-6 space-y-8">
          {/* 1. Previous Public Service Posts */}
          <section className="print-break-inside-avoid">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.sec1Title} ({previousPosts.length})
            </h3>
            {previousPosts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.sec1Empty}</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200/80 dark:border-white/10 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/75 border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3 font-medium">{t.sec1Cols[0]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec1Cols[1]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec1Cols[2]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec1Cols[3]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec1Cols[4]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec1Cols[5]}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                    {previousPosts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{p.post || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{p.department || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{p.grade || '—'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">{p.fromDate || '—'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">{p.toDate || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{p.remarks || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 2. Educational Qualifications */}
          <section className="print-break-inside-avoid">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.sec2Title} ({education.length})
            </h3>
            {education.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.sec2Empty}</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200/80 dark:border-white/10 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/75 border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3 font-medium">{t.sec2Cols[0]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec2Cols[1]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec2Cols[2]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec2Cols[3]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec2Cols[4]}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                    {education.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{e.qualification || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{e.institution || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{e.stream || '—'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">{e.year || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{e.gradeOrResult || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 3. Previous Workplaces */}
          <section className="print-break-inside-avoid">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.sec3Title} ({workplaces.length})
            </h3>
            {workplaces.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.sec3Empty}</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200/80 dark:border-white/10 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/75 border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3 font-medium">{t.sec3Cols[0]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec3Cols[1]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec3Cols[2]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec3Cols[3]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec3Cols[4]}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                    {workplaces.map((w) => (
                      <tr key={w.id}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{w.workplace || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{w.designation || '—'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">{w.fromDate || '—'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">{w.toDate || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{w.duration || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 4. Family Information */}
          <section className="print-break-inside-avoid">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.sec4Title} ({family.length})
            </h3>
            {family.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.sec4Empty}</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200/80 dark:border-white/10 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-slate-900/75 border-b border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3 font-medium">{t.sec4Cols[0]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec4Cols[1]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec4Cols[2]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec4Cols[3]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec4Cols[4]}</th>
                      <th className="py-2.5 px-3 font-medium">{t.sec4Cols[5]}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                    {family.map((f) => (
                      <tr key={f.id}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{f.name || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{f.relationship || '—'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">{f.nicOrDob || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{f.occupation || '—'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">{f.contactNo || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{f.dependent || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 5. Scanned Personal File Documents (Google Drive Vault) */}
          <section className="no-print">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-teal-800 dark:text-teal-300" />
                  <span>{t.sec5Title} ({docs.length})</span>
                </h3>
                {canAttachDoc && !canDeleteDoc && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {t.docDeleteSubjectOnlyHint}
                  </p>
                )}
              </div>
              {canAttachDoc && (
                <button
                  type="button"
                  onClick={() => setShowDocForm(!showDocForm)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 hover:bg-teal-100 rounded-xl whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.attachDriveLink}
                </button>
              )}
            </div>

            {showDocForm && canAttachDoc && (
              <form
                onSubmit={handleAddDoc}
                className="mb-4 p-4 glass-subtle rounded-xl grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.docTitle}</label>
                  <input
                    type="text"
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="e.g. Appointment Letter PDF"
                    className="w-full px-3 py-1.5 text-xs glass-input rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.docCategory}</label>
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value as StaffDocumentLink['category'])}
                    className="w-full px-3 py-1.5 text-xs glass-input rounded-lg"
                  >
                    <option value="Appointment">Appointment</option>
                    <option value="EB Certificate">EB Certificate</option>
                    <option value="Birth / NIC">Birth / NIC</option>
                    <option value="Promotion">Promotion</option>
                    <option value="Service Minute">Service Minute</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.docUrl}</label>
                  <input
                    type="url"
                    required
                    value={docUrl}
                    onChange={(e) => setDocUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full px-3 py-1.5 text-xs font-mono glass-input rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-lg hover:bg-teal-900 dark:hover:bg-teal-500"
                  >
                    {t.saveLink}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDocForm(false)}
                    className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                  >
                    {ui.common.cancel}
                  </button>
                </div>
                {docError && <p className="sm:col-span-4 text-xs text-red-700 dark:text-red-400">{docError}</p>}
              </form>
            )}

            {docs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.noDocs}</p>
            ) : (
              <div className="divide-y divide-slate-200/60 dark:divide-white/10 border border-slate-200/80 dark:border-white/10 rounded-xl">
                {docs.map((d) => (
                  <div key={d.id} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{d.title}</p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {d.category} · {d.addedAt.slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={d.driveUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 hover:bg-teal-100 rounded-lg"
                      >
                        {t.openDrive} <ExternalLink className="w-3 h-3" />
                      </a>
                      {canDeleteDoc && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(d.id)}
                          title={ui.common.delete}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6. Additional Custom Google Sheet Columns */}
          {extraColumns.length > 0 && (
            <section className="print-break-inside-avoid pt-2 border-t border-slate-200/80 dark:border-white/10">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                {t.sec6Title} ({extraColumns.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {extraColumns.map((col) => (
                  <div
                    key={col.key}
                    className="p-3 glass-subtle rounded-xl border border-slate-200/70 dark:border-white/10"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400 break-words">{col.key}</p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                      {col.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Official Print Sign-off Block */}
        <div className="hidden print:grid grid-cols-3 gap-8 pt-12 mt-10 border-t border-slate-300 text-xs text-slate-700">
          <div>
            <div className="border-t border-slate-400 pt-2">{t.signPrepared}</div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-2">{t.signChecked}</div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-2">{t.signHead}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
