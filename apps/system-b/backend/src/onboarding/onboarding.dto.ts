import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import {
  ONBOARDING_CATEGORIES,
  type CreateOnboardingTaskDto,
  type OnboardingCategory,
  type UpdateOnboardingTaskDto,
} from '@bluetech/shared';
import { ISO_DATE_MESSAGE, ISO_DATE_PATTERN } from '../common/validators.js';

export class CreateOnboardingTaskBody implements CreateOnboardingTaskDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsIn(ONBOARDING_CATEGORIES)
  category: OnboardingCategory;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  due_date?: string | null;
}

export class UpdateOnboardingTaskBody implements UpdateOnboardingTaskDto {
  @IsOptional()
  @IsBoolean()
  done?: boolean;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @Matches(ISO_DATE_PATTERN, { message: ISO_DATE_MESSAGE })
  due_date?: string | null;
}
