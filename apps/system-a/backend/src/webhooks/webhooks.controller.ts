import { Body, Controller, Headers, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { INTEGRATION_SIGNATURE_HEADER, type HrmsWebhookEvent } from '@bluetech/shared';
import { Public } from '../auth/auth.decorators.js';
import { WebhooksService } from './webhooks.service.js';

/** Inbound webhooks from the HRMS. No user token: authenticity comes from the HMAC signature. */
@Controller('integration/v1/webhooks')
@Public()
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post('hrms')
  @HttpCode(200)
  hrms(
    @Req() req: RawBodyRequest<Request>,
    @Headers(INTEGRATION_SIGNATURE_HEADER) signature: string | undefined,
    @Body() event: HrmsWebhookEvent,
  ) {
    return this.webhooks.receive(req.rawBody, signature, event);
  }
}
