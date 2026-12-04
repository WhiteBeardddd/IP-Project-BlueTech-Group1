import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module.js';
import { EmployeesModule } from '../employees/employees.module.js';
import { OnboardingModule } from '../onboarding/onboarding.module.js';
import { PayrollModule } from '../payroll/payroll.module.js';
import { MeController } from './me.controller.js';

@Module({
  imports: [EmployeesModule, AttendanceModule, PayrollModule, OnboardingModule],
  controllers: [MeController],
})
export class MeModule {}
