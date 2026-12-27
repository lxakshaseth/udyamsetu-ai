import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../../common/http';
import type { AuthenticatedRequest } from '../decorators/current-user.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx:ExecutionContext): boolean { const roles=this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY,[ctx.getHandler(),ctx.getClass()]); if (!roles?.length) return true; const user=ctx.switchToHttp().getRequest<AuthenticatedRequest>().authenticatedUser; if (!user || !roles.includes(user.role)) throw new ApplicationException(403,ErrorCode.INSUFFICIENT_PERMISSIONS,'Insufficient permissions'); return true; }
}
