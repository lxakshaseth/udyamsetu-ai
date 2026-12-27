import { documentRequestSchema, validateDocumentResponse } from '../src/modules/documents/contracts/document-contract';
import { DisabledDocumentProvider } from '../src/modules/documents/contracts/disabled-document-provider';
import { validateEnvironment } from '../src/config/env';
const common={requestId:'00000000-0000-4000-8000-000000000001',schemaVersion:'1.0',caseId:'00000000-0000-4000-8000-000000000002',documentId:'00000000-0000-4000-8000-000000000003',inputRevision:2,processingVersion:1};
const request=documentRequestSchema.parse({...common,documentReference:'temporary-ref',mimeType:'application/pdf',documentType:'TRAINING',languageHints:['en'],allowedFields:['address']});
const response={...common,extractionMethod:'OCR',pageCount:1,pages:[{pageNumber:1,text:'Synthetic address',method:'OCR',confidence:0.9}],candidates:[{field:'address',value:'Synthetic address',sourcePage:1,sourceQuote:'Synthetic',region:{x:0.1,y:0.2,width:0.5,height:0.2}}],unreadableFields:[],warnings:[]};
describe('document processing contracts',()=>{
 it('accepts matching synthetic candidate provenance',()=>expect(validateDocumentResponse(response,request,50).candidates).toHaveLength(1));
 it('rejects unauthorized fields, decisions, bad quotes, regions and correlation',()=>{
  expect(()=>validateDocumentResponse({...response,candidates:[{...response.candidates[0],field:'not_allowed'}]},request,50)).toThrow();
  expect(()=>validateDocumentResponse({...response,ready:true},request,50)).toThrow();
  expect(()=>validateDocumentResponse({...response,candidates:[{...response.candidates[0],sourceQuote:'absent'}]},request,50)).toThrow();
  expect(()=>validateDocumentResponse({...response,candidates:[{...response.candidates[0],region:{x:0.9,y:0.1,width:0.5,height:0.2}}]},request,50)).toThrow();
  expect(()=>validateDocumentResponse({...response,processingVersion:2},request,50)).toThrow();
 });
 it('fails closed when processing is disabled',async()=>{await expect(new DisabledDocumentProvider().extract()).rejects.toThrow('disabled');});
 it('rejects invalid processing settings',()=>{expect(()=>validateEnvironment({DOCUMENT_MAX_SIZE_MB:'0'})).toThrow();expect(()=>validateEnvironment({DOCUMENT_CLEANUP_ENABLED:'true'})).toThrow();expect(()=>validateEnvironment({DOCUMENT_JOB_LEASE_MS:'100',DOCUMENT_PROCESSING_TIMEOUT_MS:'100'})).toThrow();});
});
