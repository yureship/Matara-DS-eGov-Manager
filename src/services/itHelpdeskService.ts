import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const IT_HELPDESK_COLLECTION = 'it_helpdesk_tickets';

export type HelpdeskStatus = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';
export type HelpdeskPriority = 'low' | 'normal' | 'high' | 'urgent';
export type HelpdeskCategory =
  | 'hardware'
  | 'software'
  | 'network'
  | 'printer'
  | 'email_account'
  | 'portal_access'
  | 'other';

export interface HelpdeskHistoryEntry {
  at: string;
  by: string;
  status: HelpdeskStatus;
  note: string;
}

export interface ItHelpdeskTicket {
  id: string;
  ticketNo: string;
  officeId: string;
  districtId: string;
  branchId?: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
  status: HelpdeskStatus;
  subject: string;
  description: string;
  requesterName: string;
  requesterPhone?: string;
  requesterUid?: string;
  source: 'staff' | 'public';
  assignedToUid?: string;
  assignedToName?: string;
  resolutionNote?: string;
  history: HelpdeskHistoryEntry[];
  createdDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

function clip(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function safeId(raw: string, fallback: string): string {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || fallback;
}

function buildTicketNo(): string {
  const d = new Date();
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, '');
  const rand = Math.floor(100 + Math.random() * 900);
  return `IT-${ymd}-${rand}`;
}

export async function createHelpdeskTicket(input: {
  officeId: string;
  districtId: string;
  branchId?: string;
  category: HelpdeskCategory;
  priority: HelpdeskPriority;
  subject: string;
  description: string;
  requesterName: string;
  requesterPhone?: string;
  requesterUid?: string;
  source: 'staff' | 'public';
}): Promise<{ id: string; ticketNo: string }> {
  try {
    const ticketNo = buildTicketNo();
    const nowIso = new Date().toISOString();
    const initialHistory: HelpdeskHistoryEntry[] = [
      {
        at: nowIso.slice(0, 16).replace('T', ' '),
        by: clip(input.requesterName, 80) || 'Requester',
        status: 'open',
        note: 'Ticket created',
      },
    ];
    const payload: Record<string, unknown> = {
      ticketNo,
      officeId: safeId(input.officeId, 'MATARA_KS'),
      districtId: safeId(input.districtId, 'MATARA'),
      branchId: clip(input.branchId, 32),
      category: input.category,
      priority: input.priority,
      status: 'open',
      subject: clip(input.subject, 160),
      description: clip(input.description, 1200),
      requesterName: clip(input.requesterName, 140),
      requesterPhone: clip(input.requesterPhone, 40),
      requesterUid: clip(input.requesterUid, 128),
      source: input.source,
      assignedToUid: '',
      assignedToName: '',
      resolutionNote: '',
      history: initialHistory,
      createdDate: nowIso.slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, IT_HELPDESK_COLLECTION), payload);
    return { id: ref.id, ticketNo };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, IT_HELPDESK_COLLECTION);
  }
}

export async function listHelpdeskTickets(
  officeId: string,
  maxCount = 300
): Promise<ItHelpdeskTicket[]> {
  const targetOffice = safeId(officeId, 'MATARA_KS');
  try {
    const q = query(
      collection(db, IT_HELPDESK_COLLECTION),
      where('officeId', '==', targetOffice),
      limit(Math.min(maxCount, 500))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const history = Array.isArray(data.history)
          ? (data.history as HelpdeskHistoryEntry[])
          : [];
        return {
          id: d.id,
          ticketNo: String(data.ticketNo || d.id.slice(0, 8)),
          officeId: String(data.officeId || targetOffice),
          districtId: String(data.districtId || 'MATARA'),
          branchId: data.branchId ? String(data.branchId) : undefined,
          category: (data.category as HelpdeskCategory) || 'other',
          priority: (data.priority as HelpdeskPriority) || 'normal',
          status: (data.status as HelpdeskStatus) || 'open',
          subject: String(data.subject || ''),
          description: String(data.description || ''),
          requesterName: String(data.requesterName || ''),
          requesterPhone: data.requesterPhone ? String(data.requesterPhone) : undefined,
          requesterUid: data.requesterUid ? String(data.requesterUid) : undefined,
          source: data.source === 'public' ? ('public' as const) : ('staff' as const),
          assignedToUid: data.assignedToUid ? String(data.assignedToUid) : undefined,
          assignedToName: data.assignedToName ? String(data.assignedToName) : undefined,
          resolutionNote: data.resolutionNote ? String(data.resolutionNote) : undefined,
          history,
          createdDate: String(data.createdDate || ''),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => b.createdDate.localeCompare(a.createdDate) || b.id.localeCompare(a.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, IT_HELPDESK_COLLECTION);
  }
}

export async function updateHelpdeskTicket(
  ticket: ItHelpdeskTicket,
  patch: {
    status: HelpdeskStatus;
    assignedToUid?: string;
    assignedToName?: string;
    resolutionNote?: string;
    actorName: string;
    note?: string;
  }
): Promise<HelpdeskHistoryEntry[]> {
  const path = `${IT_HELPDESK_COLLECTION}/${ticket.id}`;
  try {
    const entry: HelpdeskHistoryEntry = {
      at: new Date().toISOString().slice(0, 16).replace('T', ' '),
      by: clip(patch.actorName, 80) || 'Officer',
      status: patch.status,
      note: clip(patch.note || patch.resolutionNote || `Status updated to ${patch.status}`, 400),
    };
    const nextHistory = [...(ticket.history || []), entry].slice(-25);
    await updateDoc(doc(db, IT_HELPDESK_COLLECTION, ticket.id), {
      status: patch.status,
      assignedToUid: clip(patch.assignedToUid ?? ticket.assignedToUid, 128),
      assignedToName: clip(patch.assignedToName ?? ticket.assignedToName, 140),
      resolutionNote: clip(patch.resolutionNote ?? ticket.resolutionNote, 800),
      history: nextHistory,
      updatedAt: serverTimestamp(),
    });
    return nextHistory;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteHelpdeskTicket(id: string): Promise<void> {
  const path = `${IT_HELPDESK_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, IT_HELPDESK_COLLECTION, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
