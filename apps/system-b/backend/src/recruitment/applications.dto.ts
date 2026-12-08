import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  APPLICATION_STATUSES,
  EMPLOYMENT_STATUSES,
  type AddApplicationNoteDto,
  type ApplicationQuery,
  type ApplicationStatus,
  type EmploymentStatus,
  type ExtendOfferDto,
  type HireApplicantDto,
  type MoveStageDto,
  type OfferResponseRequest,
  type RateApplicationDto,
  type SubmitApplicationFields,
  type WithdrawRequest,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class ApplicationQueryDto extends PaginationQueryDto implements ApplicationQuery {
  @IsOptional()
  @IsUUID()
  job_id?: string;

  @IsOptional()
  @IsIn(APPLICATION_STATUSES)
  status?: ApplicationStatus;

  @IsOptional()
  @IsString()
  search?: string;
}

export class MoveStageBody implements MoveStageDto {
  @IsIn(APPLICATION_STATUSES)
  to: ApplicationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @IsOptional()
  @IsBoolean()
  internal?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  next_step_at?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  next_step_location?: string | null;
}

export class ExtendOfferBody implements ExtendOfferDto {
  @IsNumber(money)
  @Min(0)
  basic_salary: number;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  allowance?: number;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  start_date?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class HireApplicantBody implements HireApplicantDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  position?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  department?: string;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  date_hired?: string;

  @IsOptional()
  @IsIn(EMPLOYMENT_STATUSES)
  employment_status?: EmploymentStatus;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  basic_salary?: number;

  @IsOptional()
  @IsNumber(money)
  @Min(0)
  allowance?: number;
}

export class AddNoteBody implements AddApplicationNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  body: string;
}

export class RateBody implements RateApplicationDto {
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number | null;
}

// ---------- integration API bodies (sent by the Job Board backend) ----------

/** Multipart fields; everything arrives as strings. */
export class SubmitApplicationBody implements SubmitApplicationFields {
  @IsUUID()
  job_id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  applicant_ref: string;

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

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  cover_letter?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  answers: string = '[]';
}

export class OfferResponseBody implements OfferResponseRequest {
  @IsString()
  @IsNotEmpty()
  applicant_ref: string;

  @Type(() => Boolean)
  @IsBoolean()
  accept: boolean;
}

export class WithdrawBody implements WithdrawRequest {
  @IsString()
  @IsNotEmpty()
  applicant_ref: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string | null;
}

export class ApplicantRefQuery {
  @IsString()
  @IsNotEmpty()
  applicant_ref: string;
}
