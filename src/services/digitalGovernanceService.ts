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
  { id: 'B01', si: 'ආයතන අංශය (B01)', en: 'Establishment (B01)', ta: 'நிறுவனப் பிரிவு (B01)' },
  { id: 'B02', si: 'ගිණුම් අංශය (B02)', en: 'Accounts (B02)', ta: 'கணக்குப் பிரிவு (B02)' },
  { id: 'B03', si: 'රෙජිස්ට්‍රාර් අංශය (B03)', en: 'Registrar (B03)', ta: 'பதிவாளர் பிரிவு (B03)' },
  { id: 'B04', si: 'සංවර්ධන අංශය (B04)', en: 'Development (B04)', ta: 'அபிவிருத்திப் பிரிவு (B04)' },
  { id: 'B05', si: 'ඉඩම් අංශය (B05)', en: 'Land (B05)', ta: 'காணிப் பிரிவு (B05)' },
  { id: 'B06', si: 'සමෘද්ධි අංශය (B06)', en: 'Samurdhi (B06)', ta: 'சமுர்த்திப் பிரிவு (B06)' },
  { id: 'B07', si: 'පරිපාලන / සමාජ සේවා (B07)', en: 'Admin / Social Services (B07)', ta: 'நிர்வாகம் / சமூக சேவை (B07)' },
  { id: 'B08', si: 'ආපදා / ග්‍රාම නිලධාරී (B08)', en: 'Disaster / GN (B08)', ta: 'அனர்த்த / கிராம உத்தியோகத்தர் (B08)' },
];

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
