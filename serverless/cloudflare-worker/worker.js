// Cloudflare Worker Proxy for Matara DS Social Services System
// Keeps APPS_SCRIPT_SECRET and APPS_SCRIPT_URL encrypted in Cloudflare Worker Secrets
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

    const targetUrl = new URL(env.APPS_SCRIPT_URL);
    if (request.method === 'GET') {
      targetUrl.searchParams.set('token', env.APPS_SCRIPT_SECRET);
      targetUrl.searchParams.set('action', 'list');
      const res = await fetch(targetUrl.toString());
      return new Response(await res.text(), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    if (request.method === 'POST') {
      const payload = await request.json();
      payload.token = env.APPS_SCRIPT_SECRET;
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
