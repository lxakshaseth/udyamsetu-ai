import { Injectable } from '@nestjs/common';
import { CaseStatus, RuleSetStatus } from '@prisma/client';
import { ApplicationException, ErrorCode } from '../../../common/http';
import { privateDocumentCaseScope } from '../../../common/utils/private-document-scope';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { AiClientError } from '../../ai/ai-client.service';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { ConversationQuestionRegistry } from './conversation-question.registry';
import { ConversationRecommendationService } from './conversation-recommendation.service';

@Injectable()
export class ConversationPreviewService {
 constructor(private readonly prisma:PrismaService,private readonly registry:ConversationQuestionRegistry,
             private readonly recommendation:ConversationRecommendationService) {}
 private async policy(user:AuthenticatedUser,caseId:string) {
  const scope=privateDocumentCaseScope(user);
  const item=await this.prisma.case.findFirst({where:{id:caseId,...scope,status:{in:[CaseStatus.DRAFT,CaseStatus.IN_PROGRESS,CaseStatus.NEEDS_INFORMATION]}},select:{currentRevision:true,activeRulesetId:true,journeyIdRelation:{select:{code:true,version:true,isTraining:true,configuration:true}},activeRulesetIdRelation:{select:{status:true,isTraining:true,createdById:true,reviewedById:true}}}});
  if(!item) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found or unavailable');
  const rules=item.activeRulesetIdRelation;
  if(rules.status!==RuleSetStatus.PUBLISHED || !rules.isTraining || !rules.reviewedById || rules.createdById===rules.reviewedById) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Reviewed training configuration is unavailable');
  return {revision:item.currentRevision,rulesetId:item.activeRulesetId,questions:this.registry.questions(item.journeyIdRelation)};
 }
 async preview(user:AuthenticatedUser,caseId:string,turnId:string) {
  const before=await this.policy(user,caseId);
  try {
   const result=await this.recommendation.recommend(user,caseId,turnId,{questions:before.questions,allowedActions:['ASK_QUESTION','REQUEST_CONFIRMATION'],signal:'NONE'});
   const after=await this.policy(user,caseId);
   if(JSON.stringify(before)!==JSON.stringify(after) || result.inputRevision!==before.revision) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'Conversation context changed');
   return result;
  } catch(error) {
   if(error instanceof AiClientError) throw new ApplicationException(503,ErrorCode.AI_SERVICE_UNAVAILABLE,'Conversation recommendations are unavailable');
   throw error;
  }
 }
}
