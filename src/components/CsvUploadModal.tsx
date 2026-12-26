import {useRef, useState} from 'react';
import type {ChangeEvent, DragEvent} from 'react';
import {AlertCircle, FileSpreadsheet, Upload, X} from 'lucide-react';
import {parseSalaryCsv} from '../lib/csvParser';
import type {CsvParseResult} from '../lib/csvParser';

interface CsvUploadModalProps {
  open: boolean;
  onClose: () => void;
  onParsed: (result: CsvParseResult, fileName: string) => void;
}

export function CsvUploadModal({open, onClose, onParsed}: CsvUploadModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);

  if (!open) return null;

  const processFile = async (file: File) => {
    setError(null);
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv' && file.type !== 'text/plain') {
      setError('Please select a valid .csv file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('CSV file exceeds the 15 MB browser limit.');
      return;
    }

    setParsing(true);
    try {
      const text = await file.text();
      const result = parseSalaryCsv(text);
      onParsed(result, file.name);
      setError(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse CSV file.');
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void processFile(file);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-upload-title"
    >
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="csv-upload-title" className="text-lg font-semibold text-slate-900">
              Upload Salary CSV
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Load a local CSV file into the dashboard charts, statistics, and table. You can return to the live FastAPI dataset at any time.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`mt-5 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragging
              ? 'border-teal-600 bg-teal-50/60'
              : 'border-slate-300 bg-slate-50 hover:border-slate-400'
          }`}
        >
          <FileSpreadsheet className="h-9 w-9 text-slate-500" />
          <p className="mt-3 text-sm font-medium text-slate-900">
            Drop your CSV file here, or browse from disk
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Required columns: experience, education, job_role, city, skills, salary
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Optional column: predicted_salary (enables model accuracy diagnostics)
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={parsing}
            onClick={() => inputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            {parsing ? 'Reading file...' : 'Choose CSV file'}
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
