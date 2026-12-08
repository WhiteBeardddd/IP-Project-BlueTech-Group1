import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import type { ChangePasswordDto, LoginDto } from '@bluetech/shared';

export class LoginBody implements LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

export class ChangePasswordBody implements ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  current_password: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  new_password: string;
}
