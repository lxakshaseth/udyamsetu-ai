import { validateExtractedCandidate as valid } from './validate-extracted-candidate';
describe('AI candidate independent validation',()=>{
 it('accepts exact grounded counts and Devanagari digits',()=>{expect(valid('employee_count',3,'There are 3 employees','There are 3 employees')).toBe(true);expect(valid('employee_count',12,'मेरे पास १२ कर्मचारी हैं','मेरे पास १२ कर्मचारी हैं')).toBe(true);});
 it('rejects hallucinations, corrections, partial quotes and ungrounded values',()=>{expect(valid('employee_count',4,'There are 3 employees','There are 3 employees')).toBe(false);expect(valid('employee_count',3,'3 employees','There are 3 employees')).toBe(false);expect(valid('employee_count',3,'3 employees, sorry 4 employees','3 employees, sorry 4 employees')).toBe(false);expect(valid('business_name','Old, sorry New','Business name: Old, sorry New','Business name: Old, sorry New')).toBe(false);});
});
