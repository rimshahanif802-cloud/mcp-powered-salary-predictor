import {useEffect, useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {formatPKR} from '../lib/analytics';
import {serializeSalaryCsv} from '../lib/csvParser';
import type {DatasetFilters, DatasetSource, SalaryRecord} from '../types';
import {FilterBar} from './FilterBar';

interface DatasetViewProps {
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
  datasetSource: DatasetSource;
  uploadedFileName: string | null;
  onOpenUpload: () => void;
  onReloadBackend: () => void;
  loading: boolean;
  error: string | null;
}

type SortKey = 'id' | 'job_role' | 'education' | 'city' | 'experience' | 'skills' | 'salary' | 'predicted_salary';

export function DatasetView({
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
  datasetSource,
  uploadedFileName,
  onOpenUpload,
  onReloadBackend,
  loading,
  error,
}: DatasetViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    setPage(1);
  }, [filters, sortKey, sortDir, pageSize]);

  const sortedRecords = useMemo(() => {
    const copy = [...filteredRecords];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredRecords, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedRecords.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'salary' || key === 'predicted_salary' || key === 'experience' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-teal-700" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-teal-700" />
    );
  };

  const handleDownloadCsv = () => {
    const csv = serializeSalaryCsv(sortedRecords, hasPredictedColumn);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `salary-dataset-${sortedRecords.length}-rows.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {datasetSource === 'upload' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>
            Viewing manually uploaded CSV{uploadedFileName ? ` (${uploadedFileName})` : ''}. Live FastAPI dataset is paused.
          </span>
          <button
            type="button"
            onClick={onReloadBackend}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Switch to Live Backend
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Browse, filter, sort, upload, and export real salary records.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload CSV
          </button>
          <button
            type="button"
            disabled={sortedRecords.length === 0}
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Filtered CSV
          </button>
        </div>
      </div>

      <FilterBar
        filters={filters}
        onChange={onFiltersChange}
        onReset={onResetFilters}
        educationOptions={educationOptions}
        roleOptions={roleOptions}
        cityOptions={cityOptions}
        maxAvailableExperience={maxAvailableExperience}
        showSearch
        totalCount={allRecords.length}
        filteredCount={filteredRecords.length}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading && allRecords.length === 0 ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-9 rounded bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : allRecords.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="text-base font-semibold text-slate-900">No dataset loaded</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              {error ?? 'Retry fetching /data.csv from the FastAPI backend or upload a CSV file manually.'}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                onClick={onReloadBackend}
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                Retry Backend
              </button>
              <button
                type="button"
                onClick={onOpenUpload}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Upload CSV
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr className="text-left text-xs font-medium text-slate-600">
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('id')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        # {renderSortIcon('id')}
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('job_role')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Job Role {renderSortIcon('job_role')}
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('education')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Education {renderSortIcon('education')}
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('city')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        City {renderSortIcon('city')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('experience')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Exp (yrs) {renderSortIcon('experience')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('skills')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Skills {renderSortIcon('skills')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => toggleSort('salary')} className="inline-flex items-center gap-1 hover:text-slate-900">
                        Actual Salary {renderSortIcon('salary')}
                      </button>
                    </th>
                    {hasPredictedColumn && (
                      <>
                        <th className="px-4 py-3 text-right whitespace-nowrap">
                          <button type="button" onClick={() => toggleSort('predicted_salary')} className="inline-flex items-center gap-1 hover:text-slate-900">
                            Predicted {renderSortIcon('predicted_salary')}
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">Variance</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageRows.length === 0 ? (
                    <tr>
                      <td colSpan={hasPredictedColumn ? 9 : 7} className="px-4 py-10 text-center text-sm text-slate-500">
                        No records match your current search or filter criteria.
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((row) => {
                      const diff =
                        row.predicted_salary !== null ? row.predicted_salary - row.salary : null;
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                            {row.id}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                            {row.job_role}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{row.education}</td>
                          <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{row.city}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                            {row.experience}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                            {row.skills}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                            {formatPKR(row.salary)}
                          </td>
                          {hasPredictedColumn && (
                            <>
                              <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                                {row.predicted_salary !== null ? formatPKR(row.predicted_salary) : '—'}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                                  diff === null
                                    ? 'text-slate-400'
                                    : Math.abs(diff) <= row.salary * 0.1
                                      ? 'text-teal-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {diff === null
                                  ? '—'
                                  : `${diff >= 0 ? '+' : ''}${Math.round(diff).toLocaleString('en-PK')}`}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>Rows per page</span>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>

              <div className="flex items-center gap-3 tabular-nums">
                <span>
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
