import { Injectable } from '@nestjs/common';
import { ApplicabilityStatus, CaseStatus, DocumentStatus, EvidenceStatus, FulfillmentStatus, Prisma, UserRole } from '@prisma/client';
import { createHash } from 'node:crypto';
import { ApplicationException, ErrorCode } from '../../common/http';
import { privateDocumentCaseScope } from '../../common/utils/private-document-scope';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateEvidenceMappingDto } from './dto/create-evidence-mapping.dto';
import { EvidenceQueryDto } from './dto/evidence-query.dto';
const evidenceSelect={id:true,requirementCode:true,status:true,documentId:true,factEventId:true,siteId:true,pageNumber:true,region:true,confidence:true,validFromRevision:true,validUntilRevision:true,acceptedAt:true,createdAt:true,siteIdRelation:{select:{siteReference:true,siteName:true}},documentIdRelation:{select:{id:true,documentType:true,status:true}}} satisfies Prisma.EvidenceSelect;
@Injectable()
export class EvidenceService {
 constructor(private readonly prisma:PrismaService) {}
 async createMapping(user:AuthenticatedUser,caseId:string,dto:CreateEvidenceMappingDto,key:string|undefined,requestId:string) {
  if(user.role!==UserRole.OWNER) throw new ApplicationException(403,ErrorCode.FORBIDDEN,'Forbidden');
  if(!key || !/^[A-Za-z0-9._:-]{8,128}$/.test(key)) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'A valid Idempotency-Key is required');
  const operation='evidence:map'; const hash=createHash('sha256').update(JSON.stringify({caseId,documentId:dto.documentId,requirementCode:dto.requirementCode,siteId:dto.siteId ?? null,pageNumber:dto.pageNumber ?? null,expectedRevision:dto.expectedRevision})).digest('hex');
  const replay=async()=>{const row=await this.prisma.idempotencyKey.findUnique({where:{actorId_operation_key:{actorId:user.id,operation,key}}}); if(!row || row.expiresAt<=new Date()) return null; if(row.requestHash!==hash) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Idempotency key was used for a different request'); if(!row.responseReference) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Request is in progress'); return this.get(user,caseId,row.responseReference);};
  const prior=await replay(); if(prior) return prior;
  try { const id=await this.prisma.$transaction(async tx=>{
   await tx.idempotencyKey.deleteMany({where:{actorId:user.id,operation,key,expiresAt:{lte:new Date()}}});
   const claim=await tx.idempotencyKey.create({data:{actorId:user.id,operation,key,requestHash:hash,status:'PROCESSING',expiresAt:new Date(Date.now()+86400000)}});
   const locked=await tx.case.updateMany({where:{id:caseId,ownerId:user.id,deletedAt:null,currentRevision:dto.expectedRevision,status:{in:[CaseStatus.DRAFT,CaseStatus.IN_PROGRESS,CaseStatus.NEEDS_INFORMATION]}},data:{lastActivityAt:new Date()}});
   if(!locked.count){const owned=await tx.case.findFirst({where:{id:caseId,ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}},select:{currentRevision:true}}); if(!owned) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found'); if(owned.currentRevision!==dto.expectedRevision) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'Case revision has changed'); throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Case is not editable');}
   const c=await tx.case.findUniqueOrThrow({where:{id:caseId},select:{activeRulesetId:true}});
   const doc=await tx.document.findFirst({where:{id:dto.documentId,caseId,deletedAt:null,status:{in:[DocumentStatus.UPLOADED,DocumentStatus.PROCESSING,DocumentStatus.PROCESSED]}},select:{id:true,pageCount:true}});
   if(!doc) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Document not found');
   if(dto.pageNumber!==undefined && (doc.pageCount===null || dto.pageNumber>doc.pageCount)) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Document page is unavailable');
   const requirement=await tx.requirementResult.findFirst({where:{requirementCode:dto.requirementCode,siteId:dto.siteId ?? null,applicability:ApplicabilityStatus.APPLICABLE,evaluationIdRelation:{caseId,revision:dto.expectedRevision,rulesetId:c.activeRulesetId}},select:{id:true}});
   if(!requirement) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Applicable requirement and site were not found');
   const duplicate=await tx.evidence.findFirst({where:{caseId,documentId:doc.id,requirementCode:dto.requirementCode,siteId:dto.siteId ?? null,status:{in:[EvidenceStatus.PENDING,EvidenceStatus.ACCEPTED,EvidenceStatus.NEEDS_REVIEW]},validFromRevision:{lte:dto.expectedRevision},OR:[{validUntilRevision:null},{validUntilRevision:{gt:dto.expectedRevision}}]},select:{id:true}});
   if(duplicate) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'An active mapping already exists');
   const mapping=await tx.evidence.create({data:{caseId,documentId:doc.id,siteId:dto.siteId,requirementCode:dto.requirementCode,pageNumber:dto.pageNumber,status:EvidenceStatus.PENDING,validFromRevision:dto.expectedRevision}});
   await tx.auditLog.create({data:{actorId:user.id,caseId,action:'EVIDENCE_MAPPING_CREATED',entityType:'evidence',entityId:mapping.id,revision:dto.expectedRevision,requestId,metadata:{requirementCode:dto.requirementCode,siteId:dto.siteId ?? null}}});
   await tx.idempotencyKey.update({where:{id:claim.id},data:{caseId,status:'COMPLETED',responseStatus:201,responseReference:mapping.id}});return mapping.id;
  },{timeout:10000}); return this.get(user,caseId,id); } catch(error) {if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') {const result=await replay(); if(result) return result; throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'An active pending mapping already exists');} throw error;}
 }
 async list(user:AuthenticatedUser,caseId:string,q:EvidenceQueryDto) {
  const scope=privateDocumentCaseScope(user); const parent=await this.prisma.case.findFirst({where:{id:caseId,...scope},select:{id:true}}); if(!parent) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
  return this.prisma.evidence.findMany({where:{caseId,caseIdRelation:scope,...(q.status?{status:q.status}:{}),...(q.requirementCode?{requirementCode:q.requirementCode}:{}),...(q.siteId?{siteId:q.siteId}:{}),...(q.documentId?{documentId:q.documentId}:{}),...(q.revision!==undefined?{validFromRevision:{lte:q.revision},OR:[{validUntilRevision:null},{validUntilRevision:{gt:q.revision}}]}:{})},select:evidenceSelect,orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(q.page-1)*q.limit,take:q.limit});
 }
 async get(user:AuthenticatedUser,caseId:string,id:string) {
  const row=await this.prisma.evidence.findFirst({where:{id,caseId,caseIdRelation:privateDocumentCaseScope(user)},select:evidenceSelect}); if(!row) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Evidence not found'); return row;
 }
 async checklist(user:AuthenticatedUser,caseId:string) {
  const scope=privateDocumentCaseScope(user); const c=await this.prisma.case.findFirst({where:{id:caseId,...scope},select:{currentRevision:true,activeRulesetId:true}}); if(!c) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
  const scopedCase={...scope,currentRevision:c.currentRevision,activeRulesetId:c.activeRulesetId};
  const evaluation=await this.prisma.evaluation.findFirst({where:{caseId,revision:c.currentRevision,rulesetId:c.activeRulesetId,caseIdRelation:scopedCase},select:{route:true,readinessStatus:true,isReady:true,missingRequirements:true,requirementResult_evaluationId:{select:{requirementCode:true,siteId:true,applicability:true,fulfillment:true,reason:true},orderBy:{requirementCode:'asc'}}}});
  if(!evaluation) return {revision:c.currentRevision,evaluationAvailable:false,requirements:[],pendingMappings:[]};
  const pending=await this.prisma.evidence.findMany({where:{caseId,caseIdRelation:scopedCase,status:EvidenceStatus.PENDING,validFromRevision:{lte:c.currentRevision},OR:[{validUntilRevision:null},{validUntilRevision:{gt:c.currentRevision}}]},select:{id:true,requirementCode:true,siteId:true}});
  const requirements=evaluation.requirementResult_evaluationId; const applicable=requirements.filter(x=>x.applicability===ApplicabilityStatus.APPLICABLE);
  return {revision:c.currentRevision,evaluationAvailable:true,route:evaluation.route,readiness:evaluation.readinessStatus,ready:evaluation.isReady,savedMissingRequirements:evaluation.missingRequirements,summary:{totalRequired:applicable.length,satisfied:applicable.filter(x=>x.fulfillment===FulfillmentStatus.SATISFIED).length,missing:applicable.filter(x=>x.fulfillment===FulfillmentStatus.MISSING).length,pendingMappings:pending.length},requirements,pendingMappings:pending};
 }
}
