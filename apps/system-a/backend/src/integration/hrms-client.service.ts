import {
  BadGatewayException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import {
  HEALTH_PATH,
  INTEGRATION_API_KEY_HEADER,
  INTEGRATION_REQUEST_ID_HEADER,
  PORTS,
} from '@bluetech/shared';
import { IntegrationLogService } from './integration-log.service.js';

const TIMEOUT_MS = 10_000;
/** HRMS errors the applicant should see as-is (validation, not found, conflicts). */
const PASS_THROUGH = new Set([400, 404, 409, 413, 422]);

/** The HRMS could not be reached (network error or timeout). Callers may fall back to cached data. */
export class HrmsUnavailableException extends ServiceUnavailableException {
  constructor() {
    super('The HR system is unreachable right now. Please try again in a moment.');
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

/**
 * Client for the HRMS integration API (internal API). Adds the shared key and a
 * request id, enforces a timeout, logs every call to the integration monitor and
 * maps HRMS errors to sensible responses for the Job Board's own clients.
 */
@Injectable()
export class HrmsClient {
  private readonly logger = new Logger(HrmsClient.name);

  constructor(
    private readonly config: ConfigService,
    private readonly log: IntegrationLogService,
  ) {}

  private get baseUrl(): string {
    return (this.config.get<string>('HRMS_API_URL') ?? `http://localhost:${PORTS.systemBBackend}`).replace(/\/+$/, '');
  }

  get<T>(path: string, query?: Query): Promise<T> {
    return this.request<T>('GET', path, { query });
  }

  post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('POST', path, { json: body });
  }

  postForm<T>(path: string, form: FormData): Promise<T> {
    return this.request<T>('POST', path, { form });
  }

  /** Round-trip time to the HRMS health endpoint, or null when it is down. */
  async ping(): Promise<number | null> {
    const started = Date.now();
    try {
      const res = await fetch(`${this.baseUrl}${HEALTH_PATH}`, { signal: AbortSignal.timeout(5_000) });
      const ms = Date.now() - started;
      this.log.record({ direction: 'OUTBOUND', target: 'HRMS', method: 'GET', path: HEALTH_PATH, status_code: res.status, ok: res.ok, duration_ms: ms });
      return res.ok ? ms : null;
    } catch (err) {
      this.log.record({ direction: 'OUTBOUND', target: 'HRMS', method: 'GET', path: HEALTH_PATH, ok: false, duration_ms: Date.now() - started, error: describe(err) });
      return null;
    }
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    opts: { query?: Query; json?: unknown; form?: FormData },
  ): Promise<T> {
    const apiKey = this.config.get<string>('HRMS_INTEGRATION_API_KEY');
    if (!apiKey) {
      this.logger.error('HRMS_INTEGRATION_API_KEY is not set');
      throw new BadGatewayException('The HR system integration is not configured');
    }

    const url = new URL(`${this.baseUrl}${path}`);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
    const headers: Record<string, string> = {
      [INTEGRATION_API_KEY_HEADER]: apiKey,
      [INTEGRATION_REQUEST_ID_HEADER]: randomUUID(),
      accept: 'application/json',
    };
    let body: BodyInit | undefined;
    if (opts.form) body = opts.form;
    else if (opts.json !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(opts.json);
    }

    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      this.log.record({ direction: 'OUTBOUND', target: 'HRMS', method, path, ok: false, duration_ms: Date.now() - started, error: describe(err) });
      this.logger.warn(`HRMS ${method} ${path} failed: ${describe(err)}`);
      throw new HrmsUnavailableException();
    }

    const text = await res.text();
    const duration = Date.now() - started;
    const parsed = safeJson(text);
    this.log.record({
      direction: 'OUTBOUND',
      target: 'HRMS',
      method,
      path,
      status_code: res.status,
      ok: res.ok,
      duration_ms: duration,
      error: res.ok ? null : messageOf(parsed) ?? text.slice(0, 300),
    });

    if (res.ok) return parsed as T;
    const message = messageOf(parsed) ?? `HR system responded ${res.status}`;
    if (PASS_THROUGH.has(res.status)) throw new HttpException(message, res.status);
    if (res.status === 401 || res.status === 403) {
      this.logger.error(`HRMS rejected our integration key: ${message}`);
      throw new BadGatewayException('The HR system rejected the integration credentials');
    }
    throw new BadGatewayException('The HR system had a problem handling this request');
  }
}

function safeJson(text: string): unknown {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function messageOf(body: unknown): string | null {
  const m = (body as { message?: unknown } | null)?.message;
  if (Array.isArray(m)) return m.join('; ');
  return typeof m === 'string' ? m : null;
}

function describe(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'TimeoutError') return `Timed out after ${TIMEOUT_MS / 1000}s`;
    return (err.cause as Error | undefined)?.message ?? err.message;
  }
  return String(err);
}
