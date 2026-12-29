import { Injectable } from '@nestjs/common';
import { CaseStatus, EscalationStatus, Prisma, UserRole } from '@prisma/client';
import { createHash } from 'node:crypto';
import { ApplicationException, ErrorCode } from '../../common/http';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateReviewDto } from './create-review.dto';

const selection={id:true,category:true,question:true,reason:true,sourceRevision:true,status:true,createdAt:true} satisfies Prisma.EscalationSelect;
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
@Injectable()
export class ReviewsService {
 constructor(private readonly prisma:PrismaService) {}
 private ensureOwner(user:AuthenticatedUser) {if(user.role!==UserRole.OWNER) throw new ApplicationException(403,ErrorCode.FORBIDDEN,'Forbidden');}
 private async accepted(user:AuthenticatedUser,caseId:string,id:string) {
  const item=await this.prisma.escalation.findFirst({where:{id,caseId,raisedById:user.id,caseIdRelation:{ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}}},select:selection});
  if(!item) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
  return {...item,assignmentAvailable:false,reviewProcessingAvailable:false};
 }
 async create(user:AuthenticatedUser,caseId:string,dto:CreateReviewDto,key:string|undefined,requestId:string) {
  this.ensureOwner(user);
  if(!key || !/^[A-Za-z0-9._:-]{8,128}$/.test(key)) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'A valid Idempotency-Key is required');
  const question=dto.question.trim(),description=dto.description?.trim() ?? '';
  if(!question || question.length>1000 || description.length>2000 || (dto.description!==undefined && !description)) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Invalid review details');
  const operation='review:create',requestHash=digest(JSON.stringify({caseId,category:dto.category,question,description,expectedRevision:dto.expectedRevision}));
  const issueHash=digest(JSON.stringify({category:dto.category,question:question.normalize('NFC').replace(/\s+/gu,' ').toLocaleLowerCase('und')}));
  const replay=async()=>{
   const row=await this.prisma.idempotencyKey.findUnique({where:{actorId_operation_key:{actorId:user.id,operation,key}}});
   if(!row || row.expiresAt<=new Date()) return null;
   if(row.requestHash!==requestHash || !row.responseReference) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Idempotency key is unavailable for this request');
   return this.accepted(user,caseId,row.responseReference);
  };
  const previous=await replay(); if(previous) return previous;
  try {
   const id=await this.prisma.$transaction(async tx=>{
    await tx.idempotencyKey.deleteMany({where:{actorId:user.id,operation,key,expiresAt:{lte:new Date()}}});
    const record=await tx.idempotencyKey.create({data:{actorId:user.id,operation,key,requestHash,status:'PROCESSING',expiresAt:new Date(Date.now()+86400000)}});
    // Lock the case row and validate revision atomically against concurrent edits.
    const changed=await tx.case.updateMany({where:{id:caseId,ownerId:user.id,deletedAt:null,currentRevision:dto.expectedRevision,status:{in:[CaseStatus.DRAFT,CaseStatus.IN_PROGRESS,CaseStatus.NEEDS_INFORMATION]}},data:{lastActivityAt:new Date()}});
    if(changed.count!==1) {
     const owned=await tx.case.findFirst({where:{id:caseId,ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}},select:{currentRevision:true}});
     if(!owned) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
     if(owned.currentRevision!==dto.expectedRevision) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'Case revision has changed');
     throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Case is not editable');
    }
    const duplicate=await tx.escalation.findFirst({where:{caseId,sourceRevision:dto.expectedRevision,issueHash,status:{in:[EscalationStatus.OPEN,EscalationStatus.ASSIGNED,EscalationStatus.IN_REVIEW]}},select:{id:true}});
    if(duplicate) throw new ApplicationException(409,ErrorCode.DUPLICATE_ESCALATION,'An active review request already exists');
    const item=await tx.escalation.create({data:{caseId,raisedById:user.id,category:dto.category,sourceRevision:dto.expectedRevision,issueHash,question,reason:description,provenance:{origin:'OWNER_REQUEST',sourceRevision:dto.expectedRevision},status:EscalationStatus.OPEN},select:{id:true}});
    await tx.auditLog.create({data:{actorId:user.id,caseId,action:'REVIEW_REQUEST_CREATED',entityType:'escalation',entityId:item.id,revision:dto.expectedRevision,requestId,metadata:{category:dto.category}}});
    await tx.idempotencyKey.update({where:{id:record.id},data:{caseId,status:'COMPLETED',responseStatus:201,responseReference:item.id}});
    return item.id;
   });
   return this.accepted(user,caseId,id);
  } catch(error) {
   if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') {const found=await replay(); if(found) return found; throw new ApplicationException(409,ErrorCode.DUPLICATE_ESCALATION,'An active review request already exists');}
   throw error;
  }
 }
 async list(user:AuthenticatedUser,caseId:string,page:number,limit:number) {
  this.ensureOwner(user);
  const scope={ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}};
  const parent=await this.prisma.case.findFirst({where:{id:caseId,...scope},select:{id:true}});
  if(!parent) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
  return this.prisma.escalation.findMany({where:{caseId,raisedById:user.id,caseIdRelation:scope},select:selection,orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*limit,take:limit});
 }
}
