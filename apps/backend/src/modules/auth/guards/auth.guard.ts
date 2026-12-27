import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { UserStatus } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../../common/http';
import type { Environment } from '../../../config/env';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthenticatedRequest } from '../decorators/current-user.decorator';
import { TokenVerificationService } from '../token-verification.service';
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly config: ConfigService<Environment,true>, private readonly verifier: TokenVerificationService, private readonly prisma: PrismaService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY,[ctx.getHandler(),ctx.getClass()])) return true;
    const req=ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth=req.header('authorization');
    const cookie: unknown = (req.cookies as Record<string, unknown> | undefined)?.[this.config.get('ACCESS_COOKIE_NAME',{infer:true})];
    if ((auth && cookie) || (auth && !/^Bearer [^\s]+$/i.test(auth)) || (cookie !== undefined && typeof cookie !== 'string')) throw new ApplicationException(401, ErrorCode.AUTHENTICATION_REQUIRED,'Authentication required');
    const token = auth ? auth.slice(7) : cookie;
    if (typeof token !== 'string' || !token) throw new ApplicationException(401, ErrorCode.AUTHENTICATION_REQUIRED,'Authentication required');
    let claims: {subject:string;sessionId:string};
    try { claims = await this.verifier.verify(token); } catch { throw new ApplicationException(401, ErrorCode.INVALID_ACCESS_TOKEN,'Invalid access token'); }
    const session=await this.prisma.authSession.findUnique({where:{id:claims.sessionId},include:{user:true}});
    if (!session || session.user.authUserId !== claims.subject || session.revokedAt || session.expiresAt <= new Date() || session.user.deletedAt || session.user.status !== UserStatus.ACTIVE) throw new ApplicationException(401,ErrorCode.INVALID_SESSION,'Invalid session');
    const u=session.user;
    req.authenticatedUser={id:u.id,authUserId:u.authUserId,email:u.email,fullName:u.fullName,preferredLanguage:u.preferredLanguage,role:u.role,status:u.status,sessionId:session.id};
    return true;
  }
}
