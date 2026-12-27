import { Injectable } from '@nestjs/common';
import { ApplicationException, ErrorCode } from '../../../common/http';
export interface NormalizedFact {field:string; value:string|number|boolean; valueType:'STRING'|'INTEGER'|'BOOLEAN'|'DECIMAL'; unit?:string; period?:string; originalValue:string|number|boolean; originalUnit?:string}
const fields=new Set(['business_name','active_sites','employee_count','designated_contact','annual_turnover']);
function invalid(message:string):never { throw new ApplicationException(422,ErrorCode.VALIDATION_ERROR,message); }
function money(raw:string,unit:string):string {
 if(raw.length>40 || !/^(?:\d+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3},\d{3})(?:\.\d{1,6})?$/.test(raw)) return invalid('Invalid monetary amount');
 const [whole,fraction='']=raw.replace(/,/g,'').split('.'); if(whole.length>24) return invalid('Monetary amount is too large');
 const power=unit==='INR'?0:unit==='INR_LAKH'?5:unit==='INR_CRORE'?7:-1; if(power<0) return invalid('Unsupported monetary unit');
 const scaled=BigInt(whole+fraction)*10n**BigInt(power),base=10n**BigInt(fraction.length); const integer=scaled/base,rest=(scaled%base).toString().padStart(fraction.length,'0').replace(/0+$/,''); return rest ? `${integer}.${rest}` : integer.toString();
}
@Injectable()
export class FactFieldRegistry {
 normalize(field:string,value:unknown,unit?:string,period?:string):NormalizedFact {
  if(!fields.has(field)) return invalid('Unsupported fact field');
  if(value===null || value===undefined || (typeof value!=='string' && typeof value!=='number' && typeof value!=='boolean')) return invalid('Invalid fact value');
  const originalValue=value;
  if(field==='business_name') {if(typeof value!=='string' || !value.trim() || value.trim().length>200 || unit || period) return invalid('Invalid business name'); return {field,value:value.trim(),valueType:'STRING',originalValue};}
  if(field==='designated_contact') {if(typeof value!=='boolean' || unit || period) return invalid('Invalid contact value'); return {field,value,valueType:'BOOLEAN',originalValue};}
  if(field==='active_sites' || field==='employee_count') { const allowed=field==='active_sites'?'sites':'employees'; if(unit!==undefined && unit!==allowed || period) return invalid('Invalid unit or period'); const n=typeof value==='number'?value:typeof value==='string' && /^\d+$/.test(value.trim())?Number(value.trim()):NaN; if(!Number.isSafeInteger(n)||n<0) return invalid('Invalid integer');return {field,value:n,valueType:'INTEGER',unit:allowed,originalValue,...(unit?{originalUnit:unit}:{})}; }
  if(typeof value!=='string' || !unit || !period) return invalid('Turnover requires a decimal string, unit and financial year');
  const match=/^FY(\d{4})-(\d{2})$/.exec(period); if(!match || (Number(match[1])+1)%100!==Number(match[2])) return invalid('Invalid financial year');
  return {field,value:money(value.trim(),unit),valueType:'DECIMAL',unit:'INR',period,originalValue,originalUnit:unit};
 }
 isEnabled(configuration:unknown,journeyCode:string,version:string,isTraining:boolean,field:string):boolean {
  if(!isTraining || journeyCode!=='F1' || version!=='1' || !configuration || typeof configuration!=='object' || Array.isArray(configuration)) return false;
  const c=configuration as Record<string,unknown>; return c.factRegistryVersion==='training-v1' && Array.isArray(c.allowedFactFields) && c.allowedFactFields.includes(field) && fields.has(field);
 }
}
