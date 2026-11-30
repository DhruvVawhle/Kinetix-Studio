import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PANEL_IDS = [
  'vamp',
  'mudguard',
  'quarter',
  'emblem',
  'eyestay',
  'heelTab',
  'collar',
  'tongue',
  'laces',
  'midsole',
  'outsole',
  'hardware',
] as const;

const ALLOWED_FINISHES: Record<(typeof PANEL_IDS)[number], string[]> = {
  vamp: ['leather', 'suede', 'mesh', 'patent'],
  mudguard: ['leather', 'suede', 'patent', 'rubber'],
  quarter: ['leather', 'suede', 'mesh', 'patent'],
  emblem: ['leather', 'suede', 'patent', 'metal'],
  eyestay: ['leather', 'suede', 'patent'],
  heelTab: ['leather', 'suede', 'patent'],
  collar: ['mesh', 'leather', 'suede'],
  tongue: ['mesh', 'leather', 'suede'],
  laces: ['mesh', 'leather', 'patent'],
  midsole: ['rubber', 'leather', 'patent'],
  outsole: ['rubber', 'patent'],
  hardware: ['metal', 'patent', 'rubber'],
};

const SILHOUETTE_LABELS: Record<string, string> = {
  'court-low': 'low-top court sneaker',
  'high-top': 'high-top basketball sneaker',
  runner: 'aero running sneaker',
  skate: 'vulcanized skate sneaker',
};

function sanitizeHex(value: unknown, fallback = '#EDEBE4'): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim().toUpperCase();
  }
  return fallback;
}

function sanitizeHttpUrl(rawUri: string): string | null {
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  let status = 502;
  let rawMessage = 'Failed to generate colorway from search.';

  if (err && typeof err === 'object') {
    const maybeErr = err as { status?: unknown; code?: unknown; message?: unknown };
    if (typeof maybeErr.status === 'number' && maybeErr.status >= 400 && maybeErr.status < 600) {
      status = maybeErr.status;
    } else if (typeof maybeErr.code === 'number' && maybeErr.code >= 400 && maybeErr.code < 600) {
      status = maybeErr.code;
    }
    if (typeof maybeErr.message === 'string' && maybeErr.message.trim()) {
      rawMessage = maybeErr.message.trim();
    }
  } else if (typeof err === 'string' && err.trim()) {
    rawMessage = err.trim();
  }

  // @google/genai ApiError often embeds a JSON payload in err.message
  if (rawMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: { code?: unknown; status?: unknown; message?: unknown };
      };
      const inner = parsed?.error;
      if (inner) {
        if (typeof inner.code === 'number' && inner.code >= 400 && inner.code < 600) {
          status = inner.code;
        }
        if (typeof inner.message === 'string' && inner.message.trim()) {
          rawMessage = inner.message.trim();
        }
      }
    } catch {
      // Keep original message if not parseable JSON
    }
  }

  if (status === 429 || /quota|rate[- ]?limit|RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Live search quota temporarily reached. Please retry shortly or check your API plan.',
    };
  }
  if (status === 401 || status === 403 || /API_KEY|permission/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Gemini API key is missing permissions or invalid. Check Settings > Secrets.',
    };
  }

  return {
    status,
    message: rawMessage.split('\n')[0].slice(0, 180),
  };
}

function extractJsonObject(text: string): Record<string, unknown> {
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Model response did not contain valid JSON.');
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Handle malformed JSON request bodies with a clean JSON 400 response
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      next(err);
    },
  );

  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'ready' });
  });

  app.post('/api/inspire-colorway', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const validSilhouettes = new Set(['court-low', 'high-top', 'runner', 'skate']);
    const silhouette =
      typeof body.silhouette === 'string' && validSilhouettes.has(body.silhouette)
        ? body.silhouette
        : 'court-low';
    if (!query || query.length > 140) {
      res.status(400).json({ error: 'Please provide a search prompt under 140 characters.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to use live colorway search.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const silhouetteDesc = SILHOUETTE_LABELS[silhouette] ?? 'sneaker';
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Research current real-world color palettes, materials, and footwear/design references for: "${query}". Translate those grounded colorways and material textures into a cohesive 12-panel ${silhouetteDesc} configuration.`,
        config: {
          tools: [{ googleSearch: {} }],
          systemInstruction: `You are a senior footwear color and material designer. Use Google Search results to ground your palette in real, current references for the user's query.
Return ONLY a single raw JSON object (no markdown, no explanation outside JSON) with this exact structure:
{
  "name": "Short 2-3 word colorway title",
  "rationale": "One concise sentence describing the palette and grounded inspiration.",
  "panels": {
    "vamp": { "color": "#RRGGBB", "finish": "leather|suede|mesh|patent" },
    "mudguard": { "color": "#RRGGBB", "finish": "leather|suede|patent|rubber" },
    "quarter": { "color": "#RRGGBB", "finish": "leather|suede|mesh|patent" },
    "emblem": { "color": "#RRGGBB", "finish": "leather|suede|patent|metal" },
    "eyestay": { "color": "#RRGGBB", "finish": "leather|suede|patent" },
    "heelTab": { "color": "#RRGGBB", "finish": "leather|suede|patent" },
    "collar": { "color": "#RRGGBB", "finish": "mesh|leather|suede" },
    "tongue": { "color": "#RRGGBB", "finish": "mesh|leather|suede" },
    "laces": { "color": "#RRGGBB", "finish": "mesh|leather|patent" },
    "midsole": { "color": "#RRGGBB", "finish": "rubber|leather|patent" },
    "outsole": { "color": "#RRGGBB", "finish": "rubber|patent" },
    "hardware": { "color": "#RRGGBB", "finish": "metal|patent|rubber" }
  }
}`,
        },
      });

      const rawText = response.text ?? '';
      const parsed = extractJsonObject(rawText);
      const rawPanels = (parsed.panels ?? {}) as Record<string, { color?: unknown; finish?: unknown }>;

      const panels: Record<string, { color: string; finish: string }> = {};
      for (const id of PANEL_IDS) {
        const entry = rawPanels[id] ?? {};
        const allowed = ALLOWED_FINISHES[id];
        const finish =
          typeof entry.finish === 'string' && allowed.includes(entry.finish)
            ? entry.finish
            : allowed[0];
        panels[id] = {
          color: sanitizeHex(entry.color),
          finish,
        };
      }

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: Array<{ uri: string; title: string }> = [];
      for (const chunk of chunks) {
        const web = chunk.web;
        if (!web?.uri) continue;
        const safeUri = sanitizeHttpUrl(web.uri);
        if (!safeUri || seenUris.has(safeUri)) continue;
        seenUris.add(safeUri);
        sources.push({
          uri: safeUri,
          title: (web.title && web.title.trim()) || new URL(safeUri).hostname,
        });
        if (sources.length >= 4) break;
      }

      res.json({
        colorway: {
          name:
            typeof parsed.name === 'string' && parsed.name.trim()
              ? parsed.name.trim().slice(0, 36)
              : 'Grounded Studio',
          silhouette,
          panels,
        },
        rationale:
          typeof parsed.rationale === 'string'
            ? parsed.rationale.trim()
            : 'Palette grounded from live web design references.',
        sources,
      });
    } catch (err) {
      const normalized = extractGeminiError(err);
      res.status(normalized.status).json({ error: normalized.message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Kinetix Studio server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
