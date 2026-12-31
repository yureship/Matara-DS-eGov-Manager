import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  clearGoogleDriveToken,
  connectGoogleDriveWithPopup,
  db,
  getGoogleDriveToken,
  handleFirestoreError,
  OperationType,
} from './firebase';

export type DriveFolderCategory = 'reports' | 'letters' | 'plans' | 'files' | 'general';

export interface LinkedDriveFolder {
  id: string; // Google Drive Folder ID
  name: string;
  url: string;
  category: DriveFolderCategory;
  isDefault?: boolean;
  addedAt: string;
}

export interface UserDriveConfig {
  uid: string;
  folders: LinkedDriveFolder[];
  updatedAt?: unknown;
}

export interface UserDriveSavedDoc {
  id: string; // `${uid}__${logicalKey}`
  uid: string;
  logicalKey: string;
  title: string;
  category: DriveFolderCategory;
  fileName: string;
  mimeType: string;
  folderId: string;
  folderName: string;
  driveFileId: string;
  driveWebViewLink: string;
  fileSizeBytes: number;
  version: number;
  savedAtIso: string;
  updatedAt?: unknown;
}

const CONFIG_COLLECTION = 'user_drive_configs';
const SAVED_DOCS_COLLECTION = 'user_drive_saved_docs';

export function sanitizeDriveLogicalKey(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 84);
  return cleaned || `doc_${Date.now()}`;
}

export function buildSavedDocId(uid: string, logicalKey: string): string {
  return `${uid}__${sanitizeDriveLogicalKey(logicalKey)}`.slice(0, 128);
}

/**
 * Extracts a Google Drive Folder ID from any common Google Drive folder link URL or raw ID.
 */
export function extractDriveFolderId(input: string): string | null {
  const s = String(input || '').trim();
  if (!s) return null;

  // Match /folders/<id>
  const foldersMatch = s.match(/\/folders\/([a-zA-Z0-9_-]{10,80})/);
  if (foldersMatch?.[1]) return foldersMatch[1];

  // Match ?id=<id> or &id=<id>
  const idParamMatch = s.match(/[?&]id=([a-zA-Z0-9_-]{10,80})/);
  if (idParamMatch?.[1]) return idParamMatch[1];

  // Raw Drive folder ID
  if (/^[a-zA-Z0-9_-]{10,80}$/.test(s)) return s;

  return null;
}

export function normalizeDriveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

// --- Firestore: User Linked Folders Config ---

export async function loadUserDriveConfig(uid: string): Promise<UserDriveConfig> {
  if (!uid) return { uid: '', folders: [] };
  try {
    const snap = await getDoc(doc(db, CONFIG_COLLECTION, uid));
    if (!snap.exists()) return { uid, folders: [] };
    const raw = snap.data() as Partial<UserDriveConfig>;
    return {
      uid,
      folders: Array.isArray(raw.folders) ? raw.folders : [],
      updatedAt: raw.updatedAt,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${CONFIG_COLLECTION}/${uid}`);
    return { uid, folders: [] };
  }
}

export async function saveUserDriveConfig(uid: string, folders: LinkedDriveFolder[]): Promise<void> {
  const cleanFolders = folders.slice(0, 40).map((f) => ({
    id: String(f.id || '').slice(0, 100),
    name: String(f.name || 'Drive Folder').slice(0, 140),
    url: normalizeDriveFolderUrl(String(f.id || '')),
    category: f.category || 'general',
    isDefault: Boolean(f.isDefault),
    addedAt: f.addedAt || new Date().toISOString(),
  }));

  try {
    await setDoc(doc(db, CONFIG_COLLECTION, uid), {
      uid,
      folders: cleanFolders,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${CONFIG_COLLECTION}/${uid}`);
    throw err;
  }
}

// --- Firestore: Saved Documents Registry (for Auto-Delete & Replace) ---

export async function getUserSavedDriveDoc(
  uid: string,
  logicalKey: string
): Promise<UserDriveSavedDoc | null> {
  if (!uid || !logicalKey) return null;
  const id = buildSavedDocId(uid, logicalKey);
  try {
    const snap = await getDoc(doc(db, SAVED_DOCS_COLLECTION, id));
    if (!snap.exists()) return null;
    return { ...(snap.data() as UserDriveSavedDoc), id: snap.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${SAVED_DOCS_COLLECTION}/${id}`);
    return null;
  }
}

export async function listUserSavedDriveDocs(uid: string): Promise<UserDriveSavedDoc[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, SAVED_DOCS_COLLECTION), where('uid', '==', uid))
    );
    const items: UserDriveSavedDoc[] = [];
    snap.forEach((d) => items.push({ ...(d.data() as UserDriveSavedDoc), id: d.id }));
    items.sort((a, b) => (b.savedAtIso || '').localeCompare(a.savedAtIso || ''));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, SAVED_DOCS_COLLECTION);
    return [];
  }
}

async function upsertUserSavedDriveDoc(record: Omit<UserDriveSavedDoc, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, SAVED_DOCS_COLLECTION, record.id), {
      ...record,
      title: String(record.title || record.fileName).slice(0, 220),
      fileName: String(record.fileName).slice(0, 200),
      mimeType: String(record.mimeType || 'application/octet-stream').slice(0, 120),
      folderId: String(record.folderId).slice(0, 100),
      folderName: String(record.folderName).slice(0, 140),
      driveFileId: String(record.driveFileId).slice(0, 120),
      driveWebViewLink: String(record.driveWebViewLink || '').slice(0, 500),
      fileSizeBytes: Math.max(0, Number(record.fileSizeBytes || 0)),
      version: Math.max(1, Number(record.version || 1)),
      savedAtIso: record.savedAtIso || new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${SAVED_DOCS_COLLECTION}/${record.id}`);
    throw err;
  }
}

export async function removeUserSavedDriveDocRecord(uid: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, SAVED_DOCS_COLLECTION, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${SAVED_DOCS_COLLECTION}/${docId}`);
    throw err;
  }
}

// --- Google Drive API v3 (Client-Side Bearer Auth) ---

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Google Drive authorization expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export async function ensureDriveAccessToken(preferredEmail?: string): Promise<string> {
  const cached = getGoogleDriveToken();
  if (cached) return cached;
  return await connectGoogleDriveWithPopup(preferredEmail);
}

export async function verifyDriveFolderAccess(
  folderId: string,
  token: string
): Promise<{ id: string; name: string; webViewLink: string }> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,trashed,webViewLink&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    clearGoogleDriveToken();
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Cannot access Drive folder (${res.status}). Make sure the link belongs to your Google account. ${errText.slice(0, 140)}`
    );
  }
  const data = (await res.json()) as {
    id: string;
    name: string;
    mimeType: string;
    trashed?: boolean;
    webViewLink?: string;
  };
  if (data.trashed) {
    throw new Error('This Google Drive folder is in Trash.');
  }
  if (data.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('The pasted link is a file, not a Google Drive folder.');
  }
  return {
    id: data.id,
    name: data.name,
    webViewLink: data.webViewLink || normalizeDriveFolderUrl(data.id),
  };
}

export async function uploadFileToDriveFolder(params: {
  blob: Blob;
  fileName: string;
  mimeType: string;
  folderId: string;
  token: string;
}): Promise<{ id: string; name: string; webViewLink: string; size: number }> {
  const boundary = `eGovDrive_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadata = {
    name: params.fileName,
    parents: [params.folderId],
  };

  const multipartBody = new Blob(
    [
      `--${boundary}\r\n`,
      'Content-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(metadata),
      `\r\n--${boundary}\r\n`,
      `Content-Type: ${params.mimeType || 'application/octet-stream'}\r\n\r\n`,
      params.blob,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,mimeType,size&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.token}`,
      },
      body: multipartBody,
    }
  );

  if (res.status === 401) {
    clearGoogleDriveToken();
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive upload failed (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
    size?: string;
  };
  return {
    id: data.id,
    name: data.name || params.fileName,
    webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
    size: Number(data.size || params.blob.size || 0),
  };
}

export async function deleteDriveFileById(fileId: string, token: string): Promise<boolean> {
  if (!fileId) return true;
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    clearGoogleDriveToken();
    throw new DriveAuthExpiredError();
  }
  // 404 means the old file was already manually deleted by the user — safe to continue
  if (res.status === 404 || res.status === 204 || res.ok) return true;
  return false;
}

/**
 * High-level Safe Replace Workflow:
 * 1) Uploads the NEW copy into the chosen linked Google Drive folder first (so data is never lost).
 * 2) If a previous copy existed for this user + logicalKey, AUTOMATICALLY DELETES the old copy from Drive.
 * 3) Updates Firestore `user_drive_saved_docs` with the new fileId and incremented version.
 */
export async function saveOrReplaceUserDriveDoc(params: {
  uid: string;
  logicalKey: string;
  title: string;
  category: DriveFolderCategory;
  folder: LinkedDriveFolder;
  blob: Blob;
  fileName: string;
  mimeType: string;
  existingDoc: UserDriveSavedDoc | null;
  token: string;
}): Promise<{ saved: UserDriveSavedDoc; previousDeleted: boolean }> {
  const uploaded = await uploadFileToDriveFolder({
    blob: params.blob,
    fileName: params.fileName,
    mimeType: params.mimeType,
    folderId: params.folder.id,
    token: params.token,
  });

  let previousDeleted = false;
  if (params.existingDoc?.driveFileId && params.existingDoc.driveFileId !== uploaded.id) {
    previousDeleted = await deleteDriveFileById(params.existingDoc.driveFileId, params.token).catch(
      () => false
    );
  }

  const nextVersion = (params.existingDoc?.version || 0) + 1;
  const docId = buildSavedDocId(params.uid, params.logicalKey);
  const record: UserDriveSavedDoc = {
    id: docId,
    uid: params.uid,
    logicalKey: sanitizeDriveLogicalKey(params.logicalKey),
    title: params.title,
    category: params.category,
    fileName: uploaded.name,
    mimeType: params.mimeType || 'application/octet-stream',
    folderId: params.folder.id,
    folderName: params.folder.name,
    driveFileId: uploaded.id,
    driveWebViewLink: uploaded.webViewLink,
    fileSizeBytes: uploaded.size,
    version: nextVersion,
    savedAtIso: new Date().toISOString(),
  };

  await upsertUserSavedDriveDoc(record);
  return { saved: record, previousDeleted };
}

// --- Pure Blob Builders (for Word .doc / CSV / Letters) ---

export function buildWordDocBlobFromHtml(
  title: string,
  innerHtml: string,
  orientation: 'portrait' | 'landscape' = 'landscape'
): Blob {
  const safeTitle = String(title || 'Document').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  @page { size: A4 ${orientation}; margin: 10mm 8mm; }
  body { font-family: 'Noto Sans Sinhala', 'Iskoola Pota', Arial, sans-serif; font-size: 10px; color: #0f172a; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #334155; padding: 4px 6px; vertical-align: top; }
  th { background: #f1f5f9; }
</style>
</head>
<body>${innerHtml}</body>
</html>`;
  return new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
}

export function buildRowsWordDocBlob(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | undefined | null>>,
  orientation: 'portrait' | 'landscape' = 'landscape'
): Blob {
  const esc = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');

  const thead = `<tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>`;
  const tbody = rows
    .map((r) => `<tr>${r.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
    .join('');
  const inner = `
    <h2 style="text-align:center;margin:0 0 4px;">${esc(title)}</h2>
    ${subtitle ? `<p style="text-align:center;font-size:9px;color:#475569;margin:0 0 10px;">${esc(subtitle)}</p>` : ''}
    <table><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
  return buildWordDocBlobFromHtml(title, inner, orientation);
}

export function buildKeyValueWordDocBlob(
  title: string,
  subtitle: string,
  pairs: Array<[string, string | number | undefined | null]>
): Blob {
  const esc = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');

  const tbody = pairs
    .map(
      ([k, v]) =>
        `<tr><th style="width:30%;text-align:left;background:#f8fafc;">${esc(k)}</th><td>${esc(v || '—')}</td></tr>`
    )
    .join('');
  const inner = `
    <h2 style="text-align:center;margin:0 0 4px;">${esc(title)}</h2>
    ${subtitle ? `<p style="text-align:center;font-size:9px;color:#475569;margin:0 0 12px;">${esc(subtitle)}</p>` : ''}
    <table><tbody>${tbody}</tbody></table>`;
  return buildWordDocBlobFromHtml(title, inner, 'portrait');
}
