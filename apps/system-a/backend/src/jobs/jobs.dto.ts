import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  EMPLOYMENT_TYPES,
  JOB_SORTS,
  JOB_STATUSES,
  type JobSort,
  WORK_SETUPS,
  type CreateJobDto,
  type EmploymentType,
  type JobQuery,
  type JobStatus,
  type ModerateJobDto,
  type ScreeningQuestion,
  type WorkSetup,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };
const notNull = (_: object, v: unknown) => v !== null;

export class ScreeningQuestionBody implements ScreeningQuestion {
  /** Optional on input; the server assigns one when missing. */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,40}$/, { message: 'id may only contain letters, digits, - and _' })
  id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  prompt: string;

  @IsBoolean()
  required: boolean;
}

export class CreateJobBody implements CreateJobDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  department: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  location: string;

  @IsIn(WORK_SETUPS)
  work_setup: WorkSetup;

  @IsIn(EMPLOYMENT_TYPES)
  employment_type: EmploymentType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  description: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  requirements: string[];

  @IsOptional()
  @ValidateIf(notNull)
  @IsNumber(money)
  @Min(0)
  salary_min?: number | null;

  @IsOptional()
  @ValidateIf(notNull)
  @IsNumber(money)
  @Min(0)
  salary_max?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ScreeningQuestionBody)
  screening_questions?: ScreeningQuestionBody[];

  @IsOptional()
  @ValidateIf(notNull)
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  closes_at?: string | null;
}

export class UpdateJobBody extends PartialType(CreateJobBody) {}

export class JobQueryDto extends PaginationQueryDto implements JobQuery {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsIn(JOB_SORTS)
  sort?: JobSort;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsIn(EMPLOYMENT_TYPES)
  employment_type?: EmploymentType;

  @IsOptional()
  @IsIn(WORK_SETUPS)
  work_setup?: WorkSetup;

  @IsOptional()
  @IsIn(JOB_STATUSES)
  status?: JobStatus;
}

/** Public listings are always PUBLISHED, so `status` isn't accepted. */
export class PublicJobQueryDto extends OmitType(JobQueryDto, ['status'] as const) {}

export class ModerateJobBody implements ModerateJobDto {
  @IsIn(['PUBLISHED', 'REJECTED', 'CLOSED'])
  status: 'PUBLISHED' | 'REJECTED' | 'CLOSED';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  moderation_note?: string;
}
