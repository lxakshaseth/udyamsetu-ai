import { ConfigService } from '@nestjs/config';
import { UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { Environment } from '../../config/env';
import { validateEnvironment } from '../../config/env';
import type { SchemeEvidenceRepository } from './scheme-evidence.repository';
import { SchemeRecommendationStatusService } from './scheme-recommendation-status.service';

const user={id:randomUUID(),authUserId:randomUUID(),sessionId:randomUUID(),email:null,fullName:'Test',preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE};
function setup(enabled:boolean|undefined,environment='test') {
 const config={get:(key:string)=>key==='NODE_ENV'?environment:enabled} as unknown as ConfigService<Environment,true>;
 const repo={load:jest.fn().mockResolvedValue({revision:3,eligibility:'UNKNOWN',passages:[{excerpt:'private source'}]})};
 return {repo,service:new SchemeRecommendationStatusService(config,repo as unknown as SchemeEvidenceRepository)};
}
it('returns an explicitly unevaluated owner-scoped status without leaking excerpts',async()=>{
 const {repo,service}=setup(true);const caseId=randomUUID(),versionId=randomUUID();
 const result=await service.get(user,caseId,versionId);
 expect(repo.load).toHaveBeenCalledWith(user,caseId,versionId,expect.any(Date));
 expect(result).toEqual({caseId,inputRevision:3,status:'NOT_EVALUATED',eligibility:'UNKNOWN',recommendations:[]});
});
it('stays disabled by default and in production without reading a case',async()=>{
 for(const settings of [setup(undefined),setup(true,'production')]) {
  await expect(settings.service.get(user,randomUUID(),randomUUID())).rejects.toMatchObject({status:503});
  expect(settings.repo.load).not.toHaveBeenCalled();
 }
});
it('validates the opt-in environment flag',()=>{
 expect(validateEnvironment({}).SCHEME_RECOMMENDATION_STATUS_ENABLED).toBe(false);
 expect(validateEnvironment({SCHEME_RECOMMENDATION_STATUS_ENABLED:'true'}).SCHEME_RECOMMENDATION_STATUS_ENABLED).toBe(true);
 expect(()=>validateEnvironment({SCHEME_RECOMMENDATION_STATUS_ENABLED:'yes'})).toThrow();
});
