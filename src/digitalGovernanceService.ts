import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppointmentStatus,
  CitizenRequestRecord,
  CitizenRequestStatus,
  CitizenServiceCategory,
  CitizenStatusIndexRecord,
  DigitalPaymentRecord,
  PaymentFeeCategory,
  PaymentMethod,
  PaymentStatus,
  ServiceAppointmentRecord,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

export const DEFAULT_OFFICE_ID = 'MATARA_KS';
export const DEFAULT_DISTRICT_ID = 'MATARA';

export const CITIZEN_BRANCH_OPTIONS = [
  { id: 'B01', si: '01. ආයතන අංශය (Establishments)', en: '01. Establishments', ta: '01. தாபனப் பிரிவு' },
  { id: 'B02', si: '02. පාලන අංශය (Administration)', en: '02. Administration', ta: '02. நிருவாகப் பிரிவு' },
  { id: 'B03', si: '03. ගිණුම් අංශය (Accounts)', en: '03. Accounts', ta: '03. கணக்குப் பிரிவு' },
  { id: 'B04', si: '04. රෙජිස්ට්‍රාර් අංශය (Registrar)', en: '04. Registrar', ta: '04. பதிவாளர் பிரிவு' },
  { id: 'B05', si: '05. සමෘද්ධි අංශය (Samurdhi)', en: '05. Samurdhi', ta: '05. சமுர்த்திப் பிரிவு' },
  { id: 'B06', si: '06. ඉඩම් අංශය (Lands)', en: '06. Lands', ta: '06. காணிப் பிரிவு' },
  { id: 'B07', si: '07. සංවර්ධන අංශය (Development)', en: '07. Development', ta: '07. அபிவிருத்திப் பிரிவு' },
  { id: 'B08', si: '08. ග්‍රාම නිලධාරී අංශය (Grama Niladhari)', en: '08. Grama Niladhari', ta: '08. கிராம உத்தியோகத்தர் பிரிவு' },
  { id: 'SOCIAL', si: '09. සමාජ සේවා අංශය (Social Services)', en: '09. Social Services', ta: '09. சமூக சேவைகள் பிரிவு' },
  { id: 'B09', si: '10. විශ්‍රාම වැටුප් අංශය (Pensions)', en: '10. Pensions', ta: '10. ஓய்வூதியப் பிரிவு' },
];

export const IAU_CONTACT_INFO = {
  unitCode: 'DVMTRF',
  phoneDisplay: '0703734663',
  phoneE164: '+94703734663',
  whatsappDigits: '94703734663',
  email: 'iau.divsmatara@gmail.com',
  address: 'Kotuwa, Matara',
  ciabocHotline: '1954',
  complaintFormUrl: 'https://iaum.presidentsoffice.gov.lk/complaints/qr-form/F84ET',
  posterImage: '/assets/aistudio/image_3e32d8aa.png',
  officialQrImage: '/assets/aistudio/IMG-20261028-WA0082_19efd711.jpg',
};

/** Normalize Sri Lankan phone numbers into international digits (94XXXXXXXXX) and E.164 (+94XXXXXXXXX). */
export function normalizeSlPhone(raw: string): { e164: string; waDigits: string; telHref: string } {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  let waDigits = digits;
  if (digits.startsWith('0') && digits.length === 10) {
    waDigits = `94${digits.slice(1)}`;
  } else if (digits.length === 9 && digits.startsWith('7')) {
    waDigits = `94${digits}`;
  } else if (digits.startsWith('0094')) {
    waDigits = digits.slice(2);
  }
  const e164 = waDigits ? `+${waDigits}` : digits;
  const telHref = e164 ? `tel:${e164}` : '';
  return { e164, waDigits, telHref };
}

export function buildSmsHref(phone: string, body: string): string {
  const { e164 } = normalizeSlPhone(phone);
  if (!e164) return '';
  return `sms:${e164}?body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppHref(phone: string, text: string): string {
  const { waDigits } = normalizeSlPhone(phone);
  if (!waDigits) return '';
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
}

export const APPOINTMENT_TIME_SLOTS = [
  '09:00 - 09:30',
  '09:30 - 10:00',
  '10:00 - 10:30',
  '10:30 - 11:00',
  '11:00 - 11:30',
  '11:30 - 12:00',
  '13:30 - 14:00',
  '14:00 - 14:30',
  '14:30 - 15:00',
  '15:00 - 15:30',
];

function randomToken(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function generateCitizenRefCode(): string {
  const year = new Date().getFullYear();
  return `MDS-${year}-${randomToken(6)}`;
}

export function generateAppointmentRefCode(): string {
  const year = new Date().getFullYear();
  return `APT-${year}-${randomToken(6)}`;
}

export function generatePaymentRefCode(): string {
  const year = new Date().getFullYear();
  return `PAY-${year}-${randomToken(6)}`;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Public submission: writes citizen_requests + PII-free citizen_status_index atomically. */
export async function submitCitizenRequest(input: {
  officeId?: string;
  districtId?: string;
  serviceCategory: CitizenServiceCategory;
  serviceType: string;
  branchName: string;
  citizenName: string;
  nic: string;
  phone: string;
  address?: string;
  gramaNiladhariDiv?: string;
  description: string;
}): Promise<{ refCode: string; submittedDate: string }> {
  const refCode = generateCitizenRefCode();
  const officeId = (input.officeId || DEFAULT_OFFICE_ID).trim();
  const districtId = (input.districtId || DEFAULT_DISTRICT_ID).trim();
  const submittedDate = todayIsoDate();

  const requestPayload: Record<string, unknown> = {
    refCode,
    officeId,
    districtId,
    serviceCategory: input.serviceCategory,
    serviceType: input.serviceType.trim().slice(0, 160),
    branchName: input.branchName.trim().slice(0, 120),
    citizenName: input.citizenName.trim().slice(0, 150),
    nic: input.nic.trim().toUpperCase().slice(0, 20),
    phone: input.phone.trim().slice(0, 25),
    description: input.description.trim().slice(0, 1500),
    status: 'submitted' as CitizenRequestStatus,
    submittedDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.address?.trim()) {
    requestPayload.address = input.address.trim().slice(0, 300);
  }
  if (input.gramaNiladhariDiv?.trim()) {
    requestPayload.gramaNiladhariDiv = input.gramaNiladhariDiv.trim().slice(0, 120);
  }

  const indexPayload: Record<string, unknown> = {
    refCode,
    officeId,
    districtId,
    entryType: 'request',
    serviceType: input.serviceType.trim().slice(0, 160),
    branchName: input.branchName.trim().slice(0, 120),
    status: 'submitted' as CitizenRequestStatus,
    publicNote: 'Application received online and queued for officer review.',
    submittedDate,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'citizen_requests', refCode), requestPayload);
    batch.set(doc(db, 'citizen_status_index', refCode), indexPayload);
    await batch.commit();
    return { refCode, submittedDate };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `citizen_requests/${refCode}`);
  }
}

/** Public booking: writes service_appointments + PII-free citizen_status_index atomically. */
export async function bookServiceAppointment(input: {
  officeId?: string;
  districtId?: string;
  branchName: string;
  serviceType: string;
  citizenName: string;
  nic: string;
  phone: string;
  preferredDate: string;
  timeSlot: string;
  notes?: string;
}): Promise<{ refCode: string; slotSummary: string }> {
  const refCode = generateAppointmentRefCode();
  const officeId = (input.officeId || DEFAULT_OFFICE_ID).trim();
  const districtId = (input.districtId || DEFAULT_DISTRICT_ID).trim();
  const slotSummary = `${input.preferredDate.trim()} · ${input.timeSlot.trim()}`.slice(0, 60);

  const apptPayload: Record<string, unknown> = {
    refCode,
    officeId,
    districtId,
    branchName: input.branchName.trim().slice(0, 120),
    serviceType: input.serviceType.trim().slice(0, 160),
    citizenName: input.citizenName.trim().slice(0, 150),
    nic: input.nic.trim().toUpperCase().slice(0, 20),
    phone: input.phone.trim().slice(0, 25),
    preferredDate: input.preferredDate.trim().slice(0, 20),
    timeSlot: input.timeSlot.trim().slice(0, 40),
    status: 'booked' as AppointmentStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.notes?.trim()) {
    apptPayload.notes = input.notes.trim().slice(0, 600);
  }

  const indexPayload: Record<string, unknown> = {
    refCode,
    officeId,
    districtId,
    entryType: 'appointment',
    serviceType: input.serviceType.trim().slice(0, 160),
    branchName: input.branchName.trim().slice(0, 120),
    status: 'booked' as AppointmentStatus,
    publicNote: 'Appointment slot reserved. Bring your QR slip and original NIC.',
    submittedDate: todayIsoDate(),
    appointmentSlot: slotSummary,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'service_appointments', refCode), apptPayload);
    batch.set(doc(db, 'citizen_status_index', refCode), indexPayload);
    await batch.commit();
    return { refCode, slotSummary };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `service_appointments/${refCode}`);
  }
}

/** Public exact-ref lookup: reads ONLY PII-free citizen_status_index. */
export async function lookupCitizenStatus(
  rawRefCode: string
): Promise<CitizenStatusIndexRecord | null> {
  const refCode = rawRefCode.trim().toUpperCase();
  if (!refCode || !/^[A-Z0-9_-]{4,128}$/.test(refCode)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'citizen_status_index', refCode));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<CitizenStatusIndexRecord, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `citizen_status_index/${refCode}`);
  }
}

export async function listCitizenRequests(
  officeId: string,
  maxRows = 200
): Promise<CitizenRequestRecord[]> {
  try {
    const q = query(
      collection(db, 'citizen_requests'),
      where('officeId', '==', officeId),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CitizenRequestRecord, 'id'>) }))
      .sort((a, b) => (b.submittedDate || '').localeCompare(a.submittedDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'citizen_requests');
  }
}

export async function updateCitizenRequestStatus(input: {
  refCode: string;
  status: CitizenRequestStatus;
  publicNote: string;
  internalRemarks?: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const refCode = input.refCode.trim();
  const reqUpdate: Record<string, unknown> = {
    status: input.status,
    publicNote: input.publicNote.trim().slice(0, 400),
    updatedByUid: input.actorUid,
    updatedByName: input.actorName.trim().slice(0, 150),
    updatedAt: serverTimestamp(),
  };
  if (input.internalRemarks !== undefined) {
    reqUpdate.internalRemarks = input.internalRemarks.trim().slice(0, 600);
  }
  const idxUpdate: Record<string, unknown> = {
    status: input.status,
    publicNote: input.publicNote.trim().slice(0, 400),
    updatedAt: serverTimestamp(),
  };
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'citizen_requests', refCode), reqUpdate);
    batch.update(doc(db, 'citizen_status_index', refCode), idxUpdate);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `citizen_requests/${refCode}`);
  }
}

export async function deleteCitizenRequest(refCode: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'citizen_requests', refCode));
    batch.delete(doc(db, 'citizen_status_index', refCode));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `citizen_requests/${refCode}`);
  }
}

export async function listServiceAppointments(
  officeId: string,
  maxRows = 200
): Promise<ServiceAppointmentRecord[]> {
  try {
    const q = query(
      collection(db, 'service_appointments'),
      where('officeId', '==', officeId),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceAppointmentRecord, 'id'>) }))
      .sort((a, b) => (b.preferredDate || '').localeCompare(a.preferredDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'service_appointments');
  }
}

export async function updateServiceAppointmentStatus(input: {
  refCode: string;
  status: AppointmentStatus;
  publicNote: string;
  preferredDate?: string;
  timeSlot?: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const refCode = input.refCode.trim();
  const apptUpdate: Record<string, unknown> = {
    status: input.status,
    publicNote: input.publicNote.trim().slice(0, 400),
    updatedByUid: input.actorUid,
    updatedByName: input.actorName.trim().slice(0, 150),
    updatedAt: serverTimestamp(),
  };
  const idxUpdate: Record<string, unknown> = {
    status: input.status,
    publicNote: input.publicNote.trim().slice(0, 400),
    updatedAt: serverTimestamp(),
  };
  if (input.preferredDate && input.timeSlot) {
    apptUpdate.preferredDate = input.preferredDate.trim().slice(0, 20);
    apptUpdate.timeSlot = input.timeSlot.trim().slice(0, 40);
    idxUpdate.appointmentSlot = `${input.preferredDate.trim()} · ${input.timeSlot.trim()}`.slice(0, 60);
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'service_appointments', refCode), apptUpdate);
    batch.update(doc(db, 'citizen_status_index', refCode), idxUpdate);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `service_appointments/${refCode}`);
  }
}

export async function deleteServiceAppointment(refCode: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'service_appointments', refCode));
    batch.delete(doc(db, 'citizen_status_index', refCode));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `service_appointments/${refCode}`);
  }
}

// --- GovPay & LankaQR Digital Payments Ledger ---

export async function recordDigitalPayment(input: {
  officeId: string;
  districtId: string;
  feeCategory: PaymentFeeCategory;
  method: PaymentMethod;
  amountLkr: number;
  payerName: string;
  payerNic?: string;
  citizenRefNo?: string;
  branchName: string;
  receiptRef: string;
  paymentDate: string;
  remarks?: string;
  actorUid: string;
  actorName: string;
}): Promise<string> {
  const paymentRef = generatePaymentRefCode();
  const payload: Record<string, unknown> = {
    paymentRef,
    officeId: input.officeId.trim(),
    districtId: input.districtId.trim(),
    feeCategory: input.feeCategory,
    method: input.method,
    amountLkr: Math.max(0, Number(input.amountLkr) || 0),
    payerName: input.payerName.trim().slice(0, 150),
    branchName: input.branchName.trim().slice(0, 120),
    receiptRef: input.receiptRef.trim().slice(0, 100),
    paymentDate: (input.paymentDate || todayIsoDate()).trim().slice(0, 20),
    status: 'recorded' as PaymentStatus,
    recordedByUid: input.actorUid,
    recordedByName: input.actorName.trim().slice(0, 150),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.payerNic?.trim()) payload.payerNic = input.payerNic.trim().toUpperCase().slice(0, 20);
  if (input.citizenRefNo?.trim()) payload.citizenRefNo = input.citizenRefNo.trim().toUpperCase().slice(0, 64);
  if (input.remarks?.trim()) payload.remarks = input.remarks.trim().slice(0, 500);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'digital_payments', paymentRef), payload);
    await batch.commit();
    return paymentRef;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `digital_payments/${paymentRef}`);
  }
}

export async function listDigitalPayments(
  officeId: string,
  maxRows = 250
): Promise<DigitalPaymentRecord[]> {
  try {
    const q = query(
      collection(db, 'digital_payments'),
      where('officeId', '==', officeId),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<DigitalPaymentRecord, 'id'>) }))
      .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'digital_payments');
  }
}

export async function updateDigitalPaymentStatus(input: {
  paymentRef: string;
  status: PaymentStatus;
  remarks?: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    status: input.status,
    verifiedByUid: input.actorUid,
    verifiedByName: input.actorName.trim().slice(0, 150),
    updatedAt: serverTimestamp(),
  };
  if (input.remarks !== undefined) {
    payload.remarks = input.remarks.trim().slice(0, 500);
  }
  try {
    await updateDoc(doc(db, 'digital_payments', input.paymentRef), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `digital_payments/${input.paymentRef}`);
  }
}

export async function deleteDigitalPayment(paymentRef: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'digital_payments', paymentRef));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `digital_payments/${paymentRef}`);
  }
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
