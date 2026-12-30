import { User } from 'firebase/auth';
import { getSheetSetting, listAllSheetSettings, saveSheetSetting } from './firestoreService';
import { SystemSetting } from '../types';

export type ExternalStorageProvider =
  | 'apps_script_drive'
  | 'cloudflare_r2'
  | 'cloudinary'
  | 'manual_link';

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
    sheetTitle === 'cloudflare_r2'
      ? 'cloudflare_r2'
      : sheetTitle === 'apps_script_drive'
        ? 'apps_script_drive'
        : sheetTitle === 'manual_link'
          ? 'manual_link'
          : endpoint
            ? endpoint.includes('workers.dev')
              ? 'cloudflare_r2'
              : 'apps_script_drive'
            : localCfg.provider || 'apps_script_drive';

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

export async function uploadScanToExternalStorage(params: {
  config: PostScanStorageConfig;
  fileBase64: string;
  mimeType: string;
  fileName: string;
  inwardNo: string;
  direction: 'inward' | 'inward_internal' | 'outward';
}): Promise<UploadedScanMetadata> {
  const { config, fileBase64, mimeType, fileName, inwardNo, direction } = params;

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
