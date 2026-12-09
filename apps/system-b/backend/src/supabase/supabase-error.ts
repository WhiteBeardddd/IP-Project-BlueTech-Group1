import {
  BadRequestException,
  ConflictException,
  HttpException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { PostgrestError } from '@supabase/supabase-js';

const logger = new Logger('Supabase');

/** Maps PostgREST / Postgres error codes to the matching HTTP error. */
export function toHttpException(
  error: PostgrestError,
  notFoundMessage = 'Resource not found',
): HttpException {
  switch (error.code) {
    case 'PGRST116': // .single() matched zero rows
      return new NotFoundException(notFoundMessage);
    case '23505': // unique_violation
      return new ConflictException(error.details || error.message);
    case '23503': // foreign_key_violation
      return new BadRequestException(error.details || 'Referenced record does not exist');
    case '23514': // check_violation
      logger.warn(`${error.code}: ${error.message}`);
      return new BadRequestException(checkViolationMessage(error.message));
    case '23502': // not_null_violation
    case '22P02': // invalid_text_representation (bad uuid, etc.)
    case '22007': // invalid_datetime_format
    case '22008': // datetime_field_overflow
      return new BadRequestException(error.message);
    default:
      logger.error(`${error.code}: ${error.message}`, error.details);
      return new InternalServerErrorException('Database request failed');
  }
}

/** Readable wording for check constraints a user can hit from a form. */
const CHECK_MESSAGES: Record<string, string> = {
  employees_employment_status_check:
    "The database doesn't accept this employment status yet. Choose another status, " +
    'or ask an administrator to apply packages/shared/sql/203_employment_status.sql.',
};

/** Turns a Postgres check-constraint error into text that is safe to show in the UI. */
export function checkViolationMessage(message: string): string {
  const constraint = /check constraint "([^"]+)"/.exec(message)?.[1];
  return (constraint && CHECK_MESSAGES[constraint]) ?? 'One of the values is not allowed. Check the form and try again.';
}

/** Returns `data` from a Supabase response, throwing an HttpException on error or null. */
export function unwrap<T>(
  res: { data: T; error: PostgrestError | null },
  notFoundMessage?: string,
): NonNullable<T> {
  if (res.error) throw toHttpException(res.error, notFoundMessage);
  if (res.data === null || res.data === undefined) {
    throw new NotFoundException(notFoundMessage ?? 'Resource not found');
  }
  return res.data;
}
