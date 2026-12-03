import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsOptional, IsUUID, Matches, ValidateIf } from 'class-validator';
import {
  ATTENDANCE_STATUSES,
  type AttendanceQuery,
  type AttendanceStatus,
  type CreateAttendanceDto,
  type UUID,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import {
  ISO_DATE_MESSAGE,
  ISO_DATE_PATTERN,
  TIME_MESSAGE,
  TIME_PATTERN,
} from '../common/validators.js';

export class CreateAttendanceBody implements CreateAttendanceDto {
  @IsUUID()
  employee_id: UUID;

  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  date: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  time_in?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  time_out?: string | null;

  @IsIn(ATTENDANCE_STATUSES)
  status: AttendanceStatus;
}

export class UpdateAttendanceBody extends PartialType(
  OmitType(CreateAttendanceBody, ['employee_id'] as const),
) {}

export class AttendanceQueryDto extends PaginationQueryDto implements AttendanceQuery {
  @IsOptional()
  @IsUUID()
  employee_id?: UUID;

  @IsOptional()
  @IsIn(ATTENDANCE_STATUSES)
  status?: AttendanceStatus;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  from?: string;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  to?: string;
}
