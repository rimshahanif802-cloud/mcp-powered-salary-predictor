import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import type {Request, Response} from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const EDUCATION_OPTIONS = ['Intermediate', 'Bachelors', 'Masters', 'PhD'] as const;
const JOB_ROLE_OPTIONS = [
  'Web Developer',
  'Data Analyst',
  'Software Engineer',
  'AI Engineer',
  'Project Manager',
] as const;
const CITY_OPTIONS = ['Karachi', 'Lahore', 'Islamabad', 'Faisalabad'] as const;

const MAX_CSV_BYTES = 10 * 1024 * 1024;
const MAX_JSON_BYTES = 128 * 1024;
const UPSTREAM_TIMEOUT_MS = 15000;

function isPrivateOrDisallowedIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrDisallowedIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true;
  }
  if (lower.startsWith('ff')) return true;
  const mappedPrefix = '::ffff:';
  if (lower.startsWith(mappedPrefix)) {
    const v4 = lower.slice(mappedPrefix.length);
    if (net.isIPv4(v4)) return isPrivateOrDisallowedIPv4(v4);
  }
  return false;
}

function isDisallowedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrDisallowedIPv4(ip);
  if (version === 6) return isPrivateOrDisallowedIPv6(ip);
  return true;
}

interface ValidatedUrlResult {
  ok: true;
  baseUrl: string;
}

interface InvalidUrlResult {
  ok: false;
  error: string;
}

async function validateBaseUrl(rawInput: unknown): Promise<ValidatedUrlResult | InvalidUrlResult> {
  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    return {ok: false, error: 'API Base URL is required.'};
  }

  let parsed: URL;
  try {
    parsed = new URL(rawInput.trim());
  } catch {
    return {ok: false, error: 'API Base URL is not a valid URL. Include https:// prefix.'};
  }

  if (parsed.protocol !== 'https:') {
    return {ok: false, error: 'Only HTTPS backend URLs are permitted by the server proxy.'};
  }

  if (parsed.username || parsed.password) {
    return {ok: false, error: 'API Base URL must not contain embedded credentials.'};
  }

  if (parsed.search || parsed.hash) {
    return {ok: false, error: 'API Base URL must not include query parameters or fragments.'};
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  if (normalizedPath.toLowerCase().includes('/mcp')) {
    return {
      ok: false,
      error:
        'This appears to be an MCP endpoint. Please enter your FastAPI REST base URL (e.g. https://your-tunnel.trycloudflare.com).',
    };
  }

  if (normalizedPath.includes('..')) {
    return {ok: false, error: 'API Base URL contains an invalid path.'};
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    net.isIP(hostname) !== 0
  ) {
    return {ok: false, error: 'Private, loopback, and raw IP hosts are not allowed.'};
  }

  try {
    const records = await dns.lookup(hostname, {all: true, verbatim: true});
    if (records.length === 0) {
      return {ok: false, error: `Could not resolve host "${hostname}".`};
    }
    for (const record of records) {
      if (isDisallowedIp(record.address)) {
        return {ok: false, error: 'Backend host resolves to a restricted network address.'};
      }
    }
  } catch {
    return {
      ok: false,
      error: `Unable to resolve backend host "${hostname}". Verify the Cloudflare Tunnel URL is active.`,
    };
  }

  const origin = parsed.port ? `${parsed.protocol}//${hostname}:${parsed.port}` : `${parsed.protocol}//${hostname}`;
  return {ok: true, baseUrl: `${origin}${normalizedPath}`};
}

async function readResponseWithLimit(response: globalThis.Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return await response.text();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error(`Response exceeded the ${Math.round(maxBytes / 1024 / 1024)} MB safety limit.`);
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(merged);
}

function validatePredictPayload(raw: unknown): {ok: true; data: Record<string, string | number>} | {ok: false; error: string} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {ok: false, error: 'Request payload must be a JSON object.'};
  }
  const obj = raw as Record<string, unknown>;
  const experience = Number(obj.experience);
  const skills = Number(obj.skills);
  const education = typeof obj.education === 'string' ? obj.education : '';
  const job_role = typeof obj.job_role === 'string' ? obj.job_role : '';
  const city = typeof obj.city === 'string' ? obj.city : '';

  if (obj.experience === '' || obj.experience === null || obj.experience === undefined || !Number.isFinite(experience) || experience < 0) {
    return {ok: false, error: 'Experience must be a valid non-negative number.'};
  }
  if (obj.skills === '' || obj.skills === null || obj.skills === undefined || !Number.isFinite(skills) || skills < 1) {
    return {ok: false, error: 'Skills must be a valid number greater than or equal to 1.'};
  }
  if (!(EDUCATION_OPTIONS as readonly string[]).includes(education)) {
    return {ok: false, error: `Education must be one of: ${EDUCATION_OPTIONS.join(', ')}.`};
  }
  if (!(JOB_ROLE_OPTIONS as readonly string[]).includes(job_role)) {
    return {ok: false, error: `Job Role must be one of: ${JOB_ROLE_OPTIONS.join(', ')}.`};
  }
  if (!(CITY_OPTIONS as readonly string[]).includes(city)) {
    return {ok: false, error: `City must be one of: ${CITY_OPTIONS.join(', ')}.`};
  }

  return {
    ok: true,
    data: {experience, education, job_role, city, skills},
  };
}

function extractUpstreamErrorMessage(bodyText: string, status: number): string {
  try {
    const json = JSON.parse(bodyText) as {detail?: unknown; message?: unknown; error?: unknown};
    if (typeof json.detail === 'string') return json.detail;
    if (Array.isArray(json.detail)) {
      return json.detail
        .map((item) => {
          if (item && typeof item === 'object' && 'msg' in item) {
            const loc = Array.isArray((item as {loc?: unknown[]}).loc)
              ? (item as {loc: unknown[]}).loc.join('.')
              : '';
            return loc ? `${loc}: ${String((item as {msg: unknown}).msg)}` : String((item as {msg: unknown}).msg);
          }
          return String(item);
        })
        .join('; ');
    }
    if (typeof json.message === 'string') return json.message;
    if (typeof json.error === 'string') return json.error;
  } catch {
    // Plain text upstream error
  }
  const trimmed = bodyText.trim().slice(0, 240);
  if (trimmed) return trimmed;
  return `Backend responded with HTTP ${status}.`;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '64kb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.get('/api/backend/data', async (req: Request, res: Response) => {
    const validation = await validateBaseUrl(req.query.baseUrl);
    if (!validation.ok) {
      res.status(400).json({error: validation.error, code: 'INVALID_URL'});
      return;
    }

    const targetUrl = `${validation.baseUrl}/data.csv`;
    const startedAt = Date.now();
    try {
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        headers: {Accept: 'text/csv, text/plain;q=0.9, */*;q=0.1'},
        redirect: 'error',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      const bodyText = await readResponseWithLimit(upstream, MAX_CSV_BYTES);
      const latencyMs = Date.now() - startedAt;

      if (!upstream.ok) {
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          error: extractUpstreamErrorMessage(bodyText, upstream.status),
          code: upstream.status === 404 ? 'ENDPOINT_NOT_FOUND' : 'UPSTREAM_ERROR',
          upstreamStatus: upstream.status,
          latencyMs,
        });
        return;
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('X-Proxy-Latency-Ms', String(latencyMs));
      res.setHeader('X-Upstream-Status', String(upstream.status));
      res.status(200).send(bodyText);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network error reaching backend.';
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? `Backend request timed out after ${UPSTREAM_TIMEOUT_MS / 1000}s.`
          : `Failed to reach ${targetUrl}. ${message}`,
        code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_UNREACHABLE',
      });
    }
  });

  app.post('/api/backend/predict', async (req: Request, res: Response) => {
    const body = req.body as {baseUrl?: unknown; payload?: unknown} | undefined;
    const validation = await validateBaseUrl(body?.baseUrl);
    if (!validation.ok) {
      res.status(400).json({error: validation.error, code: 'INVALID_URL'});
      return;
    }

    const payloadValidation = validatePredictPayload(body?.payload);
    if (!payloadValidation.ok) {
      res.status(422).json({error: payloadValidation.error, code: 'VALIDATION_ERROR'});
      return;
    }

    const targetUrl = `${validation.baseUrl}/predict`;
    const startedAt = Date.now();
    try {
      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payloadValidation.data),
        redirect: 'error',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      const bodyText = await readResponseWithLimit(upstream, MAX_JSON_BYTES);
      const latencyMs = Date.now() - startedAt;

      if (!upstream.ok) {
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          error: extractUpstreamErrorMessage(bodyText, upstream.status),
          code: upstream.status === 422 ? 'VALIDATION_ERROR' : 'UPSTREAM_ERROR',
          upstreamStatus: upstream.status,
          latencyMs,
        });
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(bodyText);
      } catch {
        res.status(502).json({
          error: 'Backend returned a non-JSON response for /predict.',
          code: 'INVALID_RESPONSE',
          upstreamStatus: upstream.status,
          latencyMs,
        });
        return;
      }

      res.setHeader('X-Proxy-Latency-Ms', String(latencyMs));
      res.setHeader('X-Upstream-Status', String(upstream.status));
      res.status(200).json(parsedJson);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network error reaching backend.';
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      res.status(isTimeout ? 504 : 502).json({
        error: isTimeout
          ? `Prediction request timed out after ${UPSTREAM_TIMEOUT_MS / 1000}s.`
          : `Failed to reach ${targetUrl}. ${message}`,
        code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_UNREACHABLE',
      });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Salary Lens server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
