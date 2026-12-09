import { BadRequestException } from '@nestjs/common';
import type { PostgrestError } from '@supabase/supabase-js';
import { checkViolationMessage, toHttpException } from './supabase-error.js';

const check = (constraint: string): PostgrestError =>
  ({
    code: '23514',
    message: `new row for relation "employees" violates check constraint "${constraint}"`,
    details: 'Failing row contains (...)',
    hint: '',
  }) as PostgrestError;

describe('check constraint errors', () => {
  it('explains the employment status constraint instead of showing raw SQL', () => {
    const err = toHttpException(check('employees_employment_status_check'));
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.message).toContain('employment status');
    expect(err.message).not.toContain('violates');
  });

  it('falls back to a generic message for other constraints', () => {
    expect(checkViolationMessage(check('jobs_salary_check').message)).toBe(
      'One of the values is not allowed. Check the form and try again.',
    );
  });
});
