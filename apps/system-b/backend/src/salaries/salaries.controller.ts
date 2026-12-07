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
import { CreateSalaryBody, SalaryQuery, UpdateSalaryBody } from './salaries.dto.js';
import { SalariesService } from './salaries.service.js';

@ApiBearerAuth()
@Controller('salaries')
@RequirePermission('viewHrRecords')
export class SalariesController {
  constructor(private readonly salaries: SalariesService) {}

  @Get()
  findAll(@Query() query: SalaryQuery) {
    return this.salaries.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.salaries.findOne(id);
  }

  @Post()
  @RequirePermission('editHrRecords')
  create(@Body() body: CreateSalaryBody) {
    return this.salaries.create(body);
  }

  @Patch(':id')
  @RequirePermission('editHrRecords')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateSalaryBody) {
    return this.salaries.update(id, body);
  }

  @Delete(':id')
  @RequirePermission('deleteHrRecords')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.salaries.remove(id);
  }
}
