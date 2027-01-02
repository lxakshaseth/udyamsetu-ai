import { randomUUID } from 'node:crypto';
import { eligiblePassages, RetrievalCandidate, verifyExtractiveCitation } from './retrieval-policy';

const now=new Date('2026-01-01T00:00:00Z');
function candidate():RetrievalCandidate {return {id:randomUUID(),schemeId:randomUUID(),version:'v1',excerpt:'Maximum assistance is ₹5 lakh, subject to conditions.',eligibility:'ELIGIBLE',published:true,sourceApproved:true,activeVersion:true,effectiveFrom:new Date('2025-01-01T00:00:00Z'),effectiveUntil:null};}

describe('retrieval policy',()=>{
 it('retains only eligible, published, approved, active and current sources',()=>{
  const good=candidate();
  const excluded=[{...candidate(),eligibility:'INELIGIBLE' as const},{...candidate(),eligibility:'UNKNOWN' as const},{...candidate(),published:false},{...candidate(),sourceApproved:false},{...candidate(),activeVersion:false},{...candidate(),effectiveUntil:now},{...candidate(),effectiveFrom:new Date('2027-01-01T00:00:00Z')}];
  expect(eligiblePassages([good,...excluded],now)).toEqual([good]);
 });
 it('rejects duplicate passage IDs and invalid time',()=>{
  const a=candidate();
  expect(()=>eligiblePassages([a,a],now)).toThrow();
  expect(()=>eligiblePassages([a],new Date('invalid'))).toThrow();
 });
 it('accepts only an exact excerpt from an approved candidate',()=>{
  const a=candidate();const filtered=eligiblePassages([a],now);
  expect(verifyExtractiveCitation(a.id,a.schemeId,a.version,a.excerpt,filtered,now)).toBe(true);
  expect(verifyExtractiveCitation(a.id,a.schemeId,a.version,'You are guaranteed ₹5 lakh.',filtered,now)).toBe(false);
  expect(verifyExtractiveCitation(randomUUID(),a.schemeId,a.version,a.excerpt,filtered,now)).toBe(false);
  expect(verifyExtractiveCitation(a.id,randomUUID(),a.version,a.excerpt,filtered,now)).toBe(false);
  expect(verifyExtractiveCitation(a.id,a.schemeId,'old-version',a.excerpt,filtered,now)).toBe(false);
  expect(verifyExtractiveCitation(a.id,a.schemeId,a.version,a.excerpt,[{...a,effectiveUntil:now}],now)).toBe(false);
 });
});
