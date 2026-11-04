/** Formats a sequence number as an employee code, e.g. 1 -> "EMP-0001". */
export function formatEmployeeId(sequence: number): string {
  return `EMP-${String(sequence).padStart(4, '0')}`;
}

export const EMPLOYEE_ID_PATTERN = /^EMP-\d{4,}$/;

/**
 * net_salary = (basic_salary + allowance) - deductions, rounded to centavos.
 * The database computes this itself; use this for previews in forms.
 */
export function computeNetSalary(amounts: {
  basic_salary: number;
  allowance?: number;
  deductions?: number;
}): number {
  const net = amounts.basic_salary + (amounts.allowance ?? 0) - (amounts.deductions ?? 0);
  return Math.round(net * 100) / 100;
}
