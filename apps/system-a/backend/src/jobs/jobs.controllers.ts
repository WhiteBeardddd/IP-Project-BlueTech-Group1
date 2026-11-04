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
import { CurrentAccount, Public, Roles } from '../auth/auth.decorators.js';
import type { AuthAccount } from '../auth/auth.types.js';
import { CreateJobBody, JobQueryDto, PublicJobQueryDto, UpdateJobBody } from './jobs.dto.js';
import { JobsService } from './jobs.service.js';

/** What applicants browse, no login needed. */
@Controller('jobs')
@Public()
export class PublicJobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  list(@Query() query: PublicJobQueryDto) {
    return this.jobs.listPublished(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.getPublished(id);
  }
}

/** A recruiter's own postings. */
@Controller('recruiter/jobs')
@Roles('RECRUITER')
export class RecruiterJobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  list(@CurrentAccount() me: AuthAccount, @Query() query: JobQueryDto) {
    return this.jobs.listOwn(me.id, query);
  }

  @Get(':id')
  get(@CurrentAccount() me: AuthAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.getOwn(me.id, id);
  }

  @Post()
  create(@CurrentAccount() me: AuthAccount, @Body() body: CreateJobBody) {
    return this.jobs.create(me.id, body);
  }

  @Patch(':id')
  update(
    @CurrentAccount() me: AuthAccount,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateJobBody,
  ) {
    return this.jobs.update(me.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentAccount() me: AuthAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.remove(me.id, id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@CurrentAccount() me: AuthAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.submitForApproval(me.id, id);
  }

  @Post(':id/close')
  @HttpCode(200)
  close(@CurrentAccount() me: AuthAccount, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.close(me.id, id);
  }
}
