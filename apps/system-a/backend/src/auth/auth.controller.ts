import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentAccount, Public } from './auth.decorators.js';
import { LoginBody, RegisterApplicantBody } from './auth.dto.js';
import { AuthService } from './auth.service.js';
import type { AuthAccount } from './auth.types.js';

@ApiBearerAuth()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @ApiOperation({ security: [] })
  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginBody) {
    return this.auth.login(body);
  }

  @Public()
  @ApiOperation({ security: [] })
  @Post('register')
  register(@Body() body: RegisterApplicantBody) {
    return this.auth.register(body);
  }

  @Get('me')
  me(@CurrentAccount() account: AuthAccount) {
    return this.auth.me(account.id);
  }
}
