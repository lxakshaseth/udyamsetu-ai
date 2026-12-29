import { PrismaClient, UserRole, UserStatus, CaseStatus } from '@prisma/client';
import { ReviewsService } from '../src/modules/reviews/reviews.service';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AuthenticatedUser } from '../src/modules/auth/interfaces/authenticated-user.interface';
const url=process.env.TEST_DATABASE_URL;
if(!url) throw new Error('TEST_DATABASE_URL must point to an isolated test database');
const db=new PrismaClient({datasources:{db:{url}}});
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const owner={id:id(1),role:UserRole.OWNER,status:UserStatus.ACTIVE} as AuthenticatedUser;
const other={id:id(2),role:UserRole.OWNER,status:UserStatus.ACTIVE} as AuthenticatedUser;
const reviewer={id:id(3),role:UserRole.REVIEWER,status:UserStatus.ACTIVE} as AuthenticatedUser;
const service=new ReviewsService(db as unknown as PrismaService);
const caseId=id(991),dto={category:'SITE_CLASSIFICATION' as const,question:'Should the kiosk count?',description:'A fictional question',expectedRevision:0};
beforeAll(async()=>{
 await db.case.create({data:{id:caseId,ownerId:owner.id,journeyId:id(10),activeRulesetId:id(30),caseReference:'REVIEW-TEST',title:'Fictional review',language:'en',status:CaseStatus.IN_PROGRESS}});
 await db.caseVersion.create({data:{caseId,revision:0,rulesetId:id(30),actorId:owner.id,confirmedFacts:{},evidenceSnapshot:[],changeReason:'fixture',changeSummary:{}}});
});
afterAll(async()=>{await db.$disconnect();});
describe('review intake on isolated PostgreSQL',()=>{
 it('creates, audits, and replays an owner request',async()=>{
  const item=await service.create(owner,caseId,dto,'review-key-001','test-request');
  expect(item).toMatchObject({category:'SITE_CLASSIFICATION',sourceRevision:0,status:'OPEN',assignmentAvailable:false,reviewProcessingAvailable:false});
  expect((await service.create(owner,caseId,dto,'review-key-001','test-request')).id).toBe(item.id);
  expect(await db.escalation.count({where:{caseId}})).toBe(1);
  expect(await db.auditLog.count({where:{caseId,action:'REVIEW_REQUEST_CREATED'}})).toBe(1);
 });
 it('rejects conflicting keys, duplicate issues and stale revisions',async()=>{
  await expect(service.create(owner,caseId,{...dto,question:'Different?'},'review-key-001','test')).rejects.toMatchObject({response:{code:'IDEMPOTENCY_CONFLICT'}});
  await expect(service.create(owner,caseId,{...dto,question:'  SHOULD   THE KIOSK COUNT? '},'review-key-002','test')).rejects.toMatchObject({response:{code:'DUPLICATE_ESCALATION'}});
  await expect(service.create(owner,caseId,{...dto,question:'Other?',expectedRevision:3},'review-key-003','test')).rejects.toMatchObject({response:{code:'REVISION_CONFLICT'}});
 });
 it('denies another owner and reviewers',async()=>{
  await expect(service.create(other,caseId,dto,'review-key-004','test')).rejects.toMatchObject({response:{code:'CASE_NOT_FOUND'}});
  await expect(service.list(other,caseId,1,10)).rejects.toMatchObject({response:{code:'CASE_NOT_FOUND'}});
  await expect(service.create(reviewer,caseId,dto,'review-key-005','test')).rejects.toMatchObject({response:{code:'FORBIDDEN'}});
 });
 it('serializes duplicate issue requests with distinct keys',async()=>{
  const x={...dto,question:'A second fictional issue?'};
  const result=await Promise.allSettled([service.create(owner,caseId,x,'review-race-a','test'),service.create(owner,caseId,x,'review-race-b','test')]);
  expect(result.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect(result.filter(r=>r.status==='rejected')).toHaveLength(1);
  expect(await db.escalation.count({where:{caseId,question:x.question}})).toBe(1);
 });
});
