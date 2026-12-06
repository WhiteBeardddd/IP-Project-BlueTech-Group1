import { Module } from '@nestjs/common';
import { ApplicantViewService } from './applicant-view.js';
import { WebhookDispatcherService } from './webhook-dispatcher.service.js';
import { WebhookQueueService } from './webhook-queue.service.js';

@Module({
  providers: [ApplicantViewService, WebhookQueueService, WebhookDispatcherService],
  exports: [ApplicantViewService, WebhookDispatcherService],
})
export class OutboxModule {}
