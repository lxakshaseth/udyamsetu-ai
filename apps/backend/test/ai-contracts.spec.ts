import { factsRequestSchema, validateFactsResponse, asrResponseSchema } from '../src/modules/conversations/contracts/ai-contracts';
const common={requestId:'00000000-0000-4000-8000-000000000001',schemaVersion:'1.0',caseId:'00000000-0000-4000-8000-000000000002',turnId:'00000000-0000-4000-8000-000000000003',inputRevision:1,processingVersion:1};
const req=factsRequestSchema.parse({...common,transcript:'दो सक्रिय साइट',language:'hi',allowedFields:['sites'],context:{confirmedFacts:{},pendingClarifications:[]}});
const response={...common,candidates:[{field:'sites',value:2,valueType:'INTEGER',sourceQuote:'दो',confidence:0.9}],ambiguities:[],proposedCorrections:[],clarifications:[]};
describe('AI contracts',()=>{
 it('accepts correlated candidate output',()=>expect(validateFactsResponse(response,req).candidates).toHaveLength(1));
 it('rejects mismatched quote, field and decision data',()=>{expect(()=>validateFactsResponse({...response,candidates:[{...response.candidates[0],sourceQuote:'अन्य'}]},req)).toThrow();expect(()=>validateFactsResponse({...response,candidates:[{...response.candidates[0],field:'unknown'}]},req)).toThrow();expect(()=>validateFactsResponse({...response,ready:true},req)).toThrow();});
 it('rejects invalid confidence and mismatched correlation',()=>{expect(()=>validateFactsResponse({...response,candidates:[{...response.candidates[0],confidence:2}]},req)).toThrow();expect(()=>validateFactsResponse({...response,inputRevision:2},req)).toThrow();});
 it('validates transcript segments',()=>{expect(asrResponseSchema.safeParse({...common,transcript:'नमस्ते',language:'hi',segments:[{startMs:9,endMs:2,text:'नमस्ते'}]}).success).toBe(false);});
});
