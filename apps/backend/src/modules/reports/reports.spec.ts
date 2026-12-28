import { DecisionPackController } from './reports.module';
import { DecisionAvailabilityService } from '../evaluations/services/decision-availability.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
describe('decision pack availability',()=>{
 it('does not expose an unverified decision or enable exports',async()=>{
  const state={caseId:'case',revision:2,rulesetVersion:'1',isTraining:true,evaluationStatus:'PENDING',route:null,readiness:null,ready:null};
  const availability={get:jest.fn().mockResolvedValue(state)} as unknown as DecisionAvailabilityService;
  const controller=new DecisionPackController(availability);
  expect(await controller.get({id:'owner'} as AuthenticatedUser,'case')).toEqual({...state,applicationDraftAllowed:false,availableExports:[],decisionPack:null});
 });
});
