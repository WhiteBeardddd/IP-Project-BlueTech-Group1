import { Module } from '@nestjs/common';
import { OnboardingModule } from '../onboarding/onboarding.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ApplicationsService } from './applications.service.js';
import { JobsService } from './jobs.service.js';
import { ApplicationsController, JobsController } from './recruitment.controllers.js';

@Module({
  imports: [OutboxModule, OnboardingModule, SettingsModule],
  controllers: [JobsController, ApplicationsController],
  providers: [JobsService, ApplicationsService],
  exports: [JobsService, ApplicationsService],
})
export class RecruitmentModule {}
