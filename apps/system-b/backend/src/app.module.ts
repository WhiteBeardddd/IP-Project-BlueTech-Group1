import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { AuthModule } from './auth/auth.module.js';
import { MeModule } from './me/me.module.js';
import { CandidatesModule } from './candidates/candidates.module.js';
import { EmployeesModule } from './employees/employees.module.js';
import { PayrollModule } from './payroll/payroll.module.js';
import { SalariesModule } from './salaries/salaries.module.js';
import { SupabaseModule } from './supabase/supabase.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    SupabaseModule,
    AuthModule,
    UsersModule,
    EmployeesModule,
    SalariesModule,
    AttendanceModule,
    PayrollModule,
    CandidatesModule,
    MeModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
