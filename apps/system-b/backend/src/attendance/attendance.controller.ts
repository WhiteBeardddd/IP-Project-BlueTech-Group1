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
  AttendanceQueryDto,
  CreateAttendanceBody,
  UpdateAttendanceBody,
} from './attendance.dto.js';
import { AttendanceService } from './attendance.service.js';

@ApiBearerAuth()
@Controller('attendance')
@RequirePermission('viewHrRecords')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get()
  findAll(@Query() query: AttendanceQueryDto) {
    return this.attendance.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.attendance.findOne(id);
  }

  @Post()
  @RequirePermission('editHrRecords')
  create(@Body() body: CreateAttendanceBody) {
    return this.attendance.create(body);
  }

  @Patch(':id')
  @RequirePermission('editHrRecords')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateAttendanceBody) {
    return this.attendance.update(id, body);
  }

  @Delete(':id')
  @RequirePermission('deleteHrRecords')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.attendance.remove(id);
  }
}
