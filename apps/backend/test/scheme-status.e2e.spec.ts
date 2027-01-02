import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { SchemeEvidenceRepository } from '../src/modules/ai/scheme-evidence.repository';
import { TokenVerificationService } from '../src/modules/auth/token-verification.service';

describe('scheme recommendation status HTTP',()=>{
 let app:INestApplication;
 const previous=process.env.SCHEME_RECOMMENDATION_STATUS_ENABLED;
 beforeAll(async()=>{process.env.SCHEME_RECOMMENDATION_STATUS_ENABLED='true';const module=await Test.createTestingModule({imports:[AppModule]}).compile();app=module.createNestApplication({bodyParser:false});app.get(ConfigService).set('SCHEME_RECOMMENDATION_STATUS_ENABLED',true);setupApp(app);await app.init();});
 afterAll(async()=>{await app.close();if(previous===undefined) delete process.env.SCHEME_RECOMMENDATION_STATUS_ENABLED; else process.env.SCHEME_RECOMMENDATION_STATUS_ENABLED=previous;});
 it('requires authentication before accessing case status',async()=>{
  const result=await request(app.getHttpServer()).get('/v1/cases/00000000-0000-4000-8000-000000000050/schemes/00000000-0000-4000-8000-000000000902/recommendation-status').expect(401);
  expect(result.body.error.code).toBe('AUTHENTICATION_REQUIRED');
 });
 it('returns only an unevaluated status to the authenticated owner',async()=>{
  const subject=randomUUID(),sessionId=randomUUID(),ownerId=randomUUID(),caseId=randomUUID(),versionId=randomUUID();
  jest.spyOn(app.get(TokenVerificationService),'verify').mockResolvedValue({subject,sessionId});
  const session={id:sessionId,revokedAt:null,expiresAt:new Date(Date.now()+60000),user:{id:ownerId,authUserId:subject,email:null,fullName:'Synthetic',preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE,deletedAt:null}};
  const findSession=jest.spyOn(app.get(PrismaService).authSession,'findUnique').mockResolvedValue(session as never);
  const load=jest.spyOn(app.get(SchemeEvidenceRepository),'load').mockResolvedValue({revision:3,eligibility:'UNKNOWN',passages:[]} as never);
  const response=await request(app.getHttpServer()).get(`/v1/cases/${caseId}/schemes/${versionId}/recommendation-status`).set('Authorization','Bearer synthetic').expect(200);
  expect(response.body.data).toEqual({caseId,inputRevision:3,status:'NOT_EVALUATED',eligibility:'UNKNOWN',recommendations:[]});
  expect(load.mock.calls[0][0]).toMatchObject({id:ownerId,role:UserRole.OWNER});
  findSession.mockResolvedValueOnce({...session,user:{...session.user,role:UserRole.REVIEWER}} as never);
  await request(app.getHttpServer()).get(`/v1/cases/${caseId}/schemes/${versionId}/recommendation-status`).set('Authorization','Bearer synthetic').expect(403);
  expect(load).toHaveBeenCalledTimes(1);
 });
});
