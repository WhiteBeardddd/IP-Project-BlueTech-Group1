import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from './auth.decorators.js';
import { ChangePasswordBody, LoginBody } from './auth.dto.js';
import { AuthService } from './auth.service.js';
import type { AuthUser } from './auth.types.js';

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

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Post('password')
  @HttpCode(200)
  changePassword(@Body() body: ChangePasswordBody, @CurrentUser() user: AuthUser) {
    return this.auth.changePassword(user, body);
  }
}
