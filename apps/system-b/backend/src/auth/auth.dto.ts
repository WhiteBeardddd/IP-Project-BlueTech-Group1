import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import type { LoginDto } from '@bluetech/shared';

export class LoginBody implements LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}
