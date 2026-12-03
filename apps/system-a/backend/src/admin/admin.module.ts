import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { AdminController } from './admin.controller.js';

@Module({
  imports: [JobsModule, AccountsModule],
  controllers: [AdminController],
})
export class AdminModule {}
