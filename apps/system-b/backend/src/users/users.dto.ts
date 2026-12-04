import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { HRMS_ROLES, type CreateUserDto, type HrmsRole, type UpdateUserDto } from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';

export class CreateUserBody implements CreateUserDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  full_name?: string | null;

  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt only uses the first 72 bytes
  password: string;

  @IsOptional()
  @IsIn(HRMS_ROLES)
  role?: HrmsRole;
}

export class UpdateUserBody implements UpdateUserDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  full_name?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @IsOptional()
  @IsIn(HRMS_ROLES)
  role?: HrmsRole;
}

export class UserQuery extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(HRMS_ROLES)
  role?: HrmsRole;
}
