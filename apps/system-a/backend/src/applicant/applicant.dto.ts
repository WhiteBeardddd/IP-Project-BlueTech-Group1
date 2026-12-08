import { Type } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import type { ApplyDto } from '@bluetech/shared';

/** Multipart fields of POST /jobs/:id/apply (the résumé is the `resume` file part). */
export class ApplyBody implements ApplyDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  cover_letter?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contact_number?: string | null;

  /** JSON-encoded ScreeningAnswer[]; the HRMS validates it against the job's questions. */
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  answers?: string;
}

export class OfferResponseBody {
  @Type(() => Boolean)
  @IsBoolean()
  accept: boolean;
}

export class WithdrawBody {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string | null;
}
