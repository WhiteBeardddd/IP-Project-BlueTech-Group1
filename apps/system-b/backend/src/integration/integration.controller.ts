import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiExtraModels, ApiSecurity, getSchemaPath } from '@nestjs/swagger';
import { RESUME_FORM_FIELD, RESUME_MAX_BYTES } from '@bluetech/shared';
import { Public } from '../auth/auth.decorators.js';
import type { UploadedResume } from '../common/resume-file.js';
import {
  ApplicantRefQuery,
  OfferResponseBody,
  SubmitApplicationBody,
  WithdrawBody,
} from '../recruitment/applications.dto.js';
import { ApplicationsService } from '../recruitment/applications.service.js';
import { PublicJobQueryDto } from '../recruitment/jobs.dto.js';
import { JobsService } from '../recruitment/jobs.service.js';
import { IntegrationApiKeyGuard } from './integration-api-key.guard.js';

/**
 * Internal API consumed by the Job Board backend (server to server).
 * No user token: the caller proves itself with the shared integration key.
 * Applicant ownership is enforced with `applicant_ref` (the Job Board account id).
 */
@Controller('integration/v1')
@ApiSecurity('integrationKey')
@Public()
@UseGuards(IntegrationApiKeyGuard)
export class IntegrationController {
  constructor(
    private readonly jobs: JobsService,
    private readonly applications: ApplicationsService,
  ) {}

  @Get('company')
  company() {
    return this.jobs.companyProfile();
  }

  @Get('jobs')
  jobsList(@Query() query: PublicJobQueryDto) {
    return this.jobs.listOpen(query);
  }

  @Get('jobs/:id')
  job(@Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.getOpen(id);
  }

  @Post('applications')
  @ApiConsumes('multipart/form-data')
  @ApiExtraModels(SubmitApplicationBody)
  @ApiBody({ schema: { allOf: [{ $ref: getSchemaPath(SubmitApplicationBody) }, { type: 'object', required: ['resume'], properties: { resume: { type: 'string', format: 'binary', description: 'PDF, DOC or DOCX, maximum 5 MB.' } } }] } })
  @UseInterceptors(
    FileInterceptor(RESUME_FORM_FIELD, { limits: { fileSize: RESUME_MAX_BYTES, files: 1 } }),
  )
  submit(@Body() body: SubmitApplicationBody, @UploadedFile() resume: UploadedResume | undefined) {
    return this.applications.submit(body, resume);
  }

  @Get('applications/status/:referenceCode')
  applicationStatus(@Param('referenceCode') referenceCode: string) {
    return this.applications.statusByReference(referenceCode);
  }

  @Get('applications/:id')
  application(@Param('id', ParseUUIDPipe) id: string, @Query() query: ApplicantRefQuery) {
    return this.applications.applicantView(id, query.applicant_ref);
  }

  @Post('applications/:id/offer-response')
  @HttpCode(200)
  offerResponse(@Param('id', ParseUUIDPipe) id: string, @Body() body: OfferResponseBody) {
    return this.applications.respondToOffer(id, body.applicant_ref, body.accept);
  }

  @Post('applications/:id/withdraw')
  @HttpCode(200)
  withdraw(@Param('id', ParseUUIDPipe) id: string, @Body() body: WithdrawBody) {
    return this.applications.withdraw(id, body.applicant_ref, body.reason);
  }
}
