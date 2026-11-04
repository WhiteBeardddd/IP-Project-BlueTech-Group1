import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@bluetech/shared';
import { AppService } from './app.service.js';
import { Public } from './auth/auth.decorators.js';

@Controller()
@Public()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  health(): HealthResponse {
    return { status: 'ok' };
  }
}
