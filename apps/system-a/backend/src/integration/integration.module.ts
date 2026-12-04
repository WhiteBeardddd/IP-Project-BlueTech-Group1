import { Global, Module } from '@nestjs/common';
import { HrmsClient } from './hrms-client.service.js';
import { IntegrationLogService } from './integration-log.service.js';
import { MailService } from './mail.service.js';

/** Everything that crosses the Job Board's boundary: the HRMS API, Brevo, and the call log. */
@Global()
@Module({
  providers: [IntegrationLogService, HrmsClient, MailService],
  exports: [IntegrationLogService, HrmsClient, MailService],
})
export class IntegrationModule {}
