import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  DigitalPaymentRecord,
  PaymentFeeCategory,
  PaymentMethod,
  PaymentStatus,
} from '../types';
import {
  CITIZEN_BRANCH_OPTIONS,
  deleteDigitalPayment,
  exportRowsToCsv,
  listDigitalPayments,
  recordDigitalPayment,
  updateDigitalPaymentStatus,
} from '../services/digitalGovernanceService';
const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

const FEE_CATEGORIES: { id: PaymentFeeCategory; si: string; en: string; ta: string }[] = [
  { id: 'certificate_fee', si: 'සහතික පත්‍ර ගාස්තු', en: 'Certificate Fee', ta: 'சான்றிதழ் கட்டணம்' },
  { id: 'business_reg', si: 'ව්‍යාපාර ලියාපදිංචි ගාස්තු', en: 'Business Registration Fee', ta: 'வணிகப் பதிவு கட்டணம்' },
  { id: 'land_fee', si: 'ඉඩම් / ඔප්පු ගාස්තු', en: 'Land / Deed Fee', ta: 'காணி கட்டணம்' },
  { id: 'permit_fee', si: 'බලපත්‍ර ගාස්තු', en: 'Permit / License Fee', ta: 'அனுமதி கட்டணம்' },
  { id: 'copies_other', si: 'පිටපත් සහ වෙනත් ගාස්තු', en: 'Copies & Other Fees', ta: 'நகல்கள் / பிற' },
];

const PAYMENT_METHODS: { id: PaymentMethod; si: string; en: string; ta: string; digital: boolean }[] = [
  { id: 'govpay', si: 'GovPay (මාර්ගගත)', en: 'GovPay', ta: 'GovPay', digital: true },
  { id: 'lanka_qr', si: 'LankaQR', en: 'LankaQR', ta: 'LankaQR', digital: true },
  { id: 'bank_transfer', si: 'බැංකු තැන්පතු / Online', en: 'Bank Transfer', ta: 'வங்கி பரிமாற்றம்', digital: true },
  { id: 'cash', si: 'මුදල් (Cash Counter)', en: 'Cash', ta: 'பணம்', digital: false },
];

interface DigitalPaymentsHubProps {
  lang: AppLanguage;
  officeId: string;
  districtId: string;
  officeName: string;
  actorUid: string;
  actorName: string;
  canDelete?: boolean;
}

export const DigitalPaymentsHub: React.FC<DigitalPaymentsHubProps> = ({
  lang,
  officeId,
  districtId,
  officeName,
  actorUid,
  actorName,
  canDelete = false,
}) => {
  const [payments, setPayments] = useState<DigitalPaymentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [receiptModal, setReceiptModal] = useState<DigitalPaymentRecord | null>(null);

  // New payment form
  const [showForm, setShowForm] = useState(false);
  const [feeCategory, setFeeCategory] = useState<PaymentFeeCategory>('certificate_fee');
  const [method, setMethod] = useState<PaymentMethod>('govpay');
  const [amountLkr, setAmountLkr] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerNic, setPayerNic] = useState('');
  const [citizenRefNo, setCitizenRefNo] = useState('');
  const [branchName, setBranchName] = useState('Accounts (B02)');
  const [receiptRef, setReceiptRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listDigitalPayments(officeId);
      setPayments(list);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  }, [officeId]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const metrics = useMemo(() => {
    let total = 0;
    let digitalTotal = 0;
    let cashTotal = 0;
    let verifiedCount = 0;
    let govpayCount = 0;
    let qrCount = 0;
    for (const p of payments) {
      const amt = Number(p.amountLkr) || 0;
      total += amt;
      if (p.method === 'cash') {
        cashTotal += amt;
      } else {
        digitalTotal += amt;
      }
      if (p.status === 'verified') verifiedCount += 1;
      if (p.method === 'govpay') govpayCount += 1;
      if (p.method === 'lanka_qr') qrCount += 1;
    }
    const digitalShare = total > 0 ? Math.round((digitalTotal / total) * 100) : 0;
    return { total, digitalTotal, cashTotal, verifiedCount, digitalShare, govpayCount, qrCount };
  }, [payments]);

  const filteredPayments = useMemo(() => {
    if (methodFilter === 'all') return payments;
    return payments.filter((p) => p.method === methodFilter);
  }, [payments, methodFilter]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(amountLkr);
    if (!payerName.trim() || !receiptRef.trim() || Number.isNaN(numericAmt) || numericAmt <= 0) {
      setFeedback(
        tr(
          lang,
          'කරුණාකර ගෙවන්නාගේ නම, වලංගු මුදල (LKR) සහ රිසිට්පත් / ගනුදෙනු අංකය ඇතුළත් කරන්න.',
          'Please enter payer name, valid amount (LKR), and receipt/transaction reference.',
          'பெயர், தொகை (LKR) மற்றும் ரசீது எண்ணை உள்ளிடவும்.'
        )
      );
      return;
    }
    setSaving(true);
    try {
      const payRef = await recordDigitalPayment({
        officeId,
        districtId,
        feeCategory,
        method,
        amountLkr: numericAmt,
        payerName,
        payerNic,
        citizenRefNo,
        branchName,
        receiptRef,
        paymentDate,
        remarks,
        actorUid,
        actorName: actorName || 'Officer',
      });
      setFeedback(
        tr(lang, `ගෙවීම් වාර්තාව සුරැකිණි (${payRef}).`, `Payment recorded (${payRef}).`, `கட்டணம் பதிவு செய்யப்பட்டது (${payRef}).`)
      );
      setAmountLkr('');
      setPayerName('');
      setPayerNic('');
      setCitizenRefNo('');
      setReceiptRef('');
      setRemarks('');
      setShowForm(false);
      await loadPayments();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (paymentRef: string, status: PaymentStatus) => {
    try {
      await updateDigitalPaymentStatus({
        paymentRef,
        status,
        actorUid,
        actorName: actorName || 'Accounts Officer',
      });
      await loadPayments();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `govpay_reconciliation_${officeId}_${new Date().toISOString().slice(0, 10)}.csv`,
      ['PaymentRef', 'Date', 'Method', 'FeeCategory', 'AmountLKR', 'PayerName', 'NIC', 'CitizenRef', 'Branch', 'ReceiptRef', 'Status', 'RecordedBy', 'VerifiedBy'],
      filteredPayments.map((p) => [
        p.paymentRef,
        p.paymentDate,
        p.method,
        p.feeCategory,
        p.amountLkr,
        p.payerName,
        p.payerNic || '',
        p.citizenRefNo || '',
        p.branchName,
        p.receiptRef,
        p.status,
        p.recordedByName,
        p.verifiedByName || '',
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <CreditCard className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            {tr(lang, 'GovPay & LankaQR ඩිජිටල් ගෙවීම් මධ්‍යස්ථානය', 'GovPay & LankaQR Digital Payments Hub', 'GovPay & LankaQR டிஜிட்டல் கட்டண மையம்')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {tr(
              lang,
              '2027 ඩිජිටල් ගෙවීම් ඉලක්කයට අනුකූලව GovPay, LankaQR සහ බැංකු රිසිට්පත් සටහන් කර ගිණුම් අංශය (B02) සමග සැසඳීම සිදු කරන්න.',
              'Record and reconcile GovPay, LankaQR, bank transfer, and cash receipts for Accounts Branch (B02).',
              'GovPay, LankaQR மற்றும் வங்கி ரசீதுகளை கணக்குப் பிரிவுடன் (B02) சமன் செய்யவும்.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://govpay.lk"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow hover:bg-emerald-700"
          >
            <ExternalLink className="h-4 w-4" />
            {tr(lang, 'නිල GovPay ද්වාරය (govpay.lk)', 'Launch Official GovPay', 'GovPay திற')}
          </a>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow hover:bg-violet-700"
          >
            <Plus className="h-4 w-4" />
            {tr(lang, 'ගෙවීමක් සටහන් කරන්න', 'Record Receipt', 'ரசீது சேர்க்க')}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-4 w-4" />
            CSV (B02)
          </button>
          <button
            type="button"
            onClick={() => void loadPayments()}
            disabled={loading}
            aria-label="Refresh payments"
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Honest external integration notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          {tr(
            lang,
            'ICTA / LankaPay නිල Merchant API බලපත්‍ර ලැබෙන තෙක් ගෙවීම් govpay.lk නිල ද්වාරයෙන් සිදු කර, එම ගනුදෙනු/රිසිට්පත් අංකය මෙහි සටහන් කර ගිණුම් අංශය මගින් තහවුරු කරන්න.',
            'Payments are processed externally on the official govpay.lk portal until ICTA/LankaPay merchant API credentials are provisioned. Record transaction/receipt references here for B02 reconciliation.',
            'ICTA / LankaPay API சான்றுகள் கிடைக்கும் வரை govpay.lk வழியாகச் செலுத்தி, ரசீது எண்ணை இங்கே பதிவு செய்யவும்.'
          )}
        </span>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-medium text-violet-900 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-100">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(lang, 'මුළු එකතු වූ මුදල (LKR)', 'Total Collected (LKR)', 'மொத்த வசூல் (LKR)')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
            Rs. {metrics.total.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(lang, 'ඩිජිටල් ගෙවීම් (GovPay / QR / Bank)', 'Digital Revenue', 'டிஜிட்டல் வருமானம்')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            Rs. {metrics.digitalTotal.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(lang, 'ඩිජිටල් අනුපාතය (%)', 'Digital Payment Share', 'டிஜிட்டல் பங்கு')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-violet-600 dark:text-violet-400">
            {metrics.digitalShare}%
          </p>
        </div>
        <div className="glass-card-subtle rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(lang, 'තහවුරු කළ රිසිට්පත්', 'Verified Receipts', 'சரிபார்க்கப்பட்ட ரசீதுகள்')}
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
            {metrics.verifiedCount} / {payments.length}
          </p>
        </div>
      </div>

      {/* Digital vs Cash Bar */}
      <div className="glass-card-subtle rounded-2xl p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between text-xs font-bold">
          <span className="text-emerald-700 dark:text-emerald-300">
            {tr(lang, `ඩිජිටල්: ${metrics.digitalShare}% (GovPay: ${metrics.govpayCount}, QR: ${metrics.qrCount})`, `Digital: ${metrics.digitalShare}% (GovPay: ${metrics.govpayCount}, QR: ${metrics.qrCount})`, `டிஜிட்டல்: ${metrics.digitalShare}%`)}
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            {tr(lang, `මුදල් (Cash): ${100 - metrics.digitalShare}%`, `Cash: ${100 - metrics.digitalShare}%`, `பணம்: ${100 - metrics.digitalShare}%`)}
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
            style={{ width: `${metrics.digitalShare}%` }}
          />
        </div>
      </div>

      {/* Record Receipt Form */}
      {showForm && (
        <form onSubmit={handleRecordPayment} className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">
              {tr(lang, 'නව ගෙවීම් / රිසිට්පත් සටහන', 'Record Payment / Transaction Receipt', 'புதிய கட்டணப் பதிவு')}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} aria-label="Close form">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-bold">
              {tr(lang, 'ගෙවීම් ක්‍රමය *', 'Payment Method *', 'கட்டண முறை *')}
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>{tr(lang, m.si, m.en, m.ta)}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold">
              {tr(lang, 'ගාස්තු වර්ගය *', 'Fee Category *', 'கட்டண வகை *')}
              <select
                value={feeCategory}
                onChange={(e) => setFeeCategory(e.target.value as PaymentFeeCategory)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {FEE_CATEGORIES.map((f) => (
                  <option key={f.id} value={f.id}>{tr(lang, f.si, f.en, f.ta)}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold">
              {tr(lang, 'මුදල (LKR) *', 'Amount (LKR) *', 'தொகை (LKR) *')}
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={amountLkr}
                onChange={(e) => setAmountLkr(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-bold">
              {tr(lang, 'ගෙවන්නාගේ නම *', 'Payer Name *', 'செலுத்துபவர் பெயர் *')}
              <input
                type="text"
                required
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <label className="block text-xs font-bold">
              {tr(lang, 'ගනුදෙනු / රිසිට්පත් අංකය *', 'Receipt / Txn Ref *', 'ரசீது / பரிவர்த்தனை எண் *')}
              <input
                type="text"
                required
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="GP-2027-00123 / QR-..."
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <label className="block text-xs font-bold">
              {tr(lang, 'ගෙවූ දිනය *', 'Payment Date *', 'தேதி *')}
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-bold">
              {tr(lang, 'අංශය', 'Branch', 'பிரிவு')}
              <select
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {CITIZEN_BRANCH_OPTIONS.map((b) => (
                  <option key={b.id} value={b.en}>{tr(lang, b.si, b.en, b.ta)}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold">
              {tr(lang, 'NIC අංකය (විකල්ප)', 'Payer NIC (Optional)', 'NIC (விருப்பம்)')}
              <input
                type="text"
                value={payerNic}
                onChange={(e) => setPayerNic(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <label className="block text-xs font-bold">
              {tr(lang, 'e-සේවා යොමු අංකය (විකල්ප)', 'Linked Citizen Ref (MDS-...)', 'தொடர்புடைய குறிப்பு எண்')}
              <input
                type="text"
                value={citizenRefNo}
                onChange={(e) => setCitizenRefNo(e.target.value)}
                placeholder="MDS-2027-XXXXXX"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
          </div>
          <label className="block text-xs font-bold">
            {tr(lang, 'සටහන්', 'Remarks', 'குறிப்புகள்')}
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">
              {tr(lang, 'අවලංගු', 'Cancel', 'ரத்து')}
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
              {saving ? '...' : tr(lang, 'සුරකින්න', 'Save Receipt', 'சேமி')}
            </button>
          </div>
        </form>
      )}

      {/* Ledger Table */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">
            {tr(lang, 'ගෙවීම් ලේඛනය (Reconciliation Ledger)', 'Payment Reconciliation Ledger', 'கட்டணப் பதிவேடு')}
          </h2>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{tr(lang, 'සියලු ක්‍රම', 'All Methods', 'அனைத்து முறைகள்')}</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m.id} value={m.id}>{tr(lang, m.si, m.en, m.ta)}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="py-2.5 pr-3">Ref</th>
                <th className="py-2.5 pr-3">{tr(lang, 'ගෙවන්නා', 'Payer', 'பெயர்')}</th>
                <th className="py-2.5 pr-3">{tr(lang, 'ක්‍රමය', 'Method', 'முறை')}</th>
                <th className="py-2.5 pr-3">{tr(lang, 'මුදල (LKR)', 'Amount', 'தொகை')}</th>
                <th className="py-2.5 pr-3">{tr(lang, 'රිසිට්පත් අංකය', 'Receipt Ref', 'ரசீது எண்')}</th>
                <th className="py-2.5 pr-3">{tr(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                <th className="py-2.5 text-right">{tr(lang, 'ක්‍රියා', 'Action', 'செயல்')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPayments.map((p) => (
                <tr key={p.id} className="hover:bg-emerald-50/30 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-3 font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                    <div>{p.paymentRef}</div>
                    <div className="text-[11px] font-normal text-slate-500">{p.paymentDate}</div>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{p.payerName}</div>
                    <div className="text-xs text-slate-500">{p.branchName}{p.citizenRefNo ? ` · ${p.citizenRefNo}` : ''}</div>
                  </td>
                  <td className="py-3 pr-3">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      p.method === 'cash'
                        ? 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                    }`}>
                      {p.method === 'govpay' ? 'GovPay' : p.method === 'lanka_qr' ? 'LankaQR' : p.method === 'bank_transfer' ? 'Bank' : 'Cash'}
                    </span>
                  </td>
                  <td className="py-3 pr-3 font-bold text-slate-900 dark:text-white">
                    Rs. {Number(p.amountLkr).toLocaleString('en-LK', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 pr-3 font-mono text-xs">{p.receiptRef}</td>
                  <td className="py-3 pr-3">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      p.status === 'verified'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                        : p.status === 'disputed'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                    }`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                    {p.status !== 'verified' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(p.paymentRef, 'verified')}
                        title="Verify receipt"
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="inline h-3.5 w-3.5 mr-0.5" />
                        {tr(lang, 'තහවුරු', 'Verify', 'உறுதி')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReceiptModal(p)}
                      title="Print QR receipt"
                      className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDigitalPayment(p.paymentRef);
                          await loadPayments();
                        }}
                        aria-label="Delete payment"
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredPayments.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    {tr(lang, 'තවමත් ගෙවීම් වාර්තා නොමැත.', 'No payment records found yet.', 'கட்டணப் பதிவுகள் எதுவும் இல்லை.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable QR Receipt Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 space-y-4 text-center">
            <div className="flex justify-end no-print">
              <button type="button" onClick={() => setReceiptModal(null)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">
                {tr(lang, 'ගෙවීම් සටහන් රිසිට්පත', 'Payment Reconciliation Slip', 'கட்டண ரசீது')}
              </p>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-0.5">{officeName}</h3>
              <p className="font-mono text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                {receiptModal.paymentRef}
              </p>
            </div>
            <div className="flex justify-center">
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <QRCodeSVG
                  value={`${officeId}|${receiptModal.paymentRef}|${receiptModal.receiptRef}|LKR:${receiptModal.amountLkr}|${receiptModal.paymentDate}`}
                  size={132}
                  level="M"
                  includeMargin
                />
              </div>
            </div>
            <div className="text-left text-xs space-y-1 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p><strong>{tr(lang, 'ගෙවන්නා:', 'Payer:', 'பெயர்:')}</strong> {receiptModal.payerName}</p>
              <p><strong>{tr(lang, 'ක්‍රමය:', 'Method:', 'முறை:')}</strong> {receiptModal.method.toUpperCase()}</p>
              <p><strong>{tr(lang, 'මුදල:', 'Amount:', 'தொகை:')}</strong> Rs. {Number(receiptModal.amountLkr).toLocaleString('en-LK', { minimumFractionDigits: 2 })}</p>
              <p><strong>{tr(lang, 'රිසිට්පත් අංකය:', 'Receipt Ref:', 'ரசீது:')}</strong> {receiptModal.receiptRef}</p>
              <p><strong>{tr(lang, 'දිනය:', 'Date:', 'தேதி:')}</strong> {receiptModal.paymentDate}</p>
              <p><strong>{tr(lang, 'තත්ත්වය:', 'Status:', 'நிலை:')}</strong> {receiptModal.status.toUpperCase()}</p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 no-print"
            >
              <Printer className="h-4 w-4" />
              {tr(lang, 'මුද්‍රණය කරන්න', 'Print Slip', 'அச்சிடு')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
