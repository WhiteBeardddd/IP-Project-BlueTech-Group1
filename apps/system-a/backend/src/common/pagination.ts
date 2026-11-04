import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import type { Paginated, PaginationQuery } from '@bluetech/shared';
import type { PostgrestError } from '@supabase/supabase-js';
import { toHttpException } from '../supabase/supabase-error.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export class PaginationQueryDto implements PaginationQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;
}

/** Converts page/pageSize into the inclusive row range Supabase's `.range()` expects. */
export function pageRange(query: PaginationQuery) {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
  const from = (page - 1) * pageSize;
  return { page, pageSize, from, to: from + pageSize - 1 };
}

/** Builds a Paginated<T> from a `select('*', { count: 'exact' })` response. */
export function toPaginated<T>(
  res: { data: T[] | null; error: PostgrestError | null; count: number | null },
  range: { page: number; pageSize: number },
): Paginated<T> {
  if (res.error) throw toHttpException(res.error);
  return {
    data: res.data ?? [],
    total: res.count ?? 0,
    page: range.page,
    pageSize: range.pageSize,
  };
}

/** Strips characters that would break a PostgREST `or=(...)` filter. */
export function sanitizeSearch(term: string): string {
  return term.replace(/[,()*%\\]/g, ' ').trim();
}
