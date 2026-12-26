import {useMemo, useState} from 'react';
import type {FormEvent} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {ApiClientError, requestSalaryPrediction, validatePredictInputs} from '../lib/apiClient';
import {formatPKR, formatPKRCompact, mean} from '../lib/analytics';
import {
  CITY_OPTIONS,
  EDUCATION_OPTIONS,
  JOB_ROLE_OPTIONS,
} from '../types';
import type {
  ApiMeta,
  ConnectionMode,
  PredictionHistoryItem,
  PredictRequestPayload,
  SalaryRecord,
} from '../types';

interface PredictorViewProps {
  apiBaseUrl: string;
  connectionMode: ConnectionMode;
  datasetRecords: SalaryRecord[];
  history: PredictionHistoryItem[];
  onRecordPrediction: (item: PredictionHistoryItem) => void;
  onClearHistory: () => void;
  onOpenSettings: () => void;
}

interface PredictionResultState {
  monthlySalaryPkr: number;
  request: PredictRequestPayload;
  rawResponse: Record<string, unknown>;
  meta: ApiMeta;
}

export function PredictorView({
  apiBaseUrl,
  connectionMode,
  datasetRecords,
  history,
  onRecordPrediction,
  onClearHistory,
  onOpenSettings,
}: PredictorViewProps) {
  const [experience, setExperience] = useState('3');
  const [education, setEducation] = useState<string>('Bachelors');
  const [jobRole, setJobRole] = useState<string>('Software Engineer');
  const [city, setCity] = useState<string>('Islamabad');
  const [skills, setSkills] = useState('5');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<{message: string; detail?: string; code?: string} | null>(null);
  const [result, setResult] = useState<PredictionResultState | null>(null);
  const [showInspector, setShowInspector] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setApiError(null);

    const validation = validatePredictInputs({
      experience,
      education,
      job_role: jobRole,
      city,
      skills,
    });

    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await requestSalaryPrediction(apiBaseUrl, validation.payload, connectionMode);
      const item: PredictionHistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: response.meta.fetchedAt,
        request: validation.payload,
        monthly_salary_pkr: response.data.monthly_salary_pkr,
        transport: response.meta.transport,
        latencyMs: response.meta.latencyMs,
        status: response.meta.status,
      };
      setResult({
        monthlySalaryPkr: response.data.monthly_salary_pkr,
        request: validation.payload,
        rawResponse: response.data.raw,
        meta: response.meta,
      });
      onRecordPrediction(item);
    } catch (err) {
      setResult(null);
      if (err instanceof ApiClientError) {
        setApiError({
          message: err.message,
          detail: err.directError
            ? `Direct browser request failed first: ${err.directError}`
            : err.status
              ? `HTTP status ${err.status} (${err.code})`
              : err.code,
          code: err.code,
        });
      } else {
        setApiError({
          message: err instanceof Error ? err.message : 'Unexpected error while predicting salary.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setExperience('3');
    setEducation('Bachelors');
    setJobRole('Software Engineer');
    setCity('Islamabad');
    setSkills('5');
    setFieldErrors({});
    setApiError(null);
  };

  const benchmarkComparison = useMemo(() => {
    if (!result || datasetRecords.length === 0) return null;
    const roleRows = datasetRecords.filter((r) => r.job_role === result.request.job_role);
    const cityRows = datasetRecords.filter((r) => r.city === result.request.city);
    const similarRows = datasetRecords.filter(
      (r) =>
        r.job_role === result.request.job_role &&
        r.city === result.request.city &&
        r.education === result.request.education
    );

    const bars = [
      {
        label: 'Your Prediction',
        value: Math.round(result.monthlySalaryPkr),
        fill: '#0f766e',
        count: 1,
      },
    ];

    if (similarRows.length > 0) {
      bars.push({
        label: 'Exact Cohort Avg',
        value: Math.round(mean(similarRows.map((r) => r.salary))),
        fill: '#334155',
        count: similarRows.length,
      });
    }
    if (roleRows.length > 0) {
      bars.push({
        label: 'Role Avg',
        value: Math.round(mean(roleRows.map((r) => r.salary))),
        fill: '#64748b',
        count: roleRows.length,
      });
    }
    if (cityRows.length > 0) {
      bars.push({
        label: 'City Avg',
        value: Math.round(mean(cityRows.map((r) => r.salary))),
        fill: '#94a3b8',
        count: cityRows.length,
      });
    }
    bars.push({
      label: 'Dataset Avg',
      value: Math.round(mean(datasetRecords.map((r) => r.salary))),
      fill: '#cbd5e1',
      count: datasetRecords.length,
    });

    return {
      bars,
      roleCount: roleRows.length,
      cityCount: cityRows.length,
      similarCount: similarRows.length,
    };
  }, [result, datasetRecords]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Candidate Profile</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Submits directly to <span className="font-mono">POST /predict</span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Defaults
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="pred-role" className="block text-sm font-medium text-slate-700 mb-1.5">
                Job Role
              </label>
              <select
                id="pred-role"
                value={jobRole}
                onChange={(e) => setJobRole(e.target.value)}
                className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none ${
                  fieldErrors.job_role ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-teal-600'
                }`}
              >
                {JOB_ROLE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {fieldErrors.job_role && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.job_role}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pred-education" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Education
                </label>
                <select
                  id="pred-education"
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none ${
                    fieldErrors.education ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-teal-600'
                  }`}
                >
                  {EDUCATION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {fieldErrors.education && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.education}</p>
                )}
              </div>

              <div>
                <label htmlFor="pred-city" className="block text-sm font-medium text-slate-700 mb-1.5">
                  City
                </label>
                <select
                  id="pred-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none ${
                    fieldErrors.city ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-teal-600'
                  }`}
                >
                  {CITY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {fieldErrors.city && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.city}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pred-experience" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Experience (Years)
                </label>
                <input
                  id="pred-experience"
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={experience}
                  onChange={(e) => {
                    setExperience(e.target.value);
                    if (fieldErrors.experience) {
                      setFieldErrors((prev) => ({...prev, experience: ''}));
                    }
                  }}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none ${
                    fieldErrors.experience ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-teal-600'
                  }`}
                />
                {fieldErrors.experience ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.experience}</p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">Must be 0 or greater</p>
                )}
              </div>

              <div>
                <label htmlFor="pred-skills" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Skills Count
                </label>
                <input
                  id="pred-skills"
                  type="number"
                  min={1}
                  step="any"
                  inputMode="decimal"
                  value={skills}
                  onChange={(e) => {
                    setSkills(e.target.value);
                    if (fieldErrors.skills) {
                      setFieldErrors((prev) => ({...prev, skills: ''}));
                    }
                  }}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none ${
                    fieldErrors.skills ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-teal-600'
                  }`}
                />
                {fieldErrors.skills ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.skills}</p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">Must be 1 or greater</p>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Predicting Salary...
              </>
            ) : (
              'Predict Monthly Salary'
            )}
          </button>

          <p className="text-xs text-slate-500 break-all">
            Target: <span className="font-mono text-slate-700">{apiBaseUrl.replace(/\/+$/, '')}/predict</span>
          </p>
        </form>

        <div className="lg:col-span-7 space-y-6">
          {apiError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-900"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold">Prediction request failed</h3>
                  <p className="mt-1 text-sm text-red-800">{apiError.message}</p>
                  {apiError.detail && (
                    <p className="mt-1.5 text-xs text-red-700 font-mono">{apiError.detail}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={(e) => void handleSubmit(e)}
                      className="rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-800 transition-colors"
                    >
                      Retry Request
                    </button>
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="rounded-lg border border-red-300 bg-white px-3.5 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 transition-colors"
                    >
                      Check Backend URL
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {result ? (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-teal-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Live Prediction Returned</span>
                  </div>
                  <p className="mt-2 font-mono text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">
                    {formatPKR(result.monthlySalaryPkr)}
                  </p>
                  <p className="mt-1.5 text-sm text-slate-600 tabular-nums">
                    Estimated annual compensation: <span className="font-mono font-medium text-slate-900">{formatPKR(result.monthlySalaryPkr * 12)}</span>
                  </p>
                </div>
                <div className="text-right text-xs text-slate-500 space-y-1">
                  <p className="font-mono text-slate-700">HTTP {result.meta.status}</p>
                  <p>{result.meta.transport === 'proxy' ? 'Server Proxy' : 'Direct Fetch'} · {result.meta.latencyMs} ms</p>
                  <p>{new Date(result.meta.fetchedAt).toLocaleTimeString()}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>{result.request.job_role}</span>
                <span aria-hidden="true">·</span>
                <span>{result.request.education}</span>
                <span aria-hidden="true">·</span>
                <span>{result.request.city}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{result.request.experience} yrs exp</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{result.request.skills} skills</span>
              </div>

              {result.meta.fallbackReason && (
                <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Routed via server-side proxy after direct browser fetch was blocked: {result.meta.fallbackReason}
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowInspector((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                >
                  {showInspector ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showInspector ? 'Hide' : 'Inspect'} Request & Response JSON
                </button>
                {showInspector && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500 mb-1">Request Body</p>
                      <pre className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs font-mono text-slate-800 overflow-x-auto">
                        {JSON.stringify(result.request, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500 mb-1">Backend Response</p>
                      <pre className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs font-mono text-slate-800 overflow-x-auto">
                        {JSON.stringify(result.rawResponse, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </section>
          ) : (
            !apiError && (
              <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                <h3 className="text-base font-semibold text-slate-900">Ready to predict monthly compensation</h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                  Adjust the candidate parameters on the left and submit to receive a live PKR estimate from the FastAPI model endpoint.
                </p>
              </section>
            )
          )}

          {benchmarkComparison && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-base font-semibold text-slate-900">Comparison Against Dataset</h3>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                Based on {datasetRecords.length.toLocaleString('en-PK')} loaded rows
                {benchmarkComparison.similarCount > 0 && ` · ${benchmarkComparison.similarCount} exact cohort match${benchmarkComparison.similarCount === 1 ? '' : 'es'}`}
              </p>
              <div className="mt-4 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={benchmarkComparison.bars} margin={{top: 8, right: 16, left: 8, bottom: 4}}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{fontSize: 12, fill: '#334155'}}
                      axisLine={{stroke: '#cbd5e1'}}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => formatPKRCompact(v)}
                      tick={{fontSize: 12, fill: '#64748b'}}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip
                      formatter={(value) => [formatPKR(Number(value ?? 0)), 'Monthly Salary']}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={52}>
                      {benchmarkComparison.bars.map((entry) => (
                        <Cell key={entry.label} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Live Predictions</h3>
              <p className="text-xs text-slate-500">
                Responses returned by <span className="font-mono">POST /predict</span> during your sessions
              </p>
            </div>
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-red-700 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-600">
                  <th className="px-5 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Education</th>
                  <th className="px-4 py-2.5">City</th>
                  <th className="px-4 py-2.5 text-right">Exp</th>
                  <th className="px-4 py-2.5 text-right">Skills</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-5 py-2.5 text-right">Predicted Salary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">{item.request.job_role}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{item.request.education}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{item.request.city}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{item.request.experience} yr</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{item.request.skills}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {item.transport === 'proxy' ? 'Proxy' : 'Direct'} · HTTP {item.status}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-teal-800 whitespace-nowrap">
                      {formatPKR(item.monthly_salary_pkr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
