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
  Put,
  Query,
} from '@nestjs/common';
import { RequirePermission } from '../auth/auth.decorators.js';
import { UpdateSalaryBody } from '../salaries/salaries.dto.js';
import { SalariesService } from '../salaries/salaries.service.js';
import { CreateEmployeeBody, EmployeeQueryDto, UpdateEmployeeBody } from './employees.dto.js';
import { EmployeesService } from './employees.service.js';

@ApiBearerAuth()
@Controller('employees')
@RequirePermission('viewHrRecords')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly salaries: SalariesService,
  ) {}

  @Get()
  findAll(@Query() query: EmployeeQueryDto) {
    return this.employees.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.employees.findOne(id);
  }

  @Post()
  @RequirePermission('editHrRecords')
  create(@Body() body: CreateEmployeeBody) {
    return this.employees.create(body);
  }

  @Patch(':id')
  @RequirePermission('editHrRecords')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateEmployeeBody) {
    return this.employees.update(id, body);
  }

  @Delete(':id')
  @RequirePermission('deleteHrRecords')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.employees.remove(id);
  }

  /** The employee's current salary record. */
  @Get(':id/salary')
  async getSalary(@Param('id', ParseUUIDPipe) id: string) {
    await this.employees.assertExists(id);
    return this.salaries.findByEmployee(id);
  }

  /** Creates or replaces the employee's salary record (one per employee). */
  @Put(':id/salary')
  @RequirePermission('editHrRecords')
  async upsertSalary(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateSalaryBody) {
    await this.employees.assertExists(id);
    return this.salaries.upsertForEmployee(id, body);
  }
}
