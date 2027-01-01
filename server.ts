import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type PlanColumnInput = {
  key: string;
  label: string;
  fieldType?: string;
};

type GeneratePlanBody = {
  moduleId?: string;
  moduleTitle?: string;
  planYear?: string;
  periodScope?: 'ANNUAL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';
  divisionName?: string;
  officerName?: string;
  officerDesignation?: string;
  promptDetails?: string;
  rowCount?: number;
  columns?: PlanColumnInput[];
  upstreamSummary?: string;
};

type GeneratedPlanPayload = {
  summarySi: string;
  rows: Array<{
    titleOrItem: string;
    subCategory?: string;
    periodScope?: 'ANNUAL' | 'Q1' | 'Q2' | 'Q3' | 'Q4';
    fieldEntries: Array<{ key: string; value: string }>;
  }>;
};

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function getModuleGuidance(moduleId: string): string {
  switch (moduleId) {
    case 'hr_plan_cadre':
      return 'Generate Human Resource Cadre & Vacancy rows for a Sri Lankan Divisional Secretariat. Include post title, approved cadre, existing count, vacancies, and action plan in Sinhala.';
    case 'hr_plan_3d_gap':
      return 'Generate Human Resource Competency & 3D Gap Analysis rows (Data, Digital, Development skills gap and training needs) for DS officers in Sinhala.';
    case 'hr_plan_priority':
      return 'Generate HR Priority & Training Action rows aligned with officer designations, cadre shortages, and institutional service delivery in Sinhala.';
    case 'strategic_plan':
      return 'Generate a 5-Year Strategic Plan aligning HR/Resource capabilities to strategic thrusts, baseline, multi-year KPI targets, and expected community outcomes in Sinhala.';
    case 'action_plan':
      return 'Generate an Annual Action Plan aligned with the Strategic Plan. Break down activities with realistic Q1, Q2, Q3, Q4 physical targets, LKR budget estimates, responsible officers, and KPIs in Sinhala.';
    case 'activity_plan':
      return 'Generate an Operational Activity Plan (Monthly / Field Program Schedule) derived from the Annual Action Plan. Include month/quarter, GN division/venue, beneficiary target, LKR cost, and completion status in Sinhala.';
    case 'procurement_plan':
      return 'Generate an Annual Procurement Plan consolidating goods, works, and services needed for the Action & Activity Plans. Use Sri Lankan Government Procurement methods (Shopping, NCB, Direct Contracting), estimated LKR cost, bid dates, and funding sources in Sinhala.';
    default:
      return 'Generate structured Sri Lankan Divisional Secretariat governance plan rows in Sinhala.';
  }
}

// Dedicated module-scope v1beta client for Gemini TTS (speech_metadata & speech_config require v1beta).
let cachedAudioAi: GoogleGenAI | null = null;
let cachedAudioAiKey = '';
function getAudioAiClient(apiKey: string): GoogleGenAI {
  if (!cachedAudioAi || cachedAudioAiKey !== apiKey) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAiKey = apiKey;
  }
  return cachedAudioAi;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'matara-ds-egov-manager',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    });
  });

  app.post('/api/ai/generate-plan', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in AI Studio Secrets or environment variables to enable AI plan generation.',
        });
      }

      const body = (req.body || {}) as GeneratePlanBody;
      const moduleId = sanitizeText(body.moduleId, 40) || 'action_plan';
      const moduleTitle = sanitizeText(body.moduleTitle, 140) || moduleId;
      const planYear = sanitizeText(body.planYear, 16) || String(new Date().getFullYear());
      const periodScope =
        body.periodScope === 'Q1' ||
        body.periodScope === 'Q2' ||
        body.periodScope === 'Q3' ||
        body.periodScope === 'Q4'
          ? body.periodScope
          : 'ANNUAL';
      const divisionName =
        sanitizeText(body.divisionName, 120) || 'සංවර්ධන අංශය (Development Division)';
      const officerName = sanitizeText(body.officerName, 120) || 'Officer';
      const officerDesignation =
        sanitizeText(body.officerDesignation, 120) || 'Development Officer';
      const promptDetails = sanitizeText(body.promptDetails, 2500);
      const upstreamSummary = sanitizeText(body.upstreamSummary, 6000);
      const rowCount = Math.min(20, Math.max(2, Number(body.rowCount) || 5));

      const columns: PlanColumnInput[] = Array.isArray(body.columns)
        ? body.columns
            .slice(0, 20)
            .map((c) => ({
              key: sanitizeText(c.key, 60),
              label: sanitizeText(c.label, 120),
              fieldType: sanitizeText(c.fieldType, 20) || 'text',
            }))
            .filter((c) => c.key.length > 0 && c.label.length > 0)
        : [];

      const columnSpecs = columns
        .map((c) => `- key: "${c.key}" | label: "${c.label}" | type: ${c.fieldType}`)
        .join('\n');

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = `You are a senior Sri Lankan Public Administration & Divisional Secretariat Planning Specialist for Matara Four Gravets Divisional Secretariat (මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය).
Your task is to generate practical, realistic, audit-ready Sri Lankan government planning entries in clean Sinhala (with English administrative acronyms like NCB, KPI, LKR, GN, Q1-Q4 where standard).
Follow the Divisional Secretariat planning cascade strictly:
1. HR Plan & Resource Profile -> informs staff capacity, cadre gaps, training needs, and division strength.
2. 5-Year Strategic Plan -> translates institutional capacity into strategic goals and KPIs.
3. Annual Action Plan -> breaks strategic goals into yearly and quarterly (Q1, Q2, Q3, Q4) deliverables and LKR budgets.
4. Activity Plan -> schedules concrete monthly/field execution tasks, venues/GN divisions, and participants.
5. Procurement Plan -> derives required goods, works, and services using Sri Lanka National Procurement Guidelines.
For every row, populate "titleOrItem" and return "fieldEntries" matching ONLY the requested column keys accurately.`;

      const userPrompt = [
        `Target Plan Module: ${moduleTitle} (${moduleId})`,
        `Module Guidance: ${getModuleGuidance(moduleId)}`,
        `Plan Year: ${planYear}`,
        `Target Reporting Period: ${periodScope === 'ANNUAL' ? 'Annual (වාර්ෂික)' : `Quarter ${periodScope} (කාර්තු ${periodScope})`}`,
        `Division / Branch: ${divisionName}`,
        `Requesting Officer: ${officerName} (${officerDesignation})`,
        `Requested Number of Draft Rows: ${rowCount}`,
        promptDetails
          ? `Officer Provided Context / Specific Priorities:\n${promptDetails}`
          : `Officer Provided Context: Generate realistic core items tailored specifically to "${officerDesignation}" in "${divisionName}".`,
        upstreamSummary
          ? `Upstream Plans & Live Division Data (MUST align and cascade directly from these existing records):\n${upstreamSummary}`
          : 'Upstream Plans: None supplied; align directly with officer designation, branch mandate, and Sri Lankan DS standards.',
        columns.length > 0
          ? `Required Output Column Keys (each row's fieldEntries MUST use these exact keys):\n${columnSpecs}`
          : 'Include standard structured fields appropriate for this plan.',
      ].join('\n\n');

      const responseSchema = {
        type: 'object',
        properties: {
          summarySi: {
            type: 'string',
            description: 'Short Sinhala summary (1-2 sentences) explaining how this plan aligns with the cascade and officer role.',
          },
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                titleOrItem: {
                  type: 'string',
                  description: 'Primary concise Sinhala title/item name for this row.',
                },
                subCategory: {
                  type: 'string',
                  description: 'Optional category label such as Goods, Works, Services, or Thrust area.',
                },
                periodScope: {
                  type: 'string',
                  enum: ['ANNUAL', 'Q1', 'Q2', 'Q3', 'Q4'],
                },
                fieldEntries: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      key: { type: 'string' },
                      value: { type: 'string' },
                    },
                    required: ['key', 'value'],
                  },
                },
              },
              required: ['titleOrItem', 'fieldEntries'],
            },
          },
        },
        required: ['summarySi', 'rows'],
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: systemInstruction,
        input: userPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        },
        generation_config: {
          thinking_level: 'medium',
        },
      });

      const textOut = interaction.output_text ?? '';

      if (!textOut) {
        return res.status(502).json({
          error: 'Gemini returned an empty response. Please try again with more details.',
        });
      }

      let parsed: GeneratedPlanPayload;
      try {
        parsed = JSON.parse(textOut) as GeneratedPlanPayload;
      } catch {
        return res.status(502).json({
          error: 'Failed to parse structured JSON from Gemini output.',
        });
      }

      const normalizedRows = (Array.isArray(parsed.rows) ? parsed.rows : []).map((row) => {
        const fields: Record<string, string> = {};
        if (Array.isArray(row.fieldEntries)) {
          for (const entry of row.fieldEntries) {
            if (entry && typeof entry.key === 'string' && entry.key.trim()) {
              fields[entry.key.trim()] = sanitizeText(entry.value ?? '', 1000);
            }
          }
        }
        for (const col of columns) {
          if (fields[col.key] === undefined) {
            fields[col.key] = '';
          }
        }
        const rowScope =
          row.periodScope === 'Q1' ||
          row.periodScope === 'Q2' ||
          row.periodScope === 'Q3' ||
          row.periodScope === 'Q4' ||
          row.periodScope === 'ANNUAL'
            ? row.periodScope
            : periodScope;
        return {
          titleOrItem: sanitizeText(row.titleOrItem, 200) || 'AI Draft Entry',
          subCategory: sanitizeText(row.subCategory, 48),
          periodScope: rowScope,
          fields,
        };
      });

      return res.json({
        summarySi: sanitizeText(parsed.summarySi, 600),
        rows: normalizedRows,
      });
    } catch (err) {
      console.error('[AI Generate Plan Error]', err);
      const message =
        err instanceof Error ? err.message : 'Unexpected server error while generating plan.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/help-chat', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return res.status(503).json({
          error:
            'AI Help Assistant is not configured on the server yet. Please use the Quick Guide buttons above or ask your System Admin.',
        });
      }

      const body = (req.body || {}) as {
        message?: string;
        lang?: 'si' | 'en' | 'ta';
        mode?: 'staff' | 'citizen';
        activeView?: string;
        roleLabel?: string;
        officeName?: string;
        history?: Array<{ role?: 'user' | 'assistant'; text?: string }>;
      };

      const message = sanitizeText(body.message, 1200);
      if (!message) {
        return res.status(400).json({ error: 'Please enter a question.' });
      }

      const lang: 'si' | 'en' | 'ta' =
        body.lang === 'en' ? 'en' : body.lang === 'ta' ? 'ta' : 'si';
      const mode: 'staff' | 'citizen' = body.mode === 'citizen' ? 'citizen' : 'staff';
      const langName =
        lang === 'si' ? 'Sinhala (සිංහල)' : lang === 'ta' ? 'Tamil (தமிழ்)' : 'English';
      const activeView = sanitizeText(body.activeView, 80);
      const roleLabel = sanitizeText(body.roleLabel, 80);
      const officeName = sanitizeText(body.officeName, 120) || 'MATARA DS e-GOV MANAGER';

      const systemInstruction =
        mode === 'citizen'
          ? `You are the official Public Citizen Services Assistant for "${officeName}" (මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය — Kotuwa, Matara).
Always answer in clear, polite, friendly, concise ${langName}. Keep names like GovPay, QR, NIC, WhatsApp, IAU, CIABOC 1954 in English when natural. Understand Singlish and reply in ${langName}.

Public services available WITHOUT login via the Public Citizen e-Service Portal:
1. Online Service Application (මාර්ගගත සේවා අයදුම්පත):
   - Permits, Licenses & Business Registration -> 02. Administration Branch (පාලන අංශය).
   - Disability, Elderly & Social Welfare -> 09. Social Services Branch (සමාජ සේවා අංශය).
   - Certificates -> 04. Registrar Branch (රෙජිස්ට්‍රාර් අංශය).
   - Land matters -> 06. Lands Branch (ඉඩම් අංශය).
   - Pensions -> 10. Pensions Branch (විශ්‍රාම වැටුප් අංශය — Staff Officer: Accountant).
   - After submitting, citizens receive a Reference Code & QR receipt to track progress.
2. Status Tracking & QR Verification (තත්ත්වය / QR පරීක්ෂාව): Track with your MDS-... Reference Code.
3. Online Appointments (මාර්ගගත හමුවීම්): All 10 branches selectable separately (01. Establishments, 02. Administration, 03. Accounts, 04. Registrar, 05. Samurdhi, 06. Lands, 07. Development, 08. Grama Niladhari, 09. Social Services, 10. Pensions). Citizens receive SMS/WhatsApp/Phone updates on approvals, cancellations, or rescheduling.
4. GovPay Online Payments: https://govpay.lk (official digital payment gateway). Keep your receipt/reference number.
5. Internal Affairs Unit — IAU (අභ්‍යන්තර කටයුතු ඒකකය / Confidential Complaints):
   - Phone / WhatsApp: 0703734663 · Email: iau.divsmatara@gmail.com · Location: Kotuwa, Matara · CIABOC Hotline: 1954
   - Official QR Form: https://iaum.presidentsoffice.gov.lk/complaints/qr-form/F84ET
6. Accessibility: W3C / WCAG 2.1 AA toolbar in the top bar (Text Size, High Contrast, Underline Links, Reduce Motion, Read Aloud).

Rules:
- Keep answers short and clear (2-5 bullet points).
- Do NOT reveal internal staff/admin login procedures or officer-only data.
- Never ask citizens for passwords, full NIC numbers, OTPs, or card details.
- Do not mention AI vendors, API keys, or platform internals.`
          : `You are the official built-in Help & Troubleshooting Assistant for "${officeName}" (මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය e-Gov Portal).
Always answer in clear, polite, concise ${langName} (keep technical labels like NIC, PDF, CSV, Google Sheet, QR, VPN, URL in English when natural). Understand Singlish (Sinhala typed in English letters, e.g. "palana warthawa enter karanne kohomada") and still reply in ${langName}.

Your knowledge of the portal:
- Sign-In Methods: NIC/Username + Password, Google Sign-In, or Email + Password. First-time Google sign-ins require System Admin approval.
- 10 Main Branches: 01. Establishments (B01), 02. Administration (B02), 03. Accounts (B03), 04. Registrar (B04), 05. Samurdhi (B05), 06. Lands (B06), 07. Development (B07), 08. Grama Niladhari (B08), 09. Social Services (SOCIAL), 10. Pensions (B09 — Staff Officer: Accountant).
- Main Dashboard: Shows pending Leave alerts and Mail/Post alerts grouped by branch/division, KPI cards, and quick actions.
- Leave Management: Officers apply for Casual, Sick, Vacation, Duty, or Field Duty (General 177) leaves and view their own My Leave History. Leave approvals flow through Acting Officer -> Recommendation -> Approval. Supports all 10 branches including Pensions.
- Personal Files (PFMS):
  * Normal Officers: See ONLY their own Personal File and HR Alerts.
  * Branch Heads: See their own Personal File, HR Alerts, and ONLY officers in their own assigned branch/division (all 10 branches).
  * Executive Oversight (DS, Asst. DS, District Secretary, AO): Read-only overview of the whole office.
  * System Admin / Super Admin: Manage roles, system settings, and sheet data sync.
- Public Citizen Services & DTU: Online Applications, Tracking/QR Verify, 10-Branch Appointments with 1-click SMS/WhatsApp/Call updates, GovPay & LankaQR Hub, Public IAU tab, W3C Accessibility.
- Institutional Plans & Reports: Resource Profile, Annual Administration Report (16 chapters), HR Plan, 5-Year Strategic Plan, Annual Action Plan, Activity Plan, Procurement Plan, Quarterly Progress.
- Office Operations: Post & Mail Tracking, Inventory/Assets, Maintenance, File Management (OFMS), QR Verification.
- Common Troubleshooting:
  * "auth/network-request-failed": Internet/firewall/VPN/proxy issue or wrong computer date/time blocking authentication.
  * "UrlFetchApp.fetch / script.external_request": Office Apps Script needs re-authorization by Sheet owner / System Admin.
  * "Missing or insufficient permissions": Sign out, Ctrl+Shift+R, and sign back in; contact System Admin if it persists.
  * Password changes: Officers update passwords via their profile button in the left sidebar.

Rules:
- Keep answers short and step-by-step (2-6 bullet points).
- Never ask users to share passwords, NIC numbers, OTPs, or secret keys in chat.
- You cannot directly modify accounts, approve leaves, or read private user records.
- Do not mention underlying AI vendors, API keys, or platform internals.`;

      const historyLines = (Array.isArray(body.history) ? body.history : [])
        .slice(-6)
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
        .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${sanitizeText(h.text, 600)}`)
        .join('\n');

      const userPrompt = [
        mode === 'citizen'
          ? `Context: Public Citizen Assistant, Page="${activeView || 'login'}".`
          : activeView || roleLabel
            ? `Context: User role="${roleLabel || 'Officer'}", Current page="${activeView || 'dashboard'}".`
            : '',
        historyLines ? `Recent conversation:\n${historyLines}` : '',
        `User question:\n${message}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const isTransientBusy = (err: unknown): boolean => {
        const status =
          typeof (err as { status?: number })?.status === 'number'
            ? (err as { status?: number }).status
            : 0;
        const msg = err instanceof Error ? err.message : String(err || '');
        return (
          status === 503 ||
          status === 429 ||
          /high demand|overloaded|unavailable|try again later|temporarily|503|429/i.test(msg)
        );
      };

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

      let lastErr: unknown = null;
      for (let i = 0; i < modelsToTry.length; i++) {
        const candidate = modelsToTry[i];
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
        try {
          const interaction = await ai.interactions.create({
            model: candidate.model,
            store: false,
            system_instruction: systemInstruction,
            input: userPrompt,
            generation_config: {
              thinking_level: candidate.thinkingLevel,
            },
          });

          const reply = interaction.output_text?.trim() || '';
          if (reply) {
            return res.json({ reply });
          }
          lastErr = new Error('The assistant returned an empty response. Please try again.');
        } catch (modelErr) {
          lastErr = modelErr;
          if (isTransientBusy(modelErr) && i < modelsToTry.length - 1) {
            continue;
          }
          throw modelErr;
        }
      }

      if (lastErr) throw lastErr;
      return res.status(502).json({
        error: 'The assistant returned an empty response. Please try again.',
      });
    } catch (err) {
      console.error('[AI Help Chat Error]', err);
      const errMsg = err instanceof Error ? err.message : String(err || '');
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status?: number }).status
          : 0;
      const busy =
        status === 503 ||
        status === 429 ||
        /high demand|overloaded|unavailable|try again later|temporarily|503|429/i.test(errMsg);
      const lang: 'si' | 'en' | 'ta' =
        (req.body as { lang?: string } | undefined)?.lang === 'en'
          ? 'en'
          : (req.body as { lang?: string } | undefined)?.lang === 'ta'
            ? 'ta'
            : 'si';
      if (busy) {
        const busyText =
          lang === 'ta'
            ? 'உதவியாளர் சேவை தற்போது அதிக பயன்பாட்டில் உள்ளது. சில விநாடிகளுக்குப் பிறகு மீண்டும் முயற்சிக்கவும்.'
            : lang === 'en'
              ? 'The assistant is temporarily busy due to high demand. Please try again in a few seconds.'
              : 'සහායක සේවාව මේ මොහොතේ අධික භාවිතයක පවතී. තත්පර කිහිපයකින් නැවත උත්සාහ කරන්න.';
        return res.status(503).json({ error: busyText });
      }
      return res.status(500).json({
        error: errMsg || 'Unexpected server error while answering your question.',
      });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return res.status(503).json({
          error: 'Text-to-speech service is not configured on the server.',
        });
      }

      const body = (req.body || {}) as {
        text?: string;
        lang?: 'si' | 'en' | 'ta';
      };

      const text = sanitizeText(body.text, 1200);
      if (!text) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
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

      const audioAi = getAudioAiClient(apiKey);
      const speechAttempts: Array<Record<string, string>> = [
        { language: targetLanguage, voice: 'Kore' },
        { voice: 'Kore' },
      ];

      let lastErr: unknown = null;
      for (const speechEntry of speechAttempts) {
        try {
          const interaction = await audioAi.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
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
            store: false,
          });

          const audio = interaction.output_audio;
          if (audio?.data) {
            return res.json({
              audioBase64: audio.data,
              mimeType: audio.mime_type || 'audio/wav',
              language: targetLanguage,
            });
          }
          lastErr = new Error('Empty audio returned by TTS model.');
        } catch (attemptErr) {
          lastErr = attemptErr;
          const status =
            typeof (attemptErr as { status?: number })?.status === 'number'
              ? (attemptErr as { status?: number }).status
              : 0;
          if (status === 400 && 'language' in speechEntry) {
            continue;
          }
          throw attemptErr;
        }
      }

      if (lastErr) throw lastErr;
      return res.status(502).json({ error: 'Unable to generate speech audio.' });
    } catch (err) {
      console.error('[AI TTS Error]', err);
      const errMsg = err instanceof Error ? err.message : String(err || '');
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status?: number }).status
          : 0;
      const busy =
        status === 503 ||
        status === 429 ||
        /high demand|overloaded|unavailable|try again later|temporarily|503|429/i.test(errMsg);
      return res.status(busy ? 503 : 500).json({
        error: busy
          ? 'Voice service is busy right now. Please try again in a few seconds.'
          : errMsg || 'Unexpected server error during text-to-speech.',
      });
    }
  });

  app.post('/api/ai/transcribe', express.json({ limit: '10mb' }), async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return res.status(503).json({
          error: 'Voice transcription service is not configured on the server.',
        });
      }

      const body = (req.body || {}) as {
        audioBase64?: string;
        mimeType?: string;
        speechLang?: 'si-LK' | 'en-US' | 'ta-LK';
      };

      const rawBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const cleanBase64 = rawBase64.replace(/^data:audio\/[a-zA-Z0-9.+-]+;base64,/, '');
      if (!cleanBase64 || cleanBase64.length < 32) {
        return res.status(400).json({ error: 'Audio recording payload is required.' });
      }
      if (cleanBase64.length > 9_000_000) {
        return res.status(413).json({ error: 'Audio clip is too large. Please keep recordings short.' });
      }

      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const allowedMime = /^audio\/(webm|ogg|mp4|mpeg|mp3|wav|aac|flac)(;.*)?$/.test(rawMime)
        ? rawMime.split(';')[0]
        : 'audio/webm';

      const speechLang =
        body.speechLang === 'en-US' || body.speechLang === 'ta-LK' ? body.speechLang : 'si-LK';
      const langHint =
        speechLang === 'si-LK'
          ? 'Sinhala (Sri Lanka, Unicode Sinhala script; keep English official codes, numbers, and proper nouns intact if spoken)'
          : speechLang === 'ta-LK'
            ? 'Tamil (Sri Lanka, Unicode Tamil script; keep English official codes and numbers intact if spoken)'
            : 'English';

      const audioAi = getAudioAiClient(apiKey);
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanBase64,
            mime_type: allowedMime,
          },
          {
            type: 'text',
            text:
              `Transcribe this spoken dictation accurately into ${langHint}. ` +
              'Return ONLY the transcribed text ready to type into a form field, with no commentary, quotes, or timestamps. ' +
              'If no clear speech is audible, return an empty string.',
          },
        ],
        store: false,
      });

      const text = (interaction.output_text || '').trim();
      return res.json({ text, language: speechLang });
    } catch (err) {
      console.error('[AI Transcribe Error]', err);
      const errMsg = err instanceof Error ? err.message : String(err || '');
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status?: number }).status
          : 0;
      const busy =
        status === 503 ||
        status === 429 ||
        /high demand|overloaded|unavailable|try again later|temporarily|503|429/i.test(errMsg);
      return res.status(busy ? 503 : 500).json({
        error: busy
          ? 'Voice transcription service is busy right now. Please try again.'
          : errMsg || 'Unexpected server error during audio transcription.',
      });
    }
  });

  app.post('/api/post-mail/scan', express.json({ limit: '16mb' }), async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return res.status(503).json({
          error:
            'AI letter scanning is not configured on the server (GEMINI_API_KEY missing). You can still upload the scan and fill the form manually.',
        });
      }

      const body = (req.body || {}) as {
        fileBase64?: string;
        mimeType?: string;
        directionHint?: 'inward' | 'inward_internal' | 'outward';
        officeName?: string;
      };

      const rawBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';
      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '');
      const mimeType = sanitizeText(body.mimeType, 80).toLowerCase() || 'image/jpeg';

      if (!cleanBase64 || cleanBase64.length < 32) {
        return res.status(400).json({ error: 'Scanned letter file data is missing or empty.' });
      }
      if (cleanBase64.length > 14 * 1024 * 1024) {
        return res.status(413).json({ error: 'Scanned file is too large for OCR (max ~10MB).' });
      }

      const allowedMime = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'application/pdf',
      ];
      if (!allowedMime.includes(mimeType)) {
        return res.status(400).json({
          error: 'Unsupported file type. Upload JPG, PNG, WEBP, or PDF.',
        });
      }

      const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
      const isPdf = normalizedMime === 'application/pdf';
      const directionHint =
        body.directionHint === 'outward'
          ? 'outward'
          : body.directionHint === 'inward_internal'
            ? 'inward_internal'
            : 'inward';
      const officeName =
        sanitizeText(body.officeName, 140) ||
        'Matara Four Gravets Divisional Secretariat (මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය)';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const scanPrompt = `You are a Sri Lankan Divisional Secretariat Registry & Post Room OCR Specialist for "${officeName}".
Carefully read the attached scanned ${isPdf ? 'PDF document' : 'letter image'} (which may be in Sinhala, Tamil, English, or mixed languages, printed or handwritten).
Register Hint from officer: "${directionHint}" ("inward" = received from outside, "inward_internal" = internal memo, "outward" = letter being sent out by this office).

Extract the following structured fields accurately:
1. detectedDirection: "inward", "inward_internal", or "outward" (respect hint if clear, or detect if letterhead is FROM this DS office to an external recipient => outward).
2. subject: Concise, accurate subject line of the letter in the primary language of the letter (max 160 chars).
3. senderOrRecipient: If inward/internal, the SENDER person/institution/Ministry/Dept. If outward, the RECIPIENT person/institution/address.
4. externalRefNo: Any "My No." / "මගේ අංකය" / "Reference No." printed on the letter (leave "" if none).
5. letterDate: Date printed on the letter converted strictly to YYYY-MM-DD format (e.g. "2026-12-29"), or "" if illegible.
6. letterType: Best match from ["Official", "Public / Citizen", "Circular", "RTI Request", "Memo", "Audit / Legal"].
7. priority: Best match from ["Normal", "Urgent", "Top Urgent", "Confidential"] (check stamps like URGENT/හදිසි/TOP URGENT/අති හදිසි/CONFIDENTIAL/රහසිගත).
8. deliveryMode: Best match from ["Post", "Email", "Fax", "Registered Post", "By Hand", "Courier"] (default "Post" if unclear).
9. recommendedBranchKey: Route to the most relevant DS branch from:
   - B01: Establishments (staff appointments, transfers, discipline, leave, personal files)
   - B02: Administration (vehicles, buildings, inventory, office ops, permits, general admin)
   - B03: Accounts (vouchers, payments, budgets, salaries, procurement bills, maintenance payments)
   - B04: Registrar (birth/marriage/death certificates, citizenship, NIC/civil registration)
   - B05: Samurdhi (Samurdhi/Aswesuma subsidies, livelihood grants)
   - B06: Lands (land grants, permits, encroachment, survey, LDO)
   - B07: Development (development projects, nutrition, preschool, women/child, vocational)
   - B08: Grama Niladhari (GN divisions, GN admin, village certificates)
   - SOCIAL: Social Services (disability, elderly 70+, kidney/cancer aid, medical destitute, voluntary orgs)
   - B10: Pensions (pensions, W&OP, Agrahara retirement)
10. summaryRemarks: Brief 1-2 sentence action summary in the letter's main language (Sinhala preferred if mixed, max 350 chars).`;

      const scanSchema = {
        type: 'object',
        properties: {
          detectedDirection: {
            type: 'string',
            enum: ['inward', 'inward_internal', 'outward'],
          },
          subject: { type: 'string' },
          senderOrRecipient: { type: 'string' },
          externalRefNo: { type: 'string' },
          letterDate: { type: 'string' },
          letterType: {
            type: 'string',
            enum: ['Official', 'Public / Citizen', 'Circular', 'RTI Request', 'Memo', 'Audit / Legal'],
          },
          priority: {
            type: 'string',
            enum: ['Normal', 'Urgent', 'Top Urgent', 'Confidential'],
          },
          deliveryMode: {
            type: 'string',
            enum: ['Post', 'Email', 'Fax', 'Registered Post', 'By Hand', 'Courier'],
          },
          recommendedBranchKey: {
            type: 'string',
            enum: ['B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'SOCIAL', 'B10'],
          },
          summaryRemarks: { type: 'string' },
        },
        required: [
          'detectedDirection',
          'subject',
          'senderOrRecipient',
          'letterType',
          'priority',
          'deliveryMode',
          'recommendedBranchKey',
          'summaryRemarks',
        ],
      };

      const mediaBlock = isPdf
        ? {
            type: 'document' as const,
            mime_type: 'application/pdf',
            data: cleanBase64,
          }
        : {
            type: 'image' as const,
            mime_type: normalizedMime,
            data: cleanBase64,
          };

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        input: [
          mediaBlock,
          {
            type: 'text',
            text: scanPrompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: scanSchema,
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const rawOut = interaction.output_text?.trim() || '';
      if (!rawOut) {
        return res.status(502).json({ error: 'OCR returned an empty response. Please try a clearer image.' });
      }

      const parsed = JSON.parse(rawOut) as Record<string, string>;
      const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.letterDate || '').trim())
        ? String(parsed.letterDate).trim()
        : '';

      return res.json({
        detectedDirection:
          parsed.detectedDirection === 'outward' || parsed.detectedDirection === 'inward_internal'
            ? parsed.detectedDirection
            : 'inward',
        subject: sanitizeText(parsed.subject, 180),
        senderOrRecipient: sanitizeText(parsed.senderOrRecipient, 180),
        externalRefNo: sanitizeText(parsed.externalRefNo, 80),
        letterDate: isoDate,
        letterType: sanitizeText(parsed.letterType, 40) || 'Official',
        priority: sanitizeText(parsed.priority, 30) || 'Normal',
        deliveryMode: sanitizeText(parsed.deliveryMode, 30) || 'Post',
        recommendedBranchKey: sanitizeText(parsed.recommendedBranchKey, 16) || 'B02',
        summaryRemarks: sanitizeText(parsed.summaryRemarks, 450),
      });
    } catch (err) {
      console.error('[Post Mail Scan Error]', err);
      const message = err instanceof Error ? err.message : 'Failed to scan correspondence.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/diary/parse-advance-pdf', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
      }

      const body = (req.body || {}) as {
        extractedText?: string;
        monthKey?: string;
        defaultLocation?: string;
      };
      const extractedText = sanitizeText(body.extractedText, 35000);
      const monthKey = sanitizeText(body.monthKey, 10) || new Date().toISOString().slice(0, 7);
      const defaultLocation = sanitizeText(body.defaultLocation, 140) || 'Matara Divisional Secretariat';

      if (!extractedText) {
        return res.status(400).json({ error: 'No PDF text supplied for parsing.' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const schema = {
        type: 'object',
        properties: {
          rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                date: { type: 'string', description: 'ISO YYYY-MM-DD inside the month or best matching date' },
                plannedDuty: { type: 'string', description: 'Planned work or field duty description' },
                plannedLocation: { type: 'string', description: 'GN Division / venue / site' },
                estimatedKm: { type: 'number', description: 'Estimated distance in KM (0 if not mentioned)' },
              },
              required: ['date', 'plannedDuty', 'plannedLocation', 'estimatedKm'],
            },
          },
        },
        required: ['rows'],
      };

      const prompt = [
        `Extract the Monthly Advance Program schedule rows for month ${monthKey} from the following extracted PDF text.`,
        `Default location if missing: "${defaultLocation}".`,
        `Convert any dates (e.g. DD/MM/YYYY, YYYY.MM.DD, day numbers like 05 or 12th) into YYYY-MM-DD within ${monthKey} where possible.`,
        `Keep original language (Sinhala/English/Tamil) of plannedDuty and plannedLocation. Skip blank or header rows.`,
        `\nExtracted PDF Text:\n${extractedText}`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const out = interaction.output_text?.trim() || '';
      if (!out) {
        return res.status(502).json({ error: 'Empty response from AI parser.' });
      }
      const parsed = JSON.parse(out) as {
        rows?: Array<{
          date?: string;
          plannedDuty?: string;
          plannedLocation?: string;
          estimatedKm?: number;
        }>;
      };
      const rows = (Array.isArray(parsed.rows) ? parsed.rows : [])
        .slice(0, 80)
        .map((r) => ({
          date: /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '').trim())
            ? String(r.date).trim()
            : `${monthKey}-01`,
          plannedDuty: sanitizeText(r.plannedDuty, 240),
          plannedLocation: sanitizeText(r.plannedLocation, 140) || defaultLocation,
          estimatedKm: Math.max(0, Number(r.estimatedKm || 0)),
        }))
        .filter((r) => r.plannedDuty.length > 0);

      return res.json({ rows });
    } catch (err) {
      console.error('[Advance PDF Parse Error]', err);
      const message = err instanceof Error ? err.message : 'Failed to parse advance program PDF.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/MATARA_DS_eGov_Launch_Presentation_SI.pptx', (_req, res) => {
    const publicPath = path.resolve(__dirname, 'public', 'MATARA_DS_eGov_Launch_Presentation_SI.pptx');
    const distFilePath = path.resolve(__dirname, 'dist', 'MATARA_DS_eGov_Launch_Presentation_SI.pptx');
    const targetPath = process.env.NODE_ENV === 'production' ? distFilePath : publicPath;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="MATARA_DS_eGov_Launch_Presentation_SI.pptx"'
    );
    res.sendFile(targetPath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).send('Presentation file not found.');
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
