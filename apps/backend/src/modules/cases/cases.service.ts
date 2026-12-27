import { Injectable } from '@nestjs/common';
import { Prisma, RuleSetStatus, CaseStatus, UserRole, ApplicabilityStatus, FulfillmentStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import { ApplicationException, ErrorCode } from '../../common/http';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateCaseDto } from './dto/create-case.dto';
const caseSelect = {id:true,caseReference:true,title:true,language:true,status:true,currentRevision:true,metadataVersion:true,createdAt:true,journeyIdRelation:{select:{code:true,name:true,isTraining:true}},activeRulesetIdRelation:{select:{version:true}}} satisfies Prisma.CaseSelect;
@Injectable()
export class CasesService {
 constructor(private readonly prisma: PrismaService) {}

 private scope(user:AuthenticatedUser): Prisma.CaseWhereInput {
   const base: Prisma.CaseWhereInput={deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}};
   if(user.role===UserRole.OWNER) return {...base,ownerId:user.id};
   if(user.role===UserRole.REVIEWER) { const now=new Date(); return {...base,assignment_caseId:{some:{reviewerId:user.id,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}}}; }
   return {...base,OR:[]};
 }
 async get(user:AuthenticatedUser,id:string) {
   const item=await this.prisma.case.findFirst({where:{id,...this.scope(user)},select:{...caseSelect,activeRulesetId:true,caseVersion_caseId:{where:{revision:{gte:0}},select:{revision:true,confirmedFacts:true,evidenceSnapshot:true},orderBy:{revision:'desc'},take:1},evaluation_caseId:{select:{revision:true,rulesetId:true,route:true,readinessStatus:true,isReady:true,missingRequirements:true,conflicts:true},orderBy:{evaluatedAt:'desc'}}}});
   if(!item) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   const {caseVersion_caseId,evaluation_caseId,activeRulesetId,...data}=item; const snapshot=caseVersion_caseId.find(v=>v.revision===item.currentRevision); if(!snapshot) throw new ApplicationException(503,ErrorCode.DATABASE_UNAVAILABLE,'Case snapshot unavailable'); const valid=evaluation_caseId.find(e=>e.revision===item.currentRevision && e.rulesetId===activeRulesetId);
   return {...data,confirmedFacts:snapshot?.confirmedFacts ?? {},evidenceSnapshot:snapshot?.evidenceSnapshot ?? [],decision:valid ? {route:valid.route,readiness:valid.readinessStatus,ready:valid.isReady}:null,missingRequirements:valid?.missingRequirements ?? [],conflicts:valid?.conflicts ?? []};
 }
 async list(user:AuthenticatedUser,page:number,limit:number) { return this.prisma.case.findMany({where:this.scope(user),select:caseSelect,orderBy:[{lastActivityAt:'desc'},{id:'desc'}],skip:(page-1)*limit,take:limit}); }
 async revision(user:AuthenticatedUser,id:string,revision:number) {
   const item=await this.prisma.caseVersion.findFirst({where:{caseId:id,revision,caseIdRelation:this.scope(user)},select:{revision:true,confirmedFacts:true,evidenceSnapshot:true,changeSummary:true,changeReason:true,createdAt:true,rulesetIdRelation:{select:{version:true}}}});
   if(!item) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Revision not found'); return item;
 }
 async history(user:AuthenticatedUser,id:string,page:number,limit:number) {
   const parent=await this.prisma.case.findFirst({where:{id,...this.scope(user)},select:{id:true}}); if(!parent) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   return this.prisma.caseVersion.findMany({where:{caseId:id,caseIdRelation:this.scope(user)},select:{revision:true,changeReason:true,changeSummary:true,createdAt:true},orderBy:{revision:'desc'},skip:(page-1)*limit,take:limit});
 }
 async compare(user:AuthenticatedUser,id:string,from:number,to:number) {
   if(from>=to) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'Invalid revision range');
   const parent=await this.prisma.case.findFirst({where:{id,...this.scope(user)},select:{id:true}}); if(!parent) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   const versions=await this.prisma.caseVersion.findMany({where:{caseId:id,revision:{in:[from,to]},caseIdRelation:this.scope(user)},select:{revision:true,confirmedFacts:true,evidenceSnapshot:true,rulesetId:true}});
   const a=versions.find(x=>x.revision===from),b=versions.find(x=>x.revision===to); if(!a || !b) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Revision not found');
   const obj=(v:Prisma.JsonValue):Record<string,Prisma.JsonValue> => v && typeof v==='object' && !Array.isArray(v) ? v as Record<string,Prisma.JsonValue> : {};
   const left=obj(a.confirmedFacts),right=obj(b.confirmedFacts),keys=new Set([...Object.keys(left),...Object.keys(right)]);
   const changedFacts=[...keys].filter(k=>JSON.stringify(left[k])!==JSON.stringify(right[k])).map(field=>({field,previousValue:left[field] ?? null,currentValue:right[field] ?? null}));
   const texts=(v:Prisma.JsonValue):string[]=>Array.isArray(v)?v.filter((x):x is string=>typeof x==='string'):[];
   const ae=texts(a.evidenceSnapshot),be=texts(b.evidenceSnapshot);
   const evaluations=await this.prisma.evaluation.findMany({where:{caseId:id,revision:{in:[from,to]},caseIdRelation:this.scope(user)},select:{revision:true,rulesetId:true,route:true,readinessStatus:true,missingRequirements:true}});
   const old=evaluations.find(e=>e.revision===from && e.rulesetId===a.rulesetId),next=evaluations.find(e=>e.revision===to && e.rulesetId===b.rulesetId); const oldMissing=old?texts(old.missingRequirements):[],newMissing=next?texts(next.missingRequirements):[];
   return {fromRevision:from,toRevision:to,changedFacts,retainedEvidence:ae.filter(x=>be.includes(x)),addedEvidence:be.filter(x=>!ae.includes(x)),removedEvidence:ae.filter(x=>!be.includes(x)),newlyMissing:newMissing.filter(x=>!oldMissing.includes(x)),routeChange:{from:old?.route ?? null,to:next?.route ?? null},readinessChange:{from:old?.readinessStatus ?? null,to:next?.readinessStatus ?? null},rulesetChanged:a.rulesetId!==b.rulesetId};
 }
 async progress(user:AuthenticatedUser,id:string) {
   const item=await this.prisma.case.findFirst({where:{id,...this.scope(user)},select:{currentRevision:true,activeRulesetId:true}}); if(!item) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   const evaluation=await this.prisma.evaluation.findFirst({where:{caseId:id,revision:item.currentRevision,rulesetId:item.activeRulesetId,caseIdRelation:this.scope(user)},select:{readinessStatus:true,isReady:true,requirementResult_evaluationId:{select:{applicability:true,fulfillment:true}}}});
   if(!evaluation) return {revision:item.currentRevision,progressPercentage:null,readiness:null,ready:null};
   const applicable=evaluation.requirementResult_evaluationId.filter(r=>r.applicability===ApplicabilityStatus.APPLICABLE); const count=(s:FulfillmentStatus)=>applicable.filter(r=>r.fulfillment===s).length;
   return {revision:item.currentRevision,totalApplicableRequirements:applicable.length,satisfiedRequirements:count(FulfillmentStatus.SATISFIED),missingRequirements:count(FulfillmentStatus.MISSING),failedRequirements:count(FulfillmentStatus.FAILED),conflictingRequirements:count(FulfillmentStatus.CONFLICTING),unknownRequirements:count(FulfillmentStatus.UNKNOWN),unknownApplicability:evaluation.requirementResult_evaluationId.filter(r=>r.applicability===ApplicabilityStatus.UNKNOWN).length,progressPercentage:applicable.length ? count(FulfillmentStatus.SATISFIED)/applicable.length*100 : null,readiness:evaluation.readinessStatus,ready:evaluation.isReady};
 }

 async create(actorId:string,dto:CreateCaseDto,key:string | undefined,requestId:string) {
   if (!key || !/^[A-Za-z0-9._:-]{8,128}$/.test(key)) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'A valid Idempotency-Key is required');
   const operation='case:create'; const requestHash=createHash('sha256').update(JSON.stringify({journeyId:dto.journeyId,title:dto.title,language:dto.language})).digest('hex');
   const replay=async () => { const existing=await this.prisma.idempotencyKey.findUnique({where:{actorId_operation_key:{actorId,operation,key}}}); if (!existing || existing.expiresAt <= new Date()) return null; if (existing.requestHash!==requestHash) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Idempotency key was used for a different request'); if (!existing.responseReference) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Request is in progress'); const value=await this.prisma.case.findFirst({where:{id:existing.responseReference,ownerId:actorId,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}},select:caseSelect}); if(!value) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found'); return value; };
   const prior=await replay(); if(prior) return prior;
   try { return await this.prisma.$transaction(async tx => {
     await tx.idempotencyKey.deleteMany({where:{actorId,operation,key,expiresAt:{lte:new Date()}}});
     const record=await tx.idempotencyKey.create({data:{actorId,operation,key,requestHash,status:'PROCESSING',expiresAt:new Date(Date.now()+86400000)}});
     const now=new Date();
     const journey=await tx.journey.findFirst({where:{id:dto.journeyId,isActive:true,isTraining:true},select:{id:true,ruleSet_journeyId:{where:{status:RuleSetStatus.PUBLISHED,isTraining:true,OR:[{effectiveFrom:null},{effectiveFrom:{lte:now}}],AND:[{OR:[{effectiveUntil:null},{effectiveUntil:{gt:now}}]}]},select:{id:true},orderBy:[{publishedAt:'desc'},{id:'asc'}],take:1}}});
     if (!journey || !journey.ruleSet_journeyId.length) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Journey not found or unavailable');
     const [seq]=await tx.$queryRaw<Array<{value:bigint}>>`SELECT nextval('app.case_reference_seq') AS value`;
     const reference=`US-${now.getUTCFullYear()}-${seq.value.toString().padStart(5,'0')}`;
     const item=await tx.case.create({data:{ownerId:actorId,journeyId:journey.id,activeRulesetId:journey.ruleSet_journeyId[0].id,caseReference:reference,title:dto.title,language:dto.language,status:CaseStatus.DRAFT},select:caseSelect});
     await tx.caseVersion.create({data:{caseId:item.id,revision:0,confirmedFacts:{},evidenceSnapshot:[],rulesetId:journey.ruleSet_journeyId[0].id,actorId,changeReason:'Case created',changeSummary:{type:'CASE_CREATED'}}});
     await tx.auditLog.create({data:{actorId,caseId:item.id,action:'CASE_CREATED',entityType:'case',entityId:item.id,revision:0,requestId,metadata:{}}});
     await tx.idempotencyKey.update({where:{id:record.id},data:{caseId:item.id,status:'COMPLETED',responseStatus:201,responseReference:item.id}});
     return item;
   },{timeout:10000}); } catch(error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') { const result=await replay(); if(result) return result; } throw error; }
 }
}
