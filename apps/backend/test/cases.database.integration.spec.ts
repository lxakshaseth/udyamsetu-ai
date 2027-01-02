import { randomUUID } from 'node:crypto';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import { CasesService } from '../src/modules/cases/cases.service';
import type { PrismaService } from '../src/infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/authenticated-user.interface';
const url=process.env.TEST_DATABASE_URL;
if(!url) throw new Error('TEST_DATABASE_URL must point to an isolated test database');
const db=new PrismaClient({datasources:{db:{url}}});
const service=new CasesService(db as unknown as PrismaService);
const id=(n:number) => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const owner:AuthenticatedUser={id:id(1),authUserId:id(101),fullName:'Fictional',email:null,preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE,sessionId:id(1000)};
afterAll(async()=>{await db.$disconnect()});
describe('case integration',()=>{
 it('creates revision zero and audit once and replays an identical request',async()=>{
  const key=randomUUID(),dto={journeyId:id(10),title:'Training case',language:'en'};
  const created=await service.create(owner.id,dto,key,'test-request'); const replay=await service.create(owner.id,dto,key,'test-request-2');
  expect(replay.id).toBe(created.id); const version=await db.caseVersion.findUniqueOrThrow({where:{caseId_revision:{caseId:created.id,revision:0}}}); expect(version.confirmedFacts).toEqual({}); expect(version.evidenceSnapshot).toEqual([]);
  expect(await db.auditLog.count({where:{caseId:created.id,action:'CASE_CREATED'}})).toBe(1);
  await expect(service.create(owner.id,{...dto,title:'Changed'},key,'test')).rejects.toMatchObject({status:409});
 });
 it('serializes concurrent use of one idempotency key',async()=>{
  const key=randomUUID(),dto={journeyId:id(10),title:'Concurrent training case',language:'en'};
  const results=await Promise.allSettled([service.create(owner.id,dto,key,'first'),service.create(owner.id,dto,key,'second')]);
  const success=results.filter((x):x is PromiseFulfilledResult<Awaited<ReturnType<typeof service.create>>>=>x.status==='fulfilled');
  expect(success.length).toBeGreaterThanOrEqual(1); expect(new Set(success.map(x=>x.value.id)).size).toBe(1);
  const row=await db.idempotencyKey.findUniqueOrThrow({where:{actorId_operation_key:{actorId:owner.id,operation:'case:create',key}}}); expect(await db.auditLog.count({where:{caseId:row.caseId,action:'CASE_CREATED'}})).toBe(1);
 });
 it('compares historical F1 snapshots and limits access to the owner',async()=>{
  const result=await service.compare(owner,id(50),1,2); expect(result.retainedEvidence).toEqual(['D1','C1']); expect(result.newlyMissing).toBeNull(); expect(result.routeChange).toEqual({from:null,to:null}); expect(result.readinessChange).toEqual({from:null,to:null}); expect(result.evaluationStatus).toBe('UNAVAILABLE'); expect(result.changedFacts).toContainEqual({field:'activeSites',previousValue:1,currentValue:2});
  await expect(service.get({...owner,id:id(2)},id(50))).rejects.toMatchObject({status:404});
 });
 it('withholds a stored READY status when the decision is unverified',async()=>{const c=await db.case.create({data:{ownerId:owner.id,journeyId:id(10),activeRulesetId:id(30),caseReference:`UNVERIFIED-${randomUUID()}`,title:'Unverified',language:'en',status:'READY'}});await db.caseVersion.create({data:{caseId:c.id,revision:0,rulesetId:id(30),actorId:owner.id,confirmedFacts:{},evidenceSnapshot:[],changeReason:'Synthetic',changeSummary:{}}});const result=await service.get(owner,c.id);expect(result.status).toBeNull();expect(result.decision).toBeNull();expect(result.evaluationStatus).toBe('UNAVAILABLE');});
 it('denies full case and history access even when a reviewer has a case-level assignment',async()=>{
  if(!await db.assignment.findFirst({where:{caseId:id(50),reviewerId:id(3)}})) await db.assignment.create({data:{caseId:id(50),reviewerId:id(3),assignedById:id(4),validFrom:new Date(Date.now()-1000)}});
  const reviewer={...owner,id:id(3),role:UserRole.REVIEWER};
  await expect(service.get(reviewer,id(50))).rejects.toMatchObject({status:404});
  await expect(service.history(reviewer,id(50),1,10)).rejects.toMatchObject({status:404});
  await expect(service.revision(reviewer,id(50),1)).rejects.toMatchObject({status:404});
  await expect(service.compare(reviewer,id(50),1,2)).rejects.toMatchObject({status:404});
 });
 it('returns null progress when no requirement results are available',async()=>{ const p=await service.progress(owner,id(50)); expect(p.progressPercentage).toBeNull(); expect(p.readiness).toBeNull(); expect(p.evaluationStatus).toBe('UNAVAILABLE'); });
});
