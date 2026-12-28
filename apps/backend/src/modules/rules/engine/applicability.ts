import type { PredicateResult } from './predicate-evaluator';
export type Applicability='APPLICABLE'|'CONDITIONAL'|'INAPPLICABLE'|'UNRESOLVED';
export type Fulfillment='FULFILLED'|'UNFULFILLED'|'UNKNOWN'|'NOT_APPLICABLE';
export type DetailedFulfillment='SATISFIED'|'MISSING'|'FAILED'|'CONFLICTING'|'UNKNOWN';
/** A future condition is conditional only when an explicit trigger is supplied. */
export function classifyApplicability(result:PredicateResult,futureTrigger?:string):{status:Applicability;trigger:string|null;reasons:string[]} {
 if(result.value==='UNKNOWN')return {status:'UNRESOLVED',trigger:null,reasons:result.reasons};
 if(result.value==='TRUE')return {status:'APPLICABLE',trigger:null,reasons:[]};
 if(futureTrigger?.trim())return {status:'CONDITIONAL',trigger:futureTrigger.trim(),reasons:[]};
 return {status:'INAPPLICABLE',trigger:null,reasons:[]};
}
export function classifyFulfillment(applicability:Applicability,detail:DetailedFulfillment):{status:Fulfillment;detail:DetailedFulfillment} {
 if(applicability==='INAPPLICABLE'||applicability==='CONDITIONAL')return {status:'NOT_APPLICABLE',detail};
 if(applicability==='UNRESOLVED' || detail==='UNKNOWN'||detail==='CONFLICTING')return {status:'UNKNOWN',detail};
 return {status:detail==='SATISFIED'?'FULFILLED':'UNFULFILLED',detail};
}
