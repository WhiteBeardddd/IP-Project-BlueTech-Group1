/** Ports and route paths shared by frontends and backends. */

export const PORTS = {
  systemAFrontend: 3000,
  systemABackend: 4000,
  systemBFrontend: 3001,
  systemBBackend: 5000,
} as const;

export const HEALTH_PATH = '/health';

/** System A (Job Board) backend routes. `:id` / `:token` are path params. */
export const JOB_BOARD_ROUTES = {
  auth: {
    login: '/auth/login',
    registerRecruiter: '/auth/register',
    me: '/auth/me',
  },
  publicJobs: '/jobs',
  publicJob: '/jobs/:id',
  apply: '/jobs/:id/applications',
  applicationStatus: '/applications/status/:token',
  respondToOffer: '/applications/status/:token/offer',
  recruiter: {
    jobs: '/recruiter/jobs',
    job: '/recruiter/jobs/:id',
    /** DRAFT/REJECTED -> PENDING_APPROVAL. */
    submitJob: '/recruiter/jobs/:id/submit',
    /** PUBLISHED -> CLOSED. */
    closeJob: '/recruiter/jobs/:id/close',
    applications: '/recruiter/applications',
    application: '/recruiter/applications/:id',
    moveStage: '/recruiter/applications/:id/stage',
    extendOffer: '/recruiter/applications/:id/offer',
    resendToHrms: '/recruiter/applications/:id/hrms-sync',
  },
  admin: {
    jobs: '/admin/jobs',
    moderateJob: '/admin/jobs/:id/moderation',
    recruiters: '/admin/recruiters',
    moderateRecruiter: '/admin/recruiters/:id/status',
  },
} as const;

/** System B (HRMS) backend routes. */
export const HRMS_ROUTES = {
  auth: {
    login: '/auth/login',
    me: '/auth/me',
  },
  users: '/users',
  user: '/users/:id',
  employees: '/employees',
  employee: '/employees/:id',
  salaries: '/salaries',
  salary: '/salaries/:id',
  employeeSalary: '/employees/:id/salary',
  attendance: '/attendance',
  attendanceRecord: '/attendance/:id',
  payroll: '/payroll',
  payrollRecord: '/payroll/:id',
  payrollRun: '/payroll/run',
  candidates: '/candidates',
  candidate: '/candidates/:id',
  recommendCandidate: '/candidates/recommend',
  approveCandidate: '/candidates/:id/approve',
  rejectCandidate: '/candidates/:id/reject',
  me: {
    profile: '/me/profile',
    attendance: '/me/attendance',
    payslips: '/me/payslips',
    payslip: '/me/payslips/:id',
  },
} as const;

/** Fills `:param` placeholders: buildPath(HRMS_ROUTES.employee, { id }) -> "/employees/abc". */
export function buildPath(path: string, params: Record<string, string> = {}): string {
  return path.replace(/:([A-Za-z_]+)/g, (_, key: string) => {
    const value = params[key];
    if (value === undefined) throw new Error(`Missing path param "${key}" for ${path}`);
    return encodeURIComponent(value);
  });
}
