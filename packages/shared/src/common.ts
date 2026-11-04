/** Primitive aliases matching how Supabase/PostgREST serialises Postgres types over JSON. */

/** Postgres `uuid`. */
export type UUID = string;
/** Postgres `date`, formatted `YYYY-MM-DD`. */
export type ISODate = string;
/** Postgres `timestamp` / `timestamptz`, ISO 8601 string. */
export type ISODateTime = string;
/** Postgres `time`, formatted `HH:MM:SS`. */
export type TimeString = string;

/** Every backend exposes `GET /health`. */
export interface HealthResponse {
  status: 'ok';
}

/** Shape of NestJS's default HttpException response body. */
export interface ApiErrorResponse {
  statusCode: number;
  message: string | string[];
  error?: string;
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}
