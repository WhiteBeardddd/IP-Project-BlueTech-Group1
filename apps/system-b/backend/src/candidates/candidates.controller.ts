import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Public, RequirePermission } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import {
  ApproveCandidateBody,
  CandidateQueryDto,
  RecommendCandidateBody,
  RejectCandidateBody,
} from './candidates.dto.js';
import { CandidatesService } from './candidates.service.js';
import { IntegrationApiKeyGuard } from './integration-api-key.guard.js';

@Controller('candidates')
@RequirePermission('viewCandidates')
export class CandidatesController {
  constructor(private readonly candidates: CandidatesService) {}

  /** Called by System A (no user session) when an applicant is Recommended for Hire. */
  @Post('recommend')
  @Public()
  @UseGuards(IntegrationApiKeyGuard)
  @HttpCode(202)
  recommend(@Body() body: RecommendCandidateBody) {
    return this.candidates.recommend(body);
  }

  /** Called by System A to check HR's decision on a handed-off applicant. */
  @Get('status/:referenceCode')
  @Public()
  @UseGuards(IntegrationApiKeyGuard)
  status(@Param('referenceCode') referenceCode: string) {
    return this.candidates.statusByReference(referenceCode);
  }

  @Get()
  findAll(@Query() query: CandidateQueryDto) {
    return this.candidates.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.candidates.findOne(id);
  }

  @Post(':id/approve')
  @RequirePermission('reviewCandidates')
  @HttpCode(200)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ApproveCandidateBody,
    @CurrentUser() reviewer: AuthUser,
  ) {
    return this.candidates.approve(id, body, reviewer.id);
  }

  @Post(':id/reject')
  @RequirePermission('reviewCandidates')
  @HttpCode(200)
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RejectCandidateBody,
    @CurrentUser() reviewer: AuthUser,
  ) {
    return this.candidates.reject(id, body, reviewer.id);
  }
}
