import { eligiblePassages, RetrievalCandidate } from './retrieval-policy';

export interface IndexedPassage {
 candidate:RetrievalCandidate;
 indexState:'BUILDING'|'READY'|'RETIRED';
 modelVersion:string;
 dimensions:number;
 vector:number[];
}

/** Bounded exact cosine search over a backend-authorized in-memory snapshot. */
export function searchVectors(query:number[],modelVersion:string,items:IndexedPassage[],now:Date,limit:number) {
 if(!modelVersion || !Number.isInteger(limit) || limit<1 || limit>25 || items.length>500) throw new Error('Invalid search');
 const norm=(vector:number[])=>{
  if(!vector.length || vector.length>4096 || vector.some(x=>!Number.isFinite(x))) throw new Error('Invalid vector');
  const magnitude=Math.sqrt(vector.reduce((total,value)=>total+value*value,0));
  if(!Number.isFinite(magnitude) || magnitude===0) throw new Error('Invalid vector norm');
  return magnitude;
 };
 const queryNorm=norm(query);
 const eligible=new Set(eligiblePassages(items.map(item=>item.candidate),now).map(item=>item.id));
 const results:{passageId:string;score:number}[]=[];
 for(const item of items) {
  if(!eligible.has(item.candidate.id) || item.indexState!=='READY' || item.modelVersion!==modelVersion) continue;
  if(item.dimensions!==query.length || item.vector.length!==query.length) throw new Error('Incompatible vector');
  const magnitude=norm(item.vector);
  const dot=item.vector.reduce((sum,value,index)=>sum+value*query[index],0);
  const score=dot/(magnitude*queryNorm);
  if(!Number.isFinite(score)) throw new Error('Invalid score');
  results.push({passageId:item.candidate.id,score:Math.max(-1,Math.min(1,score))});
 }
 return results.sort((a,b)=>b.score-a.score || a.passageId.localeCompare(b.passageId)).slice(0,limit);
}
