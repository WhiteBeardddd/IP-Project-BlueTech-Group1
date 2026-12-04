import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import type { CreateSalaryDto, UpdateSalaryDto, UUID } from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class CreateSalaryBody implements CreateSalaryDto {
  @IsUUID()
  employee_id: UUID;

  @IsNumber(money)
  @Min(0)
  basic_salary: number;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  allowance?: number;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  deductions?: number;
}

export class UpdateSalaryBody
  extends PartialType(OmitType(CreateSalaryBody, ['employee_id'] as const))
  implements UpdateSalaryDto {}

export class SalaryQuery extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  employee_id?: UUID;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  search?: string;
}
