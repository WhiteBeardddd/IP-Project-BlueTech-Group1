import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { INTEGRATION_API_KEY_HEADER } from '@bluetech/shared';

const sha256 = (value: string) => createHash('sha256').update(value).digest();

/** Protects machine-to-machine endpoints called by System A (Job Board). */
@Injectable()
export class IntegrationApiKeyGuard implements CanActivate {
  private readonly logger = new Logger(IntegrationApiKeyGuard.name);

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('HRMS_INTEGRATION_API_KEY');
    if (!expected) {
      this.logger.error('HRMS_INTEGRATION_API_KEY is not set; rejecting integration call');
      throw new UnauthorizedException('Integration is not configured');
    }

    const header = context.switchToHttp().getRequest<Request>().headers[INTEGRATION_API_KEY_HEADER];
    const provided = Array.isArray(header) ? header[0] : header;
    // Compare fixed-length digests so timing doesn't leak the key length or contents.
    if (!provided || !timingSafeEqual(sha256(provided), sha256(expected))) {
      throw new UnauthorizedException('Invalid integration API key');
    }
    return true;
  }
}
