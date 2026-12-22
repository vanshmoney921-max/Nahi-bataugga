import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const TRANSFORM_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'object',
      properties: {
        overallSummary: { type: 'string', description: 'Comprehensive multi-sentence summary covering ALL selected content faithfully.' },
        mainTopic: { type: 'string', description: 'Concise central title representing the selected notes.' },
        importantHeadings: { type: 'array', items: { type: 'string' } },
        keyConcepts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              term: { type: 'string' },
              definition: { type: 'string' },
              detail: { type: 'string' },
            },
            required: ['term', 'definition'],
          },
        },
        supportingPoints: { type: 'array', items: { type: 'string' } },
        factsAndFigures: { type: 'array', items: { type: 'string' } },
        relationships: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              from: { type: 'string' },
              to: { type: 'string' },
              label: { type: 'string' },
            },
            required: ['from', 'to', 'label'],
          },
        },
        conclusions: { type: 'array', items: { type: 'string' } },
        keyTakeaways: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'overallSummary',
        'mainTopic',
        'importantHeadings',
        'keyConcepts',
        'supportingPoints',
        'factsAndFigures',
        'relationships',
        'conclusions',
        'keyTakeaways',
      ],
    },
    mindMap: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        label: { type: 'string' },
        type: { type: 'string', enum: ['central'] },
        note: { type: 'string' },
        color: { type: 'string' },
        children: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              type: { type: 'string', enum: ['main'] },
              note: { type: 'string' },
              color: { type: 'string' },
              children: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    type: { type: 'string', enum: ['sub', 'detail', 'example', 'related'] },
                    note: { type: 'string' },
                    color: { type: 'string' },
                    children: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          label: { type: 'string' },
                          type: { type: 'string', enum: ['detail', 'example', 'related'] },
                          note: { type: 'string' },
                          color: { type: 'string' },
                        },
                        required: ['id', 'label', 'type'],
                      },
                    },
                  },
                  required: ['id', 'label', 'type'],
                },
              },
            },
            required: ['id', 'label', 'type'],
          },
        },
      },
      required: ['id', 'label', 'type', 'children'],
    },
    chartAnalysis: {
      type: 'object',
      properties: {
        hasNumericData: {
          type: 'boolean',
          description: 'True ONLY if explicit numerical quantities/percentages/metrics appear directly in the selected text.',
        },
        numericEvidence: {
          type: 'string',
          description: 'Quote the numbers found, or state clearly why no numerical data exists.',
        },
        recommendedVisual: {
          type: 'string',
          enum: [
            'mindmap',
            'flowchart',
            'bar',
            'pie',
            'line',
            'concept-map',
            'hierarchical',
            'timeline',
            'comparison',
            'infographic',
          ],
        },
        suggestionReason: { type: 'string' },
        chartTitle: { type: 'string' },
        xAxisLabel: { type: 'string' },
        yAxisLabel: { type: 'string' },
        numericSeries: {
          type: 'array',
          description: 'ONLY populate with REAL numbers explicitly present in the selected text. Empty array if no numeric data exists.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              value: { type: 'number' },
              unit: { type: 'string' },
              sourceNote: { type: 'string' },
            },
            required: ['label', 'value'],
          },
        },
        flowchartSteps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              detail: { type: 'string' },
              kind: { type: 'string', enum: ['start', 'step', 'decision', 'end'] },
            },
            required: ['id', 'title', 'kind'],
          },
        },
        timelineEvents: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              marker: { type: 'string' },
              title: { type: 'string' },
              detail: { type: 'string' },
            },
            required: ['marker', 'title'],
          },
        },
        comparisonRows: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              aspect: { type: 'string' },
              itemA: { type: 'string' },
              itemB: { type: 'string' },
            },
            required: ['aspect', 'itemA', 'itemB'],
          },
        },
        comparisonHeaders: {
          type: 'array',
          items: { type: 'string' },
        },
        infographicBlocks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              number: { type: 'string' },
              heading: { type: 'string' },
              body: { type: 'string' },
            },
            required: ['number', 'heading', 'body'],
          },
        },
      },
      required: [
        'hasNumericData',
        'numericEvidence',
        'recommendedVisual',
        'suggestionReason',
        'chartTitle',
        'numericSeries',
        'flowchartSteps',
        'timelineEvents',
        'comparisonRows',
        'infographicBlocks',
      ],
    },
  },
  required: ['summary', 'mindMap', 'chartAnalysis'],
};

const SYSTEM_INSTRUCTION = `You are Bookit's precision study visualiser and summariser.
CRITICAL ACCURACY RULES:
1. Analyze ONLY the selected text provided by the user. Do NOT invent outside facts, sections, or statistics that are not supported by the selected content.
2. Produce a thorough, readable, well-structured summary preserving every important heading, concept, fact, figure, relationship, conclusion, and takeaway from the selected text.
3. Build a rich, detailed Mind Map tree: central topic -> main branches (3 to 7) -> sub-branches, supporting details, important examples, and related concepts (using unique short IDs like "n1", "n1_1", etc. and harmonious hex colors such as #7C3AED, #6366F1, #9333EA, #0D9488, #D97706, #2563EB, #DB2777).
4. STRICT NUMERICAL INTEGRITY: Set chartAnalysis.hasNumericData = true ONLY when explicit quantitative numbers, percentages, amounts, scores, counts, or time-series measurements appear in the selected text. NEVER invent, estimate, or fabricate numbers. If the selected content lacks quantitative data, set hasNumericData = false, keep numericSeries as [], and set recommendedVisual to "mindmap", "concept-map", "flowchart", "timeline", or "comparison" with a clear suggestionReason.
5. Even when a specific chart is requested, also populate flowchartSteps, timelineEvents (if chronological markers/stages exist, else logical sequence), comparisonRows (if contrasting concepts exist), and infographicBlocks so every view tab is useful and grounded in the selected text.`;

async function callGeminiWithRetry(prompt: string) {
  const maxAttempts = 2;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: SYSTEM_INSTRUCTION,
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: TRANSFORM_SCHEMA,
        },
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('The AI returned an empty response. Please try regenerating.');
      }
      return JSON.parse(text);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|timeout/i.test(msg);
      if (!isTransient || attempt === maxAttempts) break;
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai/transform', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check your key in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      selectedText?: string;
      requestedVisual?: string;
      stats?: {
        notesCount?: number;
        pagesCount?: number;
        paragraphsCount?: number;
        headingsCount?: number;
        bulletsCount?: number;
        highlightsCount?: number;
      };
      regenerateHint?: string;
    };

    const selectedText = typeof body?.selectedText === 'string' ? body.selectedText.trim() : '';
    if (!selectedText || selectedText.length < 5) {
      res.status(400).json({
        error: 'Please select at least one note, page, heading, paragraph, bullet point, or highlighted snippet before generating.',
      });
      return;
    }

    const truncatedText = selectedText.slice(0, 48000);
    const requestedVisual = body?.requestedVisual || 'mindmap';
    const meta = body?.stats || {};
    const extraHint = body?.regenerateHint ? `\nUser refinement request: ${body.regenerateHint.slice(0, 400)}` : '';

    const prompt = [
      `Requested primary visualisation: ${requestedVisual}`,
      `Selection scope: ${meta.notesCount ?? 1} note(s), ${meta.pagesCount ?? 0} page(s), ${meta.headingsCount ?? 0} heading(s), ${meta.paragraphsCount ?? 0} paragraph(s), ${meta.bulletsCount ?? 0} bullet(s), ${meta.highlightsCount ?? 0} highlighted snippet(s).${extraHint}`,
      '',
      'SELECTED CONTENT ONLY (ignore anything outside these markers):',
      '--- BEGIN SELECTED CONTENT ---',
      truncatedText,
      '--- END SELECTED CONTENT ---',
      '',
      'Return the structured JSON containing summary, mindMap, and chartAnalysis grounded strictly in the selected content above.',
    ].join('\n');

    try {
      const result = await callGeminiWithRetry(prompt);
      res.json({ result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI generation failed.';
      console.error('AI transform error:', message);
      if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(message)) {
        res.status(403).json({
          error: 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.',
        });
        return;
      }
      if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
        res.status(429).json({
          error: 'AI quota reached or rate-limited. Please wait a moment and try again.',
        });
        return;
      }
      res.status(502).json({
        error: message || 'Unable to reach AI service right now. Please try again.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bookit server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Bookit server:', err);
  process.exit(1);
});
