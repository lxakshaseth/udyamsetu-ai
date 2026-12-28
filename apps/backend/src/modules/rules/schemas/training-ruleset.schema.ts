import { z } from 'zod';
import { validatePredicate } from './predicate.schema';
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const requirement=z.discriminatedUnion('kind',[
 z.strictObject({kind:z.literal('evidence'),code:id}),
 z.strictObject({kind:z.literal('site_proofs')}),
 z.strictObject({kind:z.literal('contact'),code:id}),
]);
const effect=z.discriminatedUnion('type',[
 z.strictObject({type:z.literal('route'),route:id,requirements:z.array(requirement).max(20)}),
 z.strictObject({type:z.literal('requirement'),requirement}),
 z.strictObject({type:z.literal('blocker'),reason:id}),
]);
const rule=z.strictObject({id,source:z.string().min(1).max(200),when:z.unknown(),effect});
export const trainingRulesetSchema=z.strictObject({id,schemaVersion:z.literal('1.0'),training:z.literal(true),routeRequired:z.boolean(),rules:z.array(rule).min(1).max(500)});
export type TrainingRuleset=z.infer<typeof trainingRulesetSchema>;
export type Requirement=z.infer<typeof requirement>;
export function validateTrainingRuleset(input:unknown):TrainingRuleset {const value=trainingRulesetSchema.parse(input);if(new Set(value.rules.map(r=>r.id)).size!==value.rules.length)throw new Error('Duplicate rule identifier');for(const r of value.rules)validatePredicate(r.when);return value;}
