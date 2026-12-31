import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export type StoreItemCategory = 'Stationery' | 'Consumables' | 'Toner' | 'Other';
export type StoreValuationMethod = 'FIFO' | 'Weighted Average';
export type VoteLockMode = 'hard' | 'soft';
export type StoreRequisitionStatus =
  | 'pending_section_head'
  | 'pending_accountant'
  | 'pending_ds'
  | 'approved'
  | 'issued'
  | 'received'
  | 'rejected';

export interface StoreItemRecord {
  id: string;
  officeId: string;
  districtId: string;
  itemCode: string;
  itemName: string;
  category: StoreItemCategory;
  unit: string;
  openingStock: number;
  stockIn: number;
  stockOut: number;
  currentBalance: number;
  unitPrice: number;
  totalValue: number;
  reorderLevel: number;
  monthlyQuota: number;
  valuationMethod: StoreValuationMethod;
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export interface StoreVoteRecord {
  id: string;
  officeId: string;
  districtId: string;
  fiscalYear: string;
  voteCode: string;
  description: string;
  sectionOrOfficer: string;
  totalAllocation: number;
  committedAmount: number;
  totalSpent: number;
  balance: number;
  lockMode: VoteLockMode;
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export interface StoreApprovalEntry {
  level: string;
  action: 'submitted' | 'approved' | 'rejected' | 'issued' | 'received' | 'override_approved';
  actorUid: string;
  actorName: string;
  actorRole: string;
  note?: string;
  timestampIso: string;
}

export interface StoreRequisitionRecord {
  id: string;
  officeId: string;
  districtId: string;
  reqNo: string;
  sivNo: string;
  date: string;
  requesterUid: string;
  requesterName: string;
  designation: string;
  section: string;
  voteId: string;
  voteCode: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  requestedQty: number;
  issuedQty: number;
  unitPrice: number;
  estimatedTotal: number;
  actualTotal: number;
  reason: string;
  exceptionReason: string;
  requiresOverride: boolean;
  approvalLevelRequired: 1 | 2 | 3;
  status: StoreRequisitionStatus;
  approvalTrail: StoreApprovalEntry[];
  approvedByName: string;
  issuedByUid: string;
  issuedByName: string;
  issuedAtIso: string;
  receiverOtp: string;
  receivedByName: string;
  receivedAtIso: string;
  qrVerifyCode: string;
  remarks: string;
  updatedAt?: unknown;
}

export interface StoreAuditLogRecord {
  id: string;
  officeId: string;
  districtId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: 'item' | 'vote' | 'requisition' | 'import';
  targetId: string;
  details: string;
  timestampIso: string;
  createdAt?: unknown;
}

const ITEMS_COL = 'stores_items';
const VOTES_COL = 'stores_votes';
const REQS_COL = 'stores_requisitions';
const AUDIT_COL = 'stores_audit_logs';

// Sri Lanka FR Dual-Threshold Approval Matrix Defaults
export const APPROVAL_THRESHOLD_L1_MAX_LKR = 5000; // Section Head
export const APPROVAL_THRESHOLD_L2_MAX_LKR = 25000; // AO / Accountant
// Above 25,000 LKR or Budget Override => ADS / DS (Level 3)

export function determineApprovalLevel(params: {
  estimatedTotal: number;
  overQuota: boolean;
  exceedsVoteBalance: boolean;
}): 1 | 2 | 3 {
  if (params.exceedsVoteBalance || params.estimatedTotal > APPROVAL_THRESHOLD_L2_MAX_LKR) {
    return 3;
  }
  if (params.overQuota || params.estimatedTotal > APPROVAL_THRESHOLD_L1_MAX_LKR) {
    return 2;
  }
  return 1;
}

export function nextStatusAfterApproval(
  current: StoreRequisitionStatus,
  requiredLevel: 1 | 2 | 3
): StoreRequisitionStatus {
  if (current === 'pending_section_head') {
    return requiredLevel >= 2 ? 'pending_accountant' : 'approved';
  }
  if (current === 'pending_accountant') {
    return requiredLevel >= 3 ? 'pending_ds' : 'approved';
  }
  if (current === 'pending_ds') {
    return 'approved';
  }
  return current;
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeSixDigitOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export async function logStoreAudit(entry: Omit<StoreAuditLogRecord, 'id' | 'timestampIso' | 'createdAt'>): Promise<void> {
  const id = makeDocId('staud');
  try {
    await setDoc(doc(db, AUDIT_COL, id), {
      officeId: entry.officeId,
      districtId: entry.districtId,
      actorUid: entry.actorUid,
      actorName: String(entry.actorName || '').slice(0, 150),
      actorRole: String(entry.actorRole || '').slice(0, 60),
      action: String(entry.action || '').slice(0, 100),
      targetType: entry.targetType,
      targetId: String(entry.targetId || '').slice(0, 120),
      details: String(entry.details || '').slice(0, 500),
      timestampIso: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${AUDIT_COL}/${id}`);
  }
}

export async function loadStoresBundle(officeId: string): Promise<{
  items: StoreItemRecord[];
  votes: StoreVoteRecord[];
  requisitions: StoreRequisitionRecord[];
  auditLogs: StoreAuditLogRecord[];
}> {
  if (!officeId) return { items: [], votes: [], requisitions: [], auditLogs: [] };

  const [itemSnap, voteSnap, reqSnap, auditSnap] = await Promise.all([
    getDocs(query(collection(db, ITEMS_COL), where('officeId', '==', officeId), limit(500))).catch((e) => {
      handleFirestoreError(e, OperationType.LIST, ITEMS_COL);
      return null;
    }),
    getDocs(query(collection(db, VOTES_COL), where('officeId', '==', officeId), limit(200))).catch((e) => {
      handleFirestoreError(e, OperationType.LIST, VOTES_COL);
      return null;
    }),
    getDocs(query(collection(db, REQS_COL), where('officeId', '==', officeId), limit(400))).catch((e) => {
      handleFirestoreError(e, OperationType.LIST, REQS_COL);
      return null;
    }),
    getDocs(query(collection(db, AUDIT_COL), where('officeId', '==', officeId), limit(250))).catch((e) => {
      handleFirestoreError(e, OperationType.LIST, AUDIT_COL);
      return null;
    }),
  ]);

  const items: StoreItemRecord[] = [];
  itemSnap?.forEach((d) => items.push({ ...(d.data() as StoreItemRecord), id: d.id }));
  items.sort((a, b) => a.itemCode.localeCompare(b.itemCode));

  const votes: StoreVoteRecord[] = [];
  voteSnap?.forEach((d) => votes.push({ ...(d.data() as StoreVoteRecord), id: d.id }));
  votes.sort((a, b) => a.voteCode.localeCompare(b.voteCode));

  const requisitions: StoreRequisitionRecord[] = [];
  reqSnap?.forEach((d) => requisitions.push({ ...(d.data() as StoreRequisitionRecord), id: d.id }));
  requisitions.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.reqNo.localeCompare(a.reqNo));

  const auditLogs: StoreAuditLogRecord[] = [];
  auditSnap?.forEach((d) => auditLogs.push({ ...(d.data() as StoreAuditLogRecord), id: d.id }));
  auditLogs.sort((a, b) => (b.timestampIso || '').localeCompare(a.timestampIso || ''));

  return { items, votes, requisitions, auditLogs };
}

export async function saveStoreItem(
  item: Partial<StoreItemRecord> & {
    officeId: string;
    districtId: string;
    itemCode: string;
    itemName: string;
    category: StoreItemCategory;
    unit: string;
    openingStock: number;
    stockIn: number;
    stockOut: number;
    unitPrice: number;
    reorderLevel: number;
    monthlyQuota: number;
    valuationMethod: StoreValuationMethod;
  },
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = item.id || makeDocId('stitem');
  const openingStock = Math.max(0, Number(item.openingStock) || 0);
  const stockIn = Math.max(0, Number(item.stockIn) || 0);
  const stockOut = Math.max(0, Number(item.stockOut) || 0);
  const currentBalance = Math.max(0, round2(openingStock + stockIn - stockOut));
  const unitPrice = Math.max(0, round2(Number(item.unitPrice) || 0));
  const totalValue = round2(currentBalance * unitPrice);

  try {
    await setDoc(doc(db, ITEMS_COL, id), {
      officeId: item.officeId,
      districtId: item.districtId,
      itemCode: String(item.itemCode).trim().toUpperCase().slice(0, 40),
      itemName: String(item.itemName).trim().slice(0, 180),
      category: item.category,
      unit: String(item.unit || 'Nos').trim().slice(0, 32),
      openingStock,
      stockIn,
      stockOut,
      currentBalance,
      unitPrice,
      totalValue,
      reorderLevel: Math.max(0, Number(item.reorderLevel) || 0),
      monthlyQuota: Math.max(0, Number(item.monthlyQuota) || 0),
      valuationMethod: item.valuationMethod || 'FIFO',
      updatedByUid: actor.uid,
      updatedByName: String(actor.name || '').slice(0, 150),
      updatedAt: serverTimestamp(),
    });
    await logStoreAudit({
      officeId: item.officeId,
      districtId: item.districtId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: item.id ? 'ITEM_UPDATED' : 'ITEM_CREATED',
      targetType: 'item',
      targetId: id,
      details: `${item.itemCode} — ${item.itemName} (Bal: ${currentBalance} ${item.unit}, Rs.${unitPrice})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, item.id ? OperationType.UPDATE : OperationType.CREATE, `${ITEMS_COL}/${id}`);
    throw err;
  }
}

export async function recordStoreStockIn(
  item: StoreItemRecord,
  qtyReceived: number,
  newUnitPrice: number,
  grnRef: string,
  actor: { uid: string; name: string; role: string }
): Promise<void> {
  const qty = Math.max(0, Number(qtyReceived) || 0);
  if (qty <= 0) throw new Error('Received quantity must be greater than zero.');

  const ref = doc(db, ITEMS_COL, item.id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Item not found.');
      const cur = snap.data() as StoreItemRecord;
      const oldBal = Math.max(0, Number(cur.currentBalance) || 0);
      const oldPrice = Math.max(0, Number(cur.unitPrice) || 0);
      const incomingPrice = Math.max(0, Number(newUnitPrice) || oldPrice);
      const nextStockIn = round2((Number(cur.stockIn) || 0) + qty);
      const nextBal = round2((Number(cur.openingStock) || 0) + nextStockIn - (Number(cur.stockOut) || 0));
      const effectivePrice =
        cur.valuationMethod === 'Weighted Average' && oldBal + qty > 0
          ? round2((oldBal * oldPrice + qty * incomingPrice) / (oldBal + qty))
          : incomingPrice;

      tx.update(ref, {
        stockIn: nextStockIn,
        currentBalance: nextBal,
        unitPrice: effectivePrice,
        totalValue: round2(nextBal * effectivePrice),
        updatedByUid: actor.uid,
        updatedByName: String(actor.name || '').slice(0, 150),
        updatedAt: serverTimestamp(),
      });
    });

    await logStoreAudit({
      officeId: item.officeId,
      districtId: item.districtId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'GRN_STOCK_IN',
      targetType: 'item',
      targetId: item.id,
      details: `${item.itemCode} +${qty} ${item.unit} (GRN: ${grnRef || 'N/A'}, Unit Rs.${newUnitPrice})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${ITEMS_COL}/${item.id}`);
    throw err;
  }
}

export async function deleteStoreItem(
  item: StoreItemRecord,
  actor: { uid: string; name: string; role: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, ITEMS_COL, item.id));
    await logStoreAudit({
      officeId: item.officeId,
      districtId: item.districtId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ITEM_DELETED',
      targetType: 'item',
      targetId: item.id,
      details: `Deleted ${item.itemCode} — ${item.itemName}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${ITEMS_COL}/${item.id}`);
    throw err;
  }
}

export async function batchImportStoreItems(
  rows: Array<{
    itemCode: string;
    itemName: string;
    category: StoreItemCategory;
    unit: string;
    openingStock: number;
    stockIn: number;
    stockOut: number;
    unitPrice: number;
    reorderLevel: number;
    monthlyQuota: number;
    valuationMethod: StoreValuationMethod;
  }>,
  officeId: string,
  districtId: string,
  sourceName: string,
  actor: { uid: string; name: string; role: string }
): Promise<number> {
  const capped = rows.slice(0, 120);
  if (capped.length === 0) return 0;
  const batch = writeBatch(db);
  for (const row of capped) {
    const id = makeDocId('stitem');
    const openingStock = Math.max(0, Number(row.openingStock) || 0);
    const stockIn = Math.max(0, Number(row.stockIn) || 0);
    const stockOut = Math.max(0, Number(row.stockOut) || 0);
    const currentBalance = Math.max(0, round2(openingStock + stockIn - stockOut));
    const unitPrice = Math.max(0, round2(Number(row.unitPrice) || 0));
    batch.set(doc(db, ITEMS_COL, id), {
      officeId,
      districtId,
      itemCode: String(row.itemCode || `ST-${Math.floor(Math.random() * 900 + 100)}`)
        .trim()
        .toUpperCase()
        .slice(0, 40),
      itemName: String(row.itemName || 'Unnamed Item').trim().slice(0, 180),
      category: row.category || 'Stationery',
      unit: String(row.unit || 'Nos').trim().slice(0, 32),
      openingStock,
      stockIn,
      stockOut,
      currentBalance,
      unitPrice,
      totalValue: round2(currentBalance * unitPrice),
      reorderLevel: Math.max(0, Number(row.reorderLevel) || 0),
      monthlyQuota: Math.max(0, Number(row.monthlyQuota) || 0),
      valuationMethod: row.valuationMethod || 'FIFO',
      updatedByUid: actor.uid,
      updatedByName: String(actor.name || '').slice(0, 150),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  await logStoreAudit({
    officeId,
    districtId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'ITEM_MASTER_IMPORT',
    targetType: 'import',
    targetId: sourceName.slice(0, 80),
    details: `Imported ${capped.length} items from ${sourceName}`,
  });
  return capped.length;
}

export async function saveStoreVote(
  vote: Partial<StoreVoteRecord> & {
    officeId: string;
    districtId: string;
    fiscalYear: string;
    voteCode: string;
    description: string;
    sectionOrOfficer: string;
    totalAllocation: number;
    committedAmount?: number;
    totalSpent?: number;
    lockMode: VoteLockMode;
  },
  actor: { uid: string; name: string; role: string }
): Promise<string> {
  const id = vote.id || makeDocId('stvote');
  const totalAllocation = Math.max(0, round2(Number(vote.totalAllocation) || 0));
  const committedAmount = Math.max(0, round2(Number(vote.committedAmount) || 0));
  const totalSpent = Math.max(0, round2(Number(vote.totalSpent) || 0));
  const balance = round2(totalAllocation - committedAmount - totalSpent);

  try {
    await setDoc(doc(db, VOTES_COL, id), {
      officeId: vote.officeId,
      districtId: vote.districtId,
      fiscalYear: String(vote.fiscalYear || new Date().getFullYear()).slice(0, 8),
      voteCode: String(vote.voteCode).trim().slice(0, 48),
      description: String(vote.description).trim().slice(0, 200),
      sectionOrOfficer: String(vote.sectionOrOfficer || 'All Sections').trim().slice(0, 160),
      totalAllocation,
      committedAmount,
      totalSpent,
      balance,
      lockMode: vote.lockMode === 'soft' ? 'soft' : 'hard',
      updatedByUid: actor.uid,
      updatedByName: String(actor.name || '').slice(0, 150),
      updatedAt: serverTimestamp(),
    });
    await logStoreAudit({
      officeId: vote.officeId,
      districtId: vote.districtId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: vote.id ? 'VOTE_UPDATED' : 'VOTE_CREATED',
      targetType: 'vote',
      targetId: id,
      details: `${vote.voteCode} — Allocation Rs.${totalAllocation} (Lock: ${vote.lockMode})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, vote.id ? OperationType.UPDATE : OperationType.CREATE, `${VOTES_COL}/${id}`);
    throw err;
  }
}

export async function deleteStoreVote(
  vote: StoreVoteRecord,
  actor: { uid: string; name: string; role: string }
): Promise<void> {
  try {
    await deleteDoc(doc(db, VOTES_COL, vote.id));
    await logStoreAudit({
      officeId: vote.officeId,
      districtId: vote.districtId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'VOTE_DELETED',
      targetType: 'vote',
      targetId: vote.id,
      details: `Deleted Vote ${vote.voteCode}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${VOTES_COL}/${vote.id}`);
    throw err;
  }
}

export async function createStoreRequisition(params: {
  officeId: string;
  districtId: string;
  item: StoreItemRecord;
  vote: StoreVoteRecord;
  requestedQty: number;
  section: string;
  designation: string;
  reason: string;
  exceptionReason: string;
  overQuota: boolean;
  exceedsVoteBalance: boolean;
  actor: { uid: string; name: string; role: string };
}): Promise<string> {
  const id = makeDocId('streq');
  const year = new Date().getFullYear();
  const reqNo = `REQ-${year}-${String(Date.now()).slice(-5)}`;
  const qty = Math.max(0, Number(params.requestedQty) || 0);
  const estTotal = round2(qty * params.item.unitPrice);
  const approvalLevelRequired = determineApprovalLevel({
    estimatedTotal: estTotal,
    overQuota: params.overQuota,
    exceedsVoteBalance: params.exceedsVoteBalance,
  });

  const trail: StoreApprovalEntry[] = [
    {
      level: 'Requester',
      action: 'submitted',
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      note: params.exceptionReason
        ? `Exception: ${params.exceptionReason}`
        : params.reason || 'Digital requisition submitted',
      timestampIso: new Date().toISOString(),
    },
  ];

  const voteRef = doc(db, VOTES_COL, params.vote.id);
  const reqRef = doc(db, REQS_COL, id);

  try {
    await runTransaction(db, async (tx) => {
      const voteSnap = await tx.get(voteRef);
      if (!voteSnap.exists()) throw new Error('Selected Vote / Budget code not found.');
      const v = voteSnap.data() as StoreVoteRecord;
      const nextCommitted = round2((Number(v.committedAmount) || 0) + estTotal);
      const nextBalance = round2((Number(v.totalAllocation) || 0) - nextCommitted - (Number(v.totalSpent) || 0));

      tx.update(voteRef, {
        committedAmount: nextCommitted,
        balance: nextBalance,
        updatedByUid: params.actor.uid,
        updatedByName: String(params.actor.name || '').slice(0, 150),
        updatedAt: serverTimestamp(),
      });

      tx.set(reqRef, {
        officeId: params.officeId,
        districtId: params.districtId,
        reqNo,
        sivNo: '',
        date: new Date().toISOString().slice(0, 10),
        requesterUid: params.actor.uid,
        requesterName: String(params.actor.name || '').slice(0, 150),
        designation: String(params.designation || '').slice(0, 120),
        section: String(params.section || '').slice(0, 140),
        voteId: params.vote.id,
        voteCode: params.vote.voteCode,
        itemId: params.item.id,
        itemCode: params.item.itemCode,
        itemName: params.item.itemName,
        unit: params.item.unit,
        requestedQty: qty,
        issuedQty: 0,
        unitPrice: params.item.unitPrice,
        estimatedTotal: estTotal,
        actualTotal: 0,
        reason: String(params.reason || '').slice(0, 400),
        exceptionReason: String(params.exceptionReason || '').slice(0, 400),
        requiresOverride: Boolean(params.exceedsVoteBalance),
        approvalLevelRequired,
        status: 'pending_section_head',
        approvalTrail: trail,
        approvedByName: '',
        issuedByUid: '',
        issuedByName: '',
        issuedAtIso: '',
        receiverOtp: '',
        receivedByName: '',
        receivedAtIso: '',
        qrVerifyCode: `ST-${reqNo}`,
        remarks: '',
        updatedAt: serverTimestamp(),
      });
    });

    await logStoreAudit({
      officeId: params.officeId,
      districtId: params.districtId,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'REQ_SUBMITTED',
      targetType: 'requisition',
      targetId: id,
      details: `${reqNo}: ${params.item.itemCode} x ${qty} (${params.vote.voteCode}, Est Rs.${estTotal}, L${approvalLevelRequired})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${REQS_COL}/${id}`);
    throw err;
  }
}

export async function advanceStoreRequisitionApproval(params: {
  req: StoreRequisitionRecord;
  decision: 'approve' | 'reject';
  note: string;
  actor: { uid: string; name: string; role: string };
}): Promise<StoreRequisitionStatus> {
  const reqRef = doc(db, REQS_COL, params.req.id);
  const voteRef = doc(db, VOTES_COL, params.req.voteId);
  const nextStatus: StoreRequisitionStatus =
    params.decision === 'reject'
      ? 'rejected'
      : nextStatusAfterApproval(params.req.status, params.req.approvalLevelRequired);

  const stageLabel =
    params.req.status === 'pending_section_head'
      ? 'Section Head (L1)'
      : params.req.status === 'pending_accountant'
        ? 'AO / Accountant (L2)'
        : 'ADS / DS (L3)';

  const entry: StoreApprovalEntry = {
    level: stageLabel,
    action:
      params.decision === 'reject'
        ? 'rejected'
        : params.req.requiresOverride && params.req.status === 'pending_ds'
          ? 'override_approved'
          : 'approved',
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    note: String(params.note || '').slice(0, 300),
    timestampIso: new Date().toISOString(),
  };

  try {
    await runTransaction(db, async (tx) => {
      if (params.decision === 'reject') {
        const voteSnap = await tx.get(voteRef);
        if (voteSnap.exists()) {
          const v = voteSnap.data() as StoreVoteRecord;
          const nextCommitted = Math.max(
            0,
            round2((Number(v.committedAmount) || 0) - (Number(params.req.estimatedTotal) || 0))
          );
          const nextBalance = round2((Number(v.totalAllocation) || 0) - nextCommitted - (Number(v.totalSpent) || 0));
          tx.update(voteRef, {
            committedAmount: nextCommitted,
            balance: nextBalance,
            updatedByUid: params.actor.uid,
            updatedByName: String(params.actor.name || '').slice(0, 150),
            updatedAt: serverTimestamp(),
          });
        }
      }
      tx.update(reqRef, {
        status: nextStatus,
        approvedByName: params.decision === 'approve' ? params.actor.name : params.req.approvedByName,
        remarks: params.note ? String(params.note).slice(0, 400) : params.req.remarks,
        approvalTrail: [...(params.req.approvalTrail || []), entry].slice(-20),
        updatedAt: serverTimestamp(),
      });
    });

    await logStoreAudit({
      officeId: params.req.officeId,
      districtId: params.req.districtId,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: params.decision === 'reject' ? 'REQ_REJECTED' : 'REQ_APPROVED',
      targetType: 'requisition',
      targetId: params.req.id,
      details: `${params.req.reqNo} ${params.decision.toUpperCase()} at ${stageLabel} -> ${nextStatus}`,
    });
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${REQS_COL}/${params.req.id}`);
    throw err;
  }
}

export async function issueStoreRequisition(params: {
  req: StoreRequisitionRecord;
  issuedQty: number;
  remarks: string;
  actor: { uid: string; name: string; role: string };
}): Promise<{ sivNo: string; otp: string }> {
  const qty = Math.max(0, Number(params.issuedQty) || 0);
  if (qty <= 0) throw new Error('Issued quantity must be greater than zero.');

  const year = new Date().getFullYear();
  const sivNo = `SIV-${year}-${String(Date.now()).slice(-5)}`;
  const otp = makeSixDigitOtp();
  const reqRef = doc(db, REQS_COL, params.req.id);
  const itemRef = doc(db, ITEMS_COL, params.req.itemId);
  const voteRef = doc(db, VOTES_COL, params.req.voteId);

  try {
    await runTransaction(db, async (tx) => {
      const [itemSnap, voteSnap] = await Promise.all([tx.get(itemRef), tx.get(voteRef)]);
      if (!itemSnap.exists()) throw new Error('Item not found in Item Master.');
      const item = itemSnap.data() as StoreItemRecord;
      const available = Number(item.currentBalance) || 0;
      if (qty > available) {
        throw new Error(`Insufficient stock. Available balance is ${available} ${item.unit}.`);
      }

      const actualTotal = round2(qty * (Number(item.unitPrice) || 0));
      const nextStockOut = round2((Number(item.stockOut) || 0) + qty);
      const nextBal = round2((Number(item.openingStock) || 0) + (Number(item.stockIn) || 0) - nextStockOut);

      tx.update(itemRef, {
        stockOut: nextStockOut,
        currentBalance: Math.max(0, nextBal),
        totalValue: round2(Math.max(0, nextBal) * (Number(item.unitPrice) || 0)),
        updatedByUid: params.actor.uid,
        updatedByName: String(params.actor.name || '').slice(0, 150),
        updatedAt: serverTimestamp(),
      });

      if (voteSnap.exists()) {
        const vote = voteSnap.data() as StoreVoteRecord;
        const nextCommitted = Math.max(
          0,
          round2((Number(vote.committedAmount) || 0) - (Number(params.req.estimatedTotal) || 0))
        );
        const nextSpent = round2((Number(vote.totalSpent) || 0) + actualTotal);
        const nextVoteBal = round2((Number(vote.totalAllocation) || 0) - nextCommitted - nextSpent);
        tx.update(voteRef, {
          committedAmount: nextCommitted,
          totalSpent: nextSpent,
          balance: nextVoteBal,
          updatedByUid: params.actor.uid,
          updatedByName: String(params.actor.name || '').slice(0, 150),
          updatedAt: serverTimestamp(),
        });
      }

      const entry: StoreApprovalEntry = {
        level: 'Storekeeper (SIV)',
        action: 'issued',
        actorUid: params.actor.uid,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        note: `SIV ${sivNo}: Issued ${qty} ${item.unit} (Rs.${actualTotal})`,
        timestampIso: new Date().toISOString(),
      };

      tx.update(reqRef, {
        sivNo,
        issuedQty: qty,
        unitPrice: Number(item.unitPrice) || 0,
        actualTotal,
        status: 'issued',
        issuedByUid: params.actor.uid,
        issuedByName: params.actor.name,
        issuedAtIso: new Date().toISOString(),
        receiverOtp: otp,
        qrVerifyCode: `SIV-${sivNo}-${params.req.voteCode.replace(/[^a-zA-Z0-9]/g, '')}`.slice(0, 60),
        remarks: String(params.remarks || params.req.remarks || '').slice(0, 400),
        approvalTrail: [...(params.req.approvalTrail || []), entry].slice(-20),
        updatedAt: serverTimestamp(),
      });
    });

    await logStoreAudit({
      officeId: params.req.officeId,
      districtId: params.req.districtId,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'SIV_ISSUED_AUTO_POSTED',
      targetType: 'requisition',
      targetId: params.req.id,
      details: `${sivNo} issued ${qty} ${params.req.unit} of ${params.req.itemCode}; Stock Ledger & Vote ${params.req.voteCode} auto-posted.`,
    });

    return { sivNo, otp };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${REQS_COL}/${params.req.id}`);
    throw err;
  }
}

export async function confirmStoreReceiptWithOtp(params: {
  req: StoreRequisitionRecord;
  otpInput: string;
  receiverName: string;
  actor: { uid: string; name: string; role: string };
}): Promise<void> {
  if (params.req.receiverOtp && params.otpInput.trim() !== params.req.receiverOtp.trim()) {
    throw new Error('OTP code does not match the issued Store Issue Voucher (SIV).');
  }
  const entry: StoreApprovalEntry = {
    level: 'Receiver Sign-off',
    action: 'received',
    actorUid: params.actor.uid,
    actorName: params.receiverName || params.actor.name,
    actorRole: params.actor.role,
    note: `Digital OTP verified & goods received (${params.req.sivNo})`,
    timestampIso: new Date().toISOString(),
  };

  try {
    await updateDoc(doc(db, REQS_COL, params.req.id), {
      status: 'received',
      receivedByName: String(params.receiverName || params.actor.name).slice(0, 150),
      receivedAtIso: new Date().toISOString(),
      approvalTrail: [...(params.req.approvalTrail || []), entry].slice(-20),
      updatedAt: serverTimestamp(),
    });
    await logStoreAudit({
      officeId: params.req.officeId,
      districtId: params.req.districtId,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'SIV_RECEIVED_SIGNED',
      targetType: 'requisition',
      targetId: params.req.id,
      details: `${params.req.sivNo} digitally signed & received by ${params.receiverName || params.actor.name}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${REQS_COL}/${params.req.id}`);
    throw err;
  }
}
