export const DEFAULT_API_BASE_URL = 'https://respond-duo-shareholders-row.trycloudflare.com';
export const MCP_REFERENCE_ENDPOINT = 'https://khuzaim23.app.n8n.cloud/mcp/tools';
export const MCP_TOOL_NAME = 'predict_salary';

export const EDUCATION_OPTIONS = ['Intermediate', 'Bachelors', 'Masters', 'PhD'] as const;
export const JOB_ROLE_OPTIONS = [
  'Web Developer',
  'Data Analyst',
  'Software Engineer',
  'AI Engineer',
  'Project Manager',
] as const;
export const CITY_OPTIONS = ['Karachi', 'Lahore', 'Islamabad', 'Faisalabad'] as const;

export type Education = (typeof EDUCATION_OPTIONS)[number];
export type JobRole = (typeof JOB_ROLE_OPTIONS)[number];
export type City = (typeof CITY_OPTIONS)[number];

export interface SalaryRecord {
  id: number;
  experience: number;
  education: string;
  job_role: string;
  city: string;
  skills: number;
  salary: number;
  predicted_salary: number | null;
}

export interface PredictRequestPayload {
  experience: number;
  education: Education;
  job_role: JobRole;
  city: City;
  skills: number;
}

export interface PredictResponseData {
  monthly_salary_pkr: number;
  raw: Record<string, unknown>;
}

export type ConnectionMode = 'auto' | 'direct' | 'proxy';
export type TransportUsed = 'direct' | 'proxy';

export type DatasetSource = 'backend' | 'upload' | null;

export interface ApiMeta {
  transport: TransportUsed;
  url: string;
  status: number;
  latencyMs: number;
  fetchedAt: string;
  fallbackReason?: string;
}

export interface PredictionHistoryItem {
  id: string;
  timestamp: string;
  request: PredictRequestPayload;
  monthly_salary_pkr: number;
  transport: TransportUsed;
  latencyMs: number;
  status: number;
}

export type ActiveView = 'overview' | 'predictor' | 'dataset' | 'accuracy' | 'settings';

export interface DatasetFilters {
  search: string;
  education: string;
  job_role: string;
  city: string;
  minExperience: number;
  maxExperience: number;
}

export interface EndpointTestResult {
  ok: boolean;
  endpoint: string;
  method: 'GET' | 'POST';
  status?: number;
  latencyMs?: number;
  transport?: TransportUsed;
  summary: string;
  detail?: string;
  fallbackReason?: string;
  checkedAt: string;
}
