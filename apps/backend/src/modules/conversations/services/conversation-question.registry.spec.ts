import { FactFieldRegistry } from '../../facts/registry/fact-field.registry';
import { ConversationQuestionRegistry } from './conversation-question.registry';

describe('training journey question registry',()=>{
 const registry=new ConversationQuestionRegistry(new FactFieldRegistry());
 const journey={code:'F1',version:'1',isTraining:true,configuration:{factRegistryVersion:'training-v1',allowedFactFields:['employee_count']}};
 it('returns only explicitly enabled fields with three language templates',()=>{
  const questions=registry.questions(journey);
  expect(questions).toHaveLength(1);expect(questions[0].field).toBe('employee_count');
  expect(Object.keys(questions[0].wording??{}).sort()).toEqual(['en','hi','mr']);
 });
 it('rejects unrelated, non-training and unsupported journeys',()=>{
  expect(registry.questions({...journey,isTraining:false})).toEqual([]);
  expect(registry.questions({...journey,code:'F2'})).toEqual([]);
 });
});
