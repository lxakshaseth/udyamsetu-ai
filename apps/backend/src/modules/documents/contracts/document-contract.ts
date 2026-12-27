import { z } from 'zod';
const correlation={requestId:z.uuid(),schemaVersion:z.literal('1.0'),caseId:z.uuid(),documentId:z.uuid(),inputRevision:z.number().int().nonnegative(),processingVersion:z.number().int().positive()};
const method=z.enum(['NATIVE_TEXT','OCR','HYBRID','MANUAL']);
const region=z.strictObject({x:z.number().min(0).max(1),y:z.number().min(0).max(1),width:z.number().positive().max(1),height:z.number().positive().max(1)}).refine(r=>r.x+r.width<=1 && r.y+r.height<=1,'Region must fit within page');
const page=z.strictObject({pageNumber:z.number().int().positive(),text:z.string().max(100000),method,confidence:z.number().min(0).max(1).optional()});
const candidate=z.strictObject({field:z.string().min(1).max(100),value:z.union([z.string().max(10000),z.number().finite(),z.boolean(),z.null()]),sourcePage:z.number().int().positive(),sourceQuote:z.string().min(1).max(10000).optional(),region:region.optional(),confidence:z.number().min(0).max(1).optional()});
export const documentRequestSchema=z.strictObject({...correlation,documentReference:z.string().min(1).max(4096),mimeType:z.enum(['application/pdf','image/jpeg','image/png','image/webp']),documentType:z.string().min(1).max(100),languageHints:z.array(z.string().min(2).max(16)).max(10),allowedFields:z.array(z.string().min(1).max(100)).max(100)});
export const documentResponseSchema=z.strictObject({...correlation,extractionMethod:method,pageCount:z.number().int().positive().max(1000),pages:z.array(page).max(1000),candidates:z.array(candidate).max(1000),unreadableFields:z.array(z.string().max(100)).max(1000),warnings:z.array(z.string().max(1000)).max(1000)});
export type DocumentRequest=z.infer<typeof documentRequestSchema>;
export function validateDocumentResponse(input:unknown,request:DocumentRequest,maxPages:number,maxChars=200000) {
 const result=documentResponseSchema.parse(input);
 for(const key of ['requestId','schemaVersion','caseId','documentId','inputRevision','processingVersion'] as const) if(result[key]!==request[key]) throw new Error('Document response correlation mismatch');
 if(!Number.isInteger(maxPages) || maxPages<1 || result.pageCount>maxPages || result.pages.length>result.pageCount || JSON.stringify(result).length>maxChars) throw new Error('Document response exceeds configured limits');
 const pages=new Map(result.pages.map(p=>[p.pageNumber,p]));
 if(pages.size!==result.pages.length || result.pages.some(p=>p.pageNumber>result.pageCount)) throw new Error('Invalid document page numbers');
 for(const c of result.candidates) { const source=pages.get(c.sourcePage); if(!request.allowedFields.includes(c.field) || !source || (c.sourceQuote && !source.text.includes(c.sourceQuote))) throw new Error('Invalid document candidate provenance'); }
 return result;
}
