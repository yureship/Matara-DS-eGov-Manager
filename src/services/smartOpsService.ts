import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';

function cleanIdPart(raw: string, fallback = 'ID'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || fallback).slice(0, 64);
}

function isoDateToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// ============================================================
// 1. MONTHLY PROGRAM & WORK DONE DIARY (4-Stage QR Signature)
// ============================================================
export type MonthlyDiaryStatus =
  | 'draft'
  | 'officer_signed'
  | 'clerk_checked'
  | 'supervisor_approved'
  | 'head_approved'
  | 'returned';

export interface AdvanceProgramEntry {
  id: string;
  date: string;
  plannedDuty: string;
  plannedLocation: string;
  estimatedKm: number;
}

export interface WorkDiaryEntry {
  id: string;
  date: string;
  timeFrom: string;
  timeTo: string;
  location: string;
  dutyDone: string;
  distanceKm: number;
  remarks?: string;
}

export interface MonthlyDiaryStageSign {
  uid: string;
  name: string;
  designation?: string;
  signedAt: string;
  verifyCode: string;
  note?: string;
}

export interface MonthlyDiaryRecord {
  id: string;
  officeId: string;
  districtId: string;
  monthKey: string;
  officerUid: string;
  officerNic?: string;
  officerName: string;
  officerDesignation?: string;
  officerDivision?: string;
  advanceEntries: AdvanceProgramEntry[];
  workEntries: WorkDiaryEntry[];
  totalKm: number;
  totalDays: number;
  status: MonthlyDiaryStatus;
  stageOfficer?: MonthlyDiaryStageSign;
  stageClerk?: MonthlyDiaryStageSign;
  stageSupervisor?: MonthlyDiaryStageSign;
  stageHead?: MonthlyDiaryStageSign;
  remarks?: string;
  updatedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export async function listMonthlyDiaries(officeId: string): Promise<MonthlyDiaryRecord[]> {
  const cleanOffice = cleanIdPart(officeId, 'MATARA_KS');
  const q = query(
    collection(db, 'monthly_diaries'),
    where('officeId', '==', cleanOffice),
    limit(250)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyDiaryRecord, 'id'>) }))
    .sort(
      (a, b) =>
        String(b.monthKey || '').localeCompare(String(a.monthKey || '')) ||
        String(a.officerName || '').localeCompare(String(b.officerName || ''))
    );
}

export async function saveMonthlyDiary(
  payload: Omit<MonthlyDiaryRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: Timestamp }
): Promise<string> {
  const cleanOffice = cleanIdPart(payload.officeId, 'MATARA_KS');
  const cleanMonth = String(payload.monthKey || new Date().toISOString().slice(0, 7)).slice(0, 7);
  const docId =
    payload.id ||
    `DIARY_${cleanOffice}_${cleanMonth.replace(/[^0-9]/g, '')}_${cleanIdPart(payload.officerUid)}`.slice(0, 120);

  const uniqueDates = new Set(
    (payload.workEntries || []).map((w) => String(w.date || '').trim()).filter(Boolean)
  );
  const totalKm = Math.round(
    (payload.workEntries || []).reduce((acc, w) => acc + Math.max(0, Number(w.distanceKm || 0)), 0) * 10
  ) / 10;

  const docData: Record<string, unknown> = {
    officeId: cleanOffice,
    districtId: cleanIdPart(payload.districtId, 'MATARA'),
    monthKey: cleanMonth,
    officerUid: cleanIdPart(payload.officerUid),
    officerName: String(payload.officerName || 'Officer').trim().slice(0, 150) || 'Officer',
    advanceEntries: (payload.advanceEntries || []).slice(0, 80),
    workEntries: (payload.workEntries || []).slice(0, 120),
    totalKm,
    totalDays: Math.min(31, uniqueDates.size),
    status: payload.status,
    updatedByUid: cleanIdPart(payload.updatedByUid),
    createdAt: payload.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.officerNic) docData.officerNic = String(payload.officerNic).trim().slice(0, 32);
  if (payload.officerDesignation)
    docData.officerDesignation = String(payload.officerDesignation).trim().slice(0, 150);
  if (payload.officerDivision)
    docData.officerDivision = String(payload.officerDivision).trim().slice(0, 150);
  if (payload.remarks) docData.remarks = String(payload.remarks).trim().slice(0, 500);
  if (payload.stageOfficer) docData.stageOfficer = payload.stageOfficer;
  if (payload.stageClerk) docData.stageClerk = payload.stageClerk;
  if (payload.stageSupervisor) docData.stageSupervisor = payload.stageSupervisor;
  if (payload.stageHead) docData.stageHead = payload.stageHead;

  await setDoc(doc(db, 'monthly_diaries', docId), docData);
  return docId;
}

export async function deleteMonthlyDiary(diaryId: string): Promise<void> {
  await deleteDoc(doc(db, 'monthly_diaries', diaryId));
}

// ============================================================
// 2. E-POST (Circulars, Memos, PDF Exchange)
// ============================================================
export type EPostCategory = 'circular' | 'memo' | 'pdf_exchange' | 'notice';

export interface EPostItemRecord {
  id: string;
  officeId: string;
  districtId: string;
  postNo: string;
  category: EPostCategory;
  title: string;
  senderName: string;
  senderBranch?: string;
  targetBranches: string[];
  body: string;
  attachmentUrl?: string;
  attachmentName?: string;
  convertedInwardNo?: string;
  convertedLetterId?: string;
  createdByUid: string;
  createdByName: string;
  createdDate: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export async function listEPostItems(officeId: string): Promise<EPostItemRecord[]> {
  const cleanOffice = cleanIdPart(officeId, 'MATARA_KS');
  const q = query(collection(db, 'epost_items'), where('officeId', '==', cleanOffice), limit(250));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<EPostItemRecord, 'id'>) }))
    .sort((a, b) => {
      const tA = a.createdAt?.toMillis?.() ?? 0;
      const tB = b.createdAt?.toMillis?.() ?? 0;
      return tB - tA || String(b.createdDate || '').localeCompare(String(a.createdDate || ''));
    });
}

export async function createEPostItem(
  payload: Omit<EPostItemRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const cleanOffice = cleanIdPart(payload.officeId, 'MATARA_KS');
  const id = `EP_${cleanOffice}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const docData: Record<string, unknown> = {
    officeId: cleanOffice,
    districtId: cleanIdPart(payload.districtId, 'MATARA'),
    postNo: String(payload.postNo || id).trim().slice(0, 64),
    category: payload.category,
    title: String(payload.title || '').trim().slice(0, 240),
    senderName: String(payload.senderName || 'Officer').trim().slice(0, 150),
    targetBranches: (payload.targetBranches || []).slice(0, 20),
    body: String(payload.body || '').trim().slice(0, 2500),
    createdByUid: cleanIdPart(payload.createdByUid),
    createdByName: String(payload.createdByName || 'Officer').trim().slice(0, 150),
    createdDate: payload.createdDate || isoDateToday(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.senderBranch) docData.senderBranch = String(payload.senderBranch).trim().slice(0, 150);
  if (payload.attachmentUrl) docData.attachmentUrl = String(payload.attachmentUrl).trim().slice(0, 800);
  if (payload.attachmentName) docData.attachmentName = String(payload.attachmentName).trim().slice(0, 160);
  await setDoc(doc(db, 'epost_items', id), docData);
  return id;
}

export async function markEPostConverted(
  item: EPostItemRecord,
  inwardNo: string,
  letterId: string
): Promise<void> {
  const docData: Record<string, unknown> = {
    officeId: cleanIdPart(item.officeId, 'MATARA_KS'),
    districtId: cleanIdPart(item.districtId, 'MATARA'),
    postNo: item.postNo,
    category: item.category,
    title: item.title,
    senderName: item.senderName,
    targetBranches: item.targetBranches || [],
    body: item.body || '',
    convertedInwardNo: inwardNo.slice(0, 80),
    convertedLetterId: letterId.slice(0, 128),
    createdByUid: item.createdByUid,
    createdByName: item.createdByName,
    createdDate: item.createdDate,
    createdAt: item.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (item.senderBranch) docData.senderBranch = item.senderBranch;
  if (item.attachmentUrl) docData.attachmentUrl = item.attachmentUrl;
  if (item.attachmentName) docData.attachmentName = item.attachmentName;
  await setDoc(doc(db, 'epost_items', item.id), docData);
}

export async function deleteEPostItem(itemId: string): Promise<void> {
  await deleteDoc(doc(db, 'epost_items', itemId));
}

// ============================================================
// 3. INTERNAL CONNECT MESSAGING
// ============================================================
export type ConnectChannelType = 'office' | 'branch' | 'direct';

export interface ConnectMessageRecord {
  id: string;
  officeId: string;
  districtId: string;
  channelType: ConnectChannelType;
  channelKey: string;
  channelLabel: string;
  senderUid: string;
  senderName: string;
  senderRoleLabel?: string;
  recipientUid?: string;
  recipientName?: string;
  body: string;
  attachmentUrl?: string;
  attachmentName?: string;
  sentAtIso: string;
  createdAt?: Timestamp;
}

export async function listConnectMessages(officeId: string): Promise<ConnectMessageRecord[]> {
  const cleanOffice = cleanIdPart(officeId, 'MATARA_KS');
  const q = query(collection(db, 'connect_messages'), where('officeId', '==', cleanOffice), limit(300));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ConnectMessageRecord, 'id'>) }))
    .sort((a, b) => String(a.sentAtIso || '').localeCompare(String(b.sentAtIso || '')));
}

export async function sendConnectMessage(
  payload: Omit<ConnectMessageRecord, 'id' | 'sentAtIso' | 'createdAt'>
): Promise<string> {
  const cleanOffice = cleanIdPart(payload.officeId, 'MATARA_KS');
  const id = `MSG_${cleanOffice}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const docData: Record<string, unknown> = {
    officeId: cleanOffice,
    districtId: cleanIdPart(payload.districtId, 'MATARA'),
    channelType: payload.channelType,
    channelKey: String(payload.channelKey || 'office').slice(0, 128),
    channelLabel: String(payload.channelLabel || 'Office Notice Board').slice(0, 160),
    senderUid: cleanIdPart(payload.senderUid),
    senderName: String(payload.senderName || 'Officer').trim().slice(0, 150),
    body: String(payload.body || '').trim().slice(0, 2000),
    sentAtIso: new Date().toISOString(),
    createdAt: serverTimestamp(),
  };
  if (payload.senderRoleLabel) docData.senderRoleLabel = String(payload.senderRoleLabel).slice(0, 120);
  if (payload.recipientUid) docData.recipientUid = String(payload.recipientUid).slice(0, 128);
  if (payload.recipientName) docData.recipientName = String(payload.recipientName).slice(0, 150);
  if (payload.attachmentUrl) docData.attachmentUrl = String(payload.attachmentUrl).slice(0, 800);
  if (payload.attachmentName) docData.attachmentName = String(payload.attachmentName).slice(0, 160);
  await setDoc(doc(db, 'connect_messages', id), docData);
  return id;
}

// ============================================================
// 4. DUTY ASSIGNMENT & PERFORMANCE TRACKING (My Duties)
// ============================================================
export type DutyStatus =
  | 'assigned'
  | 'in_progress'
  | 'extension_requested'
  | 'completed_pending_review'
  | 'approved'
  | 'returned';

export interface DutyAssignmentRecord {
  id: string;
  officeId: string;
  districtId: string;
  dutyNo: string;
  title: string;
  description?: string;
  priority: 'Normal' | 'Urgent' | 'Top Urgent';
  branchId?: string;
  branchName?: string;
  assignedToUid: string;
  assignedToName: string;
  assignedByUid: string;
  assignedByName: string;
  dueDate: string;
  attachmentUrl?: string;
  attachmentTitle?: string;
  status: DutyStatus;
  progressPercent: number;
  progressNotes?: string;
  requestedDueDate?: string;
  extensionReason?: string;
  rating?: number;
  supervisorFeedback?: string;
  qrVerifyCode?: string;
  approvedByUid?: string;
  approvedByName?: string;
  createdDate: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export async function listDutyAssignments(officeId: string): Promise<DutyAssignmentRecord[]> {
  const cleanOffice = cleanIdPart(officeId, 'MATARA_KS');
  const q = query(collection(db, 'duty_assignments'), where('officeId', '==', cleanOffice), limit(300));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<DutyAssignmentRecord, 'id'>) }))
    .sort((a, b) => {
      const tA = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
      const tB = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
      return tB - tA || String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
    });
}

export async function saveDutyAssignment(
  payload: Omit<DutyAssignmentRecord, 'id' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    createdAt?: Timestamp;
  }
): Promise<string> {
  const cleanOffice = cleanIdPart(payload.officeId, 'MATARA_KS');
  const id =
    payload.id || `DUTY_${cleanOffice}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const docData: Record<string, unknown> = {
    officeId: cleanOffice,
    districtId: cleanIdPart(payload.districtId, 'MATARA'),
    dutyNo: String(payload.dutyNo || id).trim().slice(0, 64),
    title: String(payload.title || '').trim().slice(0, 200),
    priority: payload.priority,
    assignedToUid: cleanIdPart(payload.assignedToUid),
    assignedToName: String(payload.assignedToName || 'Officer').trim().slice(0, 150),
    assignedByUid: cleanIdPart(payload.assignedByUid),
    assignedByName: String(payload.assignedByName || 'Supervisor').trim().slice(0, 150),
    dueDate: String(payload.dueDate || isoDateToday()).slice(0, 20),
    status: payload.status,
    progressPercent: Math.max(0, Math.min(100, Number(payload.progressPercent || 0))),
    createdDate: String(payload.createdDate || isoDateToday()).slice(0, 20),
    createdAt: payload.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.description) docData.description = String(payload.description).trim().slice(0, 2000);
  if (payload.branchId) docData.branchId = String(payload.branchId).trim().slice(0, 32);
  if (payload.branchName) docData.branchName = String(payload.branchName).trim().slice(0, 150);
  if (payload.attachmentUrl) docData.attachmentUrl = String(payload.attachmentUrl).trim().slice(0, 800);
  if (payload.attachmentTitle) docData.attachmentTitle = String(payload.attachmentTitle).trim().slice(0, 160);
  if (payload.progressNotes) docData.progressNotes = String(payload.progressNotes).trim().slice(0, 1000);
  if (payload.requestedDueDate) docData.requestedDueDate = String(payload.requestedDueDate).trim().slice(0, 20);
  if (payload.extensionReason) docData.extensionReason = String(payload.extensionReason).trim().slice(0, 500);
  if (typeof payload.rating === 'number') docData.rating = Math.max(0, Math.min(5, payload.rating));
  if (payload.supervisorFeedback)
    docData.supervisorFeedback = String(payload.supervisorFeedback).trim().slice(0, 600);
  if (payload.qrVerifyCode) docData.qrVerifyCode = String(payload.qrVerifyCode).trim().slice(0, 64);
  if (payload.approvedByUid) docData.approvedByUid = String(payload.approvedByUid).trim().slice(0, 128);
  if (payload.approvedByName) docData.approvedByName = String(payload.approvedByName).trim().slice(0, 150);

  await setDoc(doc(db, 'duty_assignments', id), docData);
  return id;
}

export async function updateDutyProgress(
  dutyId: string,
  updates: {
    status: DutyStatus;
    progressPercent: number;
    progressNotes?: string;
    requestedDueDate?: string;
    extensionReason?: string;
  }
): Promise<void> {
  const patch: Record<string, unknown> = {
    status: updates.status,
    progressPercent: Math.max(0, Math.min(100, Number(updates.progressPercent || 0))),
    updatedAt: serverTimestamp(),
  };
  if (updates.progressNotes !== undefined) {
    patch.progressNotes = String(updates.progressNotes).trim().slice(0, 1000);
  }
  if (updates.requestedDueDate !== undefined) {
    patch.requestedDueDate = String(updates.requestedDueDate).trim().slice(0, 20);
  }
  if (updates.extensionReason !== undefined) {
    patch.extensionReason = String(updates.extensionReason).trim().slice(0, 500);
  }
  await updateDoc(doc(db, 'duty_assignments', dutyId), patch);
}

export async function deleteDutyAssignment(dutyId: string): Promise<void> {
  await deleteDoc(doc(db, 'duty_assignments', dutyId));
}

// ============================================================
// 5. CITIZEN QR SERVICE RATINGS (Officer Name Board)
// ============================================================
export interface ServiceRatingRecord {
  id: string;
  officeId: string;
  districtId: string;
  officerUid?: string;
  officerNic?: string;
  officerName: string;
  officerDesignation?: string;
  rating: number;
  comment?: string;
  createdDate: string;
  createdAt?: Timestamp;
}

export async function listServiceRatings(officeId: string): Promise<ServiceRatingRecord[]> {
  const cleanOffice = cleanIdPart(officeId, 'MATARA_KS');
  const q = query(collection(db, 'service_ratings'), where('officeId', '==', cleanOffice), limit(400));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceRatingRecord, 'id'>) }))
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
}

export async function submitServiceRating(
  payload: Omit<ServiceRatingRecord, 'id' | 'createdDate' | 'createdAt'>
): Promise<string> {
  const cleanOffice = cleanIdPart(payload.officeId, 'MATARA_KS');
  const id = `RATE_${cleanOffice}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const docData: Record<string, unknown> = {
    officeId: cleanOffice,
    districtId: cleanIdPart(payload.districtId, 'MATARA'),
    officerName: String(payload.officerName || 'Officer').trim().slice(0, 150),
    rating: Math.max(1, Math.min(5, Math.round(Number(payload.rating || 5)))),
    createdDate: isoDateToday(),
    createdAt: serverTimestamp(),
  };
  if (payload.officerUid) docData.officerUid = String(payload.officerUid).trim().slice(0, 128);
  if (payload.officerNic) docData.officerNic = String(payload.officerNic).trim().slice(0, 32);
  if (payload.officerDesignation)
    docData.officerDesignation = String(payload.officerDesignation).trim().slice(0, 150);
  if (payload.comment) docData.comment = String(payload.comment).trim().slice(0, 400);
  await setDoc(doc(db, 'service_ratings', id), docData);
  return id;
}
