import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getSheetSetting, listAllSheetSettings, saveSheetSetting } from './firestoreService';
import { SystemSetting } from '../types';

export const POST_SCAN_BLOBS_COLLECTION = 'post_scan_blobs';
export const FS_BLOB_PREFIX = 'fsblob://';

export type ExternalStorageProvider =
  | 'firestore_temp'
  | 'apps_script_drive'
  | 'cloudflare_r2'
  | 'cloudinary'
  | 'manual_link';

export function isFirestoreTempScanUrl(url?: string): boolean {
  return String(url || '').startsWith(FS_BLOB_PREFIX);
}

export function extractFirestoreBlobId(urlOrId?: string): string {
  const raw = String(urlOrId || '').trim();
  return raw.startsWith(FS_BLOB_PREFIX) ? raw.slice(FS_BLOB_PREFIX.length) : raw;
}

export interface PostScanStorageConfig {
  provider: ExternalStorageProvider;
  endpointUrl: string;
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
  driveFolderHint: string;
}

export interface ScannedLetterAiResult {
  detectedDirection: 'inward' | 'inward_internal' | 'outward';
  subject: string;
  senderOrRecipient: string;
  externalRefNo: string;
  letterDate: string;
  letterType: 'Official' | 'Public / Citizen' | 'Circular' | 'RTI Request' | 'Memo' | 'Audit / Legal';
  priority: 'Normal' | 'Urgent' | 'Top Urgent' | 'Confidential';
  deliveryMode: 'Post' | 'Email' | 'Fax' | 'Registered Post' | 'By Hand' | 'Courier';
  recommendedBranchKey: string;
  summaryRemarks: string;
}

export interface UploadedScanMetadata {
  fileId: string;
  fileUrl: string;
  previewUrl: string;
  downloadUrl: string;
  fileName: string;
  mimeType: string;
  storageProvider: string;
}

const LOCAL_STORAGE_KEY = 'matara_ds_post_scan_storage_cfg_v1';

export async function loadPostScanStorageConfig(): Promise<PostScanStorageConfig> {
  let localCfg: Partial<PostScanStorageConfig> = {};
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) localCfg = JSON.parse(raw) as Partial<PostScanStorageConfig>;
  } catch {
    // ignore storage access issues
  }

  let b02: SystemSetting | null = null;
  let mainSheet: SystemSetting | null = null;
  try {
    const all = await listAllSheetSettings();
    b02 = all['section_B02'] || all['section_02'] || null;
    mainSheet = all['sheet_config'] || null;
  } catch {
    b02 = await getSheetSetting('section_B02').catch(() => null);
    mainSheet = await getSheetSetting('sheet_config').catch(() => null);
  }

  const sheetTitle = (b02?.sheetTitle || '').trim();
  const ssId = (b02?.spreadsheetId || '').trim();
  const endpoint = (b02?.appsScriptUrl || mainSheet?.appsScriptUrl || localCfg.endpointUrl || '').trim();

  if (sheetTitle === 'cloudinary' && ssId.includes('|')) {
    const [cloud, preset] = ssId.split('|');
    return {
      provider: 'cloudinary',
      endpointUrl: endpoint,
      cloudinaryCloudName: (cloud || '').trim(),
      cloudinaryUploadPreset: (preset || '').trim(),
      driveFolderHint: localCfg.driveFolderHint || 'Matara_DS_Post_Mail_Scans',
    };
  }

  const provider: ExternalStorageProvider =
    sheetTitle === 'firestore_temp'
      ? 'firestore_temp'
      : sheetTitle === 'cloudflare_r2'
        ? 'cloudflare_r2'
        : sheetTitle === 'apps_script_drive'
          ? 'apps_script_drive'
          : sheetTitle === 'manual_link'
            ? 'manual_link'
            : endpoint
              ? endpoint.includes('workers.dev')
                ? 'cloudflare_r2'
                : 'apps_script_drive'
              : localCfg.provider || 'firestore_temp';

  return {
    provider,
    endpointUrl: endpoint,
    cloudinaryCloudName: localCfg.cloudinaryCloudName || '',
    cloudinaryUploadPreset: localCfg.cloudinaryUploadPreset || '',
    driveFolderHint: ssId || localCfg.driveFolderHint || 'Matara_DS_Post_Mail_Scans',
  };
}

export async function savePostScanStorageConfig(
  cfg: PostScanStorageConfig,
  user: User | null,
  canSyncSheets: boolean
): Promise<{ savedToFirestore: boolean }> {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }

  if (!user || !canSyncSheets) {
    return { savedToFirestore: false };
  }

  const encodedId =
    cfg.provider === 'cloudinary'
      ? `${cfg.cloudinaryCloudName.trim()}|${cfg.cloudinaryUploadPreset.trim()}`
      : cfg.driveFolderHint.trim() || 'Matara_DS_Post_Mail_Scans';

  await saveSheetSetting(
    {
      sectionId: 'B02',
      spreadsheetId: encodedId,
      sheetTitle: cfg.provider,
      appsScriptUrl: cfg.endpointUrl.trim(),
      lastSyncedAt: new Date().toISOString(),
    },
    user,
    'section_B02'
  );
  return { savedToFirestore: true };
}

export async function readFileAsNormalizedPayload(file: File): Promise<{
  base64: string;
  mimeType: string;
  fileName: string;
  previewObjectUrl: string;
}> {
  const mime = (file.type || '').toLowerCase() || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  const previewObjectUrl = URL.createObjectURL(file);

  // Compress large camera photos slightly for fast OCR + fast Drive/R2 upload while keeping crisp text
  if (mime.startsWith('image/') && file.size > 1.4 * 1024 * 1024) {
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 2000;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const base64 = dataUrl.split(',')[1] || '';
        bitmap.close();
        return { base64, mimeType: 'image/jpeg', fileName: file.name, previewObjectUrl };
      }
      bitmap.close();
    } catch {
      // Fallback to raw read below
    }
  }

  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf('base64,');
      resolve(idx >= 0 ? res.slice(idx + 7) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  return { base64, mimeType: mime, fileName: file.name, previewObjectUrl };
}

export async function analyzeScannedLetterWithAi(params: {
  fileBase64: string;
  mimeType: string;
  directionHint: 'inward' | 'inward_internal' | 'outward';
  officeName: string;
}): Promise<ScannedLetterAiResult> {
  const res = await fetch('/api/post-mail/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      'AI OCR endpoint (/api/post-mail/scan) is unavailable on static hosting. You can fill fields manually and still upload the scan to external storage.'
    );
  }
  if (!res.ok) {
    throw new Error(String(json.error || `OCR failed (${res.status})`));
  }
  return json as unknown as ScannedLetterAiResult;
}

async function ensureUnderFirestoreLimit(
  fileBase64: string,
  mimeType: string
): Promise<{ base64: string; mimeType: string }> {
  // Firestore doc hard limit is 1 MiB; keep dataUrl safely <= ~780 KB
  const MAX_B64_CHARS = 760_000;
  if (fileBase64.length <= MAX_B64_CHARS) {
    return { base64: fileBase64, mimeType };
  }
  if (!mimeType.startsWith('image/')) {
    throw new Error(
      'This PDF is larger than ~550 KB for temporary Firestore storage. Please switch Storage Provider to Google Drive or compress the PDF.'
    );
  }
  const img = new Image();
  const srcUrl = `data:${mimeType};base64,${fileBase64}`;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not compress image for Firestore storage.'));
    img.src = srcUrl;
  });

  const scales = [1600, 1280, 1024, 800];
  const qualities = [0.76, 0.62, 0.48];
  for (const maxDim of scales) {
    const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      const b64 = dataUrl.split(',')[1] || '';
      if (b64.length <= MAX_B64_CHARS) {
        return { base64: b64, mimeType: 'image/jpeg' };
      }
    }
  }
  throw new Error(
    'Image could not be compressed under Firestore 1MB limit. Use Google Drive storage for large high-resolution scans.'
  );
}

export async function loadFirestoreTempScanDataUrl(blobIdOrUrl: string): Promise<string | null> {
  const blobId = extractFirestoreBlobId(blobIdOrUrl);
  if (!blobId) return null;
  try {
    const snap = await getDoc(doc(db, POST_SCAN_BLOBS_COLLECTION, blobId));
    if (!snap.exists()) return null;
    const data = snap.data() as { dataUrl?: string };
    return data.dataUrl || null;
  } catch (err) {
    console.warn('Could not load temporary Firestore scan blob:', err);
    return null;
  }
}

export async function deleteFirestoreTempScan(blobIdOrUrl?: string): Promise<void> {
  const blobId = extractFirestoreBlobId(blobIdOrUrl);
  if (!blobId) return;
  try {
    await deleteDoc(doc(db, POST_SCAN_BLOBS_COLLECTION, blobId));
  } catch (err) {
    // Non-fatal if already removed
    console.warn('Auto-delete Firestore scan blob skipped/failed:', err);
  }
}

export async function uploadScanToExternalStorage(params: {
  config: PostScanStorageConfig;
  fileBase64: string;
  mimeType: string;
  fileName: string;
  inwardNo: string;
  direction: 'inward' | 'inward_internal' | 'outward';
  officeId?: string;
  uploadedByUid?: string;
}): Promise<UploadedScanMetadata> {
  const { config, fileBase64, mimeType, fileName, inwardNo, direction, officeId, uploadedByUid } = params;

  if (config.provider === 'firestore_temp') {
    try {
      const compact = await ensureUnderFirestoreLimit(fileBase64, mimeType);
      const dataUrl = `data:${compact.mimeType};base64,${compact.base64}`;
      const ref = await addDoc(collection(db, POST_SCAN_BLOBS_COLLECTION), {
        officeId: String(officeId || 'MATARA_KS').trim().slice(0, 64),
        inwardNo: String(inwardNo || 'MAIL').trim().slice(0, 80),
        direction,
        fileName: String(fileName || 'scan').trim().slice(0, 180),
        mimeType: compact.mimeType,
        dataUrl,
        uploadedByUid: String(uploadedByUid || '').trim().slice(0, 128),
        createdAt: serverTimestamp(),
      });
      const blobUrl = `${FS_BLOB_PREFIX}${ref.id}`;
      return {
        fileId: ref.id,
        fileUrl: blobUrl,
        previewUrl: blobUrl,
        downloadUrl: blobUrl,
        fileName,
        mimeType: compact.mimeType,
        storageProvider: 'Firebase Firestore (Auto-Delete)',
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, POST_SCAN_BLOBS_COLLECTION);
    }
  }

  if (config.provider === 'cloudinary') {
    if (!config.cloudinaryCloudName.trim() || !config.cloudinaryUploadPreset.trim()) {
      throw new Error('Cloudinary Cloud Name and Upload Preset are not configured.');
    }
    const formData = new FormData();
    formData.append('file', `data:${mimeType};base64,${fileBase64}`);
    formData.append('upload_preset', config.cloudinaryUploadPreset.trim());
    formData.append('folder', `matara_ds_post_mail/${new Date().getFullYear()}/${direction}`);
    const upRes = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudinaryCloudName.trim())}/auto/upload`,
      { method: 'POST', body: formData }
    );
    const upJson = (await upRes.json()) as {
      public_id?: string;
      secure_url?: string;
      original_filename?: string;
      error?: { message?: string };
    };
    if (!upRes.ok || !upJson.secure_url) {
      throw new Error(upJson.error?.message || `Cloudinary upload failed (${upRes.status})`);
    }
    return {
      fileId: upJson.public_id || fileName,
      fileUrl: upJson.secure_url,
      previewUrl: upJson.secure_url,
      downloadUrl: upJson.secure_url,
      fileName,
      mimeType,
      storageProvider: 'Cloudinary (25GB CDN)',
    };
  }

  if (config.provider === 'cloudflare_r2') {
    const endpoint = config.endpointUrl.trim();
    if (!endpoint) {
      throw new Error('Cloudflare Worker URL is not configured.');
    }
    const r2Res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'uploadScan',
        fileBase64,
        mimeType,
        fileName,
        direction,
        year: String(new Date().getFullYear()),
      }),
    });
    const r2Json = (await r2Res.json()) as UploadedScanMetadata & { ok?: boolean; error?: string };
    if (!r2Res.ok || !r2Json.ok || !r2Json.fileUrl) {
      throw new Error(r2Json.error || `Cloudflare R2 upload failed (${r2Res.status})`);
    }
    return {
      fileId: r2Json.fileId,
      fileUrl: r2Json.fileUrl,
      previewUrl: r2Json.previewUrl || r2Json.fileUrl,
      downloadUrl: r2Json.downloadUrl || r2Json.fileUrl,
      fileName: r2Json.fileName || fileName,
      mimeType: r2Json.mimeType || mimeType,
      storageProvider: r2Json.storageProvider || 'Cloudflare R2',
    };
  }

  // Default: Google Apps Script -> Institutional Google Drive (DriveApp)
  const endpoint = config.endpointUrl.trim();
  if (!endpoint) {
    throw new Error('External Drive Apps Script URL is not configured yet.');
  }
  const gasRes = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'uploadPostScan',
      dataUrl: `data:${mimeType};base64,${fileBase64}`,
      mimeType,
      fileName,
      inwardNo,
      direction,
      year: String(new Date().getFullYear()),
    }),
  });
  const gasJson = (await gasRes.json()) as UploadedScanMetadata & { ok?: boolean; error?: string };
  if (!gasRes.ok || !gasJson.ok || !gasJson.fileUrl) {
    throw new Error(gasJson.error || `Google Drive upload failed (${gasRes.status})`);
  }
  return {
    fileId: gasJson.fileId,
    fileUrl: gasJson.fileUrl,
    previewUrl: gasJson.previewUrl || gasJson.fileUrl,
    downloadUrl: gasJson.downloadUrl || gasJson.fileUrl,
    fileName: gasJson.fileName || fileName,
    mimeType: gasJson.mimeType || mimeType,
    storageProvider: gasJson.storageProvider || 'Google Drive (Apps Script)',
  };
}
