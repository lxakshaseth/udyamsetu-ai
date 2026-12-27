import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify, JWTVerifyGetKey } from 'jose';
import type { Environment } from '../../config/env';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
@Injectable()
export class TokenVerificationService {
  private readonly issuer: string;
  private readonly audience: string;
  private readonly jwks?: JWTVerifyGetKey;
  constructor(config: ConfigService<Environment, true>) {
    const supabase = config.get('SUPABASE_URL', {infer:true});
    this.issuer = supabase ? new URL(supabase).origin + '/auth/v1' : '';
    this.audience = config.get('SUPABASE_JWT_AUDIENCE', {infer:true});
    if (this.issuer) this.jwks = createRemoteJWKSet(new URL(this.issuer + '/.well-known/jwks.json'), { timeoutDuration: 5000 });
  }
  async verify(token: string): Promise<{subject:string;sessionId:string}> {
    if (!this.jwks || token.length > 8192) throw new Error('Token verification unavailable');
    const {payload, protectedHeader} = await jwtVerify(token, this.jwks, { issuer:this.issuer, audience:this.audience, algorithms:['RS256','ES256'], requiredClaims:['sub','exp','iat','session_id'] });
    if ((protectedHeader.typ && protectedHeader.typ !== 'JWT') || typeof payload.sub !== 'string' || !uuid.test(payload.sub) || typeof payload.session_id !== 'string' || !uuid.test(payload.session_id)) throw new Error('Invalid token claims');
    return {subject:payload.sub,sessionId:payload.session_id};
  }
}
