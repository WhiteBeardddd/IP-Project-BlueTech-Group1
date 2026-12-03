import { PartialType } from '@nestjs/mapped-types';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import {
  EMPLOYMENT_STATUSES,
  type CreateEmployeeDto,
  type EmployeeQuery,
  type EmploymentStatus,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

export class CreateEmployeeBody implements CreateEmployeeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  full_name: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contact_number?: string | null;

  @IsString()
  @IsNotEmpty()
  position: string;

  @IsString()
  @IsNotEmpty()
  department: string;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  date_hired?: string;

  @IsOptional()
  @IsIn(EMPLOYMENT_STATUSES)
  employment_status?: EmploymentStatus;
}

export class UpdateEmployeeBody extends PartialType(CreateEmployeeBody) {}

export class EmployeeQueryDto extends PaginationQueryDto implements EmployeeQuery {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsIn(EMPLOYMENT_STATUSES)
  employment_status?: EmploymentStatus;
}
