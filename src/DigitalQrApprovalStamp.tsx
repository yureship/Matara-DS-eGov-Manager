import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  ExternalLink,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth } from '../services/firebase';
import {
  issueQrVerification,
  listRecentQrVerifications,
  lookupQrVerification,
} from '../services/firestoreService';
import { AppLanguage, QrDocumentType, QrVerificationRecord } from '../types';
import { t } from '../utils/i18n';

export interface DigitalQrApprovalStampProps {
  verifyCode: string;
  officeName: string;
  officeId?: string;
  districtId?: string;
  docType: QrDocumentType;
  docRef: string;
  docTitle: string;
  subjectName: string;
  approvedByName: string;
  approvedByDesignation?: string;
  approvedAtIso?: string;
  summaryNote?: string;
  lang?: AppLanguage;
  compact?: boolean;
  canRegisterToLedger?: boolean;
  onRegistered?: (record: QrVerificationRecord) => void;
}

const DOC_TYPE_LABELS: Record<QrDocumentType, { si: string; en: string; ta: string }> = {
  leave_advice: { si: 'නිවාඩු අනුමැති ලේඛනය (Leave Advice)', en: 'Leave Approval Advice', ta: 'விடுமுறை அனுமதி' },
  podu_190: { si: 'පොදු 190 නිවාඩු ලේඛනය', en: 'General 190 Leave Register', ta: 'பொது 190 பதிவேடு' },
  general_177: { si: 'පොදු 177 / 35අ වවුචරය', en: 'General 177 / 35A Voucher', ta: 'பொது 177 / 35A' },
  podu_35a: { si: 'පොදු 35A ගමන් / අතිකාල වවුචරය', en: 'Podu 35A Claim Voucher', ta: 'பொது 35A வவுச்சர்' },
  field_duty: { si: 'ක්ෂේත්‍ර රාජකාරි බැහැර යාමේ අනුමැතිය', en: 'Field Duty Departure Approval', ta: 'களக் கடமை அனுமதி' },
  monthly_diary: { si: 'මාසික වැඩසටහන හා දිනපොත (අදියර 4)', en: 'Monthly Program & Work Diary', ta: 'மாதாந்த வேலைத் திட்டம் & நாட்குறிப்பு' },
  letter_ao: { si: 'ලිපි කළමනාකරණය — AO / ප්‍රධානී අත්සන', en: 'Letter Management — AO Digital Signature', ta: 'கடித முகாமை — AO கையொப்பம்' },
  duty_approval: { si: 'රාජකාරි පැවරීම සහ සම්පූර්ණ අනුමැතිය', en: 'Duty Assignment & Completion Approval', ta: 'கடமை ஒப்படைப்பு அனுமதி' },
  admin_report: { si: 'වාර්ෂික පාලන වාර්තා පරිච්ඡේදය', en: 'Annual Admin Report Chapter', ta: 'வருடாந்த அறிக்கை அத்தியாயம்' },
  governance_plan: { si: 'පාලන හා මානව සම්පත් සැලැස්ම', en: 'Governance / HR Plan', ta: 'ஆளுமைத் திட்டம்' },
  ofms_handover: { si: 'ලිපිගොනු භාරදීම් කුවිතාන්සිය', en: 'Official File Handover Receipt', ta: 'கோப்பு ஒப்படைப்பு' },
  district_submission: { si: 'දිස්ත්‍රික් ලේකම් කාර්යාල වාර්තාව', en: 'District Secretariat Submission', ta: 'மாவட்ட செயலக அறிக்கை' },
  leave_escalation: { si: 'දිස්ත්‍රික් නිවාඩු අනුමැතිය', en: 'District Leave Sanction', ta: 'மாவட்ட விடுமுறை அனுமதி' },
  inter_office_transfer: { si: 'කාර්යාල අතර මාරුවීම', en: 'Inter-Office Transfer Advice', ta: 'அலுவலக இடமாற்றம்' },
};

export const DigitalQrApprovalStamp: React.FC<DigitalQrApprovalStampProps> = ({
  verifyCode,
  officeName,
  officeId = 'MATARA_KS',
  districtId = 'MATARA',
  docType,
  docRef,
  docTitle,
  subjectName,
  approvedByName,
  approvedByDesignation = 'Authorized Officer',
  approvedAtIso,
  summaryNote = '',
  lang = 'si',
  compact = false,
  canRegisterToLedger = true,
  onRegistered,
}) => {
  const [ledgerStatus, setLedgerStatus] = useState<'idle' | 'checking' | 'recorded' | 'saving' | 'error'>('idle');
  const [feedback, setFeedback] = useState<string>('');

  const cleanCode = (verifyCode || 'QR-UNVERIFIED').trim();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const verifyUrl = `${origin}/?verify=${encodeURIComponent(cleanCode)}`;
  const stampTime = (approvedAtIso || new Date().toISOString()).slice(0, 16).replace('T', ' ');

  useEffect(() => {
    let cancelled = false;
    if (!cleanCode || cleanCode === 'QR-UNVERIFIED') return;
    setLedgerStatus('checking');
    lookupQrVerification(cleanCode)
      .then((found) => {
        if (cancelled) return;
        setLedgerStatus(found ? 'recorded' : 'idle');
      })
      .catch(() => {
        if (!cancelled) setLedgerStatus('idle');
      });
    return () => {
      cancelled = true;
    };
  }, [cleanCode]);

  const handleRegisterLedger = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLedgerStatus('saving');
    setFeedback('');
    try {
      const rec = await issueQrVerification(
        {
          verifyCode: cleanCode,
          officeId,
          officeName,
          districtId,
          docType,
          docRef,
          docTitle,
          subjectName,
          approvedByDesignation,
          summaryNote,
        },
        user,
        approvedByName || user.displayName || 'Authorized Officer'
      );
      setLedgerStatus('recorded');
      setFeedback(
        t(
          lang,
          'ඩිජිටල් QR සත්‍යාපන ලේඛනයට සාර්ථකව සටහන් කරන ලදී.',
          'Recorded in Firestore QR verification ledger.',
          'QR சரிபார்ப்புப் பதிவேட்டில் சேமிக்கப்பட்டது.'
        )
      );
      onRegistered?.(rec);
    } catch (err) {
      setLedgerStatus('error');
      setFeedback(err instanceof Error ? err.message : 'Failed to register QR stamp.');
    }
  };

  return (
    <div
      className={`bg-white text-slate-900 border border-slate-300 rounded-xl ${
        compact ? 'p-3' : 'p-4'
      } flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 break-inside-avoid`}
    >
      <div className="flex items-start gap-3.5 min-w-0 flex-1">
        <div className="p-1.5 bg-white border border-slate-300 rounded-lg shrink-0">
          <QRCodeSVG
            value={verifyUrl}
            size={compact ? 68 : 84}
            level="M"
            includeMargin={false}
          />
        </div>

        <div className="min-w-0 space-y-1 text-[11px] leading-snug">
          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {t(
                lang,
                'ඩිජිටල් සත්‍යාපන මුද්‍රාව (DIGITAL QR VERIFICATION SEAL)',
                'OFFICIAL DIGITAL QR VERIFICATION SEAL',
                'டிஜிட்டல் QR சரிபார்ப்பு முத்திரை'
              )}
            </span>
          </div>
          <p className="font-mono font-bold text-xs text-slate-900 tabular-nums">
            CODE: {cleanCode}
          </p>
          <p className="text-slate-700">
            <strong>{officeName}</strong> · {DOC_TYPE_LABELS[docType]?.[lang] || docTitle}
          </p>
          <p className="text-slate-600">
            Ref: <span className="font-mono font-semibold text-slate-800">{docRef}</span> ·{' '}
            {t(lang, 'අනුමැතිය:', 'Authorized by:', 'அனுமதி:')} <strong>{approvedByName}</strong> ({approvedByDesignation}) ·{' '}
            <span className="font-mono tabular-nums">{stampTime}</span>
          </p>
          {feedback && (
            <p className={`text-[10px] font-semibold no-print ${ledgerStatus === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>
              {feedback}
            </p>
          )}
        </div>
      </div>

      {canRegisterToLedger && (
        <div className="shrink-0 flex flex-col items-end gap-1.5 no-print">
          {ledgerStatus === 'recorded' ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'QR ලේඛනයේ සුරැකුණි', 'QR Ledger Verified', 'சரிபார்க்கப்பட்டது')}</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={ledgerStatus === 'saving' || ledgerStatus === 'checking'}
              onClick={handleRegisterLedger}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>
                {ledgerStatus === 'saving'
                  ? t(lang, 'සුරකිමින්...', 'Registering...', 'சேமிக்கிறது...')
                  : t(lang, 'QR සත්‍යාපන ලේඛනයට එක් කරන්න', 'Register QR Stamp', 'QR முத்திரை பதிவிடு')}
              </span>
            </button>
          )}
          <a
            href={verifyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 hover:underline"
          >
            <ExternalLink className="w-3 h-3" />
            <span>{t(lang, 'සබැඳිය විවෘත කරන්න', 'Open Verify Link', 'இணைப்பைத் திற')}</span>
          </a>
        </div>
      )}
    </div>
  );
};

interface QrVerifyPortalModalProps {
  open: boolean;
  onClose: () => void;
  initialCode?: string;
  officeId?: string;
  lang?: AppLanguage;
}

export const QrVerifyPortalModal: React.FC<QrVerifyPortalModalProps> = ({
  open,
  onClose,
  initialCode = '',
  officeId,
  lang = 'si',
}) => {
  const [queryCode, setQueryCode] = useState(initialCode);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [result, setResult] = useState<QrVerificationRecord | null>(null);
  const [recentList, setRecentList] = useState<QrVerificationRecord[]>([]);
  const [errMsg, setErrMsg] = useState('');

  const runVerify = async (codeToCheck: string) => {
    const clean = codeToCheck.trim();
    if (!clean) return;
    setSearching(true);
    setSearched(true);
    setErrMsg('');
    try {
      const found = await lookupQrVerification(clean);
      setResult(found);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Verification lookup failed.');
      setResult(null);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    if (initialCode) {
      setQueryCode(initialCode);
      void runVerify(initialCode);
    }
    listRecentQrVerifications(officeId)
      .then((rows) => setRecentList(rows.slice(0, 12)))
      .catch(() => setRecentList([]));
  }, [open, initialCode, officeId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 my-8">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {t(
                  lang,
                  'ඩිජිටල් QR ලේඛන සත්‍යාපන ද්වාරය (Document QR Verifier)',
                  'Digital QR Approval Verification Portal',
                  'டிஜிட்டல் QR ஆவண சரிபார்ப்பு'
                )}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t(
                  lang,
                  'ලේඛනයේ මුද්‍රිත QR සත්‍යාපන කේතය ඇතුළත් කර එහි නිල වලංගුභාවය පරීක්ෂා කරන්න.',
                  'Enter any printed QR verification code to validate official office authorization.',
                  'ஆவணத்தின் QR குறியீட்டை உள்ளிட்டு சரிபார்க்கவும்.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runVerify(queryCode);
          }}
          className="flex flex-wrap sm:flex-nowrap gap-2"
        >
          <input
            type="text"
            value={queryCode}
            onChange={(e) => setQueryCode(e.target.value)}
            placeholder="e.g. QRV-M5K9X-A1B2 or SLDS-..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono font-semibold text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={searching || !queryCode.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{searching ? t(lang, 'පරීක්ෂා කරමින්...', 'Verifying...', 'சரிபார்க்கிறது...') : t(lang, 'සත්‍යාපනය කරන්න', 'Verify Code', 'சரிபார்')}</span>
          </button>
        </form>

        {errMsg && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/60 dark:border-rose-700 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
            {errMsg}
          </div>
        )}

        {searched && !searching && !errMsg && (
          result ? (
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                result.status === 'valid'
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                  : 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm text-emerald-900 dark:text-emerald-200">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                  <span>
                    {result.status === 'valid'
                      ? t(lang, 'නිල වශයෙන් සත්‍යාපිත ලේඛනයකි (VALID)', 'VERIFIED OFFICIAL RECORD', 'சரிபார்க்கப்பட்ட ஆவணம்')
                      : t(lang, 'අවලංගු කරන ලද මුද්‍රාවකි (REVOKED)', 'REVOKED RECORD', 'ரத்து செய்யப்பட்டது')}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  {result.verifyCode}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-800 dark:text-slate-200">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Office / Secretariat</span>
                  <strong>{result.officeName}</strong> ({result.officeId})
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Document Type &amp; Ref</span>
                  <strong>{DOC_TYPE_LABELS[result.docType]?.[lang] || result.docType}</strong> · <span className="font-mono">{result.docRef}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Subject / Officer</span>
                  <strong>{result.subjectName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Authorized Officer</span>
                  <strong>{result.approvedByName}</strong> · {result.approvedByDesignation}
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Document Title</span>
                  <span>{result.docTitle}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Stamped Timestamp</span>
                  <span className="font-mono tabular-nums">{result.approvedAtIso.slice(0, 19).replace('T', ' ')}</span>
                </div>
              </div>
              {result.summaryNote && (
                <p className="text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800 pt-2">
                  {result.summaryNote}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/40 p-4 flex items-center gap-3 text-xs text-amber-900 dark:text-amber-200">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>
                {t(
                  lang,
                  `"${queryCode}" සඳහා QR සත්‍යාපන වාර්තාවක් හමු නොවීය. කරුණාකර කේතය නිවැරදිදැයි පරීක්ෂා කරන්න (ලේඛනය මුද්‍රණය කිරීමට පෙර "Register QR Stamp" ක්‍රියාත්මක කළ යුතුය).`,
                  `No QR ledger record matched "${queryCode}". Verify the code or ensure the approving officer registered the stamp.`,
                  `"${queryCode}" க்கான பதிவு இல்லை.`
                )}
              </span>
            </div>
          )
        )}

        {recentList.length > 0 && (
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {t(lang, 'මෑතකදී නිකුත් කළ QR සත්‍යාපන මුද්‍රා (Recent QR Stamps)', 'Recent Issued QR Stamps', 'சமீபத்திய QR முத்திரைகள்')}
            </h4>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {recentList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setQueryCode(item.verifyCode);
                    void runVerify(item.verifyCode);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {item.docTitle} · {item.subjectName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.officeName} · {item.approvedByName}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0 tabular-nums">
                    {item.verifyCode}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
