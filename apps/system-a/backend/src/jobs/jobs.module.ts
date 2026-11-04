import { Module } from '@nestjs/common';
import { PublicJobsController, RecruiterJobsController } from './jobs.controllers.js';
import { JobsService } from './jobs.service.js';

@Module({
  controllers: [PublicJobsController, RecruiterJobsController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
