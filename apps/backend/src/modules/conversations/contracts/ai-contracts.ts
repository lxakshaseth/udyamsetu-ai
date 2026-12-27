import { z } from 'zod';
const language=z.enum(['en','hi','mr']);
const correlation={requestId:z.uuid(),schemaVersion:z.literal('1.0'),caseId:z.uuid(),turnId:z.uuid(),inputRevision:z.number().int().nonnegative(),processingVersion:z.number().int().positive()};
export const asrRequestSchema=z.strictObject({...correlation,audioReference:z.string().min(1),languageHints:z.array(language).min(1).max(3)});
export const asrResponseSchema=z.strictObject({...correlation,transcript:z.string().min(1),language,confidence:z.number().min(0).max(1).optional(),segments:z.array(z.strictObject({startMs:z.number().int().nonnegative(),endMs:z.number().int().nonnegative(),text:z.string()})).refine(items=>items.every(x=>x.endMs>=x.startMs))});
export const factsRequestSchema=z.strictObject({...correlation,transcript:z.string().min(1),language,allowedFields:z.array(z.string().min(1)).max(100),context:z.strictObject({confirmedFacts:z.record(z.string(),z.unknown()),pendingClarifications:z.array(z.unknown())})});
const candidate=z.strictObject({field:z.string().min(1),value:z.union([z.string(),z.number().finite(),z.boolean(),z.null()]),valueType:z.enum(['STRING','INTEGER','NUMBER','BOOLEAN']),unit:z.string().optional(),sourceQuote:z.string().min(1).optional(),confidence:z.number().min(0).max(1).optional()});
export const factsResponseSchema=z.strictObject({...correlation,candidates:z.array(candidate),ambiguities:z.array(z.unknown()),proposedCorrections:z.array(z.unknown()),clarifications:z.array(z.unknown())});
export type FactsRequest=z.infer<typeof factsRequestSchema>;
export function validateFactsResponse(input:unknown,request:FactsRequest) {
 const response=factsResponseSchema.parse(input);
 for(const key of ['requestId','schemaVersion','caseId','turnId','inputRevision','processingVersion'] as const) if(response[key]!==request[key]) throw new Error('AI response correlation mismatch');
 for(const c of response.candidates) {
  if(!request.allowedFields.includes(c.field) || (c.sourceQuote && !request.transcript.includes(c.sourceQuote))) throw new Error('AI response provenance invalid');
  if((c.valueType==='INTEGER' && (typeof c.value!=='number' || !Number.isInteger(c.value))) || (c.valueType==='NUMBER' && typeof c.value!=='number') || (c.valueType==='STRING' && typeof c.value!=='string') || (c.valueType==='BOOLEAN' && typeof c.value!=='boolean')) throw new Error('AI response type invalid');
 }
 return response;
}
