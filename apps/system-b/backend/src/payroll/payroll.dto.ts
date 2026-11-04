import { OmitType, PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsNumber,
  IsOptional,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';
import type {
  CreatePayrollDto,
  GeneratePayrollRunDto,
  PayrollQuery,
  UUID,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class CreatePayrollBody implements CreatePayrollDto {
  @IsUUID()
  employee_id: UUID;

  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  payroll_date: string;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  basic_salary?: number;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  allowance?: number;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  deductions?: number;
}

export class UpdatePayrollBody extends PartialType(
  OmitType(CreatePayrollBody, ['employee_id'] as const),
) {}

export class GeneratePayrollRunBody implements GeneratePayrollRunDto {
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  payroll_date: string;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  employee_ids?: UUID[];
}

export class PayrollQueryDto extends PaginationQueryDto implements PayrollQuery {
  @IsOptional()
  @IsUUID()
  employee_id?: UUID;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  from?: string;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  to?: string;
}
