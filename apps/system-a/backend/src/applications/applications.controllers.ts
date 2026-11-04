import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RESUME_FORM_FIELD, RESUME_MAX_BYTES } from '@bluetech/shared';
import { CurrentAccount, Public, Roles } from '../auth/auth.decorators.js';
import type { AuthAccount } from '../auth/auth.types.js';
import {
  ApplicationQueryDto,
  ExtendOfferBody,
  MoveStageBody,
  RespondToOfferBody,
  SubmitApplicationBody,
} from './applications.dto.js';
import { ApplicationsService } from './applications.service.js';
import type { UploadedResume } from './resume-file.js';

/** Applicant-facing endpoints: no account, identified by their status-link token. */
@Controller()
@Public()
export class PublicApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  /** multipart/form-data: full_name, email, contact_number?, answers (JSON), resume (file). */
  @Post('jobs/:id/applications')
  @UseInterceptors(
    FileInterceptor(RESUME_FORM_FIELD, { limits: { fileSize: RESUME_MAX_BYTES, files: 1 } }),
  )
  apply(
    @Param('id', ParseUUIDPipe) jobId: string,
    @Body() body: SubmitApplicationBody,
    @UploadedFile() resume: UploadedResume | undefined,
  ) {
    return this.applications.apply(jobId, body, resume);
  }

  @Get('applications/status/:token')
  status(@Param('token') token: string) {
    return this.applications.statusView(token);
  }

  @Post('applications/status/:token/offer')
  @HttpCode(200)
  respondToOffer(@Param('token') token: string, @Body() body: RespondToOfferBody) {
    return this.applications.respondToOffer(token, body.accept);
  }
}

/** The recruiter's pipeline, scoped to applications for their own jobs. */
@Controller('recruiter/applications')
@Roles('RECRUITER')
export class RecruiterApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  list(@CurrentAccount() me: AuthAccount, @Query() query: ApplicationQueryDto) {
    return this.applications.listForRecruiter(me.id, query);
  }

  @Get(':id')
  get(@CurrentAccount() me: AuthAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.applications.getForRecruiter(me.id, id);
  }

  @Patch(':id/stage')
  moveStage(
    @CurrentAccount() me: AuthAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MoveStageBody,
  ) {
    return this.applications.moveStage(me.id, id, body);
  }

  @Post(':id/offer')
  @HttpCode(200)
  extendOffer(
    @CurrentAccount() me: AuthAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExtendOfferBody,
  ) {
    return this.applications.extendOffer(me.id, id, body);
  }

  @Post(':id/hrms-sync')
  @HttpCode(200)
  resendToHrms(@CurrentAccount() me: AuthAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.applications.resendToHrms(me.id, id);
  }
}
