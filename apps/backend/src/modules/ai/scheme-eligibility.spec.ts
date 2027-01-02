import { evaluateSchemeEligibility } from './scheme-eligibility';

const rules=[{id:'employees',predicate:{gte:['employee_count',5]},sourcePassageIds:['source-1']}];
const sources=new Set(['source-1']);
describe('all-required scheme eligibility policy',()=>{
 it('preserves true, false and unknown without treating missing values as zero',()=>{
  expect(evaluateSchemeEligibility(rules,sources,{facts:{employee_count:8}},true).status).toBe('ELIGIBLE');
  expect(evaluateSchemeEligibility(rules,sources,{facts:{employee_count:2}},true).status).toBe('INELIGIBLE');
  expect(evaluateSchemeEligibility(rules,sources,{facts:{}},true).status).toBe('UNKNOWN');
  expect(evaluateSchemeEligibility(rules,sources,{facts:{employee_count:8},conflictingFields:new Set(['employee_count'])},true).status).toBe('UNKNOWN');
 });
 it('fails closed for unverified policies, unapproved sources and invalid predicates',()=>{
  expect(evaluateSchemeEligibility(rules,sources,{facts:{employee_count:8}},false).status).toBe('UNKNOWN');
  expect(evaluateSchemeEligibility(rules,new Set(),{facts:{employee_count:8}},true).status).toBe('UNKNOWN');
  expect(evaluateSchemeEligibility([{...rules[0],predicate:{unsupported:'x'}}],sources,{facts:{}},true).status).toBe('UNKNOWN');
  expect(evaluateSchemeEligibility([],sources,{facts:{}},true).status).toBe('UNKNOWN');
 });
 it('preserves INR financial periods and decimal precision',()=>{
  const financial=[{id:'turnover',predicate:{gte:['annual_turnover',{value:'1000000.01',unit:'INR',period:'FY2025-26'}]},sourcePassageIds:['source-1']}];
  expect(evaluateSchemeEligibility(financial,sources,{facts:{annual_turnover:{value:'1000000.00',unit:'INR',period:'FY2025-26'}}},true).status).toBe('INELIGIBLE');
  expect(evaluateSchemeEligibility(financial,sources,{facts:{annual_turnover:{value:'1000000.01',unit:'INR',period:'FY2024-25'}}},true).status).toBe('UNKNOWN');
 });
});
