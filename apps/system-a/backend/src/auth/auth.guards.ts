import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { JobBoardJwtPayload, JobBoardRole } from '@bluetech/shared';
import { AccountsService } from '../accounts/accounts.service.js';
import { IS_PUBLIC_KEY, ROLES_KEY } from './auth.decorators.js';
import type { AuthenticatedRequest } from './auth.types.js';

/**
 * Global guard: verifies the bearer token, then re-reads the account so a
 * suspended recruiter loses access immediately rather than at token expiry.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly accounts: AccountsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Missing bearer token');

    let payload: JobBoardJwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JobBoardJwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const account = await this.accounts.findOne(payload.sub).catch((err: unknown) => {
      if (err instanceof NotFoundException) throw new UnauthorizedException('Account no longer exists');
      throw err;
    });
    if (account.status !== 'ACTIVE') {
      throw new ForbiddenException(
        account.status === 'PENDING'
          ? 'Your account is awaiting admin approval'
          : 'Your account has been suspended',
      );
    }

    req.user = { id: account.id, email: account.email, role: account.role };
    return true;
  }
}

/** Global guard, after JwtAuthGuard. Routes without @Roles allow any signed-in account. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const roles = this.reflector.getAllAndOverride<JobBoardRole[] | undefined>(ROLES_KEY, targets);
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new UnauthorizedException();
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException(`Your role (${user.role}) cannot perform this action`);
    }
    return true;
  }
}
