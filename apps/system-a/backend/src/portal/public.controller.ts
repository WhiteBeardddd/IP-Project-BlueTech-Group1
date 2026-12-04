import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Public } from '../auth/auth.decorators.js';
import { PublicJobQueryDto } from './portal.dto.js';
import { PortalService } from './portal.service.js';

/** Anyone can browse; applying requires an account (see /jobs/:id/apply). */
@Controller()
@Public()
export class PublicController {
  constructor(private readonly portal: PortalService) {}

  @Get('home')
  home() {
    return this.portal.home();
  }

  @Get('jobs')
  jobs(@Query() query: PublicJobQueryDto) {
    return this.portal.jobs(query);
  }

  @Get('jobs/:id')
  job(@Param('id', ParseUUIDPipe) id: string) {
    return this.portal.job(id);
  }
}
