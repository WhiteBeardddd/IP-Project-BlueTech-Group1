import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountsModule } from './accounts/accounts.module.js';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { ApplicantController, ProfileController } from './applicant/applicant.controller.js';
import { ApplicantService } from './applicant/applicant.service.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { ChatController } from './chat/chat.controller.js';
import { ChatService } from './chat/chat.service.js';
import { IntegrationModule } from './integration/integration.module.js';
import { PortalService } from './portal/portal.service.js';
import { PublicController } from './portal/public.controller.js';
import { SupabaseModule } from './supabase/supabase.module.js';
import { WebhooksController } from './webhooks/webhooks.controller.js';
import { WebhooksService } from './webhooks/webhooks.service.js';

/**
 * Job Board (System A): the applicant portal. It owns applicant accounts and
 * portal content; jobs and applications belong to the HRMS and are reached
 * through IntegrationModule (REST out, webhooks in).
 */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../../.env', '.env'] }), SupabaseModule, IntegrationModule, AccountsModule, AuthModule],
  controllers: [
    AppController,
    PublicController,
    ChatController,
    ApplicantController,
    ProfileController,
    WebhooksController,
    AdminController,
  ],
  providers: [AppService, PortalService, ApplicantService, WebhooksService, AdminService, ChatService],
})
export class AppModule {}
