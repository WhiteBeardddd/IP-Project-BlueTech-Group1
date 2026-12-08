import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { DeleteApplicantAccountDto, JobBoardLoginDto, RegisterApplicantDto, UpdateProfileDto } from '@bluetech/shared';

export class DeleteApplicantAccountBody implements DeleteApplicantAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

export class LoginBody implements JobBoardLoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

export class RegisterApplicantBody implements RegisterApplicantDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72) // bcrypt only uses the first 72 bytes
  password: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  full_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contact_number?: string | null;
}

export class UpdateProfileBody implements UpdateProfileDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  full_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contact_number?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  headline?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string | null;
}
