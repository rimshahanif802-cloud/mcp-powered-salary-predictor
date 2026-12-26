import {useMemo, useState} from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {ArrowRight, AlertCircle, RefreshCw, Upload} from 'lucide-react';
import {
  computeSummaryStats,
  formatPKR,
  formatPKRCompact,
  groupSalaryBy,
  groupSalaryByNumeric,
} from '../lib/analytics';
import {EDUCATION_OPTIONS} from '../types';
import type {DatasetFilters, SalaryRecord} from '../types';
import {FilterBar} from './FilterBar';

interface OverviewViewProps {
  allRecords: SalaryRecord[];
  filteredRecords: SalaryRecord[];
  filters: DatasetFilters;
  onFiltersChange: (next: DatasetFilters) => void;
  onResetFilters: () => void;
  educationOptions: string[];
  roleOptions: string[];
  cityOptions: string[];
  maxAvailableExperience: number;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenUpload: () => void;
  onOpenPredictor: () => void;
}

type BreakdownTab = 'city' | 'education' | 'skills';

export function OverviewView({
  allRecords,
  filteredRecords,
  filters,
  onFiltersChange,
  onResetFilters,
  educationOptions,
  roleOptions,
  cityOptions,
  maxAvailableExperience,
  loading,
  error,
  onRetry,
  onOpenUpload,
  onOpenPredictor,
}: OverviewViewProps) {
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('city');

  const stats = useMemo(() => computeSummaryStats(filteredRecords), [filteredRecords]);
  const byRole = useMemo(() => groupSalaryBy(filteredRecords, 'job_role'), [filteredRecords]);
  const byCity = useMemo(() => groupSalaryBy(filteredRecords, 'city'), [filteredRecords]);
  const byEducation = useMemo(
    () => groupSalaryBy(filteredRecords, 'education', EDUCATION_OPTIONS),
    [filteredRecords]
  );
  const bySkills = useMemo(() => groupSalaryByNumeric(filteredRecords, 'skills'), [filteredRecords]);
  const byExperience = useMemo(
    () => groupSalaryByNumeric(filteredRecords, 'experience'),
    [filteredRecords]
  );

  const breakdownData = useMemo<{label: string; count: number; avgSalary: number; avgPredicted: number | null}[]>(() => {
    if (breakdownTab === 'city') return byCity;
    if (breakdownTab === 'education') return byEducation;
    return bySkills;
  }, [breakdownTab, byCity, byEducation, bySkills]);

  if (loading && allRecords.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[108px] rounded-xl border border-slate-200 bg-white p-5 animate-pulse">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-36 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-28 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="h-[360px] rounded-xl border border-slate-200 bg-white p-5 animate-pulse">
          <div className="h-4 w-48 rounded bg-slate-200" />
          <div className="mt-6 h-[270px] rounded-lg bg-slate-100" />
        </div>
      </div>
    );
  }

  if (error && allRecords.length === 0) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-red-600" />
        <h2 className="mt-4 text-lg font-semibold text-slate-900">Unable to load dataset</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">{error}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Retry Backend
          </button>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Upload className="h-4 w-4" />
            Upload CSV Manually
          </button>
        </div>
      </div>
    );
  }

  const avgDelta =
    stats.avgPredicted !== null ? Math.round(stats.avgPredicted - stats.avgSalary) : null;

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

      {filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900">No matching salary records</h3>
          <p className="mt-1 text-sm text-slate-600">
            Adjust or reset your active filters to view compensation analytics.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Average Monthly Salary</p>
              <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatPKR(stats.avgSalary)}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.avgPredicted !== null
                  ? `Predicted avg ${formatPKR(stats.avgPredicted)}`
                  : `Mean experience ${stats.avgExperience.toFixed(1)} yrs`}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Median Monthly Salary</p>
              <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatPKR(stats.medianSalary)}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Annualized {formatPKR(stats.medianSalary * 12)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Observed Salary Range</p>
              <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatPKRCompact(stats.minSalary)} – {formatPKRCompact(stats.maxSalary)}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {formatPKR(stats.minSalary)} to {formatPKR(stats.maxSalary)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Dataset Records</p>
              <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {stats.count.toLocaleString('en-PK')}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Avg {stats.avgSkills.toFixed(1)} skills
                {avgDelta !== null && (
                  <>
                    {' · '}
                    Mean diff {avgDelta >= 0 ? `+${avgDelta.toLocaleString('en-PK')}` : avgDelta.toLocaleString('en-PK')} PKR
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Average Salary by Job Role</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Monthly PKR across {byRole.length} role{byRole.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byRole} layout="vertical" margin={{top: 4, right: 20, left: 12, bottom: 4}}>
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
                      dataKey="label"
                      width={132}
                      tick={{fontSize: 12, fill: '#334155'}}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => formatPKR(Number(value ?? 0))}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{fontSize: '12px'}} />
                    <Bar dataKey="avgSalary" name="Actual Avg" fill="#0f766e" radius={[0, 4, 4, 0]} barSize={stats.hasPredicted ? 12 : 20} />
                    {stats.hasPredicted && (
                      <Bar dataKey="avgPredicted" name="Predicted Avg" fill="#94a3b8" radius={[0, 4, 4, 0]} barSize={12} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Salary Breakdown {breakdownTab === 'city' ? 'by City' : breakdownTab === 'education' ? 'by Education' : 'by Skills Count'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Monthly PKR averages computed from active dataset
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Salary breakdown dimension">
                  {([
                    {id: 'city', label: 'City'},
                    {id: 'education', label: 'Education'},
                    {id: 'skills', label: 'Skills'},
                  ] as {id: BreakdownTab; label: string}[]).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={breakdownTab === tab.id}
                      onClick={() => setBreakdownTab(tab.id)}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        breakdownTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={breakdownData} margin={{top: 8, right: 16, left: 8, bottom: 4}}>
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
                      formatter={(value) => formatPKR(Number(value ?? 0))}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{fontSize: '12px'}} />
                    <Bar dataKey="avgSalary" name="Actual Avg" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={44} />
                    {stats.hasPredicted && (
                      <Bar dataKey="avgPredicted" name="Predicted Avg" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={44} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Salary Progression by Experience</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Average monthly PKR across years of experience
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPredictor}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Estimate Custom Profile
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={byExperience} margin={{top: 8, right: 20, left: 8, bottom: 4}}>
                  <defs>
                    <linearGradient id="salaryActualFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f766e" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#0f766e" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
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
                    formatter={(value) => formatPKR(Number(value ?? 0))}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{fontSize: '12px'}} />
                  <Area
                    type="monotone"
                    dataKey="avgSalary"
                    name="Actual Avg"
                    stroke="#0f766e"
                    strokeWidth={2.2}
                    fill="url(#salaryActualFill)"
                  />
                  {stats.hasPredicted && (
                    <Area
                      type="monotone"
                      dataKey="avgPredicted"
                      name="Predicted Avg"
                      stroke="#475569"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      fill="none"
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
