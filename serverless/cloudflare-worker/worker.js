// Cloudflare Worker Proxy for Matara DS e-Gov Manager
// Supports:
// 1. Google Sheets & Apps Script Proxy (APPS_SCRIPT_URL + APPS_SCRIPT_SECRET)
// 2. Cloudflare R2 Unlimited/Low-Cost Scanned Letter Storage (optional R2 binding: SCAN_BUCKET)
// 3. Static Cloudflare Pages AI OCR Pass-Through (optional Secret: GEMINI_API_KEY)
export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }

    const reqUrl = new URL(request.url);

    // Stream scanned letter back from Cloudflare R2 Bucket
    if (request.method === 'GET' && reqUrl.searchParams.get('action') === 'getScan') {
      if (!env.SCAN_BUCKET) {
        return new Response(JSON.stringify({ ok: false, error: 'SCAN_BUCKET R2 binding not configured' }), {
          status: 501,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      const key = reqUrl.searchParams.get('key') || '';
      if (!key) {
        return new Response('Missing key', { status: 400, headers: cors });
      }
      const obj = await env.SCAN_BUCKET.get(key);
      if (!obj) {
        return new Response('Not found', { status: 404, headers: cors });
      }
      const headers = new Headers(cors);
      obj.writeHttpMetadata(headers);
      headers.set('Cache-Control', 'private, max-age=86400');
      return new Response(obj.body, { headers });
    }

    if (request.method === 'GET') {
      const targetUrl = new URL(env.APPS_SCRIPT_URL);
      targetUrl.searchParams.set('token', env.APPS_SCRIPT_SECRET || '');
      targetUrl.searchParams.set('action', reqUrl.searchParams.get('action') || 'list');
      if (reqUrl.searchParams.get('tab')) {
        targetUrl.searchParams.set('tab', reqUrl.searchParams.get('tab'));
      }
      const res = await fetch(targetUrl.toString());
      return new Response(await res.text(), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    if (request.method === 'POST') {
      const payload = await request.json();

      // Upload scanned correspondence to Cloudflare R2 Bucket
      if (payload.action === 'uploadScan' && env.SCAN_BUCKET) {
        const cleanB64 = String(payload.fileBase64 || '').replace(/^data:[^;]+;base64,/i, '');
        const mimeType = String(payload.mimeType || 'application/pdf');
        const safeName = String(payload.fileName || 'scan.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
        const yr = String(payload.year || new Date().getFullYear());
        const dir = String(payload.direction || 'inward') === 'outward' ? 'outward' : 'inward';
        const objectKey = `post-mail/${yr}/${dir}/${Date.now()}_${safeName}`;

        const binStr = atob(cleanB64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);

        await env.SCAN_BUCKET.put(objectKey, bytes, {
          httpMetadata: { contentType: mimeType },
        });

        const publicUrl = `${reqUrl.origin}?action=getScan&key=${encodeURIComponent(objectKey)}`;
        return new Response(
          JSON.stringify({
            ok: true,
            fileId: objectKey,
            fileUrl: publicUrl,
            previewUrl: publicUrl,
            downloadUrl: publicUrl,
            fileName: safeName,
            mimeType,
            storageProvider: 'Cloudflare R2',
          }),
          { headers: { ...cors, 'Content-Type': 'application/json' } }
        );
      }

      // Forward to Google Apps Script (supports syncBeneficiaries, syncByGnTab, uploadPostScan)
      if (!env.APPS_SCRIPT_URL) {
        return new Response(JSON.stringify({ ok: false, error: 'APPS_SCRIPT_URL secret not configured' }), {
          status: 500,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }
      if (env.APPS_SCRIPT_SECRET) {
        payload.token = env.APPS_SCRIPT_SECRET;
      }
      const res = await fetch(env.APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      return new Response(await res.text(), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    return new Response('Method Not Allowed', { status: 405, headers: cors });
  },
};
