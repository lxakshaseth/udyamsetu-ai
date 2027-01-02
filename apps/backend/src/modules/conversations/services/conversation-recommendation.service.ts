import { Injectable } from '@nestjs/common';
import { FactOrigin, FactStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { ApplicationException, ErrorCode } from '../../../common/http';
import { privateDocumentCaseScope } from '../../../common/utils/private-document-scope';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { ConversationAiClientService } from '../../ai/conversation-ai-client.service';
import type { ConversationRequest } from '../contracts/conversation-ai-contract';
import { FactFieldRegistry } from '../../facts/registry/fact-field.registry';
import { validateExtractedCandidate } from './validate-extracted-candidate';

const supported=['business_name','active_sites','employee_count','designated_contact'] as const;
type FactField=typeof supported[number];
type Policy=Pick<ConversationRequest,'questions'|'allowedActions'|'signal'>;
function isField(value:string):value is FactField {return (supported as readonly string[]).includes(value);}

/** Read-only integration; policy and question wording must originate from trusted backend configuration. */
@Injectable()
export class ConversationRecommendationService {
 constructor(private readonly prisma:PrismaService,private readonly ai:ConversationAiClientService,private readonly registry:FactFieldRegistry) {}
 private async snapshot(user:AuthenticatedUser,caseId:string,turnId:string) {
  const scope=privateDocumentCaseScope(user);
  return this.prisma.$transaction(async tx=>{
   const item=await tx.case.findFirst({where:{id:caseId,...scope},select:{currentRevision:true}});
   if(!item) throw new ApplicationException(404,ErrorCode.CASE_NOT_FOUND,'Case not found');
   const turn=await tx.turn.findFirst({where:{id:turnId,caseId,inputRevision:item.currentRevision,caseIdRelation:scope},select:{id:true,language:true,inputRevision:true,processingVersion:true,status:true}});
   if(!turn) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'Turn is unavailable or out of date');
   const version=await tx.caseVersion.findFirst({where:{caseId,revision:item.currentRevision,caseIdRelation:scope},select:{confirmedFacts:true}});
   if(!version || !version.confirmedFacts || typeof version.confirmedFacts!=='object' || Array.isArray(version.confirmedFacts)) throw new ApplicationException(503,ErrorCode.DATABASE_UNAVAILABLE,'Case snapshot unavailable');
   const pending=await tx.factEvent.findMany({where:{caseId,caseIdRelation:scope,status:{in:[FactStatus.CANDIDATE,FactStatus.CONFLICTING]},resolution:null},select:{id:true,fieldName:true,status:true,inputRevision:true,revision:true,origin:true,turnId:true,documentId:true,typedValue:true,originalValue:true,sourceQuote:true,unit:true,turnIdRelation:{select:{caseId:true,inputRevision:true,inputText:true,transcript:true}}},orderBy:{id:'asc'},take:101});
   if(pending.length>100) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Too many unresolved facts');
   const confirmedKeys=Object.keys(version.confirmedFacts);
   return {turn,confirmed:confirmedKeys.filter(isField).sort(),confirmedValues:version.confirmedFacts as Record<string,unknown>,unsupportedConfirmed:confirmedKeys.some(key=>['businessName','activeSites','employeeCount','designatedContact'].includes(key)),pending};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async recommend(user:AuthenticatedUser,caseId:string,turnId:string,policy:Policy) {
  const before=await this.snapshot(user,caseId,turnId);
  const current=before.pending.filter(p=>(p.inputRevision??p.revision)===before.turn.inputRevision);
  const fields=[...new Set(current.map(p=>p.fieldName).filter(isField))];
  const eligible=current.filter(p=>p.status===FactStatus.CANDIDATE && !p.documentId && isField(p.fieldName) && ((p.origin===FactOrigin.USER_INPUT && !p.turnId) || (p.origin===FactOrigin.AI_EXTRACTION && p.turnId && p.turnIdRelation && p.turnIdRelation.caseId===caseId && p.turnIdRelation.inputRevision===before.turn.inputRevision && JSON.stringify(p.originalValue)===JSON.stringify(p.typedValue) && validateExtractedCandidate(p.fieldName,p.typedValue,p.sourceQuote,p.turnIdRelation.inputText ?? p.turnIdRelation.transcript ?? ''))));
  const unresolved=before.unsupportedConfirmed || current.length>10 || current.some(p=>p.status===FactStatus.CONFLICTING || !isField(p.fieldName));
  const confirmations=eligible.length===current.length && current.length<=10 ? eligible.map(p=>({confirmationId:p.id,caseId,inputRevision:before.turn.inputRevision,field:p.fieldName as FactField})) : [];
  const result=await this.ai.recommend({requestId:randomUUID(),schemaVersion:'1.0',caseId,turnId,
   inputRevision:before.turn.inputRevision,processingVersion:before.turn.processingVersion,
   language:before.turn.language as 'en'|'hi'|'mr',signal:policy.signal,allowedActions:policy.allowedActions,
   confirmedFields:before.confirmed,pendingCandidateFields:fields,pendingConfirmations:confirmations,
   unresolvedConflict:unresolved,questions:policy.questions});
  const after=await this.snapshot(user,caseId,turnId);
  if(JSON.stringify(before)!==JSON.stringify(after)) throw new ApplicationException(409,ErrorCode.REVISION_CONFLICT,'Conversation context changed');
  if(result.action==='REQUEST_CONFIRMATION' && result.confirmationId) {
   const candidate=eligible.find(p=>p.id===result.confirmationId);
   if(!candidate) throw new ApplicationException(409,ErrorCode.BAD_REQUEST,'Candidate is unavailable');
   const normalized=this.registry.normalize(candidate.fieldName,candidate.typedValue,candidate.unit??undefined);
   const language=before.turn.language;
   const labels:Record<string,Record<string,string>>={business_name:{en:'Business name',hi:'व्यवसाय का नाम',mr:'व्यवसायाचे नाव'},active_sites:{en:'Active sites',hi:'सक्रिय स्थल',mr:'सक्रिय ठिकाणे'},employee_count:{en:'Employees',hi:'कर्मचारी',mr:'कर्मचारी'},designated_contact:{en:'Designated contact',hi:'निर्धारित संपर्क व्यक्ति',mr:'नियुक्त संपर्क व्यक्ती'}};
   const yesNo:Record<string,Record<string,string>>={en:{yes:'Yes',no:'No'},hi:{yes:'हाँ',no:'नहीं'},mr:{yes:'होय',no:'नाही'}};
   const display=typeof normalized.value==='boolean'?yesNo[language][normalized.value?'yes':'no']:String(normalized.value);
   const previous=before.confirmedValues[candidate.fieldName];
   const requiresCorrection=previous!==undefined && JSON.stringify(previous)!==JSON.stringify(normalized.value);
   const prompt:Record<string,string>=requiresCorrection?{en:'Review this proposed correction',hi:'इस प्रस्तावित सुधार की समीक्षा करें',mr:'या प्रस्तावित दुरुस्तीचे पुनरावलोकन करा'}:{en:'Please confirm',hi:'कृपया पुष्टि करें',mr:'कृपया पुष्टी करा'};
   return {...result,message:`${prompt[language]}: ${labels[candidate.fieldName][language]} — ${display}`,
    confirmation:{candidateId:candidate.id,field:candidate.fieldName,expectedRevision:before.turn.inputRevision,requiresCorrection}};
  }
  return result;
 }
}
