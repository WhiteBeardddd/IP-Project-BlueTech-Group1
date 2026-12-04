import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** External API #1: Brevo transactional email (https://developers.brevo.com/reference/sendtransacemail). */
const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10_000;

export interface MailMessage {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  text: string;
}

export interface MailResult {
  sent: boolean;
  /** Brevo message id when sent; otherwise why it wasn't. */
  messageId?: string;
  reason?: 'not_configured' | 'failed';
  error?: string;
}

/**
 * Sends email through Brevo. Without BREVO_API_KEY (local dev) messages are
 * logged instead, so every flow still works end to end.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return Boolean(this.config.get('BREVO_API_KEY') && this.config.get('MAIL_FROM_EMAIL'));
  }

  async send(message: MailMessage): Promise<MailResult> {
    const apiKey = this.config.get<string>('BREVO_API_KEY');
    const fromEmail = this.config.get<string>('MAIL_FROM_EMAIL');
    if (!apiKey || !fromEmail) {
      this.logger.log(
        `[mail not configured] To: ${message.to.email} | ${message.subject}\n${message.text}`,
      );
      return { sent: false, reason: 'not_configured' };
    }

    try {
      const res = await fetch(BREVO_SEND_URL, {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: fromEmail, name: this.config.get<string>('MAIL_FROM_NAME') ?? 'BlueTech HR' },
          to: [message.to],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const body = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string };
      if (!res.ok) {
        this.logger.warn(`Brevo rejected mail to ${message.to.email}: ${res.status} ${body.message ?? ''}`);
        return { sent: false, reason: 'failed', error: `${res.status} ${body.message ?? ''}`.trim() };
      }
      this.logger.log(`Mail "${message.subject}" sent to ${message.to.email} (${body.messageId})`);
      return { sent: true, messageId: body.messageId };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Brevo unreachable for ${message.to.email}: ${error}`);
      return { sent: false, reason: 'failed', error };
    }
  }
}

/** Minimal branded HTML wrapper for transactional mail. */
export function emailLayout(company: string, heading: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6">${esc(p)}</p>`).join('');
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="background:#1f4d3a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f4f5f2;font-family:Segoe UI,Arial,sans-serif;color:#1d2420">
<div style="max-width:560px;margin:32px auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e3e6e0">
<div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#5d6b63;margin-bottom:8px">${esc(company)}</div>
<h1 style="font-size:22px;margin:0 0 18px">${esc(heading)}</h1>${body}${button}
</div></body></html>`;
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
