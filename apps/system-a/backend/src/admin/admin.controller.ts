import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString } from 'class-validator';
import {
  RECRUITER_ACCOUNT_STATUSES,
  type ModerateRecruiterDto,
  type RecruiterAccountStatus,
} from '@bluetech/shared';
import { AccountsService } from '../accounts/accounts.service.js';
import { Roles } from '../auth/auth.decorators.js';
import { PaginationQueryDto } from '../common/pagination.js';
import { JobQueryDto, ModerateJobBody } from '../jobs/jobs.dto.js';
import { JobsService } from '../jobs/jobs.service.js';

class RecruiterQuery extends PaginationQueryDto {
  @IsOptional()
  @IsIn(RECRUITER_ACCOUNT_STATUSES)
  status?: RecruiterAccountStatus;

  @IsOptional()
  @IsString()
  search?: string;
}

class ModerateRecruiterBody implements ModerateRecruiterDto {
  @IsIn(RECRUITER_ACCOUNT_STATUSES)
  status: RecruiterAccountStatus;
}

/** Job Board Admin: moderates listings and recruiter accounts. */
@Controller('admin')
@Roles('JOB_BOARD_ADMIN')
export class AdminController {
  constructor(
    private readonly jobs: JobsService,
    private readonly accounts: AccountsService,
  ) {}

  @Get('jobs')
  listJobs(@Query() query: JobQueryDto) {
    return this.jobs.listAll(query);
  }

  @Patch('jobs/:id/moderation')
  moderateJob(@Param('id', ParseUUIDPipe) id: string, @Body() body: ModerateJobBody) {
    return this.jobs.moderate(id, body);
  }

  @Get('recruiters')
  listRecruiters(@Query() query: RecruiterQuery) {
    return this.accounts.listRecruiters(query);
  }

  @Patch('recruiters/:id/status')
  moderateRecruiter(@Param('id', ParseUUIDPipe) id: string, @Body() body: ModerateRecruiterBody) {
    return this.accounts.setRecruiterStatus(id, body.status);
  }
}
