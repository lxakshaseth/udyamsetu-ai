import { Injectable } from '@nestjs/common';
import { FactFieldRegistry } from '../../facts/registry/fact-field.registry';
import type { ConversationRequest } from '../contracts/conversation-ai-contract';

type Question=ConversationRequest['questions'][number];
type Journey={code:string;version:string;isTraining:boolean;configuration:unknown};
const templates:Question[]=[
 {questionId:'business_name',field:'business_name',priority:1,required:false,wording:{en:'What is your business name?',hi:'आपके व्यवसाय का नाम क्या है?',mr:'तुमच्या व्यवसायाचे नाव काय आहे?'}},
 {questionId:'active_sites',field:'active_sites',priority:2,required:false,wording:{en:'How many active business sites do you have?',hi:'आपके व्यवसाय के कितने सक्रिय स्थल हैं?',mr:'तुमच्या व्यवसायाची किती सक्रिय ठिकाणे आहेत?'}},
 {questionId:'employee_count',field:'employee_count',priority:3,required:false,wording:{en:'How many employees does your business have?',hi:'आपके व्यवसाय में कितने कर्मचारी हैं?',mr:'तुमच्या व्यवसायात किती कर्मचारी आहेत?'}},
 {questionId:'designated_contact',field:'designated_contact',priority:4,required:false,wording:{en:'Does your business have a designated contact?',hi:'क्या आपके व्यवसाय के लिए कोई निर्धारित संपर्क व्यक्ति है?',mr:'तुमच्या व्यवसायासाठी नियुक्त संपर्क व्यक्ती आहे का?'}},
];
/** Wording only: journey configuration determines which fields may be offered. */
@Injectable()
export class ConversationQuestionRegistry {
 constructor(private readonly facts:FactFieldRegistry) {}
 questions(journey:Journey):Question[] {
  return templates.filter(q=>this.facts.isEnabled(journey.configuration,journey.code,journey.version,journey.isTraining,q.field)).map(q=>({...q,wording:{...q.wording}}));
 }
}
