import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ActivityModule } from './activity/activity.service.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DashboardModule } from './dashboard/dashboard.service.js';
import { EmployeesModule } from './employees/employees.module.js';
import { HolidaysModule } from './holidays/holidays.service.js';
import { IntegrationModule } from './integration/integration.module.js';
import { MailModule } from './mail/mail.service.js';
import { MeModule } from './me/me.module.js';
import { OnboardingModule } from './onboarding/onboarding.module.js';
import { PayrollModule } from './payroll/payroll.module.js';
import { RecruitmentModule } from './recruitment/recruitment.module.js';
import { SalariesModule } from './salaries/salaries.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { SupabaseModule } from './supabase/supabase.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../../.env', '.env'] }),
    // global infrastructure
    SupabaseModule,
    ActivityModule,
    MailModule,
    HolidaysModule,
    // HR
    AuthModule,
    UsersModule,
    EmployeesModule,
    SalariesModule,
    AttendanceModule,
    PayrollModule,
    OnboardingModule,
    DashboardModule,
    SettingsModule,
    MeModule,
    // recruitment + the Job Board integration API
    RecruitmentModule,
    IntegrationModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
