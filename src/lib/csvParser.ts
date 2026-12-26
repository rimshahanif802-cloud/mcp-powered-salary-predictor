import type {SalaryRecord} from '../types';

export interface CsvParseResult {
  records: SalaryRecord[];
  headers: string[];
  hasPredictedSalary: boolean;
  skippedRows: number;
  totalRows: number;
}

/**
 * Parses RFC-4180 CSV text handling CRLF/LF newlines, quoted fields, and escaped quotes.
 */
function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const cleanText = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && cleanText[i + 1] === '\n') {
        i++;
      }
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) {
    rows.push(row);
  }

  return rows;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const name of candidates) {
    const idx = headers.indexOf(name);
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseFiniteNumber(value: string | undefined): number | null {
  if (value === undefined || value === '') return null;
  const cleaned = value.replace(/[,\s]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parseSalaryCsv(csvText: string): CsvParseResult {
  if (!csvText || !csvText.trim()) {
    throw new Error('The CSV response is empty.');
  }

  const trimmedStart = csvText.trimStart();
  if (trimmedStart.startsWith('<!doctype') || trimmedStart.startsWith('<html') || trimmedStart.startsWith('{')) {
    throw new Error('Expected CSV data, but received a non-CSV response from the server.');
  }

  const matrix = parseCsvLines(csvText);
  if (matrix.length < 2) {
    throw new Error('CSV must include a header row and at least one data record.');
  }

  const rawHeaders = matrix[0];
  const normalizedHeaders = rawHeaders.map((h) => h.toLowerCase().trim().replace(/\s+/g, '_'));

  const expIdx = findColumnIndex(normalizedHeaders, ['experience', 'years_experience', 'experience_years', 'exp']);
  const eduIdx = findColumnIndex(normalizedHeaders, ['education', 'education_level', 'degree']);
  const roleIdx = findColumnIndex(normalizedHeaders, ['job_role', 'role', 'job_title', 'title']);
  const cityIdx = findColumnIndex(normalizedHeaders, ['city', 'location']);
  const skillsIdx = findColumnIndex(normalizedHeaders, ['skills', 'skill_count', 'num_skills']);
  const salaryIdx = findColumnIndex(normalizedHeaders, ['salary', 'monthly_salary', 'monthly_salary_pkr', 'actual_salary']);
  const predIdx = findColumnIndex(normalizedHeaders, ['predicted_salary', 'prediction', 'predicted']);

  const missingColumns: string[] = [];
  if (expIdx === -1) missingColumns.push('experience');
  if (eduIdx === -1) missingColumns.push('education');
  if (roleIdx === -1) missingColumns.push('job_role');
  if (cityIdx === -1) missingColumns.push('city');
  if (skillsIdx === -1) missingColumns.push('skills');
  if (salaryIdx === -1) missingColumns.push('salary');

  if (missingColumns.length > 0) {
    throw new Error(
      `CSV is missing required column${missingColumns.length > 1 ? 's' : ''}: ${missingColumns.join(', ')}. Found: ${rawHeaders.join(', ')}.`
    );
  }

  const records: SalaryRecord[] = [];
  let skippedRows = 0;

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const experience = parseFiniteNumber(row[expIdx]);
    const skills = parseFiniteNumber(row[skillsIdx]);
    const salary = parseFiniteNumber(row[salaryIdx]);
    const education = row[eduIdx] ?? '';
    const job_role = row[roleIdx] ?? '';
    const city = row[cityIdx] ?? '';

    if (
      experience === null ||
      skills === null ||
      salary === null ||
      !education ||
      !job_role ||
      !city
    ) {
      skippedRows++;
      continue;
    }

    const predicted_salary = predIdx !== -1 ? parseFiniteNumber(row[predIdx]) : null;

    records.push({
      id: records.length + 1,
      experience,
      education,
      job_role,
      city,
      skills,
      salary,
      predicted_salary,
    });
  }

  if (records.length === 0) {
    throw new Error('No valid salary rows could be parsed from the CSV file.');
  }

  return {
    records,
    headers: rawHeaders,
    hasPredictedSalary: predIdx !== -1 && records.some((r) => r.predicted_salary !== null),
    skippedRows,
    totalRows: matrix.length - 1,
  };
}

export function serializeSalaryCsv(records: SalaryRecord[], includePredicted: boolean): string {
  const headers = includePredicted
    ? ['experience', 'education', 'job_role', 'city', 'skills', 'salary', 'predicted_salary']
    : ['experience', 'education', 'job_role', 'city', 'skills', 'salary'];

  const escapeCell = (value: string | number | null): string => {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.join(',')];
  for (const r of records) {
    const cells = includePredicted
      ? [r.experience, r.education, r.job_role, r.city, r.skills, r.salary, r.predicted_salary]
      : [r.experience, r.education, r.job_role, r.city, r.skills, r.salary];
    lines.push(cells.map(escapeCell).join(','));
  }
  return lines.join('\n');
}
