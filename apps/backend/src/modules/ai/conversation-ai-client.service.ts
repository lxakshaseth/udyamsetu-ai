import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Environment } from '../../config/env';
import { conversationRequestSchema, ConversationRequest, validateConversationResponse } from '../conversations/contracts/conversation-ai-contract';
import { AiClientError } from './ai-client.service';

/** The caller must authorize the case and recheck revision before using the result. */
@Injectable()
export class ConversationAiClientService {
 private active=0;
 constructor(private readonly config:ConfigService<Environment,true>) {}
 async recommend(input:ConversationRequest) {
  if(!this.config.get('AI_SERVICE_ENABLED',{infer:true})) throw new AiClientError('DISABLED');
  const parsed=conversationRequestSchema.safeParse(input);
  if(!parsed.success) throw new AiClientError('INVALID_REQUEST');
  if(this.active>=this.config.get('AI_MAX_CONCURRENT_REQUESTS',{infer:true})) throw new AiClientError('BUSY');
  this.active++;
  const timeout=Math.min(this.config.get('AI_SERVICE_TIMEOUT_MS',{infer:true}),this.config.get('AI_REQUEST_TIMEOUT_MS',{infer:true})??30000);
  const deadline=Date.now()+timeout,operationId=randomUUID(),controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try {
   let res:Response;
   try {res=await fetch(new URL('/internal/conversation',this.config.get('AI_SERVICE_URL',{infer:true})),{method:'POST',redirect:'manual',signal:controller.signal,body:JSON.stringify(parsed.data),headers:{'content-type':'application/json',authorization:`Bearer ${this.config.get('AI_SERVICE_SECRET',{infer:true})}`,'x-request-id':parsed.data.requestId,'x-correlation-id':operationId,'idempotency-key':operationId,'x-deadline-at':new Date(deadline).toISOString(),'x-schema-version':parsed.data.schemaVersion}});} catch {throw new AiClientError('UNAVAILABLE');}
   if([429,502,503,504].includes(res.status)) throw new AiClientError('UNAVAILABLE');
   if(!res.ok || !/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type')??'') || !res.body) throw new AiClientError('INVALID_RESPONSE');
   const max=Math.min(131072,this.config.get('AI_MAX_RESPONSE_SIZE_MB',{infer:true})*1024*1024);
   if(Number(res.headers.get('content-length'))>max) throw new AiClientError('INVALID_RESPONSE');
   const reader=res.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   try {for(;;){const part=await reader.read();if(part.done) break;size+=part.value.byteLength;if(size>max){await reader.cancel();throw new AiClientError('INVALID_RESPONSE');}chunks.push(part.value);}} catch(error){if(error instanceof AiClientError) throw error;throw new AiClientError('UNAVAILABLE');}
   try{return validateConversationResponse(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown,parsed.data);} catch {throw new AiClientError('INVALID_RESPONSE');}
  } finally {clearTimeout(timer);this.active--;}
 }
}
