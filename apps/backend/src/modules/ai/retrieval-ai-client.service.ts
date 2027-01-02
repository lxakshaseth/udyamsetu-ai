import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Environment } from '../../config/env';
import { AiClientError } from './ai-client.service';
import { eligiblePassages, RetrievalCandidate } from './retrieval-policy';

const inputSchema=z.object({caseId:z.uuid(),inputRevision:z.number().int().nonnegative(),processingVersion:z.number().int().positive(),question:z.string().trim().min(1).max(5000),language:z.enum(['en','hi','mr'])}).strict();
const resultSchema=z.object({requestId:z.uuid(),schemaVersion:z.literal('1.0'),caseId:z.uuid(),inputRevision:z.number().int().nonnegative(),processingVersion:z.number().int().positive(),rankedPassages:z.array(z.object({passageId:z.uuid(),score:z.number().finite().min(0).max(1)}).strict()).max(25)}).strict();

/** Internal only. Caller must load and authorize authoritative snapshots and recheck revision. */
@Injectable()
export class RetrievalAiClientService {
 private active=0;
 constructor(private readonly config:ConfigService<Environment,true>) {}

 async rank(input:unknown,candidates:RetrievalCandidate[],now:Date) {
  if(!this.config.get('AI_SERVICE_ENABLED',{infer:true})) throw new AiClientError('DISABLED');
  const parsed=inputSchema.safeParse(input);
  if(!parsed.success || candidates.length>25) throw new AiClientError('INVALID_REQUEST');
  let approved:RetrievalCandidate[];
  try {approved=eligiblePassages(candidates,now);} catch {throw new AiClientError('INVALID_REQUEST');}
  if(approved.some(x=>!z.uuid().safeParse(x.id).success || !x.version || x.version.length>100 || !x.excerpt.trim() || x.excerpt.length>4000)) throw new AiClientError('INVALID_REQUEST');
  if(!approved.length) return [];
  if(this.active>=this.config.get('AI_MAX_CONCURRENT_REQUESTS',{infer:true})) throw new AiClientError('BUSY');
  this.active++;
  const requestId=randomUUID(),operationId=randomUUID();
  const timeout=Math.min(this.config.get('AI_SERVICE_TIMEOUT_MS',{infer:true}),this.config.get('AI_REQUEST_TIMEOUT_MS',{infer:true})??30000);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  const body={...parsed.data,requestId,schemaVersion:'1.0',passages:approved.map(x=>({passageId:x.id,sourceVersion:x.version,excerpt:x.excerpt}))};
  try {
   let response:Response;
   try {response=await fetch(new URL('/internal/rank',this.config.get('AI_SERVICE_URL',{infer:true})),{method:'POST',redirect:'manual',signal:controller.signal,headers:{'content-type':'application/json',authorization:`Bearer ${this.config.get('AI_SERVICE_SECRET',{infer:true})}`,'x-request-id':requestId,'x-correlation-id':operationId,'idempotency-key':operationId,'x-deadline-at':new Date(Date.now()+timeout).toISOString(),'x-schema-version':'1.0'},body:JSON.stringify(body)});} catch {throw new AiClientError('UNAVAILABLE');}
   if([429,502,503,504].includes(response.status)) throw new AiClientError('UNAVAILABLE');
   if(!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??'') || !response.body) throw new AiClientError('INVALID_RESPONSE');
   const max=Math.min(131072,this.config.get('AI_MAX_RESPONSE_SIZE_MB',{infer:true})*1024*1024);
   if(Number(response.headers.get('content-length'))>max) throw new AiClientError('INVALID_RESPONSE');
   const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   try {for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>max){await reader.cancel();throw new AiClientError('INVALID_RESPONSE');}chunks.push(part.value);}} catch(error){if(error instanceof AiClientError)throw error;throw new AiClientError('UNAVAILABLE');}
   try {
    const result=resultSchema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown);
    if(result.requestId!==requestId || result.caseId!==body.caseId || result.inputRevision!==body.inputRevision || result.processingVersion!==body.processingVersion) throw new Error();
    const allowed=new Set(approved.map(x=>x.id)),seen=new Set<string>();
    for(const item of result.rankedPassages) {if(!allowed.has(item.passageId)||seen.has(item.passageId))throw new Error();seen.add(item.passageId);}
    return result.rankedPassages;
   } catch {throw new AiClientError('INVALID_RESPONSE');}
  } finally {clearTimeout(timer);controller.abort();this.active--;}
 }
}
