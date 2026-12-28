import { z } from 'zod';
export const fieldTypes={business_name:'string',active_sites:'integer',employee_count:'integer',designated_contact:'boolean',annual_turnover:'money',has_unresolved_kiosk:'boolean'} as const;
export type RuleField=keyof typeof fieldTypes;
export type Money={value:string;unit:'INR';period:string};
export type Literal=string|number|boolean|Money;
export type ComparisonOperator='eq'|'neq'|'gt'|'gte'|'lt'|'lte';
export type Predicate={all:Predicate[]}|{any:Predicate[]}|{not:Predicate}|{exists:RuleField}|{not_exists:RuleField}|{in:[RuleField,Literal[]]}|{not_in:[RuleField,Literal[]]}|{eq:[RuleField,Literal]}|{neq:[RuleField,Literal]}|{gt:[RuleField,Literal]}|{gte:[RuleField,Literal]}|{lt:[RuleField,Literal]}|{lte:[RuleField,Literal]};
const moneySchema=z.strictObject({value:z.string().regex(/^(?:0|[1-9]\d{0,24})(?:\.\d{1,6})?$/),unit:z.literal('INR'),period:z.string().regex(/^FY\d{4}-\d{2}$/)}).refine(m=>{const y=Number(m.period.slice(2,6));return (y+1)%100===Number(m.period.slice(7,9));});
export function isMoney(value:unknown):value is Money { return moneySchema.safeParse(value).success; }
function fieldType(field:unknown):typeof fieldTypes[RuleField] { if(typeof field!=='string' || !Object.prototype.hasOwnProperty.call(fieldTypes,field)) throw new Error('Unknown rule field'); return fieldTypes[field as RuleField]; }
function compatible(type:typeof fieldTypes[RuleField],value:unknown):boolean { if(type==='string') return typeof value==='string' && value.length<=200; if(type==='boolean') return typeof value==='boolean'; if(type==='integer') return typeof value==='number' && Number.isSafeInteger(value) && value>=0; return isMoney(value); }
/** Iterative pre-validation bounds recursion before any predicate is evaluated. */
export function validatePredicate(input:unknown,limits={maxDepth:10,maxNodes:100}):Predicate {
 if(!Number.isInteger(limits.maxDepth)||limits.maxDepth<1||!Number.isInteger(limits.maxNodes)||limits.maxNodes<1) throw new Error('Invalid predicate limits');
 const stack:Array<{node:unknown;depth:number}>=[{node:input,depth:1}];let count=0;
 while(stack.length){const {node,depth}=stack.pop()!; if(++count>limits.maxNodes || depth>limits.maxDepth) throw new Error('Predicate complexity exceeded');
  if(!node || typeof node!=='object' || Array.isArray(node)) throw new Error('Predicate must be an object');
  const entries=Object.entries(node); if(entries.length!==1) throw new Error('Predicate must contain one operator'); const [op,arg]=entries[0];
  if(op==='all'||op==='any') {if(!Array.isArray(arg)||arg.length===0||arg.length>limits.maxNodes) throw new Error('Invalid logical group');for(const child of arg) stack.push({node:child,depth:depth+1});continue;}
  if(op==='not'){stack.push({node:arg,depth:depth+1});continue;}
  if(op==='exists'||op==='not_exists'){fieldType(arg);continue;}
  if(!['eq','neq','gt','gte','lt','lte','in','not_in'].includes(op)) throw new Error('Unsupported rule operator');
  if(!Array.isArray(arg)||arg.length!==2) throw new Error('Invalid operands');const type=fieldType(arg[0]);
  if(op==='in'||op==='not_in'){if(type==='money'||!Array.isArray(arg[1])||arg[1].length===0||arg[1].length>100||!arg[1].every(v=>compatible(type,v))) throw new Error('Invalid membership operands');continue;}
  if(!compatible(type,arg[1])) throw new Error('Invalid comparison operand');if(['gt','gte','lt','lte'].includes(op) && type!=='integer' && type!=='money') throw new Error('Incompatible comparison operator');
 }
 return input as Predicate;
}
export function validFieldValue(field:RuleField,value:unknown):boolean {return compatible(fieldTypes[field],value);}
