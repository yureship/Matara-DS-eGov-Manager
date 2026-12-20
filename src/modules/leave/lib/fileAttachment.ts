export interface PreparedDutyLetter {
  name: string;
  mime: string;
  size: number;
  dataUrl: string;
}

export const MAX_DUTY_LETTER_DATA_URL_LEN = 2_100_000; // ~1.5 MB encoded

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '_')
    .trim();
  return cleaned.slice(0, 120) || 'duty_letter';
}

function inferMimeFromFile(file: File): string {
  if (file.type) {
    const t = file.type.toLowerCase();
    if (t === 'image/jpg') return 'image/jpeg';
    return t;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Unable to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.src = src;
  });
}

function approxBytesFromDataUrl(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return dataUrl.length;
  return Math.round(((dataUrl.length - comma - 1) * 3) / 4);
}

export async function prepareDutyLetterFile(file: File): Promise<PreparedDutyLetter> {
  const mime = inferMimeFromFile(file);
  const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(mime)) {
    throw new Error('Only PDF, JPG, PNG, or WebP files are allowed for Duty Letters.');
  }

  const baseName = sanitizeFileName(file.name);

  if (mime === 'application/pdf') {
    if (file.size > 1_550_000) {
      throw new Error('PDF file exceeds 1.5 MB limit. Please compress the PDF or scan at lower DPI.');
    }
    const dataUrl = await readAsDataUrl(file);
    if (!dataUrl.startsWith('data:application/pdf;base64,') || dataUrl.length > MAX_DUTY_LETTER_DATA_URL_LEN) {
      throw new Error('PDF file is too large (max 1.5 MB).');
    }
    return {
      name: baseName.toLowerCase().endsWith('.pdf') ? baseName : `${baseName}.pdf`,
      mime: 'application/pdf',
      size: file.size || approxBytesFromDataUrl(dataUrl),
      dataUrl,
    };
  }

  // Image: compress / scale cleanly so even large mobile camera scans stay sharp & lightweight
  const rawUrl = await readAsDataUrl(file);
  if (rawUrl.length <= 280_000) {
    return {
      name: baseName,
      mime,
      size: file.size || approxBytesFromDataUrl(rawUrl),
      dataUrl: rawUrl,
    };
  }

  const img = await loadImageElement(rawUrl);
  const renderScaled = (maxDim: number, quality: number): string => {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawUrl;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  };

  let outUrl = renderScaled(1600, 0.8);
  if (outUrl.length > MAX_DUTY_LETTER_DATA_URL_LEN) {
    outUrl = renderScaled(1200, 0.65);
  }
  if (outUrl.length > MAX_DUTY_LETTER_DATA_URL_LEN) {
    throw new Error('Image is still too large after compression (max 1.5 MB).');
  }

  const jpegName = baseName.replace(/\.[^.]+$/, '') + '.jpg';
  return {
    name: jpegName,
    mime: 'image/jpeg',
    size: approxBytesFromDataUrl(outUrl),
    dataUrl: outUrl,
  };
}

export function dataUrlToObjectUrl(dataUrl: string): string | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const mimeMatch = parts[0].match(/^data:([^;]+);base64$/i);
    if (!mimeMatch) return null;
    const mime = mimeMatch[1];
    const binStr = atob(parts[1]);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
