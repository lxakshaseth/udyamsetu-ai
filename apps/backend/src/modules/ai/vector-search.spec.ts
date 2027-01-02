import { randomUUID } from 'node:crypto';
import { IndexedPassage, searchVectors } from './vector-search';
const now=new Date('2026-01-01T00:00:00Z');
function item(vector:number[]):IndexedPassage {return {candidate:{id:randomUUID(),schemeId:randomUUID(),version:'v1',excerpt:'Synthetic',eligibility:'ELIGIBLE',published:true,sourceApproved:true,activeVersion:true,effectiveFrom:new Date('2025-01-01'),effectiveUntil:null},indexState:'READY',modelVersion:'v1',dimensions:2,vector};}
describe('bounded vector retrieval',()=>{
 it('ranks only eligible passages from ready compatible indexes',()=>{
  const exact=item([1,0]),other=item([0,1]),excluded=item([1,0]),wrong=item([1,0]);
  excluded.candidate.eligibility='INELIGIBLE';wrong.modelVersion='v2';
  expect(searchVectors([1,0],'v1',[other,exact,excluded,wrong],now,5)).toEqual([{passageId:exact.candidate.id,score:1},{passageId:other.candidate.id,score:0}]);
 });
 it('rejects incompatible, zero and non-finite vectors',()=>{
  expect(()=>searchVectors([1,0],'v1',[item([1])],now,1)).toThrow();
  expect(()=>searchVectors([0,0],'v1',[item([1,0])],now,1)).toThrow();
  expect(()=>searchVectors([1,0],'v1',[item([NaN,0])],now,1)).toThrow();
 });
});
