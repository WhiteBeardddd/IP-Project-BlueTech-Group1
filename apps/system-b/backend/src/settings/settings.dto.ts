import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type {
  CreateDepartmentDto,
  UpdateCompanySettingsDto,
  UpdateDepartmentDto,
} from '@bluetech/shared';

export class UpdateCompanySettingsBody implements UpdateCompanySettingsDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  company_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  tagline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  about?: string | null;

  @IsOptional()
  @IsEmail()
  hr_contact_email?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(24)
  probation_months?: number;
}

export class CreateDepartmentBody implements CreateDepartmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;
}

export class UpdateDepartmentBody implements UpdateDepartmentDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
