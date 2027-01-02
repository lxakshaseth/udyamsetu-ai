import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CaseStatus, FactOrigin, JobStatus, JobType, RuleSetStatus, TurnStatus, TurnType } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { Environment } from '../../../config/env';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { AiClientService, AiClientError } from '../../ai/ai-client.service';
import { FactFieldRegistry } from '../../facts/registry/fact-field.registry';
import { validateExtractedCandidate } from './validate-extracted-candidate';

const supported=['business_name','active_sites','employee_count','designated_contact'];
const editable=[CaseStatus.DRAFT,CaseStatus.IN_PROGRESS,CaseStatus.NEEDS_INFORMATION];
const fallback:Record<string,{review:string;clarify:string}>={
 en:{review:'Please review the proposed information before confirming it.',clarify:'Please provide the information another way or add it manually.'},
 hi:{review:'कृपया पुष्टि करने से पहले प्रस्तावित जानकारी की जाँच करें।',clarify:'कृपया जानकारी दूसरे तरीके से दें या स्वयं दर्ज करें।'},
 mr:{review:'कृपया पुष्टी करण्यापूर्वी सुचवलेली माहिती तपासा.',clarify:'कृपया माहिती दुसऱ्या प्रकारे द्या किंवा स्वतः नोंदवा.'},
};
class StaleJob extends Error {}

@Injectable()
export class ConversationWorker implements OnModuleInit,OnModuleDestroy {
 private readonly logger=new Logger(ConversationWorker.name);
 private timer:ReturnType<typeof setInterval>|undefined;
 private active:Promise<void>|undefined;
 constructor(private readonly prisma:PrismaService,private readonly config:ConfigService<Environment,true>,
             private readonly ai:AiClientService,private readonly registry:FactFieldRegistry) {}
 onModuleInit() {if(this.config.get('CONVERSATION_WORKER_ENABLED',{infer:true})) this.timer=setInterval(()=>{void this.tick();},1000);}
 async onModuleDestroy() {if(this.timer) clearInterval(this.timer);await this.active;}
 private async tick() {if(this.active)return;this.active=(async()=>{try{await this.processOne();}catch{this.logger.warn('Conversation worker poll failed.');}})();try{await this.active;}finally{this.active=undefined;}}
 async processOne():Promise<boolean> {
  const now=new Date(),expired=new Date(now.getTime()-this.config.get('CONVERSATION_JOB_LEASE_MS',{infer:true}));
  const claimed=await this.prisma.$transaction(async tx=>{
   const job=await tx.job.findFirst({where:{type:JobType.FACT_EXTRACTION,turnId:{not:null},turnIdRelation:{is:{type:TurnType.TEXT}},OR:[{status:JobStatus.PENDING,runAfter:{lte:now}},{status:JobStatus.PROCESSING,lockedAt:{lt:expired}}]},orderBy:[{createdAt:'asc'},{id:'asc'}]});
   if(!job) return null;
   const token=randomUUID();
   const lock=await tx.job.updateMany({where:{id:job.id,status:job.status,attemptCount:job.attemptCount,lockedAt:job.lockedAt,lockedBy:job.lockedBy},data:{status:job.attemptCount>=job.maxAttempts?JobStatus.FAILED:JobStatus.PROCESSING,lockedAt:job.attemptCount>=job.maxAttempts?null:now,lockedBy:job.attemptCount>=job.maxAttempts?null:token,attemptCount:{increment:job.attemptCount>=job.maxAttempts?0:1},startedAt:job.startedAt??now,errorCode:job.attemptCount>=job.maxAttempts?'RETRY_EXHAUSTED':null}});
   if(!lock.count) return null;
   if(job.attemptCount>=job.maxAttempts){await tx.turn.updateMany({where:{id:job.turnId!,caseId:job.caseId,inputRevision:job.inputRevision,status:{in:[TurnStatus.QUEUED,TurnStatus.PROCESSING]}},data:{status:TurnStatus.FAILED,failureCode:'RETRY_EXHAUSTED'}});return null;}
   const turn=await tx.turn.updateMany({where:{id:job.turnId!,caseId:job.caseId,inputRevision:job.inputRevision,status:{in:[TurnStatus.QUEUED,TurnStatus.PROCESSING]}},data:{status:TurnStatus.PROCESSING}});
   if(!turn.count){await tx.job.updateMany({where:{id:job.id,lockedBy:token,status:JobStatus.PROCESSING},data:{status:JobStatus.CANCELLED,lockedBy:null,lockedAt:null}});return null;}
   return {...job,lockedBy:token,attemptCount:job.attemptCount+1};
  },{timeout:10000});
  if(!claimed) return false;
  try {
   const c=await this.prisma.case.findFirst({where:{id:claimed.caseId,deletedAt:null,currentRevision:claimed.inputRevision,status:{in:editable}},select:{activeRulesetId:true,journeyIdRelation:{select:{code:true,version:true,isTraining:true,configuration:true}},activeRulesetIdRelation:{select:{status:true,isTraining:true,createdById:true,reviewedById:true}}}});
   const turn=await this.prisma.turn.findFirst({where:{id:claimed.turnId!,caseId:claimed.caseId,inputRevision:claimed.inputRevision,status:TurnStatus.PROCESSING},select:{inputText:true,language:true,processingVersion:true}});
   const snapshot=await this.prisma.caseVersion.findFirst({where:{caseId:claimed.caseId,revision:claimed.inputRevision},select:{confirmedFacts:true}});
   if(!c || !turn || !snapshot || !turn.inputText || !snapshot.confirmedFacts || typeof snapshot.confirmedFacts!=='object' || Array.isArray(snapshot.confirmedFacts)) throw new StaleJob();
   const rules=c.activeRulesetIdRelation,j=c.journeyIdRelation;
   if(rules.status!==RuleSetStatus.PUBLISHED || !rules.isTraining || !rules.reviewedById || rules.createdById===rules.reviewedById || !fallback[turn.language]) throw new StaleJob();
   const allowed=supported.filter(f=>this.registry.isEnabled(j.configuration,j.code,j.version,j.isTraining,f));
   const raw=snapshot.confirmedFacts as Record<string,unknown>;
   if(['activeSites','businessName','employeeCount','designatedContact'].some(key=>key in raw)) throw new StaleJob();
   const confirmed=Object.fromEntries(Object.entries(raw).filter(([key])=>allowed.includes(key)));
   const response=await this.ai.extractFacts({requestId:randomUUID(),schemaVersion:'1.0',caseId:claimed.caseId,turnId:claimed.turnId!,inputRevision:claimed.inputRevision,processingVersion:turn.processingVersion,transcript:turn.inputText,language:turn.language as 'en'|'hi'|'mr',allowedFields:allowed,context:{confirmedFacts:confirmed,pendingClarifications:[]}},{maxRetries:0});
   if(new Set(response.candidates.map(x=>x.field)).size!==response.candidates.length || response.candidates.some(x=>!allowed.includes(x.field) || x.field in confirmed || !validateExtractedCandidate(x.field,x.value,x.sourceQuote??null,turn.inputText!))) throw new AiClientError('INVALID_RESPONSE');
   await this.prisma.$transaction(async tx=>{
    const lock=await tx.case.updateMany({where:{id:claimed.caseId,currentRevision:claimed.inputRevision,activeRulesetId:c.activeRulesetId,deletedAt:null,status:{in:editable}},data:{lastActivityAt:new Date()}});if(!lock.count) throw new StaleJob();
    const current=await tx.case.findFirst({where:{id:claimed.caseId},select:{journeyIdRelation:{select:{code:true,version:true,isTraining:true,configuration:true}},activeRulesetIdRelation:{select:{status:true,isTraining:true,createdById:true,reviewedById:true}}}});
    if(!current || JSON.stringify(current.journeyIdRelation)!==JSON.stringify(j) || JSON.stringify(current.activeRulesetIdRelation)!==JSON.stringify(rules)) throw new StaleJob();
    const job=await tx.job.updateMany({where:{id:claimed.id,status:JobStatus.PROCESSING,lockedBy:claimed.lockedBy,attemptCount:claimed.attemptCount},data:{status:JobStatus.COMPLETED,completedAt:new Date(),lockedAt:null,lockedBy:null,result:{candidateCount:response.candidates.length}}});if(!job.count) throw new StaleJob();
    const updated=await tx.turn.updateMany({where:{id:claimed.turnId!,caseId:claimed.caseId,inputRevision:claimed.inputRevision,processingVersion:turn.processingVersion,status:TurnStatus.PROCESSING,inputText:turn.inputText},data:{status:response.candidates.length?TurnStatus.AWAITING_CONFIRMATION:TurnStatus.AWAITING_CLARIFICATION,responseText:response.candidates.length?fallback[turn.language].review:fallback[turn.language].clarify,processingMetadata:{candidateCount:response.candidates.length},processedAt:new Date()}});if(!updated.count) throw new StaleJob();
    if(response.candidates.length) await tx.factEvent.createMany({data:response.candidates.map(candidate=>({caseId:claimed.caseId,turnId:claimed.turnId!,fieldName:candidate.field,typedValue:candidate.value as string|number|boolean,originalValue:candidate.value as string|number|boolean,valueType:candidate.valueType,unit:candidate.unit,originalUnit:candidate.unit,origin:FactOrigin.AI_EXTRACTION,status:'CANDIDATE' as const,sourceQuote:candidate.sourceQuote,revision:claimed.inputRevision,inputRevision:claimed.inputRevision}))});
   },{timeout:10000});
  } catch(error) {
   this.logger.warn(`Conversation job ${claimed.id} did not complete.`);
   const retry=!(error instanceof StaleJob) && error instanceof AiClientError && ['UNAVAILABLE','BUSY'].includes(error.code) && claimed.attemptCount<claimed.maxAttempts;
   await this.prisma.$transaction(async tx=>{
    const changed=await tx.job.updateMany({where:{id:claimed.id,status:JobStatus.PROCESSING,lockedBy:claimed.lockedBy,attemptCount:claimed.attemptCount},data:{status:retry?JobStatus.PENDING:error instanceof StaleJob?JobStatus.CANCELLED:JobStatus.FAILED,runAfter:new Date(Date.now()+this.config.get('CONVERSATION_RETRY_DELAY_MS',{infer:true})),lockedAt:null,lockedBy:null,errorCode:retry?'TEMPORARY_UNAVAILABLE':'PROCESSING_UNAVAILABLE'}});
    if(changed.count) await tx.turn.updateMany({where:{id:claimed.turnId!,caseId:claimed.caseId,inputRevision:claimed.inputRevision,status:TurnStatus.PROCESSING},data:{status:retry?TurnStatus.QUEUED:error instanceof StaleJob?TurnStatus.SUPERSEDED:TurnStatus.FAILED,failureCode:retry?null:'PROCESSING_UNAVAILABLE'}});
   },{timeout:10000});
  }
  return true;
 }
}
