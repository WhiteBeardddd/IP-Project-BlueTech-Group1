import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasPermission, type HrmsPermission } from '@bluetech/shared';
import { IS_PUBLIC_KEY, PERMISSION_KEY } from './auth.decorators.js';
import type { AuthenticatedRequest } from './auth.types.js';

/**
 * Global guard, runs after JwtAuthGuard. Routes without @RequirePermission are
 * open to any signed-in user.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const permission = this.reflector.getAllAndOverride<HrmsPermission | undefined>(
      PERMISSION_KEY,
      targets,
    );
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new UnauthorizedException();
    if (permission && !hasPermission(user.role, permission)) {
      throw new ForbiddenException(`Your role (${user.role}) cannot perform this action`);
    }
    return true;
  }
}
