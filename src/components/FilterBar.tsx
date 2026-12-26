import {RotateCcw, Search} from 'lucide-react';
import type {DatasetFilters} from '../types';

interface FilterBarProps {
  filters: DatasetFilters;
  onChange: (next: DatasetFilters) => void;
  onReset: () => void;
  educationOptions: string[];
  roleOptions: string[];
  cityOptions: string[];
  maxAvailableExperience: number;
  showSearch?: boolean;
  totalCount: number;
  filteredCount: number;
}

export function FilterBar({
  filters,
  onChange,
  onReset,
  educationOptions,
  roleOptions,
  cityOptions,
  maxAvailableExperience,
  showSearch = false,
  totalCount,
  filteredCount,
}: FilterBarProps) {
  const hasActiveFilters =
    filters.search !== '' ||
    filters.education !== 'all' ||
    filters.job_role !== 'all' ||
    filters.city !== 'all' ||
    filters.minExperience > 0 ||
    filters.maxExperience < maxAvailableExperience;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 xl:grid-cols-6">
        {showSearch && (
          <div className="sm:col-span-2 lg:col-span-2 xl:col-span-2">
            <label htmlFor="dataset-search" className="block text-xs font-medium text-slate-600 mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="dataset-search"
                type="text"
                value={filters.search}
                onChange={(e) => onChange({...filters, search: e.target.value})}
                placeholder="Role, city, or education..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="filter-role" className="block text-xs font-medium text-slate-600 mb-1">
            Job Role
          </label>
          <select
            id="filter-role"
            value={filters.job_role}
            onChange={(e) => onChange({...filters, job_role: e.target.value})}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">All roles</option>
            {roleOptions.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-education" className="block text-xs font-medium text-slate-600 mb-1">
            Education
          </label>
          <select
            id="filter-education"
            value={filters.education}
            onChange={(e) => onChange({...filters, education: e.target.value})}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">All levels</option>
            {educationOptions.map((edu) => (
              <option key={edu} value={edu}>
                {edu}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-city" className="block text-xs font-medium text-slate-600 mb-1">
            City
          </label>
          <select
            id="filter-city"
            value={filters.city}
            onChange={(e) => onChange({...filters, city: e.target.value})}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">All cities</option>
            {cityOptions.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-max-exp" className="block text-xs font-medium text-slate-600 mb-1">
            Experience (0–{filters.maxExperience} yr)
          </label>
          <div className="flex items-center gap-2 h-[38px]">
            <input
              id="filter-max-exp"
              type="range"
              min={0}
              max={Math.max(maxAvailableExperience, 1)}
              value={Math.min(filters.maxExperience, Math.max(maxAvailableExperience, 1))}
              onChange={(e) =>
                onChange({...filters, maxExperience: Number(e.target.value)})
              }
              className="w-full accent-teal-700"
            />
          </div>
        </div>

        {!showSearch && (
          <div className="flex items-end justify-between lg:justify-end gap-3 xl:col-span-2">
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              Showing {filteredCount.toLocaleString('en-PK')} of {totalCount.toLocaleString('en-PK')}
            </span>
            <button
              type="button"
              onClick={onReset}
              disabled={!hasActiveFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        )}
      </div>

      {showSearch && (
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
          <span className="text-xs text-slate-500 tabular-nums">
            Showing {filteredCount.toLocaleString('en-PK')} of {totalCount.toLocaleString('en-PK')} records
          </span>
          <button
            type="button"
            onClick={onReset}
            disabled={!hasActiveFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}
