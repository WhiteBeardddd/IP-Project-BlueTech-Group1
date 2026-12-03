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
