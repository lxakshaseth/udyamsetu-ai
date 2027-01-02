import { Injectable } from '@nestjs/common';
import { CaseStatus, ExportType, FactOrigin, FactStatus, JobType, Prisma, RuleSetStatus, UserRole } from '@prisma/client';
import { createHash } from 'node:crypto';
import { ApplicationException, ErrorCode } from '../../common/http';
import { privateDocumentCaseScope } from '../../common/utils/private-document-scope';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateFactProposalDto, FactBatchDto } from './dto/fact.dto';
import { FactFieldRegistry, NormalizedFact } from './registry/fact-field.registry';
import { validateExtractedCandidate } from '../conversations/services/validate-extracted-candidate';
const editable=[CaseStatus.DRAFT,CaseStatus.IN_PROGRESS,CaseStatus.NEEDS_INFORMATION,CaseStatus.READY];
const invalid=(message:string):never=>{throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,message);};
@Injectable()
export class FactsService {
 constructor(private readonly prisma:PrismaService,private readonly registry:FactFieldRegistry) {}
 private key(key:string|undefined):string { if(!key || !/^[A-Za-z0-9._:-]{8,128}$/.test(key)) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'A valid Idempotency-Key is required'); return key; }
 private hash(input:unknown):string { return createHash('sha256').update(JSON.stringify(input)).digest('hex'); }
 private async lockCase(tx:Prisma.TransactionClient,user:AuthenticatedUser,caseId:string,revision:number) {
  const changed=await tx.case.updateMany({where:{id:caseId,ownerId:user.id,deletedAt:null,currentRevision:revision,status:{in:editable}},data:{lastActivityAt:new Date()}});
  if(!changed.count) {const owned=await tx.case.findFirst({where:{id:caseId,ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}},select:{currentRevision:true}}); if(!owned) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found'); if(owned.currentRevision!==revision) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'The case has changed. Reload and reconfirm.'); throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Case is not editable');}
  const c=await tx.case.findUniqueOrThrow({where:{id:caseId},select:{id:true,currentRevision:true,activeRulesetId:true,journeyIdRelation:{select:{code:true,version:true,isTraining:true,configuration:true}},activeRulesetIdRelation:{select:{status:true,isTraining:true,createdById:true,reviewedById:true}}}});
  const rules=c.activeRulesetIdRelation; if(rules.status!==RuleSetStatus.PUBLISHED || !rules.isTraining || !rules.reviewedById || rules.reviewedById===rules.createdById) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Reviewed training configuration is unavailable'); return c;
 }
 private enabled(c:Awaited<ReturnType<FactsService['lockCase']>>,field:string):void { const j=c.journeyIdRelation; if(!this.registry.isEnabled(j.configuration,j.code,j.version,j.isTraining,field)) invalid('Fact field is not enabled for this journey'); }
 private async replay(user:AuthenticatedUser,caseId:string,operation:string,key:string,hash:string):Promise<Prisma.JsonValue|null> {
  const row=await this.prisma.idempotencyKey.findUnique({where:{actorId_operation_key:{actorId:user.id,operation,key}}}); if(!row || row.expiresAt<=new Date()) return null;
  const allowed=await this.prisma.case.findFirst({where:{id:caseId,...privateDocumentCaseScope(user)},select:{id:true}}); if(!allowed) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
  if(row.requestHash!==hash) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Idempotency key was used for a different request'); if(!row.responseBody) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Request is in progress'); return row.responseBody;
 }
 private async claim(tx:Prisma.TransactionClient,user:AuthenticatedUser,operation:string,key:string,hash:string) {
  await tx.idempotencyKey.deleteMany({where:{actorId:user.id,operation,key,expiresAt:{lte:new Date()}}}); return tx.idempotencyKey.create({data:{actorId:user.id,operation,key,requestHash:hash,status:'PROCESSING',expiresAt:new Date(Date.now()+86400000)}});
 }
 async propose(user:AuthenticatedUser,caseId:string,dto:CreateFactProposalDto,inputKey:string|undefined,requestId:string):Promise<Prisma.JsonValue> {
  if(user.role!==UserRole.OWNER) throw new ApplicationException(403,ErrorCode.FORBIDDEN,'Forbidden'); const key=this.key(inputKey),operation='fact:propose';
  const normalized=this.registry.normalize(dto.field,dto.value,dto.unit,dto.period); const hash=this.hash({caseId,expectedRevision:dto.expectedRevision,field:dto.field,value:dto.value,unit:dto.unit ?? null,period:dto.period ?? null}); const prior=await this.replay(user,caseId,operation,key,hash); if(prior) return prior;
  try {return await this.prisma.$transaction(async tx=>{const record=await this.claim(tx,user,operation,key,hash); const c=await this.lockCase(tx,user,caseId,dto.expectedRevision);this.enabled(c,dto.field);
    const event=await tx.factEvent.create({data:{caseId,actorId:user.id,fieldName:normalized.field,typedValue:normalized.value,originalValue:normalized.originalValue,originalUnit:normalized.originalUnit,valueType:normalized.valueType,unit:normalized.unit,period:normalized.period,origin:FactOrigin.USER_INPUT,status:FactStatus.CANDIDATE,revision:dto.expectedRevision,inputRevision:dto.expectedRevision}});
    const response={candidateId:event.id,field:event.fieldName,status:'CANDIDATE',inputRevision:dto.expectedRevision};
    await tx.auditLog.create({data:{actorId:user.id,caseId,action:'FACT_PROPOSED',entityType:'fact_event',entityId:event.id,revision:dto.expectedRevision,requestId,metadata:{field:event.fieldName}}});
    await tx.idempotencyKey.update({where:{id:record.id},data:{caseId,status:'COMPLETED',responseStatus:201,responseReference:event.id,responseBody:response}}); return response;
  },{timeout:10000});} catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002'){const result=await this.replay(user,caseId,operation,key,hash); if(result) return result;} throw error;}
 }
 async get(user:AuthenticatedUser,caseId:string) {
  return this.prisma.$transaction(async tx=>{
   const scope=privateDocumentCaseScope(user); const c=await tx.case.findFirst({where:{id:caseId,...scope},select:{currentRevision:true}});if(!c) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   const snapshot=await tx.caseVersion.findFirst({where:{caseId,revision:c.currentRevision,caseIdRelation:scope},select:{confirmedFacts:true}}); if(!snapshot) throw new ApplicationException(503,ErrorCode.DATABASE_UNAVAILABLE,'Case snapshot unavailable');
   const candidates=await tx.factEvent.findMany({where:{caseId,caseIdRelation:scope,status:FactStatus.CANDIDATE,resolution:null},select:{id:true,fieldName:true,typedValue:true,unit:true,period:true,origin:true,revision:true,inputRevision:true,createdAt:true},orderBy:[{createdAt:'asc'},{id:'asc'}],take:100});
   return {caseId,revision:c.currentRevision,confirmedFacts:snapshot.confirmedFacts,pendingCandidates:candidates.map(candidate=>({...candidate,outdated:(candidate.inputRevision ?? candidate.revision)!==c.currentRevision}))};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async batch(user:AuthenticatedUser,caseId:string,dto:FactBatchDto,inputKey:string|undefined,requestId:string):Promise<Prisma.JsonValue> {
  if(user.role!==UserRole.OWNER) throw new ApplicationException(403,ErrorCode.FORBIDDEN,'Forbidden'); const key=this.key(inputKey),operation='fact:batch';
  if(!dto.actions.length || new Set(dto.actions.map(x=>x.candidateId)).size!==dto.actions.length) invalid('Duplicate or missing actions');
  for(const a of dto.actions) { if(!['CONFIRM','CORRECT','REJECT'].includes(a.action)) invalid('Unsupported fact action'); if(a.action==='CORRECT' && (!a.reason?.trim() || a.value===undefined || a.value===null)) invalid('Correction requires a value and reason'); if(a.action!=='CORRECT' && (a.value!==undefined || a.unit!==undefined || a.period!==undefined)) invalid('Unexpected action fields'); }
  const hash=this.hash({caseId,expectedRevision:dto.expectedRevision,actions:dto.actions.map(a=>({action:a.action,candidateId:a.candidateId,value:a.value ?? null,unit:a.unit ?? null,period:a.period ?? null,reason:a.reason ?? null}))}); const prior=await this.replay(user,caseId,operation,key,hash); if(prior) return prior;
  try {return await this.prisma.$transaction(async tx=>{
   const claim=await this.claim(tx,user,operation,key,hash); const c=await this.lockCase(tx,user,caseId,dto.expectedRevision);
   const old=await tx.caseVersion.findUnique({where:{caseId_revision:{caseId,revision:dto.expectedRevision}}}); if(!old || !old.confirmedFacts || typeof old.confirmedFacts!=='object' || Array.isArray(old.confirmedFacts)) throw new ApplicationException(503,ErrorCode.DATABASE_UNAVAILABLE,'Case snapshot unavailable');
   const candidates=await tx.factEvent.findMany({where:{id:{in:dto.actions.map(a=>a.candidateId)},caseId,status:FactStatus.CANDIDATE,resolution:null}}); if(candidates.length!==dto.actions.length) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Candidate is unavailable or already resolved');
   const legacyAliases:Record<string,string>={active_sites:'activeSites',designated_contact:'designatedContact',business_name:'businessName',employee_count:'employeeCount',annual_turnover:'annualTurnover'};
   for(const candidate of candidates) {const alias=legacyAliases[candidate.fieldName]; if(alias && Object.prototype.hasOwnProperty.call(old.confirmedFacts,alias)) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Legacy fact snapshot requires a reviewed migration');}
   const facts:Prisma.JsonObject={...old.confirmedFacts}; const plans:Array<{action:'CONFIRM'|'CORRECT'|'REJECT'; candidate:typeof candidates[number]; normalized:NormalizedFact; reason?:string}>=[]; const confirmedFields=new Set<string>();
   for(const action of dto.actions) {const candidate=candidates.find(x=>x.id===action.candidateId); if(!candidate) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Candidate unavailable'); if(candidate.origin===FactOrigin.AI_EXTRACTION && candidate.turnId && !candidate.documentId) {
     const turn=await tx.turn.findFirst({where:{id:candidate.turnId,caseId,inputRevision:dto.expectedRevision},select:{inputText:true,transcript:true}});
     if(!turn || !validateExtractedCandidate(candidate.fieldName,candidate.typedValue,candidate.sourceQuote,turn.inputText ?? turn.transcript ?? '') || JSON.stringify(candidate.originalValue)!==JSON.stringify(candidate.typedValue)) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Candidate source requires additional verification');
    } else if(candidate.origin!==FactOrigin.USER_INPUT || candidate.turnId || candidate.documentId) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Candidate source requires additional verification'); if((candidate.inputRevision ?? candidate.revision)!==dto.expectedRevision) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'Candidate is outdated'); this.enabled(c,candidate.fieldName);
    const raw=action.action==='CORRECT'?action.value:candidate.originalValue; const unit=action.action==='CORRECT'?action.unit:candidate.originalUnit ?? undefined; const period=action.action==='CORRECT'?action.period:candidate.period ?? undefined;
    const normalized=this.registry.normalize(candidate.fieldName,raw,unit,period); if(action.action!=='REJECT') {if(confirmedFields.has(candidate.fieldName)) invalid('Multiple actions target the same field'); confirmedFields.add(candidate.fieldName); const next:Prisma.JsonValue=candidate.fieldName==='annual_turnover'?{value:normalized.value,unit:normalized.unit ?? '',period:normalized.period ?? ''}:normalized.value;
     const prev=facts[candidate.fieldName]; if(candidate.fieldName==='annual_turnover' && prev && typeof prev==='object' && !Array.isArray(prev) && prev.period!==undefined && prev.period!==normalized.period) invalid('Multiple financial periods are not supported');
     if(action.action==='CONFIRM' && prev!==undefined && JSON.stringify(prev)!==JSON.stringify(next)) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'A correction action is required to change confirmed information'); facts[candidate.fieldName]=next; }
    plans.push({action:action.action,candidate,normalized,reason:action.reason});
   }
   if(confirmedFields.size) {
    const other=await tx.factEvent.findMany({where:{caseId,status:FactStatus.CANDIDATE,resolution:null,fieldName:{in:[...confirmedFields]},id:{notIn:dto.actions.map(a=>a.candidateId)},revision:dto.expectedRevision},select:{fieldName:true,typedValue:true,period:true}});
    for(const p of plans.filter(p=>p.action!=='REJECT')) if(other.some(x=>x.fieldName===p.candidate.fieldName && x.period===(p.normalized.period ?? null) && JSON.stringify(x.typedValue)!==JSON.stringify(p.normalized.value))) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Conflicting candidates require explicit resolution');
   }
   const changed=JSON.stringify(facts)!==JSON.stringify(old.confirmedFacts),revision=changed?dto.expectedRevision+1:dto.expectedRevision;
   if(changed) {await tx.case.update({where:{id:caseId},data:{currentRevision:revision,status:CaseStatus.IN_PROGRESS}}); await tx.caseVersion.create({data:{caseId,revision,rulesetId:c.activeRulesetId,actorId:user.id,confirmedFacts:facts as Prisma.InputJsonObject,evidenceSnapshot:old.evidenceSnapshot as Prisma.InputJsonValue,changeReason:'User confirmed information',changeSummary:{fields:[...confirmedFields]}}});}
   for(const plan of plans){const previous=plan.action==='CORRECT'?await tx.factEvent.findFirst({where:{caseId,fieldName:plan.candidate.fieldName,status:FactStatus.CONFIRMED,revision:{lte:dto.expectedRevision}},orderBy:[{revision:'desc'},{createdAt:'desc'}],select:{id:true}}):null;
    const event=await tx.factEvent.create({data:{caseId,actorId:user.id,candidateId:plan.candidate.id,supersedesId:previous?.id,fieldName:plan.normalized.field,typedValue:plan.normalized.value,originalValue:plan.normalized.originalValue,originalUnit:plan.normalized.originalUnit,valueType:plan.normalized.valueType,unit:plan.normalized.unit,period:plan.normalized.period,origin:FactOrigin.USER_INPUT,status:plan.action==='REJECT'?FactStatus.REJECTED:FactStatus.CONFIRMED,revision,inputRevision:dto.expectedRevision,decisionReason:plan.reason}});
    await tx.auditLog.create({data:{actorId:user.id,caseId,action:plan.action==='REJECT'?'FACT_REJECTED':plan.action==='CORRECT'?'FACT_CORRECTED':'FACT_CONFIRMED',entityType:'fact_event',entityId:event.id,revision,requestId,metadata:{field:event.fieldName,candidateId:plan.candidate.id}}});
   }
   if(changed){const superseded=await tx.export.updateMany({where:{caseId,type:ExportType.APPLICATION_DRAFT,supersededAt:null},data:{status:'SUPERSEDED',supersededAt:new Date()}}); await tx.job.create({data:{caseId,type:JobType.EVALUATION,inputRevision:revision}}); await tx.auditLog.create({data:{actorId:user.id,caseId,action:'BUSINESS_REVISION_CREATED',entityType:'case',entityId:caseId,revision,requestId,metadata:{supersededExports:superseded.count,evaluation:'PENDING'}}});}
   const response={caseId,revision,changed,evaluation:changed?'PENDING':'UNCHANGED',resolvedCount:plans.length}; await tx.idempotencyKey.update({where:{id:claim.id},data:{caseId,status:'COMPLETED',responseStatus:200,responseBody:response}});return response;
  },{timeout:10000});}catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002'){const result=await this.replay(user,caseId,operation,key,hash); if(result) return result; throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Candidate already resolved');} throw error;}
 }
}
