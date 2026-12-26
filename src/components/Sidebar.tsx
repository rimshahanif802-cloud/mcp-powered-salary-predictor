import {
  BarChart3,
  Calculator,
  Database,
  LayoutDashboard,
  Settings2,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Upload,
} from 'lucide-react';
import type {ActiveView, ApiMeta, DatasetSource} from '../types';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  datasetSource: DatasetSource;
  recordCount: number;
  loading: boolean;
  error: string | null;
  apiMeta: ApiMeta | null;
  uploadedFileName: string | null;
}

const NAV_ITEMS: {id: ActiveView; label: string; icon: typeof LayoutDashboard}[] = [
  {id: 'overview', label: 'Overview', icon: LayoutDashboard},
  {id: 'predictor', label: 'Salary Predictor', icon: Calculator},
  {id: 'dataset', label: 'Dataset Explorer', icon: Database},
  {id: 'accuracy', label: 'Model Accuracy', icon: BarChart3},
  {id: 'settings', label: 'Backend Settings', icon: Settings2},
];

export function Sidebar({
  activeView,
  onSelectView,
  mobileOpen,
  onCloseMobile,
  datasetSource,
  recordCount,
  loading,
  error,
  apiMeta,
  uploadedFileName,
}: SidebarProps) {
  const handleSelect = (view: ActiveView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const statusContent = (() => {
    if (loading) {
      return {
        icon: <Loader2 className="h-4 w-4 text-slate-600 animate-spin shrink-0" />,
        label: 'Fetching /data.csv',
        subtext: 'Connecting to FastAPI backend',
        tone: 'text-slate-700',
      };
    }
    if (error && recordCount === 0) {
      return {
        icon: <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />,
        label: 'Backend unreachable',
        subtext: 'Open settings to inspect or retry',
        tone: 'text-red-700',
      };
    }
    if (datasetSource === 'upload') {
      return {
        icon: <Upload className="h-4 w-4 text-amber-700 shrink-0" />,
        label: 'Manual CSV loaded',
        subtext: `${recordCount.toLocaleString('en-PK')} rows${uploadedFileName ? ` · ${uploadedFileName}` : ''}`,
        tone: 'text-amber-800',
      };
    }
    if (datasetSource === 'backend' && recordCount > 0) {
      return {
        icon: <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />,
        label: 'Live dataset connected',
        subtext: `${recordCount.toLocaleString('en-PK')} rows · ${apiMeta?.transport === 'proxy' ? 'Proxy' : 'Direct'}`,
        tone: 'text-teal-800',
      };
    }
    return {
      icon: <AlertCircle className="h-4 w-4 text-slate-500 shrink-0" />,
      label: 'No dataset loaded',
      subtext: 'Retry backend or upload CSV',
      tone: 'text-slate-600',
    };
  })();

  const sidebarBody = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="text-left focus:outline-none"
        >
          <span className="text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Salary Lens
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({id, label, icon: Icon}) => {
            const isActive = activeView === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => handleSelect(id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-500'}`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-slate-200 px-4 py-4">
        <button
          type="button"
          onClick={() => handleSelect('settings')}
          className="flex w-full items-start gap-2.5 rounded-lg p-2 -m-2 text-left hover:bg-slate-50 transition-colors"
        >
          <span className="mt-0.5">{statusContent.icon}</span>
          <span className="min-w-0 flex-1">
            <span className={`block text-xs font-semibold truncate ${statusContent.tone}`}>
              {statusContent.label}
            </span>
            <span className="block text-xs text-slate-500 truncate mt-0.5 tabular-nums">
              {statusContent.subtext}
            </span>
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:z-30">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {sidebarBody}
          </div>
        </div>
      )}
    </>
  );
}
