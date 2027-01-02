import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Environment } from '../../config/env';
import { factsRequestSchema, FactsRequest, validateFactsResponse } from '../conversations/contracts/ai-contracts';
import { FactFieldRegistry } from '../facts/registry/fact-field.registry';

export class AiClientError extends Error {
 constructor(readonly code: 'DISABLED' | 'INVALID_REQUEST' | 'UNAVAILABLE' | 'INVALID_RESPONSE' | 'BUSY') { super(code); }
}
const supported = new Set(['business_name', 'active_sites', 'employee_count', 'designated_contact']);

/** Internal adapter only: callers must independently authorize data and reject stale results. */
@Injectable()
export class AiClientService {
 private active = 0;
 private failures = 0;
 private openedAt = 0;
 private probing = false;
 constructor(private readonly config: ConfigService<Environment, true>) {}
 async extractFacts(input: FactsRequest, options?: {maxRetries:0}) {
  if (!this.config.get('AI_SERVICE_ENABLED', {infer:true})) throw new AiClientError('DISABLED');
  const parsed = factsRequestSchema.safeParse(input);
  if (!parsed.success) throw new AiClientError('INVALID_REQUEST');
  const request = parsed.data;
  const registry = new FactFieldRegistry();
  try {
   if (request.transcript.length > this.config.get('CONVERSATION_CONTEXT_MAX_CHARS',{infer:true}) || request.allowedFields.some(f => !supported.has(f)) || request.context.pendingClarifications.length) throw new Error();
   for (const [key, value] of Object.entries(request.context.confirmedFacts)) {
    if (!supported.has(key) || !request.allowedFields.includes(key)) throw new Error();
    registry.normalize(key,value);
   }
  } catch { throw new AiClientError('INVALID_REQUEST'); }
  if (this.active >= this.config.get('AI_MAX_CONCURRENT_REQUESTS',{infer:true})) throw new AiClientError('BUSY');
  const recovery = this.config.get('AI_CIRCUIT_RECOVERY_MS',{infer:true});
  if (this.openedAt && (Date.now() - this.openedAt < recovery || this.probing)) throw new AiClientError('UNAVAILABLE');
  const isProbe = Boolean(this.openedAt);
  if (isProbe) this.probing = true;
  this.active++;
  const operationId = randomUUID();
  const deadline = Date.now() + Math.min(this.config.get('AI_FACTS_TIMEOUT_MS',{infer:true}),this.config.get('AI_REQUEST_TIMEOUT_MS',{infer:true}) ?? this.config.get('AI_SERVICE_TIMEOUT_MS',{infer:true}));
  try {
   const retries: number = options ? options.maxRetries : this.config.get('AI_MAX_TRANSIENT_RETRIES',{infer:true});
   for (let attempt=0; ; attempt++) {
    const current = {...request, requestId:randomUUID()};
    try {
     const result = await this.send(current,operationId,deadline);
     this.failures=0; this.openedAt=0;
     return result;
    } catch (error) {
     if (!(error instanceof TransientError) || attempt >= retries || Date.now() >= deadline) {
      if (error instanceof TransientError) throw new AiClientError('UNAVAILABLE');
      throw error;
     }
     const delay = Math.min(this.config.get('AI_INITIAL_BACKOFF_MS',{infer:true}) * 2 ** attempt,this.config.get('AI_MAX_BACKOFF_MS',{infer:true}));
     if (Date.now()+delay >= deadline) throw new AiClientError('UNAVAILABLE');
     await new Promise(resolve=>setTimeout(resolve,delay));
    }
   }
  } catch (error) {
   if (error instanceof AiClientError && error.code === 'UNAVAILABLE') {
    if (++this.failures >= this.config.get('AI_CIRCUIT_FAILURE_THRESHOLD',{infer:true}) || this.openedAt) this.openedAt=Date.now();
   }
   throw error;
  } finally { this.active--; if (isProbe) this.probing=false; }
 }
 private async send(request:FactsRequest,operationId:string,deadline:number) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),Math.max(1,deadline-Date.now()));
  try {
   let response:Response;
   try {
    response=await fetch(new URL('/v1/facts/extract',this.config.get('AI_SERVICE_URL',{infer:true})),{
     method:'POST',redirect:'manual',signal:controller.signal,
     headers:{'content-type':'application/json','authorization':`Bearer ${this.config.get('AI_SERVICE_SECRET',{infer:true})}`,'x-request-id':request.requestId,'x-correlation-id':operationId,'idempotency-key':operationId,'x-deadline-at':new Date(deadline).toISOString(),'x-schema-version':request.schemaVersion},body:JSON.stringify(request),
    });
   } catch { throw new TransientError(); }
   if ([429,502,503,504].includes(response.status)) throw new TransientError();
   if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) throw new AiClientError('INVALID_RESPONSE');
   const limit=this.config.get('AI_MAX_RESPONSE_SIZE_MB',{infer:true})*1024*1024;
   const declared=Number(response.headers.get('content-length'));
   if (declared>limit || !response.body) throw new AiClientError('INVALID_RESPONSE');
   const reader=response.body.getReader(); const chunks:Uint8Array[]=[]; let size=0;
   try { for (;;) { const part=await reader.read(); if(part.done) break; size+=part.value.byteLength; if(size>limit) { await reader.cancel(); throw new AiClientError('INVALID_RESPONSE'); } chunks.push(part.value); } }
   catch (error) { if(error instanceof AiClientError) throw error; throw new TransientError(); }
   try {
    const result=validateFactsResponse(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown,request);
    if(result.ambiguities.length || result.proposedCorrections.length || result.clarifications.length) throw new Error();
    const registry=new FactFieldRegistry();
    for(const candidate of result.candidates) {
     const normalized=registry.normalize(candidate.field,candidate.value,candidate.unit);
     if(normalized.valueType!==candidate.valueType) throw new Error();
    }
    return result;
   } catch { throw new AiClientError('INVALID_RESPONSE'); }
  } finally { clearTimeout(timer); controller.abort(); }
 }
}
class TransientError extends Error {}
