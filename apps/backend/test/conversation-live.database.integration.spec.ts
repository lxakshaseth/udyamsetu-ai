import { ConfigService } from '@nestjs/config';
import { CaseStatus, PrismaClient, TurnStatus, UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { validateEnvironment, Environment } from '../src/config/env';
import type { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AiClientService } from '../src/modules/ai/ai-client.service';
import { ConversationAiClientService } from '../src/modules/ai/conversation-ai-client.service';
import { ConversationsService } from '../src/modules/conversations/conversations.service';
import { ConversationWorker } from '../src/modules/conversations/services/conversation-worker.service';
import { ConversationRecommendationService } from '../src/modules/conversations/services/conversation-recommendation.service';
import { ConversationQuestionRegistry } from '../src/modules/conversations/services/conversation-question.registry';
import { ConversationPreviewService } from '../src/modules/conversations/services/conversation-preview.service';
import { FactsService } from '../src/modules/facts/facts.service';
import { FactFieldRegistry } from '../src/modules/facts/registry/fact-field.registry';

const url=process.env.TEST_DATABASE_URL, serviceUrl=process.env.TEST_AI_SERVICE_URL;
if(!url || !serviceUrl) throw new Error('Isolated database and AI service URLs are required');
const db=new PrismaClient({datasources:{db:{url}}}), prisma=db as unknown as PrismaService;
const config=new ConfigService<Environment,true>(validateEnvironment({NODE_ENV:'test',AI_SERVICE_ENABLED:'true',AI_SERVICE_SECRET:'x'.repeat(32),AI_SERVICE_URL:serviceUrl,AI_MAX_TRANSIENT_RETRIES:'0'}));
const registry=new FactFieldRegistry(),facts=new FactsService(prisma,registry),conversations=new ConversationsService(prisma,config);
const worker=new ConversationWorker(prisma,config,new AiClientService(config),registry);
const recommendations=new ConversationRecommendationService(prisma,new ConversationAiClientService(config),registry);
const preview=new ConversationPreviewService(prisma,new ConversationQuestionRegistry(registry),recommendations);
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const owner={id:id(1),authUserId:id(101),fullName:'Synthetic',email:null,preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE,sessionId:randomUUID()};
let caseId:string;
beforeAll(async()=>{const item=await db.case.create({data:{ownerId:owner.id,journeyId:id(10),activeRulesetId:id(30),caseReference:`live-worker-${randomUUID()}`,title:'Synthetic live worker',language:'en',status:CaseStatus.IN_PROGRESS,currentRevision:0,metadataVersion:0}});caseId=item.id;await db.caseVersion.create({data:{caseId,revision:0,rulesetId:id(30),actorId:owner.id,confirmedFacts:{},evidenceSnapshot:[],changeReason:'Synthetic',changeSummary:{}}});});
afterAll(async()=>{await db.$disconnect();});
it('processes, presents and explicitly confirms a synthetic turn across services',async()=>{
 const created=await conversations.submit(owner,caseId,{type:'TEXT',text:'There are 3 employees',language:'en',expectedRevision:0},randomUUID(),'synthetic');
 expect(await worker.processOne()).toBe(true);
 const turn=await db.turn.findUniqueOrThrow({where:{id:created.turnId}});expect(turn.status).toBe(TurnStatus.AWAITING_CONFIRMATION);
 const result=await preview.preview(owner,caseId,created.turnId);
 expect(result.action).toBe('REQUEST_CONFIRMATION');expect(result.message).toContain('3');
 if(!('confirmation' in result) || !result.confirmation) throw new Error('Missing confirmation');
 expect((await db.case.findUniqueOrThrow({where:{id:caseId}})).currentRevision).toBe(0);
 await facts.batch(owner,caseId,{expectedRevision:0,actions:[{candidateId:result.confirmation.candidateId,action:'CONFIRM'}]},randomUUID(),'synthetic');
 expect((await db.caseVersion.findUniqueOrThrow({where:{caseId_revision:{caseId,revision:1}}})).confirmedFacts).toMatchObject({employee_count:3});
});


it('handles supported Hindi counts and abstains safely on unsupported Marathi phrasing',async()=>{
 for(const [language,text,expectedStatus] of [['hi','मेरे पास ३ कर्मचारी हैं',TurnStatus.AWAITING_CONFIRMATION],['mr','माझ्याकडे तीन कर्मचारी आहेत',TurnStatus.AWAITING_CLARIFICATION]] as const) {
  const item=await db.case.create({data:{ownerId:owner.id,journeyId:id(10),activeRulesetId:id(30),caseReference:`lang-worker-${randomUUID()}`,title:'Synthetic language',language,status:CaseStatus.IN_PROGRESS,currentRevision:0,metadataVersion:0}});
  await db.caseVersion.create({data:{caseId:item.id,revision:0,rulesetId:id(30),actorId:owner.id,confirmedFacts:{},evidenceSnapshot:[],changeReason:'Synthetic',changeSummary:{}}});
  const created=await conversations.submit(owner,item.id,{type:'TEXT',text,language,expectedRevision:0},randomUUID(),'synthetic');
  expect(await worker.processOne()).toBe(true);
  const turn=await db.turn.findUniqueOrThrow({where:{id:created.turnId}});
  expect(turn.status).toBe(expectedStatus);expect(turn.responseText).toBeTruthy();
  const candidates=await db.factEvent.findMany({where:{turnId:created.turnId}});
  if(language==='hi') expect(candidates[0].typedValue).toBe(3); else expect(candidates).toHaveLength(0);
 }
});
