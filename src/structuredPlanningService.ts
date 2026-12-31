import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  PLAN_STREAM_IDS,
  type PlanningStreamConfig,
  type PlanningStreamOfficerRef,
  type PlanStreamId,
  type PlanWorkflowStatus,
  type QuarterScope,
  type StructuredPlanSheet,
} from '../data/structuredPlanTemplates';

const SHEETS_COLLECTION = 'structured_plan_sheets';
const CONFIG_COLLECTION = 'planning_stream_config';

function clip(value: unknown, max: number): string {
  return String(value ?? '').slice(0, max);
}

function sanitizeRows(rows: Record<string, string>[]): Record<string, string>[] {
  return (rows || []).slice(0, 150).map((row) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(row || {})) {
      if (typeof k !== 'string' || !k) continue;
      out[k.slice(0, 40)] = clip(v, 1000);
    }
    return out;
  });
}

function sanitizeOfficerList(list: PlanningStreamOfficerRef[] | undefined): PlanningStreamOfficerRef[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: PlanningStreamOfficerRef[] = [];
  for (const item of list) {
    const uid = clip(item?.uid, 128).trim();
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    out.push({
      uid,
      name: clip(item?.name, 160),
      designation: clip(item?.designation, 140),
      nic: clip(item?.nic || '', 30),
      branch: clip(item?.branch || '', 120),
    });
    if (out.length >= 25) break;
  }
  return out;
}

export async function listPlanSheets(
  officeId: string,
  stream?: PlanStreamId,
  planYear?: string
): Promise<StructuredPlanSheet[]> {
  try {
    const constraints = [where('officeId', '==', officeId)];
    if (stream) {
      constraints.push(where('stream', '==', stream));
    }
    const snap = await getDocs(query(collection(db, SHEETS_COLLECTION), ...constraints));
    const list: StructuredPlanSheet[] = [];
    snap.forEach((d) => {
      const data = d.data() as StructuredPlanSheet;
      if (planYear && data.planYear !== planYear) return;
      list.push({ ...data, id: d.id });
    });
    list.sort((a, b) => {
      const aTime = String(a.updatedAt || a.submittedAt || a.preparedDate || '');
      const bTime = String(b.updatedAt || b.submittedAt || b.preparedDate || '');
      if (aTime !== bTime) return bTime.localeCompare(aTime);
      return (a.sheetTitle || '').localeCompare(b.sheetTitle || '');
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, SHEETS_COLLECTION);
    return [];
  }
}

export interface SavePlanSheetPayload {
  id?: string;
  officeId: string;
  districtId: string;
  stream: PlanStreamId;
  planYear: string;
  planPeriodLabel: string;
  quarterScope: QuarterScope;
  divisionName: string;
  subjectName: string;
  sheetTitle: string;
  thrustArea: string;
  goal: string;
  objective: string;
  strategies: string;
  outputText: string;
  outcomeText: string;
  preparedByName: string;
  preparedByDesignation: string;
  preparedDate: string;
  rows: Record<string, string>[];
  status: 'draft' | 'submitted';
}

export interface ActorRef {
  uid: string;
  name: string;
  designation: string;
  nic?: string;
}

export async function savePlanSheet(
  payload: SavePlanSheetPayload,
  actor: ActorRef,
  existingOwner?: { ownerUid: string; ownerName: string; ownerDesignation: string; ownerNic?: string }
): Promise<string> {
  const safeOffice = clip(payload.officeId, 64).trim();
  const safeDistrict = clip(payload.districtId || 'MATARA', 64).trim();
  const isNew = !payload.id;
  const docRef = isNew
    ? doc(collection(db, SHEETS_COLLECTION))
    : doc(db, SHEETS_COLLECTION, payload.id!);

  const nowIso = new Date().toISOString();
  const cleanRows = sanitizeRows(payload.rows);

  const commonData = {
    officeId: safeOffice,
    districtId: safeDistrict,
    stream: payload.stream,
    planYear: clip(payload.planYear || '2027', 16),
    planPeriodLabel: clip(payload.planPeriodLabel || payload.planYear || '2027', 32),
    quarterScope: payload.quarterScope || 'ANNUAL',
    divisionName: clip(payload.divisionName, 160),
    subjectName: clip(payload.subjectName, 200),
    sheetTitle: clip(payload.sheetTitle, 240),
    thrustArea: clip(payload.thrustArea, 500),
    goal: clip(payload.goal, 1000),
    objective: clip(payload.objective, 2000),
    strategies: clip(payload.strategies, 2500),
    outputText: clip(payload.outputText, 3000),
    outcomeText: clip(payload.outcomeText, 3000),
    preparedByName: clip(payload.preparedByName || actor.name, 160),
    preparedByDesignation: clip(payload.preparedByDesignation || actor.designation, 140),
    preparedDate: clip(payload.preparedDate || nowIso.slice(0, 10), 20),
    rows: cleanRows,
    status: payload.status as PlanWorkflowStatus,
    submittedAt: payload.status === 'submitted' ? nowIso : '',
    returnMessage: payload.status === 'submitted' ? '' : '',
    updatedByUid: actor.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(docRef, {
        ...commonData,
        ownerUid: actor.uid,
        ownerName: clip(actor.name, 160),
        ownerDesignation: clip(actor.designation, 140),
        ownerNic: clip(actor.nic || '', 30),
        reviewedByUid: '',
        reviewedByName: '',
        reviewedAt: '',
        dispatchedToEmail: '',
        dispatchedAt: '',
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...commonData,
        ...(existingOwner
          ? {
              ownerUid: existingOwner.ownerUid,
              ownerName: clip(existingOwner.ownerName, 160),
              ownerDesignation: clip(existingOwner.ownerDesignation, 140),
              ownerNic: clip(existingOwner.ownerNic || '', 30),
            }
          : {}),
      });
    }
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, SHEETS_COLLECTION);
    throw err;
  }
}

export async function approvePlanSheet(sheetId: string, actor: ActorRef): Promise<void> {
  try {
    await updateDoc(doc(db, SHEETS_COLLECTION, sheetId), {
      status: 'approved',
      returnMessage: '',
      reviewedByUid: actor.uid,
      reviewedByName: clip(actor.name, 160),
      reviewedAt: new Date().toISOString(),
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${SHEETS_COLLECTION}/${sheetId}`);
    throw err;
  }
}

export async function returnPlanSheetForEdit(
  sheetId: string,
  reason: string,
  actor: ActorRef
): Promise<void> {
  try {
    await updateDoc(doc(db, SHEETS_COLLECTION, sheetId), {
      status: 'returned',
      returnMessage: clip(reason.trim(), 1200),
      reviewedByUid: actor.uid,
      reviewedByName: clip(actor.name, 160),
      reviewedAt: new Date().toISOString(),
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${SHEETS_COLLECTION}/${sheetId}`);
    throw err;
  }
}

export async function markSheetsDispatchedToDistrict(
  sheetIds: string[],
  districtEmail: string,
  actor: ActorRef
): Promise<void> {
  const nowIso = new Date().toISOString();
  const cleanEmail = clip(districtEmail.trim(), 160);
  await Promise.all(
    sheetIds.map(async (id) => {
      try {
        await updateDoc(doc(db, SHEETS_COLLECTION, id), {
          status: 'dispatched_to_district',
          dispatchedToEmail: cleanEmail,
          dispatchedAt: nowIso,
          reviewedByUid: actor.uid,
          reviewedByName: clip(actor.name, 160),
          reviewedAt: nowIso,
          updatedByUid: actor.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `${SHEETS_COLLECTION}/${id}`);
        throw err;
      }
    })
  );
}

export async function deletePlanSheet(sheetId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, SHEETS_COLLECTION, sheetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${SHEETS_COLLECTION}/${sheetId}`);
    throw err;
  }
}

export function createDefaultPlanningConfig(officeId: string, districtId: string): PlanningStreamConfig {
  return {
    officeId,
    districtId,
    districtEmail: '',
    officers: {
      action_plan: [],
      strategic_plan: [],
      hr_plan: [],
      progress_report: [],
    },
  };
}

export async function loadPlanningStreamConfig(
  officeId: string,
  districtId: string
): Promise<PlanningStreamConfig> {
  try {
    const snap = await getDoc(doc(db, CONFIG_COLLECTION, officeId));
    if (!snap.exists()) {
      return createDefaultPlanningConfig(officeId, districtId);
    }
    const raw = snap.data() as Partial<PlanningStreamConfig>;
    const officers = createDefaultPlanningConfig(officeId, districtId).officers;
    for (const s of PLAN_STREAM_IDS) {
      officers[s] = sanitizeOfficerList(raw.officers?.[s]);
    }
    return {
      officeId,
      districtId: clip(raw.districtId || districtId, 64),
      districtEmail: clip(raw.districtEmail || '', 160),
      officers,
      updatedByUid: raw.updatedByUid,
      updatedAt: raw.updatedAt,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${CONFIG_COLLECTION}/${officeId}`);
    return createDefaultPlanningConfig(officeId, districtId);
  }
}

export async function savePlanningStreamConfig(
  config: PlanningStreamConfig,
  actorUid: string
): Promise<void> {
  try {
    const officers: Record<PlanStreamId, PlanningStreamOfficerRef[]> = {
      action_plan: sanitizeOfficerList(config.officers.action_plan),
      strategic_plan: sanitizeOfficerList(config.officers.strategic_plan),
      hr_plan: sanitizeOfficerList(config.officers.hr_plan),
      progress_report: sanitizeOfficerList(config.officers.progress_report),
    };
    const officerUids: Record<PlanStreamId, string[]> = {
      action_plan: officers.action_plan.map((o) => o.uid),
      strategic_plan: officers.strategic_plan.map((o) => o.uid),
      hr_plan: officers.hr_plan.map((o) => o.uid),
      progress_report: officers.progress_report.map((o) => o.uid),
    };
    await setDoc(doc(db, CONFIG_COLLECTION, config.officeId), {
      officeId: clip(config.officeId, 64),
      districtId: clip(config.districtId || 'MATARA', 64),
      districtEmail: clip(config.districtEmail || '', 160),
      officers,
      officerUids,
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${CONFIG_COLLECTION}/${config.officeId}`);
    throw err;
  }
}
