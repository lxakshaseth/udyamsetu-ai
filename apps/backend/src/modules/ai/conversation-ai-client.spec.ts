import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { validateEnvironment, Environment } from '../../config/env';
import { ConversationAiClientService } from './conversation-ai-client.service';
import { ConversationRequest } from '../conversations/contracts/conversation-ai-contract';

const request=(language:'en'|'hi'|'mr'='en'):ConversationRequest=>({requestId:randomUUID(),schemaVersion:'1.0',caseId:randomUUID(),turnId:randomUUID(),inputRevision:2,processingVersion:1,language,signal:'NONE',allowedActions:['ASK_QUESTION'],confirmedFields:[],pendingCandidateFields:[],pendingConfirmations:[],unresolvedConflict:false,questions:[{questionId:'employee',field:'employee_count',required:true,priority:1,wording:{en:'How many employees?',hi:'कितने कर्मचारी हैं?',mr:'किती कर्मचारी आहेत?'}}]});
const client=()=>new ConversationAiClientService(new ConfigService<Environment,true>(validateEnvironment({NODE_ENV:'test',AI_SERVICE_ENABLED:'true',AI_SERVICE_SECRET:'x'.repeat(32)})));
function answer(body:ConversationRequest) {const q=body.questions[0];return {requestId:body.requestId,schemaVersion:body.schemaVersion,caseId:body.caseId,turnId:body.turnId,inputRevision:body.inputRevision,processingVersion:body.processingVersion,language:body.language,action:'ASK_QUESTION',reason:'MISSING_REQUIRED_FACT',questionId:q.questionId,targetField:q.field,message:q.wording?.[body.language]};}
afterEach(()=>jest.restoreAllMocks());
describe('conversation AI client',()=>{
 it.each(['en','hi','mr'] as const)('accepts only backend-supplied %s wording',async language=>{
  jest.spyOn(global,'fetch').mockImplementation(async (_url,init)=>{const body=JSON.parse(String(init?.body)) as ConversationRequest;expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${'x'.repeat(32)}`);return new Response(JSON.stringify(answer(body)),{headers:{'content-type':'application/json'}});});
  const input=request(language);expect((await client().recommend(input)).message).toBe(input.questions[0].wording?.[language]);
 });
 it('rejects invented wording and stale revision',async()=>{
  jest.spyOn(global,'fetch').mockImplementation(async (_url,init)=>{const body=JSON.parse(String(init?.body)) as ConversationRequest;return new Response(JSON.stringify({...answer(body),message:'Invented claim',inputRevision:99}),{headers:{'content-type':'application/json'}});});
  await expect(client().recommend(request())).rejects.toMatchObject({code:'INVALID_RESPONSE'});
 });
 it('rejects cross-case confirmations before network access',async()=>{
  const fetchMock=jest.spyOn(global,'fetch');const input=request();input.pendingConfirmations=[{confirmationId:randomUUID(),caseId:randomUUID(),inputRevision:2,field:'employee_count'}];
  await expect(client().recommend(input)).rejects.toMatchObject({code:'INVALID_REQUEST'});expect(fetchMock).not.toHaveBeenCalled();
 });
 it('does not follow redirects or expose provider response',async()=>{
  jest.spyOn(global,'fetch').mockResolvedValue(new Response('private upstream content',{status:302,headers:{location:'https://example.com/'}}));
  await expect(client().recommend(request())).rejects.toMatchObject({code:'INVALID_RESPONSE',message:'INVALID_RESPONSE'});
 });
});
