export interface CandidateFact { field:string; value:unknown; valueType:string; unit?:string; sourceTurnId:string; sourceQuote?:string; confidence?:number; inputRevision:number; processingVersion:number; language:string }
export interface AiProvider { transcribe(input:unknown):Promise<never>; extractFacts(input:unknown):Promise<never> }
export class DisabledAiProvider implements AiProvider {
 async transcribe():Promise<never> { throw new Error('AI processing is disabled'); }
 async extractFacts():Promise<never> { throw new Error('AI processing is disabled'); }
}
