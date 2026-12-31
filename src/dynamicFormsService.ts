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

export const DYNAMIC_FORMS_COLLECTION = 'dynamic_forms';
export const DYNAMIC_FORM_SUBMISSIONS_COLLECTION = 'dynamic_form_submissions';

export type DynamicFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';

export interface DynamicFormField {
  id: string;
  label: string;
  type: DynamicFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export interface DynamicFormDefinition {
  id: string;
  officeId: string;
  districtId: string;
  title: string;
  description?: string;
  branchId?: string;
  isActive: boolean;
  allowPublic: boolean;
  fields: DynamicFormField[];
  createdByUid?: string;
  createdByName?: string;
  createdDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DynamicFormSubmission {
  id: string;
  formId: string;
  formTitle: string;
  officeId: string;
  districtId: string;
  submittedByName: string;
  submittedByPhone?: string;
  submittedByUid?: string;
  isPublic: boolean;
  answers: Record<string, string>;
  createdDate: string;
  createdAt?: unknown;
}

function clip(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function safeId(raw: string, fallback: string): string {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || fallback;
}

function sanitizeFields(fields: DynamicFormField[]): DynamicFormField[] {
  return fields
    .slice(0, 25)
    .map((f, idx) => ({
      id: safeId(f.id || `field_${idx + 1}`, `field_${idx + 1}`),
      label: clip(f.label, 120) || `Field ${idx + 1}`,
      type: (['text', 'textarea', 'number', 'date', 'select', 'checkbox'].includes(f.type)
        ? f.type
        : 'text') as DynamicFieldType,
      required: Boolean(f.required),
      ...(f.placeholder ? { placeholder: clip(f.placeholder, 120) } : {}),
      ...(f.type === 'select' && Array.isArray(f.options)
        ? {
            options: f.options
              .map((o) => clip(o, 80))
              .filter(Boolean)
              .slice(0, 20),
          }
        : {}),
    }));
}

export async function listDynamicForms(
  officeId: string,
  options?: { publicOnly?: boolean; maxCount?: number }
): Promise<DynamicFormDefinition[]> {
  const targetOffice = safeId(officeId, 'MATARA_KS');
  try {
    const q = options?.publicOnly
      ? query(
          collection(db, DYNAMIC_FORMS_COLLECTION),
          where('officeId', '==', targetOffice),
          where('allowPublic', '==', true),
          where('isActive', '==', true),
          limit(Math.min(options?.maxCount ?? 100, 100))
        )
      : query(
          collection(db, DYNAMIC_FORMS_COLLECTION),
          where('officeId', '==', targetOffice),
          limit(Math.min(options?.maxCount ?? 100, 200))
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const rawFields = Array.isArray(data.fields) ? (data.fields as DynamicFormField[]) : [];
        return {
          id: d.id,
          officeId: String(data.officeId || targetOffice),
          districtId: String(data.districtId || 'MATARA'),
          title: String(data.title || 'Untitled Form'),
          description: data.description ? String(data.description) : undefined,
          branchId: data.branchId ? String(data.branchId) : undefined,
          isActive: data.isActive !== false,
          allowPublic: Boolean(data.allowPublic),
          fields: rawFields,
          createdByUid: data.createdByUid ? String(data.createdByUid) : undefined,
          createdByName: data.createdByName ? String(data.createdByName) : undefined,
          createdDate: String(data.createdDate || ''),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => b.createdDate.localeCompare(a.createdDate) || b.id.localeCompare(a.id));
  } catch (err) {
    if (options?.publicOnly) {
      console.warn('Could not load public dynamic forms:', err);
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, DYNAMIC_FORMS_COLLECTION);
  }
}

export async function createDynamicForm(input: {
  officeId: string;
  districtId: string;
  title: string;
  description?: string;
  branchId?: string;
  allowPublic: boolean;
  isActive?: boolean;
  fields: DynamicFormField[];
  createdByUid?: string;
  createdByName?: string;
}): Promise<{ id: string }> {
  try {
    const cleanFields = sanitizeFields(input.fields);
    const payload: Record<string, unknown> = {
      officeId: safeId(input.officeId, 'MATARA_KS'),
      districtId: safeId(input.districtId, 'MATARA'),
      title: clip(input.title, 160),
      description: clip(input.description, 500),
      branchId: clip(input.branchId, 32),
      isActive: input.isActive !== false,
      allowPublic: Boolean(input.allowPublic),
      fields: cleanFields,
      createdByUid: clip(input.createdByUid, 128),
      createdByName: clip(input.createdByName, 120),
      createdDate: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, DYNAMIC_FORMS_COLLECTION), payload);
    return { id: ref.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, DYNAMIC_FORMS_COLLECTION);
  }
}

export async function updateDynamicFormStatus(
  id: string,
  patch: { isActive?: boolean; allowPublic?: boolean }
): Promise<void> {
  const path = `${DYNAMIC_FORMS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, DYNAMIC_FORMS_COLLECTION, id), {
      ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      ...(patch.allowPublic !== undefined ? { allowPublic: patch.allowPublic } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDynamicForm(id: string): Promise<void> {
  const path = `${DYNAMIC_FORMS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, DYNAMIC_FORMS_COLLECTION, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitDynamicFormResponse(input: {
  formId: string;
  formTitle: string;
  officeId: string;
  districtId: string;
  submittedByName: string;
  submittedByPhone?: string;
  submittedByUid?: string;
  isPublic: boolean;
  answers: Record<string, string>;
}): Promise<{ id: string }> {
  try {
    const sanitizedAnswers: Record<string, string> = {};
    for (const [k, v] of Object.entries(input.answers).slice(0, 30)) {
      const ck = safeId(k, 'field');
      sanitizedAnswers[ck] = clip(v, 1000);
    }
    const payload: Record<string, unknown> = {
      formId: safeId(input.formId, 'form'),
      formTitle: clip(input.formTitle, 160),
      officeId: safeId(input.officeId, 'MATARA_KS'),
      districtId: safeId(input.districtId, 'MATARA'),
      submittedByName: clip(input.submittedByName, 140) || 'Anonymous',
      submittedByPhone: clip(input.submittedByPhone, 40),
      submittedByUid: clip(input.submittedByUid, 128),
      isPublic: Boolean(input.isPublic),
      answers: sanitizedAnswers,
      createdDate: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, DYNAMIC_FORM_SUBMISSIONS_COLLECTION), payload);
    return { id: ref.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, DYNAMIC_FORM_SUBMISSIONS_COLLECTION);
  }
}

export async function listDynamicFormSubmissions(
  officeId: string,
  formId?: string,
  maxCount = 400
): Promise<DynamicFormSubmission[]> {
  const targetOffice = safeId(officeId, 'MATARA_KS');
  try {
    const q = formId
      ? query(
          collection(db, DYNAMIC_FORM_SUBMISSIONS_COLLECTION),
          where('officeId', '==', targetOffice),
          where('formId', '==', safeId(formId, 'form')),
          limit(Math.min(maxCount, 500))
        )
      : query(
          collection(db, DYNAMIC_FORM_SUBMISSIONS_COLLECTION),
          where('officeId', '==', targetOffice),
          limit(Math.min(maxCount, 500))
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const rawAns =
          data.answers && typeof data.answers === 'object'
            ? (data.answers as Record<string, string>)
            : {};
        return {
          id: d.id,
          formId: String(data.formId || ''),
          formTitle: String(data.formTitle || ''),
          officeId: String(data.officeId || targetOffice),
          districtId: String(data.districtId || 'MATARA'),
          submittedByName: String(data.submittedByName || ''),
          submittedByPhone: data.submittedByPhone ? String(data.submittedByPhone) : undefined,
          submittedByUid: data.submittedByUid ? String(data.submittedByUid) : undefined,
          isPublic: Boolean(data.isPublic),
          answers: rawAns,
          createdDate: String(data.createdDate || ''),
          createdAt: data.createdAt,
        };
      })
      .sort((a, b) => b.createdDate.localeCompare(a.createdDate) || b.id.localeCompare(a.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, DYNAMIC_FORM_SUBMISSIONS_COLLECTION);
  }
}

export async function deleteDynamicFormSubmission(id: string): Promise<void> {
  const path = `${DYNAMIC_FORM_SUBMISSIONS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, DYNAMIC_FORM_SUBMISSIONS_COLLECTION, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
