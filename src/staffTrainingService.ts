import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  type QueryConstraint,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';

export type TrainingStatus = 'completed' | 'ongoing' | 'planned';

export interface StaffTrainingRecord {
  id: string;
  officeId: string;
  districtId: string;
  officerUid: string;
  officerName: string;
  officerNic: string;
  branchId: string;
  title: string;
  provider: string;
  category: string;
  startDate: string;
  endDate: string;
  hours: number;
  certificateRef: string;
  notes: string;
  status: TrainingStatus;
  createdDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const TRAINING_CATEGORIES = [
  { key: 'digital_it', si: 'ඩිජිටල් / ICT පුහුණු', en: 'Digital / ICT', ta: 'டிஜிட்டல் / ICT' },
  { key: 'admin_gov', si: 'පරිපාලන හා රාජ්‍ය පාලන', en: 'Administration & Governance', ta: 'நிர்வாகம்' },
  { key: 'finance_proc', si: 'මූල්‍ය හා ප්‍රසම්පාදන', en: 'Finance & Procurement', ta: 'நிதி & கொள்முதல்' },
  { key: 'social_welfare', si: 'සමාජ සේවා හා සුබසාධන', en: 'Social Services & Welfare', ta: 'சமூக சேவை' },
  { key: 'land_dev', si: 'ඉඩම් හා සංවර්ධන', en: 'Land & Development', ta: 'காணி & அபிவிருத்தி' },
  { key: 'language_soft', si: 'භාෂා හා කුසලතා සංවර්ධන', en: 'Language & Soft Skills', ta: 'மொழி & திறன்' },
  { key: 'disaster_safety', si: 'ආපදා කළමනාකරණ හා ආරක්ෂාව', en: 'Disaster Mgmt & Safety', ta: 'அனர்த்த முகாமைத்துவம்' },
  { key: 'other', si: 'වෙනත් පුහුණු වැඩසටහන්', en: 'Other Programs', ta: 'பிற பயிற்சிகள்' },
] as const;

function cleanPart(raw: string, fallback = 'OFFICE'): string {
  return String(raw || fallback).trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

export async function listOfficeTrainings(
  officeId: string,
  officerUid?: string
): Promise<StaffTrainingRecord[]> {
  const safeOffice = cleanPart(officeId);
  const constraints: QueryConstraint[] = [where('officeId', '==', safeOffice), limit(600)];
  if (officerUid) {
    constraints.push(where('officerUid', '==', officerUid));
  }
  const q = query(collection(db, 'staff_trainings'), ...constraints);
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data() as Omit<StaffTrainingRecord, 'id'>;
      return {
        ...data,
        id: d.id,
        hours: Number(data.hours) || 0,
      };
    })
    .sort((a, b) => (b.startDate || b.createdDate || '').localeCompare(a.startDate || a.createdDate || ''));
}

export async function saveStaffTraining(
  input: Omit<StaffTrainingRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdDate'> & {
    id?: string;
    createdDate?: string;
  }
): Promise<string> {
  const safeOffice = cleanPart(input.officeId);
  const id =
    input.id ||
    `trn_${safeOffice}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const ref = doc(db, 'staff_trainings', id);
  const today = new Date().toISOString().slice(0, 10);
  await setDoc(
    ref,
    {
      officeId: safeOffice,
      districtId: cleanPart(input.districtId, 'MATARA'),
      officerUid: String(input.officerUid || '').slice(0, 80),
      officerName: String(input.officerName || 'Officer').slice(0, 150),
      officerNic: String(input.officerNic || '').trim().toUpperCase().slice(0, 32),
      branchId: String(input.branchId || 'GENERAL').slice(0, 32),
      title: String(input.title || '').trim().slice(0, 200),
      provider: String(input.provider || '').trim().slice(0, 180),
      category: String(input.category || 'other').slice(0, 40),
      startDate: String(input.startDate || today).slice(0, 20),
      endDate: String(input.endDate || input.startDate || today).slice(0, 20),
      hours: Math.max(0, Math.min(2000, Number(input.hours) || 0)),
      certificateRef: String(input.certificateRef || '').trim().slice(0, 100),
      notes: String(input.notes || '').trim().slice(0, 800),
      status: input.status || 'completed',
      createdDate: String(input.createdDate || today).slice(0, 20),
      ...(input.id ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    },
    { merge: Boolean(input.id) }
  );
  return id;
}

export async function deleteStaffTraining(id: string): Promise<void> {
  await deleteDoc(doc(db, 'staff_trainings', id));
}

export interface TrainingPlanItem {
  id: string;
  officeId: string;
  districtId: string;
  planYear: string;
  programTitle: string;
  targetGroup: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  provider: string;
  estimatedParticipants: number;
  budgetLkr: number;
  status: 'planned' | 'ongoing' | 'completed';
  notes: string;
  createdByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export async function listTrainingPlans(
  officeId: string,
  planYear?: string
): Promise<TrainingPlanItem[]> {
  const safeOffice = cleanPart(officeId);
  const constraints: QueryConstraint[] = [where('officeId', '==', safeOffice), limit(400)];
  if (planYear) {
    constraints.push(where('planYear', '==', String(planYear).slice(0, 8)));
  }
  const q = query(collection(db, 'training_plans'), ...constraints);
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data() as Omit<TrainingPlanItem, 'id'>;
      return {
        ...data,
        id: d.id,
        estimatedParticipants: Number(data.estimatedParticipants) || 0,
        budgetLkr: Number(data.budgetLkr) || 0,
      };
    })
    .sort((a, b) => (a.quarter || '').localeCompare(b.quarter || '') || (a.programTitle || '').localeCompare(b.programTitle || ''));
}

export async function saveTrainingPlan(
  input: Omit<TrainingPlanItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const safeOffice = cleanPart(input.officeId);
  const id =
    input.id ||
    `tplan_${safeOffice}_${String(input.planYear || '2027').slice(0, 4)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const ref = doc(db, 'training_plans', id);
  await setDoc(
    ref,
    {
      officeId: safeOffice,
      districtId: cleanPart(input.districtId, 'MATARA'),
      planYear: String(input.planYear || String(new Date().getFullYear())).slice(0, 8),
      programTitle: String(input.programTitle || '').trim().slice(0, 200),
      targetGroup: String(input.targetGroup || '').trim().slice(0, 150),
      quarter: input.quarter === 'Q1' || input.quarter === 'Q2' || input.quarter === 'Q3' || input.quarter === 'Q4' ? input.quarter : 'Q1',
      provider: String(input.provider || '').trim().slice(0, 150),
      estimatedParticipants: Math.max(0, Math.min(5000, Number(input.estimatedParticipants) || 0)),
      budgetLkr: Math.max(0, Math.min(100000000, Number(input.budgetLkr) || 0)),
      status: input.status === 'completed' || input.status === 'ongoing' ? input.status : 'planned',
      notes: String(input.notes || '').trim().slice(0, 600),
      createdByUid: String(input.createdByUid || '').slice(0, 128),
      ...(input.id ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    },
    { merge: Boolean(input.id) }
  );
  return id;
}

export async function deleteTrainingPlan(id: string): Promise<void> {
  await deleteDoc(doc(db, 'training_plans', id));
}

