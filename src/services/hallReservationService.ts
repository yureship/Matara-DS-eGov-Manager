import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  HallAvailabilitySlot,
  HallBookingType,
  HallPaymentMethod,
  HallReservationRecord,
  HallReservationStatus,
  HallSpec,
  HallStatusIndexRecord,
  HallTimeSlot,
  HallVisibility,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

function clip(val: unknown, maxLen: number): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? '').trim();
  return s.slice(0, maxLen);
}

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

export function generateHallRefCode(): string {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `HB-${today}-${randomToken(6)}`;
}

export function generateHallSlotId(): string {
  return `SL-${randomToken(10)}`;
}

export function generateHallDocId(officeId: string): string {
  const cleanOffice = clip(officeId, 24).replace(/[^a-zA-Z0-9_-]/g, '_');
  return `HALL_${cleanOffice}_${randomToken(6)}`;
}

export function countInclusiveDays(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

export const STANDARD_HALL_RATES = {
  halfDayRateLkr: 12000,
  fullDayRateLkr: 20000,
  overtimeHourlyLkr: 1500,
  halfDayNoAcRateLkr: 10000,
  fullDayNoAcRateLkr: 16000,
  overtimeNoAcHourlyLkr: 1000,
  projectorFeeLkr: 5000,
  oilLampFeeLkr: 500,
  whiteboardFeeLkr: 250,
  securityDepositLkr: 5000,
  govtDiscountPercent: 50,
} as const;

export interface HallPricingOptions {
  acMode?: 'ac' | 'non_ac';
  extraHours?: number;
  useProjector?: boolean;
  useOilLamp?: boolean;
  useWhiteboard?: boolean;
  isGovernmentOrg?: boolean;
}

export interface HallPricingBreakdown {
  days: number;
  baseHallFeeLkr: number;
  discountLkr: number;
  hallFeeLkr: number;
  extraHoursFeeLkr: number;
  equipmentFeeLkr: number;
  depositLkr: number;
  totalBilledLkr: number;
}

export function calculateHallPricing(
  hall: Pick<
    HallSpec,
    | 'halfDayRateLkr'
    | 'fullDayRateLkr'
    | 'securityDepositLkr'
    | 'overtimeHourlyLkr'
    | 'halfDayNoAcRateLkr'
    | 'fullDayNoAcRateLkr'
    | 'overtimeNoAcHourlyLkr'
    | 'projectorFeeLkr'
    | 'oilLampFeeLkr'
    | 'whiteboardFeeLkr'
    | 'govtDiscountPercent'
  >,
  startDate: string,
  endDate: string,
  timeSlot: HallTimeSlot,
  feeWaived = false,
  options?: HallPricingOptions
): HallPricingBreakdown {
  const days = countInclusiveDays(startDate, endDate);
  if (feeWaived) {
    return {
      days,
      baseHallFeeLkr: 0,
      discountLkr: 0,
      hallFeeLkr: 0,
      extraHoursFeeLkr: 0,
      equipmentFeeLkr: 0,
      depositLkr: 0,
      totalBilledLkr: 0,
    };
  }
  const acMode = options?.acMode ?? 'ac';
  const isFullDay = timeSlot === 'full_day';
  const perDay =
    acMode === 'non_ac'
      ? isFullDay
        ? Number(hall.fullDayNoAcRateLkr ?? STANDARD_HALL_RATES.fullDayNoAcRateLkr)
        : Number(hall.halfDayNoAcRateLkr ?? STANDARD_HALL_RATES.halfDayNoAcRateLkr)
      : isFullDay
        ? Number(hall.fullDayRateLkr || 0)
        : Number(hall.halfDayRateLkr || 0);

  const baseHallFeeLkr = Math.max(0, perDay * days);
  const discountPct = options?.isGovernmentOrg
    ? Math.max(0, Math.min(100, Number(hall.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent)))
    : 0;
  const discountLkr = Math.round((baseHallFeeLkr * discountPct) / 100);
  const hallFeeLkr = Math.max(0, baseHallFeeLkr - discountLkr);

  const extraHours = Math.max(0, Math.round(Number(options?.extraHours) || 0));
  const extraRate =
    acMode === 'non_ac'
      ? Number(hall.overtimeNoAcHourlyLkr ?? STANDARD_HALL_RATES.overtimeNoAcHourlyLkr)
      : Number(hall.overtimeHourlyLkr ?? STANDARD_HALL_RATES.overtimeHourlyLkr);
  const extraHoursFeeLkr = Math.max(0, extraHours * extraRate);

  const projectorFee = options?.useProjector
    ? Number(hall.projectorFeeLkr ?? STANDARD_HALL_RATES.projectorFeeLkr)
    : 0;
  const oilLampFee = options?.useOilLamp
    ? Number(hall.oilLampFeeLkr ?? STANDARD_HALL_RATES.oilLampFeeLkr)
    : 0;
  const whiteboardFee = options?.useWhiteboard
    ? Number(hall.whiteboardFeeLkr ?? STANDARD_HALL_RATES.whiteboardFeeLkr)
    : 0;
  const equipmentFeeLkr = Math.max(0, projectorFee + oilLampFee + whiteboardFee);

  const depositLkr = Math.max(0, Number(hall.securityDepositLkr ?? STANDARD_HALL_RATES.securityDepositLkr));
  return {
    days,
    baseHallFeeLkr,
    discountLkr,
    hallFeeLkr,
    extraHoursFeeLkr,
    equipmentFeeLkr,
    depositLkr,
    totalBilledLkr: hallFeeLkr + extraHoursFeeLkr + equipmentFeeLkr + depositLkr,
  };
}

export function doDateRangesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  if (!s1 || !e1 || !s2 || !e2) return false;
  return s1 <= e2 && s2 <= e1;
}

export function doTimeSlotsConflict(t1: HallTimeSlot, t2: HallTimeSlot): boolean {
  if (t1 === 'full_day' || t2 === 'full_day') return true;
  return t1 === t2;
}

export function findConflictingAvailabilitySlots(
  slots: HallAvailabilitySlot[],
  hallId: string,
  startDate: string,
  endDate: string,
  timeSlot: HallTimeSlot,
  excludeSlotId?: string
): HallAvailabilitySlot[] {
  return slots.filter((slot) => {
    if (slot.hallId !== hallId) return false;
    if (excludeSlotId && slot.id === excludeSlotId) return false;
    if (slot.status === 'rejected' || slot.status === 'cancelled') return false;
    if (!doDateRangesOverlap(startDate, endDate, slot.startDate, slot.endDate)) return false;
    return doTimeSlotsConflict(timeSlot, slot.timeSlot);
  });
}

// --- Public Queries (Single-Field Index Safe, Zero PII) ---

export async function listPublicHallsByLocation(
  districtId: string,
  officeId?: string
): Promise<HallSpec[]> {
  try {
    const q = query(
      collection(db, 'halls'),
      where('visibility', '==', 'public_and_official'),
      limit(400)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HallSpec, 'id'>) }))
      .filter(
        (h) =>
          h.isActive === true &&
          h.districtId === districtId &&
          (!officeId || officeId === 'ALL' || h.officeId === officeId)
      )
      .sort((a, b) => (a.nameEn || '').localeCompare(b.nameEn || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'halls');
    return [];
  }
}

export async function listPublicHallAvailabilitySlots(hallId: string): Promise<HallAvailabilitySlot[]> {
  try {
    const q = query(
      collection(db, 'hall_availability_slots'),
      where('hallId', '==', hallId),
      limit(350)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HallAvailabilitySlot, 'id'>) }))
      .filter((s) => s.status !== 'rejected' && s.status !== 'cancelled');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'hall_availability_slots');
    return [];
  }
}

export async function lookupHallStatusIndex(refCode: string): Promise<HallStatusIndexRecord | null> {
  const cleanRef = clip(refCode.toUpperCase(), 64).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanRef) return null;
  try {
    const snap = await getDoc(doc(db, 'hall_status_index', cleanRef));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<HallStatusIndexRecord, 'id'>) };
  } catch {
    return null;
  }
}

// --- Staff Queries ---

export async function listStaffHalls(
  officeId: string,
  isDistrictOversight = false,
  districtId = ''
): Promise<HallSpec[]> {
  try {
    const q =
      isDistrictOversight && districtId
        ? query(collection(db, 'halls'), where('districtId', '==', districtId), limit(200))
        : query(collection(db, 'halls'), where('officeId', '==', officeId), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HallSpec, 'id'>) }))
      .sort((a, b) => (a.nameEn || '').localeCompare(b.nameEn || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'halls');
    return [];
  }
}

export async function listStaffHallReservations(
  officeId: string,
  isDistrictOversight = false,
  districtId = ''
): Promise<HallReservationRecord[]> {
  try {
    const resQuery =
      isDistrictOversight && districtId
        ? query(collection(db, 'hall_reservations'), where('districtId', '==', districtId), limit(300))
        : query(collection(db, 'hall_reservations'), where('officeId', '==', officeId), limit(300));
    const idxQuery =
      isDistrictOversight && districtId
        ? query(collection(db, 'hall_status_index'), where('districtId', '==', districtId), limit(300))
        : query(collection(db, 'hall_status_index'), where('officeId', '==', officeId), limit(300));

    const [resSnap, idxSnap] = await Promise.all([getDocs(resQuery), getDocs(idxQuery)]);
    const idxMap = new Map<string, HallStatusIndexRecord>();
    for (const d of idxSnap.docs) {
      idxMap.set(d.id, { id: d.id, ...(d.data() as Omit<HallStatusIndexRecord, 'id'>) });
    }

    const list: HallReservationRecord[] = resSnap.docs.map((d) => {
      const base = { id: d.id, ...(d.data() as Omit<HallReservationRecord, 'id'>) };
      const idx = idxMap.get(d.id);
      if (
        idx &&
        idx.status === 'slip_uploaded' &&
        base.status !== 'confirmed' &&
        base.status !== 'rejected' &&
        base.status !== 'cancelled'
      ) {
        return {
          ...base,
          status: idx.status,
          paymentMethod: idx.paymentMethod ?? base.paymentMethod,
          govPayRef: idx.govPayRef ?? base.govPayRef,
          govPayBank: idx.govPayBank ?? base.govPayBank,
          slipRef: idx.slipRef ?? base.slipRef,
          slipUrl: idx.slipUrl ?? base.slipUrl,
          slipFileName: idx.slipFileName ?? base.slipFileName,
          paymentDate: idx.paymentDate ?? base.paymentDate,
          submittedAmountLkr: idx.submittedAmountLkr ?? base.submittedAmountLkr,
          payerRemarks: idx.payerRemarks ?? base.payerRemarks,
          slotId: idx.slotId ?? base.slotId,
        };
      }
      return { ...base, slotId: base.slotId ?? idx?.slotId };
    });

    return list.sort(
      (a, b) =>
        (b.startDate || '').localeCompare(a.startDate || '') ||
        (b.submittedDate || '').localeCompare(a.submittedDate || '')
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'hall_reservations');
    return [];
  }
}

export async function listStaffAvailabilitySlots(
  officeId: string,
  isDistrictOversight = false,
  districtId = ''
): Promise<HallAvailabilitySlot[]> {
  try {
    const q =
      isDistrictOversight && districtId
        ? query(collection(db, 'hall_availability_slots'), where('districtId', '==', districtId), limit(400))
        : query(collection(db, 'hall_availability_slots'), where('officeId', '==', officeId), limit(400));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HallAvailabilitySlot, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'hall_availability_slots');
    return [];
  }
}

// --- Hall CRUD ---

export interface SaveHallInput {
  id?: string;
  hallCode?: string;
  officeId: string;
  districtId: string;
  officeName: string;
  nameSi: string;
  nameEn: string;
  nameTa?: string;
  visibility: HallVisibility;
  capacity: number;
  halfDayRateLkr: number;
  fullDayRateLkr: number;
  overtimeHourlyLkr: number;
  securityDepositLkr: number;
  halfDayNoAcRateLkr?: number;
  fullDayNoAcRateLkr?: number;
  overtimeNoAcHourlyLkr?: number;
  projectorFeeLkr?: number;
  oilLampFeeLkr?: number;
  whiteboardFeeLkr?: number;
  govtDiscountPercent?: number;
  locationDesc?: string;
  facilities?: string;
  bankInstructions?: string;
  govPayServiceCode?: string;
  assignedOfficerUid?: string;
  assignedOfficerName?: string;
  isActive: boolean;
}

export async function saveHallSpec(
  input: SaveHallInput,
  actor: { uid: string; name: string }
): Promise<string> {
  const isNew = !input.id;
  const hallId = input.id || generateHallDocId(input.officeId);
  const path = `halls/${hallId}`;

  const payload: Record<string, unknown> = {
    officeId: clip(input.officeId, 64),
    districtId: clip(input.districtId, 64),
    officeName: clip(input.officeName, 160),
    nameSi: clip(input.nameSi || input.nameEn, 160),
    nameEn: clip(input.nameEn || input.nameSi, 160),
    visibility: input.visibility,
    capacity: Math.max(1, Math.min(20000, Math.round(Number(input.capacity) || 50))),
    halfDayRateLkr: Math.max(0, Number(input.halfDayRateLkr) || 0),
    fullDayRateLkr: Math.max(0, Number(input.fullDayRateLkr) || 0),
    overtimeHourlyLkr: Math.max(0, Number(input.overtimeHourlyLkr) || 0),
    securityDepositLkr: Math.max(0, Number(input.securityDepositLkr) || 0),
    isActive: Boolean(input.isActive),
    updatedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  };

  if (input.halfDayNoAcRateLkr !== undefined) payload.halfDayNoAcRateLkr = Math.max(0, Number(input.halfDayNoAcRateLkr) || 0);
  if (input.fullDayNoAcRateLkr !== undefined) payload.fullDayNoAcRateLkr = Math.max(0, Number(input.fullDayNoAcRateLkr) || 0);
  if (input.overtimeNoAcHourlyLkr !== undefined) payload.overtimeNoAcHourlyLkr = Math.max(0, Number(input.overtimeNoAcHourlyLkr) || 0);
  if (input.projectorFeeLkr !== undefined) payload.projectorFeeLkr = Math.max(0, Number(input.projectorFeeLkr) || 0);
  if (input.oilLampFeeLkr !== undefined) payload.oilLampFeeLkr = Math.max(0, Number(input.oilLampFeeLkr) || 0);
  if (input.whiteboardFeeLkr !== undefined) payload.whiteboardFeeLkr = Math.max(0, Number(input.whiteboardFeeLkr) || 0);
  if (input.govtDiscountPercent !== undefined) payload.govtDiscountPercent = Math.max(0, Math.min(100, Number(input.govtDiscountPercent) || 0));
  if (clip(input.hallCode, 40)) payload.hallCode = clip(input.hallCode, 40);
  if (clip(input.nameTa, 160)) payload.nameTa = clip(input.nameTa, 160);
  if (clip(input.locationDesc, 200)) payload.locationDesc = clip(input.locationDesc, 200);
  if (clip(input.facilities, 400)) payload.facilities = clip(input.facilities, 400);
  if (clip(input.bankInstructions, 500)) payload.bankInstructions = clip(input.bankInstructions, 500);
  if (clip(input.govPayServiceCode, 120)) payload.govPayServiceCode = clip(input.govPayServiceCode, 120);
  if (clip(input.assignedOfficerUid, 128)) payload.assignedOfficerUid = clip(input.assignedOfficerUid, 128);
  if (clip(input.assignedOfficerName, 150)) payload.assignedOfficerName = clip(input.assignedOfficerName, 150);

  try {
    if (isNew) {
      await setDoc(doc(db, 'halls', hallId), {
        ...payload,
        createdByUid: actor.uid,
        createdByName: clip(actor.name || 'Officer', 150),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'halls', hallId), payload);
    }
    return hallId;
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    return hallId;
  }
}

export async function deleteHallSpec(hallId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'halls', hallId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `halls/${hallId}`);
  }
}

// --- Public & Official Reservations ---

export interface SubmitPublicHallBookingInput {
  hall: HallSpec;
  startDate: string;
  endDate: string;
  timeSlot: HallTimeSlot;
  eventTitle: string;
  applicantName: string;
  applicantNic: string;
  applicantPhone: string;
  applicantEmail?: string;
  applicantAddress?: string;
  organizationOrBranch?: string;
  expectedAttendees: number;
  purposeNotes?: string;
  pricingOptions?: HallPricingOptions;
}

export async function submitPublicHallReservation(
  input: SubmitPublicHallBookingInput
): Promise<{ refCode: string; totalBilledLkr: number }> {
  const activeSlots = await listPublicHallAvailabilitySlots(input.hall.id);
  const conflicts = findConflictingAvailabilitySlots(
    activeSlots,
    input.hall.id,
    input.startDate,
    input.endDate,
    input.timeSlot
  );
  if (conflicts.length > 0) {
    throw new Error('CONFLICT_SLOT_TAKEN');
  }

  const refCode = generateHallRefCode();
  const slotId = generateHallSlotId();
  const submittedDate = new Date().toISOString().slice(0, 10);
  const pricing = calculateHallPricing(
    input.hall,
    input.startDate,
    input.endDate,
    input.timeSlot,
    false,
    input.pricingOptions
  );
  const hallNameDisplay = input.hall.nameEn || input.hall.nameSi;
  const billedHallComponent = pricing.hallFeeLkr + pricing.extraHoursFeeLkr + pricing.equipmentFeeLkr;

  const summaryParts: string[] = [];
  if (input.pricingOptions) {
    summaryParts.push(input.pricingOptions.acMode === 'non_ac' ? 'Non-A/C' : 'A/C');
    if (input.pricingOptions.isGovernmentOrg) summaryParts.push(`Govt ${input.hall.govtDiscountPercent ?? STANDARD_HALL_RATES.govtDiscountPercent}% off (-Rs.${pricing.discountLkr})`);
    if ((input.pricingOptions.extraHours || 0) > 0) summaryParts.push(`Extra ${input.pricingOptions.extraHours}h (Rs.${pricing.extraHoursFeeLkr})`);
    const eq: string[] = [];
    if (input.pricingOptions.useProjector) eq.push('Projector');
    if (input.pricingOptions.useOilLamp) eq.push('Oil Lamp');
    if (input.pricingOptions.useWhiteboard) eq.push('Whiteboard');
    if (eq.length > 0) summaryParts.push(`Eq: ${eq.join(', ')} (Rs.${pricing.equipmentFeeLkr})`);
  }
  const pricingSummary = summaryParts.length > 0 ? `[${summaryParts.join(' | ')}]` : '';
  const combinedPurpose = [pricingSummary, clip(input.purposeNotes, 700)].filter(Boolean).join(' ');

  const reservationDoc: Record<string, unknown> = {
    refCode,
    slotId,
    hallId: input.hall.id,
    hallName: clip(hallNameDisplay, 160),
    officeId: clip(input.hall.officeId, 64),
    districtId: clip(input.hall.districtId, 64),
    officeName: clip(input.hall.officeName, 160),
    bookingType: 'public' as HallBookingType,
    startDate: clip(input.startDate, 20),
    endDate: clip(input.endDate, 20),
    timeSlot: input.timeSlot,
    eventTitle: clip(input.eventTitle, 200),
    applicantName: clip(input.applicantName, 150),
    applicantNic: clip(input.applicantNic, 20),
    applicantPhone: clip(input.applicantPhone, 25),
    expectedAttendees: Math.max(1, Math.min(20000, Math.round(Number(input.expectedAttendees) || 1))),
    feeWaived: false,
    hallFeeLkr: billedHallComponent,
    depositLkr: pricing.depositLkr,
    totalBilledLkr: pricing.totalBilledLkr,
    paidAmountLkr: 0,
    status: 'pending_approval' as HallReservationStatus,
    submittedDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (clip(input.applicantEmail, 150)) reservationDoc.applicantEmail = clip(input.applicantEmail, 150);
  if (clip(input.applicantAddress, 300)) reservationDoc.applicantAddress = clip(input.applicantAddress, 300);
  if (clip(input.organizationOrBranch, 160)) reservationDoc.organizationOrBranch = clip(input.organizationOrBranch, 160);
  if (clip(combinedPurpose, 800)) reservationDoc.purposeNotes = clip(combinedPurpose, 800);
  if (clip(input.hall.assignedOfficerUid, 128)) reservationDoc.assignedOfficerUid = clip(input.hall.assignedOfficerUid, 128);
  if (clip(input.hall.assignedOfficerName, 150)) reservationDoc.assignedOfficerName = clip(input.hall.assignedOfficerName, 150);

  const slotDoc: Record<string, unknown> = {
    hallId: input.hall.id,
    officeId: clip(input.hall.officeId, 64),
    districtId: clip(input.hall.districtId, 64),
    startDate: clip(input.startDate, 20),
    endDate: clip(input.endDate, 20),
    timeSlot: input.timeSlot,
    bookingType: 'public',
    status: 'pending_approval',
    updatedAt: serverTimestamp(),
  };

  const statusIdxDoc: Record<string, unknown> = {
    refCode,
    slotId,
    hallId: input.hall.id,
    hallName: clip(hallNameDisplay, 160),
    officeId: clip(input.hall.officeId, 64),
    districtId: clip(input.hall.districtId, 64),
    officeName: clip(input.hall.officeName, 160),
    bookingType: 'public',
    startDate: clip(input.startDate, 20),
    endDate: clip(input.endDate, 20),
    timeSlot: input.timeSlot,
    feeWaived: false,
    hallFeeLkr: billedHallComponent,
    depositLkr: pricing.depositLkr,
    totalBilledLkr: pricing.totalBilledLkr,
    paidAmountLkr: 0,
    status: 'pending_approval',
    submittedDate,
    updatedAt: serverTimestamp(),
  };

  if (clip(input.hall.bankInstructions, 500)) statusIdxDoc.bankInstructions = clip(input.hall.bankInstructions, 500);
  if (clip(input.hall.govPayServiceCode, 120)) statusIdxDoc.govPayServiceCode = clip(input.hall.govPayServiceCode, 120);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'hall_reservations', refCode), reservationDoc);
    batch.set(doc(db, 'hall_availability_slots', slotId), slotDoc);
    batch.set(doc(db, 'hall_status_index', refCode), statusIdxDoc);
    await batch.commit();
    return { refCode, totalBilledLkr: pricing.totalBilledLkr };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `hall_reservations/${refCode}`);
    throw err;
  }
}

export interface CreateOfficialHallBookingInput {
  hall: HallSpec;
  startDate: string;
  endDate: string;
  timeSlot: HallTimeSlot;
  eventTitle: string;
  organizingBranch: string;
  responsibleOfficerName: string;
  contactPhone: string;
  expectedAttendees: number;
  purposeNotes?: string;
}

export async function createOfficialHallReservation(
  input: CreateOfficialHallBookingInput,
  actor: { uid: string; name: string }
): Promise<string> {
  const activeSlots = await listPublicHallAvailabilitySlots(input.hall.id);
  const conflicts = findConflictingAvailabilitySlots(
    activeSlots,
    input.hall.id,
    input.startDate,
    input.endDate,
    input.timeSlot
  );
  if (conflicts.length > 0) {
    throw new Error('CONFLICT_SLOT_TAKEN');
  }

  const refCode = generateHallRefCode();
  const slotId = generateHallSlotId();
  const submittedDate = new Date().toISOString().slice(0, 10);
  const hallNameDisplay = input.hall.nameEn || input.hall.nameSi;

  const reservationDoc: Record<string, unknown> = {
    refCode,
    slotId,
    hallId: input.hall.id,
    hallName: clip(hallNameDisplay, 160),
    officeId: clip(input.hall.officeId, 64),
    districtId: clip(input.hall.districtId, 64),
    officeName: clip(input.hall.officeName, 160),
    bookingType: 'official',
    startDate: clip(input.startDate, 20),
    endDate: clip(input.endDate, 20),
    timeSlot: input.timeSlot,
    eventTitle: clip(input.eventTitle, 200),
    applicantName: clip(input.responsibleOfficerName || actor.name, 150),
    applicantNic: 'OFFICIAL',
    applicantPhone: clip(input.contactPhone || 'Office', 25),
    organizationOrBranch: clip(input.organizingBranch || 'Secretariat', 160),
    expectedAttendees: Math.max(1, Math.min(20000, Math.round(Number(input.expectedAttendees) || 1))),
    feeWaived: true,
    hallFeeLkr: 0,
    depositLkr: 0,
    totalBilledLkr: 0,
    paidAmountLkr: 0,
    status: 'confirmed',
    paymentMethod: 'waived',
    submittedDate,
    submittedByUid: actor.uid,
    approvedByUid: actor.uid,
    approvedByName: clip(actor.name, 150),
    updatedByUid: actor.uid,
    updatedByName: clip(actor.name, 150),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (clip(input.purposeNotes, 800)) reservationDoc.purposeNotes = clip(input.purposeNotes, 800);
  if (clip(input.hall.assignedOfficerUid, 128)) reservationDoc.assignedOfficerUid = clip(input.hall.assignedOfficerUid, 128);
  if (clip(input.hall.assignedOfficerName, 150)) reservationDoc.assignedOfficerName = clip(input.hall.assignedOfficerName, 150);

  const slotDoc: Record<string, unknown> = {
    hallId: input.hall.id,
    officeId: clip(input.hall.officeId, 64),
    districtId: clip(input.hall.districtId, 64),
    startDate: clip(input.startDate, 20),
    endDate: clip(input.endDate, 20),
    timeSlot: input.timeSlot,
    bookingType: 'official',
    status: 'confirmed',
    updatedAt: serverTimestamp(),
  };

  const statusIdxDoc: Record<string, unknown> = {
    refCode,
    slotId,
    hallId: input.hall.id,
    hallName: clip(hallNameDisplay, 160),
    officeId: clip(input.hall.officeId, 64),
    districtId: clip(input.hall.districtId, 64),
    officeName: clip(input.hall.officeName, 160),
    bookingType: 'official',
    startDate: clip(input.startDate, 20),
    endDate: clip(input.endDate, 20),
    timeSlot: input.timeSlot,
    feeWaived: true,
    hallFeeLkr: 0,
    depositLkr: 0,
    totalBilledLkr: 0,
    paidAmountLkr: 0,
    status: 'confirmed',
    paymentMethod: 'waived',
    submittedDate,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'hall_reservations', refCode), reservationDoc);
    batch.set(doc(db, 'hall_availability_slots', slotId), slotDoc);
    batch.set(doc(db, 'hall_status_index', refCode), statusIdxDoc);
    await batch.commit();
    return refCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `hall_reservations/${refCode}`);
    throw err;
  }
}

// --- Public Citizen Payment Proof (Bank Slip OR GovPay Online) ---

export interface SubmitCitizenHallPaymentInput {
  paymentMethod: 'bank_slip' | 'govpay';
  slotId?: string;
  govPayRef?: string;
  govPayBank?: string;
  slipRef?: string;
  slipUrl?: string;
  slipFileName?: string;
  paymentDate: string;
  submittedAmountLkr: number;
  payerRemarks?: string;
}

export async function submitCitizenHallPayment(
  refCode: string,
  input: SubmitCitizenHallPaymentInput
): Promise<void> {
  const cleanRef = clip(refCode.toUpperCase(), 64);
  try {
    const idxUpdate: Record<string, unknown> = {
      status: 'slip_uploaded',
      paymentMethod: input.paymentMethod,
      paymentDate: clip(input.paymentDate, 20),
      submittedAmountLkr: Math.max(0, Number(input.submittedAmountLkr) || 0),
      updatedAt: serverTimestamp(),
    };
    if (clip(input.govPayRef, 100)) idxUpdate.govPayRef = clip(input.govPayRef, 100);
    if (clip(input.govPayBank, 100)) idxUpdate.govPayBank = clip(input.govPayBank, 100);
    if (clip(input.slipRef, 100)) idxUpdate.slipRef = clip(input.slipRef, 100);
    if (clip(input.slipUrl, 500)) idxUpdate.slipUrl = clip(input.slipUrl, 500);
    if (clip(input.slipFileName, 150)) idxUpdate.slipFileName = clip(input.slipFileName, 150);
    if (clip(input.payerRemarks, 400)) idxUpdate.payerRemarks = clip(input.payerRemarks, 400);

    const batch = writeBatch(db);
    batch.update(doc(db, 'hall_status_index', cleanRef), idxUpdate);
    if (input.slotId) {
      batch.update(doc(db, 'hall_availability_slots', input.slotId), {
        status: 'slip_uploaded',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hall_status_index/${cleanRef}`);
  }
}

// --- Staff Workflow Actions ---

export async function updateHallReservationWorkflow(
  refCode: string,
  slotId: string | undefined,
  action: 'approve_for_payment' | 'reject' | 'cancel',
  actor: { uid: string; name: string },
  options?: { publicNote?: string; internalRemarks?: string; assignedOfficerUid?: string; assignedOfficerName?: string }
): Promise<void> {
  const newStatus: HallReservationStatus =
    action === 'approve_for_payment'
      ? 'approved_awaiting_payment'
      : action === 'reject'
        ? 'rejected'
        : 'cancelled';

  const resPatch: Record<string, unknown> = {
    status: newStatus,
    updatedByUid: actor.uid,
    updatedByName: clip(actor.name, 150),
    updatedAt: serverTimestamp(),
  };
  if (action === 'approve_for_payment') {
    resPatch.approvedByUid = actor.uid;
    resPatch.approvedByName = clip(actor.name, 150);
  }
  if (options?.publicNote !== undefined) resPatch.publicNote = clip(options.publicNote, 400);
  if (options?.internalRemarks !== undefined) resPatch.internalRemarks = clip(options.internalRemarks, 600);
  if (options?.assignedOfficerUid) {
    resPatch.assignedOfficerUid = clip(options.assignedOfficerUid, 128);
    resPatch.assignedOfficerName = clip(options.assignedOfficerName || '', 150);
  }

  const idxPatch: Record<string, unknown> = {
    status: newStatus,
    updatedAt: serverTimestamp(),
  };
  if (options?.publicNote !== undefined) idxPatch.publicNote = clip(options.publicNote, 400);

  const slotPatch: Record<string, unknown> = {
    status: newStatus,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'hall_reservations', refCode), resPatch);
    batch.update(doc(db, 'hall_status_index', refCode), idxPatch);
    if (slotId) {
      batch.update(doc(db, 'hall_availability_slots', slotId), slotPatch);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hall_reservations/${refCode}`);
  }
}

export interface VerifyHallPaymentInput {
  action: 'confirm_payment' | 'return_payment';
  slotId?: string;
  paidAmountLkr: number;
  paymentMethod: HallPaymentMethod;
  govPayRef?: string;
  govPayBank?: string;
  slipRef?: string;
  slipUrl?: string;
  slipFileName?: string;
  paymentDate?: string;
  payerRemarks?: string;
  publicNote?: string;
  internalRemarks?: string;
}

export async function verifyHallPaymentBySubjectOfficer(
  refCode: string,
  input: VerifyHallPaymentInput,
  actor: { uid: string; name: string }
): Promise<void> {
  const newStatus: HallReservationStatus =
    input.action === 'confirm_payment' ? 'confirmed' : 'approved_awaiting_payment';
  const verifiedPaid = input.action === 'confirm_payment' ? Math.max(0, Number(input.paidAmountLkr) || 0) : 0;

  const sharedPaymentFields: Record<string, unknown> = {
    status: newStatus,
    paidAmountLkr: verifiedPaid,
    paymentMethod: input.paymentMethod,
    updatedAt: serverTimestamp(),
  };
  if (clip(input.govPayRef, 100)) sharedPaymentFields.govPayRef = clip(input.govPayRef, 100);
  if (clip(input.govPayBank, 100)) sharedPaymentFields.govPayBank = clip(input.govPayBank, 100);
  if (clip(input.slipRef, 100)) sharedPaymentFields.slipRef = clip(input.slipRef, 100);
  if (clip(input.slipUrl, 500)) sharedPaymentFields.slipUrl = clip(input.slipUrl, 500);
  if (clip(input.slipFileName, 150)) sharedPaymentFields.slipFileName = clip(input.slipFileName, 150);
  if (clip(input.paymentDate, 20)) sharedPaymentFields.paymentDate = clip(input.paymentDate, 20);
  if (clip(input.payerRemarks, 400)) sharedPaymentFields.payerRemarks = clip(input.payerRemarks, 400);
  if (input.publicNote !== undefined) sharedPaymentFields.publicNote = clip(input.publicNote, 400);

  const resPatch: Record<string, unknown> = {
    ...sharedPaymentFields,
    paymentVerifiedByUid: actor.uid,
    paymentVerifiedByName: clip(actor.name, 150),
    updatedByUid: actor.uid,
    updatedByName: clip(actor.name, 150),
  };
  if (input.internalRemarks !== undefined) resPatch.internalRemarks = clip(input.internalRemarks, 600);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'hall_reservations', refCode), resPatch);
    batch.update(doc(db, 'hall_status_index', refCode), sharedPaymentFields);
    if (input.slotId) {
      batch.update(doc(db, 'hall_availability_slots', input.slotId), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hall_reservations/${refCode}`);
  }
}

export async function deleteHallReservationRecord(refCode: string, slotId?: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'hall_reservations', refCode));
    batch.delete(doc(db, 'hall_status_index', refCode));
    if (slotId) {
      batch.delete(doc(db, 'hall_availability_slots', slotId));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `hall_reservations/${refCode}`);
  }
}
