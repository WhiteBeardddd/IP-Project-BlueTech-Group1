import { ApiBearerAuth } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, RequirePermission } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { WebhookDispatcherService } from '../outbox/webhook-dispatcher.service.js';
import { CreateDepartmentBody, UpdateCompanySettingsBody, UpdateDepartmentBody } from './settings.dto.js';
import { SettingsService } from './settings.service.js';

@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settings: SettingsService,
    private readonly dispatcher: WebhookDispatcherService,
  ) {}

  /** Any signed-in user: the frontend shows the company name everywhere. */
  @Get()
  company() {
    return this.settings.company();
  }

  @Patch()
  @RequirePermission('manageSettings')
  updateCompany(@Body() body: UpdateCompanySettingsBody, @CurrentUser() user: AuthUser) {
    return this.settings.updateCompany(body, user.email);
  }

  /** Any signed-in user: drives department dropdowns. `?active=true` hides retired ones. */
  @Get('departments')
  departments(@Query('active') active?: string) {
    return this.settings.departments(active === 'true');
  }

  @Post('departments')
  @RequirePermission('manageSettings')
  createDepartment(@Body() body: CreateDepartmentBody, @CurrentUser() user: AuthUser) {
    return this.settings.createDepartment(body, user.email);
  }

  @Patch('departments/:id')
  @RequirePermission('manageSettings')
  updateDepartment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateDepartmentBody,
    @CurrentUser() user: AuthUser,
  ) {
    return this.settings.updateDepartment(id, body, user.email);
  }

  @Delete('departments/:id')
  @RequirePermission('manageSettings')
  @HttpCode(204)
  removeDepartment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.settings.removeDepartment(id, user.email);
  }

  /** Outbox state and recent webhook deliveries to the Job Board. */
  @Get('integration')
  @RequirePermission('manageSettings')
  integration() {
    return this.settings.integrationHealth();
  }

  /** Re-queues a failed webhook for background delivery through RabbitMQ. */
  @Post('integration/outbox/:id/retry')
  @RequirePermission('manageSettings')
  @HttpCode(200)
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.dispatcher.retry(id);
  }
}
