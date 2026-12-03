import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { HrmsPermission } from '@bluetech/shared';
import type { AuthenticatedRequest, AuthUser } from './auth.types.js';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const PERMISSION_KEY = 'auth:permission';

/** Skips the bearer-token check (login, health, machine-to-machine webhooks). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Restricts a controller or route to roles holding `permission` (see HRMS_PERMISSIONS).
 * A method-level decorator overrides the controller-level one.
 */
export const RequirePermission = (permission: HrmsPermission) =>
  SetMetadata(PERMISSION_KEY, permission);

/** Injects the authenticated user. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
