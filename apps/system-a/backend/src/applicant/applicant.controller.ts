import { ApiBearerAuth, ApiBody, ApiConsumes, ApiExtraModels, ApiOperation, getSchemaPath } from '@nestjs/swagger';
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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RESUME_FORM_FIELD, RESUME_MAX_BYTES } from '@bluetech/shared';
import { AccountsService } from '../accounts/accounts.service.js';
import { CurrentAccount, Roles } from '../auth/auth.decorators.js';
import { DeleteApplicantAccountBody, UpdateProfileBody } from '../auth/auth.dto.js';
import type { AuthAccount } from '../auth/auth.types.js';
import type { UploadedResume } from '../common/resume-file.js';
import { ApplyBody, OfferResponseBody, WithdrawBody } from './applicant.dto.js';
import { ApplicantService } from './applicant.service.js';

/** Applying requires an applicant account. */
@ApiBearerAuth()
@Controller()
@Roles('APPLICANT')
export class ApplicantController {
  constructor(
    private readonly applicant: ApplicantService,
    private readonly accounts: AccountsService,
  ) {}

  @Delete('me/account')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete your applicant account (archive records and release the email for a fresh signup)' })
  deleteAccount(@CurrentAccount() account: AuthAccount, @Body() body: DeleteApplicantAccountBody) {
    return this.accounts.archiveApplicant(account.id, body.password);
  }

  @Post('jobs/:id/apply')
  @ApiConsumes('multipart/form-data')
  @ApiExtraModels(ApplyBody)
  @ApiBody({ schema: { allOf: [{ $ref: getSchemaPath(ApplyBody) }, { type: 'object', required: ['resume'], properties: { resume: { type: 'string', format: 'binary', description: 'PDF, DOC or DOCX, maximum 5 MB.' } } }] } })
  @UseInterceptors(FileInterceptor(RESUME_FORM_FIELD, { limits: { fileSize: RESUME_MAX_BYTES, files: 1 } }))
  apply(
    @CurrentAccount() account: AuthAccount,
    @Param('id', ParseUUIDPipe) jobId: string,
    @Body() body: ApplyBody,
    @UploadedFile() resume: UploadedResume | undefined,
  ) {
    return this.applicant.apply(account.id, jobId, body, resume);
  }

  @Get('me/applications')
  list(@CurrentAccount() account: AuthAccount) {
    return this.applicant.list(account.id);
  }

  @Get('me/applications/:id')
  detail(@CurrentAccount() account: AuthAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.applicant.detail(account.id, id);
  }

  @Post('me/applications/:id/offer-response')
  @HttpCode(200)
  respond(
    @CurrentAccount() account: AuthAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: OfferResponseBody,
  ) {
    return this.applicant.respondToOffer(account.id, id, body.accept);
  }

  @Post('me/applications/:id/withdraw')
  @HttpCode(200)
  withdraw(
    @CurrentAccount() account: AuthAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: WithdrawBody,
  ) {
    return this.applicant.withdraw(account.id, id, body.reason);
  }

  @Get('me/notifications')
  notifications(@CurrentAccount() account: AuthAccount) {
    return this.applicant.notifications(account.id);
  }

  @Post('me/notifications/read')
  @HttpCode(200)
  markRead(@CurrentAccount() account: AuthAccount) {
    return this.applicant.markRead(account.id);
  }
}

/** Profile for any signed-in account (applicants and admins). */
@ApiBearerAuth()
@Controller('me/profile')
export class ProfileController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  get(@CurrentAccount() account: AuthAccount) {
    return this.accounts.findOne(account.id);
  }

  @Patch()
  update(@CurrentAccount() account: AuthAccount, @Body() body: UpdateProfileBody) {
    return this.accounts.updateProfile(account.id, body);
  }
}
