import { UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import { SchemeEvidenceRepository } from './scheme-evidence.repository';

const now=new Date('2026-01-01T00:00:00Z');
const user={id:randomUUID(),authUserId:randomUUID(),sessionId:randomUUID(),email:null,fullName:'Test',preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE};
function setup() {
 const tx={case:{findFirst:jest.fn().mockResolvedValue({currentRevision:2,activeRulesetId:randomUUID()})},schemeVersion:{findFirst:jest.fn()}};
 const prisma={$transaction:jest.fn(async (callback:(value:typeof tx)=>unknown)=>callback(tx))};
 return {tx,service:new SchemeEvidenceRepository(prisma as unknown as PrismaService)};
}
it('returns only reviewed current linked source passages and leaves eligibility unknown',async()=>{
 const {tx,service}=setup();const caseId=randomUUID(),schemeVersionId=randomUUID(),sourceId=randomUUID();
 const source={id:sourceId,version:'v1',reviewStatus:'REVIEWED',isTraining:false,sourceUrl:'https://agency.example/source',effectiveFrom:new Date('2025-01-01'),effectiveUntil:null,passage_sourceId:[{id:randomUUID(),excerpt:'Synthetic source'}]};
 tx.schemeVersion.findFirst.mockResolvedValue({id:schemeVersionId,schemeId:randomUUID(),version:'1',sources:[{source},{source:{...source,id:randomUUID(),reviewStatus:'DRAFT'}}]});
 const result=await service.load(user,caseId,schemeVersionId,now,['agency.example']);
 expect(result.eligibility).toBe('UNKNOWN');expect(result.passages).toHaveLength(1);
 expect(result.passages[0].matchesOfficialPolicy).toBe(true);
 expect(tx.case.findFirst.mock.calls[0][0].where).toMatchObject({id:caseId,ownerId:user.id,deletedAt:null});
 expect(tx.schemeVersion.findFirst.mock.calls[0][0].where.assessments.some.evaluation).toMatchObject({caseId,revision:2});
});
it('rejects unauthorized cases and abstains without a current version',async()=>{
 const {tx,service}=setup();
 tx.case.findFirst.mockResolvedValueOnce(null);
 await expect(service.load(user,randomUUID(),randomUUID(),now)).rejects.toMatchObject({status:404});
 tx.schemeVersion.findFirst.mockResolvedValueOnce(null);
 expect((await service.load(user,randomUUID(),randomUUID(),now)).passages).toEqual([]);
});
it('re-reads and binds citation to current revision, exact source version and exact text',async()=>{
 const {tx,service}=setup();const caseId=randomUUID(),schemeVersionId=randomUUID(),passageId=randomUUID();
 tx.schemeVersion.findFirst.mockResolvedValue({id:schemeVersionId,schemeId:randomUUID(),version:'1',sources:[{source:{id:randomUUID(),version:'v1',reviewStatus:'REVIEWED',isTraining:false,sourceUrl:'https://agency.example/source',effectiveFrom:new Date('2025-01-01'),effectiveUntil:null,passage_sourceId:[{id:passageId,excerpt:'Maximum assistance is ₹5 lakh.'}]}}]});
 const verify=(revision:number,version:string,text:string,hosts=['agency.example'])=>service.verifyCitation(user,caseId,schemeVersionId,revision,passageId,version,text,now,hosts);
 expect(await verify(2,'v1','Maximum assistance is ₹5 lakh.')).toBe(true);
 expect(await verify(1,'v1','Maximum assistance is ₹5 lakh.')).toBe(false);
 expect(await verify(2,'v2','Maximum assistance is ₹5 lakh.')).toBe(false);
 expect(await verify(2,'v1','You are guaranteed ₹5 lakh.')).toBe(false);
 expect(await verify(2,'v1','Maximum assistance is ₹5 lakh.',[])).toBe(false);
 expect(tx.case.findFirst).toHaveBeenCalledTimes(5);
});
