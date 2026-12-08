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
  Query,
} from '@nestjs/common';
import { RequirePermission } from '../auth/auth.decorators.js';
import {
  CreatePayrollBody,
  GeneratePayrollRunBody,
  PayrollQueryDto,
  UpdatePayrollBody,
} from './payroll.dto.js';
import { PayrollService } from './payroll.service.js';

@ApiBearerAuth()
@Controller('payroll')
@RequirePermission('viewHrRecords')
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @Get()
  findAll(@Query() query: PayrollQueryDto) {
    return this.payroll.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.payroll.findOne(id);
  }

  @Post()
  @RequirePermission('editHrRecords')
  create(@Body() body: CreatePayrollBody) {
    return this.payroll.create(body);
  }

  @Post('run')
  @RequirePermission('editHrRecords')
  run(@Body() body: GeneratePayrollRunBody) {
    return this.payroll.run(body);
  }

  @Patch(':id')
  @RequirePermission('editHrRecords')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdatePayrollBody) {
    return this.payroll.update(id, body);
  }

  @Delete(':id')
  @RequirePermission('deleteHrRecords')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.payroll.remove(id);
  }
}
