import { ApiBearerAuth } from '@nestjs/swagger';
import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { OmitType } from '@nestjs/swagger';
import { AttendanceQueryDto } from '../attendance/attendance.dto.js';
import { AttendanceService } from '../attendance/attendance.service.js';
import { CurrentUser, RequirePermission } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { EmployeesService } from '../employees/employees.service.js';
import { PayrollQueryDto } from '../payroll/payroll.dto.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { PayrollService } from '../payroll/payroll.service.js';

class MyAttendanceQuery extends OmitType(AttendanceQueryDto, ['employee_id'] as const) {}
class MyPayslipQuery extends OmitType(PayrollQueryDto, ['employee_id'] as const) {}

/**
 * Employee self-service. Every query is pinned to the caller's own employee
 * record (linked by email), so no role can read someone else's data here.
 */
@ApiBearerAuth()
@Controller('me')
@RequirePermission('selfService')
export class MeController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly attendance: AttendanceService,
    private readonly payroll: PayrollService,
    private readonly onboarding: OnboardingService,
  ) {}

  @Get('profile')
  async profile(@CurrentUser() user: AuthUser) {
    return this.employees.findOne(await this.employeeIdOf(user));
  }

  @Get('attendance')
  async myAttendance(@CurrentUser() user: AuthUser, @Query() query: MyAttendanceQuery) {
    return this.attendance.findAll({ ...query, employee_id: await this.employeeIdOf(user) });
  }

  @Get('payslips')
  async myPayslips(@CurrentUser() user: AuthUser, @Query() query: MyPayslipQuery) {
    return this.payroll.findAll({ ...query, employee_id: await this.employeeIdOf(user) });
  }

  @Get('payslips/:id')
  async myPayslip(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const employeeId = await this.employeeIdOf(user);
    const payslip = await this.payroll.findOne(id);
    // 404 rather than 403 so other people's payslip ids aren't confirmed to exist.
    if (payslip.employee_id !== employeeId) throw new NotFoundException('Payroll record not found');
    return payslip;
  }

  /** The caller's onboarding checklist (read-only for employees). */
  @Get('onboarding')
  async myOnboarding(@CurrentUser() user: AuthUser) {
    return this.onboarding.forEmployee(await this.employeeIdOf(user));
  }

  private async employeeIdOf(user: AuthUser): Promise<string> {
    const employee = await this.employees.findSummaryByEmail(user.email);
    if (!employee) {
      throw new NotFoundException('No employee record is linked to this account');
    }
    return employee.id;
  }
}
