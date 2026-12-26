import {
  CITY_OPTIONS,
  EDUCATION_OPTIONS,
  JOB_ROLE_OPTIONS,
} from '../types';
import type {
  ApiMeta,
  ConnectionMode,
  PredictRequestPayload,
  PredictResponseData,
  TransportUsed,
} from '../types';

export class ApiClientError extends Error {
  status?: number;
  code: string;
  transport?: TransportUsed;
  directError?: string;

  constructor(
    message: string,
    options: {status?: number; code: string; transport?: TransportUsed; directError?: string}
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.transport = options.transport;
    this.directError = options.directError;
  }
}

export function normalizeAndValidateBaseUrl(rawUrl: string): {ok: true; url: string} | {ok: false; error: string} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {ok: false, error: 'Please enter an API Base URL.'};
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {ok: false, error: 'Enter a valid URL starting with https:// (for example, https://your-tunnel.trycloudflare.com).'};
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {ok: false, error: 'URL must use https:// protocol.'};
  }

  if (parsed.protocol === 'http:') {
    return {
      ok: false,
      error: 'Use the HTTPS Cloudflare Tunnel URL (https://...) to avoid mixed-content browser blocks.',
    };
  }

  if (parsed.username || parsed.password) {
    return {ok: false, error: 'Do not include credentials in the API Base URL.'};
  }

  if (parsed.search || parsed.hash) {
    return {ok: false, error: 'Remove query strings or hash fragments from the API Base URL.'};
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  if (normalizedPath.toLowerCase().includes('/mcp')) {
    return {
      ok: false,
      error:
        'This is an n8n MCP endpoint. The dashboard connects directly to the FastAPI REST endpoints (/data.csv and /predict), not the MCP server.',
    };
  }

  const origin = parsed.port ? `${parsed.protocol}//${parsed.hostname}:${parsed.port}` : `${parsed.protocol}//${parsed.hostname}`;
  return {ok: true, url: `${origin}${normalizedPath}`};
}

export function validatePredictInputs(input: {
  experience: string;
  education: string;
  job_role: string;
  city: string;
  skills: string;
}): {ok: true; payload: PredictRequestPayload} | {ok: false; fieldErrors: Record<string, string>} {
  const fieldErrors: Record<string, string> = {};

  const expTrimmed = input.experience.trim();
  const expNum = Number(expTrimmed);
  if (expTrimmed === '' || !Number.isFinite(expNum) || expNum < 0) {
    fieldErrors.experience = 'Experience must be a valid non-negative number (0 or greater).';
  }

  const skillsTrimmed = input.skills.trim();
  const skillsNum = Number(skillsTrimmed);
  if (skillsTrimmed === '' || !Number.isFinite(skillsNum) || skillsNum < 1) {
    fieldErrors.skills = 'Skills must be a valid number greater than or equal to 1.';
  }

  if (!(EDUCATION_OPTIONS as readonly string[]).includes(input.education)) {
    fieldErrors.education = `Select a supported education level: ${EDUCATION_OPTIONS.join(', ')}.`;
  }

  if (!(JOB_ROLE_OPTIONS as readonly string[]).includes(input.job_role)) {
    fieldErrors.job_role = `Select a supported job role: ${JOB_ROLE_OPTIONS.join(', ')}.`;
  }

  if (!(CITY_OPTIONS as readonly string[]).includes(input.city)) {
    fieldErrors.city = `Select a supported city: ${CITY_OPTIONS.join(', ')}.`;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {ok: false, fieldErrors};
  }

  return {
    ok: true,
    payload: {
      experience: expNum,
      education: input.education as PredictRequestPayload['education'],
      job_role: input.job_role as PredictRequestPayload['job_role'],
      city: input.city as PredictRequestPayload['city'],
      skills: skillsNum,
    },
  };
}

function parseErrorDetail(bodyText: string, status: number): string {
  try {
    const json = JSON.parse(bodyText) as {detail?: unknown; error?: unknown; message?: unknown};
    if (typeof json.error === 'string') return json.error;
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
  } catch {
    // plain text fallback
  }
  const snippet = bodyText.trim().slice(0, 220);
  if (snippet) return snippet;
  return `Server returned HTTP ${status}.`;
}

function isLikelyCorsOrNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'TypeError') return true;
  const msg = err.message.toLowerCase();
  return msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('cors');
}

function withTimeoutSignal(ms: number): {signal: AbortSignal; cleanup: () => void} {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), ms);
  return {signal: controller.signal, cleanup: () => window.clearTimeout(id)};
}

export async function fetchDatasetCsv(
  rawBaseUrl: string,
  mode: ConnectionMode = 'auto'
): Promise<{csvText: string; meta: ApiMeta}> {
  const validated = normalizeAndValidateBaseUrl(rawBaseUrl);
  if (!validated.ok) {
    throw new ApiClientError(validated.error, {code: 'INVALID_URL'});
  }
  const baseUrl = validated.url;
  const directUrl = `${baseUrl}/data.csv`;

  const tryDirect = async (): Promise<{csvText: string; meta: ApiMeta}> => {
    const startedAt = performance.now();
    const {signal, cleanup} = withTimeoutSignal(15000);
    try {
      const response = await fetch(directUrl, {
        method: 'GET',
        mode: 'cors',
        headers: {Accept: 'text/csv, text/plain;q=0.9, */*;q=0.1'},
        signal,
      });
      const text = await response.text();
      const latencyMs = Math.round(performance.now() - startedAt);

      if (!response.ok) {
        throw new ApiClientError(parseErrorDetail(text, response.status), {
          status: response.status,
          code: response.status === 404 ? 'ENDPOINT_NOT_FOUND' : 'HTTP_ERROR',
          transport: 'direct',
        });
      }

      return {
        csvText: text,
        meta: {
          transport: 'direct',
          url: directUrl,
          status: response.status,
          latencyMs,
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiClientError('Direct request to /data.csv timed out after 15 seconds.', {
          code: 'TIMEOUT',
          transport: 'direct',
        });
      }
      throw new ApiClientError(
        'Browser blocked or failed to reach the backend directly (possible CORS restriction or inactive tunnel URL).',
        {code: 'NETWORK_OR_CORS', transport: 'direct'}
      );
    } finally {
      cleanup();
    }
  };

  const tryProxy = async (fallbackReason?: string): Promise<{csvText: string; meta: ApiMeta}> => {
    const proxyUrl = `/api/backend/data?baseUrl=${encodeURIComponent(baseUrl)}`;
    const startedAt = performance.now();
    const {signal, cleanup} = withTimeoutSignal(18000);
    try {
      const response = await fetch(proxyUrl, {
        method: 'GET',
        headers: {Accept: 'text/csv, application/json'},
        signal,
      });
      const text = await response.text();
      const proxyLatency = Number(response.headers.get('X-Proxy-Latency-Ms'));
      const latencyMs = Number.isFinite(proxyLatency) && proxyLatency > 0 ? proxyLatency : Math.round(performance.now() - startedAt);
      const upstreamStatus = Number(response.headers.get('X-Upstream-Status')) || response.status;

      if (!response.ok) {
        throw new ApiClientError(parseErrorDetail(text, response.status), {
          status: response.status,
          code: response.status === 504 ? 'TIMEOUT' : 'PROXY_ERROR',
          transport: 'proxy',
          directError: fallbackReason,
        });
      }

      return {
        csvText: text,
        meta: {
          transport: 'proxy',
          url: directUrl,
          status: upstreamStatus,
          latencyMs,
          fetchedAt: new Date().toISOString(),
          fallbackReason,
        },
      };
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      throw new ApiClientError(
        err instanceof Error ? err.message : 'Unable to reach the server-side proxy.',
        {code: 'PROXY_UNREACHABLE', transport: 'proxy', directError: fallbackReason}
      );
    } finally {
      cleanup();
    }
  };

  if (mode === 'proxy') return tryProxy();
  if (mode === 'direct') return tryDirect();

  try {
    return await tryDirect();
  } catch (err) {
    if (err instanceof ApiClientError && (err.code === 'NETWORK_OR_CORS' || isLikelyCorsOrNetworkError(err))) {
      return await tryProxy(err.message);
    }
    throw err;
  }
}

export async function requestSalaryPrediction(
  rawBaseUrl: string,
  payload: PredictRequestPayload,
  mode: ConnectionMode = 'auto'
): Promise<{data: PredictResponseData; meta: ApiMeta}> {
  const validated = normalizeAndValidateBaseUrl(rawBaseUrl);
  if (!validated.ok) {
    throw new ApiClientError(validated.error, {code: 'INVALID_URL'});
  }
  const baseUrl = validated.url;
  const directUrl = `${baseUrl}/predict`;

  const extractPrediction = (parsed: unknown, transport: TransportUsed, status: number): PredictResponseData => {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ApiClientError('Backend returned an unexpected non-object JSON payload.', {
        status,
        code: 'INVALID_RESPONSE',
        transport,
      });
    }
    const obj = parsed as Record<string, unknown>;
    const rawValue = obj.monthly_salary_pkr;
    const numeric = typeof rawValue === 'number' ? rawValue : typeof rawValue === 'string' ? Number(rawValue) : NaN;
    if (!Number.isFinite(numeric)) {
      throw new ApiClientError(
        'Response JSON did not contain a valid numeric "monthly_salary_pkr" field.',
        {status, code: 'INVALID_RESPONSE', transport}
      );
    }
    return {monthly_salary_pkr: numeric, raw: obj};
  };

  const tryDirect = async (): Promise<{data: PredictResponseData; meta: ApiMeta}> => {
    const startedAt = performance.now();
    const {signal, cleanup} = withTimeoutSignal(15000);
    try {
      const response = await fetch(directUrl, {
        method: 'POST',
        mode: 'cors',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });
      const text = await response.text();
      const latencyMs = Math.round(performance.now() - startedAt);

      if (!response.ok) {
        throw new ApiClientError(parseErrorDetail(text, response.status), {
          status: response.status,
          code: response.status === 422 ? 'VALIDATION_ERROR' : 'HTTP_ERROR',
          transport: 'direct',
        });
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new ApiClientError('Backend returned non-JSON text from /predict.', {
          status: response.status,
          code: 'INVALID_RESPONSE',
          transport: 'direct',
        });
      }

      return {
        data: extractPrediction(parsed, 'direct', response.status),
        meta: {
          transport: 'direct',
          url: directUrl,
          status: response.status,
          latencyMs,
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiClientError('Prediction request timed out after 15 seconds.', {
          code: 'TIMEOUT',
          transport: 'direct',
        });
      }
      throw new ApiClientError(
        'Browser blocked or failed to reach /predict directly (possible CORS restriction or inactive tunnel URL).',
        {code: 'NETWORK_OR_CORS', transport: 'direct'}
      );
    } finally {
      cleanup();
    }
  };

  const tryProxy = async (fallbackReason?: string): Promise<{data: PredictResponseData; meta: ApiMeta}> => {
    const startedAt = performance.now();
    const {signal, cleanup} = withTimeoutSignal(18000);
    try {
      const response = await fetch('/api/backend/predict', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({baseUrl, payload}),
        signal,
      });
      const text = await response.text();
      const proxyLatency = Number(response.headers.get('X-Proxy-Latency-Ms'));
      const latencyMs = Number.isFinite(proxyLatency) && proxyLatency > 0 ? proxyLatency : Math.round(performance.now() - startedAt);
      const upstreamStatus = Number(response.headers.get('X-Upstream-Status')) || response.status;

      if (!response.ok) {
        throw new ApiClientError(parseErrorDetail(text, response.status), {
          status: response.status,
          code: response.status === 422 ? 'VALIDATION_ERROR' : 'PROXY_ERROR',
          transport: 'proxy',
          directError: fallbackReason,
        });
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new ApiClientError('Server proxy returned non-JSON data.', {
          status: response.status,
          code: 'INVALID_RESPONSE',
          transport: 'proxy',
        });
      }

      return {
        data: extractPrediction(parsed, 'proxy', upstreamStatus),
        meta: {
          transport: 'proxy',
          url: directUrl,
          status: upstreamStatus,
          latencyMs,
          fetchedAt: new Date().toISOString(),
          fallbackReason,
        },
      };
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      throw new ApiClientError(
        err instanceof Error ? err.message : 'Unable to reach the server-side proxy.',
        {code: 'PROXY_UNREACHABLE', transport: 'proxy', directError: fallbackReason}
      );
    } finally {
      cleanup();
    }
  };

  if (mode === 'proxy') return tryProxy();
  if (mode === 'direct') return tryDirect();

  try {
    return await tryDirect();
  } catch (err) {
    if (err instanceof ApiClientError && (err.code === 'NETWORK_OR_CORS' || isLikelyCorsOrNetworkError(err))) {
      return await tryProxy(err.message);
    }
    throw err;
  }
}
