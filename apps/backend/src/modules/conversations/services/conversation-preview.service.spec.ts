import { CaseStatus, RuleSetStatus, UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { FactFieldRegistry } from '../../facts/registry/fact-field.registry';
import { AiClientError } from '../../ai/ai-client.service';
import { ConversationQuestionRegistry } from './conversation-question.registry';
import { ConversationPreviewService } from './conversation-preview.service';
import type { ConversationRecommendationService } from './conversation-recommendation.service';

const owner:AuthenticatedUser={id:randomUUID(),authUserId:randomUUID(),email:null,fullName:'Test',preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE,sessionId:randomUUID()};
const reviewed=()=>({currentRevision:1,activeRulesetId:randomUUID(),journeyIdRelation:{code:'F1',version:'1',isTraining:true,configuration:{factRegistryVersion:'training-v1',allowedFactFields:['employee_count']}},activeRulesetIdRelation:{status:RuleSetStatus.PUBLISHED,isTraining:true,createdById:'author',reviewedById:'reviewer'}});
function setup() {
 const policy=reviewed();const prisma={case:{findFirst:jest.fn().mockResolvedValue(policy)}} as unknown as PrismaService;
 const recommendation={recommend:jest.fn().mockResolvedValue({inputRevision:1,action:'ASK_QUESTION',message:'How many employees?'})};
 const service=new ConversationPreviewService(prisma,new ConversationQuestionRegistry(new FactFieldRegistry()),recommendation as unknown as ConversationRecommendationService);
 return {service,policy,prisma,recommendation};
}
describe('conversation preview',()=>{
 it('sends only registry-approved training questions and checks policy again',async()=>{
  const {service,recommendation,prisma}=setup();const caseId=randomUUID();
  const result=await service.preview(owner,caseId,randomUUID());expect(result.action).toBe('ASK_QUESTION');
  expect(recommendation.recommend.mock.calls[0][3].questions).toHaveLength(1);
  expect(recommendation.recommend.mock.calls[0][3].questions[0].field).toBe('employee_count');
  expect(prisma.case.findFirst).toHaveBeenCalledTimes(2);
  const where=jest.mocked(prisma.case.findFirst).mock.calls[0][0]?.where;
  expect(where).toMatchObject({ownerId:owner.id,status:{in:[CaseStatus.DRAFT,CaseStatus.IN_PROGRESS,CaseStatus.NEEDS_INFORMATION]}});
 });
 it('fails closed without reviewed configuration',async()=>{
  const {service,policy,recommendation}=setup();policy.activeRulesetIdRelation.reviewedById=policy.activeRulesetIdRelation.createdById;
  await expect(service.preview(owner,randomUUID(),randomUUID())).rejects.toMatchObject({status:409});expect(recommendation.recommend).not.toHaveBeenCalled();
 });
 it('does not surface internal AI errors',async()=>{
  const {service,recommendation}=setup();recommendation.recommend.mockRejectedValue(new AiClientError('UNAVAILABLE'));
  await expect(service.preview(owner,randomUUID(),randomUUID())).rejects.toMatchObject({status:503});
 });
});
