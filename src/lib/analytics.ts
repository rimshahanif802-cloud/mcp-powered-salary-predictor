import type {SalaryRecord} from '../types';

export function formatPKR(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `PKR ${Math.round(value).toLocaleString('en-PK')}`;
}

export function formatPKRCompact(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}k`;
  return `${Math.round(value)}`;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i];
  return sum / values.length;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export interface SummaryStats {
  count: number;
  avgSalary: number;
  medianSalary: number;
  minSalary: number;
  maxSalary: number;
  avgPredicted: number | null;
  avgExperience: number;
  avgSkills: number;
  hasPredicted: boolean;
}

export function computeSummaryStats(records: SalaryRecord[]): SummaryStats {
  if (records.length === 0) {
    return {
      count: 0,
      avgSalary: 0,
      medianSalary: 0,
      minSalary: 0,
      maxSalary: 0,
      avgPredicted: null,
      avgExperience: 0,
      avgSkills: 0,
      hasPredicted: false,
    };
  }

  const salaries = records.map((r) => r.salary);
  const predicted = records
    .map((r) => r.predicted_salary)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  let min = salaries[0];
  let max = salaries[0];
  for (let i = 1; i < salaries.length; i++) {
    if (salaries[i] < min) min = salaries[i];
    if (salaries[i] > max) max = salaries[i];
  }

  return {
    count: records.length,
    avgSalary: mean(salaries),
    medianSalary: median(salaries),
    minSalary: min,
    maxSalary: max,
    avgPredicted: predicted.length > 0 ? mean(predicted) : null,
    avgExperience: mean(records.map((r) => r.experience)),
    avgSkills: mean(records.map((r) => r.skills)),
    hasPredicted: predicted.length > 0,
  };
}

export interface GroupedSalaryDatum {
  label: string;
  count: number;
  avgSalary: number;
  avgPredicted: number | null;
  minSalary: number;
  maxSalary: number;
}

export function groupSalaryBy(
  records: SalaryRecord[],
  key: 'job_role' | 'city' | 'education',
  orderedLabels?: readonly string[]
): GroupedSalaryDatum[] {
  const buckets = new Map<string, SalaryRecord[]>();
  for (const r of records) {
    const label = r[key];
    const existing = buckets.get(label);
    if (existing) existing.push(r);
    else buckets.set(label, [r]);
  }

  const results: GroupedSalaryDatum[] = [];
  for (const [label, rows] of buckets.entries()) {
    const salaries = rows.map((r) => r.salary);
    const preds = rows
      .map((r) => r.predicted_salary)
      .filter((v): v is number => v !== null && Number.isFinite(v));

    results.push({
      label,
      count: rows.length,
      avgSalary: Math.round(mean(salaries)),
      avgPredicted: preds.length > 0 ? Math.round(mean(preds)) : null,
      minSalary: Math.min(...salaries),
      maxSalary: Math.max(...salaries),
    });
  }

  if (orderedLabels) {
    results.sort((a, b) => {
      const ia = orderedLabels.indexOf(a.label);
      const ib = orderedLabels.indexOf(b.label);
      if (ia === -1 && ib === -1) return b.avgSalary - a.avgSalary;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  } else {
    results.sort((a, b) => b.avgSalary - a.avgSalary);
  }

  return results;
}

export interface NumericTrendDatum {
  value: number;
  label: string;
  count: number;
  avgSalary: number;
  avgPredicted: number | null;
}

export function groupSalaryByNumeric(
  records: SalaryRecord[],
  key: 'experience' | 'skills'
): NumericTrendDatum[] {
  const buckets = new Map<number, SalaryRecord[]>();
  for (const r of records) {
    const v = Math.round(r[key]);
    const list = buckets.get(v);
    if (list) list.push(r);
    else buckets.set(v, [r]);
  }

  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([value, rows]) => {
      const salaries = rows.map((r) => r.salary);
      const preds = rows
        .map((r) => r.predicted_salary)
        .filter((v): v is number => v !== null && Number.isFinite(v));
      return {
        value,
        label: key === 'experience' ? `${value} yr` : `${value}`,
        count: rows.length,
        avgSalary: Math.round(mean(salaries)),
        avgPredicted: preds.length > 0 ? Math.round(mean(preds)) : null,
      };
    });
}

export interface ModelMetrics {
  sampleCount: number;
  mae: number;
  rmse: number;
  r2: number;
  mape: number;
  within10Pct: number;
  roleErrors: {role: string; mae: number; count: number; avgActual: number; avgPredicted: number}[];
}

export function computeModelMetrics(records: SalaryRecord[]): ModelMetrics | null {
  const paired = records.filter(
    (r): r is SalaryRecord & {predicted_salary: number} =>
      r.predicted_salary !== null && Number.isFinite(r.predicted_salary)
  );
  if (paired.length === 0) return null;

  const actualMean = mean(paired.map((r) => r.salary));
  let sumAbs = 0;
  let sumSq = 0;
  let sumTot = 0;
  let sumPct = 0;
  let within10 = 0;

  const roleMap = new Map<string, {abs: number[]; actual: number[]; predicted: number[]}>();

  for (const r of paired) {
    const err = r.salary - r.predicted_salary;
    const absErr = Math.abs(err);
    sumAbs += absErr;
    sumSq += err * err;
    sumTot += (r.salary - actualMean) * (r.salary - actualMean);
    const pct = r.salary !== 0 ? absErr / Math.abs(r.salary) : 0;
    sumPct += pct;
    if (pct <= 0.1) within10++;

    let bucket = roleMap.get(r.job_role);
    if (!bucket) {
      bucket = {abs: [], actual: [], predicted: []};
      roleMap.set(r.job_role, bucket);
    }
    bucket.abs.push(absErr);
    bucket.actual.push(r.salary);
    bucket.predicted.push(r.predicted_salary);
  }

  const n = paired.length;
  const roleErrors = [...roleMap.entries()]
    .map(([role, b]) => ({
      role,
      mae: Math.round(mean(b.abs)),
      count: b.abs.length,
      avgActual: Math.round(mean(b.actual)),
      avgPredicted: Math.round(mean(b.predicted)),
    }))
    .sort((a, b) => a.mae - b.mae);

  return {
    sampleCount: n,
    mae: sumAbs / n,
    rmse: Math.sqrt(sumSq / n),
    r2: sumTot > 0 ? 1 - sumSq / sumTot : 0,
    mape: (sumPct / n) * 100,
    within10Pct: (within10 / n) * 100,
    roleErrors,
  };
}
