import type { Request } from 'express';
import type { HrmsRole, UUID } from '@bluetech/shared';

/** The caller, as decoded from their access token. */
export interface AuthUser {
  id: UUID;
  email: string;
  role: HrmsRole;
}

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}
