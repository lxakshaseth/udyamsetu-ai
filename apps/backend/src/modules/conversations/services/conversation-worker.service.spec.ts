import { ConfigService } from '@nestjs/config';
import { JobStatus, JobType, RuleSetStatus, TurnStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { validateEnvironment, Environment } from '../../../config/env';
import type { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { AiClientService } from '../../ai/ai-client.service';
import { FactFieldRegistry } from '../../facts/registry/fact-field.registry';
import { ConversationWorker } from './conversation-worker.service';

const config=new ConfigService<Environment,true>(validateEnvironment({NODE_ENV:'test'}));
function setup() {
 const turnId=randomUUID(),caseId=randomUUID(),jobId=randomUUID();
 const job={id:jobId,caseId,turnId,type:JobType.FACT_EXTRACTION,status:JobStatus.PENDING,inputRevision:1,attemptCount:0,maxAttempts:3,lockedAt:null,lockedBy:null,startedAt:null};
 const journeyIdRelation={code:'F1',version:'1',isTraining:true,configuration:{factRegistryVersion:'training-v1',allowedFactFields:['employee_count']}};
 const activeRulesetIdRelation={status:RuleSetStatus.PUBLISHED,isTraining:true,createdById:'author',reviewedById:'reviewer'};
 const tx={job:{findFirst:jest.fn().mockResolvedValue(job),updateMany:jest.fn().mockResolvedValue({count:1})},turn:{updateMany:jest.fn().mockResolvedValue({count:1})},case:{updateMany:jest.fn().mockResolvedValue({count:1}),findFirst:jest.fn().mockResolvedValue({journeyIdRelation,activeRulesetIdRelation})},factEvent:{createMany:jest.fn().mockResolvedValue({count:1})}};
 const prisma={$transaction:jest.fn(async(fn:(v:typeof tx)=>unknown)=>fn(tx)),case:{findFirst:jest.fn().mockResolvedValue({activeRulesetId:randomUUID(),journeyIdRelation,activeRulesetIdRelation})},turn:{findFirst:jest.fn().mockResolvedValue({inputText:'There are 3 employees',language:'en',processingVersion:1})},caseVersion:{findFirst:jest.fn().mockResolvedValue({confirmedFacts:{}})}} as unknown as PrismaService;
 const ai={extractFacts:jest.fn().mockResolvedValue({candidates:[{field:'employee_count',value:3,valueType:'INTEGER',unit:'employees',sourceQuote:'There are 3 employees'}]})};
 return {job,tx,prisma,ai,worker:new ConversationWorker(prisma,config,ai as unknown as AiClientService,new FactFieldRegistry())};
}
describe('conversation worker fencing',()=>{
 it('creates only source-validated candidates and asks for explicit confirmation',async()=>{
  const {worker,tx,ai}=setup();expect(await worker.processOne()).toBe(true);expect(ai.extractFacts).toHaveBeenCalledTimes(1);
  const candidate=tx.factEvent.createMany.mock.calls[0][0].data[0];expect(candidate).toMatchObject({origin:'AI_EXTRACTION',status:'CANDIDATE',typedValue:3,sourceQuote:'There are 3 employees'});
  expect(tx.turn.updateMany.mock.calls.at(-1)?.[0].data.status).toBe(TurnStatus.AWAITING_CONFIRMATION);
 });
 it('never writes a fabricated or ungrounded candidate',async()=>{
  const {worker,tx,ai}=setup();ai.extractFacts.mockResolvedValue({candidates:[{field:'employee_count',value:4,valueType:'INTEGER',unit:'employees',sourceQuote:'There are 3 employees'}]});
  await worker.processOne();expect(tx.factEvent.createMany).not.toHaveBeenCalled();expect(tx.job.updateMany.mock.calls.at(-1)?.[0].data.status).toBe(JobStatus.FAILED);
 });
 it('does not write when a lease is lost before commit',async()=>{
  const {worker,tx}=setup();tx.job.updateMany.mockResolvedValueOnce({count:1}).mockResolvedValueOnce({count:0}).mockResolvedValue({count:0});
  await worker.processOne();expect(tx.factEvent.createMany).not.toHaveBeenCalled();
 });
 it('does not claim a concurrent job when its lease compare-and-set fails',async()=>{
  const {worker,tx,ai}=setup();tx.job.updateMany.mockResolvedValueOnce({count:0});
  expect(await worker.processOne()).toBe(false);expect(ai.extractFacts).not.toHaveBeenCalled();
 });
 it('cancels when the case revision or reviewed policy is unavailable',async()=>{
  const {worker,tx,prisma}=setup();jest.mocked(prisma.case.findFirst).mockResolvedValueOnce(null);
  await worker.processOne();expect(tx.factEvent.createMany).not.toHaveBeenCalled();expect(tx.job.updateMany.mock.calls.at(-1)?.[0].data.status).toBe(JobStatus.CANCELLED);
 });
});

 it('restricts jobs to text and disables nested provider retries',async()=>{
  const {worker,tx,ai}=setup();await worker.processOne();
  expect(tx.job.findFirst.mock.calls[0][0].where.turnIdRelation.is.type).toBe('TEXT');
  expect(ai.extractFacts.mock.calls[0][1]).toEqual({maxRetries:0});
 });

 it('starts only when explicitly enabled and shuts down cleanly',async()=>{
  jest.useFakeTimers();
  try {
   const {prisma,ai}=setup();
   const enabled=new ConfigService<Environment,true>(validateEnvironment({NODE_ENV:'test',AI_SERVICE_ENABLED:'true',AI_SERVICE_SECRET:'x'.repeat(32),DATABASE_URL:'postgresql://localhost/test',CONVERSATION_WORKER_ENABLED:'true'}));
   const worker=new ConversationWorker(prisma,enabled,ai as unknown as AiClientService,new FactFieldRegistry());
   const process=jest.spyOn(worker,'processOne').mockResolvedValue(false);
   worker.onModuleInit();await jest.advanceTimersByTimeAsync(1100);expect(process).toHaveBeenCalledTimes(1);
   await worker.onModuleDestroy();await jest.advanceTimersByTimeAsync(3000);expect(process).toHaveBeenCalledTimes(1);
  } finally {jest.useRealTimers();}
 });
