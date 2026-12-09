import { ApiBearerAuth } from '@nestjs/swagger';
import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, HttpCode } from '@nestjs/common';
import { AccountsService } from '../accounts/accounts.service.js';
import { CurrentAccount, Roles } from '../auth/auth.decorators.js';
import type { AuthAccount } from '../auth/auth.types.js';
import { HrmsClient } from '../integration/hrms-client.service.js';
import { IntegrationLogService } from '../integration/integration-log.service.js';
import { MailService } from '../integration/mail.service.js';
import {
  AccountQueryDto,
  IntegrationLogQueryDto,
  SetAccountStatusBody,
  UpdatePortalSettingsBody,
} from '../portal/portal.dto.js';
import { PortalService } from '../portal/portal.service.js';
import { WebhooksService } from '../webhooks/webhooks.service.js';
import { AdminService } from './admin.service.js';

/** Portal administration: applicants, homepage content and the integration monitor. */
@ApiBearerAuth()
@Controller('admin')
@Roles('PORTAL_ADMIN')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly accounts: AccountsService,
    private readonly portal: PortalService,
    private readonly log: IntegrationLogService,
    private readonly webhooks: WebhooksService,
    private readonly hrms: HrmsClient,
    private readonly mail: MailService,
  ) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('accounts')
  accountsList(@Query() query: AccountQueryDto) {
    return this.accounts.listApplicants(query);
  }

  @Put('accounts/:id/status')
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetAccountStatusBody,
    @CurrentAccount() account: AuthAccount,
  ) {
    return this.accounts.setStatus(id, body.status, account.id);
  }

  @Get('settings')
  settings() {
    return this.portal.settings();
  }

  @Patch('settings')
  updateSettings(@Body() body: UpdatePortalSettingsBody) {
    return this.portal.updateSettings(body);
  }

  @Get('integration/log')
  integrationLog(@Query() query: IntegrationLogQueryDto) {
    return this.log.list(query);
  }

  @Get('integration/webhooks')
  webhookInbox() {
    return this.webhooks.inbox();
  }

  /** Compares the Job Board's copy of an application with the live HRMS status. */
  @Get('integration/status/:referenceCode')
  hrmsStatus(@Param('referenceCode') referenceCode: string) {
    if (!/^[A-Za-z0-9-]{1,32}$/.test(referenceCode.trim())) {
      throw new BadRequestException('Enter a reference code like BT-7KQ2MX');
    }
    return this.admin.checkHrmsStatus(referenceCode);
  }

  /** Checks the HRMS is reachable and refreshes cached jobs. */
  @Post('integration/ping')
  @HttpCode(200)
  async ping() {
    this.portal.invalidate();
    const latency = await this.hrms.ping();
    return { hrms_online: latency !== null, latency_ms: latency, brevo_configured: this.mail.configured };
  }
}
