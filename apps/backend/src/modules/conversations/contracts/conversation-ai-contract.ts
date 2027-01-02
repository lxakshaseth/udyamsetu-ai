import { z } from 'zod';
const field=z.enum(['business_name','active_sites','employee_count','designated_contact']);
const action=z.enum(['ASK_QUESTION','REQUEST_CONFIRMATION','HUMAN_ASSISTANCE','PAUSE','NO_ACTION']);
const language=z.enum(['en','hi','mr']);
const question=z.strictObject({questionId:z.string().regex(/^[A-Za-z0-9_.-]{1,80}$/),field,priority:z.number().int().min(0).max(100),required:z.boolean(),dependencies:z.array(field).max(4).default([]),previousAttempts:z.number().int().min(0).max(100).default(0),skipped:z.boolean().default(false),wording:z.partialRecord(language,z.string().min(1).max(300).refine(s=>Boolean(s.trim()) && !/[\u0000-\u001f\u007f]/u.test(s))).default({})});
const confirmation=z.strictObject({confirmationId:z.uuid(),caseId:z.uuid(),inputRevision:z.number().int().nonnegative(),field});
export const conversationRequestSchema=z.strictObject({requestId:z.uuid(),schemaVersion:z.literal('1.0'),caseId:z.uuid(),turnId:z.uuid(),inputRevision:z.number().int().nonnegative(),processingVersion:z.number().int().positive(),language,signal:z.enum(['NONE','HUMAN_ASSISTANCE','PAUSE']).default('NONE'),allowedActions:z.array(action).max(5),confirmedFields:z.array(field).max(4),pendingCandidateFields:z.array(field).max(4),pendingConfirmations:z.array(confirmation).max(10),unresolvedConflict:z.boolean().default(false),questions:z.array(question).max(50)}).superRefine((v,ctx)=>{
 if(new Set(v.allowedActions).size!==v.allowedActions.length || new Set(v.confirmedFields).size!==v.confirmedFields.length || new Set(v.pendingCandidateFields).size!==v.pendingCandidateFields.length || new Set(v.questions.map(q=>q.questionId)).size!==v.questions.length || new Set(v.pendingConfirmations.map(c=>c.confirmationId)).size!==v.pendingConfirmations.length || v.pendingConfirmations.some(c=>c.caseId!==v.caseId || c.inputRevision!==v.inputRevision)) ctx.addIssue({code:'custom',message:'Invalid conversation context'});
});
const response=z.strictObject({requestId:z.uuid(),schemaVersion:z.literal('1.0'),caseId:z.uuid(),turnId:z.uuid(),inputRevision:z.number().int().nonnegative(),processingVersion:z.number().int().positive(),language,action,reason:z.enum(['USER_REQUEST','PENDING_CONFIRMATION','MULTIPLE_CONFIRMATIONS','CONFIRMATION_REFERENCE_REQUIRED','UNRESOLVED_CONFLICT','MISSING_REQUIRED_FACT','OPTIONAL_QUESTION','NO_ELIGIBLE_QUESTION','ACTION_NOT_AUTHORIZED']),questionId:z.string().optional(),targetField:field.optional(),confirmationId:z.uuid().optional(),message:z.string().min(1).max(300).optional()});
export type ConversationRequest=z.input<typeof conversationRequestSchema>;
type ParsedRequest=z.output<typeof conversationRequestSchema>;
type Choice={action:z.infer<typeof action>;reason:z.infer<typeof response>['reason'];questionId?:string;targetField?:z.infer<typeof field>;confirmationId?:string;message?:string};
export function validateConversationResponse(input:unknown, request:ParsedRequest) {
 const result=response.parse(input);
 for(const key of ['requestId','schemaVersion','caseId','turnId','inputRevision','processingVersion','language'] as const) if(result[key]!==request[key]) throw new Error('Response metadata mismatch');
 let expected:Choice={action:'NO_ACTION',reason:'NO_ELIGIBLE_QUESTION'};
 if(request.signal!=='NONE') expected=request.allowedActions.includes(request.signal)?{action:request.signal,reason:'USER_REQUEST'}:{action:'NO_ACTION',reason:'ACTION_NOT_AUTHORIZED'};
 else if(request.unresolvedConflict) expected={action:'NO_ACTION',reason:'UNRESOLVED_CONFLICT'};
 else if(request.pendingConfirmations.length>1) expected={action:'NO_ACTION',reason:'MULTIPLE_CONFIRMATIONS'};
 else if(request.pendingConfirmations.length===1) {const p=request.pendingConfirmations[0];expected=request.allowedActions.includes('REQUEST_CONFIRMATION')?{action:'REQUEST_CONFIRMATION',reason:'PENDING_CONFIRMATION',targetField:p.field,confirmationId:p.confirmationId}:{action:'NO_ACTION',reason:'ACTION_NOT_AUTHORIZED'};}
 else if(request.pendingCandidateFields.length) expected={action:'NO_ACTION',reason:'CONFIRMATION_REFERENCE_REQUIRED'};
 else if(!request.allowedActions.includes('ASK_QUESTION')) expected={action:'NO_ACTION',reason:'ACTION_NOT_AUTHORIZED'};
 else {const q=request.questions.filter(x=>!request.confirmedFields.includes(x.field) && !x.skipped && x.previousAttempts<2 && x.dependencies.every(d=>request.confirmedFields.includes(d))).sort((a,b)=>Number(b.required)-Number(a.required)||a.priority-b.priority||(a.questionId<b.questionId?-1:a.questionId>b.questionId?1:0))[0]; if(q) expected={action:'ASK_QUESTION',reason:q.required?'MISSING_REQUIRED_FACT':'OPTIONAL_QUESTION',questionId:q.questionId,targetField:q.field,...(q.wording[request.language]?{message:q.wording[request.language]}:{})};}
 for(const key of ['action','reason','questionId','targetField','confirmationId','message'] as const) if(result[key]!==expected[key]) throw new Error('Unauthorized conversation response');
 return result;
}
