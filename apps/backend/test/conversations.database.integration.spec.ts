import { randomUUID } from 'node:crypto';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { ConversationContextService } from '../src/modules/conversations/services/conversation-context.service';
import { ConversationsService } from '../src/modules/conversations/conversations.service';
import { JobsController } from '../src/modules/jobs/jobs.module';
import { validateEnvironment, Environment } from '../src/config/env';
import type { PrismaService } from '../src/infrastructure/database/prisma.service';
const url=process.env.TEST_DATABASE_URL;
if(!url) throw new Error('TEST_DATABASE_URL must point to an isolated database');
const db=new PrismaClient({datasources:{db:{url}}});
const config=new ConfigService<Environment,true>(validateEnvironment({}));
const service=new ConversationsService(db as unknown as PrismaService,config);
const context=new ConversationContextService(db as unknown as PrismaService,config);
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const owner={id:id(1),authUserId:id(101),fullName:'Fictional',email:null,preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE,sessionId:id(1000)};
afterAll(async()=>{await db.$disconnect()});
describe('text conversation integration',()=>{
 it('queues a text turn once without changing business revision or logging content',async()=>{
  const key=randomUUID(),input={type:'TEXT' as const,text:'नमस्ते, दो दुकानें',language:'hi',expectedRevision:2};
  const a=await service.submit(owner,id(50),input,key,'synthetic-request'); const b=await service.submit(owner,id(50),input,key,'synthetic-request-2');
  expect(a.turnId).toBe(b.turnId); expect(a.processingAvailable).toBe(false); const c=await db.case.findUniqueOrThrow({where:{id:id(50)}}); expect(c.currentRevision).toBe(2);
  const audit=await db.auditLog.findMany({where:{caseId:id(50),entityId:a.turnId}}); expect(audit).toHaveLength(1); expect(JSON.stringify(audit)).not.toContain(input.text);
  await expect(service.submit(owner,id(50),{...input,text:'Changed'},key,'synthetic')).rejects.toMatchObject({status:409});
 });
 it('allocates distinct ordered numbers under concurrent submissions',async()=>{
  const dto={type:'TEXT' as const,text:'Synthetic text',language:'en',expectedRevision:2};
  const [a,b]=await Promise.all([service.submit(owner,id(50),dto,randomUUID(),'one'),service.submit(owner,id(50),dto,randomUUID(),'two')]);
  expect(Math.abs(a.turnNumber-b.turnNumber)).toBe(1); expect(a.jobId).not.toBe(b.jobId);
 });
 it('coalesces concurrent duplicate keys without duplicate jobs',async()=>{
  const key=randomUUID(),dto={type:'TEXT' as const,text:'Idempotent text',language:'en',expectedRevision:2};
  const results=await Promise.all([service.submit(owner,id(50),dto,key,'first'),service.submit(owner,id(50),dto,key,'second')]);
  expect(results[0].turnId).toBe(results[1].turnId); expect(await db.job.count({where:{turnId:results[0].turnId}})).toBe(1);
 });
 it('rejects cross-owner and stale revisions',async()=>{
  const dto={type:'TEXT' as const,text:'x',language:'en',expectedRevision:2};
  await expect(service.submit({...owner,id:id(2)},id(50),dto,randomUUID(),'synthetic')).rejects.toMatchObject({status:404});
  await expect(service.submit(owner,id(50),{...dto,expectedRevision:1},randomUUID(),'synthetic')).rejects.toMatchObject({status:409});
 });
 it('builds bounded, scoped context without later turns',async()=>{ const c=await context.build(owner,id(50),2,1); expect(c.confirmedFacts).toEqual({activeSites:2,designatedContact:'confirmed'}); expect(c.recentTurns.every(t=>t.turnNumber<=1)).toBe(true); expect(c.pendingClarifications).toBeNull(); expect(c.missingRequirements).toBeNull(); expect(c.conflicts).toBeNull(); await expect(context.build({...owner,id:id(2)},id(50),2,1)).rejects.toMatchObject({status:404}); });
 it('withholds conversation history and AI context from case-assigned reviewers',async()=>{
  if(!await db.assignment.findFirst({where:{caseId:id(50),reviewerId:id(3)}})) await db.assignment.create({data:{caseId:id(50),reviewerId:id(3),assignedById:id(4),validFrom:new Date(Date.now()-1000)}});
  const reviewer={...owner,id:id(3),role:UserRole.REVIEWER};
  await expect(service.history(reviewer,id(50),{limit:1})).rejects.toMatchObject({status:404});
  await expect(context.build(reviewer,id(50),2,1)).rejects.toMatchObject({status:404});
  const job=await db.job.findFirstOrThrow({where:{caseId:id(50),turnId:{not:null}},select:{id:true}});
  await expect(new JobsController(db as unknown as PrismaService).get(reviewer,job.id)).rejects.toMatchObject({status:404});
 });
 it('returns scoped cursor-based history',async()=>{const a=await service.history(owner,id(50),{limit:1}); expect(a.turns).toHaveLength(1); expect(a.pagination.hasMore).toBe(true); const b=await service.history(owner,id(50),{limit:1,cursor:a.pagination.nextCursor ?? undefined}); expect(b.turns[0].turnNumber).toBeGreaterThan(a.turns[0].turnNumber); await expect(service.history({...owner,id:id(2)},id(50),{limit:1})).rejects.toMatchObject({status:404});});
});
