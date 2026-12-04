import { Module } from '@nestjs/common';
import { ApplicantViewService } from './applicant-view.js';
import { WebhookDispatcherService } from './webhook-dispatcher.service.js';

@Module({
  providers: [ApplicantViewService, WebhookDispatcherService],
  exports: [ApplicantViewService, WebhookDispatcherService],
})
export class OutboxModule {}
