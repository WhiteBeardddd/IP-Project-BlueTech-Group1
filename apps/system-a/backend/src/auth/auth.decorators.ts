import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { JobBoardRole } from '@bluetech/shared';
import type { AuthAccount, AuthenticatedRequest } from './auth.types.js';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const ROLES_KEY = 'auth:roles';

/** No login required (job listings, applying, the applicant status page). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restricts a controller or route to these roles; method-level overrides controller-level. */
export const Roles = (...roles: JobBoardRole[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentAccount = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthAccount =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
