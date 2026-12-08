import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationLogService } from './integration-log.service.js';

/** External API #1: Brevo transactional email (https://developers.brevo.com/reference/sendtransacemail). */
const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const BREVO_PATH = '/v3/smtp/email';
const TIMEOUT_MS = 10_000;

export interface MailMessage {
  to: { email: string; name?: string };
  subject: string;
  /** Plain paragraphs; wrapped into the branded HTML template. */
  paragraphs: string[];
  heading: string;
  cta?: { label: string; url: string };
}

/**
 * Applicant-facing email: application received, status updates, offers.
 * Without BREVO_API_KEY (local dev) emails are logged instead of sent.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly log: IntegrationLogService,
  ) {}

  get configured(): boolean {
    return Boolean(this.config.get('BREVO_API_KEY') && this.config.get('MAIL_FROM_EMAIL'));
  }

  /** Never throws: email is a side effect and must not fail the request that triggered it. */
  async send(message: MailMessage): Promise<boolean> {
    const text = [...message.paragraphs, message.cta ? `${message.cta.label}: ${message.cta.url}` : '']
      .filter(Boolean)
      .join('\n\n');
    const apiKey = this.config.get<string>('BREVO_API_KEY');
    const fromEmail = this.config.get<string>('MAIL_FROM_EMAIL');
    if (!apiKey || !fromEmail) {
      this.logger.log(`[mail not configured] To: ${message.to.email} | ${message.subject}\n${text}`);
      return false;
    }

    const company = this.config.get<string>('MAIL_FROM_NAME') ?? 'BlueTech Careers';
    const started = Date.now();
    try {
      const res = await fetch(BREVO_SEND_URL, {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: fromEmail, name: company },
          to: [message.to],
          subject: message.subject,
          htmlContent: emailHtml(company, message),
          textContent: text,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      this.log.record({
        direction: 'OUTBOUND',
        target: 'BREVO',
        method: 'POST',
        path: BREVO_PATH,
        status_code: res.status,
        ok: res.ok,
        duration_ms: Date.now() - started,
        error: res.ok ? null : (body.message ?? null),
      });
      if (!res.ok) this.logger.warn(`Brevo rejected mail to ${message.to.email}: ${res.status} ${body.message ?? ''}`);
      return res.ok;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.log.record({ direction: 'OUTBOUND', target: 'BREVO', method: 'POST', path: BREVO_PATH, ok: false, duration_ms: Date.now() - started, error });
      this.logger.warn(`Brevo unreachable for ${message.to.email}: ${error}`);
      return false;
    }
  }
}

function emailHtml(company: string, m: MailMessage): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const body = m.paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6">${esc(p)}</p>`).join('');
  const button = m.cta
    ? `<p style="margin:24px 0"><a href="${esc(m.cta.url)}" style="background:#1f4d3a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(m.cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f4f5f2;font-family:Segoe UI,Arial,sans-serif;color:#1d2420">
<div style="max-width:560px;margin:32px auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e3e6e0">
<div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#5d6b63;margin-bottom:8px">${esc(company)}</div>
<h1 style="font-size:22px;margin:0 0 18px">${esc(m.heading)}</h1>${body}${button}
</div></body></html>`;
}
