import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Environment } from '../../config/env';
import { RetrievalAiClientService } from './retrieval-ai-client.service';
import { RetrievalCandidate } from './retrieval-policy';

const now=new Date('2026-01-01T00:00:00Z');
const options:Record<string,unknown>={AI_SERVICE_ENABLED:true,AI_SERVICE_URL:'http://127.0.0.1:8000',AI_SERVICE_SECRET:'x'.repeat(32),AI_SERVICE_TIMEOUT_MS:3000,AI_REQUEST_TIMEOUT_MS:3000,AI_MAX_CONCURRENT_REQUESTS:5,AI_MAX_RESPONSE_SIZE_MB:1};
const config={get:(key:string)=>options[key]} as unknown as ConfigService<Environment,true>;
const input={caseId:randomUUID(),inputRevision:1,processingVersion:1,question:'loan',language:'en'};
function candidate():RetrievalCandidate{return {id:randomUUID(),schemeId:randomUUID(),version:'1',excerpt:'loan source',eligibility:'ELIGIBLE',published:true,sourceApproved:true,activeVersion:true,effectiveFrom:new Date('2025-01-01T00:00:00Z'),effectiveUntil:null};}
afterEach(()=>jest.restoreAllMocks());

it('sends only eligible passages and validates response metadata and IDs',async()=>{
 const good=candidate(),bad={...candidate(),eligibility:'INELIGIBLE' as const};
 const mock=jest.spyOn(global,'fetch').mockImplementation(async (_url,init)=>{
  const body=JSON.parse(String(init?.body)) as {requestId:string;caseId:string;inputRevision:number;processingVersion:number;passages:{passageId:string}[]};
  expect(body.passages.map(x=>x.passageId)).toEqual([good.id]);
  return new Response(JSON.stringify({requestId:body.requestId,schemaVersion:'1.0',caseId:body.caseId,inputRevision:body.inputRevision,processingVersion:body.processingVersion,rankedPassages:[{passageId:good.id,score:1}]}),{headers:{'content-type':'application/json'}});
 });
 expect(await new RetrievalAiClientService(config).rank(input,[good,bad],now)).toEqual([{passageId:good.id,score:1}]);
 expect(mock).toHaveBeenCalledTimes(1);
});

it('rejects IDs outside the authorized candidate set',async()=>{
 const good=candidate();
 jest.spyOn(global,'fetch').mockImplementation(async (_url,init)=>{
  const body=JSON.parse(String(init?.body)) as {requestId:string;caseId:string;inputRevision:number;processingVersion:number};
  return new Response(JSON.stringify({requestId:body.requestId,caseId:body.caseId,inputRevision:body.inputRevision,processingVersion:body.processingVersion,schemaVersion:'1.0',rankedPassages:[{passageId:randomUUID(),score:1}]}),{headers:{'content-type':'application/json'}});
 });
 await expect(new RetrievalAiClientService(config).rank(input,[good],now)).rejects.toMatchObject({code:'INVALID_RESPONSE'});
});
