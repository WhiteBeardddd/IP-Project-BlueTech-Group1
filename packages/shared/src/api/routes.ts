/** Ports and route paths shared by frontends and backends. */

export const PORTS = {
  systemAFrontend: 3000,
  systemABackend: 4000,
  systemBFrontend: 3001,
  systemBBackend: 5000,
} as const;

export const HEALTH_PATH = '/health';

/** System A (Job Board) backend routes. `:id` is a path param. */
export const JOB_BOARD_ROUTES = {
  auth: {
    register: '/auth/register',
    login: '/auth/login',
    me: '/auth/me',
  },
  home: '/home',
  jobs: '/jobs',
  job: '/jobs/:id',
  apply: '/jobs/:id/apply',
  me: {
    account: '/me/account',
    profile: '/me/profile',
    applications: '/me/applications',
    application: '/me/applications/:id',
    offerResponse: '/me/applications/:id/offer-response',
    withdraw: '/me/applications/:id/withdraw',
    notifications: '/me/notifications',
    readNotifications: '/me/notifications/read',
  },
  admin: {
    overview: '/admin/overview',
    accounts: '/admin/accounts',
    accountStatus: '/admin/accounts/:id/status',
    settings: '/admin/settings',
    integrationLog: '/admin/integration/log',
    webhooks: '/admin/integration/webhooks',
    pingHrms: '/admin/integration/ping',
    hrmsStatus: '/admin/integration/status/:referenceCode',
  },
} as const;

/** System B (HRMS) backend routes. */
export const HRMS_ROUTES = {
  auth: {
    login: '/auth/login',
    me: '/auth/me',
    changePassword: '/auth/password',
  },
  users: '/users',
  user: '/users/:id',
  employees: '/employees',
  employee: '/employees/:id',
  employeeSalary: '/employees/:id/salary',
  salaries: '/salaries',
  attendance: '/attendance',
  attendanceRecord: '/attendance/:id',
  payroll: '/payroll',
  payrollRecord: '/payroll/:id',
  payrollRun: '/payroll/run',
  jobs: '/jobs',
  job: '/jobs/:id',
  jobStatus: '/jobs/:id/status',
  applications: '/applications',
  application: '/applications/:id',
  applicationStage: '/applications/:id/stage',
  applicationOffer: '/applications/:id/offer',
  applicationHire: '/applications/:id/hire',
  applicationNotes: '/applications/:id/notes',
  applicationRating: '/applications/:id/rating',
  onboarding: '/onboarding',
  onboardingEmployee: '/onboarding/employees/:employeeId',
  onboardingDefaults: '/onboarding/employees/:employeeId/defaults',
  onboardingTasks: '/onboarding/employees/:employeeId/tasks',
  onboardingTask: '/onboarding/tasks/:id',
  settings: '/settings',
  departments: '/settings/departments',
  department: '/settings/departments/:id',
  integrationHealth: '/settings/integration',
  retryOutbox: '/settings/integration/outbox/:id/retry',
  holidays: '/holidays',
  dashboard: {
    stats: '/dashboard/stats',
    attendanceTrend: '/dashboard/attendance-trend',
    payrollTrend: '/dashboard/payroll-trend',
    departments: '/dashboard/departments',
    today: '/dashboard/today',
    holidays: '/dashboard/holidays',
    activity: '/dashboard/activity',
  },
  me: {
    profile: '/me/profile',
    attendance: '/me/attendance',
    payslips: '/me/payslips',
    payslip: '/me/payslips/:id',
    onboarding: '/me/onboarding',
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
