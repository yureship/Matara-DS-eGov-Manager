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
      const rowCount = Math.min(12, Math.max(2, Number(body.rowCount) || 5));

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
