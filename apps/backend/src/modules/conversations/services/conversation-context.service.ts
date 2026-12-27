import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CaseStatus, Prisma, UserRole } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../../common/http';
import type { Environment } from '../../../config/env';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
/** Bounded data for a future provider; it is never sent to a provider here. */
@Injectable()
export class ConversationContextService {
 constructor(private readonly prisma:PrismaService,private readonly config:ConfigService<Environment,true>) {}
 async build(user:AuthenticatedUser,caseId:string,revision:number,throughTurnNumber:number) {
  if(!Number.isInteger(revision) || revision<0 || !Number.isInteger(throughTurnNumber) || throughTurnNumber<1) throw new ApplicationException(400,ErrorCode.BAD_REQUEST,'Invalid context position');
  const now=new Date(); const base:Prisma.CaseWhereInput={deletedAt:null,status:{not:CaseStatus.DELETION_PENDING},currentRevision:revision};
  const scope:Prisma.CaseWhereInput=user.role===UserRole.OWNER ? {...base,ownerId:user.id} : user.role===UserRole.REVIEWER ? {...base,assignment_caseId:{some:{reviewerId:user.id,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}}} : {...base,OR:[]};
  const c=await this.prisma.case.findFirst({where:{id:caseId,...scope},select:{id:true,language:true,activeRulesetId:true,journeyIdRelation:{select:{code:true}}}});
  if(!c) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found or revision unavailable');
  const snapshot=await this.prisma.caseVersion.findFirst({where:{caseId,revision,caseIdRelation:scope},select:{confirmedFacts:true}});
  if(!snapshot) throw new ApplicationException(503,ErrorCode.DATABASE_UNAVAILABLE,'Case snapshot unavailable');
  const evaluation=await this.prisma.evaluation.findFirst({where:{caseId,revision,rulesetId:c.activeRulesetId,caseIdRelation:scope},select:{missingRequirements:true,conflicts:true}});
  const rows=await this.prisma.turn.findMany({where:{caseId,caseIdRelation:scope,turnNumber:{lte:throughTurnNumber}},select:{turnNumber:true,inputText:true,transcript:true},orderBy:{turnNumber:'desc'},take:this.config.get('CONVERSATION_CONTEXT_MAX_TURNS',{infer:true})});
  const turns=rows.reverse().map(row=>({turnNumber:row.turnNumber,userText:row.inputText ?? row.transcript ?? ''}));
  const context={caseId,revision,language:c.language,journeyCode:c.journeyIdRelation.code,confirmedFacts:snapshot.confirmedFacts,recentTurns:turns,pendingClarifications:null,missingRequirements:evaluation?.missingRequirements ?? null,conflicts:evaluation?.conflicts ?? null,truncated:false};
  const max=this.config.get('CONVERSATION_CONTEXT_MAX_CHARS',{infer:true});
  while(JSON.stringify(context).length>max && context.recentTurns.length>1) {context.recentTurns.shift();context.truncated=true;}
  if(JSON.stringify(context).length>max) throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,'Conversation context exceeds configured limit');
  return context;
 }
}
