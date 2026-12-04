import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  EMPLOYMENT_TYPES,
  JOB_STATUSES,
  WORK_SETUPS,
  type CreateJobDto,
  type EmploymentType,
  type JobQuery,
  type JobStatus,
  type ScreeningQuestion,
  type SetJobStatusDto,
  type WorkSetup,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class ScreeningQuestionBody implements ScreeningQuestion {
  @IsString()
  @Matches(/^[a-z0-9_-]{1,40}$/i, { message: 'question id must be 1-40 letters, digits, - or _' })
  id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  prompt: string;

  @IsBoolean()
  required: boolean;
}

export class CreateJobBody implements CreateJobDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  department: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  location: string;

  @IsIn(WORK_SETUPS)
  work_setup: WorkSetup;

  @IsIn(EMPLOYMENT_TYPES)
  employment_type: EmploymentType;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  summary?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  description: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  responsibilities?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  requirements?: string[];

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  salary_min?: number | null;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  salary_max?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  openings?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ScreeningQuestionBody)
  screening_questions?: ScreeningQuestionBody[];

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  closes_at?: string | null;
}

export class UpdateJobBody extends PartialType(CreateJobBody) {}

export class SetJobStatusBody implements SetJobStatusDto {
  @IsIn(JOB_STATUSES)
  status: JobStatus;
}

export class JobQueryDto extends PaginationQueryDto implements JobQuery {
  @IsOptional()
  @IsIn(JOB_STATUSES)
  status?: JobStatus;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  search?: string;
}

/** Public (Job Board) listing filters. */
export class PublicJobQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsIn(WORK_SETUPS)
  work_setup?: WorkSetup;

  @IsOptional()
  @IsIn(EMPLOYMENT_TYPES)
  employment_type?: EmploymentType;
}
