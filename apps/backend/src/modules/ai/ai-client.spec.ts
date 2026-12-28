import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { validateEnvironment, Environment } from '../../config/env';
import { AiClientService } from './ai-client.service';
import { FactsRequest } from '../conversations/contracts/ai-contracts';

const request = ():FactsRequest => ({requestId:randomUUID(),schemaVersion:'1.0',caseId:randomUUID(),turnId:randomUUID(),inputRevision:1,processingVersion:1,transcript:'There are 3 employees',language:'en',allowedFields:['employee_count'],context:{confirmedFacts:{},pendingClarifications:[]}});
const client = (overrides:Record<string,string>={}) => new AiClientService(new ConfigService<Environment,true>(validateEnvironment({NODE_ENV:'test',AI_SERVICE_ENABLED:'true',AI_SERVICE_SECRET:'x'.repeat(32),AI_MAX_TRANSIENT_RETRIES:'0',...overrides})));
const response = (body:FactsRequest) => ({requestId:body.requestId,schemaVersion:body.schemaVersion,caseId:body.caseId,turnId:body.turnId,inputRevision:body.inputRevision,processingVersion:body.processingVersion,candidates:[{field:'employee_count',value:3,valueType:'INTEGER',unit:'employees',sourceQuote:'3 employees'}],ambiguities:[],proposedCorrections:[],clarifications:[]});
afterEach(()=>jest.restoreAllMocks());
describe('internal AI facts adapter',()=>{
 it('is disabled by default',async()=>{
  const c=new AiClientService(new ConfigService<Environment,true>(validateEnvironment({NODE_ENV:'test'})));
  await expect(c.extractFacts(request())).rejects.toMatchObject({code:'DISABLED'});
 });
 it('validates correlated candidates and uses a service credential',async()=>{
  const fetchMock=jest.spyOn(global,'fetch').mockImplementation(async (_url,init)=>{
   const body=JSON.parse(String(init?.body)) as FactsRequest;
   expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${'x'.repeat(32)}`);
   expect(init?.redirect).toBe('manual');
   return new Response(JSON.stringify(response(body)),{headers:{'content-type':'application/json'}});
  });
  expect((await client().extractFacts(request())).candidates[0].value).toBe(3);
  expect(fetchMock).toHaveBeenCalledTimes(1);
 });
 it('rejects mismatched correlations and unsupported response details',async()=>{
  jest.spyOn(global,'fetch').mockImplementation(async (_url,init)=>{
   const body=JSON.parse(String(init?.body)) as FactsRequest;
   return new Response(JSON.stringify({...response(body),requestId:randomUUID()}),{headers:{'content-type':'application/json'}});
  });
  await expect(client().extractFacts(request())).rejects.toMatchObject({code:'INVALID_RESPONSE'});
 });
 it('rejects unsupported fields before any request',async()=>{
  const fetchMock=jest.spyOn(global,'fetch');
  await expect(client().extractFacts({...request(),allowedFields:['annual_turnover']})).rejects.toMatchObject({code:'INVALID_REQUEST'});
  expect(fetchMock).not.toHaveBeenCalled();
 });
 it('retries transient errors using a stable operation and fresh request IDs',async()=>{
  const headers:Headers[]=[];
  jest.spyOn(global,'fetch').mockImplementation(async (_url,init)=>{
   headers.push(new Headers(init?.headers));
   if(headers.length===1) return new Response('',{status:503});
   const body=JSON.parse(String(init?.body)) as FactsRequest;
   return new Response(JSON.stringify(response(body)),{headers:{'content-type':'application/json'}});
  });
  await client({AI_MAX_TRANSIENT_RETRIES:'1',AI_INITIAL_BACKOFF_MS:'1'}).extractFacts(request());
  expect(headers[0].get('idempotency-key')).toBe(headers[1].get('idempotency-key'));
  expect(headers[0].get('x-request-id')).not.toBe(headers[1].get('x-request-id'));
 });
 it('does not follow redirects or reveal response details',async()=>{
  jest.spyOn(global,'fetch').mockResolvedValue(new Response('sensitive upstream error',{status:302,headers:{location:'https://example.org/'}}));
  await expect(client().extractFacts(request())).rejects.toMatchObject({code:'INVALID_RESPONSE',message:'INVALID_RESPONSE'});
 });
 it('rejects oversized responses',async()=>{
  jest.spyOn(global,'fetch').mockResolvedValue(new Response('{}',{headers:{'content-type':'application/json','content-length':'10000000'}}));
  await expect(client().extractFacts(request())).rejects.toMatchObject({code:'INVALID_RESPONSE'});
 });
 it('opens the circuit on transient failures',async()=>{
  const mock=jest.spyOn(global,'fetch').mockRejectedValue(new Error('secret'));
  const c=client({AI_CIRCUIT_FAILURE_THRESHOLD:'1'});
  await expect(c.extractFacts(request())).rejects.toMatchObject({code:'UNAVAILABLE',message:'UNAVAILABLE'});
  await expect(c.extractFacts(request())).rejects.toMatchObject({code:'UNAVAILABLE'});
  expect(mock).toHaveBeenCalledTimes(1);
 });
});
