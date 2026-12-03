import { NotFoundException } from '@nestjs/common';
import type { PostgrestError } from '@supabase/supabase-js';
import { toHttpException } from '../supabase/supabase-error.js';

/** Throws 404 when a `.delete().eq(...).select('id')` removed nothing. */
export function assertDeleted(
  res: { data: unknown[] | null; error: PostgrestError | null },
  notFoundMessage: string,
): void {
  if (res.error) throw toHttpException(res.error, notFoundMessage);
  if (!res.data?.length) throw new NotFoundException(notFoundMessage);
}
