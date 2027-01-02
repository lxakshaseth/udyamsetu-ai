import { ConfigService } from '@nestjs/config';
import { CaseStatus, FactOrigin, FactStatus, JobStatus, PrismaClient, TurnStatus, UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { validateEnvironment, Environment } from '../src/config/env';
import type { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AiClientError } from '../src/modules/ai/ai-client.service';
import type { AiClientService } from '../src/modules/ai/ai-client.service';
import type { ConversationAiClientService } from '../src/modules/ai/conversation-ai-client.service';
import { ConversationRecommendationService } from '../src/modules/conversations/services/conversation-recommendation.service';
import { ConversationQuestionRegistry } from '../src/modules/conversations/services/conversation-question.registry';
import { ConversationPreviewService } from '../src/modules/conversations/services/conversation-preview.service';
import { ConversationsService } from '../src/modules/conversations/conversations.service';
import { ConversationWorker } from '../src/modules/conversations/services/conversation-worker.service';
import { FactsService } from '../src/modules/facts/facts.service';
import { FactFieldRegistry } from '../src/modules/facts/registry/fact-field.registry';

const url=process.env.TEST_DATABASE_URL;if(!url) throw new Error('TEST_DATABASE_URL must point to an isolated database');
const db=new PrismaClient({datasources:{db:{url}}}), prisma=db as unknown as PrismaService;
const config=new ConfigService<Environment,true>(validateEnvironment({NODE_ENV:'test'}));
const registry=new FactFieldRegistry(), conversations=new ConversationsService(prisma,config), facts=new FactsService(prisma,registry);
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const owner={id:id(1),authUserId:id(101),fullName:'Synthetic',email:null,preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE,sessionId:randomUUID()};
let caseId:string;
const ai={extractFacts:jest.fn().mockImplementation(async (input:{transcript:string})=>({candidates:[{field:'employee_count',value:3,valueType:'INTEGER',unit:'employees',sourceQuote:input.transcript}]}))};
const worker=()=>new ConversationWorker(prisma,config,ai as unknown as AiClientService,registry);
beforeAll(async()=>{const item=await db.case.create({data:{ownerId:owner.id,journeyId:id(10),activeRulesetId:id(30),caseReference:`worker-${randomUUID()}`,title:'Synthetic worker',language:'en',status:CaseStatus.IN_PROGRESS,currentRevision:0,metadataVersion:0}});caseId=item.id;await db.caseVersion.create({data:{caseId,revision:0,rulesetId:id(30),actorId:owner.id,confirmedFacts:{},evidenceSnapshot:[],changeReason:'Synthetic',changeSummary:{}}});});
afterAll(async()=>{await db.$disconnect();});
describe('worker and owner confirmation against isolated PostgreSQL',()=>{
 it('claims one job once, creates a candidate, and only the owner confirms it',async()=>{
  const created=await conversations.submit(owner,caseId,{type:'TEXT',text:'There are 3 employees',language:'en',expectedRevision:0},randomUUID(),'synthetic');
  const results=await Promise.all([worker().processOne(),worker().processOne()]);expect(results.filter(Boolean)).toHaveLength(1);
  const job=await db.job.findUniqueOrThrow({where:{id:created.jobId}});expect(job.status).toBe(JobStatus.COMPLETED);
  const turn=await db.turn.findUniqueOrThrow({where:{id:created.turnId}});expect(turn.status).toBe(TurnStatus.AWAITING_CONFIRMATION);
  const candidates=await db.factEvent.findMany({where:{caseId,turnId:created.turnId}});expect(candidates).toHaveLength(1);expect(candidates[0]).toMatchObject({origin:FactOrigin.AI_EXTRACTION,status:FactStatus.CANDIDATE,typedValue:3});
  expect((await db.case.findUniqueOrThrow({where:{id:caseId}})).currentRevision).toBe(0);
  const recommendAi={recommend:jest.fn().mockImplementation(async request=>({requestId:request.requestId,schemaVersion:'1.0',caseId:request.caseId,turnId:request.turnId,inputRevision:0,processingVersion:1,language:'en',action:'REQUEST_CONFIRMATION',reason:'PENDING_CONFIRMATION',confirmationId:request.pendingConfirmations[0].confirmationId,targetField:'employee_count'}))};
  const recommendation=new ConversationRecommendationService(prisma,recommendAi as unknown as ConversationAiClientService,registry);
  const preview=new ConversationPreviewService(prisma,new ConversationQuestionRegistry(registry),recommendation);
  const shown=await preview.preview(owner,caseId,created.turnId);
  expect(shown).toMatchObject({action:'REQUEST_CONFIRMATION',confirmation:{candidateId:candidates[0].id,expectedRevision:0}});
  expect(shown.message).toContain('3');expect(JSON.stringify(recommendAi.recommend.mock.calls[0][0])).not.toContain('typedValue');
  await expect(preview.preview({...owner,id:id(2)},caseId,created.turnId)).rejects.toMatchObject({status:404});
  const accepted=await facts.batch(owner,caseId,{expectedRevision:0,actions:[{candidateId:candidates[0].id,action:'CONFIRM'}]},randomUUID(),'synthetic');
  expect(accepted).toMatchObject({revision:1,changed:true});expect((await db.caseVersion.findUniqueOrThrow({where:{caseId_revision:{caseId,revision:1}}})).confirmedFacts).toMatchObject({employee_count:3});
 });
 it('rejects an altered AI candidate during owner confirmation',async()=>{
  const turn=await db.turn.create({data:{caseId,actorId:owner.id,turnNumber:2,type:'TEXT',status:'AWAITING_CONFIRMATION',language:'en',inputText:'There are 3 employees',inputRevision:1,processingMetadata:{}}});
  const candidate=await db.factEvent.create({data:{caseId,turnId:turn.id,fieldName:'employee_count',typedValue:4,originalValue:4,valueType:'INTEGER',unit:'employees',origin:FactOrigin.AI_EXTRACTION,status:FactStatus.CANDIDATE,sourceQuote:'There are 3 employees',revision:1,inputRevision:1}});
  await expect(facts.batch(owner,caseId,{expectedRevision:1,actions:[{candidateId:candidate.id,action:'CONFIRM'}]},randomUUID(),'synthetic')).rejects.toMatchObject({status:409});
 });
 it('retries transient failures without creating duplicate candidates',async()=>{
  const created=await conversations.submit(owner,caseId,{type:'TEXT',text:'2 active sites',language:'en',expectedRevision:1},randomUUID(),'synthetic');
  ai.extractFacts.mockRejectedValueOnce(new AiClientError('UNAVAILABLE')).mockResolvedValueOnce({candidates:[{field:'active_sites',value:2,valueType:'INTEGER',unit:'sites',sourceQuote:'2 active sites'}]});
  expect(await worker().processOne()).toBe(true);
  expect((await db.job.findUniqueOrThrow({where:{id:created.jobId}})).status).toBe(JobStatus.PENDING);
  expect(await db.factEvent.count({where:{turnId:created.turnId}})).toBe(0);
  await db.job.update({where:{id:created.jobId},data:{runAfter:new Date(0)}});
  expect(await worker().processOne()).toBe(true);
  expect((await db.job.findUniqueOrThrow({where:{id:created.jobId}})).attemptCount).toBe(2);
  expect(await db.factEvent.count({where:{turnId:created.turnId}})).toBe(1);
 });

});
