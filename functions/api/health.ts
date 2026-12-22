// Cloudflare Pages Function for GET /api/health
interface Env {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  env: Env;
}

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  return new Response(
    JSON.stringify({
      ok: true,
      service: 'matara-ds-egov-manager',
      runtime: 'cloudflare-pages',
      aiConfigured: Boolean(context.env.GEMINI_API_KEY && context.env.GEMINI_API_KEY.trim().length > 0),
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    }
  );
};
