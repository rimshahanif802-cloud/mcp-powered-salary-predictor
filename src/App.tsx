import {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertCircle, Menu, RefreshCw, Upload} from 'lucide-react';
import {BackendSettingsView} from './components/BackendSettingsView';
import {CsvUploadModal} from './components/CsvUploadModal';
import {DatasetView} from './components/DatasetView';
import {ModelAccuracyView} from './components/ModelAccuracyView';
import {OverviewView} from './components/OverviewView';
import {PredictorView} from './components/PredictorView';
import {Sidebar} from './components/Sidebar';
import {ApiClientError, fetchDatasetCsv, normalizeAndValidateBaseUrl} from './lib/apiClient';
import {parseSalaryCsv} from './lib/csvParser';
import type {CsvParseResult} from './lib/csvParser';
import {
  CITY_OPTIONS,
  DEFAULT_API_BASE_URL,
  EDUCATION_OPTIONS,
  JOB_ROLE_OPTIONS,
} from './types';
import type {
  ActiveView,
  ApiMeta,
  ConnectionMode,
  DatasetFilters,
  DatasetSource,
  PredictionHistoryItem,
  SalaryRecord,
} from './types';

const STORAGE_KEYS = {
  apiBaseUrl: 'salary_lens_api_base_url',
  connectionMode: 'salary_lens_connection_mode',
  history: 'salary_lens_prediction_history',
};

const VIEW_TITLES: Record<ActiveView, string> = {
  overview: 'Overview',
  predictor: 'Salary Predictor',
  dataset: 'Dataset Explorer',
  accuracy: 'Model Accuracy',
  settings: 'Backend Settings',
};

function readInitialBaseUrl(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.apiBaseUrl);
    if (saved) {
      const checked = normalizeAndValidateBaseUrl(saved);
      if (checked.ok) return checked.url;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_API_BASE_URL;
}

function readInitialMode(): ConnectionMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.connectionMode);
    if (saved === 'auto' || saved === 'direct' || saved === 'proxy') return saved;
  } catch {
    // ignore
  }
  return 'auto';
}

function readInitialHistory(): PredictionHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.slice(0, 25);
  } catch {
    // ignore
  }
  return [];
}

function sortUniqueValues(values: string[], preferred?: readonly string[]): string[] {
  const unique = [...new Set(values)];
  if (!preferred) return unique.sort((a, b) => a.localeCompare(b));
  return unique.sort((a, b) => {
    const ia = preferred.indexOf(a);
    const ib = preferred.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const [apiBaseUrl, setApiBaseUrl] = useState<string>(readInitialBaseUrl);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(readInitialMode);

  const [records, setRecords] = useState<SalaryRecord[]>([]);
  const [hasPredictedColumn, setHasPredictedColumn] = useState(false);
  const [datasetSource, setDatasetSource] = useState<DatasetSource>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [apiMeta, setApiMeta] = useState<ApiMeta | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [skippedRows, setSkippedRows] = useState(0);

  const [history, setHistory] = useState<PredictionHistoryItem[]>(readInitialHistory);

  const maxAvailableExperience = useMemo(() => {
    if (records.length === 0) return 15;
    return Math.max(1, Math.ceil(Math.max(...records.map((r) => r.experience))));
  }, [records]);

  const [filters, setFilters] = useState<DatasetFilters>({
    search: '',
    education: 'all',
    job_role: 'all',
    city: 'all',
    minExperience: 0,
    maxExperience: 15,
  });

  const loadFromBackend = useCallback(
    async (targetUrl: string, targetMode: ConnectionMode) => {
      setLoading(true);
      setError(null);
      try {
        const {csvText, meta} = await fetchDatasetCsv(targetUrl, targetMode);
        const parsed = parseSalaryCsv(csvText);
        const maxExp = Math.max(1, Math.ceil(Math.max(...parsed.records.map((r) => r.experience))));
        setRecords(parsed.records);
        setHasPredictedColumn(parsed.hasPredictedSalary);
        setSkippedRows(parsed.skippedRows);
        setDatasetSource('backend');
        setUploadedFileName(null);
        setApiMeta(meta);
        setFilters({
          search: '',
          education: 'all',
          job_role: 'all',
          city: 'all',
          minExperience: 0,
          maxExperience: maxExp,
        });
      } catch (err) {
        const msg =
          err instanceof ApiClientError
            ? err.directError
              ? `${err.message} (Direct attempt: ${err.directError})`
              : err.message
            : err instanceof Error
              ? err.message
              : 'Failed to load dataset from backend.';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadFromBackend(apiBaseUrl, connectionMode);
  }, [apiBaseUrl, connectionMode, loadFromBackend]);

  const handleSaveConfig = (nextUrl: string, nextMode: ConnectionMode) => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.apiBaseUrl, nextUrl);
      window.localStorage.setItem(STORAGE_KEYS.connectionMode, nextMode);
    } catch {
      // ignore storage errors
    }
    const unchanged = nextUrl === apiBaseUrl && nextMode === connectionMode;
    setApiBaseUrl(nextUrl);
    setConnectionMode(nextMode);
    if (unchanged) {
      void loadFromBackend(nextUrl, nextMode);
    }
  };

  const handleResetDefaultConfig = () => {
    handleSaveConfig(DEFAULT_API_BASE_URL, 'auto');
  };

  const handleCsvUploaded = (result: CsvParseResult, fileName: string) => {
    const maxExp = Math.max(1, Math.ceil(Math.max(...result.records.map((r) => r.experience))));
    setRecords(result.records);
    setHasPredictedColumn(result.hasPredictedSalary);
    setSkippedRows(result.skippedRows);
    setDatasetSource('upload');
    setUploadedFileName(fileName);
    setError(null);
    setFilters({
      search: '',
      education: 'all',
      job_role: 'all',
      city: 'all',
      minExperience: 0,
      maxExperience: maxExp,
    });
  };

  const handleRecordPrediction = (item: PredictionHistoryItem) => {
    setHistory((prev) => {
      const next = [item, ...prev].slice(0, 25);
      try {
        window.localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleClearHistory = () => {
    setHistory([]);
    try {
      window.localStorage.removeItem(STORAGE_KEYS.history);
    } catch {
      // ignore
    }
  };

  const educationOptions = useMemo(
    () =>
      records.length > 0
        ? sortUniqueValues(
            records.map((r) => r.education),
            EDUCATION_OPTIONS
          )
        : [...EDUCATION_OPTIONS],
    [records]
  );

  const roleOptions = useMemo(
    () =>
      records.length > 0
        ? sortUniqueValues(
            records.map((r) => r.job_role),
            JOB_ROLE_OPTIONS
          )
        : [...JOB_ROLE_OPTIONS],
    [records]
  );

  const cityOptions = useMemo(
    () =>
      records.length > 0
        ? sortUniqueValues(
            records.map((r) => r.city),
            CITY_OPTIONS
          )
        : [...CITY_OPTIONS],
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return records.filter((r) => {
      if (filters.education !== 'all' && r.education !== filters.education) return false;
      if (filters.job_role !== 'all' && r.job_role !== filters.job_role) return false;
      if (filters.city !== 'all' && r.city !== filters.city) return false;
      if (r.experience < filters.minExperience || r.experience > filters.maxExperience) return false;
      if (q) {
        const hay = `${r.job_role} ${r.education} ${r.city} ${r.experience} ${r.skills}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, filters]);

  const handleResetFilters = () => {
    setFilters({
      search: '',
      education: 'all',
      job_role: 'all',
      city: 'all',
      minExperience: 0,
      maxExperience: maxAvailableExperience,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        datasetSource={datasetSource}
        recordCount={records.length}
        loading={loading}
        error={error}
        apiMeta={apiMeta}
        uploadedFileName={uploadedFileName}
      />

      <div className="lg:pl-64 flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 -ml-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Salary Lens</span>
                <span className="text-slate-300 hidden sm:inline">/</span>
                <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                  {VIEW_TITLES[activeView]}
                </h1>
              </div>
              <p className="hidden sm:block text-xs text-slate-500 truncate tabular-nums">
                {loading
                  ? 'Loading live dataset from /data.csv...'
                  : datasetSource === 'upload'
                    ? `Manual CSV · ${records.length.toLocaleString('en-PK')} rows${uploadedFileName ? ` · ${uploadedFileName}` : ''}`
                    : datasetSource === 'backend'
                      ? `${records.length.toLocaleString('en-PK')} rows · ${apiMeta?.transport === 'proxy' ? 'Server Proxy' : 'Direct'} · HTTP ${apiMeta?.status ?? 200}${skippedRows > 0 ? ` · ${skippedRows} skipped` : ''}`
                      : 'Dataset disconnected'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Upload CSV</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadFromBackend(apiBaseUrl, connectionMode)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing' : 'Refresh Data'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto space-y-5">
          {error && records.length > 0 && activeView !== 'settings' && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span className="text-xs sm:text-sm">
                  Backend refresh failed: {error}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadFromBackend(apiBaseUrl, connectionMode)}
                  className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('settings')}
                  className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100"
                >
                  Settings
                </button>
              </div>
            </div>
          )}

          {apiMeta?.fallbackReason && datasetSource === 'backend' && activeView === 'overview' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              Loaded via secure server-side proxy after direct browser fetch was blocked ({apiMeta.fallbackReason}).
            </div>
          )}

          {activeView === 'overview' && (
            <OverviewView
              allRecords={records}
              filteredRecords={filteredRecords}
              filters={filters}
              onFiltersChange={setFilters}
              onResetFilters={handleResetFilters}
              educationOptions={educationOptions}
              roleOptions={roleOptions}
              cityOptions={cityOptions}
              maxAvailableExperience={maxAvailableExperience}
              loading={loading}
              error={error}
              onRetry={() => void loadFromBackend(apiBaseUrl, connectionMode)}
              onOpenUpload={() => setUploadModalOpen(true)}
              onOpenPredictor={() => setActiveView('predictor')}
            />
          )}

          {activeView === 'predictor' && (
            <PredictorView
              apiBaseUrl={apiBaseUrl}
              connectionMode={connectionMode}
              datasetRecords={records}
              history={history}
              onRecordPrediction={handleRecordPrediction}
              onClearHistory={handleClearHistory}
              onOpenSettings={() => setActiveView('settings')}
            />
          )}

          {activeView === 'dataset' && (
            <DatasetView
              allRecords={records}
              filteredRecords={filteredRecords}
              filters={filters}
              onFiltersChange={setFilters}
              onResetFilters={handleResetFilters}
              educationOptions={educationOptions}
              roleOptions={roleOptions}
              cityOptions={cityOptions}
              maxAvailableExperience={maxAvailableExperience}
              hasPredictedColumn={hasPredictedColumn}
              datasetSource={datasetSource}
              uploadedFileName={uploadedFileName}
              onOpenUpload={() => setUploadModalOpen(true)}
              onReloadBackend={() => void loadFromBackend(apiBaseUrl, connectionMode)}
              loading={loading}
              error={error}
            />
          )}

          {activeView === 'accuracy' && (
            <ModelAccuracyView
              allRecords={records}
              filteredRecords={filteredRecords}
              filters={filters}
              onFiltersChange={setFilters}
              onResetFilters={handleResetFilters}
              educationOptions={educationOptions}
              roleOptions={roleOptions}
              cityOptions={cityOptions}
              maxAvailableExperience={maxAvailableExperience}
              hasPredictedColumn={hasPredictedColumn}
              onOpenUpload={() => setUploadModalOpen(true)}
            />
          )}

          {activeView === 'settings' && (
            <BackendSettingsView
              apiBaseUrl={apiBaseUrl}
              connectionMode={connectionMode}
              apiMeta={apiMeta}
              onSaveConfig={handleSaveConfig}
              onResetDefault={handleResetDefaultConfig}
            />
          )}
        </main>
      </div>

      <CsvUploadModal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onParsed={handleCsvUploaded}
      />
    </div>
  );
}
