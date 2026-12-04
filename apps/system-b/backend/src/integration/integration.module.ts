import { Module } from '@nestjs/common';
import { RecruitmentModule } from '../recruitment/recruitment.module.js';
import { IntegrationApiKeyGuard } from './integration-api-key.guard.js';
import { IntegrationController } from './integration.controller.js';

@Module({
  imports: [RecruitmentModule],
  controllers: [IntegrationController],
  providers: [IntegrationApiKeyGuard],
})
export class IntegrationModule {}
