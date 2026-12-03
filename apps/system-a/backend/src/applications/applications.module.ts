import { Module } from '@nestjs/common';
import { HrmsModule } from '../hrms/hrms.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import {
  PublicApplicationsController,
  RecruiterApplicationsController,
} from './applications.controllers.js';
import { ApplicationsService } from './applications.service.js';

@Module({
  imports: [JobsModule, HrmsModule],
  controllers: [PublicApplicationsController, RecruiterApplicationsController],
  providers: [ApplicationsService],
})
export class ApplicationsModule {}
