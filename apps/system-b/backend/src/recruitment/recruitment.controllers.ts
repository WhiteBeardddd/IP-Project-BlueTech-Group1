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
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser, RequirePermission } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import {
  AddNoteBody,
  ApplicationQueryDto,
  ExtendOfferBody,
  HireApplicantBody,
  MoveStageBody,
  RateBody,
} from './applications.dto.js';
import { ApplicationsService } from './applications.service.js';
import { CreateJobBody, JobQueryDto, SetJobStatusBody, UpdateJobBody } from './jobs.dto.js';
import { JobsService } from './jobs.service.js';

/** Job postings, managed by Talent Acquisition. Open jobs appear on the Job Board. */
@ApiBearerAuth()
@Controller('jobs')
@RequirePermission('manageJobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  findAll(@Query() query: JobQueryDto) {
    return this.jobs.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.findOne(id);
  }

  @Post()
  create(@Body() body: CreateJobBody, @CurrentUser() user: AuthUser) {
    return this.jobs.create(body, user);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateJobBody) {
    return this.jobs.update(id, body);
  }

  @Put(':id/status')
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetJobStatusBody,
    @CurrentUser() user: AuthUser,
  ) {
    return this.jobs.setStatus(id, body.status, user.email);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.jobs.remove(id, user.email);
  }
}

/** The applicant pipeline (recruitment board). */
@ApiBearerAuth()
@Controller('applications')
@RequirePermission('manageApplicants')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  list(@Query() query: ApplicationQueryDto) {
    return this.applications.list(query);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.applications.detail(id);
  }

  /** Advance to a later stage (e.g. 2nd interview) or reject. */
  @Post(':id/stage')
  @HttpCode(200)
  moveStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MoveStageBody,
    @CurrentUser() user: AuthUser,
  ) {
    return this.applications.moveStage(id, body, user);
  }

  @Post(':id/offer')
  @HttpCode(200)
  extendOffer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExtendOfferBody,
    @CurrentUser() user: AuthUser,
  ) {
    return this.applications.extendOffer(id, body, user);
  }

  @Post(':id/hire')
  @RequirePermission('hireApplicants')
  @HttpCode(200)
  hire(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: HireApplicantBody,
    @CurrentUser() user: AuthUser,
  ) {
    return this.applications.hire(id, body, user);
  }

  @Post(':id/notes')
  addNote(@Param('id', ParseUUIDPipe) id: string, @Body() body: AddNoteBody, @CurrentUser() user: AuthUser) {
    return this.applications.addNote(id, body, user);
  }

  @Put(':id/rating')
  rate(@Param('id', ParseUUIDPipe) id: string, @Body() body: RateBody) {
    return this.applications.rate(id, body.rating);
  }
}
