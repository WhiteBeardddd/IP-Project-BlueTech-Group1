import { Type } from 'class-transformer';
import {
  Equals,
  IsEmail,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  CANDIDATE_REVIEW_STATUSES,
  EMPLOYMENT_STATUSES,
  RECOMMEND_CANDIDATE_EVENT,
  RECOMMEND_CANDIDATE_VERSION,
  type ApproveCandidateDto,
  type CandidateQuery,
  type CandidateReviewStatus,
  type EmploymentStatus,
  type RecommendCandidatePayload,
  type RejectCandidateDto,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };
const notNull = (_: object, v: unknown) => v !== null;

// ---------- POST /candidates/recommend (from System A) ----------

class RecommendSource {
  @Equals('job-board')
  system: 'job-board';

  @IsUUID()
  application_id: string;

  @IsString()
  @IsNotEmpty()
  reference_code: string;

  @IsUUID()
  job_id: string;
}

class RecommendCandidateInfo {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  full_name: string;

  @IsEmail()
  email: string;

  @ValidateIf(notNull)
  @IsString()
  @MaxLength(50)
  contact_number: string | null;

  @ValidateIf(notNull)
  @IsUrl({ require_tld: false })
  resume_url: string | null;
}

class RecommendPosition {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  department: string;
}

class RecommendOffer {
  @IsNumber(money)
  @Min(0)
  basic_salary: number;

  @IsNumber(money)
  @Min(0)
  allowance: number;

  @ValidateIf(notNull)
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  start_date: string | null;
}

class RecommendRecruiter {
  @IsString()
  name: string;

  @IsEmail()
  email: string;
}

export class RecommendCandidateBody implements RecommendCandidatePayload {
  @Equals(RECOMMEND_CANDIDATE_EVENT)
  event: typeof RECOMMEND_CANDIDATE_EVENT;

  @Equals(RECOMMEND_CANDIDATE_VERSION)
  version: typeof RECOMMEND_CANDIDATE_VERSION;

  @IsISO8601()
  sent_at: string;

  @IsObject()
  @ValidateNested()
  @Type(() => RecommendSource)
  source: RecommendSource;

  @IsObject()
  @ValidateNested()
  @Type(() => RecommendCandidateInfo)
  candidate: RecommendCandidateInfo;

  @IsObject()
  @ValidateNested()
  @Type(() => RecommendPosition)
  position: RecommendPosition;

  @IsObject()
  @ValidateNested()
  @Type(() => RecommendOffer)
  offer: RecommendOffer;

  @IsObject()
  @ValidateNested()
  @Type(() => RecommendRecruiter)
  recruiter: RecommendRecruiter;

  @IsOptional()
  @ValidateIf(notNull)
  @IsString()
  @MaxLength(5000)
  notes?: string | null;
}

// ---------- HR Manager review ----------

export class CandidateQueryDto extends PaginationQueryDto implements CandidateQuery {
  @IsOptional()
  @IsIn(CANDIDATE_REVIEW_STATUSES)
  status?: CandidateReviewStatus;

  @IsOptional()
  @IsString()
  search?: string;
}

export class ApproveCandidateBody implements ApproveCandidateDto {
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

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  review_notes?: string;
}

export class RejectCandidateBody implements RejectCandidateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  review_notes: string;
}
