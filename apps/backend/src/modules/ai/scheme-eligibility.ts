import { PredicateEvaluator, RuleContext } from '../rules/engine/predicate-evaluator';

export interface SchemeEligibilityRule {
 id:string;
 predicate:unknown;
 sourcePassageIds:string[];
}

/** Pure all-required policy evaluation. The caller must establish source and fact provenance. */
export function evaluateSchemeEligibility(
 rules:readonly SchemeEligibilityRule[],
 approvedPassageIds:ReadonlySet<string>,
 context:RuleContext,
 policyVerified:boolean,
):{status:'ELIGIBLE'|'INELIGIBLE'|'UNKNOWN'; reasons:string[]} {
 if(policyVerified!==true || rules.length===0 || rules.length>100 || new Set(rules.map(rule=>rule.id)).size!==rules.length) return {status:'UNKNOWN',reasons:['POLICY_UNVERIFIED']};
 if(rules.some(rule=>!rule.id || rule.sourcePassageIds.length===0 || rule.sourcePassageIds.length>25 || rule.sourcePassageIds.some(id=>!approvedPassageIds.has(id)))) return {status:'UNKNOWN',reasons:['SOURCE_UNVERIFIED']};
 const evaluator=new PredicateEvaluator();
 try {
  const outcomes=rules.map(rule=>evaluator.evaluate(rule.predicate,context));
  if(outcomes.some(outcome=>outcome.value==='FALSE')) return {status:'INELIGIBLE',reasons:['REQUIRED_RULE_FAILED']};
  const reasons=[...new Set(outcomes.filter(outcome=>outcome.value==='UNKNOWN').flatMap(outcome=>outcome.reasons))].sort();
  if(outcomes.some(outcome=>outcome.value==='UNKNOWN')) return {status:'UNKNOWN',reasons};
  return {status:'ELIGIBLE',reasons:[]};
 } catch {return {status:'UNKNOWN',reasons:['INVALID_POLICY']};}
}
