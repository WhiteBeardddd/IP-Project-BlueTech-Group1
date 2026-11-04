import { Module } from '@nestjs/common';
import { CandidatesController } from './candidates.controller.js';
import { CandidatesService } from './candidates.service.js';
import { IntegrationApiKeyGuard } from './integration-api-key.guard.js';

@Module({
  controllers: [CandidatesController],
  providers: [CandidatesService, IntegrationApiKeyGuard],
})
export class CandidatesModule {}
