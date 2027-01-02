import { FactStatus, UserRole, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import type { ConversationAiClientService } from '../../ai/conversation-ai-client.service';
import { FactFieldRegistry } from '../../facts/registry/fact-field.registry';
import { ConversationRecommendationService } from './conversation-recommendation.service';

const user:AuthenticatedUser={id:randomUUID(),authUserId:randomUUID(),email:null,fullName:'Test',preferredLanguage:'en',role:UserRole.OWNER,status:UserStatus.ACTIVE,sessionId:randomUUID()};
const policy={allowedActions:['ASK_QUESTION'] as const,questions:[{questionId:'q',field:'employee_count' as const,priority:1,required:true,wording:{en:'How many employees?',hi:'कितने कर्मचारी हैं?',mr:'किती कर्मचारी आहेत?'}}]};
function setup() {
 const tx={case:{findFirst:jest.fn().mockResolvedValue({currentRevision:1})},turn:{findFirst:jest.fn().mockResolvedValue({id:randomUUID(),language:'hi',inputRevision:1,processingVersion:1,status:'QUEUED'})},caseVersion:{findFirst:jest.fn().mockResolvedValue({confirmedFacts:{business_name:'Example'}})},factEvent:{findMany:jest.fn().mockResolvedValue([])}};
 const prisma={$transaction:jest.fn(async(fn:(v:typeof tx)=>unknown)=>fn(tx))} as unknown as PrismaService;
 const ai={recommend:jest.fn().mockImplementation(async input=>({action:'ASK_QUESTION',questionId:'q',message:input.questions[0].wording.hi}))};
 return {tx,ai,service:new ConversationRecommendationService(prisma,ai as unknown as ConversationAiClientService,new FactFieldRegistry())};
}
const policyInput=()=>({...policy,allowedActions:[...policy.allowedActions]});
describe('owner-scoped conversation recommendation',()=>{
 it('uses owner scope, minimal confirmed fields, and rechecks after AI',async()=>{
  const {service,ai,tx}=setup(),caseId=randomUUID(),turnId=randomUUID();
  const result=await service.recommend(user,caseId,turnId,policyInput());
  expect(result.message).toBe('कितने कर्मचारी हैं?');expect(ai.recommend).toHaveBeenCalledTimes(1);
  expect(ai.recommend.mock.calls[0][0].confirmedFields).toEqual(['business_name']);
  expect(JSON.stringify(ai.recommend.mock.calls[0][0])).not.toContain('Example');
  expect(tx.case.findFirst).toHaveBeenCalledTimes(2);
  expect(tx.case.findFirst.mock.calls[0][0].where.ownerId).toBe(user.id);
 });
 it('rejects unauthorized case before AI',async()=>{
  const {service,ai,tx}=setup();tx.case.findFirst.mockResolvedValueOnce(null);
  await expect(service.recommend(user,randomUUID(),randomUUID(),policyInput())).rejects.toMatchObject({status:404});expect(ai.recommend).not.toHaveBeenCalled();
 });
 it('rejects a changed context after AI',async()=>{
  const {service,tx}=setup();tx.case.findFirst.mockResolvedValueOnce({currentRevision:1}).mockResolvedValueOnce({currentRevision:2});
  tx.turn.findFirst.mockResolvedValueOnce({id:'turn',language:'en',inputRevision:1,processingVersion:1,status:'QUEUED'}).mockResolvedValueOnce(null);
  await expect(service.recommend(user,randomUUID(),randomUUID(),policyInput())).rejects.toMatchObject({status:409});
 });
 it('blocks progress when unsupported pending facts or conflicts exist',async()=>{
  const {service,ai,tx}=setup();tx.factEvent.findMany.mockResolvedValue([{id:randomUUID(),fieldName:'annual_turnover',status:FactStatus.CANDIDATE,inputRevision:1,revision:1}]);
  await service.recommend(user,randomUUID(),randomUUID(),policyInput());expect(ai.recommend.mock.calls[0][0].unresolvedConflict).toBe(true);
 });
});

 it.each(['en','hi','mr'] as const)('returns a %s owner readback without confirming the fact',async language=>{
  const {service,ai,tx}=setup();const candidateId=randomUUID();
  tx.turn.findFirst.mockResolvedValue({id:'turn',language,inputRevision:1,processingVersion:1,status:'QUEUED'});
  tx.factEvent.findMany.mockResolvedValue([{id:candidateId,fieldName:'employee_count',status:FactStatus.CANDIDATE,inputRevision:1,revision:1,origin:'USER_INPUT',turnId:null,documentId:null,typedValue:3,unit:'employees'}]);
  ai.recommend.mockImplementation(async input=>({action:'REQUEST_CONFIRMATION',confirmationId:input.pendingConfirmations[0].confirmationId}));
  const result=await service.recommend(user,randomUUID(),randomUUID(),{...policyInput(),allowedActions:['REQUEST_CONFIRMATION']});
  expect(result).toMatchObject({action:'REQUEST_CONFIRMATION',confirmation:{candidateId,field:'employee_count',expectedRevision:1}});
  expect(result.message).toContain('3');
  expect(JSON.stringify(ai.recommend.mock.calls[0][0])).not.toContain('typedValue');
 });

 it('labels changes to confirmed facts as proposed corrections',async()=>{
  const {service,ai,tx}=setup();const candidateId=randomUUID();
  tx.caseVersion.findFirst.mockResolvedValue({confirmedFacts:{employee_count:5}});
  tx.factEvent.findMany.mockResolvedValue([{id:candidateId,fieldName:'employee_count',status:FactStatus.CANDIDATE,inputRevision:1,revision:1,origin:'USER_INPUT',turnId:null,documentId:null,typedValue:3,unit:'employees'}]);
  ai.recommend.mockImplementation(async input=>({action:'REQUEST_CONFIRMATION',confirmationId:input.pendingConfirmations[0].confirmationId}));
  const result=await service.recommend(user,randomUUID(),randomUUID(),{...policyInput(),allowedActions:['REQUEST_CONFIRMATION']});
  expect(result).toMatchObject({confirmation:{candidateId,requiresCorrection:true}});
  expect(result.message).toContain('सुधार');
 });
