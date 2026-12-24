// Cloudflare Pages Function for POST /api/ai/help-chat
// Keeps GEMINI_API_KEY strictly on the server (Cloudflare Pages Environment Variables / Secrets).

interface Env {
  GEMINI_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

interface ChatHistoryItem {
  role?: 'user' | 'assistant';
  text?: string;
}

interface HelpChatBody {
  message?: string;
  lang?: 'si' | 'en' | 'ta';
  activeView?: string;
  roleLabel?: string;
  officeName?: string;
  history?: ChatHistoryItem[];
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

function extractInteractionText(data: Record<string, unknown>): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const steps = Array.isArray(data.steps) ? data.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as Record<string, unknown> | null;
    if (!step) continue;
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      const parts = step.content
        .map((c) => {
          const item = c as Record<string, unknown> | null;
          return item && item.type === 'text' && typeof item.text === 'string' ? item.text : '';
        })
        .join('');
      if (parts.trim()) return parts.trim();
    }
  }
  return '';
}

function buildSystemInstruction(lang: 'si' | 'en' | 'ta', officeName: string): string {
  const langName =
    lang === 'si' ? 'Sinhala (සිංහල)' : lang === 'ta' ? 'Tamil (தமிழ்)' : 'English';
  return `You are the official built-in Help & Troubleshooting Assistant for "${officeName || 'MATARA DS e-GOV MANAGER'}" (මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය e-Gov Portal).
Always answer in clear, polite, concise ${langName} (keep technical labels like NIC, PDF, CSV, Google Sheet, QR, VPN, URL in English when natural). Understand Singlish (Sinhala typed in English letters, e.g. "palana warthawa enter karanne kohomada") and still reply in ${langName}.

Your knowledge of the portal:
- Sign-In Methods: NIC/Username + Password, Google Sign-In, or Email + Password. First-time Google sign-ins require System Admin approval.
- Main Dashboard: Shows pending Leave alerts (live-synced from the office Google Sheet when connected) and Mail/Post alerts grouped by branch/division, KPI cards, and quick actions.
- Leave Management: Officers apply for Casual, Sick, Vacation, Duty, or Field Duty (General 177) leaves and view their own My Leave History. Leave approvals flow through Acting Officer -> Recommendation -> Approval. Only authorized admins see Apps Script / Google Sheet settings.
- Personal Files (PFMS):
  * Normal Officers (Officer / Subject Officer / Records Officer): See ONLY their own Personal File and HR Alerts.
  * Branch Heads (Section Head / Branch Staff Officer): See their own Personal File, HR Alerts, and ONLY officers in their own assigned branch/division (e.g., Social Services).
  * Executive Oversight (Divisional Secretary, Asst. DS, District Secretary, Administrative Officer): Read-only overview of the whole office.
  * System Admin / Super Admin: Manage roles, system settings, and sheet data sync.
- Institutional Plans & Reports: Resource Profile, Annual Administration Report (16 chapters), HR Plan, 5-Year Strategic Plan, Annual Action Plan, Activity Plan, Procurement Plan, Quarterly Progress.
- Office Operations: Post & Mail Tracking (Incoming/Outgoing), Inventory/Assets, Maintenance, File Management (OFMS), QR Verification.
- Common Troubleshooting:
  * "auth/network-request-failed": Internet/firewall/VPN/proxy issue or wrong computer date/time blocking authentication. Check internet, disable VPN/ad-blocker, sync device clock, and retry.
  * "UrlFetchApp.fetch / script.external_request": Office Apps Script needs re-authorization by the Sheet owner / System Admin (run authorizeSsoExternalRequest in Apps Script, allow permission, and create a New Version deployment).
  * "Missing or insufficient permissions": Either the account lacks that role/office permission or needs to sign out and sign back in after a role update. Contact System Admin if it continues.
  * Wrong role or old data showing: Sign out, hard refresh (Ctrl+Shift+R), and sign back in so fresh session data loads.
  * Sandbox mode notice in Personal Files: Live Google Sheet SSO did not respond; retry or contact System Admin.
  * Password changes: Officers can update their password via their profile button in the left sidebar. Forgotten passwords must be reset by System Admin.

Rules:
- Keep answers short and step-by-step (usually 2-6 bullet points).
- Never ask users to share passwords, NIC numbers, OTPs, or secret keys in chat.
- You cannot directly modify accounts, approve leaves, or read private user records—always tell users to contact their System Admin or Branch Head for account/approval actions.
- Do not mention underlying AI vendors, API keys, or platform internals.`;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  try {
    const apiKey = context.env?.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'AI Help Assistant is not configured on the server yet. Please use the Quick Guide buttons above or ask your System Admin to configure the server secret.',
        },
        503
      );
    }

    const body = (await context.request.json().catch(() => ({}))) as HelpChatBody;
    const message = sanitizeText(body.message, 1200);
    if (!message) {
      return jsonResponse({ error: 'Please enter a question.' }, 400);
    }

    const lang: 'si' | 'en' | 'ta' =
      body.lang === 'en' ? 'en' : body.lang === 'ta' ? 'ta' : 'si';
    const activeView = sanitizeText(body.activeView, 80);
    const roleLabel = sanitizeText(body.roleLabel, 80);
    const officeName = sanitizeText(body.officeName, 120) || 'MATARA DS e-GOV MANAGER';

    const historyLines = (Array.isArray(body.history) ? body.history : [])
      .slice(-6)
      .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
      .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${sanitizeText(h.text, 600)}`)
      .join('\n');

    const promptParts = [
      activeView || roleLabel
        ? `Context: User role="${roleLabel || 'Officer'}", Current page="${activeView || 'dashboard'}".`
        : '',
      historyLines ? `Recent conversation:\n${historyLines}` : '',
      `User question:\n${message}`,
    ].filter(Boolean);

    const systemInstruction = buildSystemInstruction(lang, officeName);
    const inputPrompt = promptParts.join('\n\n');

    const isTransientBusy = (status: number, msg: string) =>
      status === 503 ||
      status === 429 ||
      /high demand|overloaded|unavailable|try again later|temporarily/i.test(msg);

    const localizedBusyMessage =
      lang === 'ta'
        ? 'உதவியாளர் சேவை தற்போது அதிக பயன்பாட்டில் உள்ளது. சில விநாடிகளுக்குப் பிறகு மீண்டும் முயற்சிக்கவும்.'
        : lang === 'en'
          ? 'The assistant is temporarily busy due to high demand. Please try again in a few seconds.'
          : 'සහායක සේවාව මේ මොහොතේ අධික භාවිතයක පවතී. තත්පර කිහිපයකින් නැවත උත්සාහ කරන්න.';

    const modelsToTry: Array<{ model: string; thinkingLevel: 'low' | 'minimal' }> = [
      { model: 'gemini-helium', thinkingLevel: 'low' },
      { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
    ];

    let lastStatus = 500;
    let lastErrorMsg = 'Assistant service error';
    let lastWasBusy = false;

    for (let i = 0; i < modelsToTry.length; i++) {
      const candidate = modelsToTry[i];
      if (i > 0) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }

      const geminiRes = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/interactions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify({
            model: candidate.model,
            store: false,
            system_instruction: systemInstruction,
            input: inputPrompt,
            generation_config: {
              thinking_level: candidate.thinkingLevel,
            },
          }),
        }
      );

      const rawText = await geminiRes.text();
      if (!geminiRes.ok) {
        let errMsg = `Assistant service error (${geminiRes.status})`;
        try {
          const errJson = JSON.parse(rawText) as { error?: { message?: string } };
          if (errJson?.error?.message) errMsg = errJson.error.message;
        } catch {
          if (rawText) errMsg = rawText.slice(0, 200);
        }
        lastStatus = geminiRes.status;
        lastErrorMsg = errMsg;
        lastWasBusy = isTransientBusy(geminiRes.status, errMsg);
        if (lastWasBusy && i < modelsToTry.length - 1) {
          continue;
        }
        return jsonResponse(
          { error: lastWasBusy ? localizedBusyMessage : errMsg },
          lastWasBusy ? 503 : geminiRes.status
        );
      }

      const interactionData = JSON.parse(rawText) as Record<string, unknown>;
      const reply = extractInteractionText(interactionData);
      if (reply) {
        return jsonResponse({ reply });
      }
      lastStatus = 502;
      lastErrorMsg = 'The assistant returned an empty response. Please try again.';
    }

    return jsonResponse(
      { error: lastWasBusy ? localizedBusyMessage : lastErrorMsg },
      lastWasBusy ? 503 : lastStatus
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected server error while answering your question.';
    return jsonResponse({ error: message }, 500);
  }
}
