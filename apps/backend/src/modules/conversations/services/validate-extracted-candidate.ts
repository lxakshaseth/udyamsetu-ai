/** Independently validate the narrow deterministic extractor before accepting an AI candidate. */
export function validateExtractedCandidate(field:string, value:unknown, quote:string|null, text:string):boolean {
 const clean=text.trim(); if(!quote || quote!==clean || clean.length>5000) return false;
 if(field==='business_name') {
  const m=/^business name:\s*([^\r\n]{1,200})$/iu.exec(clean);
  return Boolean(m && m[1].trim()===value && !/\b(?:sorry|actually|instead|correction|nahi|nahin)\b/iu.test(clean) && !/[,;?]/u.test(m[1]));
 }
 if(field==='designated_contact') return (value===true && /^we have a designated contact[.!]?$/iu.test(clean)) || (value===false && /^we do not have a designated contact[.!]?$/iu.test(clean));
 const pattern=field==='employee_count'?/^(?:(?:there\s+(?:are|is)|we\s+have|i\s+have)\s+)?([0-9]{1,16})\s+employees?[.!]?$/iu:field==='active_sites'?/^(?:(?:there\s+(?:are|is)|we\s+have|i\s+have)\s+)?([0-9]{1,16})\s+active\s+sites?[.!]?$/iu:null;
 let match=pattern?.exec(clean);
 if(field==='employee_count' && !match) match=/^(?:मेरे\s+पास\s+)?([0-9०-९]{1,16})\s+कर्मचारी\s+हैं[।.!]?$/u.exec(clean);
 if(!match) return false;
 const digits=match[1].replace(/[०-९]/gu,c=>String(c.charCodeAt(0)-0x966));const count=Number(digits);
 return Number.isSafeInteger(count) && count>=0 && typeof value==='number' && value===count;
}
