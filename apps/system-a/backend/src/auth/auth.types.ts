import type { Request } from 'express';
import type { JobBoardRole, UUID } from '@bluetech/shared';

/** The signed-in applicant or portal admin. Role and status are re-read from the DB per request. */
export interface AuthAccount {
  id: UUID;
  email: string;
  role: JobBoardRole;
}

export interface AuthenticatedRequest extends Request {
  user: AuthAccount;
}
