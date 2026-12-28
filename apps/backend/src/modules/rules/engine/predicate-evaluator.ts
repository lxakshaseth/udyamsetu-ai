import { fieldTypes, isMoney, Literal, Money, Predicate, RuleField, validatePredicate, validFieldValue } from '../schemas/predicate.schema';
export type TruthValue='TRUE'|'FALSE'|'UNKNOWN';
export interface PredicateResult {value:TruthValue;reasons:string[]}
export interface RuleContext {facts:Readonly<Record<string,unknown>>;conflictingFields?:ReadonlySet<string>;knownAbsentFields?:ReadonlySet<string>}
const result=(value:TruthValue,reasons:string[]=[]):PredicateResult=>({value,reasons});
function compareMoney(a:Money,b:Money):number {const parse=(v:string)=>{const [whole,frac='']=v.split('.');return {digits:BigInt(whole+frac),scale:frac.length};};const x=parse(a.value),y=parse(b.value),scale=Math.max(x.scale,y.scale);const xx=x.digits*10n**BigInt(scale-x.scale),yy=y.digits*10n**BigInt(scale-y.scale);return xx<yy?-1:xx>yy?1:0;}
function evaluateNode(node:Predicate,ctx:RuleContext):PredicateResult {
 if('all' in node){const unknown:string[]=[];for(const child of node.all){const r=evaluateNode(child,ctx);if(r.value==='FALSE')return result('FALSE');if(r.value==='UNKNOWN')unknown.push(...r.reasons);}return unknown.length?result('UNKNOWN',[...new Set(unknown)]):result('TRUE');}
 if('any' in node){const unknown:string[]=[];for(const child of node.any){const r=evaluateNode(child,ctx);if(r.value==='TRUE')return result('TRUE');if(r.value==='UNKNOWN')unknown.push(...r.reasons);}return unknown.length?result('UNKNOWN',[...new Set(unknown)]):result('FALSE');}
 if('not' in node){const r=evaluateNode(node.not,ctx);return r.value==='UNKNOWN'?r:result(r.value==='TRUE'?'FALSE':'TRUE');}
 const op=Object.keys(node)[0] as keyof typeof node;const raw=(node as unknown as Record<string,unknown>)[op as string];const field=(typeof raw==='string'?raw:(raw as [RuleField,unknown])[0]) as RuleField;
 if(ctx.conflictingFields?.has(field))return result('UNKNOWN',[`CONFLICT:${field}`]);
 const exists=Object.prototype.hasOwnProperty.call(ctx.facts,field) && ctx.facts[field]!==null && ctx.facts[field]!==undefined;
 if(!exists){if(ctx.knownAbsentFields?.has(field) && (op==='exists'||op==='not_exists'))return result(op==='exists'?'FALSE':'TRUE');return result('UNKNOWN',[`MISSING:${field}`]);}
 const actual=ctx.facts[field];if(!validFieldValue(field,actual)) return result('UNKNOWN',[`INVALID:${field}`]);
 if(op==='exists')return result('TRUE');if(op==='not_exists')return result('FALSE');
 const expected=(raw as [RuleField,Literal|Literal[]])[1];
 if(op==='in'||op==='not_in'){const hit=(expected as Literal[]).some(v=>v===actual);return result((op==='in'?hit:!hit)?'TRUE':'FALSE');}
 let order:number;
 if(fieldTypes[field]==='money'){if(!isMoney(actual)||!isMoney(expected)||actual.period!==expected.period)return result('UNKNOWN',[`PERIOD_MISMATCH:${field}`]);order=compareMoney(actual,expected);}
 else if(typeof actual==='number' && typeof expected==='number')order=actual<expected?-1:actual>expected?1:0;
 else if((typeof actual==='string' && typeof expected==='string')||(typeof actual==='boolean' && typeof expected==='boolean'))order=actual===expected?0:1;
 else return result('UNKNOWN',[`INVALID:${field}`]);
 const hit=op==='eq'?order===0:op==='neq'?order!==0:op==='gt'?order>0:op==='gte'?order>=0:op==='lt'?order<0:order<=0;return result(hit?'TRUE':'FALSE');
}
export class PredicateEvaluator {
 evaluate(input:unknown,ctx:RuleContext):PredicateResult {const predicate=validatePredicate(input);return evaluateNode(predicate,ctx);}
}
