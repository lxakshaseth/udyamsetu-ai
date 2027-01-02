import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApplicationException, ErrorCode } from '../../common/http';
import type { Environment } from '../../config/env';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { SchemeEvidenceRepository } from './scheme-evidence.repository';

/** Read-only status while trusted scheme policies and source provenance remain unavailable. */
@Injectable()
export class SchemeRecommendationStatusService {
 constructor(private readonly config:ConfigService<Environment,true>,private readonly repository:SchemeEvidenceRepository) {}
 async get(user:AuthenticatedUser,caseId:string,schemeVersionId:string) {
  // This preliminary route must not be enabled in production.
  if(this.config.get('NODE_ENV',{infer:true})==='production' || !this.config.get('SCHEME_RECOMMENDATION_STATUS_ENABLED',{infer:true})) {
   throw new ApplicationException(503,ErrorCode.AI_SERVICE_UNAVAILABLE,'Scheme recommendations are unavailable');
  }
  const snapshot=await this.repository.load(user,caseId,schemeVersionId,new Date());
  return {caseId,inputRevision:snapshot.revision,status:'NOT_EVALUATED' as const,eligibility:'UNKNOWN' as const,recommendations:[]};
 }
}
