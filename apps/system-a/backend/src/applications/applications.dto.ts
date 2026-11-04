import { plainToInstance, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  APPLICATION_STATUSES,
  type ApplicationQuery,
  type ApplicationStatus,
  type ExtendOfferDto,
  type MoveStageDto,
  type RespondToOfferDto,
  type ScreeningAnswer,
  type SubmitApplicationDto,
} from '@bluetech/shared';
import { PaginationQueryDto } from '../common/pagination.js';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

const money = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false };

export class ScreeningAnswerBody implements ScreeningAnswer {
  @IsString()
  @IsNotEmpty()
  question_id: string;

  @IsString()
  @MaxLength(5000)
  answer: string;
}

/** multipart/form-data fields; `answers` arrives as a JSON string. */
export class SubmitApplicationBody implements SubmitApplicationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  full_name: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contact_number?: string;

  @Transform(({ value }: { value: unknown }) => {
    let parsed = value ?? [];
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed || '[]');
      } catch {
        return parsed; // left as a string so @IsArray reports it
      }
    }
    return Array.isArray(parsed) ? plainToInstance(ScreeningAnswerBody, parsed) : parsed;
  })
  @IsArray({ message: 'answers must be a JSON array of { question_id, answer }' })
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  answers: ScreeningAnswerBody[];
}

export class RespondToOfferBody implements RespondToOfferDto {
  @IsBoolean()
  accept: boolean;
}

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
  start_date?: string;
}
