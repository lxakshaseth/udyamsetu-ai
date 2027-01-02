/** Pure guard for already-authorized backend snapshots; this does not query or evaluate a scheme. */
export interface RetrievalCandidate {
 id:string;
 schemeId:string;
 version:string;
 excerpt:string;
 eligibility:'ELIGIBLE'|'INELIGIBLE'|'UNKNOWN';
 published:boolean;
 sourceApproved:boolean;
 activeVersion:boolean;
 effectiveFrom:Date;
 effectiveUntil:Date|null;
}

export function eligiblePassages(candidates:RetrievalCandidate[], now:Date):RetrievalCandidate[] {
 if (!Number.isFinite(now.getTime())) throw new Error('Invalid evaluation time');
 const ids=new Set<string>();
 return candidates.filter(candidate=>{
  if(ids.has(candidate.id)) throw new Error('Duplicate passage ID');
  ids.add(candidate.id);
  const from=candidate.effectiveFrom.getTime();
  const until=candidate.effectiveUntil?.getTime();
  return candidate.eligibility==='ELIGIBLE' && candidate.published===true && candidate.sourceApproved===true &&
   candidate.activeVersion===true && Number.isFinite(from) && from<=now.getTime() &&
   (until===undefined || (Number.isFinite(until) && until>now.getTime()));
 });
}

/** Only an exact supplied excerpt can be returned as an extractive citation. */
export function verifyExtractiveCitation(id:string, schemeId:string, version:string, excerpt:string, candidates:RetrievalCandidate[], now:Date):boolean {
 const source=eligiblePassages(candidates,now).find(candidate=>candidate.id===id);
 return Boolean(source && source.schemeId===schemeId && source.version===version && excerpt===source.excerpt);
}
