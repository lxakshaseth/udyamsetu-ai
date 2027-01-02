import { matchesOfficialSourcePolicy } from './source-authority';
const now=new Date('2026-01-01T00:00:00Z');
const source={reviewStatus:'REVIEWED',isTraining:false,sourceUrl:'https://agency.example/scheme',effectiveFrom:new Date('2025-01-01'),effectiveUntil:null};
it('requires an exact operator-approved host, reviewed non-training source and current dates',()=>{
 expect(matchesOfficialSourcePolicy(source,['agency.example'],now)).toBe(true);
 for(const candidate of [{...source,isTraining:true},{...source,reviewStatus:'DRAFT'},{...source,sourceUrl:'https://agency.example.attacker.test/scheme'},{...source,sourceUrl:'http://agency.example/scheme'},{...source,sourceUrl:'https://user@agency.example/scheme'},{...source,sourceUrl:'https://agency.example/scheme?token=secret'},{...source,effectiveUntil:now}]) expect(matchesOfficialSourcePolicy(candidate,['agency.example'],now)).toBe(false);
 expect(matchesOfficialSourcePolicy(source,[],now)).toBe(false);
});
