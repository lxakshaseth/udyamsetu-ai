import { z } from 'zod';
import { PredicateEvaluator, PredicateResult } from './predicate-evaluator';
import { fieldTypes } from '../schemas/predicate.schema';
import { Requirement, validateTrainingRuleset } from '../schemas/training-ruleset.schema';
const code=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const previewInput=z.strictObject({
 facts:z.record(z.string(),z.unknown()),conflictingFields:z.array(code).max(100).default([]),revision:z.number().int().nonnegative(),effectiveAt:z.iso.datetime(),
 sites:z.array(z.strictObject({id:code,proofCode:code})).max(500),
 evidence:z.array(z.strictObject({code,siteId:code.nullable(),status:z.enum(['ACCEPTED','PENDING','REJECTED','EXPIRED']),sourceAvailable:z.boolean(),validFromRevision:z.number().int().nonnegative(),validUntilRevision:z.number().int().nonnegative().nullable(),expiresAt:z.iso.datetime().nullable()})).max(2000),
});
type PreviewInput=z.infer<typeof previewInput>;
type RequirementResult={code:string;siteId:string|null;status:'SATISFIED'|'MISSING'|'FAILED'|'UNKNOWN';reason:string};
function matches(codeValue:string,siteId:string|null,input:PreviewInput):RequirementResult {
 const relevant=input.evidence.filter(e=>e.code===codeValue && e.siteId===siteId && e.validFromRevision<=input.revision && (e.validUntilRevision===null || input.revision<e.validUntilRevision));
 if(relevant.some(e=>e.status==='ACCEPTED' && e.sourceAvailable && (e.expiresAt===null || Date.parse(e.expiresAt)>Date.parse(input.effectiveAt)))) return {code:codeValue,siteId,status:'SATISFIED',reason:'ACCEPTED_EVIDENCE'};
 if(relevant.some(e=>e.status==='ACCEPTED' && !e.sourceAvailable)) return {code:codeValue,siteId,status:'UNKNOWN',reason:'SOURCE_UNAVAILABLE'};
 if(relevant.some(e=>e.status==='PENDING')) return {code:codeValue,siteId,status:'UNKNOWN',reason:'PENDING_REVIEW'};
 if(relevant.some(e=>e.status==='REJECTED')) return {code:codeValue,siteId,status:'MISSING',reason:'EVIDENCE_REJECTED'};
 if(relevant.some(e=>e.status==='EXPIRED' || (e.expiresAt!==null && Date.parse(e.expiresAt)<=Date.parse(input.effectiveAt)))) return {code:codeValue,siteId,status:'MISSING',reason:'EVIDENCE_EXPIRED'};
 return {code:codeValue,siteId,status:'MISSING',reason:'EVIDENCE_MISSING'};
}
/** Synthetic preview only: no database access, source verification or authoritative decision. */
export class TrainingPreviewEngine {
 private readonly predicates=new PredicateEvaluator();
 evaluate(rawRules:unknown,rawInput:unknown) {
  const rules=validateTrainingRuleset(rawRules),input=previewInput.parse(rawInput);const ctx={facts:input.facts,conflictingFields:new Set(input.conflictingFields)};
  if(Object.keys(input.facts).some(k=>!Object.prototype.hasOwnProperty.call(fieldTypes,k)) || input.conflictingFields.some(k=>!Object.prototype.hasOwnProperty.call(fieldTypes,k))) throw new Error('Unknown input field');
  if(new Set(input.sites.map(s=>s.id)).size!==input.sites.length || new Set(input.sites.map(s=>s.proofCode)).size!==input.sites.length) throw new Error('Duplicate site identity or proof code');
  const routes:string[]=[],unknown:string[]=[],blockers:string[]=[],requirements:RequirementResult[]=[];let unknownRoute=false;
  const outcomes:Array<{id:string;source:string;outcome:PredicateResult}>=[];
  const add=(r:Requirement):void=>{
   if(r.kind==='evidence') {requirements.push(matches(r.code,null,input));return;}
   if(r.kind==='contact') {const v=input.facts.designated_contact;if(input.conflictingFields.includes('designated_contact')||typeof v!=='boolean'){requirements.push({code:r.code,siteId:null,status:'UNKNOWN',reason:'CONTACT_UNKNOWN'});return;} if(!v){requirements.push({code:r.code,siteId:null,status:'FAILED',reason:'CONTACT_ABSENT'});return;}requirements.push(matches(r.code,null,input));return;}
   const count=input.facts.active_sites;if(input.conflictingFields.includes('active_sites') || typeof count!=='number' || !Number.isSafeInteger(count) || count<1 || count!==input.sites.length){requirements.push({code:'SITE_PROOFS',siteId:null,status:'UNKNOWN',reason:'SITE_IDENTITIES_UNRESOLVED'});return;}for(const site of input.sites)requirements.push(matches(site.proofCode,site.id,input));
  };
  for(const rule of [...rules.rules].sort((a,b)=>a.id.localeCompare(b.id,'en'))){const outcome=this.predicates.evaluate(rule.when,ctx);outcomes.push({id:rule.id,source:rule.source,outcome});if(outcome.value==='UNKNOWN'){unknown.push(...outcome.reasons);if(rule.effect.type==='route')unknownRoute=true;continue;}if(outcome.value==='FALSE')continue;const e=rule.effect;if(e.type==='route'){routes.push(e.route);e.requirements.forEach(add);}else if(e.type==='requirement')add(e.requirement);else blockers.push(e.reason);}
  const uniqueRoutes=[...new Set(routes)].sort(),multiple=routes.length>1;const route=routes.length===1 && !unknownRoute?routes[0]:null;
  const hasUnknown=unknown.length>0 || requirements.some(r=>r.status==='UNKNOWN') || (rules.routeRequired && !route && !multiple);
  const hasMissing=requirements.some(r=>r.status==='MISSING'||r.status==='FAILED');
  const readiness=multiple||blockers.length?'NEEDS_REVIEW':hasMissing?'BLOCKED':hasUnknown?'INCOMPLETE':'READY';
  return {mode:'PREVIEW' as const,training:true,official:false,sourceVerification:'NOT_PERFORMED' as const,route,matchedRoutes:uniqueRoutes,readiness,ready:readiness==='READY',requirements:requirements.sort((a,b)=>a.code.localeCompare(b.code,'en')||(a.siteId??'').localeCompare(b.siteId??'','en')),unknownReasons:[...new Set(unknown)].sort(),blockers:[...new Set(blockers)].sort(),outcomes};
 }
}
