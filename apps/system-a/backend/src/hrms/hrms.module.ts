import { Module } from '@nestjs/common';
import { HrmsDispatchService } from './hrms-dispatch.service.js';

@Module({
  providers: [HrmsDispatchService],
  exports: [HrmsDispatchService],
})
export class HrmsModule {}
