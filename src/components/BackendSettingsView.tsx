import {useState} from 'react';
import type {FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  ApiClientError,
  fetchDatasetCsv,
  normalizeAndValidateBaseUrl,
  requestSalaryPrediction,
} from '../lib/apiClient';
import {formatPKR} from '../lib/analytics';
import {parseSalaryCsv} from '../lib/csvParser';
import {
  DEFAULT_API_BASE_URL,
  MCP_REFERENCE_ENDPOINT,
  MCP_TOOL_NAME,
} from '../types';
import type {
  ApiMeta,
  ConnectionMode,
  EndpointTestResult,
} from '../types';

interface BackendSettingsViewProps {
  apiBaseUrl: string;
  connectionMode: ConnectionMode;
  apiMeta: ApiMeta | null;
  onSaveConfig: (nextUrl: string, nextMode: ConnectionMode) => void;
  onResetDefault: () => void;
}

const SAMPLE_TEST_PAYLOAD = {
  experience: 3,
  education: 'Bachelors' as const,
  job_role: 'Software Engineer' as const,
  city: 'Islamabad' as const,
  skills: 5,
};

export function BackendSettingsView({
  apiBaseUrl,
  connectionMode,
  apiMeta,
  onSaveConfig,
  onResetDefault,
}: BackendSettingsViewProps) {
  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [modeInput, setModeInput] = useState<ConnectionMode>(connectionMode);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<EndpointTestResult[]>([]);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    const validated = normalizeAndValidateBaseUrl(urlInput);
    if (!validated.ok) {
      setUrlError(validated.error);
      return;
    }
    setUrlError(null);
    setUrlInput(validated.url);
    onSaveConfig(validated.url, modeInput);
    setSavedNotice('Configuration saved and dataset reconnection triggered.');
  };

  const handleReset = () => {
    setUrlInput(DEFAULT_API_BASE_URL);
    setModeInput('auto');
    setUrlError(null);
    onResetDefault();
    setSavedNotice('Restored default Cloudflare Tunnel URL and Auto routing.');
  };

  const handleRunDiagnostics = async () => {
    const validated = normalizeAndValidateBaseUrl(urlInput);
    if (!validated.ok) {
      setUrlError(validated.error);
      return;
    }
    setUrlError(null);
    setTesting(true);
    setTestResults([]);

    const results: EndpointTestResult[] = [];
    const targetBase = validated.url;

    // Test 1: GET /data.csv
    try {
      const {csvText, meta} = await fetchDatasetCsv(targetBase, modeInput);
      const parsed = parseSalaryCsv(csvText);
      results.push({
        ok: true,
        method: 'GET',
        endpoint: `${targetBase}/data.csv`,
        status: meta.status,
        latencyMs: meta.latencyMs,
        transport: meta.transport,
        summary: `Parsed ${parsed.records.length.toLocaleString('en-PK')} rows (${parsed.headers.join(', ')})`,
        fallbackReason: meta.fallbackReason,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      results.push({
        ok: false,
        method: 'GET',
        endpoint: `${targetBase}/data.csv`,
        status: err instanceof ApiClientError ? err.status : undefined,
        transport: err instanceof ApiClientError ? err.transport : undefined,
        summary: err instanceof Error ? err.message : 'Request failed.',
        detail: err instanceof ApiClientError && err.directError ? `Direct error: ${err.directError}` : undefined,
        checkedAt: new Date().toISOString(),
      });
    }

    // Test 2: POST /predict
    try {
      const {data, meta} = await requestSalaryPrediction(targetBase, SAMPLE_TEST_PAYLOAD, modeInput);
      results.push({
        ok: true,
        method: 'POST',
        endpoint: `${targetBase}/predict`,
        status: meta.status,
        latencyMs: meta.latencyMs,
        transport: meta.transport,
        summary: `Returned ${formatPKR(data.monthly_salary_pkr)} for sample profile (3 yrs, Bachelors, Software Engineer, Islamabad, 5 skills)`,
        fallbackReason: meta.fallbackReason,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      results.push({
        ok: false,
        method: 'POST',
        endpoint: `${targetBase}/predict`,
        status: err instanceof ApiClientError ? err.status : undefined,
        transport: err instanceof ApiClientError ? err.transport : undefined,
        summary: err instanceof Error ? err.message : 'Request failed.',
        detail: err instanceof ApiClientError && err.directError ? `Direct error: ${err.directError}` : undefined,
        checkedAt: new Date().toISOString(),
      });
    }

    setTestResults(results);
    setTesting(false);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">FastAPI Backend Configuration</h2>
          <p className="mt-1 text-sm text-slate-600">
            Update the Cloudflare Tunnel base URL whenever your Google Colab runtime restarts. Both <span className="font-mono text-slate-800">/data.csv</span> and <span className="font-mono text-slate-800">/predict</span> use this URL.
          </p>
        </div>

        <div>
          <label htmlFor="api-base-url" className="block text-sm font-medium text-slate-700 mb-1.5">
            API Base URL
          </label>
          <input
            id="api-base-url"
            type="url"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              setUrlError(null);
              setSavedNotice(null);
            }}
            placeholder="https://your-tunnel.trycloudflare.com"
            className={`w-full rounded-lg border bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:outline-none ${
              urlError ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-teal-600'
            }`}
          />
          {urlError && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs text-red-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{urlError}</span>
            </p>
          )}
          <p className="mt-1.5 text-xs text-slate-500">
            Must be an HTTPS FastAPI base URL without trailing endpoint paths. Do not paste the n8n MCP URL here.
          </p>
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-700 mb-2">Request Routing Mode</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {([
              {
                id: 'auto',
                title: 'Auto (Recommended)',
                desc: 'Direct fetch first; falls back to secure server proxy if CORS blocks.',
              },
              {
                id: 'direct',
                title: 'Direct Browser Fetch',
                desc: 'Calls FastAPI straight from your browser and surfaces CORS errors.',
              },
              {
                id: 'proxy',
                title: 'Server-Side Proxy',
                desc: 'Always forwards /data.csv and /predict through this app server.',
              },
            ] as {id: ConnectionMode; title: string; desc: string}[]).map((opt) => {
              const selected = modeInput === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setModeInput(opt.id);
                    setSavedNotice(null);
                  }}
                  className={`rounded-lg border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-teal-600 bg-teal-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className={`block text-xs font-semibold ${selected ? 'text-teal-900' : 'text-slate-900'}`}>
                    {opt.title}
                  </span>
                  <span className="mt-1 block text-xs text-slate-600 leading-relaxed">
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {savedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
          >
            Save & Reconnect
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Default
          </button>
        </div>

        {apiMeta && (
          <p className="border-t border-slate-100 pt-4 text-xs text-slate-500">
            Last dataset sync: HTTP <span className="font-mono text-slate-700">{apiMeta.status}</span> ·{' '}
            {apiMeta.transport === 'proxy' ? 'Server Proxy' : 'Direct Fetch'} · {apiMeta.latencyMs} ms ·{' '}
            {new Date(apiMeta.fetchedAt).toLocaleString()}
          </p>
        )}
      </form>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Live Endpoint Diagnostics</h2>
            <p className="mt-1 text-sm text-slate-600">
              Runs real requests against <span className="font-mono text-slate-800">GET /data.csv</span> and <span className="font-mono text-slate-800">POST /predict</span> to verify connectivity, response schema, and CORS behavior.
            </p>
          </div>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleRunDiagnostics()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {testing ? 'Testing Endpoints...' : 'Test Both Endpoints'}
          </button>
        </div>

        {testResults.length > 0 && (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {testResults.map((res) => (
              <div key={res.method} className="p-4 flex items-start gap-3">
                {res.ok ? (
                  <CheckCircle2 className="h-5 w-5 text-teal-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 break-all">
                      {res.method} {res.endpoint}
                    </span>
                    <span className={`text-xs font-medium whitespace-nowrap ${res.ok ? 'text-teal-700' : 'text-red-700'}`}>
                      {res.ok ? 'Success' : 'Failed'}
                      {res.status ? ` · HTTP ${res.status}` : ''}
                      {res.latencyMs !== undefined ? ` · ${res.latencyMs} ms` : ''}
                      {res.transport ? ` · ${res.transport === 'proxy' ? 'Proxy' : 'Direct'}` : ''}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">{res.summary}</p>
                  {res.fallbackReason && (
                    <p className="text-xs text-amber-800">
                      Proxy fallback used because direct request failed: {res.fallbackReason}
                    </p>
                  )}
                  {res.detail && (
                    <p className="text-xs font-mono text-red-700">{res.detail}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-slate-600 shrink-0 mt-0.5" />
          <div className="space-y-2 text-sm text-slate-600">
            <h2 className="text-base font-semibold text-slate-900">MCP Integration Context</h2>
            <p>
              This dashboard communicates exclusively with your FastAPI REST endpoints (<span className="font-mono text-slate-800">/data.csv</span> and <span className="font-mono text-slate-800">/predict</span>). It does not call the n8n MCP endpoint directly, and no MCP bearer tokens or credentials are stored in frontend code.
            </p>
            <p className="text-xs text-slate-500 font-mono break-all">
              Reference MCP server: {MCP_REFERENCE_ENDPOINT} · Tool: {MCP_TOOL_NAME}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
