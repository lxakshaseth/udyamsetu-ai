import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, CaseStatus, JobType, TurnStatus, TurnType, UserRole } from '@prisma/client';
import { createHash } from 'node:crypto';
import { ApplicationException, ErrorCode } from '../../common/http';
import type { Environment } from '../../config/env';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateTextTurnDto } from './dto/create-text-turn.dto';
import { ConversationQueryDto } from './dto/conversation-query.dto';
const turnSelect={id:true,caseId:true,turnNumber:true,type:true,status:true,language:true,inputText:true,transcript:true,responseText:true,inputRevision:true,createdAt:true,processedAt:true} satisfies Prisma.TurnSelect;
@Injectable()
export class ConversationsService {
 constructor(private readonly prisma:PrismaService, private readonly config:ConfigService<Environment,true>) {}
 private scope(user:AuthenticatedUser): Prisma.CaseWhereInput {
   const base:Prisma.CaseWhereInput={deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}};
   if(user.role===UserRole.OWNER) return {...base,ownerId:user.id};
   if(user.role===UserRole.REVIEWER) { const now=new Date(); return {...base,assignment_caseId:{some:{reviewerId:user.id,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}}}; }
   return {...base,OR:[]};
 }
 private async accepted(actorId:string,caseId:string,turnId:string) {
   const turn=await this.prisma.turn.findFirst({where:{id:turnId,caseId,caseIdRelation:{ownerId:actorId,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}}},select:{id:true,caseId:true,turnNumber:true,type:true,status:true,language:true,inputRevision:true,createdAt:true,job_turnId:{where:{type:JobType.FACT_EXTRACTION},select:{id:true},take:1}}});
   if(!turn || !turn.job_turnId[0]) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   const {id,job_turnId,...rest}=turn; return {turnId:id,...rest,jobId:job_turnId[0].id,processingAvailable:false};
 }
 async submit(user:AuthenticatedUser,caseId:string,dto:CreateTextTurnDto,key:string|undefined,requestId:string) {
   if(user.role!==UserRole.OWNER) throw new ApplicationException(403,ErrorCode.FORBIDDEN,'Forbidden');
   if(!this.config.get('SUPPORTED_LANGUAGES',{infer:true}).split(',').map(x=>x.trim()).includes(dto.language)) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Unsupported language');
   const text=dto.text.trim(); if(!text) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Message must not be empty');
   if(text.length>this.config.get('CONVERSATION_MAX_TEXT_LENGTH',{infer:true})) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Message is too long');
   if(!key || !/^[A-Za-z0-9._:-]{8,128}$/.test(key)) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'A valid Idempotency-Key is required');
   const operation='turn:text'; const hash=createHash('sha256').update(JSON.stringify({caseId,text,language:dto.language,expectedRevision:dto.expectedRevision})).digest('hex');
   const replay=async () => { const row=await this.prisma.idempotencyKey.findUnique({where:{actorId_operation_key:{actorId:user.id,operation,key}}}); if(!row || row.expiresAt<=new Date()) return null; if(row.requestHash!==hash) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Idempotency key was used for a different request'); if(!row.responseReference) throw new ApplicationException(409,ErrorCode.IDEMPOTENCY_CONFLICT,'Request is in progress'); return this.accepted(user.id,caseId,row.responseReference); };
   const previous=await replay(); if(previous) return previous;
   try { const turnId=await this.prisma.$transaction(async tx=>{
     await tx.idempotencyKey.deleteMany({where:{actorId:user.id,operation,key,expiresAt:{lte:new Date()}}});
     const record=await tx.idempotencyKey.create({data:{actorId:user.id,operation,key,requestHash:hash,status:'PROCESSING',expiresAt:new Date(Date.now()+86400000)}});
     const changed=await tx.case.updateMany({where:{id:caseId,ownerId:user.id,deletedAt:null,currentRevision:dto.expectedRevision,status:{in:[CaseStatus.DRAFT,CaseStatus.IN_PROGRESS,CaseStatus.NEEDS_INFORMATION]}},data:{nextTurnNumber:{increment:1},lastActivityAt:new Date()}});
     if(changed.count!==1) { const owned=await tx.case.findFirst({where:{id:caseId,ownerId:user.id,deletedAt:null,status:{not:CaseStatus.DELETION_PENDING}},select:{currentRevision:true}}); if(!owned) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found'); if(owned.currentRevision!==dto.expectedRevision) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'Case revision has changed'); throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Case is not editable'); }
     const current=await tx.case.findUniqueOrThrow({where:{id:caseId},select:{nextTurnNumber:true,status:true}});
     if(current.status===CaseStatus.DRAFT) await tx.case.update({where:{id:caseId},data:{status:CaseStatus.IN_PROGRESS}});
     const turn=await tx.turn.create({data:{caseId,actorId:user.id,turnNumber:current.nextTurnNumber-1,type:TurnType.TEXT,status:TurnStatus.QUEUED,language:dto.language,inputText:text,inputRevision:dto.expectedRevision,processingMetadata:{}}});
     const job=await tx.job.create({data:{caseId,turnId:turn.id,type:JobType.FACT_EXTRACTION,inputRevision:dto.expectedRevision,maxAttempts:this.config.get('CONVERSATION_MAX_RETRIES',{infer:true})}});
     await tx.auditLog.create({data:{actorId:user.id,caseId,action:'TEXT_TURN_RECEIVED',entityType:'turn',entityId:turn.id,revision:dto.expectedRevision,requestId,metadata:{jobId:job.id}}});
     await tx.idempotencyKey.update({where:{id:record.id},data:{caseId,status:'COMPLETED',responseStatus:202,responseReference:turn.id}});
     return turn.id;
   },{timeout:10000}); return this.accepted(user.id,caseId,turnId); } catch(error) { if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') {const result=await replay(); if(result) return result;} throw error; }
 }
 async history(user:AuthenticatedUser,caseId:string,query:ConversationQueryDto) {
   const access=this.scope(user); const parent=await this.prisma.case.findFirst({where:{id:caseId,...access},select:{id:true}}); if(!parent) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   let after=0; if(query.cursor) { const cursor=await this.prisma.turn.findFirst({where:{id:query.cursor,caseId,caseIdRelation:access},select:{turnNumber:true}}); if(!cursor) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'Invalid conversation cursor'); after=cursor.turnNumber; }
   const rows=await this.prisma.turn.findMany({where:{caseId,caseIdRelation:access,turnNumber:{gt:after},...(query.type?{type:query.type}:{}),...(query.status?{status:query.status}:{})},select:turnSelect,orderBy:{turnNumber:'asc'},take:query.limit+1}); const hasMore=rows.length>query.limit; const turns=rows.slice(0,query.limit).map(({inputText,responseText,...row})=>({...row,userMessage:inputText,assistantMessage:responseText}));
   return {turns,pagination:{nextCursor:hasMore ? turns[turns.length-1].id : null,hasMore}};
 }
 async get(user:AuthenticatedUser,caseId:string,turnId:string) {
   const turn=await this.prisma.turn.findFirst({where:{id:turnId,caseId,caseIdRelation:this.scope(user)},select:turnSelect}); if(!turn) throw new ApplicationException(404,ErrorCode.RESOURCE_NOT_FOUND,'Turn not found'); const {inputText,responseText,...rest}=turn; return {...rest,userMessage:inputText,assistantMessage:responseText};
 }
}
