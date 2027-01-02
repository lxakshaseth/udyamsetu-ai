/** A local policy check, not proof that website content is accurate or official. */
export function matchesOfficialSourcePolicy(source:{reviewStatus:string;isTraining:boolean;sourceUrl:string|null;effectiveFrom:Date;effectiveUntil:Date|null}, allowedHosts:readonly string[], now:Date):boolean {
 if(source.reviewStatus!=='REVIEWED' || source.isTraining!==false || !source.sourceUrl ||
    !Number.isFinite(now.getTime()) || !Number.isFinite(source.effectiveFrom.getTime()) || source.effectiveFrom>now ||
    (source.effectiveUntil!==null && (!Number.isFinite(source.effectiveUntil.getTime()) || source.effectiveUntil<=now))) return false;
 try {
  const url=new URL(source.sourceUrl);
  return url.protocol==='https:' && !url.username && !url.password && !url.port && !url.search && !url.hash &&
   allowedHosts.some(host=>host===host.toLowerCase() && host===url.hostname && /^[a-z0-9.-]+$/.test(host));
 } catch {return false;}
}
