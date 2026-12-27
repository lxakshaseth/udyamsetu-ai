import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../../config/env';
import { ApplicationException, ErrorCode } from '../../../common/http';
import type { AuthenticatedRequest } from '../decorators/current-user.decorator';
/** Fail closed for cookie-authenticated mutations until a CSRF protocol is implemented. */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Environment,true>) {}
  canActivate(ctx:ExecutionContext): boolean {
    const req=ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookies = req.cookies as Record<string,unknown> | undefined;
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && cookies?.[this.config.get('ACCESS_COOKIE_NAME',{infer:true})]) throw new ApplicationException(403,ErrorCode.INVALID_CSRF_TOKEN,'CSRF protection is not configured');
    return true;
  }
}
