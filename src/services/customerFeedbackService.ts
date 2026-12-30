import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  CustomerFeedbackRecord,
  CustomerFeedbackSource,
  PublicBranchOfficerEntry,
  StaffMember,
} from '../types';
import {
  CANONICAL_BRANCHES_10,
  getCanonicalBranchByKey,
  resolveCanonicalBranch,
} from '../utils/canonicalBranches';
import { db, handleFirestoreError, OperationType } from './firebase';

export const CUSTOMER_FEEDBACK_COLLECTION = 'customer_feedback';
export const PUBLIC_BRANCH_OFFICERS_COLLECTION = 'public_branch_officers';

function clip(value: string | undefined, max: number): string {
  return String(value || '').trim().slice(0, max);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeId(raw: string, fallback: string): string {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || fallback;
}

export interface SubmitCustomerFeedbackInput {
  officeId: string;
  districtId: string;
  branchId: string;
  branchLabel: string;
  officerUid?: string;
  officerName?: string;
  officerDesignation?: string;
  visitCount: number;
  taskTitle: string;
  serviceQualityRating: number;
  staffBehaviorRating: number;
  citizenName: string;
  citizenPhone: string;
  comment?: string;
  source: CustomerFeedbackSource;
  createdDate?: string;
}

function buildFeedbackPayload(input: SubmitCustomerFeedbackInput) {
  const now = new Date();
  const createdDate =
    input.createdDate && /^\d{4}-\d{2}-\d{2}$/.test(input.createdDate)
      ? input.createdDate
      : now.toISOString().slice(0, 10);
  const year = Number(createdDate.slice(0, 4)) || now.getFullYear();
  const month = createdDate.slice(0, 7);

  const branchDef = getCanonicalBranchByKey(input.branchId);
  const branchId = branchDef ? branchDef.key : clip(input.branchId, 32) || 'B01';
  const branchLabel =
    clip(input.branchLabel, 120) || (branchDef ? branchDef.labelSi : branchId);

  const payload: Record<string, unknown> = {
    officeId: safeId(input.officeId, 'MATARA_KS'),
    districtId: safeId(input.districtId, 'MATARA'),
    branchId,
    branchLabel,
    visitCount: clampInt(input.visitCount, 1, 100, 1),
    taskTitle: clip(input.taskTitle, 240),
    serviceQualityRating: clampInt(input.serviceQualityRating, 1, 5, 5),
    staffBehaviorRating: clampInt(input.staffBehaviorRating, 1, 5, 5),
    citizenName: clip(input.citizenName, 150),
    citizenPhone: clip(input.citizenPhone, 40),
    source: input.source,
    createdDate,
    year,
    month,
    createdAt: serverTimestamp(),
  };

  const officerUid = clip(input.officerUid, 128);
  const officerName = clip(input.officerName, 150);
  const officerDesignation = clip(input.officerDesignation, 150);
  const comment = clip(input.comment, 600);

  if (officerUid) payload.officerUid = officerUid;
  if (officerName) payload.officerName = officerName;
  if (officerDesignation) payload.officerDesignation = officerDesignation;
  if (comment) payload.comment = comment;

  return payload;
}

export async function submitCustomerFeedback(
  input: SubmitCustomerFeedbackInput
): Promise<{ id: string }> {
  const path = CUSTOMER_FEEDBACK_COLLECTION;
  try {
    const payload = buildFeedbackPayload(input);
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function batchImportCustomerFeedback(
  rows: SubmitCustomerFeedbackInput[],
  officeId: string,
  districtId: string
): Promise<number> {
  const path = CUSTOMER_FEEDBACK_COLLECTION;
  if (!rows.length) return 0;

  try {
    let written = 0;
    const chunkSize = 400;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const row of chunk) {
        if (!row.citizenName.trim() || !row.taskTitle.trim()) continue;
        const ref = doc(collection(db, path));
        const payload = buildFeedbackPayload({
          ...row,
          officeId,
          districtId,
          source: 'excel_import',
        });
        batch.set(ref, payload);
        written += 1;
      }
      await batch.commit();
    }
    return written;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listCustomerFeedback(
  officeId: string,
  maxCount = 500
): Promise<CustomerFeedbackRecord[]> {
  const path = CUSTOMER_FEEDBACK_COLLECTION;
  const targetOffice = safeId(officeId, 'MATARA_KS');
  try {
    const q = query(
      collection(db, path),
      where('officeId', '==', targetOffice),
      limit(Math.min(Math.max(maxCount, 1), 1000))
    );
    const snap = await getDocs(q);
    const items: CustomerFeedbackRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        officeId: String(data.officeId || targetOffice),
        districtId: String(data.districtId || 'MATARA'),
        branchId: String(data.branchId || 'B01'),
        branchLabel: String(data.branchLabel || data.branchId || ''),
        officerUid: data.officerUid ? String(data.officerUid) : undefined,
        officerName: data.officerName ? String(data.officerName) : undefined,
        officerDesignation: data.officerDesignation ? String(data.officerDesignation) : undefined,
        visitCount: clampInt(data.visitCount, 1, 100, 1),
        taskTitle: String(data.taskTitle || ''),
        serviceQualityRating: clampInt(data.serviceQualityRating, 1, 5, 5),
        staffBehaviorRating: clampInt(data.staffBehaviorRating, 1, 5, 5),
        citizenName: String(data.citizenName || ''),
        citizenPhone: String(data.citizenPhone || ''),
        comment: data.comment ? String(data.comment) : undefined,
        source: (data.source as CustomerFeedbackSource) || 'public_portal',
        createdDate: String(data.createdDate || ''),
        year: Number(data.year) || new Date().getFullYear(),
        month: String(data.month || ''),
        createdAt: data.createdAt,
      };
    });
    return items.sort((a, b) => {
      const dc = b.createdDate.localeCompare(a.createdDate);
      if (dc !== 0) return dc;
      return b.id.localeCompare(a.id);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCustomerFeedback(id: string): Promise<void> {
  const path = `${CUSTOMER_FEEDBACK_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, CUSTOMER_FEEDBACK_COLLECTION, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listPublicBranchOfficers(
  officeId: string
): Promise<PublicBranchOfficerEntry[]> {
  const path = PUBLIC_BRANCH_OFFICERS_COLLECTION;
  const targetOffice = safeId(officeId, 'MATARA_KS');
  try {
    const q = query(
      collection(db, path),
      where('officeId', '==', targetOffice),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          name: String(data.name || '').trim(),
          designation: String(data.designation || '').trim(),
          branchId: String(data.branchId || '').trim(),
        };
      })
      .filter((entry) => Boolean(entry.name && entry.branchId))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    // Allow graceful empty fallback in public view before collection rules/data are populated
    console.warn('Could not load public_branch_officers:', err);
    return [];
  }
}

export async function syncPublicBranchOfficersFromStaff(
  officeId: string,
  districtId: string,
  staffMembers: StaffMember[]
): Promise<{ synced: number; removed: number }> {
  const path = PUBLIC_BRANCH_OFFICERS_COLLECTION;
  const targetOffice = safeId(officeId, 'MATARA_KS');
  const targetDistrict = safeId(districtId, 'MATARA');

  try {
    const existingSnap = await getDocs(
      query(collection(db, path), where('officeId', '==', targetOffice), limit(400))
    );

    const activeCanonicalIds = new Set<string>();
    const writes: Array<{ docId: string; payload: Record<string, unknown> }> = [];

    for (const member of staffMembers) {
      if (!member.uid || member.status !== 'active') continue;
      if (member.officeId && safeId(member.officeId, targetOffice) !== targetOffice) continue;
      const name = clip(member.displayName, 150);
      if (!name) continue;
      const resolved = resolveCanonicalBranch({
        division: member.staffDivision,
        designation: member.designation,
        assignedBranches: member.assignedBranches,
        assignedSections: member.assignedSections,
      });
      if (!resolved || !CANONICAL_BRANCHES_10.some((b) => b.key === resolved.key)) {
        continue;
      }

      const docId = safeId(`${targetOffice}_${member.uid}`, member.uid);
      activeCanonicalIds.add(docId);
      writes.push({
        docId,
        payload: {
          officeId: targetOffice,
          districtId: targetDistrict,
          uid: clip(member.uid, 128),
          name,
          designation: clip(member.designation || 'Officer', 150),
          branchId: resolved.key,
          updatedAt: serverTimestamp(),
        },
      });
    }

    const toDelete = existingSnap.docs
      .filter((d) => !activeCanonicalIds.has(d.id))
      .map((d) => d.id);

    const chunkSize = 400;
    for (let i = 0; i < writes.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const item of writes.slice(i, i + chunkSize)) {
        batch.set(doc(db, path, item.docId), item.payload);
      }
      await batch.commit();
    }

    for (let i = 0; i < toDelete.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const docId of toDelete.slice(i, i + chunkSize)) {
        batch.delete(doc(db, path, docId));
      }
      await batch.commit();
    }

    return { synced: writes.length, removed: toDelete.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
