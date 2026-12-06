import { Body, Controller, Headers, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { INTEGRATION_SIGNATURE_HEADER, type HrmsWebhookEvent } from '@bluetech/shared';
import { Public } from '../auth/auth.decorators.js';
import { ApiBody, ApiOperation, ApiSecurity } from '@nestjs/swagger';
import { WebhooksService } from './webhooks.service.js';

/** Inbound webhooks from the HRMS. No user token: authenticity comes from the HMAC signature. */
@Controller('integration/v1/webhooks')
@ApiSecurity('webhookSignature')
@Public()
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('hrms')
  @ApiOperation({ summary: 'Receive an HRMS event', description: 'Called by the HRMS outbox dispatcher. Signature is sha256=<HMAC-SHA256 of the exact UTF-8 JSON body using HRMS_INTEGRATION_API_KEY>. Repeated event_id values are acknowledged without applying twice. Demonstrate delivery through the real hiring flow; changing the body requires a new signature.' })
  @ApiBody({ schema: { type: 'object', required: ['event_id', 'event_type', 'occurred_at', 'attempt', 'data'], properties: { event_id: { type: 'string', format: 'uuid' }, event_type: { type: 'string' }, occurred_at: { type: 'string', format: 'date-time' }, attempt: { type: 'integer', minimum: 1 }, data: { type: 'object', description: 'change and full applicant-safe application snapshot; see packages/shared/src/integration/contract.ts.', additionalProperties: true } } } })
  @HttpCode(200)
  hrms(
    @Req() req: RawBodyRequest<Request>,
    @Headers(INTEGRATION_SIGNATURE_HEADER) signature: string | undefined,
    @Body() event: HrmsWebhookEvent,
  ) {
    return this.webhooks.receive(req.rawBody, signature, event);
  }
}
