import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  ACCOUNT_STATUSES,
  EMPLOYMENT_TYPES,
  WORK_SETUPS,
  type AccountQuery,
  type AccountStatus,
  type EmploymentType,
  type IntegrationLogQuery,
  type PublicJobQuery,
  type UpdatePortalSettingsDto,
  type WorkSetup,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';

export class PublicJobQueryDto extends PaginationQueryDto implements PublicJobQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  department?: string;

  @IsOptional()
  @IsIn(WORK_SETUPS)
  work_setup?: WorkSetup;

  @IsOptional()
  @IsIn(EMPLOYMENT_TYPES)
  employment_type?: EmploymentType;
}

export class UpdatePortalSettingsBody implements UpdatePortalSettingsDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  hero_title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  hero_subtitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  announcement?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsUUID('all', { each: true })
  featured_job_ids?: string[];
}

export class AccountQueryDto extends PaginationQueryDto implements AccountQuery {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(ACCOUNT_STATUSES)
  status?: AccountStatus;
}

export class SetAccountStatusBody {
  @IsIn(ACCOUNT_STATUSES)
  status: AccountStatus;
}

export class IntegrationLogQueryDto extends PaginationQueryDto implements IntegrationLogQuery {
  @IsOptional()
  @IsIn(['OUTBOUND', 'INBOUND'])
  direction?: 'OUTBOUND' | 'INBOUND';

  @IsOptional()
  @IsIn(['HRMS', 'BREVO', 'GEMINI'])
  target?: 'HRMS' | 'BREVO' | 'GEMINI';

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  failed_only?: boolean;
}
