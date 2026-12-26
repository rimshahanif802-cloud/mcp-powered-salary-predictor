import {useMemo} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {AlertCircle, Upload} from 'lucide-react';
import {computeModelMetrics, formatPKR, formatPKRCompact} from '../lib/analytics';
import type {DatasetFilters, SalaryRecord} from '../types';
import {FilterBar} from './FilterBar';

interface ModelAccuracyViewProps {
  allRecords: SalaryRecord[];
  filteredRecords: SalaryRecord[];
  filters: DatasetFilters;
  onFiltersChange: (next: DatasetFilters) => void;
  onResetFilters: () => void;
  educationOptions: string[];
  roleOptions: string[];
  cityOptions: string[];
  maxAvailableExperience: number;
  hasPredictedColumn: boolean;
  onOpenUpload: () => void;
}

export function ModelAccuracyView({
  allRecords,
  filteredRecords,
  filters,
  onFiltersChange,
  onResetFilters,
  educationOptions,
  roleOptions,
  cityOptions,
  maxAvailableExperience,
  hasPredictedColumn,
  onOpenUpload,
}: ModelAccuracyViewProps) {
  const metrics = useMemo(() => computeModelMetrics(filteredRecords), [filteredRecords]);

  const scatterData = useMemo(() => {
    const paired = filteredRecords.filter(
      (r): r is SalaryRecord & {predicted_salary: number} =>
        r.predicted_salary !== null && Number.isFinite(r.predicted_salary)
    );
    const maxPoints = 450;
    if (paired.length <= maxPoints) {
      return paired.map((r) => ({
        actual: r.salary,
        predicted: r.predicted_salary,
        role: r.job_role,
        city: r.city,
        error: r.predicted_salary - r.salary,
      }));
    }
    const step = paired.length / maxPoints;
    const sampled = [];
    for (let i = 0; i < maxPoints; i++) {
      const r = paired[Math.floor(i * step)];
      sampled.push({
        actual: r.salary,
        predicted: r.predicted_salary,
        role: r.job_role,
        city: r.city,
        error: r.predicted_salary - r.salary,
      });
    }
    return sampled;
  }, [filteredRecords]);

  const axisBounds = useMemo(() => {
    if (scatterData.length === 0) return [0, 500000];
    let min = Infinity;
    let max = -Infinity;
    for (const pt of scatterData) {
      if (pt.actual < min) min = pt.actual;
      if (pt.predicted < min) min = pt.predicted;
      if (pt.actual > max) max = pt.actual;
      if (pt.predicted > max) max = pt.predicted;
    }
    const pad = Math.round((max - min) * 0.06);
    return [Math.max(0, Math.floor((min - pad) / 10000) * 10000), Math.ceil((max + pad) / 10000) * 10000];
  }, [scatterData]);

  if (allRecords.length === 0 || !hasPredictedColumn) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <AlertCircle className="mx-auto h-9 w-9 text-slate-500" />
        <h2 className="mt-4 text-base font-semibold text-slate-900">
          Model diagnostics unavailable
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
          This view computes MAE, RMSE, and R² directly from the <span className="font-mono">salary</span> and <span className="font-mono">predicted_salary</span> columns in the dataset.
        </p>
        <button
          type="button"
          onClick={onOpenUpload}
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Upload className="h-4 w-4" />
          Upload CSV with predicted_salary
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <FilterBar
        filters={filters}
        onChange={onFiltersChange}
        onReset={onResetFilters}
        educationOptions={educationOptions}
        roleOptions={roleOptions}
        cityOptions={cityOptions}
        maxAvailableExperience={maxAvailableExperience}
        totalCount={allRecords.length}
        filteredCount={filteredRecords.length}
      />

      {!metrics ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">No paired actual/predicted rows match the active filters.</p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Mean Absolute Error (MAE)</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatPKR(metrics.mae)}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                MAPE {metrics.mape.toFixed(1)}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Root Mean Squared Error</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatPKR(metrics.rmse)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Penalizes larger outliers
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">R² Coefficient</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {metrics.r2.toFixed(3)}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Across {metrics.sampleCount.toLocaleString('en-PK')} rows
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Predictions Within ±10%</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {metrics.within10Pct.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Of filtered dataset rows
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900">Actual vs Predicted Salary</h2>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {scatterData.length < metrics.sampleCount
                    ? `Showing ${scatterData.length} evenly sampled points of ${metrics.sampleCount.toLocaleString('en-PK')} rows · diagonal marks exact match`
                    : `All ${scatterData.length.toLocaleString('en-PK')} rows · diagonal marks exact match`}
                </p>
              </div>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{top: 10, right: 20, bottom: 16, left: 8}}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      dataKey="actual"
                      name="Actual"
                      domain={axisBounds}
                      tickFormatter={(v: number) => formatPKRCompact(v)}
                      tick={{fontSize: 12, fill: '#64748b'}}
                      label={{value: 'Actual Salary (PKR)', position: 'insideBottom', offset: -10, fontSize: 11, fill: '#475569'}}
                    />
                    <YAxis
                      type="number"
                      dataKey="predicted"
                      name="Predicted"
                      domain={axisBounds}
                      tickFormatter={(v: number) => formatPKRCompact(v)}
                      tick={{fontSize: 12, fill: '#64748b'}}
                      width={52}
                    />
                    <ReferenceLine
                      segment={[
                        {x: axisBounds[0], y: axisBounds[0]},
                        {x: axisBounds[1], y: axisBounds[1]},
                      ]}
                      stroke="#475569"
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                    />
                    <Tooltip
                      cursor={{strokeDasharray: '3 3'}}
                      content={({active, payload}) => {
                        if (!active || !payload || !payload.length) return null;
                        const pt = payload[0].payload as {
                          actual: number;
                          predicted: number;
                          role: string;
                          city: string;
                          error: number;
                        };
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
                            <p className="font-semibold text-slate-900">{pt.role} · {pt.city}</p>
                            <p className="mt-1 font-mono tabular-nums text-slate-700">Actual: {formatPKR(pt.actual)}</p>
                            <p className="font-mono tabular-nums text-teal-800">Predicted: {formatPKR(pt.predicted)}</p>
                            <p className="font-mono tabular-nums text-slate-500">
                              Diff: {pt.error >= 0 ? '+' : ''}{formatPKR(pt.error)}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Scatter data={scatterData} fill="#0f766e" fillOpacity={0.48} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900">Mean Absolute Error by Role</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Lower values indicate closer prediction accuracy
                </p>
              </div>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.roleErrors} layout="vertical" margin={{top: 8, right: 20, left: 12, bottom: 4}}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v: number) => formatPKRCompact(v)}
                      tick={{fontSize: 12, fill: '#64748b'}}
                      axisLine={{stroke: '#cbd5e1'}}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="role"
                      width={132}
                      tick={{fontSize: 12, fill: '#334155'}}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [formatPKR(Number(value ?? 0)), 'MAE']}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="mae" fill="#334155" radius={[0, 4, 4, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
