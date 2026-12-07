import { ApiBearerAuth } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser, RequirePermission } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { EmployeesService } from '../employees/employees.service.js';
import { CreateOnboardingTaskBody, UpdateOnboardingTaskBody } from './onboarding.dto.js';
import { OnboardingService } from './onboarding.service.js';

@ApiBearerAuth()
@Controller('onboarding')
@RequirePermission('manageOnboarding')
export class OnboardingController {
  constructor(
    private readonly onboarding: OnboardingService,
    private readonly employees: EmployeesService,
  ) {}

  @Get()
  overview() {
    return this.onboarding.overview();
  }

  @Get('employees/:employeeId')
  async forEmployee(@Param('employeeId', ParseUUIDPipe) employeeId: string) {
    await this.employees.assertExists(employeeId);
    return this.onboarding.forEmployee(employeeId);
  }

  /** Starts the default checklist for an employee who doesn't have one (e.g. hired before onboarding existed). */
  @Post('employees/:employeeId/defaults')
  async startDefaults(@Param('employeeId', ParseUUIDPipe) employeeId: string) {
    const employee = await this.employees.findOne(employeeId);
    const existing = await this.onboarding.forEmployee(employeeId);
    if (existing.length) return existing;
    return this.onboarding.createDefaults(employeeId, employee.date_hired);
  }

  @Post('employees/:employeeId/tasks')
  async create(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() body: CreateOnboardingTaskBody,
  ) {
    await this.employees.assertExists(employeeId);
    return this.onboarding.create(employeeId, body);
  }

  @Patch('tasks/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateOnboardingTaskBody,
    @CurrentUser() user: AuthUser,
  ) {
    return this.onboarding.update(id, body, user);
  }

  @Delete('tasks/:id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.onboarding.remove(id);
  }
}
