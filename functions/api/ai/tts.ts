// Cloudflare Pages Function for POST /api/ai/tts
// Uses Gemini 3.8 Flash Lite TTS on v1beta to provide Sinhala, Tamil, and English Read-Aloud voices.

interface Env {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

interface TtsBody {
  text?: string;
  lang?: 'si' | 'en' | 'ta';
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function extractOutputAudio(data: Record<string, unknown>): { data?: string; mime_type?: string } | null {
  const direct = data.output_audio as { data?: string; mime_type?: string } | undefined;
  if (direct?.data) return direct;

  const steps = Array.isArray(data.steps) ? data.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as Record<string, unknown> | null;
    if (!step) continue;
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (let j = step.content.length - 1; j >= 0; j--) {
        const block = step.content[j] as Record<string, unknown> | null;
        if (block && block.type === 'audio' && typeof block.data === 'string' && block.data) {
          return {
            data: block.data,
            mime_type: typeof block.mime_type === 'string' ? block.mime_type : 'audio/wav',
          };
        }
      }
    }
  }
  return null;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  try {
    const apiKey = context.env?.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return jsonResponse(
        { error: 'Text-to-speech service is not configured on the server.' },
        503
      );
    }

    const body = (await context.request.json().catch(() => ({}))) as TtsBody;
    const text = sanitizeText(body.text, 1200);
    if (!text) {
      return jsonResponse({ error: 'Text is required for speech synthesis.' }, 400);
    }

    const lang: 'si' | 'en' | 'ta' =
      body.lang === 'en' ? 'en' : body.lang === 'ta' ? 'ta' : 'si';
    const targetLanguage = lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US';
    const styleInstruction =
      lang === 'si'
        ? 'Clear, warm, natural Sri Lankan Sinhala government portal announcer reading clearly and steadily.'
        : lang === 'ta'
          ? 'Clear, warm, natural Sri Lankan Tamil government portal announcer reading clearly and steadily.'
          : 'Clear, professional Sri Lankan government portal announcer reading clearly and steadily.';

    const speechAttempts: Array<Record<string, string>> = [
      { language: targetLanguage, voice: 'Kore' },
      { voice: 'Kore' },
    ];

    let lastStatus = 500;
    let lastError = 'Unable to generate speech audio.';

    for (const speechEntry of speechAttempts) {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify({
          model: 'gemini-3.8-flash-lite-tts',
          store: false,
          input: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: styleInstruction,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [speechEntry],
          },
        }),
      });

      const rawText = await res.text();
      if (!res.ok) {
        let errMsg = `TTS service error (${res.status})`;
        try {
          const errJson = JSON.parse(rawText) as { error?: { message?: string } };
          if (errJson?.error?.message) errMsg = errJson.error.message;
        } catch {
          if (rawText) errMsg = rawText.slice(0, 200);
        }
        lastStatus = res.status;
        lastError = errMsg;
        if (res.status === 400 && 'language' in speechEntry) {
          continue;
        }
        const busy = res.status === 503 || res.status === 429;
        return jsonResponse(
          {
            error: busy
              ? 'Voice service is busy right now. Please try again in a few seconds.'
              : errMsg,
          },
          busy ? 503 : res.status
        );
      }

      const data = JSON.parse(rawText) as Record<string, unknown>;
      const audio = extractOutputAudio(data);
      if (audio?.data) {
        return jsonResponse({
          audioBase64: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
          language: targetLanguage,
        });
      }

      lastStatus = 502;
      lastError = 'Empty audio returned by TTS model.';
    }

    return jsonResponse({ error: lastError }, lastStatus);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected server error during text-to-speech.';
    return jsonResponse({ error: message }, 500);
  }
}
