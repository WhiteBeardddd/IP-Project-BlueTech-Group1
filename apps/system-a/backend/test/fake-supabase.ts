import type { SupabaseService } from '../src/supabase/supabase.service.js';

export type FakeResponse = { data: unknown; error: { code: string; message: string } | null };
export interface FakeCall {
  table: string;
  op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' | 'rpc';
  payload?: unknown;
  /** [method, ...args] for every filter, e.g. ['eq', 'status', 'OFFER']. */
  filters: unknown[][];
}

const FILTERS = ['eq', 'neq', 'lte', 'gte', 'or', 'in', 'ilike'];
const PASSTHROUGH = ['select', 'single', 'maybeSingle', 'order', 'range', 'limit'];

export const ok = (data: unknown): FakeResponse => ({ data, error: null });
export const pgError = (code: string, message = code): FakeResponse => ({
  data: null,
  error: { code, message },
});

/**
 * Stand-in for the Supabase client: each awaited query or rpc consumes the
 * next scripted response, and every call is recorded for assertions.
 */
export function fakeSupabase(responses: FakeResponse[]) {
  const calls: FakeCall[] = [];
  const queue = [...responses];
  const next = (label: string) => {
    const r = queue.shift();
    if (!r) throw new Error(`Unscripted query: ${label}`);
    return r;
  };

  const db = {
    from(table: string) {
      const call: FakeCall = { table, op: 'select', filters: [] };
      calls.push(call);
      const builder: Record<string, unknown> = {};
      for (const m of PASSTHROUGH) builder[m] = () => builder;
      for (const m of FILTERS) {
        builder[m] = (...args: unknown[]) => {
          call.filters.push([m, ...args]);
          return builder;
        };
      }
      for (const op of ['insert', 'update', 'upsert', 'delete'] as const) {
        builder[op] = (payload?: unknown) => {
          call.op = op;
          call.payload = payload;
          return builder;
        };
      }
      builder.then = (resolve: (r: FakeResponse) => unknown, reject: (e: unknown) => unknown) => {
        try {
          return Promise.resolve(next(`${call.op} ${table}`)).then(resolve);
        } catch (e) {
          return Promise.reject(e).catch(reject);
        }
      };
      return builder;
    },
    rpc(fn: string, args: unknown) {
      calls.push({ table: fn, op: 'rpc', payload: args, filters: [] });
      return Promise.resolve(next(`rpc ${fn}`));
    },
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ data: {}, error: null }),
        remove: () => Promise.resolve({ data: [], error: null }),
        createSignedUrl: (path: string) =>
          Promise.resolve({ data: { signedUrl: `https://storage.test/${path}?token=t` }, error: null }),
      }),
    },
  };

  return { supabase: { db } as unknown as SupabaseService, calls, remaining: () => queue.length };
}
